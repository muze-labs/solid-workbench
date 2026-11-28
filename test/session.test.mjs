import test from 'node:test';
import assert from 'node:assert/strict';
import { oidcStore, idToken } from '@muze-nl/metro-oidc';
import { tokenStore } from '@muze-nl/metro-oauth2/tokenstore';
import { connectSession } from '../packages/solid-app-data/src/index.mjs';

test('logout clears only this account, closes its popup and rejects retained clients', async (t) => {
  const values = new Map();
  const originals = new Map();
  for (const key of ['fetch', 'location', 'localStorage']) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) {
        Object.defineProperty(globalThis, key, descriptor);
      }
      else {
        delete globalThis[key];
      }
    }
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key)
    }
  });
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: { href: 'https://apps.example/contacts/' }
  });
  const issuer = 'https://issuer.example/';
  const webId = 'https://pod.example/profile#me';
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return new Response(
      `<> <http://xmlns.com/foaf/0.1/primaryTopic> <${webId}>.
       <${webId}> <http://www.w3.org/ns/solid/terms#oidcIssuer> <${issuer}>;
         <http://xmlns.com/foaf/0.1/name> "Fixture Person";
         <http://www.w3.org/ns/pim/space#storage> <https://pod.example/storage/>.`,
      { headers: { 'Content-Type': 'text/turtle' } }
    );
  };
  const popup = {
    closed: false,
    close() {
      this.closed = true;
    }
  };
  const session = await connectSession('https://pod.example/profile', popup, { interactive: false });
  assert.equal(requests, 1, 'Resolving the document and its person needs one profile GET');
  assert.equal(session.webId, webId);
  assert.equal(String(session.profile.foaf$name), 'Fixture Person');
  assert.deepEqual(session.storage, ['https://pod.example/storage/']);
  assert.equal(session.issuer, issuer);
  const account = issuer + '|' + webId;
  const oauth = tokenStore(account);
  const identity = oidcStore(account);
  for (const key of [
    'access_token',
    'refresh_token',
    'authorization_code',
    'code_verifier'
  ]) {
    oauth.tokens.set(key, { value: 'credential' });
  }
  oauth.state.set('pending authorization');
  identity.set('id_token', 'signed token');
  identity.set('id_token_claims', { sub: webId });
  identity.set('pending_nonce', 'nonce');
  const otherAccount = issuer + '|https://other.example/#me';
  tokenStore(otherAccount).tokens.set('access_token', { value: 'other token' });
  oidcStore(otherAccount).set('id_token', 'other ID token');
  oidcStore(issuer).set('client_info', { client_id: 'registered client' });

  const beforeDisconnect = requests;
  session.disconnect();
  assert.equal(session.disconnected, true);
  assert.equal(oauth.tokens.get('refresh_token').value, 'credential');
  await assert.rejects(
    session.perform(() => assert.fail('No Pod operation')),
    { code: 'disconnected' }
  );
  await assert.rejects(session.client.get('https://pod.example/storage/'), {
    code: 'disconnected'
  });
  await assert.rejects(connectSession(webId, null, { interactive: false }), {
    code: 'disconnected'
  });
  assert.equal(requests, beforeDisconnect, 'Disconnect also blocks discovery.');
  session.reconnect();
  assert.equal(session.disconnected, false);
  assert.equal(await session.perform(() => 'local result'), 'local result');
  const sibling = await connectSession(webId, null, { interactive: false });
  localStorage.setItem('solid-apps.logout:' + webId, 'new logout generation');
  const beforeSharedLogout = requests;
  await assert.rejects(sibling.perform(() => assert.fail('No retained operation')),
    /logged out/);
  await assert.rejects(sibling.client.get('https://pod.example/storage/'),
    /logged out/);
  assert.equal(requests, beforeSharedLogout,
    'Account logout gates retained clients before storage event delivery.');
  session.logout();
  session.logout();
  assert.equal(popup.closed, true);
  for (const key of [
    'access_token',
    'refresh_token',
    'authorization_code',
    'code_verifier'
  ]) {
    assert.equal(oauth.tokens.get(key), null);
  }
  assert.equal(oauth.state.get(), null);
  assert.equal(idToken({ issuer, webid: webId }), null);
  assert.equal(identity.get('id_token_claims'), null);
  assert.equal(identity.get('pending_nonce'), null);
  assert.equal(
    tokenStore(otherAccount).tokens.get('access_token').value,
    'other token'
  );
  assert.equal(oidcStore(otherAccount).get('id_token'), 'other ID token');
  assert.equal(
    oidcStore(issuer).get('client_info').client_id,
    'registered client'
  );
  const before = requests;
  await assert.rejects(
    session.perform(() => assert.fail('Must not run')),
    /logged out/
  );
  await assert.rejects(
    session.client.get('https://pod.example/storage/'),
    /logged out/
  );
  await assert.rejects(
    session.solid.get('https://pod.example/storage/'),
    /logged out/
  );
  assert.equal(requests, before);
});
