import test from 'node:test';
import assert from 'node:assert/strict';
import { LinkedAddressBook } from '../apps/people/src/linked-address-book.mjs';
import { newBookCard } from '../apps/people/src/phone-import.mjs';
import {
  contactWebIds,
  readProfile
} from '../packages/solid-profile/src/index.mjs';

const base = 'https://pod.example/book/';
const owner = 'https://owner.example/#me';
const bookId = base + 'index.ttl#this';
const cardId = base + 'people/ada.ttl#this';
const prefix = '@prefix v: <http://www.w3.org/2006/vcard/ns#>. ';
function fixture() {
  const bodies = new Map([
    [
      base + 'index.ttl',
      prefix + '<#this> a v:AddressBook; v:nameEmailIndex <people.ttl>.'
    ],
    [
      base + 'people.ttl',
      prefix +
        '<people/ada.ttl#this> v:inAddressBook <index.ttl#this>; v:fn "Ada".'
    ],
    [
      base + 'people/ada.ttl',
      prefix +
        '<#this> a v:Individual; v:fn "Ada"; v:url [a v:WebID; v:value "https://ada.example/#me"]; <urn:extra> "Bewaar"@nl.'
    ]
  ]);
  const cached = new Map();
  const writes = [];
  const cache = (_name, { key }) => ({
    load: async () => cached.get(key),
    save: async (body) => cached.set(key, body)
  });
  const session = {
    webId: owner,
    perform: (operation) => operation(),
    // A session without an issuer: every request is the user's own.
    signedIn: true,
    sendAsUser: async (send) => ({
      result: await send(session.client), asUser: session.signedIn
    }),
    client: {
      head: async () => new Response(null),
      get: async (url) =>
        new Response(bodies.get(url), {
          status: bodies.has(url) ? 200 : 404,
          headers: { ETag: '"one"' }
        }),
      put: async (url, options) => {
        assert.equal(options.headers['If-Match'], '"one"');
        writes.push(url);
        bodies.set(url, options.body);
        return new Response(null, { status: 204 });
      }
    }
  };
  return {
    book: new LinkedAddressBook(owner, bookId, cache),
    session,
    cache,
    bodies,
    writes
  };
}
test('linked book opens the people index, edits the card offline and preserves its other data', async () => {
  const { book, session, cache, bodies, writes } = fixture();
  await book.open(session);
  assert.deepEqual([...book.members.keys()], [cardId]);
  assert.deepEqual(contactWebIds(await book.card(cardId, session)), [
    'https://ada.example/#me'
  ]);
  assert.equal(
    await book.saveCard(cardId, { notes: 'Local change' }, null),
    false
  );
  const reopened = new LinkedAddressBook(owner, bookId, cache);
  await reopened.open(null);
  assert.equal(
    readProfile(await reopened.card(cardId, null)).notes,
    'Local change'
  );
  assert.equal(
    await reopened.saveCard(cardId, { notes: 'Local change' }, session),
    true
  );
  assert.deepEqual(writes, [base + 'people/ada.ttl']);
  assert.match(bodies.get(writes[0]), /"Bewaar"@nl/);
  assert.deepEqual(contactWebIds(await reopened.card(cardId, session)), [
    'https://ada.example/#me'
  ]);
  await assert.rejects(
    new LinkedAddressBook('https://other.example', bookId, cache).open(null),
    /unavailable offline/
  );
});
test('a conflicting contact edit survives the failed save and offline reopen', async () => {
  const { book, session, cache, bodies } = fixture();
  await book.open(session);
  await book.card(cardId, session);
  const url = base + 'people/ada.ttl';
  bodies.set(url, bodies.get(url) + '\n<#this> <urn:remote> "new".');
  await assert.rejects(
    book.saveCard(cardId, { notes: 'My edit' }, session),
    /changed on the Pod/
  );
  assert.match(bodies.get(url), /urn:remote/);
  const reopened = new LinkedAddressBook(owner, bookId, cache);
  await reopened.open(null);
  assert.equal(readProfile(await reopened.card(cardId, null)).notes, 'My edit');
});

