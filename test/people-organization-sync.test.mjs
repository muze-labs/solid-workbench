import test from 'node:test';
import assert from 'node:assert/strict';
import { oldm, prefixes } from '@muze-labs/solid-app-data';
// The merge the Device address book sync uses; not a public export.
import { mergeReplicas } from '../node_modules/@muze-labs/solid-workspace/src/replicas.mjs';
import { scalarPredicates } from '@muze-labs/solid-profile';
import {
  organizationLinkPredicates,
  organizationLinks
} from '../apps/people/src/people-records.mjs';

const base = 'https://pod.example/contacts.ttl';
const person = 'urn:uuid:person';
function copy(modified, links) {
  const turtle =
    '@prefix v: <http://www.w3.org/2006/vcard/ns#>.\n' +
    '@prefix schema: <https://schema.org/>.\n' +
    '@prefix dcterms: <http://purl.org/dc/terms/>.\n' +
    '<' + person + '> a v:Individual; v:fn "Ada";\n' +
    '  dcterms:modified "' + modified + '"' +
    (links.length
      ? ';\n  schema:worksFor ' + links.map((id) => '<' + id + '>').join(', ')
      : '') +
    '.\n';
  return oldm.context({ prefixes }).parse(turtle, base, 'text/turtle');
}

test('a device sync keeps an organisation link removed on the newer copy', () => {
  const local = copy('2026-12-03T12:00:00Z', ['urn:uuid:muze']);
  const remote = copy('2026-12-03T10:00:00Z', [
    'urn:uuid:muze',
    'urn:uuid:4da827e3-04ff-4c98-8621-3a5f21503fd9'
  ]);
  const options = {
    scalarPredicates: [...scalarPredicates, ...organizationLinkPredicates],
    baseURI: base,
    prefixes
  };
  for (const inputs of [[local, remote], [remote, local]]) {
    const merged = mergeReplicas(inputs, options);
    assert.deepEqual(organizationLinks(merged.subjects[person]), [
      'urn:uuid:muze'
    ]);
  }
  const unioned = mergeReplicas([local, remote], { baseURI: base, prefixes });
  assert.equal(
    organizationLinks(unioned.subjects[person]).length,
    2,
    'without the declaration the removed link returns'
  );
});
