import test from 'node:test';
import assert from 'node:assert/strict';
import { model } from '@muze-labs/simplyflow/model';
import { effect, destroy } from '@muze-labs/simplyflow/state';
import { from } from '@muze-nl/jaqt';
import { groupPeople } from '../apps/people/src/people-records.mjs';
import { solidPeopleBooks, solidPeopleList } from '../apps/people/src/features.mjs';
import { fileNavigation, resourcePicker } from '../apps/files/src/features.mjs';
import {
  profileDetails,
  profileEditing
} from '../packages/solid-profile/src/features.mjs';
import {
  fields,
  readProfile,
  profileLabel,
  otherSavedNames
} from '../packages/solid-profile/src/index.mjs';
import { oldm } from '../packages/solid-app-data/src/index.mjs';
import { isPerson } from '../packages/solid-app-data/src/collection.mjs';

function actionContext(components, { data = {}, api = {}, runtime = {} } = {}) {
  const context = {
    data,
    api: { model, effect, destroy, from, ...api },
    runtime
  };
  context.actions = {};
  for (const component of components) {
    for (const [name, action] of Object.entries(component.actions || {})) {
      context.actions[name] = action.bind(context);
    }
  }
  return context;
}
function stopList(list, signal) {
  destroy(signal);
  list.destroy();
}
const turtle = `@prefix v: <http://www.w3.org/2006/vcard/ns#>.
  <#b> a v:Individual; v:fn "Beta"; <https://example.test/unknown> "Keep".
  <#a> a v:Individual; v:fn "Alpha".
  <#other> <https://example.test/unknown> "Unrelated".`;

test('Contacts retains filtering across source refresh without changing RDF', async () => {
  const graph = oldm
    .context()
    .parse(turtle, 'https://example.test/people', 'text/turtle');
  const before = await graph.write();
  let nodes = [...graph.data];
  const view = actionContext([solidPeopleBooks, solidPeopleList], {
    api: { groupPeople, isPerson, readProfile, profileLabel },
    runtime: { host: {}, solidPeopleExtraBooks: new Map(), store: { collection: { list: () => nodes } } }
  });
  view.actions.solidPeopleHref = (id) => '#' + encodeURIComponent(id);
  view.actions.initializeList();
  try {
    view.actions.refreshPeople();
    assert.deepEqual(
      view.data.peopleModel.view.current.map((row) => row.label),
      ['Alpha', 'Beta']
    );
    view.actions.setSearch('be');
    assert.deepEqual(
      view.data.peopleModel.view.current.map((row) => row.label),
      ['Beta']
    );
    nodes = nodes.slice().reverse();
    view.actions.refreshPeople();
    assert.deepEqual(
      view.data.peopleModel.view.current.map((row) => row.label),
      ['Beta']
    );
    assert.equal(view.data.peopleModel.state.options.search, 'be');
    assert.equal(await graph.write(), before);
    view.actions.setSearch('missing');
    assert.equal(view.data.peopleModel.view.current.length, 0);
    assert.equal(view.data.empty, 'No matching contacts.');
  }
  finally {
    stopList(view.data.peopleModel, view.runtime.emptyListEffect);
  }
});

test('Files model updates picker visibility and source replacements without mutation', () => {
  const view = actionContext([fileNavigation, resourcePicker], {
    runtime: { pending: null, host: { connection: { permitsPodRequests: false } } }
  });
  view.actions.muzeSolidFilesRouteUrl = (folder, file) => new URL(file || folder);
  view.actions.initializeFiles();
  try {
    assert.equal(view.data.empty, '');
    view.runtime.current = 'https://pod.test/';
    const source = Object.freeze([
      Object.freeze({
        url: 'https://pod.test/a',
        name: 'A',
        type: 'file',
        deleted: false
      }),
      Object.freeze({
        url: 'https://pod.test/b',
        name: 'B',
        type: 'file',
        deleted: true
      })
    ]);
    view.runtime.files.state.data = source;
    assert.deepEqual(
      view.data.entries.map((row) => row.name),
      ['A']
    );
    assert.equal(view.data.entries[0].pick.hidden, '');
    view.actions.muzeSolidFilesSetSearch('no match');
    assert.equal(view.data.entries.length, 0);
    assert.equal(view.data.empty, 'No files or folders match your search.');
    view.runtime.pending = {
      requester: { application: 'Launcher', origin: 'https://app.test' }
    };
    view.actions.renderPicker();
    assert.equal(view.data.entries[0].pick.hidden, null);
    assert.equal(view.data.entries[0].edit.hidden, '');
    assert.equal(view.data.editing.hidden, '');
    assert.equal(source[0].pick, undefined);
    assert.equal(source[1].deleted, true);
    view.runtime.files.state.data = [];
    assert.equal(view.data.entries.length, 0);
    assert.equal(view.data.empty, 'This folder is empty.');
  }
  finally {
    destroy(view.runtime.filesWriteEffect);
    stopList(view.runtime.files, view.runtime.listEffect);
  }
});

