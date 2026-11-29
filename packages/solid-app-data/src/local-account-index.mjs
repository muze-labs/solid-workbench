import { local } from '@muze-labs/solid-workspace';
import { httpUrl } from './url.mjs';
import { StateGraph, apps, named, literal } from './state-rdf.mjs';

const base = 'urn:muze:local-accounts:';
const root = named(base + 'root');
const pendingOwner = apps + 'promotionOwner';
const peopleScope = 'solid-people.books:[';
const peopleResource = 'solid-apps.contacts-resource:';

// These are the existing local source keys. Preferences use an empty owner
// followed by a newline; collections add a resource or workspace identifier.
const stores = [
  { name: 'solid-apps-managed-workspaces-native', anonymous: 'anonymous' },
  { name: 'solid-apps-preference-drafts', anonymous: 'anonymous' },
  { name: 'solid-apps-preferences-native', anonymous: '\n', prefix: '\n' },
  { name: 'solid-apps', anonymous: 'anonymous:', prefix: ':' }
];

let pending = Promise.resolve();
function lock(operation) {
  if (globalThis.navigator?.locks) {
    return navigator.locks.request('solid-apps-account-index', operation);
  }
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

// The local source API opens a single key. Promotion needs to discover all
// resource keys and rename each database's records in one transaction.
function collectionRecords(factory, name, mode, visit) {
  return new Promise((resolve, reject) => {
    const open = factory.open(name);
    let missing = false;
    let abandoned = false;
    open.onupgradeneeded = () => {
      missing = true;
      open.transaction.abort();
    };
    open.onerror = () => missing ? resolve(false) : reject(open.error);
    open.onblocked = () => {
      abandoned = true;
      reject(new Error('local-account-index: Device storage is busy.'));
    };
    open.onsuccess = () => {
      const database = open.result;
      if (abandoned || !database.objectStoreNames.contains('resources')) {
        database.close();
        resolve(false);
        return;
      }
      let found = false;
      let failure;
      const transaction = database.transaction('resources', mode);
      transaction.oncomplete = () => {
        database.close();
        resolve(found);
      };
      transaction.onabort = () => {
        database.close();
        reject(failure || transaction.error);
      };
      const store = transaction.objectStore('resources');
      const records = store.getAll();
      records.onsuccess = () => {
        try {
          found = visit(records.result, store);
        }
        catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    };
  });
}

function collectionKey(key, owner, contactsUrl) {
  if (key === 'anonymous:contacts' && contactsUrl) {
    return owner + ':' + contactsUrl;
  }
  return owner + key.slice('anonymous'.length);
}

function storageKeys(storage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index));
}

function promotePeopleDrafts(storage, owner, contactsUrl) {
  const anonymous = peopleScope + '"anonymous:';
  for (const key of storageKeys(storage)) {
    let target;
    if (key.startsWith(anonymous)) {
      // People uses a JSON pair as its local key. The first item is the
      // collection key, followed by workspace and any draft identifier.
      const start = peopleScope.length;
      const end = key.indexOf('",', anonymous.length) + 1;
      if (!end) {
        continue;
      }
      const collection = JSON.parse(key.slice(start, end));
      target = peopleScope +
        JSON.stringify(collectionKey(collection, owner, contactsUrl)) +
        key.slice(end);
    }
    else if (key.startsWith(peopleResource + 'anonymous:')) {
      target = peopleResource + owner + key.slice(
        (peopleResource + 'anonymous').length
      );
    }
    if (!target) {
      continue;
    }
    let value = storage.getItem(key);
    if (value === 'contacts' && key.startsWith(peopleResource) && contactsUrl) {
      value = contactsUrl;
    }
    const existing = storage.getItem(target);
    if (existing !== null && existing !== value) {
      throw new Error('local-account-index: A local People draft changed during sign-in.');
    }
    storage.setItem(target, value);
    storage.removeItem(key);
  }
}

function deviceData(factory) {
  return {
    async exists(owner) {
      const ownerScope = peopleScope + JSON.stringify(owner + ':').slice(0, -1);
      if (storageKeys(localStorage).some((key) => key.startsWith(ownerScope))) {
        return true;
      }
      for (const { name, prefix } of stores) {
        const found = await collectionRecords(factory, name, 'readonly',
          (rows) => rows.some(({ key, turtle }) => turtle && (prefix
            ? String(key).startsWith(owner + prefix)
            : key === owner)));
        if (found) {
          return true;
        }
      }
      return false;
    },
    async promote(owner, { preferencesUrl, contactsUrl }) {
      for (const { name, anonymous, prefix } of stores) {
        await collectionRecords(factory, name, 'readwrite', (rows, store) => {
          const byKey = new Map(rows.map((record) => [record.key, record]));
          for (const record of rows) {
            const { key, turtle } = record;
            const matches = prefix
              ? String(key).startsWith(anonymous) : key === anonymous;
            if (!matches || !turtle) {
              continue;
            }
            let destination = prefix ? owner + prefix +
              key.slice(anonymous.length) : owner;
            if (name === 'solid-apps-preferences-native' &&
                key === anonymous && preferencesUrl) {
              destination += preferencesUrl;
            }
            if (name === 'solid-apps') {
              destination = collectionKey(key, owner, contactsUrl);
            }
            const existing = byKey.get(destination);
            if (existing?.turtle && existing.turtle !== turtle) {
              throw new Error(
                'local-account-index: Local data changed during sign-in. ' +
                'Your device data is retained.'
              );
            }
            if (!existing?.turtle) {
              const moved = { ...record, key: destination };
              store.put(moved);
              byKey.set(destination, moved);
            }
            store.delete(key);
          }
        });
      }
      promotePeopleDrafts(localStorage, owner, contactsUrl);
    }
  };
}

