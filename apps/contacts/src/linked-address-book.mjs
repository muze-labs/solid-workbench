import { registeredResourceLabel }
  from '@muze-labs/solid-app-data/registered-resources.mjs';
import { local } from '@muze-labs/solid-workspace';
import {
  documentUrl,
  httpUrl,
  loadDocument,
  saveDocument,
  many,
  valueAt,
  prefixes
} from '@muze-labs/solid-app-data';
import { changeIdentities } from './address-book-changes.mjs';
import { apps, literal, named, sameGraph, StateGraph, xsd } from '@muze-labs/solid-app-data/state-rdf.mjs';
import { applyProfileEdits, fields, readProfile } from '@muze-labs/solid-profile';

const vcard = prefixes.vcard;

// WAC §6.1. A missing user group or malformed header gives no answer.
export function reportedWriteAccess(header) {
  if (!header) {
    return null;
  }
  let user = null;
  for (const part of header.split(',').map(value => value.trim()).filter(Boolean)) {
    const match = /^([a-z]+)\s*=\s*"([a-z\t -]*)"$/i.exec(part);
    if (!match) {
      return null;
    }
    if (match[1].toLowerCase() === 'user') {
      const modes = match[2].trim().toLowerCase().split(/\s+/);
      user = Boolean(user || modes.includes('write'));
    }
  }
  return user;
}

// A Settings URL can point at a SolidOS book or its people index. Detect it
// before the single-document collection synchronizer takes ownership.
export async function configuredAddressBook(session, url) {
  const doc = await session.perform(() =>
    loadDocument(session.client, url, { allowMissing: true })
  );
  const books = new Set();
  for (const subject of doc.graph.data) {
    if (many(subject.a).includes(vcard + 'AddressBook')) {
      books.add(subject.id);
    }
    for (const book of many(valueAt(subject, vcard + 'inAddressBook'))) {
      books.add(book.id);
    }
  }
  if (books.size > 1 && !books.has(url)) {
    throw new Error(
      'contacts: This document lists several address books. Use Collections to choose one.'
    );
  }
  return books.has(url) ? url : [...books][0];
}

// Membership belongs to the book index. Identity details belong to the
// individual card. Keep the original Turtle for each document in its own cache.
export class LinkedAddressBook {
  constructor(owner, url, cache = local.indexedDB) {
    this.owner = owner;
    this.url = httpUrl(url);
    this.cache = (url) =>
      cache('solid-contacts-address-books', {
        key: [owner, this.url, url].join('\n')
      });
    this.members = new Map();
    this.cards = new Map();
    this.openedSources = new Map();
    this.pendingCards = new Map();
    this.access = new Map();
  }

  async read(url, session) {
    const source = this.cache(url);
    if (session) {
      if (session.webId !== this.owner) {
        throw new Error(
          'contacts: Connect with the account that opened this book.'
        );
      }
      let document;
      try {
        document = await session.perform(() =>
          loadDocument(session.client, url)
        );
      }
      catch (error) {
        if (!(error instanceof TypeError) || !(await source.load())) {
          throw error;
        }
        return this.read(url, null);
      }
      new StateGraph(document.source, url).assertWritable();
      await source.save(document.source);
      await this.rememberAccess(url, document.wacAllow);
      return document.graph;
    }
    const text = await source.load();
    if (!text) {
      const error = new Error('contacts: This address-book document is unavailable offline.');
      error.code = 'uncached';
      throw error;
    }
    return oldm.context({ prefixes }).parse(text, url, 'text/turtle');
  }

  async rememberAccess(url, header) {
    const writable = reportedWriteAccess(header);
    const graph = new StateGraph('', url);
    if (writable !== null) {
      graph.add(named(url), apps + 'canReplaceCard', literal(writable, xsd + 'boolean'));
    }
    await this.cache('access:' + url).save(writable === null ? '' : graph.write());
    this.access.set(url, writable);
  }

