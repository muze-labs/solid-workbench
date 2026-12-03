import test from 'node:test';
import assert from 'node:assert/strict';
import { solidPeopleEditing } from '../apps/people/src/components/contact-editing.mjs';
import { solidPeopleOrganizations } from '../apps/people/src/components/people-organizations.mjs';
import { LinkedAddressBook } from '../apps/people/src/linked-address-book.mjs';
import { newBookCard } from '../apps/people/src/phone-import.mjs';
import {
  organizationLinks,
  organizationMembers
} from '../apps/people/src/people-records.mjs';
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
      setItem: (key, value) => recovery.set(key, value),
      removeItem: (key) => recovery.delete(key)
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
  // The view of a person in edit mode. Rows show the person's organisations
  // as saved; typed is a name left in the add field, as if typed before Done.
  function context(book, { typed = 'New team' } = {}) {
    const values = { organization: '' };
    const view = {
      api: {
        AppState,
        apps,
        newBookCard,
        organizationLinks,
        organizationMembers,
        profileLabel,
        readProfile
      },
      data: {},
      runtime: {
        scope: 'original-account',
        solidPeopleEditingSource: { book, node: book.cards.get(id) },
        profile: { subject: book.cards.get(id), draftValues: values },
        widget: {
          draft: () => ({ subject: id, values })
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
      profileUpdateDraft(name, value) {
        values[name] = value;
      },
      refreshPeople() {},
      solidPeopleSyncBook() {},
      solidPeopleForgetSavedDraft:
        solidPeopleEditing.actions.solidPeopleForgetSavedDraft.bind(view)
    });
    const person = book.cards.get(id);
    values.organization = readProfile(person).organization;
    view.actions.solidPeopleShowOrganizationRows(values);
    view.data.solidPeopleOrgAddText = typed;
    return view;
  }
  function command(view, name, ...args) {
    return solidPeopleOrganizations.commands[name].call(view, ...args);
  }
  return { book, cache, command, context, recovery };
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

test('equal organisation name links to the single existing organisation instead of duplicating', async (t) => {
  const { book, context } = await fixture(t);
  const existing = await book.createCard(
    newBookCard('New team', 'Organization', 'existing')
  );
  await context(book).actions.solidPeopleCommitOrganization();
  const links = organizationLinks(await book.card(id, null));
  assert.equal(book.members.size, 2);
  assert.equal(links.length, 1);
  assert.equal(links[0], existing);
});

test('multiple matching organisations open the picker instead of guessing', async (t) => {
  const { book, context } = await fixture(t);
  await book.createCard(newBookCard('New team', 'Organization', 'first'));
  await book.createCard(newBookCard('New team', 'Organization', 'second'));
  const view = context(book);
  const opened = [];
  view.container = { querySelector: (selector) => selector };
  view.actions.solidOpenDialog = async (dialog) => opened.push(dialog);
  await view.actions.solidPeopleCommitOrganization();
  assert.deepEqual(opened, ['.solid-people-organization-dialog']);
  assert.deepEqual(
    view.data.solidPeopleOrganizationChoices.map((choice) => choice.book),
    ['0 people linked', '0 people linked']
  );
  assert.match(view.data.solidPeopleOrganizationIntro, /“New team”/);
  assert.equal(book.members.size, 3);
  assert.equal(organizationLinks(await book.card(id, null)).length, 0);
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
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => row.label),
    ['New team']
  );
  book.stageCard = stage;
  await solidPeopleEditing.commands.solidPeopleDone.call(view);
  assert.equal(editing, false);
  assert.equal(book.members.size, 2);
});

test('Done leaves an unchanged organisation alone, even when its name is ambiguous', async (t) => {
  const { book, context } = await fixture(t);
  await book.createCard(newBookCard('New team', 'Organization', 'first'));
  await book.createCard(newBookCard('New team', 'Organization', 'second'));
  await book.stageCard(id, { organization: 'New team' });
  const view = context(book, { typed: '' });
  view.actions.solidOpenDialog = async () => {
    throw new Error('test: no dialog expected');
  };
  await view.actions.solidPeopleCommitOrganization();
  assert.equal(book.members.size, 3);
  assert.equal(organizationLinks(await book.card(id, null)).length, 0);
});

