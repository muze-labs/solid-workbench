import { I as requireSingleReference, J as applyProfileEdits, f as fields, e as readProfile, K as contactWebIds, L as scalarPredicates, y as componentSources4$1, t as shell, s as solidListDetails, M as validProfileInput, N as contactSortKey, O as contactListLabel, b as profileLabel, Q as isPerson, F as recoverCollection, G as openCollection, v as solidToolbar, w as solidDialog, B as solidConfirm } from '../../shared/ui.js';
import { p as prefixes, m as many, v as valueAt, o as oldm$1, i as idOf, I as rdf, c as loadDocument, S as StateGraph, n as named, K as documentUrl, O as loadContainerMetadata, N as parentContainer, Q as metadataState, d as saveDocument, G as sameGraph, b as literal, h as httpUrl, ap as describeRecipient, an as ownedQuads, af as readRecipient, U as strongETag, aq as acceptsN3Patch, s as sameTerm, Z as copyDocument, _ as saveLinkMetadata, l as local, a8 as reportedWriteAccess, a as apps, R as xsd, j as prepareDefinition, ah as AppState, ar as recipientId, a0 as selectRecipientCapability, a2 as stateRoot, z as exposeDefinition } from '../../shared/data.js';
import { d as discoverRegisteredResources, r as registeredResourceLabel, l as loadRegisteredResource } from '../../shared/collection-discovery.js';
import { p as profileDefaults, r as readDraft, w as writeDraft, a as profileView, b as profileComponents, c as profileSources } from '../../shared/profile.js';

const v$2 = prefixes.vcard;
const types$2 = new Set(['Home', 'Work', 'Cell']);
const properties = { phone: 'hasTelephone', email: 'hasEmail' };
function displayed(node, field) {
  const value =
    valueAt(node, v$2 + 'value') ?? valueAt(node, v$2 + 'hasValue') ?? node;
  return idOf(many(value)[0]).replace(
    field === 'phone' ? /^tel:/i : /^mailto:/i,
    ''
  );
}
function contactKind(subject, field, value) {
  const nodes = many(valueAt(subject, v$2 + properties[field]));
  const node = nodes.find((node) => displayed(node, field) === value);
  return (
    many(node?.a)
      .map(idOf)
      .find((type) => types$2.has(type.slice(v$2.length)))
      ?.slice(v$2.length) || ''
  );
}
function applyContactKinds(subject, rows = []) {
  const changes = [];
  for (const row of rows) {
    if (!properties[row.field] || (row.kind && !types$2.has(row.kind))) {
      throw new Error('people: Choose a supported contact type.');
    }
    const predicate = v$2 + properties[row.field];
    const nodes = many(valueAt(subject, predicate));
    const matches = nodes.filter(
      (node) => displayed(node, row.field) === row.value
    );
    if (
      !matches.length ||
      contactKind(subject, row.field, row.value) === row.kind
    ) {
      continue;
    }
    if (matches.length !== 1) {
      throw new Error(
        'people: This value has several contact points; its types are preserved.'
      );
    }
    const node = matches[0];
    const structured =
      valueAt(node, v$2 + 'value') ?? valueAt(node, v$2 + 'hasValue');
    if (structured) {
      requireSingleReference(subject, predicate, node);
    }
    changes.push(() => {
      let point = node;
      if (!structured) {
        point = subject.graph.addBlankNode(crypto.randomUUID());
        subject.graph.set(
          point,
          v$2 + 'value',
          node instanceof oldm$1.NamedNode ? node : oldm$1.literal(idOf(node))
        );
        subject.graph.set(
          subject,
          predicate,
          many(valueAt(subject, predicate)).map((value) =>
            value === node ? point : value
          )
        );
      }
      const previous = many(point.a)
        .map(idOf)
        .filter((type) => !types$2.has(type.slice(v$2.length)));
      if (row.kind) {
        previous.push(v$2 + row.kind);
      }
      if (previous.length) {
        subject.graph.set(
          point,
          rdf + 'type',
          previous.map((type) => subject.graph.addNamedNode(type))
        );
      }
      else {
        subject.graph.delete(point, rdf + 'type');
      }
    });
  }
  for (const apply of changes) {
    apply();
  }
}

// The collection API saves tracked nodes. Validate both edits on a detached
// graph first so a refused type edit cannot partially change that live node.
async function applyContactEdits(subject, edits, definitions) {
  const graph = oldm$1
    .context({ prefixes })
    .parse(await subject.graph.write(), subject.id, 'text/turtle');
  const candidate = graph.get(subject.id);
  applyProfileEdits(candidate, edits, definitions);
  applyContactKinds(candidate, edits.contactKinds);
  applyProfileEdits(subject, edits, definitions);
  applyContactKinds(subject, edits.contactKinds);
}