  canEdit(id) {
    return this.access.get(documentUrl(id)) !== false;
  }

  async checkAccess(id, session) {
    if (session?.webId !== this.owner || !this.members.has(id)) {
      throw new Error('contacts: Reconnect to this book to check access.');
    }
    const url = documentUrl(id);
    const response = await session.perform(() => session.client.head(url));
    if (!response.ok) {
      throw new Error('contacts: Could not check access to this card.');
    }
    await this.rememberAccess(url, response.headers.get('WAC-Allow'));
  }

  async open(session) {
    const url = documentUrl(this.url);
    const root = await this.read(url, session);
    const books = [...root.data].filter(
      (node) =>
        many(node.a).includes(vcard + 'AddressBook') &&
        (!new URL(this.url).hash || node.id === this.url)
    );
    if (books.length !== 1) {
      throw new Error('contacts: Choose the URL of one SolidOS address book.');
    }
    const book = books[0];
    this.id = book.id;
    this.label = registeredResourceLabel(book, this.url);
    const indexes = many(valueAt(book, vcard + 'nameEmailIndex'));
    const members = new Map();
    for (const linked of indexes.length ? indexes : [book]) {
      const indexUrl = documentUrl(linked.id);
      const index =
        indexUrl === url ? root : await this.read(indexUrl, session);
      for (const person of index.data) {
        if (
          many(valueAt(person, vcard + 'inAddressBook')).some(
            (entry) => entry.id === book.id
          )
        ) {
          members.set(person.id, person);
        }
      }
    }
    this.members = members;
    this.cards.clear();
    this.openedSources.clear();
    return this;
  }

  async loadCachedCards() {
    // The index can lack the WebID which connects two books. Consult only
    // device copies while building the list, including pending native edits.
    const ids = [...this.members.keys()];
    const readCached = async (id) => {
      try {
        await this.card(id, null);
      }
      catch (error) {
        if (error.code !== 'uncached') {
          throw error;
        }
      }
    };
    // Bound concurrent IndexedDB work on a phone when opening a large book.
    for (let start = 0; start < ids.length; start += 8) {
      await Promise.all(ids.slice(start, start + 8).map(readCached));
    }
  }

  async card(id, session) {
    if (session && session.webId !== this.owner) {
      throw new Error('contacts: The address-book account changed.');
    }
    if (!this.members.has(id)) {
      throw new Error('contacts: Choose a member of the open address book.');
    }
    const url = documentUrl(id);
    return navigator.locks.request(this.lockName(url), async () => {
      const draft = await this.cache('draft:' + url).load();
      const graph = draft
        ? oldm.context({ prefixes }).parse(draft, url, 'text/turtle')
        : await this.read(url, session);
      if (!this.access.has(url)) {
        const access = new StateGraph(await this.cache('access:' + url).load() || '', url);
        const allowed = access.one(named(url), apps + 'canReplaceCard', 'boolean');
        this.access.set(url, allowed ? allowed.value === 'true' : null);
      }
      const person = graph.get(id);
      if (!person || !Object.keys(person).length) {
        throw new Error('contacts: The selected card is unavailable.');
      }
      const baseline = await this.cache(url).load();
      this.rememberPending(id, url, baseline, draft);
      this.openedSources.set(id, draft || baseline);
      this.cards.set(id, person);
      return person;
    });
  }

  lockName(url) {
    return ['solid-contacts', this.owner, this.url, url].join('\n');
  }

  rememberPending(id, url, baseline, draft) {
    if (!draft) {
      this.pendingCards.delete(id);
      return;
    }
    const profile = (source) => readProfile(
      oldm.context({ prefixes }).parse(source, url, 'text/turtle').get(id)
    );
    const before = profile(baseline);
    const after = profile(draft);
    const indexed = before.name !== after.name || before.webId !== after.webId;
    this.pendingCards.set(id, {
      draft, indexed,
      webIds: after.webId.split('\n').filter(value =>
        value && !before.webId.split('\n').includes(value))
    });
  }

