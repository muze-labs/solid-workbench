import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { oldm, prefixes } from '@muze-labs/solid-app-data';
import {
  contactListLabel,
  contactSortKey,
  familyNameSortHead
} from '../packages/solid-profile/src/index.mjs';
import { loadPhotoUrl, PHOTO_MEDIA_TYPES } from '../packages/solid-profile/src/photo.mjs';
import { acceptHint, entryMediaType, matchesAccept } from '../apps/files/src/data.mjs';
import { LinkedAddressBook } from '../apps/people/src/linked-address-book.mjs';
import {
  confirmBookChange,
  prepareBookChange
} from '../apps/people/src/address-book-changes.mjs';
import { solidPeopleEditing } from '../apps/people/src/components/contact-editing.mjs';
import { solidPeopleOrganizations } from '../apps/people/src/components/people-organizations.mjs';
import { templateText } from '../scripts/templates.mjs';

function parseNode(turtle, id = 'https://example.test/card#me') {
  const graph = oldm
    .context({ prefixes })
    .parse(turtle, id.split('#')[0], 'text/turtle');
  return graph.get(id);
}

test('familyNameSortHead sorts from first capital letter with clean fallbacks', () => {
  assert.equal(familyNameSortHead('van Slooten'), 'Slooten, van');
  assert.equal(familyNameSortHead('de Vries'), 'Vries, de');
  assert.equal(familyNameSortHead('van der Berg'), 'Berg, van der');
  assert.equal(familyNameSortHead("'t Hooft"), "Hooft, 't");
  assert.equal(familyNameSortHead('von Neumann'), 'Neumann, von');
  assert.equal(familyNameSortHead("d'Angelo"), "Angelo, d'");
  assert.equal(familyNameSortHead('al-Mansoor'), 'Mansoor, al-');
  assert.equal(familyNameSortHead("O'Brien"), "O'Brien");
  assert.equal(familyNameSortHead('McDonald'), 'McDonald');
  assert.equal(familyNameSortHead('van slooten'), 'van slooten');
  assert.equal(familyNameSortHead('田中'), '田中');
});

test('contactSortKey places van Slooten under S while keeping full label and leaving brand names alone', () => {
  const dutch = parseNode(`
    @prefix vcard: <http://www.w3.org/2006/vcard/ns#> .
    <#me> a vcard:Individual ;
      vcard:hasName [ vcard:given-name "Auke" ; vcard:family-name "van Slooten" ] .
  `);
  assert.equal(contactListLabel(dutch), 'van Slooten, Auke');
  assert.equal(contactSortKey(dutch), 'Slooten, van, Auke');

  const brand = parseNode(`
    @prefix vcard: <http://www.w3.org/2006/vcard/ns#> .
    <#me> a vcard:Organization ;
      vcard:fn "eBay" .
  `);
  assert.equal(contactListLabel(brand), 'eBay');
  assert.equal(contactSortKey(brand), 'eBay');

  const namedAndSplit = parseNode(`
    @prefix vcard: <http://www.w3.org/2006/vcard/ns#> .
    <#me> a vcard:Individual ;
      vcard:fn "Auke van Slooten" ;
      vcard:hasName [ vcard:given-name "Auke" ; vcard:family-name "van Slooten" ] .
  `);
  assert.equal(contactListLabel(namedAndSplit), 'Auke van Slooten');
  assert.equal(contactSortKey(namedAndSplit), 'Auke van Slooten');
});

