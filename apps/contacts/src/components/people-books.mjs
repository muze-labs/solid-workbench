export const solidPeopleBooks = {
  actions: {
    solidPeopleFilterKey() {
      return 'solid-people.books:' + JSON.stringify([
        this.runtime.collectionKey, this.runtime.host.workspaceContext?.id || ''
      ]);
    },
    solidPeopleRememberBooks() {
      const state = new this.api.AppState();
      const predicate = this.api.apps + 'visibleBook';
      for (const url of this.runtime.solidPeopleExtraBooks.keys()) {
        state.graph.add(this.api.named(this.api.stateRoot), predicate, this.api.named(url));
      }
      localStorage.setItem(this.actions.solidPeopleFilterKey(), state.snapshot().turtle);
    },
    async solidPeopleRestoreBooks() {
      const key = this.actions.solidPeopleFilterKey();
      const turtle = localStorage.getItem(key);
      const books = this.runtime.solidPeopleExtraBooks;
      if (!turtle) {
        return;
      }
      const state = new this.api.AppState();
      state.restore({ turtle });
      for (const term of state.graph.values(this.api.named(this.api.stateRoot),
        this.api.apps + 'visibleBook')) {
        if (term.id === this.runtime.linkedBook?.url) {
          continue;
        }
        const book = new this.api.LinkedAddressBook(this.runtime.collectionOwner, term.id);
        try {
          await book.open(null);
          await book.loadCachedCards();
        }
        catch (error) {
          this.runtime.host.message(error);
        }
        if (key !== this.actions.solidPeopleFilterKey() ||
            books !== this.runtime.solidPeopleExtraBooks) {
          return;
        }
        books.set(book.url, book);
      }
      this.actions.refreshPeople();
    },
    solidPeopleShowBookFilters() {
      const primary = this.runtime.linkedBook;
      const extra = this.runtime.solidPeopleExtraBooks;
      this.data.solidPeoplePrimaryName = primary?.label || primary?.url || 'Device address book';
      this.data.solidPeopleBookFilters = Array.from(extra.values(), book => ({
        id: book.url, label: book.label || book.url,
        colour: this.actions.solidPeopleBookColour(book)
      }));
      this.data.solidPeopleAvailableBooks = (this.data.swb_registeredBooks || [])
        .filter(book => book.id !== primary?.url && !extra.has(book.id));
    },
    solidPeopleEntries() {
      const sources = [this.runtime.linkedBook, ...this.runtime.solidPeopleExtraBooks.values()];
      const entries = [];
      for (const book of new Set(sources)) {
        const nodes = book ? book.members.values() : this.runtime.store.collection.list();
        for (const item of nodes) {
          const node = book?.cards.get(item.id) || item;
          if (this.api.isPerson(node)) {
            entries.push({ node, index: item, book, label: book?.label || book?.url || 'Device address book',
              document: book ? item.id : this.runtime.contactsResource });
          }
        }
      }
      return entries;
    },
    async solidPeopleReadCards(id) {
      const sources = this.runtime.solidPeopleSources.get(id) || [];
      const entries = [];
      const missing = [];
      const session = this.runtime.host.session;
      const offline = !navigator.onLine || !session || session.disconnected;
      for (const entry of sources) {
        const book = entry.book;
        let node;
        if (!book) {
          node = this.runtime.store.collection.get(entry.node.id);
        }
        else {
          try {
            node = await book.card(entry.node.id, null);
          }
          catch (error) {
            if (error.code !== 'uncached') {
              throw error;
            }
            if (offline) {
              missing.push(entry.label);
            }
            else {
              node = await book.card(entry.node.id, session);
            }
          }
        }
        if (node) {
          entries.push({ ...entry, node });
        }
      }
      if (!entries.length) {
        throw new Error('people: This contact is unavailable offline.');
      }
      return { entries, missing };
    },
    async solidPeopleAlsoShow(dialog, url) {
      const books = this.runtime.solidPeopleExtraBooks;
      const key = this.actions.solidPeopleFilterKey();
      const attempt = ++this.runtime.openBookAttempt;
      const owner = this.runtime.collectionOwner;
      const session = this.runtime.host.session;
      this.data.swb_bookError = '';
      try {
        if (!owner || this.runtime.profile.saving || this.runtime.widget.draft()) {
          throw new Error('people: Choose an account and finish any contact edit first.');
        }
        const book = new this.api.LinkedAddressBook(owner, url);
        await book.open(navigator.onLine && !session?.disconnected ? session : null);
        await book.loadCachedCards();
        if (attempt !== this.runtime.openBookAttempt || session !== this.runtime.host.session ||
            key !== this.actions.solidPeopleFilterKey() || !dialog.open ||
            books !== this.runtime.solidPeopleExtraBooks) {
          return;
        }
        if (book.url !== this.runtime.linkedBook?.url) {
          books.set(book.url, book);
          this.actions.solidPeopleRememberBooks();
          this.actions.swb_showBook(this.runtime.linkedBook);
        }
        await this.actions.solidCloseDialog(dialog);
      }
      catch (error) {
        if (attempt === this.runtime.openBookAttempt && dialog.open) {
          this.data.swb_bookError = error.message;
        }
      }
    }
  },
  commands: {
    async solidPeopleShowBook(button, url) {
      await this.actions.solidPeopleAlsoShow(button.closest('dialog'), url);
      button.checked = this.runtime.solidPeopleExtraBooks.has(url);
    },
    solidPeopleHideBook(button, url) {
      if (this.runtime.profile.saving || this.runtime.widget.draft()) {
        button.checked = true;
        this.data.swb_bookError = 'Finish the contact edit before changing address books.';
        return;
      }
      ++this.runtime.openBookAttempt;
      this.runtime.solidPeopleExtraBooks.delete(url);
      this.actions.solidPeopleRememberBooks();
      this.actions.swb_showBook(this.runtime.linkedBook);
    }
  }
};
