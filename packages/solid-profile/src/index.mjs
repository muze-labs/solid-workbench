import { nameFields, nameSubject, prepareNameEdits } from './names.mjs';
export { otherSavedNames } from './names.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import '@muze-labs/solid-app-data/oldm.mjs';
import { prefixes, valueAt, many, idOf } from '@muze-labs/solid-app-data';
import { prepareAddresses } from './addresses.mjs';
import {
  hasLiteralMetadata,
  requireSingleReference
} from './value-preservation.mjs';
export { readAddresses } from './addresses.mjs';
const v = prefixes.vcard,
  f = prefixes.foaf,
  s = prefixes.schema;
export const fields = [
  ...nameFields,
  {
    name: 'name',
    label: 'Name',
    predicates: [v + 'fn', f + 'name', s + 'name', 'http://schema.org/name']
  },
  {
    name: 'email',
    label: 'Email addresses',
    predicates: [v + 'hasEmail', f + 'mbox', s + 'email'],
    scheme: 'mailto:'
  },
  {
    name: 'phone',
    label: 'Phone numbers',
    predicates: [v + 'hasTelephone', s + 'telephone'],
    scheme: 'tel:'
  },
  {
    name: 'website',
    label: 'Websites',
    predicates: [v + 'url', f + 'homepage', s + 'url'],
    scheme: 'http'
  },
  {
    name: 'webId',
    label: 'WebID / public profile URL',
    predicates: [s + 'sameAs'],
    scheme: 'http'
  },
  {
    name: 'nickname',
    label: 'Nickname',
    predicates: [v + 'nickname', f + 'nick']
  },
  { name: 'birthday', label: 'Birthday', predicates: [v + 'bday'] },
  {
    name: 'subjectPronoun',
    label: 'Subject pronoun',
    predicates: ['http://www.w3.org/ns/solid/terms#preferredSubjectPronoun']
  },
  {
    name: 'objectPronoun',
    label: 'Object pronoun',
    predicates: ['http://www.w3.org/ns/solid/terms#preferredObjectPronoun']
  },
  {
    name: 'backgroundColor',
    label: 'Profile background color',
    predicates: ['http://www.w3.org/ns/solid/terms#profileBackgroundColor']
  },
  {
    name: 'highlightColor',
    label: 'Profile highlight color',
    predicates: ['http://www.w3.org/ns/solid/terms#profileHighlightColor']
  },
  {
    name: 'relativePronoun',
    label: 'Relative pronoun',
    predicates: ['http://www.w3.org/ns/solid/terms#preferredRelativePronoun']
  },
  {
    name: 'organization',
    label: 'Organization',
    predicates: [v + 'organization-name']
  },
  { name: 'role', label: 'Role', predicates: [v + 'role'] },
  {
    name: 'photos',
    label: 'Photo URLs',
    scheme: 'http',
    predicates: [v + 'hasPhoto', f + 'img', f + 'depiction']
  },
  {
    name: 'publicContacts',
    label: 'Public contacts',
    scheme: 'http',
    predicates: [f + 'knows']
  },
  { name: 'notes', label: 'Notes', predicates: [v + 'note', s + 'description'] }
];
// vCard allows one structured name (RFC 6350 section 6.2.2, cardinality *1).
// Declaring it scalar lets a device sync keep the newest name structure
// instead of adding the older copy beside it.
export const scalarPredicates = [
  ...fields.flatMap((field) => field.predicates),
  v + 'hasName'
];
function present(subject, field) {
  return (
    field.predicates.find(
      (predicate) => valueAt(subject, predicate) !== undefined
    ) || field.predicates[0]
  );
}
function structured(value, field) {
  return (
    (value instanceof oldm.BlankNode && !(value instanceof oldm.NamedNode)) ||
    valueAt(value, v + 'value') !== undefined ||
    valueAt(value, v + 'hasValue') !== undefined ||
    (value instanceof oldm.NamedNode &&
      field?.scheme &&
      field.scheme !== 'http' &&
      !value.id.toLowerCase().startsWith(field.scheme))
  );
}
function text(value, field, visited = new Set()) {
  if (visited.has(value)) {
    return '';
  }
  const nested = valueAt(value, v + 'value') ?? valueAt(value, v + 'hasValue');
  if (nested !== undefined) {
    const path = new Set(visited).add(value);
    return jaqt
      .from(many(nested))
      .select((item) => text(item, field, path))
      .where(Boolean)
      .toArray()
      .join('\n');
  }
  // An unresolved contact node is not an email address or telephone number.
  // It stays in the authoritative graph and cannot be flattened by editing.
  if (structured(value, field)) {
    return '';
  }
  const result = idOf(value);
  return field?.scheme &&
    field.scheme !== 'http' &&
    result.toLowerCase().startsWith(field.scheme)
    ? result.slice(field.scheme.length)
    : result;
}
export function readProfile(subject, definitions = fields) {
  const profile = Object.fromEntries(
    jaqt
      .from(definitions)
      .select((field) => [
        field.name,
        jaqt
          .from(
            many(
              valueAt(
                ['givenName', 'familyName'].includes(field.name)
                  ? nameSubject(subject)
                  : subject,
                present(subject, field)
              )
            )
          )
          .where((value) => field.name !== 'website' || !isWebIdEntry(value))
          .select((value) => text(value, field))
          .where(Boolean)
          .toArray()
          .join('\n')
      ])
      .toArray()
  );
  profile.webId = contactWebIds(subject).join('\n');
  return profile;
}

