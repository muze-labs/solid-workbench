import { p as prefixes, S as StateGraph, m as many, h as httpUrl, v as valueAt, o as oldm, l as local, J as documentUrl, c as loadDocument, f as launchUrl } from './data.js';

var template = "<div style=\"display:contents\"><section aria-label=\"Registered resources\">\n  <p\n    role=\"status\"\n    data-simply-field=\"muzeSolidCollectionDiscoveryStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <div\n    hidden\n    data-simply-field=\"muzeSolidRegisteredCollectionSection\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <h3>Registered collections</h3>\n    <ul\n      aria-label=\"Registered collections\"\n      data-simply-list=\"muzeSolidRegisteredCollections\"\n    >\n      <template\n        ><li>\n          <a\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-muze-solid-registered-resource\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              data-simply-field=\"id\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </div>\n  <div\n    hidden\n    data-simply-field=\"muzeSolidRegisteredItemSection\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <h3>Linked items</h3>\n    <ul aria-label=\"Linked items\" data-simply-list=\"muzeSolidRegisteredItems\">\n      <template\n        ><li>\n          <a\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-muze-solid-registered-resource\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              data-simply-field=\"id\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </div>\n</section>\n</div>";

const solid = 'http://www.w3.org/ns/solid/terms#';
const contains = 'http://www.w3.org/ns/ldp#contains';
const names = [
  'http://purl.org/dc/elements/1.1/title',
  prefixes.dcterms + 'title',
  prefixes.vcard + 'fn',
  prefixes.foaf + 'name',
  'http://www.w3.org/2000/01/rdf-schema#label'
];

function links(node, predicate) {
  return many(valueAt(node, predicate))
    .filter((value) => value instanceof oldm.NamedNode)
    .map((value) => value.id);
}

function registeredReader({
  owner, session,
  cache = (url) => local.indexedDB('solid-type-index-discovery', {
    key: owner + '\n' + url
  })
}) {
  const documents = new Map();
  let incomplete = false;
  function read(iri) {
    let url;
    try {
      url = documentUrl(httpUrl(iri));
    }
    catch {
      incomplete = true;
      return null;
    }
    if (!documents.has(url)) {
      documents.set(url, readDocument(url));
    }
    return documents.get(url);
  }
  async function readDocument(url) {
    if (session?.webId === owner && !session.disconnected &&
        globalThis.navigator?.onLine !== false) {
      try {
        const document = await session.perform(
          () => loadDocument(session.client, url), { interactive: false }
        );
        try {
          await cache(url).save(document.source);
        }
        catch {}
        return document;
      }
      catch (error) {
        incomplete = true;
        if (!(error instanceof TypeError)) {
          return null;
        }
      }
    }
    incomplete = true;
    try {
      const source = await cache(url).load();
      if (source) {
        return {
          url, source,
          graph: oldm.context({ prefixes }).parse(source, url, 'text/turtle')
        };
      }
    }
    catch {}
    return null;
  }

  return { read, get incomplete() { return incomplete; } };
}

async function loadRegisteredResource(owner, session, id) {
  if (!owner || (session && session.webId !== owner)) {
    throw new Error('registered-resources: This account cannot open this resource.');
  }
  const document = await registeredReader({ owner, session }).read(id);
  const node = document?.graph.get(id);
  if (!node) {
    throw new Error('registered-resources: This resource is unavailable.');
  }
  return node;
}

function registeredResourceLabel(node, fallback, title) {
  const name = [title, ...names].filter(Boolean)
    .flatMap((predicate) => many(valueAt(node, predicate)))
    .find((value) => typeof value === 'string' || value instanceof String);
  return name ? String(name) : fallback;
}

