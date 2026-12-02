import test from 'node:test';
import assert from 'node:assert/strict';
import '../packages/solid-app-data/src/metro-runtime.mjs';
import {
  deletePermanently,
  deletionSummary,
  moveToTrash,
  prepareTrash,
  restoreEntry,
  storageRoot,
  trashEntries
} from '../apps/files/src/trash.mjs';
import { StateGraph } from '../packages/solid-app-data/src/state-rdf.mjs';

// The statements of a Turtle body, with every address made absolute.
function statements(body, base) {
  return new StateGraph(body, base).quads.map((quad) =>
    [quad.subject.id, quad.predicate.id, quad.object.id ?? quad.object.value]
  );
}

const root = 'https://pod.example/auke/';
const webId = 'https://pod.example/auke/profile/card#me';

// An in-memory Pod with the Solid behavior the trash relies on: folders end
// in "/", writes with If-None-Match: * never overwrite, a non-empty folder
// refuses DELETE (409), If-Match protects deletes, and the storage root
// advertises Link rel="type" pim:Storage.
function memoryPod(files = {}) {
  const resources = new Map([[root, { folder: true }]]);
  let version = 0;
  const parentOf = (url) => url.replace(/[^/]+\/?$/, '');
  function store(url, value) {
    for (let parent = parentOf(url); parent.startsWith(root);
      parent = parentOf(parent)) {
      if (!resources.has(parent)) {
        resources.set(parent, { folder: true });
      }
      if (parent === root) {
        break;
      }
    }
    resources.set(url, { ...value, etag: '"' + (++version) + '"' });
  }
  for (const [url, body] of Object.entries(files)) {
    store(url, url.endsWith('/') ? { folder: true }
      : { body, type: url.endsWith('.ttl') ? 'text/turtle' : 'text/plain' });
  }
  const children = (folder) => [...resources.keys()].filter(
    (url) => url !== folder && parentOf(url) === folder
  );
  const failures = [];
  const client = {
    async head(url) {
      const resource = resources.get(url);
      if (!resource) {
        return new Response(null, { status: 404 });
      }
      const links = [`<${url === root ? '' : url}.acl>; rel="acl"`];
      if (url === root) {
        links.push('<http://www.w3.org/ns/pim/space#Storage>; rel="type"');
      }
      return new Response(null, {
        headers: { Link: links.join(', '), ETag: resource.etag ?? '' }
      });
    },
    async get(url) {
      const resource = resources.get(url);
      if (!resource || resource.folder) {
        return new Response(null, { status: resource ? 200 : 404 });
      }
      return new Response(resource.body, {
        headers: { 'Content-Type': resource.type, ETag: resource.etag }
      });
    },
    async put(url, options) {
      if (options.headers['If-None-Match'] === '*' && resources.has(url)) {
        return new Response(null, { status: 412 });
      }
      store(url, url.endsWith('/') ? { folder: true } : {
        body: options.body instanceof Uint8Array
          ? new TextDecoder().decode(options.body) : options.body,
        type: options.headers['Content-Type']
      });
      return new Response(null, { status: 201 });
    },
    async delete(url, options = {}) {
      const failure = failures.shift();
      if (failure) {
        return new Response(null, { status: failure });
      }
      const resource = resources.get(url);
      if (!resource) {
        return new Response(null, { status: 404 });
      }
      if (resource.folder && children(url).length) {
        return new Response(null, { status: 409 });
      }
      const match = options.headers?.['If-Match'];
      if (match && match !== resource.etag) {
        return new Response(null, { status: 412 });
      }
      resources.delete(url);
      return new Response(null, { status: 204 });
    }
  };
  const session = {
    webId,
    storage: [root],
    client,
    solid: {
      contains: async (folder) =>
        children(folder).map((url) => ({ url }))
    }
  };
  return { session, resources, failures, children };
}

const notes = root + 'notes/';

