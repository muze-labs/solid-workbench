import test from 'node:test';
import assert from 'node:assert/strict';
import { oldm, prefixes } from '../packages/solid-app-data/src/index.mjs';
import {
  applyProfileEdits,
  otherSavedNames,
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
test('editing a name repeated by an earlier sync keeps one copy of it', async () => {
  const name = `[ a <${v}Name>; <${v}given-name> "Ada"; <${v}family-name> "Lovelace" ]`;
  const graph = parse(`<#me> <${v}fn> "Ada"; <${v}hasName> ${name}, ${name}.`);
  const person = graph.get(url + '#me');
  applyProfileEdits(person, { givenName: 'Augusta Ada' });
  const written = await graph.write();
  assert.equal(written.match(/given-name/g).length, 1);
  assert.equal(readProfile(person).givenName, 'Augusta Ada');
  assert.equal(readProfile(person).familyName, 'Lovelace');
});
test('a name edit replaces a different saved name the editor showed', async () => {
  const graph = parse(`<#me> <${v}fn> "Ada"; <${v}hasName>
    [ a <${v}Name>; <${v}given-name> "Ada"; <${v}family-name> "Lovelace" ],
    [ <${v}given-name> "Augusta"; <${v}family-name> "Lovelace" ].`);
  const person = graph.get(url + '#me');
  const shown = readProfile(person).givenName;
  assert.deepEqual(otherSavedNames(person), {
    givenName: shown === 'Ada' ? 'Augusta' : 'Ada',
    familyName: ''
  });
  applyProfileEdits(person, { givenName: 'Augusta Ada' });
  const written = await graph.write();
  assert.equal(written.match(/given-name/g).length, 1);
  assert.deepEqual(otherSavedNames(person), { givenName: '', familyName: '' });
  assert.equal(readProfile(person).givenName, 'Augusta Ada');
  assert.equal(readProfile(person).familyName, 'Lovelace');
});
test('saved names with details the editor cannot show are refused without mutation', async () => {
  const graph = parse(`<#me> <${v}fn> "Ada"; <${v}hasName>
    [ <${v}given-name> "Ada" ],
    [ <${v}given-name> "Augusta"; <${v}honorific-prefix> "Countess" ].`);
  const before = await graph.write();
  assert.throws(
    () => applyProfileEdits(graph.get(url + '#me'), { givenName: 'Changed' }),
    /more than one name saved, with details People cannot edit/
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