async function discoverRegisteredResources({ owner, session, types, cache }) {
  if (!owner) {
    return { resources: [], incomplete: false };
  }
  const reader = registeredReader({ owner, session, cache });
  const { read } = reader;
  const profile = await read(owner);
  const agent = profile?.graph.get(owner) ||
    (session?.webId === owner ? session.profile : null);
  const indexes = new Set();
  function collectIndexes(subject) {
    for (const predicate of ['publicTypeIndex', 'privateTypeIndex']) {
      for (const iri of links(subject, solid + predicate)) {
        indexes.add(iri);
      }
    }
  }
  collectIndexes(agent);
  for (const iri of links(agent, prefixes.pim + 'preferencesFile')) {
    const preferences = await read(iri);
    collectIndexes(preferences?.graph.get(owner));
  }

  const candidates = new Map();
  function include(iri, type) {
    if (!candidates.has(iri)) {
      candidates.set(iri, new Set());
    }
    candidates.get(iri).add(type);
  }

  for (const iri of indexes) {
    const document = await read(iri);
    if (!document) {
      continue;
    }
    // The registration subject may be a blank node.
    const index = new StateGraph(document.source, document.url);
    for (const { subject, predicate, object } of index.quads) {
      const type = object.id;
      if (predicate.id !== solid + 'forClass' ||
          object.termType !== 'NamedNode' || !types.has(type)) {
        continue;
      }
      for (const instance of index.values(subject, solid + 'instance')) {
        if (instance.termType === 'NamedNode') {
          include(instance.id, type);
        }
      }
      for (const container of index.values(subject, solid + 'instanceContainer')) {
        if (container.termType === 'NamedNode') {
          const listing = await read(container.id);
          for (const member of links(listing?.graph.get(container.id), contains)) {
            include(member, type);
          }
        }
      }
    }
  }

  const resources = new Map();
  await Promise.all([...candidates].map(async ([iri, registeredTypes]) => {
    const document = await read(iri);
    if (!document) {
      return;
    }
    const { graph } = document;
    const subjects = new URL(iri).hash ? [graph.get(iri)] : graph.data;
    for (const node of subjects) {
      const type = many(node?.a).find((value) => registeredTypes.has(value));
      if (!type) {
        continue;
      }
      const { kind, label, title, useDocument } = types.get(type);
      let id;
      try {
        id = httpUrl(useDocument ? document.url : node.id);
      }
      catch {
        continue;
      }
      resources.set(id, { id, kind, label: registeredResourceLabel(node, label, title) });
    }
  }));
  return {
    resources: [...resources.values()].sort((first, second) =>
      first.label.localeCompare(second.label) || first.id.localeCompare(second.id)
    ),
    incomplete: reader.incomplete
  };
}

const muzeSolidCollectionDiscovery = {
  templates: { 'muze-solid-collection-discovery': template },
  api: { discoverRegisteredResources, launchUrl },
  actions: {
    async muzeSolidDiscoverCollections() {
      const { host } = this.runtime;
      const owner = host.selectedWebId;
      const session = host.session;
      const attempt = (this.runtime.muzeSolidDiscoveryAttempt || 0) + 1;
      this.runtime.muzeSolidDiscoveryAttempt = attempt;
      this.data.muzeSolidRegisteredCollections = [];
      this.data.muzeSolidRegisteredItems = [];
      this.data.muzeSolidRegisteredCollectionSection = { hidden: '' };
      this.data.muzeSolidRegisteredItemSection = { hidden: '' };
      this.data.muzeSolidCollectionDiscoveryStatus = owner
        ? 'Looking for registered resources…'
        : 'Connect to find registered resources.';
      if (!owner) {
        return;
      }
      const current = () => this.runtime.muzeSolidDiscoveryAttempt === attempt &&
        host.selectedWebId === owner && host.session === session;
      try {
        const { collectionType, type, label, title } =
          this.api.muzeSolidRegisteredDocument;
        const result = await this.api.discoverRegisteredResources({
          owner, session,
          types: new Map([
            [collectionType, {
              kind: 'collection', label: 'Collection', useDocument: true
            }],
            [type, { kind: 'item', label, title, useDocument: true }]
          ])
        });
        if (!current()) {
          return;
        }
        const page = new URL(location.href);
        page.hash = '';
        page.searchParams.delete('webid');
        page.searchParams.delete('resource');
        const rows = result.resources.map((entry) => ({
          ...entry,
          link: {
            href: this.api.launchUrl(page.href, {
              webId: owner, resource: entry.id
            }),
            'data-muze-solid-registered-resource': entry.id
          }
        }));
        this.data.muzeSolidRegisteredCollections = rows.filter((row) =>
          row.kind === 'collection');
        this.data.muzeSolidRegisteredItems = rows.filter((row) =>
          row.kind === 'item');
        this.data.muzeSolidRegisteredCollectionSection = {
          hidden: this.data.muzeSolidRegisteredCollections.length ? null : ''
        };
        this.data.muzeSolidRegisteredItemSection = {
          hidden: this.data.muzeSolidRegisteredItems.length ? null : ''
        };
        this.data.muzeSolidCollectionDiscoveryStatus = result.incomplete
          ? 'Some registered resources are unavailable. Showing what could be opened.'
          : rows.length ? '' : 'No compatible registered resources found.';
      }
      catch {
        if (current()) {
          this.data.muzeSolidCollectionDiscoveryStatus =
            'Registered resources could not be read.';
        }
      }
    }
  }
};

export { discoverRegisteredResources as d, loadRegisteredResource as l, muzeSolidCollectionDiscovery as m, registeredResourceLabel as r };
//# sourceMappingURL=collection-discovery.js.map
