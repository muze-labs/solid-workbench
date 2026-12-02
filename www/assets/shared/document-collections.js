import { h as httpUrl, J as documentUrl, K as parentContainer, N as loadContainerMetadata, O as metadataState, n as named, S as StateGraph, H as rdf, b as literal, Q as xsd, s as sameTerm, l as local, c as loadDocument, F as sameGraph, d as saveDocument, z as workspace, C as collection, A as resource, B as solid, R as graph, T as strongETag, U as readFile, V as copyBytes, X as digest, E as requireOk, Y as copyDocument, p as prefixes, o as oldm$1, Z as saveLinkMetadata } from './data.js';

function containers(uri) {
  const result = [];
  let folder = parentContainer(uri);
  for (let count = 0; count < 64; count++) {
    result.unshift(folder);
    const parent = parentContainer(folder);
    if (parent === folder) {
      return result;
    }
    folder = parent;
  }
  throw new Error(
    'resource-resolution: Folder depth exceeds the supported limit.'
  );
}
// Authority comes from the advertised parent description, never a document's
// own sidecar or arbitrary assertions encountered while reading its content.
async function resourceMetadata(client, uri) {
  const file = documentUrl(uri);
  const folders = containers(file);
  const cache = new Map();
  for (const folder of folders) {
    const parent = parentContainer(folder);
    if (parent === folder) {
      continue;
    }
    if (!cache.has(parent)) {
      cache.set(
        parent,
        await loadContainerMetadata(client, parent, {
          redirect: 'error',
          strict: true
        })
      );
    }
    const marker = metadataState(cache.get(parent), folder);
    if (marker) {
      if (marker.target) {
        if (!new URL(marker.target).pathname.endsWith('/')) {
          throw new Error(
            'resource-resolution: A folder forwarding target must end in /.'
          );
        }
        marker.target = httpUrl(file.slice(folder.length), marker.target);
      }
      return { ...marker, subject: folder, document: cache.get(parent) };
    }
  }
  const parent = parentContainer(file);
  const document = cache.has(parent)
    ? cache.get(parent)
    : await loadContainerMetadata(client, parent, {
        redirect: 'error',
        strict: true
      });
  return { ...metadataState(document, file), subject: file, document };
}
async function resolveResource(client, original) {
  original = httpUrl(original);
  let current = original;
  let temporary = false;
  const visited = new Set();
  const steps = [];
  for (let count = 0; count < 12; count++) {
    if (visited.has(current)) {
      throw new Error(
        'resource-resolution: Forwarding loop; the original reference is retained.'
      );
    }
    visited.add(current);
    const metadata = await resourceMetadata(client, current);
    if (metadata.kind === 'deleted' || metadata.kind === 'forget') {
      return { original, current, status: 'deleted', temporary, steps };
    }
    if (metadata.target) {
      const target = new URL(metadata.target);
      if (!target.hash) {
        target.hash = new URL(current).hash;
      }
      steps.push({ from: current, to: target.href, kind: metadata.kind });
      temporary ||= metadata.kind === 'redirectTemporary';
      current = target.href;
      continue;
    }
    return { original, current, status: 'available', temporary, steps };
  }
  throw new Error(
    'resource-resolution: Too many forwarding steps; the original reference is retained.'
  );
}

const documentCollections = 'https://vocab.muze.nl/collections#';
const collectionTitle = 'http://purl.org/dc/terms/title';
const collectionModified = 'http://purl.org/dc/terms/modified';
const collectionDeleted =
  'https://purl.org/pdsinterop/link-metadata#deleted';
const collectionTypes = ['Collection', 'Entry', 'Group'];
const fields$1 = {
  Collection: ['version', 'destination'],
  Entry: [
    'collection',
    'document',
    'originalDocument',
    'kind',
    'managed',
    'group'
  ],
  Group: ['collection']
};