test('an organisation listed by two open address books counts as one match', async (t) => {
  const { book, context } = await fixture(t);
  const existing = await book.createCard(
    newBookCard('New team', 'Organization', 'existing')
  );
  const view = context(book);
  const card = book.cards.get(existing);
  view.actions.solidPeopleEntries = () => [
    ...[...book.cards.values()].map((node) => ({ node, book })),
    { node: card, book, label: 'Second address book' }
  ];
  await view.actions.solidPeopleCommitOrganization();
  assert.deepEqual(organizationLinks(await book.card(id, null)), [existing]);
});

async function linkedTo(book, ...names) {
  const ids = [];
  for (const name of names) {
    ids.push(
      await book.createCard(newBookCard(name, 'Organization', name))
    );
  }
  await book.stageCard(id, {
    organization: names.join('\n'),
    organizationLinks: ids
  });
  return ids;
}

test('edit mode lists every organisation of the person', async (t) => {
  const { book, context } = await fixture(t);
  await linkedTo(book, 'Old team', 'Club');
  await book.stageCard(id, { organization: 'Old team\nClub\nChoir' });
  const view = context(book, { typed: '' });
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => [
      row.label,
      Boolean(row.id)
    ]),
    [
      ['Old team', true],
      ['Club', true],
      ['Choir', false]
    ]
  );
  assert.equal(
    view.data.solidPeopleOrganizationRows[2].remove['aria-label'],
    'Remove organisation Choir'
  );
});

test('adding an organisation keeps the others linked', async (t) => {
  const { book, context } = await fixture(t);
  const [old, club] = await linkedTo(book, 'Old team', 'Club');
  const view = context(book);
  await view.actions.solidPeopleCommitOrganization();
  const person = await book.card(id, null);
  const links = organizationLinks(person);
  assert.equal(links.length, 3);
  assert(links.includes(old) && links.includes(club));
  assert.equal(readProfile(person).organization, 'Old team\nClub\nNew team');
});

test('removing an organisation unlinks only that one', async (t) => {
  const { book, command, context } = await fixture(t);
  const [old, club] = await linkedTo(book, 'Old team', 'Club');
  const view = context(book, { typed: '' });
  view.container = { querySelector: () => null };
  command(view, 'solidPeopleRemoveOrganization', null, 'id:' + old);
  assert.equal(view.runtime.widget.draft().values.organization, 'Club');
  await view.actions.solidPeopleCommitOrganization();
  const person = await book.card(id, null);
  assert.deepEqual(organizationLinks(person), [club]);
  assert.equal(readProfile(person).organization, 'Club');
  assert.equal(book.members.size, 3, 'the organisation itself stays');
});

test('removing every organisation clears names and links', async (t) => {
  const { book, command, context } = await fixture(t);
  const [old] = await linkedTo(book, 'Old team');
  const view = context(book, { typed: '' });
  view.container = { querySelector: () => null };
  command(view, 'solidPeopleRemoveOrganization', null, 'id:' + old);
  await view.actions.solidPeopleCommitOrganization();
  const person = await book.card(id, null);
  assert.deepEqual(organizationLinks(person), []);
  assert.equal(readProfile(person).organization, '');
});

test('a chosen suggestion adds a linked row once and empties the field', async (t) => {
  const { book, context } = await fixture(t);
  const club = await book.createCard(
    newBookCard('Club', 'Organization', 'club')
  );
  const view = context(book, { typed: 'Cl' });
  const notices = [];
  view.runtime.host = { notify: (text) => notices.push(text) };
  view.actions.solidPeopleApplyOrgSuggestion({ id: club, label: 'Club' });
  view.actions.solidPeopleApplyOrgSuggestion({ id: club, label: 'Club' });
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => row.id),
    [club]
  );
  assert.equal(view.data.solidPeopleOrgAddText, '');
  assert.deepEqual(notices, ['Club is already listed.']);
  await view.actions.solidPeopleCommitOrganization();
  assert.deepEqual(organizationLinks(await book.card(id, null)), [club]);
});

test('a restored draft keeps its organisations and their links', async (t) => {
  const { book, context } = await fixture(t);
  const [old] = await linkedTo(book, 'Old team', 'Club');
  const view = context(book, { typed: '' });
  view.actions.solidPeopleShowOrganizationRows({
    organization: 'Old team\nNew team'
  });
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => [row.label, row.id]),
    [
      ['Old team', old],
      ['New team', '']
    ]
  );
});

