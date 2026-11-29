import test from 'node:test';
import assert from 'node:assert/strict';
import { oldm, prefixes } from '../packages/solid-app-data/src/index.mjs';
import { describeRecipient, readRecipient } from '../packages/solid-app-data/src/recipient.mjs';
import { readProfile } from '../packages/solid-profile/src/index.mjs';
import { StateGraph } from '../packages/solid-app-data/src/state-rdf.mjs';

const id = 'urn:uuid:12345678-1234-1234-1234-123456789abc';
const url = 'https://pod.example/contacts.ttl';
const source = `<${id}> a <http://www.w3.org/2006/vcard/ns#Individual>;
  <http://www.w3.org/2006/vcard/ns#fn> "Selected";
  <http://www.w3.org/2006/vcard/ns#hasEmail> <mailto:a@example.org>, <mailto:b@example.org>;
  <urn:unknown> [ <urn:label> "native"@nl ] .
  <urn:other-person> <http://www.w3.org/2006/vcard/ns#fn> "Private other contact" .`;

test('selected RDF is usable without a published document and excludes other contacts', async () => {
  const graph = oldm.context({ prefixes }).parse(source, url, 'text/turtle');
  const before = await graph.write();
  const result = await describeRecipient(graph.get(id), 'contacts');
  assert.equal(result.document, undefined);
  assert(result.description.turtle.includes('native'));
  assert(!result.description.turtle.includes('Private other contact'));
  const contact = await readRecipient(result, null);
  assert.equal(readProfile(contact.node).name, 'Selected');
  assert.equal(readProfile(contact.node).email, 'a@example.org\nb@example.org');
  assert.equal(await graph.write(), before);
});
test('document references are read by the caller session without changing the entity ID', async () => {
  const calls = [];
  const session = { async perform(operation, options) {
    assert.equal(options.interactive, false); return operation();
  }, client: { async get(resource) {
    calls.push(resource); return new Response(source, { headers: { 'Content-Type': 'text/turtle' } });
  } } };
  const result = await readRecipient({ '@id': id, document: url }, session);
  assert.equal(result.id, id);
  assert.equal(readProfile(result.node).name, 'Selected');
  assert.deepEqual(calls, [url]);
});
test('selected local data wins over stale remote data and unsafe replies fail', async () => {
  const graph = oldm.context({ prefixes }).parse(source, url, 'text/turtle');
  const result = await describeRecipient(graph.get(id), url);
  const contact = await readRecipient(result, { client: { get() { throw new Error('unexpected read'); } } });
  assert.equal(contact.source, 'Selected contact data');
  for (const payload of [
    { '@id': id },
    { '@id': id, document: 'javascript:alert(1)' },
    { '@id': id, description: { turtle: source } },
    { '@id': id, description: { turtle: '<urn:other> <urn:field> "not selected" .' } }
  ]) {
    await assert.rejects(readRecipient(payload, null));
  }
});

test('named structured contact values survive without exporting another person', async () => {
  const text = `<${id}> <http://www.w3.org/2006/vcard/ns#fn> "Selected";
    <http://www.w3.org/2006/vcard/ns#hasEmail> <#email>;
    <urn:friend> <urn:other> .
    <#email> <http://www.w3.org/2006/vcard/ns#value> <mailto:structured@example.org>;
      <urn:metadata> "retain"@nl .
    <urn:other> <http://www.w3.org/2006/vcard/ns#fn> "Unrelated person" .`;
  const graph = oldm.context({ prefixes }).parse(text, url, 'text/turtle');
  const result = await describeRecipient(graph.get(id), url);
  const contact = await readRecipient(result, null);
  assert.equal(readProfile(contact.node).email, 'structured@example.org');
  assert(result.description.turtle.includes('retain'));
  assert(!result.description.turtle.includes('Unrelated person'));
});


test('large native descriptions work while shared-anonymous exports remain refused', async () => {
  const shared = `<${id}> <urn:a> _:shared; <urn:b> _:shared .
    _:shared <urn:value> "preserve sharing" .`;
  const graph = oldm.context({ prefixes }).parse(shared, url, 'text/turtle');
  await assert.rejects(describeRecipient(graph.get(id), url), /Shared or cyclic/);
  const large = oldm.context({ prefixes }).parse(
    `<${id}> <http://www.w3.org/2006/vcard/ns#note> "${'é'.repeat(40000)}" .`,
    url, 'text/turtle');
  const result = await describeRecipient(large.get(id), url);
  assert(new TextEncoder().encode(result.description.turtle).length > 65536);
  const selected = await readRecipient(result, null);
  assert.equal(String(selected.node.vcard$note), 'é'.repeat(40000));
  assert.equal(String(large.get(id).vcard$note), 'é'.repeat(40000));
});

