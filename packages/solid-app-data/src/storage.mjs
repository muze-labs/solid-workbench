// Finding the storage (Pod) a resource belongs to.
// Solid Protocol 0.11 §4.1: a storage is the root container of everything in
// it, and its root advertises Link rel="type" pim:Storage. Storages on one
// server use non-overlapping URI space, so an address inside a storage's root
// belongs to that storage.

const storageType = 'http://www.w3.org/ns/pim/space#Storage';

// Link header targets with a given relation, e.g. rel="type" or rel="acl".
export function linkTargets(header, relation, base) {
  const targets = [];
  for (const match of (header || '').matchAll(/<([^>]+)>\s*((?:;[^,]*)?)/g)) {
    const rel = match[2].match(/;\s*rel\s*=\s*(?:"([^"]*)"|([^;\s]+))/i);
    const relations = (rel?.[1] || rel?.[2] || '').toLowerCase().split(/\s+/);
    if (relations.includes(relation)) {
      targets.push(new URL(match[1], base).href);
    }
  }
  return targets;
}

// The folder an address is in, or the folder itself: "https://pod/a/b.txt"
// and "https://pod/a/" both give "https://pod/a/".
export function folderOf(url) {
  const folder = new URL(url);
  folder.hash = '';
  folder.search = '';
  if (!folder.pathname.endsWith('/')) {
    folder.pathname = folder.pathname.replace(/[^/]*$/, '');
  }
  return folder.href;
}

// Which of the given storage roots holds this address, or undefined.
export function storageHolding(roots, url) {
  const address = new URL(url).href;
  return [...roots].find((root) => address.startsWith(root));
}

// The storage root a resource belongs to. The user's own storages are known
// from their profile (pim:storage); elsewhere this walks up the folders
// until one says it is a storage, as §4.1 describes for clients.
export async function storageRoot({ storage = [], client }, url) {
  const own = storageHolding(storage, url);
  if (own) {
    return own;
  }
  let folder = folderOf(url);
  while (true) {
    const response = await client.head(folder);
    const types = linkTargets(response.headers.get('Link'), 'type', folder);
    if (types.includes(storageType)) {
      return folder;
    }
    if (new URL(folder).pathname === '/') {
      throw new Error(
        'solid-app-data: The storage this item belongs to was not found.'
      );
    }
    folder = new URL('../', folder).href;
  }
}
