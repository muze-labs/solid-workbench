// A local Pod fixture for the ground-triple subset used by Profile.
// N3 parses the request independently of Workbench's Turtle patch writer.
import { DataFactory, Parser, Store, Writer } from 'n3';
const { namedNode, defaultGraph, quad } = DataFactory;
const solid = 'http://www.w3.org/ns/solid/terms#';

export function applyProfilePatch(source, body, url) {
  const patch = new Store(new Parser({ format: 'N3', baseIRI: url }).parse(body));
  const target = new Store(new Parser({ format: 'Turtle', baseIRI: url }).parse(source));
  const [operation] = patch.getSubjects(null, namedNode(solid + 'InsertDeletePatch'), defaultGraph());
  if (!operation || patch.countQuads(operation, namedNode(solid + 'where'), null, null)) {
    throw new Error('profile fixture: Expected a ground InsertDeletePatch.');
  }
  function triples(predicate) {
    return patch.getObjects(operation, namedNode(solid + predicate), defaultGraph())
      .flatMap(graph => patch.getQuads(null, null, null, graph))
      .map(statement => quad(statement.subject, statement.predicate, statement.object));
  }
  const deletes = triples('deletes');
  if (!deletes.every(statement => target.has(statement))) {
    return { status: 409, source };
  }
  target.removeQuads(deletes);
  target.addQuads(triples('inserts'));
  return { status: 200, source: new Writer().quadsToString(target.getQuads()) };
}
