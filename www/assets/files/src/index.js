import { x as breadcrumbs, y as componentSources4$1, t as shell, z as readableErrorMessage, e as readProfile, A as solidToast, B as solidConfirm, w as solidDialog } from '../../shared/ui.js';
import { E as requireOk, v as valueAt, a6 as SolidAdapter, N as loadContainerMetadata, a7 as reportedWriteAccess, S as StateGraph, a as apps, n as named, b as literal, Q as xsd, K as parentContainer, a8 as unmarkResourceDeleted, D as createSolidMetroClient, a9 as storageRoot, aa as markResourceDeleted, ab as linkTargets, U as readFile, V as copyBytes, g as prepareDefinition, ac as linkState, h as httpUrl, w as writeFragmentRoute, ad as readFragmentRoute, f as launchUrl, ae as readRecipient, $ as selectRecipientCapability, af as browseRequest, a0 as browseCapability, ag as AppState, ah as viewResourceCapability, W as WorkspaceBroker, ai as EmbeddedView, y as exposeDefinition } from '../../shared/data.js';

var fileDataSource = new URL('../../authoring/data.module-source-B3EywEde.js', import.meta.url).href;

// A folder view shows what is on the Pod now. 'no-cache' makes the browser
// check with the Pod instead of reusing an older copy, which can happen for
// a public folder and would hide a folder or file the user just added. When
// nothing changed, the Pod answers 304 without sending the listing again.
// After a write or delete, 'reload' bypasses conditional cache reuse so a
// coarse-grained container ETag (such as 1-second mtime) cannot serve a
// stale 304 listing.
const current = { cache: 'no-cache' };
const reloaded = { cache: 'reload' };

async function listFolder(session, root, url, { fresh = false } = {}) {
  const mode = fresh ? reloaded : current;
  const adapter = new SolidAdapter(root, {
    metroClient: session.client,
    // SolidAdapter.list() takes no request options; pass ours to contains().
    solid: {
      contains: (folder, options) =>
        session.solid.contains(folder, { ...options, ...mode })
    }
  });
  const entries = await adapter.list(url);
  // Ask as the signed-in user, so a public folder reports the user's access.
  const { result: response, asUser } = await session.sendAsUser(
    (client) => client.head(url, mode)
  );
  // Link metadata marks deleted items, which Files hides.
  let metadata = null;
  const permissions = response.ok && asUser
    ? response.headers.get('WAC-Allow') : null;
  if (![403, 405].includes(response.status)) {
    try {
      metadata = await loadContainerMetadata(session.client, url, {
        response, ...mode
      });
    }
    catch (error) {
      if ((error.status ?? error.cause?.status) !== 403) {
        throw error;
      }
    }
  }
  // The container can allow new members. The Pod checks the new URI on PUT.
  const readOnly = reportedWriteAccess(permissions, 'add-member') === false;
  return { entries, metadata, readOnly };
}

const formats = [
  { kind: 'PDF', icon: 'file', name: /\.pdf$/i, media: /application\/pdf/i },
  { kind: 'Image', icon: 'image',
    name: /\.(png|jpe?g|gif|webp|svg|avif)$/i, media: /image\//i },
  { kind: 'Audio', icon: 'music',
    name: /\.(mp3|ogg|wav|flac)$/i, media: /audio\//i },
  { kind: 'Video', icon: 'film',
    name: /\.(mp4|webm|mov)$/i, media: /video\//i },
  { kind: 'Archive', icon: 'archive',
    name: /\.(zip|tar|gz|7z)$/i, media: /application\/(zip|gzip)/i },
  { kind: 'Linked data', icon: 'share-2', name: /\.ttl$/i,
    media: /text\/turtle/i },
  { kind: 'Text', icon: 'file-text',
    name: /\.(txt|md|log|csv|html)$/i, media: /text\//i }
];

function formatSize(bytes) {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];
  let size = bytes;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) {
    size /= 1000;
    unit += 1;
  }
  return new Intl.NumberFormat(undefined, {
    style: 'unit', unit: units[unit], maximumFractionDigits: 1
  }).format(size);
}

const sortOrders = {
  'name-asc': { sortBy: 'name', direction: 'asc', label: 'Name (A–Z)' },
  'name-desc': { sortBy: 'name', direction: 'desc', label: 'Name (Z–A)' },
  'modified-desc': {
    sortBy: 'modified', direction: 'desc', label: 'Newest first'
  },
  'modified-asc': {
    sortBy: 'modified', direction: 'asc', label: 'Oldest first'
  }
};

const nameCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base'
});

// Solid Protocol 0.11 §4.3.1: servers SHOULD include dcterms:modified and/or
// stat:mtime (Unix seconds) on contained resources, unless inapplicable.
function entryModifiedTime(resource) {
  const modified = valueAt(resource, 'http://purl.org/dc/terms/modified');
  if (modified != null && modified !== '') {
    const time = modified instanceof Date
      ? modified.getTime()
      : Date.parse(String(modified));
    if (Number.isFinite(time)) {
      return time;
    }
  }
  const mtime = valueAt(resource, 'http://www.w3.org/ns/posix/stat#mtime');
  if (mtime != null && mtime !== '') {
    const seconds = Number(mtime);
    if (Number.isFinite(seconds)) {
      return seconds * 1000;
    }
  }
  return null;
}

function compareEntries(
  left,
  right,
  { sortBy = 'name', direction = 'asc' } = {}
) {
  const leftFolder = left.type === 'folder' ? 0 : 1;
  const rightFolder = right.type === 'folder' ? 0 : 1;
  if (leftFolder !== rightFolder) {
    return leftFolder - rightFolder;
  }
  if (sortBy === 'modified') {
    const leftKnown = Number.isFinite(left.modified);
    const rightKnown = Number.isFinite(right.modified);
    if (leftKnown !== rightKnown) {
      return leftKnown ? -1 : 1;
    }
    if (leftKnown && left.modified !== right.modified) {
      return direction === 'asc'
        ? left.modified - right.modified
        : right.modified - left.modified;
    }
  }
  const byName =
    nameCollator.compare(left.name, right.name) ||
    left.name.localeCompare(right.name);
  if (sortBy === 'name' && direction === 'desc') {
    return -byName;
  }
  return byName;
}

const extensionMediaTypes = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  ttl: 'text/turtle',
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  log: 'text/plain',
  csv: 'text/csv',
  html: 'text/html',
  htm: 'text/html',
  json: 'application/json',
  jsonld: 'application/ld+json',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  zip: 'application/zip',
  gz: 'application/gzip'
};

const ianaPrefix = /^https?:\/\/www\.w3\.org\/ns\/iana\/media-types\/([^#?]+)/i;

function normalizeMediaType(value) {
  if (typeof value !== 'string') {
    return '';
  }
  const match = value.trim().match(ianaPrefix);
  const raw = match ? match[1] : value;
  const clean = raw.split(';')[0].trim().toLowerCase();
  if (!clean || clean === 'application/octet-stream') {
    return '';
  }
  return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(clean) ? clean : '';
}

function entryMediaType(entry) {
  if (!entry || entry.type === 'folder') {
    return '';
  }
  const format = entry.resource
    ? valueAt(entry.resource, 'http://purl.org/dc/terms/format')
    : null;
  const declared = normalizeMediaType(
    (typeof format === 'string' ? format : format?.id) ||
      entry.mediaType ||
      (entry.type && entry.type.includes('/') ? entry.type : '')
  );
  if (declared) {
    return declared;
  }
  const name = String(entry.name || '');
  const dot = name.lastIndexOf('.');
  if (dot > 0 && dot < name.length - 1) {
    return extensionMediaTypes[name.slice(dot + 1).toLowerCase()] || '';
  }
  return '';
}

function matchesAccept(entry, accept) {
  if (!accept?.length) {
    return true;
  }
  if (entry?.type === 'folder') {
    return true;
  }
  const mediaType = entryMediaType(entry);
  if (!mediaType) {
    return false;
  }
  const [group] = mediaType.split('/');
  return accept.some((pattern) => {
    const clean = String(pattern || '').trim().toLowerCase();
    if (!clean) {
      return false;
    }
    if (clean === '*/*' || clean === mediaType) {
      return true;
    }
    if (clean.endsWith('/*')) {
      return clean.slice(0, -2) === group;
    }
    return false;
  });
}

function acceptHint(accept) {
  if (
    accept?.length &&
    accept.every((pattern) => String(pattern).toLowerCase().startsWith('image/'))
  ) {
    return 'Choose an image file.';
  }
  return 'This file format is not accepted.';
}

function describeEntry(entry, name) {
  const format = valueAt(entry.resource, 'http://purl.org/dc/terms/format');
  const type = format?.id ?? format;
  const { kind, icon } = entry.type === 'folder'
    ? { kind: 'Folder', icon: 'folder' }
    : formats.find(({ media }) => typeof type === 'string' && media.test(type)) ||
      formats.find((format) => format.name.test(name)) ||
      { kind: 'File', icon: 'file' };
  const size = valueAt(entry.resource, 'http://www.w3.org/ns/posix/stat#size');
  const modified = entryModifiedTime(entry.resource);
  const note = [kind];
  if (size != null && Number.isFinite(Number(size)) && Number(size) >= 0) {
    note.push(formatSize(Number(size)));
  }
  if (modified !== null) {
    note.push(new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium'
    }).format(new Date(modified)));
  }
  return { kind, icon, note: note.join(' · '), modified };
}

async function readDownload(session, url) {
  const response = requireOk(await session.client.get(url, {
    headers: { Accept: '*/*' }
  }));
  return response.blob();
}

// "photo.jpg" becomes "photo (2).jpg"; a name without an extension, or one
// starting with a dot such as ".env", gets the number at the end.
function numberedName(name, number) {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) {
    return name + ' (' + number + ')';
  }
  return name.slice(0, dot) + ' (' + number + ')' + name.slice(dot);
}

function putFile(session, url, file, condition) {
  return session.client.put(url, {
    body: file,
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      ...condition
    }
  });
}

// Replaces the file that is there now. RFC 9110 §13.1.1: If-Match with the
// file's ETag only replaces that version. Community Solid Server refuses
// If-Match: * on a resource without an ETag, so '*' is only the fallback.
async function replaceFile(session, url, file) {
  const current = await session.client.head(url);
  const etag = current.ok ? current.headers.get('ETag') : null;
  return putFile(session, url, file, { 'If-Match': etag || '*' });
}

// Stores the upload next to the existing file under the first free numbered
// name. Each try still refuses to overwrite (If-None-Match: *).
async function keepBoth(session, urlFor, file) {
  for (let number = 2; number <= 100; number++) {
    const url = urlFor(numberedName(file.name, number));
    const response = await putFile(session, url, file, {
      'If-None-Match': '*'
    });
    if (response.status !== 412) {
      return { response, url };
    }
  }
  throw new Error(
    'files: There are already too many copies of “' + file.name + '”.'
  );
}

// Uploads files one by one without ever overwriting by accident: the PUT
// carries If-None-Match: * (RFC 9110 §13.1.2), so a name that is already
// taken answers 412. onExisting(file) then decides: 'replace', 'keep' (store
// a numbered copy) or 'skip'. Without onExisting the upload stops with a
// clear message. Returns the number saved, their addresses and the names
// that were skipped.
async function uploadFiles(
  session,
  files,
  urlFor,
  { onProgress, onExisting } = {}
) {
  const uploaded = [];
  const skipped = [];
  const total = files.length;
  try {
    for (const file of files) {
      const done = uploaded.length + skipped.length;
      onProgress?.({ phase: 'start', done, total, file });
      let url = urlFor(file.name);
      let response = await putFile(session, url, file, {
        'If-None-Match': '*'
      });
      if (response.status === 412) {
        if (!onExisting) {
          throw new Error(
            'files: A file named “' + file.name + '” already exists here.'
          );
        }
        const choice = await onExisting(file);
        if (choice === 'replace') {
          response = await replaceFile(session, url, file);
        }
        else if (choice === 'keep') {
          ({ response, url } = await keepBoth(session, urlFor, file));
        }
        else {
          skipped.push(file.name);
          onProgress?.({ phase: 'done', done: done + 1, total, file });
          continue;
        }
      }
      requireOk(response);
      uploaded.push(url);
      onProgress?.({ phase: 'done', done: done + 1, total, file });
    }
  }
  catch (error) {
    const saved = uploaded.length;
    // The reason keeps its sentence but not its module name: only the start
    // of a message carries one.
    const reason = String(error.message).replace(/^[a-z][a-z0-9-]*: /, '');
    const wrapped = new Error(
      `files: ${saved} of ${total} files uploaded. ${reason}`
    );
    wrapped.saved = saved;
    wrapped.uploaded = uploaded;
    throw wrapped;
  }
  return { saved: uploaded.length, uploaded, skipped };
}

var accountTemplate = "<div style=\"display:contents\"><div class=\"swb-suite-account-chrome\">\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</div>\n</div>";

var trashSource = new URL('../../authoring/trash.module-source-HRPornbW.js', import.meta.url).href;

// Deletes waiting for a connection. When the user deletes while not
// connected, Files remembers the move to the trash on this device and
// carries it out once connected. The list is kept per account as Turtle.

const prefix = 'urn:muze:solid-apps:files:pending-delete:';

function storageKey(webId) {
  return 'solid-files.pending-deletes:' + webId;
}

// [{ url, id, requestedAt }], oldest first.
function loadPendingDeletes(webId) {
  const graph = new StateGraph(localStorage.getItem(storageKey(webId)) || '');
  const pending = [];
  for (const quad of graph.quads) {
    if (quad.predicate.id !== apps + 'pendingDelete') {
      continue;
    }
    const subject = quad.subject;
    pending.push({
      url: quad.object.id,
      id: subject.id.slice(prefix.length),
      requestedAt: new Date(
        graph.one(subject, apps + 'requestedAt', 'dateTime', true).value
      )
    });
  }
  return pending.sort((left, right) => left.requestedAt - right.requestedAt);
}

function savePendingDeletes(webId, pending) {
  const graph = new StateGraph('');
  for (const { url, id, requestedAt } of pending) {
    const subject = named(prefix + id);
    graph.add(subject, apps + 'pendingDelete', named(url));
    graph.add(subject, apps + 'requestedAt',
      literal(requestedAt.toISOString(), xsd + 'dateTime'));
  }
  if (pending.length) {
    localStorage.setItem(storageKey(webId), graph.write());
  }
  else {
    localStorage.removeItem(storageKey(webId));
  }
}

// The trash folder: deleting in Files moves a file or folder into `.trash/`
// at the root of the storage it lives in, so other apps no longer see it,
// and it can be restored to where it was. Each trashed item gets its own
// folder, `.trash/<id>/<name>`, and a small Turtle record `.trash/<id>.ttl`
// that says where it came from.
//
// Solid has no server-side move, so moving reads each file and writes it
// into the trash (the bytes pass through the browser; nothing is kept on the
// device), then deletes the original. The steps can be repeated safely:
// writes never overwrite (If-None-Match: *) and deleting something already
// gone is fine, so an interrupted move or restore can simply be run again.

const trashFolderName = '.trash/';
const daysKept = 30;
const acl = 'http://www.w3.org/ns/auth/acl#';

function isFolder(url) {
  return url.endsWith('/');
}

// The last path segment, with a folder's trailing slash: "notes/" or "a.txt".
function nameOf(url) {
  const path = new URL(url).pathname;
  const name = path.replace(/\/$/, '').split('/').pop();
  return isFolder(url) ? name + '/' : name;
}

// Everything to handle when deleting or moving url: the item itself and,
// for a folder, everything inside it. Parents come before their contents.
async function itemsOf(session, url) {
  const items = [url];
  if (isFolder(url)) {
    const entries = await session.solid.contains(url, { cache: 'no-cache' });
    for (const entry of entries) {
      items.push(...(await itemsOf(session, entry.url)));
    }
  }
  return items;
}

async function deletionSummary(session, url) {
  const items = await itemsOf(session, url);
  const inside = items.slice(1);
  return {
    url,
    items,
    folders: inside.filter(isFolder).length,
    files: inside.filter((item) => !isFolder(item)).length
  };
}

// Creates a folder; one that already exists is fine.
async function makeFolder(session, url) {
  const response = await session.client.put(url, {
    body: '',
    headers: {
      'Content-Type': 'text/turtle',
      'If-None-Match': '*',
      Link: '<http://www.w3.org/ns/ldp#BasicContainer>; rel="type"'
    }
  });
  if (response.status !== 412) {
    requireOk(response);
  }
}

// Copies one file to target unless something is already there. Returns the
// source's ETag, so the source is only deleted while it is still this copy.
async function copyFile(session, source, target) {
  const content = await readFile(session.client, source);
  if (!content) {
    return null;
  }
  const response = await session.client.put(target, {
    body: copyBytes(content, { source, target }),
    headers: { 'Content-Type': content.type, 'If-None-Match': '*' }
  });
  if (response.status !== 412) {
    requireOk(response);
  }
  return content.etag;
}

// Copies url and everything inside it to destination (same shape).
async function copyTree(session, url, destination, { items, onStep } = {}) {
  items ??= await itemsOf(session, url);
  const versions = new Map();
  for (const item of items) {
    const target = destination + item.slice(url.length);
    if (isFolder(item)) {
      await makeFolder(session, target);
    }
    else {
      versions.set(item, await copyFile(session, item, target));
    }
    onStep?.(item);
  }
  return { items, versions };
}

// Deletes items deepest first. A file is only deleted while it still has
// the version that was copied. Something already gone is fine. Stops at the
// first failure and reports what remains.
async function removeItems(session, items, versions = new Map(), { onStep } = {}) {
  const order = [...items].reverse();
  for (const [index, item] of order.entries()) {
    const version = versions.get(item);
    const response = await session.client.delete(item, {
      redirect: 'error',
      headers: version ? { 'If-Match': version } : {}
    });
    if (response.status === 404) {
      onStep?.(item);
      continue;
    }
    if (!response.ok) {
      const error = new Error(
        response.status === 412
          ? 'files: “' + nameOf(item) + '” changed while it was being ' +
            'deleted. It was kept.'
          : 'files: “' + nameOf(item) + '” could not be deleted (' +
            response.status + ').'
      );
      error.status = response.status;
      error.remaining = order.slice(index).reverse();
      throw error;
    }
    onStep?.(item);
  }
}

function deletePermanently(session, summary, { onProgress } = {}) {
  const total = summary.items.length;
  let done = 0;
  onProgress?.({ phase: 'deleting', done, total });
  return removeItems(session, summary.items, new Map(), {
    onStep: (item) => {
      done += 1;
      onProgress?.({ phase: 'deleting', done, total, item });
    }
  });
}

// Prepares `.trash/` in a storage. In the user's own storage it gets an
// owner-only access rule (WAC). Returns whether it is private: false when
// anyone can read it, null when that could not be checked.
async function prepareTrash(session, root) {
  const trash = root + trashFolderName;
  const existing = await session.client.head(trash);
  if (existing.status === 404) {
    await makeFolder(session, trash);
    if (session.storage.includes(root)) {
      await restrictToOwner(session, trash);
    }
  }
  const anonymous = createSolidMetroClient(trash, { oidc: false, oldm: false });
  const response = await anonymous.head(trash);
  if ([401, 403].includes(response.status)) {
    return true;
  }
  return response.ok ? false : null;
}

async function restrictToOwner(session, folder) {
  const response = await session.client.head(folder);
  const [rules] = linkTargets(response.headers.get('Link'), 'acl', folder);
  if (!rules) {
    return;
  }
  const graph = new StateGraph('', rules);
  const owner = named(rules + '#owner');
  graph.add(owner, 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type',
    named(acl + 'Authorization'));
  graph.add(owner, acl + 'agent', named(session.webId));
  graph.add(owner, acl + 'accessTo', named(folder));
  graph.add(owner, acl + 'default', named(folder));
  for (const mode of ['Read', 'Write', 'Control']) {
    graph.add(owner, acl + 'mode', named(acl + mode));
  }
  // If the rule cannot be written, prepareTrash reports the folder as not
  // private and Files warns.
  await session.client.put(rules, {
    body: graph.write(),
    headers: { 'Content-Type': 'text/turtle', 'If-None-Match': '*' }
  });
}