test('group confirmation rechecks membership and only writes reviewed groups and the card', async () => {
  const { prepareBookChange, confirmBookChange } = await import(
    '../apps/people/src/address-book-changes.mjs'
  );
  const { book, session, bodies, writes } = fixture();
  const group = base + 'groups/team.ttl';
  bodies.set(
    base + 'index.ttl',
    bodies.get(base + 'index.ttl') + '\n<#this> v:groupIndex <groups.ttl>.'
  );
  bodies.set(
    base + 'groups.ttl',
    prefix + '<index.ttl#this> v:includesGroup <groups/team.ttl#this>.'
  );
  bodies.set(
    group,
    prefix +
      '<#this> a v:Group; v:fn "Team"; v:hasMember <../people/ada.ttl#this>, <urn:other>.'
  );
  await book.open(session);
  await book.card(cardId, session);
  const edits = { webId: 'https://work.example/#ada' };
  const first = await prepareBookChange(book, cardId, edits, session);
  assert.deepEqual(writes, []);
  assert.deepEqual(first.groups, [
    {
      name: 'Team',
      url: group + '#this',
      added: edits.webId,
      removed: cardId
    }
  ]);
  bodies.set(group, bodies.get(group) + '\n<#this> <urn:extra> "new".');
  await assert.rejects(
    confirmBookChange(book, first, session),
    /Review the affected groups again/
  );
  assert.deepEqual(writes, []);
  const reviewed = await prepareBookChange(book, cardId, edits, session);
  await confirmBookChange(book, reviewed, session);
  assert.deepEqual(writes, [group, base + 'people/ada.ttl']);
  assert.match(bodies.get(group), /urn:other/);
  assert.match(bodies.get(group), /urn:extra/);
  assert.deepEqual(contactWebIds(book.cards.get(cardId)), [edits.webId]);
});

test('phone vCards import into a linked book, retain typed numbers and safely retry an interrupted index write', async () => {
  const { parsePhoneContacts, importLinkedCard } = await import(
    '../apps/people/src/phone-import.mjs'
  );
  const { book, session, bodies } = fixture();
  const [row, other] = await parsePhoneContacts(`BEGIN:VCARD
VERSION:3.0
UID:addressbook-jo
FN:Jo
N:Vos;Jo;;;
TEL;TYPE=CELL:+3101
TEL;TYPE=WORK:+3102
EMAIL:jo@example.org
ADR;TYPE=home:;;Road;Town;;123;NL
X-PRIVATE-LABEL:original
END:VCARD
BEGIN:VCARD
VERSION:4.0
FN:Ray
END:VCARD`);
  assert.equal(other.label, 'Ray');
  assert.match(row.skipped, /X-PRIVATE-LABEL/);
  await book.open(session);
  const writes = [];
  let fail = true;
  session.client.put = async (url, options) => {
    if (url === base + 'people.ttl' && fail) {
      fail = false;
      return new Response(null, { status: 412 });
    }
    assert.equal(
      options.headers[bodies.has(url) ? 'If-Match' : 'If-None-Match'],
      bodies.has(url) ? '"one"' : '*'
    );
    bodies.set(url, options.body);
    writes.push(url);
    return new Response(null, { status: 204 });
  };
  await assert.rejects(importLinkedCard(book, row, session), /changed/);
  await importLinkedCard(book, row, session);
  await importLinkedCard(book, row, session);
  assert.equal(writes.length, 2);
  await book.open(session);
  const card = await book.card(writes[0] + '#this', session);
  assert.deepEqual(readProfile(card).phone.split('\n').sort(), [
    '+3101',
    '+3102'
  ]);
  assert.equal(readProfile(card).webId, '');
});

