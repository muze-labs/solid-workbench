import { StateGraph, named } from './state-rdf.mjs';
import {
  loadDocument,
  copyDocument,
  saveDocument,
  prefixes,
  valueAt,
  documentUrl,
  httpUrl,
  requireOk
} from './index.mjs';

export function parentContainer(resourceUrl) {
  const url = new URL(httpUrl(resourceUrl));
  url.hash = '';
  url.search = '';
  url.pathname = url.pathname.replace(/\/$/, '').replace(/[^/]*$/, '');
  return url.href;
}
export function descriptionLink(header, base, { strict = false } = {}) {
  const targets = new Set();
  // Link relation tokens are case-insensitive; relative targets resolve at the response URL.
  for (const match of (header || '').matchAll(/<([^>]+)>\s*((?:;[^,]*)?)/g)) {
    const rel = match[2].match(/;\s*rel\s*=\s*(?:"([^"]*)"|([^;\s]+))/i);
    if (
      rel &&
      (rel[1] || rel[2])
        .split(/\s+/)
        .some((v) => ['describedby', 'describes'].includes(v.toLowerCase()))
    ) {
      const target = httpUrl(match[1], base);
      if (!strict) {
        return target;
      }
      targets.add(target);
    }
  }
  if (strict && targets.size > 1) {
    throw new Error('link-metadata: Ambiguous folder description links.');
  }
  return [...targets][0] || null;
}
export async function loadContainerMetadata(client, container, options = {}) {
  const response = requireOk(
    options.response ?? await client.head(container, {
      ...(options.redirect ? { redirect: options.redirect } : {})
    })
  );
  const url = descriptionLink(
    response.headers.get('Link'),
    response.url || container,
    options
  );
  return url
    ? loadDocument(client, url, {
        ...options,
        allowMissing: true
      })
    : null;
}
export function linkState(document, uri) {
  const node = document?.graph.get(uri);
  return {
    deleted: valueAt(node, prefixes.lm + 'deleted') !== undefined,
    destination: valueAt(node, prefixes.lm + 'redirectPermanent')
  };
}
export async function markResourceDeleted(client, url) {
  url = documentUrl(url);
  const metadata = await loadContainerMetadata(client, parentContainer(url));
  if (!metadata) {
    throw new Error(
      'link-metadata: The parent folder does not advertise a description resource. Deletion was not performed.'
    );
  }
  const draft = await copyDocument(metadata);
  draft.graph.set(url, prefixes.lm + 'deleted', 'Deleted by the user');
  await saveDocument(client, draft);
  // Basic deletion is a durable tombstone, not physical removal. Do not follow
  // a redirected DELETE or remove the only remaining forwarding metadata.
  return { url, status: 'marked-deleted', contentRemoved: false };
}

const predicates = [
  'redirectPermanent',
  'redirectTemporary',
  'deleted',
  'forget'
];
export function metadataState(document, subject) {
  if (!document || document.missing) {
    return null;
  }
  const graph = new StateGraph(document.source, document.url);
  const markers = predicates.flatMap((kind) =>
    graph
      .values(named(subject), prefixes.lm + kind)
      .map((value) => ({ kind, value }))
  );
  if (markers.length > 1) {
    throw new Error(
      'resource-resolution: Conflicting link metadata; no action was taken.'
    );
  }
  const marker = markers[0];
  if (marker?.kind.startsWith('redirect')) {
    if (marker.value.termType !== 'NamedNode') {
      throw new Error(
        'resource-resolution: A forwarding target must be a named HTTP resource.'
      );
    }
    marker.target = httpUrl(marker.value.id);
  }
  return marker || null;
}
