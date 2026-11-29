import { applyProfileEdits } from '@muze-labs/solid-profile';
import { rdf } from '@muze-labs/solid-app-data/state-rdf.mjs';
import { many, valueAt, idOf, prefixes, oldm } from '@muze-labs/solid-app-data';
import { requireSingleReference } from '@muze-labs/solid-profile/value-preservation.mjs';

const v = prefixes.vcard;
const types = new Set(['Home', 'Work', 'Cell']);
const properties = { phone: 'hasTelephone', email: 'hasEmail' };
function displayed(node, field) {
  const value =
    valueAt(node, v + 'value') ?? valueAt(node, v + 'hasValue') ?? node;
  return idOf(many(value)[0]).replace(
    field === 'phone' ? /^tel:/i : /^mailto:/i,
    ''
  );
}
export function contactKind(subject, field, value) {
  const nodes = many(valueAt(subject, v + properties[field]));
  const node = nodes.find((node) => displayed(node, field) === value);
  return (
    many(node?.a)
      .map(idOf)
      .find((type) => types.has(type.slice(v.length)))
      ?.slice(v.length) || ''
  );
}
export function applyContactKinds(subject, rows = []) {
  const changes = [];
  for (const row of rows) {
    if (!properties[row.field] || (row.kind && !types.has(row.kind))) {
      throw new Error('people: Choose a supported contact type.');
    }
    const predicate = v + properties[row.field];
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
      valueAt(node, v + 'value') ?? valueAt(node, v + 'hasValue');
    if (structured) {
      requireSingleReference(subject, predicate, node);
    }
    changes.push(() => {
      let point = node;
      if (!structured) {
        point = subject.graph.addBlankNode(crypto.randomUUID());
        subject.graph.set(
          point,
          v + 'value',
          node instanceof oldm.NamedNode ? node : oldm.literal(idOf(node))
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
        .filter((type) => !types.has(type.slice(v.length)));
      if (row.kind) {
        previous.push(v + row.kind);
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
export async function applyContactEdits(subject, edits, definitions) {
  const graph = oldm
    .context({ prefixes })
    .parse(await subject.graph.write(), subject.id, 'text/turtle');
  const candidate = graph.get(subject.id);
  applyProfileEdits(candidate, edits, definitions);
  applyContactKinds(candidate, edits.contactKinds);
  applyProfileEdits(subject, edits, definitions);
  applyContactKinds(subject, edits.contactKinds);
}
