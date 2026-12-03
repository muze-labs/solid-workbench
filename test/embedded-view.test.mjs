import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EmbeddedView,
  viewAppearance,
  viewPresentation,
  viewResourceCapability
} from '../packages/solid-app-data/src/embedded-view.mjs';
import { WorkspaceBroker } from '../packages/solid-app-data/src/workspace-broker.mjs';
import { StateGraph } from '../packages/solid-app-data/src/state-rdf.mjs';
import {
  readProvider,
  writeProvider
} from '../packages/solid-preferences/src/providers.mjs';

const presentation = {
  interaction: 'interactive',
  geometry: 'scroll',
  visible: true,
  width: 390,
  height: 400
};

test('appearance is typed, complete and cannot import arbitrary CSS', () => {
  assert.deepEqual(viewAppearance({}), {});
  assert.deepEqual(
    viewAppearance({
      font: 'serif',
      foreground: '#123456',
      fontSize: 18,
      lineHeight: 1.6
    }),
    { font: 'serif', foreground: '#123456', fontSize: 18, lineHeight: 1.6 }
  );
  for (const invalid of [
    { font: 'url(https://elsewhere)' },
    { foreground: 'red;display:none' },
    { fontSize: Infinity },
    { fontSize: 0 },
    { script: 'alert(1)' }
  ]) {
    assert.throws(() => viewAppearance(invalid));
  }
  assert.deepEqual(viewPresentation(presentation), presentation);
  assert.throws(() =>
    viewPresentation({ ...presentation, geometry: 'bounded' })
  );
});

test('bounded presentation supports editing with explicit contain fit', () => {
  const bounded = {
    ...presentation,
    interaction: 'passive',
    geometry: 'bounded',
    fit: 'contain'
  };
  assert.deepEqual(viewPresentation(bounded), bounded);
  assert.deepEqual(viewPresentation({ ...bounded, fit: 'cover' }), {
    ...bounded,
    fit: 'cover'
  });
  const editable = { ...bounded, interaction: 'interactive' };
  assert.deepEqual(viewPresentation(editable), editable);
  assert.deepEqual(viewAppearance({ background: 'transparent' }), {
    background: 'transparent'
  });
  for (const invalid of [
    { ...bounded, fit: undefined },
    { ...bounded, fit: 'crop' },
    { ...bounded, interaction: 'unknown' },
    { ...bounded, width: -1 },
    { ...bounded, height: Infinity }
  ]) {
    assert.throws(() => viewPresentation(invalid), /Unsupported/);
  }
});

test('persistent ticket is owner scoped, transient and can coexist with a task', async (t) => {
  const url = 'https://viewer.example/';
  const target = {
    name: '',
    location: { origin: 'https://host.example' },
    addEventListener() {},
    removeEventListener() {}
  };
  const broker = new WorkspaceBroker({ target, resolveProvider: () => url });
  t.after(() => broker.dispose());
  const view = broker.beginEmbedded(
    url,
    viewResourceCapability,
    'launcher',
    'view'
  );
  const task = broker.beginEmbedded(url, 'urn:task');
  assert.equal(broker.snapshot().apps.length, 0);
  assert.throws(
    () => broker.embeddedRecord(view.id, 'other'),
    /another caller/
  );
  assert.throws(
    () => broker.beginEmbedded(url, 'urn:task'),
    /current capability/
  );
  await assert.rejects(
    broker.updateEmbeddedView(task.id, { operation: 'prepare' })
  );
  broker.endEmbedded(task.id);
  broker.endEmbedded(view.id);
});

test('view close requires a frozen acknowledgement; failure retains working frame', async () => {
  let ended = 0;
  let result = { allowed: false, message: 'Unsaved draft' };
  const broker = {
    updateEmbeddedView: async () => result,
    endEmbedded: async () => {
      ended += 1;
    }
  };
  const events = [];
  const view = new EmbeddedView({
    broker,
    frame: {},
    change: (value) => events.push(value)
  });
  view.ticket = { id: 'view' };
  view.attached = true;
  assert.equal(await view.close(), false);
  assert.equal(ended, 0);
  result = { allowed: true };
  assert.equal(
    await view.close(),
    false,
    'A stale canClose flag is insufficient'
  );
  broker.updateEmbeddedView = async () => {
    throw new Error('Disconnected');
  };
  await assert.rejects(view.close(), /Disconnected/);
  assert.equal(ended, 0);
  assert.equal(view.retired, undefined);
  broker.updateEmbeddedView = async () => ({ allowed: true, frozen: true });
  assert.equal(await view.close(), true);
  assert.equal(ended, 1);
  assert.equal(events.at(-1).closed, true);
});