function error(message) {
  throw new Error('document-collection-rdf: ' + message);
}
function classSubjects(graph, type) {
  if (
    graph.quads.some(
      (quad) =>
        quad.predicate.id === rdf + 'type' &&
        quad.object.id === documentCollections + type &&
        quad.subject.termType !== 'NamedNode'
    )
  ) {
    error('Collection records need stable named identities.');
  }
  return [
    ...new Set(
      graph.quads
        .filter(
          (quad) =>
            quad.predicate.id === rdf + 'type' &&
            quad.object.id === documentCollections + type
        )
        .map((quad) => quad.subject.id)
    )
  ].map(named);
}
function collectionRoot(graph) {
  const roots = classSubjects(graph, 'Collection');
  if (roots.length !== 1) {
    error('Expected one named Collection; the source is retained.');
  }
  return roots[0];
}
function folder(value) {
  const url = httpUrl(value);
  if (!new URL(url).pathname.endsWith('/') || new URL(url).hash) {
    error('Choose a document folder ending in /.');
  }
  return url;
}
function members(graph, root, type) {
  return classSubjects(graph, type).filter((subject) =>
    graph
      .values(subject, documentCollections + 'collection')
      .some((value) => sameTerm(value, root))
  );
}
function deleted(graph, subject) {
  return graph.values(subject, collectionDeleted).length > 0;
}
function readDocumentCollection(graph) {
  const root = collectionRoot(graph);
  const version = graph.one(
    root,
    documentCollections + 'version',
    'integer',
    true
  );
  if (version.value !== '1') {
    error('This collection version is unsupported; the source is retained.');
  }
  const title = graph.one(root, collectionTitle, 'string', true).value;
  const destination = folder(
    graph.one(root, documentCollections + 'destination', 'iri', true).id
  );
  const groups = members(graph, root, 'Group').map((subject) => {
    graph.one(subject, documentCollections + 'collection', 'iri', true);
    return {
      id: subject.id,
      title: graph.one(subject, collectionTitle, 'string', true).value,
      deleted: deleted(graph, subject)
    };
  });
  const entries = members(graph, root, 'Entry').map((subject) => {
    graph.one(subject, documentCollections + 'collection', 'iri', true);
    const uri = httpUrl(
      graph.one(subject, documentCollections + 'document', 'iri', true).id
    );
    const groups = graph.values(subject, documentCollections + 'group');
    if (groups.some((value) => value.termType !== 'NamedNode')) {
      error('Group references must be named resources.');
    }
    const managed = graph.one(
      subject,
      documentCollections + 'managed',
      'boolean'
    );
    if (managed && !['true', 'false', '1', '0'].includes(managed.value)) {
      error('Invalid document management flag.');
    }
    return {
      id: subject.id,
      document: uri,
      originalDocument: httpUrl(
        graph.one(subject, documentCollections + 'originalDocument', 'iri')
          ?.id || uri
      ),
      title: graph.one(subject, collectionTitle, 'string')?.value || uri,
      kind:
        graph.one(subject, documentCollections + 'kind', 'string')?.value || '',
      managed: ['true', '1'].includes(managed?.value),
      groups: groups.map((value) => value.id),
      deleted: deleted(graph, subject)
    };
  });
  return { id: root.id, title, destination, groups, entries };
}
function createDocumentCollection(uri, title, destination) {
  if (typeof title !== 'string' || !title.trim()) {
    error('Choose a collection title.');
  }
  const url = httpUrl(uri);
  const root = named(new URL(url).hash ? url : url + '#collection');
  const graph = new StateGraph('', documentUrl(url));
  graph.add(root, rdf + 'type', named(documentCollections + 'Collection'));
  graph.set(root, documentCollections + 'version', literal(1, xsd + 'integer'));
  graph.set(root, collectionTitle, literal(title.trim()));
  graph.set(
    root,
    documentCollections + 'destination',
    named(folder(destination))
  );
  graph.set(
    root,
    collectionModified,
    literal(new Date().toISOString(), xsd + 'dateTime')
  );
  readDocumentCollection(graph);
  return graph;
}
async function collectionEntryId(collectionUrl, root, uri) {
  const value = root + '\n' + httpUrl(uri);
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value)
  );
  const hash = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return documentUrl(collectionUrl) + '#entry-' + hash;
}
function editableSubjects(graph) {
  const result = new Map();
  if (!graph.quads.length) {
    return result;
  }
  const root = collectionRoot(graph);
  result.set(root.id, 'Collection');
  for (const type of ['Entry', 'Group']) {
    for (const subject of members(graph, root, type)) {
      if (result.has(subject.id)) {
        error('Collection records cannot have conflicting roles.');
      }
      result.set(subject.id, type);
    }
  }
  return result;
}
function editableTriple(quad, subjects) {
  const type = subjects.get(quad.subject.id);
  if (!type) {
    return false;
  }
  if (quad.predicate.id === rdf + 'type') {
    return quad.object.id === documentCollections + type;
  }
  return [
    collectionTitle,
    collectionModified,
    collectionDeleted,
    ...fields$1[type].map((field) => documentCollections + field)
  ].includes(quad.predicate.id);
}
// The library merges editable fields. Full native graphs remain authoritative;
// Unconnected anonymous structures must bypass the object-graph writer, which
// still omits them even though reachable shared/cyclic nodes now round-trip.
function projectDocumentCollection(graph) {
  const subjects = editableSubjects(graph);
  const projection = graph.clone();
  projection.quads = graph.quads.filter((quad) =>
    editableTriple(quad, subjects)
  );
  return projection;
}
function applyDocumentCollectionFields(graph, projection) {
  const subjects = editableSubjects(projection);
  const next = graph.clone();
  next.quads = graph.quads.filter((quad) => !editableTriple(quad, subjects));
  next.quads.push(
    ...projection.quads.filter((quad) => editableTriple(quad, subjects))
  );
  return next;
}
const collectionScalarPredicates = [
  collectionTitle,
  collectionModified,
  collectionDeleted,
  ...new Set(
    collectionTypes.flatMap((type) =>
      fields$1[type].map((field) => documentCollections + field)
    )
  )
];

