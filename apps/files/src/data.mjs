import { SolidAdapter, requireOk, valueAt } from '@muze-labs/solid-app-data';
import {
  loadContainerMetadata
} from '@muze-labs/solid-app-data/link-metadata.mjs';
import { reportedWriteAccess } from '@muze-labs/solid-app-data/wac-allow.mjs';

// A folder view shows what is on the Pod now. 'no-cache' makes the browser
// check with the Pod instead of reusing an older copy, which can happen for
// a public folder and would hide a folder or file the user just added. When
// nothing changed, the Pod answers 304 without sending the listing again.
// After a write or delete, 'reload' bypasses conditional cache reuse so a
// coarse-grained container ETag (such as 1-second mtime) cannot serve a
// stale 304 listing.
const current = { cache: 'no-cache' };
const reloaded = { cache: 'reload' };

export async function listFolder(session, root, url, { fresh = false } = {}) {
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

export const sortOrders = {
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
export function entryModifiedTime(resource) {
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

export function compareEntries(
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

export function entryMediaType(entry) {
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

export function matchesAccept(entry, accept) {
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

export function acceptHint(accept) {
  if (
    accept?.length &&
    accept.every((pattern) => String(pattern).toLowerCase().startsWith('image/'))
  ) {
    return 'Choose an image file.';
  }
  return 'This file format is not accepted.';
}

export function describeEntry(entry, name) {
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

export async function readDownload(session, url) {
  const response = requireOk(await session.client.get(url, {
    headers: { Accept: '*/*' }
  }));
  return response.blob();
}

// "photo.jpg" becomes "photo (2).jpg"; a name without an extension, or one
// starting with a dot such as ".env", gets the number at the end.
export function numberedName(name, number) {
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
export async function uploadFiles(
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
