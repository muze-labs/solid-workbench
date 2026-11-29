export const solidPeopleBooks = {
  actions: {
    solidPeopleAllBooks() {
      return [
        ...new Set([
          this.runtime.linkedBook || null,
          ...this.runtime.solidPeopleExtraBooks.values()
        ])
      ];
    },
    solidPeopleDefaultWriteBook() {
      const selected = localStorage.getItem(
        this.actions.solidPeopleFilterKey() + ':write'
      );
      const writable = this.actions
        .solidPeopleAllBooks()
        .filter((book) => book?.canEdit(book.id) !== false);
      const index = writable.findIndex(
        (book) => (book?.url || '') === selected
      );
      return index < 0 ? writable[0] : writable[index];
    },
    solidPeopleWriteBookChoices() {
      const selected = this.actions.solidPeopleDefaultWriteBook();
      this.data.solidPeopleWriteBooks = {
        selected: selected?.url || '',
        options: this.actions
          .solidPeopleAllBooks()
          .filter((book) => book?.canEdit(book.id) !== false)
          .map((book) => ({
            text: book?.label || book?.url || 'Device address book',
            value: book?.url || ''
          }))
      };
    },
    solidPeopleFilterKey() {
      return (
        'solid-people.books:' +
        JSON.stringify([
          this.runtime.collectionKey,
          this.runtime.host.workspaceContext?.id || ''
        ])
      );
    },
    solidPeopleRememberBooks() {
      const state = new this.api.AppState();
      const predicate = this.api.apps + 'visibleBook';
      for (const url of this.runtime.solidPeopleExtraBooks.keys()) {
        if (this.runtime.solidPeopleTemporaryBooks?.has(url)) {
          continue;
        }
        state.graph.add(
          this.api.named(this.api.stateRoot),
          predicate,
          this.api.named(url)
        );
      }
      for (const url of this.runtime.solidPeopleHiddenBooks || []) {
        state.graph.add(
          this.api.named(this.api.stateRoot),
          this.api.apps + 'hiddenBook',
          this.api.named(url || 'urn:solid-people:device')
        );
      }
      localStorage.setItem(
        this.actions.solidPeopleFilterKey(),
        state.snapshot().turtle
      );
    },
    async solidPeopleRestoreBooks() {
      const key = this.actions.solidPeopleFilterKey();
      const turtle = localStorage.getItem(key);
      const books = this.runtime.solidPeopleExtraBooks;
      this.runtime.solidPeopleHiddenBooks = new Set();
      if (!turtle) {
        return;
      }
      const state = new this.api.AppState();
      state.restore({ turtle });
      this.runtime.solidPeopleHiddenBooks = new Set(
        state.graph
          .values(
            this.api.named(this.api.stateRoot),
            this.api.apps + 'hiddenBook'
          )
          .map((term) => (term.id === 'urn:solid-people:device' ? '' : term.id))
      );
      for (const term of state.graph.values(
        this.api.named(this.api.stateRoot),
        this.api.apps + 'visibleBook'
      )) {
        if (term.id === this.runtime.linkedBook?.url) {
          continue;
        }
        const book = new this.api.LinkedAddressBook(
          this.runtime.collectionOwner,
          term.id
        );
        try {
          await book.open(null);
          await book.loadCachedCards();
        }
        catch (error) {
          this.runtime.host.message(error);
        }
        if (
          key !== this.actions.solidPeopleFilterKey() ||
          books !== this.runtime.solidPeopleExtraBooks
        ) {
          return;
        }
        books.set(book.url, book);
      }
      this.actions.refreshPeople();
    },
    solidPeopleShowBookFilters() {
      const primary = this.runtime.linkedBook;
      const extra = this.runtime.solidPeopleExtraBooks;
      this.data.solidPeoplePrimaryName =
        primary?.label || primary?.url || 'Device address book';
      this.data.solidPeopleBookFilters = this.actions
        .solidPeopleAllBooks()
        .map((book) => ({
          id: book?.url || '',
          label:
            (book?.label || book?.url || 'Device address book') +
            (this.runtime.solidPeopleTemporaryBooks?.has(book?.url)
              ? ' · temporary'
              : ''),
          check: {
            checked: this.runtime.solidPeopleHiddenBooks?.has(book?.url || '')
              ? null
              : ''
          },
          colour: this.actions.solidPeopleBookColour(book)
        }));
      this.data.solidPeopleAvailableBooks = (
        this.data.swb_registeredBooks || []
      ).filter((book) => book.id !== primary?.url && !extra.has(book.id));
    },
    solidPeopleEntries() {
      const sources = [
        this.runtime.linkedBook || null,
        ...this.runtime.solidPeopleExtraBooks.values()
      ];
      const entries = [];
      for (const book of new Set(sources)) {
        if (this.runtime.solidPeopleHiddenBooks?.has(book?.url || '')) {
          continue;
        }
        const nodes = book
          ? book.members.values()
          : this.runtime.store.collection.list();
        for (const item of nodes) {
          const node = book?.cards.get(item.id) || item;
          if (this.api.isPerson(node)) {
            entries.push({
              node,
              index: item,
              book,
              label: book?.label || book?.url || 'Device address book',
              document: book ? item.id : this.runtime.contactsResource
            });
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
      const attempt = (this.runtime.openBookAttempt || 0) + 1;
      this.runtime.openBookAttempt = attempt;
      const owner = this.runtime.collectionOwner;
      const session = this.runtime.host.session;
      this.data.swb_bookError = '';
      try {
        if (!owner || this.runtime.profile.saving) {
          throw new Error(
            'people: Choose an account and finish any contact edit first.'
          );
        }
        const book = new this.api.LinkedAddressBook(owner, url);
        await book.open(
          navigator.onLine && !session?.disconnected ? session : null
        );
        await book.loadCachedCards();
        if (
          attempt !== this.runtime.openBookAttempt ||
          session !== this.runtime.host.session ||
          key !== this.actions.solidPeopleFilterKey() ||
          !dialog.open ||
          books !== this.runtime.solidPeopleExtraBooks
        ) {
          return;
        }
        if (book.url !== this.runtime.linkedBook?.url) {
          books.set(book.url, book);
          const temporary = (this.runtime.solidPeopleTemporaryBooks ||=
            new Set());
          if (
            dialog.querySelector('.solid-people-remember-book')?.checked ===
            false
          ) {
            temporary.add(book.url);
          }
          else {
            temporary.delete(book.url);
          }
          this.actions.solidPeopleRememberBooks();
          this.actions.swb_showBook(this.runtime.linkedBook);
        }
        await this.actions.solidCloseDialog(dialog);
      }
      catch (error) {
        if (attempt === this.runtime.openBookAttempt && dialog.open) {
          this.data.swb_bookError = error.message;
          this.runtime.host.message(error);
        }
      }
    }
  },
  commands: {
    solidPeopleForgetBook(_button, url) {
      const temporary = (this.runtime.solidPeopleTemporaryBooks ||= new Set());
      temporary.add(url);
      if (url === this.runtime.linkedBook?.url) {
        localStorage.removeItem(
          this.actions.solidPeopleFilterKey() + ':primary'
        );
      }
      this.actions.solidPeopleRememberBooks();
      this.actions.solidPeopleShowBookFilters();
    },
    solidPeopleChooseDefaultWriteBook(input) {
      localStorage.setItem(
        this.actions.solidPeopleFilterKey() + ':write',
        input.value
      );
    },
    async solidPeopleBrowseBook(button) {
      const dialog = button.closest('dialog');
      const host = this.runtime.host;
      const scope = this.actions.solidPeopleFilterKey();
      const owner = host.selectedWebId;
      try {
        const api = this.api.profile;
        const provider = api.launchUrl(
          new URL('../files/', location.href).href,
          { webId: owner }
        );
        const result = await host.muzeSolidUiInvoke(
          api.browseCapability,
          provider,
          { mode: 'open' },
          'Open address book'
        );
        if (
          scope !== this.actions.solidPeopleFilterKey() ||
          owner !== host.selectedWebId ||
          !dialog.open
        ) {
          return;
        }
        api.selectionUrl(result);
        await this.actions.solidPeopleAlsoShow(dialog, result['@id']);
      }
      catch (error) {
        if (
          error.code !== 'cancelled' &&
          dialog.open &&
          scope === this.actions.solidPeopleFilterKey()
        ) {
          this.data.swb_bookError = error.message;
          host.message(error);
        }
      }
    },
    async solidPeopleShowBook(button, url) {
      await this.actions.solidPeopleAlsoShow(button.closest('dialog'), url);
      button.checked = this.runtime.solidPeopleExtraBooks.has(url);
    },
    solidPeopleHideBook(button, url) {
      this.actions.solidPeopleRememberDraft();
      this.actions.solidPeopleFlushDrafts();
      const hidden = (this.runtime.solidPeopleHiddenBooks ||= new Set());
      if (button.checked) {
        hidden.delete(url);
      }
      else {
        hidden.add(url);
      }
      this.actions.solidPeopleRememberBooks();
      this.actions.swb_showBook(this.runtime.linkedBook);
    }
  }
};