test('reviewed deletion removes group membership, tombstones the dedicated document and retries index failure', async () => {
  const { prepareBookChange, confirmBookChange } = await import(
    '../apps/people/src/address-book-changes.mjs'
  );
  const { book, session, bodies, writes } = fixture();
  const root = base + 'index.ttl',
    team = base + 'team',
    meta = base + 'people/description';
  const card = base + 'people/ada.ttl',
    index = base + 'people.ttl';
  const unchanged = bodies.get(card);
  bodies.set(root, bodies.get(root) + ' <#this> v:includesGroup <team#this>.');
  bodies.set(
    team,
    prefix +
      '<#this> v:fn "Team"; v:hasMember <people/ada.ttl#this>, <urn:other>. <people/ada.ttl#this> v:fn "Ada".'
  );
  bodies.set(meta, '<urn:other> <urn:unknown> "bewaar"@nl.');
  session.client.head = async (url) => {
    assert.equal(url, base + 'people/');
    return new Response(null, {
      headers: { Link: '<description>; rel="describedby"' }
    });
  };
  await book.open(session);
  await book.card(cardId, session);
  const review = () =>
    prepareBookChange(book, cardId, {}, session, { deleting: true });
  const plan = await review();
  assert.equal(plan.tombstone.url, meta);
  assert.deepEqual(
    plan.groups.map((item) => item.url),
    [team + '#this']
  );
  assert.deepEqual(writes, []);
  const save = session.client.put;
  session.client.put = (url, options) =>
    url === index ? new Response(null, { status: 412 }) : save(url, options);
  await assert.rejects(
    confirmBookChange(book, plan, session),
    /2 document updates confirmed/
  );
  assert.deepEqual(writes, [team, meta]);
  assert.match(bodies.get(meta), /deleted/);
  assert.match(bodies.get(meta), /bewaar/);
  assert.match(bodies.get(team), /urn:other/);
  assert.equal(bodies.get(card), unchanged);
  session.client.put = save;
  const retry = await review();
  assert.equal(retry.groups.length, 0);
  await confirmBookChange(book, retry, session);
  assert.deepEqual(writes, [team, meta, index]);
  assert.equal(book.members.size, 0);
  assert.equal(bodies.get(card), unchanged);
});

test('explicit membership review adds and removes a typed WebID without changing its card', async () => {
  const { prepareBookChange, confirmBookChange } = await import(
    '../apps/people/src/address-book-changes.mjs'
  );
  const { book, session, bodies, writes } = fixture();
  const root = base + 'index.ttl',
    team = base + 'group.ttl';
  bodies.set(
    root,
    bodies.get(root) + ' <#this> v:includesGroup <group.ttl#team>.'
  );
  bodies.set(team, prefix + '<#team> a v:Group; v:fn "Team".');
  await book.open(session);
  await book.card(cardId, session);
  const person = 'https://ada.example/#me';
  for (const include of [true, false]) {
    const list = await prepareBookChange(book, cardId, {}, session, {
      listGroups: true
    });
    assert.equal(list.choices[0].included, !include);
    const memberships = new Map([[team + '#team', include]]);
    const plan = await prepareBookChange(book, cardId, {}, session, {
      memberships
    });
    assert.equal(plan.groups[0][include ? 'added' : 'removed'], person);
    await confirmBookChange(book, plan, session);
  }
  assert.deepEqual(writes, [team, team]);
  assert.doesNotMatch(bodies.get(team), /ada/);
});

test('a configured people index resolves to the native address book before ordinary synchronization', async () => {
  const { configuredAddressBook } = await import(
    '../apps/people/src/linked-address-book.mjs'
  );
  const { session } = fixture();
  assert.equal(
    await configuredAddressBook(session, base + 'people.ttl'),
    bookId
  );
  assert.equal(await configuredAddressBook(session, bookId), bookId);
  assert.equal(
    await configuredAddressBook(session, base + 'new.ttl'),
    undefined
  );
});

test('missing tombstone destination or another identifiable person in the card stops deletion before any write', async () => {
  const { prepareBookChange } = await import(
    '../apps/people/src/address-book-changes.mjs'
  );
  const { book, session, bodies, writes } = fixture();
  await book.open(session);
  await book.card(cardId, session);
  await assert.rejects(
    prepareBookChange(book, cardId, {}, session, { deleting: true }),
    /advertise/
  );
  const url = base + 'people/ada.ttl';
  bodies.set(url, bodies.get(url) + ' <#second> v:fn "Another person".');
  await book.card(cardId, session);
  await assert.rejects(
    prepareBookChange(book, cardId, {}, session, { deleting: true }),
    /dedicated/
  );
  assert.deepEqual(writes, []);
});

