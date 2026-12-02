import test from 'node:test';
import assert from 'node:assert/strict';
import '../packages/solid-app-data/src/metro-runtime.mjs';
import { listFolder } from '../apps/files/src/data.mjs';

const folder = 'https://pod.example/storage/public/';

// A public folder whose WAC-Allow describes an anonymous reader, as a Pod
// answers a request sent without the login. sendAsUser reports whether the
// request was the signed-in user's own.
function fixture({ asUser }) {
  const requests = [];
  const client = metro.client(folder).with(async (request) => {
    requests.push(request.method + ' ' + request.url);
    return new Response(null, {
      status: request.method === 'DELETE' ? 204 : 200,
      headers: { 'WAC-Allow': 'user="read", public="read"' }
    });
  });
  const session = {
    client,
    solid: { contains: async () => [] },
    sendAsUser: async (send) => ({ result: await send(client), asUser })
  };
  return { session, requests };
}

test('a public folder is read-only only when the user\'s own access says so', async () => {
  const anonymous = await listFolder(
    fixture({ asUser: false }).session, folder, folder
  );
  assert.equal(anonymous.readOnly, false,
    'An anonymous WAC-Allow says nothing about the signed-in user.');

  const own = await listFolder(fixture({ asUser: true }).session, folder, folder);
  assert.equal(own.readOnly, true, 'The user\'s own read-only access is shown.');
});

test('a folder listing asks the Pod again instead of reusing a cached copy', async () => {
  const description = folder + '.meta';
  const requests = [];
  const client = metro.client(folder).with(async (request) => {
    requests.push([request.method, request.url, request.cache]);
    if (request.url === description) {
      return metro.response(
        new Response('', { headers: { 'Content-Type': 'text/turtle' } })
      );
    }
    return metro.response(new Response(
      `<> <http://www.w3.org/ns/ldp#contains> <foobar/>.`,
      {
        headers: {
          'Content-Type': 'text/turtle',
          Link: `<${description}>; rel="describedby"`
        }
      }
    ));
  });
  const session = {
    client,
    solid: metro.solidApi(client),
    sendAsUser: async (send) => ({ result: await send(client), asUser: true })
  };
  const { entries } = await listFolder(session, folder, folder);
  assert.deepEqual(entries.map((entry) => entry.url), [folder + 'foobar/']);
  assert.deepEqual(requests, [
    ['GET', folder, 'no-cache'],
    ['HEAD', folder, 'no-cache'],
    ['GET', description, 'no-cache']
  ]);

  requests.length = 0;
  await listFolder(session, folder, folder, { fresh: true });
  assert.deepEqual(requests, [
    ['GET', folder, 'reload'],
    ['HEAD', folder, 'reload'],
    ['GET', description, 'reload']
  ]);
});