function isWebIdEntry(value) {
  return many(value?.a)
    .map(idOf)
    .includes(v + 'WebID');
}

// A contact card, a homepage and a person's WebID can have different IRIs.
export function contactWebIds(subject) {
  const identities = new Set();
  const values = many(valueAt(subject, s + 'sameAs'))
    .filter((value) => value instanceof oldm.NamedNode)
    .map(idOf);
  for (const entry of many(valueAt(subject, v + 'url'))) {
    if (isWebIdEntry(entry)) {
      // SolidOS also writes a URL string into this typed value node.
      values.push(...many(valueAt(entry, v + 'value')).map(idOf));
    }
  }
  for (const value of values) {
    const url = URL.parse(value);
    if (
      url &&
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    ) {
      identities.add(value);
    }
  }
  return [...identities];
}
export function profileLabel(subject) {
  return readProfile(subject).name || subject?.id || 'Unnamed person';
}
export function contactListLabel(node) {
  const formatted = readProfile(node).name;
  if (formatted) {
    return formatted;
  }
  const name = many(valueAt(node, v + 'hasName'))[0] || node;
  const surname = idOf(many(valueAt(name, v + 'family-name'))[0]);
  const given = idOf(many(valueAt(name, v + 'given-name'))[0]);
  return [surname, given].filter(Boolean).join(', ') || profileLabel(node);
}
export function familyNameSortHead(familyName) {
  const trimmed = String(familyName || '').trim();
  if (!trimmed) {
    return '';
  }
  const upper = /\p{Lu}/u.exec(trimmed);
  if (upper && upper.index > 0) {
    const head = trimmed.slice(upper.index);
    const prefix = trimmed.slice(0, upper.index).trim();
    return prefix ? head + ', ' + prefix : head;
  }
  return trimmed;
}
export function contactSortKey(node) {
  const formatted = readProfile(node).name;
  if (formatted) {
    return formatted;
  }
  const name = many(valueAt(node, v + 'hasName'))[0] || node;
  const surname = idOf(many(valueAt(name, v + 'family-name'))[0]);
  const given = idOf(many(valueAt(name, v + 'given-name'))[0]);
  if (surname) {
    return [familyNameSortHead(surname), given].filter(Boolean).join(', ');
  }
  return given || profileLabel(node);
}
// Preserve the type and identity of a SolidOS contact point. Match unchanged
// values first so removing one line never transfers its type to another.
function prepareContactPoints(subject, field, current, lines) {
  const kept = [],
    removed = [],
    edits = [];
  const remaining = [...lines];
  for (const node of current) {
    const display = text(node, field);
    const index = remaining.indexOf(display);
    if (index >= 0) {
      kept.push(node);
      remaining.splice(index, 1);
      continue;
    }
    const predicate = [v + 'value', v + 'hasValue'].find(
      (p) => valueAt(node, p) !== undefined
    );
    const values = many(valueAt(node, predicate || v + 'value'));
    const ordinary =
      predicate &&
      values.length === 1 &&
      display &&
      !hasLiteralMetadata(values[0]) &&
      !structured(values[0], field) &&
      Object.keys(node).every(
        (key) =>
          key === 'id' ||
          key === 'a' ||
          key === subject.graph.propertyName(predicate)
      );
    if (!ordinary && structured(node, field)) {
      throw new Error(
        'solid-profile: Cannot safely change this structured RDF contact point.'
      );
    }
    removed.push({ node, predicate, previous: values[0] });
  }
  if (remaining.length && removed.length > 1) {
    throw new Error(
      'solid-profile: Edit one typed email or phone number at a time.'
    );
  }
  if (removed.length === 1 && remaining.length && removed[0].predicate) {
    const entry = removed[0];
    requireSingleReference(subject, present(subject, field), entry.node);
    const value = remaining.shift();
    edits.push(() =>
      subject.graph.set(
        entry.node,
        entry.predicate,
        entry.previous instanceof oldm.NamedNode
          ? subject.graph.addNamedNode(field.scheme + value)
          : oldm.literal(
              idOf(entry.previous).startsWith(field.scheme)
                ? field.scheme + value
                : value
            )
      )
    );
    kept.push(entry.node);
  }
  return () => {
    for (const edit of edits) {
      edit();
    }
    for (const line of remaining) {
      const node = subject.graph.addBlankNode(crypto.randomUUID());
      subject.graph.set(
        node,
        v + 'value',
        subject.graph.addNamedNode(field.scheme + line)
      );
      kept.push(node);
    }
    const predicate = present(subject, field);
    if (kept.length) {
      subject.graph.set(subject, predicate, kept);
    }
    else {
      subject.graph.delete(subject, predicate);
    }
  };
}
export function validProfileInput(field, input) {
  const values = String(input)
    .split('\n')
    .map((value) => value.trim())
    .filter(Boolean);
  if (field.name === 'name') {
    return values.length > 0;
  }
  return values.every((value) => {
    if (field.scheme === 'mailto:') {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value.replace(/^mailto:/i, ''));
    }
    if (field.scheme === 'tel:') {
      return /^\+?[0-9][0-9 ().-]*(?:;ext=[0-9]+)?$/u.test(
        value.replace(/^tel:/i, '')
      );
    }
    if (field.scheme === 'http') {
      if (!URL.canParse(value)) {
        return false;
      }
      const url = new URL(value);
      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    }
    if (field.name === 'birthday') {
      return (
        /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
        !Number.isNaN(Date.parse(value)) &&
        new Date(value).toISOString().slice(0, 10) === value
      );
    }
    return true;
  });
}