const v$1 = prefixes.vcard;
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
const types$1 = {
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
    graph.add(subject, v$1 + predicate, object);
  if (components[name]) {
    add(person, name === 'n' ? 'hasName' : 'hasAddress', node);
    graph.add(
      node,
      rdf + 'type',
      named(v$1 + (name === 'n' ? 'Name' : 'Address'))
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
    if (types$1[kind.toLowerCase()] && ['email', 'tel', 'adr'].includes(name)) {
      graph.add(node, rdf + 'type', named(v$1 + types$1[kind.toLowerCase()]));
    }
    else {
      skipped.add(name.toUpperCase() + ' type ' + kind);
    }
  }
}

async function parsePhoneContacts(text) {
  const { default: ICAL } = await import('../vcard-parser.js');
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
      named(v$1 + (first('kind') === 'org' ? 'Organization' : 'Individual'))
    );
    props.forEach((prop, i) => addProperty(graph, person, prop, i, skipped));
    const label =
      graph.values(person, v$1 + 'fn')[0]?.value ||
      first('email') ||
      'Unnamed contact';
    if (!graph.values(person, v$1 + 'fn').length) {
      graph.add(person, v$1 + 'fn', literal(label));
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

function importedCard(row, id) {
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
function newBookCard(name, kind, key) {
  const graph = new StateGraph();
  const person = named('urn:contact:import');
  graph.add(person, rdf + 'type', named(v$1 + kind));
  graph.add(person, v$1 + 'fn', literal(name));
  return { key, label: name, graph };
}

async function importLinkedCard(book, row, session) {
  if (book.owner !== session?.webId) {
    throw new Error('people: Connect the account that owns this import.');
  }
  const root = await session.perform(() =>
    loadDocument(session.client, book.url, { cache: 'no-cache' })
  );
  const source = new StateGraph(root.source, root.url);
  const indexes = source.values(named(book.id), v$1 + 'nameEmailIndex');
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
        .values(named(id), v$1 + 'inAddressBook')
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
    graph.add(named(id), v$1 + 'inAddressBook', named(book.id));
    graph.add(named(id), v$1 + 'fn', literal(row.label));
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

async function importDeviceCard(store, row) {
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

const addressBook = prefixes.vcard + 'AddressBook';
const types = new Map([
  [addressBook, { kind: 'collection', label: 'Address book' }],
  [prefixes.vcard + 'Individual', { kind: 'item', label: 'Person' }],
  [prefixes.vcard + 'Organization', { kind: 'item', label: 'Organization' }],
  [prefixes.foaf + 'Person', { kind: 'item', label: 'Person' }],
  [prefixes.schema + 'Person', { kind: 'item', label: 'Person' }]
]);

async function discoverContactCollections({
  owner, session, cache, includeContacts = true
}) {
  const discovery = await discoverRegisteredResources({
    owner, session, cache,
    types: includeContacts ? types : new Map([[addressBook, types.get(addressBook)]])
  });
  return {
    books: discovery.resources.filter((entry) => entry.kind === 'collection')
      .map(({ id, label }) => ({ id, label })),
    contacts: discovery.resources.filter((entry) => entry.kind === 'item'),
    incomplete: discovery.incomplete
  };
}

async function createBookGroup(book, name, key, session) {
  if (!name || session?.webId !== book.owner) {
    throw new Error(
      'people: Enter a group name and connect the address-book account.'
    );
  }
  const v = prefixes.vcard;
  await session.perform(async () => {
    const root = await loadDocument(session.client, book.id, {
      cache: 'no-cache'
    });
    const indexes = new StateGraph(root.source, root.url).values(
      named(book.id),
      v + 'groupIndex'
    );
    if (indexes.length > 1) {
      throw new Error(
        'people: This book has several group indexes. Choose the destination in SolidOS.'
      );
    }
    const indexUrl = documentUrl(indexes[0]?.id || book.id);
    const index = await loadDocument(session.client, indexUrl, {
      cache: 'reload'
    });
    const graph = new StateGraph(index.source, indexUrl);
    const url = new URL('group-' + key + '.ttl', root.url).href;
    const group = named(url + '#this');
    const data = new StateGraph('', url);
    for (const target of [graph, data]) {
      target.add(named(book.id), v + 'includesGroup', group);
      target.add(group, rdf + 'type', named(v + 'Group'));
      target.add(group, v + 'fn', literal(name));
    }
    const existing = await loadDocument(session.client, url, {
      allowMissing: true,
      cache: 'reload'
    });
    if (existing.missing) {
      await saveDocument(
        session.client,
        { ...existing, graph: data },
        { cache: 'reload' }
      );
    }
    else if (!sameGraph(existing.source, data.write(), url)) {
      throw new Error('people: Another group already uses this document.');
    }
    if (!sameGraph(graph.write(), index.source, index.url)) {
      const savedIndex = await saveDocument(
        session.client,
        { ...index, graph },
        { cache: 'reload' }
      );
      await book.cache(indexUrl).save(savedIndex.source);
    }
  });
}

// Names are search labels. Only an explicit identity joins two source cards.
function groupPeople(entries) {
  const identities = new Map();
  const parent = new Map();
  function root(entry) {
    let first = entry;
    while (parent.has(first)) {
      first = parent.get(first);
    }
    return first;
  }
  for (const entry of entries) {
    const person = entry.node;
    const ids = new Set([person.id]);
    for (const source of new Set([person, entry.index || person])) {
      for (const webId of contactWebIds(source)) {
        ids.add(webId);
      }
      for (const alias of many(
        valueAt(source, 'http://www.w3.org/2002/07/owl#sameAs')
      )) {
        if (alias instanceof oldm$1.NamedNode) {
          ids.add(idOf(alias));
        }
      }
    }
    for (const id of ids) {
      const previous = identities.get(id);
      if (previous && root(previous) !== root(entry)) {
        parent.set(root(entry), root(previous));
      }
      identities.set(id, entry);
    }
  }
  const groups = new Map();
  for (const entry of entries) {
    const key = root(entry);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(entry);
  }
  return [...groups.values()];
}

// Build a disclosure copy with one subject. Each source keeps its own blank
// nodes, native terms and authoritative graph. No single book owns the union.
async function mergedPerson(id, entries, { display = false } = {}) {
  const merged = new StateGraph('', id);
  for (const [index, entry] of entries.entries()) {
    const text = display
      ? await entry.node.graph.write()
      : (await describeRecipient(entry.node, entry.document)).description
          .turtle;
    const graph = new StateGraph(text, entry.node.graph.baseURI);
    let quads = graph.quads;
    if (display) {
      const subjects = [entry.node.id];
      for (const predicate of ['hasEmail', 'hasTelephone', 'url', 'hasName']) {
        for (const value of many(
          valueAt(entry.node, prefixes.vcard + predicate)
        )) {
          if (value instanceof oldm$1.NamedNode) {
            subjects.push(value.id);
          }
        }
      }
      quads = [
        ...new Set(
          subjects.flatMap((subject) => [...ownedQuads(graph, subject)])
        )
      ];
    }
    const blanks = new Map();
    function mapped(term) {
      if (term.termType === 'BlankNode') {
        if (!blanks.has(term.id)) {
          blanks.set(term.id, {
            termType: 'BlankNode',
            id: 's' + index + 'n' + blanks.size
          });
        }
        return blanks.get(term.id);
      }
      if (term.termType === 'NamedNode' && term.id === entry.node.id) {
        return named(id);
      }
      return term;
    }
    for (const quad of quads) {
      merged.add(mapped(quad.subject), quad.predicate.id, mapped(quad.object));
    }
  }
  if (display) {
    // A view may unify vocabulary aliases. It is never a save document.
    for (const field of fields) {
      const values = field.predicates.flatMap((predicate) =>
        merged.values(named(id), predicate)
      );
      if (values.length) {
        merged.set(named(id), field.predicates[0]);
        for (const value of values) {
          merged.add(named(id), field.predicates[0], value);
        }
      }
    }
  }
  const result = { '@id': id, description: { turtle: merged.write() } };
  const node = display
    ? oldm$1
        .context({ prefixes })
        .parse(result.description.turtle, id, 'text/turtle')
        .get(id)
    : (await readRecipient(result)).node;
  return { result, node };
}

function contactActions(person, addresses, subject, sources = []) {
  const mobile = new Set();
  const vcard = 'http://www.w3.org/2006/vcard/ns#';
  for (const entry of many(valueAt(subject, vcard + 'hasTelephone'))) {
    if (
      many(entry.a)
        .map(idOf)
        .includes(vcard + 'Cell')
    ) {
      const values =
        valueAt(entry, vcard + 'value') ?? valueAt(entry, vcard + 'hasValue');
      for (const number of many(values)) {
        mobile.add(idOf(number).replace(/^tel:/i, ''));
      }
    }
  }
  const rows = [];
  const add = (label, value, href) =>
    rows.push({ label, value, link: { href } });
  for (const number of person.phone.split('\n').filter(Boolean)) {
    const dial = number.replace(/[\s()-]/g, '');
    if (/^[+]?[0-9.*#]+$/u.test(dial)) {
      add('call', number, 'tel:' + dial.replaceAll('#', '%23'));
      if (mobile.has(number)) {
        add('text', number, 'sms:' + dial.replaceAll('#', '%23'));
      }
    }
  }
  for (const email of person.email.split('\n').filter(Boolean)) {
    if (/^[^\s@]+@[^\s@]+$/u.test(email)) {
      add(
        'email',
        email,
        'mailto:' + encodeURIComponent(email).replace('%40', '@')
      );
    }
  }
  for (const field of ['website', 'webId']) {
    for (const value of person[field].split('\n').filter(Boolean)) {
      if (URL.canParse(value)) {
        const url = new URL(value);
        if (
          ['https:', 'http:'].includes(url.protocol) &&
          !url.username &&
          !url.password
        ) {
          add(
            field === 'website' ? 'visit website' : 'view public profile',
            value,
            url.href
          );
        }
      }
    }
  }
  for (const address of addresses) {
    if (address.street || address.city || address.postalCode) {
      add(
        'map',
        address.label,
        'https://www.openstreetmap.org/search?query=' +
          encodeURIComponent(address.label)
      );
    }
  }
  if (sources.length > 1) {
    for (const row of rows) {
      row.source = sources
        .filter((entry) =>
          Object.values(readProfile(entry.node)).some((value) =>
            value.split('\n').includes(row.value)
          )
        )
        .map((entry) => entry.label)
        .join(' · ');
    }
  }
  return rows;
}

// A person's organisation links, in both schema.org namespaces. People edits
// them as one list, so a device sync keeps the newest list as a whole, like
// the profile fields. Merging both copies would bring back a link the user
// removed on another copy.
const organizationLinkPredicates = [
  'https://schema.org/',
  'http://schema.org/'
].flatMap((namespace) =>
  ['worksFor', 'memberOf'].map((property) => namespace + property)
);

// The reference's organisation relation is represented by an explicit IRI.
// Read both directions in existing data, including the demo's employee links.
function organizationLinks(person) {
  return [
    ...new Set(
      ['https://schema.org/', 'http://schema.org/'].flatMap((namespace) =>
        ['worksFor', 'memberOf'].flatMap((property) =>
          many(valueAt(person, namespace + property)).map(idOf)
        )
      )
    )
  ];
}

// The person's organisations as edited. Each listed organisation is linked
// with schema:worksFor unless it already is. The links to the organisations
// the user removed go, in both directions and namespaces. Links to other
// organisations stay.
function applyOrganizationLinks(person, listed = [], removed = []) {
  for (const organization of listed) {
    if (!/^(https?:\/\/|urn:)/u.test(organization)) {
      throw new Error('people: Choose an organisation entity.');
    }
  }
  const dropped = removed.filter((id) => !listed.includes(id));
  for (const namespace of ['https://schema.org/', 'http://schema.org/']) {
    for (const property of ['worksFor', 'memberOf']) {
      const predicate = namespace + property;
      const values = many(valueAt(person, predicate));
      const kept = values.filter((value) => !dropped.includes(idOf(value)));
      if (kept.length === values.length) {
        continue;
      }
      if (kept.length) {
        person.graph.set(person.id, predicate, kept);
      }
      else {
        person.graph.delete(person.id, predicate);
      }
    }
  }
  const linked = organizationLinks(person);
  const missing = listed.filter((id) => !linked.includes(id));
  if (missing.length) {
    const predicate = 'https://schema.org/worksFor';
    person.graph.set(person.id, predicate, [
      ...many(valueAt(person, predicate)),
      ...missing.map((id) => person.graph.addNamedNode(id))
    ]);
  }
}

function organizationMembers(organization, entries) {
  const ids = new Set(
    ['https://schema.org/', 'http://schema.org/'].flatMap((namespace) =>
      many(valueAt(organization, namespace + 'employee')).map(idOf)
    )
  );
  return entries.filter(
    (entry) =>
      ids.has(entry.node.id) ||
      organizationLinks(entry.node).includes(organization.id)
  );
}

function recipientReview(result) {
  const graph = new StateGraph(result.description.turtle, result['@id']);
  const names = new Map(
    Object.entries(prefixes).map(([name, iri]) => [iri, name])
  );
  const readable = (iri) => {
    for (const [namespace, name] of names) {
      if (iri.startsWith(namespace)) {
        return name + ':' + iri.slice(namespace.length);
      }
    }
    return iri;
  };
  const labels = new Map(
    fields.flatMap((field) =>
      field.predicates.map((predicate) => [predicate, field.label])
    )
  );
  labels.set('http://www.w3.org/1999/02/22-rdf-syntax-ns#type', 'Type');
  labels.set(prefixes.vcard + 'value', 'Value');
  labels.set(prefixes.vcard + 'hasValue', 'Value');
  labels.set(prefixes.vcard + 'hasName', 'Structured name');
  labels.set('https://schema.org/worksFor', 'Organisation');
  return graph.quads.map((quad) => {
    const object = quad.object;
    let value =
      object.termType === 'Literal' ? object.value : readable(object.id);
    if (object.language) {
      value += ' (' + object.language + ')';
    }
    else if (
      object.datatype &&
      object.datatype.id !== 'http://www.w3.org/2001/XMLSchema#string'
    ) {
      value += ' (' + readable(object.datatype.id) + ')';
    }
    return {
      label: labels.get(quad.predicate.id) || readable(quad.predicate.id),
      value,
      subject:
        quad.subject.id === result['@id'] ? '' : readable(quad.subject.id)
    };
  });
}

function applyPersonIdentity(person, identity) {
  if (identity === undefined) {
    return;
  }
  if (!/^(https?:\/\/|urn:)/u.test(identity)) {
    throw new Error(
      'people: The source record needs a fully qualified identity.'
    );
  }
  const predicate = 'http://www.w3.org/2002/07/owl#sameAs';
  const values = many(valueAt(person, predicate));
  if (!values.some((value) => idOf(value) === identity)) {
    person.graph.set(person.id, predicate, [
      ...values,
      person.graph.addNamedNode(identity)
    ]);
  }
}

const v = prefixes.vcard;
const sameAs = 'http://www.w3.org/2002/07/owl#sameAs';
function remove(graph, subject, predicate, object) {
  graph.quads = graph.quads.filter(
    (q) =>
      !(
        sameTerm(q.subject, subject) &&
        q.predicate.id === predicate &&
        sameTerm(q.object, object)
      )
  );
}
function has(graph, subject, predicate, object) {
  return graph
    .values(subject, predicate)
    .some((term) => sameTerm(term, object));
}
function changeIdentities(graph, person, desired) {
  const found = new Set();
  for (const entry of graph.values(person, v + 'url')) {
    if (!has(graph, entry, rdf + 'type', named(v + 'WebID'))) {
      continue;
    }
    const values = graph.values(entry, v + 'value');
    if (values.length !== 1) {
      throw new Error(
        'people: Review this compound WebID value in its source editor.'
      );
    }
    const identity = values[0].id || values[0].value;
    if (desired.includes(identity)) {
      found.add(identity);
    }
    else {
      remove(graph, person, v + 'url', entry);
      // Keep shared nodes and unknown annotations. Only remove the two known
      // statements on an exclusively owned, ordinary value node.
      if (
        entry.termType === 'BlankNode' &&
        !graph.quads.some((q) => sameTerm(q.object, entry)) &&
        graph.quads.filter((q) => sameTerm(q.subject, entry)).length === 2
      ) {
        remove(graph, entry, rdf + 'type', named(v + 'WebID'));
        remove(graph, entry, v + 'value', values[0]);
      }
    }
  }
  for (const entry of graph.values(person, prefixes.schema + 'sameAs')) {
    if (entry.termType === 'NamedNode' && desired.includes(entry.id)) {
      found.add(entry.id);
    }
    else if (
      entry.termType === 'NamedNode' &&
      /^https?:\/\//i.test(entry.id)
    ) {
      remove(graph, person, prefixes.schema + 'sameAs', entry);
    }
  }
  for (const value of desired) {
    if (!found.has(value)) {
      const node = {
        termType: 'BlankNode',
        id: 'webid' + crypto.randomUUID().replaceAll('-', '')
      };
      graph.add(person, v + 'url', node);
      graph.add(node, rdf + 'type', named(v + 'WebID'));
      graph.add(node, v + 'value', named(value));
    }
  }
}

function updateMembership(
  graph,
  original,
  group,
  person,
  desired,
  knownGroups,
  deleting,
  adding
) {
  const member = v + 'hasMember';
  const previous = original.values(group, member);
  const owns = (term) =>
    sameTerm(term, person) || has(original, term, sameAs, person);
  if (!adding && !previous.some(owns)) {
    return null;
  }
  const added = [],
    removed = [];
  const next = deleting ? [] : desired.length ? desired : [person.id];
  for (const term of previous.filter(owns)) {
    if (next.includes(term.id)) {
      continue;
    }
    if (!sameTerm(term, person)) {
      // Aliases live in the group document and can serve other groups there.
      if (
        original.quads.some(
          (q) =>
            q.predicate.id === member &&
            sameTerm(q.object, term) &&
            !knownGroups.has(q.subject.id)
        )
      ) {
        throw new Error(
          'people: A group outside this book shares this membership document. Review it in SolidOS.'
        );
      }
      remove(graph, term, sameAs, person);
      if (graph.values(term, sameAs).length) {
        removed.push(term.id);
        continue;
      }
    }
    remove(graph, group, member, term);
    removed.push(term.id);
  }
  for (const id of next) {
    const term = named(id);
    if (!has(graph, group, member, term)) {
      graph.add(group, member, term);
      added.push(id);
    }
    if (id !== person.id && !has(original, term, sameAs, person)) {
      if (
        original.quads.some(
          (q) =>
            q.predicate.id === member &&
            sameTerm(q.object, term) &&
            !knownGroups.has(q.subject.id)
        )
      ) {
        throw new Error(
          'people: An unlisted group uses this WebID. Review it in SolidOS.'
        );
      }
      graph.add(term, sameAs, person);
      if (!added.includes(id)) {
        added.push(id);
      }
    }
  }
  if (!added.length && !removed.length) {
    return null;
  }
  return {
    name: graph.values(group, v + 'fn')[0]?.value || group.id,
    url: group.id,
    added: added.join(', '),
    removed: removed.join(', ')
  };
}

async function prepareTombstone(book, card, id, profile, session, documents) {
  const sharedCard = card.graph.quads.some(
    (quad) =>
      quad.subject.termType === 'NamedNode' &&
      quad.subject.id !== id &&
      [v + 'fn', prefixes.foaf + 'name', v + 'inAddressBook'].includes(
        quad.predicate.id
      )
  );
  if (
    sharedCard ||
    profile.webId
      .split('\n')
      .filter(Boolean)
      .some((webId) => documentUrl(webId) === card.url) ||
    card.url === documentUrl(book.owner) ||
    card.url === documentUrl(book.id) ||
    [...book.members.keys()].some(
      (member) => member !== id && documentUrl(member) === card.url
    ) ||
    new URL(card.url).origin !== new URL(book.id).origin ||
    card.graph.quads.some(
      (quad) =>
        quad.subject.id !== id &&
        quad.predicate.id === rdf + 'type' &&
        [
          v + 'Individual',
          v + 'Organization',
          v + 'Group',
          v + 'AddressBook',
          prefixes.foaf + 'Person'
        ].includes(quad.object.id)
    )
  ) {
    throw new Error(
      'people: Tombstoning requires a dedicated contact document on the address-book Pod.'
    );
  }
  const metadata = await session.perform(() =>
    loadContainerMetadata(session.client, parentContainer(card.url), {
      strict: true,
      redirect: 'error'
    })
  );
  if (!metadata || metadata.url === card.url || documents.has(metadata.url)) {
    throw new Error(
      'people: The parent folder must advertise a separate description for the card tombstone.'
    );
  }
  const marker = metadataState(metadata, card.url);
  if (marker && marker.kind !== 'deleted') {
    throw new Error(
      'people: Existing link metadata redirects or retires this card. Review its source.'
    );
  }
  const tombstone = {
    ...metadata,
    graph: new StateGraph(metadata.source || '', metadata.url)
  };
  if (!marker) {
    tombstone.graph.set(
      named(card.url),
      prefixes.lm + 'deleted',
      literal('Deleted by the user')
    );
  }
  documents.set(metadata.url, tombstone);
  return tombstone;
}

async function updatePeopleIndex({
  root,
  owner,
  person,
  read,
  deleting,
  singleFileBook,
  card,
  tombstone,
  name,
  indexUrls
}) {
  const indexes = root.values(owner, v + 'nameEmailIndex');
  for (const link of indexes.length ? indexes : [owner]) {
    const indexDoc = await read(link.id);
    const index = indexDoc.graph;
    if (
      deleting &&
      ((!singleFileBook && indexDoc === card) ||
        indexDoc === tombstone ||
        index
          .values(person, v + 'inAddressBook')
          .some((entry) => entry.id !== owner.id))
    ) {
      throw new Error(
        'people: This card or index is shared. Review it before deleting.'
      );
    }
    if (has(index, person, v + 'inAddressBook', owner)) {
      if (deleting) {
        indexUrls.add(indexDoc.url);
        remove(index, person, v + 'inAddressBook', owner);
        if (indexDoc.url !== card.url) {
          index.set(person, v + 'fn');
        }
        else if (singleFileBook) {
          index.set(
            person,
            prefixes.lm + 'deleted',
            literal('Deleted by the user')
          );
        }
        continue;
      }
      const names = index.values(person, v + 'fn');
      if (
        names.length > 1 ||
        names.some((name) => name.language || name.termType !== 'Literal')
      ) {
        throw new Error(
          'people: This index contains a structured or multilingual name.'
        );
      }
      index.set(person, v + 'fn', literal(name));
    }
  }
}

async function bookGroups(root, owner, read) {
  const ids = new Set();
  for (const link of [owner, ...root.values(owner, v + 'groupIndex')]) {
    const index = (await read(link.id)).graph;
    for (const group of index.values(owner, v + 'includesGroup')) {
      ids.add(group.id);
    }
  }
  return ids;
}

async function prepareBookChange(
  book,
  id,
  edits,
  session,
  options = {}
) {
  if (!session || session.webId !== book.owner || !book.members.has(id)) {
    throw new Error(
      'people: Connect to this address book to review changes to its indexes.'
    );
  }
  const { deleting, memberships, listGroups } = options;
  const choices = [];
  const documents = new Map();
  async function read(iri) {
    const url = documentUrl(iri);
    if (!documents.has(url)) {
      const doc = await session.perform(() =>
        loadDocument(session.client, url, { cache: 'reload' })
      );
      documents.set(url, { ...doc, graph: new StateGraph(doc.source, url) });
    }
    return documents.get(url);
  }
  const card = await read(id);
  const draft = options.draft;
  const baseline = draft
    ? await book.cache(card.url).load()
    : book.openedSources.get(id);
  if (
    !deleting &&
    (!baseline || !sameGraph(baseline, card.source, card.url))
  ) {
    throw new Error(
      'people: Reopen or synchronize the card before changing its indexed fields.'
    );
  }
  const person = named(id);
  const current = deleting
    ? oldm
        .context({ prefixes })
        .parse(card.source, card.url, 'text/turtle')
        .get(id)
    : draft
      ? oldm
          .context({ prefixes })
          .parse(baseline, card.url, 'text/turtle')
          .get(id)
      : book.cards.get(id);
  const profile = readProfile(current);
  const owner = named(book.id);
  const root = (await read(owner.id)).graph;
  const groups = [];
  const indexUrls = new Set();
  const singleFileBook = Boolean(
    deleting && card.url === documentUrl(book.id)
  );
  const tombstone =
    deleting && !singleFileBook
      ? await prepareTombstone(book, card, id, profile, session, documents)
      : null;
  const { webId, ...fields } = edits;
  const nameChanged = edits.name !== undefined && edits.name !== profile.name;
  const identityChanged = webId !== undefined && webId !== profile.webId;
  if (draft) {
    card.graph = new StateGraph(draft, card.url);
  }
  else if (
    Object.entries(fields).some(([key, value]) => profile[key] !== value)
  ) {
    const data = oldm
      .context({ prefixes })
      .parse(card.source, card.url, 'text/turtle');
    if (!sameGraph(await data.write(), card.source, card.url)) {
      throw new Error(
        'people: This card contains data the editor cannot preserve.'
      );
    }
    applyProfileEdits(data.get(id), fields);
    card.graph = new StateGraph(await data.write(), card.url);
  }
  if (deleting || nameChanged) {
    await updatePeopleIndex({
      root,
      owner,
      person,
      read,
      deleting,
      singleFileBook,
      card,
      tombstone,
      name: edits.name,
      indexUrls
    });
  }
  if (
    deleting &&
    (!indexUrls.size ||
      card.graph
        .values(person, v + 'inAddressBook')
        .some((entry) => entry.id !== owner.id))
  ) {
    throw new Error(
      'people: Reopen the book and review this shared or missing card.'
    );
  }
  if (listGroups || memberships || deleting || nameChanged || identityChanged) {
    const desired = [
      ...new Set(
        (webId ?? profile.webId)
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ];
    desired.forEach((id) => httpUrl(id));
    if (identityChanged) {
      changeIdentities(card.graph, person, desired);
    }
    const ids = await bookGroups(root, owner, read);
    for (const group of ids) {
      const doc = await read(group);
      if (deleting && (doc === tombstone || doc === card)) {
        throw new Error(
          'people: This document also contains a group and cannot be tombstoned.'
        );
      }
      const original = new StateGraph(doc.source, doc.url);
      if (
        deleting &&
        original
          .values(named(group), v + 'hasMember')
          .some(
            (member) =>
              profile.webId.split('\n').includes(member.id) &&
              !has(original, member, sameAs, person)
          )
      ) {
        throw new Error(
          'people: A group uses this WebID without identifying its contact card. Review this membership in SolidOS.'
        );
      }
      const affected = new Set(
        [...ids].filter((id) =>
          original
            .values(named(id), v + 'hasMember')
            .some(
              (member) =>
                sameTerm(member, person) ||
                has(original, member, sameAs, person)
            )
        )
      );
      const included = affected.has(group);
      choices.push({
        id: group,
        name: original.values(named(group), v + 'fn')[0]?.value || group,
        included
      });
      if (listGroups || (memberships && !memberships.has(group))) {
        continue;
      }
      const adding = memberships?.get(group) === true;
      const removing = deleting || memberships?.get(group) === false;
      if (memberships && adding === included) {
        continue;
      }
      if (memberships) {
        // A document-wide sameAs link can also affect another group.
        affected.clear();
        affected.add(group);
      }
      const name = edits.name ?? profile.name;
      if ((included || adding) && name) {
        const labels = original.values(person, v + 'fn');
        if (
          removing &&
          doc !== card &&
          !original.values(person, v + 'inAddressBook').length
        ) {
          const shared = original.quads.some(
            (q) =>
              q.predicate.id === v + 'hasMember' &&
              q.subject.id !== group &&
              (sameTerm(q.object, person) ||
                has(original, q.object, sameAs, person))
          );
          if (!shared) {
            doc.graph.set(person, v + 'fn');
          }
        }
        else if (
          !labels.length ||
          (edits.name !== undefined &&
            name !== profile.name &&
            labels.length === 1 &&
            labels[0].value === profile.name &&
            !labels[0].language)
        ) {
          doc.graph.set(person, v + 'fn', literal(name));
        }
      }
      if (!deleting && !memberships && !identityChanged) {
        continue;
      }
      const change = updateMembership(
        doc.graph,
        original,
        named(group),
        person,
        desired,
        affected,
        removing,
        adding
      );
      if (change) {
        groups.push(change);
      }
    }
  }
  return {
    card,
    groups,
    documents,
    id,
    deleting: Boolean(deleting),
    tombstone,
    indexUrls,
    choices,
    draft
  };
}

// The documents a reviewed change would write without a version check: the
// Pod gave no strong ETag, and for the tombstone also no Solid N3 Patch. The
// user decides whether such unsafe writes may go ahead.
function unsafeDocuments(plan) {
  return [...plan.documents.values()].filter((doc) => {
    if (doc.missing || strongETag(doc.etag)) {
      return false;
    }
    if (doc === plan.tombstone && acceptsN3Patch(doc.acceptPatch)) {
      return false;
    }
    return !sameGraph(doc.graph.write(), doc.source, doc.url);
  });
}

// unsafeWrites: the user allowed writes without a version check.
async function confirmBookChange(
  book,
  plan,
  session,
  { unsafeWrites = false } = {}
) {
  if (!session || session.webId !== book.owner) {
    throw new Error(
      'people: Reconnect the address-book account before saving.'
    );
  }
  await navigator.locks.request(book.lockName(plan.card.url), async () => {
    const latest = new Map();
    const drafts = book.cache('draft:' + plan.card.url);
    if (
      !plan.deleting &&
      !plan.tombstone &&
      ((await drafts.load()) || '') !== (plan.draft || '')
    ) {
      throw new Error(
        'people: Synchronize the local card edit before updating its groups.'
      );
    }
    if (plan.tombstone) {
      const description = await session.perform(() =>
        loadContainerMetadata(session.client, parentContainer(plan.card.url), {
          strict: true,
          redirect: 'error'
        })
      );
      if (description?.url !== plan.tombstone.url) {
        throw new Error(
          'people: The advertised tombstone destination changed. Review deletion again.'
        );
      }
    }
    // Recheck the book and its indexes as well as the displayed groups.
    for (const doc of plan.documents.values()) {
      const remote = await session.perform(() =>
        loadDocument(session.client, doc.url, {
          allowMissing: doc.missing,
          cache: 'reload'
        })
      );
      if (
        remote.missing !== doc.missing ||
        !sameGraph(remote.source, doc.source, doc.url)
      ) {
        throw new Error(
          'people: The address book changed. Review the affected groups again.'
        );
      }
      latest.set(doc.url, remote);
    }
    let saved = 0;
    try {
      // Keep the original card until the index and confirmed group changes
      // are durable. A retry then reviews only the changes still required.
      const ordered = [...plan.documents.values()].filter(
        (doc) => doc !== plan.card
      );
      // Keep the contact discoverable until group updates and the tombstone
      // succeed, so a retry after a partial write can start from its book row.
      const writes = plan.tombstone
        ? [
            ...ordered.filter(
              (doc) => doc !== plan.tombstone && !plan.indexUrls.has(doc.url)
            ),
            plan.tombstone,
            ...ordered.filter((doc) => plan.indexUrls.has(doc.url))
          ]
        : [...ordered, plan.card];
      for (const doc of writes) {
        const body = doc.graph.write();
        if (sameGraph(body, doc.source, doc.url)) {
          continue;
        }
        if (doc === plan.tombstone) {
          await session.perform(() =>
            markCardDeleted(session.client, latest.get(doc.url), plan.card.url, {
              unconditional: unsafeWrites
            })
          );
        }
        else {
          await session.perform(() =>
            saveDocument(
              session.client,
              {
                ...latest.get(doc.url),
                graph: doc.graph
              },
              { cache: 'reload', unconditional: unsafeWrites }
            )
          );
        }
        saved++;
        await book.cache(doc.url).save(body);
      }
      if (plan.draft || plan.tombstone || plan.deleting) {
        await drafts.save('');
        book.pendingCards.delete(plan.id);
      }
      if (plan.tombstone || plan.deleting) {
        await book.forgetNewCard(plan.id);
      }
    }
    catch (error) {
      const reported = new Error(
        'people: ' +
          saved +
          ' document updates confirmed. Review again to finish. ' +
          error.message,
        { cause: error }
      );
      reported.code = error.code;
      throw reported;
    }
  });
  await book.open(session);
  if (!plan.tombstone && !plan.deleting) {
    await book.card(plan.id, session);
  }
}

// Folder descriptions (.meta) often have no ETag, so the deleted marker goes
// through the shared link-metadata save: Solid N3 Patch where the Pod accepts
// it, which sends only the new statement and needs no version check.
async function markCardDeleted(client, metadata, cardUrl, { unconditional }) {
  const draft = await copyDocument(metadata);
  draft.graph.set(cardUrl, prefixes.lm + 'deleted', 'Deleted by the user');
  await saveLinkMetadata(client, draft, { unconditional });
}

const vcard = prefixes.vcard;

// A Settings URL can point at a SolidOS book or its people index. Detect it
// before the single-document collection synchronizer takes ownership.
async function configuredAddressBook(session, url) {
  const doc = await session.perform(() =>
    loadDocument(session.client, url, { allowMissing: true, cache: 'no-cache' })
  );
  const books = new Set();
  for (const subject of doc.graph.data) {
    if (many(subject.a).includes(vcard + 'AddressBook')) {
      books.add(subject.id);
    }
    for (const book of many(valueAt(subject, vcard + 'inAddressBook'))) {
      books.add(book.id);
    }
  }
  if (books.size > 1 && !books.has(url)) {
    throw new Error(
      'people: This document lists several address books. Use Collections to choose one.'
    );
  }
  return books.has(url) ? url : [...books][0];
}

// Membership belongs to the book index. Identity details belong to the
// individual card. Keep the original Turtle for each document in its own cache.
class LinkedAddressBook {
  constructor(owner, url, cache = local.indexedDB) {
    this.owner = owner;
    this.url = httpUrl(url);
    this.cache = (url) =>
      cache('solid-contacts-address-books', {
        key: [owner, this.url, url].join('\n')
      });
    this.newCards = new Map();
    this.members = new Map();
    this.cards = new Map();
    this.openedSources = new Map();
    this.pendingCards = new Map();
    this.access = new Map();
  }

  async read(url, session) {
    const source = this.cache(url);
    if (session) {
      if (session.webId !== this.owner) {
        throw new Error(
          'people: Connect with the account that opened this book.'
        );
      }
      let document;
      let asUser;
      try {
        // Read as the signed-in user, so a public card reports the user's
        // own access in WAC-Allow.
        ({ result: document, asUser } = await session.perform(() =>
          session.sendAsUser((client) =>
            loadDocument(client, url, { cache: 'no-cache' })
          )
        ));
      }
      catch (error) {
        if (!(error instanceof TypeError) || !(await source.load())) {
          throw error;
        }
        return this.read(url, null);
      }
      new StateGraph(document.source, url).assertWritable();
      await source.save(document.source);
      await this.rememberAccess(url, asUser ? document.wacAllow : null);
      return document.graph;
    }
    const text = await source.load();
    if (!text) {
      const error = new Error(
        'people: This address-book document is unavailable offline.'
      );
      error.code = 'uncached';
      throw error;
    }
    return oldm.context({ prefixes }).parse(text, url, 'text/turtle');
  }

  async rememberAccess(url, header) {
    const writable = reportedWriteAccess(header, 'replace');
    const graph = new StateGraph('', url);
    if (writable !== null) {
      graph.add(
        named(url),
        apps + 'canReplaceCard',
        literal(writable, xsd + 'boolean')
      );
    }
    await this.cache('access:' + url).save(
      writable === null ? '' : graph.write()
    );
    this.access.set(url, writable);
  }

  canEdit(id) {
    return this.access.get(documentUrl(id)) !== false;
  }

  async checkAccess(id, session) {
    if (session?.webId !== this.owner || !this.members.has(id)) {
      throw new Error('people: Reconnect to this book to check access.');
    }
    const url = documentUrl(id);
    const { result: response, asUser } = await session.perform(() =>
      session.sendAsUser((client) => client.head(url))
    );
    if (!response.ok) {
      throw new Error('people: Could not check access to this card.');
    }
    await this.rememberAccess(
      url, asUser ? response.headers.get('WAC-Allow') : null
    );
  }

  async open(session) {
    const url = documentUrl(this.url);
    const root = await this.read(url, session);
    const books = [...root.data].filter(
      (node) =>
        many(node.a).includes(vcard + 'AddressBook') &&
        (!new URL(this.url).hash || node.id === this.url)
    );
    if (books.length !== 1) {
      throw new Error('people: Choose the URL of one SolidOS address book.');
    }
    const book = books[0];
    this.id = book.id;
    this.label = registeredResourceLabel(book, this.url);
    const indexes = many(valueAt(book, vcard + 'nameEmailIndex'));
    const members = new Map();
    for (const linked of indexes.length ? indexes : [book]) {
      const indexUrl = documentUrl(linked.id);
      const index =
        indexUrl === url ? root : await this.read(indexUrl, session);
      for (const person of index.data) {
        if (
          many(valueAt(person, vcard + 'inAddressBook')).some(
            (entry) => entry.id === book.id
          )
        ) {
          members.set(person.id, person);
        }
      }
    }
    this.members = members;
    this.cards.clear();
    this.openedSources.clear();
    await this.restoreNewCards();
    return this;
  }

  async restoreNewCards() {
    const pending = new StateGraph(
      (await this.cache('new-cards').load()) || ''
    );
    this.newCards = new Map(
      pending.quads
        .filter((quad) => quad.predicate.id === apps + 'creationKey')
        .map((quad) => [quad.subject.id, quad.object.value])
    );
    for (const id of this.newCards.keys()) {
      const source = await this.cache(documentUrl(id)).load();
      const graph = oldm
        .context({ prefixes })
        .parse(source, documentUrl(id), 'text/turtle');
      this.members.set(id, graph.get(id));
    }
  }

  async createCard(row) {
    const url = new URL('contact-' + row.key + '.ttl', this.url).href;
    const id = url + '#this';
    await navigator.locks.request(this.lockName('new-cards'), async () => {
      const cache = this.cache('new-cards');
      const pending = new StateGraph((await cache.load()) || '');
      if (!pending.values(named(id), apps + 'creationKey').length) {
        await this.cache(url).save(importedCard(row, id).write());
        pending.add(named(id), apps + 'creationKey', literal(row.key));
        await cache.save(pending.write());
      }
      await this.restoreNewCards();
    });
    await this.card(id, null);
    return id;
  }

  async syncNewCard(id, session) {
    return navigator.locks.request(
      this.lockName(documentUrl(id)) + '\ncreate',
      async () => {
        const key = this.newCards.get(id);
        if (!key) {
          return;
        }
        // Retry the original creation unchanged. Later edits remain a separate
        // native draft, including when the card PUT succeeded but indexing failed.
        const source = await this.cache(documentUrl(id)).load();
        const graph = new StateGraph(source, documentUrl(id));
        const label = graph.values(named(id), vcard + 'fn')[0]?.value;
        for (const quad of graph.quads) {
          if (quad.subject.id === id) {
            quad.subject = named('urn:contact:import');
          }
        }
        await importLinkedCard(this, { key, graph, label }, session);
        await this.forgetNewCard(id);
        const draft = await this.cache('draft:' + documentUrl(id)).load();
        this.rememberPending(id, documentUrl(id), source, draft);
      }
    );
  }

  // Stop creating a card on the Pod: it has been created, or it was deleted.
  // A remembered creation key would otherwise bring the card back.
  async forgetNewCard(id) {
    await navigator.locks.request(this.lockName('new-cards'), async () => {
      const cache = this.cache('new-cards');
      const pending = new StateGraph((await cache.load()) || '');
      pending.set(named(id), apps + 'creationKey');
      await cache.save(pending.write());
      this.newCards.delete(id);
    });
  }

  async loadCachedCards() {
    // The index can lack the WebID which connects two books. Consult only
    // device copies while building the list, including pending native edits.
    const ids = [...this.members.keys()];
    const readCached = async (id) => {
      try {
        await this.card(id, null);
      }
      catch (error) {
        if (error.code !== 'uncached') {
          throw error;
        }
      }
    };
    // Bound concurrent IndexedDB work on a phone when opening a large book.
    for (let start = 0; start < ids.length; start += 8) {
      await Promise.all(ids.slice(start, start + 8).map(readCached));
    }
  }

  async card(id, session) {
    if (session && session.webId !== this.owner) {
      throw new Error('people: The address-book account changed.');
    }
    if (!this.members.has(id)) {
      throw new Error('people: Choose a member of the open address book.');
    }
    const url = documentUrl(id);
    return navigator.locks.request(this.lockName(url), async () => {
      const draft = await this.cache('draft:' + url).load();
      const graph = draft
        ? oldm.context({ prefixes }).parse(draft, url, 'text/turtle')
        : await this.read(url, session);
      if (!this.access.has(url)) {
        const access = new StateGraph(
          (await this.cache('access:' + url).load()) || '',
          url
        );
        const allowed = access.one(
          named(url),
          apps + 'canReplaceCard',
          'boolean'
        );
        this.access.set(url, allowed ? allowed.value === 'true' : null);
      }
      const person = graph.get(id);
      if (!person || !Object.keys(person).length) {
        throw new Error('people: The selected card is unavailable.');
      }
      const baseline = await this.cache(url).load();
      this.rememberPending(id, url, baseline, draft);
      this.openedSources.set(id, draft || baseline);
      this.cards.set(id, person);
      return person;
    });
  }

  lockName(url) {
    return ['solid-contacts', this.owner, this.url, url].join('\n');
  }

  rememberPending(id, url, baseline, draft) {
    if (this.newCards.has(id)) {
      this.pendingCards.set(id, {
        draft: draft || baseline,
        indexed: false,
        webIds: [],
        creating: true
      });
      return;
    }
    if (!draft) {
      this.pendingCards.delete(id);
      return;
    }
    const profile = (source) =>
      readProfile(
        oldm.context({ prefixes }).parse(source, url, 'text/turtle').get(id)
      );
    const before = profile(baseline);
    const after = profile(draft);
    const indexed = before.name !== after.name || before.webId !== after.webId;
    this.pendingCards.set(id, {
      draft,
      indexed,
      webIds: after.webId
        .split('\n')
        .filter((value) => value && !before.webId.split('\n').includes(value))
    });
  }

  async stageCard(id, edits, extra = []) {
    if (!this.canEdit(id)) {
      throw new Error(
        'people: This source reported read-only access. Check access to edit it.'
      );
    }
    if (!this.members.has(id)) {
      throw new Error('people: Choose a member of the open address book.');
    }
    const url = documentUrl(id);
    await navigator.locks.request(this.lockName(url), async () => {
      const baseline = await this.cache(url).load();
      const drafts = this.cache('draft:' + url);
      const previous = await drafts.load();
      const working = previous || baseline;
      if (!baseline || this.openedSources.get(id) !== working) {
        throw new Error(
          'people: Reopen the card to review a newer local edit.'
        );
      }
      const context = oldm.context({ prefixes });
      const graph = context.parse(working, url, 'text/turtle');
      const person = graph.get(id);
      const definitions = [...fields, ...extra];
      const profile = readProfile(person, definitions);
      if (!sameGraph(working, await graph.write(), url)) {
        throw new Error(
          'people: This card contains RDF the editor cannot preserve.'
        );
      }
      const { webId, ...regular } = edits;
      if (
        !Object.entries(edits).some(([key, value]) => profile[key] !== value)
      ) {
        return;
      }
      applyProfileEdits(person, regular, definitions);
      applyContactKinds(person, edits.contactKinds);
      applyOrganizationLinks(
        person,
        edits.organizationLinks,
        edits.replacedOrganizations
      );
      applyPersonIdentity(person, edits.personIdentity);
      let updated = await graph.write();
      if (webId !== undefined && webId !== profile.webId) {
        const ids = [
          ...new Set(
            webId
              .split('\n')
              .map((value) => value.trim())
              .filter(Boolean)
          )
        ];
        ids.forEach((value) => httpUrl(value));
        const changed = new StateGraph(updated, url);
        changeIdentities(changed, named(id), ids);
        updated = changed.write();
      }
      const draft = sameGraph(updated, baseline, url) ? '' : updated;
      await drafts.save(draft);
      this.rememberPending(id, url, baseline, draft);
      this.openedSources.set(id, draft || baseline);
      this.cards.set(
        id,
        context.parse(draft || baseline, url, 'text/turtle').get(id)
      );
    });
  }

  async syncCard(id, session) {
    if (this.newCards.has(id)) {
      await this.syncNewCard(id, session);
    }
    if (!session || session.webId !== this.owner) {
      throw new Error(
        'people: Reconnect the address-book account before saving.'
      );
    }
    const url = documentUrl(id);
    const lock = this.lockName(url);
    // Network I/O uses a separate lock so typing and newer local saves can proceed.
    return navigator.locks.request(lock + '\nsync', async () => {
      const drafts = this.cache('draft:' + url);
      const baselineCache = this.cache(url);
      const [saved, baseline] = await navigator.locks.request(lock, () =>
        Promise.all([drafts.load(), baselineCache.load()])
      );
      if (!saved) {
        return true;
      }
      this.rememberPending(id, url, baseline, saved);
      if (this.pendingCards.get(id).indexed) {
        return false;
      }
      await session.perform(async () => {
        // Bypass browser HTTP cache so a previous PUT cannot be compared
        // against a stale cached GET response and trigger a false conflict.
        const remote = await loadDocument(session.client, url, {
          cache: 'reload'
        });
        if (!sameGraph(remote.source, saved, url)) {
          if (!sameGraph(remote.source, baseline, url)) {
            throw new Error(
              'people: This card changed on the Pod. Your device edit is retained.'
            );
          }
          await saveDocument(
            session.client,
            {
              ...remote,
              graph: new StateGraph(saved, url)
            },
            { cache: 'reload' }
          );
        }
      });
      return navigator.locks.request(lock, async () => {
        let latest = await drafts.load();
        // A user may have reverted to the old baseline during the request.
        if (!latest) {
          latest = baseline;
        }
        await baselineCache.save(saved);
        const pending = latest === saved ? '' : latest;
        await drafts.save(pending);
        this.rememberPending(id, url, saved, pending);
        return !pending;
      });
    });
  }

  async saveCard(id, edits, session) {
    if (session && session.webId !== this.owner) {
      throw new Error('people: The address-book account changed.');
    }
    await this.stageCard(id, edits);
    if (session) {
      return this.syncCard(id, session);
    }
    return !this.pendingCards.has(id);
  }
}

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <p\n  class=\"solid-app-context solid-context\"\n  data-simply-field=\"muzeSolidUiContext\"\n  data-simply-transform=\"escape_html\"\n></p>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    People\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

const owl = 'http://www.w3.org/2002/07/owl#';

// These terms have dedicated editors or control identity and book membership.
new Set([...scalarPredicates, rdf + 'type', owl + 'sameAs',
  prefixes.dcterms + 'modified', ...['inAddressBook', 'includesGroup',
    'hasMember', 'nameEmailIndex', 'hasAddress'].map(name => prefixes.vcard + name)]);

const peoplePropertyDefinitions = [
  { name: 'https://schema.org/skills', label: 'Skill' },
  { name: 'https://schema.org/knowsLanguage', label: 'Knows language' },
  { name: 'https://schema.org/memberOf', label: 'Member of', scheme: 'http' },
  { name: 'https://schema.org/alumniOf', label: 'Studied at', scheme: 'http' },
  { name: 'http://xmlns.com/foaf/0.1/interest', label: 'Interest', scheme: 'http' }
].map(field => ({ ...field, predicates: [field.name] }));

// Adapted from Solid Design's semantic-zoom.mjs. SimplyFlow owns the bar,
// grid and group headings. Only the visible list drives the shared model.
const swbPeopleZoom = {
  commands: {
    solidPeopleIndex(button) {
      const pane = button.closest('.swb-recipient-picker, .swb-people-list');
      const root = pane.querySelector('.solid-semantic-zoom');
      return this.runtime.peopleZoom.get(root)?.toggle();
    },
    swb_zoomJump(button, letter) {
      const root = button.closest('.solid-semantic-zoom');
      this.runtime.peopleZoom.get(root).jump(letter);
    },
    swb_zoomBack(button) {
      const root = button.closest('.solid-semantic-zoom');
      this.runtime.peopleZoom.get(root).back();
    }
  },
  behaviors: {
    swb_peopleZoom(root) {
      const doc = root.ownerDocument;
      const box = root.closest(
        '.solid-people-picker-scroll, .solid-people-page-scroll'
      );
      if (!box) {
        return;
      }
      const list = root.querySelector('.solid-zoom-list');
      const bar = root.querySelector('.solid-zoom-bar');
      const toggle = bar.querySelector('.solid-zoom-open');
      const panel = bar.querySelector('.solid-zoom-panel');
      const history = [];
      const data = this.data;
      const binding = this.binding;
      let groups = [];
      let current;
      let open = false;
      let offset = 0;

      function edge() {
        const top = parseFloat(getComputedStyle(bar).top) || 0;
        return box.getBoundingClientRect().top + top + bar.offsetHeight;
      }
      function updateControls() {
        const letter = current.dataset.zoomKey;
        const previous = history.at(-1);
        data.swb_zoomLetter = letter;
        data.swb_zoomToggle = {
          'aria-expanded': String(open),
          'aria-label': letter + ' · Choose a letter'
        };
        data.swb_zoomReturn = {
          disabled: previous && !open ? null : '',
          'aria-label': previous ? 'Back to ' + previous.letter : 'Back'
        };
        data.swb_zoomPanel = { hidden: open ? null : '' };
      }
      function track(force = false) {
        if (!groups.length || !list.clientHeight) {
          return;
        }
        const position = edge() - list.getBoundingClientRect().top;
        const next = groups.findLast((group) =>
          group.offsetTop <= position + 1
        ) || groups[0];
        offset = position - next.offsetTop;
        if (next !== current || force) {
          current = next;
          updateControls();
        }
      }
      function close(focus = true) {
        open = false;
        list.inert = false;
        doc.removeEventListener('pointerdown', outside, true);
        if (current) {
          updateControls();
        }
        if (focus) {
          binding.whenIdle().then(() => {
            if (!open && root.isConnected) {
              toggle.focus({ preventScroll: true });
            }
          });
        }
      }
      function outside(event) {
        if (!bar.contains(event.target)) {
          close(false);
        }
      }
      function refresh() {
        const next = [...list.querySelectorAll(':scope > [data-zoom-key]')];
        if (next.length !== groups.length ||
            next.some((group, index) => group !== groups[index]) ||
            history.some((item) => !list.contains(item.anchor))) {
          history.length = 0;
          if (open) {
            close(false);
          }
          current = undefined;
          if (list.clientHeight && box.scrollTop > 0) {
            box.scrollTop = 0;
          }
        }
        groups = next;
        track(true);
      }
      function moveTo(node, distance = 0) {
        box.scrollBy({
          top: node.getBoundingClientRect().top - edge() + distance,
          behavior: 'instant'
        });
        track(true);
      }
      const controller = {
        toggle: async () => {
          if (open) {
            close();
            return;
          }
          refresh();
          if (!current || !list.clientHeight) {
            return;
          }
          if (bar.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom) {
            bar.scrollIntoView({ block: 'start', behavior: 'instant' });
          }
          const available = new Set(groups.map((group) => group.dataset.zoomKey));
          const letters = new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#', ...available]);
          data.solidPeopleIndexTiles = Array.from(letters, (letter) => ({
            letter,
            tile: {
              'aria-label': available.has(letter)
                ? 'Jump to ' + letter : 'No contacts under ' + letter,
              'aria-current': letter === current.dataset.zoomKey ? 'true' : null,
              disabled: available.has(letter) ? null : ''
            }
          }));
          open = true;
          list.inert = true;
          updateControls();
          doc.addEventListener('pointerdown', outside, true);
          await this.binding.whenIdle();
          if (open) {
            const selected = panel.querySelector('[aria-current]');
            selected?.focus({ preventScroll: true });
            panel.scrollTop = selected ? selected.offsetTop - panel.clientHeight / 2 : 0;
          }
        },
        jump(letter) {
          const group = groups.find((item) => item.dataset.zoomKey === letter);
          if (!open || !group) {
            return;
          }
          if (group !== current || Math.abs(offset) > 1) {
            const top = edge();
            const anchor = [...current.querySelectorAll('li')].find((item) =>
              item.getBoundingClientRect().bottom > top
            ) || current;
            history.push({
              anchor,
              letter: current.dataset.zoomKey,
              offset: top - anchor.getBoundingClientRect().top
            });
            moveTo(group);
          }
          close();
        },
        back() {
          const saved = history.pop();
          if (saved && list.contains(saved.anchor)) {
            moveTo(saved.anchor, saved.offset);
          }
          if (!history.length) {
            toggle.focus({ preventScroll: true });
          }
        }
      };
      this.runtime.peopleZoom ??= new WeakMap();
      this.runtime.peopleZoom.set(root, controller);

      function navigate(event) {
        if (!open) {
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
        const keys = [...panel.querySelectorAll('button:enabled')];
        const index = keys.indexOf(event.target);
        if (index < 0) {
          return;
        }
        const step = {
          ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1
        }[event.key];
        let target;
        if (event.key === 'Home' || event.key === 'End') {
          target = event.key === 'Home' ? keys[0] : keys.at(-1);
        }
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          const row = event.target.offsetTop;
          const distance = (item) => Math.abs(item.offsetLeft - event.target.offsetLeft);
          target = keys.filter((item) => (item.offsetTop - row) * step > 0)
            .sort((a, b) => step * (a.offsetTop - b.offsetTop) ||
              distance(a) - distance(b))[0];
        }
        else if (step) {
          target = keys[index + step];
        }
        else {
          return;
        }
        event.preventDefault();
        target?.focus();
      }

      const events = new AbortController();
      const options = { signal: events.signal };
      root.addEventListener('keydown', navigate, options);
      root.addEventListener('focusout', (event) => {
        if (open && event.relatedTarget && !root.contains(event.relatedTarget)) {
          close(false);
        }
      }, options);
      box.addEventListener('scroll', () => track(), options);
      doc.addEventListener('solid-design-change', () => {
        if (current && list.clientHeight && offset >= -1) {
          moveTo(current, Math.min(offset, current.offsetHeight - 1));
        }
      }, options);
      const changes = new MutationObserver(refresh);
      changes.observe(list, {
        subtree: true, childList: true, attributeFilter: ['data-zoom-key']
      });
      const size = new ResizeObserver(() => {
        if (bar.offsetHeight) {
          root.style.setProperty('--solid-zoom-bar-height', bar.offsetHeight + 'px');
        }
        if (!list.clientHeight && open) {
          close(false);
        }
        track(true);
      });
      size.observe(list);
      size.observe(bar);
      refresh();
      return () => {
        events.abort();
        changes.disconnect();
        size.disconnect();
        doc.removeEventListener('pointerdown', outside, true);
        this.runtime.peopleZoom.delete(root);
      };
    }
  }
};

var card = "<div style=\"display:contents\"><div style=\"display: contents\">\n  <p\n    class=\"swb-empty solid-empty-text\"\n    data-simply-field=\"profile.empty\"\n    data-simply-transform=\"escape_html\"\n  >\n    No profile selected.\n  </p>\n  <article\n    class=\"swb-profile-card contact-card\"\n    hidden\n    data-simply-field=\"profile.visibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <section\n  class=\"swb-profile-details\"\n  data-simply-field=\"profile.detailsVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <div class=\"solid-people-card-head contact-head solid-record-head\">\n    <span\n    class=\"solid-people-card-picture contact-picture solid-record-picture\"\n    aria-hidden=\"true\"\n    data-simply-field=\"profile.pictureAttributes\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"class style\"\n  >\n    <span\n      data-simply-field=\"profile.initials\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n    <img\n      alt=\"\"\n      hidden\n      data-simply-field=\"profile.portrait\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"src hidden\"\n    />\n  </span>\n\n  <div class=\"contact-names solid-record-titles\">\n    <p\n      class=\"solid-context\"\n      data-simply-field=\"profile.contactKind\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <h2\n      class=\"swb-profile-title solid-section-title\"\n      data-simply-field=\"profile.title\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <p\n      class=\"contact-role solid-record-subtitle\"\n      data-simply-field=\"profile.contactByline\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <ul\n      class=\"solid-people-affiliations\"\n      data-simply-list=\"solidPeopleOrganizations\"\n    >\n      <template\n        ><li>\n          <a\n            class=\"swb-contact-select\"\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-person-id\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n    <p\n      class=\"contact-pronouns solid-record-aside\"\n      data-simply-field=\"profile.pronouns\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"solid-record-aside profile-sync\"\n      hidden\n      data-simply-field=\"profile.syncVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span\n        class=\"solid-sync solid-sync-synced\"\n        role=\"status\"\n        data-simply-field=\"profile.syncAttributes\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"class\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-sync-icon\"\n          aria-hidden=\"true\"\n        >\n          <use\n            data-simply-field=\"profile.syncIcon\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href\"\n          ></use>\n        </svg>\n        <span\n          class=\"solid-sync-text\"\n          data-simply-field=\"profile.syncText\"\n          data-simply-transform=\"escape_html\"\n        ></span>\n      </span>\n      <button\n        type=\"button\"\n        class=\"solid-button solid-button-quiet profile-discard\"\n        hidden\n        data-simply-command=\"swb_discardProfileDraft\"\n        data-simply-field=\"profile.discardVisibility\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        discard changes\n      </button>\n    </p>\n  </div>\n</div>\n\n  <p\n    class=\"profile-public\"\n    hidden\n    data-simply-field=\"profile.publicVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#globe\"></use>\n    </svg>\n    <span\n      data-simply-field=\"profile.publicNotice\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </p>\n  <ul\n    class=\"solid-people-card-actions contact-actions solid-action-rows solid-list\"\n    data-simply-list=\"profile.contactActions\"\n  >\n    <template\n      ><li>\n        <a\n          class=\"solid-row\"\n          data-simply-field=\"link\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href target\"\n          ><span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span\n          ><small\n            class=\"solid-row-note\"\n            data-simply-field=\"value\"\n            data-simply-transform=\"escape_html\"\n          ></small\n          ><small\n            class=\"solid-row-note\"\n            data-simply-field=\"source\"\n            data-simply-transform=\"escape_html\"\n          ></small\n        ></a></li\n    ></template>\n  </ul>\n  <button\n    type=\"button\"\n    class=\"solid-tool solid-button\"\n    data-simply-command=\"swb_viewPhotos\"\n    data-simply-field=\"profile.photoAction\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n    hidden\n  >\n    View profile photos\n  </button>\n  <div class=\"swb-profile-photos\" data-simply-list=\"profile.photoViews\">\n    <template\n      ><img\n        data-simply-field=\"image\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"src alt\"\n        alt=\"\"\n    /></template>\n  </div>\n  <p\n    role=\"status\"\n    data-simply-field=\"profile.photoStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <section class=\"contact-section solid-record-group solid-people-property-section\">\n    <h3 class=\"contact-heading solid-record-heading\">about</h3>\n    <dl\n      class=\"swb-profile-fields solid-properties\"\n      data-simply-list=\"profile.details\"\n    >\n      <template\n        ><div class=\"swb-profile-field solid-property\">\n          <dt\n            class=\"swb-profile-label\"\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></dt>\n          <dd\n            class=\"swb-profile-value\"\n            data-simply-field=\"value\"\n            data-simply-transform=\"escape_html\"\n          ></dd></div\n      ></template>\n    </dl>\n  </section>\n  <section class=\"contact-section solid-record-group solid-people-property-section\">\n    <h3 class=\"contact-heading solid-record-heading\">more</h3>\n    <dl\n      class=\"swb-profile-fields solid-properties\"\n      data-simply-list=\"solidPeoplePropertyDetails\"\n    >\n      <template\n        ><div class=\"swb-profile-field solid-property\">\n          <dt\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></dt>\n          <dd\n            class=\"swb-profile-value\"\n            data-simply-field=\"value\"\n            data-simply-transform=\"escape_html\"\n          ></dd></div\n      ></template>\n    </dl>\n  </section>\n  <p\n    class=\"swb-empty solid-empty-text\"\n    data-simply-field=\"profile.noDetails\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <details class=\"muze-solid-profile-source\">\n    <summary>Profile source</summary>\n    <p\n      class=\"swb-resource-url\"\n      data-simply-field=\"profile.id\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"swb-muted\"\n      data-simply-field=\"profile.sourceLabel\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </details>\n  <button\n    class=\"solid-tool solid-button muze-solid-profile-edit\"\n    data-simply-command=\"editProfile\"\n    hidden\n    data-simply-field=\"profile.editVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#edit\"></use>\n    </svg>\n    Edit profile\n  </button>\n</section>\n\n    <div>\n      <section\n        hidden\n        data-simply-field=\"solidPeopleMemberSection\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <h3 class=\"contact-heading\">people</h3>\n        <p\n          class=\"solid-status\"\n          role=\"status\"\n          data-simply-field=\"solidPeopleMemberStatus\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <ul class=\"solid-list\" data-simply-list=\"solidPeopleMembers\">\n          <template\n            ><li>\n              <a\n                class=\"solid-row swb-contact-select\"\n                data-simply-field=\"link\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"href data-person-id\"\n              >\n                <span\n                  data-simply-field=\"label\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n                <small\n                  class=\"solid-row-note\"\n                  data-simply-field=\"role\"\n                  data-simply-transform=\"escape_html\"\n                ></small>\n              </a></li\n          ></template>\n        </ul>\n      </section>\n    </div>\n    <form\n      class=\"swb-profile-form solid-people-editor\"\n      autocomplete=\"off\"\n      hidden\n      data-simply-field=\"profile.formVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      data-simply-command=\"saveProfile\"\n      data-simply-behavior=\"solidPeopleEditKeys\"\n    >\n      <header class=\"contact-head\">\n          <span\n    class=\"solid-people-card-picture contact-picture solid-record-picture\"\n    aria-hidden=\"true\"\n    data-simply-field=\"profile.pictureAttributes\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"class style\"\n  >\n    <span\n      data-simply-field=\"profile.initials\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n    <img\n      alt=\"\"\n      hidden\n      data-simply-field=\"profile.portrait\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"src hidden\"\n    />\n  </span>\n\n        <div class=\"contact-names\">\n          <p class=\"solid-context\">\n            editing\n            <span\n              data-simply-field=\"profile.contactKind\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </p>\n          <h2\n            class=\"solid-section-title\"\n            data-simply-field=\"profile.name\"\n            data-simply-transform=\"escape_html\"\n          ></h2>\n          <p class=\"contact-edit-picture-actions\">\n            <button\n              type=\"button\"\n              class=\"contact-edit-add\"\n              data-simply-command=\"solidPeopleEditPhoto\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use href=\"../assets/feather-icons.svg#image\"></use>\n              </svg>\n              <span\n                data-simply-field=\"solidPeoplePhotoLabel\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </button>\n            <button\n              type=\"button\"\n              class=\"contact-edit-add\"\n              data-simply-command=\"solidPeopleRemovePhoto\"\n            >\n              remove photo\n            </button>\n          </p>\n        </div>\n      </header>\n      <div class=\"contact-edit\">\n        <section class=\"contact-edit-group\">\n          <label class=\"contact-edit-line solid-label\"\n            ><span class=\"contact-edit-prop\">given name</span>\n            <input\n              class=\"contact-edit-value solid-control\"\n              name=\"givenName\"\n              data-simply-field=\"profile.givenName\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.givenName\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n            <small\n              class=\"contact-edit-from\"\n              data-simply-field=\"profile.otherNames.givenName\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line solid-label\"\n            ><span class=\"contact-edit-prop\">family name</span>\n            <input\n              class=\"contact-edit-value solid-control\"\n              name=\"familyName\"\n              data-simply-field=\"profile.familyName\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.familyName\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n            <small\n              class=\"contact-edit-from\"\n              data-simply-field=\"profile.otherNames.familyName\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">name</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"name\"\n              data-simply-field=\"profile.name\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.name\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">WebID</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"webId\"\n              inputmode=\"url\"\n              placeholder=\"https://example.pod/profile/card#me\"\n              data-simply-field=\"profile.webId\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.webId\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">role</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"role\"\n              data-simply-field=\"profile.role\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.role\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <ul\n            class=\"solid-people-org-rows\"\n            aria-label=\"Organisations\"\n            data-simply-list=\"solidPeopleOrganizationRows\"\n          >\n            <template\n              ><li class=\"contact-edit-line\">\n                <span class=\"contact-edit-prop\">organisation</span>\n                <span\n                  class=\"contact-edit-text solid-people-org-name\"\n                  data-simply-field=\"label\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n                <button\n                  type=\"button\"\n                  class=\"solid-row-action contact-edit-remove\"\n                  data-simply-field=\"remove\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"aria-label\"\n                  data-simply-value=\":value.key\"\n                  data-simply-command=\"solidPeopleRemoveOrganization\"\n                >\n                  <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                    <use href=\"../assets/feather-icons.svg#x\"></use>\n                  </svg>\n                </button></li\n            ></template>\n          </ul>\n          <div class=\"contact-edit-line solid-people-org-field\">\n            <label\n              class=\"contact-edit-prop\"\n              for=\"solid-people-org-input\"\n            >add organisation</label>\n            <div class=\"solid-people-org-control\">\n              <input\n                id=\"solid-people-org-input\"\n                type=\"text\"\n                class=\"contact-edit-value\"\n                name=\"solidPeopleOrgField\"\n                autocomplete=\"one-time-code\"\n                autocorrect=\"off\"\n                spellcheck=\"false\"\n                role=\"combobox\"\n                aria-autocomplete=\"list\"\n                aria-controls=\"solid-people-org-suggestions\"\n                aria-expanded=\"false\"\n                data-simply-behavior=\"solidPeopleOrganizationInput\"\n                data-simply-field=\"solidPeopleOrgAddText\"\n                data-simply-command=\"solidPeopleOrganizationChanged\"\n                data-simply-immediate=\"true\"\n              />\n              <div\n                class=\"solid-people-org-suggestions\"\n                tabindex=\"-1\"\n                hidden\n                data-simply-field=\"solidPeopleOrgListVisibility\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"hidden\"\n              >\n                <ul\n                  id=\"solid-people-org-suggestions\"\n                  role=\"listbox\"\n                  aria-label=\"Known organisations\"\n                  data-simply-list=\"solidPeopleOrganizationSuggestions\"\n                >\n                  <template>\n                    <li role=\"presentation\">\n                      <button\n                        type=\"button\"\n                        role=\"option\"\n                        class=\"solid-menu-item solid-people-org-option\"\n                        tabindex=\"-1\"\n                        data-simply-command=\"solidPeoplePickOrganization\"\n                        data-simply-value=\":value.key\"\n                        data-simply-field=\"option\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"id aria-selected\"\n                      >\n                        <span\n                          data-simply-field=\"label\"\n                          data-simply-transform=\"escape_html\"\n                        ></span>\n                      </button>\n                    </li>\n                  </template>\n                </ul>\n              </div>\n            </div>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.organization\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </div>\n          <button\n            type=\"button\"\n            class=\"contact-edit-add\"\n            data-simply-command=\"solidPeopleOfferOrganization\"\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#list\"></use>\n            </svg>\n            choose from list\n          </button>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">subject pronoun</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"subjectPronoun\"\n              data-simply-field=\"profile.subjectPronoun\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.subjectPronoun\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">object pronoun</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"objectPronoun\"\n              data-simply-field=\"profile.objectPronoun\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.objectPronoun\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">relative pronoun</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"relativePronoun\"\n              data-simply-field=\"profile.relativePronoun\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.relativePronoun\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n        </section>\n        <textarea\n          hidden\n          name=\"phone\"\n          data-simply-field=\"profile.phone\"\n        ></textarea>\n        <textarea\n          hidden\n          name=\"email\"\n          data-simply-field=\"profile.email\"\n        ></textarea>\n        <textarea\n          hidden\n          name=\"website\"\n          data-simply-field=\"profile.website\"\n        ></textarea>\n        <div data-simply-list=\"solidPeopleContactGroups\">\n          <template>\n            <section class=\"contact-edit-group\">\n              <h3\n                class=\"contact-heading\"\n                data-simply-field=\"label\"\n                data-simply-transform=\"escape_html\"\n              ></h3>\n              <div data-simply-list=\"rows\">\n                <template>\n                  <div class=\"contact-edit-line\">\n                    <label\n                      class=\"contact-edit-prop solid-select-wrap\"\n                      data-simply-field=\"kindControl\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"hidden\"\n                    >\n                      <span class=\"swb-visually-hidden\">Contact type</span>\n                      <select\n                        class=\"solid-control solid-people-text-select\"\n                        data-simply-field=\"kind\"\n                        data-simply-command=\"solidPeopleContactKind\"\n                        data-simply-value=\":value.id\"\n                      >\n                        <option value=\"\">type</option>\n                        <option value=\"Work\">work</option>\n                        <option value=\"Home\">home</option>\n                        <option value=\"Cell\">mobile</option>\n                      </select>\n                      <span class=\"solid-chevron\" aria-hidden=\"true\"></span>\n                    </label>\n                    <label class=\"solid-people-value-label\">\n                      <span\n                        class=\"swb-visually-hidden\"\n                        data-simply-field=\"label\"\n                        data-simply-transform=\"escape_html\"\n                      ></span>\n                      <input\n                        class=\"contact-edit-value solid-people-contact-value\"\n                        data-simply-field=\"input\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"value type inputmode\"\n                        data-simply-command=\"solidPeopleContactValue\"\n                        data-simply-immediate=\"true\"\n                        data-simply-value=\":value.id\"\n                      />\n                    </label>\n                    <button\n                      type=\"button\"\n                      class=\"solid-row-action contact-edit-remove\"\n                      data-simply-field=\"remove\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"aria-label\"\n                      data-simply-value=\":value.id\"\n                      data-simply-command=\"solidPeopleRemoveValue\"\n                    >\n                      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                        <use href=\"../assets/feather-icons.svg#x\"></use>\n                      </svg>\n                    </button>\n                  </div>\n                </template>\n              </div>\n              <p\n                class=\"contact-edit-from solid-people-other-values\"\n                data-simply-field=\"otherValues\"\n                data-simply-transform=\"escape_html\"\n              ></p>\n              <button\n                type=\"button\"\n                class=\"contact-edit-add\"\n                data-simply-command=\"solidPeopleAddValue\"\n                data-simply-value=\":value.id\"\n              >\n                <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                  <use href=\"../assets/feather-icons.svg#plus\"></use>\n                </svg>\n                <span\n                  data-simply-field=\"add\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n              </button>\n            </section>\n          </template>\n        </div>\n        <section class=\"contact-edit-group\">\n          <h3 class=\"contact-heading\">address</h3>\n          <div data-simply-list=\"profile.addresses\">\n            <template\n              ><fieldset class=\"solid-people-address\">\n                <legend\n                  data-simply-field=\"label\"\n                  data-simply-transform=\"escape_html\"\n                ></legend>\n                <label class=\"contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Street address</span>\n                  <input\n                    class=\"contact-edit-value\"\n                    name=\"street\"\n                    autocomplete=\"one-time-code\"\n                    data-simply-field=\"street\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">City or town</span>\n                  <input\n                    class=\"contact-edit-value\"\n                    name=\"city\"\n                    autocomplete=\"one-time-code\"\n                    data-simply-field=\"city\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Region</span>\n                  <input\n                    class=\"contact-edit-value\"\n                    name=\"region\"\n                    autocomplete=\"one-time-code\"\n                    data-simply-field=\"region\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Postal code</span>\n                  <input\n                    class=\"contact-edit-value\"\n                    name=\"postalCode\"\n                    autocomplete=\"one-time-code\"\n                    data-simply-field=\"postalCode\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Country</span>\n                  <input\n                    class=\"contact-edit-value\"\n                    name=\"country\"\n                    autocomplete=\"one-time-code\"\n                    data-simply-field=\"country\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <button\n                  type=\"button\"\n                  class=\"contact-edit-add\"\n                  data-simply-command=\"swb_removeAddress\"\n                  data-simply-value=\":value.key\"\n                >\n                  Remove address\n                </button>\n              </fieldset></template\n            >\n          </div>\n          <button\n            type=\"button\"\n            class=\"contact-edit-add\"\n            data-simply-command=\"swb_addAddress\"\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#plus\"></use>\n            </svg>\n            add address\n          </button>\n        </section>\n        <section class=\"contact-edit-group\">\n          <h3 class=\"contact-heading\">about</h3>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">birthday</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"birthday\"\n              data-simply-field=\"profile.birthday\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.birthday\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">nickname</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"nickname\"\n              data-simply-field=\"profile.nickname\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.nickname\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">note</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"notes\"\n              data-simply-field=\"profile.notes\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.notes\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n        </section>\n        <section class=\"contact-edit-group\">\n          <h3 class=\"contact-heading\">links</h3>\n          <textarea\n            hidden\n            name=\"photos\"\n            data-simply-field=\"profile.photos\"\n          ></textarea>\n          <label class=\"contact-edit-line\">\n            <span class=\"contact-edit-prop\">public contact WebIDs</span>\n            <textarea\n              rows=\"1\"\n              class=\"contact-edit-value\"\n              name=\"publicContacts\"\n              data-simply-field=\"profile.publicContacts\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            ></textarea>\n            <small\n              class=\"contact-edit-from solid-people-other-values\"\n              data-simply-field=\"solidPeopleOtherValues.publicContacts\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n        </section>\n        <button\n          type=\"button\"\n          class=\"contact-edit-add\"\n          hidden\n          data-simply-command=\"swb_chooseProfileLink\"\n          data-simply-value=\"publicContacts\"\n          data-simply-field=\"profile.linkActions\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          Choose from People…\n        </button>\n        <section class=\"contact-edit-group\">\n          <h3 class=\"contact-heading\">more</h3>\n          <div\n            class=\"solid-people-property-inputs\"\n            data-simply-list=\"solidPeoplePropertyInputs\"\n          >\n            <template\n              ><div class=\"contact-edit-line\">\n                <span class=\"solid-select-wrap\">\n                  <select\n                    class=\"contact-edit-prop solid-control solid-people-text-select\"\n                    aria-label=\"Property\"\n                    data-simply-command=\"solidPeoplePropertySelected\"\n                    data-simply-value=\":value.key\"\n                    data-simply-field=\"choice\"\n                  ></select>\n                  <span class=\"solid-chevron\" aria-hidden=\"true\"></span\n                ></span>\n                <input\n                  class=\"contact-edit-value\"\n                  aria-label=\"Value\"\n                  data-simply-field=\"value\"\n                  data-simply-command=\"solidPeoplePropertyChanged\"\n                  data-simply-immediate=\"true\"\n                  data-simply-value=\":value.key\"\n                />\n                <button\n                  type=\"button\"\n                  class=\"contact-edit-remove solid-row-action\"\n                  aria-label=\"Remove property\"\n                  data-simply-command=\"solidPeopleRemoveProperty\"\n                  data-simply-value=\":value.key\"\n                >\n                  ×\n                </button>\n              </div></template\n            >\n          </div>\n          <button\n            type=\"button\"\n            class=\"contact-edit-add\"\n            data-simply-command=\"solidPeopleAddProperty\"\n          >\n            + add property\n          </button>\n        </section>\n      </div>\n      <p\n        class=\"solid-caption\"\n        data-simply-field=\"profile.sourceLabel\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <p\n        class=\"solid-error\"\n        role=\"alert\"\n        data-simply-field=\"profile.error\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <div class=\"solid-actions solid-people-edit-footer\">\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"cancelProfile\"\n          data-simply-field=\"profile.buttons\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Discard draft\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          hidden\n          data-simply-command=\"remove\"\n          data-simply-field=\"solidPeopleRecordActions.deletion\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          Delete contact\n        </button>\n      </div>\n    </form>\n    <p\n      class=\"solid-caption\"\n      data-simply-field=\"profile.sourceLabel\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </article>\n</div>\n</div>";

const solidPeopleEditor = {
  events: {
    solidPeopleWriteMenuToggle: {
      target() {
        return this.container.querySelector('#solid-people-write-menu');
      },
      type: 'toggle',
      action: 'solidPeoplePlaceWriteMenu'
    },
    solidPeopleWriteMenuResize: {
      target() {
        return window.visualViewport || window;
      },
      type: 'resize',
      action: 'solidPeoplePlaceWriteMenu'
    },
    solidPeopleWriteMenuPageScroll: {
      target() {
        return this.container.closest('.solid-people-page-scroll');
      },
      type: 'scroll',
      action: 'solidPeoplePlaceWriteMenu'
    },
    solidPeopleWriteMenuDetailScroll: {
      target() {
        return this.container.querySelector('.swb-contact-details');
      },
      type: 'scroll',
      action: 'solidPeoplePlaceWriteMenu'
    }
  },
  behaviors: {
    solidPeopleEditKeys(form) {
      const keydown = (event) => {
        if (event.isComposing || event.altKey || event.metaKey) {
          return;
        }
        const input = event.target;
        const line = input.closest('.contact-edit-line');
        if (!line) {
          return;
        }
        if (input.tagName === 'SELECT') {
          if (event.key === 'Enter') {
            event.preventDefault();
            line.querySelector('input, textarea')?.focus();
          }
          return;
        }
        if (input.tagName !== 'INPUT') {
          return;
        }
        const section = line.closest('.contact-edit-group');
        if (event.key === 'Enter' && !event.ctrlKey) {
          const add = section.querySelector(
            '[data-simply-command=solidPeopleAddValue], [data-simply-command=solidPeopleAddProperty]'
          );
          if (add) {
            event.preventDefault();
            add.click();
          }
        }
        else if (event.key === 'Backspace' && !input.value) {
          const remove = line.querySelector(
            '[data-simply-command=solidPeopleRemoveValue], [data-simply-command=solidPeopleRemoveProperty]'
          );
          if (remove) {
            event.preventDefault();
            remove.click();
          }
        }
        else if (
          ['ArrowUp', 'ArrowDown'].includes(event.key) &&
          input.getAttribute('role') !== 'combobox'
        ) {
          const inputs = [
            ...section.querySelectorAll('input.contact-edit-value')
          ];
          const next =
            inputs[
              inputs.indexOf(input) + (event.key === 'ArrowDown' ? 1 : -1)
            ];
          if (next) {
            event.preventDefault();
            next.focus();
          }
        }
      };
      form.addEventListener('keydown', keydown);
      return () => form.removeEventListener('keydown', keydown);
    }
  },
  templates: { 'solid-people-card': card },
  actions: {
    solidPeoplePlaceWriteMenu() {
      const menu = this.container.querySelector('#solid-people-write-menu');
      if (!menu.matches(':popover-open')) {
        return;
      }
      const button = this.container.querySelector(
        '[popovertarget=solid-people-write-menu]'
      );
      // Reuse the suite's viewport placement: CSS anchor positioning can
      // leave this nested, scrolling popup offscreen in Firefox.
      this.data.solidPeopleWriteMenuPlacement = {
        style: this.actions.solidToolbarPlacement(
          menu,
          button.getBoundingClientRect()
        )
      };
    },
    solidPeopleEditRows(values) {
      this.actions.solidPeopleSetEditMode(true);
      this.data.solidPeoplePhotoLabel = values.photos
        ? 'change photo'
        : 'add photo';
      this.data.solidPeopleContactGroups = [
        'phone',
        'email',
        'website'
      ].map((id) => ({
        id,
        label: id,
        add: 'add ' + id,
        otherValues: this.data.solidPeopleOtherValues?.[id] || '',
        rows: values[id]
          .split('\n')
          .filter(Boolean)
          .map((value) => this.actions.solidPeopleValueRow(id, value))
      }));
      this.actions.solidPeopleShowOrganizationRows(values);
    },
    solidPeopleValueRow(field, value) {
      return {
        id: crypto.randomUUID(),
        value,
        label: field === 'webId' ? 'same as' : field,
        kind: this.api.contactKind(this.runtime.profile.subject, field, value),
        kindControl: {
          hidden: ['website', 'webId'].includes(field) ? '' : null
        },
        input: {
          value,
          type: field === 'phone' ? 'tel' : field === 'email' ? 'email' : 'url',
          inputmode:
            field === 'phone' ? 'tel' : field === 'email' ? 'email' : 'url'
        },
        remove: { 'aria-label': 'Remove ' + field }
      };
    },
    solidPeopleSaveValues(group) {
      this.actions.profileUpdateDraft(
        group.id,
        group.rows.map((row) => row.value).join('\n')
      );
    }
  },
  commands: {
    async cancelProfile() {
      const source = this.runtime.solidPeopleEditingSource;
      if (!source || this.runtime.profile.saving) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const key =
        scope +
        ':draft:' +
        JSON.stringify([source.book?.url || '', source.node.id]);
      this.runtime.solidPeopleDraftWrites.delete(key);
      this.runtime.solidPeoplePendingSaves?.delete(
        JSON.stringify([scope, source.book?.url || '', source.node.id])
      );
      localStorage.removeItem(key);
      this.actions.profileCancelEdit();
      await this.actions.selectContact(this.runtime.selected);
    },
    solidPeopleContactKind(input, id) {
      for (const group of this.data.solidPeopleContactGroups) {
        const row = group.rows.find((row) => row.id === id);
        if (row) {
          row.kind = input.value;
          this.api.profile.onChange();
          return;
        }
      }
    },
    saveProfile(form) {
      for (const field of this.api.profile.fields) {
        const input = form.elements.namedItem(field.name);
        if (
          input &&
          input.value !== this.runtime.profile.draftValues[field.name]
        ) {
          this.actions.profileUpdateDraft(field.name, input.value);
        }
      }
      return this.commands.call('solidPeopleDone');
    },
    editProfile() {
      const entry = this.runtime.solidPeopleEditingSource;
      if (this.runtime.profile.saving) {
        return;
      }
      if (!entry) {
        this.data.solidPeopleDestinationChoices =
          this.data.solidPeopleWriteSource;
        return this.actions.solidOpenDialog(
          this.container.querySelector('.solid-people-destination-dialog')
        );
      }
      const selected = this.runtime.selected;
      this.runtime.widget.show(entry.node, {
        editable: true,
        showEditButton: false,
        sourceLabel: entry.label,
        onSave: (edits) =>
          this.actions.saveContact(entry.node.id, edits, entry.book, selected)
      });
      const definitions = [
        ...this.api.profile.fields,
        ...this.actions.solidPeopleKnownProperties()
      ];
      const values = this.api.readProfile(entry.node, definitions);
      const otherValues = {};
      for (const field of definitions) {
        const lines = [];
        for (const other of this.runtime.solidPeopleEditSources.values()) {
          if (!other.node || other === entry) {
            continue;
          }
          let value = this.api.readProfile(other.node, definitions)[
            field.name
          ];
          // An identifier saved as an organisation name by an earlier
          // build is not a name; it is not offered.
          if (field.name === 'organization') {
            value = value
              .split('\n')
              .filter((name) => !/^(urn:|https?:\/\/)/iu.test(name.trim()))
              .join('\n');
          }
          if (value && value !== values[field.name]) {
            lines.push(value + ' · ' + other.label);
          }
        }
        otherValues[field.name] = [...new Set(lines)].join('\n');
      }
      this.data.solidPeopleOtherValues = otherValues;
      this.runtime.solidPeopleRestoringDraft = true;
      try {
        this.actions.profileBeginEdit();
        this.actions.solidPeopleResumeDraft(entry.book?.url, entry.node.id);
      }
      finally {
        this.runtime.solidPeopleRestoringDraft = false;
      }
      this.binding.whenIdle().then(() => {
        if (
          selected === this.runtime.selected &&
          entry === this.runtime.solidPeopleEditingSource &&
          this.data.profile.formVisibility.hidden === null
        ) {
          this.container
            .querySelector('.solid-people-editor [name=name]')
            ?.focus();
        }
      });
    },
    async solidPeopleChooseWriteSource(input) {
      this.actions.solidPeopleRememberDraft();
      this.actions.solidPeopleFlushDrafts();
      const entry = this.runtime.solidPeopleEditSources.get(input.value);
      if (
        !entry ||
        (entry.node && entry.book?.canEdit(entry.node.id) === false)
      ) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const selected = this.runtime.selected;
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected;
      await this.actions.solidPeopleFlushSaves();
      if (!current()) {
        return;
      }
      if (!entry.node) {
        const source = this.runtime.profile.subject;
        const identity = this.runtime.selected;
        const kind =
          this.actions.contactRow(source).kind === 'organisation'
            ? 'Organization'
            : 'Individual';
        this.runtime.newContactKey = crypto.randomUUID();
        const id = await this.actions.addContact(
          this.api.profileLabel(source),
          kind,
          entry.book,
          false
        );
        if (!current()) {
          return;
        }
        if (entry.book) {
          await entry.book.stageCard(id, { personIdentity: identity });
          entry.node = await entry.book.card(id, null);
        }
        else {
          entry.node = this.runtime.store.collection.get(id);
          this.api.applyPersonIdentity(entry.node, identity);
          await this.runtime.store.collection.save(entry.node);
        }
        this.actions.refreshPeople();
      }
      if (!current()) {
        return;
      }
      this.runtime.solidPeopleEditingSource = entry;
      for (const row of this.data.solidPeopleWriteSource) {
        row.option.selected = row.option.value === input.value ? '' : null;
        row.option['aria-current'] =
          row.option.value === input.value ? 'true' : null;
      }
      input.closest('[popover]')?.hidePopover();
      this.commands.call('editProfile');
    },
    async solidPeopleConfirmDestination(form) {
      await this.commands.call(
        'solidPeopleChooseWriteSource',
        form.elements.destination
      );
      await this.actions.solidCloseDialog(form.closest('dialog'));
    },
    solidPeopleRemovePhoto() {
      const remaining = this.runtime.profile.draftValues.photos
        .split('\n')
        .filter(Boolean)
        .slice(1);
      this.actions.profileUpdateDraft('photos', remaining.join('\n'));
      this.data.solidPeoplePhotoLabel = remaining.length
        ? 'change photo'
        : 'add photo';
      const next = remaining[0];
      const cached = next ? this.runtime.solidPeoplePhotos?.get(next) : null;
      this.data.profile.portrait = cached
        ? { src: cached, hidden: null }
        : { src: null, hidden: '' };
      if (next && !cached) {
        this.actions.solidPeopleLoadPhoto?.(next);
      }
    },
    async solidPeopleEditPhoto() {
      const host = this.runtime.host;
      if (this.data.profile.linkActions.hidden !== null) {
        host.message('Connect through Workbench to choose a photo from Files.');
        return;
      }
      const subject = this.runtime.profile.subject;
      const owner = host.selectedWebId;
      const api = this.api.profile;
      try {
        const provider = api.launchUrl(
          new URL('../files/', location.href).href,
          { webId: owner }
        );
        const book =
          this.runtime.solidPeopleEditingSource?.book ||
          this.runtime.linkedBook;
        const request = {
          mode: 'open',
          accept: [...api.photoMediaTypes],
          defaultFolder: 'pictures'
        };
        if (book?.url) {
          const bookFolder = new URL('./', book.url).href;
          const storage = host.session?.storage?.[0] || '';
          const isRoot =
            (storage && bookFolder === storage) ||
            new URL(bookFolder).pathname === '/';
          if (!isRoot) {
            request.folder = bookFolder;
          }
        }
        const result = await host.muzeSolidUiInvoke(
          api.browseCapability,
          provider,
          request,
          'Choose a profile photo'
        );
        if (
          subject !== this.runtime.profile.subject ||
          owner !== host.selectedWebId ||
          this.data.profile.formVisibility.hidden !== null
        ) {
          return;
        }
        const url = api.selectionUrl(result);
        const remaining = this.runtime.profile.draftValues.photos
          .split('\n')
          .filter(Boolean)
          .slice(1);
        this.actions.profileUpdateDraft(
          'photos',
          [...new Set([url, ...remaining])].join('\n')
        );
        this.data.solidPeoplePhotoLabel = 'change photo';
        const cached = this.runtime.solidPeoplePhotos?.get(url);
        if (cached) {
          this.data.profile.portrait = { src: cached, hidden: null };
        }
        else {
          this.actions.solidPeopleLoadPhoto?.(url, { reportError: true });
        }
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          host.message(error);
        }
      }
    },
    async solidPeopleAddValue(button, id) {
      const group = this.data.solidPeopleContactGroups.find(
        (item) => item.id === id
      );
      group.rows = [...group.rows, this.actions.solidPeopleValueRow(id, '')];
      await this.binding.whenIdle();
      const inputs = button.closest('section').querySelectorAll('input');
      inputs[inputs.length - 1]?.focus();
    },
    solidPeopleContactValue(input, id) {
      for (const group of this.data.solidPeopleContactGroups) {
        const row = group.rows.find((item) => item.id === id);
        if (row) {
          row.value = input.value;
          row.input.value = input.value;
          this.actions.solidPeopleSaveValues(group);
          return;
        }
      }
    },
    async solidPeopleRemoveValue(button, id) {
      const section = button.closest('section');
      for (const group of this.data.solidPeopleContactGroups) {
        const index = group.rows.findIndex((item) => item.id === id);
        if (index !== -1) {
          group.rows = group.rows.filter((item) => item.id !== id);
          this.actions.solidPeopleSaveValues(group);
          await this.binding.whenIdle();
          const next =
            section.querySelectorAll('input')[index] ||
            section.querySelector('.contact-edit-add');
          next?.focus();
          return;
        }
      }
    }
  }
};

const solidPeopleProperties = {
  actions: {
    solidPeopleKnownProperties() {
      return this.api.peoplePropertyDefinitions;
    },
    solidPeopleShowProperties(node) {
      const fields = this.actions.solidPeopleKnownProperties();
      const values = node ? this.api.readProfile(node, fields) : {};
      this.data.solidPeoplePropertyDetails = fields
        .filter((field) => values[field.name])
        .map((field) => ({ label: field.label, value: values[field.name] }));
      this.data.solidPeoplePropertyInputs = fields
        .filter((field) => values[field.name])
        .map((field) => ({
          key: field.name,
          label: field.label,
          value: values[field.name]
        }));
      this.actions.solidPeoplePropertyChoices();
      this.data.profile.additionalProperties = { hidden: null };
    },
    solidPeoplePropertyChoices() {
      for (const row of this.data.solidPeoplePropertyInputs || []) {
        row.choice = {
          selected: row.key,
          options: this.actions
            .solidPeopleKnownProperties()
            .filter(
              (field) =>
                field.name === row.key ||
                !this.data.solidPeoplePropertyInputs.some(
                  (other) => other.key === field.name
                )
            )
            .map((field) => ({ text: field.label, value: field.name }))
        };
      }
      const used = new Set(
        (this.data.solidPeoplePropertyInputs || []).map((row) => row.key)
      );
      this.data.solidPeoplePropertyChoices = this.actions
        .solidPeopleKnownProperties()
        .filter((field) => !field.existingOnly && !used.has(field.name))
        .map((field) => ({ key: field.name, label: field.label }));
    },
    solidPeopleWritePropertyDraft(
      state,
      draft,
      rows = this.data.solidPeoplePropertyInputs
    ) {
      const predicate = this.api.apps + 'propertyInput';
      const root = this.api.named(this.api.stateRoot);
      const graph = state.graph;
      for (const item of graph.values(root, predicate)) {
        graph.set(item, this.api.apps + 'property');
        graph.set(item, this.api.apps + 'inputValue');
      }
      graph.set(root, predicate);
      if (!draft) {
        return;
      }
      for (const [index, row] of rows.entries()) {
        const item = this.api.named(this.api.stateRoot + '-property-' + index);
        graph.add(root, predicate, item);
        state.set(this.api.apps + 'property', row.key, 'iri', item);
        state.set(this.api.apps + 'inputValue', row.value, 'string', item);
      }
    },
    solidPeopleRestorePropertyDraft(state) {
      const root = this.api.named(this.api.stateRoot);
      const fields = this.actions.solidPeopleKnownProperties();
      for (const item of state.graph.values(
        root,
        this.api.apps + 'propertyInput'
      )) {
        const name = state.read(this.api.apps + 'property', 'iri', item);
        const field = fields.find((entry) => entry.name === name);
        if (field) {
          const value = state.read(
            this.api.apps + 'inputValue',
            'string',
            item
          );
          const row = this.data.solidPeoplePropertyInputs.find(
            (entry) => entry.key === name
          );
          if (row) {
            row.value = value;
          }
          else {
            this.data.solidPeoplePropertyInputs.push({
              key: name,
              label: field.label,
              value
            });
          }
        }
      }
      this.actions.solidPeoplePropertyChoices();
    },
    solidPeoplePropertyValues() {
      return Object.fromEntries(
        this.data.solidPeoplePropertyInputs.map((row) => [row.key, row.value])
      );
    }
  },
  commands: {
    async solidPeopleAddProperty() {
      const field = this.actions
        .solidPeopleKnownProperties()
        .find(
          (item) =>
            !this.data.solidPeoplePropertyInputs.some(
              (row) => row.key === item.name
            )
        );
      if (!field) {
        return;
      }
      this.data.solidPeoplePropertyInputs.push({
        key: field.name,
        label: field.label,
        value: ''
      });
      this.actions.solidPeoplePropertyChoices();
      await this.binding.whenIdle();
      const inputs = this.container.querySelectorAll(
        '.solid-people-property-inputs select'
      );
      inputs[inputs.length - 1]?.focus();
      this.api.profile.onChange();
    },
    solidPeoplePropertySelected(input, key) {
      const row = this.data.solidPeoplePropertyInputs.find(
        (item) => item.key === key
      );
      const field = this.actions
        .solidPeopleKnownProperties()
        .find((item) => item.name === input.value);
      if (
        row &&
        field &&
        !this.data.solidPeoplePropertyInputs.some(
          (item) => item !== row && item.key === field.name
        )
      ) {
        row.key = field.name;
        row.label = field.label;
        this.actions.solidPeoplePropertyChoices();
        this.api.profile.onChange();
      }
    },
    solidPeopleRemoveProperty(_button, key) {
      const row = this.data.solidPeoplePropertyInputs.find(
        (item) => item.key === key
      );
      if (row) {
        row.value = '';
        this.api.profile.onChange();
        this.data.solidPeoplePropertyInputs =
          this.data.solidPeoplePropertyInputs.filter((item) => item !== row);
        this.actions.solidPeoplePropertyChoices();
      }
    },
    solidPeoplePropertyChanged(input, key) {
      const row = this.data.solidPeoplePropertyInputs.find(
        (item) => item.key === key
      );
      if (row) {
        row.value = input.value;
        this.api.profile.onChange();
      }
    }
  }
};

const solidPeopleBooks = {
  actions: {
    solidPeopleAllBooks() {
      return [
        ...new Set([
          this.runtime.linkedBook || null,
          ...this.runtime.solidPeopleExtraBooks.values()
        ])
      ];
    },
    solidPeopleDefaultWriteBook() {
      const selected = localStorage.getItem(
        this.actions.solidPeopleFilterKey() + ':write'
      );
      const writable = this.actions
        .solidPeopleAllBooks()
        .filter((book) => book?.canEdit(book.id) !== false);
      const index = writable.findIndex(
        (book) => (book?.url || '') === selected
      );
      return index < 0 ? writable[0] : writable[index];
    },
    solidPeopleWriteBookChoices() {
      const selected = this.actions.solidPeopleDefaultWriteBook();
      this.data.solidPeopleWriteBooks = {
        selected: selected?.url || '',
        options: this.actions
          .solidPeopleAllBooks()
          .filter((book) => book?.canEdit(book.id) !== false)
          .map((book) => ({
            text: book?.label || book?.url || 'Device address book',
            value: book?.url || ''
          }))
      };
    },
    solidPeopleFilterKey() {
      return (
        'solid-people.books:' +
        JSON.stringify([
          this.runtime.collectionKey,
          this.runtime.host.workspaceContext?.id || ''
        ])
      );
    },
    solidPeopleRememberBooks() {
      const state = new this.api.AppState();
      const predicate = this.api.apps + 'visibleBook';
      for (const url of this.runtime.solidPeopleExtraBooks.keys()) {
        if (this.runtime.solidPeopleTemporaryBooks?.has(url)) {
          continue;
        }
        state.graph.add(
          this.api.named(this.api.stateRoot),
          predicate,
          this.api.named(url)
        );
      }
      for (const url of this.runtime.solidPeopleHiddenBooks || []) {
        state.graph.add(
          this.api.named(this.api.stateRoot),
          this.api.apps + 'hiddenBook',
          this.api.named(url || 'urn:solid-people:device')
        );
      }
      localStorage.setItem(
        this.actions.solidPeopleFilterKey(),
        state.snapshot().turtle
      );
    },
    async solidPeopleRestoreBooks() {
      const key = this.actions.solidPeopleFilterKey();
      const turtle = localStorage.getItem(key);
      const books = this.runtime.solidPeopleExtraBooks;
      this.runtime.solidPeopleHiddenBooks = new Set();
      if (!turtle) {
        return;
      }
      const state = new this.api.AppState();
      state.restore({ turtle });
      this.runtime.solidPeopleHiddenBooks = new Set(
        state.graph
          .values(
            this.api.named(this.api.stateRoot),
            this.api.apps + 'hiddenBook'
          )
          .map((term) => (term.id === 'urn:solid-people:device' ? '' : term.id))
      );
      for (const term of state.graph.values(
        this.api.named(this.api.stateRoot),
        this.api.apps + 'visibleBook'
      )) {
        if (term.id === this.runtime.linkedBook?.url) {
          continue;
        }
        const book = new this.api.LinkedAddressBook(
          this.runtime.collectionOwner,
          term.id
        );
        try {
          await book.open(null);
          await book.loadCachedCards();
        }
        catch (error) {
          this.runtime.host.message(error);
        }
        if (
          key !== this.actions.solidPeopleFilterKey() ||
          books !== this.runtime.solidPeopleExtraBooks
        ) {
          return;
        }
        books.set(book.url, book);
      }
      this.actions.refreshPeople();
    },
    solidPeopleShowBookFilters() {
      const primary = this.runtime.linkedBook;
      const extra = this.runtime.solidPeopleExtraBooks;
      this.data.solidPeoplePrimaryName =
        primary?.label || primary?.url || 'Device address book';
      this.data.solidPeopleBookFilters = this.actions
        .solidPeopleAllBooks()
        .map((book) => ({
          id: book?.url || '',
          label:
            (book?.label || book?.url || 'Device address book') +
            (this.runtime.solidPeopleTemporaryBooks?.has(book?.url)
              ? ' · temporary'
              : ''),
          check: {
            checked: this.runtime.solidPeopleHiddenBooks?.has(book?.url || '')
              ? null
              : ''
          },
          colour: this.actions.solidPeopleBookColour(book)
        }));
      this.data.solidPeopleAvailableBooks = (
        this.data.swb_registeredBooks || []
      ).filter((book) => book.id !== primary?.url && !extra.has(book.id));
    },
    solidPeopleEntries() {
      const sources = [
        this.runtime.linkedBook || null,
        ...this.runtime.solidPeopleExtraBooks.values()
      ];
      const entries = [];
      for (const book of new Set(sources)) {
        if (this.runtime.solidPeopleHiddenBooks?.has(book?.url || '')) {
          continue;
        }
        const nodes = book
          ? book.members.values()
          : this.runtime.store.collection.list();
        for (const item of nodes) {
          const node = book?.cards.get(item.id) || item;
          if (this.api.isPerson(node)) {
            entries.push({
              node,
              index: item,
              book,
              label: book?.label || book?.url || 'Device address book',
              document: book ? item.id : this.runtime.contactsResource
            });
          }
        }
      }
      return entries;
    },
    async solidPeopleReadCards(id) {
      const sources = this.runtime.solidPeopleSources.get(id) || [];
      const entries = [];
      const missing = [];
      const session = this.runtime.host.session;
      const offline = !navigator.onLine || !session || session.disconnected;
      for (const entry of sources) {
        const book = entry.book;
        let node;
        if (!book) {
          node = this.runtime.store.collection.get(entry.node.id);
        }
        else {
          try {
            node = await book.card(entry.node.id, null);
          }
          catch (error) {
            if (error.code !== 'uncached') {
              throw error;
            }
            if (offline) {
              missing.push(entry.label);
            }
            else {
              node = await book.card(entry.node.id, session);
            }
          }
        }
        if (node) {
          entries.push({ ...entry, node });
        }
      }
      if (!entries.length) {
        throw new Error('people: This contact is unavailable offline.');
      }
      return { entries, missing };
    },
    async solidPeopleAlsoShow(dialog, url) {
      const books = this.runtime.solidPeopleExtraBooks;
      const key = this.actions.solidPeopleFilterKey();
      const attempt = (this.runtime.openBookAttempt || 0) + 1;
      this.runtime.openBookAttempt = attempt;
      const owner = this.runtime.collectionOwner;
      const session = this.runtime.host.session;
      this.data.swb_bookError = '';
      try {
        if (!owner || this.runtime.profile.saving) {
          throw new Error(
            'people: Choose an account and finish any contact edit first.'
          );
        }
        const book = new this.api.LinkedAddressBook(owner, url);
        await book.open(
          navigator.onLine && !session?.disconnected ? session : null
        );
        await book.loadCachedCards();
        if (
          attempt !== this.runtime.openBookAttempt ||
          session !== this.runtime.host.session ||
          key !== this.actions.solidPeopleFilterKey() ||
          !dialog.open ||
          books !== this.runtime.solidPeopleExtraBooks
        ) {
          return;
        }
        if (book.url !== this.runtime.linkedBook?.url) {
          books.set(book.url, book);
          const temporary = (this.runtime.solidPeopleTemporaryBooks ||=
            new Set());
          if (
            dialog.querySelector('.solid-people-remember-book')?.checked ===
            false
          ) {
            temporary.add(book.url);
          }
          else {
            temporary.delete(book.url);
          }
          this.actions.solidPeopleRememberBooks();
          this.actions.swb_showBook(this.runtime.linkedBook);
        }
        await this.actions.solidCloseDialog(dialog);
      }
      catch (error) {
        if (attempt === this.runtime.openBookAttempt && dialog.open) {
          this.data.swb_bookError = error.message;
          this.runtime.host.message(error);
        }
      }
    }
  },
  commands: {
    solidPeopleForgetBook(_button, url) {
      const temporary = (this.runtime.solidPeopleTemporaryBooks ||= new Set());
      temporary.add(url);
      if (url === this.runtime.linkedBook?.url) {
        localStorage.removeItem(
          this.actions.solidPeopleFilterKey() + ':primary'
        );
      }
      this.actions.solidPeopleRememberBooks();
      this.actions.solidPeopleShowBookFilters();
    },
    solidPeopleChooseDefaultWriteBook(input) {
      localStorage.setItem(
        this.actions.solidPeopleFilterKey() + ':write',
        input.value
      );
    },
    async solidPeopleBrowseBook(button) {
      const dialog = button.closest('dialog');
      const host = this.runtime.host;
      const scope = this.actions.solidPeopleFilterKey();
      const owner = host.selectedWebId;
      try {
        const api = this.api.profile;
        const provider = api.launchUrl(
          new URL('../files/', location.href).href,
          { webId: owner }
        );
        const result = await host.muzeSolidUiInvoke(
          api.browseCapability,
          provider,
          { mode: 'open' },
          'Open address book'
        );
        if (
          scope !== this.actions.solidPeopleFilterKey() ||
          owner !== host.selectedWebId ||
          !dialog.open
        ) {
          return;
        }
        api.selectionUrl(result);
        await this.actions.solidPeopleAlsoShow(dialog, result['@id']);
      }
      catch (error) {
        if (
          error.code !== 'cancelled' &&
          dialog.open &&
          scope === this.actions.solidPeopleFilterKey()
        ) {
          this.data.swb_bookError = error.message;
          host.message(error);
        }
      }
    },
    async solidPeopleShowBook(button, url) {
      await this.actions.solidPeopleAlsoShow(button.closest('dialog'), url);
      button.checked = this.runtime.solidPeopleExtraBooks.has(url);
    },
    solidPeopleHideBook(button, url) {
      this.actions.solidPeopleRememberDraft();
      this.actions.solidPeopleFlushDrafts();
      const hidden = (this.runtime.solidPeopleHiddenBooks ||= new Set());
      if (button.checked) {
        hidden.delete(url);
      }
      else {
        hidden.add(url);
      }
      this.actions.solidPeopleRememberBooks();
      this.actions.swb_showBook(this.runtime.linkedBook);
    }
  }
};

// Keep a record's own URI fragment inside the People route. The suffix belongs
// to the suite launch context and must survive opening a record and going back.
const solidPeopleNavigation = {
  behaviors: {
    solidPeopleLinks(list) {
      const rememberList = (event) => {
        const link = event.target.closest('a.swb-contact-select');
        if (
          !link ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          event.shiftKey
        ) {
          return;
        }
        if (
          this.runtime.profile?.saving &&
          this.runtime.selected !== link.dataset.personId
        ) {
          event.preventDefault();
          this.runtime.host.message(
            'Finish the open edit before changing contact.'
          );
          return;
        }
        if (!location.hash.startsWith('#solid-person/')) {
          history.replaceState(
            {
              ...history.state,
              solidPeopleList: {
                key: this.actions.solidPeopleFilterKey(),
                scroll: this.container.closest('.solid-people-page-scroll')
                  .scrollTop,
                person: link.dataset.personId,
                search: this.data.peopleModel.state.options.search
              }
            },
            ''
          );
          this.runtime.solidPeopleFromList = link.href;
        }
        if (link.href === location.href) {
          this.actions.solidPeopleRoute();
        }
      };
      const navigate = () => this.actions.solidPeopleRoute();
      this.container.addEventListener('click', rememberList);
      window.addEventListener('hashchange', navigate);
      return () => {
        this.container.removeEventListener('click', rememberList);
        window.removeEventListener('hashchange', navigate);
      };
    }
  },
  actions: {
    solidPeopleHref(id, book = this.runtime.linkedBook?.url || '') {
      const fragment = location.hash.slice(1);
      const separator = fragment.indexOf('?');
      let context = '';
      if (separator >= 0) {
        context = fragment.slice(separator + 1);
      }
      else if (
        !fragment.startsWith('solid-person/') &&
        fragment.includes('=')
      ) {
        context = fragment;
      }
      if (!id) {
        return '#' + context;
      }
      const route =
        '#solid-person/' +
        encodeURIComponent(book) +
        '/' +
        encodeURIComponent(id);
      return context ? route + '?' + context : route;
    },
    async solidPeopleRoute() {
      if (
        !this.runtime.store ||
        this.runtime.host.task ||
        this.runtime.recipientRequest
      ) {
        return;
      }
      const url = location.href;
      const route = location.hash.slice(1).split('?')[0];
      const list = this.container.querySelector('.swb-people-list');
      const pane = this.container.querySelector('.swb-contact-details');
      if (!route.startsWith('solid-person/')) {
        const saved = history.state?.solidPeopleList;
        if (saved?.key === this.actions.solidPeopleFilterKey()) {
          this.actions.solidPeopleSetSearchOpen(false, Boolean(saved.search));
          this.actions.setSearch(saved.search);
          await this.binding.whenIdle();
          if (url !== location.href) {
            return;
          }
          this.container.closest('.solid-people-page-scroll').scrollTop =
            saved.scroll;
          const link = [...list.querySelectorAll('.swb-contact-select')].find(
            (row) => row.dataset.personId === saved.person
          );
          link?.focus({ preventScroll: true });
        }
        list.scrollIntoView({ block: 'nearest', inline: 'start' });
        return;
      }
      if (this.runtime.solidPeopleFromList === url) {
        history.replaceState(
          { ...history.state, solidPeopleFromList: true },
          ''
        );
      }
      this.runtime.solidPeopleFromList = null;
      await this.runtime.host.run(async () => {
        const [, book, record] = route.split('/');
        const id = decodeURIComponent(record || '');
        const origin = decodeURIComponent(book);
        let sources = this.runtime.solidPeopleSources.get(id) || [];
        if (!sources.some((entry) => (entry.book?.url || '') === origin)) {
          const session = this.runtime.host.session;
          const ownStorage =
            origin &&
            session &&
            !session.disconnected &&
            navigator.onLine &&
            session.storage?.some((root) => origin.startsWith(root));
          if (ownStorage) {
            try {
              const owner = this.runtime.collectionOwner || session.webId;
              const opened = new this.api.LinkedAddressBook(owner, origin);
              await opened.open(session);
              await opened.loadCachedCards();
              if (
                location.href !== url ||
                session !== this.runtime.host.session
              ) {
                return;
              }
              if (opened.url !== this.runtime.linkedBook?.url) {
                this.runtime.solidPeopleExtraBooks.set(opened.url, opened);
                this.runtime.solidPeopleHiddenBooks?.delete(opened.url);
                this.actions.solidPeopleRememberBooks?.();
              }
              this.actions.refreshPeople();
              sources = this.runtime.solidPeopleSources.get(id) || [];
            }
            catch {}
          }
        }
        if (!sources.some((entry) => (entry.book?.url || '') === origin)) {
          if (!this.runtime.profile.saving) {
            await this.actions.selectContact(null);
          }
          const session = this.runtime.host.session;
          const externalUrl =
            origin &&
            /^https?:\/\//i.test(origin) &&
            session &&
            !session.disconnected;
          if (externalUrl) {
            this.runtime.host.notify(
              'Open the address book containing this contact to view it.',
              {
                action: {
                  label: 'Open address book',
                  run: () =>
                    this.runtime.host.run(async () => {
                      const owner =
                        this.runtime.collectionOwner || session.webId;
                      const opened = new this.api.LinkedAddressBook(
                        owner,
                        origin
                      );
                      await opened.open(session);
                      await opened.loadCachedCards();
                      if (opened.url !== this.runtime.linkedBook?.url) {
                        this.runtime.solidPeopleExtraBooks.set(
                          opened.url,
                          opened
                        );
                        this.runtime.solidPeopleHiddenBooks?.delete(opened.url);
                        this.actions.solidPeopleRememberBooks?.();
                      }
                      this.actions.refreshPeople();
                      await this.actions.solidPeopleRoute();
                    })
                }
              }
            );
          }
          else {
            this.runtime.host.message(
              'Open the address book containing this contact to view it.'
            );
          }
          list.scrollIntoView({ block: 'nearest', inline: 'start' });
          return;
        }
        if (
          this.runtime.selected !== id ||
          this.runtime.profile.subject?.id !== id
        ) {
          if (this.runtime.profile.saving) {
            this.runtime.host.message(
              'Finish the open edit before changing contact.'
            );
            history.replaceState(
              history.state,
              '',
              this.actions.solidPeopleHref(this.runtime.selected)
            );
            return;
          }
          await this.actions.selectContact(id);
        }
        if (location.href !== url || this.runtime.selected !== id) {
          return;
        }
        this.data.solidPeopleTarget = { id: decodeURIComponent(route) };
        await this.binding.whenIdle();
        if (location.href === url) {
          pane.scrollIntoView({ block: 'nearest', inline: 'start' });
          pane.focus({ preventScroll: true });
          if (
            this.runtime.solidPeopleEditing &&
            !this.runtime.profile.saving &&
            this.runtime.profile.options.editable &&
            !this.runtime.widget.draft()
          ) {
            this.commands.call('editProfile');
          }
        }
      });
    }
  },
  commands: {
    solidPeopleBack(button) {
      if (history.state?.solidPeopleFromList) {
        history.back();
      }
      else if (location.hash.startsWith('#solid-person/')) {
        location.replace(this.actions.solidPeopleHref(null));
      }
      else {
        this.commands.call('solidShowList', button);
      }
    }
  }
};

var template$2 = "<div style=\"display: contents\">\n  <dialog\n    class=\"ds-dialog solid-dialog solid-form-dialog swb-new-group\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"swb-new-group-title\"\n  >\n    <form class=\"swb-dialog-form\" data-simply-command=\"swb_createGroup\">\n      <header class=\"solid-dialog-header solid-panel-header\">\n        <h2 class=\"swb-dialog-title solid-panel-title\" id=\"swb-new-group-title\">New group</h2>\n      </header>\n      <div class=\"solid-dialog-content solid-panel-content\">\n        <label class=\"solid-label\"\n          >Group name\n          <input class=\"solid-control\" name=\"name\" required autofocus\n        /></label>\n        <p\n          role=\"status\"\n          data-simply-field=\"swb_groupError\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n      </div>\n      <footer class=\"solid-dialog-footer solid-panel-footer\">\n        <button class=\"solid-button solid-button-primary ds-button ds-button-primary\">\n          Create group\n        </button>\n        <button\n          class=\"solid-button ds-button\"\n          type=\"button\"\n          data-simply-command=\"solidCloseDialog\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </form>\n  </dialog>\n  <dialog\n    class=\"ds-dialog solid-dialog solid-form-dialog swb-memberships\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"swb-memberships-title\"\n  >\n    <form class=\"swb-dialog-form\" data-simply-command=\"swb_reviewMemberships\">\n      <header class=\"solid-dialog-header solid-panel-header\">\n        <h2 class=\"swb-dialog-title solid-panel-title\" id=\"swb-memberships-title\">\n          Contact groups\n        </h2>\n      </header>\n      <div class=\"solid-dialog-content solid-panel-content\">\n        <ul class=\"solid-checklist\" data-simply-list=\"swb_memberships\">\n          <template\n            ><li>\n              <label class=\"solid-check-row\"\n                ><input\n                  name=\"member\"\n                  type=\"checkbox\"\n                  class=\"solid-choice-input\"\n                  data-simply-field=\"included\" />\n                <span\n                  data-simply-field=\"name\"\n                  data-simply-transform=\"escape_html\"\n                ></span\n              ></label>\n              <div\n                data-simply-field=\"id\"\n                data-simply-transform=\"escape_html\"\n              ></div></li\n          ></template>\n        </ul>\n        <p\n          role=\"status\"\n          data-simply-field=\"swb_groupError\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n      </div>\n      <footer class=\"solid-dialog-footer solid-panel-footer\">\n        <button class=\"solid-button solid-button-primary ds-button ds-button-primary\">\n          Review changes\n        </button>\n        <button\n          class=\"solid-button ds-button\"\n          type=\"button\"\n          data-simply-command=\"solidCloseDialog\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </form>\n  </dialog>\n</div>\n";

const swbBookGroups = {
  templates: { 'swb-book-groups': template$2 },
  commands: {
    swb_newGroup() {
      const dialog = this.container.querySelector('.swb-new-group');
      this.runtime.groupKey = crypto.randomUUID();
      this.data.swb_groupError = '';
      dialog.querySelector('form').reset();
      return this.actions.solidOpenDialog(dialog);
    },
    async swb_createGroup(form) {
      const book = this.runtime.linkedBook;
      const dialog = form.closest('dialog');
      try {
        await this.api.createBookGroup(
          book,
          form.elements.name.value.trim(),
          this.runtime.groupKey,
          this.runtime.host.requireSession()
        );
        if (book === this.runtime.linkedBook) {
          this.runtime.host.notify('Group created.');
          await this.actions.solidCloseDialog(dialog);
        }
      }
      catch (error) {
        this.data.swb_groupError = error.message;
      }
    },
    swb_editMemberships() {
      return this.runtime.host.run(async () => {
        const book = this.runtime.linkedBook;
        const id = this.runtime.selected;
        const sources = this.runtime.solidPeopleSources.get(id) || [];
        if (!book || !sources.some((entry) => entry.book === book)) {
          return;
        }
        const session = this.runtime.host.requireSession();
        const plan = await this.api.prepareBookChange(book, id, {}, session, {
          listGroups: true
        });
        if (
          book !== this.runtime.linkedBook ||
          id !== this.runtime.selected ||
          session !== this.runtime.host.session
        ) {
          return;
        }
        this.runtime.membershipEdit = {
          id,
          book,
          original: plan.choices,
          session
        };
        this.data.swb_memberships = plan.choices.map((item) => ({ ...item }));
        this.data.swb_groupError = plan.choices.length
          ? ''
          : 'This book has no groups. Use New group to create one.';
        this.actions.solidOpenDialog(
          this.container.querySelector('.swb-memberships')
        );
      });
    },
    async swb_reviewMemberships(form) {
      const { book, id, session, original } = this.runtime.membershipEdit;
      const current = () =>
        book === this.runtime.linkedBook &&
        id === this.runtime.selected &&
        session === this.runtime.host.session;
      if (!current()) {
        return;
      }
      try {
        const memberships = new Map();
        Array.from(form.elements)
          .filter((input) => input.name === 'member')
          .forEach((input, i) => {
            if (input.checked !== original[i].included) {
              memberships.set(original[i].id, input.checked);
            }
          });
        const plan = await this.api.prepareBookChange(book, id, {}, session, {
          memberships
        });
        if (!current()) {
          return;
        }
        if (plan.groups.length) {
          this.data.swb_affectedGroups = plan.groups;
          const dialog = this.container.querySelector('.swb-group-review');
          dialog.returnValue = '';
          const closed = new Promise((resolve) =>
            dialog.addEventListener('close', resolve, { once: true })
          );
          this.actions.solidOpenDialog(dialog);
          await closed;
          if (!current() || dialog.returnValue !== 'apply') {
            return;
          }
          const unsafeWrites = this.api.unsafeDocuments(plan).length > 0;
          if (
            unsafeWrites &&
            !(await this.actions.solidPeopleAllowUnsafeWrites())
          ) {
            return;
          }
          await this.api.confirmBookChange(book, plan, session, {
            unsafeWrites
          });
          await this.actions.selectContact(id);
          this.runtime.host.notify('Group memberships updated.');
        }
        await this.actions.solidCloseDialog(form.closest('dialog'));
      }
      catch (error) {
        this.data.swb_groupError = error.message;
      }
    }
  }
};

var template$1 = "<dialog\n  class=\"ds-dialog solid-dialog solid-form-dialog swb-phone-import\"\n  aria-labelledby=\"swb-phone-import-title\"\n  data-simply-behavior=\"solidDialog\"\n>\n  <form class=\"swb-dialog-form\" data-simply-command=\"swb_saveImport\">\n    <header class=\"solid-dialog-header solid-panel-header\">\n      <h2 class=\"swb-dialog-title solid-panel-title\" id=\"swb-phone-import-title\">\n        Import phone contacts\n      </h2>\n      <button\n        type=\"button\"\n        class=\"ds-button solid-marker-button solid-dialog-close solid-close\"\n        data-simply-command=\"solidCloseDialog\"\n        aria-label=\"Close import\"\n      >\n        ×\n      </button>\n    </header>\n    <div class=\"solid-dialog-content solid-panel-content\">\n      <label class=\"solid-label\"\n        >Address book\n        <select\n          name=\"destination\"\n          class=\"solid-control\"\n          data-simply-command=\"swb_importDestination\"\n        >\n          <option value=\"device\">Default address book on this device</option>\n          <option\n            value=\"linked\"\n            data-simply-field=\"swb_importLinkedOption\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"disabled\"\n          >\n            Open SolidOS address book\n          </option>\n        </select>\n      </label>\n      <p\n        data-simply-field=\"swb_importLinkedLabel\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <label class=\"solid-label\"\n        >Exported contacts file (.vcf)\n        <input\n          autofocus\n          name=\"vcard\"\n          type=\"file\"\n          accept=\".vcf,.vcard,text/vcard,text/x-vcard\"\n          class=\"solid-control\"\n          data-simply-command=\"swb_previewImport\"\n        />\n      </label>\n      <p\n        role=\"status\"\n        data-simply-field=\"swb_importStatus\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <ul class=\"solid-checklist\" data-simply-list=\"swb_importRows\">\n        <template\n          ><li>\n            <label class=\"solid-check-row\"\n              ><input\n                class=\"solid-choice-input\"\n                name=\"include\"\n                type=\"checkbox\"\n                data-simply-field=\"selected\" />\n              <strong\n                data-simply-field=\"label\"\n                data-simply-transform=\"escape_html\"\n              ></strong\n            ></label>\n            <div\n              data-simply-field=\"info\"\n              data-simply-transform=\"escape_html\"\n            ></div>\n            <p\n              data-simply-field=\"warning\"\n              data-simply-transform=\"escape_html\"\n            ></p></li\n        ></template>\n      </ul>\n    </div>\n    <footer class=\"solid-dialog-footer solid-panel-footer\">\n      <button\n        class=\"solid-button solid-button-primary ds-button ds-button-primary\"\n        data-simply-field=\"swb_importBusy\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        Import selected\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button\"\n        data-simply-command=\"solidCloseDialog\"\n      >\n        Cancel\n      </button>\n    </footer>\n  </form>\n</dialog>\n";

const swbPhoneImport = {
  templates: { 'swb-phone-import': template$1 },
  commands: {
    swb_openImport() {
      if (this.runtime.widget.draft()) {
        this.runtime.host.message(
          'Finish editing the contact before importing.'
        );
        return;
      }
      const dialog = this.container.querySelector('.swb-phone-import');
      dialog.querySelector('form').reset();
      this.data.swb_importStatus = '';
      this.data.swb_importRows = [];
      this.runtime.importCards = [];
      this.runtime.importAttempt = (this.runtime.importAttempt || 0) + 1;
      this.runtime.importKey = this.runtime.collectionKey;
      this.runtime.importBook = this.runtime.linkedBook;
      const destination = dialog.querySelector('[name="destination"]');
      destination.value = this.runtime.importBook ? 'linked' : 'device';
      this.data.swb_importLinkedOption = {
        disabled: this.runtime.importBook ? null : ''
      };
      this.data.swb_importLinkedLabel =
        this.runtime.importBook?.url ||
        'Open a SolidOS book in People to import there';
      return this.actions.solidOpenDialog(dialog);
    },
    async swb_previewImport(input) {
      const file = input.files[0];
      const attempt = ++this.runtime.importAttempt;
      this.runtime.importCards = [];
      this.data.swb_importRows = [];
      this.data.swb_importStatus = '';
      if (!file) {
        return;
      }
      try {
        const cards = await this.api.parsePhoneContacts(await file.text());
        if (
          this.runtime.importAttempt === attempt &&
          input.closest('dialog').open &&
          this.runtime.importKey === this.runtime.collectionKey
        ) {
          this.runtime.importCards = cards;
          this.actions.swb_importPreview(input.form);
        }
      }
      catch (error) {
        if (this.runtime.importAttempt === attempt) {
          this.data.swb_importStatus = error.message;
        }
      }
    },
    swb_importDestination(select) {
      this.actions.swb_importPreview(select.form);
    },
    async swb_saveImport(form) {
      if (
        this.runtime.importing ||
        this.runtime.importKey !== this.runtime.collectionKey
      ) {
        return;
      }
      const chosen = Array.from(
        form.querySelectorAll('[name="include"]'),
        (checkbox) => checkbox.checked
      );
      const rows = this.runtime.importCards.filter((_row, i) => chosen[i]);
      if (!rows.length) {
        this.data.swb_importStatus = 'Select at least one contact.';
        return;
      }
      const linked = form.elements.destination.value === 'linked';
      const book = this.runtime.importBook;
      const store = this.runtime.store;
      const key = this.runtime.importKey;
      const dialog = form.closest('dialog');
      let saved = 0,
        existing = 0;
      this.runtime.importing = true;
      this.data.swb_importBusy = { disabled: '' };
      try {
        for (const row of rows) {
          if (
            this.runtime.collectionKey !== key ||
            !dialog.open ||
            (linked && book !== this.runtime.linkedBook)
          ) {
            throw new Error('people: The import destination changed.');
          }
          const result = linked
            ? await this.api.importLinkedCard(
                book,
                row,
                this.runtime.host.requireSession()
              )
            : await this.api.importDeviceCard(store, row);
          if (result.added) {
            saved++;
          }
          else {
            existing++;
          }
        }
        if (linked) {
          await book.open(this.runtime.host.session);
        }
        if (this.runtime.collectionKey === key) {
          this.actions.refreshPeople();
          await this.actions.solidCloseDialog(dialog);
          this.runtime.host.notify(
            saved +
              (saved === 1 ? ' contact imported.' : ' contacts imported.') +
              (existing ? ' Already in this book: ' + existing + '.' : '')
          );
        }
      }
      catch (error) {
        this.data.swb_importStatus = saved + ' completed. ' + error.message;
        this.actions.refreshPeople();
      }
      finally {
        this.runtime.importing = false;
        this.data.swb_importBusy = { disabled: null };
      }
    }
  },
  actions: {
    swb_importPreview(form) {
      const linked = form.elements.destination.value === 'linked';
      const book = this.runtime.importBook;
      const contacts =
        linked && book
          ? [...book.members.values()].map(
              (person) => book.cards.get(person.id) || person
            )
          : this.runtime.store.collection.list();
      const names = new Set(),
        emails = new Set(),
        keys = new Set();
      const normalize = (text) => text.trim().toLowerCase();
      for (const contact of contacts) {
        const profile = this.api.readProfile(contact);
        names.add(normalize(profile.name));
        profile.email
          .split('\n')
          .filter(Boolean)
          .forEach((email) => emails.add(normalize(email)));
      }
      this.data.swb_importRows = this.runtime.importCards.map((row) => {
        const duplicate =
          keys.has(row.key) ||
          names.has(normalize(row.label)) ||
          row.emails.some((email) => emails.has(email));
        keys.add(row.key);
        names.add(normalize(row.label));
        row.emails.forEach((email) => emails.add(email));
        return {
          label: row.label,
          info: row.summary,
          selected: !duplicate,
          warning: [
            duplicate && 'Possible duplicate',
            row.skipped && 'Skipped fields or labels: ' + row.skipped
          ]
            .filter(Boolean)
            .join('. ')
        };
      });
      this.data.swb_importStatus = this.runtime.importCards.length
        ? 'Review the selected contacts before importing.'
        : '';
    }
  }
};

var template = "<div style=\"display:contents\"><section\n  class=\"swb-recipient-picker\"\n  aria-labelledby=\"swb-recipient-heading\"\n  hidden\n  data-simply-field=\"swb_recipientPicker\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <div class=\"solid-people-picker-scroll\">\n    <header class=\"solid-app-header\">\n      <p class=\"solid-context\">People</p>\n      <h2\n        class=\"solid-title\"\n        id=\"swb-recipient-heading\"\n        data-simply-field=\"swb_recipientHeading\"\n        data-simply-transform=\"escape_html\"\n      >\n        Select a recipient\n      </h2>\n    </header>\n    <p>\n      Requested by\n      <span\n        class=\"swb-recipient-identity\"\n        data-simply-field=\"swb_recipientRequester\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </p>\n    <p>\n      Visible address books:\n      <span\n        class=\"swb-recipient-identity\"\n        data-simply-field=\"swb_recipientSource\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </p>\n    <p\n      data-simply-field=\"swb_recipientDisclosure\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <div\n      class=\"solid-semantic-zoom solid-zoom-page solid-zoom-ready\"\n      id=\"solid-people-picker-results\" data-simply-behavior=\"swb_peopleZoom\"\n      data-simply-field=\"swb_zoomVisibility\" data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <div class=\"solid-zoom-bar\">\n  <button type=\"button\" class=\"solid-zoom-open\"\n    data-simply-command=\"solidPeopleIndex\"\n    data-simply-field=\"swb_zoomToggle\" data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-expanded aria-label\">\n    <span data-simply-field=\"swb_zoomLetter\" data-simply-transform=\"escape_html\"></span>\n  </button>\n  <button type=\"button\" class=\"solid-zoom-back\" disabled\n    data-simply-command=\"swb_zoomBack\"\n    data-simply-field=\"swb_zoomReturn\" data-simply-transform=\"attributes\"\n    data-simply-attributes=\"disabled aria-label\">Back</button>\n  <nav class=\"solid-zoom-panel\" aria-label=\"Choose a letter\" hidden\n    data-simply-field=\"swb_zoomPanel\" data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\">\n    <p class=\"solid-zoom-heading\">Choose a letter</p>\n    <div class=\"solid-zoom-grid\" data-simply-list=\"solidPeopleIndexTiles\">\n      <template>\n        <button type=\"button\" class=\"solid-zoom-choice\"\n          data-simply-command=\"swb_zoomJump\" data-simply-value=\":value.letter\"\n          data-simply-field=\"tile\" data-simply-transform=\"attributes\"\n          data-simply-attributes=\"aria-label aria-current disabled\">\n          <span data-simply-field=\"letter\" data-simply-transform=\"escape_html\"></span>\n        </button>\n      </template>\n    </div>\n  </nav>\n</div>\n\n      <div class=\"solid-zoom-list\" role=\"region\" aria-label=\"Recipients by initial\"\n        tabindex=\"0\" data-simply-list=\"swb_letterGroups\">\n        <template\n          ><section data-solid-group data-simply-field=\"group\"\n            data-simply-transform=\"attributes\" data-simply-attributes=\"data-zoom-key\">\n            <h3 data-simply-field=\"letter\" data-simply-transform=\"escape_html\"></h3>\n            <ul class=\"swb-person-list solid-list\" data-simply-list=\"people\">\n              <template\n                ><li class=\"swb-list-item\">\n                  <button\n                    type=\"button\"\n                    class=\"swb-list-action solid-list-row solid-list-state solid-people-picker-row solid-row\"\n                    data-simply-command=\"swb_chooseRecipient\"\n                    data-simply-field=\"recipientSelection\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"aria-pressed\"\n                    data-simply-value=\":value.id\"\n                  >\n                    <span\n                      class=\"solid-people-initials solid-row-picture\"\n                      aria-hidden=\"true\"\n                      data-simply-field=\"pictureClass\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"class\"\n                    >\n                      <span\n                        data-simply-field=\"initials\"\n                        data-simply-transform=\"escape_html\"\n                      ></span>\n                      <img\n                        alt=\"\"\n                        hidden\n                        data-simply-field=\"portrait\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"src hidden\"\n                      />\n                    </span>\n                    <span\n                      data-simply-field=\"label\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                    <span\n                      class=\"swb-recipient-identity solid-row-note\"\n                      data-simply-field=\"note\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                  </button></li\n              ></template>\n            </ul></section\n        ></template>\n      </div>\n    </div>\n    <p data-simply-field=\"empty\" data-simply-transform=\"escape_html\"></p>\n    <p\n      role=\"status\"\n      data-simply-field=\"swb_recipientStatus\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"swb-recipient-identity solid-people-review-title\"\n      tabindex=\"-1\"\n      aria-live=\"polite\"\n      data-simply-field=\"swb_recipientSelected\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <ul\n      class=\"swb-person-list solid-list\"\n      data-simply-list=\"swb_recipientWebIds\"\n    >\n      <template\n        ><li>\n          <button\n            type=\"button\"\n            class=\"solid-button ds-button\"\n            data-simply-command=\"swb_useWebId\"\n            data-simply-value=\":value.webId\"\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></button></li\n      ></template>\n    </ul>\n    <dl\n      class=\"solid-properties\"\n      aria-label=\"Contact information to send\"\n      data-simply-list=\"solidPeopleRecipientReview\"\n    >\n      <template\n        ><div class=\"solid-property\">\n          <dt>\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <small\n              data-simply-field=\"subject\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </dt>\n          <dd\n            data-simply-field=\"value\"\n            data-simply-transform=\"escape_html\"\n          ></dd></div\n      ></template>\n    </dl>\n    <details\n      data-simply-field=\"swb_recipientCard\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <summary>Exact RDF representation</summary>\n      <pre\n        class=\"swb-recipient-data\"\n        data-simply-field=\"swb_recipientDescription\"\n        data-simply-transform=\"escape_html\"\n      ></pre>\n    </details>\n  </div>\n  <div\n    class=\"solid-search-bar\"\n    hidden\n    data-simply-field=\"solidPeoplePickerSearch\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <label\n      id=\"solid-people-picker-search\"\n      class=\"solid-search\"\n      hidden\n      data-simply-field=\"solidPeoplePickerSearch\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span class=\"swb-visually-hidden\">Search contacts</span>\n      <svg\n  class=\"ds-icon ds-icon-feather solid-list-search-icon solid-search-icon\"\n  aria-hidden=\"true\"\n>\n  <use href=\"../assets/feather-icons.svg#search\"></use>\n</svg>\n\n      <input\n        class=\"solid-control solid-search-input\"\n        type=\"search\"\n        aria-controls=\"solid-people-picker-results\"\n        placeholder=\"Search people\"\n        data-simply-behavior=\"solidPeopleSearchKeys\"\n        data-simply-field=\"peopleModel.state.options.recipientSearch\"\n        data-simply-command=\"swb_searchRecipients\"\n        data-simply-immediate=\"true\"\n      />\n    </label>\n    <p\n      role=\"status\"\n      class=\"solid-status\"\n      data-simply-field=\"solidPeopleResultCount\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </div>\n  <div\n    class=\"solid-people-actions solid-command-bar solid-app-bar\"\n    role=\"group\"\n    aria-label=\"Recipient actions\"\n  >\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"solidPeopleIndex\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#grid\"></use></svg\n      >index\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"swb_openBookDialog\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#filter\"></use></svg\n      >filter\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-tool solid-people-command solid-command\"\n      aria-controls=\"solid-people-picker-search\"\n      aria-expanded=\"false\"\n      data-simply-field=\"solidPeoplePickerSearch\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"aria-expanded\"\n      data-simply-command=\"solidPeopleToggleSearch\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#search\"></use>\n      </svg>\n      search\n    </button>\n    <span\n      data-simply-field=\"swb_recipientCard\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button ds-button-primary solid-button-primary swb-recipient-control\"\n        disabled\n        data-simply-command=\"swb_useRecipient\"\n        data-simply-field=\"swb_recipientUse\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        Use this contact\n      </button>\n    </span>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"swb_cancelRecipient\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n      Cancel\n    </button>\n  </div>\n</section>\n</div>";

var styles$2 = "@layer component {\n  .swb-recipient-picker {\n    padding: var(--swb-recipient-space, 1rem);\n    min-inline-size: 0;\n  }\n  .swb-recipient-control {\n    max-inline-size: 100%;\n    white-space: normal;\n    overflow-wrap: anywhere;\n  }\n  .swb-recipient-data {\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n  }\n  .swb-recipient-identity {\n    display: block;\n    overflow-wrap: anywhere;\n  }\n}\n\n@layer page {\n  .solid-people-page-scroll:has(.swb-recipient-picker:not([hidden])) {\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n  }\n  .swb-recipient-picker {\n    display: flex;\n    flex-direction: column;\n    flex: 1;\n    min-block-size: 0;\n    padding: 0;\n  }\n  .swb-recipient-picker > :not(.solid-people-picker-scroll) {\n    flex: none;\n  }\n  .solid-people-picker-scroll {\n    flex: 1;\n    min-block-size: 0;\n    overflow: auto;\n    padding: var(--solid-inset);\n  }\n}\n";

const swbRecipientPicker = {
  templates: { 'swb-people-recipient-picker': template },
  styles: { 'swb-people-recipient-picker': styles$2 },
  commands: {
    swb_searchRecipients(input) {
      this.data.peopleModel.state.options.recipientSearch = input.value;
    },
    swb_chooseRecipient(_button, id) {
      return this.runtime.host.run(() => this.actions.swb_prepareRecipient(id));
    },
    swb_useRecipient() {
      return this.runtime.host.run(() => this.actions.swb_returnRecipient());
    },
    swb_useWebId(_button, webId) {
      return this.runtime.host.run(() =>
        this.actions.swb_returnRecipient(webId)
      );
    },
    swb_cancelRecipient() {
      return this.runtime.host.run(() =>
        this.actions.swb_finishRecipient({
          error: {
            code: 'cancelled',
            message: 'Recipient selection cancelled.'
          }
        })
      );
    }
  },
  actions: {
    async solidPeopleFocusReview() {
      await this.binding?.whenIdle();
      const heading = this.container?.querySelector(
        '.solid-people-review-title'
      );
      heading?.focus();
    },
    async solidPeopleRecipient(id, registered) {
      let entries, missing;
      if (registered) {
        entries = [{ node: registered, document: id, label: 'Linked contact' }];
        missing = [];
      }
      else {
        ({ entries, missing } = await this.actions.solidPeopleReadCards(id));
      }
      const node = entries[0].node;
      const sources = entries.map((entry) => entry.label);
      if (this.runtime.recipientRequest?.input.mode === 'webid') {
        const identities = new Set(
          entries.flatMap((entry) => this.api.contactWebIds(entry.node))
        );
        const pendingIds = new Set(
          entries.flatMap(
            (entry) => entry.book?.pendingCards.get(entry.node.id)?.webIds || []
          )
        );
        return {
          node,
          identities: [...identities],
          pendingIds,
          missing,
          sources
        };
      }
      const multiple =
        !registered && this.runtime.solidPeopleSources.get(id)?.length > 1;
      const contact = multiple
        ? await this.api.mergedPerson(id, entries)
        : {
            node,
            result: await this.api.describeRecipient(node, entries[0].document)
          };
      return { ...contact, missing, sources };
    },
    async swb_prepareRecipient(id, registered) {
      const request = this.runtime.recipientRequest;
      if (!request) {
        return;
      }
      this.data.swb_recipientUse = { disabled: '' };
      this.runtime.recipientId = null;
      this.runtime.preparedRecipient = null;
      this.data.swb_recipientSelected = '';
      this.data.swb_recipientDescription = '';
      this.data.solidPeopleRecipientReview = [];
      this.data.swb_recipientWebIds = [];
      this.runtime.solidRegisteredRecipient = registered;
      const preparation = (this.runtime.recipientPreparation || 0) + 1;
      this.runtime.recipientPreparation = preparation;
      const { node, result, missing, sources, identities, pendingIds } =
        await this.actions.solidPeopleRecipient(id, registered);
      if (
        this.runtime.recipientRequest !== request ||
        this.runtime.recipientPreparation !== preparation ||
        !this.api.isPerson(node)
      ) {
        return;
      }
      this.runtime.recipientId = id;
      for (const row of this.data.peopleModel?.state.data || []) {
        row.recipientSelection = { 'aria-pressed': String(row.id === id) };
      }
      this.data.swb_recipientSelected = this.api.profileLabel(node);
      const partial = missing.length
        ? ' Partial card. Unavailable offline: ' + missing.join(', ') + '.'
        : '';
      if (request.input.mode === 'webid') {
        this.data.swb_recipientWebIds = identities.map((webId) => ({
          webId,
          pending: pendingIds.has(webId),
          label: pendingIds.has(webId)
            ? webId + ' · Pending group review'
            : webId
        }));
        this.data.swb_recipientStatus =
          (identities.length
            ? 'Choose the WebID to send.'
            : 'This contact has no saved WebID.') + partial;
        await this.actions.solidPeopleFocusReview?.();
        return;
      }
      this.runtime.preparedRecipient = result;
      this.runtime.solidPeopleReviewedSources = JSON.stringify([
        sources,
        missing
      ]);
      this.data.swb_recipientDescription = result.description.turtle;
      this.data.solidPeopleRecipientReview =
        this.api.recipientReview?.(result) || [];
      this.data.swb_recipientStatus =
        'Includes ' + sources.join(', ') + '.' + partial;
      this.data.swb_recipientUse = { disabled: null };
      await this.actions.solidPeopleFocusReview?.();
    },
    swb_renderRecipientPicker() {
      const pending = this.runtime.recipientRequest;
      const webIdOnly = pending?.input.mode === 'webid';
      this.data.swb_recipientHeading = webIdOnly
        ? 'Choose a WebID'
        : 'Select a recipient';
      this.data.swb_recipientDisclosure = webIdOnly
        ? 'Only the WebID you choose will be sent.'
        : 'Review the selected contact card before sending it.';
      this.data.swb_recipientCard = { hidden: webIdOnly ? '' : null };
      this.data.swb_recipientWebIds = [];
      this.data.swb_recipientPicker = {
        hidden: pending || this.runtime.host.task ? null : ''
      };
      this.data.swb_contactEditor = {
        hidden: pending || this.runtime.host.task ? '' : null
      };
      this.data.swb_recipientUse = { disabled: '' };
      this.data.swb_recipientSelected = '';
      this.data.swb_recipientDescription = '';
      this.data.solidPeopleRecipientReview = [];
      this.runtime.preparedRecipient = null;
      this.runtime.recipientId = null;
    },
    swb_receiveRecipient(event) {
      let error;
      if (this.runtime.recipientRequest || this.runtime.returningRecipient) {
        error = { code: 'busy', message: 'People is selecting a recipient.' };
      }
      else if (
        event.capability !== this.api.selectRecipientCapability ||
        !event.input ||
        typeof event.input !== 'object' ||
        Array.isArray(event.input) ||
        Object.keys(event.input).some(
          (key) => !['@context', 'mode'].includes(key)
        ) ||
        ![undefined, 'webid', 'card'].includes(event.input.mode)
      ) {
        error = { code: 'invalid', message: 'Unsupported recipient request.' };
      }
      if (error) {
        return this.runtime.host.managed.respond(event.id, { error });
      }
      this.runtime.recipientOwner = this.runtime.host.selectedWebId || '';
      this.runtime.recipientBook = this.runtime.collectionKey;
      this.runtime.recipientRequest = event;
      const options = this.data.peopleModel.state.options;
      this.data.solidPeoplePickerSearch = {
        hidden: '',
        'aria-expanded': 'false'
      };
      options.recipientSearch = '';
      options.pickingRecipient = true;
      this.actions.swb_renderRecipientPicker();
      this.data.swb_recipientSource =
        this.data.swb_bookName || this.runtime.contactsResource;
      this.data.swb_recipientRequester = event.requester?.origin || '';
      this.data.swb_recipientStatus =
        'Showing contacts saved on this device. Uncached contacts are unavailable here.';
      this.runtime.host.managed.presentationReady();
    },
    swb_cancelRecipientRequest(event) {
      if (this.runtime.recipientRequest?.id !== event.id) {
        return;
      }
      this.runtime.recipientRequest = null;
      this.data.peopleModel.state.options.pickingRecipient = false;
      this.actions.swb_renderRecipientPicker();
    },
    async swb_returnRecipient(webId) {
      const request = this.runtime.recipientRequest;
      const id = this.runtime.recipientId;
      const preparation = this.runtime.recipientPreparation;
      if (!request || !id) {
        throw new Error('people: Choose a recipient from the visible books.');
      }
      if (
        this.runtime.recipientOwner !==
          (this.runtime.host.selectedWebId || '') ||
        this.runtime.recipientBook !== this.runtime.collectionKey
      ) {
        await this.actions.swb_finishRecipient({
          error: {
            code: 'cancelled',
            message: 'The account or address book changed.'
          }
        });
        return;
      }
      const { identities, pendingIds, result, sources, missing } =
        await this.actions.solidPeopleRecipient(
          id,
          this.runtime.solidRegisteredRecipient
        );
      if (
        this.runtime.recipientRequest !== request ||
        preparation !== this.runtime.recipientPreparation ||
        this.runtime.recipientBook !== this.runtime.collectionKey ||
        this.runtime.recipientOwner !== (this.runtime.host.selectedWebId || '')
      ) {
        return;
      }
      if (request.input.mode === 'webid') {
        if (
          !identities.includes(webId) ||
          !this.data.swb_recipientWebIds.some(
            (entry) =>
              entry.webId === webId && entry.pending === pendingIds.has(webId)
          )
        ) {
          throw new Error('people: Select a current WebID for this contact.');
        }
        return this.actions.swb_finishRecipient({ result: { '@id': webId } });
      }
      if (
        JSON.stringify([sources, missing]) !==
          this.runtime.solidPeopleReviewedSources ||
        result.description.turtle !==
          this.runtime.preparedRecipient?.description.turtle
      ) {
        throw new Error(
          'people: Contact details changed. Select it again to review.'
        );
      }
      await this.actions.swb_finishRecipient({ result });
    },
    async swb_finishRecipient(response) {
      const pending = this.runtime.recipientRequest;
      if (!pending || this.runtime.returningRecipient) {
        return;
      }
      this.runtime.returningRecipient = true;
      try {
        await this.runtime.host.managed.respond(pending.id, response);
      }
      finally {
        this.runtime.returningRecipient = false;
        this.actions.swb_cancelRecipientRequest(pending);
      }
    }
  }
};

var styles$1 = "/* The upstream sheet owns tile, row, command and field appearance. These\n * rules connect the controls to Workbench's fixed-height panes and model. */\n@layer page {\n  .swb-people .solid-theme {\n    --swb-main-padding: 0;\n  }\n  .swb-people .swb-suite-header:not([data-muze-solid-ui-content-view]) {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr) auto;\n    background: var(--swb-header-background, var(--solid-surface));\n    padding: 1.25rem var(--solid-inset)\n      calc(var(--solid-title-size) * 0.11 + 2px);\n  }\n  .swb-people .solid-app-context {\n    grid-column: 1;\n    padding-inline-end: min(35vw, 12rem);\n  }\n  .swb-people .swb-header-title {\n    grid-column: 1 / -1;\n    padding: 0;\n    text-transform: lowercase;\n  }\n  @media (max-width: 40rem) {\n    .swb-people .swb-suite-header:not([data-muze-solid-ui-content-view]) {\n      padding-block-start: 3.75rem;\n    }\n    .swb-people .solid-app-context {\n      grid-column: 1 / -1;\n      padding-inline-end: 0;\n    }\n  }\n  .swb-people .swb-suite-status {\n    grid-column: 1 / -1;\n  }\n  .swb-people .swb-account-button {\n    block-size: 100%;\n    min-block-size: 100%;\n  }\n  .swb-people .solid-panel-header {\n    padding-inline-end: 0;\n  }\n  .swb-people .solid-panel-header > .solid-close {\n    block-size: auto;\n  }\n  .swb-people .solid-toast {\n    transform: none;\n  }\n  .swb-people .swb-account-button::before {\n    content: none;\n  }\n  /* The shared account template also applies the centered button style. */\n  .swb-people .swb-account-link {\n    justify-content: start;\n  }\n  .solid-people-browser {\n    display: flex;\n    flex-direction: column;\n    min-block-size: 0;\n  }\n  .solid-people-browser > .solid-list-detail {\n    flex: 1;\n    min-block-size: 0;\n  }\n  .swb-people-scroll {\n    flex: 1;\n    padding-block: 0.25rem 1rem;\n  }\n  /* Only a jump to a later group needs space after the last row. */\n  .swb-people-list .solid-zoom-list > section:only-of-type {\n    min-block-size: 0;\n  }\n  .solid-people-picker-scroll {\n    --solid-sticky-top: 0px;\n    container-type: size;\n  }\n  .swb-people-list .solid-zoom-panel {\n    max-block-size: min(23rem, calc(100cqb - var(--solid-sticky-top) - 9rem));\n  }\n  .solid-people-initials::before {\n    display: none;\n  }\n  .solid-people-actions {\n    flex-wrap: wrap;\n  }\n  .solid-people-command {\n    padding-inline: clamp(0.25rem, 1.75vw, 0.875rem);\n  }\n  .swb-people-book-menu:popover-open {\n    display: grid;\n  }\n  .swb-people-book-menu > details {\n    margin: 0;\n    padding: 0.5rem 1rem;\n  }\n  .solid-people-row-note:empty,\n  .swb-empty:empty {\n    display: none;\n  }\n}\n\n@layer page {\n  .solid-people-page {\n    flex: 1;\n    min-block-size: 0;\n  }\n  .solid-people-account-owner,\n  .solid-people-main,\n  .swb-people-layout {\n    display: contents;\n  }\n  .solid-people-page-scroll {\n    --solid-app-header-start: 1.25rem;\n    --solid-app-header-end: calc(var(--solid-title-size) * 0.11 + 2px);\n    --solid-sticky-top: calc(\n      var(--solid-title-size) * 1.05 + var(--solid-app-header-end)\n    );\n  }\n  .swb-people .swb-suite-header {\n    inset-block-start: calc(-1 * (1.25rem + 0.875rem * 1.5));\n  }\n  @media (max-width: 40rem) {\n    .solid-people-page-scroll {\n      --solid-app-header-start: 0rem;\n      --solid-sticky-top: calc(\n        3.75rem + var(--solid-title-size) * 1.05 + var(--solid-app-header-end)\n      );\n    }\n    .swb-people .swb-suite-header {\n      inset-block-start: 0;\n    }\n    .swb-people .swb-suite-header:has(> .solid-app-context:not(:empty)) {\n      inset-block-start: -1.3125rem;\n    }\n  }\n  .solid-people-write-trigger {\n    position: relative;\n    padding-inline-end: 2rem;\n  }\n  .solid-people-write-menu {\n    position-anchor: auto;\n    position-area: none;\n    inset: auto;\n    margin: 0;\n    inline-size: max-content;\n    max-inline-size: min(24rem, calc(100vw - 1rem));\n  }\n  .solid-people-write-choice {\n    text-transform: none;\n    overflow-wrap: anywhere;\n  }\n  .solid-people-text-select {\n    min-block-size: 2.25rem;\n    padding-block: 0.25rem;\n    padding-inline: 0.375rem 2rem;\n    border: 0;\n    background: transparent;\n    color: var(--solid-text);\n    color-scheme: inherit;\n  }\n  .solid-people-text-select:hover {\n    box-shadow: inset 0 -1px var(--solid-divider);\n  }\n  .solid-people-text-select:focus {\n    background: var(--solid-selected);\n    box-shadow: inset 0 -2px var(--solid-accent-text);\n  }\n  .solid-people-property-inputs .contact-edit-line {\n    grid-template-columns: minmax(6rem, 1fr) minmax(0, 2fr) auto;\n  }\n  .swb-people .muze-solid-profile-source {\n    display: none;\n  }\n}\n";

var sourcePeopleList = "<div style=\"display:contents\"><div class=\"swb-people-scroll\" data-simply-behavior=\"solidPeopleLinks\">\n  <div\n    class=\"swb-people-people solid-semantic-zoom solid-zoom-page solid-zoom-ready\"\n    id=\"solid-people-results\" data-simply-behavior=\"swb_peopleZoom\"\n    data-simply-field=\"swb_zoomVisibility\" data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div class=\"solid-zoom-bar\">\n  <button type=\"button\" class=\"solid-zoom-open\"\n    data-simply-command=\"solidPeopleIndex\"\n    data-simply-field=\"swb_zoomToggle\" data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-expanded aria-label\">\n    <span data-simply-field=\"swb_zoomLetter\" data-simply-transform=\"escape_html\"></span>\n  </button>\n  <button type=\"button\" class=\"solid-zoom-back\" disabled\n    data-simply-command=\"swb_zoomBack\"\n    data-simply-field=\"swb_zoomReturn\" data-simply-transform=\"attributes\"\n    data-simply-attributes=\"disabled aria-label\">Back</button>\n  <nav class=\"solid-zoom-panel\" aria-label=\"Choose a letter\" hidden\n    data-simply-field=\"swb_zoomPanel\" data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\">\n    <p class=\"solid-zoom-heading\">Choose a letter</p>\n    <div class=\"solid-zoom-grid\" data-simply-list=\"solidPeopleIndexTiles\">\n      <template>\n        <button type=\"button\" class=\"solid-zoom-choice\"\n          data-simply-command=\"swb_zoomJump\" data-simply-value=\":value.letter\"\n          data-simply-field=\"tile\" data-simply-transform=\"attributes\"\n          data-simply-attributes=\"aria-label aria-current disabled\">\n          <span data-simply-field=\"letter\" data-simply-transform=\"escape_html\"></span>\n        </button>\n      </template>\n    </div>\n  </nav>\n</div>\n\n    <div class=\"solid-zoom-list\" role=\"region\" aria-label=\"People by initial\"\n      tabindex=\"0\" data-simply-list=\"swb_letterGroups\">\n      <template\n        ><section data-solid-group data-simply-field=\"group\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"data-zoom-key\">\n          <h3 data-simply-field=\"letter\" data-simply-transform=\"escape_html\"></h3>\n          <ul class=\"swb-person-list solid-list\" data-simply-list=\"people\">\n            <template\n              ><li class=\"swb-list-item\">\n                <a\n                  class=\"swb-contact-select solid-row\"\n                  data-simply-field=\"selection\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"href aria-current data-person-id\"\n                >\n                  <span\n                    class=\"solid-people-initials solid-row-picture\"\n                    aria-hidden=\"true\"\n                    data-simply-field=\"pictureClass\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"class\"\n                  >\n                    <span\n                      data-simply-field=\"initials\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                    <img\n                      alt=\"\"\n                      hidden\n                      data-simply-field=\"portrait\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"src hidden\"\n                    />\n                  </span>\n                  <span\n                    data-simply-field=\"label\"\n                    data-simply-transform=\"escape_html\"\n                  ></span>\n                  <small class=\"solid-people-row-note solid-row-note\"\n                    ><span\n                      data-simply-field=\"bookColour\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"class\"\n                      ><span\n                        data-simply-field=\"note\"\n                        data-simply-transform=\"escape_html\"\n                      ></span></span\n                  ></small>\n                </a></li\n            ></template>\n          </ul></section\n      ></template>\n    </div>\n  </div>\n  <p\n    class=\"swb-empty solid-empty-title\"\n    data-simply-field=\"empty\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n</div>\n<dialog\n  class=\"solid-form-dialog solid-frame-dialog new-contact-dialog\"\n  aria-labelledby=\"solid-people-new-title\"\n  data-simply-behavior=\"solidDialog\"\n>\n  <form class=\"solid-app solid-app-fit\" data-simply-command=\"add\">\n    <div class=\"solid-app-corner\">\n      <button\n        class=\"solid-corner-button\"\n        type=\"button\"\n        data-simply-command=\"cancelNew\"\n        aria-label=\"Close new contact dialog\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-close-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </div>\n    <div class=\"solid-app-scroll\">\n      <header class=\"solid-app-header\">\n        <p class=\"solid-context\">People</p>\n        <h2 class=\"solid-title\" id=\"solid-people-new-title\">new contact</h2>\n      </header>\n      <div class=\"solid-app-content solid-fields\">\n        <label class=\"solid-label\"\n          >Save in\n          <select\n            class=\"solid-control\"\n            name=\"addressBook\"\n            data-simply-command=\"solidPeopleChooseDefaultWriteBook\"\n            data-simply-field=\"solidPeopleWriteBooks\"\n          ></select>\n        </label>\n        <fieldset class=\"solid-choices\">\n          <legend class=\"solid-legend\">A new</legend>\n          <label class=\"solid-choice\"\n            ><input\n              class=\"solid-choice-input\"\n              type=\"radio\"\n              name=\"kind\"\n              value=\"Individual\"\n              checked\n            />\n            Person</label\n          >\n          <label class=\"solid-choice\"\n            ><input\n              class=\"solid-choice-input\"\n              type=\"radio\"\n              name=\"kind\"\n              value=\"Organization\"\n            />\n            Organisation</label\n          >\n        </fieldset>\n        <label class=\"solid-label\"\n          >Name\n          <input\n            class=\"solid-control\"\n            name=\"name\"\n            autocomplete=\"off\"\n            required\n          />\n        </label>\n      </div>\n    </div>\n    <footer\n      class=\"solid-command-bar solid-app-bar\"\n      aria-label=\"New contact\"\n    >\n      <button class=\"solid-command\" type=\"submit\">\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#check\"></use></svg\n        >save\n      </button>\n      <button\n        class=\"solid-command\"\n        type=\"button\"\n        data-simply-command=\"cancelNew\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#x\"></use></svg\n        >cancel\n      </button>\n    </footer>\n  </form>\n</dialog>\n</div>";

var toolbar = "<div style=\"display:contents\"><div style=\"display: contents\">\n  <div\n    class=\"solid-search-bar\"\n    hidden\n    data-simply-field=\"solidPeopleSearch\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <label\n      id=\"solid-people-search\"\n      class=\"solid-search\"\n      hidden\n      data-simply-field=\"solidPeopleSearch\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span class=\"swb-visually-hidden\">Search contacts</span>\n      <svg\n  class=\"ds-icon ds-icon-feather solid-list-search-icon solid-search-icon\"\n  aria-hidden=\"true\"\n>\n  <use href=\"../assets/feather-icons.svg#search\"></use>\n</svg>\n\n      <input\n        class=\"solid-control solid-search-input\"\n        type=\"search\"\n        aria-controls=\"solid-people-results\"\n        placeholder=\"Search people\"\n        data-simply-behavior=\"solidPeopleSearchKeys\"\n        data-simply-field=\"peopleModel.state.options.search\"\n        data-simply-command=\"search\"\n        data-simply-immediate=\"true\"\n      />\n    </label>\n    <p\n      class=\"solid-status\"\n      role=\"status\"\n      data-simply-field=\"solidPeopleResultCount\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </div>\n  <nav\n    class=\"swb-people-toolbar solid-people-actions solid-command-bar solid-app-bar\"\n    aria-label=\"People\"\n  >\n    <button\n      type=\"button\"\n      class=\"solid-tool solid-people-command solid-command\"\n      data-simply-command=\"solidPeopleIndex\"\n      aria-label=\"Letter index\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#grid\"></use>\n      </svg>\n      index\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-tool solid-people-command solid-command\"\n      aria-controls=\"solid-people-search\"\n      aria-expanded=\"false\"\n      data-simply-field=\"solidPeopleSearch\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"aria-expanded\"\n      data-simply-command=\"solidPeopleToggleSearch\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#search\"></use>\n      </svg>\n      search\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-tool solid-people-command solid-command\"\n      data-simply-command=\"swb_openBookDialog\"\n      aria-label=\"Filter address books\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#filter\"></use>\n      </svg>\n      filter\n    </button>\n    <button\n      class=\"solid-tool solid-people-command solid-command\"\n      type=\"button\"\n      data-simply-command=\"solidPeopleToggleEditing\"\n      data-simply-field=\"solidPeopleEditMode\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"aria-pressed\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#edit-2\"></use>\n      </svg>\n      <span\n        data-simply-field=\"solidPeopleEditLabel\"\n        data-simply-transform=\"escape_html\"\n        >edit</span\n      >\n    </button>\n    <button\n      class=\"solid-tool solid-people-command solid-command\"\n      type=\"button\"\n      data-simply-command=\"newContact\"\n      aria-label=\"Add contact\"\n      title=\"Add contact\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#plus\"></use>\n      </svg>\n      new\n    </button>\n    <div class=\"solid-dropdown solid-people-more solid-menu-scope\">\n      <button\n        class=\"solid-tool solid-people-command solid-command solid-menu-trigger\"\n        type=\"button\"\n        popovertarget=\"swb-address-book-menu\"\n        aria-label=\"More address book actions\"\n        title=\"More address book actions\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#more-horizontal\"></use>\n        </svg>\n        more\n      </button>\n      <div\n        class=\"solid-popup solid-menu swb-people-book-menu\"\n        popover\n        id=\"swb-address-book-menu\"\n      >\n        <p\n          class=\"swb-muted solid-menu-heading\"\n          data-simply-field=\"swb_bookName\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <button\n          class=\"ds-dropdown-link swb-dropdown-link solid-menu-item\"\n          popovertarget=\"swb-address-book-menu\"\n          popovertargetaction=\"hide\"\n          data-simply-command=\"swb_newGroup\"\n          hidden\n          data-simply-field=\"swb_linkedBookActions\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          New group\n        </button>\n        <button\n          class=\"ds-dropdown-link swb-dropdown-link solid-menu-item\"\n          popovertarget=\"swb-address-book-menu\"\n          popovertargetaction=\"hide\"\n          data-simply-command=\"swb_openImport\"\n        >\n          Import contacts\n        </button>\n        <button\n          class=\"ds-dropdown-link swb-dropdown-link solid-menu-item\"\n          popovertarget=\"swb-address-book-menu\"\n          popovertargetaction=\"hide\"\n          data-simply-command=\"sync\"\n          data-simply-field=\"swb_localBookActions\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          Sync with Solid\n        </button>\n        <button\n          class=\"ds-dropdown-link swb-dropdown-link solid-menu-item\"\n          popovertarget=\"swb-address-book-menu\"\n          popovertargetaction=\"hide\"\n          data-simply-command=\"swb_localBook\"\n          data-simply-field=\"swb_linkedBookActions\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n          hidden\n        >\n          Return to default book\n        </button>\n        <details\n          class=\"swb-device-recovery\"\n          data-simply-field=\"swb_localBookActions\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <summary>Device data recovery</summary>\n          <p>\n            Import contacts saved by an earlier version on this device into this\n            address book. The previous copy is retained.\n          </p>\n          <button\n            class=\"solid-button ds-button\"\n            data-simply-command=\"swb_recoverContacts\"\n          >\n            Import previous device contacts\n          </button>\n        </details>\n      </div>\n    </div>\n  </nav>\n</div>\n</div>";

const solidPeopleList = {
  styles: { 'swb-contact-list': styles$1 },
  templates: {
    'solid-people-list': sourcePeopleList,
    'solid-people-toolbar': toolbar
  },
  behaviors: {
    solidPeopleSearchKeys(input) {
      const dismiss = (event) => {
        if (event.key !== 'Escape' || event.isComposing) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const scope = input.closest('.solid-pane-end, .swb-recipient-picker');
        const button = scope.querySelector(
          '[data-simply-command=solidPeopleToggleSearch]'
        );
        this.actions.solidPeopleToggleSearch(button);
      };
      input.addEventListener('keydown', dismiss);
      return () => input.removeEventListener('keydown', dismiss);
    }
  },
  actions: {
    solidPeopleSetSearchOpen(picker, open) {
      const field = picker ? 'solidPeoplePickerSearch' : 'solidPeopleSearch';
      this.data[field] = {
        hidden: open ? null : '',
        'aria-expanded': String(open)
      };
    },
    async solidPeopleToggleSearch(button) {
      const bar = button.closest('.solid-people-actions');
      const input = bar
        .closest('.solid-pane-end, .swb-recipient-picker')
        .querySelector('input[type="search"]');
      const picker = Boolean(bar.closest('.swb-recipient-picker'));
      const state = picker
        ? this.data.solidPeoplePickerSearch
        : this.data.solidPeopleSearch;
      const open = state['aria-expanded'] !== 'true';
      if (open) {
        if (!picker) {
          this.container.querySelector('.swb-people-list').scrollIntoView({
            block: 'nearest',
            inline: 'start',
            behavior: 'instant'
          });
        }
        this.actions.solidPeopleSetSearchOpen(picker, true);
        await this.binding.whenIdle();
        if (input.checkVisibility()) {
          input.focus();
        }
        return;
      }

      // Moving focus commits the native change event before clearing the filter.
      button.focus();
      if (picker) {
        this.data.peopleModel.state.options.recipientSearch = '';
      }
      else {
        this.actions.setSearch('');
      }
      this.actions.solidPeopleSetSearchOpen(picker, false);
    },
    initializeList() {
      this.actions.solidPeopleSetSearchOpen(false, false);
      this.actions.solidPeopleSetSearchOpen(true, false);
      const model = simply.model({
        data: [],
        options: { search: '', recipientSearch: '', pickingRecipient: false }
      });
      const owner = this;
      model.addEffect(function (input) {
        return simply.effect(() => {
          const options = this.state.options;
          const search = options.pickingRecipient
            ? options.recipientSearch
            : options.search;
          return owner.actions.filterPeople(input.current, search);
        });
      });
      this.data.peopleModel = model;
      this.runtime.emptyListEffect = simply.effect(() => {
        const people = model.view.current;
        this.data.solidPeopleResultCount =
          people.length + (people.length === 1 ? ' result' : ' results');
        this.data.empty = people.length
          ? ''
          : model.state.data.length
            ? 'No matching contacts.'
            : this.actions
                  .solidPeopleAllBooks()
                  .every((book) =>
                    this.runtime.solidPeopleHiddenBooks?.has(book?.url || '')
                  )
              ? 'No address books selected.'
              : 'No contacts yet.';
        const groups = new Map();
        for (const person of people) {
          const letter = person.letter;
          if (!groups.has(letter)) {
            groups.set(letter, {
              letter,
              people: [],
              group: { 'data-zoom-key': letter }
            });
          }
          groups.get(letter).people.push(person);
        }
        this.data.swb_letterGroups = [...groups.values()];
        this.data.swb_zoomVisibility = { hidden: groups.size ? null : '' };
      });
    },
    filterPeople(rows, search) {
      return jaqt
        .from(rows)
        .where((row) => this.actions.matchesPerson(row, search))
        .orderBy({
          sortKey: (left, right) => this.actions.comparePeople(left, right)
        })
        .toArray();
    },
    solidPeopleBookColour(book) {
      const books = [
        this.runtime.linkedBook,
        ...this.runtime.solidPeopleExtraBooks.values()
      ];
      if (books.length < 2) {
        return { class: '' };
      }
      // Use named collection colours outside the blue interaction accent.
      const palette = [
        'teal',
        'amber',
        'violet',
        'magenta',
        'crimson',
        'emerald',
        'orange',
        'olive',
        'pink',
        'brown',
        'lime',
        'mauve'
      ];
      const identity = (entry) => entry?.url || 'device';
      const accent = this.runtime.host.preferences?.accent;
      const colours = palette.filter((colour) => colour !== accent);
      const identities = [...new Set(books.map(identity))].sort();
      const used = new Set();
      const assigned = new Map();
      for (const id of identities) {
        let hash = 0;
        for (const character of id) {
          hash = (hash * 31 + character.codePointAt(0)) >>> 0;
        }
        let slot = hash % colours.length;
        for (let step = 0; step < colours.length; step++) {
          const candidate = colours[(slot + step) % colours.length];
          if (!used.has(candidate)) {
            used.add(candidate);
            assigned.set(id, candidate);
            break;
          }
        }
        if (!assigned.has(id)) {
          assigned.set(id, colours[slot]);
        }
      }
      return {
        class:
          'solid-collection-text solid-accent-' + assigned.get(identity(book))
      };
    },
    solidPeopleRememberPhoto(url, blob) {
      const photos = this.runtime.solidPeoplePhotos;
      if (!photos.has(url)) {
        photos.set(url, URL.createObjectURL(blob));
        this.actions.refreshPeople();
      }
      const activePhotos = (
        this.runtime.profile.draftValues?.photos ??
        this.data.profile.photos ??
        ''
      )
        .split('\n')
        .filter(Boolean);
      if (activePhotos[0] === url) {
        this.data.profile.portrait = { src: photos.get(url), hidden: null };
        if (activePhotos.length === 1) {
          this.data.profile.photoAction = { hidden: '' };
        }
      }
    },
    solidPeopleLoadPhoto(url, { reportError = false } = {}) {
      const target = String(url || '').trim();
      const photos = this.runtime.solidPeoplePhotos;
      const failed = (this.runtime.solidPeoplePhotoFailed ||= new Set());
      if (
        !target ||
        !navigator.onLine ||
        !photos ||
        photos.has(target) ||
        (!reportError && failed.has(target))
      ) {
        return Promise.resolve();
      }
      if (reportError) {
        failed.delete(target);
      }
      const loads = (this.runtime.solidPeoplePhotoLoads ||= new Map());
      if (loads.has(target)) {
        return loads.get(target);
      }
      const session = this.runtime.host?.session;
      const request = (async () => {
        try {
          const src = await this.api.profile.photoUrl(
            target,
            (blob) => {
              if (this.runtime.solidPeoplePhotos === photos) {
                this.actions.solidPeopleRememberPhoto(target, blob);
              }
            },
            session
          );
          URL.revokeObjectURL(src);
        }
        catch (error) {
          if (this.runtime.solidPeoplePhotos === photos) {
            failed.add(target);
          }
          if (reportError) {
            this.runtime.host?.notify(
              error?.message || 'Could not load the selected photo.',
              { persistent: true }
            );
          }
        }
        finally {
          if (loads.get(target) === request) {
            loads.delete(target);
          }
        }
      })();
      loads.set(target, request);
      return request;
    },
    solidPeopleClearPhotos() {
      for (const src of this.runtime.solidPeoplePhotos.values()) {
        URL.revokeObjectURL(src);
      }
      this.runtime.solidPeoplePhotos = new Map();
      this.runtime.solidPeoplePhotoLoads = new Map();
      this.runtime.solidPeoplePhotoFailed = new Set();
      this.data.profile.portrait = { src: null, hidden: '' };
    },
    refreshPeople() {
      const groups = this.api.groupPeople(this.actions.solidPeopleEntries());
      const sources = new Map();
      const rows = [];
      const pendingPhotos = [];
      for (const group of groups) {
        const row = this.actions.contactRow(group[0].node);
        row.bookColour = this.actions.solidPeopleBookColour(group[0].book);
        sources.set(row.id, group);
        row.selection.href = this.actions.solidPeopleHref(
          row.id,
          group[0].book?.url || ''
        );
        if (row.photoUrl && !row.portrait.src) {
          pendingPhotos.push(row.photoUrl);
        }
        if (group.length > 1) {
          row.search = group
            .map((entry) => this.actions.contactRow(entry.node).search)
            .join(' ');
        }
        rows.push(row);
      }
      this.runtime.solidPeopleSources = sources;
      this.data.peopleModel.state.data = rows;
      for (const photoUrl of pendingPhotos) {
        this.actions.solidPeopleLoadPhoto?.(photoUrl);
      }
      const extra = [...this.runtime.solidPeopleExtraBooks.values()];
      this.actions.solidPeopleShowBookFilters();
      this.data.swb_bookName = [
        this.runtime.linkedBook?.label || 'Device address book',
        ...extra.map((book) => book.label || book.url)
      ].join(' · ');
      this.data.swb_recipientSource = this.data.swb_bookName;
      if (this.runtime.host.view && !this.runtime.host.task) {
        const workspace = this.runtime.host.workspaceContext?.title;
        const count = extra.length + 1;
        const books =
          count === 1 ? this.data.swb_bookName : count + ' address books';
        this.runtime.host.view.data.muzeSolidUiContext = [workspace, books]
          .filter(Boolean)
          .join(' · ');
      }
    },
    contactRow(node) {
      const label =
        this.api.contactListLabel?.(node) || this.api.profileLabel(node);
      const sortKey = this.api.contactSortKey?.(node) || label;
      const initial = [...sortKey.trim().normalize('NFD')][0] || '#';
      const profile = this.api.readProfile(node);
      const name = profile.name || label;
      const words = name
        .trim()
        .split(/[\s,]+/u)
        .filter(Boolean);
      const ends = words.length > 1 ? [words[0], words.at(-1)] : words;
      const organization = []
        .concat(node.a || [])
        .some(
          (type) =>
            (type.id || type) === 'http://www.w3.org/2006/vcard/ns#Organization'
        );
      const photoUrl = profile.photos?.split('\n')[0] || '';
      const photo = this.runtime.solidPeoplePhotos?.get(photoUrl);
      return {
        id: node.id,
        recipientSelection: {
          'aria-pressed': String(node.id === this.runtime.recipientId)
        },
        pictureClass: {
          class:
            'solid-people-initials solid-row-picture' +
            (organization ? ' solid-row-picture-plain' : '')
        },
        kind: organization ? 'organisation' : 'person',
        photoUrl,
        portrait: { src: photo || null, hidden: photo ? null : '' },
        label,
        sortKey,
        note:
          profile.organization
            .split('\n')
            .filter((name) => name && !/^(urn:|https?:\/\/)/iu.test(name))
            .join(', ') || profile.role,
        initials: ends
          .map((word) => [...word][0])
          .join('')
          .toLocaleUpperCase(),
        letter: /\p{L}/u.test(initial) ? initial.toLocaleUpperCase() : '#',
        selection: {
          href: this.actions.solidPeopleHref(node.id),
          'data-person-id': node.id,
          'aria-current': node.id === this.runtime.selected ? 'true' : null
        },
        search: [label, sortKey, ...Object.values(profile)]
          .join(' ')
          .toLowerCase()
      };
    },
    setSearch(value) {
      this.data.peopleModel.state.options.search = value ?? '';
      return this.actions.publish();
    },
    async selectContact(id) {
      this.actions.solidPeopleRememberDraft?.();
      this.actions.solidPeopleFlushDrafts?.();
      await this.actions.solidPeopleFlushSaves?.();
      this.actions.solidPeopleCloseOrgSuggestions?.();
      this.container.querySelector('#solid-people-record-menu:popover-open')?.hidePopover();
      const selection = Symbol();
      this.runtime.solidPeopleSelection = selection;
      this.runtime.selected = id;
      this.data.visibility = { hidden: '' };
      this.runtime.solidPeopleEditSources = new Map();
      this.runtime.solidPeopleEditingSource = null;
      this.actions.solidPeoplePendingStatus();
      for (const person of this.data.peopleModel.state.data) {
        person.selection['aria-current'] = person.id === id ? 'true' : null;
      }
      const book = this.runtime.linkedBook;
      let node;
      let editable = true;
      let sourceLabel = book?.url || 'Your private address book';
      const key = this.runtime.collectionKey;
      const current = () =>
        selection === this.runtime.solidPeopleSelection &&
        key === this.runtime.collectionKey &&
        book === this.runtime.linkedBook;
      if (id && this.runtime.solidPeopleSources.has(id)) {
        const { entries, missing } =
          await this.actions.solidPeopleReadCards(id);
        if (!current()) {
          return;
        }
        const multiple = this.runtime.solidPeopleSources.get(id).length > 1;
        for (const [index, entry] of entries.entries()) {
          this.runtime.solidPeopleEditSources.set(String(index), entry);
        }
        for (const candidate of this.actions.solidPeopleAllBooks()) {
          if (
            !entries.some((entry) => entry.book === candidate) &&
            candidate?.canEdit(candidate.id) !== false
          ) {
            this.runtime.solidPeopleEditSources.set(
              'new:' + (candidate?.url || ''),
              {
                book: candidate,
                node: null,
                label:
                  (candidate?.label ||
                    candidate?.url ||
                    'Device address book') + ' · add changes here'
              }
            );
          }
        }
        const destination = entries.find(
          (entry) => entry.book?.canEdit(entry.node.id) !== false
        );
        this.runtime.solidPeopleEditingSource = destination || null;
        editable = [...this.runtime.solidPeopleEditSources.values()].some(
          (entry) => !entry.node || entry.book?.canEdit(entry.node.id) !== false
        );
        node = multiple
          ? (await this.api.mergedPerson(id, entries, { display: true })).node
          : entries[0].node;
        if (!current()) {
          return;
        }
        sourceLabel = entries.map((entry) => entry.label).join(' · ');
        this.data.solidPeopleWriteSource = [
          ...this.runtime.solidPeopleEditSources
        ].flatMap(([key, entry]) =>
          entry.node && entry.book?.canEdit(entry.node.id) === false
            ? []
            : [
                {
                  option: {
                    value: key,
                    label: entry.label,
                    selected: entry === destination ? '' : null,
                    'aria-current': entry === destination ? 'true' : null
                  }
                }
              ]
        );
        const canDelete =
          !multiple && entries[0].book?.canEdit(entries[0].node.id) !== false;
        const canEditGroups = book?.members.has(id) &&
          entries.some((entry) => entry.book === book);
        this.data.solidPeopleRecordActions = {
          more: { hidden: canDelete || canEditGroups ? null : '' },
          deletion: { hidden: canDelete ? null : '' },
          groups: { hidden: canEditGroups ? null : '' }
        };
        if (missing.length) {
          sourceLabel += ' · Unavailable offline: ' + missing.join(', ');
        }
        if (book || this.runtime.solidPeopleExtraBooks.size) {
          this.actions.refreshPeople();
        }
      }
      this.actions.solidPeopleRelationships?.(id);
      this.actions.solidPeoplePendingStatus();
      document.title = node
        ? this.api.profileLabel(node) + ' · People'
        : 'People';
      this.data.visibility = { hidden: node && editable ? null : '' };
      this.runtime.widget.show(node, {
        editable,
        showEditButton: false,
        sourceLabel,
        onSave: (edits) => {
          const entry = this.runtime.solidPeopleEditingSource;
          return this.actions.saveContact(entry.node.id, edits, entry.book, id);
        }
      });
      if (node && this.data.solidPeopleOrganizations?.length) {
        this.data.profile.contactByline = this.api.readProfile(node).role;
      }
      if (
        node &&
        navigator.onLine &&
        this.data.profile.photos &&
        !this.runtime.solidPeoplePhotos.has(
          this.data.profile.photos.split('\n')[0]
        )
      ) {
        this.actions.solidPeopleLoadPhoto(
          this.data.profile.photos.split('\n')[0]
        );
      }
      if (node && this.actions.contactRow(node).kind === 'organisation') {
        this.actions.solidPeopleLoadMembers(id);
      }
      if (node && editable) {
        if (this.runtime.solidPeopleEditing) {
          this.commands.call('editProfile');
        }
      }
      return this.actions.publish();
    },
    publish() {
      return this.runtime.host.managed
        ?.publish()
        .catch((error) => this.runtime.host.message(error));
    },
    matchesPerson(row, search) {
      return row.search.includes(search.toLowerCase());
    },
    comparePeople(a, b) {
      return (a.sortKey || a.label).localeCompare(b.sortKey || b.label);
    }
  },
  commands: {
    solidPeopleToggleSearch(button) {
      this.actions.solidPeopleToggleSearch(button);
    },
    search(element) {
      this.actions.setSearch(element.value);
    }
  }
};

var sourcePeopleDetails = "<div\n  style=\"display: contents\"\n  hidden\n  data-simply-field=\"visibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <div\n    class=\"solid-people-edit-tools solid-menu-scope\"\n    role=\"group\"\n    aria-label=\"Contact actions\"\n    data-simply-field=\"profile.detailsVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-command=\"editProfile\"\n    >\n      edit\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button solid-menu-trigger\"\n      popovertarget=\"solid-people-record-menu\"\n      data-simply-field=\"solidPeopleRecordActions.more\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    >\n      more\n    </button>\n    <div\n      id=\"solid-people-record-menu\"\n      class=\"solid-popup solid-menu\"\n      popover\n    >\n      <button\n        type=\"button\"\n        class=\"solid-menu-item\"\n        data-simply-command=\"swb_editMemberships\"\n        data-simply-field=\"solidPeopleRecordActions.groups\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n        popovertarget=\"solid-people-record-menu\"\n        popovertargetaction=\"hide\"\n        hidden\n      >\n        Contact groups…\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-menu-item\"\n        data-simply-command=\"remove\"\n        data-simply-field=\"solidPeopleRecordActions.deletion\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n        popovertarget=\"solid-people-record-menu\"\n        popovertargetaction=\"hide\"\n        hidden\n      >\n        Delete contact\n      </button>\n    </div>\n  </div>\n</div>\n";

const solidPeopleEditing = {
  templates: { 'solid-people-details': sourcePeopleDetails },
  actions: {
    solidPeopleSetEditMode(editing) {
      this.runtime.solidPeopleEditing = editing;
      this.data.solidPeopleEditMode = { 'aria-pressed': String(editing) };
      this.data.solidPeopleEditLabel = editing ? 'done' : 'edit';
      if (editing && !this.runtime.selected) {
        this.runtime.host?.notify('Choose a person or organisation to edit.');
      }
    },
    solidPeopleRememberDraft() {
      const profile = this.runtime.profile;
      const id = profile.subject?.id;
      if (!id || profile.saving || this.runtime.solidPeopleRestoringDraft) {
        return;
      }
      const editingSource = this.runtime.solidPeopleEditingSource;
      const book = editingSource ? editingSource.book : this.runtime.linkedBook;
      const origin = book?.url || '';
      const key =
        this.actions.solidPeopleFilterKey() +
        ':draft:' +
        JSON.stringify([origin, id]);
      const draft = this.runtime.widget.draft();
      const pending = this.runtime.solidPeopleDraftWrites;
      if (!draft) {
        return;
      }
      const properties = this.data.solidPeoplePropertyInputs.map((row) => ({
        key: row.key,
        value: row.value
      }));
      const kinds = this.data.solidPeopleContactGroups.flatMap((group) =>
        ['website', 'webId'].includes(group.id)
          ? []
          : group.rows.map((row) => ({
              field: group.id,
              value: row.value,
              kind: row.kind
            }))
      );
      pending.set(key, { draft, properties, kinds });
      this.actions.solidPeopleQueueSave(book, id, draft, properties, kinds);
      clearTimeout(this.runtime.solidPeopleDraftTimer);
      this.runtime.solidPeopleDraftTimer = setTimeout(
        this.actions.solidPeopleFlushDrafts,
        160
      );
    },
    solidPeopleQueueSave(book, id, draft, properties, kinds) {
      const definitions = [
        ...this.api.profile.fields,
        ...this.actions.solidPeopleKnownProperties()
      ];
      const input = {
        ...draft.values,
        ...Object.fromEntries(properties.map((row) => [row.key, row.value]))
      };
      const edits = {};
      for (const field of definitions) {
        if (
          input[field.name] !== undefined &&
          this.api.validProfileInput(field, input[field.name])
        ) {
          // Commit the organisation with its named entity when leaving edit mode.
          if (field.name === 'organization') {
            continue;
          }
          edits[field.name] = input[field.name];
        }
      }
      edits.contactKinds = kinds.filter(
        (row) =>
          row.value &&
          this.api.validProfileInput(
            definitions.find((field) => field.name === row.field),
            row.value
          )
      );
      if (draft.addresses) {
        edits.addresses = draft.addresses;
      }
      if (!Object.keys(edits).length) {
        return;
      }
      const store = this.runtime.store;
      const key = this.actions.solidPeopleFilterKey();
      const save = async () => {
        if (book) {
          await book.stageCard(id, edits, definitions);
        }
        else {
          const node = store.collection.get(id);
          await this.api.applyContactEdits(node, edits, definitions);
          await store.collection.save(node);
        }
        if (key === this.actions.solidPeopleFilterKey()) {
          this.actions.refreshPeople();
          if (book) {
            this.actions.solidPeopleSyncBook(book);
          }
          else {
            this.actions.solidPeoplePendingStatus();
            this.actions.solidPeopleSyncLocalStore();
          }
        }
      };
      const pending = (this.runtime.solidPeoplePendingSaves ||= new Map());
      pending.set(JSON.stringify([key, book?.url || '', id]), save);
      clearTimeout(this.runtime.solidPeopleSaveTimer);
      this.runtime.solidPeopleSaveTimer = setTimeout(
        this.actions.solidPeopleFlushSaves,
        500
      );
    },
    solidPeopleFlushSaves() {
      clearTimeout(this.runtime.solidPeopleSaveTimer);
      // A failed save keeps its draft: Done must not forget that edit.
      const failed = (this.runtime.solidPeopleFailedSaves ||= new Set());
      const pending = this.runtime.solidPeoplePendingSaves || new Map();
      for (const [key, save] of pending) {
        this.runtime.solidPeopleSaveQueue = (
          this.runtime.solidPeopleSaveQueue || Promise.resolve()
        )
          .then(save)
          .then(() => failed.delete(key))
          .catch((error) => {
            failed.add(key);
            this.runtime.host.message(error);
          });
      }
      this.runtime.solidPeoplePendingSaves?.clear();
      return this.runtime.solidPeopleSaveQueue;
    },
    solidPeopleFlushDrafts() {
      clearTimeout(this.runtime.solidPeopleDraftTimer);
      for (const [key, entry] of this.runtime.solidPeopleDraftWrites) {
        const state = new this.api.AppState();
        this.api.writeDraft(state, entry.draft);
        this.actions.solidPeopleWritePropertyDraft(
          state,
          entry.draft,
          entry.properties
        );
        for (const [index, row] of entry.kinds.entries()) {
          const item = this.api.named(this.api.stateRoot + '-contact-' + index);
          state.graph.add(
            this.api.named(this.api.stateRoot),
            this.api.apps + 'contactInput',
            item
          );
          for (const field of ['field', 'value', 'kind']) {
            state.set(this.api.apps + field, row[field], 'string', item);
          }
        }
        try {
          localStorage.setItem(key, state.snapshot().turtle);
          this.runtime.solidPeopleDraftWrites.delete(key);
        }
        catch (error) {
          this.runtime.host.message(
            new Error('Device draft could not be saved. ' + error.message)
          );
        }
      }
    },
    // After Done everything is saved, so the remembered draft is forgotten.
    // Organisations are saved on Done, not by a field save, so a change to
    // them alone would otherwise leave the draft to return at the next edit.
    // A draft whose field save failed is kept for a retry.
    solidPeopleForgetSavedDraft(source, scope) {
      const origin = source.book?.url || '';
      const id = source.node.id;
      if (
        this.runtime.solidPeopleFailedSaves?.has(
          JSON.stringify([scope, origin, id])
        )
      ) {
        return;
      }
      const key = scope + ':draft:' + JSON.stringify([origin, id]);
      this.runtime.solidPeopleDraftWrites?.delete(key);
      try {
        localStorage.removeItem(key);
      }
      catch {}
    },
    solidPeopleClearDraft(origin, id) {
      const prefix = this.actions.solidPeopleFilterKey();
      const draftKey = prefix + ':draft:' + JSON.stringify([origin || '', id]);
      this.runtime.solidPeopleDraftWrites?.delete(draftKey);
      this.runtime.solidPeoplePendingSaves?.delete(
        JSON.stringify([prefix, origin || '', id])
      );
      try {
        localStorage.removeItem(draftKey);
      }
      catch {}
      this.runtime.solidPeopleEditingSource = null;
      if (this.runtime.profile.subject?.id === id) {
        this.actions.profileCancelEdit?.();
      }
    },
    solidPeopleResumeDraft(origin, id) {
      const key =
        this.actions.solidPeopleFilterKey() +
        ':draft:' +
        JSON.stringify([origin || '', id]);
      this.actions.solidPeopleFlushDrafts();
      const turtle = localStorage.getItem(key);
      if (
        turtle &&
        this.runtime.profile.options.editable &&
        !this.runtime.profile.saving
      ) {
        const state = new this.api.AppState();
        state.restore({ turtle });
        this.runtime.widget.restoreDraft(this.api.readDraft(state));
        this.actions.solidPeopleRestorePropertyDraft(state);
        for (const item of state.graph.values(
          this.api.named(this.api.stateRoot),
          this.api.apps + 'contactInput'
        )) {
          const field = state.read(this.api.apps + 'field', 'string', item);
          const value = state.read(this.api.apps + 'value', 'string', item);
          const group = this.data.solidPeopleContactGroups.find(
            (group) => group.id === field
          );
          const row = group?.rows.find((row) => row.value === value);
          if (row) {
            row.kind = state.read(this.api.apps + 'kind', 'string', item);
          }
        }
      }
    },
    async addContact(
      name,
      kind = 'Individual',
      book = this.actions.solidPeopleDefaultWriteBook(),
      select = true
    ) {
      if (book === undefined) {
        throw new Error('people: Choose a writable address book.');
      }
      if (book) {
        const card = this.api.newBookCard(
          name || 'Unnamed contact',
          kind,
          this.runtime.newContactKey || crypto.randomUUID()
        );
        const id = await book.createCard(card);
        this.actions.solidPeopleSyncBook(book);
        if (this.actions.solidPeopleAllBooks().includes(book)) {
          this.actions.refreshPeople();
          if (select) {
            await this.actions.selectContact(id);
            location.hash = this.actions.solidPeopleHref(id, book.url);
          }
        }
        return id;
      }
      if (!this.runtime.store) {
        return;
      }
      const node = await this.runtime.store.collection.create({
        id: 'urn:uuid:' + crypto.randomUUID(),
        a: this.api.prefixes.vcard + kind,
        vcard$fn: name,
        dcterms$modified: new Date().toISOString()
      });
      this.actions.refreshPeople();
      this.actions.solidPeopleSyncLocalStore();
      if (select) {
        await this.actions.selectContact(node.id);
        location.hash = this.actions.solidPeopleHref(node.id, '');
      }
      return node.id;
    },
    async saveContact(
      id,
      edits,
      book = this.runtime.linkedBook,
      selected = id
    ) {
      const scope = this.actions.solidPeopleFilterKey();
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected;
      this.actions.solidPeopleFlushDrafts();
      const draftKey =
        scope + ':draft:' + JSON.stringify([book?.url || '', id]);
      if (book) {
        await book.stageCard(
          id,
          edits,
          this.actions.solidPeopleKnownProperties()
        );
        localStorage.removeItem(draftKey);
        if (!current()) {
          return;
        }
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
        const pending = book.pendingCards.get(id);
        if (
          pending &&
          navigator.onLine &&
          !this.runtime.host.session?.disconnected
        ) {
          if (pending.indexed && this.runtime.host.session) {
            await this.actions.solidPeopleReviewCard(book, id, selected);
          }
          else {
            this.actions.solidPeopleSyncBook(book);
          }
        }
        return;
      }
      const store = this.runtime.store;
      const node = store.collection.get(id);
      this.api.applyProfileEdits(node, edits, [
        ...this.api.profile.fields,
        ...this.actions.solidPeopleKnownProperties()
      ]);
      await store.collection.save(node);
      localStorage.removeItem(draftKey);
      if (current()) {
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
        this.runtime.host.notify('Saved on this device.');
      }
    },
    async solidPeopleReviewCard(book, id, selected) {
      const session = this.runtime.host.requireSession();
      const pending = book.pendingCards.get(id);
      if (!pending?.indexed) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        session === this.runtime.host.session &&
        selected === this.runtime.selected &&
        book.pendingCards.get(id)?.draft === pending.draft;
      const { name, webId } = this.api.readProfile(book.cards.get(id));
      const plan = await this.api.prepareBookChange(
        book,
        id,
        { name, webId },
        session,
        { draft: pending.draft }
      );
      if (!current()) {
        return;
      }
      if (plan.groups.length) {
        this.data.swb_affectedGroups = plan.groups;
        const dialog = this.container.querySelector('.swb-group-review');
        dialog.returnValue = '';
        const closed = new Promise((resolve) =>
          dialog.addEventListener('close', resolve, { once: true })
        );
        await this.actions.solidOpenDialog(dialog);
        await closed;
        if (dialog.returnValue !== 'apply' || !current()) {
          return;
        }
      }
      const unsafeWrites = this.api.unsafeDocuments(plan).length > 0;
      if (unsafeWrites && !(await this.actions.solidPeopleAllowUnsafeWrites())) {
        return;
      }
      await this.api.confirmBookChange(book, plan, session, { unsafeWrites });
      if (
        scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected
      ) {
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
      }
    },
    async solidPeopleSyncLocalStore() {
      const session = this.runtime.host?.session;
      if (
        !this.runtime.solidPeopleStoreSynced ||
        !this.runtime.store ||
        !navigator.onLine ||
        !session ||
        session.disconnected
      ) {
        return;
      }
      try {
        await session.perform(() => this.runtime.store.sync());
      }
      catch (error) {
        if (session === this.runtime.host?.session) {
          this.runtime.host.notify(
            'Saved on this device. ' + (error?.message || String(error)),
            { persistent: true }
          );
        }
      }
    },
    async solidPeopleSyncBook(book) {
      const session = this.runtime.host.session;
      const offlineNotified = (this.runtime.solidPeopleOfflineNotified ||=
        new Set());
      if (
        !navigator.onLine ||
        !session ||
        session.disconnected ||
        session.webId !== book.owner
      ) {
        const shouldNotify = !offlineNotified.has(book.url);
        offlineNotified.add(book.url);
        this.actions.solidPeoplePendingStatus({ notify: shouldNotify });
        return;
      }
      offlineNotified.delete(book.url);
      let firstError = null;
      const failedIds = [];
      for (const [id, pending] of [...book.pendingCards]) {
        if (pending.indexed) {
          continue;
        }
        try {
          let synced = await book.syncCard(id, session);
          while (
            !synced &&
            book.pendingCards.has(id) &&
            !book.pendingCards.get(id).indexed
          ) {
            synced = await book.syncCard(id, session);
          }
        }
        catch (error) {
          failedIds.push(id);
          if (!firstError) {
            firstError = error;
          }
        }
      }
      if (firstError && session === this.runtime.host.session) {
        this.runtime.host.notify(
          'Pending on this device. ' + firstError.message,
          {
            persistent: true,
            action: failedIds.length
              ? {
                  label: 'Reload from Pod',
                  run: () =>
                    this.runtime.host.run(() =>
                      this.actions.solidPeopleReloadBookCards(book, failedIds)
                    )
                }
              : null
          }
        );
      }
      this.actions.solidPeoplePendingStatus();
    },
    async solidPeopleReloadBookCards(book, ids) {
      const session = this.runtime.host.requireSession();
      if (session.webId !== book.owner) {
        return;
      }
      this.runtime.host.notify('Reloading from your Pod…', { progress: true });
      try {
        for (const id of ids) {
          const url = id.split('#')[0];
          await book.cache('draft:' + url).save('');
          book.pendingCards.delete(id);
          this.actions.solidPeopleClearDraft?.(book.url, id);
        }
        await book.open(session);
        await book.loadCachedCards();
        this.actions.refreshPeople();
        if (this.runtime.selected) {
          await this.actions.selectContact(this.runtime.selected);
        }
        this.runtime.host.notify('Reloaded from your Pod.');
      }
      catch (error) {
        this.runtime.host.clearProgress();
        throw error;
      }
    },
    solidPeoplePendingStatus({ notify = false } = {}) {
      const entries =
        this.runtime.solidPeopleSources?.get(this.runtime.selected) || [];
      const pending = entries.filter((entry) =>
        entry.book?.pendingCards.has(entry.node.id)
      );
      const summary = pending
        .map((entry) => 'Pending on this device · ' + entry.label)
        .join(' · ');
      const review = pending.find(
        (entry) => entry.book.pendingCards.get(entry.node.id).indexed
      );
      this.runtime.solidPeopleReview = review;
      this.data.solidPeopleReviewButton = { hidden: review ? null : '' };
      if (notify && summary) {
        this.runtime.host?.notify(summary);
      }
    },
    async swb_deleteLinked(id, book = this.runtime.linkedBook) {
      if (!book) {
        return;
      }
      const activeBook = () => this.actions.solidPeopleAllBooks().includes(book);
      const session = this.runtime.host.requireSession();
      this.runtime.host.notify('Checking contact…', { progress: true });
      let plan;
      try {
        plan = await this.api.prepareBookChange(book, id, {}, session, {
          deleting: true
        });
      }
      finally {
        this.runtime.host.clearProgress();
      }
      if (!activeBook() || id !== this.runtime.selected) {
        return;
      }
      const node = book.cards.get(id) || book.members.get(id);
      const label = node ? this.api.profileLabel(node) : 'this contact';
      const groupNames = plan.groups
        .map((group) => group.name)
        .filter(Boolean);
      const accepted = await this.actions.solidConfirm({
        context: 'People',
        title: 'delete contact',
        message: 'Delete “' + label + '”?',
        detail: groupNames.length
          ? 'Also removes them from: ' + groupNames.join(', ') + '.'
          : '',
        confirmLabel: 'Delete',
        cancelLabel: 'Keep',
        danger: true
      });
      if (
        !accepted ||
        !activeBook() ||
        id !== this.runtime.selected ||
        session !== this.runtime.host.session
      ) {
        return;
      }
      const unsafeWrites = this.api.unsafeDocuments(plan).length > 0;
      if (unsafeWrites && !(await this.actions.solidPeopleAllowUnsafeWrites())) {
        return;
      }
      this.runtime.host.notify('Deleting contact…', { progress: true });
      try {
        await this.api.confirmBookChange(book, plan, session, {
          unsafeWrites
        });
      }
      catch (error) {
        this.runtime.host.clearProgress();
        throw error;
      }
      if (activeBook()) {
        this.actions.solidPeopleClearDraft?.(book.url, id);
        this.actions.solidPeopleSetEditMode(false);
        this.actions.refreshPeople();
        this.actions.selectContact(null);
        this.runtime.host.notify('Contact deleted.');
      }
      else {
        this.runtime.host.clearProgress();
      }
    },
    // Some Pods give no version information (ETag) and accept no N3 Patch
    // for a document, so a write cannot check that nobody changed it in the
    // meantime. Ask once per session whether such unsafe writes may go ahead.
    async solidPeopleAllowUnsafeWrites() {
      const session = this.runtime.host.session;
      if (session && this.runtime.solidPeopleUnsafeWritesAllowed === session) {
        return true;
      }
      const accepted = await this.actions.solidConfirm({
        context: 'People',
        title: 'save without checks?',
        message:
          'Your Pod does not tell People which version of a document it ' +
          'has, so People cannot check that nobody else changed it first.',
        detail:
          'If you continue, a change made elsewhere at the same time can be ' +
          'overwritten. People will not ask again until you reload or sign ' +
          'in again.',
        confirmLabel: 'Continue',
        cancelLabel: 'Cancel'
      });
      if (accepted) {
        this.runtime.solidPeopleUnsafeWritesAllowed = session;
      }
      return accepted;
    },
    async deleteContact(id) {
      this.actions.solidPeopleClearDraft?.('', id);
      this.actions.solidPeopleSetEditMode(false);
      await this.runtime.store.collection.delete(id);
      this.actions.refreshPeople();
      this.actions.selectContact(null);
      await this.actions.solidPeopleSyncLocalStore();
      this.runtime.host.notify('Contact deleted.');
    },
    async synchronizeContacts() {
      const session = this.runtime.host.requireSession();
      if (
        this.runtime.collectionOwner &&
        this.runtime.collectionOwner !== session.webId
      ) {
        throw new Error(
          'people: Reopen People for the selected WebID. Previous data is retained.'
        );
      }
      this.runtime.host.notify('Synchronizing contacts…', { progress: true });
      try {
        const resource = this.actions.swb_contactsResource();
        const localKey = session.webId + ':' + resource;
        if (this.runtime.collectionKey !== localKey) {
          if (this.runtime.collectionOwner === session.webId &&
              this.runtime.contactsResource === 'contacts' &&
              this.runtime.store.collection.list().length) {
            await this.api.recoverCollection(this.runtime.collectionKey, localKey);
          }
          this.runtime.store = await this.api.openCollection('contacts', {
            scalarPredicates: this.api.scalarPredicates,
            localKey
          });
          this.runtime.collectionKey = localKey;
          this.runtime.collectionOwner = session.webId;
          this.runtime.contactsResource = resource;
        }
        const key = this.runtime.collectionKey;
        const native = await this.api.configuredAddressBook(
          session,
          this.runtime.contactsResource
        );
        if (
          key !== this.runtime.collectionKey ||
          session !== this.runtime.host.session
        ) {
          this.runtime.host.clearProgress();
          return;
        }
        if (native) {
          const book = new this.api.LinkedAddressBook(session.webId, native);
          await book.open(session);
          if (
            key === this.runtime.collectionKey &&
            session === this.runtime.host.session
          ) {
            localStorage.setItem(
              this.actions.solidPeopleFilterKey() + ':primary',
              native
            );
            this.actions.swb_showBook(book);
            this.runtime.host.notify(
              'Opened the SolidOS address book. Your default device contacts are retained.'
            );
          }
          else {
            this.runtime.host.clearProgress();
          }
          return;
        }
        await this.runtime.store.connect(session, this.runtime.contactsResource);
        this.runtime.solidPeopleStoreSynced = true;
        this.actions.refreshPeople();
        if (this.runtime.selected) {
          this.actions.selectContact(this.runtime.selected);
        }
        this.runtime.host.notify('Contacts synchronized with Solid.');
      }
      catch (error) {
        this.runtime.host.clearProgress();
        throw error;
      }
    }
  },
  commands: {
    solidPeopleToggleEditing() {
      if (this.runtime.profile.saving) {
        return;
      }
      const editing = !this.runtime.solidPeopleEditing;
      this.actions.solidPeopleSetEditMode(editing);
      if (!editing && this.runtime.widget.draft()) {
        return this.commands.call('solidPeopleDone');
      }
      else if (
        editing && location.hash.startsWith('#solid-person/') &&
        this.runtime.profile.options.editable
      ) {
        return this.commands.call('editProfile');
      }
    },
    async solidPeopleDone() {
      const source = this.runtime.solidPeopleEditingSource;
      const scope = this.actions.solidPeopleFilterKey();
      const current = () =>
        source === this.runtime.solidPeopleEditingSource &&
        scope === this.actions.solidPeopleFilterKey();
      this.actions.solidPeopleRememberDraft();
      this.actions.solidPeopleFlushDrafts();
      await this.actions.solidPeopleFlushSaves();
      if (!current()) {
        return;
      }
      try {
        await this.actions.solidPeopleCommitOrganization();
      }
      catch (error) {
        this.runtime.host.message(error);
        return;
      }
      if (!current()) {
        return;
      }
      this.actions.solidPeopleForgetSavedDraft(source, scope);
      this.actions.solidPeopleSetEditMode(false);
      await this.actions.selectContact(this.runtime.selected);
    },
    solidPeopleReviewPending() {
      const entry = this.runtime.solidPeopleReview;
      if (entry && !this.runtime.solidPeopleReviewing) {
        return this.runtime.host.run(async () => {
          this.runtime.solidPeopleReviewing = true;
          this.data.visibility = { hidden: '' };
          try {
            await this.actions.solidPeopleReviewCard(
              entry.book,
              entry.node.id,
              this.runtime.selected
            );
          }
          finally {
            this.runtime.solidPeopleReviewing = false;
            if (
              this.runtime.profile.options?.editable &&
              this.runtime.selected
            ) {
              this.data.visibility = { hidden: null };
            }
          }
        });
      }
    },
    solidPeopleCheckAccess(_button, key) {
      const entry = this.runtime.solidPeopleEditSources?.get(key);
      const selected = this.runtime.selected;
      if (entry?.book) {
        return this.runtime.host.run(async () => {
          await entry.book.checkAccess(
            entry.node.id,
            this.runtime.host.requireSession()
          );
          if (
            selected === this.runtime.selected &&
            entry === this.runtime.solidPeopleEditSources?.get(key)
          ) {
            await this.actions.selectContact(selected);
          }
        });
      }
    },
    solidPeopleEditSource(_button, key) {
      const entry = this.runtime.solidPeopleEditSources?.get(key);
      const selected = this.runtime.selected;
      if (
        !entry ||
        entry.book?.canEdit(entry.node.id) === false ||
        this.runtime.profile.saving ||
        this.runtime.widget.draft()
      ) {
        return;
      }
      this.runtime.solidPeopleEditingSource = entry;
      this.runtime.widget.show(entry.node, {
        editable: true,
        showEditButton: false,
        sourceLabel: entry.label,
        onSave: (edits) =>
          this.actions.saveContact(entry.node.id, edits, entry.book, selected)
      });
      this.actions.solidPeopleResumeDraft(entry.book?.url, entry.node.id);
      if (!this.runtime.widget.draft()) {
        this.commands.call('editProfile');
      }
    },
    newContact() {
      this.actions.solidPeopleWriteBookChoices();
      this.runtime.newContactKey = crypto.randomUUID();
      return this.actions.solidOpenDialog(
        this.container.querySelector('.new-contact-dialog')
      );
    },
    cancelNew() {
      return this.actions.solidCloseDialog(
        this.container.querySelector('.new-contact-dialog')
      );
    },
    add(form) {
      const name = form.elements.name.value.trim();
      return this.runtime.host.run(async () => {
        await this.actions.addContact(name, form.elements.kind.value);
        form.reset();
        await this.actions.solidCloseDialog(
          this.container.querySelector('.new-contact-dialog')
        );
      });
    },
    remove() {
      const id = this.runtime.selected;
      const sources = this.runtime.solidPeopleSources.get(id) || [];
      if (sources.length !== 1) {
        return;
      }
      const source = sources[0];
      if (source.book?.canEdit(source.node.id) === false) {
        return;
      }
      if (id && source.book) {
        return this.runtime.host.run(() =>
          this.actions.swb_deleteLinked(source.node.id, source.book)
        );
      }
      if (id) {
        return this.runtime.host.run(async () => {
          const label = this.api.profileLabel(source.node);
          const accepted = await this.actions.solidConfirm({
            context: 'People',
            title: 'delete contact',
            message: 'Delete “' + label + '”?',
            confirmLabel: 'Delete',
            cancelLabel: 'Keep',
            danger: true
          });
          if (accepted && id === this.runtime.selected) {
            await this.actions.deleteContact(id);
          }
        });
      }
    },
    sync() {
      return this.runtime.host.run(this.actions.synchronizeContacts, {
        network: true
      });
    }
  }
};

var styles = "@layer page {\n  .swb-contact-details {\n    display: flex;\n    flex-direction: column;\n  }\n  .solid-people-edit-tools {\n    display: flex;\n    align-items: center;\n    gap: 0.75rem;\n  }\n  .swb-contact-profile {\n    flex: none;\n    min-block-size: 0;\n    overflow: visible;\n    padding-block-end: 1rem;\n  }\n  .swb-contact-profile .swb-profile-card,\n  .swb-contact-profile .swb-profile-details {\n    display: block;\n    height: auto;\n  }\n  .swb-contact-profile .solid-people-editor {\n    display: block;\n    height: auto;\n    max-width: none;\n  }\n  .solid-people-editor .solid-people-value-label {\n    display: contents;\n  }\n  .solid-people-editor .solid-people-address {\n    min-inline-size: 0;\n    margin: 0;\n    border: 0;\n    padding: 0;\n  }\n  .solid-people-editor label.contact-edit-line {\n    margin: 0;\n  }\n  .solid-people-editor textarea.contact-edit-value {\n    block-size: auto;\n    field-sizing: content;\n    resize: none;\n  }\n  .solid-people-editor textarea.contact-edit-value:hover {\n    box-shadow: inset 0 -1px var(--solid-divider);\n  }\n  .solid-people-editor textarea.contact-edit-value:focus {\n    background: var(--solid-selected);\n    box-shadow: inset 0 -2px var(--solid-accent-text);\n  }\n  @supports not (field-sizing: content) {\n    .solid-people-editor textarea.contact-edit-value {\n      resize: vertical;\n    }\n  }\n  .solid-people-back-wide {\n    display: none;\n  }\n  @container solid-list-detail (min-width: 40.001rem) {\n    .solid-people-back-wide {\n      display: inline;\n    }\n  }\n  .swb-contact-profile .swb-profile-fields {\n    grid-template-columns: minmax(0, 1fr);\n    overflow: visible;\n  }\n  .swb-contact-profile .swb-profile-label {\n    font-weight: 400;\n  }\n  .solid-people-sources dd {\n    white-space: pre-line;\n  }\n  .solid-people-sources summary {\n    padding-block: 0.5rem;\n  }\n  .solid-people-card-actions:has(li) {\n    display: block;\n  }\n  .contact-role:empty {\n    display: none;\n  }\n  .swb-contact-profile .contact-picture::before {\n    display: none;\n  }\n  .solid-people-card-picture:empty {\n    display: none;\n  }\n  .swb-book-choice {\n    overflow-wrap: anywhere;\n  }\n  #solid-people-record-menu:popover-open {\n    display: grid;\n  }\n}\n\n@layer page {\n  .solid-people-initials > *,\n  .solid-people-card-picture > * {\n    grid-area: 1 / 1;\n  }\n  .solid-people-initials:has(> img:not([hidden])) > span,\n  .solid-people-card-picture:has(> img:not([hidden])) > span {\n    visibility: hidden;\n  }\n  .solid-people-initials img,\n  .solid-people-card-picture img {\n    inline-size: 100%;\n    block-size: 100%;\n    object-fit: cover;\n  }\n  .solid-people-edit-footer {\n    margin-block-start: 1rem;\n  }\n  .solid-people-org-rows {\n    margin: 0;\n    padding: 0;\n    list-style: none;\n  }\n  .solid-people-org-rows > li {\n    margin: 0;\n  }\n  .solid-people-org-name {\n    min-inline-size: 0;\n    overflow-wrap: anywhere;\n  }\n  .solid-people-org-control {\n    position: relative;\n    min-inline-size: 0;\n  }\n  .solid-people-org-control > .contact-edit-value {\n    inline-size: 100%;\n  }\n  .solid-people-org-suggestions {\n    position: absolute;\n    inset-inline: 0;\n    inset-block-start: 100%;\n    z-index: 20;\n    margin-block-start: 2px;\n    padding: 0.25rem 0;\n    max-block-size: 14rem;\n    overflow-y: auto;\n    background: var(--solid-chrome);\n    color: var(--solid-text);\n    box-shadow: var(--solid-popup-elevation);\n    border: 1px solid var(--solid-divider);\n  }\n  .solid-people-org-suggestions > ul {\n    margin: 0;\n    padding: 0;\n    list-style: none;\n  }\n  .solid-people-org-option {\n    text-transform: none;\n  }\n  .solid-people-org-option[aria-selected=\"true\"] {\n    background: var(--solid-selected);\n  }\n}\n\n@layer page {\n  .swb-contact-profile .solid-people-property-section > .contact-heading {\n    display: block;\n  }\n  .solid-people-property-section:not(:has(dd)) {\n    display: none;\n  }\n}\n\n@layer page {\n  .contact-edit-line:has(.solid-people-value-label) {\n    grid-template-columns: minmax(6.5rem, 1fr) minmax(0, 3fr) 2rem;\n  }\n  .solid-people-contact-value {\n    grid-column: 2;\n  }\n}\n\n@layer page {\n  .solid-people-affiliations {\n    list-style: none;\n    padding: 0;\n    margin: 0;\n  }\n  .solid-people-affiliations:empty {\n    display: none;\n  }\n  .solid-people-affiliations .swb-contact-select {\n    box-shadow: none;\n  }\n  /* Several organisations make the titles taller than the picture. Keep the\n   * picture at the top, beside the context line. A short head still lines\n   * its text up with the bottom of the picture, as solid-design describes. */\n  .solid-people-card-head {\n    align-items: start;\n  }\n  .solid-people-card-head > .solid-record-titles {\n    display: flex;\n    flex-direction: column;\n    justify-content: flex-end;\n    min-block-size: var(--solid-record-picture, 6.5rem);\n  }\n}\n\n@layer page {\n  .solid-people-property-inputs .contact-edit-remove,\n  .contact-edit-line:has(.solid-people-value-label) .contact-edit-remove {\n    grid-column: 3;\n  }\n}\n\n@layer page {\n  .solid-people-other-values {\n    white-space: pre-line;\n    overflow-wrap: anywhere;\n    color: var(--solid-muted);\n    font-size: 0.875rem;\n  }\n  .solid-people-other-values:empty {\n    display: none;\n  }\n}\n";

const solidPeopleSession = {
  styles: { 'swb-contact-layout': styles },
  commands: {
    async swb_openBookDialog() {
      const dialog = this.container.querySelector('.swb-open-book');
      const { host, collectionOwner } = this.runtime;
      const session = host.session;
      const request = (this.runtime.bookDiscovery || 0) + 1;
      this.runtime.bookDiscovery = request;
      this.runtime.openBookAttempt = (this.runtime.openBookAttempt || 0) + 1;
      for (const section of dialog.querySelectorAll('details')) {
        section.open = false;
      }
      this.data.solidPeopleOntologyStatus = '';
      for (const form of dialog.querySelectorAll('form')) {
        form.reset();
      }
      this.data.swb_registeredBooks = [];
      this.actions.solidPeopleShowBookFilters();
      this.data.swb_registeredContacts = [];
      this.data.swb_registeredContactVisibility = { hidden: '' };
      this.data.swb_discoveryStatus = 'Looking for registered collections…';
      this.data.swb_bookError = '';
      await this.actions.solidOpenDialog(dialog);
      if (!dialog.open || request !== this.runtime.bookDiscovery) {
        return;
      }
      if (!collectionOwner) {
        this.data.swb_discoveryStatus =
          'Connect to find registered collections.';
        return;
      }
      const result = await this.api.discoverContactCollections({
        owner: collectionOwner,
        session
      });
      if (
        !dialog.open ||
        request !== this.runtime.bookDiscovery ||
        session !== host.session ||
        collectionOwner !== host.selectedWebId
      ) {
        return;
      }
      this.data.swb_registeredBooks = result.books;
      this.actions.solidPeopleShowBookFilters();
      this.data.swb_registeredContacts = result.contacts;
      this.data.swb_registeredContactVisibility = {
        hidden: result.contacts.length ? null : ''
      };
      if (result.incomplete) {
        this.data.swb_discoveryStatus =
          'Some registered resources are unavailable. Showing what could be opened.';
      }
      else {
        this.data.swb_discoveryStatus =
          result.books.length || result.contacts.length
            ? ''
            : 'No registered collections or contacts found for this account.';
      }
    },
    async swb_chooseDeviceBook(button) {
      if (await this.commands.call('swb_localBook', button)) {
        await this.actions.solidCloseDialog(button.closest('dialog'));
      }
    },
    async swb_chooseRegisteredContact(button, id) {
      const dialog = button.closest('dialog');
      if (this.runtime.profile.saving) {
        this.data.swb_bookError =
          'Finish the contact edit before opening a linked contact.';
        return;
      }
      const { host, collectionOwner } = this.runtime;
      const session = host.session;
      const attempt = (this.runtime.openBookAttempt || 0) + 1;
      this.runtime.openBookAttempt = attempt;
      this.data.swb_bookError = '';
      const current = () =>
        dialog.open &&
        this.runtime.openBookAttempt === attempt &&
        host.session === session &&
        host.selectedWebId === collectionOwner;
      try {
        const node = await this.api.loadRegisteredResource(
          collectionOwner,
          session,
          id
        );
        if (!current()) {
          return;
        }
        if (!this.api.isPerson(node)) {
          throw new Error(
            'people: The linked resource is no longer a contact.'
          );
        }
        if (this.runtime.recipientRequest) {
          await this.actions.swb_prepareRecipient(id, node);
        }
        else {
          await this.actions.selectContact(null);
          if (!current()) {
            return;
          }
          this.runtime.widget.show(node, {
            editable: false,
            sourceLabel: 'Registered contact · ' + id
          });
          document.title = this.api.profileLabel(node) + ' · People';
        }
        if (current()) {
          await this.actions.solidCloseDialog(dialog);
          if (
            !this.runtime.recipientRequest &&
            matchMedia('(max-width: 719px)').matches
          ) {
            this.container
              .querySelector('.swb-contact-details')
              .scrollIntoView({
                block: 'nearest',
                inline: 'start'
              });
          }
        }
      }
      catch (error) {
        if (current()) {
          this.data.swb_bookError = error.message;
          this.runtime.host.message(error);
        }
      }
    },
    swb_chooseBook(button, url) {
      return this.actions.swb_openBook(button.closest('dialog'), url);
    },
    swb_openAddressBook(form) {
      if (form.elements.alongside.checked) {
        return this.actions.solidPeopleAlsoShow(
          form.closest('dialog'),
          form.elements.book.value
        );
      }
      return this.actions.swb_openBook(
        form.closest('dialog'),
        form.elements.book.value
      );
    },

    swb_localBook() {
      if (this.runtime.profile.saving) {
        this.runtime.host.message(
          'Finish the contact edit before changing address books.'
        );
        return false;
      }
      localStorage.setItem(
        this.actions.solidPeopleFilterKey() + ':primary',
        ''
      );
      this.actions.swb_showBook(null);
      return true;
    },
    swb_recoverContacts() {
      return this.runtime.host.run(async () => {
        await this.api.recoverCollection(
          'contacts',
          this.runtime.collectionKey
        );
        this.runtime.store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey: this.runtime.collectionKey
        });
        this.actions.refreshPeople();
        this.runtime.host.notify(
          'Previous device contacts imported. Original data retained.'
        );
      });
    }
  },
  actions: {
    async swb_openBook(dialog, url) {
      const owner = this.runtime.collectionOwner;
      const key = this.runtime.collectionKey;
      this.data.swb_bookError = '';
      const attempt = (this.runtime.openBookAttempt || 0) + 1;
      this.runtime.openBookAttempt = attempt;
      try {
        if (!owner || this.runtime.profile.saving) {
          throw new Error(
            'people: Choose an account and finish any contact edit first.'
          );
        }
        const session = this.runtime.host.session;
        const book = new this.api.LinkedAddressBook(owner, url);
        await book.open(
          session?.disconnected || !navigator.onLine ? null : session
        );
        await book.loadCachedCards();
        if (
          this.runtime.openBookAttempt !== attempt ||
          !dialog.open ||
          key !== this.runtime.collectionKey ||
          owner !== this.runtime.host.selectedWebId
        ) {
          return;
        }
        this.runtime.solidPeopleExtraBooks.delete(book.url);
        this.actions.solidPeopleRememberBooks();
        localStorage.setItem(
          this.actions.solidPeopleFilterKey() + ':primary',
          book.url
        );
        this.actions.swb_showBook(book);
        await this.actions.solidCloseDialog(dialog);
        if (location.hash.startsWith('#solid-person/')) {
          await this.actions.solidPeopleRoute();
        }
      }
      catch (error) {
        if (
          dialog.open &&
          key === this.runtime.collectionKey &&
          attempt === this.runtime.openBookAttempt
        ) {
          this.data.swb_bookError = error.message;
          this.runtime.host.message(error);
        }
      }
    },

    swb_showBook(book) {
      this.runtime.linkedBook = book;
      this.runtime.recipientPreparation =
        (this.runtime.recipientPreparation || 0) + 1;
      this.runtime.recipientId = null;
      this.runtime.preparedRecipient = null;
      this.data.swb_recipientStatus = '';
      this.data.swb_recipientSelected = '';
      this.data.swb_recipientDescription = '';
      this.data.swb_recipientUse = { disabled: '' };
      this.data.swb_recipientWebIds = [];
      this.data.swb_bookName = book?.label || 'Device address book';
      this.data.swb_recipientSource =
        book?.url || this.runtime.contactsResource;
      this.data.swb_localBookActions = { hidden: book ? '' : null };
      this.data.swb_linkedBookActions = { hidden: book ? null : '' };
      this.actions.refreshPeople();
      this.actions.selectContact(null);
    },
    async swb_restoreBook() {
      const key = this.runtime.collectionKey;
      const scope = this.actions.solidPeopleFilterKey();
      const url =
        localStorage.getItem(scope + ':primary') ??
        localStorage.getItem('solid-contacts.open-book:' + key);
      localStorage.setItem(scope + ':primary', url || '');
      if (url) {
        const book = new this.api.LinkedAddressBook(
          this.runtime.collectionOwner,
          url
        );
        try {
          await book.open(null);
          await book.loadCachedCards();
        }
        catch (error) {
          this.runtime.host.message(error);
          return;
        }
        if (scope === this.actions.solidPeopleFilterKey()) {
          this.actions.swb_showBook(book);
        }
      }
    },
    swb_contactsResource() {
      const host = this.runtime.host;
      const owner = host.selectedWebId || 'anonymous';
      const workspace = host.workspaceContext?.id || 'standalone';
      const cacheKey =
        'solid-apps.contacts-resource:' + owner + ':' + workspace;
      const configured =
        host.workspaceContext?.settings.contactsResource ??
        host.preferences.contactsResource;
      let resource = localStorage.getItem(cacheKey) || 'contacts';
      if (host.session || configured) {
        resource = host.resource('contacts');
      }
      // Remember the local dataset's address, not a copy of its native RDF.
      localStorage.setItem(cacheKey, resource);
      return resource;
    },
    async initialize() {
      this.runtime.solidPeoplePhotos = new Map();
      this.actions.initializeList();
      this.actions.solidPeopleSetEditMode(false);
      this.runtime.solidPeopleDraftWrites = new Map();
      window.addEventListener('pagehide', this.actions.solidPeopleFlushDrafts);
      document.addEventListener(
        'visibilitychange',
        this.actions.solidPeopleFlushDrafts
      );
      this.runtime.widget = this.api.profileView(
        this.container.querySelector('.swb-contact-profile'),
        {
          app: this,
          emptyText: 'Select a contact to view their profile.',
          onChange: () => {
            this.actions.solidPeopleRememberDraft();
            return this.actions.publish();
          }
        }
      );
      await this.runtime.host.ready;
      await this.runtime.host.run(async () => {
        const owner = this.runtime.host.selectedWebId || 'anonymous';
        const resource = this.actions.swb_contactsResource();
        this.runtime.collectionKey = owner + ':' + resource;
        this.runtime.collectionOwner = this.runtime.host.selectedWebId || '';
        this.runtime.contactsResource = resource;
        this.runtime.store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey: this.runtime.collectionKey
        });
        this.actions.refreshPeople();
        await this.actions.swb_restoreBook();
        await this.actions.solidPeopleRestoreBooks();
      });
      this.actions.swb_renderRecipientPicker();
      this.runtime.solidPeopleWorkspace =
        this.runtime.host.workspaceContext?.id;
      this.runtime.host.onContext = async ({ accountChanged = false } = {}) => {
        if (!accountChanged) {
          this.actions.solidPeopleRememberDraft();
          this.actions.solidPeopleFlushDrafts();
          await this.actions.solidPeopleFlushSaves();
        }
        if (this.runtime.recipientRequest) {
          await this.actions.swb_finishRecipient({
            error: {
              code: 'cancelled',
              message: 'The account or workspace changed.'
            }
          });
        }
        const owner = this.runtime.host.selectedWebId || 'anonymous';
        const resource = this.actions.swb_contactsResource();
        const key = owner + ':' + resource;
        const workspace = this.runtime.host.workspaceContext?.id;
        if (
          this.runtime.collectionKey === key &&
          workspace === this.runtime.solidPeopleWorkspace
        ) {
          return;
        }
        this.runtime.importAttempt = (this.runtime.importAttempt || 0) + 1;
        this.runtime.importCards = [];
        this.data.swb_importRows = [];
        for (const dialog of this.container.querySelectorAll('dialog[open]')) {
          dialog.returnValue = '';
          dialog.close();
        }
        this.actions.solidPeopleClearPhotos();
        this.runtime.collectionKey = key;
        this.runtime.collectionOwner = this.runtime.host.selectedWebId || '';
        this.runtime.contactsResource = resource;
        this.runtime.solidPeopleWorkspace = workspace;
        this.runtime.solidPeopleExtraBooks = new Map();
        this.runtime.solidPeopleTemporaryBooks = new Set();
        this.runtime.linkedBook = null;
        this.runtime.solidPeopleStoreSynced = false;
        const store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey: key
        });
        if (
          key !== this.runtime.collectionKey ||
          workspace !== this.runtime.solidPeopleWorkspace
        ) {
          return;
        }
        this.runtime.store = store;
        this.actions.swb_showBook(null);
        await this.actions.swb_restoreBook();
        await this.actions.solidPeopleRestoreBooks();
        this.runtime.solidPeopleRetry?.();
      };
      this.runtime.solidPeopleRetry = () => {
        for (const book of [
          this.runtime.linkedBook,
          ...this.runtime.solidPeopleExtraBooks.values()
        ]) {
          if (book) {
            this.actions.solidPeopleSyncBook(book);
          }
        }
        this.actions.solidPeopleSyncLocalStore?.();
      };
      window.addEventListener('online', this.runtime.solidPeopleRetry);
      this.runtime.solidPeopleRetry();
      this.runtime.host.beforeAccountLeave = async () => {
        this.actions.solidPeopleRememberDraft();
        this.actions.solidPeopleFlushDrafts();
        await this.actions.solidPeopleFlushSaves();
      };
      this.runtime.host.onConnect = async () => {
        if (this.runtime.collectionOwner !== this.runtime.host.selectedWebId) {
          await this.runtime.host.onContext({ accountChanged: true });
          this.actions.refreshPeople();
        }
        this.runtime.solidPeopleRetry();
        if (location.hash.startsWith('#solid-person/')) {
          await this.actions.solidPeopleRoute();
        }
        this.runtime.host.message(
          'Connected. Choose Sync with Solid to attach your address book.'
        );
      };
      this.runtime.appState = new this.api.AppState();
      this.runtime.host.manage({
        capabilities: [this.api.selectRecipientCapability],
        waitForPresentation: true,
        onRequest: (event) => this.actions.swb_receiveRecipient(event),
        onCancel: (event) => this.actions.swb_cancelRecipientRequest(event),
        onFocus: () => {
          if (this.runtime.recipientRequest) {
            this.container
              .querySelector(
                '.swb-recipient-picker [data-simply-command=solidPeopleToggleSearch]'
              )
              ?.focus();
          }
        },
        getState: (...args) => this.actions.captureState(...args),
        restoreState: (...args) => this.actions.restoreState(...args)
      });
      if (location.hash.startsWith('#solid-person/')) {
        await this.actions.solidPeopleRoute();
      }
    },
    captureState() {
      const state = this.runtime.appState;
      state.set(this.api.apps + 'selected', this.runtime.selected, 'iri');
      const search = this.data.peopleModel.state.options.search;
      state.set(this.api.apps + 'filter', search);
      const draft = this.runtime.widget.draft();
      const entry = this.runtime.solidPeopleEditingSource;
      state.set(
        this.api.apps + 'editingSource',
        draft && entry ? entry.book?.url || 'urn:solid-people:device' : null,
        'iri'
      );
      this.api.writeDraft(state, draft);
      this.actions.solidPeopleWritePropertyDraft(state, draft);
      return state.snapshot();
    },
    async restoreState(snapshot) {
      const state = this.runtime.appState;
      state.restore(snapshot);
      const search = state.read(this.api.apps + 'filter');
      this.actions.solidPeopleSetSearchOpen(false, Boolean(search));
      this.actions.setSearch(search);
      await this.actions.selectContact(
        state.read(this.api.apps + 'selected', 'iri') || null
      );
      const draft = this.api.readDraft(state);
      const origin = state.read(this.api.apps + 'editingSource', 'iri');
      if (draft && origin) {
        const sources = [...this.runtime.solidPeopleEditSources];
        const match = sources.find(
          ([, entry]) =>
            entry.node?.id === draft.subject &&
            (entry.book?.url || 'urn:solid-people:device') === origin
        );
        if (!match) {
          this.runtime.host.message(
            'Open the original address book to resume this edit.'
          );
          return;
        }
        this.commands.call('solidPeopleEditSource', null, match[0]);
      }
      this.runtime.widget.restoreDraft(draft);
      if (draft) {
        this.actions.solidPeopleRestorePropertyDraft(state);
      }
    },
    cleanup() {
      this.actions.solidPeopleFlushDrafts();
      window.removeEventListener(
        'pagehide',
        this.actions.solidPeopleFlushDrafts
      );
      document.removeEventListener(
        'visibilitychange',
        this.actions.solidPeopleFlushDrafts
      );
      window.removeEventListener('online', this.runtime.solidPeopleRetry);
      this.actions.solidPeopleClearPhotos();
      this.runtime.widget.destroy();
      simply.destroy(this.runtime.emptyListEffect);
      this.data.peopleModel.destroy();
    }
  }
};