test('a card keeps typed WebIDs distinct from homepages after transfer', async () => {
  const source = `@prefix v: <http://www.w3.org/2006/vcard/ns#> .
    <#ada> a v:Individual; v:url <https://site.example/>,
      [ a v:WebID; v:value <https://ada.example/#me> ], <#work> .
    <#work> a v:WebID; v:value "https://work.example/#ada" .`;
  const graph = oldm.context({ prefixes }).parse(source, url, 'text/turtle');
  const card = await describeRecipient(graph.get(url + '#ada'), url);
  const contact = await readRecipient(card, null);
  const profile = readProfile(contact.node);
  assert.deepEqual(profile.webId.split('\n').sort(), [
    'https://ada.example/#me', 'https://work.example/#ada'
  ]);
  assert.equal(profile.website, 'https://site.example/');
});

test('People merges explicit identities, isolates source blanks and retains both native cards', async () => {
  const { groupPeople, mergedPerson } = await import('../apps/people/src/people-records.mjs');
  const sources = [
    [url, id, '<urn:shared> "private"@en; v:hasEmail <mailto:a@example.org>'],
    ['https://two.test/book', 'https://two.test/book#b',
      '<urn:extra> "work"@nl; v:hasTelephone <tel:1234>']
  ];
  const entries = sources.map(([base, subject, facts]) => {
    const graph = oldm.context({ prefixes }).parse(
      '@prefix v: <http://www.w3.org/2006/vcard/ns#>. <' + subject +
      '> v:fn "Robin"; <https://schema.org/sameAs> <https://example.test/#me>; ' +
      '<urn:typed> [ <urn:origin> "' + base + '" ]; ' + facts + '.',
      base, 'text/turtle');
    return { node: graph.get(subject), document: base, label: base };
  });
  const other = oldm.context().parse('<urn:other> <http://www.w3.org/2006/vcard/ns#fn> "Robin".',
    url, 'text/turtle').get('urn:other');
  const groups = groupPeople([...entries, { node: other }]);
  assert.deepEqual(groups.map(group => group.length), [2, 1]);
  const before = await Promise.all(entries.map(entry => entry.node.graph.write()));
  const { result } = await mergedPerson(id, groups[0]);
  const received = await readRecipient(result);
  assert.equal(result.document, undefined);
  assert.equal(readProfile(received.node).phone, '1234');
  assert.equal(readProfile(received.node).email, 'a@example.org');
  assert.match(result.description.turtle, /"work"@nl/);
  const data = new StateGraph(result.description.turtle, id);
  const blanks = data.quads.filter(q => q.predicate.id === 'urn:typed');
  assert.equal(new Set(blanks.map(q => q.object.id)).size, 2);
  assert.deepEqual(await Promise.all(entries.map(entry => entry.node.graph.write())), before);
});

