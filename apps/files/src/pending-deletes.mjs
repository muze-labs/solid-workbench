// Deletes waiting for a connection. When the user deletes while not
// connected, Files remembers the move to the trash on this device and
// carries it out once connected. The list is kept per account as Turtle.
import {
  StateGraph,
  apps,
  literal,
  named,
  xsd
} from '@muze-labs/solid-app-data/state-rdf.mjs';

const prefix = 'urn:muze:solid-apps:files:pending-delete:';

function storageKey(webId) {
  return 'solid-files.pending-deletes:' + webId;
}

// [{ url, id, requestedAt }], oldest first.
export function loadPendingDeletes(webId) {
  const graph = new StateGraph(localStorage.getItem(storageKey(webId)) || '');
  const pending = [];
  for (const quad of graph.quads) {
    if (quad.predicate.id !== apps + 'pendingDelete') {
      continue;
    }
    const subject = quad.subject;
    pending.push({
      url: quad.object.id,
      id: subject.id.slice(prefix.length),
      requestedAt: new Date(
        graph.one(subject, apps + 'requestedAt', 'dateTime', true).value
      )
    });
  }
  return pending.sort((left, right) => left.requestedAt - right.requestedAt);
}

export function savePendingDeletes(webId, pending) {
  const graph = new StateGraph('');
  for (const { url, id, requestedAt } of pending) {
    const subject = named(prefix + id);
    graph.add(subject, apps + 'pendingDelete', named(url));
    graph.add(subject, apps + 'requestedAt',
      literal(requestedAt.toISOString(), xsd + 'dateTime'));
  }
  if (pending.length) {
    localStorage.setItem(storageKey(webId), graph.write());
  }
  else {
    localStorage.removeItem(storageKey(webId));
  }
}