const vcardOrganization = 'http://www.w3.org/2006/vcard/ns#Organization';

// The organisation names of a person, one per line.
function organizationNames(text) {
  return String(text || '')
    .split('\n')
    .map((name) => name.trim())
    .filter(Boolean);
}

// An identifier is never a name. An earlier build could save an
// organisation's urn or URL as its name; such names are dropped.
function isIdentifier(name) {
  return /^(urn:|https?:\/\/)/iu.test(name.trim());
}

function sameName(left, right) {
  return (
    left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase()
  );
}

function isOrganization(node) {
  return []
    .concat(node.a || [])
    .some((type) => (type.id || type) === vcardOrganization);
}

// A linked organisation is known by its record, a text-only one by its name.
function rowKey(row) {
  return row.id ? 'id:' + row.id : 'name:' + row.label.toLocaleLowerCase();
}

const solidPeopleOrganizations = {
  behaviors: {
    solidPeopleOrganizationInput(input) {
      const openList = () => {
        this.actions.solidPeopleFilterOrgSuggestions(input.value, true);
        this.actions.solidPeopleEnsureKnownOrganizations?.();
      };
      const onFocusOut = (event) => {
        const list = input
          .closest('.solid-people-org-field')
          ?.querySelector('.solid-people-org-suggestions');
        if (event.relatedTarget && list?.contains(event.relatedTarget)) {
          return;
        }
        this.actions.solidPeopleCloseOrgSuggestions();
      };
      const onKeyDown = (event) => {
        const items = this.data.solidPeopleOrganizationSuggestions || [];
        const isOpen =
          this.data.solidPeopleOrgListVisibility?.hidden === null &&
          items.length > 0;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          event.stopPropagation();
          if (!isOpen) {
            this.actions.solidPeopleFilterOrgSuggestions(input.value, true);
            if ((this.data.solidPeopleOrganizationSuggestions || []).length) {
              this.actions.solidPeopleSetOrgActive(0, input);
            }
            return;
          }
          const next =
            ((this.runtime.solidPeopleOrgActiveIndex ?? -1) + 1) % items.length;
          this.actions.solidPeopleSetOrgActive(next, input);
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          event.stopPropagation();
          if (!isOpen) {
            return;
          }
          const current = this.runtime.solidPeopleOrgActiveIndex ?? 0;
          const next = (current - 1 + items.length) % items.length;
          this.actions.solidPeopleSetOrgActive(next, input);
          return;
        }
        if (event.key === 'Enter') {
          const active = this.runtime.solidPeopleOrgActiveIndex ?? -1;
          if (isOpen && active >= 0 && items[active]) {
            event.preventDefault();
            event.stopPropagation();
            this.actions.solidPeopleApplyOrgSuggestion(items[active], input);
            return;
          }
          if (input.value.trim()) {
            event.preventDefault();
            event.stopPropagation();
            this.actions.solidPeopleApplyOrgSuggestion(
              { id: '', label: input.value.trim() },
              input
            );
          }
          return;
        }
        if (event.key === 'Tab') {
          // Tab leaves the field for the next control; only the arrow keys
          // move through the suggestions.
          this.actions.solidPeopleCloseOrgSuggestions();
          return;
        }
        if (event.key === 'Escape' && isOpen) {
          event.preventDefault();
          event.stopPropagation();
          this.actions.solidPeopleCloseOrgSuggestions();
        }
      };
      input.addEventListener('focus', openList);
      input.addEventListener('click', openList);
      input.addEventListener('focusout', onFocusOut);
      input.addEventListener('keydown', onKeyDown);
      return () => {
        input.removeEventListener('focus', openList);
        input.removeEventListener('click', openList);
        input.removeEventListener('focusout', onFocusOut);
        input.removeEventListener('keydown', onKeyDown);
      };
    }
  },
  actions: {
    solidPeopleKnownOrganizations() {
      const entries = this.actions.solidPeopleEntries();
      const orgs = [];
      const seenNames = new Set();
      for (const entry of entries) {
        if (!isOrganization(entry.node)) {
          continue;
        }
        const label = this.actions.solidPeopleOrganizationName(entry.node);
        if (!label) {
          continue;
        }
        seenNames.add(label.toLocaleLowerCase());
        orgs.push({
          key: 'id:' + entry.node.id,
          id: entry.node.id,
          label
        });
      }
      for (const entry of entries) {
        const names = organizationNames(
          this.api.readProfile(entry.node).organization
        );
        for (const name of names) {
          const lower = name.toLocaleLowerCase();
          if (isIdentifier(name) || seenNames.has(lower)) {
            continue;
          }
          seenNames.add(lower);
          orgs.push({ key: 'name:' + lower, id: '', label: name });
        }
      }
      orgs.sort((left, right) => left.label.localeCompare(right.label));
      return orgs;
    },
    async solidPeopleEnsureKnownOrganizations() {
      const session = this.runtime.host?.session;
      if (!navigator.onLine || !session || session.disconnected) {
        return;
      }
      if (this.runtime.solidPeopleOrgScan) {
        return this.runtime.solidPeopleOrgScan;
      }
      const uncached = this.actions
        .solidPeopleEntries()
        .filter((entry) => entry.book && !entry.book.cards.has(entry.node.id));
      if (!uncached.length) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const scan = (async () => {
        for (let start = 0; start < uncached.length; start += 4) {
          if (
            scope !== this.actions.solidPeopleFilterKey() ||
            session !== this.runtime.host?.session
          ) {
            return;
          }
          await Promise.all(
            uncached.slice(start, start + 4).map((entry) =>
              entry.book.card(entry.node.id, session).catch(() => {})
            )
          );
        }
        if (
          scope === this.actions.solidPeopleFilterKey() &&
          this.data.solidPeopleOrgListVisibility?.hidden === null
        ) {
          const input = this.container?.querySelector('#solid-people-org-input');
          this.actions.solidPeopleFilterOrgSuggestions(
            input?.value ?? this.data.solidPeopleOrgAddText ?? '',
            true
          );
        }
      })();
      this.runtime.solidPeopleOrgScan = scan;
      try {
        await scan;
      }
      finally {
        if (this.runtime.solidPeopleOrgScan === scan) {
          this.runtime.solidPeopleOrgScan = null;
        }
      }
    },
    solidPeopleFilterOrgSuggestions(query, open) {
      const needle = String(query || '').trim().toLocaleLowerCase();
      const all = this.actions.solidPeopleKnownOrganizations();
      const filtered = needle
        ? all
            .filter((item) => item.label.toLocaleLowerCase().includes(needle))
            .sort((left, right) => {
              const leftStarts = left.label
                .toLocaleLowerCase()
                .startsWith(needle);
              const rightStarts = right.label
                .toLocaleLowerCase()
                .startsWith(needle);
              if (leftStarts !== rightStarts) {
                return leftStarts ? -1 : 1;
              }
              return left.label.localeCompare(right.label);
            })
        : all;
      this.runtime.solidPeopleOrgActiveIndex = -1;
      this.data.solidPeopleOrganizationSuggestions = filtered.map(
        (item, index) => ({
          ...item,
          option: {
            id: 'solid-people-org-opt-' + index,
            'aria-selected': 'false'
          }
        })
      );
      const show = Boolean(open && filtered.length);
      this.data.solidPeopleOrgListVisibility = { hidden: show ? null : '' };
      const input = this.container?.querySelector?.('#solid-people-org-input');
      if (input) {
        input.setAttribute('aria-expanded', String(show));
        input.removeAttribute('aria-activedescendant');
      }
    },
    solidPeopleSetOrgActive(index, input) {
      const items = this.data.solidPeopleOrganizationSuggestions || [];
      this.runtime.solidPeopleOrgActiveIndex = index;
      this.data.solidPeopleOrganizationSuggestions = items.map((item, i) => ({
        ...item,
        option: {
          ...item.option,
          'aria-selected': String(i === index)
        }
      }));
      if (input && items[index]) {
        input.setAttribute('aria-activedescendant', items[index].option.id);
      }
    },
    solidPeopleCloseOrgSuggestions() {
      this.runtime.solidPeopleOrgActiveIndex = -1;
      this.data.solidPeopleOrgListVisibility = { hidden: '' };
      const input = this.container?.querySelector?.('#solid-people-org-input');
      if (input) {
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
      }
    },
    // Choosing a suggestion, or pressing Enter on a typed name, adds it as
    // an organisation row and empties the field for the next one.
    solidPeopleApplyOrgSuggestion(item, input) {
      this.data.solidPeopleOrgAddText = '';
      if (input) {
        input.value = '';
      }
      this.actions.solidPeopleCloseOrgSuggestions();
      this.actions.solidPeopleAddOrganizationRow({
        id: item.id,
        label: item.label
      });
      input?.focus({ preventScroll: true });
    },
    // The saved name of an organisation, or '' when it has none. Never an
    // identifier: people should not see a urn or URL as a name.
    solidPeopleOrganizationName(node) {
      const name = (this.api.readProfile(node).name || '').trim();
      return isIdentifier(name) ? '' : name;
    },
    // The record of a linked organisation: from the listed address books,
    // or from an open address book hidden by the filter, or the device.
    solidPeopleOrganizationNode(id) {
      const entry = this.actions
        .solidPeopleEntries()
        .find((item) => item.node.id === id);
      if (entry) {
        return entry.node;
      }
      const books = [
        this.runtime.linkedBook,
        ...(this.runtime.solidPeopleExtraBooks?.values() || [])
      ].filter(Boolean);
      for (const book of books) {
        const node = book.cards.get(id) || book.members.get(id);
        if (node) {
          return node;
        }
      }
      return this.runtime.store?.collection?.get(id) || null;
    },
    // Incorrect organisation links, removed on Done:
    // - to an organisation that no longer exists. A urn: identity names a
    //   record of the Device address book on this device, so when no open
    //   or hidden address book holds it, the record was deleted. Links to
    //   the Pod are kept: their card may only be out of reach right now.
    // - to an organisation whose name is an identifier. An earlier build
    //   could create such a record from an identifier it showed as a name.
    solidPeopleMissingOrganizations(subject) {
      const store = this.runtime.store;
      const books = [
        this.runtime.linkedBook,
        ...(this.runtime.solidPeopleExtraBooks?.values() || [])
      ].filter(Boolean);
      const deleted = (id) =>
        Boolean(store?.collection) &&
        id.startsWith('urn:') &&
        !store.collection.get(id) &&
        !books.some((book) => book.members.has(id));
      const namedByIdentifier = (id) => {
        const node = this.actions.solidPeopleOrganizationNode(id);
        return Boolean(
          node && isIdentifier(this.api.readProfile(node).name || '')
        );
      };
      return this.api
        .organizationLinks(subject)
        .filter((id) => deleted(id) || namedByIdentifier(id));
    },
    // One row per organisation of the person: each linked organisation,
    // then each saved name that no linked organisation carries.
    solidPeopleOrganizationEditRows(subject) {
      const rows = [];
      for (const id of this.api.organizationLinks(subject)) {
        const node = this.actions.solidPeopleOrganizationNode(id);
        const label = node ? this.actions.solidPeopleOrganizationName(node) : '';
        // Organisations are shown by name only. A link without a name is
        // left out; see solidPeopleMissingOrganizations for removal.
        if (label) {
          rows.push({ id, label });
        }
      }
      const saved = organizationNames(this.api.readProfile(subject).organization);
      for (const name of saved) {
        if (isIdentifier(name)) {
          continue;
        }
        if (!rows.some((row) => sameName(row.label, name))) {
          rows.push({ id: '', label: name });
        }
      }
      return rows;
    },
    // Shows the organisation rows when editing starts or a draft returns.
    // A restored draft keeps its names; a name the person already had keeps
    // its link.
    solidPeopleShowOrganizationRows(values) {
      const subject = this.runtime.profile.subject;
      const start = subject
        ? this.actions.solidPeopleOrganizationEditRows(subject)
        : [];
      this.runtime.solidPeopleOrgStart = start;
      this.runtime.solidPeopleOrgPendingRow = null;
      this.data.solidPeopleOrgAddText = '';
      // An identifier is never restored as a name, also not from a draft
      // remembered by an earlier build.
      const draftList = organizationNames(values.organization).filter(
        (name) => !isIdentifier(name)
      );
      const draftNames = draftList.join('\n');
      const savedText = subject
        ? this.api.readProfile(subject).organization
        : '';
      const unchanged = [savedText, start.map((row) => row.label).join('\n')]
        .map((text) =>
          organizationNames(text)
            .filter((name) => !isIdentifier(name))
            .join('\n')
        )
        .includes(draftNames);
      const rows = unchanged
        ? start
        : draftList.map(
            (name) =>
              start.find((row) => sameName(row.label, name)) || {
                id: '',
                label: name
              }
          );
      this.actions.solidPeopleSetOrganizationRows(rows, { saveDraft: false });
    },
    solidPeopleSetOrganizationRows(rows, { saveDraft = true } = {}) {
      this.data.solidPeopleOrganizationRows = rows.map((row) => ({
        key: rowKey(row),
        id: row.id,
        label: row.label,
        remove: { 'aria-label': 'Remove organisation ' + row.label }
      }));
      if (saveDraft) {
        this.actions.solidPeopleSaveOrganizationDraft();
      }
    },
    // The draft keeps every organisation name, also one still being typed,
    // so reloading the page restores the edit.
    solidPeopleSaveOrganizationDraft() {
      const names = (this.data.solidPeopleOrganizationRows || []).map(
        (row) => row.label
      );
      const typed = (this.data.solidPeopleOrgAddText || '').trim();
      if (typed) {
        names.push(typed);
      }
      this.actions.profileUpdateDraft('organization', names.join('\n'));
    },
    // Adds an organisation unless it is listed already. A linked
    // organisation takes the place of a text-only row with its name.
    solidPeopleAddOrganizationRow(row) {
      if (isIdentifier(row.label)) {
        this.runtime.host?.notify?.('Enter the name of the organisation.');
        return false;
      }
      const rows = this.data.solidPeopleOrganizationRows || [];
      let next;
      if (row.id) {
        if (rows.some((item) => item.id === row.id)) {
          return this.actions.solidPeopleAlreadyListed(row.label);
        }
        const plain = rows.find(
          (item) => !item.id && sameName(item.label, row.label)
        );
        next = plain
          ? rows.map((item) => (item === plain ? row : item))
          : [...rows, row];
      }
      else {
        if (rows.some((item) => sameName(item.label, row.label))) {
          return this.actions.solidPeopleAlreadyListed(row.label);
        }
        next = [...rows, row];
      }
      this.actions.solidPeopleSetOrganizationRows(next);
      return true;
    },
    solidPeopleAlreadyListed(label) {
      this.runtime.host?.notify?.(label + ' is already listed.');
      return false;
    },
    async solidPeopleLoadMembers(id) {
      const scope = this.actions.solidPeopleFilterKey();
      const session = this.runtime.host.session;
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        session === this.runtime.host.session &&
        id === this.runtime.selected;
      const entries = this.actions
        .solidPeopleEntries()
        .filter((entry) => entry.book && !entry.book.cards.has(entry.node.id));
      this.data.solidPeopleMemberStatus = entries.length
        ? 'Looking for people in the available address books…'
        : '';
      let unavailable = 0;
      for (let start = 0; start < entries.length && current(); start += 4) {
        await Promise.all(
          entries.slice(start, start + 4).map(async (entry) => {
            try {
              await entry.book.card(
                entry.node.id,
                navigator.onLine && !session?.disconnected ? session : null
              );
            }
            catch (error) {
              unavailable++;
              if (error.code !== 'uncached' && current()) {
                this.runtime.host.message(error);
              }
            }
          })
        );
      }
      if (current()) {
        this.actions.refreshPeople();
        this.actions.solidPeopleRelationships(id);
        this.data.solidPeopleMemberStatus = unavailable
          ? 'Some cards are unavailable. This list may be incomplete.'
          : '';
      }
    },
    // On Done: link the listed organisations and unlink removed ones. A new
    // name links to the one organisation with that name, asks which one when
    // there are several, or becomes a new organisation.
    async solidPeopleCommitOrganization() {
      const source = this.runtime.solidPeopleEditingSource;
      const draft = this.runtime.widget.draft();
      if (!source || !draft || draft.subject !== source.node.id) {
        return;
      }
      // A name left in the add field counts as added.
      const typed = (this.data.solidPeopleOrgAddText || '').trim();
      if (typed) {
        this.data.solidPeopleOrgAddText = '';
        this.actions.solidPeopleAddOrganizationRow({ id: '', label: typed });
      }
      const start = this.runtime.solidPeopleOrgStart || [];
      const rows = this.data.solidPeopleOrganizationRows || [];
      const subject = this.runtime.profile.subject;
      const missing = subject
        ? this.actions.solidPeopleMissingOrganizations(subject)
        : [];
      // Names that are identifiers, saved by an earlier build, are removed.
      const savedNames = subject
        ? organizationNames(this.api.readProfile(subject).organization)
        : [];
      const startKeys = start.map(rowKey);
      const changed =
        missing.length > 0 ||
        savedNames.some(isIdentifier) ||
        rows.length !== start.length ||
        rows.some((row) => !startKeys.includes(rowKey(row)));
      if (!changed) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const store = this.runtime.store;
      const key =
        scope +
        ':organizations:' +
        JSON.stringify([
          source.book?.url || '',
          source.node.id,
          rows.map(rowKey)
        ]);
      const pending = (this.runtime.solidPeopleOrganizationSaves ||= new Map());
      if (pending.has(key)) {
        return pending.get(key);
      }
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        source === this.runtime.solidPeopleEditingSource;
      const save = async () => {
        const entries = this.actions.solidPeopleEntries();
        const startNames = start
          .filter((row) => !row.id)
          .map((row) => row.label.toLocaleLowerCase());
        const resolved = [];
        for (const [index, row] of rows.entries()) {
          if (row.id || startNames.includes(row.label.toLocaleLowerCase())) {
            resolved.push({ id: row.id, label: row.label });
            continue;
          }
          const matches = this.actions.solidPeopleUniqueOrganizations(
            entries.filter(
              (entry) =>
                isOrganization(entry.node) &&
                sameName(
                  this.actions.solidPeopleOrganizationName(entry.node),
                  row.label
                )
            )
          );
          if (matches.length > 1) {
            if (current()) {
              this.actions.solidPeopleSetOrganizationRows(
                [...resolved, ...rows.slice(index)],
                { saveDraft: false }
              );
              this.runtime.solidPeopleOrgPendingRow = rowKey(row);
              await this.actions.solidPeopleShowOrganizationChoices(
                matches,
                'Several organisations are called “' +
                  row.label +
                  '”. Choose the right one, or add a new one.',
                { finishEditing: true, name: row.label }
              );
            }
            return;
          }
          if (matches.length === 1) {
            resolved.push({ id: matches[0].id, label: matches[0].label });
            continue;
          }
          const id = await this.actions.solidPeopleCreateOrganizationRecord(
            source,
            row.label,
            scope
          );
          resolved.push({ id, label: row.label });
        }
        const listed = resolved.filter((row) => row.id).map((row) => row.id);
        const removed = [
          ...start
            .filter((row) => row.id && !listed.includes(row.id))
            .map((row) => row.id),
          ...missing
        ];
        await this.actions.solidPeopleStoreOrganizations(
          source,
          resolved,
          removed,
          store
        );
        if (current()) {
          this.runtime.solidPeopleOrgStart = resolved;
          this.actions.solidPeopleSetOrganizationRows(resolved, {
            saveDraft: false
          });
        }
        if (scope === this.actions.solidPeopleFilterKey()) {
          this.actions.refreshPeople();
          if (source.book) {
            this.actions.solidPeopleSyncBook(source.book);
          }
        }
      };
      const operation = (
        this.runtime.solidPeopleSaveQueue || Promise.resolve()
      ).then(save);
      pending.set(key, operation);
      // Retain the normal save queue after a reported failure; the local
      // creation identity and draft remain available for an explicit retry.
      this.runtime.solidPeopleSaveQueue = operation.catch(() => {});
      try {
        await operation;
      }
      finally {
        pending.delete(key);
      }
    },
    // Creates the organisation record for a new name. The creation identity
    // is remembered before the write, so a retry after a failed link, even
    // after a reload, finds the same record instead of creating another.
    async solidPeopleCreateOrganizationRecord(source, name, scope) {
      const store = this.runtime.store;
      const key =
        scope +
        ':organization:' +
        JSON.stringify([source.book?.url || '', source.node.id, name]);
      const state = new this.api.AppState();
      const saved = localStorage.getItem(key);
      if (saved) {
        state.restore({ turtle: saved });
      }
      let creationKey = state.read(this.api.apps + 'creationKey');
      if (!creationKey) {
        creationKey = crypto.randomUUID();
        state.set(this.api.apps + 'creationKey', creationKey);
        localStorage.setItem(key, state.snapshot().turtle);
      }
      if (source.book) {
        return source.book.createCard(
          this.api.newBookCard(name, 'Organization', creationKey)
        );
      }
      const id = 'urn:uuid:' + creationKey;
      if (!store.collection.get(id)) {
        await store.collection.create({
          id,
          a: this.api.prefixes.vcard + 'Organization',
          vcard$fn: name,
          dcterms$modified: new Date().toISOString()
        });
      }
      return id;
    },
    // Saves the organisation names and links of the person being edited.
    // removed: the organisations the user took off the list.
    async solidPeopleStoreOrganizations(source, rows, removed, store) {
      const edits = {
        organization: rows.map((row) => row.label).join('\n'),
        organizationLinks: rows.filter((row) => row.id).map((row) => row.id),
        replacedOrganizations: removed
      };
      if (source.book) {
        await source.book.stageCard(source.node.id, edits);
      }
      else {
        const node = store.collection.get(source.node.id);
        this.api.applyProfileEdits(node, { organization: edits.organization });
        this.api.applyOrganizationLinks(
          node,
          edits.organizationLinks,
          removed
        );
        node.dcterms$modified = new Date().toISOString();
        await store.collection.save(node);
      }
    },
    // A choice from the organisation dialog. While Done waits for it, it
    // settles the ambiguous row; otherwise it adds a row. Saving happens on
    // Done.
    async solidPeopleUseOrganization(id, label) {
      const pendingRow = this.runtime.solidPeopleOrgPendingRow;
      this.runtime.solidPeopleOrgPendingRow = null;
      if (pendingRow) {
        const rows = this.data.solidPeopleOrganizationRows || [];
        this.actions.solidPeopleSetOrganizationRows(
          rows.some((row) => row.id === id)
            ? rows.filter((row) => row.key !== pendingRow)
            : rows.map((row) =>
                row.key === pendingRow ? { id, label } : row
              )
        );
      }
      else {
        this.data.solidPeopleOrgAddText = '';
        this.actions.solidPeopleAddOrganizationRow({ id, label });
      }
      this.actions.refreshPeople();
      await this.actions.solidCloseDialog(
        this.container.querySelector('.solid-people-organization-dialog')
      );
      if (this.runtime.solidPeopleFinishAfterOrganization) {
        this.runtime.solidPeopleFinishAfterOrganization = false;
        await this.commands.call('solidPeopleDone');
      }
      else {
        this.container
          .querySelector('#solid-people-org-input')
          ?.focus({ preventScroll: true });
      }
    },
    solidPeopleRelationships(id) {
      const entries = this.actions.solidPeopleEntries();
      const sources = this.runtime.solidPeopleSources.get(id) || [];
      const ids = new Set(
        sources.flatMap((entry) => this.api.organizationLinks(entry.node))
      );
      const members = new Map();
      for (const entry of sources) {
        for (const member of this.api.organizationMembers(
          entry.node,
          entries
        )) {
          members.set(member.node.id, member);
        }
      }
      const rows = (selected, label) =>
        selected.map((entry) => ({
          label: label(entry.node),
          role: this.api.readProfile(entry.node).role,
          link: {
            href: this.actions.solidPeopleHref(
              entry.node.id,
              entry.book?.url || ''
            ),
            'data-person-id': entry.node.id
          }
        }));
      this.data.solidPeopleOrganizations = rows(
        entries.filter(
          (entry) =>
            ids.has(entry.node.id) &&
            this.actions.solidPeopleOrganizationName(entry.node)
        ),
        (node) => this.actions.solidPeopleOrganizationName(node)
      );
      this.data.solidPeopleMembers = rows([...members.values()], (node) =>
        this.api.profileLabel(node)
      );
      const organization = sources.some(
        (entry) => this.actions.contactRow(entry.node).kind === 'organisation'
      );
      this.data.solidPeopleMemberSection = {
        hidden: organization || members.size ? null : ''
      };
      this.data.solidPeopleMemberStatus =
        organization && !members.size
          ? 'No linked people in the loaded cards.'
          : '';
    },
    // An organisation can be listed by several open address books. Offer
    // each record once. Its note names the address book and counts linked
    // people, so organisations with the same name can be told apart.
    solidPeopleUniqueOrganizations(entries) {
      const everyone = this.actions.solidPeopleEntries();
      const choices = new Map();
      for (const entry of entries) {
        const label = this.actions.solidPeopleOrganizationName(entry.node);
        if (!label || choices.has(entry.node.id)) {
          continue;
        }
        const people = new Set(
          this.api
            .organizationMembers(entry.node, everyone)
            .map((member) => member.node.id)
        ).size;
        const linked =
          people === 1 ? '1 person linked' : people + ' people linked';
        choices.set(entry.node.id, {
          id: entry.node.id,
          label,
          book: [entry.label, linked].filter(Boolean).join(' · ')
        });
      }
      return [...choices.values()];
    },
    // finishEditing: the user pressed Done, so a choice also ends editing.
    // name: the name a new organisation would get.
    async solidPeopleShowOrganizationChoices(
      choices,
      intro,
      { finishEditing = false, name = '' } = {}
    ) {
      this.runtime.solidPeopleFinishAfterOrganization = finishEditing;
      if (!finishEditing) {
        this.runtime.solidPeopleOrgPendingRow = null;
      }
      this.runtime.newContactKey = crypto.randomUUID();
      this.data.solidPeopleOrganizationName = name;
      this.data.solidPeopleOrganizationIntro = intro;
      this.data.solidPeopleOrganizationCreate = {
        hidden: name ? null : '',
        'aria-label': 'new organisation “' + name + '”'
      };
      this.data.solidPeopleOrganizationChoices = choices;
      await this.actions.solidOpenDialog(
        this.container.querySelector('.solid-people-organization-dialog')
      );
    }
  },
  commands: {
    solidPeopleOrganizationChanged(input) {
      this.data.solidPeopleOrgAddText = input.value;
      this.actions.solidPeopleSaveOrganizationDraft();
      this.actions.solidPeopleFilterOrgSuggestions(input.value, true);
    },
    solidPeoplePickOrganization(button, key) {
      const item = (this.data.solidPeopleOrganizationSuggestions || []).find(
        (entry) => entry.key === key
      );
      if (!item) {
        return;
      }
      const input = button
        .closest('.solid-people-org-field')
        ?.querySelector('#solid-people-org-input');
      this.actions.solidPeopleApplyOrgSuggestion(item, input);
    },
    solidPeopleRemoveOrganization(_button, key) {
      const rows = this.data.solidPeopleOrganizationRows || [];
      const removed = rows.find((row) => row.key === key);
      this.actions.solidPeopleSetOrganizationRows(
        rows.filter((row) => row.key !== key)
      );
      if (removed) {
        this.runtime.host?.notify?.(removed.label + ' removed.');
      }
      // The removed button is gone; continue in the add field.
      this.container
        .querySelector('#solid-people-org-input')
        ?.focus({ preventScroll: true });
    },
    async solidPeopleOfferOrganization() {
      const name = (this.data.solidPeopleOrgAddText || '').trim();
      const listed = (this.data.solidPeopleOrganizationRows || []).map(
        (row) => row.id
      );
      const choices = this.actions.solidPeopleUniqueOrganizations(
        this.actions
          .solidPeopleEntries()
          .filter(
            (entry) =>
              isOrganization(entry.node) && !listed.includes(entry.node.id)
          )
      );
      await this.actions.solidPeopleShowOrganizationChoices(
        choices,
        name
          ? 'Choose an organisation to add, or add “' + name + '” as a new one.'
          : 'Choose an organisation to add.',
        { name }
      );
    },
    solidPeopleSelectOrganization(_button, id) {
      const entry = this.actions
        .solidPeopleEntries()
        .find((item) => item.node.id === id);
      if (entry) {
        return this.actions.solidPeopleUseOrganization(
          id,
          this.actions.solidPeopleOrganizationName(entry.node)
        );
      }
    },
    solidPeopleCreateOrganization() {
      return this.runtime.host.run(async () => {
        const source = this.runtime.solidPeopleEditingSource;
        const selected = this.runtime.selected;
        const name = this.data.solidPeopleOrganizationName;
        const id = await this.actions.addContact(
          name,
          'Organization',
          source.book,
          false
        );
        if (
          selected === this.runtime.selected &&
          source === this.runtime.solidPeopleEditingSource
        ) {
          await this.actions.solidPeopleUseOrganization(id, name);
        }
      });
    }
  }
};

