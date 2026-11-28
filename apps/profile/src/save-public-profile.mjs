import {
  copyDocument, loadDocument, prefixes, requireOk, saveDocument, strongETag
} from '@muze-labs/solid-app-data';
import {
  sameGraph, StateGraph, termText
} from '@muze-labs/solid-app-data/state-rdf.mjs';
import { applyProfileEdits, fields, readProfile } from '@muze-labs/solid-profile';

const contactLinks = new Set(['hasEmail', 'hasTelephone', 'hasAddress', 'url']
  .map(name => prefixes.vcard + name));

function fieldSource(source, webId, predicates, url) {
  const graph = new StateGraph(source, url);
  const selected = graph.quads.filter(q =>
    q.subject.termType === 'NamedNode' && q.subject.id === webId &&
    predicates.has(q.predicate.id));
  // Include the native descriptions of structured contact values. A change
  // to an email's value or type matters even if its link is still the same.
  const seen = new Set([termText({ termType: 'NamedNode', id: webId })]);
  for (const quad of selected) {
    const object = quad.object;
    if (object.termType !== 'BlankNode' &&
        !(object.termType === 'NamedNode' && contactLinks.has(quad.predicate.id))) {
      continue;
    }
    const key = termText(object);
    if (!seen.has(key)) {
      seen.add(key);
      selected.push(...graph.quads.filter(q => termText(q.subject) === key));
    }
  }
  graph.quads = selected;
  return graph.write();
}

function anonymousSource(source, url) {
  const graph = new StateGraph(source, url);
  graph.quads = graph.quads.filter(q =>
    q.subject.termType === 'BlankNode' || q.object.termType === 'BlankNode');
  return graph.write();
}

function editConflict() {
  return new Error('profile: These fields changed on the Pod. ' +
    'Your edits are still here. Review the current profile before retrying.');
}

async function editedCopy(document, webId, changes) {
  if (!sameGraph(document.source, await document.graph.write(), document.url)) {
    throw new Error('profile: This document contains RDF the editor cannot preserve.');
  }
  const draft = await copyDocument(document);
  applyProfileEdits(draft.graph.get(webId), changes);
  return draft;
}

export async function savePublicProfile(client, document, webId, edits) {
  if (strongETag(document.etag)) {
    return saveDocument(client, await editedCopy(document, webId, edits));
  }
  const url = document.url;
  const before = readProfile(document.graph.get(webId));
  const changes = {};
  const predicates = new Set();
  for (const field of fields) {
    if (edits[field.name] !== undefined && edits[field.name] !== before[field.name]) {
      changes[field.name] = edits[field.name];
      for (const predicate of field.predicates) {
        predicates.add(predicate);
      }
      if (field.name === 'webId') {
        predicates.add(prefixes.vcard + 'url');
      }
    }
  }
  if (edits.addresses) {
    changes.addresses = edits.addresses;
    predicates.add(prefixes.vcard + 'hasAddress');
  }
  if (!predicates.size) {
    return;
  }
  const draft = await editedCopy(document, webId, changes);

  // Recheck just the edited fields against the author's baseline. A retry
  // after an interrupted response may already have reached the desired state.
  const editedFields = source => fieldSource(source, webId, predicates, url);
  const desired = editedFields(await draft.graph.write());
  const freshRead = () => loadDocument(client, url, { cache: 'no-store' });
  const remote = await freshRead();
  const current = editedFields(remote.source);
  if (sameGraph(desired, current, url)) {
    return;
  }
  if (!sameGraph(editedFields(document.source), current, url) ||
      !remote.graph.get(webId)) {
    throw editConflict();
  }
  const rebased = await editedCopy(remote, webId, changes);
  if (strongETag(remote.etag)) {
    return saveDocument(client, rebased);
  }
  const formats = (remote.acceptPatch || '').toLowerCase().split(',');
  if (!formats.some(format => format.split(';')[0].trim() === 'text/n3')) {
    throw new Error('Profile not saved. Your Pod provides neither a strong ' +
      'ETag nor Solid N3 Patch for this document. Your edits are still here.');
  }
  const updated = await rebased.graph.write();
  // The installed OLDM writer replaces changed anonymous values by inserting
  // blank nodes. Solid 0.11 does not allow blank nodes in insert formulae.
  if (!sameGraph(anonymousSource(remote.source, url), anonymousSource(updated, url), url)) {
    throw new Error('profile: This structured edit needs a strong ETag. ' +
      'Your Pod cannot safely save it with this patch writer.');
  }
  const body = await rebased.graph.patch();
  const response = await client.patch(url, {
    body,
    headers: { 'Content-Type': 'text/n3', 'If-Match': '*' }
  });
  if ([409, 412].includes(response.status)) {
    throw editConflict();
  }
  requireOk(response);
  // A patch preserves concurrent additions. Check for competing values,
  // especially on fields that had no old value to guard with a deletion.
  const saved = await freshRead();
  if (!sameGraph(desired, editedFields(saved.source), url)) {
    throw editConflict();
  }
}
