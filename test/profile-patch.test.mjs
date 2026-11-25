import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDocument, prefixes } from '../packages/solid-app-data/src/index.mjs';
import { savePublicProfile } from '../apps/profile/src/save-public-profile.mjs';
import { applyProfilePatch } from './support/profile-patch.mjs';

const url = 'https://pod.example/profile';
const person = url + '#person';
const original = '<#person> <' + prefixes.foaf + 'name> "Original".';

function pod() {
  return {
    source: original,
    patches: 0,
    async get() {
      return new Response(this.source, { headers: { 'Accept-Patch': 'text/n3' } });
    },
    async patch(target, options) {
      assert.equal(target, url);
      assert.equal(options.headers['Content-Type'], 'text/n3');
      assert.equal(options.headers['If-Match'], '*');
      this.patches++;
      this.beforePatch?.();
      const result = applyProfilePatch(this.source, options.body, url);
      this.source = result.source;
      return new Response(null, { status: result.status });
    }
  };
}

test('a profile patch retains unrelated edits and confirms an already applied retry', async () => {
  const client = pod();
  const document = await loadDocument(client, url);
  client.source += ' <#person> <' + prefixes.vcard + 'role> "New role".';
  const edits = { name: 'New name', role: '' };
  await savePublicProfile(client, document, person, edits);
  assert.match(client.source, /New role/);
  assert.match(client.source, /New name/);
  await savePublicProfile(client, document, person, edits);
  assert.equal(client.patches, 1);
});

test('profile field conflicts before and during PATCH preserve the competing value', async () => {
  for (const race of ['before read', 'before PATCH']) {
    const client = pod();
    const document = await loadDocument(client, url);
    const replace = () => { client.source = original.replace('Original', 'Competing'); };
    if (race === 'before read') {
      replace();
    }
    else {
      client.beforePatch = replace;
    }
    await assert.rejects(savePublicProfile(client, document, person, { name: 'Mine' }),
      /changed on the Pod/);
    assert.match(client.source, /Competing/);
    assert.doesNotMatch(client.source, /Mine/);
    assert.equal(client.patches, race === 'before read' ? 0 : 1);
  }
});

test('concurrent additions to an empty profile field are preserved and reported', async () => {
  const client = pod();
  const document = await loadDocument(client, url);
  client.beforePatch = () => { client.source += ' <#person> <' + prefixes.vcard + 'role> "Other".'; };
  await assert.rejects(savePublicProfile(client, document, person, { role: 'Mine' }),
    /changed on the Pod/);
  assert.match(client.source, /Other/);
  assert.match(client.source, /Mine/);
});

test('an unrepresentable structured edit sends no patch', async () => {
  const client = pod();
  const document = await loadDocument(client, url);
  await assert.rejects(savePublicProfile(client, document, person, {
    addresses: [{ key: 'new:1', street: '1 Road', city: '', region: '', postalCode: '', country: '' }]
  }), /strong ETag/);
  assert.equal(client.patches, 0);
});
