import test from 'node:test';
import assert from 'node:assert/strict';
import {
  markResourceDeleted,
  unmarkResourceDeleted
} from '../packages/solid-app-data/src/link-metadata.mjs';

const folder = 'https://pod.example/auke/';
const description = folder + '.meta';
const target = folder + 'foobar/';

// A Pod whose folder advertises a description resource. `headers` are the
// description's response headers; `answer` decides how writes are answered.
function pod({ source = '', headers = {}, answer = () => 205 } = {}) {
  const writes = [];
  const client = {
    async head(url) {
      assert.equal(url, folder);
      return new Response(null, {
        headers: { Link: '<.meta>; rel="describedby"' }
      });
    },
    async get(url) {
      assert.equal(url, description);
      return new Response(source, {
        headers: { 'Content-Type': 'text/turtle', ...headers }
      });
    },
    async patch(url, options) {
      writes.push({ method: 'PATCH', url, ...options });
      return new Response(null, { status: answer('PATCH', options) });
    },
    async put(url, options) {
      writes.push({ method: 'PUT', url, ...options });
      return new Response(null, { status: answer('PUT', options) });
    },
    async delete() {
      assert.fail('A marker write never deletes anything.');
    }
  };
  return { client, writes };
}

test('a description without an ETag still gets its marker through N3 Patch', async () => {
  // Like Community Solid Server's .meta: Accept-Patch, no ETag, and If-Match
  // preconditions fail with 412 when no ETag exists.
  const { client, writes } = pod({
    source: '<other/> <urn:x:keep> "keep".',
    headers: { 'Accept-Patch': 'text/n3, application/sparql-update' },
    answer: (_method, options) => (options?.headers?.['If-Match'] ? 412 : 205)
  });
  await markResourceDeleted(client, target);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].method, 'PATCH');
  assert.equal(writes[0].headers['Content-Type'], 'text/n3');
  assert.equal(writes[0].headers['If-Match'], undefined);
  assert.match(writes[0].body, /solid:inserts/);
  assert.match(writes[0].body,
    /<https:\/\/pod\.example\/auke\/foobar\/> lm:deleted "Deleted by the user"/);
  assert.doesNotMatch(writes[0].body, /keep/,
    'Only the marker is sent; other statements stay untouched.');
});

test('without N3 Patch a strong ETag keeps the conditional PUT', async () => {
  const { client, writes } = pod({ headers: { ETag: '"7"' } });
  await markResourceDeleted(client, target);
  assert.deepEqual(writes.map((write) => write.method), ['PUT']);
  assert.equal(writes[0].headers['If-Match'], '"7"');
});

test('a Pod that cannot keep link metadata is reported as unsupported', async (t) => {
  await t.test('no N3 Patch and no strong ETag', async () => {
    const { client, writes } = pod();
    await assert.rejects(markResourceDeleted(client, target),
      { code: 'link_metadata_unsupported' });
    assert.equal(writes.length, 0, 'Nothing is written.');
  });
  await t.test('the patch is refused', async () => {
    const { client } = pod({
      headers: { 'Accept-Patch': 'text/n3' },
      answer: () => 422
    });
    await assert.rejects(markResourceDeleted(client, target),
      { code: 'link_metadata_unsupported' });
  });
  await t.test('no description resource', async () => {
    const client = { head: async () => new Response(null) };
    await assert.rejects(markResourceDeleted(client, target),
      { code: 'link_metadata_unsupported' });
  });
});

test('access denial and conflicts are not mistaken for missing support', async () => {
  for (const status of [403, 409]) {
    const { client } = pod({
      headers: { 'Accept-Patch': 'text/n3' },
      answer: () => status
    });
    await assert.rejects(markResourceDeleted(client, target), (error) => {
      assert.equal(error.status, status);
      assert.notEqual(error.code, 'link_metadata_unsupported');
      return true;
    });
  }
});

test('restoring a marked delete removes only its marker', async () => {
  const { client, writes } = pod({
    source: '<foobar/> <https://purl.org/pdsinterop/link-metadata#deleted> ' +
      '"Deleted by the user"; <urn:x:keep> "keep".',
    headers: { 'Accept-Patch': 'text/n3' }
  });
  const result = await unmarkResourceDeleted(client, target);
  assert.equal(result.status, 'restored');
  assert.equal(writes.length, 1);
  assert.match(writes[0].body, /solid:deletes/);
  assert.match(writes[0].body, /lm:deleted "Deleted by the user"/);
  assert.doesNotMatch(writes[0].body, /keep|solid:inserts/);

  const unmarked = pod({ headers: { 'Accept-Patch': 'text/n3' } });
  assert.equal(
    (await unmarkResourceDeleted(unmarked.client, target)).status,
    'not-marked'
  );
  assert.equal(unmarked.writes.length, 0);
});