test('explicit discard works without permission from an unreachable provider', async () => {
  const view = new EmbeddedView({
    frame: {},
    broker: {
      updateEmbeddedView: async () => {
        throw new Error('Must not ask');
      },
      endEmbedded: async () => ({ closed: true })
    }
  });
  view.ticket = { id: 'view' };
  view.attached = true;
  assert.equal(await view.close({ discard: true }), true);
});

test('view provider preferences preserve other native bindings and unknown RDF', () => {
  const url = 'https://pod.example/prefs';
  const graph = new StateGraph('<urn:other> <urn:keep> "preserved" .', url);
  const choice = { application: 'urn:viewer', url: 'https://viewer.example/' };
  writeProvider(graph, url, choice, viewResourceCapability);
  writeProvider(graph, url, { ...choice, application: 'urn:picker' });
  assert.deepEqual(readProvider(graph, url, viewResourceCapability), choice);
  writeProvider(graph, url, null, viewResourceCapability);
  assert.equal(readProvider(graph, url).application, 'urn:picker');
  assert.match(graph.write(), /preserved/);
});

test('parent removal and workspace close retain views when their owner refuses', async (t) => {
  const url = 'https://viewer.example/';
  const target = {
    name: '',
    location: { origin: 'https://host.example' },
    addEventListener() {},
    removeEventListener() {}
  };
  const broker = new WorkspaceBroker({ target, resolveProvider: () => url });
  t.after(() => broker.dispose());
  const owner = broker.add({
    id: 'owner',
    url: 'https://files.example/',
    state: null
  });
  owner.registered = true;
  const view = broker.beginEmbedded(
    url,
    viewResourceCapability,
    'owner',
    'view'
  );
  owner.peer = {
    closed: false,
    close() {},
    call: async () => ({ allowed: false })
  };
  await assert.rejects(broker.remove('owner'), /Finish the open view/);
  await assert.rejects(broker.closeApps(), /Finish the open view/);
  assert(broker.instances.has(view.id));
  assert.equal(broker.closing, false);
  owner.peer.call = async () => {
    broker.endEmbedded(view.id, 'owner');
    return { allowed: true };
  };
  await broker.remove('owner');
  assert.equal(broker.instances.has(view.id), false);
  assert.equal(broker.instances.has('owner'), false);
});

test('editor read and acknowledgement retain the existing owner boundary', async (t) => {
  const target = {
    name: '',
    location: { origin: 'https://host.example' },
    addEventListener() {},
    removeEventListener() {}
  };
  const broker = new WorkspaceBroker({
    target,
    resolveProvider: () => 'https://editor.example/'
  });
  t.after(() => broker.dispose());
  const ticket = broker.beginEmbedded(
    'https://editor.example/',
    'urn:edit',
    'launcher',
    'view'
  );
  const record = broker.embeddedRecord(ticket.id, 'launcher');
  const calls = [];
  Object.assign(record, {
    ready: true,
    invoked: true,
    peer: {
      closed: false,
      close() {},
      async call(method, input) {
        calls.push({ method, input });
        return input;
      }
    }
  });
  for (const operation of ['read', 'acknowledge']) {
    const input = { operation, generation: 'one', revision: 2 };
    assert.deepEqual(await broker.updateEmbeddedView(ticket.id, input), input);
    await assert.rejects(
      broker.updateEmbeddedView(ticket.id, input, 'other'),
      /another caller/
    );
  }
  assert.equal(calls.length, 2);
  await assert.rejects(
    broker.updateEmbeddedView(ticket.id, { operation: 'write' }),
    /Unsupported/
  );
  record.peer.closed = true;
  await assert.rejects(
    broker.updateEmbeddedView(ticket.id, { operation: 'read' }),
    /unavailable/
  );
});


