import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalAccountIndex } from '../packages/solid-app-data/src/local-account-index.mjs';

const alice = 'https://alice.example/profile/card#me';
const bob = 'https://bob.example/profile/card#me';

function device() {
  let turtle = '';
  const source = {
    async load() {
      return turtle;
    },
    async save(text) {
      turtle = text;
    }
  };
  return source;
}

test('The native account index promotes once and preserves known accounts', async () => {
  const source = device();
  const moves = [];
  const data = {
    async exists(owner) {
      return owner === bob;
    },
    async promote(owner, destinations) {
      moves.push({ owner, ...destinations });
    }
  };
  const index = new LocalAccountIndex({ source, data });
  await index.ensurePlaceholder();
  const preferencesUrl = 'https://alice.example/preferences';
  assert.deepEqual(await index.bindAccount(alice, {
    label: 'Alice', preferencesUrl
  }), { promoted: true });
  await index.ensurePlaceholder();
  assert.deepEqual(await index.bindAccount(bob, { label: 'Bob' }),
    { promoted: false });
  assert.deepEqual(await index.bindAccount(alice), { promoted: false });
  assert.deepEqual(moves, [{ owner: alice, preferencesUrl, contactsUrl: undefined }]);
  await index.updateLabel(alice, 'Alice', {
    backgroundColor: '#fcf5ee', highlightColor: '#9a3412'
  });
  const accounts = await new LocalAccountIndex({ source, data }).listAccounts();
  assert.deepEqual(
    new Map(accounts.map(({ webId, label }) => [webId, label])),
    new Map([[alice, 'Alice'], [bob, 'Bob']])
  );
  assert.equal(accounts.find(({ webId }) => webId === alice).backgroundColor, '#fcf5ee');
  assert.equal(accounts.find(({ webId }) => webId === bob).backgroundColor, undefined);
  assert.match(await source.load(), /apps:webId\s+<https:\/\/alice\.example\/profile\/card#me>/);
  assert.doesNotMatch(await source.load(), /rdf:JSON/);
});

test('A partial move is retried for its original WebID before switching', async () => {
  const source = device();
  const moves = [];
  const data = {
    async exists() {
      return false;
    },
    async promote(owner) {
      moves.push(owner);
      if (moves.length === 1) {
        throw new Error('Device storage unavailable');
      }
    }
  };
  const first = new LocalAccountIndex({ source, data });
  await first.ensurePlaceholder();
  await assert.rejects(first.bindAccount(alice), /Device storage unavailable/);
  assert.deepEqual(await first.listAccounts(), []);
  const next = new LocalAccountIndex({ source, data });
  await next.bindAccount(bob);
  assert.deepEqual(moves, [alice, alice, bob]);
  assert.deepEqual((await next.listAccounts()).map(({ webId }) => webId).sort(),
    [alice, bob]);
});