const cacheFields = ['local-dirty', 'local-creating'];

class DocumentCollection {
  constructor({ url, owner = '', session = null, store } = {}) {
    this.url = documentUrl(httpUrl(url));
    this.owner = owner;
    this.session = session;
    this.store =
      store ||
      local.indexedDB('solid-document-collections', {
        key: owner + '\n' + this.url
      });
    this.raw = new StateGraph('', this.url);
    this.dirty = false;
    this.creating = false;
    this.error = null;
  }
  content() {
    const result = this.raw.clone();
    if (result.quads.length) {
      const root = collectionRoot(result);
      for (const field of cacheFields) {
        result.set(root, documentCollections + field);
      }
    }
    return result;
  }
  state() {
    return readDocumentCollection(this.content());
  }
  async persist(next) {
    const cache = next.clone();
    const root = collectionRoot(cache);
    cache.set(root, documentCollections + 'local-dirty', literal(this.dirty, xsd + 'boolean'));
    cache.set(
      root,
      documentCollections + 'local-creating',
      literal(this.creating, xsd + 'boolean')
    );
    await this.store.save(cache.write());
    this.raw = cache;
  }
  async open({ create } = {}) {
    this.raw = new StateGraph(await this.store.load(), this.url);
    if (this.raw.quads.length) {
      const root = collectionRoot(this.raw);
      this.dirty =
        this.raw.one(root, documentCollections + 'local-dirty', 'boolean')?.value === 'true';
      this.creating =
        this.raw.one(root, documentCollections + 'local-creating', 'boolean')?.value === 'true';
      this.state();
    }
    else if (create) {
      this.dirty = true;
      this.creating = true;
      await this.persist(
        createDocumentCollection(this.url, create.title, create.destination)
      );
    }
    this.initializeWorkspace();
    await this.workspace.openResource('collection');
    this.error =
      this.workspace.status.sources.remote?.error ||
      this.workspace.status.sources.local?.error ||
      null;
    if (!this.raw.quads.length && this.error) {
      throw this.error;
    }
    this.state();
    return this;
  }
  requireSession() {
    if (!this.session || this.session.webId !== this.owner) {
      const error = new Error(
        'document-collection: Connect with this collection’s account.'
      );
      error.code = 'sign_in_required';
      throw error;
    }
    return this.session;
  }
  async readRemote() {
    const session = this.requireSession();
    const record = await session.perform(
      () =>
        loadDocument(session.client, this.url, {
          allowMissing: this.creating,
          redirect: 'error'
        }),
      { interactive: false }
    );
    const native = new StateGraph(record.source || '', this.url);
    if (!record.missing) {
      readDocumentCollection(native);
      if (this.creating) {
        if (!sameGraph(native.write(), this.content().write(), this.url)) {
          const error = new Error(
            'document-collection: This file already exists. Choose another file; your local collection is retained.'
          );
          error.code = 'collection_exists';
          throw error;
        }
        this.creating = false;
      }
      const root = collectionRoot(native);
      if (cacheFields.some((field) => native.values(root, documentCollections + field).length)) {
        throw new Error(
          'document-collection: Remote collection contains local recovery fields. Data is retained.'
        );
      }
    }
    this.remote = record;
    return projectDocumentCollection(native).write();
  }
  async writeLocal(fields, options = {}) {
    const base =
      this.remote && !this.remote.missing
        ? new StateGraph(this.remote.source, this.url)
        : this.content();
    const next = applyDocumentCollectionFields(
      base,
      new StateGraph(fields, this.url)
    );
    readDocumentCollection(next);
    // This flag follows the library's admitted save, including one queued after
    // an earlier remote acknowledgement. No second save queue is needed.
    if (options.collectionEdit) {
      this.dirty = true;
    }
    await this.persist(next);
    return { ok: true };
  }
  async writeRemote(fields) {
    const session = this.requireSession();
    const base = this.remote.missing
      ? this.content()
      : new StateGraph(this.remote.source, this.url);
    const next = applyDocumentCollectionFields(
      base,
      new StateGraph(fields, this.url)
    );
    readDocumentCollection(next);
    const saved = await session.perform(
      () =>
        saveDocument(
          session.client,
          {
            ...this.remote,
            graph: next
          },
          { redirect: 'error' }
        ),
      { interactive: false }
    );
    this.remote = saved;
    this.creating = false;
    this.dirty = false;
    await this.persist(this.content());
    return saved;
  }
  initializeWorkspace() {
    this.workspace = workspace({
      context: oldm.context(),
      resources: [
        resource('collection', {
          baseURI: this.url,
          scalarPredicates: collectionScalarPredicates,
          local: graph.resource({
            id: 'local',
            url: this.store.url || 'memory://document-collection',
            local: true,
            load: async () => projectDocumentCollection(this.content()).write(),
            save: (text, options) => this.writeLocal(text, options)
          }),
          remote: solid.resource(this.url, {
            id: 'remote',
            load: () => this.readRemote(),
            save: (text) => this.writeRemote(text)
          })
        })
      ],
      collections: { records: collection({ sources: ['collection'] }) }
    });
  }
  async sync() {
    const result = await this.workspace.sync('collection');
    this.error = result.error || null;
    if (result.status === 'sync-pending') {
      this.dirty = true;
    }
    if (!result.ok) {
      throw result.error;
    }
    return result;
  }
  modified(id) {
    const previous = this.content().one(
      named(id),
      collectionModified,
      'dateTime'
    );
    const time = Math.max(Date.now(), (Date.parse(previous?.value) || 0) + 1);
    return oldm.literal(new Date(time).toISOString(), {
      type: xsd + 'dateTime'
    });
  }
  async update(id, changes) {
    const node = this.workspace.graph('collection').get(id);
    if (!node) {
      throw new Error(
        'document-collection: This collection record is unavailable.'
      );
    }
    const next = this.workspace.collections.records.update(node, {
      ...changes,
      [collectionModified]: this.modified(id)
    });
    const result = await this.workspace.collections.records.save(next, {
      collectionEdit: true
    });
    if (!result.ok) {
      throw result.error;
    }
    return id;
  }
  async rename(title) {
    if (!title.trim()) {
      throw new Error('document-collection: Choose a collection title.');
    }
    return this.update(this.state().id, { [collectionTitle]: title.trim() });
  }
  async setDestination(url) {
    const next = createDocumentCollection(this.url, this.state().title, url);
    return this.update(this.state().id, {
      [documentCollections + 'destination']: new oldm.NamedNode(
        readDocumentCollection(next).destination
      )
    });
  }
  async addDocument({
    document,
    title = document,
    kind = '',
    managed = false
  } = {}) {
    document = httpUrl(document);
    const state = this.state();
    const existing = state.entries.find(
      (entry) =>
        entry.document === document || entry.originalDocument === document
    );
    if (existing && !existing.deleted) {
      return existing.id;
    }
    const id =
      existing?.id || (await collectionEntryId(this.url, state.id, document));
    const changes = {
      [documentCollections + 'document']: new oldm.NamedNode(document),
      [collectionTitle]: title,
      [documentCollections + 'kind']: kind,
      [documentCollections + 'managed']: oldm.literal(String(managed), { type: xsd + 'boolean' })
    };
    if (existing) {
      const node = this.workspace.graph('collection').get(id);
      node.graph.delete(id, collectionDeleted);
      return this.update(id, changes);
    }
    await this.workspace.createIn(
      'collection',
      {
        id,
        a: documentCollections + 'Entry',
        ...changes,
        [documentCollections + 'collection']: new oldm.NamedNode(state.id),
        [collectionModified]: this.modified(id)
      },
      { collectionEdit: true }
    );
    return id;
  }
  async removeReference(id) {
    if (!this.state().entries.some((entry) => entry.id === id)) {
      throw new Error(
        'document-collection: The document entry is unavailable.'
      );
    }
    return this.update(id, {
      [collectionDeleted]: 'Removed from this collection'
    });
  }
  async repairReference(id, document) {
    document = httpUrl(document);
    const entry = this.state().entries.find((entry) => entry.id === id);
    if (!entry) {
      throw new Error(
        'document-collection: The original entry is unavailable.'
      );
    }
    if (entry.document === document) {
      return id;
    }
    return this.update(id, {
      [documentCollections + 'originalDocument']: new oldm.NamedNode(entry.originalDocument),
      [documentCollections + 'document']: new oldm.NamedNode(document)
    });
  }
  async updateSummary(id, title) {
    if (
      this.state().entries.find((entry) => entry.id === id)?.title === title
    ) {
      return id;
    }
    return this.update(id, { [collectionTitle]: title });
  }
  async addGroup(title) {
    if (!title.trim()) {
      throw new Error('document-collection: Choose a group title.');
    }
    const id = this.url + '#group-' + crypto.randomUUID();
    await this.workspace.createIn(
      'collection',
      {
        id,
        a: documentCollections + 'Group',
        [collectionTitle]: title.trim(),
        [documentCollections + 'collection']: new oldm.NamedNode(this.state().id),
        [collectionModified]: this.modified(id)
      },
      { collectionEdit: true }
    );
    return id;
  }
  async setGroups(id, groups) {
    const state = this.state();
    if (
      !state.entries.some((entry) => entry.id === id) ||
      groups.some(
        (groupId) =>
          !state.groups.some(
            (group) => group.id === groupId && !group.deleted
          ) &&
          !state.entries
            .find((entry) => entry.id === id)
            ?.groups.includes(groupId)
      )
    ) {
      throw new Error(
        'document-collection: Choose existing collection entries and groups.'
      );
    }
    if (!groups.length) {
      // OLDM's array writer emits an empty object position for []. Remove the
      // relation through its public graph API before saving the modified record.
      this.workspace.graph('collection').delete(id, documentCollections + 'group');
      return this.update(id, {});
    }
    return this.update(id, {
      [documentCollections + 'group']: groups.map((id) => new oldm.NamedNode(id))
    });
  }
}

