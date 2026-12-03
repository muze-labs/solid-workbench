import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareEntries,
  describeEntry,
  entryModifiedTime,
  numberedName,
  uploadFiles
} from '../apps/files/src/data.mjs';
import { fileEditing } from '../apps/files/src/components/file-editing.mjs';
import { linkState } from '@muze-labs/solid-app-data/link-metadata.mjs';

const modifiedPredicate = 'http://purl.org/dc/terms/modified';
const mtimePredicate = 'http://www.w3.org/ns/posix/stat#mtime';

test('entryModifiedTime parses dcterms:modified and numeric or string stat:mtime', () => {
  const iso = '2026-12-02T15:30:00.000Z';
  assert.equal(
    entryModifiedTime({ [modifiedPredicate]: iso }),
    Date.parse(iso)
  );
  assert.equal(
    entryModifiedTime({ [modifiedPredicate]: new Date(iso) }),
    Date.parse(iso)
  );
  assert.equal(
    entryModifiedTime({ [mtimePredicate]: 1764689400 }),
    1764689400 * 1000
  );
  assert.equal(
    entryModifiedTime({ [mtimePredicate]: '1764689400' }),
    1764689400 * 1000
  );
  assert.equal(
    entryModifiedTime({
      [modifiedPredicate]: iso,
      [mtimePredicate]: 1000
    }),
    Date.parse(iso),
    'Prefers dcterms:modified when both predicates are present.'
  );
  assert.equal(entryModifiedTime({}), null);
  assert.equal(entryModifiedTime({ [modifiedPredicate]: 'not-a-date' }), null);
  assert.equal(entryModifiedTime({ [mtimePredicate]: 'NaN' }), null);
});

test('describeEntry exposes parsed modified timestamp alongside formatted note', () => {
  const described = describeEntry(
    {
      type: 'file',
      resource: { [mtimePredicate]: '1764689400' }
    },
    'notes.txt'
  );
  assert.equal(described.modified, 1764689400 * 1000);
  assert.match(described.note, /Text · /);
  const undated = describeEntry({ type: 'file', resource: {} }, 'plain.txt');
  assert.equal(undated.modified, null);
  assert.equal(undated.note, 'Text');
});

test('compareEntries keeps folders first and sorts by all four orders', () => {
  const entries = [
    { name: 'file10.txt', type: 'file', modified: 3000 },
    { name: 'zeta', type: 'folder', modified: 1000 },
    { name: 'file2.txt', type: 'file', modified: null },
    { name: 'Alpha', type: 'folder', modified: 2000 },
    { name: 'beta.txt', type: 'file', modified: 1000 }
  ];
  const order = (sortBy, direction) =>
    entries
      .toSorted((left, right) =>
        compareEntries(left, right, { sortBy, direction })
      )
      .map((entry) => entry.name);

  assert.deepEqual(order('name', 'asc'), [
    'Alpha',
    'zeta',
    'beta.txt',
    'file2.txt',
    'file10.txt'
  ]);
  assert.deepEqual(order('name', 'desc'), [
    'zeta',
    'Alpha',
    'file10.txt',
    'file2.txt',
    'beta.txt'
  ]);
  assert.deepEqual(order('modified', 'desc'), [
    'Alpha',
    'zeta',
    'file10.txt',
    'beta.txt',
    'file2.txt'
  ]);
  assert.deepEqual(order('modified', 'asc'), [
    'zeta',
    'Alpha',
    'beta.txt',
    'file10.txt',
    'file2.txt'
  ]);
});

test('uploadFiles reports per-file progress and records partial saved count on failure', async () => {
  const events = [];
  let calls = 0;
  const session = {
    client: {
      async put() {
        calls += 1;
        if (calls === 2) {
          return { ok: false, status: 500, statusText: 'Server Error' };
        }
        return { ok: true, status: 201 };
      }
    }
  };
  const files = [
    new File(['a'], 'one.txt'),
    new File(['b'], 'two.txt'),
    new File(['c'], 'three.txt')
  ];
  await assert.rejects(
    uploadFiles(session, files, (name) => 'https://pod.example/' + name, {
      onProgress(update) {
        events.push({
          phase: update.phase,
          done: update.done,
          total: update.total,
          name: update.file.name
        });
      }
    }),
    (error) => {
      assert.match(error.message, /1 of 3 files uploaded/);
      assert.equal(error.saved, 1);
      return true;
    }
  );
  assert.deepEqual(events, [
    { phase: 'start', done: 0, total: 3, name: 'one.txt' },
    { phase: 'done', done: 1, total: 3, name: 'one.txt' },
    { phase: 'start', done: 1, total: 3, name: 'two.txt' }
  ]);
});

