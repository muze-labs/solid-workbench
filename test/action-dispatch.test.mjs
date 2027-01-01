import { installEvents } from '@muze-labs/simplyflow/app';
import { prepareDefinition } from '../packages/solid-app-data/src/definition.mjs';
import { fileEditing } from '../apps/files/src/components/file-editing.mjs';
import { fileNavigation } from '../apps/files/src/components/file-navigation.mjs';
import { resourcePicker } from '../apps/files/src/components/resource-picker.mjs';
import { httpUrl } from '../packages/solid-app-data/src/url.mjs';
import { uploadFiles } from '../apps/files/src/data.mjs';
import { linkState } from '../packages/solid-app-data/src/link-metadata.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { actions } from '@muze-labs/simplyflow-app/action';
import { accountLifecycle } from '../packages/solid-app-ui/src/components/account-lifecycle.mjs';
import { lifecycle as filesLifecycle } from '../apps/files/src/components/lifecycle.mjs';
import { solidToast } from '../packages/solid-design/src/components/toast.mjs';
import { solidConfirm } from '../packages/solid-design/src/components/confirm.mjs';
import { parentContainer } from '../packages/solid-app-data/src/link-metadata.mjs';
import { AppState } from '../packages/solid-app-data/src/app-state.mjs';

function ownerFor(definitions, properties = {}) {
  const owner = { data: {}, runtime: {}, api: {}, ...properties };
  owner.actions = actions({ app: owner, actions: { ...definitions } });
  return owner;
}

test('file picker returns a new destination while refusing collisions and path escapes', async () => {
  const responses = [];
  const owner = ownerFor(
    {
      child: fileNavigation.actions.child,
      inside: fileNavigation.actions.inside,
      finishSelection(response) {
        responses.push(response);
      }
    },
    {
      runtime: {
        root: 'https://pod.example/notes/',
        current: 'https://pod.example/notes/',
        pending: { selection: { mode: 'save' } },
        host: {
          run: (work) => work(),
          notify: (text) => { owner.data.notice = text; }
        }
      },
      data: { muzeSolidFilesWriteTools: { disabled: null }, entries: [] },
      api: { httpUrl }
    }
  );
  const form = { elements: { name: { value: 'Notes & ideas.ttl' } } };
  await resourcePicker.commands.muzeSolidFilesChooseNewFile.call(owner, form);
  assert.deepEqual(responses, [
    {
      result: {
        '@id': 'https://pod.example/notes/Notes%20%26%20ideas.ttl'
      }
    }
  ]);
  for (const name of ['../escape.ttl', '.', 'a/b.ttl', 'a\\b.ttl', ' ']) {
    form.elements.name.value = name;
    await resourcePicker.commands.muzeSolidFilesChooseNewFile.call(owner, form);
    assert.match(owner.data.notice, /filename/);
  }
  form.elements.name.value = 'existing.ttl';
  owner.data.entries = [{ url: 'https://pod.example/notes/existing.ttl' }];
  await resourcePicker.commands.muzeSolidFilesChooseNewFile.call(owner, form);
  assert.match(owner.data.notice, /already exists/);
  owner.runtime.pending.selection.mode = 'open';
  form.elements.name.value = 'new.ttl';
  await resourcePicker.commands.muzeSolidFilesChooseNewFile.call(owner, form);
  assert.match(owner.data.notice, /not requested/);
  assert.equal(responses.length, 1);
});

test('existing account listeners use current actions once and stop after cleanup', (t) => {
  const target = new EventTarget();
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.localStorage;
  globalThis.window = target;
  globalThis.localStorage = { getItem: () => null };
  t.after(() => {
    globalThis.window = previousWindow;
    globalThis.localStorage = previousStorage;
  });
  const calls = [];
  let destroyed = 0;
  const originals = {
    accountRemoved(event) {
      calls.push(['original', event, this]);
    },
    launchChanged(event) {
      calls.push(['launch', event, this]);
    }
  };
  const owner = ownerFor(
    {
      ...accountLifecycle.actions,
      ...originals,
      muzeSolidUiAccountStatus() {},
      muzeSolidUiCleanupAccount() {},
      muzeSolidUiCleanupCapability() {}
    },
    {
      runtime: {
        root: { querySelector: () => ({}) },
        templates: {},
        settings: {},
        host: { launch: {} },
        accountBroker: {
          dispose() {
            destroyed += 1;
          }
        },
        acceptLaunch: true
      },
      api: {
        preferenceConsumer: () => ({
          refresh: async () => {}
        }),
        applyPreferences() {}
      }
    }
  );
  owner.events = accountLifecycle.events;
  const ownerDocument = new EventTarget();
  ownerDocument.defaultView = target;
  owner.container = { ownerDocument };
  const definition = prepareDefinition({ events: owner.events });
  owner.destroy = () => {
    owner.eventBindings?.destroy();
    owner.destroyed = true;
    definition.destroy.call(owner);
  };
  installEvents(owner);
  owner.actions.initialize();
  const event = new Event('storage');
  target.dispatchEvent(event);
  owner.actions.accountRemoved = function (value) {
    calls.push(['replacement', value, this]);
  };
  target.dispatchEvent(event);
  owner.actions.accountRemoved = originals.accountRemoved;
  target.dispatchEvent(event);
  target.dispatchEvent(new Event('hashchange'));
  assert.deepEqual(
    calls.map((call) => call[0]),
    ['original', 'replacement', 'original', 'launch']
  );
  assert.ok(calls.every((call) => call[2] === owner));
  assert.ok(calls.slice(0, 3).every((call) => call[1] === event));
  owner.destroy();
  target.dispatchEvent(event);
  target.dispatchEvent(new Event('hashchange'));
  assert.equal(calls.length, 4);
  assert.equal(destroyed, 1);
});

