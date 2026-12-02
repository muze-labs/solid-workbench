// The trash folder: deleting in Files moves a file or folder into `.trash/`
// at the root of the storage it lives in, so other apps no longer see it,
// and it can be restored to where it was. Each trashed item gets its own
// folder, `.trash/<id>/<name>`, and a small Turtle record `.trash/<id>.ttl`
// that says where it came from.
//
// Solid has no server-side move, so moving reads each file and writes it
// into the trash (the bytes pass through the browser; nothing is kept on the
// device), then deletes the original. The steps can be repeated safely:
// writes never overwrite (If-None-Match: *) and deleting something already
// gone is fine, so an interrupted move or restore can simply be run again.
import { createSolidMetroClient, requireOk } from '@muze-labs/solid-app-data';
import {
  copyBytes,
  readFile
} from '@muze-labs/solid-app-data/file-copy.mjs';
import {
  markResourceDeleted,
  parentContainer,
  unmarkResourceDeleted
} from '@muze-labs/solid-app-data/link-metadata.mjs';
import {
  StateGraph,
  apps,
  literal,
  named,
  xsd
} from '@muze-labs/solid-app-data/state-rdf.mjs';

export const trashFolderName = '.trash/';
export const daysKept = 30;
const storageType = 'http://www.w3.org/ns/pim/space#Storage';
const acl = 'http://www.w3.org/ns/auth/acl#';

// Link header targets with a given relation, e.g. rel="type" or rel="acl".
function linkTargets(header, relation, base) {
  const targets = [];
  for (const match of (header || '').matchAll(/<([^>]+)>\s*((?:;[^,]*)?)/g)) {
    const rel = match[2].match(/;\s*rel\s*=\s*(?:"([^"]*)"|([^;\s]+))/i);
    const relations = (rel?.[1] || rel?.[2] || '').toLowerCase().split(/\s+/);
    if (relations.includes(relation)) {
      targets.push(new URL(match[1], base).href);
    }
  }
  return targets;
}

function isFolder(url) {
  return url.endsWith('/');
}

// The last path segment, with a folder's trailing slash: "notes/" or "a.txt".
export function nameOf(url) {
  const path = new URL(url).pathname;
  const name = path.replace(/\/$/, '').split('/').pop();
  return isFolder(url) ? name + '/' : name;
}

// The storage root a resource belongs to. Solid Protocol 0.11 §4.1: the root
// container of a storage advertises Link rel="type" pim:Storage. The user's
// own storage is known from their profile; elsewhere Files walks up.
export async function storageRoot(session, url) {
  const own = session.storage.find((storage) => url.startsWith(storage));
  if (own) {
    return own;
  }
  let folder = isFolder(url) ? url : parentContainer(url);
  while (true) {
    const response = await session.client.head(folder);
    const types = linkTargets(response.headers.get('Link'), 'type', folder);
    if (types.includes(storageType)) {
      return folder;
    }
    if (new URL(folder).pathname === '/') {
      throw new Error('files: The storage this item belongs to was not found.');
    }
    folder = parentContainer(folder);
  }
}

// Everything to handle when deleting or moving url: the item itself and,
// for a folder, everything inside it. Parents come before their contents.
export async function itemsOf(session, url) {
  const items = [url];
  if (isFolder(url)) {
    const entries = await session.solid.contains(url, { cache: 'no-cache' });
    for (const entry of entries) {
      items.push(...(await itemsOf(session, entry.url)));
    }
  }
  return items;
}

export async function deletionSummary(session, url) {
  const items = await itemsOf(session, url);
  const inside = items.slice(1);
  return {
    url,
    items,
    folders: inside.filter(isFolder).length,
    files: inside.filter((item) => !isFolder(item)).length
  };
}

// Creates a folder; one that already exists is fine.
async function makeFolder(session, url) {
  const response = await session.client.put(url, {
    body: '',
    headers: {
      'Content-Type': 'text/turtle',
      'If-None-Match': '*',
      Link: '<http://www.w3.org/ns/ldp#BasicContainer>; rel="type"'
    }
  });
  if (response.status !== 412) {
    requireOk(response);
  }
}

// Copies one file to target unless something is already there. Returns the
// source's ETag, so the source is only deleted while it is still this copy.
async function copyFile(session, source, target) {
  const content = await readFile(session.client, source);
  if (!content) {
    return null;
  }
  const response = await session.client.put(target, {
    body: copyBytes(content, { source, target }),
    headers: { 'Content-Type': content.type, 'If-None-Match': '*' }
  });
  if (response.status !== 412) {
    requireOk(response);
  }
  return content.etag;
}