// Apps own their preference subject; Preferences need not enumerate app names.
class CollectionPreference {
  constructor({ owner, app, session, store }) {
    this.owner = owner;
    this.app = named(app);
    this.session = session;
    this.store =
      store ||
      local.indexedDB('solid-collection-preferences', {
        key: owner + '\n' + app
      });
    this.predicate = documentCollections + 'defaultCollection';
  }
  read(graph) {
    const value = graph.one(this.app, this.predicate, 'iri');
    return value ? httpUrl(value.id) : '';
  }
  async load() {
    const cache = new StateGraph(await this.store.load());
    this.value = this.read(cache);
    this.pending =
      cache.one(this.app, documentCollections + 'pendingDefault', 'iri')?.id ||
      '';
    this.error = null;
    try {
      const session = this.requireSession();
      this.document = await session.perform(
        () =>
          loadDocument(session.client, session.preferencesUrl, {
            allowMissing: true
          }),
        { interactive: false }
      );
      const graph = new StateGraph(
        this.document.source || '',
        this.document.url
      );
      const value = this.read(graph);
      const next = cache.clone();
      next.set(this.app, this.predicate);
      if (value) {
        next.set(this.app, this.predicate, named(value));
      }
      await this.store.save(next.write());
      this.value = value;
    }
    catch (error) {
      this.error = error;
    }
    return this.value;
  }
  requireSession() {
    if (
      !this.session ||
      this.session.webId !== this.owner ||
      !this.session.preferencesUrl
    ) {
      throw new Error(
        'collection-preference: Connect an account with a preferences file.'
      );
    }
    return this.session;
  }
  async prepareDefault(value) {
    value = httpUrl(value);
    const cache = new StateGraph(await this.store.load());
    cache.set(this.app, documentCollections + 'pendingDefault', named(value));
    await this.store.save(cache.write());
    this.pending = value;
  }
  async save(value, { onlyIfMissing = false } = {}) {
    value = httpUrl(value);
    const session = this.requireSession();
    // Re-read before each explicit change; unavailable preferences are never
    // treated as an empty document. saveDocument supplies the conditional write.
    const document = await session.perform(
      () =>
        loadDocument(session.client, session.preferencesUrl, {
          allowMissing: true
        }),
      { interactive: false }
    );
    const graph = new StateGraph(document.source || '', document.url);
    const existing = this.read(graph);
    if (onlyIfMissing && existing) {
      return this.load();
    }
    graph.set(this.app, this.predicate, named(value));
    this.document = await session.perform(
      () => saveDocument(session.client, { ...document, graph }),
      { interactive: false }
    );
    const cache = new StateGraph('');
    cache.set(this.app, this.predicate, named(value));
    await this.store.save(cache.write());
    this.value = value;
    this.pending = '';
    this.error = null;
    return value;
  }
}