test('photoUrl uses the authenticated session client for private Pod photos', async () => {
  const pngBytes = Uint8Array.from([137, 80, 78, 71]);
  const calls = [];
  const session = {
    disconnected: false,
    perform: (operation) => operation(),
    client: {
      async get(url, options) {
        calls.push({ url, accept: options?.headers?.Accept });
        return new Response(pngBytes, {
          status: 200,
          headers: { 'Content-Type': 'image/png; charset=binary' }
        });
      }
    }
  };
  let rememberedBlob = null;
  const objectUrl = await loadPhotoUrl(
    'https://pod.example/photos/avatar.png',
    (blob) => {
      rememberedBlob = blob;
    },
    session
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://pod.example/photos/avatar.png');
  assert.equal(calls[0].accept, 'image/*');
  assert.ok(rememberedBlob instanceof Blob);
  assert.match(objectUrl, /^blob:/);
  URL.revokeObjectURL(objectUrl);
});

test('Files picker template expands location.html and omits internal requester line', async () => {
  const compiled = await templateText(
    new URL('../apps/files/src/picker.html', import.meta.url).pathname
  );
  assert.equal(
    compiled.includes('{{include:./location.html}}'),
    false,
    'picker template must expand location.html'
  );
  assert.equal(
    compiled.includes('muze-solid-files-location'),
    true,
    'picker template includes rendered location breadcrumbs'
  );
  assert.equal(
    compiled.includes('Requested by'),
    false,
    'picker template omits internal Requested by UUID line'
  );
  const pickerModule = await readFile(
    new URL('../apps/files/src/components/resource-picker.mjs', import.meta.url),
    'utf8'
  );
  assert.match(pickerModule, /picker\.html\?template/);
});

test('Files accept filter allows folders and matching images and rejects Turtle files', () => {
  const folder = { type: 'folder', name: 'pictures', url: 'https://pod.example/pictures/' };
  const pngByIana = {
    type: 'file',
    name: 'avatar',
    resource: {
      'http://purl.org/dc/terms/format': {
        id: 'http://www.w3.org/ns/iana/media-types/image/png#Resource'
      }
    }
  };
  const jpgByName = { type: 'file', name: 'portrait.JPG' };
  const ttlByIana = {
    type: 'file',
    name: 'card.ttl',
    resource: {
      'http://purl.org/dc/terms/format': {
        id: 'http://www.w3.org/ns/iana/media-types/text/turtle#Resource'
      }
    }
  };
  const ttlByName = { type: 'file', name: 'notes.ttl' };
  assert.equal(entryMediaType(pngByIana), 'image/png');
  assert.equal(entryMediaType(ttlByIana), 'text/turtle');
  assert.equal(matchesAccept(folder, PHOTO_MEDIA_TYPES), true);
  assert.equal(matchesAccept(pngByIana, PHOTO_MEDIA_TYPES), true);
  assert.equal(matchesAccept(jpgByName, PHOTO_MEDIA_TYPES), true);
  assert.equal(matchesAccept(ttlByIana, PHOTO_MEDIA_TYPES), false);
  assert.equal(matchesAccept(ttlByName, PHOTO_MEDIA_TYPES), false);
  assert.equal(acceptHint(PHOTO_MEDIA_TYPES), 'Choose an image file.');
});

test('organisation input does not commit on focusout and collects known organisations', () => {
  const listeners = new Map();
  let committed = 0;
  let closed = 0;
  const fakeInput = {
    value: 'Mu',
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
    closest() {
      return null;
    }
  };
  const view = {
    data: { solidPeopleOrganizationSuggestions: [], solidPeopleOrgListVisibility: { hidden: '' } },
    runtime: {
      host: {
        run() {
          committed += 1;
        }
      }
    },
    actions: {
      solidPeopleFilterOrgSuggestions() {},
      solidPeopleCloseOrgSuggestions() {
        closed += 1;
      },
      solidPeopleCommitOrganization() {
        committed += 1;
      }
    }
  };
  solidPeopleOrganizations.behaviors.solidPeopleOrganizationInput.call(view, fakeInput);
  listeners.get('focusout')({ relatedTarget: null });
  assert.equal(committed, 0, 'focusout must not create an organisation before Done');
  assert.equal(closed, 1);
});

test('LinkedAddressBook bypasses browser HTTP cache on syncCard and syncBook continues past one conflict', async () => {
  const owner = 'https://owner.example/#me';
  const bookUrl = 'https://pod.example/book/index.ttl#this';
  const cardUrl = 'https://pod.example/book/person.ttl';
  const cardId = cardUrl + '#this';
  const saved = new Map();
  const cache = (_name, { key }) => ({
    load: async () => saved.get(key),
    save: async (value) => saved.set(key, value)
  });
  const prefix = '@prefix v: <http://www.w3.org/2006/vcard/ns#>. ';
  const bodies = new Map([
    [bookUrl.split('#')[0], prefix + '<#this> a v:AddressBook; v:nameEmailIndex <people.ttl>.'],
    ['https://pod.example/book/people.ttl', prefix + '<person.ttl#this> v:fn "Jay"; v:inAddressBook <index.ttl#this>.'],
    [cardUrl, prefix + '<#this> a v:Individual; v:fn "Jay".']
  ]);
  const getCalls = [];
  let etag = '"v1"';
  const session = {
    webId: owner,
    disconnected: false,
    perform: (op) => op(),
    sendAsUser: async (send) => ({ result: await send(session.client), asUser: true }),
    client: {
      async get(url, options) {
        getCalls.push({ url, cache: options?.cache });
        return new Response(bodies.get(url), {
          status: 200,
          headers: { 'Content-Type': 'text/turtle', ETag: etag }
        });
      },
      async put(url, options) {
        bodies.set(url, options.body);
        etag = '"v2"';
        return new Response(null, { status: 204, headers: { ETag: etag } });
      }
    }
  };
  const book = new LinkedAddressBook(owner, bookUrl, cache);
  await book.open(session);
  await book.card(cardId, session);
  await book.stageCard(cardId, { role: 'Tester' });
  assert.equal(await book.syncCard(cardId, session), true);
  assert.equal(
    getCalls.at(-1).cache,
    'reload',
    'syncCard must bypass browser HTTP cache to avoid false conflicts after PUT'
  );
  assert.equal(getCalls[0].cache, 'no-cache');

  // Verify solidPeopleSyncBook continues syncing card B even if card A fails.
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { onLine: true }
  });
  const synced = [];
  const notifications = [];
  const fakeBook = {
    owner,
    pendingCards: new Map([
      ['urn:a', { indexed: false }],
      ['urn:b', { indexed: false }]
    ]),
    async syncCard(id) {
      if (id === 'urn:a') {
        throw new Error('people: This card changed on the Pod.');
      }
      synced.push(id);
      this.pendingCards.delete(id);
      return true;
    }
  };
  const view = {
    runtime: {
      host: {
        session,
        notify(text) {
          notifications.push(text);
        }
      }
    },
    actions: {
      solidPeoplePendingStatus() {}
    }
  };
  try {
    await solidPeopleEditing.actions.solidPeopleSyncBook.call(view, fakeBook);
  }
  finally {
    if (previousNavigator) {
      Object.defineProperty(globalThis, 'navigator', previousNavigator);
    }
    else {
      delete globalThis.navigator;
    }
  }
  assert.deepEqual(synced, ['urn:b']);
  assert.equal(notifications.length, 1);
  assert.match(notifications[0], /changed on the Pod/);
});