// Copies url and everything inside it to destination (same shape).
async function copyTree(session, url, destination, { items, onStep } = {}) {
  items ??= await itemsOf(session, url);
  const versions = new Map();
  for (const item of items) {
    const target = destination + item.slice(url.length);
    if (isFolder(item)) {
      await makeFolder(session, target);
    }
    else {
      versions.set(item, await copyFile(session, item, target));
    }
    onStep?.(item);
  }
  return { items, versions };
}

// Deletes items deepest first. A file is only deleted while it still has
// the version that was copied. Something already gone is fine. Stops at the
// first failure and reports what remains.
async function removeItems(session, items, versions = new Map(), { onStep } = {}) {
  const order = [...items].reverse();
  for (const [index, item] of order.entries()) {
    const version = versions.get(item);
    const response = await session.client.delete(item, {
      redirect: 'error',
      headers: version ? { 'If-Match': version } : {}
    });
    if (response.status === 404) {
      onStep?.(item);
      continue;
    }
    if (!response.ok) {
      const error = new Error(
        response.status === 412
          ? 'files: “' + nameOf(item) + '” changed while it was being ' +
            'deleted. It was kept.'
          : 'files: “' + nameOf(item) + '” could not be deleted (' +
            response.status + ').'
      );
      error.status = response.status;
      error.remaining = order.slice(index).reverse();
      throw error;
    }
    onStep?.(item);
  }
}

export function deletePermanently(session, summary, { onProgress } = {}) {
  const total = summary.items.length;
  let done = 0;
  onProgress?.({ phase: 'deleting', done, total });
  return removeItems(session, summary.items, new Map(), {
    onStep: (item) => {
      done += 1;
      onProgress?.({ phase: 'deleting', done, total, item });
    }
  });
}

// Prepares `.trash/` in a storage. In the user's own storage it gets an
// owner-only access rule (WAC). Returns whether it is private: false when
// anyone can read it, null when that could not be checked.
export async function prepareTrash(session, root) {
  const trash = root + trashFolderName;
  const existing = await session.client.head(trash);
  if (existing.status === 404) {
    await makeFolder(session, trash);
    if (session.storage.includes(root)) {
      await restrictToOwner(session, trash);
    }
  }
  const anonymous = createSolidMetroClient(trash, { oidc: false, oldm: false });
  const response = await anonymous.head(trash);
  if ([401, 403].includes(response.status)) {
    return true;
  }
  return response.ok ? false : null;
}

async function restrictToOwner(session, folder) {
  const response = await session.client.head(folder);
  const [rules] = linkTargets(response.headers.get('Link'), 'acl', folder);
  if (!rules) {
    return;
  }
  const graph = new StateGraph('', rules);
  const owner = named(rules + '#owner');
  graph.add(owner, 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type',
    named(acl + 'Authorization'));
  graph.add(owner, acl + 'agent', named(session.webId));
  graph.add(owner, acl + 'accessTo', named(folder));
  graph.add(owner, acl + 'default', named(folder));
  for (const mode of ['Read', 'Write', 'Control']) {
    graph.add(owner, acl + 'mode', named(acl + mode));
  }
  // If the rule cannot be written, prepareTrash reports the folder as not
  // private and Files warns.
  await session.client.put(rules, {
    body: graph.write(),
    headers: { 'Content-Type': 'text/turtle', 'If-None-Match': '*' }
  });
}

// A unique, readable name for a trash entry, e.g. 2026-12-02T10-46-53Z-k3f9.
export function newEntryId(now = new Date()) {
  const time = now.toISOString().replace(/\.\d+Z$/, 'Z').replaceAll(':', '-');
  return time + '-' + Math.random().toString(36).slice(2, 6);
}

async function writeRecord(session, record, { original, item, deletedAt }) {
  const graph = new StateGraph('', record);
  const entry = named(record);
  graph.add(entry, 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type',
    named(apps + 'TrashEntry'));
  graph.add(entry, apps + 'originalLocation', named(original));
  graph.add(entry, apps + 'trashedItem', named(item));
  graph.add(entry, apps + 'deletedAt', literal(deletedAt, xsd + 'dateTime'));
  graph.add(entry, apps + 'deletedBy', named(session.webId));
  const response = await session.client.put(record, {
    body: graph.write(),
    headers: { 'Content-Type': 'text/turtle', 'If-None-Match': '*' }
  });
  if (response.status !== 412) {
    requireOk(response);
  }
}

