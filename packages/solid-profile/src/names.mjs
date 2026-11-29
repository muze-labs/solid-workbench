import { many, valueAt, prefixes, oldm } from '@muze-labs/solid-app-data';
import {
  hasLiteralMetadata,
  requireSingleReference
} from './value-preservation.mjs';

const v = prefixes.vcard;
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
  if (names.length > 1) {
    throw new Error('solid-profile: This card has several structured names.');
  }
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
