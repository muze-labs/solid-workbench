import test from 'node:test';
import assert from 'node:assert/strict';
import {
  launchUrl,
  parseLaunchUrl,
  readFragmentRoute,
  readLaunchContext,
  writeFragmentRoute
} from '../packages/solid-app-data/src/launch.mjs';

const appUrl = 'https://apps.example/profile/?mode=view';
const webId = 'https://alice.example/profile/card#me';
const resource = 'https://pod.example/people.ttl?q=a%2Bb&view=all#alice';

test('launch context preserves complete URLs and separate resource fragments', () => {
  const link = launchUrl(appUrl, { webId, resource });
  const url = new URL(link);
  assert.equal(url.search, '?mode=view');
  assert.deepEqual(readLaunchContext(link), { webId, resource });
  assert.equal(new URL(resource).hash, '#alice');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('resource'), resource);
});

test('current account replaces a saved launch account without changing resource', () => {
  const saved = launchUrl(appUrl, {
    webId: 'https://previous.example/profile#me',
    resource
  });
  const link = launchUrl(saved, { ...readLaunchContext(saved), webId });
  assert.deepEqual(readLaunchContext(link), { webId, resource });
  assert.equal(
    readLaunchContext(saved).webId,
    'https://previous.example/profile#me'
  );
});

test('ordinary anchors remain standalone; public resource links need no WebID', () => {
  assert.deepEqual(readLaunchContext(appUrl + '#section'), {
    webId: '',
    resource: ''
  });
  const publicLink = appUrl + '#' + new URLSearchParams({ resource });
  assert.deepEqual(readLaunchContext(publicLink), { webId: '', resource });
  const anchored = launchUrl(appUrl + '#section', { webId });
  assert.equal(new URL(anchored).hash.startsWith('#section?webid='), true);
  assert.deepEqual(parseLaunchUrl(anchored), {
    context: { webId, resource: '' },
    url: appUrl + '#section'
  });
});

test('fragment query is consumed while app state and nested URLs survive', () => {
  const original = new URL(appUrl + '#foo%3Fbar?' + new URLSearchParams({
    webid: webId, resource
  }));
  const before = original.href;
  assert.deepEqual(parseLaunchUrl(original), {
    context: { webId, resource },
    url: appUrl + '#foo%3Fbar'
  });
  assert.equal(original.href, before);
  assert.deepEqual(readLaunchContext(original), { webId, resource });
  const rewritten = launchUrl(original.href, {
    webId: 'https://current.example/card#me', resource
  });
  assert.deepEqual(parseLaunchUrl(rewritten), {
    context: { webId: 'https://current.example/card#me', resource },
    url: appUrl + '#foo%3Fbar'
  });
});

test('only a literal question mark separates fragment parameters', () => {
  const encoded = appUrl + '#foo%3Fwebid=' + encodeURIComponent(webId);
  assert.deepEqual(parseLaunchUrl(encoded), {
    context: { webId: '', resource: '' }, url: encoded
  });
  const ignoredPrefix = appUrl + '#webid=ignored%ZZ?';
  assert.deepEqual(parseLaunchUrl(ignoredPrefix +
    new URLSearchParams({ resource })), {
    context: { webId: '', resource },
    url: appUrl + '#webid=ignored%ZZ'
  });
  const withQuestion = resource + '?more=1';
  assert.deepEqual(parseLaunchUrl(appUrl + '#foo?' + new URLSearchParams({
    resource: withQuestion
  })), {
    context: { webId: '', resource: withQuestion }, url: appUrl + '#foo'
  });
  assert.deepEqual(parseLaunchUrl(appUrl + '#foo?'), {
    context: { webId: '', resource: '' }, url: appUrl + '#foo'
  });
  assert.deepEqual(parseLaunchUrl(appUrl + '#?'), {
    context: { webId: '', resource: '' }, url: appUrl
  });
});

test('ambiguous or unsafe launch input is rejected before use', () => {
  for (const fragment of [
    'webid=',
    'resource=',
    'webid=' + encodeURIComponent(webId) + '&webid=' + encodeURIComponent(webId),
    new URLSearchParams([
      ['resource', resource], ['resource', resource]
    ]).toString(),
    'resource=javascript%3Aalert(1)',
    'resource=' + encodeURIComponent('https://user:password@pod.example/file'),
    'resource=' + encodeURIComponent('/relative-file'),
    'resource=https%3A%2F%2Fpod.example%2Ffile%ZZ'
  ]) {
    for (const prefix of ['#', '#foo?']) {
      assert.throws(
        () => readLaunchContext(appUrl + prefix + fragment),
        /solid-app-data\/launch:/
      );
    }
  }
  for (const invalid of ['javascript:alert(1)', '/relative', ' ']) {
    assert.throws(
      () => launchUrl(appUrl, { webId, resource: invalid || ' ' }),
      /solid-app-data\/launch:/
    );
    assert.throws(
      () => launchUrl(appUrl, { webId: invalid, resource }),
      /solid-app-data\/launch:/
    );
  }
});