// Moves url into the trash of its storage. Run again with the same id to
// finish an interrupted move.
export async function moveToTrash(
  session,
  url,
  { id = newEntryId(), items, onProgress } = {}
) {
  const root = await storageRoot(session, url);
  const trash = root + trashFolderName;
  if (url.startsWith(trash) || url === root) {
    throw new Error('files: This item cannot be moved to the trash.');
  }
  const tree = items ?? await itemsOf(session, url);
  const total = tree.length * 2;
  let done = 0;
  onProgress?.({ phase: 'moving', done, total });
  const record = trash + id + '.ttl';
  const item = trash + id + '/' + nameOf(url);
  await writeRecord(session, record, {
    original: url, item, deletedAt: new Date().toISOString()
  });
  await makeFolder(session, trash + id + '/');
  const step = (current) => {
    done += 1;
    onProgress?.({ phase: 'moving', done, total, item: current });
  };
  const { items: copied, versions } = await copyTree(session, url, item, {
    items: tree, onStep: step
  });
  await removeItems(session, copied, versions, { onStep: step });
  // Apps that understand link metadata learn the item was deleted.
  try {
    await markResourceDeleted(session.client, url);
  }
  catch (error) {
    if (error.code !== 'link_metadata_unsupported') {
      error.afterMove = true;
      throw error;
    }
  }
  return { id, record, item, root };
}

function readRecord(record, source) {
  const graph = new StateGraph(source, record);
  const entry = named(record);
  const value = (predicate, kind) => graph.one(entry, apps + predicate, kind, true);
  const item = value('trashedItem', 'iri').id;
  return {
    record,
    item,
    original: value('originalLocation', 'iri').id,
    deletedAt: new Date(value('deletedAt', 'dateTime').value),
    name: nameOf(item)
  };
}

// The trash entries in a storage, newest first. Entries older than the
// retention period are removed for good.
export async function trashEntries(session, root, now = new Date()) {
  const trash = root + trashFolderName;
  const head = await session.client.head(trash);
  if (head.status === 404) {
    return [];
  }
  const entries = [];
  const listed = await session.solid.contains(trash, { cache: 'no-cache' });
  for (const { url } of listed) {
    if (!url.endsWith('.ttl')) {
      continue;
    }
    const response = requireOk(await session.client.get(url, {
      headers: { Accept: 'text/turtle' }, cache: 'no-cache'
    }));
    const entry = readRecord(url, await response.text());
    const age = (now - entry.deletedAt) / (24 * 60 * 60 * 1000);
    if (age > daysKept) {
      await removeEntry(session, entry);
    }
    else {
      entries.push(entry);
    }
  }
  return entries.sort((left, right) => right.deletedAt - left.deletedAt);
}

// Deletes a trash entry for good: its item, its folder and its record.
export async function removeEntry(session, entry, { onProgress } = {}) {
  const entryFolder = parentContainer(entry.item);
  const items = await itemsOf(session, entry.item).catch((error) => {
    if ((error.status ?? error.cause?.status) === 404) {
      return [];
    }
    throw error;
  });
  const total = items.length + 2;
  let done = 0;
  onProgress?.({ phase: 'deleting', done, total });
  const step = (current) => {
    done += 1;
    onProgress?.({ phase: 'deleting', done, total, item: current });
  };
  await removeItems(session, [entryFolder, ...items], new Map(), { onStep: step });
  await removeItems(session, [entry.record], new Map(), { onStep: step });
}

// Moves a trash entry back to its original location. Never overwrites:
// when something exists there now, nothing is restored.
export async function restoreEntry(session, entry, { onProgress } = {}) {
  const existing = await session.client.head(entry.original, {
    cache: 'no-cache'
  });
  if (existing.status !== 404) {
    throw new Error('files: Something now exists at the original location ' +
      'of “' + entry.name + '”. It stays in the trash.');
  }
  const tree = await itemsOf(session, entry.item);
  const total = tree.length * 2 + 2;
  let done = 0;
  onProgress?.({ phase: 'restoring', done, total });
  const step = (current) => {
    done += 1;
    onProgress?.({ phase: 'restoring', done, total, item: current });
  };
  const { items, versions } = await copyTree(
    session, entry.item, entry.original, { items: tree, onStep: step }
  );
  await removeItems(session, [parentContainer(entry.item), ...items], versions, {
    onStep: step
  });
  await removeItems(session, [entry.record], new Map(), { onStep: step });
  try {
    await unmarkResourceDeleted(session.client, entry.original);
  }
  catch (error) {
    if (error.code !== 'link_metadata_unsupported') {
      throw error;
    }
  }
}
