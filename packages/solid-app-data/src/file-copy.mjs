// Reading a whole file and writing it at another address, shared by the
// resource lifecycle (Presenter, Notebook) and the Files trash.
import { requireOk, strongETag } from './index.mjs';
import { StateGraph } from './state-rdf.mjs';

export async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
// Reads a whole file with its strong ETag; null when it does not exist.
export async function readFile(client, url) {
  const response = await client.get(url, {
    redirect: 'error',
    headers: { Accept: '*/*' }
  });
  if (response.status === 404) {
    return null;
  }
  requireOk(response);
  const etag = response.headers.get('ETag');
  if (!strongETag(etag)) {
    throw new Error(
      'resource-lifecycle: This server supplies no strong file validator. No content was removed.'
    );
  }
  const type =
    response.headers.get('Content-Type') || 'application/octet-stream';
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { bytes, etag, type, digest: await digest(bytes) };
}
// The bytes to write when a file read from operation.source is stored at
// operation.target. Turtle is re-based so its addresses keep their meaning;
// other RDF formats that may hold relative addresses are refused.
export function copyBytes(content, operation) {
  const type = content.type.split(';')[0].trim().toLowerCase();
  if (type === 'text/turtle') {
    const graph = new StateGraph(
      new TextDecoder('utf-8', { fatal: true }).decode(content.bytes),
      operation.source
    );
    graph.base = operation.target;
    return new TextEncoder().encode(graph.write());
  }
  if (
    [
      'text/n3',
      'application/trig',
      'application/n-quads',
      'application/rdf+xml',
      'application/ld+json'
    ].includes(type)
  ) {
    throw new Error(
      'resource-lifecycle: This RDF format cannot be relocated safely here. The source is retained.'
    );
  }
  return content.bytes;
}