export class LocalAccountIndex {
  constructor({
    indexedDB = globalThis.indexedDB,
    source = local.indexedDB('solid-apps-account-index', {
      indexedDB, key: 'root'
    }),
    data = deviceData(indexedDB)
  } = {}) {
    this.source = source;
    this.data = data;
  }

  async read() {
    return new StateGraph(await this.source.load(), base);
  }

  entries(graph) {
    return graph.values(root, apps + 'accountEntry')
      .filter((node) => node.termType === 'NamedNode')
      .map((node) => ({
        node,
        webId: graph.one(node, apps + 'webId', 'iri')?.id || '',
        localNamespace: graph.one(node, apps + 'localNamespace', 'string')?.value,
        label: graph.one(node, apps + 'accountLabel', 'string')?.value || '',
        backgroundColor: graph.one(node, apps + 'accountBackground', 'string')?.value || '',
        highlightColor: graph.one(node, apps + 'accountHighlight', 'string')?.value || '',
        lastUsed: graph.one(node, apps + 'lastUsed', 'string')?.value || ''
      }));
  }

  async listAccounts() {
    return this.entries(await this.read()).filter((entry) => entry.webId)
      .sort((a, b) => b.lastUsed.localeCompare(a.lastUsed))
      .map(({ webId, label, backgroundColor, highlightColor }) => ({
        webId, label,
        ...(backgroundColor || highlightColor ? { backgroundColor, highlightColor } : {})
      }));
  }

  addEntry(graph) {
    const node = named(base + crypto.randomUUID());
    graph.add(root, apps + 'accountEntry', node);
    graph.set(node, apps + 'localNamespace', literal('anonymous'));
    return node;
  }

  ensurePlaceholder() {
    return lock(async () => {
      const graph = await this.read();
      const active = graph.one(root, apps + 'activeAccount', 'iri');
      const placeholder = this.entries(graph).find((entry) => !entry.webId);
      if (placeholder && active?.id === placeholder.node.id) {
        return;
      }
      const node = placeholder?.node || this.addEntry(graph);
      graph.set(root, apps + 'activeAccount', node);
      await this.source.save(graph.write());
    });
  }

  setAccount(graph, node, webId, label) {
    graph.set(node, apps + 'webId', named(webId));
    graph.set(node, apps + 'localNamespace', literal(webId));
    graph.set(node, apps + 'lastUsed', literal(new Date().toISOString()));
    if (label) {
      graph.set(node, apps + 'accountLabel', literal(label));
    }
  }

  async finishPromotion(graph) {
    const target = graph.one(root, pendingOwner, 'iri')?.id;
    if (!target) {
      return;
    }
    const placeholder = this.entries(graph).find((entry) => !entry.webId);
    const preferencesUrl = graph.one(root, apps + 'promotionPreferences', 'iri')?.id;
    const contactsUrl = graph.one(root, apps + 'promotionContacts', 'iri')?.id;
    // Each database commits independently. The root reserves the first WebID
    // until all moves finish, so retry cannot give a partial migration to a
    // different account.
    await this.data.promote(target, { preferencesUrl, contactsUrl });
    this.setAccount(graph, placeholder.node, target, '');
    graph.set(root, pendingOwner, undefined);
    graph.set(root, apps + 'promotionPreferences', undefined);
    graph.set(root, apps + 'promotionContacts', undefined);
    await this.source.save(graph.write());
  }

  bindAccount(rawWebId, {
    label = '', preferencesUrl = '', contactsUrl = '', promote = true
  } = {}) {
    const webId = httpUrl(rawWebId);
    return lock(async () => {
      const graph = await this.read();
      if (promote || graph.one(root, pendingOwner, 'iri')?.id === webId) {
        await this.finishPromotion(graph);
      }
      const entries = this.entries(graph);
      let account = entries.find((entry) => entry.webId === webId)?.node;
      let promoted = false;
      if (!account && promote && !await this.data.exists(webId)) {
        const placeholder = entries.find((entry) => !entry.webId);
        account = placeholder?.node || this.addEntry(graph);
        graph.set(root, pendingOwner, named(webId));
        if (preferencesUrl) {
          graph.set(root, apps + 'promotionPreferences', named(preferencesUrl));
        }
        if (contactsUrl) {
          graph.set(root, apps + 'promotionContacts', named(contactsUrl));
        }
        await this.source.save(graph.write());
        await this.finishPromotion(graph);
        promoted = true;
      }
      account ||= this.addEntry(graph);
      this.setAccount(graph, account, webId, label);
      graph.set(root, apps + 'activeAccount', account);
      await this.source.save(graph.write());
      return { promoted };
    });
  }

  updateLabel(rawWebId, label, { backgroundColor = '', highlightColor = '' } = {}) {
    const webId = httpUrl(rawWebId);
    return lock(async () => {
      const graph = await this.read();
      const entry = this.entries(graph).find((item) => item.webId === webId);
      if (entry && (entry.label !== label ||
          entry.backgroundColor !== backgroundColor ||
          entry.highlightColor !== highlightColor)) {
        graph.set(entry.node, apps + 'accountLabel', label ? literal(label) : undefined);
        graph.set(entry.node, apps + 'accountBackground',
          backgroundColor ? literal(backgroundColor) : undefined);
        graph.set(entry.node, apps + 'accountHighlight',
          highlightColor ? literal(highlightColor) : undefined);
        await this.source.save(graph.write());
      }
    });
  }
}
