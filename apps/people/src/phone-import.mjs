import {
  httpUrl,
  prefixes,
  loadDocument,
  saveDocument,
  documentUrl
} from '@muze-labs/solid-app-data';
import {
  loadContainerMetadata,
  parentContainer,
  metadataState
} from '@muze-labs/solid-app-data/link-metadata.mjs';
import {
  StateGraph,
  sameGraph,
  named,
  literal,
  rdf
} from '@muze-labs/solid-app-data/state-rdf.mjs';

const v = prefixes.vcard;
const scalar = {
  fn: 'fn',
  nickname: 'nickname',
  note: 'note',
  title: 'title',
  role: 'role',
  org: 'organization-name'
};
const components = {
  n: [
    'family-name',
    'given-name',
    'additional-name',
    'honorific-prefix',
    'honorific-suffix'
  ],
  adr: [
    'post-office-box',
    'extended-address',
    'street-address',
    'locality',
    'region',
    'postal-code',
    'country-name'
  ]
};
const types = {
  home: 'Home',
  work: 'Work',
  cell: 'Cell',
  fax: 'Fax',
  voice: 'Voice',
  pager: 'Pager',
  text: 'Text',
  video: 'Video'
};

function addProperty(graph, person, property, index, skipped) {
  const [name, params, , value] = property;
  if (params.encoding || (params.charset && !/^utf-8$/i.test(params.charset))) {
    skipped.add(name.toUpperCase() + ' encoding');
    return;
  }
  if (name === 'version') {
    return;
  }
  for (const key of Object.keys(params)) {
    if (!['type', 'charset', 'value'].includes(key)) {
      skipped.add(name.toUpperCase() + ' ' + key + ' parameter');
    }
  }
  const node = { termType: 'BlankNode', id: 'field' + index };
  const add = (subject, predicate, object) =>
    graph.add(subject, v + predicate, object);
  if (components[name]) {
    add(person, name === 'n' ? 'hasName' : 'hasAddress', node);
    graph.add(
      node,
      rdf + 'type',
      named(v + (name === 'n' ? 'Name' : 'Address'))
    );
    for (const [position, predicate] of components[name].entries()) {
      for (const part of [value[position]].flat().filter(Boolean)) {
        add(node, predicate, literal(part));
      }
    }
  }
  else if (name === 'tel' || name === 'email') {
    const scheme = name === 'tel' ? 'tel:' : 'mailto:';
    const address = String(value)
      .replace(new RegExp('^' + scheme, 'i'), '')
      .trim();
    if (!address) {
      return;
    }
    add(person, name === 'tel' ? 'hasTelephone' : 'hasEmail', node);
    add(node, 'value', named(scheme + address));
  }
  else if (scalar[name]) {
    // Organization components after the first designate organizational units.
    const values =
      name === 'org'
        ? [Array.isArray(value) ? value[0] : value]
        : property.slice(3).flat();
    if (name === 'org' && Array.isArray(value) && value.length > 1) {
      skipped.add('ORG units');
    }
    for (const text of values.filter(Boolean)) {
      add(person, scalar[name], literal(text));
    }
  }
  else if (name === 'url' || name === 'photo') {
    try {
      add(person, name === 'url' ? 'url' : 'hasPhoto', named(httpUrl(value)));
    }
    catch {
      skipped.add(name.toUpperCase());
    }
  }
  else if (name === 'uid') {
    // The source identifier need not be a dereferenceable WebID.
    graph.add(person, prefixes.dcterms + 'identifier', literal(value));
  }
  else {
    skipped.add(name.toUpperCase());
  }
  for (const kind of [params.type || []].flat()) {
    if (types[kind.toLowerCase()] && ['email', 'tel', 'adr'].includes(name)) {
      graph.add(node, rdf + 'type', named(v + types[kind.toLowerCase()]));
    }
    else {
      skipped.add(name.toUpperCase() + ' type ' + kind);
    }
  }
}