test('organisations without a name are hidden; deleted device ones are unlinked', async (t) => {
  const { book, context } = await fixture(t);
  const [club] = await linkedTo(book, 'Club');
  const gone = 'urn:uuid:4da827e3-04ff-4c98-8621-3a5f21503fd9';
  const elsewhere = 'https://elsewhere.example/org#this';
  await book.stageCard(id, {
    organizationLinks: [club, gone, elsewhere]
  });
  const view = context(book, { typed: '' });
  view.runtime.linkedBook = book;
  view.runtime.store = { collection: { get: () => undefined } };
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => row.label),
    ['Club']
  );
  await view.actions.solidPeopleCommitOrganization();
  assert.deepEqual(
    organizationLinks(await book.card(id, null)),
    [club, elsewhere],
    'an unreachable Pod organisation stays linked'
  );
});

test('an identifier saved as a name shows the organisation name and is cleaned up', async (t) => {
  const { book, context } = await fixture(t);
  const club = await book.createCard(
    newBookCard('Club', 'Organization', 'club')
  );
  await book.stageCard(id, {
    organization: club + '\nurn:uuid:4da827e3-04ff-4c98-8621-3a5f21503fd9',
    organizationLinks: [club]
  });
  const view = context(book, { typed: '' });
  // The organisation's address book is hidden by the filter.
  view.runtime.linkedBook = book;
  view.actions.solidPeopleEntries = () => [];
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => [row.label, row.id]),
    [['Club', club]]
  );
  await view.actions.solidPeopleCommitOrganization();
  const person = await book.card(id, null);
  assert.equal(readProfile(person).organization, 'Club');
  assert.deepEqual(organizationLinks(person), [club]);
});

test('a remembered draft does not bring back an identifier as a name', async (t) => {
  const { book, context } = await fixture(t);
  const [club] = await linkedTo(book, 'Club');
  const view = context(book, { typed: '' });
  view.actions.solidPeopleShowOrganizationRows({
    organization: 'Club\nurn:uuid:4da827e3-04ff-4c98-8621-3a5f21503fd9'
  });
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => [row.label, row.id]),
    [['Club', club]]
  );
  assert.equal(
    view.actions.solidPeopleAddOrganizationRow({
      id: '',
      label: 'urn:uuid:4da827e3-04ff-4c98-8621-3a5f21503fd9'
    }),
    false
  );
});

test('Done unlinks an organisation named by an identifier', async (t) => {
  const { book, context } = await fixture(t);
  const [club] = await linkedTo(book, 'Club');
  const wrong = await book.createCard(
    newBookCard(
      'urn:uuid:4da827e3-04ff-4c98-8621-3a5f21503fd9',
      'Organization',
      'wrong'
    )
  );
  await book.stageCard(id, { organizationLinks: [club, wrong] });
  const view = context(book, { typed: '' });
  assert.deepEqual(
    view.data.solidPeopleOrganizationRows.map((row) => row.label),
    ['Club']
  );
  await view.actions.solidPeopleCommitOrganization();
  assert.deepEqual(organizationLinks(await book.card(id, null)), [club]);
});

test('Done forgets the remembered draft once everything is saved', async (t) => {
  const { book, context, recovery } = await fixture(t);
  const view = context(book);
  const draftKey =
    'original-account:draft:' + JSON.stringify([book.url, id]);
  const failedKey = JSON.stringify(['original-account', book.url, id]);
  recovery.set(draftKey, 'remembered edit');
  view.runtime.host = { message() {} };
  view.runtime.solidPeopleDraftWrites = new Map();
  Object.assign(view.actions, {
    solidPeopleRememberDraft() {},
    solidPeopleFlushDrafts() {},
    solidPeopleFlushSaves() {},
    solidPeopleSetEditMode() {},
    selectContact() {}
  });
  view.runtime.solidPeopleFailedSaves = new Set([failedKey]);
  await solidPeopleEditing.commands.solidPeopleDone.call(view);
  assert.equal(recovery.get(draftKey), 'remembered edit', 'a failed save keeps it');
  view.runtime.solidPeopleFailedSaves.clear();
  await solidPeopleEditing.commands.solidPeopleDone.call(view);
  assert.equal(recovery.has(draftKey), false);
});