test('solidPeopleBookColour assigns distinct colours across multiple address books even on hash collisions', async () => {
  const { solidPeopleList } = await import('../apps/people/src/components/contact-list.mjs');
  const books = Array.from({ length: 11 }, (_, i) => ({
    url: `https://pod.example/book-${i}/index.ttl#this`
  }));
  const view = {
    runtime: {
      linkedBook: null,
      solidPeopleExtraBooks: new Map(books.map((book) => [book.url, book])),
      host: { preferences: { accent: 'blue' } }
    }
  };
  const colours = [null, ...books.slice(0, 10)].map(
    (book) => solidPeopleList.actions.solidPeopleBookColour.call(view, book).class
  );
  assert.equal(new Set(colours).size, 11);
});

test('deleting a Pod contact succeeds even when it has a pending local draft after reload', async () => {
  const owner = 'https://owner.example/#me';
  const bookUrl = 'https://pod.example/book/index.ttl#this';
  const peopleUrl = 'https://pod.example/book/people.ttl';
  const cardUrl = 'https://pod.example/book/person.ttl';
  const metaUrl = 'https://pod.example/book/.meta';
  const cardId = cardUrl + '#this';
  const saved = new Map();
  const cache = (_name, { key }) => ({
    load: async () => saved.get(key),
    save: async (value) => saved.set(key, value)
  });
  const prefix = '@prefix v: <http://www.w3.org/2006/vcard/ns#>. ';
  const docs = new Map([
    [bookUrl.split('#')[0], prefix + '<#this> a v:AddressBook; v:nameEmailIndex <people.ttl>.'],
    [peopleUrl, prefix + '<person.ttl#this> v:fn "Mu"; v:inAddressBook <index.ttl#this>.'],
    [cardUrl, prefix + '<#this> a v:Organization; v:fn "Mu".'],
    [metaUrl, '']
  ]);
  const session = {
    webId: owner,
    disconnected: false,
    perform: (op) => op(),
    sendAsUser: async (send) => ({ result: await send(session.client), asUser: true }),
    client: {
      async head(url) {
        return new Response(null, {
          status: 200,
          headers: { Link: `<${metaUrl}>; rel="describedby"` }
        });
      },
      async get(url) {
        const body = docs.get(url);
        return new Response(body ?? '', {
          status: body === undefined ? 404 : 200,
          headers: {
            'Content-Type': 'text/turtle',
            ETag: '"v1"',
            Link: `<${metaUrl}>; rel="describedby"`
          }
        });
      },
      async put(url, options) {
        docs.set(url, options.body);
        return new Response(null, { status: 204, headers: { ETag: '"v2"' } });
      }
    }
  };
  const book = new LinkedAddressBook(owner, bookUrl, cache);
  await book.open(session);
  await book.card(cardId, session);
  // Stage a local unsynced draft so openedSources differs from the Pod card.
  await book.stageCard(cardId, { notes: 'local unsynced edit' });
  assert.equal(book.pendingCards.has(cardId), true);

  const plan = await prepareBookChange(book, cardId, {}, session, {
    deleting: true
  });
  await confirmBookChange(book, plan, session);
  assert.equal(book.members.has(cardId), false);
  assert.equal(book.pendingCards.has(cardId), false);
  assert.match(docs.get(metaUrl), /deleted/);
});