test('deleting moves a folder into the trash and restore puts it back', async () => {
  const pod = memoryPod({
    [notes + 'a.txt']: 'Alpha',
    [notes + 'deep/b.ttl']: '<#me> <http://xmlns.com/foaf/0.1/name> "B".'
  });
  const { item, record } = await moveToTrash(pod.session, notes, {
    id: 'entry-1'
  });
  assert.equal(item, root + '.trash/entry-1/notes/');
  assert.equal(record, root + '.trash/entry-1.ttl');
  assert(!pod.resources.has(notes), 'The original folder is gone.');
  assert(!pod.resources.has(notes + 'a.txt'));
  assert.equal(pod.resources.get(item + 'a.txt').body, 'Alpha');
  // Turtle keeps its meaning: <#me> still names the original document.
  const me = notes + 'deep/b.ttl#me';
  const name = 'http://xmlns.com/foaf/0.1/name';
  assert.deepEqual(
    statements(pod.resources.get(item + 'deep/b.ttl').body, item + 'deep/b.ttl'),
    [[me, name, 'B']]
  );

  const [entry] = await trashEntries(pod.session, root);
  assert.equal(entry.original, notes);
  assert.equal(entry.name, 'notes/');

  await restoreEntry(pod.session, entry);
  assert.equal(pod.resources.get(notes + 'a.txt').body, 'Alpha');
  assert.deepEqual(
    statements(pod.resources.get(notes + 'deep/b.ttl').body, notes + 'deep/b.ttl'),
    [[me, name, 'B']],
    'Restored Turtle has the same statements as before.'
  );
  assert.deepEqual(pod.children(root + '.trash/'), [],
    'The entry and its record are gone from the trash.');
});

test('restore never overwrites something created since', async () => {
  const pod = memoryPod({ [root + 'a.txt']: 'Old' });
  await moveToTrash(pod.session, root + 'a.txt', { id: 'entry-2' });
  pod.session.client.put(root + 'a.txt', {
    body: 'New', headers: { 'Content-Type': 'text/plain' }
  });
  const [entry] = await trashEntries(pod.session, root);
  await assert.rejects(restoreEntry(pod.session, entry), /now exists/);
  assert.equal(pod.resources.get(root + 'a.txt').body, 'New');
  assert.equal((await trashEntries(pod.session, root)).length, 1,
    'The item stays in the trash.');
});

test('an interrupted move finishes when run again with the same id', async () => {
  const pod = memoryPod({ [notes + 'a.txt']: 'A', [notes + 'b.txt']: 'B' });
  pod.failures.push(503);
  await assert.rejects(
    moveToTrash(pod.session, notes, { id: 'entry-3' }),
    (error) => error.remaining.length > 0
  );
  await moveToTrash(pod.session, notes, { id: 'entry-3' });
  assert(!pod.resources.has(notes));
  assert.equal(pod.resources.get(root + '.trash/entry-3/notes/b.txt').body, 'B');
  assert.equal((await trashEntries(pod.session, root)).length, 1);
});

test('a file changed during the move is kept', async () => {
  const pod = memoryPod({ [root + 'a.txt']: 'A' });
  const remove = pod.session.client.delete;
  pod.session.client.delete = async (url, options) => {
    // Someone saves a new version between the copy and the delete.
    await pod.session.client.put(url, {
      body: 'Changed', headers: { 'Content-Type': 'text/plain' }
    });
    pod.session.client.delete = remove;
    return remove(url, options);
  };
  await assert.rejects(moveToTrash(pod.session, root + 'a.txt'),
    /changed while it was being deleted/);
  assert.equal(pod.resources.get(root + 'a.txt').body, 'Changed');
});

test('permanent delete removes a folder deepest first and reports what remains', async () => {
  const pod = memoryPod({
    [notes + 'a.txt']: 'A',
    [notes + 'deep/b.txt']: 'B'
  });
  const summary = await deletionSummary(pod.session, notes);
  assert.equal(summary.files, 2);
  assert.equal(summary.folders, 1);
  // The first delete (the deepest file) is refused.
  pod.failures.push(403);
  await assert.rejects(deletePermanently(pod.session, summary), (error) => {
    assert.equal(error.status, 403);
    assert(error.remaining.includes(notes), 'The folder itself remains.');
    return true;
  });
  await deletePermanently(pod.session, summary);
  assert(!pod.resources.has(notes));
  assert.equal(pod.resources.size, 1, 'Only the storage root is left.');
});