export async function parsePhoneContacts(text) {
  const { default: ICAL } = await import('ical.js');
  const parsed = ICAL.parse(text.replace(/^\uFEFF/, ''));
  const cards = parsed[0] === 'vcard' ? [parsed] : parsed;
  if (!cards.length || cards.some((card) => card[0] !== 'vcard')) {
    throw new Error('people: Choose a vCard file exported from Contacts.');
  }
  const result = [];
  for (const [, props] of cards) {
    const first = (name) => props.find((p) => p[0] === name)?.[3];
    if (!['3.0', '4.0'].includes(first('version'))) {
      throw new Error('people: Export this file as vCard version 3.0 or 4.0.');
    }
    const skipped = new Set();
    const graph = new StateGraph();
    const person = named('urn:contact:import');
    graph.add(
      person,
      rdf + 'type',
      named(v + (first('kind') === 'org' ? 'Organization' : 'Individual'))
    );
    props.forEach((prop, i) => addProperty(graph, person, prop, i, skipped));
    const label =
      graph.values(person, v + 'fn')[0]?.value ||
      first('email') ||
      'Unnamed contact';
    if (!graph.values(person, v + 'fn').length) {
      graph.add(person, v + 'fn', literal(label));
    }
    const fingerprint = first('uid') || JSON.stringify(props);
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(fingerprint)
    );
    const key = [...new Uint8Array(digest)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('');
    const summary = props
      .filter((p) => ['tel', 'email'].includes(p[0]))
      .map((p) => p[3])
      .join(' · ');
    result.push({
      key,
      label,
      summary,
      graph,
      skipped: [...skipped].join(', '),
      emails: props
        .filter((p) => p[0] === 'email')
        .map((p) =>
          String(p[3])
            .replace(/^mailto:/i, '')
            .toLowerCase()
        )
    });
  }
  return result;
}

export function importedCard(row, id) {
  const graph = row.graph.clone();
  for (const quad of graph.quads) {
    if (quad.subject.id === 'urn:contact:import') {
      quad.subject = named(id);
    }
  }
  return graph;
}

// Write the new card first. A failed index update can be retried with the
// same source card. An existing different document is never overwritten.
export function newBookCard(name, kind, key) {
  const graph = new StateGraph();
  const person = named('urn:contact:import');
  graph.add(person, rdf + 'type', named(v + kind));
  graph.add(person, v + 'fn', literal(name));
  return { key, label: name, graph };
}

export async function importLinkedCard(book, row, session) {
  if (book.owner !== session?.webId) {
    throw new Error('people: Connect the account that owns this import.');
  }
  const root = await session.perform(() =>
    loadDocument(session.client, book.url, { cache: 'no-cache' })
  );
  const source = new StateGraph(root.source, root.url);
  const indexes = source.values(named(book.id), v + 'nameEmailIndex');
  if (indexes.length > 1) {
    throw new Error(
      'people: This book has several people indexes. Choose a single-index book for import.'
    );
  }
  const indexUrl = documentUrl(indexes[0]?.id || book.id);
  const url = new URL('contact-' + row.key + '.ttl', root.url).href;
  const id = url + '#this';
  const added = await session.perform(async () => {
    const index = await loadDocument(session.client, indexUrl, {
      cache: 'reload'
    });
    const graph = new StateGraph(index.source, index.url);
    if (
      graph
        .values(named(id), v + 'inAddressBook')
        .some((term) => term.id === book.id)
    ) {
      return false;
    }
    const target = await loadDocument(session.client, url, {
      allowMissing: true,
      cache: 'reload'
    });
    const card = importedCard(row, id);
    const description = await loadContainerMetadata(
      session.client,
      parentContainer(url),
      { strict: true, redirect: 'error' }
    );
    if (metadataState(description, url)) {
      throw new Error(
        'people: This card was retired. Its tombstone has been preserved.'
      );
    }
    if (target.missing) {
      await saveDocument(
        session.client,
        { ...target, graph: card },
        { cache: 'reload' }
      );
    }
    else if (!sameGraph(target.source, card.write(), url)) {
      throw new Error('people: A different contact already uses this ID.');
    }
    graph.add(named(id), v + 'inAddressBook', named(book.id));
    graph.add(named(id), v + 'fn', literal(row.label));
    const savedIndex = await saveDocument(
      session.client,
      { ...index, graph },
      { cache: 'reload' }
    );
    if (book.cache) {
      await book.cache(indexUrl).save(savedIndex.source);
      if (book.openedSources && !(await book.cache('draft:' + indexUrl).load())) {
        for (const memberId of [...book.openedSources.keys()]) {
          if (documentUrl(memberId) === indexUrl) {
            book.openedSources.set(memberId, savedIndex.source);
          }
        }
      }
    }
    return true;
  });
  return { id, added };
}

export async function importDeviceCard(store, row) {
  const key = row.key;
  const variant = ((parseInt(key[16], 16) & 3) | 8).toString(16);
  const id =
    'urn:uuid:' +
    [
      key.slice(0, 8),
      key.slice(8, 12),
      '8' + key.slice(13, 16),
      variant + key.slice(17, 20),
      key.slice(20, 32)
    ].join('-');
  if (!store.collection.get(id)) {
    const native = oldm
      .context({ prefixes })
      .parse(importedCard(row, id).write(), id, 'text/turtle')
      .get(id);
    await store.collection.create({ id, ...native });
    return { id, added: true };
  }
  return { id, added: false };
}