var componentSources0 = { "swbPeopleZoom": { url: new URL('../../authoring/people-zoom-swbPeopleZoom.entries-YoBrS_CC.js', import.meta.url).href } };

var componentSources1 = { "solidPeopleEditor": { url: new URL('../../authoring/people-editor-solidPeopleEditor.entries-BgTd88Hf.js', import.meta.url).href } };

var componentSources2 = { "solidPeopleProperties": { url: new URL('../../authoring/people-properties-solidPeopleProperties.entries-BLvCG2SX.js', import.meta.url).href } };

var componentSources3 = { "solidPeopleBooks": { url: new URL('../../authoring/people-books-solidPeopleBooks.entries-DZPngO-J.js', import.meta.url).href } };

var componentSources4 = { "solidPeopleNavigation": { url: new URL('../../authoring/people-navigation-solidPeopleNavigation.entries-BQouHf-c.js', import.meta.url).href } };

var componentSources5 = { "swbBookGroups": { url: new URL('../../authoring/book-groups-swbBookGroups.entries-ByodihxL.js', import.meta.url).href } };

var componentSources6 = { "swbPhoneImport": { url: new URL('../../authoring/phone-import-swbPhoneImport.entries-D1-g82jV.js', import.meta.url).href } };

var componentSources7 = { "swbRecipientPicker": { url: new URL('../../authoring/recipient-picker-swbRecipientPicker.entries-CZ_Nr6-M.js', import.meta.url).href } };

