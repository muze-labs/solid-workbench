import test from 'node:test';
import assert from 'node:assert/strict';
import { shape, field, id, uri } from '@muze-labs/oldm-shape';
import { workspace, resource, graph, solid }
  from '@muze-labs/solid-workspace';
import {
  createSolidMetroClient, loadDocument, oldm
} from '../packages/solid-app-data/src/index.mjs';
import { sameGraph } from '../packages/solid-app-data/src/state-rdf.mjs';

const url = 'https://pod.example/notes.ttl';
const source = '@base <' + url + '> . <#note> a <urn:Note>, <urn:Foreign>; ' +
  '<urn:title> "Before"; <urn:unknown> "a", "b". ' +
  '<#other> <urn:title> "Untouched".';

test('globals use the client and RDF types used by Workbench data APIs', async () => {
  const client = createSolidMetroClient(url, { oidc: false }).with(
    () => metro.response(new Response(source, {
      headers: { 'Content-Type': 'text/turtle' }
    }))
  );
  assert(client instanceof metro.Client);
  assert.equal(globalThis.oldm, oldm);
  const requests = [];
  metro.trace.add('workbench-fixture', {
    request(request) {
      requests.push(request.url);
    }
  });
  try {
    const document = await loadDocument(client, url);
    assert(document.graph.get(url + '#note') instanceof oldm.NamedNode);
    assert(requests.includes(url));
  }
  finally {
    metro.trace.remove('workbench-fixture');
  }
});

test('published shape updates retain additional RDF types and unknown facts', async () => {
  const context = oldm.context();
  const native = context.parse(source, url, 'text/turtle');
  const Note = shape('urn:Note', {
    id: id(uri()),
    title: field('urn:title', String)
  });
  const subject = native.get(url + '#note');
  const draft = Note.fromOldm(subject);
  const updated = Note.toOldm({ ...draft, title: 'After' }, native);
  assert.equal(updated.id, subject.id);
  // Repeated mappings must retain the foreign class without duplicating types.
  Note.toOldm({ ...draft, title: 'After' }, native);
  const saved = await native.write();
  assert(sameGraph(saved, source.replace('Before', 'After'), url));
  assert.equal(Note.fromOldm(updated).title, 'After');
});

test('published workspace classifies HTTP failures while local RDF stays usable', async () => {
  const cases = [
    { status: 401, state: 'auth-needed' },
    { status: 403, state: 'auth-needed' },
    { status: 412, state: 'error' },
    { status: 503, state: 'error' }
  ];
  for (const { status, state } of cases) {
    for (const location of ['direct', 'cause', 'typed', 'precedence']) {
      const failure = location === 'typed'
        ? new TypeError('HTTP failure') : new Error('HTTP failure');
      if (location === 'cause') {
        failure.cause = { status };
      }
      else {
        failure.status = status;
        if (location === 'precedence') {
          failure.cause = { status: status === 401 ? 503 : 401 };
        }
      }
      const ws = workspace({
        context: oldm.context(),
        resources: [resource('notes', {
          baseURI: url,
          local: graph.resource({
            id: 'local', url: 'memory://notes', local: true,
            load: async () => source
          }),
          remote: solid.resource(url, {
            id: 'remote',
            load: async () => { throw failure; }
          })
        })]
      });
      await ws.openResource('notes');
      assert.equal(ws.status.sources.remote.state, state,
        location + ' HTTP ' + status);
      assert.equal(ws.status.sources.remote.error, failure);
      assert.equal(ws.status.sources.local.state, 'ready');
      const retained = await ws.graph('notes').write();
      assert(sameGraph(retained, source, url), retained);
    }
  }
  const offline = new TypeError('Network unavailable');
  const ws = workspace({
    sources: [solid.resource(url, {
      id: 'remote', load: async () => { throw offline; }
    })]
  });
  await ws.load({ throwOnError: false });
  assert.equal(ws.status.sources.remote.state, 'offline');
  assert.equal(ws.status.sources.remote.error, offline);
});

test('WebID discovery preserves quoted types in a Pod profile', async (t) => {
  const webId = 'https://id.example/';
  const issuer = 'https://issuer.example/';
  const storage = 'https://storage.example/';
  const source = `<> <http://www.w3.org/ns/solid/terms#oidcIssuer> <${issuer}> ;
    <http://www.w3.org/ns/pim/space#storage> <${storage}> ;
    <http://www.w3.org/2006/vcard/ns#hasEmail> <#email> .
    <#email> a "urn:Personal" .`;
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(source, {
    headers: { 'Content-Type': 'text/turtle;charset=UTF-8' }
  })));
  const result = await metro.solidApi(webId).discoverWebId(webId);
  assert.equal(result.issuer, issuer);
  assert.deepEqual(result.storage, [storage]);
  const document = result.profile.graph;
  assert(sameGraph(await document.write(), source, webId));
  const email = document.get(webId + '#email');
  const Personal = shape('urn:Personal', { id: id(uri()) });
  assert.throws(() => Personal.fromOldm(email), /shape conversion failed/);
  document.add(email, 'a', 'urn:Personal');
  assert.equal(Personal.fromOldm(email).id, email.id);
});
