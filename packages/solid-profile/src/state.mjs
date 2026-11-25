import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import { addressFields } from './addresses.mjs';
import { fields } from './index.mjs';
import {
  apps,
  named,
  stateScope,
  stateRoot,
  rdfError
} from '@muze-labs/solid-app-data/state-rdf.mjs';
const draftNode = named(stateScope + 'draft');
const inputPredicate = (field) =>
  apps + 'input' + field.name[0].toUpperCase() + field.name.slice(1);

export function writeDraft(state, draft) {
  state.set(apps + 'draft', draft ? draftNode.id : null, 'iri');
  state.set(apps + 'forResource', draft?.subject, 'iri', draftNode);
  // Older snapshots contain only the six original scalar inputs.
  state.set(
    apps + 'extendedInputs',
    draft ? 'true' : null,
    'boolean',
    draftNode
  );
  const parts = ['key', 'label', ...Object.keys(addressFields)];
  const addressLink = apps + 'addressInput';
  for (const node of state.graph.values(draftNode, addressLink)) {
    if (
      node.termType !== 'NamedNode' ||
      !node.id.startsWith(stateScope + 'addressInput-')
    ) {
      throw rdfError('Unrecognized address draft identity.');
    }
    for (const part of parts) {
      state.set(apps + part, null, 'string', node);
    }
  }
  state.graph.set(draftNode, addressLink);
  state.set(
    apps + 'editedAddresses',
    draft?.addresses ? 'true' : null,
    'boolean',
    draftNode
  );
  for (const [index, row] of (draft?.addresses || []).entries()) {
    const node = named(stateScope + 'addressInput-' + index);
    state.graph.add(draftNode, addressLink, node);
    for (const part of parts) {
      state.set(apps + part, row[part], 'string', node);
    }
  }
  for (const field of fields) {
    state.set(
      inputPredicate(field),
      draft?.values[field.name],
      'string',
      draftNode
    );
  }
}
export function readDraft(state) {
  const root = state.graph.one(named(stateRoot), apps + 'draft', 'iri');
  if (!root) {
    return null;
  }
  if (root.id !== draftNode.id) {
    throw rdfError('Unsupported profile draft identity.');
  }
  const extended = state.read(apps + 'extendedInputs', 'boolean', draftNode);
  const original = ['name', 'email', 'phone', 'webId', 'website', 'notes'];
  const edited = state.read(apps + 'editedAddresses', 'boolean', draftNode);
  const parts = ['key', 'label', ...Object.keys(addressFields)];
  const addresses = state.graph
    .values(draftNode, apps + 'addressInput')
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
    .map((node) =>
      Object.fromEntries(
        parts.map((part) => [part, state.read(apps + part, 'string', node)])
      )
    );
  return {
    ...(edited ? { addresses } : {}),
    subject: state.read(apps + 'forResource', 'iri', draftNode),
    values: Object.fromEntries(
      jaqt
        .from(fields)
        .where((field) => extended || original.includes(field.name))
        .select((field) => [
          field.name,
          state.read(inputPredicate(field), 'string', draftNode)
        ])
        .toArray()
    )
  };
}
