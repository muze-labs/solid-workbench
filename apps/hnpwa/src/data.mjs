import {
  createSolidMetroClient,
  requireOk
} from '@muze-labs/solid-app-data';

export const HNPWA_API_BASE = 'https://api.hackerwebapp.com';
export const HNPWA_SITE_BASE = 'https://news.ycombinator.com';

export const HNPWA_SECTIONS = [
  { id: 'news', label: 'top', title: 'Top stories', maxPages: 10 },
  { id: 'newest', label: 'new', title: 'New stories', maxPages: 10 },
  { id: 'show', label: 'show', title: 'Show HN', maxPages: 2 },
  { id: 'ask', label: 'ask', title: 'Ask HN', maxPages: 2 },
  { id: 'jobs', label: 'jobs', title: 'Jobs', maxPages: 1 }
];

const SECTION_MAP = new Map(
  HNPWA_SECTIONS.map((section) => [section.id, section])
);

const CACHE_PREFIX = 'solid-apps.hnpwa.';
const CACHE_INDEX_KEY = CACHE_PREFIX + 'index';
const MAX_CACHED_FEEDS = 15;
const MAX_CACHED_ITEMS = 30;

const ALLOWED_TAGS = new Set([
  'p',
  'a',
  'code',
  'pre',
  'i',
  'em',
  'b',
  'strong',
  'blockquote',
  'br',
  'ul',
  'ol',
  'li'
]);

const DROPPED_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'template',
  'svg',
  'math',
  'noscript'
]);

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  '#x27': "'",
  '#x2f': '/'
};

export function sectionInfo(id) {
  return SECTION_MAP.get(id) || HNPWA_SECTIONS[0];
}

export function escapeText(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function decodeHtmlEntities(value) {
  return String(value ?? '').replace(
    /&(#x[0-9a-f]+|#[0-9]+|[a-z0-9]+);/gi,
    (match, body) => {
      const lower = body.toLowerCase();
      if (Object.hasOwn(NAMED_ENTITIES, lower)) {
        return NAMED_ENTITIES[lower];
      }
      if (lower.startsWith('#x')) {
        const code = Number.parseInt(lower.slice(2), 16);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          return String.fromCodePoint(code);
        }
      }
      else if (lower.startsWith('#')) {
        const code = Number.parseInt(lower.slice(1), 10);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          return String.fromCodePoint(code);
        }
      }
      return match;
    }
  );
}

export function safeExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return '';
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || /^item\?id=\d+$/i.test(trimmed)) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  }
  catch {
    return '';
  }
  return '';
}

function safeLinkHref(rawHref) {
  if (typeof rawHref !== 'string') {
    return '';
  }
  const decoded = decodeHtmlEntities(rawHref).trim();
  if (!decoded || /^[\u0000-\u0020]*(javascript|vbscript|data):/i.test(decoded)) {
    return '';
  }
  try {
    const parsed = new URL(decoded, HNPWA_SITE_BASE + '/');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  }
  catch {
    return '';
  }
  return '';
}

function extractHrefAttribute(rawAttrs) {
  const match = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(
    rawAttrs
  );
  if (!match) {
    return '';
  }
  return safeLinkHref(match[1] ?? match[2] ?? match[3] ?? '');
}

function closeOpenTag(stack, target, output) {
  const index = stack.lastIndexOf(target);
  if (index === -1) {
    return;
  }
  while (stack.length > index) {
    const tag = stack.pop();
    if (tag) {
      output.push('</' + tag + '>');
    }
  }
}