var componentSources8 = { "solidPeopleList": { url: new URL('../../authoring/contact-list-solidPeopleList.entries-DEtLYtow.js', import.meta.url).href } };

var componentSources9 = { "solidPeopleEditing": { url: new URL('../../authoring/contact-editing-solidPeopleEditing.entries-BzrO0jXi.js', import.meta.url).href } };

var componentSources10 = { "solidPeopleSession": { url: new URL('../../authoring/contact-session-solidPeopleSession.entries-7GNGYADR.js', import.meta.url).href } };

var componentSources13 = { "solidPeopleOrganizations": { url: new URL('../../authoring/people-organizations-solidPeopleOrganizations.entries-P5oFcwau.js', import.meta.url).href } };

var sources = { "swbPeopleZoom": componentSources0["swbPeopleZoom"], "solidPeopleEditor": componentSources1["solidPeopleEditor"], "solidPeopleProperties": componentSources2["solidPeopleProperties"], "solidPeopleBooks": componentSources3["solidPeopleBooks"], "solidPeopleNavigation": componentSources4["solidPeopleNavigation"], "swbBookGroups": componentSources5["swbBookGroups"], "swbPhoneImport": componentSources6["swbPhoneImport"], "swbRecipientPicker": componentSources7["swbRecipientPicker"], "solidPeopleList": componentSources8["solidPeopleList"], "solidPeopleEditing": componentSources9["solidPeopleEditing"], "solidPeopleSession": componentSources10["solidPeopleSession"], "solidDialog": componentSources4$1["solidDialog"], "solidDropdown": componentSources4$1["solidDropdown"], "solidListDetails": componentSources4$1["solidListDetails"], "solidToolbar": componentSources4$1["solidToolbar"], "solidPeopleOrganizations": componentSources13["solidPeopleOrganizations"] };

