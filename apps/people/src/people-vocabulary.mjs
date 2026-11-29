import { StateGraph, rdf, xsd, named, apps, stateRoot }
  from '@muze-labs/solid-app-data/state-rdf.mjs';
import { createSolidMetroClient, documentUrl, httpUrl, prefixes, requireOk }
  from '@muze-labs/solid-app-data';
import { scalarPredicates } from '@muze-labs/solid-profile';

const rdfs = 'http://www.w3.org/2000/01/rdf-schema#';
const owl = 'http://www.w3.org/2002/07/owl#';
const propertyTypes = [rdf + 'Property', owl + 'DatatypeProperty', owl + 'ObjectProperty'];

// These terms have dedicated editors or control identity and book membership.
const reserved = new Set([...scalarPredicates, rdf + 'type', owl + 'sameAs',
  prefixes.dcterms + 'modified', ...['inAddressBook', 'includesGroup',
    'hasMember', 'nameEmailIndex', 'hasAddress'].map(name => prefixes.vcard + name)]);

function declarations(turtle, base) {
  const graph = new StateGraph(turtle, base);
  const subjects = new Map();
  const terms = [rdf + 'type', rdfs + 'label', rdfs + 'range'];
  for (const quad of graph.quads) {
    const id = quad.subject.id;
    if (quad.subject.termType !== 'NamedNode' || !/^https?:\/\//.test(id) ||
        reserved.has(id) || !terms.includes(quad.predicate.id)) {
      continue;
    }
    if (!subjects.has(id)) {
      subjects.set(id, []);
    }
    subjects.get(id).push(quad);
  }
  const properties = [];
  for (const [id, quads] of subjects) {
    const values = predicate => quads.filter(quad => quad.predicate.id === predicate)
      .map(quad => quad.object);
    const types = values(rdf + 'type').map(term => term.id);
    if (!types.some(type => propertyTypes.includes(type))) {
      continue;
    }
    const ranges = [...new Set(values(rdfs + 'range').map(term => term.id))];
    const labels = values(rdfs + 'label').filter(term => term.termType === 'Literal');
    const label = labels.find(term => term.language === 'en') || labels[0];
    if (!label?.value || ranges.length > 1) {
      continue;
    }
    const link = types.includes(owl + 'ObjectProperty');
    const text = ranges[0] === xsd + 'string';
    if (link === text || (link && (types.includes(owl + 'DatatypeProperty') ||
        ranges[0]?.startsWith(xsd)))) {
      continue;
    }
    const field = { name: id, label: label.value, predicates: [id] };
    if (link) {
      field.scheme = 'http';
    }
    properties.push({ field, quads });
  }
  return properties;
}

export function ontologyProperties(turtle) {
  return declarations(turtle).map(entry => entry.field);
}

function supportedVocabulary(source, base) {
  const additions = declarations(source, base);
  if (!additions.length) {
    throw new Error('people: This ontology has no supported labelled text or link properties.');
  }
  const cache = new StateGraph();
  for (const { quads } of additions) {
    cache.quads.push(...quads.filter(quad => quad.object.termType !== 'BlankNode'));
  }
  return cache.write();
}

export async function readPublishedVocabulary(address, session) {
  const url = documentUrl(address);
  const client = session?.client ||
    createSolidMetroClient(url, { oidc: false, oldm: false });
  const headers = { Accept: 'text/turtle' };
  let response;
  let retrievalUrl = url;
  try {
    // A direct GET establishes its own base even on Metro versions that
    // discard Response.url. Keep the common personal Pod case to one GET.
    response = await client.get(url, { headers, redirect: 'error' });
  }
  catch {
    response = await client.get(url, { headers, redirect: 'follow' });
    retrievalUrl = response.url;
  }
  const source = await requireOk(response).text();
  if (retrievalUrl) {
    return supportedVocabulary(source, response.url || retrievalUrl);
  }
  // Without the final URL, accept only definitions independent of that URL.
  const first = supportedVocabulary(source, 'https://first.invalid/a/document');
  const second = supportedVocabulary(source, 'https://second.invalid/b/document');
  if (first !== second) {
    throw new Error('people: Enter the final Turtle document URL. This ontology uses relative terms and the connection did not report its final URL.');
  }
  return first;
}

const referencePredicate = apps + 'propertyVocabulary';

export function vocabularyReferences(turtle) {
  return new StateGraph(turtle).values(named(stateRoot), referencePredicate)
    .map(term => httpUrl(term.id));
}

export function addVocabularyReference(turtle, address) {
  const graph = new StateGraph(turtle);
  graph.add(named(stateRoot), referencePredicate, named(httpUrl(address)));
  return graph.write();
}

export function removeVocabularyReference(turtle, address) {
  const graph = new StateGraph(turtle);
  graph.quads = graph.quads.filter(quad =>
    quad.subject.id !== stateRoot || quad.predicate.id !== referencePredicate ||
    quad.object.id !== address);
  return graph.write();
}

export const peoplePropertyDefinitions = [
  { name: 'https://schema.org/skills', label: 'Skill' },
  { name: 'https://schema.org/knowsLanguage', label: 'Knows language' },
  { name: 'https://schema.org/memberOf', label: 'Member of', scheme: 'http' },
  { name: 'https://schema.org/alumniOf', label: 'Studied at', scheme: 'http' },
  { name: 'http://xmlns.com/foaf/0.1/interest', label: 'Interest', scheme: 'http' }
].map(field => ({ ...field, predicates: [field.name] }));