test('deleting a contact from a single-file addressbook.ttl removes membership and marks the contact deleted without touching other contacts', async () => {
  const owner = 'https://owner.example/#me';
  const fileUrl = 'https://pod.example/addressbook.ttl';
  const bookUrl = fileUrl + '#this';
  const jayId = fileUrl + '#jay';
  const aukeId = fileUrl + '#auke';
  const saved = new Map();
  const cache = (_name, { key }) => ({
    load: async () => saved.get(key),
    save: async (value) => saved.set(key, value)
  });
  const prefix = '@prefix v: <http://www.w3.org/2006/vcard/ns#>. ';
  let body =
    prefix +
    '<#this> a v:AddressBook. ' +
    '<#jay> a v:Individual; v:fn "Jay"; v:inAddressBook <#this>. ' +
    '<#auke> a v:Individual; v:fn "Auke"; v:inAddressBook <#this>.';
  const session = {
    webId: owner,
    disconnected: false,
    perform: (op) => op(),
    sendAsUser: async (send) => ({ result: await send(session.client), asUser: true }),
    client: {
      async get(url) {
        assert.equal(url, fileUrl);
        return new Response(body, {
          status: 200,
          headers: { 'Content-Type': 'text/turtle', ETag: '"v1"' }
        });
      },
      async put(url, options) {
        assert.equal(url, fileUrl);
        body = options.body;
        return new Response(null, { status: 204, headers: { ETag: '"v2"' } });
      }
    }
  };
  const book = new LinkedAddressBook(owner, bookUrl, cache);
  await book.open(session);
  await book.card(jayId, session);
  const plan = await prepareBookChange(book, jayId, {}, session, {
    deleting: true
  });
  assert.equal(plan.tombstone, null);
  await confirmBookChange(book, plan, session);
  assert.equal(book.members.has(jayId), false);
  assert.equal(book.members.has(aukeId), true);
  assert.match(body, /<#jay>[\s\S]*deleted/);
  assert.match(body, /<#auke>[\s\S]*inAddressBook/);
});