test('anonymous links omit identity and include only an explicit resource', () => {
  for (const parameterLocation of ['fragment', 'query']) {
    const stale = launchUrl(appUrl + '#landing', {
      webId, resource, parameterLocation
    });
    const anonymous = launchUrl(stale, { parameterLocation });
    const target = new URL(anonymous);
    assert.equal(target.searchParams.has('webid'), false);
    assert.equal(target.searchParams.has('resource'), false);
    assert.equal(target.hash, '#landing');
    const withResource = launchUrl(stale, { resource, parameterLocation });
    assert.deepEqual(readLaunchContext(withResource, { parameterLocation }), {
      webId: '', resource
    });
    const otherLocation = parameterLocation === 'fragment' ? 'query' : 'fragment';
    assert.deepEqual(readLaunchContext(withResource, {
      parameterLocation: otherLocation
    }), { webId: '', resource: '' });
  }
  assert.equal(launchUrl(appUrl), appUrl);
});

test('query mode reaches the HTTP query and preserves unrelated app state', () => {
  const target = 'https://server.example/app?view=all&tag=a&tag=b#landing';
  const link = launchUrl(target, {
    webId, resource, parameterLocation: 'query'
  });
  const url = new URL(link);
  assert.deepEqual(readLaunchContext(link, { parameterLocation: 'query' }), {
    webId, resource
  });
  assert.equal(url.hash, '#landing');
  assert.equal(url.searchParams.get('view'), 'all');
  assert.deepEqual(url.searchParams.getAll('tag'), ['a', 'b']);
  assert.equal(parseLaunchUrl(link, { parameterLocation: 'query' }).url, link);
});

test('changing mode removes stale context from the inactive location', () => {
  const original = launchUrl(appUrl + '#landing', { webId, resource });
  const query = launchUrl(original, {
    webId, resource, parameterLocation: 'query'
  });
  assert.equal(new URL(query).hash, '#landing');
  const fragment = launchUrl(query, { webId, resource });
  assert.deepEqual(readLaunchContext(fragment), { webId, resource });
  assert.equal(new URL(fragment).searchParams.has('webid'), false);
  assert.equal(new URL(fragment).searchParams.has('resource'), false);
  assert.equal(new URL(fragment).searchParams.get('mode'), 'view');
  assert.throws(() => launchUrl(appUrl, {
    webId, parameterLocation: 'unsupported'
  }), /Unsupported parameter location/);
});

test('fragment routes preserve Pod URL queries/fragments, launch context, and protocol query params', () => {
  const folder = 'https://pod.example/docs/?sort=name#top';
  const file = 'https://pod.example/docs/note.txt?v=2&mode=raw#section-3';
  const start = launchUrl('https://apps.example/files/?code=abc&state=xyz', {
    webId,
    resource: folder
  });
  const routed = writeFragmentRoute(start, { folder, file });
  const parsed = new URL(routed);
  assert.equal(parsed.searchParams.get('code'), 'abc');
  assert.equal(parsed.searchParams.get('state'), 'xyz');
  assert.equal(parsed.searchParams.has('folder'), false);
  assert.equal(parsed.searchParams.has('file'), false);
  assert.equal(parsed.searchParams.has('webid'), false);
  assert.equal(parsed.searchParams.has('resource'), false);
  assert.deepEqual(readLaunchContext(routed), { webId, resource: folder });
  assert.deepEqual(readFragmentRoute(routed, ['folder', 'file']), {
    values: { folder, file },
    migrated: false,
    url: routed
  });
  const backToFolder = writeFragmentRoute(routed, { folder, file: '' });
  assert.deepEqual(readFragmentRoute(backToFolder, ['folder', 'file']), {
    values: { folder, file: '' },
    migrated: false,
    url: backToFolder
  });
  assert.deepEqual(readLaunchContext(backToFolder), { webId, resource: folder });
});

test('legacy query routes migrate to URL fragments while preserving unrelated query params', () => {
  const folder = 'https://pod.example/storage/';
  const file = 'https://pod.example/storage/report.txt?rev=4#p2';
  const legacy =
    'https://apps.example/files/?code=ok&folder=' +
    encodeURIComponent(folder) +
    '&file=' +
    encodeURIComponent(file) +
    '#' +
    new URLSearchParams({ webid: webId }).toString();
  const migrated = readFragmentRoute(legacy, ['folder', 'file']);
  assert.equal(migrated.migrated, true);
  assert.deepEqual(migrated.values, { folder, file });
  const migratedUrl = new URL(migrated.url);
  assert.equal(migratedUrl.search, '?code=ok');
  assert.deepEqual(readLaunchContext(migrated.url), { webId, resource: '' });
  assert.deepEqual(readFragmentRoute(migrated.url, ['folder', 'file']), {
    values: { folder, file },
    migrated: false,
    url: migrated.url
  });

  const prefLink = launchUrl(
    writeFragmentRoute('https://apps.example/preferences/', { app: 'files' }),
    { webId }
  );
  assert.equal(new URL(prefLink).search, '');
  assert.equal(readFragmentRoute(prefLink, ['app']).values.app, 'files');
  assert.deepEqual(readLaunchContext(prefLink), { webId, resource: '' });
  const consumed = parseLaunchUrl(prefLink);
  assert.equal(consumed.url, 'https://apps.example/preferences/#app=files');
  assert.equal(readFragmentRoute(consumed.url, ['app']).values.app, 'files');

  const anchorOnly = readFragmentRoute('https://apps.example/files/#section', [
    'folder',
    'file'
  ]);
  assert.deepEqual(anchorOnly.values, { folder: '', file: '' });
  assert.equal(anchorOnly.migrated, false);
});
