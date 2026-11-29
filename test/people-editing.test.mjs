import test from 'node:test';
import assert from 'node:assert/strict';
import { oldm, prefixes } from '../packages/solid-app-data/src/index.mjs';
import {
  applyProfileEdits,
  readProfile
} from '../packages/solid-profile/src/index.mjs';
import {
  applyContactEdits,
  applyContactKinds,
  contactKind
} from '../apps/people/src/contact-kinds.mjs';

const url = 'https://pod.example/card';
const parse = (source) =>
  oldm.context({ prefixes }).parse(source, url, 'text/turtle');
const v = prefixes.vcard;
test('structured name edits preserve the name node and unrelated fields', async () => {
  const graph = parse(`<#me> a <${v}Individual>; <${v}fn> "Ada Lovelace";
    <${v}hasName> [ <${v}given-name> "Ada"; <${v}family-name> "Lovelace"; <urn:unknown> "retain" ].`);
  const person = graph.get(url + '#me');
  assert.equal(readProfile(person).familyName, 'Lovelace');
  applyProfileEdits(person, { givenName: 'Augusta Ada' });
  assert.equal(readProfile(person).givenName, 'Augusta Ada');
  assert.equal(readProfile(person).familyName, 'Lovelace');
  assert.match(await graph.write(), /retain/);
});
test('changing a shared structured name refuses the edit without mutation', async () => {
  const graph = parse(`<#me> <${v}fn> "Ada"; <${v}hasName> _:name.
    <#other> <${v}hasName> _:name.
    _:name <${v}given-name> "Ada".`);
  const before = await graph.write();
  assert.throws(
    () => applyProfileEdits(graph.get(url + '#me'), { givenName: 'Changed' }),
    /shared/
  );
  assert.equal(await graph.write(), before);
});
test('phone and email kinds preserve other contact-point types and metadata', async () => {
  const graph = parse(`<#me> <${v}fn> "Ada"; <${v}hasTelephone> [
    a <${v}Home>, <urn:custom-kind>; <${v}value> <tel:+31123456789>; <urn:note> "retain" ];
    <${v}hasEmail> <mailto:ada@example.test>.`);
  const person = graph.get(url + '#me');
  applyContactKinds(person, [
    { field: 'phone', value: '+31123456789', kind: 'Cell' },
    { field: 'email', value: 'ada@example.test', kind: 'Work' }
  ]);
  assert.equal(contactKind(person, 'phone', '+31123456789'), 'Cell');
  assert.equal(contactKind(person, 'email', 'ada@example.test'), 'Work');
  assert.equal(readProfile(person).phone, '+31123456789');
  const source = await graph.write();
  assert.match(source, /custom-kind/);
  assert.match(source, /retain/);
});

test('typing several direct values retains each converted contact point', () => {
  const graph = parse(
    `<#me> <${v}hasEmail> <mailto:one@example.test>, <mailto:two@example.test>.`
  );
  const person = graph.get(url + '#me');
  applyContactKinds(person, [
    { field: 'email', value: 'one@example.test', kind: 'Home' },
    { field: 'email', value: 'two@example.test', kind: 'Work' }
  ]);
  assert.equal(contactKind(person, 'email', 'one@example.test'), 'Home');
  assert.equal(contactKind(person, 'email', 'two@example.test'), 'Work');
  assert.deepEqual(
    new Set(readProfile(person).email.split('\n')),
    new Set(['one@example.test', 'two@example.test'])
  );
});

test('refused contact typing preserves other fields in the same device edit', async () => {
  const graph = parse(`<#me> <${v}fn> "Ada"; <${v}hasEmail> _:shared.
    <#other> <${v}hasEmail> _:shared.
    _:shared <${v}value> <mailto:ada@example.test>.`);
  const before = await graph.write();
  await assert.rejects(
    applyContactEdits(graph.get(url + '#me'), {
      name: 'Changed',
      contactKinds: [
        { field: 'email', value: 'ada@example.test', kind: 'Home' }
      ]
    }),
    /shared/
  );
  assert.equal(await graph.write(), before);
});