const ns$1 = 'https://vocab.muze.nl/collections#';
const root$1 = named('urn:muze:solid-apps:file-operation');
const fields = [
  'kind',
  'source',
  'target',
  'etag',
  'digest',
  'targetDigest',
  'targetEtag',
  'stage'
];
const links = new Set(['source', 'target']);
function file(value) {
  const url = new URL(httpUrl(value));
  if (url.hash || url.search || url.pathname.endsWith('/')) {
    throw new Error(
      'resource-lifecycle: Choose a whole file without a query or fragment.'
    );
  }
  return url.href;
}
class ResourceLifecycle {
  constructor({ owner, session, store }) {
    this.owner = owner;
    this.session = session;
    this.store =
      store || local.indexedDB('solid-file-operation', { key: owner });
    this.pending = null;
    this.graph = new StateGraph('');
  }
  async open() {
    const graph = new StateGraph(await this.store.load());
    this.graph = graph;
    if (graph.quads.length) {
      this.pending = Object.fromEntries(
        fields.map((field) => [
          field,
          links.has(field)
            ? graph.one(root$1, ns$1 + field, 'iri')?.id || ''
            : graph.one(root$1, ns$1 + field, 'string')?.value || ''
        ])
      );
      file(this.pending.source);
      if (this.pending.kind === 'move') {
        file(this.pending.target);
      }
      if (
        !['move', 'delete'].includes(this.pending.kind) ||
        ![
          'prepared',
          'copying',
          'copy-conflict',
          'copied',
          'deleting',
          'removed',
          'complete'
        ].includes(this.pending.stage) ||
        !strongETag(this.pending.etag) ||
        !/^[a-f0-9]{64}$/.test(this.pending.digest)
      ) {
        throw new Error(
          'resource-lifecycle: Unsupported operation journal; data is retained.'
        );
      }
    }
    return this;
  }
  // Caller-owned native RDF shares the durable intent write, without teaching
  // this engine how to interpret that context.
  async record(changes, context = null) {
    const next = { ...this.pending, ...changes };
    const graph = this.graph.clone();
    if (context) {
      for (const quad of context.clone().quads) {
        if (
          quad.subject.termType === root$1.termType &&
          quad.subject.id === root$1.id &&
          quad.predicate.id.startsWith(ns$1) &&
          fields.includes(quad.predicate.id.slice(ns$1.length))
        ) {
          throw new Error(
            'resource-lifecycle: Context cannot replace operation state.'
          );
        }
        graph.add(quad.subject, quad.predicate.id, quad.object);
      }
    }
    for (const field of fields) {
      graph.set(root$1, ns$1 + field);
      if (next[field]) {
        graph.set(
          root$1,
          ns$1 + field,
          links.has(field) ? named(next[field]) : literal(next[field])
        );
      }
    }
    await this.store.save(graph.write());
    this.graph = graph;
    this.pending = next;
  }
  requireSession() {
    if (!this.session || this.session.webId !== this.owner) {
      throw new Error(
        'resource-lifecycle: Reconnect this operation’s account before retrying.'
      );
    }
    return this.session;
  }
  async begin({
    kind,
    source,
    target = '',
    confirmed = false,
    context = null
  }) {
    if (!confirmed || !['move', 'delete'].includes(kind)) {
      throw new Error('resource-lifecycle: Explicit confirmation is required.');
    }
    if (this.pending) {
      throw new Error(
        'resource-lifecycle: Finish the recorded file operation first.'
      );
    }
    source = file(source);
    target = kind === 'move' ? file(target) : '';
    if (source === target) {
      throw new Error('resource-lifecycle: Choose a different destination.');
    }
    const session = this.requireSession();
    await session.perform(
      async () => {
        const metadata = await resourceMetadata(session.client, source);
        if (metadata.kind || !metadata.document) {
          throw new Error(
            'resource-lifecycle: The original file must have an unambiguous advertised parent description.'
          );
        }
        if (metadata.document.url === source) {
          throw new Error(
            'resource-lifecycle: A folder description cannot be moved or deleted as an ordinary file.'
          );
        }
        if (kind === 'move') {
          const destination = await resourceMetadata(session.client, target);
          if (destination.kind || !destination.document) {
            throw new Error(
              'resource-lifecycle: Choose a new destination with an advertised parent description. Retired addresses cannot be reused.'
            );
          }
        }
        const content = await readFile(session.client, source);
        if (!content) {
          throw new Error(
            'resource-lifecycle: The source file is unavailable.'
          );
        }
        await this.record(
          {
            kind,
            source,
            target,
            etag: content.etag,
            digest: content.digest,
            stage: 'prepared'
          },
          context
        );
      },
      { interactive: false }
    );
    return this.retry();
  }
  async retry() {
    const session = this.requireSession();
    if (!this.pending) {
      return null;
    }
    return session.perform(() => this.perform(session.client), {
      interactive: false
    });
  }
  async perform(client) {
    const operation = this.pending;
    if (operation.stage === 'complete') {
      return operation;
    }
    if (operation.stage === 'copy-conflict') {
      throw new Error(
        'resource-lifecycle: The destination already exists. Stop this operation and choose another file; the source is retained.'
      );
    }
    if (operation.stage === 'prepared' && operation.kind === 'move') {
      const source = await readFile(client, operation.source);
      if (
        !source ||
        source.etag !== operation.etag ||
        source.digest !== operation.digest
      ) {
        throw new Error(
          'resource-lifecycle: The source changed. Its content was retained.'
        );
      }
      const bytes = copyBytes(source, operation);
      await this.record({
        targetDigest: await digest(bytes),
        stage: 'copying'
      });
      // The intent is durable before PUT. A lost response is reconciled by
      // reading the destination; retry never blindly replaces an existing file.
      const response = await client.put(operation.target, {
        redirect: 'error',
        body: bytes,
        headers: { 'Content-Type': source.type, 'If-None-Match': '*' }
      });
      if (response.status === 412) {
        await this.record({ stage: 'copy-conflict' });
      }
      requireOk(response);
    }
    if (this.pending.stage === 'copying') {
      let target = await readFile(client, operation.target);
      if (!target) {
        const source = await readFile(client, operation.source);
        if (
          !source ||
          source.etag !== operation.etag ||
          source.digest !== operation.digest
        ) {
          throw new Error(
            'resource-lifecycle: The source changed before the copy completed.'
          );
        }
        const bytes = copyBytes(source, operation);
        if ((await digest(bytes)) !== this.pending.targetDigest) {
          throw new Error(
            'resource-lifecycle: The pending copy no longer matches.'
          );
        }
        const response = await client.put(operation.target, {
          redirect: 'error',
          body: bytes,
          headers: { 'Content-Type': source.type, 'If-None-Match': '*' }
        });
        if (response.status === 412) {
          await this.record({ stage: 'copy-conflict' });
        }
        requireOk(response);
        target = await readFile(client, operation.target);
      }
      if (!target || target.digest !== this.pending.targetDigest) {
        throw new Error(
          'resource-lifecycle: Destination content differs. The source was retained.'
        );
      }
      await this.record({ targetEtag: target.etag, stage: 'copied' });
    }
    if (['prepared', 'copied', 'deleting'].includes(this.pending.stage)) {
      const metadata = await resourceMetadata(client, operation.source);
      if (metadata.kind) {
        throw new Error(
          'resource-lifecycle: Source metadata changed. Physical removal is unconfirmed.'
        );
      }
      if (operation.kind === 'move') {
        const target = await readFile(client, operation.target);
        if (
          !target ||
          target.etag !== this.pending.targetEtag ||
          target.digest !== this.pending.targetDigest
        ) {
          throw new Error(
            'resource-lifecycle: The destination changed. The source was retained.'
          );
        }
      }
      const source = await readFile(client, operation.source);
      if (source) {
        if (
          source.etag !== operation.etag ||
          source.digest !== operation.digest
        ) {
          throw new Error(
            'resource-lifecycle: The source changed. Its content was retained.'
          );
        }
        await this.record({ stage: 'deleting' });
        requireOk(
          await client.delete(operation.source, {
            redirect: 'error',
            headers: { 'If-Match': operation.etag }
          })
        );
        if (await readFile(client, operation.source)) {
          throw new Error(
            'resource-lifecycle: The server still returns source content. Removal is unconfirmed.'
          );
        }
      }
      else if (this.pending.stage !== 'deleting') {
        throw new Error(
          'resource-lifecycle: Source disappeared before removal was requested. Review the operation.'
        );
      }
      await this.record({ stage: 'removed' });
    }
    if (this.pending.stage === 'removed') {
      const metadata = await loadContainerMetadata(
        client,
        parentContainer(operation.source),
        {
          redirect: 'error',
          strict: true
        }
      );
      if (!metadata) {
        throw new Error(
          'resource-lifecycle: Content removed; parent metadata is unavailable. Retry to finish.'
        );
      }
      const expected =
        operation.kind === 'move' ? 'redirectPermanent' : 'deleted';
      const current = metadataState(metadata, operation.source);
      if (
        current &&
        (current.kind !== expected ||
          (operation.kind === 'move' && current.target !== operation.target))
      ) {
        throw new Error(
          'resource-lifecycle: Content removed; forwarding metadata conflicts. Review before retrying.'
        );
      }
      if (!current) {
        const draft = await copyDocument(metadata);
        draft.graph.set(
          operation.source,
          prefixes.lm + expected,
          operation.kind === 'move'
            ? new oldm$1.NamedNode(operation.target, draft.graph)
            : 'Permanently deleted by the user'
        );
        await saveLinkMetadata(client, draft, { redirect: 'error' });
      }
      await this.record({ stage: 'complete' });
    }
    return this.pending;
  }
  async acknowledge() {
    if (this.pending?.stage !== 'complete') {
      throw new Error(
        'resource-lifecycle: An unfinished operation cannot be discarded.'
      );
    }
    await this.store.save('');
    this.graph = new StateGraph('');
    this.pending = null;
  }
  async cancel() {
    if (
      !['prepared', 'copying', 'copied', 'copy-conflict'].includes(
        this.pending?.stage
      )
    ) {
      throw new Error(
        'resource-lifecycle: Removal may have started. Reconcile the operation before clearing it.'
      );
    }
    // Cancellation retains both files. It never tries to roll back a copy by
    // issuing another destructive request.
    await this.store.save('');
    this.graph = new StateGraph('');
    this.pending = null;
  }
}

