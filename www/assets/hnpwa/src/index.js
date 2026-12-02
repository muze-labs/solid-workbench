import { x as componentSources4, q as shell, y as solidToast, v as solidDialog } from '../../shared/ui.js';
import { E as requireOk, D as createSolidMetroClient, g as prepareDefinition, y as exposeDefinition } from '../../shared/data.js';

var accountTemplate = "<div style=\"display:contents\"><div class=\"swb-suite-account-chrome\">\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"ds-dialog solid-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <header class=\"solid-dialog-header\">\n      <h2 class=\"swb-dialog-title\" id=\"muze-solid-ui-recovery-title\">\n        Sign in again\n      </h2>\n      <button\n        type=\"button\"\n        class=\"ds-button solid-marker-button solid-dialog-close\"\n        data-simply-command=\"muzeSolidUiCancelSignIn\"\n        aria-label=\"Close sign-in dialog\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </header>\n    <div class=\"solid-dialog-content swb-recovery-content\">\n      <p id=\"muze-solid-ui-recovery-description\">\n        Your Solid session needs a new sign-in. Your edits are retained. Sign in\n        to continue the pending request, or cancel and try later.\n      </p>\n      <p\n        role=\"status\"\n        data-simply-field=\"muzeSolidUiRecoveryError\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <footer class=\"solid-dialog-footer\">\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button ds-button-primary solid-button-primary\"\n        data-simply-command=\"muzeSolidUiSignInAgain\"\n        data-simply-field=\"muzeSolidUiRecoveryButton\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        Sign in again\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button\"\n        data-simply-command=\"muzeSolidUiCancelSignIn\"\n      >\n        Cancel\n      </button>\n    </footer>\n  </dialog>\n\n</div>\n</div>";

var hnpwaDataSource = new URL('../../authoring/data.module-source-BqpUbyyC.js', import.meta.url).href;

const HNPWA_API_BASE = 'https://api.hackerwebapp.com';
const HNPWA_SITE_BASE = 'https://news.ycombinator.com';

