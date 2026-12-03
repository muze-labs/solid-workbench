import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HNPWA_API_BASE,
  HNPWA_SECTIONS,
  HNPWA_SITE_BASE,
  buildCommentTree,
  createHnpwaCache,
  fetchFeed,
  fetchItem,
  formatHnpwaRoute,
  normalizeStory,
  parseHnpwaRoute,
  safeExternalUrl,
  sanitizeHnHtml
} from '../apps/hnpwa/src/data.mjs';

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    get size() {
      return map.size;
    }
  };
}

test('URL fragment routes parse defaults, shorthands, bounds and item ids', () => {
  assert.deepEqual(parseHnpwaRoute(''), {
    section: 'news',
    page: 1,
    item: ''
  });
  assert.deepEqual(parseHnpwaRoute('#show'), {
    section: 'show',
    page: 1,
    item: ''
  });
  assert.deepEqual(parseHnpwaRoute('#section=ask&page=2&item=424242'), {
    section: 'ask',
    page: 2,
    item: '424242'
  });
  assert.deepEqual(parseHnpwaRoute('#section=unknown&page=99&item=not-an-id'), {
    section: 'news',
    page: 10,
    item: ''
  });
  assert.deepEqual(parseHnpwaRoute('#section=jobs&page=5'), {
    section: 'jobs',
    page: 1,
    item: ''
  });
  assert.equal(
    formatHnpwaRoute({ section: 'newest', page: 3, item: '98765' }),
    '#section=newest&page=3&item=98765'
  );
  assert.equal(
    formatHnpwaRoute({ section: 'news', page: 0, item: 'bad' }),
    '#section=news&page=1'
  );
});

test('sanitizeHnHtml allows safe formatting and strips XSS vectors', () => {
  const safe = sanitizeHnHtml(
    '<p>Hello <i>world</i> &amp; <a href="https://example.org/a?x=1&amp;y=2" onclick="alert(1)">link</a><p>Second paragraph<pre><code>const x = 1 &lt; 2;</code></pre>'
  );
  assert.equal(
    safe,
    '<p>Hello <i>world</i> &amp; <a href="https://example.org/a?x=1&amp;y=2" target="_blank" rel="noopener">link</a></p><p>Second paragraph<pre><code>const x = 1 &lt; 2;</code></pre></p>'
  );

  const dangerous = sanitizeHnHtml(
    '<p>Safe</p><script>alert("xss")</script><style>body{display:none}</style><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><a href="java&#x09;script:alert(2)">sneaky</a><a href="data:text/html,<b>x</b>">data</a><iframe src="https://evil.example">nope</iframe>'
  );
  assert.equal(dangerous, '<p>Safe</p>badsneakydata');
  assert(!dangerous.includes('<script'));
  assert(!dangerous.includes('onerror'));
  assert(!dangerous.includes('javascript:'));
  assert(!dangerous.includes('data:'));
  assert(!dangerous.includes('<iframe'));
});

test('normalizeStory distinguishes external URLs from internal HN discussions', () => {
  assert.equal(safeExternalUrl('item?id=12345'), '');
  assert.equal(safeExternalUrl('javascript:alert(1)'), '');
  assert.equal(safeExternalUrl('https://example.org/post'), 'https://example.org/post');

  const linkStory = normalizeStory(
    {
      id: 101,
      title: 'Solid Workbench',
      points: 88,
      user: 'alice',
      time_ago: '2 hours ago',
      comments_count: 14,
      type: 'link',
      url: 'https://www.muze.nl/solid'
    },
    0,
    2
  );
  assert.equal(linkStory.rank, 31);
  assert.equal(linkStory.domain, 'muze.nl');
  assert.equal(linkStory.url, 'https://www.muze.nl/solid');
  assert.equal(linkStory.hnUrl, HNPWA_SITE_BASE + '/item?id=101');
  assert.match(linkStory.note, /muze\.nl · 88 points · by alice/);

  const askStory = normalizeStory(
    {
      id: 202,
      title: 'Ask HN: Local-first apps?',
      points: 42,
      user: 'bob',
      time_ago: '1 hour ago',
      comments_count: 1,
      type: 'ask',
      url: 'item?id=202'
    },
    1,
    1
  );
  assert.equal(askStory.url, '');
  assert.equal(askStory.domain, '');
  assert.equal(askStory.hnUrl, HNPWA_SITE_BASE + '/item?id=202');
  assert.match(askStory.meta, /1 comment$/);
});

