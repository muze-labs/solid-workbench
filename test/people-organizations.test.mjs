import test from 'node:test';
import assert from 'node:assert/strict';
import { solidPeopleEditing } from '../apps/people/src/components/contact-editing.mjs';
import { solidPeopleOrganizations } from '../apps/people/src/components/people-organizations.mjs';
import { LinkedAddressBook } from '../apps/people/src/linked-address-book.mjs';
import { newBookCard } from '../apps/people/src/phone-import.mjs';
import { organizationLinks } from '../apps/people/src/people-records.mjs';
import { AppState } from '../packages/solid-app-data/src/app-state.mjs';
import { apps } from '../packages/solid-app-data/src/state-rdf.mjs';
import {
  readProfile,
  profileLabel
} from '../packages/solid-profile/src/index.mjs';

const owner = 'https://owner.example/#me';
const url = 'https://pod.example/book/index#this';
const id = 'https://pod.example/book/person#this';
async function fixture(t) {
  const saved = new Map();
  const recovery = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (previous) {
      Object.defineProperty(globalThis, 'localStorage', previous);
    } else {
      delete globalThis.localStorage;
    }
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => recovery.get(key) || null,
      setItem: (key, value) => recovery.set(key, value)
    }
  });
  const cache = (_name, { key }) => ({
    load: async () => saved.get(key),
    save: async (value) => saved.set(key, value)
  });
  const prefix = '@prefix v: <http://www.w3.org/2006/vcard/ns#>. ';
  const bodies = new Map([
    [
      url.split('#')[0],
      prefix + '<#this> a v:AddressBook; v:nameEmailIndex <people>.'
    ],
    [
      'https://pod.example/book/people',
      prefix + '<person#this> v:fn "Ada"; v:inAddressBook <index#this>.'
    ],
    [
      id.split('#')[0],
      prefix + '<#this> a v:Individual; v:fn "Ada"; <urn:unknown> "Keep".'
    ]
  ]);
  const book = new LinkedAddressBook(owner, url, cache);
  const session = {
    webId: owner,
    perform: (operation) => operation(),
    // A session without an issuer: every request is the user's own.
    sendAsUser: async (send) => ({
      result: await send(session.client), asUser: true
    }),
    client: { get: async (target) => new Response(bodies.get(target)) }
  };
  await book.open(session);
  await book.card(id, session);
  function context(book) {
    const view = {
      api: { AppState, apps, newBookCard, organizationLinks, profileLabel },
      runtime: {
        scope: 'original-account',
        solidPeopleEditingSource: { book, node: book.cards.get(id) },
        widget: {
          draft: () => ({ subject: id, values: { organization: 'New team' } })
        }
      },
      actions: {}
    };
    for (const [name, action] of Object.entries(
      solidPeopleOrganizations.actions
    )) {
      view.actions[name] = action.bind(view);
    }
    Object.assign(view.actions, {
      solidPeopleFilterKey: () => view.runtime.scope,
      solidPeopleEntries: () =>
        [...book.cards.values()].map((node) => ({ node, book })),
      refreshPeople() {},
      solidPeopleSyncBook() {}
    });
    return view;
  }
  return { book, cache, context, recovery };
}

test('committing only a name creates one indexed organisation and link', async (t) => {
  const { book, context } = await fixture(t);
  const view = context(book);
  await Promise.all([
    view.actions.solidPeopleCommitOrganization(),
    view.actions.solidPeopleCommitOrganization()
  ]);
  await view.actions.solidPeopleCommitOrganization();
  assert.equal(book.members.size, 2);
  const person = await book.card(id, null);
  const links = organizationLinks(person);
  assert.equal(links.length, 1);
  const organization = await book.card(links[0], null);
  assert.equal(readProfile(organization).name, 'New team');
  assert.match(await organization.graph.write(), /Organization/);
  assert.equal(readProfile(person).organization, 'New team');
  assert.match(await person.graph.write(), /Keep/);
});

test('failed linking survives reload without creating another organisation', async (t) => {
  const { book, cache, context, recovery } = await fixture(t);
  const view = context(book);
  const stage = book.stageCard.bind(book);
  book.stageCard = async () => {
    throw new Error('test: interrupted link');
  };
  await assert.rejects(
    view.actions.solidPeopleCommitOrganization(),
    /interrupted/
  );
  assert.equal(book.members.size, 2);
  assert.equal(organizationLinks(await book.card(id, null)).length, 0);
  assert.match([...recovery.values()][0], /creationKey/);
  book.stageCard = stage;
  const reopened = new LinkedAddressBook(owner, url, cache);
  await reopened.open(null);
  await reopened.loadCachedCards();
  await context(reopened).actions.solidPeopleCommitOrganization();
  assert.equal(reopened.members.size, 2);
  assert.equal(organizationLinks(await reopened.card(id, null)).length, 1);
});

test('queued organisation commit keeps its original source after account change', async (t) => {
  const { book, context } = await fixture(t);
  const view = context(book);
  let release;
  view.runtime.solidPeopleSaveQueue = new Promise((resolve) => {
    release = resolve;
  });
  const commit = view.actions.solidPeopleCommitOrganization();
  view.runtime.scope = 'another-account';
  view.runtime.solidPeopleEditingSource = null;
  view.actions.refreshPeople = () =>
    assert.fail('must not update another account');
  release();
  await commit;
  assert.equal(organizationLinks(await book.card(id, null)).length, 1);
});

test('equal names do not silently select an unrelated organisation', async (t) => {
  const { book, context } = await fixture(t);
  const unrelated = await book.createCard(
    newBookCard('New team', 'Organization', 'unrelated')
  );
  await context(book).actions.solidPeopleCommitOrganization();
  const links = organizationLinks(await book.card(id, null));
  assert.equal(book.members.size, 3);
  assert.equal(links.length, 1);
  assert.notEqual(links[0], unrelated);
});

test('Done reports an interrupted link and retains the open draft for retry', async (t) => {
  const { book, context } = await fixture(t);
  const view = context(book);
  const errors = [];
  let editing = true;
  view.runtime.host = { message: (error) => errors.push(error.message) };
  Object.assign(view.actions, {
    solidPeopleRememberDraft() {},
    solidPeopleFlushDrafts() {},
    solidPeopleFlushSaves() {},
    solidPeopleSetEditMode(value) {
      editing = value;
    },
    selectContact() {}
  });
  const stage = book.stageCard.bind(book);
  book.stageCard = async () => {
    throw new Error('test: offline link failure');
  };
  await solidPeopleEditing.commands.solidPeopleDone.call(view);
  assert.equal(editing, true);
  assert.deepEqual(errors, ['test: offline link failure']);
  assert.equal(view.runtime.widget.draft().values.organization, 'New team');
  book.stageCard = stage;
  await solidPeopleEditing.commands.solidPeopleDone.call(view);
  assert.equal(editing, false);
  assert.equal(book.members.size, 2);
});