test('existing managed Files callbacks retain state, arguments, promises and failures', async () => {
  let managed;
  const namespace = 'https://vocab.muze.nl/solid-apps#';
  const owner = ownerFor(
    {
      ...filesLifecycle.actions,
      initializeFiles() {},
      muzeSolidFilesInitializeTools() {},
      receiveBrowseRequest(value) {
        return value;
      },
      cancelBrowseRequest() {}
    },
    {
      runtime: {
        host: {
          main: { querySelector: () => ({}) },
          connection: { permitsPodRequests: false },
          manage(options) {
            managed = options;
          }
        }
      },
      api: { AppState, apps: namespace, browseCapability: 'urn:fixture:browse' }
    }
  );
  await owner.actions.initialize();
  owner.runtime.current = 'https://pod.example/retained/';
  const original = filesLifecycle.actions.captureState;
  const before = await managed.getState();
  const callback = managed.getState;
  owner.actions.captureState = async function () {
    assert.equal(this, owner);
    return { ...original.call(this), opaque: 'replacement' };
  };
  assert.equal((await callback()).opaque, 'replacement');
  owner.actions.captureState = original;
  assert.deepEqual(await callback(), before);
  assert.equal(owner.runtime.current, 'https://pod.example/retained/');
  const request = { resource: 'https://pod.example/item' };
  owner.actions.receiveBrowseRequest = function (value, signal) {
    assert.equal(this, owner);
    return Promise.resolve([value, signal]);
  };
  const controller = new AbortController();
  assert.deepEqual(await managed.onRequest(request, controller.signal), [
    request,
    controller.signal
  ]);
  const failure = new Error('action-dispatch-test: fixture failure');
  owner.actions.receiveBrowseRequest = async function () {
    throw failure;
  };
  await assert.rejects(
    managed.onRequest(request),
    (error) => error === failure
  );
  owner.actions.receiveBrowseRequest = function () {
    throw failure;
  };
  assert.throws(
    () => managed.onRequest(request),
    (error) => error === failure
  );
  owner.actions.receiveBrowseRequest = function (value) {
    return value;
  };
  assert.equal(managed.onRequest(request), request);
  assert.deepEqual(await managed.getState(), before);
  let handled = 0;
  owner.onError = function (error) {
    assert.equal(error, failure);
    handled += 1;
    return 'handled';
  };
  owner.actions.receiveBrowseRequest = async function () {
    throw failure;
  };
  assert.equal(await managed.onRequest(request), 'handled');
  assert.equal(handled, 1, 'SimplyFlow error handling runs once');
  owner.actions.receiveBrowseRequest = function (value) {
    return value;
  };
  assert.equal(managed.onRequest(request), request);
});

test('a scheduled toast invokes the current expiry action and restores normal expiry', (t) => {
  const scheduled = [];
  t.mock.method(globalThis, 'setTimeout', (callback) => {
    scheduled.push(callback);
    return scheduled.length;
  });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  const owner = ownerFor(solidToast.actions, {
    data: { solidNotice: { text: '', visibility: { hidden: '' } } }
  });
  owner.actions.solidNotify('Request failed (503).', { persistent: true });
  owner.actions.solidNotify('Background refresh complete.');
  assert.equal(owner.data.solidNotice.text, 'Request failed (503).');
  assert.deepEqual(scheduled, []);
  owner.actions.solidHideToast();
  assert.equal(owner.data.solidNotice.visibility.hidden, '');
  owner.actions.solidNotify('First', { title: 'Address copied' });
  assert.equal(owner.data.solidNotice.title, 'Address copied');
  let expired = 0;
  owner.actions.solidExpireToast = function () {
    assert.equal(this, owner);
    expired += 1;
  };
  scheduled.shift()();
  assert.equal(expired, 1);
  assert.equal(owner.data.solidNotice.text, 'First');
  owner.actions.solidExpireToast =
    solidToast.actions.solidExpireToast;
  owner.actions.solidNotify('Second');
  assert.equal(owner.data.solidNotice.title, '');
  scheduled.shift()();
  assert.equal(owner.data.solidNotice.visibility.hidden, '');
  assert.equal(owner.data.solidNotice.text, '');
  assert.equal(expired, 1);
});