  async stageCard(id, edits, extra = []) {
    if (!this.canEdit(id)) {
      throw new Error('contacts: This source reported read-only access. Check access to edit it.');
    }
    if (!this.members.has(id)) {
      throw new Error('contacts: Choose a member of the open address book.');
    }
    const url = documentUrl(id);
    await navigator.locks.request(this.lockName(url), async () => {
      const baseline = await this.cache(url).load();
      const drafts = this.cache('draft:' + url);
      const previous = await drafts.load();
      const working = previous || baseline;
      if (!baseline || this.openedSources.get(id) !== working) {
        throw new Error('contacts: Reopen the card to review a newer local edit.');
      }
      const context = oldm.context({ prefixes });
      const graph = context.parse(working, url, 'text/turtle');
      const person = graph.get(id);
      const definitions = [...fields, ...extra];
      const profile = readProfile(person, definitions);
      if (!sameGraph(working, await graph.write(), url)) {
        throw new Error('contacts: This card contains RDF the editor cannot preserve.');
      }
      const { webId, ...regular } = edits;
      if (!Object.entries(edits).some(([key, value]) => profile[key] !== value)) {
        return;
      }
      applyProfileEdits(person, regular, definitions);
      let updated = await graph.write();
      if (webId !== undefined && webId !== profile.webId) {
        const ids = [...new Set(webId.split('\n').map(value => value.trim()).filter(Boolean))];
        ids.forEach(value => httpUrl(value));
        const changed = new StateGraph(updated, url);
        changeIdentities(changed, named(id), ids);
        updated = changed.write();
      }
      const draft = sameGraph(updated, baseline, url) ? '' : updated;
      await drafts.save(draft);
      this.rememberPending(id, url, baseline, draft);
      this.openedSources.set(id, draft || baseline);
      this.cards.set(id, context.parse(draft || baseline, url, 'text/turtle').get(id));
    });
  }

  async syncCard(id, session) {
    if (!session || session.webId !== this.owner) {
      throw new Error('contacts: Reconnect the address-book account before saving.');
    }
    const url = documentUrl(id);
    const lock = this.lockName(url);
    // Network I/O uses a separate lock so typing and newer local saves can proceed.
    return navigator.locks.request(lock + '\nsync', async () => {
      const drafts = this.cache('draft:' + url);
      const baselineCache = this.cache(url);
      const [saved, baseline] = await navigator.locks.request(lock, () =>
        Promise.all([drafts.load(), baselineCache.load()]));
      if (!saved) {
        return true;
      }
      this.rememberPending(id, url, baseline, saved);
      if (this.pendingCards.get(id).indexed) {
        return false;
      }
      await session.perform(async () => {
        const remote = await loadDocument(session.client, url);
        if (!sameGraph(remote.source, saved, url)) {
          if (!sameGraph(remote.source, baseline, url)) {
            throw new Error('contacts: This card changed on the Pod. Your device edit is retained.');
          }
          await saveDocument(session.client, { ...remote, graph: new StateGraph(saved, url) });
        }
      });
      return navigator.locks.request(lock, async () => {
        let latest = await drafts.load();
        // A user may have reverted to the old baseline during the request.
        if (!latest) {
          latest = baseline;
        }
        await baselineCache.save(saved);
        const pending = latest === saved ? '' : latest;
        await drafts.save(pending);
        this.rememberPending(id, url, saved, pending);
        return !pending;
      });
    });
  }

  async saveCard(id, edits, session) {
    if (session && session.webId !== this.owner) {
      throw new Error('contacts: The address-book account changed.');
    }
    await this.stageCard(id, edits);
    if (session) {
      return this.syncCard(id, session);
    }
    return !this.pendingCards.has(id);
  }
}