// A unique, readable name for a trash entry, e.g. 2026-12-02T10-46-53Z-k3f9.
function newEntryId(now = new Date()) {
  const time = now.toISOString().replace(/\.\d+Z$/, 'Z').replaceAll(':', '-');
  return time + '-' + Math.random().toString(36).slice(2, 6);
}

async function writeRecord(session, record, { original, item, deletedAt }) {
  const graph = new StateGraph('', record);
  const entry = named(record);
  graph.add(entry, 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type',
    named(apps + 'TrashEntry'));
  graph.add(entry, apps + 'originalLocation', named(original));
  graph.add(entry, apps + 'trashedItem', named(item));
  graph.add(entry, apps + 'deletedAt', literal(deletedAt, xsd + 'dateTime'));
  graph.add(entry, apps + 'deletedBy', named(session.webId));
  const response = await session.client.put(record, {
    body: graph.write(),
    headers: { 'Content-Type': 'text/turtle', 'If-None-Match': '*' }
  });
  if (response.status !== 412) {
    requireOk(response);
  }
}

// Moves url into the trash of its storage. Run again with the same id to
// finish an interrupted move.
async function moveToTrash(
  session,
  url,
  { id = newEntryId(), items, onProgress } = {}
) {
  const root = await storageRoot(session, url);
  const trash = root + trashFolderName;
  if (url.startsWith(trash) || url === root) {
    throw new Error('files: This item cannot be moved to the trash.');
  }
  const tree = items ?? await itemsOf(session, url);
  const total = tree.length * 2;
  let done = 0;
  onProgress?.({ phase: 'moving', done, total });
  const record = trash + id + '.ttl';
  const item = trash + id + '/' + nameOf(url);
  await writeRecord(session, record, {
    original: url, item, deletedAt: new Date().toISOString()
  });
  await makeFolder(session, trash + id + '/');
  const step = (current) => {
    done += 1;
    onProgress?.({ phase: 'moving', done, total, item: current });
  };
  const { items: copied, versions } = await copyTree(session, url, item, {
    items: tree, onStep: step
  });
  await removeItems(session, copied, versions, { onStep: step });
  // Apps that understand link metadata learn the item was deleted.
  try {
    await markResourceDeleted(session.client, url);
  }
  catch (error) {
    if (error.code !== 'link_metadata_unsupported') {
      error.afterMove = true;
      throw error;
    }
  }
  return { id, record, item, root };
}

function readRecord(record, source) {
  const graph = new StateGraph(source, record);
  const entry = named(record);
  const value = (predicate, kind) => graph.one(entry, apps + predicate, kind, true);
  const item = value('trashedItem', 'iri').id;
  return {
    record,
    item,
    original: value('originalLocation', 'iri').id,
    deletedAt: new Date(value('deletedAt', 'dateTime').value),
    name: nameOf(item)
  };
}

// The trash entries in a storage, newest first. Entries older than the
// retention period are removed for good.
async function trashEntries(session, root, now = new Date()) {
  const trash = root + trashFolderName;
  const head = await session.client.head(trash);
  if (head.status === 404) {
    return [];
  }
  const entries = [];
  const listed = await session.solid.contains(trash, { cache: 'no-cache' });
  for (const { url } of listed) {
    if (!url.endsWith('.ttl')) {
      continue;
    }
    const response = requireOk(await session.client.get(url, {
      headers: { Accept: 'text/turtle' }, cache: 'no-cache'
    }));
    const entry = readRecord(url, await response.text());
    const age = (now - entry.deletedAt) / (24 * 60 * 60 * 1000);
    if (age > daysKept) {
      await removeEntry(session, entry);
    }
    else {
      entries.push(entry);
    }
  }
  return entries.sort((left, right) => right.deletedAt - left.deletedAt);
}

// Deletes a trash entry for good: its item, its folder and its record.
async function removeEntry(session, entry, { onProgress } = {}) {
  const entryFolder = parentContainer(entry.item);
  const items = await itemsOf(session, entry.item).catch((error) => {
    if ((error.status ?? error.cause?.status) === 404) {
      return [];
    }
    throw error;
  });
  const total = items.length + 2;
  let done = 0;
  onProgress?.({ phase: 'deleting', done, total });
  const step = (current) => {
    done += 1;
    onProgress?.({ phase: 'deleting', done, total, item: current });
  };
  await removeItems(session, [entryFolder, ...items], new Map(), { onStep: step });
  await removeItems(session, [entry.record], new Map(), { onStep: step });
}

// Moves a trash entry back to its original location. Never overwrites:
// when something exists there now, nothing is restored.
async function restoreEntry(session, entry, { onProgress } = {}) {
  const existing = await session.client.head(entry.original, {
    cache: 'no-cache'
  });
  if (existing.status !== 404) {
    throw new Error('files: Something now exists at the original location ' +
      'of “' + entry.name + '”. It stays in the trash.');
  }
  const tree = await itemsOf(session, entry.item);
  const total = tree.length * 2 + 2;
  let done = 0;
  onProgress?.({ phase: 'restoring', done, total });
  const step = (current) => {
    done += 1;
    onProgress?.({ phase: 'restoring', done, total, item: current });
  };
  const { items, versions } = await copyTree(
    session, entry.item, entry.original, { items: tree, onStep: step }
  );
  await removeItems(session, [parentContainer(entry.item), ...items], versions, {
    onStep: step
  });
  await removeItems(session, [entry.record], new Map(), { onStep: step });
  try {
    await unmarkResourceDeleted(session.client, entry.original);
  }
  catch (error) {
    if (error.code !== 'link_metadata_unsupported') {
      throw error;
    }
  }
}

var resourceTemplate = "<header\n  class=\"solid-detail-head muze-solid-files-resource\"\n  aria-label=\"Selected file and actions\"\n>\n  <p\n    class=\"solid-detail-context muze-solid-files-detail-context\"\n    aria-hidden=\"true\"\n    data-simply-field=\"muzeSolidFilesDetailContextState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-hidden\"\n  >\n    <span\n      data-simply-field=\"muzeSolidFilesDetailContext\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </p>\n  <h2\n    class=\"solid-section-title muze-solid-files-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidFilesTitle\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"title\"\n  >\n    <span\n      data-simply-field=\"muzeSolidFilesDetailName\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </h2>\n  <div class=\"solid-actions muze-solid-files-detail-actions\">\n    <button\n      type=\"button\"\n      class=\"solid-button solid-detail-back muze-solid-files-back\"\n      data-simply-command=\"muzeSolidFilesBack\"\n      aria-label=\"Back to files\"\n    >\n      <span class=\"files-wide\">Back to files</span\n      ><span class=\"files-narrow\">Back</span>\n    </button>\n    <a\n      class=\"solid-button solid-button-primary\"\n      target=\"_blank\"\n      rel=\"noopener\"\n      data-simply-field=\"muzeSolidFilesStandalone\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href\"\n    >\n      <span\n        data-simply-field=\"muzeSolidFilesOpenLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </a>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      aria-label=\"Download file\"\n      data-simply-command=\"downloadResource\"\n      data-simply-value-path=\"muzeSolidFilesDetailResource\"\n    >\n      Download\n    </button>\n    <div class=\"solid-menu-scope\">\n      <button\n        type=\"button\"\n        class=\"solid-button solid-menu-trigger solid-fold-trigger\"\n        popovertarget=\"muze-solid-files-detail-menu\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#more-vertical\"></use>\n        </svg><span>More</span>\n      </button>\n      <div class=\"solid-menu\" id=\"muze-solid-files-detail-menu\" popover>\n        <ul role=\"list\">\n          <li class=\"solid-fold-item\">\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesBack\"\n            >\n              Back to files\n            </button>\n          </li>\n          <li class=\"solid-fold-item\">\n            <a\n              class=\"solid-menu-item\"\n              target=\"_blank\"\n              rel=\"noopener\"\n              data-simply-field=\"muzeSolidFilesStandalone\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            >\n              <span\n                data-simply-field=\"muzeSolidFilesOpenLabel\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </a>\n          </li>\n          <li class=\"solid-fold-item\">\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"downloadResource\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n            >\n              Download\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              aria-label=\"Share file\"\n              data-simply-command=\"swb_shareResource\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n            >\n              Share…\n            </button>\n          </li>\n          <li\n            data-simply-field=\"muzeSolidFilesViewerAlternative\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n            hidden\n          >\n            <a\n              class=\"solid-menu-item\"\n              data-simply-field=\"muzeSolidFilesViewerLink\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n              >Open in Viewer</a\n            >\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesCopyAddress\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n            >\n              Copy address\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"remove\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n              data-simply-field=\"muzeSolidFilesDeleteTools\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"disabled\"\n            >\n              Delete\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"removePermanently\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n              data-simply-field=\"muzeSolidFilesWriteTools\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"disabled\"\n            >\n              Delete permanently\n            </button>\n          </li>\n        </ul>\n      </div>\n    </div>\n  </div>\n</header>\n";

var template$1 = "<div style=\"display:contents\"><div style=\"display:contents\" data-feature=\"muze-solid-files-resource\" data-simply-field=\"layout\"><template id=\"muze-solid-files-resource\"><header\n  class=\"solid-detail-head muze-solid-files-resource\"\n  aria-label=\"Selected file and actions\"\n>\n  <p\n    class=\"solid-detail-context muze-solid-files-detail-context\"\n    aria-hidden=\"true\"\n    data-simply-field=\"muzeSolidFilesDetailContextState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-hidden\"\n  >\n    <span\n      data-simply-field=\"muzeSolidFilesDetailContext\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </p>\n  <h2\n    class=\"solid-section-title muze-solid-files-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidFilesTitle\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"title\"\n  >\n    <span\n      data-simply-field=\"muzeSolidFilesDetailName\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </h2>\n  <div class=\"solid-actions muze-solid-files-detail-actions\">\n    <button\n      type=\"button\"\n      class=\"solid-button solid-detail-back muze-solid-files-back\"\n      data-simply-command=\"muzeSolidFilesBack\"\n      aria-label=\"Back to files\"\n    >\n      <span class=\"files-wide\">Back to files</span\n      ><span class=\"files-narrow\">Back</span>\n    </button>\n    <a\n      class=\"solid-button solid-button-primary\"\n      target=\"_blank\"\n      rel=\"noopener\"\n      data-simply-field=\"muzeSolidFilesStandalone\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href\"\n    >\n      <span\n        data-simply-field=\"muzeSolidFilesOpenLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </a>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      aria-label=\"Download file\"\n      data-simply-command=\"downloadResource\"\n      data-simply-value-path=\"muzeSolidFilesDetailResource\"\n    >\n      Download\n    </button>\n    <div class=\"solid-menu-scope\">\n      <button\n        type=\"button\"\n        class=\"solid-button solid-menu-trigger solid-fold-trigger\"\n        popovertarget=\"muze-solid-files-detail-menu\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#more-vertical\"></use>\n        </svg><span>More</span>\n      </button>\n      <div class=\"solid-menu\" id=\"muze-solid-files-detail-menu\" popover>\n        <ul role=\"list\">\n          <li class=\"solid-fold-item\">\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesBack\"\n            >\n              Back to files\n            </button>\n          </li>\n          <li class=\"solid-fold-item\">\n            <a\n              class=\"solid-menu-item\"\n              target=\"_blank\"\n              rel=\"noopener\"\n              data-simply-field=\"muzeSolidFilesStandalone\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            >\n              <span\n                data-simply-field=\"muzeSolidFilesOpenLabel\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </a>\n          </li>\n          <li class=\"solid-fold-item\">\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"downloadResource\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n            >\n              Download\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              aria-label=\"Share file\"\n              data-simply-command=\"swb_shareResource\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n            >\n              Share…\n            </button>\n          </li>\n          <li\n            data-simply-field=\"muzeSolidFilesViewerAlternative\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n            hidden\n          >\n            <a\n              class=\"solid-menu-item\"\n              data-simply-field=\"muzeSolidFilesViewerLink\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n              >Open in Viewer</a\n            >\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesCopyAddress\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n            >\n              Copy address\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"remove\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n              data-simply-field=\"muzeSolidFilesDeleteTools\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"disabled\"\n            >\n              Delete\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"removePermanently\"\n              data-simply-value-path=\"muzeSolidFilesDetailResource\"\n              data-simply-field=\"muzeSolidFilesWriteTools\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"disabled\"\n            >\n              Delete permanently\n            </button>\n          </li>\n        </ul>\n      </div>\n    </div>\n  </div>\n</header>\n</template></div>\n<p\n  class=\"solid-alert solid-alert-warning muze-solid-files-view-notice\"\n  role=\"status\"\n  data-simply-field=\"muzeSolidFilesViewNotice\"\n  data-simply-transform=\"escape_html\"\n></p>\n<div class=\"files-fill muze-solid-files-fill\">\n  <div\n    class=\"muze-solid-files-view-stage solid-view\"\n    data-simply-field=\"muzeSolidFilesViewState\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"data-solid-view\"\n  >\n    <div\n      class=\"solid-alert solid-view-failed\"\n      hidden\n      data-simply-field=\"muzeSolidFilesRecovery\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden class\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-alert-icon\"\n        aria-hidden=\"true\"\n      >\n        <use\n          data-simply-field=\"muzeSolidFilesViewIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n      <div class=\"solid-alert-body\" role=\"status\">\n        <p\n          class=\"solid-alert-title\"\n          data-simply-field=\"muzeSolidFilesViewTitle\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <p\n          class=\"solid-alert-text\"\n          data-simply-field=\"muzeSolidFilesViewStatus\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n      </div>\n      <div class=\"solid-alert-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidFilesRetryView\"\n          hidden\n          data-simply-field=\"muzeSolidFilesRetry\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          Try again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-quiet\"\n          data-simply-command=\"downloadResource\"\n          data-simply-value-path=\"muzeSolidFilesDetailResource\"\n          data-simply-field=\"muzeSolidFilesRetry\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          Download\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidFilesCopyAddress\"\n          data-simply-value-path=\"muzeSolidFilesDetailResource\"\n          data-simply-field=\"muzeSolidFilesBlocked\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n          hidden\n        >\n          Copy address\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          hidden\n          data-simply-command=\"muzeSolidFilesDiscardView\"\n          data-simply-field=\"muzeSolidFilesDiscard\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          Discard this view, including any unsaved changes\n        </button>\n      </div>\n    </div>\n    <div\n      class=\"solid-view-loading\"\n      role=\"status\"\n      hidden\n      data-simply-field=\"muzeSolidFilesLoading\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <div class=\"solid-progress\" aria-hidden=\"true\">\n        <span class=\"solid-progress-dot\"></span>\n        <span class=\"solid-progress-dot\"></span>\n        <span class=\"solid-progress-dot\"></span>\n        <span class=\"solid-progress-dot\"></span>\n        <span class=\"solid-progress-dot\"></span>\n      </div>\n      <p\n        class=\"solid-status\"\n        data-simply-field=\"muzeSolidFilesLoadingText\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <iframe\n      class=\"muze-solid-files-frame solid-view-frame\"\n      title=\"Selected resource viewer\"\n      hidden\n      data-simply-field=\"muzeSolidFilesFrame\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden inert aria-hidden aria-busy\"\n    ></iframe>\n  </div>\n</div>\n</div>";

var styles$4 = "@layer page {\n  /* Each pane owns its scroll so the folder header sticks inside the list pane\n     and the detail pane starts at the top beside the account corner. */\n  .muze-solid-files-browser-body {\n    flex: 1;\n    min-block-size: 0;\n    container-type: size;\n  }\n  .muze-solid-files-layout {\n    block-size: 100%;\n    overflow: hidden;\n  }\n  .muze-solid-files-list-pane {\n    --solid-app-header-start: 1.25rem;\n    --solid-app-header-end: calc(var(--solid-title-size) * 0.11 + 2px);\n    display: flex;\n    flex-direction: column;\n    block-size: 100%;\n    overflow-y: auto;\n    overflow-x: hidden;\n  }\n  .muze-solid-files-folder-bar {\n    position: sticky;\n    inset-block-end: 0;\n    z-index: 2;\n    flex: none;\n    margin-block-start: auto;\n    margin-inline: calc(-1 * var(--solid-inset));\n  }\n  .muze-solid-files-unselected > .solid-app-content {\n    padding-inline: 0;\n  }\n  .muze-solid-files-details[data-solid-current] {\n    display: flex;\n    flex-direction: column;\n    block-size: 100%;\n    overflow: hidden;\n  }\n  .muze-solid-files-resource,\n  .muze-solid-files-view-notice {\n    flex: none;\n  }\n  /* The filename takes programmatic focus so reading continues there, but it\n     is not an interactive control and Tab cannot reach it. */\n  .muze-solid-files-title:focus {\n    outline: none;\n  }\n  .muze-solid-files-fill {\n    display: flex;\n    flex-direction: column;\n    flex: 1 1 auto;\n    min-block-size: 0;\n    margin: 0 calc(-1 * var(--solid-inset));\n  }\n  .muze-solid-files-view-stage {\n    flex: 1 1 auto;\n    min-block-size: 0;\n  }\n  .muze-solid-files-view-notice:empty {\n    display: none;\n  }\n\n  /* Keep query-string navigation and its history on the single-pane layout. */\n  @container solid-list-detail (width < 40rem) {\n    .swb-file-controls[data-muze-solid-files-detail] .muze-solid-files-list-pane,\n    .swb-file-controls:not([data-muze-solid-files-detail]) .muze-solid-files-details,\n    .muze-solid-files-unselected {\n      display: none;\n    }\n    .muze-solid-files-header {\n      padding-inline-end: calc(\n        var(--solid-corner-inline-size, 5rem) + var(--solid-gap)\n      );\n    }\n  }\n\n  /* On a phone, a corner with the account name leaves too little room beside\n     it, so the detail head and folder header start below it. */\n  @media (max-width: 30rem) {\n    .swb-files:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-files-details {\n      --solid-head-beside: 0px;\n      --solid-head-band: 0px;\n    }\n    .swb-files:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-files-resource {\n      padding-block-start: 3.5rem;\n    }\n    .swb-files:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-files-list-pane {\n      --solid-app-header-start: 3.75rem;\n    }\n    .swb-files:not(:has(.muze-solid-ui-embedded:not([hidden]))):has(\n      .solid-corner-name:not([hidden])\n    ) .muze-solid-files-header {\n      padding-inline-end: var(--solid-inset);\n    }\n  }\n}\n";

