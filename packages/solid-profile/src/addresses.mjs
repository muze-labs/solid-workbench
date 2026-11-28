import { prefixes, many, idOf, valueAt } from '@muze-labs/solid-app-data';
import { hasLiteralMetadata, requireSingleReference } from './value-preservation.mjs';

export const addressFields = {
  street: 'street-address',
  city: 'locality',
  region: 'region',
  postalCode: 'postal-code',
  country: 'country-name'
};
const v = prefixes.vcard;

function addressRow(node) {
  const row = {};
  for (const [key, predicate] of Object.entries(addressFields)) {
    row[key] = many(valueAt(node, v + predicate))
      .map(idOf)
      .join('\n');
  }
  // Blank-node labels can change on a Turtle round trip. Match the original
  // address values, and refuse an ambiguous change if two addresses match.
  row.key =
    node.id ||
    'address:' + Object.values(row).map(encodeURIComponent).join('|');
  row.label =
    [row.street, row.city, row.region, row.postalCode, row.country]
      .filter(Boolean)
      .join(', ') ||
    node.id ||
    'Postal address';
  return row;
}
export function readAddresses(subject) {
  return many(valueAt(subject, v + 'hasAddress')).map(addressRow);
}

export function prepareAddresses(subject, rows) {
  const originals = many(valueAt(subject, v + 'hasAddress'));
  if (
    new Set(originals.map((node) => addressRow(node).key)).size !==
    originals.length
  ) {
    throw new Error(
      'solid-profile: Two addresses share the same details. Review them in the source editor.'
    );
  }
  const changes = [];
  const used = new Set();
  for (const row of rows) {
    const matches = originals.filter(
      (node) => addressRow(node).key === row.key && !used.has(node)
    );
    const node = matches[0];
    if (!node && !row.key.startsWith('new:')) {
      throw new Error('solid-profile: Reopen this address before editing.');
    }
    const changed = Object.entries(addressFields).filter(
      ([key]) => row[key] !== (node ? addressRow(node)[key] : '')
    );
    if (node && changed.length) {
      requireSingleReference(subject, v + 'hasAddress', node);
      if (matches.length !== 1 ||
          (node.id && Object.keys(node).every((key) => key === 'id'))) {
        throw new Error(
          'solid-profile: Cannot safely identify this address to edit.'
        );
      }
      for (const [, predicate] of changed) {
        const values = many(valueAt(node, v + predicate));
        if (
          values.length > 1 ||
          values.some(
            (value) =>
              value instanceof oldm.BlankNode ||
              hasLiteralMetadata(value)
          )
        ) {
          throw new Error(
            'solid-profile: This address has a structured or multilingual value.'
          );
        }
      }
    }
    if (node) {
      used.add(node);
    }
    if (node || changed.length) {
      changes.push({ row, node, changed });
    }
  }
  for (const node of originals.filter((node) => !used.has(node) && !node.id)) {
    const allowed = new Set([
      'a',
      ...Object.values(addressFields).map((part) =>
        subject.graph.propertyName(v + part)
      )
    ]);
    if (Object.keys(node).some((key) => !allowed.has(key))) {
      throw new Error(
        'solid-profile: This address has additional RDF. Remove it in its source editor.'
      );
    }
  }
  return () => {
    const nodes = [];
    for (const { row, node, changed } of changes) {
      const address = node || subject.graph.addBlankNode(crypto.randomUUID());
      if (!node) {
        subject.graph.set(address, 'a', v + 'Address');
      }
      for (const [key, predicate] of changed) {
        if (row[key].trim()) {
          subject.graph.set(
            address,
            v + predicate,
            oldm.literal(row[key].trim())
          );
        }
        else {
          subject.graph.delete(address, v + predicate);
        }
      }
      nodes.push(address);
    }
    if (nodes.length) {
      subject.graph.set(subject, v + 'hasAddress', nodes);
    }
    else {
      subject.graph.delete(subject, v + 'hasAddress');
    }
  };
}
