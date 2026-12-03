import { many, valueAt, prefixes, oldm } from '@muze-labs/solid-app-data';
import {
  hasLiteralMetadata,
  requireSingleReference
} from './value-preservation.mjs';

const v = prefixes.vcard;
const rdfType = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
export const nameFields = [
  { name: 'givenName', label: 'Given name', predicates: [v + 'given-name'] },
  { name: 'familyName', label: 'Family name', predicates: [v + 'family-name'] }
];
export function nameSubject(subject) {
  return many(valueAt(subject, v + 'hasName'))[0] || subject;
}
export function prepareNameEdits(subject, edits, previous) {
  const changes = nameFields.filter(
    (field) =>
      edits[field.name] !== undefined &&
      edits[field.name] !== previous[field.name]
  );
  if (!changes.length) {
    return () => {};
  }
  const names = many(valueAt(subject, v + 'hasName'));
  const distinct = distinctNames(names, subject.graph);
  // Editors show the other saved names (otherSavedNames) beside the fields,
  // so an edit may replace them, unless they hold details it cannot show.
  if (
    distinct.length > 1 &&
    !distinct.every((name) => isPlainName(name, subject.graph))
  ) {
    throw new Error(
      'solid-profile: This person has more than one name saved, with ' +
        'details People cannot edit, so the name was not changed. ' +
        'Change the full name instead.'
    );
  }
  const replaceOthers = names.length > 1;
  let target = names[0] || subject;
  const create =
    !names.length &&
    !nameFields.some((field) => valueAt(subject, field.predicates[0]));
  if (target !== subject) {
    requireSingleReference(subject, v + 'hasName', target);
  }
  const prepared = changes.map((field) => {
    const predicate = field.predicates[0];
    if (
      many(valueAt(target, predicate)).some(
        (value) =>
          hasLiteralMetadata(value) ||
          value instanceof oldm.NamedNode ||
          value instanceof oldm.BlankNode
      )
    ) {
      throw new Error(
        'solid-profile: This name has structured or multilingual values.'
      );
    }
    return {
      predicate,
      values: edits[field.name]
        .split('\n')
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => oldm.literal(value))
    };
  });
  return () => {
    if (create) {
      target = subject.graph.addBlankNode(crypto.randomUUID());
      subject.graph.set(subject, v + 'hasName', target);
    }
    else if (replaceOthers) {
      subject.graph.set(subject, v + 'hasName', target);
    }
    for (const { predicate, values } of prepared) {
      if (values.length) {
        subject.graph.set(target, predicate, values);
      }
      else {
        subject.graph.delete(target, predicate);
      }
    }
  };
}

// The given and family names saved besides the one the editor shows, such as
// a second name left by an earlier device sync. Each is one line of text.
export function otherSavedNames(subject) {
  const names = many(valueAt(subject, v + 'hasName'));
  const [shown, ...others] = distinctNames(names, subject.graph);
  // Only values that differ from the name the editor shows.
  const values = (predicate) => {
    const current = new Set(many(valueAt(shown, predicate)).map(String));
    return [
      ...new Set(
        others.flatMap((name) => many(valueAt(name, predicate)).map(String))
      )
    ].filter((value) => !current.has(value));
  };
  return {
    givenName: values(v + 'given-name').join('\n'),
    familyName: values(v + 'family-name').join('\n')
  };
}

// A name the editor can replace without losing anything: only a given name,
// a family name and the vcard:Name type, as plain text.
const plainNameTerms = [rdfType, v + 'given-name', v + 'family-name'];
function isPlainName(name, graph) {
  if (!(name instanceof oldm.BlankNode)) {
    return false;
  }
  return Object.entries(name).every(([property, value]) => {
    const iri = property === 'a' ? rdfType : graph.fullURI(property);
    if (!plainNameTerms.includes(iri)) {
      return false;
    }
    return many(value).every((item) =>
      iri === rdfType
        ? (item?.id ?? String(item)) === v + 'Name'
        : !(item instanceof oldm.BlankNode) &&
          !(item instanceof oldm.NamedNode) &&
          !hasLiteralMetadata(item)
    );
  });
}

// Earlier device syncs could repeat the same structured name. Identical copies
// state one fact, so they count as one name. Names that differ, or that hold
// nested structure, stay distinct.
function distinctNames(names, graph) {
  const byContent = new Map();
  for (const name of names) {
    const key = nameContentKey(name, graph);
    if (!key || !byContent.has(key)) {
      byContent.set(key ?? name, name);
    }
  }
  return [...byContent.values()];
}

function nameContentKey(name, graph) {
  if (!(name instanceof oldm.BlankNode)) {
    return null;
  }
  const entries = [];
  for (const [property, value] of Object.entries(name)) {
    const items = many(value);
    if (items.some((item) => item instanceof oldm.BlankNode)) {
      return null;
    }
    const terms = items
      .map((item) =>
        JSON.stringify([
          item?.id ?? String(item),
          item?.type || '',
          item?.language || ''
        ])
      )
      .sort();
    entries.push([graph.fullURI(property), terms]);
  }
  entries.sort(([left], [right]) => left.localeCompare(right));
  return JSON.stringify(entries);
}