test('People uses declared vocabulary terms and preserves unfamiliar statements', async () => {
  const { ontologyProperties, readPublishedVocabulary, vocabularyReferences,
    addVocabularyReference, removeVocabularyReference } = await import('../apps/people/src/people-vocabulary.mjs');
  const { applyProfileEdits } = await import('../packages/solid-profile/src/index.mjs');
  const vocab = `@prefix ex: <https://vocab.example/> .
    @prefix r: <http://www.w3.org/2000/01/rdf-schema#> .
    @prefix owl: <http://www.w3.org/2002/07/owl#> .
    ex:assistant a owl:ObjectProperty; r:label "Assistant" .
    ex:team a owl:DatatypeProperty; r:label "Team"; r:range <http://www.w3.org/2001/XMLSchema#string> .
    ex:untyped r:label "Label without a property declaration".
    <https://schema.org/sameAs> a owl:ObjectProperty; r:label "Identity".`;
  const published = 'https://pod.example/ontologies/team#';
  const client = { async get(url, options) {
    assert.equal(url, 'https://pod.example/ontologies/team');
    assert.equal(options.headers.Accept, 'text/turtle');
    if (options.redirect === 'error') {
      throw new TypeError('The request redirected');
    }
    return { status: 200, url: 'https://host.example/team.ttl',
      text: async () => vocab.replace('ex:team a', '<#team> a') };
  } };
  const imported = await readPublishedVocabulary(published, { client });
  const definitions = ontologyProperties(imported);
  assert.equal(definitions.length, 2);
  assert(definitions.some(field => field.name === 'https://host.example/team.ttl#team'));
  const references = addVocabularyReference('<urn:keep> <urn:text> "preserve".', published);
  assert.deepEqual(vocabularyReferences(addVocabularyReference(references, published)), [published]);
  assert.deepEqual(vocabularyReferences(removeVocabularyReference(references, published)), []);
  assert.match(removeVocabularyReference(references, published), /preserve/);
  const graph = oldm.context({ prefixes }).parse(source, url, 'text/turtle');
  const node = graph.get(id);
  const edits = { 'https://vocab.example/assistant': 'https://example.org/#pat',
    'https://host.example/team.ttl#team': 'Blue', 'emergency contact': 'Unmapped' };
  applyProfileEdits(node, edits, definitions);
  const native = new StateGraph(await graph.write(), url);
  const root = { termType: 'NamedNode', id };
  assert.equal(native.values(root, 'https://vocab.example/assistant')[0].termType, 'NamedNode');
  assert.equal(native.values(root, 'https://host.example/team.ttl#team')[0].value, 'Blue');
  assert.match(native.write(), /"native"@nl/);
  assert.doesNotMatch(native.write(), /Unmapped/);
});

test('combined viewing tolerates shared anonymous metadata without weakening export', async () => {
  const { mergedPerson } = await import('../apps/people/src/people-records.mjs');
  const graph = oldm.context({ prefixes }).parse(`<${id}> a <${prefixes.vcard}Individual>;
    <${prefixes.vcard}fn> "Shared"; <urn:a> _:same; <urn:b> _:same.
    _:same <urn:value> "preserve".`, url, 'text/turtle');
  const entries = [{ node: graph.get(id), document: url }];
  const before = await graph.write();
  const viewed = await mergedPerson(id, entries, { display: true });
  assert.equal(readProfile(viewed.node).name, 'Shared');
  await assert.rejects(mergedPerson(id, entries), /Shared or cyclic/);
  assert.equal(await graph.write(), before);
});

test('organisation navigation follows explicit identity in both directions', async () => {
  const { organizationLinks, organizationMembers } = await import('../apps/people/src/people-records.mjs');
  const graph = oldm.context({ prefixes }).parse(`
    <urn:org> a <${prefixes.vcard}Organization>; <${prefixes.vcard}fn> "Same name";
      <https://schema.org/employee> <urn:reverse>.
    <urn:person> <https://schema.org/worksFor> <urn:org>.
    <urn:reverse> <${prefixes.vcard}fn> "Reverse link".
    <urn:unrelated> <${prefixes.vcard}organization-name> "Same name".
  `, url, 'text/turtle');
  const entries = ['urn:person', 'urn:reverse', 'urn:unrelated'].map(id => ({ node: graph.get(id) }));
  assert.deepEqual(organizationLinks(graph.get('urn:person')), ['urn:org']);
  assert.deepEqual(organizationMembers(graph.get('urn:org'), entries).map(entry => entry.node.id),
    ['urn:person', 'urn:reverse']);
});

test('combined viewing shows values from different vocabularies and sources', async () => {
  const { mergedPerson } = await import('../apps/people/src/people-records.mjs');
  const first = oldm.context({ prefixes }).parse(`<${id}> <${prefixes.vcard}fn> "First";
    <${prefixes.vcard}hasEmail> <mailto:first@example.test>.`, url, 'text/turtle');
  const second = oldm.context({ prefixes }).parse(`<${id}> <${prefixes.foaf}name> "Second";
    <${prefixes.foaf}mbox> <mailto:second@example.test>.`, url, 'text/turtle');
  const { node } = await mergedPerson(id, [{ node: first.get(id) }, { node: second.get(id) }], { display: true });
  assert.deepEqual(readProfile(node).name.split('\n'), ['First', 'Second']);
  assert.deepEqual(readProfile(node).email.split('\n'), ['first@example.test', 'second@example.test']);
});