test('fileEditing.uploadFiles shows progress, clears it in finally, and refreshes partial uploads', async () => {
  const notices = [];
  let cleared = 0;
  let browsed = 0;
  let attempt = 0;
  const owner = {
    runtime: {
      current: 'https://pod.example/',
      folderMetadata: null,
      host: {
        requireSession: () => ({
          client: {
            async put() {
              attempt += 1;
              if (attempt === 3) {
                return { ok: false, status: 500, statusText: 'Server Error' };
              }
              return { ok: true, status: 201 };
            }
          }
        }),
        notify(text, options) {
          notices.push({ text, options });
        },
        clearProgress() {
          cleared += 1;
        }
      }
    },
    api: { uploadFiles, linkState },
    actions: {}
  };
  for (const [name, fn] of Object.entries(fileEditing.actions)) {
    owner.actions[name] = fn.bind(owner);
  }
  owner.actions.child = (name) => 'https://pod.example/' + name;
  owner.actions.browse = async () => {
    browsed += 1;
  };

  // Empty upload is a no-op.
  await owner.actions.uploadFiles([]);
  assert.equal(notices.length, 0);
  assert.equal(browsed, 0);

  // Single file uses indeterminate progress and singular completion notice.
  await owner.actions.uploadFiles([new File(['one'], 'single.txt')]);
  assert.deepEqual(notices, [
    { text: 'Uploading “single.txt”…', options: { progress: true } },
    { text: '1 file uploaded.', options: undefined }
  ]);
  assert.equal(cleared, 1);
  assert.equal(browsed, 1);

  // Multi-file upload uses determinate progress; partial failure still refreshes and clears progress.
  notices.length = 0;
  await assert.rejects(
    owner.actions.uploadFiles([
      new File(['a'], 'a.txt'),
      new File(['b'], 'b.txt')
    ]),
    /1 of 2 files uploaded/
  );
  assert.equal(cleared, 2);
  assert.equal(browsed, 2, 'Refreshes folder after partial upload.');
  assert.deepEqual(notices, [
    {
      text: 'Uploading 1 of 2: “a.txt”…',
      options: { progress: { value: 0, max: 2 } }
    },
    {
      text: 'Uploaded 1 of 2 files…',
      options: { progress: { value: 1, max: 2 } }
    },
    {
      text: 'Uploading 2 of 2: “b.txt”…',
      options: { progress: { value: 1, max: 2 } }
    }
  ]);
});

// A small Pod that holds files by URL and honours If-None-Match: * and
// If-Match, as RFC 9110 §13.1.1-2 describe.
function podWith(names) {
  const stored = new Map(
    names.map((name, index) => [
      'https://pod.example/' + encodeURIComponent(name),
      { body: 'old ' + name, etag: '"v' + index + '"' }
    ])
  );
  const requests = [];
  let version = 100;
  const client = {
    async head(url) {
      requests.push({ method: 'HEAD', url });
      const file = stored.get(url);
      return new Response(null, {
        status: file ? 200 : 404,
        headers: file ? { ETag: file.etag } : {}
      });
    },
    async put(url, options) {
      const headers = options.headers;
      requests.push({ method: 'PUT', url, headers });
      const file = stored.get(url);
      if (headers['If-None-Match'] === '*' && file) {
        return new Response(null, { status: 412 });
      }
      const match = headers['If-Match'];
      if (match && (!file || (match !== '*' && match !== file.etag))) {
        return new Response(null, { status: 412 });
      }
      version += 1;
      stored.set(url, { body: options.body, etag: '"v' + version + '"' });
      return new Response(null, { status: file ? 205 : 201 });
    }
  };
  return { session: { client }, stored, requests };
}
const urlFor = (name) => 'https://pod.example/' + encodeURIComponent(name);

test('numberedName adds a number before the extension', () => {
  assert.equal(numberedName('photo.jpg', 2), 'photo (2).jpg');
  assert.equal(numberedName('archive.tar.gz', 3), 'archive.tar (3).gz');
  assert.equal(numberedName('notes', 2), 'notes (2)');
  assert.equal(numberedName('.env', 2), '.env (2)');
});