const HNPWA_SECTIONS = [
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

function sectionInfo(id) {
  return SECTION_MAP.get(id) || HNPWA_SECTIONS[0];
}

function escapeText(value) {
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

function safeExternalUrl(rawUrl) {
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
function sanitizeHnHtml(source) {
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

function parseHnpwaRoute(hash = '') {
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

function formatHnpwaRoute({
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

function formatStoryMeta(story) {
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

function normalizeStory(raw, index = 0, page = 1) {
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

function normalizeItem(raw) {
  const story = normalizeStory(raw, 0, 1);
  const contentHtml = sanitizeHnHtml(raw?.content || '');
  const comments = Array.isArray(raw?.comments) ? raw.comments : [];
  return {
    ...story,
    contentHtml,
    comments
  };
}

function flattenComments(comments, collapsedIds = new Set()) {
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

function createHnpwaCache(storage = globalThis.localStorage) {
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

async function fetchFeed(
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

async function fetchItem(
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

function formatCachedTime(timestamp) {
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

var styles$1 = "@layer page {\n  .swb-hnpwa {\n    --swb-main-padding: 0;\n    --swb-main-display: flex;\n    --swb-main-overflow: hidden;\n    --swb-content-flex: 1;\n    --swb-content-min-height: 0;\n    --swb-content-overflow: hidden;\n  }\n  .swb-hnpwa-controls {\n    display: flex;\n    flex-direction: column;\n    block-size: 100%;\n    min-block-size: 0;\n    min-inline-size: 0;\n  }\n  .muze-solid-hnpwa-body {\n    flex: 1;\n    min-block-size: 0;\n    container-type: size;\n  }\n  .muze-solid-hnpwa-layout {\n    block-size: 100%;\n    overflow: hidden;\n  }\n  .muze-solid-hnpwa-list-pane {\n    --solid-app-header-start: 1.25rem;\n    --solid-app-header-end: calc(var(--solid-title-size) * 0.11 + 2px);\n    display: flex;\n    flex-direction: column;\n    block-size: 100%;\n    overflow-y: auto;\n    overflow-x: hidden;\n  }\n  .swb-hnpwa .muze-solid-hnpwa-header {\n    flex: none;\n    flex-direction: column;\n    align-items: stretch;\n    background: var(--swb-header-background, var(--solid-surface));\n  }\n  .swb-hnpwa .swb-header-title {\n    overflow-wrap: anywhere;\n    padding-inline: 0;\n    text-transform: lowercase;\n  }\n  .muze-solid-hnpwa-context {\n    flex: 0 0 auto;\n    margin: 0;\n  }\n  .muze-solid-hnpwa-list-body {\n    flex: 1 0 auto;\n    padding-block-end: 1rem;\n  }\n  .muze-solid-hnpwa-pivot {\n    margin-block-end: 0.25rem;\n  }\n  .muze-solid-hnpwa-banner {\n    margin-block: 0.5rem;\n  }\n  .muze-solid-hnpwa-loading {\n    display: block;\n    padding-block: 1.25rem 1.75rem;\n  }\n  .muze-solid-hnpwa-loading[hidden] {\n    display: none;\n  }\n  .muze-solid-hnpwa-loading > .solid-progress {\n    inline-size: 100%;\n    block-size: 8px;\n  }\n  .muze-solid-hnpwa-loading .solid-progress-dot {\n    inline-size: 8px;\n    block-size: 8px;\n  }\n  .muze-solid-hnpwa-sr {\n    position: absolute;\n    inline-size: 1px;\n    block-size: 1px;\n    margin: -1px;\n    padding: 0;\n    overflow: hidden;\n    clip-path: inset(50%);\n    white-space: nowrap;\n  }\n  .muze-solid-hnpwa-row {\n    grid-template-columns: 2rem minmax(0, 1fr);\n    column-gap: 0.625rem;\n    padding-inline: 0.5rem 0.75rem;\n    align-content: start;\n  }\n  .muze-solid-hnpwa-rank {\n    grid-row: span 2;\n    align-self: start;\n    padding-block-start: 0.125rem;\n    color: var(--solid-muted);\n    font-size: 0.875rem;\n    font-weight: 400;\n    font-variant-numeric: tabular-nums;\n    text-align: end;\n  }\n  .muze-solid-hnpwa-story-title {\n    font-size: 1.125rem;\n    font-weight: 400;\n    line-height: 1.3;\n  }\n  .muze-solid-hnpwa-bar {\n    position: sticky;\n    inset-block-end: 0;\n    z-index: 2;\n    flex: none;\n    margin-block-start: auto;\n    margin-inline: calc(-1 * var(--solid-inset));\n  }\n  .muze-solid-hnpwa-command-bar {\n    flex-wrap: wrap;\n  }\n  @media (max-width: 55rem) {\n    .muze-solid-hnpwa-command-bar {\n      padding-inline: 0.25rem;\n    }\n    .muze-solid-hnpwa-command-bar .solid-command {\n      padding-inline: 0.25rem;\n    }\n  }\n}\n";

var listTemplate = "<div class=\"muze-solid-hnpwa-list-body\">\n  <div class=\"solid-pivot muze-solid-hnpwa-pivot\" data-solid-pivot-ready>\n    <nav\n      class=\"solid-pivot-headers muze-solid-hnpwa-sections\"\n      aria-label=\"Story feeds\"\n      data-simply-list=\"muzeSolidHnpwaSections\"\n    >\n      <template>\n        <a\n          class=\"solid-pivot-header\"\n          data-muze-solid-hnpwa-route\n          data-simply-field=\"link\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href aria-selected aria-current\"\n        >\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n        </a>\n      </template>\n    </nav>\n  </div>\n\n  <div\n    class=\"solid-alert solid-alert-warning muze-solid-hnpwa-banner\"\n    role=\"status\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaFeedNoticeState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#wifi-off\"></use>\n    </svg>\n    <div class=\"solid-alert-body\">\n      <p\n        class=\"solid-alert-text\"\n        data-simply-field=\"muzeSolidHnpwaFeedNotice\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <div class=\"solid-alert-actions\">\n      <button\n        type=\"button\"\n        class=\"solid-button\"\n        data-simply-command=\"muzeSolidHnpwaRefreshFeed\"\n      >\n        Retry\n      </button>\n    </div>\n  </div>\n\n  <div\n    class=\"solid-alert solid-alert-error muze-solid-hnpwa-banner\"\n    role=\"status\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaFeedErrorState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#alert-circle\"></use>\n    </svg>\n    <div class=\"solid-alert-body\">\n      <p class=\"solid-alert-title\">Could not load stories</p>\n      <p\n        class=\"solid-alert-text\"\n        data-simply-field=\"muzeSolidHnpwaFeedError\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <div class=\"solid-alert-actions\">\n      <button\n        type=\"button\"\n        class=\"solid-button\"\n        data-simply-command=\"muzeSolidHnpwaRefreshFeed\"\n      >\n        Try again\n      </button>\n    </div>\n  </div>\n\n  <div\n    class=\"muze-solid-hnpwa-loading\"\n    role=\"status\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaFeedLoadingState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div class=\"solid-progress\" aria-hidden=\"true\">\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n    <p\n      class=\"muze-solid-hnpwa-sr\"\n      data-simply-field=\"muzeSolidHnpwaFeedLoadingText\"\n      data-simply-transform=\"escape_html\"\n    >\n      Loading stories…\n    </p>\n  </div>\n\n  <ol\n    id=\"muze-solid-hnpwa-rows\"\n    class=\"solid-list muze-solid-hnpwa-stories\"\n    data-simply-list=\"muzeSolidHnpwaStories\"\n  >\n    <template>\n      <li class=\"solid-row-item muze-solid-hnpwa-story\">\n        <a\n          class=\"solid-row muze-solid-hnpwa-row\"\n          data-muze-solid-hnpwa-route\n          data-simply-field=\"link\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href aria-current title\"\n        >\n          <span\n            class=\"muze-solid-hnpwa-rank\"\n            aria-hidden=\"true\"\n            data-simply-field=\"rank\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n          <span\n            class=\"muze-solid-hnpwa-story-title\"\n            data-simply-field=\"title\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n          <span\n            class=\"solid-row-note\"\n            data-simply-field=\"note\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n        </a>\n      </li>\n    </template>\n  </ol>\n\n  <div\n    class=\"solid-empty\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaEmptyState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <p\n      class=\"solid-empty-title\"\n      data-simply-field=\"muzeSolidHnpwaEmptyTitle\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"solid-empty-text\"\n      data-simply-field=\"muzeSolidHnpwaEmptyText\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </div>\n</div>\n";

var barTemplate = "<div class=\"solid-pane-end muze-solid-hnpwa-bar\">\n  <search\n    id=\"muze-solid-hnpwa-search\"\n    class=\"solid-search-bar\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaSearchPanel\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <label class=\"solid-search\">\n      <svg class=\"ds-icon ds-icon-feather solid-search-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#search\"></use>\n      </svg>\n      <input\n        class=\"solid-control solid-search-input\"\n        type=\"search\"\n        aria-label=\"Filter stories on this page\"\n        aria-controls=\"muze-solid-hnpwa-rows\"\n        placeholder=\"Filter stories on this page\"\n        autocomplete=\"off\"\n        data-simply-field=\"muzeSolidHnpwaSearchQuery\"\n        data-simply-command=\"muzeSolidHnpwaSearch\"\n        data-simply-immediate=\"true\"\n      />\n    </label>\n    <p\n      class=\"solid-status\"\n      role=\"status\"\n      data-simply-field=\"muzeSolidHnpwaSearchResults\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </search>\n  <nav\n    class=\"solid-command-bar solid-app-bar muze-solid-hnpwa-command-bar\"\n    aria-label=\"Feed actions\"\n  >\n    <a\n      class=\"solid-command\"\n      data-muze-solid-hnpwa-route\n      data-simply-field=\"muzeSolidHnpwaPrevPage\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href aria-disabled\"\n      aria-disabled=\"true\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#arrow-left\"></use></svg\n      >Previous\n    </a>\n    <a\n      class=\"solid-command\"\n      data-muze-solid-hnpwa-route\n      data-simply-field=\"muzeSolidHnpwaNextPage\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href aria-disabled\"\n      aria-disabled=\"true\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#arrow-right\"></use></svg\n      >Next\n    </a>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidHnpwaRefreshFeed\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#refresh-cw\"></use></svg\n      >Refresh\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidHnpwaToggleSearch\"\n      aria-controls=\"muze-solid-hnpwa-search\"\n      aria-expanded=\"false\"\n      data-simply-field=\"muzeSolidHnpwaSearchButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"aria-expanded\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#search\"></use></svg\n      >Search\n    </button>\n  </nav>\n</div>\n";

const muzeSolidHnpwaNavigation = {
  styles: {
    'muze-solid-hnpwa-navigation': styles$1
  },
  templates: {
    'muze-solid-hnpwa-list': listTemplate,
    'muze-solid-hnpwa-bar': barTemplate
  },
  events: {
    muzeSolidHnpwaRouteClick: {
      target() {
        return this.container;
      },
      type: 'click',
      action: 'muzeSolidHnpwaFollowLink'
    },
    muzeSolidHnpwaHashChange: {
      target: 'window',
      type: 'hashchange',
      action: 'muzeSolidHnpwaReadRoute'
    },
    muzeSolidHnpwaPopState: {
      target: 'window',
      type: 'popstate',
      action: 'muzeSolidHnpwaReadRoute'
    }
  },
  commands: {
    muzeSolidHnpwaSearch(input) {
      if (this.data.muzeSolidHnpwaSearchPanel.hidden !== null) {
        return;
      }
      this.actions.muzeSolidHnpwaSetSearch(input.value);
    },
    async muzeSolidHnpwaToggleSearch(button) {
      const open = this.data.muzeSolidHnpwaSearchPanel.hidden !== null;
      this.data.muzeSolidHnpwaSearchPanel = { hidden: open ? null : '' };
      this.data.muzeSolidHnpwaSearchButton = {
        'aria-expanded': String(open)
      };
      if (open) {
        await this.binding.whenIdle();
        this.container.querySelector('.solid-search-input')?.focus();
      }
      else {
        const input = this.container.querySelector('.solid-search-input');
        if (input) {
          input.value = '';
        }
        this.actions.muzeSolidHnpwaSetSearch('');
        await this.binding.whenIdle();
        button?.focus();
      }
    },
    muzeSolidHnpwaRefreshFeed() {
      return this.actions.muzeSolidHnpwaLoadFeed(
        this.runtime.section,
        this.runtime.page,
        { force: true }
      );
    }
  },
  actions: {
    muzeSolidHnpwaInitializeList() {
      const owner = this;
      const model = simply.model({
        data: [],
        options: {
          query: '',
          selected: '',
          section: 'news',
          page: 1
        }
      });
      model.addEffect(function (input) {
        return simply.effect(() => {
          const query = this.state.options.query;
          const selected = this.state.options.selected;
          const section = this.state.options.section;
          const page = this.state.options.page;
          let rows = jaqt.from(input.current);
          if (query) {
            rows = rows.where((story) => story.searchText.includes(query));
          }
          return rows
            .select((story) =>
              owner.actions.muzeSolidHnpwaStoryRow(
                story,
                section,
                page,
                selected
              )
            )
            .toArray();
        });
      });
      this.runtime.storiesModel = model;
      this.runtime.storiesEffect = simply.effect(() => {
        const rows = model.view.current;
        const query = model.state.options.query;
        this.data.muzeSolidHnpwaStories = rows;
        const total = model.state.data.length;
        const count = rows.length;
        this.data.muzeSolidHnpwaSearchResults = query
          ? count + (count === 1 ? ' matching story' : ' matching stories')
          : '';
        const showEmpty =
          !this.runtime.feedLoading && !this.runtime.feedError && count === 0;
        this.data.muzeSolidHnpwaEmptyState = { hidden: showEmpty ? null : '' };
        if (showEmpty) {
          if (query && total > 0) {
            this.data.muzeSolidHnpwaEmptyTitle = 'no matching stories';
            this.data.muzeSolidHnpwaEmptyText =
              'Filter looks in titles, domains and authors on this page. Clear the search box to see all stories.';
          }
          else {
            this.data.muzeSolidHnpwaEmptyTitle = 'no stories on this page';
            this.data.muzeSolidHnpwaEmptyText =
              'Switch feeds or go back to page 1.';
          }
        }
      });
    },
    muzeSolidHnpwaStoryRow(story, section, page, selected) {
      return {
        id: story.id,
        rank: String(story.rank),
        title: story.title,
        note: story.note,
        link: {
          href: this.api.formatHnpwaRoute({ section, page, item: story.id }),
          'aria-current': selected === story.id ? 'true' : null,
          title: story.title
        }
      };
    },
    muzeSolidHnpwaRenderSections() {
      const current = this.runtime.section;
      this.data.muzeSolidHnpwaSections = this.api.HNPWA_SECTIONS.map(
        (section) => ({
          id: section.id,
          label: section.label,
          link: {
            href: this.api.formatHnpwaRoute({ section: section.id, page: 1 }),
            'aria-selected': section.id === current ? 'true' : 'false',
            'aria-current': section.id === current ? 'page' : null
          }
        })
      );
    },
    muzeSolidHnpwaRenderPaging() {
      const section = this.runtime.section;
      const page = this.runtime.page;
      const hasPrev = page > 1;
      const hasNext = Boolean(this.runtime.hasNext);
      this.data.muzeSolidHnpwaPrevPage = {
        href: hasPrev
          ? this.api.formatHnpwaRoute({ section, page: page - 1 })
          : null,
        'aria-disabled': hasPrev ? null : 'true'
      };
      this.data.muzeSolidHnpwaNextPage = {
        href: hasNext
          ? this.api.formatHnpwaRoute({ section, page: page + 1 })
          : null,
        'aria-disabled': hasNext ? null : 'true'
      };
    },
    muzeSolidHnpwaSetSearch(query) {
      this.data.muzeSolidHnpwaSearchQuery = query;
      this.runtime.storiesModel.state.options.query = query
        .trim()
        .toLowerCase();
    },
    muzeSolidHnpwaFollowLink(event) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link = event.target?.closest?.('a[data-muze-solid-hnpwa-route]');
      if (!link || link.getAttribute('aria-disabled') === 'true') {
        if (link?.getAttribute('aria-disabled') === 'true') {
          event.preventDefault();
        }
        return;
      }
      const href = link.getAttribute('href') || '';
      if (!href.startsWith('#')) {
        return;
      }
      event.preventDefault();
      const target = this.api.parseHnpwaRoute(href);
      const previousWasList = Boolean(
        link.closest('.muze-solid-hnpwa-stories') &&
          !this.runtime.selectedItemId
      );
      this.actions.muzeSolidHnpwaNavigate(target, { previousWasList });
    },
    muzeSolidHnpwaNavigate(
      route,
      { previousWasList = false, replace = false, focusList = false } = {}
    ) {
      const hash = this.api.formatHnpwaRoute(route);
      if (location.hash !== hash) {
        const nextUrl = new URL(location.href);
        nextUrl.hash = hash;
        const state = previousWasList
          ? { muzeSolidHnpwaPreviousWasList: true }
          : null;
        if (replace) {
          history.replaceState(state, '', nextUrl);
        }
        else {
          history.pushState(state, '', nextUrl);
        }
      }
      return this.actions.muzeSolidHnpwaApplyRoute(route, {
        focusDetail: Boolean(route.item),
        focusList
      });
    },
    muzeSolidHnpwaReadRoute() {
      const route = this.api.parseHnpwaRoute(location.hash);
      const key = `${route.section}|${route.page}|${route.item}`;
      if (key === this.runtime.routeKey) {
        return;
      }
      return this.actions.muzeSolidHnpwaApplyRoute(route, {
        focusDetail: Boolean(route.item),
        focusList: !route.item
      });
    },
    async muzeSolidHnpwaApplyRoute(
      route,
      { focusDetail = false, focusList = false } = {}
    ) {
      this.runtime.routeKey = `${route.section}|${route.page}|${route.item}`;
      const feedChanged =
        route.section !== this.runtime.section ||
        route.page !== this.runtime.page ||
        !this.runtime.feedLoaded;
      this.runtime.section = route.section;
      this.runtime.page = route.page;
      this.runtime.storiesModel.state.options.section = route.section;
      this.runtime.storiesModel.state.options.page = route.page;
      if (route.item || feedChanged) {
        this.runtime.storiesModel.state.options.selected = route.item;
      }
      this.actions.muzeSolidHnpwaRenderSections();
      if (feedChanged) {
        this.actions.muzeSolidHnpwaSetSearch('');
      }
      const tasks = [];
      if (feedChanged) {
        tasks.push(
          this.actions.muzeSolidHnpwaLoadFeed(route.section, route.page)
        );
      }
      if (route.item) {
        tasks.push(
          this.actions.muzeSolidHnpwaOpenItem(route.item, { focusDetail })
        );
      }
      else {
        this.actions.muzeSolidHnpwaCloseDetail({ focusList });
      }
      await Promise.all(tasks);
    },
    async muzeSolidHnpwaLoadFeed(section, page, { force = false } = {}) {
      const request = ++this.runtime.feedRequest;
      const info = this.api.sectionInfo(section);
      this.runtime.feedLoading = true;
      this.runtime.feedError = '';
      this.data.muzeSolidHnpwaContext = info.label + ' · page ' + page;
      this.data.muzeSolidHnpwaFeedErrorState = { hidden: '' };
      this.data.muzeSolidHnpwaFeedNoticeState = { hidden: '' };
      this.data.muzeSolidHnpwaFeedLoadingText =
        'Loading ' + info.title.toLowerCase() + '…';
      const cached = !force ? this.runtime.cache?.getFeed(section, page) : null;
      if (cached && Array.isArray(cached.data)) {
        this.runtime.storiesModel.state.data = cached.data;
        this.runtime.hasNext =
          page < info.maxPages && cached.data.length >= 25;
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: '' };
      }
      else {
        this.runtime.storiesModel.state.data = [];
        this.runtime.hasNext = false;
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: null };
      }
      this.actions.muzeSolidHnpwaRenderPaging();
      try {
        const result = await this.api.fetchFeed(section, page, {
          apiBase: this.runtime.apiBase,
          client: this.runtime.client,
          cache: this.runtime.cache
        });
        if (request !== this.runtime.feedRequest) {
          return;
        }
        this.runtime.feedLoaded = true;
        this.runtime.feedLoading = false;
        this.runtime.hasNext = result.hasNext;
        this.runtime.storiesModel.state.data = result.stories;
        this.actions.muzeSolidHnpwaRenderPaging();
        await this.binding.whenIdle();
        if (request !== this.runtime.feedRequest) {
          return;
        }
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: '' };
        if (result.source === 'cache') {
          this.data.muzeSolidHnpwaContext =
            info.label + ' · page ' + page + ' · cached';
          this.data.muzeSolidHnpwaFeedNotice =
            'Offline — showing cached ' +
            info.title.toLowerCase() +
            ' saved at ' +
            this.api.formatCachedTime(result.savedAt) +
            '.';
          this.data.muzeSolidHnpwaFeedNoticeState = { hidden: null };
        }
        else {
          this.data.muzeSolidHnpwaContext = info.label + ' · page ' + page;
        }
        const listPane = this.container.querySelector(
          '.muze-solid-hnpwa-list-pane'
        );
        if (listPane) {
          listPane.scrollTop = 0;
        }
      }
      catch (error) {
        if (request !== this.runtime.feedRequest) {
          return;
        }
        this.runtime.feedLoaded = false;
        this.runtime.feedLoading = false;
        this.runtime.feedError = error.message;
        this.runtime.storiesModel.state.data = [];
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: '' };
        this.data.muzeSolidHnpwaFeedError = error.message;
        this.data.muzeSolidHnpwaFeedErrorState = { hidden: null };
        this.actions.muzeSolidHnpwaRenderPaging();
      }
    }
  }
};

var detailTemplate = "<div style=\"display:contents\"><div class=\"muze-solid-hnpwa-detail-body\">\n  <div style=\"display:contents\" data-feature=\"muze-solid-hnpwa-detail-head\" data-simply-field=\"layout\"><template id=\"muze-solid-hnpwa-detail-head\"><header\n  class=\"solid-detail-head muze-solid-hnpwa-detail-head\"\n  aria-label=\"Selected story\"\n>\n  <p\n    class=\"solid-detail-context muze-solid-hnpwa-detail-context\"\n    aria-hidden=\"true\"\n    data-simply-field=\"muzeSolidHnpwaDetailContextState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-hidden\"\n  >\n    <span\n      data-simply-field=\"muzeSolidHnpwaDetailContext\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </p>\n  <h2\n    class=\"solid-section-title bm-title muze-solid-hnpwa-detail-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidHnpwaDetailTitleAttr\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"title\"\n  >\n    <span\n      data-simply-field=\"muzeSolidHnpwaDetailTitle\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </h2>\n</header>\n</template></div>\n\n  <div\n    class=\"solid-alert solid-alert-warning muze-solid-hnpwa-banner\"\n    role=\"status\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaItemNoticeState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#wifi-off\"></use>\n    </svg>\n    <div class=\"solid-alert-body\">\n      <p\n        class=\"solid-alert-text\"\n        data-simply-field=\"muzeSolidHnpwaItemNotice\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <div class=\"solid-alert-actions\">\n      <button\n        type=\"button\"\n        class=\"solid-button\"\n        data-simply-command=\"muzeSolidHnpwaRefreshItem\"\n      >\n        Retry\n      </button>\n    </div>\n  </div>\n\n  <div\n    class=\"muze-solid-hnpwa-loading\"\n    role=\"status\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaItemLoadingState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div class=\"solid-progress\" aria-hidden=\"true\">\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n    <p\n      class=\"muze-solid-hnpwa-sr\"\n      data-simply-field=\"muzeSolidHnpwaItemLoadingText\"\n      data-simply-transform=\"escape_html\"\n    >\n      Loading discussion…\n    </p>\n  </div>\n\n  <div\n    class=\"solid-alert solid-alert-error muze-solid-hnpwa-banner\"\n    role=\"status\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaItemErrorState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#alert-circle\"></use>\n    </svg>\n    <div class=\"solid-alert-body\">\n      <p class=\"solid-alert-title\">Could not load discussion</p>\n      <p\n        class=\"solid-alert-text\"\n        data-simply-field=\"muzeSolidHnpwaItemError\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <div class=\"solid-alert-actions\">\n      <button\n        type=\"button\"\n        class=\"solid-button\"\n        data-simply-command=\"muzeSolidHnpwaRefreshItem\"\n      >\n        Try again\n      </button>\n    </div>\n  </div>\n\n  <article\n    class=\"bm-reader muze-solid-hnpwa-reader\"\n    hidden\n    data-simply-field=\"muzeSolidHnpwaReaderState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div class=\"muze-solid-hnpwa-story-card\">\n      <p\n        class=\"bm-entry-source\"\n        hidden\n        data-simply-field=\"muzeSolidHnpwaStoryDomainState\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <a\n          class=\"muze-solid-hnpwa-source-link\"\n          target=\"_blank\"\n          rel=\"noopener\"\n          data-simply-field=\"muzeSolidHnpwaArticleLink\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        >\n          <span\n            data-simply-field=\"muzeSolidHnpwaDetailUrl\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n        </a>\n      </p>\n      <p\n        class=\"bm-entry-meta\"\n        data-simply-field=\"muzeSolidHnpwaDetailMeta\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <div\n        class=\"solid-prose muze-solid-hnpwa-story-body\"\n        hidden\n        data-simply-field=\"muzeSolidHnpwaItemContentState\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <div data-simply-field=\"muzeSolidHnpwaItemContentHtml\"></div>\n      </div>\n    </div>\n\n    <section class=\"muze-solid-hnpwa-discussion\" aria-label=\"Comments\">\n      <div class=\"muze-solid-hnpwa-comments-head\">\n        <h3\n          class=\"solid-group-title\"\n          data-simply-field=\"muzeSolidHnpwaCommentsHeading\"\n          data-simply-transform=\"escape_html\"\n        >\n          comments\n        </h3>\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-quiet muze-solid-hnpwa-collapse-all\"\n          hidden\n          data-simply-command=\"muzeSolidHnpwaToggleAllComments\"\n          data-simply-field=\"muzeSolidHnpwaCollapseAllButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <span\n            data-simply-field=\"muzeSolidHnpwaCollapseAllLabel\"\n            data-simply-transform=\"escape_html\"\n          >\n            Collapse all\n          </span>\n        </button>\n      </div>\n\n      <ol\n        class=\"muze-solid-hnpwa-comments\"\n        data-simply-list=\"muzeSolidHnpwaComments\"\n      >\n        <template>\n          <li\n            class=\"muze-solid-hnpwa-comment\"\n            data-simply-field=\"rowAttributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"data-hnpwa-depth data-hnpwa-collapsed\"\n          >\n            <div class=\"muze-solid-hnpwa-comment-head\">\n              <button\n                type=\"button\"\n                class=\"muze-solid-hnpwa-comment-toggle\"\n                data-simply-command=\"muzeSolidHnpwaToggleComment\"\n                data-simply-value=\":value.id\"\n                data-simply-field=\"toggleAttributes\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"aria-expanded aria-label\"\n              >\n                <span\n                  class=\"muze-solid-hnpwa-toggle-glyph\"\n                  aria-hidden=\"true\"\n                  data-simply-field=\"toggleGlyph\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n                <span\n                  class=\"muze-solid-hnpwa-comment-meta\"\n                  data-simply-field=\"meta\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n                <span\n                  class=\"muze-solid-hnpwa-collapsed-summary\"\n                  hidden\n                  data-simply-field=\"summaryAttributes\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"hidden\"\n                >\n                  <span\n                    data-simply-field=\"collapsedSummary\"\n                    data-simply-transform=\"escape_html\"\n                  ></span>\n                </span>\n              </button>\n            </div>\n            <div\n              class=\"bm-entry-note muze-solid-hnpwa-comment-body\"\n              data-simply-field=\"bodyAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <div\n                class=\"muze-solid-hnpwa-comment-html\"\n                data-simply-field=\"contentHtml\"\n              ></div>\n            </div>\n          </li>\n        </template>\n      </ol>\n\n      <div\n        class=\"solid-empty\"\n        hidden\n        data-simply-field=\"muzeSolidHnpwaNoCommentsState\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <p class=\"solid-empty-title\">no comments yet</p>\n        <p class=\"solid-empty-text\">\n          Join the conversation on Hacker News when you are ready.\n        </p>\n      </div>\n    </section>\n  </article>\n</div>\n\n<div class=\"solid-pane-end muze-solid-hnpwa-detail-bar\">\n  <nav\n    class=\"solid-command-bar solid-app-bar muze-solid-hnpwa-command-bar\"\n    aria-label=\"Story actions\"\n  >\n    <button\n      type=\"button\"\n      class=\"solid-command muze-solid-hnpwa-back\"\n      data-simply-command=\"muzeSolidHnpwaBack\"\n      aria-label=\"Back to stories\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#arrow-left\"></use></svg\n      >Back\n    </button>\n    <a\n      class=\"solid-command muze-solid-hnpwa-open-article\"\n      target=\"_blank\"\n      rel=\"noopener\"\n      aria-label=\"Open article\"\n      hidden\n      data-simply-field=\"muzeSolidHnpwaArticleLink\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href hidden\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#external-link\"></use></svg\n      >Open\n    </a>\n    <a\n      class=\"solid-command\"\n      target=\"_blank\"\n      rel=\"noopener\"\n      aria-label=\"Open on Hacker News\"\n      data-simply-field=\"muzeSolidHnpwaHnLink\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#message-square\"></use></svg\n      >HN\n    </a>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidHnpwaRefreshItem\"\n      aria-label=\"Refresh discussion\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#refresh-cw\"></use></svg\n      >Refresh\n    </button>\n    <div class=\"solid-menu-scope\">\n      <button\n        type=\"button\"\n        class=\"solid-command solid-menu-trigger\"\n        popovertarget=\"muze-solid-hnpwa-detail-menu\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#more-horizontal\"></use></svg\n        >More\n      </button>\n      <div class=\"solid-menu\" id=\"muze-solid-hnpwa-detail-menu\" popover>\n        <ul role=\"list\">\n          <li\n            hidden\n            data-simply-field=\"muzeSolidHnpwaArticleMenuItem\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidHnpwaCopyLink\"\n              data-simply-value-path=\"muzeSolidHnpwaDetailUrl\"\n            >\n              Copy article link\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidHnpwaCopyLink\"\n              data-simply-value-path=\"muzeSolidHnpwaDetailHnUrl\"\n            >\n              Copy HN link\n            </button>\n          </li>\n        </ul>\n      </div>\n    </div>\n  </nav>\n</div>\n</div>";

var detailHeadTemplate = "<header\n  class=\"solid-detail-head muze-solid-hnpwa-detail-head\"\n  aria-label=\"Selected story\"\n>\n  <p\n    class=\"solid-detail-context muze-solid-hnpwa-detail-context\"\n    aria-hidden=\"true\"\n    data-simply-field=\"muzeSolidHnpwaDetailContextState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-hidden\"\n  >\n    <span\n      data-simply-field=\"muzeSolidHnpwaDetailContext\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </p>\n  <h2\n    class=\"solid-section-title bm-title muze-solid-hnpwa-detail-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidHnpwaDetailTitleAttr\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"title\"\n  >\n    <span\n      data-simply-field=\"muzeSolidHnpwaDetailTitle\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </h2>\n</header>\n";

var styles = "@layer page {\n  .muze-solid-hnpwa-unselected > .solid-app-content {\n    padding-inline: 0;\n  }\n  .muze-solid-hnpwa-detail[data-solid-current] {\n    display: flex;\n    flex-direction: column;\n    block-size: 100%;\n    overflow-y: auto;\n    overflow-x: hidden;\n  }\n  .muze-solid-hnpwa-detail-body {\n    flex: 1 0 auto;\n    padding-block-end: 1.5rem;\n  }\n  .muze-solid-hnpwa-detail-head {\n    position: sticky;\n    inset-block-start: 0;\n    z-index: 3;\n    flex: none;\n    margin-inline: calc(-1 * var(--solid-inset));\n    margin-block-end: 0.375rem;\n    padding-inline: var(--solid-inset);\n    padding-block-end: 0.375rem;\n    background: var(--solid-surface);\n    --solid-detail-title-size: clamp(1.375rem, 2.5vw, 1.875rem);\n  }\n  .muze-solid-hnpwa-detail-head > .muze-solid-hnpwa-detail-title {\n    flex: 1 1 100%;\n    white-space: normal;\n    text-overflow: clip;\n    overflow-wrap: anywhere;\n    line-height: 1.25;\n  }\n  .muze-solid-hnpwa-detail-title:focus {\n    outline: none;\n  }\n  .muze-solid-hnpwa-detail-bar {\n    position: sticky;\n    inset-block-end: 0;\n    z-index: 2;\n    flex: none;\n    margin-block-start: auto;\n    margin-inline: calc(-1 * var(--solid-inset));\n  }\n  .muze-solid-hnpwa-open-article {\n    color: var(--solid-accent-text);\n  }\n  .muze-solid-hnpwa-reader {\n    max-inline-size: none;\n    margin-block: 0 1.5rem;\n  }\n  .muze-solid-hnpwa-story-card {\n    padding-block-end: 0.5rem;\n  }\n  .muze-solid-hnpwa-source-link {\n    color: var(--solid-accent-text);\n    overflow-wrap: anywhere;\n    text-decoration: none;\n  }\n  .muze-solid-hnpwa-source-link:hover,\n  .muze-solid-hnpwa-source-link:focus-visible {\n    text-decoration: underline;\n  }\n  .muze-solid-hnpwa-story-body {\n    max-inline-size: 42rem;\n    margin-block-start: 0.75rem;\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-hnpwa-discussion {\n    margin-block-start: 0.75rem;\n  }\n  .muze-solid-hnpwa-comments-head {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: baseline;\n    justify-content: space-between;\n    gap: 0.5rem;\n    margin-block-end: 0.5rem;\n  }\n  .muze-solid-hnpwa-comments-head > .solid-group-title {\n    margin: 0.5rem 0 0;\n  }\n  .muze-solid-hnpwa-collapse-all {\n    min-block-size: var(--solid-target);\n  }\n  .muze-solid-hnpwa-comments {\n    list-style: none;\n    margin: 0;\n    padding: 0;\n  }\n  .muze-solid-hnpwa-comment {\n    --hnpwa-indent: 1rem;\n    --hnpwa-depth: 0;\n    margin-inline-start: calc(var(--hnpwa-depth) * var(--hnpwa-indent));\n    padding-block: 0.5rem;\n  }\n  .muze-solid-hnpwa-comment[data-hnpwa-depth='0'] + .muze-solid-hnpwa-comment[data-hnpwa-depth='0'],\n  .muze-solid-hnpwa-comment:not([data-hnpwa-depth='0']) + .muze-solid-hnpwa-comment[data-hnpwa-depth='0'] {\n    margin-block-start: 0.75rem;\n  }\n  .muze-solid-hnpwa-comment[data-hnpwa-depth='1'] {\n    --hnpwa-depth: 1;\n  }\n  .muze-solid-hnpwa-comment[data-hnpwa-depth='2'] {\n    --hnpwa-depth: 2;\n  }\n  .muze-solid-hnpwa-comment[data-hnpwa-depth='3'] {\n    --hnpwa-depth: 3;\n  }\n  .muze-solid-hnpwa-comment[data-hnpwa-depth='4'] {\n    --hnpwa-depth: 4;\n  }\n  .muze-solid-hnpwa-comment[data-hnpwa-depth='5'] {\n    --hnpwa-depth: 5;\n  }\n  .muze-solid-hnpwa-comment[data-hnpwa-depth='6'] {\n    --hnpwa-depth: 6;\n  }\n  .muze-solid-hnpwa-comment-head {\n    display: flex;\n    align-items: center;\n  }\n  .muze-solid-hnpwa-comment-toggle {\n    display: inline-flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: 0.5rem;\n    min-block-size: var(--solid-target);\n    padding: 0.25rem 0.375rem 0.25rem 0;\n    border: 0;\n    background: transparent;\n    color: var(--solid-muted);\n    font: inherit;\n    font-size: 0.875rem;\n    text-align: start;\n    cursor: pointer;\n  }\n  .muze-solid-hnpwa-comment-toggle:hover,\n  .muze-solid-hnpwa-comment-toggle:focus-visible {\n    color: var(--solid-accent-text);\n  }\n  .muze-solid-hnpwa-toggle-glyph {\n    display: inline-grid;\n    place-items: center;\n    inline-size: 1.5rem;\n    block-size: 1.5rem;\n    background: var(--solid-chrome);\n    color: var(--solid-text);\n    font-size: 0.875rem;\n    line-height: 1;\n    flex: none;\n  }\n  .muze-solid-hnpwa-collapsed-summary {\n    color: var(--solid-accent-text);\n  }\n  .muze-solid-hnpwa-comment-body {\n    max-inline-size: 42rem;\n    margin-block-start: 0.25rem;\n    color: var(--solid-text);\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-hnpwa-comment-html > p:first-child,\n  .muze-solid-hnpwa-story-body p:first-child {\n    margin-block-start: 0;\n  }\n  .muze-solid-hnpwa-comment-html > p:last-child,\n  .muze-solid-hnpwa-story-body p:last-child {\n    margin-block-end: 0;\n  }\n  .muze-solid-hnpwa-comment-html a,\n  .muze-solid-hnpwa-story-body a {\n    color: var(--solid-accent-text);\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-hnpwa-comment-html pre,\n  .muze-solid-hnpwa-story-body pre {\n    overflow-x: auto;\n    max-inline-size: 100%;\n    padding: 0.625rem 0.75rem;\n    background: var(--solid-chrome);\n    font-size: 0.875rem;\n  }\n  .muze-solid-hnpwa-comment-html code,\n  .muze-solid-hnpwa-story-body code {\n    font-size: 0.9em;\n  }\n\n  /* Switch to single-column below 56rem so story headlines and nested comments\n     keep a comfortable reading measure on medium windows and tablets. */\n  @container solid-list-detail (width < 56rem) {\n    .muze-solid-hnpwa-list-pane,\n    .muze-solid-hnpwa-detail,\n    .muze-solid-hnpwa-unselected {\n      flex: 0 0 100%;\n    }\n    .swb-hnpwa-controls[data-muze-solid-hnpwa-detail] .muze-solid-hnpwa-list-pane,\n    .swb-hnpwa-controls:not([data-muze-solid-hnpwa-detail]) .muze-solid-hnpwa-detail,\n    .muze-solid-hnpwa-unselected {\n      display: none;\n    }\n    .muze-solid-hnpwa-header {\n      padding-inline-end: calc(\n        var(--solid-corner-inline-size, 5rem) + var(--solid-gap)\n      );\n    }\n  }\n\n  @container solid-list-detail (min-width: 56rem) {\n    .muze-solid-hnpwa-back:not(:focus) {\n      position: absolute;\n      inline-size: 1px;\n      block-size: 1px;\n      min-inline-size: 0;\n      min-block-size: 0;\n      margin: -1px;\n      padding: 0;\n      border: 0;\n      overflow: hidden;\n      clip-path: inset(50%);\n      white-space: nowrap;\n    }\n  }\n\n  @media (max-width: 30rem) {\n    .muze-solid-hnpwa-comment {\n      --hnpwa-indent: 0.625rem;\n    }\n    .swb-hnpwa:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-hnpwa-detail {\n      --solid-head-beside: 0px;\n      --solid-head-band: 0px;\n    }\n    .swb-hnpwa:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-hnpwa-detail-head {\n      padding-block-start: 3.5rem;\n    }\n    .swb-hnpwa:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-hnpwa-list-pane {\n      --solid-app-header-start: 3.75rem;\n    }\n    .swb-hnpwa:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-hnpwa-header {\n      padding-inline-end: var(--solid-inset);\n    }\n  }\n}\n";

const muzeSolidHnpwaDetail = {
  templates: {
    'muze-solid-hnpwa-detail': detailTemplate,
    'muze-solid-hnpwa-detail-head': detailHeadTemplate
  },
  styles: {
    'muze-solid-hnpwa-detail': styles
  },
  events: {
    muzeSolidHnpwaDetailFocus: {
      subscribe(notify) {
        const observer = new MutationObserver(notify);
        observer.observe(this.container, {
          subtree: true,
          attributes: true,
          attributeFilter: [
            'data-solid-current',
            'data-muze-solid-hnpwa-detail'
          ]
        });
        return () => observer.disconnect();
      },
      action: 'muzeSolidHnpwaApplyFocus'
    }
  },
  commands: {
    muzeSolidHnpwaBack(button) {
      button?.closest?.('[popover]')?.hidePopover();
      const route = this.api.parseHnpwaRoute(location.hash);
      if (route.item) {
        if (history.state?.muzeSolidHnpwaPreviousWasList) {
          history.back();
          return;
        }
        this.actions.muzeSolidHnpwaNavigate(
          { section: route.section, page: route.page, item: '' },
          { replace: true, focusList: true }
        );
        return;
      }
      this.actions.muzeSolidHnpwaCloseDetail({ focusList: true });
    },
    muzeSolidHnpwaRefreshItem(button) {
      button?.closest?.('[popover]')?.hidePopover();
      if (this.runtime.selectedItemId) {
        return this.actions.muzeSolidHnpwaOpenItem(
          this.runtime.selectedItemId,
          { focusDetail: false }
        );
      }
    },
    muzeSolidHnpwaCopyLink(button, url) {
      button?.closest?.('[popover]')?.hidePopover();
      return this.actions.muzeSolidHnpwaCopyAddress(url);
    },
    muzeSolidHnpwaToggleComment(_button, id) {
      if (!id) {
        return;
      }
      const collapsed = this.runtime.collapsedComments;
      if (collapsed.has(id)) {
        collapsed.delete(id);
      }
      else {
        collapsed.add(id);
      }
      this.actions.muzeSolidHnpwaRenderComments();
    },
    muzeSolidHnpwaToggleAllComments() {
      const comments = this.runtime.currentItem?.comments || [];
      if (!comments.length) {
        return;
      }
      const collapsed = this.runtime.collapsedComments;
      const topIds = comments
        .map((comment) => String(comment?.id ?? '').trim())
        .filter(Boolean);
      const allCollapsed = topIds.every((id) => collapsed.has(id));
      collapsed.clear();
      if (!allCollapsed) {
        for (const id of topIds) {
          collapsed.add(id);
        }
      }
      this.actions.muzeSolidHnpwaRenderComments();
    }
  },
  actions: {
    async muzeSolidHnpwaCopyAddress(url) {
      if (!url) {
        return;
      }
      try {
        await navigator.clipboard.writeText(url);
        this.runtime.host.notify(url, { title: 'Link copied' });
      }
      catch {
        window.prompt('Copy this link', url);
      }
    },
    muzeSolidHnpwaApplyFocus() {
      if (this.runtime.focusList) {
        const selected =
          this.container.querySelector(
            '.muze-solid-hnpwa-row[aria-current="true"]'
          ) ||
          this.container.querySelector(
            '.muze-solid-hnpwa-row[href*="item=' +
              this.runtime.lastSelectedItemId +
              '"]'
          ) ||
          this.container.querySelector('.muze-solid-hnpwa-row');
        if (selected?.checkVisibility()) {
          this.runtime.focusList = false;
          selected.focus({ preventScroll: true });
        }
        return;
      }
      if (!this.runtime.focusDetail) {
        return;
      }
      const heading = this.container.querySelector(
        '.muze-solid-hnpwa-detail-title'
      );
      if (heading?.getClientRects().length && !heading.closest('[hidden]')) {
        this.runtime.focusDetail = false;
        heading.focus({ preventScroll: true });
      }
    },
    async muzeSolidHnpwaCloseDetail({ focusList = false } = {}) {
      this.runtime.itemRequest += 1;
      if (this.runtime.selectedItemId) {
        this.runtime.lastSelectedItemId = this.runtime.selectedItemId;
      }
      this.runtime.selectedItemId = '';
      this.runtime.currentItem = null;
      this.data.muzeSolidHnpwaLocation = {
        'data-muze-solid-hnpwa-detail': null
      };
      this.data.muzeSolidHnpwaDetailState = {
        'data-solid-current': null
      };
      document.title = 'Hacker News';
      this.runtime.focusDetail = false;
      this.runtime.focusList = focusList;
      if (focusList) {
        await this.binding.whenIdle();
        this.actions.muzeSolidHnpwaApplyFocus();
      }
    },
    muzeSolidHnpwaApplyStoryHeader(story) {
      const title = story?.title || 'Story #' + this.runtime.selectedItemId;
      const context =
        story?.domain ||
        this.api.sectionInfo(this.runtime.section).title;
      const externalUrl = story?.url || '';
      const hnUrl =
        story?.hnUrl ||
        this.api.HNPWA_SITE_BASE + '/item?id=' + this.runtime.selectedItemId;
      this.data.muzeSolidHnpwaDetailTitle = title;
      this.data.muzeSolidHnpwaDetailTitleAttr = { title };
      this.data.muzeSolidHnpwaDetailContext = context;
      this.data.muzeSolidHnpwaDetailContextState = {
        'aria-hidden': context ? null : 'true'
      };
      this.data.muzeSolidHnpwaDetailUrl = externalUrl;
      this.data.muzeSolidHnpwaDetailHnUrl = hnUrl;
      this.data.muzeSolidHnpwaArticleLink = {
        href: externalUrl || null,
        hidden: externalUrl ? null : ''
      };
      this.data.muzeSolidHnpwaArticleMenuItem = {
        hidden: externalUrl ? null : ''
      };
      this.data.muzeSolidHnpwaHnLink = { href: hnUrl };
      this.data.muzeSolidHnpwaStoryDomainState = {
        hidden: externalUrl ? null : ''
      };
      this.data.muzeSolidHnpwaDetailMeta = story?.meta || '';
      document.title = title + ' · Hacker News';
    },
    muzeSolidHnpwaRenderComments() {
      const item = this.runtime.currentItem;
      const comments = item?.comments || [];
      const rows = this.api.flattenComments(
        comments,
        this.runtime.collapsedComments
      );
      this.data.muzeSolidHnpwaComments = rows;
      const total = item?.commentsCount ?? rows.length;
      this.data.muzeSolidHnpwaCommentsHeading =
        total === 1 ? '1 comment' : total + ' comments';
      this.data.muzeSolidHnpwaNoCommentsState = {
        hidden: rows.length ? '' : null
      };
      const topIds = comments
        .map((comment) => String(comment?.id ?? '').trim())
        .filter(Boolean);
      const hasTop = topIds.length > 0;
      const allCollapsed =
        hasTop && topIds.every((id) => this.runtime.collapsedComments.has(id));
      this.data.muzeSolidHnpwaCollapseAllButton = {
        hidden: hasTop ? null : ''
      };
      this.data.muzeSolidHnpwaCollapseAllLabel = allCollapsed
        ? 'Expand all'
        : 'Collapse all';
    },
    async muzeSolidHnpwaOpenItem(id, { focusDetail = false } = {}) {
      const request = ++this.runtime.itemRequest;
      this.runtime.selectedItemId = id;
      this.runtime.lastSelectedItemId = id;
      this.runtime.collapsedComments = new Set();
      this.runtime.storiesModel.state.options.selected = id;
      this.data.muzeSolidHnpwaLocation = {
        'data-muze-solid-hnpwa-detail': ''
      };
      this.data.muzeSolidHnpwaDetailState = {
        'data-solid-current': ''
      };
      const preview = this.runtime.storiesModel.state.data.find(
        (story) => story.id === id
      );
      this.actions.muzeSolidHnpwaApplyStoryHeader(preview || { id });
      this.data.muzeSolidHnpwaItemNoticeState = { hidden: '' };
      this.data.muzeSolidHnpwaItemErrorState = { hidden: '' };
      this.data.muzeSolidHnpwaReaderState = { hidden: '' };
      this.data.muzeSolidHnpwaItemLoadingText = 'Loading discussion…';
      this.data.muzeSolidHnpwaItemLoadingState = { hidden: null };
      this.data.muzeSolidHnpwaItemContentHtml = '';
      this.data.muzeSolidHnpwaItemContentState = { hidden: '' };
      this.data.muzeSolidHnpwaComments = [];
      const detailPane = this.container.querySelector(
        '.muze-solid-hnpwa-detail'
      );
      if (detailPane) {
        detailPane.scrollTop = 0;
      }
      this.runtime.focusList = false;
      this.runtime.focusDetail = focusDetail;
      if (focusDetail) {
        this.actions.muzeSolidHnpwaApplyFocus();
      }

      try {
        const result = await this.api.fetchItem(id, {
          apiBase: this.runtime.apiBase,
          client: this.runtime.client,
          cache: this.runtime.cache
        });
        if (request !== this.runtime.itemRequest) {
          return;
        }
        this.runtime.currentItem = result.item;
        this.actions.muzeSolidHnpwaApplyStoryHeader(result.item);
        this.data.muzeSolidHnpwaItemContentHtml = result.item.contentHtml;
        this.data.muzeSolidHnpwaItemContentState = {
          hidden: result.item.contentHtml ? null : ''
        };
        if (result.source === 'cache') {
          this.data.muzeSolidHnpwaItemNotice =
            'Offline — showing cached discussion saved at ' +
            this.api.formatCachedTime(result.savedAt) +
            '.';
          this.data.muzeSolidHnpwaItemNoticeState = { hidden: null };
        }
        this.actions.muzeSolidHnpwaRenderComments();
        await this.binding.whenIdle();
        if (request !== this.runtime.itemRequest) {
          return;
        }
        this.data.muzeSolidHnpwaReaderState = { hidden: null };
        this.data.muzeSolidHnpwaItemLoadingState = { hidden: '' };
      }
      catch (error) {
        if (request !== this.runtime.itemRequest) {
          return;
        }
        this.runtime.currentItem = null;
        this.data.muzeSolidHnpwaItemLoadingState = { hidden: '' };
        this.data.muzeSolidHnpwaItemError = error.message;
        this.data.muzeSolidHnpwaItemErrorState = { hidden: null };
      }
    }
  }
};

const lifecycle = {
  actions: {
    async initialize() {
      this.runtime.apiBase = this.api.HNPWA_API_BASE;
      this.runtime.client = null;
      this.runtime.cache = this.api.createHnpwaCache();
      this.runtime.section = 'news';
      this.runtime.page = 1;
      this.runtime.hasNext = false;
      this.runtime.feedLoaded = false;
      this.runtime.feedLoading = false;
      this.runtime.feedError = '';
      this.runtime.feedRequest = 0;
      this.runtime.itemRequest = 0;
      this.runtime.selectedItemId = '';
      this.runtime.lastSelectedItemId = '';
      this.runtime.currentItem = null;
      this.runtime.collapsedComments = new Set();
      this.runtime.focusDetail = false;
      this.runtime.focusList = false;

      this.actions.muzeSolidHnpwaInitializeList();
      this.actions.muzeSolidHnpwaRenderSections();
      this.actions.muzeSolidHnpwaRenderPaging();
      this.runtime.host.manage({});
      this.eventBindings.start();

      const initial = this.api.parseHnpwaRoute(location.hash);
      this.runtime.initialLoad = this.actions.muzeSolidHnpwaApplyRoute(
        initial,
        { focusDetail: false }
      );
    },
    cleanup() {
      simply.destroy(this.runtime.storiesEffect);
      this.runtime.storiesModel?.destroy();
    }
  }
};

var componentSources0 = { "muzeSolidHnpwaNavigation": { url: new URL('../../authoring/hnpwa-navigation-muzeSolidHnpwaNavigation.entries-BKSQSZ1V.js', import.meta.url).href } };

var componentSources1 = { "muzeSolidHnpwaDetail": { url: new URL('../../authoring/hnpwa-detail-muzeSolidHnpwaDetail.entries-BcbdLoDD.js', import.meta.url).href } };

var componentSources2 = { "lifecycle": { url: new URL('../../authoring/lifecycle-lifecycle.entries-DG1OM0iu.js', import.meta.url).href } };

var sources = { "muzeSolidHnpwaNavigation": componentSources0["muzeSolidHnpwaNavigation"], "muzeSolidHnpwaDetail": componentSources1["muzeSolidHnpwaDetail"], "lifecycle": componentSources2["lifecycle"], "solidDialog": componentSources4["solidDialog"] };

const host = shell({
  acceptLaunch: true,
  toastMessages: true,
  templates: { account: accountTemplate }
});

const definition = {
  container: host.main,
  components: {
    solidDialog,
    solidToast,
    muzeSolidHnpwaNavigation,
    muzeSolidHnpwaDetail,
    lifecycle
  },
  data: {
    solidNotice: { title: '', text: '', visibility: { hidden: '' } },
    muzeSolidHnpwaLocation: { 'data-muze-solid-hnpwa-detail': null },
    muzeSolidHnpwaContext: 'top · page 1',
    muzeSolidHnpwaSections: [],
    muzeSolidHnpwaStories: [],
    muzeSolidHnpwaFeedNoticeState: { hidden: '' },
    muzeSolidHnpwaFeedNotice: '',
    muzeSolidHnpwaFeedErrorState: { hidden: '' },
    muzeSolidHnpwaFeedError: '',
    muzeSolidHnpwaFeedLoadingState: { hidden: '' },
    muzeSolidHnpwaFeedLoadingText: 'Loading stories…',
    muzeSolidHnpwaEmptyState: { hidden: '' },
    muzeSolidHnpwaEmptyTitle: '',
    muzeSolidHnpwaEmptyText: '',
    muzeSolidHnpwaSearchPanel: { hidden: '' },
    muzeSolidHnpwaSearchButton: { 'aria-expanded': 'false' },
    muzeSolidHnpwaSearchQuery: '',
    muzeSolidHnpwaSearchResults: '',
    muzeSolidHnpwaPrevPage: { href: null, 'aria-disabled': 'true' },
    muzeSolidHnpwaNextPage: { href: null, 'aria-disabled': 'true' },
    muzeSolidHnpwaDetailState: {
      'data-solid-current': null
    },
    muzeSolidHnpwaDetailContext: '',
    muzeSolidHnpwaDetailContextState: { 'aria-hidden': 'true' },
    muzeSolidHnpwaDetailTitle: '',
    muzeSolidHnpwaDetailTitleAttr: {},
    muzeSolidHnpwaDetailUrl: '',
    muzeSolidHnpwaDetailHnUrl: '',
    muzeSolidHnpwaArticleLink: { href: null, hidden: '' },
    muzeSolidHnpwaArticleMenuItem: { hidden: '' },
    muzeSolidHnpwaHnLink: { href: HNPWA_SITE_BASE },
    muzeSolidHnpwaStoryDomainState: { hidden: '' },
    muzeSolidHnpwaDetailMeta: '',
    muzeSolidHnpwaItemNoticeState: { hidden: '' },
    muzeSolidHnpwaItemNotice: '',
    muzeSolidHnpwaItemLoadingState: { hidden: '' },
    muzeSolidHnpwaItemLoadingText: 'Loading discussion…',
    muzeSolidHnpwaItemErrorState: { hidden: '' },
    muzeSolidHnpwaItemError: '',
    muzeSolidHnpwaReaderState: { hidden: '' },
    muzeSolidHnpwaItemContentState: { hidden: '' },
    muzeSolidHnpwaItemContentHtml: '',
    muzeSolidHnpwaCommentsHeading: 'comments',
    muzeSolidHnpwaCollapseAllButton: { hidden: '' },
    muzeSolidHnpwaCollapseAllLabel: 'Collapse all',
    muzeSolidHnpwaComments: [],
    muzeSolidHnpwaNoCommentsState: { hidden: '' }
  },
  api: {
    HNPWA_API_BASE,
    HNPWA_SECTIONS,
    HNPWA_SITE_BASE,
    createHnpwaCache,
    fetchFeed,
    fetchItem,
    flattenComments,
    formatCachedTime,
    formatHnpwaRoute,
    parseHnpwaRoute,
    sectionInfo
  },
  runtime: { host }
};

const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
ui.definition.modules = {
  hnpwaData: {
    sourceUrl: hnpwaDataSource,
    origin: 'apps/hnpwa/src/data.mjs',
    dependencies: ['@muze-labs/solid-app-data']
  }
};
simply.installEvents(ui);
await ui.actions.initialize();
ui.definition.instances = {
  account: host.view
};
window.solidHnpwa = { host, ui };
globalThis.muzeSolidHnpwaApp = ui;
//# sourceMappingURL=index.js.map
