import {
  SolidAdapter, requireOk, strongETag, valueAt
} from '@muze-labs/solid-app-data';
import {
  descriptionLink,
  loadContainerMetadata
} from '@muze-labs/solid-app-data/link-metadata.mjs';
import { reportedWriteAccess } from '@muze-labs/solid-app-data/wac-allow.mjs';

export async function listFolder(session, root, url) {
  const adapter = new SolidAdapter(root, {
    metroClient: session.client,
    solid: session.solid
  });
  const entries = await adapter.list(url);
  const response = await session.client.head(url);
  let metadata = null;
  let deleteMode = null;
  const permissions = response.ok ? response.headers.get('WAC-Allow') : null;
  if (![403, 405].includes(response.status)) {
    try {
      metadata = await loadContainerMetadata(session.client, url, { response });
      if (metadata) {
        deleteMode = 'tombstone';
      }
      else if (reportedWriteAccess(permissions, 'replace') !== false) {
        deleteMode = 'permanent';
      }
    }
    catch (error) {
      if ((error.status ?? error.cause?.status) !== 403) {
        throw error;
      }
    }
  }
  // The container can allow new members. The Pod checks the new URI on PUT.
  const readOnly = reportedWriteAccess(permissions, 'add-member') === false;
  return { entries, metadata, readOnly, deleteMode };
}

export async function permanentlyDeleteFile(client, parent, url) {
  // Absence must still be confirmed before a destructive request.
  const parentResponse = requireOk(await client.head(parent, {
    cache: 'no-cache', redirect: 'error'
  }));
  if (descriptionLink(parentResponse.headers.get('Link'), parent)) {
    throw new Error('files: Link metadata is now advertised. Reopen the folder.');
  }
  if (reportedWriteAccess(parentResponse.headers.get('WAC-Allow'), 'replace') === false) {
    throw new Error('files: This folder does not allow deletion.');
  }
  const fileResponse = await client.head(url, {
    cache: 'no-cache', redirect: 'error'
  });
  const headers = {};
  if (![403, 405].includes(fileResponse.status)) {
    requireOk(fileResponse);
    const etag = fileResponse.headers.get('ETag');
    if (strongETag(etag)) {
      headers['If-Match'] = etag;
    }
  }
  return requireOk(await client.delete(url, { redirect: 'error', headers }));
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