test('preparing an unstarted view prevents late delivery and allows release',
  async (t) => {
    const target = {
      location: { origin: 'https://host.example' },
      addEventListener() {}, removeEventListener() {}
    };
    const url = 'https://viewer.example/';
    const broker = new WorkspaceBroker({ target,
      embeddedProviders: [{ url, capability: viewResourceCapability }] });
    t.after(() => broker.dispose());
    const ticket = broker.beginEmbedded(url, viewResourceCapability,
      'launcher', 'view');
    const record = broker.instances.get(ticket.id);
    record.capabilities = [viewResourceCapability];
    let ready;
    broker.whenReady = () => new Promise((resolve) => { ready = resolve; });
    let deliveries = 0;
    record.peer = { closed: false, close() {}, call: async () => {
      deliveries++;
      return { result: { ready: true } };
    } };
    const pending = broker.requestEmbedded(ticket.id, {});
    assert.deepEqual(await broker.updateEmbeddedView(ticket.id,
      { operation: 'prepare' }), { allowed: true, frozen: true });
    ready(record);
    await assert.rejects(pending, /prepared|cancelled/i);
    assert.equal(deliveries, 0, 'No content reaches a prepared provider');
    broker.endEmbedded(ticket.id);
    assert.equal(broker.instances.has(ticket.id), false);
  });


test('a delivered view retains its provider close veto even without ready content',
  async (t) => {
    const target = {
      location: { origin: 'https://host.example' },
      addEventListener() {}, removeEventListener() {}
    };
    const url = 'https://viewer.example/';
    const broker = new WorkspaceBroker({ target,
      embeddedProviders: [{ url, capability: viewResourceCapability }] });
    t.after(() => broker.dispose());
    const ticket = broker.beginEmbedded(url, viewResourceCapability,
      'launcher', 'view');
    const record = broker.instances.get(ticket.id);
    record.capabilities = [viewResourceCapability];
    record.ready = true;
    broker.whenReady = async () => record;
    let prepares = 0;
    record.peer = { closed: false, close() {}, call: async (method) => {
      if (method === 'capability') {
        return { error: { code: 'failed', message: 'Content failed to fit' } };
      }
      prepares++;
      return { allowed: false, frozen: false, message: 'Keep the draft' };
    } };
    await assert.rejects(broker.requestEmbedded(ticket.id, {}), /failed to fit/);
    assert.equal((await broker.updateEmbeddedView(ticket.id,
      { operation: 'prepare' })).allowed, false);
    assert.equal(prepares, 1);
    assert(broker.instances.has(ticket.id));
  });

// A provider frame and broker for one view. The provider answers the view
// request only after answerAfter milliseconds, like Documents loading a
// large PDF; until then the request waits or is cancelled by its signal.
function slowProvider({ answerAfter }) {
  const frame = { contentWindow: { postMessage() {} } };
  const broker = {
    parent: { postMessage() {} },
    resume: { origin: 'https://host.example' },
    beginEmbedded: async () => ({ id: 'view-1' }),
    endEmbedded: async () => {},
    requestEmbedded: (_id, input, { signal }) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve({
          version: 1,
          generation: input.generation,
          ready: true,
          presentation: 'interactive-scroll'
        }), answerAfter);
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          const error = new Error('capabilities: Selection cancelled.');
          error.code = 'cancelled';
          reject(error);
        });
      })
  };
  return { frame, broker };
}

test('a provider that never connects gets a plain timeout, not a cancellation',
  async () => {
    const { frame, broker } = slowProvider({ answerAfter: 1000 });
    const changes = [];
    const view = new EmbeddedView({
      broker, frame, connectTimeout: 20,
      change: (state) => changes.push(state)
    });
    await assert.rejects(
      view.open('https://viewer.example/', { presentation }),
      (error) => {
        assert.equal(error.code, 'timeout');
        assert.match(error.message, /did not start in time/);
        assert.doesNotMatch(error.message, /cancelled/i);
        return true;
      }
    );
    assert.equal(changes.at(-1).failed, true);
    assert.equal(changes.at(-1).code, 'timeout');
  });

test('a connected provider may take longer than the connect time to load',
  async () => {
    const { frame, broker } = slowProvider({ answerAfter: 80 });
    const view = new EmbeddedView({ broker, frame, connectTimeout: 30 });
    const opening = view.open('https://viewer.example/', { presentation });
    // The provider page connects before the time is up.
    await new Promise((resolve) => setTimeout(resolve, 5));
    view.receive({
      source: frame.contentWindow,
      origin: 'https://viewer.example',
      data: { type: 'solid-apps:embedded-ready', generation: 'provider-1' }
    });
    const result = await opening;
    assert.equal(result.ready, true);
  });