export function applyProfileEdits(subject, edits, definitions = fields) {
  const previous = readProfile(subject, definitions);
  const updateName = prepareNameEdits(subject, edits, previous);
  const updateAddresses =
    edits.addresses && prepareAddresses(subject, edits.addresses);
  const changes = [];
  const contactPointEdits = [];
  for (const field of definitions) {
    if (
      ['givenName', 'familyName'].includes(field.name) ||
      edits[field.name] === undefined ||
      edits[field.name] === previous[field.name]
    ) {
      continue;
    }
    if (!validProfileInput(field, edits[field.name])) {
      throw new Error(
        field.scheme === 'http'
          ? 'solid-profile: Use complete HTTP or HTTPS links.'
          : 'solid-profile: Enter a complete, valid value for ' +
            field.label.toLowerCase() +
            '.'
      );
    }
    const predicate = present(subject, field);
    const all = many(valueAt(subject, predicate));
    if (
      field.name === predicate &&
      all.some((value) => {
        const linked = value instanceof oldm.NamedNode;
        return field.scheme === 'http'
          ? !linked
          : linked || value instanceof oldm.BlankNode;
      })
    ) {
      throw new Error(
        'solid-profile: This property has structured or differently typed values.'
      );
    }
    const preserved = field.name === 'website' ? all.filter(isWebIdEntry) : [];
    const current = all.filter((value) => !preserved.includes(value));
    if (
      ['email', 'phone'].includes(field.name) &&
      current.some((value) => structured(value, field))
    ) {
      const lines = edits[field.name]
        .split('\n')
        .map((value) =>
          value.trim().replace(new RegExp('^' + field.scheme, 'i'), '')
        )
        .filter(Boolean);
      contactPointEdits.push(
        prepareContactPoints(subject, field, current, lines)
      );
      continue;
    }
    if (current.some(hasLiteralMetadata)) {
      throw new Error(
        'solid-profile: This field contains typed or multilingual values. Edit them in the source.'
      );
    }
    // Preserve structured values rather than flattening them into a second model.
    if (
      current.some((value) => structured(value, field)) ||
      (field.name === 'webId' &&
        many(valueAt(subject, v + 'url')).some(isWebIdEntry))
    ) {
      throw new Error(
        `solid-profile: ${field.label} uses structured RDF. Editing this field is not available yet.`
      );
    }
    const text = String(edits[field.name]);
    const parts = field.name === 'notes' ? [text] : text.split('\n');
    const strings = parts.map((value) => value.trim()).filter(Boolean);
    const values = strings.map((value) => {
      if (field.scheme === 'http') {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) {
          throw new Error('solid-profile: Use HTTP or HTTPS links.');
        }
        return { iri: url.href };
      }
      if (field.scheme) {
        return {
          iri: value.startsWith(field.scheme) ? value : field.scheme + value
        };
      }
      return oldm.literal(value);
    });
    changes.push({ predicate, values, preserved });
  }
  updateName();
  for (const { predicate, values: prepared, preserved } of changes) {
    const values = prepared.map((value) =>
      value.iri ? subject.graph.addNamedNode(value.iri) : value
    );
    values.push(...preserved);
    if (values.length) {
      subject.graph.set(
        subject.id,
        predicate,
        values.length === 1 ? values[0] : values
      );
    }
    else {
      subject.graph.delete(subject.id, predicate);
    }
  }
  contactPointEdits.forEach((update) => update());
  updateAddresses?.();
  subject.graph.set(
    subject.id,
    prefixes.dcterms + 'modified',
    new Date().toISOString()
  );
  return subject.graph.get(subject.id);
}