test('discover registered books from both indexes and registered containers', async () => {
  const { discoverAddressBooks } = await import('../apps/people/src/discover-address-books.mjs');
  const { session, bodies, writes } = fixture();
  const solid = '@prefix s: <http://www.w3.org/ns/solid/terms#>. ';
  const profile = owner.split('#')[0];
  bodies.set(profile, solid + '<#me> s:publicTypeIndex <public>; <http://www.w3.org/ns/pim/space#preferencesFile> <prefs>.');
  bodies.set(profile + 'prefs', solid + '<#other> s:privateTypeIndex <unrelated>. <' + owner + '> s:privateTypeIndex <private>.');
  bodies.set(profile + 'public', solid + prefix +
    '[] a s:TypeRegistration; s:forClass v:AddressBook; s:instance <' + bookId + '>.' +
    '[] s:forClass v:Individual; s:instance <unrelated>.');
  bodies.set(profile + 'private', solid + prefix +
    '<#both> s:forClass v:AddressBook; s:instance <' + base + 'index.ttl>; s:instanceContainer <books/>.');
  bodies.set(profile + 'books/', '<> <http://www.w3.org/ns/ldp#contains> <work>, <other>.');
  bodies.set(profile + 'books/work', prefix + '<#address> a v:AddressBook; <http://purl.org/dc/elements/1.1/title> "Work".');
  bodies.set(profile + 'books/other', prefix + '<#other> a v:Group.');
  const seen = [];
  const get = session.client.get;
  session.client.get = (url) => { seen.push(url); return get(url); };
  const { books, incomplete } = await discoverAddressBooks(session);
  assert.equal(incomplete, false);
  assert.deepEqual(books, [
    { id: bookId, label: 'Address book' },
    { id: profile + 'books/work#address', label: 'Work' }
  ]);
  assert.equal(seen.filter((url) => url === base + 'index.ttl').length, 1);
  assert.ok(!seen.includes(profile + 'unrelated'));
  assert.ok(!seen.includes(base + 'people.ttl'));
  bodies.delete(profile + 'private');
  assert.deepEqual(await discoverAddressBooks(session),
    { books: books.slice(0, 1), incomplete: true });
  bodies.set(profile, prefix + '<#me> v:fn "Owner without registered books".');
  assert.deepEqual(await discoverAddressBooks(session),
    { books: [], incomplete: false });
  assert.deepEqual(writes, []);
});

test('contact collections preserve native book and card identities and cache discovery by account', async () => {
  const { discoverContactCollections } = await import(
    '../apps/people/src/discover-address-books.mjs'
  );
  const owner = 'https://pod.example/profile/card#me';
  const root = 'https://pod.example/';
  const book = root + 'book/index.ttl#this';
  const contact = root + 'colleague.ttl#person';
  const solid = '@prefix s: <http://www.w3.org/ns/solid/terms#>. ';
  const bodies = new Map([
    [root + 'profile/card', solid +
      '<#me> s:publicTypeIndex </public>; ' +
      '<http://www.w3.org/ns/pim/space#preferencesFile> </prefs>.'],
    [root + 'prefs', solid + '<' + owner + '> s:privateTypeIndex </private>.'],
    [root + 'public', solid + prefix +
      '[] s:forClass v:AddressBook; s:instance </book/index.ttl#this>. ' +
      '[] s:forClass v:Individual; s:instance </colleague.ttl#person>.'],
    [root + 'private', solid + prefix +
      '[] s:forClass v:AddressBook; s:instance </book/index.ttl#this>. ' +
      '[] s:forClass v:Individual; s:instance </colleague.ttl#person>.'],
    [root + 'book/index.ttl', prefix + '<#this> a v:AddressBook; v:fn "Team".'],
    [root + 'colleague.ttl', prefix +
      '<#person> a v:Individual; v:fn "Linked Colleague".']
  ]);
  const copies = new Map();
  const cache = (url) => ({
    load: async () => copies.get(owner + '\n' + url),
    save: async (source) => copies.set(owner + '\n' + url, source)
  });
  const reads = [];
  const session = {
    webId: owner,
    perform: (operation, options) => {
      assert.deepEqual(options, { interactive: false });
      return operation();
    },
    client: {
      get(url) {
        reads.push(url);
        return new Response(bodies.get(url));
      }
    }
  };
  const online = await discoverContactCollections({ owner, session, cache });
  assert.deepEqual(online, {
    books: [{ id: book, label: 'Team' }],
    contacts: [{ id: contact, kind: 'item', label: 'Linked Colleague' }],
    incomplete: false
  });
  assert.equal(reads.length, new Set(reads).size);
  assert.deepEqual(await discoverContactCollections({ owner, cache }), {
    ...online, incomplete: true
  });
  assert.deepEqual(await discoverContactCollections({
    owner: 'https://other.example/#me', cache
  }), { books: [], contacts: [], incomplete: true });
});

