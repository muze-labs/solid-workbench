import test from 'node:test';
import assert from 'node:assert/strict';
import { rollup } from 'rollup';
import { tokenStore } from '@muze-nl/metro-oauth2/tokenstore';

// Replace only client construction, so each request reports whether the
// session asked Metro to send the login, and a missing login can be simulated
// without an issuer. Discovery and the session's own policy remain real.
const fixtureId = '\0session-login-fixture';
const bundle = await rollup({
  input: 'packages/solid-app-data/src/index.mjs',
  plugins: [{
    name: 'session-login-fixture',
    resolveId(source) {
      if (source === '@muze-labs/jsfs-solid') {
        return fixtureId;
      }
      if (source.startsWith('@') || source.startsWith('file:')) {
        return { id: import.meta.resolve(source), external: true };
      }
    },
    load(id) {
      if (id === fixtureId) {
        return `
          import metro from ${JSON.stringify(import.meta.resolve('@muze-nl/metro'))};
          export { authorizePopup, oidcIdToken, SolidAdapter }
            from ${JSON.stringify(import.meta.resolve('@muze-labs/jsfs-solid'))};
          export function createSolidMetroClient(_url, options) {
            return metro.client(_url).with((request) =>
              globalThis.sessionLoginPod(options, request)
            );
          }
        `;
      }
    }
  }]
});
const generated = await bundle.generate({ format: 'es' });
await bundle.close();
const { connectSession } = await import(
  'data:text/javascript;base64,' +
  Buffer.from(generated.output[0].code).toString('base64')
);

const webId = 'https://pod.example/profile#me';
const issuer = 'https://issuer.example/';
const folder = 'https://pod.example/storage/public/';

// A public folder the user may write to. Like a WAC Pod, its WAC-Allow
// describes whoever sent the request.
function publicFolder(sentLogin) {
  return new Response(null, {
    headers: {
      'WAC-Allow': sentLogin
        ? 'user="read write append", public="read"'
        : 'user="read", public="read"'
    }
  });
}

async function connect(t, { profileIssuer = issuer } = {}) {
  const originals = new Map();
  const keys = ['window', 'location', 'localStorage', 'fetch',
    'sessionLoginPod'];
  for (const key of keys) {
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
  const values = new Map();
  const location = new URL('https://apps.example/files/');
  const opened = [];
  Object.assign(globalThis, {
    location,
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key)
    },
    window: {
      location,
      open() {
        opened.push('popup');
        return null;
      }
    }
  });
  const issuerLine = profileIssuer
    ? `<http://www.w3.org/ns/solid/terms#oidcIssuer> <${profileIssuer}>;`
    : '';
  globalThis.fetch = async () => new Response(
    `<${webId}> ${issuerLine}
      <http://www.w3.org/ns/pim/space#storage> <https://pod.example/storage/>.`,
    { headers: { 'Content-Type': 'text/turtle' } }
  );
  const requests = [];
  globalThis.sessionLoginPod = async (options, request) => {
    const sentLogin = Boolean(options.force_authorization);
    requests.push({ method: request.method, url: request.url, sentLogin });
    if (sentLogin && !tokenStore(issuer + '|' + webId).tokens.get('access_token')) {
      // Metro would now ask for a sign-in through the session's callback.
      await options.authorize_callback(new URL(issuer + 'authorize'));
    }
    return publicFolder(sentLogin);
  };
  const authenticationRequests = [];
  const session = await connectSession(webId, null, {
    onAuthenticationRequired: (state) => authenticationRequests.push(state)
  });
  return { session, requests, opened, authenticationRequests };
}

function storeLogin() {
  tokenStore(issuer + '|' + webId).tokens.set('access_token', {
    value: 'fixture-access', expires: '2099-01-01', type: 'DPoP'
  });
}

test('writes always send the login; reads and inbox notifications wait for a challenge', async (t) => {
  const { session, requests } = await connect(t);
  storeLogin();
  await session.client.get(folder);
  await session.client.head(folder);
  await session.client.put(folder + 'upload.txt', { body: 'once' });
  await session.client.post(folder, { body: 'new member' });
  await session.client.patch(folder + 'note.ttl', { body: 'patch' });
  await session.client.delete(folder + 'old.txt');
  await session.inboxClient.post('https://other.example/inbox/', {
    body: '{}'
  });
  assert.deepEqual(
    requests.map(({ method, sentLogin }) => [method, sentLogin]),
    [
      ['GET', false],
      ['HEAD', false],
      ['PUT', true],
      ['POST', true],
      ['PATCH', true],
      ['DELETE', true],
      ['POST', false]
    ]
  );
  assert.equal(requests.length, 7, 'Each write is sent once.');
  session.logout();
});

test('sendAsUser reports the signed-in user\'s access to a public folder', async (t) => {
  const { session, requests } = await connect(t);
  storeLogin();
  const { result: response, asUser } = await session.sendAsUser(
    (client) => client.head(folder)
  );
  assert.equal(asUser, true);
  assert.equal(
    response.headers.get('WAC-Allow'),
    'user="read write append", public="read"'
  );
  assert.deepEqual(requests.map(({ sentLogin }) => sentLogin), [true]);
  session.logout();
});

test('sendAsUser never asks to sign in; without a usable login the access is unknown', async (t) => {
  await t.test('no stored login', async (t) => {
    const { session, requests, opened, authenticationRequests } =
      await connect(t);
    const { result: response, asUser } = await session.sendAsUser(
      (client) => client.head(folder)
    );
    assert.equal(asUser, false);
    assert.equal(response.status, 200, 'The folder is still read.');
    assert.deepEqual(requests.map(({ sentLogin }) => sentLogin), [false],
      'No sign-in is started just to check access.');
    assert.equal(opened.length, 0);
    assert.deepEqual(authenticationRequests, []);
    session.logout();
  });
  await t.test('stored login that needs a new sign-in', async (t) => {
    const { session, requests, opened, authenticationRequests } =
      await connect(t);
    // A refresh token is stored, but the access token cannot be used.
    tokenStore(issuer + '|' + webId).tokens.set('refresh_token', 'expired');
    const { asUser } = await session.perform(() =>
      session.sendAsUser((client) => client.head(folder))
    );
    assert.equal(asUser, false);
    assert.deepEqual(requests.map(({ sentLogin }) => sentLogin), [true, false]);
    assert.equal(opened.length, 0, 'Even an interactive operation is not interrupted.');
    assert.deepEqual(authenticationRequests, []);
    session.logout();
  });
});

test('without an issuer every request is the user\'s own', async (t) => {
  const { session, requests } = await connect(t, { profileIssuer: null });
  const { asUser } = await session.sendAsUser((client) => client.head(folder));
  assert.equal(asUser, true);
  assert.equal(requests.length, 1);
  session.logout();
});
