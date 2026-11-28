import { many, valueAt, idOf, oldm } from '@muze-labs/solid-app-data';
import { StateGraph, named } from '@muze-labs/solid-app-data/state-rdf.mjs';
import { describeRecipient, readRecipient } from '@muze-labs/solid-app-data/recipient.mjs';
import { contactWebIds } from '@muze-labs/solid-profile';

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
      for (const alias of many(valueAt(source, 'http://www.w3.org/2002/07/owl#sameAs'))) {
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
export async function mergedPerson(id, entries) {
  const merged = new StateGraph('', id);
  for (const [index, entry] of entries.entries()) {
    const card = await describeRecipient(entry.node, entry.document);
    const graph = new StateGraph(card.description.turtle, entry.node.graph.baseURI);
    const blanks = new Map();
    function mapped(term) {
      if (term.termType === 'BlankNode') {
        if (!blanks.has(term.id)) {
          blanks.set(term.id, { termType: 'BlankNode', id: 's' + index + 'n' + blanks.size });
        }
        return blanks.get(term.id);
      }
      if (term.termType === 'NamedNode' && term.id === entry.node.id) {
        return named(id);
      }
      return term;
    }
    for (const quad of graph.quads) {
      merged.add(mapped(quad.subject), quad.predicate.id, mapped(quad.object));
    }
  }
  const result = { '@id': id, description: { turtle: merged.write() } };
  const { node } = await readRecipient(result);
  return { result, node };
}

export function contactActions(person, addresses, subject) {
  const mobile = new Set();
  const vcard = 'http://www.w3.org/2006/vcard/ns#';
  for (const entry of many(valueAt(subject, vcard + 'hasTelephone'))) {
    if (many(entry.a).map(idOf).includes(vcard + 'Cell')) {
      const values = valueAt(entry, vcard + 'value') ?? valueAt(entry, vcard + 'hasValue');
      for (const number of many(values)) {
        mobile.add(idOf(number).replace(/^tel:/i, ''));
      }
    }
  }
  const rows = [];
  const add = (label, value, href) => rows.push({ label, value, link: { href } });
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
      add('email', email, 'mailto:' + encodeURIComponent(email).replace('%40', '@'));
    }
  }
  for (const field of ['website', 'webId']) {
    for (const value of person[field].split('\n').filter(Boolean)) {
      if (URL.canParse(value)) {
        const url = new URL(value);
        if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
          add(field === 'website' ? 'visit website' : 'view public profile', value, url.href);
        }
      }
    }
  }
  for (const address of addresses) {
    if (address.street || address.city || address.postalCode) {
      add('map', address.label,
        'https://www.openstreetmap.org/search?query=' + encodeURIComponent(address.label));
    }
  }
  return rows;
}
