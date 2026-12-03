import { many, valueAt, idOf, oldm, prefixes } from '@muze-labs/solid-app-data';
import {
  StateGraph,
  named,
  ownedQuads
} from '@muze-labs/solid-app-data/state-rdf.mjs';
import {
  describeRecipient,
  readRecipient
} from '@muze-labs/solid-app-data/recipient.mjs';
import { contactWebIds, fields, readProfile } from '@muze-labs/solid-profile';

// Names are search labels. Only an explicit identity joins two source cards.
export function groupPeople(entries) {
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
        if (alias instanceof oldm.NamedNode) {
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
export async function mergedPerson(id, entries, { display = false } = {}) {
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
          if (value instanceof oldm.NamedNode) {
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
    ? oldm
        .context({ prefixes })
        .parse(result.description.turtle, id, 'text/turtle')
        .get(id)
    : (await readRecipient(result)).node;
  return { result, node };
}

export function contactActions(person, addresses, subject, sources = []) {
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
export const organizationLinkPredicates = [
  'https://schema.org/',
  'http://schema.org/'
].flatMap((namespace) =>
  ['worksFor', 'memberOf'].map((property) => namespace + property)
);

// The reference's organisation relation is represented by an explicit IRI.
// Read both directions in existing data, including the demo's employee links.
export function organizationLinks(person) {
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
export function applyOrganizationLinks(person, listed = [], removed = []) {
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

export function organizationMembers(organization, entries) {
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

export function recipientReview(result) {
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

export function applyPersonIdentity(person, identity) {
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