const muzeSolidFileDetails = {
  templates: {
    'muze-solid-file-details': template$1,
    'muze-solid-files-resource': resourceTemplate
  },
  styles: { 'muze-solid-file-details': styles$4 },
  events: {
    muzeSolidFilesDetailsFocus: {
      subscribe(notify) {
        const observer = new MutationObserver(notify);
        observer.observe(this.container, {
          subtree: true,
          attributes: true,
          attributeFilter: ['data-solid-current', 'data-muze-solid-files-detail']
        });
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesFocusDetails'
    },
    muzeSolidFilesViewMessage: {
      target: 'window',
      type: 'message',
      action: 'muzeSolidFilesViewMessage'
    },
    muzeSolidFilesViewIntersection: {
      subscribe(notify) {
        const owner = this;
        const observer = new IntersectionObserver((entries) => {
          owner.runtime.viewInViewport = entries.some(
            (entry) => entry.isIntersecting
          );
          notify();
        });
        observer.observe(
          this.container.querySelector('.muze-solid-files-frame')
        );
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesViewUpdate'
    },
    muzeSolidFilesViewResize: {
      subscribe(notify) {
        const observer = new ResizeObserver(notify);
        observer.observe(
          this.container.querySelector('.muze-solid-files-frame')
        );
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesViewUpdate'
    },
    muzeSolidFilesHeadResize: {
      subscribe(notify) {
        const head = this.container.querySelector('.muze-solid-files-resource');
        if (!head || typeof ResizeObserver === 'undefined') {
          return () => {};
        }
        const observer = new ResizeObserver(notify);
        observer.observe(head);
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesFoldHead'
    },
    muzeSolidFilesViewVisible: {
      target() {
        return this.container.ownerDocument;
      },
      type: 'visibilitychange',
      action: 'muzeSolidFilesViewUpdate'
    }
  },
  commands: {
    muzeSolidFilesRetryView() {
      return this.runtime.host.run(this.actions.muzeSolidFilesOpenView);
    },
    muzeSolidFilesDiscardView() {
      return this.runtime.host.run(async () => {
        await this.actions.muzeSolidFilesReleaseView(true);
        this.commands.call('muzeSolidFilesBack');
      });
    },
    muzeSolidFilesBack(button) {
      button?.closest?.('[popover]')?.hidePopover();
      const { file } = this.api.readFragmentRoute(location.href, [
        'file'
      ]).values;
      if (file) {
        if (history.state?.muzeSolidFilesFromList) {
          history.back();
          return;
        }
        history.replaceState(
          null,
          '',
          this.actions.muzeSolidFilesRouteUrl(this.runtime.current)
        );
        this.runtime.lastHistoryUrl = location.href;
      }
      this.actions.muzeSolidFilesReturnToList();
    }
  },
  actions: {
    muzeSolidFilesInitializeDetails() {
      this.runtime.viewSelection = 0;
      this.runtime.host.beforeAccountLeave = async () => {
        this.runtime.viewSelection += 1;
        if (!(await this.actions.muzeSolidFilesReleaseView())) {
          throw new Error(
            'files: Finish the resource view before changing account.'
          );
        }
        this.data.muzeSolidFilesWriteTools = { disabled: '' };
      };
      this.eventBindings.start();
    },
    muzeSolidFilesViewMessage(event) {
      const view = this.runtime.resourceView;
      if (
        event.data?.type === 'solid-apps:presentation-close' &&
        view?.ticket &&
        event.source === view.frame.contentWindow &&
        event.origin === view.url.origin &&
        event.data.id === view.ticket.id &&
        event.data.key === view.ticket.key
      ) {
        this.runtime.host.run(async () => {
          if (await this.actions.muzeSolidFilesReleaseView()) {
            this.commands.call('muzeSolidFilesBack');
          }
        });
        return;
      }
      view?.receive(event);
    },
    muzeSolidFilesPresentation() {
      const frame = this.container.querySelector('.muze-solid-files-frame');
      const size = frame.getBoundingClientRect();
      return {
        interaction: 'interactive',
        geometry: 'scroll',
        width: size.width,
        height: size.height,
        visible:
          !document.hidden &&
          !frame.hidden &&
          this.runtime.viewInViewport === true
      };
    },
    async muzeSolidFilesViewUpdate() {
      const view = this.runtime.resourceView;
      if (!view?.support || view.retired) {
        return;
      }
      try {
        await view.update({}, this.actions.muzeSolidFilesPresentation());
      }
      catch (error) {
        if (this.runtime.resourceView === view) {
          this.actions.muzeSolidFilesViewFailure(error.message, error.code);
        }
      }
    },
    muzeSolidFilesViewFailure(message, code) {
      const blocked = code === 'denied';
      // Messages start with their module name for developers; people only
      // need the sentence.
      this.data.muzeSolidFilesViewStatus =
        this.api.readableErrorMessage({ message });
      this.data.muzeSolidFilesViewTitle = blocked
        ? 'Preview access denied' : 'The preview could not open';
      this.data.muzeSolidFilesViewIcon = {
        href: '../assets/feather-icons.svg#' + (blocked ? 'lock' : 'alert-circle')
      };
      this.data.muzeSolidFilesViewNotice = '';
      const variant = blocked ? 'blocked' : 'failed';
      this.data.muzeSolidFilesViewState = { 'data-solid-view': variant };
      this.data.muzeSolidFilesRecovery = {
        hidden: null,
        class:
          'solid-alert solid-view-' +
          variant +
          (blocked ? ' solid-alert-warning' : ' solid-alert-error')
      };
      this.data.muzeSolidFilesRetry = { hidden: blocked ? '' : null };
      this.data.muzeSolidFilesBlocked = { hidden: blocked ? null : '' };
      this.data.muzeSolidFilesLoading = { hidden: '' };
      this.data.muzeSolidFilesFrame = {
        ...this.data.muzeSolidFilesFrame,
        inert: '',
        'aria-hidden': 'true',
        'aria-busy': 'false'
      };
    },
    muzeSolidFilesFoldHead() {
      const head = this.container.querySelector('.muze-solid-files-resource');
      const actions = head?.querySelector(':scope > .solid-actions');
      const beside = actions?.previousElementSibling;
      if (!head || !beside || !head.checkVisibility()) {
        return;
      }
      head.removeAttribute('data-solid-folded');
      const line = beside.getBoundingClientRect();
      const wrapped =
        actions.getBoundingClientRect().top > line.top + line.height / 2;
      const cut = beside.scrollWidth > beside.clientWidth + 1;
      head.toggleAttribute('data-solid-folded', wrapped || cut);
    },
    muzeSolidFilesFocusDetails() {
      // SimplyFlow applies panel visibility asynchronously. Focus only after
      // the destination is visible, without scrolling the surrounding chrome.
      if (this.runtime.focusList) {
        const selected = this.container.querySelector(
          '.swb-file-name[aria-current="true"]'
        );
        if (selected?.checkVisibility()) {
          this.runtime.focusList = false;
          selected.focus({ preventScroll: true });
        }
        return;
      }
      if (!this.runtime.focusDetails) {
        return;
      }
      const control = this.container.querySelector('.muze-solid-files-title');
      if (control?.getClientRects().length && !control.closest('[hidden]')) {
        this.runtime.focusDetails = false;
        control.focus({ preventScroll: true });
      }
    },
    muzeSolidFilesReturnToList() {
      document.title = this.actions.decodeName(this.runtime.current) || 'Files';
      this.data.muzeSolidFilesLocation = {
        'data-muze-solid-files-detail': null
      };
      this.runtime.focusDetails = false;
      this.runtime.focusList = true;
      this.actions.muzeSolidFilesFocusDetails();
    },
    async muzeSolidFilesSelectDetails(url, { record = false } = {}) {
      const resource = this.actions.inside(url);
      const selection = ++this.runtime.viewSelection;
      // Keep the old resource label and selection until its provider permits
      // removal. Concurrent selection requests share the same close decision.
      if (
        !(await this.actions.muzeSolidFilesReleaseView()) ||
        selection !== this.runtime.viewSelection
      ) {
        return false;
      }
      this.runtime.detailsResource = resource;
      this.runtime.files.state.options.selected = resource;
      const name = this.actions.decodeName(resource);
      this.data.muzeSolidFilesDetailName = name;
      this.data.muzeSolidFilesTitle = { title: name };
      this.data.muzeSolidFilesLoadingText = 'Loading ' + name + '…';
      const context = this.runtime.folderReadOnly ? 'read only' : '';
      this.data.muzeSolidFilesDetailContext = context;
      this.data.muzeSolidFilesDetailContextState = {
        'aria-hidden': context ? null : 'true'
      };
      document.title = this.data.muzeSolidFilesDetailName || 'Files';
      this.data.muzeSolidFilesDetailResource = resource;
      this.data.muzeSolidFilesDetails = { 'data-solid-current': '' };
      const host = this.runtime.host;
      const pdf = new URL(resource).pathname.toLowerCase().endsWith('.pdf');
      const provider =
        (pdf ? host.preferences.pdfViewProvider : host.preferences.viewProvider)
          ?.url ||
        new URL(pdf ? '../documents/' : '../viewer/', location.href).href;
      const builtIn = new URL('../viewer/', location.href);
      const expected = new URL(pdf ? '../documents/' : '../viewer/', location.href);
      this.data.muzeSolidFilesOpenLabel = provider === expected.href
        ? 'Open in ' + (pdf ? 'Documents' : 'Viewer') : 'Open in app';
      this.data.muzeSolidFilesViewerLink = {
        href: this.api.launchUrl(builtIn.href, {
          webId: host.selectedWebId, resource
        })
      };
      // The Viewer shows text and images, so it is no alternative for a PDF.
      const viewerIsChosen = new URL(provider).href === builtIn.href;
      this.data.muzeSolidFilesViewerAlternative = {
        hidden: viewerIsChosen || pdf ? '' : null
      };
      this.data.muzeSolidFilesProvider = provider;
      this.data.muzeSolidFilesStandalone = {
        href: this.api.launchUrl(provider, {
          webId: host.selectedWebId,
          resource
        })
      };
      this.data.muzeSolidFilesViewStatus = '';
      this.data.muzeSolidFilesRecovery = { hidden: '' };
      this.actions.muzeSolidFilesShowDetails();
      await this.binding.whenIdle();
      this.actions.muzeSolidFilesFoldHead();
      await this.actions.muzeSolidFilesOpenView();
      // Record the outer route after the frame has navigated. Both adjacent
      // history entries then refer to the current provider document.
      if (
        record && selection === this.runtime.viewSelection &&
        this.data.muzeSolidFilesLocation['data-muze-solid-files-detail'] === ''
      ) {
        this.actions.muzeSolidFilesRecordRoute(this.runtime.current, resource);
      }
      return true;
    },
    muzeSolidFilesShowDetails() {
      this.data.muzeSolidFilesLocation = { 'data-muze-solid-files-detail': '' };
      this.runtime.focusList = false;
      this.runtime.focusDetails = true;
      this.actions.muzeSolidFilesFocusDetails();
      this.binding.whenIdle().then(() => this.actions.muzeSolidFilesFoldHead());
    },
    async muzeSolidFilesOpenView() {
      const resource = this.runtime.detailsResource;
      const selection = this.runtime.viewSelection;
      if (!resource || this.runtime.openingView === selection) {
        return;
      }
      this.runtime.openingView = selection;
      try {
        if (
          !(await this.actions.muzeSolidFilesReleaseView()) ||
          selection !== this.runtime.viewSelection
        ) {
          return;
        }
        const host = this.runtime.host;
        const pdfCapability = 'https://vocab.muze.nl/capabilities/view-pdf';
        const capability = new URL(resource).pathname
          .toLowerCase()
          .endsWith('.pdf')
          ? pdfCapability
          : this.api.viewResourceCapability;
        let broker = host.managed?.ready ? host.managed : null;
        if (!broker) {
          this.runtime.viewBroker ||= new this.api.WorkspaceBroker({
            resolveProvider: (requested) =>
              requested === pdfCapability
                ? host.preferences.pdfViewProvider?.url ||
                  new URL('../documents/', location.href).href
                : requested === this.api.viewResourceCapability
                  ? host.preferences.viewProvider?.url ||
                    new URL('../viewer/', location.href).href
                  : undefined
          });
          broker = this.runtime.viewBroker;
        }
        const provider = await broker.embeddedProvider(capability);
        if (selection !== this.runtime.viewSelection) {
          return;
        }
        const url = this.api.launchUrl(provider, {
          webId: host.selectedWebId,
          resource
        });
        this.data.muzeSolidFilesProvider = provider;
        this.data.muzeSolidFilesStandalone = {
          href: url
        };
        this.data.muzeSolidFilesViewStatus = '';
        this.data.muzeSolidFilesViewNotice = '';
        this.data.muzeSolidFilesRecovery = { hidden: '' };
        const view = new this.api.EmbeddedView({
          broker,
          capability,
          frame: this.container.querySelector('.muze-solid-files-frame'),
          change: (state) => {
            if (this.runtime.resourceView !== view) {
              return;
            }
            if (state.src) {
              // Provider navigation must not insert an extra browser Back step.
              view.frame.contentWindow.location.replace(state.src);
              this.data.muzeSolidFilesFrame = {
                hidden: state.closed ? '' : null,
                inert: state.closed ? null : '',
                'aria-hidden': state.closed ? null : 'true',
                'aria-busy': state.closed ? 'false' : 'true'
              };
              this.data.muzeSolidFilesLoading = {
                hidden: state.closed ? '' : null
              };
              this.data.muzeSolidFilesViewState = {
                'data-solid-view': state.closed ? null : 'loading'
              };
            }
            if (state.ready || state.closed) {
              this.data.muzeSolidFilesViewStatus = '';
              this.data.muzeSolidFilesLoading = { hidden: '' };
              this.data.muzeSolidFilesViewState = {
                'data-solid-view': state.closed ? null : 'ready'
              };
              this.data.muzeSolidFilesFrame = {
                ...this.data.muzeSolidFilesFrame,
                inert: null,
                'aria-hidden': null,
                'aria-busy': 'false'
              };
            }
            else if (state.failed) {
              this.actions.muzeSolidFilesViewFailure(state.status, state.code);
            }
            else if (!state.src && state.status) {
              // A live provider can refuse closure while it owns an edit.
              this.data.muzeSolidFilesViewStatus = state.status;
              this.data.muzeSolidFilesViewNotice = state.status;
            }
            this.data.muzeSolidFilesDiscard = {
              hidden: state.failed && state.code !== 'denied' ? null : ''
            };
          }
        });
        this.runtime.resourceView = view;
        await view.open(url, {
          resource,
          appearance: {},
          presentation: this.actions.muzeSolidFilesPresentation()
        });
        await this.actions.muzeSolidFilesViewUpdate();
      }
      catch (error) {
        if (selection === this.runtime.viewSelection) {
          this.actions.muzeSolidFilesViewFailure(error.message, error.code);
          if (this.runtime.resourceView?.ticket && error.code !== 'denied') {
            this.data.muzeSolidFilesDiscard = { hidden: null };
          }
        }
      }
      finally {
        if (this.runtime.openingView === selection) {
          this.runtime.openingView = null;
        }
      }
    },
    async muzeSolidFilesReleaseView(discard = false) {
      const view = this.runtime.resourceView;
      if (!view) {
        return true;
      }
      if (!discard && this.runtime.closingView) {
        return this.runtime.closingView;
      }
      const close = async () => {
        try {
          const allowed = await view.close({ discard });
          if (allowed && this.runtime.resourceView === view) {
            this.runtime.resourceView = null;
          }
          return allowed;
        }
        catch (error) {
          this.actions.muzeSolidFilesViewFailure(
            'Could not confirm safe closure. ' + error.message
          );
          this.data.muzeSolidFilesDiscard = { hidden: null };
          return false;
        }
        finally {
          this.runtime.closingView = null;
        }
      };
      this.runtime.closingView = close();
      return this.runtime.closingView;
    }
  }
};

var template = "<section\n  class=\"solid-app-content swb-files-sharing\"\n  aria-label=\"Sharing preparation\"\n  hidden\n  data-simply-field=\"swb_shareVisible\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <h2>Selected recipient</h2>\n  <dl>\n    <dt>Resource</dt>\n    <dd\n      data-simply-field=\"swb_shareResource\"\n      data-simply-transform=\"escape_html\"\n    ></dd>\n    <dt>Person</dt>\n    <dd\n      data-simply-field=\"swb_sharePerson\"\n      data-simply-transform=\"escape_html\"\n    ></dd>\n    <dt>Contact identity</dt>\n    <dd\n      data-simply-field=\"swb_shareId\"\n      data-simply-transform=\"escape_html\"\n    ></dd>\n    <dt>Address-book document</dt>\n    <dd\n      data-simply-field=\"swb_shareDocument\"\n      data-simply-transform=\"escape_html\"\n    ></dd>\n    <dt>Email</dt>\n    <dd\n      data-simply-field=\"swb_shareEmail\"\n      data-simply-transform=\"escape_html\"\n    ></dd>\n    <dt>Phone</dt>\n    <dd\n      data-simply-field=\"swb_sharePhone\"\n      data-simply-transform=\"escape_html\"\n    ></dd>\n    <dt>WebID / public profile</dt>\n    <dd\n      data-simply-field=\"swb_shareWebId\"\n      data-simply-transform=\"escape_html\"\n    ></dd>\n  </dl>\n  <button\n    type=\"button\"\n    class=\"solid-button\"\n    data-simply-command=\"swb_changeShareRecipient\"\n  >\n    Choose someone else\n  </button>\n</section>\n";

var styles$3 = "@layer page {\n  .swb-files-sharing {\n    min-block-size: 0;\n    overflow: auto;\n    overflow-wrap: anywhere;\n  }\n}\n";

const swbFileSharing = {
  templates: { 'swb-files-sharing': template },
  styles: { 'swb-files-sharing': styles$3 },
  commands: {
    swb_shareResource(_button, url) {
      _button?.closest('[popover]')?.hidePopover();
      return this.runtime.host.run(() =>
        this.actions.swb_chooseShareRecipient(url)
      );
    },
    swb_changeShareRecipient() {
      return this.runtime.host.run(() =>
        this.actions.swb_chooseShareRecipient(
          this.runtime.shareSelection?.resource
        )
      );
    }
  },
  actions: {
    swb_renderShare() {
      const choice = this.runtime.shareSelection;
      this.data.swb_shareVisible = {
        hidden:
          choice && !this.runtime.host.task && !this.runtime.pending ? null : ''
      };
      this.data.swb_shareResource = choice?.resource || '';
      this.data.swb_sharePerson = choice?.label || '';
      this.data.swb_shareId = choice?.id || '';
      this.data.swb_shareDocument = choice?.document || '';
      this.data.swb_shareEmail = choice?.email || '';
      this.data.swb_sharePhone = choice?.phone || '';
      this.data.swb_shareWebId = choice?.webId || '';
    },
    async swb_chooseShareRecipient(url) {
      if (
        this.runtime.sharing ||
        this.runtime.pending ||
        this.runtime.host.task
      ) {
        return;
      }
      const host = this.runtime.host;
      if (!host.managed?.ready) {
        throw new Error(
          'files: Open Files from Workbench to choose a recipient.'
        );
      }
      const resource = this.actions.inside(url);
      const entry = jaqt
        .from(this.runtime.files.state.data)
        .where({ url: resource })
        .toArray()[0];
      if (!entry || entry.deleted) {
        throw new Error('files: Choose a resource from this folder.');
      }
      const owner = host.selectedWebId;
      const workspace = host.workspaceContext?.id;
      this.runtime.sharing = true;
      try {
        const provider = this.api.launchUrl(
          new URL('../people/', location.href).href,
          { webId: owner }
        );
        const result = await host.muzeSolidUiInvoke(
          this.api.selectRecipientCapability,
          provider,
          {},
          'Choose someone for ' + entry.name
        );
        if (
          owner !== host.selectedWebId ||
          workspace !== host.workspaceContext?.id
        ) {
          return;
        }
        const contact = await this.api.readRecipient(result, host.session);
        const profile = this.api.readProfile(contact.node);
        if (
          owner !== host.selectedWebId ||
          workspace !== host.workspaceContext?.id
        ) {
          return;
        }
        this.runtime.shareSelection = {
          resource,
          id: contact.id,
          document: contact.document,
          label: profile.name || contact.id,
          email: profile.email,
          phone: profile.phone,
          webId: profile.webId
        };
        this.actions.swb_renderShare();
        host.notify('Recipient selected. Permissions unchanged.');
        await host.managed.publish();
      }
      catch (error) {
        if (error.code === 'cancelled') {
          host.notify('Selection cancelled. Previous choice retained.');
          return;
        }
        throw error;
      }
      finally {
        this.runtime.sharing = false;
      }
    }
  }
};

var styles$2 = "@layer page {\n  .swb-files {\n    --swb-main-padding: 0;\n    --swb-main-display: flex;\n    --swb-main-overflow: hidden;\n    --swb-content-flex: 1;\n    --swb-content-min-height: 0;\n    --swb-content-overflow: hidden;\n  }\n  .swb-files .muze-solid-files-header {\n    flex: none;\n    background: var(--swb-header-background, var(--solid-surface));\n  }\n  .swb-files .swb-header-title {\n    overflow-wrap: anywhere;\n    padding-inline: 0;\n    text-transform: lowercase;\n  }\n  .swb-file-controls {\n    display: flex;\n    flex-direction: column;\n    block-size: 100%;\n    min-block-size: 0;\n    min-inline-size: 0;\n  }\n  .muze-solid-files-location {\n    flex-basis: 100%;\n  }\n  .muze-solid-files-pod-name {\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n  }\n  .muze-solid-files-location .files-pod-name {\n    max-inline-size: min(20ch, 40vw);\n  }\n  .muze-solid-files-folder-status {\n    padding-inline: var(--solid-inset);\n    max-block-size: 30%;\n    overflow: auto;\n  }\n  .muze-solid-files-command-bar {\n    flex-wrap: wrap;\n  }\n  @media (max-width: 55rem) {\n    .muze-solid-files-command-bar {\n      padding-inline: 0.125rem;\n    }\n    .muze-solid-files-command-bar .solid-command {\n      min-inline-size: 2.5rem;\n      padding-inline: 0.125rem;\n      text-align: center;\n    }\n  }\n}\n";

var sourceFolderBar = "<div class=\"solid-pane-end muze-solid-files-folder-bar\">\n  <search\n    id=\"muze-solid-files-search\"\n    class=\"solid-search-bar\"\n    hidden\n    data-simply-field=\"muzeSolidFilesSearchPanel\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <label class=\"solid-search\">\n      <svg class=\"ds-icon ds-icon-feather solid-search-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#search\"></use>\n      </svg>\n      <input\n        class=\"solid-control solid-search-input\"\n        type=\"search\"\n        aria-label=\"Search this folder\"\n        aria-controls=\"muze-solid-files-rows\"\n        autocomplete=\"off\"\n        data-simply-field=\"muzeSolidFilesSearchQuery\"\n        data-simply-command=\"muzeSolidFilesSearch\"\n        data-simply-immediate=\"true\"\n      />\n    </label>\n    <p\n      class=\"solid-status\"\n      role=\"status\"\n      data-simply-field=\"muzeSolidFilesSearchResults\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </search>\n  <nav class=\"solid-command-bar solid-app-bar muze-solid-files-command-bar\" aria-label=\"Folder actions\">\n    <a\n      class=\"solid-command\"\n      data-muze-solid-files-row\n      data-simply-field=\"muzeSolidFilesParent\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href aria-disabled\"\n      aria-disabled=\"true\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#arrow-up\"></use></svg\n      >Up\n    </a>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidFilesNewFolder\"\n      data-simply-field=\"muzeSolidFilesWriteTools\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"disabled\"\n      disabled\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#folder-plus\"></use></svg\n      >New folder\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidFilesUpload\"\n      data-simply-field=\"muzeSolidFilesWriteTools\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"disabled\"\n      disabled\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#upload\"></use></svg\n      >Upload\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidFilesOpenTrash\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#trash-2\"></use></svg\n      >Trash\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidFilesToggleSearch\"\n      aria-controls=\"muze-solid-files-search\"\n      aria-expanded=\"false\"\n      data-simply-field=\"muzeSolidFilesSearchButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"aria-expanded\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#search\"></use></svg\n      >Search\n    </button>\n    <div class=\"solid-menu-scope\">\n      <button\n        type=\"button\"\n        class=\"solid-command solid-menu-trigger\"\n        popovertarget=\"muze-solid-files-sort-menu\"\n        aria-haspopup=\"menu\"\n        aria-label=\"Sort folder\"\n        data-simply-field=\"muzeSolidFilesSortButton\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-label title\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#sliders\"></use></svg\n        >Sort\n      </button>\n      <div\n        id=\"muze-solid-files-sort-menu\"\n        class=\"solid-menu muze-solid-files-sort-menu\"\n        popover\n      >\n        <p class=\"solid-menu-heading\" id=\"muze-solid-files-sort-heading\">\n          sort by\n        </p>\n        <ul role=\"list\" aria-labelledby=\"muze-solid-files-sort-heading\">\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesSetSort\"\n              data-simply-value=\"name-asc\"\n              data-simply-field=\"muzeSolidFilesSortNameAsc\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-current\"\n            >\n              Name (A–Z)\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesSetSort\"\n              data-simply-value=\"name-desc\"\n              data-simply-field=\"muzeSolidFilesSortNameDesc\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-current\"\n            >\n              Name (Z–A)\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesSetSort\"\n              data-simply-value=\"modified-desc\"\n              data-simply-field=\"muzeSolidFilesSortModifiedDesc\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-current disabled\"\n            >\n              Newest first\n            </button>\n          </li>\n          <li>\n            <button\n              type=\"button\"\n              class=\"solid-menu-item\"\n              data-simply-command=\"muzeSolidFilesSetSort\"\n              data-simply-value=\"modified-asc\"\n              data-simply-field=\"muzeSolidFilesSortModifiedAsc\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-current disabled\"\n            >\n              Oldest first\n            </button>\n          </li>\n        </ul>\n      </div>\n    </div>\n  </nav>\n</div>\n";

var sourceFilesNavigation = "<div style=\"display: contents\">\n  <div\n    id=\"muze-solid-files-rows\"\n    class=\"swb-file-list\"\n    data-simply-list=\"muzeSolidFilesGroups\"\n  >\n    <template>\n      <section>\n        <h2\n          class=\"solid-group-title\"\n          data-simply-field=\"title\"\n          data-simply-transform=\"escape_html\"\n        ></h2>\n        <ul class=\"solid-list\" data-simply-list=\"rows\">\n          <template>\n            <li class=\"muze-solid-files-entry solid-row-item\">\n              <a\n                class=\"swb-file-name solid-row\"\n                data-muze-solid-files-row\n                data-simply-field=\"selected\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"href aria-current title\"\n              >\n                <svg\n                  class=\"ds-icon ds-icon-feather solid-row-icon\"\n                  aria-hidden=\"true\"\n                >\n                  <use\n                    data-simply-field=\"icon\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"href\"\n                  ></use>\n                </svg>\n                <span\n                  class=\"muze-solid-files-entry-name\"\n                  data-simply-field=\"name\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n                <span\n                  class=\"solid-row-note\"\n                  data-simply-field=\"note\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n              </a>\n              <div class=\"solid-menu-scope solid-row-actions\">\n                <button\n                  type=\"button\"\n                  class=\"solid-row-action solid-menu-trigger muze-solid-files-entry-more\"\n                  data-simply-field=\"menuButton\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"popovertarget aria-label\"\n                >\n                  <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                    <use href=\"../assets/feather-icons.svg#more-vertical\"></use>\n                  </svg>\n                </button>\n                <div\n                  class=\"solid-menu muze-solid-files-entry-menu\"\n                  popover\n                  data-simply-field=\"menu\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"id\"\n                >\n                  <ul role=\"list\">\n                    <li>\n                      <a\n                        class=\"solid-menu-item\"\n                        data-muze-solid-files-row\n                        data-simply-field=\"selected\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"href\"\n                        >Open</a\n                      >\n                    </li>\n                    <li>\n                      <button\n                        type=\"button\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"swb_shareResource\"\n                        data-simply-value=\":value.url\"\n                      >\n                        Share…\n                      </button>\n                    </li>\n                    <li>\n                      <button\n                        type=\"button\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"muzeSolidFilesCopyAddress\"\n                        data-simply-value=\":value.url\"\n                      >\n                        Copy address\n                      </button>\n                    </li>\n                    <li>\n                      <button\n                        type=\"button\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"remove\"\n                        data-simply-value=\":value.url\"\n                        data-simply-field=\"deleteTool\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"disabled\"\n                      >\n                        Delete\n                      </button>\n                    </li>\n                    <li>\n                      <button\n                        type=\"button\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"removePermanently\"\n                        data-simply-value=\":value.url\"\n                        data-simply-field=\"permanentTool\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"disabled\"\n                      >\n                        Delete permanently\n                      </button>\n                    </li>\n                  </ul>\n                </div>\n              </div>\n            </li>\n          </template>\n        </ul>\n      </section>\n    </template>\n  </div>\n  <div\n    class=\"solid-empty\"\n    hidden\n    data-simply-field=\"muzeSolidFilesEmpty\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <p\n      class=\"solid-empty-title\"\n      data-simply-field=\"muzeSolidFilesEmptyTitle\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"solid-empty-text\"\n      data-simply-field=\"muzeSolidFilesEmptyText\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </div>\n</div>\n";

const fileNavigation = {
  styles: {
    'swb-file-list': styles$2,
    'solid-scrollable-breadcrumbs': breadcrumbs
  },
  templates: {
    'files-navigation': sourceFilesNavigation,
    'files-folder-bar': sourceFolderBar
  },
  events: {
    muzeSolidFilesRowClick: {
      target() {
        return this.container;
      },
      type: 'click',
      action: 'muzeSolidFilesFollowRow'
    },
    muzeSolidFilesHistory: {
      target: 'window',
      type: 'popstate',
      action: 'muzeSolidFilesReadHistory'
    },
    muzeSolidFilesHash: {
      target: 'window',
      type: 'hashchange',
      action: 'muzeSolidFilesReadHistory'
    }
  },
  commands: {
    muzeSolidFilesSearch(input) {
      this.actions.muzeSolidFilesSetSearch(input.value);
    },
    muzeSolidFilesSetSort(button, order) {
      const orders = this.api?.sortOrders || sortOrders;
      const choice = orders[order];
      if (!choice) {
        return;
      }
      if (choice.sortBy === 'modified' && !this.runtime.folderHasModified) {
        return;
      }
      button?.closest?.('[popover]')?.hidePopover();
      this.runtime.sortPreference = order;
      try {
        localStorage.setItem('solid-apps.files.sort', order);
      }
      catch {}
      this.actions.muzeSolidFilesApplySort();
      this.container
        .querySelector('[popovertarget="muze-solid-files-sort-menu"]')
        ?.focus();
    },
    async muzeSolidFilesToggleSearch(button) {
      const open = this.data.muzeSolidFilesSearchPanel.hidden !== null;
      this.data.muzeSolidFilesSearchPanel = { hidden: open ? null : '' };
      this.data.muzeSolidFilesSearchButton = {
        'aria-expanded': String(open)
      };
      if (open) {
        await this.binding.whenIdle();
        this.container.querySelector('.solid-search-input').focus();
      }
      else {
        this.actions.muzeSolidFilesSetSearch('');
        button.focus();
      }
    },
    muzeSolidFilesCopyAddress(button, url) {
      button.closest('[popover]')?.hidePopover();
      return this.actions.muzeSolidFilesCopy(url);
    },
    muzeSolidFilesDismissFolderNotice() {
      this.data.muzeSolidFilesFolderState = { hidden: '' };
    },
    open(_element, url) {
      const kind = this.actions.resourceKind(url);
      if (kind === 'folder') {
        return this.actions.operation(() => this.actions.browse(url));
      }
      if (kind === 'selection') {
        return this.runtime.host.run(() => this.actions.selectFile(url));
      }
      return this.runtime.host.run(() =>
        this.actions.muzeSolidFilesSelectDetails(url)
      );
    },
    up() {
      return this.actions.muzeSolidFilesNavigateFolder(
        this.api.parentContainer(this.runtime.current)
      );
    },
    downloadResource(button, url) {
      button?.closest?.('[popover]')?.hidePopover();
      return this.actions.operation(async () => {
        const blob = await this.api.readDownload(
          this.runtime.host.requireSession(),
          this.actions.inside(url)
        );
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = this.actions.decodeName(url);
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      });
    }
  },
  actions: {
    muzeSolidFilesSetSearch(query) {
      this.data.muzeSolidFilesSearchQuery = query;
      this.runtime.files.state.options.query = query.trim().toLowerCase();
    },
    muzeSolidFilesRouteUrl(folder, file) {
      return new URL(
        this.api.writeFragmentRoute(location.href, {
          folder: folder || '',
          file: file || ''
        })
      );
    },
    muzeSolidFilesRecordRoute(folder, file) {
      if (this.runtime.host.task || this.runtime.pending) {
        return;
      }
      const previous = location.href;
      const previousFile = this.api.readFragmentRoute(previous, ['file']).values
        .file;
      const next = this.actions.muzeSolidFilesRouteUrl(folder, file);
      if (next.href !== previous) {
        history.pushState(
          {
            muzeSolidFilesFromList: Boolean(file && !previousFile)
          },
          '',
          next
        );
      }
      this.runtime.lastHistoryUrl = location.href;
    },
    muzeSolidFilesFollowRow(event) {
      const link = event.target.closest('a[data-muze-solid-files-row]');
      if (
        !link ||
        !link.href ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      link.closest('[popover]')?.hidePopover();
      const { folder, file } = this.api.readFragmentRoute(link.href, [
        'folder',
        'file'
      ]).values;
      if (file) {
        return this.runtime.host.run(() =>
          this.actions.muzeSolidFilesSelectDetails(file, { record: true })
        );
      }
      return this.actions.muzeSolidFilesNavigateFolder(folder);
    },
    muzeSolidFilesNavigateFolder(url) {
      return this.actions.operation(async () => {
        if (await this.actions.browse(url)) {
          this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
          const current = [
            ...this.container.querySelectorAll(
              '.muze-solid-files-location [aria-current="location"]'
            )
          ].find((link) => link.checkVisibility());
          current?.focus({ preventScroll: true });
        }
      });
    },
    async muzeSolidFilesOpenRouteFile() {
      if (this.runtime.host.task || this.runtime.pending) {
        return;
      }
      const { file } = this.api.readFragmentRoute(location.href, [
        'file'
      ]).values;
      if (
        file &&
        this.runtime.files.state.data.some(
          (entry) =>
            entry.url === file && entry.type !== 'folder' && !entry.deleted
        )
      ) {
        if (file === this.runtime.detailsResource &&
          this.data.muzeSolidFilesViewState['data-solid-view'] === 'ready') {
          this.actions.muzeSolidFilesShowDetails();
          return true;
        }
        return this.actions.muzeSolidFilesSelectDetails(file);
      }
      else if (file) {
        this.runtime.host.message('This file is unavailable in this folder.');
        return false;
      }
      return true;
    },
    muzeSolidFilesReadHistory() {
      if (
        !this.runtime.host.session ||
        this.runtime.host.task ||
        this.runtime.pending ||
        location.href === this.runtime.lastHistoryUrl
      ) {
        return;
      }
      this.runtime.lastHistoryUrl = location.href;
      return this.actions.operation(async () => {
        let navigated = false;
        try {
          const route = this.api.readFragmentRoute(location.href, [
            'folder',
            'file'
          ]);
          if (route.migrated && route.url !== location.href) {
            history.replaceState(history.state, '', route.url);
            this.runtime.lastHistoryUrl = location.href;
          }
          const folder = route.values.folder || this.actions.locationValue();
          const folderReady =
            folder === this.runtime.current ||
            (await this.actions.browse(folder));
          if (folderReady) {
            navigated = await this.actions.muzeSolidFilesOpenRouteFile();
            if (!route.values.file) {
              this.actions.muzeSolidFilesReturnToList();
            }
          }
        }
        finally {
          if (!navigated) {
            const detail =
              this.data.muzeSolidFilesLocation[
                'data-muze-solid-files-detail'
              ] === '';
            const restored = this.actions.muzeSolidFilesRouteUrl(
              this.runtime.current,
              detail ? this.runtime.detailsResource : ''
            );
            history.replaceState(null, '', restored);
            this.runtime.lastHistoryUrl = location.href;
          }
        }
      });
    },
    async muzeSolidFilesCopy(url) {
      if (!url) {
        return;
      }
      try {
        await navigator.clipboard.writeText(url);
        this.runtime.host.notify(url, { title: 'Address copied' });
      }
      catch {
        window.prompt('Copy this address', url);
      }
    },
    muzeSolidFilesUpdateWriteTools() {
      // Writes need a displayed, writable folder. If the Pod has not
      // advertised access, the write response decides.
      const writable = Boolean(this.runtime.current) &&
        !this.runtime.folderReadOnly && !this.runtime.folderReadFailed;
      const connected = this.runtime.host.connection.permitsPodRequests;
      this.data.muzeSolidFilesWriteTools = {
        disabled: writable && connected ? null : ''
      };
      // Moving to the trash can wait for a connection; see pending deletes.
      this.data.muzeSolidFilesDeleteTools = {
        disabled: writable && this.runtime.host.session ? null : ''
      };
    },
    muzeSolidFilesRenderLocation(url) {
      const folder = new URL(url);
      const root = new URL(this.runtime.root);
      const segments = folder.pathname.slice(root.pathname.length)
        .split('/').filter(Boolean);
      this.data.muzeSolidFilesPodName = root.host;
      this.data.muzeSolidFilesPodLink = {
        href: this.actions.muzeSolidFilesRouteUrl(root.href).href,
        'aria-current': root.href === url ? 'location' : null
      };
      this.data.muzeSolidFilesTrail = { hidden: segments.length ? null : '' };
      const folders = [];
      let current = root.href;
      for (const segment of segments) {
        current = new URL(segment + '/', current).href;
        folders.push({ label: this.actions.decodeName(current), url: current });
      }
      this.data.muzeSolidFilesFolders = folders.map((item) => ({
        label: item.label,
        link: {
          href: this.actions.muzeSolidFilesRouteUrl(item.url).href,
          'aria-current': item.url === url ? 'location' : null
        }
      }));
      const name = this.actions.decodeName(url) || folder.host;
      this.data.muzeSolidFilesFolderName = name;
      this.runtime.host.view.data.muzeSolidUiTitle = name;
      this.data.muzeSolidFilesHeaderLocation = { hidden: null };
      this.data.muzeSolidFilesParent = {
        href: url === root.href
          ? null
          : this.actions.muzeSolidFilesRouteUrl(this.api.parentContainer(url)).href,
        'aria-disabled': url === root.href ? 'true' : null,
        disabled: url === root.href ? '' : null
      };
    },
    locationValue: function () {
      return (
        this.runtime.host.launch?.resource ||
        this.runtime.host.preferences.filesRoot ||
        this.runtime.host.session?.storage[0] ||
        ''
      );
    },
    inside: function (url) {
      const normalized = this.api.httpUrl(url);
      if (!this.runtime.root || !normalized.startsWith(this.runtime.root)) {
        throw new Error(
          'files: Choose a folder within the configured files root.'
        );
      }
      return normalized;
    },
    browse: async function (url, { fresh = false } = {}) {
      const session = this.runtime.host.requireSession();
      this.runtime.root = this.actions.locationValue();
      if (!this.runtime.root) {
        throw new Error('files: Set the files root in Preferences.');
      }
      url = this.actions.inside(url);
      if (!new URL(url).pathname.endsWith('/')) {
        throw new Error('files: Folder URLs must end with /.');
      }
      let listing;
      try {
        listing = await this.api.listFolder(session, this.runtime.root, url, {
          fresh
        });
      }
      catch (error) {
        if (!this.runtime.current || url === this.runtime.current) {
          this.runtime.folderReadFailed = true;
        }
        this.actions.muzeSolidFilesUpdateWriteTools();
        const status = error.status ?? error.cause?.status;
        if (status !== 403) {
          throw error;
        }
        this.data.muzeSolidFilesBlockedFolder = url;
        this.data.muzeSolidFilesFolderState = { hidden: null };
        const name = this.actions.decodeName(url) || new URL(url).host;
        this.data.muzeSolidFilesFolderNoticeTitle = name + ' is not shared with you';
        this.data.muzeSolidFilesFolderNotice =
          'Ask the owner for access. You can send them the folder address.';
        return false;
      }
      const { entries, metadata, readOnly } = listing;
      if (this.runtime.current !== url) {
        if (!(await this.actions.muzeSolidFilesReleaseView())) {
          return false;
        }
        this.runtime.detailsResource = '';
        this.runtime.files.state.options.selected = '';
        this.data.muzeSolidFilesDetails = { 'data-solid-current': null };
        this.data.muzeSolidFilesLocation = {
          'data-muze-solid-files-detail': null
        };
        this.actions.muzeSolidFilesSetSearch('');
      }
      this.runtime.current = url;
      document.title =
        this.actions.decodeName(this.runtime.detailsResource || url) ||
        new URL(url).host;
      this.runtime.folderReadFailed = false;
      this.runtime.folderReadOnly = readOnly;
      // Kept to notice when a new item takes a deleted item's address.
      this.runtime.folderMetadata = metadata;
      this.data.muzeSolidFilesFolderState = { hidden: '' };
      this.actions.muzeSolidFilesUpdateWriteTools();
      this.actions.muzeSolidFilesRenderLocation(url);
      this.runtime.files.state.data = jaqt.from(entries)
        .select((entry) => {
          const name = this.actions.decodeName(entry.url);
          return {
            url: entry.url,
            name,
            type: entry.type,
            ...this.api.describeEntry(entry, name),
            deleted: this.api.linkState(metadata, entry.url).deleted
          };
        })
        .toArray();
      this.actions.renderPicker();
      await this.binding.whenIdle();
      for (const crumb of this.container.querySelectorAll(
        '.muze-solid-files-breadcrumbs [aria-current="location"]'
      )) {
        if (crumb.checkVisibility()) {
          crumb.scrollIntoView({ block: 'nearest', inline: 'end' });
        }
      }
      this.runtime.host.managed
        ?.publish()
        .catch((error) => this.runtime.host.message(error));
      this.actions.showPendingDeletes();
      // The folder loaded, so the Pod is reachable: finish waiting deletes.
      this.actions.processPendingDeletes?.()
        .catch((error) => this.runtime.host.message(error));
      return true;
    },
    decodeName: function (url) {
      try {
        return decodeURIComponent(
          new URL(url).pathname.replace(/\/$/, '').split('/').pop()
        );
      }
      catch {
        return url;
      }
    },
    child: function (name) {
      if (!this.runtime.current) {
        throw new Error('files: Open a folder first.');
      }
      if (!name.trim() || /[\/\\]/.test(name) || ['.', '..'].includes(name)) {
        throw new Error('files: Use a filename without path separators.');
      }
      return new URL(encodeURIComponent(name), this.runtime.current).href;
    },
    operation: function (fn) {
      if (this.runtime.busy) {
        return;
      }
      this.runtime.busy = true;
      return this.runtime.host
        .run(
          async () => {
            try {
              return await fn();
            }
            catch (error) {
              if (this.runtime.pending) {
                await this.actions
                  .finishSelection({
                    error: {
                      code: 'failed',
                      message:
                        'Files could not complete selection. ' + error.message
                    }
                  })
                  .catch(() => {});
              }
              throw error;
            }
          },
          { network: true }
        )
        .finally(() => (this.runtime.busy = false));
    },

    muzeSolidFilesReadSort() {
      const orders = this.api?.sortOrders || sortOrders;
      try {
        const stored = localStorage.getItem('solid-apps.files.sort') || '';
        if (Object.hasOwn(orders, stored)) {
          return stored;
        }
      }
      catch {}
      return 'name-asc';
    },
    muzeSolidFilesApplySort() {
      const orders = this.api?.sortOrders || sortOrders;
      const hasModified = Boolean(this.runtime.folderHasModified);
      const preferred = this.runtime.sortPreference || 'name-asc';
      const preferredOrder = orders[preferred] || orders['name-asc'];
      const activeKey =
        preferredOrder.sortBy === 'modified' && !hasModified
          ? 'name-asc'
          : preferred;
      const active = orders[activeKey];
      const sort = this.runtime.files?.state.options.sort;
      if (sort) {
        if (sort.sortBy !== active.sortBy) {
          sort.sortBy = active.sortBy;
        }
        if (sort.direction !== active.direction) {
          sort.direction = active.direction;
        }
      }
      const label = 'Sort folder: ' + active.label;
      this.data.muzeSolidFilesSortButton = {
        'aria-label': label,
        title: label
      };
      this.data.muzeSolidFilesSortNameAsc = {
        'aria-current': activeKey === 'name-asc' ? 'true' : null
      };
      this.data.muzeSolidFilesSortNameDesc = {
        'aria-current': activeKey === 'name-desc' ? 'true' : null
      };
      this.data.muzeSolidFilesSortModifiedDesc = {
        'aria-current': activeKey === 'modified-desc' ? 'true' : null,
        disabled: hasModified ? null : ''
      };
      this.data.muzeSolidFilesSortModifiedAsc = {
        'aria-current': activeKey === 'modified-asc' ? 'true' : null,
        disabled: hasModified ? null : ''
      };
    },
    initializeFiles() {
      const owner = this;
      const orders = this.api?.sortOrders || sortOrders;
      const compare = this.api?.compareEntries || compareEntries;
      this.runtime.sortPreference = this.actions.muzeSolidFilesReadSort();
      this.runtime.folderHasModified = false;
      const initialSort = orders['name-asc'];
      const list = simply.model({
        data: [],
        options: {
          picker: false,
          pickerMode: 'resource',
          pickerAccept: [],
          query: '',
          pendingDeletes: [],
          sort: {
            sortBy: initialSort.sortBy,
            direction: initialSort.direction
          }
        }
      });
      list.addEffect(function (input) {
        return simply.effect(() => {
          const picking = this.state.options.picker;
          const mode = this.state.options.pickerMode;
          const accept = this.state.options.pickerAccept;
          const selected = this.state.options.selected;
          const query = picking ? '' : this.state.options.query;
          const sort = {
            sortBy: this.state.options.sort.sortBy,
            direction: this.state.options.sort.direction
          };
          // Items waiting to be moved to the trash are already gone for
          // the user.
          const pending = this.state.options.pendingDeletes;
          return jaqt
            .from(input.current)
            .where(owner.actions.visibleFile)
            .where((entry) => !pending.includes(entry.url))
            .where((entry) => entry.name.toLowerCase().includes(query))
            .orderBy({
              entry: (left, right) => compare(left, right, sort)
            })
            .select((entry) =>
              owner.actions.fileRow(entry, picking, selected, mode, accept)
            )
            .toArray();
        });
      });
      this.runtime.files = list;
      this.runtime.filesSortEffect = simply.effect(() => {
        const pending = list.state.options.pendingDeletes;
        const hasModified = list.state.data.some(
          (entry) =>
            owner.actions.visibleFile(entry) &&
            !pending.includes(entry.url) &&
            Number.isFinite(entry.modified)
        );
        this.runtime.folderHasModified = hasModified;
        this.actions.muzeSolidFilesApplySort();
      });
      this.runtime.filesWriteEffect = simply.effect(() =>
        this.actions.muzeSolidFilesUpdateWriteTools()
      );
      this.runtime.listEffect = simply.effect(() => {
        const rows = list.view.current;
        this.data.entries = rows;
        this.data.pickerEntries = rows;
        this.data.muzeSolidFilesGroups = [
          { title: 'folders', rows: rows.filter((entry) => entry.type === 'folder') },
          { title: 'files', rows: rows.filter((entry) => entry.type === 'file') }
        ].filter((group) => group.rows.length);
        const count = rows.length;
        const query = list.state.options.picker ? '' : list.state.options.query;
        this.data.empty =
          count || !this.runtime.current
            ? ''
            : query
              ? 'No files or folders match your search.'
              : 'This folder is empty.';
        this.data.muzeSolidFilesEmpty = { hidden: this.data.empty ? null : '' };
        this.data.muzeSolidFilesEmptyTitle = query
          ? 'nothing found' : 'this folder is empty';
        this.data.muzeSolidFilesEmptyText = query
          ? 'Check the spelling, or search for part of a name.'
          : this.runtime.folderReadOnly
            ? 'This folder is read only.'
            : 'Upload files here, or make a folder.';
        this.data.muzeSolidFilesSearchResults = query
          ? count + (count === 1 ? ' matching item' : ' matching items')
          : '';
      });
    },
    // Hides items that wait to be moved to the trash.
    showPendingDeletes() {
      const session = this.runtime.host.session;
      const pending = session ? this.api.loadPendingDeletes(session.webId) : [];
      this.runtime.files.state.options.pendingDeletes =
        pending.map((item) => item.url);
    },
    visibleFile(entry) {
      // The trash folder is opened with the Trash command, not browsed.
      const isTrash = entry.type === 'folder' && entry.name === '.trash';
      return !entry.deleted && !isTrash;
    },
    fileRow(entry, picking, selected, mode = 'resource', accept = []) {
      const menuId =
        'muze-solid-files-entry-menu-' + encodeURIComponent(entry.url);
      const matches =
        !picking ||
        mode === 'save' ||
        entry.type === 'folder' ||
        !accept?.length ||
        (this.api?.matchesAccept || matchesAccept)(entry, accept);
      const disabled = (entry.type === 'file' && mode === 'save') || !matches;
      const hint = (this.api?.acceptHint || acceptHint)(accept);
      return {
        pickerChoice: {
          disabled: disabled ? '' : null
        },
        note: entry.type === 'file' && picking && mode === 'save'
          ? 'Choose a folder to save a new file.'
          : picking && !matches
            ? hint
            : entry.note || entry.type,
        // Deleting needs the same access as adding to the folder.
        deleteTool: this.data.muzeSolidFilesDeleteTools,
        permanentTool: this.data.muzeSolidFilesWriteTools,
        icon: {
          href:
            '../assets/feather-icons.svg#' +
            (entry.icon || (entry.type === 'folder' ? 'folder' : 'file'))
        },
        menu: { id: menuId },
        menuButton: {
          popovertarget: menuId,
          'aria-label': 'Actions for ' + entry.name
        },
        selected: {
          'aria-current': selected === entry.url ? 'true' : null,
          title: entry.name,
          href:
            entry.type === 'folder'
              ? this.actions.muzeSolidFilesRouteUrl(entry.url).href
              : this.actions.muzeSolidFilesRouteUrl(
                  this.runtime.current,
                  entry.url
                ).href
        },
        url: entry.url,
        name: entry.name,
        type: entry.type,
        pick: { hidden: picking ? null : '' },
        edit: { hidden: picking ? '' : null }
      };
    },
    resourceKind(url) {
      const entry = jaqt.from(this.data.entries).where({ url }).toArray()[0];
      return entry?.type === 'folder'
        ? 'folder'
        : this.runtime.pending
          ? 'selection'
          : 'download';
    }
  }
};

var sourceFilesEditing = "<div style=\"display:contents\"><div style=\"display: contents\">\n  <input\n    class=\"swb-file-upload-input\"\n    type=\"file\"\n    multiple\n    hidden\n    aria-label=\"Upload files\"\n    data-simply-command=\"upload\"\n  />\n  <dialog\n    class=\"solid-form-dialog solid-frame-dialog muze-solid-files-create-dialog\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"muze-solid-files-create-title\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"solidCloseDialog\"\n          aria-label=\"Close new folder dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <form\n        id=\"muze-solid-files-create-form\"\n        class=\"solid-app-scroll muze-solid-files-create-form\"\n        data-simply-command=\"mkdir\"\n      >\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">Files</p>\n          <h2 id=\"muze-solid-files-create-title\" class=\"solid-title\">\n            new folder\n          </h2>\n        </header>\n        <div class=\"solid-app-content solid-fields\">\n          <label class=\"solid-field\">\n            <span class=\"solid-label\">Folder name</span>\n            <input\n              class=\"solid-control\"\n              name=\"name\"\n              autocomplete=\"off\"\n              required\n              autofocus\n            />\n          </label>\n        </div>\n      </form>\n      <nav class=\"solid-command-bar solid-app-bar\" aria-label=\"Folder name\">\n        <button type=\"submit\" class=\"solid-command\" form=\"muze-solid-files-create-form\">\n          <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#check\"></use>\n          </svg>\n          Create\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-command\"\n          data-simply-command=\"solidCloseDialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n          Cancel\n        </button>\n      </nav>\n      <div\n  class=\"solid-toasts\"\n  role=\"status\"\n  aria-live=\"polite\"\n  aria-atomic=\"true\"\n>\n  <aside\n    class=\"ds-toast solid-toast\"\n    data-simply-behavior=\"solidToast\"\n    hidden\n    data-simply-field=\"solidNotice.visibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden inert data-solid-closing data-solid-toast-closing\"\n  >\n    <div class=\"solid-toast-body\">\n      <p\n        class=\"solid-toast-title\"\n        data-simply-field=\"solidNotice.title\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <p\n        class=\"swb-toast-text solid-toast-text\"\n        data-simply-field=\"solidNotice.text\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <button\n      type=\"button\"\n      class=\"solid-button solid-toast-action\"\n      data-simply-command=\"solidToastAction\"\n      data-simply-field=\"solidNotice.action\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    ><span\n        data-simply-field=\"solidNotice.actionLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span></button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked swb-toast-dismiss solid-toast-dismiss\"\n      data-simply-command=\"solidDismissToast\"\n      aria-label=\"Dismiss notification\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n    <progress\n      class=\"solid-progress-bar solid-toast-progress\"\n      hidden\n      data-simply-field=\"solidNotice.progressBar\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden value max\"\n    ></progress>\n    <div\n      class=\"solid-progress solid-toast-progress\"\n      aria-hidden=\"true\"\n      hidden\n      data-simply-field=\"solidNotice.progressDots\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n  </aside>\n</div>\n\n    </div>\n  </dialog>\n  <dialog\n    class=\"solid-form-dialog solid-frame-dialog muze-solid-files-trash-dialog\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"muze-solid-files-trash-title\"\n  >\n    <div class=\"solid-app\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"solidCloseDialog\"\n          aria-label=\"Close trash\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">Files</p>\n          <h2 id=\"muze-solid-files-trash-title\" class=\"solid-title\">trash</h2>\n        </header>\n        <div class=\"solid-app-content\">\n          <div\n            class=\"solid-alert solid-alert-error muze-solid-files-trash-notice\"\n            role=\"alert\"\n            hidden\n            data-simply-field=\"muzeSolidFilesTrashError\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#alert-circle\"></use>\n            </svg>\n            <div class=\"solid-alert-body\">\n              <p\n                class=\"solid-alert-text\"\n                data-simply-field=\"muzeSolidFilesTrashErrorText\"\n                data-simply-transform=\"escape_html\"\n              ></p>\n            </div>\n          </div>\n          <div\n            class=\"solid-alert solid-alert-success muze-solid-files-trash-notice muze-solid-files-trash-restored\"\n            role=\"status\"\n            aria-live=\"polite\"\n            hidden\n            data-simply-field=\"muzeSolidFilesTrashRestored\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#check-circle\"></use>\n            </svg>\n            <div class=\"solid-alert-body\">\n              <p\n                class=\"solid-alert-text\"\n                data-simply-field=\"muzeSolidFilesTrashRestoredText\"\n                data-simply-transform=\"escape_html\"\n              ></p>\n            </div>\n            <div\n              class=\"solid-alert-actions\"\n              hidden\n              data-simply-field=\"muzeSolidFilesTrashRestoredAction\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <button\n                type=\"button\"\n                class=\"solid-button solid-button-primary\"\n                data-simply-command=\"muzeSolidFilesOpenRestored\"\n              ><span\n                  data-simply-field=\"muzeSolidFilesTrashRestoredActionLabel\"\n                  data-simply-transform=\"escape_html\"\n                ></span></button>\n            </div>\n          </div>\n          <p\n            class=\"solid-status muze-solid-files-trash-status\"\n            role=\"status\"\n            data-simply-field=\"muzeSolidFilesTrashStatus\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n          <ul\n            class=\"solid-list muze-solid-files-trash-list\"\n            aria-labelledby=\"muze-solid-files-trash-title\"\n            data-simply-list=\"muzeSolidFilesTrashEntries\"\n          >\n            <template>\n              <li class=\"solid-row-item\">\n                <label class=\"solid-choice muze-solid-files-trash-entry\">\n                  <input\n                    class=\"solid-choice-input\"\n                    type=\"checkbox\"\n                    name=\"trash-entry\"\n                    data-simply-field=\"choice\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"value\"\n                  />\n                  <span class=\"muze-solid-files-trash-text\">\n                    <span\n                      data-simply-field=\"name\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                    <span\n                      class=\"solid-row-note\"\n                      data-simply-field=\"note\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                  </span>\n                </label>\n              </li>\n            </template>\n          </ul>\n        </div>\n      </div>\n      <nav class=\"solid-command-bar solid-app-bar\" aria-label=\"Trash actions\">\n        <button\n          type=\"button\"\n          class=\"solid-command\"\n          data-simply-command=\"muzeSolidFilesRestoreSelected\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#rotate-ccw\"></use>\n          </svg>\n          Restore\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-command\"\n          data-simply-command=\"muzeSolidFilesDeleteSelected\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#trash-2\"></use>\n          </svg>\n          Delete permanently\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-command\"\n          data-simply-command=\"solidCloseDialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n          Close\n        </button>\n      </nav>\n      <div\n  class=\"solid-toasts\"\n  role=\"status\"\n  aria-live=\"polite\"\n  aria-atomic=\"true\"\n>\n  <aside\n    class=\"ds-toast solid-toast\"\n    data-simply-behavior=\"solidToast\"\n    hidden\n    data-simply-field=\"solidNotice.visibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden inert data-solid-closing data-solid-toast-closing\"\n  >\n    <div class=\"solid-toast-body\">\n      <p\n        class=\"solid-toast-title\"\n        data-simply-field=\"solidNotice.title\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <p\n        class=\"swb-toast-text solid-toast-text\"\n        data-simply-field=\"solidNotice.text\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <button\n      type=\"button\"\n      class=\"solid-button solid-toast-action\"\n      data-simply-command=\"solidToastAction\"\n      data-simply-field=\"solidNotice.action\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    ><span\n        data-simply-field=\"solidNotice.actionLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span></button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked swb-toast-dismiss solid-toast-dismiss\"\n      data-simply-command=\"solidDismissToast\"\n      aria-label=\"Dismiss notification\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n    <progress\n      class=\"solid-progress-bar solid-toast-progress\"\n      hidden\n      data-simply-field=\"solidNotice.progressBar\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden value max\"\n    ></progress>\n    <div\n      class=\"solid-progress solid-toast-progress\"\n      aria-hidden=\"true\"\n      hidden\n      data-simply-field=\"solidNotice.progressDots\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n  </aside>\n</div>\n\n    </div>\n  </dialog>\n  <dialog\n    class=\"solid-form-dialog solid-frame-dialog muze-solid-files-existing-dialog\"\n    data-simply-behavior=\"muzeSolidFilesExistingDialog\"\n    aria-labelledby=\"muze-solid-files-existing-title\"\n    aria-describedby=\"muze-solid-files-existing-message\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidFilesExistingChoice\"\n          data-simply-value=\"skip\"\n          aria-label=\"Close and skip this file\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">Files</p>\n          <h2 id=\"muze-solid-files-existing-title\" class=\"solid-title\">\n            file already exists\n          </h2>\n        </header>\n        <div class=\"solid-app-content muze-solid-files-existing-body\">\n          <p\n            id=\"muze-solid-files-existing-message\"\n            data-simply-field=\"muzeSolidFilesExisting.message\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n          <p class=\"muze-solid-files-existing-detail\">\n            Replace overwrites the file in this folder. Keep both saves the\n            upload with a number added to its name.\n          </p>\n          <label\n            class=\"solid-choice\"\n            hidden\n            data-simply-field=\"muzeSolidFilesExisting.allState\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <input\n              class=\"solid-choice-input muze-solid-files-existing-all\"\n              type=\"checkbox\"\n            />\n            <span>Do the same for other files that already exist</span>\n          </label>\n        </div>\n      </div>\n      <footer class=\"muze-solid-files-existing-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary muze-solid-files-existing-keep\"\n          data-simply-command=\"muzeSolidFilesExistingChoice\"\n          data-simply-value=\"keep\"\n        >Keep both</button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidFilesExistingChoice\"\n          data-simply-value=\"replace\"\n        >Replace</button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidFilesExistingChoice\"\n          data-simply-value=\"skip\"\n        >Skip</button>\n      </footer>\n    </div>\n  </dialog>\n  <div style=\"display:contents\" data-feature=\"solid-confirm\" data-simply-field=\"layout\"><template id=\"solid-confirm\"><dialog\n  class=\"solid-form-dialog solid-frame-dialog solid-confirm-dialog\"\n  role=\"alertdialog\"\n  data-simply-behavior=\"solidConfirm\"\n  aria-labelledby=\"solid-confirm-title\"\n  aria-describedby=\"solid-confirm-message\"\n>\n  <div class=\"solid-app solid-app-fit solid-confirm-frame\">\n    <div class=\"solid-app-corner\">\n      <button\n        type=\"button\"\n        class=\"solid-corner-button\"\n        data-simply-command=\"solidCancelConfirm\"\n        aria-label=\"Close confirmation\"\n      >\n        <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </div>\n    <div class=\"solid-app-scroll\">\n      <header class=\"solid-app-header\">\n        <p\n          class=\"solid-context solid-confirm-context\"\n          data-simply-field=\"solidConfirm.context\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <h2\n          id=\"solid-confirm-title\"\n          class=\"solid-title\"\n          data-simply-field=\"solidConfirm.title\"\n          data-simply-transform=\"escape_html\"\n        ></h2>\n      </header>\n      <div class=\"solid-app-content solid-confirm-body\">\n        <p\n          id=\"solid-confirm-message\"\n          class=\"solid-confirm-message\"\n          data-simply-field=\"solidConfirm.message\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <p\n          class=\"solid-confirm-detail\"\n          hidden\n          data-simply-field=\"solidConfirm.detailState\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        ><span\n            data-simply-field=\"solidConfirm.detail\"\n            data-simply-transform=\"escape_html\"\n          ></span></p>\n      </div>\n    </div>\n    <footer class=\"solid-confirm-actions\">\n      <button\n        type=\"button\"\n        class=\"solid-button solid-button-primary solid-confirm-accept\"\n        data-simply-command=\"solidAcceptConfirm\"\n        data-simply-field=\"solidConfirm.accept\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"class\"\n      ><span\n          data-simply-field=\"solidConfirm.confirmLabel\"\n          data-simply-transform=\"escape_html\"\n        ></span></button>\n      <button\n        type=\"button\"\n        class=\"solid-button solid-confirm-cancel\"\n        data-simply-command=\"solidCancelConfirm\"\n      ><span\n          data-simply-field=\"solidConfirm.cancelLabel\"\n          data-simply-transform=\"escape_html\"\n        ></span></button>\n    </footer>\n  </div>\n</dialog>\n</template></div>\n</div>\n</div>";

var styles$1 = "@layer page {\n  /* Trash notices inside the Trash dialog. */\n  .muze-solid-files-trash-notice {\n    margin-block: 0 var(--solid-gap);\n  }\n  /* Keep the Trash status line unobtrusive when empty. */\n  .muze-solid-files-trash-status:empty {\n    display: none;\n  }\n  /* A trash entry: its checkbox beside the name, destination and date below. */\n  .muze-solid-files-trash-entry {\n    align-items: start;\n    padding-block: 0.5rem;\n  }\n  .muze-solid-files-trash-entry > .solid-choice-input {\n    margin-block-start: 0.125rem;\n  }\n  .muze-solid-files-trash-text {\n    display: grid;\n    gap: 0.125rem;\n    min-inline-size: 0;\n    overflow-wrap: anywhere;\n  }\n  /* The question for an upload whose name is already taken: three equal\n   * buttons below the text, wrapping on a narrow phone. */\n  .muze-solid-files-existing-dialog {\n    inline-size: min(30rem, calc(100% - 2rem));\n  }\n  @media (max-width: 480px) {\n    .muze-solid-files-existing-dialog {\n      inline-size: 100%;\n    }\n  }\n  .muze-solid-files-existing-body {\n    display: grid;\n    gap: 0.75rem;\n    padding-block-end: 0.75rem;\n  }\n  .muze-solid-files-existing-body > p {\n    margin: 0;\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-files-existing-detail {\n    color: var(--solid-muted);\n    font-size: 0.9375rem;\n  }\n  .muze-solid-files-existing-actions {\n    display: flex;\n    flex-wrap: wrap;\n    gap: 0.75rem;\n    padding: 0.75rem var(--solid-inset) var(--solid-inset);\n    background: var(--solid-surface);\n  }\n  .muze-solid-files-existing-actions > .solid-button {\n    flex: 1 1 7rem;\n  }\n}\n";

const fileEditing = {
  styles: { 'muze-solid-files-editing': styles$1 },
  templates: { 'files-editing': sourceFilesEditing },
  behaviors: {
    // Esc or closing the question in any other way skips the file, so an
    // upload never overwrites anything without an explicit choice.
    muzeSolidFilesExistingDialog(dialog) {
      const cancel = (event) => {
        if (event.defaultPrevented) {
          return;
        }
        event.preventDefault();
        this.actions.muzeSolidFilesResolveExisting('skip');
      };
      const close = () => {
        const finish = this.runtime.muzeSolidFilesExistingResolve;
        if (finish) {
          this.runtime.muzeSolidFilesExistingResolve = null;
          finish({ choice: 'skip', forAll: false });
        }
      };
      dialog.addEventListener('cancel', cancel);
      dialog.addEventListener('close', close);
      return () => {
        dialog.removeEventListener('cancel', cancel);
        dialog.removeEventListener('close', close);
        close();
      };
    }
  },
  commands: {
    muzeSolidFilesExistingChoice(_button, choice) {
      return this.actions.muzeSolidFilesResolveExisting(choice);
    },
    muzeSolidFilesUpload() {
      this.actions.muzeSolidFilesUpdateWriteTools();
      if (this.data.muzeSolidFilesWriteTools.disabled !== null) {
        return;
      }
      this.container.querySelector('.swb-file-upload-input').click();
    },
    muzeSolidFilesNewFolder() {
      this.actions.muzeSolidFilesUpdateWriteTools();
      if (this.data.muzeSolidFilesWriteTools.disabled !== null) {
        return;
      }
      this.actions.solidHideToast();
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-files-create-dialog')
      );
    },
    mkdir(form) {
      const name = form.elements.name.value;
      return this.actions.operation(async () => {
        try {
          await this.actions.makeFolder(name);
          this.actions.solidHideToast();
          form.reset();
          await this.actions.solidCloseDialog(form.closest('dialog'));
        }
        catch (error) {
          if (['sign_in_required', 'cancelled'].includes(error.code)) {
            return;
          }
          this.actions.solidNotify(error.message, {
            title: 'Could not create folder', persistent: true
          });
        }
      });
    },
    upload(input) {
      const files = [...input.files];
      return this.actions.operation(async () => {
        try {
          await this.actions.uploadFiles(files);
        }
        finally {
          input.value = '';
        }
      });
    },
    remove(element, url) {
      element?.closest('[popover]')?.hidePopover();
      return this.actions.operation(() => this.actions.moveToTrash(url));
    },
    removePermanently(element, url) {
      element?.closest('[popover]')?.hidePopover();
      return this.actions.operation(() => this.actions.deletePermanently(url));
    },
    muzeSolidFilesOpenTrash() {
      return this.actions.operation(async () => {
        this.actions.clearTrashNotices();
        this.data.muzeSolidFilesTrashStatus = '';
        this.actions.setProgress('trash', 'Loading trash…');
        const dialog = this.container.querySelector(
          '.muze-solid-files-trash-dialog'
        );
        await this.actions.solidOpenDialog(dialog);
        try {
          await this.actions.showTrash();
        }
        catch (error) {
          if (['sign_in_required', 'cancelled'].includes(error.code)) {
            await this.actions.solidCloseDialog(dialog);
            return;
          }
          this.actions.showTrashError(error.message);
        }
        finally {
          this.actions.setProgress('trash', '');
        }
      });
    },
    muzeSolidFilesRestoreSelected(element) {
      const records = this.actions.chosenTrashEntries(element);
      return this.actions.operation(() =>
        this.actions.restoreTrashEntries(records, this.runtime.trashRoot, {
          fromTrash: true
        })
      );
    },
    muzeSolidFilesDeleteSelected(element) {
      const records = this.actions.chosenTrashEntries(element);
      return this.actions.operation(() =>
        this.actions.deleteTrashEntries(records)
      );
    },
    muzeSolidFilesOpenRestored() {
      const destination = this.runtime.lastRestored;
      if (!destination) {
        return;
      }
      return this.actions.operation(() =>
        this.actions.openRestoredDestination(destination)
      );
    }
  },
  actions: {
    setProgress(scope, text, { done, total } = {}) {
      if (!text) {
        if (scope === 'trash') {
          this.actions.solidClearProgress?.();
        }
        else {
          this.runtime.host.clearProgress?.();
        }
        return;
      }
      const progress = Number.isFinite(total) && total > 0
        ? { value: done ?? 0, max: total }
        : true;
      if (scope === 'trash') {
        this.actions.solidNotify(text, { progress });
      }
      else {
        this.runtime.host.notify(text, { progress });
      }
    },
    clearTrashNotices() {
      this.runtime.lastRestored = null;
      this.data.muzeSolidFilesTrashError = { hidden: '' };
      this.data.muzeSolidFilesTrashErrorText = '';
      this.data.muzeSolidFilesTrashRestored = { hidden: '' };
      this.data.muzeSolidFilesTrashRestoredText = '';
      this.data.muzeSolidFilesTrashRestoredAction = { hidden: '' };
      this.data.muzeSolidFilesTrashRestoredActionLabel = '';
    },
    showTrashError(message) {
      this.data.muzeSolidFilesTrashError = { hidden: null };
      this.data.muzeSolidFilesTrashErrorText = message;
    },
    // Human-readable folder path within the storage, e.g. "/" or "/notes/".
    trashFolderPath(root, originalUrl) {
      const folder = this.api.parentContainer(originalUrl);
      if (root && folder.startsWith(root)) {
        const parts = folder.slice(root.length)
          .split('/')
          .filter(Boolean)
          .map((segment) => {
            try {
              return decodeURIComponent(segment);
            }
            catch {
              return segment;
            }
          });
        return parts.length ? '/' + parts.join('/') + '/' : '/';
      }
      try {
        return decodeURIComponent(new URL(folder).pathname);
      }
      catch {
        return folder;
      }
    },
    async makeFolder(name) {
      const session = this.runtime.host.requireSession();
      const url = this.actions.child(name) + '/';
      await session.solid.createContainer(url, {
        headers: { 'Content-Type': 'text/turtle' }
      });
      await this.actions.clearDeletedMark(url);
      await this.actions.browse(this.runtime.current, { fresh: true });
    },
    async uploadFiles(files) {
      if (!files.length) {
        return;
      }
      const total = files.length;
      const onProgress = ({ phase, done, file }) => {
        if (total === 1) {
          if (phase === 'start') {
            this.actions.setProgress('list', 'Uploading “' + file.name + '”…');
          }
          return;
        }
        const label = phase === 'done'
          ? 'Uploaded ' + done + ' of ' + total + ' files…'
          : 'Uploading ' + (done + 1) + ' of ' + total + ': “' + file.name + '”…';
        this.actions.setProgress('list', label, { done, total });
      };
      // A name that is already taken: ask, unless the user chose to do the
      // same for every other such file.
      let choiceForAll = null;
      const onExisting = async (file) => {
        if (choiceForAll) {
          return choiceForAll;
        }
        const more = files.indexOf(file) < files.length - 1;
        const { choice, forAll } =
          await this.actions.muzeSolidFilesAskExisting(file, { more });
        if (forAll) {
          choiceForAll = choice;
        }
        return choice;
      };
      let result = { saved: 0, uploaded: [], skipped: [] };
      let failed = null;
      try {
        result = await this.api.uploadFiles(
          this.runtime.host.requireSession(),
          files,
          (...args) => this.actions.child(...args),
          { onProgress, onExisting }
        );
      }
      catch (error) {
        result = { saved: error.saved ?? 0, uploaded: error.uploaded ?? [] };
        failed = error;
      }
      finally {
        this.actions.setProgress('list', '');
      }
      if (result.uploaded.length > 0) {
        for (const url of result.uploaded) {
          await this.actions.clearDeletedMark(url);
        }
        await this.actions.browse(this.runtime.current, { fresh: true });
      }
      if (failed) {
        throw failed;
      }
      this.runtime.host.notify(
        this.actions.muzeSolidFilesUploadSummary(result)
      );
    },
    muzeSolidFilesUploadSummary({ saved, skipped = [] }) {
      const uploaded = saved === 1
        ? '1 file uploaded.'
        : saved + ' files uploaded.';
      if (!skipped.length) {
        return uploaded;
      }
      const left = skipped.length === 1
        ? '1 file skipped.'
        : skipped.length + ' files skipped.';
      return uploaded + ' ' + left;
    },
    // Asks what to do with an upload whose name is already taken. Resolves
    // to { choice: 'replace' | 'keep' | 'skip', forAll }. "more" offers to
    // use the same choice for the remaining files.
    async muzeSolidFilesAskExisting(file, { more = false } = {}) {
      const dialog = this.container.querySelector(
        '.muze-solid-files-existing-dialog'
      );
      const previous = this.runtime.muzeSolidFilesExistingResolve;
      if (previous) {
        this.runtime.muzeSolidFilesExistingResolve = null;
        previous({ choice: 'skip', forAll: false });
      }
      this.data.muzeSolidFilesExisting = {
        message: '“' + file.name + '” already exists in this folder.',
        allState: { hidden: more ? null : '' }
      };
      // Each question starts with "do the same" unticked (form reset).
      dialog.querySelector('.muze-solid-files-existing-all').checked = false;
      if (this.binding?.whenIdle) {
        await this.binding.whenIdle();
      }
      const decision = new Promise((resolve) => {
        this.runtime.muzeSolidFilesExistingResolve = resolve;
      });
      const opening = this.actions.solidOpenDialog(dialog);
      // Keep both is the choice that loses nothing, so it has the focus.
      dialog.querySelector('.muze-solid-files-existing-keep')
        .focus({ preventScroll: true });
      await opening;
      return decision;
    },
    async muzeSolidFilesResolveExisting(choice) {
      const finish = this.runtime.muzeSolidFilesExistingResolve;
      this.runtime.muzeSolidFilesExistingResolve = null;
      const dialog = this.container.querySelector(
        '.muze-solid-files-existing-dialog'
      );
      const all = dialog.querySelector('.muze-solid-files-existing-all');
      const forAll = all.checked && !all.closest('label').hidden;
      if (dialog.open) {
        await this.actions.solidCloseDialog(dialog);
      }
      finish?.({ choice, forAll });
    },
    // A new item may take the address of a deleted one. Remove the old
    // deletion mark, or Files and other apps would keep hiding it.
    async clearDeletedMark(url) {
      if (!this.api.linkState(this.runtime.folderMetadata, url).deleted) {
        return;
      }
      const session = this.runtime.host.requireSession();
      await this.api.unmarkResourceDeleted(session.client, url);
    },
    // The listed item a delete command refers to.
    deletableEntry(url) {
      const resource = this.actions.inside(url);
      const entry = this.runtime.files.state.data.find(
        (item) => item.url === resource && !item.deleted
      );
      if (
        !entry || this.runtime.folderReadFailed ||
        this.api.parentContainer(resource) !== this.runtime.current
      ) {
        throw new Error('files: This item cannot be deleted here.');
      }
      return entry;
    },
    // Closes the item's details if they are open. False when the user keeps
    // unsaved changes there instead.
    async leaveItem(url) {
      if (this.runtime.detailsResource !== url) {
        return true;
      }
      if (!(await this.actions.muzeSolidFilesReleaseView())) {
        return false;
      }
      this.runtime.detailsResource = '';
      this.runtime.files.state.options.selected = '';
      this.data.muzeSolidFilesDetails = { 'data-solid-current': null };
      this.actions.muzeSolidFilesReturnToList();
      this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
      return true;
    },
    // "3 folders and 12 files", for a folder's contents.
    contentsText(summary) {
      const count = (number, one, many) =>
        number + ' ' + (number === 1 ? one : many);
      return count(summary.folders, 'folder', 'folders') + ' and ' +
        count(summary.files, 'file', 'files');
    },
    async moveToTrash(url) {
      const entry = this.actions.deletableEntry(url);
      const session = this.runtime.host.requireSession();
      let summary;
      if (entry.type === 'folder') {
        this.actions.setProgress('list', 'Checking “' + entry.name + '”…');
      }
      try {
        summary = await this.api.deletionSummary(session, entry.url);
      }
      finally {
        this.actions.setProgress('list', '');
      }
      // An empty folder has nothing worth keeping: it is simply deleted.
      if (entry.type === 'folder' && summary.items.length === 1) {
        return this.actions.deletePermanently(url, summary);
      }
      const what = entry.type === 'folder'
        ? '“' + entry.name + '” and everything in it (' +
          this.actions.contentsText(summary) + ')'
        : '“' + entry.name + '”';
      const accepted = await this.actions.solidConfirm({
        context: 'Files',
        title: 'move to trash',
        message: 'Move ' + what + ' to the trash?',
        detail: 'You can restore it for ' + this.api.daysKept + ' days.',
        confirmLabel: 'Move to trash',
        cancelLabel: 'Cancel'
      });
      if (!accepted) {
        return;
      }
      if (!(await this.actions.leaveItem(entry.url))) {
        return;
      }
      const id = this.api.newEntryId();
      if (!this.runtime.host.connection.permitsPodRequests) {
        return this.actions.waitForConnection(entry, id, what);
      }
      let isPrivate;
      let moved;
      let root;
      let mutated = false;
      this.actions.setProgress(
        'list',
        'Moving “' + entry.name + '” to the trash…'
      );
      try {
        root = await this.api.storageRoot(session, entry.url);
        isPrivate = await this.api.prepareTrash(session, root);
        mutated = true;
        moved = await this.api.moveToTrash(session, entry.url, {
          id,
          items: summary.items,
          onProgress: ({ done, total }) => {
            this.actions.setProgress(
              'list',
              'Moving “' + entry.name + '” to the trash…',
              { done, total }
            );
          }
        });
      }
      catch (error) {
        // The connection dropped before removal: finish the same move later.
        if (error instanceof TypeError && !error.afterMove) {
          mutated = false;
          return this.actions.waitForConnection(entry, id, what);
        }
        // Someone else's storage may not let this user use its trash.
        if (
          (error.status ?? error.cause?.status) === 403 &&
          !error.remaining && !error.afterMove
        ) {
          mutated = false;
          this.actions.setProgress('list', '');
          const permanent = await this.actions.solidConfirm({
            context: 'Files',
            title: 'delete permanently',
            message: 'The trash in this storage cannot be used. Delete ' +
              what + ' permanently instead?',
            detail: 'This cannot be undone.',
            confirmLabel: 'Delete permanently',
            cancelLabel: 'Cancel',
            danger: true
          });
          if (permanent) {
            await this.actions.removeForGood(entry, summary);
          }
          return;
        }
        throw error;
      }
      finally {
        try {
          if (mutated) {
            await this.actions.browse(this.runtime.current, { fresh: true });
          }
        }
        finally {
          this.actions.setProgress('list', '');
        }
      }
      const warning = isPrivate === false
        ? ' The trash in this storage can be read by others.' : '';
      // The warning stays until dismissed the first time for a storage.
      this.runtime.trashWarnings ??= new Set();
      const firstWarning = Boolean(warning) &&
        !this.runtime.trashWarnings.has(root);
      if (firstWarning) {
        this.runtime.trashWarnings.add(root);
      }
      this.runtime.host.notify('Moved ' + what + ' to the trash.' + warning, {
        persistent: firstWarning,
        action: {
          label: 'Undo',
          run: () => this.actions.operation(() =>
            this.actions.restoreTrashEntries([moved.record], moved.root)
          )
        }
      });
    },
    // Remembers a move to the trash until Files is connected again.
    waitForConnection(entry, id, what) {
      const webId = this.runtime.host.requireSession().webId;
      const pending = this.api.loadPendingDeletes(webId);
      pending.push({ url: entry.url, id, requestedAt: new Date() });
      this.api.savePendingDeletes(webId, pending);
      this.actions.showPendingDeletes();
      this.runtime.host.notify('Will move ' + what +
        ' to the trash when you are connected.');
    },
    // Carries out the moves that waited for a connection, oldest first.
    async processPendingDeletes() {
      const session = this.runtime.host.session;
      if (
        !session || this.runtime.processingDeletes ||
        !this.runtime.host.connection.permitsPodRequests
      ) {
        return;
      }
      const pending = this.api.loadPendingDeletes(session.webId);
      if (!pending.length) {
        return;
      }
      this.runtime.processingDeletes = true;
      try {
        for (const item of pending) {
          try {
            const root = await this.api.storageRoot(session, item.url);
            await this.api.prepareTrash(session, root);
            await this.api.moveToTrash(session, item.url, { id: item.id });
          }
          catch (error) {
            if (error instanceof TypeError) {
              // Still not connected: keep this and the later moves.
              break;
            }
            // The item shows up again, so the user can decide anew.
            this.runtime.host.notify('Could not move “' +
              this.actions.decodeName(item.url) + '” to the trash. ' +
              error.message, { persistent: true });
          }
          const rest = this.api.loadPendingDeletes(session.webId)
            .filter((other) => other.url !== item.url);
          this.api.savePendingDeletes(session.webId, rest);
        }
      }
      finally {
        this.runtime.processingDeletes = false;
        this.actions.showPendingDeletes();
      }
      if (this.runtime.current) {
        await this.actions.browse(this.runtime.current, { fresh: true });
      }
    },
    async deletePermanently(url, summary) {
      const entry = this.actions.deletableEntry(url);
      const session = this.runtime.host.requireSession();
      if (!summary) {
        if (entry.type === 'folder') {
          this.actions.setProgress('list', 'Checking “' + entry.name + '”…');
        }
        try {
          summary = await this.api.deletionSummary(session, entry.url);
        }
        finally {
          this.actions.setProgress('list', '');
        }
      }
      const emptyFolder = entry.type === 'folder' && summary.items.length === 1;
      const accepted = await this.actions.solidConfirm({
        context: 'Files',
        title: emptyFolder ? 'delete folder' : 'delete permanently',
        message: entry.type === 'file'
          ? 'Permanently delete “' + entry.name + '”?'
          : emptyFolder
            ? 'Delete the empty folder “' + entry.name + '”?'
            : 'Permanently delete “' + entry.name + '” and everything in it (' +
              this.actions.contentsText(summary) + ')?',
        detail: emptyFolder ? '' : 'This cannot be undone.',
        confirmLabel: emptyFolder ? 'Delete' : 'Delete permanently',
        cancelLabel: 'Cancel',
        danger: true
      });
      if (!accepted || !(await this.actions.leaveItem(entry.url))) {
        return;
      }
      await this.actions.removeForGood(entry, summary);
    },
    async removeForGood(entry, summary) {
      const session = this.runtime.host.requireSession();
      this.actions.setProgress('list', 'Deleting “' + entry.name + '”…');
      try {
        await this.api.deletePermanently(session, summary, {
          onProgress: ({ done, total }) => {
            this.actions.setProgress('list', 'Deleting “' + entry.name + '”…', {
              done, total
            });
          }
        });
      }
      finally {
        try {
          await this.actions.browse(this.runtime.current, { fresh: true });
        }
        finally {
          this.actions.setProgress('list', '');
        }
      }
      this.runtime.host.notify('Deleted “' + entry.name + '”.');
    },
    // Loads the trash of the storage the current folder belongs to. Entries
    // past the retention period are removed while loading.
    async showTrash({ keepNotices = false } = {}) {
      if (!keepNotices) {
        this.actions.clearTrashNotices();
      }
      const session = this.runtime.host.requireSession();
      const root = await this.api.storageRoot(session, this.runtime.current);
      const entries = await this.api.trashEntries(session, root);
      const date = new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium', timeStyle: 'short'
      });
      this.runtime.trashRoot = root;
      this.data.muzeSolidFilesTrashEntries = entries.map((entry) => ({
        choice: { value: entry.record },
        name: this.actions.decodeName(entry.item),
        note: 'Restores to ' +
          this.actions.trashFolderPath(root, entry.original) +
          ' · ' + date.format(entry.deletedAt)
      }));
      this.data.muzeSolidFilesTrashStatus = entries.length
        ? '' : 'The trash is empty.';
      this.runtime.trashEntries = entries;
    },
    chosenTrashEntries(element) {
      return [...element.closest('dialog').querySelectorAll(
        'input[name="trash-entry"]:checked'
      )].map((input) => input.value);
    },
    restoredDestination(entries, root) {
      if (!entries.length) {
        return null;
      }
      if (entries.length === 1) {
        const [entry] = entries;
        const name = this.actions.decodeName(entry.item);
        const folder = this.api.parentContainer(entry.original);
        const path = this.actions.trashFolderPath(root, entry.original);
        const isFolder = entry.original.endsWith('/');
        return {
          folder,
          file: isFolder ? '' : entry.original,
          openFolder: isFolder ? entry.original : '',
          path,
          label: isFolder ? 'Open folder' : 'Open file',
          message: 'Restored “' + name + '” to ' + path + '.'
        };
      }
      const folders = [
        ...new Set(entries.map((entry) => this.api.parentContainer(entry.original)))
      ];
      const folder = folders[0];
      const path = this.actions.trashFolderPath(root, entries[0].original);
      return {
        folder,
        file: '',
        openFolder: '',
        path,
        label: folders.length === 1 ? 'Go to folder' : 'Go to ' + path,
        message: folders.length === 1
          ? 'Restored ' + entries.length + ' items to ' + path + '.'
          : 'Restored ' + entries.length + ' items.'
      };
    },
    async openRestoredDestination(destination) {
      const dialog = this.container.querySelector(
        '.muze-solid-files-trash-dialog'
      );
      if (dialog?.open) {
        await this.actions.solidCloseDialog(dialog);
      }
      if (destination.openFolder) {
        if (await this.actions.browse(destination.openFolder, { fresh: true })) {
          this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
        }
        return;
      }
      if (!(await this.actions.browse(destination.folder, { fresh: true }))) {
        return;
      }
      this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
      if (destination.file) {
        await this.actions.muzeSolidFilesSelectDetails(destination.file, {
          record: true
        });
      }
    },
    async restoreTrashEntries(
      records,
      root = this.runtime.trashRoot,
      { fromTrash = false } = {}
    ) {
      const dialog = this.container.querySelector(
        '.muze-solid-files-trash-dialog'
      );
      const inDialog = fromTrash || Boolean(dialog?.open);
      if (!records.length) {
        this.data.muzeSolidFilesTrashStatus = 'Choose what to restore.';
        return;
      }
      if (inDialog) {
        this.actions.clearTrashNotices();
        this.data.muzeSolidFilesTrashStatus = '';
      }
      const scope = inDialog ? 'trash' : 'list';
      const session = this.runtime.host.requireSession();
      const restored = [];
      this.actions.setProgress(scope, 'Restoring…');
      try {
        const entries = await this.api.trashEntries(session, root);
        for (const [index, record] of records.entries()) {
          const entry = entries.find((item) => item.record === record);
          if (!entry) {
            continue;
          }
          const name = this.actions.decodeName(entry.item);
          const label = records.length > 1
            ? 'Restoring “' + name + '” (' + (index + 1) + ' of ' +
              records.length + ')…'
            : 'Restoring “' + name + '”…';
          this.actions.setProgress(scope, label);
          await this.api.restoreEntry(session, entry, {
            onProgress: ({ done, total }) => {
              this.actions.setProgress(scope, label, { done, total });
            }
          });
          restored.push(entry);
        }
      }
      catch (error) {
        if (inDialog) {
          this.actions.showTrashError(error.message);
          if (restored.length && this.runtime.trashRoot === root) {
            await this.actions.showTrash({ keepNotices: true });
          }
          return;
        }
        throw error;
      }
      finally {
        try {
          if (restored.length) {
            await this.actions.browse(this.runtime.current, { fresh: true });
          }
        }
        finally {
          this.actions.setProgress(scope, '');
        }
      }
      if (!restored.length) {
        return;
      }
      const destination = this.actions.restoredDestination(restored, root);
      const target = destination.openFolder || destination.folder;
      const canOpen = Boolean(
        this.runtime.root && target.startsWith(this.runtime.root)
      );
      if (inDialog) {
        if (this.runtime.trashRoot === root) {
          await this.actions.showTrash({ keepNotices: true });
        }
        this.runtime.lastRestored = canOpen ? destination : null;
        this.data.muzeSolidFilesTrashRestored = { hidden: null };
        this.data.muzeSolidFilesTrashRestoredText = destination.message;
        this.data.muzeSolidFilesTrashRestoredAction = {
          hidden: canOpen ? null : ''
        };
        this.data.muzeSolidFilesTrashRestoredActionLabel = destination.label;
      }
      else {
        this.runtime.host.notify(
          destination.message,
          canOpen
            ? {
                action: {
                  label: destination.label,
                  run: () => this.actions.operation(() =>
                    this.actions.openRestoredDestination(destination)
                  )
                }
              }
            : {}
        );
      }
    },
    async deleteTrashEntries(records) {
      if (!records.length) {
        this.data.muzeSolidFilesTrashStatus = 'Choose what to delete.';
        return;
      }
      this.actions.clearTrashNotices();
      const accepted = await this.actions.solidConfirm({
        context: 'Trash',
        title: 'delete permanently',
        message: 'Permanently delete ' + (records.length === 1
          ? 'this item' : records.length + ' items') + ' from the trash?',
        detail: 'This cannot be undone.',
        confirmLabel: 'Delete permanently',
        cancelLabel: 'Cancel',
        danger: true
      });
      if (!accepted) {
        return;
      }
      const session = this.runtime.host.requireSession();
      this.actions.setProgress('trash', 'Deleting from the trash…');
      try {
        for (const [index, record] of records.entries()) {
          const entry = this.runtime.trashEntries.find(
            (item) => item.record === record
          );
          if (!entry) {
            continue;
          }
          const name = this.actions.decodeName(entry.item);
          const label = records.length > 1
            ? 'Deleting “' + name + '” (' + (index + 1) + ' of ' +
              records.length + ')…'
            : 'Deleting “' + name + '”…';
          this.actions.setProgress('trash', label);
          await this.api.removeEntry(session, entry, {
            onProgress: ({ done, total }) => {
              this.actions.setProgress('trash', label, { done, total });
            }
          });
        }
        await this.actions.showTrash();
      }
      catch (error) {
        this.actions.showTrashError(error.message);
        await this.actions.showTrash({ keepNotices: true }).catch(() => {});
      }
      finally {
        this.actions.setProgress('trash', '');
      }
    }
  }
};

var styles = "@layer page {\n  .swb-files:has(.muze-solid-ui-embedded:not([hidden])) .swb-picker-title {\n    display: none;\n  }\n  .swb-picker-request {\n    flex: 1;\n    min-block-size: 0;\n    overflow: auto;\n    padding: var(--solid-gap) var(--solid-inset);\n  }\n  .swb-picker-actions {\n    flex: none;\n  }\n  .muze-solid-files-picker-save {\n    padding: var(--solid-gap) var(--solid-inset);\n  }\n}\n";

var sourceFilesPicker = "<div style=\"display:contents\"><section\n  class=\"swb-picker-request\"\n  hidden\n  data-simply-field=\"picker\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <div\n  class=\"files-location muze-solid-files-location\"\n  data-simply-field=\"muzeSolidFilesHeaderLocation\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n  hidden\n>\n  <div class=\"files-pod\">\n    <a\n      class=\"files-pod-name solid-crumb\"\n      data-muze-solid-files-row\n      data-simply-field=\"muzeSolidFilesPodLink\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href aria-current\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#hard-drive\"></use>\n      </svg>\n      <span\n        class=\"muze-solid-files-pod-name\"\n        data-simply-field=\"muzeSolidFilesPodName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </a>\n  </div>\n  <nav\n    class=\"solid-breadcrumbs solid-scrollable-breadcrumbs\"\n    aria-label=\"Folder location\"\n    data-simply-field=\"muzeSolidFilesTrail\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n    hidden\n  >\n    <ol\n      class=\"muze-solid-files-breadcrumbs\"\n      data-simply-list=\"muzeSolidFilesFolders\"\n    >\n      <template>\n        <li>\n          <a\n            class=\"solid-crumb\"\n            data-muze-solid-files-row\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href aria-current\"\n          ><span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></a>\n        </li>\n      </template>\n    </ol>\n  </nav>\n</div>\n\n  <h2\n    class=\"solid-section-title swb-picker-title\"\n    data-simply-field=\"muzeSolidFilesPickerTitle\"\n    data-simply-transform=\"escape_html\"\n  ></h2>\n  <p\n    class=\"solid-caption\"\n    data-simply-field=\"muzeSolidFilesPickerDescription\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <ul class=\"swb-resource-choices solid-list\" data-simply-list=\"pickerEntries\">\n    <template>\n      <li class=\"swb-resource-choice\">\n        <button\n          type=\"button\"\n          class=\"solid-row\"\n          data-simply-command=\"selectResource\"\n          data-simply-value=\":value.url\"\n          data-simply-field=\"pickerChoice\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-row-icon\"\n            aria-hidden=\"true\"\n          >\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"name\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n          <span\n            class=\"solid-row-note\"\n            data-simply-field=\"note\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n        </button>\n      </li>\n    </template>\n  </ul>\n</section>\n</div>";

var sourcePickerActions = "<div\n  class=\"swb-picker-actions\"\n  hidden\n  data-simply-field=\"picker\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <form\n    id=\"muze-solid-files-save\"\n    class=\"muze-solid-files-picker-save\"\n    data-simply-command=\"muzeSolidFilesChooseNewFile\"\n    data-simply-field=\"muzeSolidFilesPickerSave\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <label class=\"solid-field\">\n      <span class=\"solid-label\">File name</span>\n      <input\n        name=\"name\"\n        class=\"solid-control\"\n        required\n        autocomplete=\"off\"\n        data-simply-field=\"muzeSolidFilesPickerName\"\n        data-simply-transform=\"escape_html\"\n      />\n    </label>\n  </form>\n  <nav\n    class=\"solid-command-bar solid-app-bar muze-solid-files-command-bar\"\n    aria-label=\"File selection\"\n  >\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"up\"\n      data-simply-field=\"muzeSolidFilesParent\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"disabled\"\n      disabled\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#arrow-up\"></use></svg\n      >Up\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"muzeSolidFilesNewFolder\"\n      data-simply-field=\"muzeSolidFilesWriteTools\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"disabled\"\n      disabled\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#folder-plus\"></use></svg\n      >New folder\n    </button>\n    <span\n      hidden\n      data-simply-field=\"swb_pickerUpload\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <button\n        type=\"button\"\n        class=\"solid-command\"\n        data-simply-command=\"swb_pickUpload\"\n        aria-label=\"Upload and select file\"\n        data-simply-field=\"muzeSolidFilesWriteTools\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#upload\"></use></svg\n        >Upload\n      </button>\n    </span>\n    <input\n      class=\"swb-picker-file-input\"\n      type=\"file\"\n      hidden\n      aria-label=\"Upload and select file\"\n      data-simply-field=\"swb_pickerFileInput\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"accept\"\n      data-simply-command=\"swb_uploadSelection\"\n    />\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"selectFolder\"\n      data-simply-field=\"muzeSolidFilesPickerFolder\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#check\"></use></svg\n      >Choose folder\n    </button>\n    <span\n      hidden\n      data-simply-field=\"muzeSolidFilesPickerSave\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <button\n        type=\"submit\"\n        form=\"muze-solid-files-save\"\n        class=\"solid-command\"\n        data-simply-field=\"muzeSolidFilesWriteTools\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#check\"></use></svg\n        >Save\n      </button>\n    </span>\n    <button\n      type=\"button\"\n      class=\"solid-command\"\n      data-simply-command=\"cancelSelection\"\n      aria-label=\"Cancel selection\"\n    >\n      <svg\n        class=\"ds-icon ds-icon-feather solid-command-icon\"\n        aria-hidden=\"true\"\n      >\n        <use href=\"../assets/feather-icons.svg#x\"></use></svg\n      >Cancel\n    </button>\n  </nav>\n</div>\n";

const resourcePicker = {
  styles: { 'swb-resource-picker': styles },
  templates: {
    'files-picker': sourceFilesPicker,
    'files-picker-actions': sourcePickerActions
  },
  commands: {
    swb_pickUpload() {
      const request = this.runtime.pending;
      if (
        this.data.muzeSolidFilesWriteTools.disabled !== null ||
        !request ||
        request.selection.mode === 'save' ||
        this.runtime.uploadingSelection
      ) {
        return;
      }
      this.runtime.fileChoice = {
        request,
        folder: this.runtime.current,
        owner: this.runtime.host.selectedWebId
      };
      this.container.querySelector('.swb-picker-file-input').click();
    },
    async swb_uploadSelection(input) {
      const file = input.files[0];
      input.value = '';
      const choice = this.runtime.fileChoice;
      this.runtime.fileChoice = null;
      if (!file || !this.actions.swb_currentUpload(choice)) {
        return;
      }
      const accept = choice.request.selection.accept || [];
      if (accept.length && !this.api.matchesAccept(file, accept)) {
        this.runtime.host.notify(this.api.acceptHint(accept), {
          persistent: true
        });
        return;
      }
      this.runtime.uploadingSelection = true;
      try {
        const session = this.runtime.host.requireSession();
        const url = this.actions.child(file.name);
        this.runtime.host.notify('Uploading ' + file.name + '…');
        await session.perform(() =>
          this.api.uploadFiles(session, [file], () => url)
        );
        if (this.actions.swb_currentUpload(choice)) {
          await this.actions.finishSelection({ result: { '@id': url } });
        }
      }
      catch (error) {
        if (this.actions.swb_currentUpload(choice)) {
          this.runtime.host.notify(error.message, { persistent: true });
        }
      }
      finally {
        this.runtime.uploadingSelection = false;
      }
    },
    muzeSolidFilesChooseNewFile(form) {
      let url;
      try {
        if (this.data.muzeSolidFilesWriteTools.disabled !== null) {
          throw new Error('files: This folder is unavailable for saving.');
        }
        if (this.runtime.pending?.selection?.mode !== 'save') {
          throw new Error('files: A save destination was not requested.');
        }
        url = this.actions.inside(
          this.actions.child(form.elements.name.value.trim())
        );
        if (this.data.entries.some((entry) => entry.url === url)) {
          throw new Error(
            'files: That name already exists. Choose a new filename.'
          );
        }
      }
      catch (error) {
        this.runtime.host.notify(error.message);
        return;
      }
      return this.runtime.host.run(() =>
        this.actions.finishSelection({
          result: { '@id': url }
        })
      );
    },
    selectResource(_element, url) {
      if (this.actions.resourceKind(url) === 'folder') {
        return this.actions.muzeSolidFilesNavigateFolder(url);
      }
      return this.runtime.host.run(() => this.actions.selectFile(url));
    },
    selectFolder() {
      if (!this.runtime.current ||
        this.runtime.pending?.selection?.mode !== 'resource') {
        return;
      }
      this.runtime.host.run(() =>
        this.actions.finishSelection({
          result: { '@id': this.actions.inside(this.runtime.current) }
        })
      );
    },
    cancelSelection() {
      this.runtime.host.run(() =>
        this.actions.finishSelection({
          error: {
            code: 'cancelled',
            message: 'Selection cancelled in Files.'
          }
        })
      );
    }
  },
  actions: {
    swb_currentUpload(choice) {
      return Boolean(
        choice &&
          this.runtime.pending === choice.request &&
          this.runtime.current === choice.folder &&
          this.runtime.host.selectedWebId === choice.owner
      );
    },
    renderPicker() {
      const pending = this.runtime.pending;
      this.data.picker = { hidden: pending ? null : '' };
      this.data.editing = {
        hidden: pending || this.runtime.host?.task ? '' : null
      };
      this.data.swb_shareVisible = {
        hidden:
          !pending && !this.runtime.host?.task && this.runtime.shareSelection
            ? null
            : ''
      };
      this.data.requester = pending
        ? pending.requester.application + ' (' + pending.requester.origin + ')'
        : '';
      const mode = pending?.selection?.mode || 'resource';
      const accept = pending?.selection?.accept || [];
      const imagesOnly =
        accept.length > 0 &&
        accept.every((pattern) => pattern.startsWith('image/'));
      this.data.muzeSolidFilesPickerTitle =
        mode === 'save'
          ? 'Save a new file'
          : mode === 'open'
            ? imagesOnly
              ? 'Choose an image'
              : 'Open a file'
            : 'Select a resource';
      this.data.muzeSolidFilesPickerDescription =
        mode === 'save'
          ? 'Choose a folder and enter a new filename.'
          : mode === 'open'
            ? imagesOnly
              ? 'Choose an image file, or upload one.'
              : 'Choose a file to open.'
            : 'Choose a file, or select the current folder.';
      this.data.muzeSolidFilesPickerSave = {
        hidden: pending && mode === 'save' ? null : ''
      };
      this.data.muzeSolidFilesPickerFolder = {
        hidden: pending && mode === 'resource' ? null : ''
      };
      this.data.swb_pickerUpload = {
        hidden: pending && mode !== 'save' ? null : ''
      };
      this.data.swb_pickerFileInput = {
        accept: accept.length ? accept.join(',') : null
      };
      this.runtime.files.state.options.picker = Boolean(
        pending || this.runtime.host?.task
      );
      this.runtime.files.state.options.pickerMode = mode;
      this.runtime.files.state.options.pickerAccept = accept;
    },
    async muzeSolidFilesOpenPickerFolder() {
      const pending = this.runtime.pending;
      const session = this.runtime.host.session;
      if (!pending || !session || this.runtime.pickerLocated === pending.id) {
        return false;
      }
      const root = this.actions.locationValue();
      if (!root) {
        return false;
      }
      this.runtime.root = root;
      const { folder, defaultFolder } = pending.selection;
      if (!folder && !defaultFolder) {
        return false;
      }
      this.runtime.pickerLocated = pending.id;
      if (folder && folder.startsWith(root)) {
        try {
          if (await this.actions.browse(folder)) {
            return true;
          }
        }
        catch {}
      }
      if (defaultFolder) {
        try {
          const listing = await this.api.listFolder(session, root, root);
          const wanted = defaultFolder.toLowerCase();
          const match = listing.entries.find(
            (entry) =>
              entry.type === 'folder' &&
              entry.name.toLowerCase() === wanted
          );
          if (match && (await this.actions.browse(match.url))) {
            return true;
          }
          if (
            !match &&
            !listing.readOnly &&
            this.runtime.host.connection.permitsPodRequests
          ) {
            const target = new URL(
              encodeURIComponent(defaultFolder) + '/',
              root
            ).href;
            await session.solid.createContainer(target, {
              headers: { 'Content-Type': 'text/turtle' }
            });
            if (await this.actions.browse(target, { fresh: true })) {
              return true;
            }
          }
        }
        catch {}
      }
      if (!this.runtime.current) {
        return Boolean(await this.actions.browse(root));
      }
      return true;
    },
    finishSelection: async function (response) {
      if (!this.runtime.pending || this.runtime.selecting) {
        return;
      }
      const id = this.runtime.pending.id;
      this.runtime.selecting = true;
      try {
        await this.runtime.host.managed.respond(id, response);
        if (response.error?.code === 'cancelled') {
          this.runtime.host.message('');
        }
        else {
          this.runtime.host.message(
            response.error?.message ||
              'Resource URL returned. Return to Launcher if your browser did not switch tabs.'
          );
        }
      }
      finally {
        this.runtime.selecting = false;
        if (this.runtime.pending?.id === id) {
          this.runtime.pending = null;
          this.actions.renderPicker();
        }
      }
    },
    receiveBrowseRequest(event) {
      let error;
      let selection;
      if (
        this.runtime.pending ||
        this.runtime.selecting ||
        this.runtime.sharing
      ) {
        error = {
          code: 'busy',
          message: 'Files is handling another selection.'
        };
      }
      else if (event.capability !== this.api.browseCapability) {
        error = {
          code: 'invalid',
          message: 'Unsupported selection request.'
        };
      }
      else {
        try {
          selection = this.api.browseRequest(event.input);
        }
        catch (failure) {
          error = { code: 'invalid', message: failure.message };
        }
      }
      if (error) {
        this.runtime.host.notify(error.message, { persistent: true });
        this.runtime.host.run(() =>
          this.runtime.host.managed.respond(event.id, { error })
        );
        return;
      }
      this.runtime.pending = { ...event, selection };
      this.runtime.pickerLocated = '';
      this.data.muzeSolidFilesPickerName = { value: selection.suggestedName };
      this.actions.renderPicker();
      if (
        this.runtime.host.session &&
        (selection.folder || selection.defaultFolder)
      ) {
        this.actions.operation(() =>
          this.actions.muzeSolidFilesOpenPickerFolder()
        );
      }
      this.runtime.host.message(
        this.runtime.host.task
          ? ''
          : 'A resource selection is waiting in Files.'
      );
      this.runtime.host.managed.presentationReady();
    },
    cancelBrowseRequest(event) {
      if (this.runtime.pending?.id === event.id) {
        this.runtime.pending = null;
        this.actions.renderPicker();
        this.runtime.host.message(
          event.error && event.error.code !== 'cancelled'
            ? event.error.message
            : ''
        );
      }
    },
    selectFile(url) {
      const selected = jaqt.from(this.data.entries).where({ url }).toArray()[0];
      if (!selected) {
        throw new Error('files: Select a resource from the current folder.');
      }
      if (this.runtime.pending?.selection?.mode === 'save') {
        throw new Error('files: Choose a folder to save a new file.');
      }
      if (
        selected.type === 'folder' &&
        this.runtime.pending?.selection?.mode !== 'resource'
      ) {
        throw new Error('files: Open a folder to select a file inside it.');
      }
      const accept = this.runtime.pending?.selection?.accept || [];
      const raw = this.runtime.files.state.data.find(
        (entry) => entry.url === url
      );
      if (
        selected.type !== 'folder' &&
        accept.length &&
        !this.api.matchesAccept(raw || selected, accept)
      ) {
        throw new Error('files: ' + this.api.acceptHint(accept));
      }
      return this.actions.finishSelection({
        result: { '@id': this.actions.inside(url) }
      });
    }
  }
};

const lifecycle = {
  actions: {
    async initialize() {
      this.actions.initializeFiles();
      // Deletes made while not connected are carried out on reconnecting.
      this.runtime.pendingDeletesEffect = simply.effect(() => {
        if (this.runtime.host.connection.permitsPodRequests) {
          queueMicrotask(() => this.actions.processPendingDeletes()
            .catch((error) => this.runtime.host.message(error)));
        }
      });
      this.runtime.container =
        this.runtime.host.main.querySelector('.swb-file-controls');
      this.runtime.current = '';
      this.runtime.root = '';
      this.runtime.busy = false;
      this.runtime.pending = null;
      this.runtime.selecting = false;
      this.runtime.restoredFolder = '';
      this.runtime.managedOptions = {
        capabilities: [this.api.browseCapability],
        waitForPresentation: true,
        canClose: async () => ({
          allowed: await this.actions.muzeSolidFilesReleaseView()
        }),
        onRequest: (...args) => this.actions.receiveBrowseRequest(...args),
        onCancel: (...args) => this.actions.cancelBrowseRequest(...args)
      };
      this.runtime.host.onConnect = () =>
        this.actions.muzeSolidFilesRestoreLocation({ refresh: true });
      this.runtime.host.onContext = () =>
        this.actions.muzeSolidFilesRestoreLocation();
      this.runtime.appState = new this.api.AppState();
      this.runtime.host.manage({
        ...this.runtime.managedOptions,
        getState: (...args) => this.actions.captureState(...args),
        restoreState: (...args) => this.actions.restoreState(...args)
      });
    },
    cleanup() {
      simply.destroy(this.runtime.listEffect);
      simply.destroy(this.runtime.filesSortEffect);
      simply.destroy(this.runtime.filesWriteEffect);
      simply.destroy(this.runtime.pendingDeletesEffect);
      this.runtime.files.destroy();
    },
    async muzeSolidFilesRestoreLocation({ refresh = false } = {}) {
      if (!this.runtime.host.session) {
        return;
      }
      const route = this.runtime.host.task
        ? { values: { folder: '', file: '' }, migrated: false, url: location.href }
        : this.api.readFragmentRoute(location.href, ['folder', 'file']);
      if (route.migrated && route.url !== location.href) {
        history.replaceState(history.state, '', route.url);
      }
      this.runtime.lastHistoryUrl = location.href;
      if (
        this.runtime.pending &&
        (this.runtime.pending.selection.folder ||
          this.runtime.pending.selection.defaultFolder) &&
        this.runtime.pickerLocated !== this.runtime.pending.id
      ) {
        if (await this.actions.muzeSolidFilesOpenPickerFolder()) {
          return;
        }
      }
      const folder =
        route.values.folder ||
        this.runtime.restoredFolder ||
        this.actions.locationValue();
      if (!folder) {
        return;
      }
      const openFolder = refresh || folder !== this.runtime.current;
      if (openFolder && !(await this.actions.browse(folder))) {
        return;
      }
      const file = route.values.file;
      if (openFolder || (file && file !== this.runtime.detailsResource)) {
        await this.actions.muzeSolidFilesOpenRouteFile();
      }
    },
    captureState() {
      this.runtime.appState.set(
        this.api.apps + 'folder',
        this.runtime.current || this.runtime.restoredFolder,
        'iri'
      );
      const share = this.runtime.shareSelection;
      for (const [field, key] of [
        ['shareResource', 'resource'],
        ['shareRecipient', 'id'],
        ['shareDocument', 'document']
      ]) {
        this.runtime.appState.set(this.api.apps + field, share?.[key], 'iri');
      }
      this.runtime.appState.set(this.api.apps + 'shareLabel', share?.label);
      this.runtime.appState.set(
        this.api.apps + 'shareSelectionMode',
        share?.mode
      );
      return this.runtime.appState.snapshot();
    },
    async restoreState(state) {
      this.runtime.appState.restore(state);
      const shareId = this.runtime.appState.read(
        this.api.apps + 'shareRecipient',
        'iri'
      );
      if (shareId) {
        this.runtime.shareSelection = {
          id: shareId,
          resource: this.runtime.appState.read(
            this.api.apps + 'shareResource',
            'iri'
          ),
          document: this.runtime.appState.read(
            this.api.apps + 'shareDocument',
            'iri'
          ),
          label: this.runtime.appState.read(this.api.apps + 'shareLabel')
        };
        // A saved WebID-only choice remains readable after that action retired.
        if (
          this.runtime.appState.read(this.api.apps + 'shareSelectionMode') ===
          'webid'
        ) {
          this.runtime.shareSelection.mode = 'webid';
          this.runtime.shareSelection.webId = shareId;
        }
        this.actions.swb_renderShare();
        this.runtime.host.notify(
          'Selection restored. Choose again to load current details. Permissions unchanged.'
        );
      }
      this.runtime.restoredFolder = this.runtime.appState.read(
        this.api.apps + 'folder',
        'iri'
      );
      await this.actions.muzeSolidFilesRestoreLocation();
    }
  }
};

var componentSources0 = { "muzeSolidFileDetails": { url: new URL('../../authoring/file-details-muzeSolidFileDetails.entries-pCwTL22Q.js', import.meta.url).href } };

var componentSources1 = { "swbFileSharing": { url: new URL('../../authoring/file-sharing-swbFileSharing.entries-B4xEuryh.js', import.meta.url).href } };

var componentSources2 = { "fileNavigation": { url: new URL('../../authoring/file-navigation-fileNavigation.entries-BMgHN_Pm.js', import.meta.url).href } };

var componentSources3 = { "fileEditing": { url: new URL('../../authoring/file-editing-fileEditing.entries-6xFE1mJf.js', import.meta.url).href } };

var componentSources4 = { "resourcePicker": { url: new URL('../../authoring/resource-picker-resourcePicker.entries-BirE1nGL.js', import.meta.url).href } };

var componentSources5 = { "lifecycle": { url: new URL('../../authoring/lifecycle-lifecycle.entries-r2eYRsEQ.js', import.meta.url).href } };

var sources = { "muzeSolidFileDetails": componentSources0["muzeSolidFileDetails"], "swbFileSharing": componentSources1["swbFileSharing"], "fileNavigation": componentSources2["fileNavigation"], "fileEditing": componentSources3["fileEditing"], "resourcePicker": componentSources4["resourcePicker"], "lifecycle": componentSources5["lifecycle"], "solidDialog": componentSources4$1["solidDialog"] };

const host = shell({
  acceptLaunch: true,
  toastMessages: true,
  templates: { account: accountTemplate }
});
host.preferenceSections = [
  {
    id: 'files-storage',
    label: 'Files · Storage',
    url: new URL('./settings.html', location.href).href,
    workspaceKeys: ['filesRoot']
  }
];
const definition = {
  // The browser's own mode attribute must also be inside the binding scope.
  container: host.main,
  components: {
    solidDialog,
    solidConfirm,
    solidToast,
    muzeSolidFileDetails,
    swbFileSharing,
    fileNavigation,
    fileEditing,
    resourcePicker,
    lifecycle
  },
  data: {
    solidNotice: {
      title: '', text: '', visibility: { hidden: '' },
      action: { hidden: '' }, actionLabel: '',
      progressBar: { hidden: '', value: '0', max: '1' },
      progressDots: { hidden: '' }
    },
    solidConfirm: {
      context: '',
      title: '',
      message: '',
      detail: '',
      detailState: { hidden: '' },
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      accept: { class: 'solid-button solid-button-primary solid-confirm-accept' }
    },
    muzeSolidFilesHeaderLocation: { hidden: '' },
    muzeSolidFilesPodName: '',
    muzeSolidFilesPodLink: {},
    muzeSolidFilesTrail: { hidden: '' },
    muzeSolidFilesFolders: [],
    muzeSolidFilesFolderName: 'Files',
    muzeSolidFilesFolderState: { hidden: '' },
    muzeSolidFilesBlockedFolder: '',
    muzeSolidFilesFolderNotice: '',
    muzeSolidFilesFolderNoticeTitle: '',
    muzeSolidFilesGroups: [],
    muzeSolidFilesParent: { disabled: '' },
    muzeSolidFilesSearchPanel: { hidden: '' },
    muzeSolidFilesSearchButton: { 'aria-expanded': 'false' },
    muzeSolidFilesSearchQuery: '',
    muzeSolidFilesSearchResults: '',
    muzeSolidFilesSortButton: {
      'aria-label': 'Sort folder: Name (A–Z)',
      title: 'Sort folder: Name (A–Z)'
    },
    muzeSolidFilesSortNameAsc: { 'aria-current': 'true' },
    muzeSolidFilesSortNameDesc: { 'aria-current': null },
    muzeSolidFilesSortModifiedDesc: { 'aria-current': null, disabled: '' },
    muzeSolidFilesSortModifiedAsc: { 'aria-current': null, disabled: '' },
    muzeSolidFilesWriteTools: { disabled: '' },
    muzeSolidFilesDeleteTools: { disabled: '' },
    muzeSolidFilesTrashEntries: [],
    muzeSolidFilesTrashStatus: '',
    muzeSolidFilesExisting: { message: '', allState: { hidden: '' } },
    muzeSolidFilesTrashRestored: { hidden: '' },
    muzeSolidFilesTrashRestoredText: '',
    muzeSolidFilesTrashRestoredAction: { hidden: '' },
    muzeSolidFilesTrashRestoredActionLabel: '',
    muzeSolidFilesTrashError: { hidden: '' },
    muzeSolidFilesTrashErrorText: '',
    muzeSolidFilesLocation: { 'data-muze-solid-files-detail': null },
    muzeSolidFilesDetails: { 'data-solid-current': null },
    muzeSolidFilesDetailName: '',
    muzeSolidFilesTitle: {},
    muzeSolidFilesDetailContext: '',
    muzeSolidFilesDetailContextState: { 'aria-hidden': 'true' },
    muzeSolidFilesLoadingText: '',
    muzeSolidFilesOpenLabel: 'Open in app',
    muzeSolidFilesViewerLink: {},
    muzeSolidFilesViewerAlternative: { hidden: '' },
    muzeSolidFilesViewTitle: '',
    muzeSolidFilesViewIcon: {},
    muzeSolidFilesDetailResource: '',
    muzeSolidFilesProvider: '',
    muzeSolidFilesViewStatus: '',
    muzeSolidFilesViewNotice: '',
    muzeSolidFilesRecovery: { hidden: '' },
    muzeSolidFilesRetry: { hidden: '' },
    muzeSolidFilesBlocked: { hidden: '' },
    muzeSolidFilesViewState: {},
    muzeSolidFilesLoading: { hidden: '' },
    muzeSolidFilesStandalone: {},
    muzeSolidFilesDiscard: { hidden: '' },
    muzeSolidFilesFrame: { hidden: '' },
    entries: [],
    muzeSolidFilesEmpty: {},
    muzeSolidFilesEmptyTitle: '',
    muzeSolidFilesEmptyText: '',
    empty: '',
    picker: { hidden: '' },
    editing: { hidden: host.task ? '' : null },
    requester: '',
    muzeSolidFilesPickerTitle: 'Select a resource',
    muzeSolidFilesPickerDescription: '',
    muzeSolidFilesPickerSave: { hidden: '' },
    muzeSolidFilesPickerFolder: { hidden: '' },
    muzeSolidFilesPickerName: { value: '' },
    swb_pickerUpload: { hidden: '' },
    swb_pickerFileInput: { accept: null },
    pickerEntries: [],
    swb_shareVisible: { hidden: '' },
    swb_shareResource: '',
    swb_sharePerson: '',
    swb_shareId: '',
    swb_shareDocument: '',
    swb_shareEmail: '',
    swb_sharePhone: '',
    swb_shareWebId: ''
  },
  api: {
    EmbeddedView,
    WorkspaceBroker,
    viewResourceCapability,
    listFolder,
    acceptHint,
    describeEntry,
    matchesAccept,
    compareEntries,
    sortOrders,
    readDownload,
    uploadFiles,
    AppState,
    apps,
    shell,
    browseCapability,
    browseRequest,
    selectRecipientCapability,
    readRecipient,
    readProfile,
    launchUrl,
    readFragmentRoute,
    writeFragmentRoute,
    httpUrl,
    linkState,
    parentContainer,
    unmarkResourceDeleted,
    daysKept,
    deletePermanently,
    deletionSummary,
    moveToTrash,
    newEntryId,
    prepareTrash,
    removeEntry,
    restoreEntry,
    readableErrorMessage,
    storageRoot,
    trashEntries,
    loadPendingDeletes,
    savePendingDeletes
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
ui.definition.modules = {
  fileData: {
    sourceUrl: fileDataSource,
    origin: 'apps/files/src/data.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-app-data/link-metadata.mjs'
    ]
  },
  trash: {
    sourceUrl: trashSource,
    origin: 'apps/files/src/trash.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-app-data/link-metadata.mjs',
      '@muze-labs/solid-app-data/file-copy.mjs',
      '@muze-labs/solid-app-data/state-rdf.mjs'
    ]
  }
};
simply.installEvents(ui);
await ui.actions.initialize();
ui.actions.muzeSolidFilesInitializeDetails();
ui.definition.instances = {
  account: host.view
};
window.solidFiles = { host, ui };
globalThis.muzeSolidFilesApp = ui;
//# sourceMappingURL=index.js.map