test('uploading a name that exists asks instead of reporting a conflict', async () => {
  const { session, stored, requests } = podWith([
    'a.txt', 'b.txt', 'b (2).txt', 'c.txt'
  ]);
  const files = [
    new File(['new a'], 'a.txt'),
    new File(['new b'], 'b.txt'),
    new File(['new c'], 'c.txt'),
    new File(['new d'], 'd.txt')
  ];
  const asked = [];
  const choices = { 'a.txt': 'replace', 'b.txt': 'keep', 'c.txt': 'skip' };
  const result = await uploadFiles(session, files, urlFor, {
    async onExisting(file) {
      asked.push(file.name);
      return choices[file.name];
    }
  });
  assert.deepEqual(asked, ['a.txt', 'b.txt', 'c.txt']);
  assert.deepEqual(result, {
    saved: 3,
    uploaded: [urlFor('a.txt'), urlFor('b (3).txt'), urlFor('d.txt')],
    skipped: ['c.txt']
  });
  // Replace overwrote only the version it checked.
  const replace = requests.find(
    (request) => request.method === 'PUT' && request.headers['If-Match']
  );
  assert.equal(replace.url, urlFor('a.txt'));
  assert.equal(replace.headers['If-Match'], '"v0"');
  assert.equal(stored.get(urlFor('a.txt')).body, files[0]);
  // Keep both left both earlier files untouched.
  assert.equal(stored.get(urlFor('b.txt')).body, 'old b.txt');
  assert.equal(stored.get(urlFor('b (2).txt')).body, 'old b (2).txt');
  assert.equal(stored.get(urlFor('b (3).txt')).body, files[1]);
  // Skip left the existing file as it was.
  assert.equal(stored.get(urlFor('c.txt')).body, 'old c.txt');
  // A copy never overwrites: every new name was tried with If-None-Match.
  for (const request of requests) {
    if (request.method === 'PUT' && !request.headers['If-Match']) {
      assert.equal(request.headers['If-None-Match'], '*');
    }
  }
});

test('without a question, an existing name stops with a clear message', async () => {
  const { session, stored } = podWith(['one.pdf']);
  await assert.rejects(
    uploadFiles(session, [new File(['x'], 'one.pdf')], urlFor),
    (error) => {
      assert.equal(
        error.message,
        'files: 0 of 1 files uploaded. ' +
          'A file named “one.pdf” already exists here.'
      );
      assert.doesNotMatch(error.message, /changed elsewhere/);
      return true;
    }
  );
  assert.equal(stored.get(urlFor('one.pdf')).body, 'old one.pdf');
});

test('Files asks once when the choice is used for every existing name', async () => {
  const { session } = podWith(['a.txt', 'b.txt']);
  const notices = [];
  const cleared = [];
  const questions = [];
  const owner = {
    runtime: {
      current: 'https://pod.example/',
      folderMetadata: null,
      host: {
        requireSession: () => session,
        notify(text, options) {
          notices.push({ text, options });
        },
        clearProgress() {}
      }
    },
    api: { uploadFiles, linkState },
    actions: {}
  };
  for (const [name, fn] of Object.entries(fileEditing.actions)) {
    owner.actions[name] = fn.bind(owner);
  }
  owner.actions.child = urlFor;
  owner.actions.browse = async () => {};
  owner.actions.clearDeletedMark = async (url) => {
    cleared.push(url);
  };
  owner.actions.muzeSolidFilesAskExisting = async (file, { more }) => {
    questions.push({ name: file.name, more });
    return { choice: 'keep', forAll: true };
  };
  await owner.actions.uploadFiles([
    new File(['1'], 'a.txt'),
    new File(['2'], 'b.txt'),
    new File(['3'], 'c.txt')
  ]);
  assert.deepEqual(questions, [{ name: 'a.txt', more: true }]);
  // Renamed copies are the addresses whose deletion marks are cleared.
  assert.deepEqual(cleared, [
    urlFor('a (2).txt'), urlFor('b (2).txt'), urlFor('c.txt')
  ]);
  assert.equal(notices.at(-1).text, '3 files uploaded.');
});

test('Files reports skipped files in the completion notice', () => {
  const summary = fileEditing.actions.muzeSolidFilesUploadSummary;
  assert.equal(summary({ saved: 1, skipped: [] }), '1 file uploaded.');
  assert.equal(
    summary({ saved: 2, skipped: ['c.txt'] }),
    '2 files uploaded. 1 file skipped.'
  );
  assert.equal(
    summary({ saved: 0, skipped: ['a', 'b'] }),
    '0 files uploaded. 2 files skipped.'
  );
});
