import test from 'node:test';
import assert from 'node:assert/strict';
import { LinkedAddressBook } from '../apps/people/src/linked-address-book.mjs';
import {
  prepareBookChange,
  confirmBookChange,
  unsafeDocuments
} from '../apps/people/src/address-book-changes.mjs';
import {
  loadDocument,
  saveDocument
} from '../packages/solid-app-data/src/index.mjs';
import { StateGraph } from '../packages/solid-app-data/src/state-rdf.mjs';

const base = 'https://pod.example/book/';
const owner = 'https://owner.example/#me';
const bookId = base + 'index.ttl#this';
const cardId = base + 'people/ada.ttl#this';
const card = base + 'people/ada.ttl';
const index = base + 'people.ttl';
const meta = base + 'people/.meta';
const prefix = '@prefix v: <http://www.w3.org/2006/vcard/ns#>. ';

// A Pod like Community Solid Server: documents have strong ETags, but the
// folder description (.meta) has none. acceptPatch says whether it takes
// Solid N3 Patch.
function pod({ acceptPatch }) {
  const bodies = new Map([
    [base + 'index.ttl', prefix + '<#this> a v:AddressBook; v:nameEmailIndex <people.ttl>.'],
    [index, prefix + '<people/ada.ttl#this> v:inAddressBook <index.ttl#this>; v:fn "Ada".'],
    [card, prefix + '<#this> a v:Individual; v:fn "Ada".'],
    [meta, '']
  ]);
  const requests = [];
  const cached = new Map();
  const cache = (_name, { key }) => ({
    load: async () => cached.get(key),
    save: async (body) => cached.set(key, body)
  });
  const headers = (url) => ({
    ...(url === meta ? {} : { ETag: '"one"' }),
    ...(url === meta && acceptPatch ? { 'Accept-Patch': 'text/n3' } : {})
  });
  const session = {
    webId: owner,
    perform: (operation) => operation(),
    signedIn: true,
    sendAsUser: async (send) => ({ result: await send(session.client), asUser: true }),
    client: {
      head: async () =>
        new Response(null, { headers: { Link: '<.meta>; rel="describedby"' } }),
      get: async (url) =>
        new Response(bodies.get(url), {
          status: bodies.has(url) ? 200 : 404,
          headers: headers(url)
        }),
      put: async (url, options) => {
        requests.push({ method: 'PUT', url, headers: options.headers });
        bodies.set(url, options.body);
        return new Response(null, { status: 204 });
      },
      patch: async (url, options) => {
        requests.push({ method: 'PATCH', url, body: options.body });
        return new Response(null, { status: 205 });
      }
    }
  };
  return { book: new LinkedAddressBook(owner, bookId, cache), session, requests };
}

async function reviewDeletion(fixture) {
  await fixture.book.open(fixture.session);
  await fixture.book.card(cardId, fixture.session);
  return prepareBookChange(fixture.book, cardId, {}, fixture.session, {
    deleting: true
  });
}

test('a delete marks an ETag-less folder description with N3 Patch, without asking', async () => {
  const fixture = pod({ acceptPatch: true });
  const plan = await reviewDeletion(fixture);
  assert.deepEqual(unsafeDocuments(plan), []);
  await confirmBookChange(fixture.book, plan, fixture.session);
  const patch = fixture.requests.find((item) => item.method === 'PATCH');
  assert.equal(patch.url, meta);
  assert.match(patch.body, /solid:inserts \{\s*<https:\/\/pod.example\/book\/people\/ada.ttl> lm:deleted/);
  assert.doesNotMatch(patch.body, /solid:deletes/);
  const put = fixture.requests.find((item) => item.url === index);
  assert.equal(put.headers['If-Match'], '"one"', 'the index stays protected');
  assert.equal(fixture.book.members.has(cardId), false);
});

test('without ETag or N3 Patch a delete needs the user to allow unsafe writes', async () => {
  const fixture = pod({ acceptPatch: false });
  const plan = await reviewDeletion(fixture);
  assert.deepEqual(unsafeDocuments(plan).map((doc) => doc.url), [meta]);
  await assert.rejects(
    confirmBookChange(fixture.book, plan, fixture.session),
    /0 document updates confirmed/
  );
  assert.deepEqual(fixture.requests, [], 'nothing is written unasked');
  const again = await reviewDeletion(fixture);
  await confirmBookChange(fixture.book, again, fixture.session, {
    unsafeWrites: true
  });
  const put = fixture.requests.find((item) => item.url === meta);
  assert.equal(put.headers['If-Match'], undefined);
  assert.equal(fixture.book.members.has(cardId), false);
});

test('an unconditional save still refuses a document that changed since it was read', async () => {
  const url = 'https://pod.example/doc.ttl';
  let body = '<#a> <urn:p> "one".';
  const requests = [];
  const client = {
    get: async () => new Response(body),
    put: async (_url, options) => {
      requests.push(options.headers);
      return new Response(null, { status: 204 });
    }
  };
  const read = await loadDocument(client, url);
  const draft = { ...read, graph: new StateGraph('<#a> <urn:p> "two".', url) };
  await assert.rejects(saveDocument(client, draft), { code: 'validator_missing' });
  await saveDocument(client, draft, { unconditional: true });
  assert.equal(requests.at(-1)['If-Match'], undefined);
  body = '<#a> <urn:p> "changed elsewhere".';
  await assert.rejects(saveDocument(client, draft, { unconditional: true }), {
    code: 'document_conflict'
  });
});