const ns = 'https://vocab.muze.nl/collections#';
const root = named('urn:muze:solid-apps:file-operation');

// The native association shares the physical journal's atomic local write.
// Keep the existing predicates so already-recorded operations can resume.
class CollectionFileOperation {
  constructor(options) {
    this.resource = new ResourceLifecycle(options);
  }
  async open() {
    await this.resource.open();
    return this;
  }
  get pending() {
    const operation = this.resource.pending;
    if (!operation) {
      return null;
    }
    const graph = this.resource.graph;
    const collection = graph.one(root, ns + 'collection', 'iri')?.id || '';
    const entry = graph.one(root, ns + 'entry', 'iri')?.id || '';
    if (Boolean(collection) !== Boolean(entry)) {
      throw new Error(
        'collection-file-operation: Incomplete collection association; the journal is retained.'
      );
    }
    return { ...operation, collection, entry };
  }
  async begin({ collection = '', entry = '', ...operation }) {
    if (Boolean(collection) !== Boolean(entry)) {
      throw new Error(
        'collection-file-operation: Supply both collection and entry, or neither.'
      );
    }
    const context = new StateGraph('');
    if (collection) {
      context.set(root, ns + 'collection', named(collection));
      context.set(root, ns + 'entry', named(entry));
    }
    await this.resource.begin({ ...operation, context });
    return this.pending;
  }
  async retry() {
    if (!this.pending) {
      return null;
    }
    await this.resource.retry();
    return this.pending;
  }
  async cancel() {
    await this.resource.cancel();
  }
  async finish({ collection, openCollection, applyLocal }) {
    const operation = this.pending;
    if (!operation || operation.stage !== 'complete') {
      return null;
    }
    this.resource.requireSession();
    if (typeof applyLocal !== 'function') {
      throw new Error(
        'collection-file-operation: Local reconciliation is required before acknowledgement.'
      );
    }
    if (operation.collection) {
      if (collection?.url !== operation.collection) {
        if (typeof openCollection !== 'function') {
          throw new Error(
            'collection-file-operation: Open the associated collection before completion.'
          );
        }
        collection = await openCollection(operation.collection);
      }
      if (!collection) {
        throw new Error(
          'collection-file-operation: The associated collection is unavailable.'
        );
      }
      if (operation.kind === 'move') {
        await collection.repairReference(operation.entry, operation.target);
      }
      else {
        await collection.removeReference(operation.entry);
      }
      await collection.sync();
    }
    await applyLocal(operation);
    await this.resource.acknowledge();
    return operation;
  }
}

var collectionOperationSource = new URL('../authoring/collection-file-operation.module-source-C92dX-Ya.js', import.meta.url).href;

export { CollectionFileOperation as C, DocumentCollection as D, ResourceLifecycle as R, CollectionPreference as a, collectionOperationSource as c, documentCollections as d, resolveResource as r };
//# sourceMappingURL=document-collections.js.map
