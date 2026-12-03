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
      ...(options.redirect ? { redirect: options.redirect } : {}),
      ...(options.cache ? { cache: options.cache } : {})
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
function linkMetadataUnsupported(message, cause) {
  const error = new Error('link-metadata: ' + message, { cause });
  error.code = 'link_metadata_unsupported';
  return error;
}
export function acceptsN3Patch(acceptPatch) {
  return (acceptPatch || '')
    .toLowerCase()
    .split(',')
    .some((format) => format.split(';')[0].trim() === 'text/n3');
}
// Saves a changed copy (copyDocument) of a folder description. Where the
// description accepts Solid N3 Patch (Solid Protocol 0.11 §5.3.1), only the
// changed statements are sent. The Pod applies them in one step, so other
// statements are kept and no version tag (ETag) or If-Match precondition is
// sent (Community Solid Server rejects If-Match: * with 412 on ETag-less
// .meta auxiliary resources). Otherwise the whole description is replaced
// with a conditional PUT, which needs a strong ETag. A Pod that refuses both
// cannot keep link metadata here: the error then has code
// 'link_metadata_unsupported'. Access denial and conflicts keep their own
// errors. unconditional: the user allowed unsafe writes (see saveDocument).
export async function saveLinkMetadata(
  client,
  draft,
  { redirect, unconditional = false } = {}
) {
  try {
    if (acceptsN3Patch(draft.acceptPatch)) {
      requireOk(await client.patch(draft.url, {
        ...(redirect ? { redirect } : {}),
        body: await draft.graph.patch(),
        headers: { 'Content-Type': 'text/n3' }
      }));
      return;
    }
    await saveDocument(client, draft, {
      ...(redirect ? { redirect } : {}),
      unconditional
    });
  }
  catch (error) {
    // 405 method not allowed, 415 media type, 422 patch refused (for example
    // statements a server keeps for itself), 501 not implemented.
    const refused = [405, 415, 422, 501].includes(error.status);
    if (refused || error.code === 'validator_missing') {
      throw linkMetadataUnsupported(
        'This Pod does not keep link metadata for this folder.', error
      );
    }
    throw error;
  }
}
export async function markResourceDeleted(client, url) {
  url = documentUrl(url);
  const metadata = await loadContainerMetadata(client, parentContainer(url), {
    cache: 'no-cache'
  });
  if (!metadata) {
    throw linkMetadataUnsupported(
      'The parent folder does not advertise a description resource. ' +
        'Deletion was not performed.'
    );
  }
  const draft = await copyDocument(metadata);
  draft.graph.set(url, prefixes.lm + 'deleted', 'Deleted by the user');
  await saveLinkMetadata(client, draft);
  // Basic deletion is a durable tombstone, not physical removal. Do not follow
  // a redirected DELETE or remove the only remaining forwarding metadata.
  return { url, status: 'marked-deleted', contentRemoved: false };
}
// Restores a marked delete by removing its lm:deleted statement. Other
// statements about the resource, such as a forwarding address, are kept.
export async function unmarkResourceDeleted(client, url) {
  url = documentUrl(url);
  const metadata = await loadContainerMetadata(client, parentContainer(url), {
    cache: 'no-cache'
  });
  if (!metadata || !linkState(metadata, url).deleted) {
    return { url, status: 'not-marked' };
  }
  const draft = await copyDocument(metadata);
  draft.graph.delete(url, prefixes.lm + 'deleted');
  await saveLinkMetadata(client, draft);
  return { url, status: 'restored' };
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