test('trash entries older than 30 days are removed for good', async () => {
  const pod = memoryPod({ [root + 'old.txt']: 'Old', [root + 'new.txt']: 'New' });
  await moveToTrash(pod.session, root + 'old.txt', { id: 'old' });
  await moveToTrash(pod.session, root + 'new.txt', { id: 'new' });
  const later = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);
  const record = root + '.trash/new.ttl';
  // Make "new" recent relative to "later".
  pod.resources.get(record).body = pod.resources.get(record).body
    .replace(/"[^"]+"\^\^/, `"${later.toISOString()}"^^`);
  const entries = await trashEntries(pod.session, root, later);
  assert.deepEqual(entries.map((entry) => entry.name), ['new.txt']);
  assert(!pod.resources.has(root + '.trash/old/'));
  assert(!pod.resources.has(root + '.trash/old.ttl'));
});

test('the trash in the user\'s own storage gets an owner-only access rule', async (t) => {
  const pod = memoryPod();
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  // An anonymous visitor is refused, as the access rule intends.
  globalThis.fetch = async () => new Response(null, { status: 401 });
  assert.equal(await prepareTrash(pod.session, root), true);
  const acl = 'http://www.w3.org/ns/auth/acl#';
  const rules = statements(
    pod.resources.get(root + '.trash/.acl').body, root + '.trash/.acl'
  );
  const values = (predicate) => rules
    .filter(([, p]) => p === acl + predicate).map(([, , object]) => object);
  assert.deepEqual(values('agent'), [webId], 'Only the owner is given access.');
  assert.deepEqual(values('accessTo'), [root + '.trash/']);
  assert.deepEqual(values('default'), [root + '.trash/']);
  assert.deepEqual(values('mode').sort(),
    ['Control', 'Read', 'Write'].map((mode) => acl + mode));
  assert.deepEqual([...values('agentClass'), ...values('agentGroup')], []);

  globalThis.fetch = async () => new Response(null, { status: 200 });
  assert.equal(await prepareTrash(pod.session, root), false,
    'A trash anyone can read is reported, so Files can warn.');
});

test('the storage root of someone else\'s Pod is found by its type link', async () => {
  const pod = memoryPod({ [root + 'shared/a.txt']: 'A' });
  pod.session.storage = ['https://elsewhere.example/me/'];
  assert.equal(await storageRoot(pod.session, root + 'shared/a.txt'), root);
});

test('move, restore and delete report step progress', async () => {
  const pod = memoryPod({
    [notes + 'a.txt']: 'A',
    [notes + 'b.txt']: 'B'
  });
  const moveSteps = [];
  await moveToTrash(pod.session, notes, {
    id: 'progress-1',
    onProgress: (step) => moveSteps.push(step)
  });
  assert.equal(moveSteps[0].done, 0);
  assert.equal(moveSteps.at(-1).done, moveSteps.at(-1).total);
  assert(moveSteps.every((step) => step.total === 6));

  const [entry] = await trashEntries(pod.session, root);
  const restoreSteps = [];
  await restoreEntry(pod.session, entry, {
    onProgress: (step) => restoreSteps.push(step)
  });
  assert.equal(restoreSteps[0].done, 0);
  assert.equal(restoreSteps.at(-1).done, restoreSteps.at(-1).total);

  const summary = await deletionSummary(pod.session, notes);
  const deleteSteps = [];
  await deletePermanently(pod.session, summary, {
    onProgress: (step) => deleteSteps.push(step)
  });
  assert.deepEqual(
    deleteSteps.map((step) => [step.done, step.total]),
    [[0, 3], [1, 3], [2, 3], [3, 3]]
  );
});
