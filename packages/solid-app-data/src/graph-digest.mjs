import { digest } from './file-copy.mjs';
import { termText } from './state-rdf.mjs';

// A local comparison aid, never a validator for a Pod write. Renamed
// blank nodes can require review. For two available graphs use sameGraph.
export function graphDigest(graph) {
  const statements = graph.quads.map(({ subject, predicate, object }) =>
    [subject, predicate, object].map(termText).join(' ')
  );
  const text = [...new Set(statements)].sort().join('\n');
  return digest(new TextEncoder().encode(text));
}