test('later callbacks in an upload use the current action without replaying writes', async () => {
  let release;
  const firstWrite = new Promise((resolve) => {
    release = resolve;
  });
  const writes = [];
  const session = {
    client: {
      async put(url, options) {
        writes.push({ url, options });
        if (writes.length === 1) {
          await firstWrite;
        }
        return new Response(null, { status: 201 });
      }
    }
  };
  const original = function (name) {
    return 'https://pod.example/original/' + name;
  };
  const owner = ownerFor(
    { ...fileEditing.actions, child: original, browse() {} },
    {
      runtime: {
        current: 'https://pod.example/',
        host: {
          requireSession: () => session,
          notify() {}
        }
      },
      api: { uploadFiles, linkState }
    }
  );
  const files = ['a', 'b'].map((name) => new File(['retained bytes'], name));
  const pending = owner.actions.uploadFiles(files);
  assert.equal(writes.length, 1);
  owner.actions.child = function (name) {
    assert.equal(this, owner);
    return 'https://pod.example/replacement/' + name;
  };
  release();
  await pending;
  owner.actions.child = original;
  await owner.actions.uploadFiles([new File(['last bytes'], 'c')]);
  assert.deepEqual(
    writes.map((write) => write.url),
    [
      'https://pod.example/original/a',
      'https://pod.example/replacement/b',
      'https://pod.example/original/c'
    ]
  );
  assert.ok(
    writes.every((write) => write.options.headers['If-None-Match'] === '*')
  );
  assert.equal(await writes[0].options.body.text(), 'retained bytes');
  assert.equal(await writes[1].options.body.text(), 'retained bytes');
});

test('solidConfirm resolves accept/cancel and focuses cancel for danger prompts', async () => {
  const focused = [];
  const acceptButton = { focus: () => focused.push('accept') };
  const cancelButton = { focus: () => focused.push('cancel') };
  const dialog = Object.assign(new EventTarget(), {
    open: false,
    getAnimations: () => [],
    querySelector: (selector) =>
      selector === '.solid-confirm-cancel' ? cancelButton : acceptButton
  });
  const owner = ownerFor(
    {
      ...solidConfirm.actions,
      solidOpenDialog(target) {
        target.open = true;
      },
      solidCloseDialog(target) {
        target.open = false;
        target.dispatchEvent(new Event('close'));
      }
    },
    { data: {}, runtime: {} }
  );
  const cleanup = solidConfirm.behaviors.solidConfirm.call(owner, dialog);
  const accepted = owner.actions.solidConfirm({
    context: 'Files',
    title: 'move to trash',
    message: 'Move “a.txt” to the trash?',
    confirmLabel: 'Move to trash'
  });
  await Promise.resolve();
  assert.equal(focused.at(-1), 'accept');
  assert.match(owner.data.solidConfirm.accept.class, /solid-button-primary/);
  await solidConfirm.commands.solidAcceptConfirm.call(owner);
  assert.equal(await accepted, true);

  const cancelled = owner.actions.solidConfirm({
    context: 'Files',
    title: 'delete permanently',
    message: 'Permanently delete “a.txt”?',
    danger: true
  });
  await Promise.resolve();
  assert.equal(focused.at(-1), 'cancel');
  assert.match(owner.data.solidConfirm.accept.class, /solid-confirm-danger/);
  const cancelEvent = new Event('cancel', { cancelable: true });
  dialog.dispatchEvent(cancelEvent);
  assert.equal(cancelEvent.defaultPrevented, true);
  assert.equal(await cancelled, false);
  cleanup();
});

test('trashFolderPath formats storage-relative restore paths', () => {
  const owner = ownerFor(
    { trashFolderPath: fileEditing.actions.trashFolderPath },
    { api: { parentContainer } }
  );
  const root = 'https://pod.example/auke/';
  assert.equal(owner.actions.trashFolderPath(root, root + 'a.txt'), '/');
  assert.equal(
    owner.actions.trashFolderPath(root, root + 'docs/my%20notes/a.txt'),
    '/docs/my notes/'
  );
});

test('solidToast supports determinate and indeterminate progress without auto-expiring', () => {
  const owner = ownerFor(solidToast.actions, {
    data: { solidNotice: { text: '', visibility: { hidden: '' } } }
  });
  owner.actions.solidNotify('Moving file…', { progress: true });
  assert.equal(owner.data.solidNotice.progressDots.hidden, null);
  assert.equal(owner.data.solidNotice.progressBar.hidden, '');
  assert.equal(owner.runtime.solidToastProgress, true);

  owner.actions.solidNotify('Moving file…', { progress: { value: 1, max: 2 } });
  assert.equal(owner.data.solidNotice.progressDots.hidden, '');
  assert.equal(owner.data.solidNotice.progressBar.hidden, null);
  assert.equal(owner.data.solidNotice.progressBar.value, '1');
  assert.equal(owner.data.solidNotice.progressBar.max, '2');

  // A completion notice replaces progress; later clearProgress is a no-op.
  owner.actions.solidNotify('Moved file.', { persistent: true });
  assert.equal(owner.data.solidNotice.progressBar.hidden, '');
  assert.equal(owner.runtime.solidToastProgress, false);
  owner.actions.solidClearProgress();
  assert.equal(owner.data.solidNotice.text, 'Moved file.');
  assert.equal(owner.data.solidNotice.visibility.hidden, null);
});
