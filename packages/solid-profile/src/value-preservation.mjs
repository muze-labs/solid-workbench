export function hasLiteralMetadata(value) {
  return Boolean(
    value?.language ||
    (value?.type && value.type !== 'http://www.w3.org/2001/XMLSchema#string')
  );
}

// OLDM interns nodes within a graph. Follow references from its named roots
// so a private contact edit cannot change another record using the same node.
export function requireSingleReference(subject, predicate, target) {
  const expectedProperty = subject.graph.propertyName(predicate);
  const pending = [...subject.graph.data];
  const seen = new Set();
  while (pending.length) {
    const node = pending.pop();
    if (seen.has(node)) {
      continue;
    }
    seen.add(node);
    for (const [property, entry] of Object.entries(node)) {
      const values = Array.isArray(entry) ? entry : [entry];
      for (const value of values) {
        if (value === target &&
            (node !== subject || property !== expectedProperty)) {
          throw new Error(
            'solid-profile: This value is shared. Edit it in its source.'
          );
        }
        if (value instanceof oldm.BlankNode || Array.isArray(value)) {
          pending.push(value);
        }
      }
    }
  }
}