var collectionSource = new URL('../../authoring/collection.module-source-BQxsyRkI.js', import.meta.url).href;

const host = shell({
  toastMessages: true,
  errorToasts: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main,
  components: {
    solidConfirm,
    solidDialog,
    solidListDetails: { ...solidListDetails, styles: {} },
    solidToolbar,
    ...profileComponents,
    swbBookGroups,
    swbPhoneImport,
    solidPeopleList,
    swbPeopleZoom,
    solidPeopleEditor,
    solidPeopleProperties,
    solidPeopleNavigation,
    solidPeopleBooks,
    solidPeopleOrganizations,
    solidPeopleEditing,
    solidPeopleSession,
    swbRecipientPicker
  },
  data: {
    swb_recipientPicker: { hidden: '' },
    swb_contactEditor: { hidden: host.task ? '' : null },
    swb_recipientUse: { disabled: '' },
    swb_recipientSource: '',
    swb_recipientRequester: '',
    swb_recipientSelected: '',
    swb_recipientDescription: '',
    swb_recipientCard: { hidden: null },
    swb_recipientWebIds: [],
    swb_recipientHeading: 'Select a recipient',
    swb_recipientDisclosure: '',
    swb_letterGroups: [],
    swb_zoomVisibility: { hidden: '' },
    swb_zoomPanel: { hidden: '' },
    solidPeopleIndexTiles: [],
    swb_importRows: [],
    swb_importBusy: { disabled: null },
    swb_importStatus: '',
    swb_importLinkedLabel: '',
    swb_importLinkedOption: { disabled: '' },
    swb_bookName: 'Device address book',
    swb_bookError: '',
    swb_registeredBooks: [],
    swb_registeredContacts: [],
    swb_registeredContactVisibility: { hidden: '' },
    swb_discoveryStatus: '',
    swb_groupError: '',
    swb_memberships: [],
    swb_affectedGroups: [],
    swb_localBookActions: { hidden: null },
    swb_linkedBookActions: { hidden: '' },
    swb_recipientStatus: 'Waiting for a recipient request…',
    profile: profileDefaults(),
    solidConfirm: {
      context: '',
      title: '',
      message: '',
      detail: '',
      detailState: { hidden: '' },
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      accept: {
        class: 'solid-button solid-button-primary solid-confirm-accept'
      }
    },
    solidPeopleContactGroups: [],
    solidPeopleOrganizationSuggestions: [],
    solidPeopleOrgListVisibility: { hidden: '' },
    solidPeoplePhotoLabel: 'add photo',
    peopleModel: null,
    empty: '',
    visibility: { hidden: '' }
  },
  api: {
    httpUrl,
    peoplePropertyDefinitions,
    groupPeople,
    mergedPerson,
    contactActions,
    named,
    stateRoot,
    contactKind,
    applyContactEdits,
    applyContactKinds,
    organizationLinks,
    organizationMembers,
    applyOrganizationLinks,
    applyPersonIdentity,
    recipientReview,
    newBookCard,
    parsePhoneContacts,
    importLinkedCard,
    importDeviceCard,
    createBookGroup,
    discoverContactCollections,
    loadRegisteredResource,
    configuredAddressBook,
    LinkedAddressBook,
    prepareBookChange,
    confirmBookChange,
    unsafeDocuments,
    selectRecipientCapability,
    recipientId,
    describeRecipient,
    openCollection,
    recoverCollection,
    isPerson,
    prefixes,
    AppState,
    apps,
    profileLabel,
    contactWebIds,
    contactListLabel,
    contactSortKey,
    readProfile,
    applyProfileEdits,
    validProfileInput,
    // The profile fields and the organisation links are replaced as a
    // whole when a device sync finds a newer copy.
    scalarPredicates: [...scalarPredicates, ...organizationLinkPredicates],
    profileView,
    writeDraft,
    readDraft
  },
  runtime: { host, selected: null, solidPeopleExtraBooks: new Map() }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, { ...profileSources, ...sources });
host.inspectApp = ui;
ui.definition.modules = {
  collection: {
    sourceUrl: collectionSource,
    origin: 'packages/solid-app-data/src/collection.mjs',
    dependencies: ['oldm', 'simply.solid', '@muze-labs/solid-workspace']
  }
};
await ui.actions.initialize();
ui.eventBindings.start();
ui.definition.instances = {
  account: host.view
};
window.solidPeople = {
  host,
  ui,
  get store() {
    return ui.runtime.store;
  }
};
globalThis.muzeSolidPeopleApp = ui;
//# sourceMappingURL=index.js.map