function findTagEnd(source, start) {
  let quote = '';
  for (let i = start + 1; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === quote) {
        quote = '';
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    }
    else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

function nextHtmlToken(source, from) {
  const lt = source.indexOf('<', from);
  if (lt === -1) {
    return null;
  }
  if (source.startsWith('<!--', lt)) {
    const end = source.indexOf('-->', lt + 4);
    return {
      start: lt,
      end: end === -1 ? source.length : end + 3,
      comment: true
    };
  }
  const gt = findTagEnd(source, lt);
  if (gt === -1) {
    return null;
  }
  const inner = source.slice(lt + 1, gt);
  const parsed = /^(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*?)(\/?)$/.exec(inner);
  if (!parsed) {
    return { start: lt, end: lt + 1, literal: true };
  }
  return {
    start: lt,
    end: gt + 1,
    closing: Boolean(parsed[1]),
    tag: parsed[2].toLowerCase(),
    rawAttrs: parsed[3] || '',
    selfClosing: Boolean(parsed[4])
  };
}

/**
 * Sanitizes Hacker News HTML fragments (Ask HN bodies and comments) using an
 * explicit allowlist so SimplyFlow can render formatted text safely without
 * allowing scripts, event handlers, or unsafe link schemes.
 */
export function sanitizeHnHtml(source) {
  if (typeof source !== 'string' || !source.trim()) {
    return '';
  }
  const output = [];
  const stack = [];
  let skipTag = '';
  let skipDepth = 0;
  let cursor = 0;

  while (cursor < source.length) {
    const token = nextHtmlToken(source, cursor);
    if (!token) {
      if (!skipTag) {
        output.push(escapeText(decodeHtmlEntities(source.slice(cursor))));
      }
      break;
    }
    if (token.start > cursor && !skipTag) {
      const text = decodeHtmlEntities(source.slice(cursor, token.start));
      output.push(escapeText(text));
    }
    if (token.literal) {
      if (!skipTag) {
        output.push('&lt;');
      }
      cursor = token.end;
      continue;
    }
    cursor = token.end;
    if (token.comment) {
      continue;
    }
    const { closing, tag, rawAttrs, selfClosing } = token;

    if (skipTag) {
      if (tag === skipTag) {
        if (closing) {
          skipDepth -= 1;
          if (skipDepth <= 0) {
            skipTag = '';
            skipDepth = 0;
          }
        }
        else if (!selfClosing) {
          skipDepth += 1;
        }
      }
      continue;
    }

    if (DROPPED_CONTENT_TAGS.has(tag)) {
      if (!closing && !selfClosing) {
        skipTag = tag;
        skipDepth = 1;
      }
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      continue;
    }

    if (closing) {
      if (tag !== 'br') {
        closeOpenTag(stack, tag, output);
      }
      continue;
    }

    if (tag === 'br') {
      output.push('<br>');
      continue;
    }

    if (tag === 'p' && stack.at(-1) === 'p') {
      closeOpenTag(stack, 'p', output);
    }

    if (tag === 'a') {
      const href = extractHrefAttribute(rawAttrs);
      if (!href) {
        if (!selfClosing) {
          stack.push('');
        }
        continue;
      }
      output.push(
        '<a href="' +
          escapeText(href) +
          '" target="_blank" rel="noopener">'
      );
      if (selfClosing) {
        output.push('</a>');
      }
      else {
        stack.push('a');
      }
      continue;
    }

    output.push('<' + tag + '>');
    if (selfClosing) {
      output.push('</' + tag + '>');
    }
    else {
      stack.push(tag);
    }
  }

  while (stack.length) {
    const tag = stack.pop();
    if (tag) {
      output.push('</' + tag + '>');
    }
  }

  return output.join('').trim();
}

export function parseHnpwaRoute(hash = '') {
  const cleaned = String(hash ?? '').replace(/^#/, '').trim();
  if (!cleaned) {
    return { section: 'news', page: 1, item: '' };
  }
  if (SECTION_MAP.has(cleaned)) {
    return { section: cleaned, page: 1, item: '' };
  }
  const params = new URLSearchParams(cleaned);
  const rawSection = params.get('section') || 'news';
  const info = sectionInfo(rawSection);
  const parsedPage = Number.parseInt(params.get('page') || '1', 10);
  const page =
    Number.isFinite(parsedPage) && parsedPage >= 1
      ? Math.min(parsedPage, info.maxPages)
      : 1;
  const rawItem = (params.get('item') || '').trim();
  const item = /^\d+$/.test(rawItem) ? rawItem : '';
  return { section: info.id, page, item };
}

export function formatHnpwaRoute({
  section = 'news',
  page = 1,
  item = ''
} = {}) {
  const info = sectionInfo(section);
  const safePage =
    Number.isFinite(Number(page)) && Number(page) >= 1
      ? Math.min(Math.floor(Number(page)), info.maxPages)
      : 1;
  const params = new URLSearchParams();
  params.set('section', info.id);
  params.set('page', String(safePage));
  const cleanItem = String(item ?? '').trim();
  if (/^\d+$/.test(cleanItem)) {
    params.set('item', cleanItem);
  }
  return '#' + params.toString();
}

export function formatStoryMeta(story) {
  const parts = [];
  if (typeof story.points === 'number') {
    parts.push(story.points === 1 ? '1 point' : story.points + ' points');
  }
  if (story.user) {
    parts.push('by ' + story.user);
  }
  if (story.timeAgo) {
    parts.push(story.timeAgo);
  }
  if (story.type !== 'job' || story.commentsCount > 0) {
    const count = story.commentsCount;
    parts.push(count === 1 ? '1 comment' : count + ' comments');
  }
  return parts.join(' · ');
}

export function normalizeStory(raw, index = 0, page = 1) {
  const id = String(raw?.id ?? '').trim();
  const title = String(raw?.title ?? '').trim() || 'Untitled story';
  const externalUrl = safeExternalUrl(raw?.url || '');
  let domain = String(raw?.domain ?? '').trim();
  if (!domain && externalUrl) {
    try {
      domain = new URL(externalUrl).hostname.replace(/^www\./, '');
    }
    catch {
      domain = '';
    }
  }
  const hnUrl = id ? HNPWA_SITE_BASE + '/item?id=' + id : HNPWA_SITE_BASE;
  const points = typeof raw?.points === 'number' ? raw.points : null;
  const commentsCount = Number.isFinite(Number(raw?.comments_count))
    ? Math.max(0, Number(raw.comments_count))
    : 0;
  const user = String(raw?.user ?? '').trim();
  const timeAgo = String(raw?.time_ago ?? '').trim();
  const type = String(raw?.type ?? 'link').trim() || 'link';
  const story = {
    id,
    rank: (Math.max(1, page) - 1) * 30 + index + 1,
    title,
    url: externalUrl,
    hnUrl,
    domain,
    points,
    commentsCount,
    user,
    timeAgo,
    time: Number.isFinite(Number(raw?.time)) ? Number(raw.time) : 0,
    type
  };
  story.meta = formatStoryMeta(story);
  story.note = domain ? domain + ' · ' + story.meta : story.meta;
  story.searchText = [title, domain, user].filter(Boolean).join(' ').toLowerCase();
  return story;
}

function countDescendants(comments) {
  if (!Array.isArray(comments) || !comments.length) {
    return 0;
  }
  let total = 0;
  for (const child of comments) {
    total += 1 + countDescendants(child?.comments);
  }
  return total;
}

export function normalizeItem(raw) {
  const story = normalizeStory(raw, 0, 1);
  const contentHtml = sanitizeHnHtml(raw?.content || '');
  const comments = Array.isArray(raw?.comments) ? raw.comments : [];
  return {
    ...story,
    contentHtml,
    comments
  };
}

export function flattenComments(comments, collapsedIds = new Set()) {
  const rows = [];
  function walk(nodes, depth) {
    if (!Array.isArray(nodes)) {
      return;
    }
    for (const node of nodes) {
      const id = String(node?.id ?? '').trim();
      const deleted = Boolean(node?.deleted);
      const user = deleted
        ? '[deleted]'
        : String(node?.user ?? '').trim() || '[deleted]';
      const timeAgo = String(node?.time_ago ?? '').trim();
      const children = Array.isArray(node?.comments) ? node.comments : [];
      const descendantCount = countDescendants(children);
      const collapsed = Boolean(id && collapsedIds.has(id));
      const contentHtml = deleted
        ? '<p><em>Comment deleted.</em></p>'
        : sanitizeHnHtml(node?.content || '');
      const visualDepth = Math.min(depth, 6);
      const hiddenLabel =
        descendantCount === 1
          ? '1 reply hidden'
          : descendantCount + ' replies hidden';
      const toggleLabel = collapsed
        ? 'Expand comment by ' + user +
          (descendantCount ? ' and ' + hiddenLabel : '')
        : 'Collapse comment by ' + user;
      rows.push({
        id,
        user,
        timeAgo,
        meta: timeAgo ? user + ' · ' + timeAgo : user,
        contentHtml,
        depth,
        visualDepth,
        descendantCount,
        collapsed,
        toggleGlyph: collapsed ? '+' : '−',
        collapsedSummary: collapsed
          ? descendantCount
            ? hiddenLabel
            : 'collapsed'
          : '',
        rowAttributes: {
          'data-hnpwa-depth': String(visualDepth),
          'data-hnpwa-collapsed': collapsed ? 'true' : null
        },
        toggleAttributes: {
          'aria-expanded': collapsed ? 'false' : 'true',
          'aria-label': toggleLabel
        },
        bodyAttributes: {
          hidden: collapsed ? '' : null
        },
        summaryAttributes: {
          hidden: collapsed ? null : ''
        }
      });
      if (!collapsed && children.length) {
        walk(children, depth + 1);
      }
    }
  }
  walk(comments, 0);
  return rows;
}

export function createHnpwaCache(storage = globalThis.localStorage) {
  function readIndex() {
    if (!storage) {
      return { feeds: [], items: [] };
    }
    try {
      const parsed = JSON.parse(storage.getItem(CACHE_INDEX_KEY) || 'null');
      return {
        feeds: Array.isArray(parsed?.feeds) ? parsed.feeds : [],
        items: Array.isArray(parsed?.items) ? parsed.items : []
      };
    }
    catch {
      return { feeds: [], items: [] };
    }
  }

  function writeIndex(index) {
    if (!storage) {
      return;
    }
    try {
      storage.setItem(CACHE_INDEX_KEY, JSON.stringify(index));
    }
    catch {
      // Ignore storage quota errors; live reads continue without caching.
    }
  }

  function readKey(key) {
    if (!storage) {
      return null;
    }
    try {
      const parsed = JSON.parse(storage.getItem(key) || 'null');
      if (!parsed || typeof parsed !== 'object' || !('data' in parsed)) {
        return null;
      }
      return parsed;
    }
    catch {
      return null;
    }
  }

  function writeKey(kind, key, data) {
    if (!storage) {
      return;
    }
    const index = readIndex();
    const list = kind === 'feed' ? index.feeds : index.items;
    const limit = kind === 'feed' ? MAX_CACHED_FEEDS : MAX_CACHED_ITEMS;
    const next = list.filter((entry) => entry !== key);
    next.push(key);
    while (next.length > limit) {
      const evicted = next.shift();
      try {
        storage.removeItem(evicted);
      }
      catch {
        // Ignore removal failures.
      }
    }
    if (kind === 'feed') {
      index.feeds = next;
    }
    else {
      index.items = next;
    }
    try {
      storage.setItem(
        key,
        JSON.stringify({ savedAt: Date.now(), data })
      );
      writeIndex(index);
    }
    catch {
      // Ignore quota failures; keep the in-memory view intact.
    }
  }

  return {
    getFeed(section, page) {
      return readKey(CACHE_PREFIX + 'feed:' + section + ':' + page);
    },
    setFeed(section, page, data) {
      writeKey('feed', CACHE_PREFIX + 'feed:' + section + ':' + page, data);
    },
    getItem(id) {
      return readKey(CACHE_PREFIX + 'item:' + id);
    },
    setItem(id, data) {
      writeKey('item', CACHE_PREFIX + 'item:' + id, data);
    }
  };
}

function defaultClient(url) {
  return createSolidMetroClient(url, { oidc: false, oldm: false });
}

export async function fetchFeed(
  section,
  page = 1,
  {
    apiBase = HNPWA_API_BASE,
    client = null,
    cache = createHnpwaCache()
  } = {}
) {
  const info = sectionInfo(section);
  const safePage = Math.max(1, Math.min(Number(page) || 1, info.maxPages));
  const url = `${apiBase}/${info.id}?page=${safePage}`;
  try {
    const http = client || defaultClient(url);
    const response = await http.get(url, {
      headers: { Accept: 'application/json' }
    });
    requireOk(response);
    const payload = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error('hnpwa: Expected a list of stories.');
    }
    const stories = payload.map((raw, index) =>
      normalizeStory(raw, index, safePage)
    );
    const savedAt = Date.now();
    cache?.setFeed(info.id, safePage, stories);
    return {
      section: info.id,
      page: safePage,
      stories,
      source: 'network',
      savedAt,
      hasNext: safePage < info.maxPages && stories.length >= 25
    };
  }
  catch (error) {
    const cached = cache?.getFeed(info.id, safePage);
    if (cached && Array.isArray(cached.data)) {
      return {
        section: info.id,
        page: safePage,
        stories: cached.data,
        source: 'cache',
        savedAt: cached.savedAt || 0,
        hasNext: safePage < info.maxPages && cached.data.length >= 25,
        error: error.message || 'Could not reach Hacker News.'
      };
    }
    throw new Error(
      'hnpwa: Could not load ' +
        info.title.toLowerCase() +
        '. ' +
        (error.message || 'Check your connection and try again.'),
      { cause: error }
    );
  }
}

export async function fetchItem(
  id,
  {
    apiBase = HNPWA_API_BASE,
    client = null,
    cache = createHnpwaCache()
  } = {}
) {
  const cleanId = String(id ?? '').trim();
  if (!/^\d+$/.test(cleanId)) {
    throw new Error('hnpwa: Invalid Hacker News item identifier.');
  }
  const url = `${apiBase}/item/${cleanId}`;
  try {
    const http = client || defaultClient(url);
    const response = await http.get(url, {
      headers: { Accept: 'application/json' }
    });
    requireOk(response);
    const payload = await response.json();
    if (!payload || typeof payload !== 'object') {
      throw new Error('hnpwa: Expected a story object.');
    }
    const item = normalizeItem(payload);
    const savedAt = Date.now();
    cache?.setItem(cleanId, item);
    return {
      item,
      source: 'network',
      savedAt
    };
  }
  catch (error) {
    const cached = cache?.getItem(cleanId);
    if (cached && cached.data && typeof cached.data === 'object') {
      return {
        item: cached.data,
        source: 'cache',
        savedAt: cached.savedAt || 0,
        error: error.message || 'Could not reach Hacker News.'
      };
    }
    throw new Error(
      'hnpwa: Could not load story discussion. ' +
        (error.message || 'Check your connection and try again.'),
      { cause: error }
    );
  }
}

export function formatCachedTime(timestamp) {
  if (!timestamp) {
    return 'earlier';
  }
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  }
  catch {
    return 'earlier';
  }
}