test('buildCommentTree preserves nested hierarchy, descendant counts and deleted placeholders', () => {
  const tree = [
    {
      id: 1,
      user: 'alice',
      time_ago: '2h ago',
      content: '<p>Top comment</p>',
      comments: [
        {
          id: 2,
          user: 'bob',
          time_ago: '1h ago',
          content: '<p>Reply</p>',
          comments: [
            {
              id: 3,
              user: 'carol',
              time_ago: '30m ago',
              content: '<p>Nested reply</p>',
              comments: []
            }
          ]
        }
      ]
    },
    {
      deleted: true,
      time_ago: '10m ago',
      content: '',
      comments: []
    }
  ];

  const nodes = buildCommentTree(tree);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].id, '1');
  assert.equal(nodes[0].parentUser, '');
  assert.equal(nodes[0].descendantCount, 2);
  assert.equal(nodes[0].collapsedSummary, '2 replies hidden');
  assert.equal(nodes[0].comments.length, 1);
  assert.equal(nodes[0].comments[0].id, '2');
  assert.equal(nodes[0].comments[0].parentUser, 'alice');
  assert.equal(nodes[0].comments[0].descendantCount, 1);
  assert.equal(nodes[0].comments[0].collapsedSummary, '1 reply hidden');
  assert.equal(nodes[0].comments[0].comments[0].id, '3');
  assert.equal(nodes[0].comments[0].comments[0].parentUser, 'bob');
  assert.equal(nodes[0].comments[0].comments[0].collapsedSummary, 'collapsed');
  assert.equal(nodes[1].user, '[deleted]');
  assert.equal(nodes[1].parentUser, '');
  assert.ok(nodes[1].id.length > 0, 'missing id receives a stable fallback key');
  assert.equal(nodes[1].collapsedSummary, 'collapsed');
});

test('fetchFeed and fetchItem use Metro client, populate cache, and fall back offline', async () => {
  const cache = createHnpwaCache(memoryStorage());
  const requested = [];
  let offline = false;
  const client = {
    async get(url) {
      requested.push(url);
      if (offline) {
        throw new Error('Network unavailable');
      }
      if (url.endsWith('/news?page=1')) {
        return new Response(
          JSON.stringify(
            Array.from({ length: 30 }, (_, index) => ({
              id: 1000 + index,
              title: 'Story ' + (index + 1),
              points: 10 + index,
              user: 'user' + index,
              time_ago: '1 hour ago',
              comments_count: index,
              type: 'link',
              url: 'https://example.org/' + index,
              domain: 'example.org'
            }))
          ),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/item/1000')) {
        return new Response(
          JSON.stringify({
            id: 1000,
            title: 'Story 1',
            points: 10,
            user: 'user0',
            time_ago: '1 hour ago',
            comments_count: 1,
            type: 'link',
            url: 'https://example.org/0',
            domain: 'example.org',
            content: '<p>Hello <script>bad()</script></p>',
            comments: [
              {
                id: 5001,
                user: 'reviewer',
                time_ago: '30 minutes ago',
                content: '<p>Nice work</p>',
                comments: []
              }
            ]
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not found', { status: 404 });
    }
  };

  const feed = await fetchFeed('news', 1, {
    apiBase: HNPWA_API_BASE,
    client,
    cache
  });
  assert.equal(requested[0], HNPWA_API_BASE + '/news?page=1');
  assert.equal(feed.source, 'network');
  assert.equal(feed.stories.length, 30);
  assert.equal(feed.hasNext, true);

  const item = await fetchItem('1000', {
    apiBase: HNPWA_API_BASE,
    client,
    cache
  });
  assert.equal(item.source, 'network');
  assert.equal(item.item.contentHtml, '<p>Hello </p>');
  assert.equal(item.item.comments.length, 1);

  offline = true;
  const cachedFeed = await fetchFeed('news', 1, {
    apiBase: HNPWA_API_BASE,
    client,
    cache
  });
  assert.equal(cachedFeed.source, 'cache');
  assert.equal(cachedFeed.stories.length, 30);

  const cachedItem = await fetchItem('1000', {
    apiBase: HNPWA_API_BASE,
    client,
    cache
  });
  assert.equal(cachedItem.source, 'cache');
  assert.equal(cachedItem.item.title, 'Story 1');

  await assert.rejects(
    fetchFeed('show', 1, { apiBase: HNPWA_API_BASE, client, cache }),
    /^Error: hnpwa: Could not load show hn/
  );
  await assert.rejects(
    fetchItem('99999', { apiBase: HNPWA_API_BASE, client, cache }),
    /^Error: hnpwa: Could not load story discussion/
  );
  assert.equal(HNPWA_SECTIONS.length, 5);
});
