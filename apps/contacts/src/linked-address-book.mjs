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
import { sameGraph, StateGraph } from '@muze-labs/solid-app-data/state-rdf.mjs';
import { applyProfileEdits, readProfile } from '@muze-labs/solid-profile';

const vcard = prefixes.vcard;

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
      return document.graph;
    }
    const text = await source.load();
    if (!text) {
      throw new Error(
        'contacts: This address-book document is unavailable offline.'
      );
    }
    return oldm.context({ prefixes }).parse(text, url, 'text/turtle');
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
      const person = graph.get(id);
      if (!person || !Object.keys(person).length) {
        throw new Error('contacts: The selected card is unavailable.');
      }
      this.openedSources.set(id, draft || (await this.cache(url).load()));
      this.cards.set(id, person);
      return person;
    });
  }

  lockName(url) {
    return ['solid-contacts', this.owner, this.url, url].join('\n');
  }

  async saveCard(id, edits, session) {
    if (session && session.webId !== this.owner) {
      throw new Error('contacts: The address-book account changed.');
    }
    const url = documentUrl(id);
    return navigator.locks.request(this.lockName(url), async () => {
      const original = await this.cache(url).load();
      const drafts = this.cache('draft:' + url);
      const working = (await drafts.load()) || original;
      if (!original || this.openedSources.get(id) !== working) {
        throw new Error(
          'contacts: Reopen the card to review a newer local edit.'
        );
      }
      const graph = oldm
        .context({ prefixes })
        .parse(working, url, 'text/turtle');
      const person = graph.get(id);
      const current = readProfile(person);
      if (
        (edits.name !== undefined && edits.name !== current.name) ||
        (edits.webId !== undefined && edits.webId !== current.webId)
      ) {
        throw new Error(
          'contacts: Name and WebID changes require updating the book indexes or groups.'
        );
      }
      if (!sameGraph(working, await graph.write(), url)) {
        throw new Error(
          'contacts: This card contains RDF the editor cannot preserve.'
        );
      }
      if (
        Object.entries(edits).some(([key, value]) => current[key] !== value)
      ) {
        applyProfileEdits(person, edits);
        const updated = await graph.write();
        await drafts.save(updated);
        this.openedSources.set(id, updated);
        this.cards.set(id, person);
      }
      const saved = await drafts.load();
      if (!saved || !session) {
        return !saved;
      }
      await session.perform(async () => {
        const remote = await loadDocument(session.client, url);
        if (!sameGraph(remote.source, saved, url)) {
          if (!sameGraph(remote.source, original, url)) {
            throw new Error(
              'contacts: This card changed on the Pod. Your device edit is retained.'
            );
          }
          await saveDocument(session.client, {
            ...remote,
            graph: new StateGraph(saved, url)
          });
        }
      });
      await this.cache(url).save(saved);
      await drafts.save('');
      return true;
    });
  }
}
