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

export function describeEntry(entry, name) {
  const format = valueAt(entry.resource, 'http://purl.org/dc/terms/format');
  const type = format?.id ?? format;
  const { kind, icon } = entry.type === 'folder'
    ? { kind: 'Folder', icon: 'folder' }
    : formats.find(({ media }) => typeof type === 'string' && media.test(type)) ||
      formats.find((format) => format.name.test(name)) ||
      { kind: 'File', icon: 'file' };
  const size = valueAt(entry.resource, 'http://www.w3.org/ns/posix/stat#size');
  const timestamp =
    valueAt(entry.resource, 'http://purl.org/dc/terms/modified') ??
    valueAt(entry.resource, 'http://www.w3.org/ns/posix/stat#mtime');
  const date = typeof timestamp === 'number'
    ? new Date(timestamp * 1000)
    : new Date(timestamp);
  const note = [kind];
  if (size != null && Number.isFinite(Number(size)) && Number(size) >= 0) {
    note.push(formatSize(Number(size)));
  }
  if (Number.isFinite(date.getTime())) {
    note.push(new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium'
    }).format(date));
  }
  return { kind, icon, note: note.join(' · ') };
}

export async function readDownload(session, url) {
  const response = requireOk(await session.client.get(url, {
    headers: { Accept: '*/*' }
  }));
  return response.blob();
}

export async function uploadFiles(session, files, urlFor) {
  let saved = 0;
  try {
    for (const file of files) {
      requireOk(await session.client.put(urlFor(file.name), {
        body: file,
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'If-None-Match': '*'
        }
      }));
      saved++;
    }
  }
  catch (error) {
    throw new Error(
      `files: ${saved} of ${files.length} files uploaded. ${error.message}`);
  }
  return saved;
}