test('shared profile actions preserve drafts and reject another subject without DOM', async () => {
  const graph = oldm
    .context()
    .parse(turtle, 'https://example.test/people', 'text/turtle');
  const before = await graph.write();
  let changes = 0;
  const view = actionContext([profileDetails, profileEditing], {
    data: { profile: {} },
    api: {
      profile: {
        model,
        effect,
        destroy,
        from,
        fields,
        readProfile,
        profileLabel,
        otherSavedNames,
        onChange: () => {
          changes++;
        }
      }
    },
    runtime: { profile: { emptyText: 'Empty', options: {}, saving: false } }
  });
  view.actions.initializeProfileDetails();
  try {
    const subject = graph.get('https://example.test/people#b');
    view.actions.showProfile(subject, { editable: true });
    assert.equal(view.actions.profileBeginEdit(), true);
    view.actions.profileUpdateDraft('name', 'Unsaved name');
    const draft = view.actions.profileDraft();
    assert.equal(draft.values.name, 'Unsaved name');
    assert.equal(readProfile(subject).name, 'Beta');
    view.actions.profileCancelEdit();
    assert.equal(view.data.profile.name, 'Beta');
    view.actions.profileRestoreDraft(draft);
    assert.equal(view.data.profile.name, 'Unsaved name');
    assert.throws(
      () =>
        view.actions.profileRestoreDraft({
          ...draft,
          subject: 'https://other.test/'
        }),
      /Cannot restore/
    );
    assert.equal(view.actions.profileDraft().values.name, 'Unsaved name');
    assert.equal(await graph.write(), before);
    assert(changes > 0);
  }
  finally {
    view.actions.cleanupProfile();
  }
});

test('Files upload API retains conditional writes and reports partial failure', async () => {
  const { uploadFiles, readDownload } = await import(
    '../apps/files/src/data.mjs'
  );
  const writes = [];
  const session = {
    client: {
      async put(url, options) {
        writes.push({ url, options });
        return new Response('', { status: 201 });
      },
      async get() {
        return new Response('Denied', { status: 403 });
      }
    }
  };
  const first = { name: 'one.txt', type: 'text/plain' };
  const second = { name: '../outside', type: '' };
  await assert.rejects(
    uploadFiles(session, [first, second], (name) => {
      if (name.includes('/')) {
        throw new Error('files: Invalid child name.');
      }
      return 'https://pod.test/folder/' + name;
    }),
    /1 of 2 files uploaded/
  );
  assert.equal(writes.length, 1);
  assert.equal(writes[0].url, 'https://pod.test/folder/one.txt');
  assert.equal(writes[0].options.body, first);
  assert.equal(writes[0].options.headers['If-None-Match'], '*');
  await assert.rejects(readDownload(session, 'https://pod.test/denied'), /403/);
});

test('picker upload returns only the created URL to its original request and retains failures for retry', async () => {
  const responses = [];
  let failure = true, release;
  const notices = [];
  const host = {
    selectedWebId: 'urn:owner',
    requireSession: () => ({ perform: (fn) => fn() }),
    notify: (text, options) => notices.push({ text, options })
  };
  const view = actionContext([resourcePicker], { data: { muzeSolidFilesWriteTools: { disabled: null } }, runtime: { host, current: 'https://pod.test/files/',
    pending: { id: 'one', selection: { mode: 'open' } } }, api: {
    uploadFiles: async () => {
      if (failure) { throw new Error('Already exists'); }
      if (release !== null) { await new Promise((resolve) => { release = resolve; }); }
    }
  } });
  view.container = { querySelector: () => ({ click() {} }) };
  view.actions.child = (name) => view.runtime.current + name;
  view.actions.finishSelection = async (result) => responses.push(result);
  const choose = () => resourcePicker.commands.swb_pickUpload.call(view);
  const submit = () => resourcePicker.commands.swb_uploadSelection.call(view, { files: [{ name: 'one.pdf' }] });
  choose();
  await submit();
  assert.deepEqual(notices.at(-1), {
    text: 'Already exists', options: { persistent: true }
  });
  assert.deepEqual(responses, []);
  failure = false;
  choose();
  const pending = submit();
  view.runtime.pending = { id: 'two', selection: { mode: 'open' } };
  release();
  await pending;
  assert.deepEqual(responses, []);
  release = null;
  choose();
  await submit();
  assert.deepEqual(responses, [{ result: { '@id': 'https://pod.test/files/one.pdf' } }]);
});