test('an offline identity edit survives reopening and waits for explicit group review', async () => {
  const { book, session, cache, bodies, writes } = fixture();
  const team = base + 'team';
  bodies.set(base + 'index.ttl', bodies.get(base + 'index.ttl') +
    '\n<#this> v:includesGroup <team#this>.');
  bodies.set(team, prefix + '<#this> v:fn "Team"; v:hasMember <' + cardId + '>.');
  await book.open(session);
  await book.card(cardId, session);
  const webId = 'https://new.example/#me';
  await book.stageCard(cardId, { webId, notes: 'Keep this edit too' });
  const reopened = new LinkedAddressBook(owner, bookId, cache);
  await reopened.open(null);
  await reopened.loadCachedCards();
  assert.deepEqual(reopened.pendingCards.get(cardId).webIds, [webId]);
  assert.deepEqual(contactWebIds(reopened.cards.get(cardId)), [webId]);
  assert.equal(await reopened.syncCard(cardId, session), false);
  assert.deepEqual(writes, []);
  const { prepareBookChange, confirmBookChange } = await import(
    '../apps/people/src/address-book-changes.mjs'
  );
  const options = { draft: reopened.pendingCards.get(cardId).draft };
  const plan = await prepareBookChange(reopened, cardId, { webId }, session, options);
  assert.equal(plan.groups.length, 1);
  assert.deepEqual(writes, []);
  await confirmBookChange(reopened, plan, session);
  assert.equal(reopened.pendingCards.size, 0);
  assert.equal(readProfile(reopened.cards.get(cardId)).notes, 'Keep this edit too');
  assert.match(bodies.get(team), /https:\/\/new.example\/#me/);
});

test('a slow Pod write leaves the device free to save a newer edit', async () => {
  const { book, session, bodies } = fixture();
  await book.open(session);
  await book.card(cardId, session);
  await book.stageCard(cardId, { notes: 'First edit' });
  const originalPut = session.client.put;
  const started = Promise.withResolvers();
  const resume = Promise.withResolvers();
  session.client.put = async (...args) => {
    started.resolve();
    await resume.promise;
    return originalPut(...args);
  };
  const syncing = book.syncCard(cardId, session);
  await started.promise;
  await book.stageCard(cardId, { notes: 'Second edit' });
  assert.equal(readProfile(book.cards.get(cardId)).notes, 'Second edit');
  resume.resolve();
  assert.equal(await syncing, false);
  assert.equal(await book.syncCard(cardId, session), true);
  assert.match(bodies.get(base + 'people/ada.ttl'), /Second edit/);
});

test('reported read-only card access survives reload and can be checked again', async () => {
  const { book, cache, session } = fixture();
  const get = session.client.get;
  session.client.get = async url => {
    const response = await get(url);
    response.headers.set('WAC-Allow', 'public="read", user="read append"');
    return response;
  };
  await book.open(session);
  await book.card(cardId, session);
  assert.equal(book.canEdit(cardId), false);
  const next = new LinkedAddressBook(owner, bookId, cache);
  await next.open(null);
  await next.loadCachedCards();
  await assert.rejects(next.stageCard(cardId, { notes: 'Test' }), /read-only/);
  session.client.head = async () => new Response(null, { headers: { 'WAC-Allow': 'future="unknown", user="read write"' } });
  await next.checkAccess(cardId, session);
  assert.equal(next.canEdit(cardId), true);
});

test('a public card read without the login leaves its access unknown, not read-only', async () => {
  const { book, session } = fixture();
  // The login is unavailable, so the Pod describes an anonymous reader.
  session.signedIn = false;
  const get = session.client.get;
  session.client.get = async (url) => {
    const response = await get(url);
    response.headers.set('WAC-Allow', 'public="read", user="read"');
    return response;
  };
  session.client.head = async () => new Response(null, {
    headers: { 'WAC-Allow': 'public="read", user="read"' }
  });
  await book.open(session);
  await book.card(cardId, session);
  assert.equal(book.canEdit(cardId), true, 'The Pod decides on the write.');
  await book.checkAccess(cardId, session);
  assert.equal(book.canEdit(cardId), true);
});

test('new named organisations and their later edits survive offline reopening', async () => {
  const { newBookCard } = await import('../apps/people/src/phone-import.mjs');
  const { book, session, cache, writes } = fixture();
  await book.open(session);
  const id = await book.createCard(newBookCard('Northlight', 'Organization', 'offline-org'));
  assert.equal(writes.length, 0);
  await book.stageCard(id, { notes: 'Added offline' });
  const reopened = new LinkedAddressBook(owner, bookId, cache);
  await reopened.open(null);
  const node = await reopened.card(id, null);
  assert.equal(readProfile(node).name, 'Northlight');
  assert.equal(readProfile(node).notes, 'Added offline');
  assert([].concat(node.a).includes('http://www.w3.org/2006/vcard/ns#Organization'));
  assert.equal(reopened.pendingCards.get(id).creating, true);
  assert.equal(reopened.newCards.get(id), 'offline-org');
});

test('invalid contact values never enter a book draft', async () => {
  const { book, session, cache } = fixture();
  await book.open(session);
  await book.card(cardId, session);
  for (const edits of [{ email: 'unfinished' }, { phone: 'not-a-number' },
    { website: 'example.test' }]) {
    await assert.rejects(book.stageCard(cardId, edits), /valid|HTTP or HTTPS/);
  }
  assert.equal(book.pendingCards.has(cardId), false);
  const reopened = new LinkedAddressBook(owner, bookId, cache);
  await reopened.open(null);
  assert.equal(readProfile(await reopened.card(cardId, null)).email, '');
});

test('offline creation retries an interrupted index write before uploading later edits', async () => {
  const { newBookCard } = await import('../apps/people/src/phone-import.mjs');
  const { book, session, cache, bodies } = fixture();
  await book.open(session);
  const id = await book.createCard(newBookCard('Northlight', 'Organization', 'retry-org'));
  let interrupt = true;
  const created = [];
  session.client.put = async (url, options) => {
    if (url === base + 'people.ttl' && interrupt) {
      interrupt = false;
      return new Response(null, { status: 412 });
    }
    assert.equal(options.headers[bodies.has(url) ? 'If-Match' : 'If-None-Match'],
      bodies.has(url) ? '"one"' : '*');
    if (!bodies.has(url)) {
      created.push(url);
    }
    bodies.set(url, options.body);
    return new Response(null, { status: 204 });
  };
  await assert.rejects(book.syncCard(id, session), /changed/);
  await book.stageCard(id, { notes: 'Newer local edit' });
  const reopened = new LinkedAddressBook(owner, bookId, cache);
  await reopened.open(null);
  await reopened.card(id, null);
  await reopened.syncCard(id, session);
  assert.deepEqual(created, [id.split('#')[0]]);
  assert.match(bodies.get(id.split('#')[0]), /Newer local edit/);
  assert.match(bodies.get(base + 'people.ttl'), /contact-retry-org.ttl#this/);
  assert.equal(reopened.newCards.size, 0);
  assert.equal(reopened.pendingCards.size, 0);
});

test('deleting a card whose creation is still remembered does not bring it back', async () => {
  const { prepareBookChange, confirmBookChange } = await import(
    '../apps/people/src/address-book-changes.mjs'
  );
  const { book, session, bodies } = fixture();
  await book.open(session);
  const id = await book.createCard(
    newBookCard('Old team', 'Organization', 'old-team')
  );
  // The card reached the Pod and its index, but this device has not yet
  // recorded that the creation finished.
  const card = id.split('#')[0];
  bodies.set(card, await book.cache(card).load());
  bodies.set(
    base + 'people.ttl',
    bodies.get(base + 'people.ttl') +
      ` <${id}> v:inAddressBook <index.ttl#this>; v:fn "Old team".`
  );
  bodies.set(base + 'description', '');
  session.client.head = async () =>
    new Response(null, {
      headers: { Link: '<description>; rel="describedby"' }
    });
  await book.open(session);
  assert(book.newCards.has(id));
  const plan = await prepareBookChange(book, id, {}, session, {
    deleting: true
  });
  await confirmBookChange(book, plan, session);
  assert.equal(book.members.has(id), false);
  assert.equal(book.newCards.has(id), false);
  await book.open(session);
  assert.equal(book.members.has(id), false, 'reopening keeps it deleted');
});
