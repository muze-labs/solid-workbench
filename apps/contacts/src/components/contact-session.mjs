import '@muze-labs/solid-app-data/simply-runtime.mjs';
import styles from './contact-session.css' with { type: 'text' };
export const contactSession = {
  styles: { 'swb-contact-layout': styles },
  commands: {
    async swb_openBookDialog() {
      const dialog = this.container.querySelector('.swb-open-book');
      const { host, collectionOwner } = this.runtime;
      const session = host.session;
      const request = (this.runtime.bookDiscovery || 0) + 1;
      this.runtime.bookDiscovery = request;
      this.runtime.openBookAttempt = (this.runtime.openBookAttempt || 0) + 1;
      dialog.querySelector('details').open = false;
      dialog.querySelector('form').reset();
      this.data.swb_registeredBooks = [];
      this.data.swb_registeredContacts = [];
      this.data.swb_registeredContactVisibility = { hidden: '' };
      this.data.swb_discoveryStatus = 'Looking for registered collections…';
      this.data.swb_bookError = '';
      await this.actions.solidOpenDialog(dialog);
      if (!dialog.open || request !== this.runtime.bookDiscovery) {
        return;
      }
      if (!collectionOwner) {
        this.data.swb_discoveryStatus = 'Connect to find registered collections.';
        return;
      }
      const result = await this.api.discoverContactCollections({
        owner: collectionOwner, session
      });
      if (!dialog.open || request !== this.runtime.bookDiscovery ||
          session !== host.session || collectionOwner !== host.selectedWebId) {
        return;
      }
      this.data.swb_registeredBooks = result.books;
      this.data.swb_registeredContacts = result.contacts;
      this.data.swb_registeredContactVisibility = {
        hidden: result.contacts.length ? null : ''
      };
      if (result.incomplete) {
        this.data.swb_discoveryStatus =
          'Some registered resources are unavailable. Showing what could be opened.';
      }
      else {
        this.data.swb_discoveryStatus = result.books.length || result.contacts.length
          ? '' : 'No registered collections or contacts found for this account.';
      }
    },
    async swb_chooseDeviceBook(button) {
      if (await this.commands.call('swb_localBook', button)) {
        await this.actions.solidCloseDialog(button.closest('dialog'));
      }
    },
    async swb_chooseRegisteredContact(button, id) {
      const dialog = button.closest('dialog');
      if (this.runtime.widget.draft()) {
        this.data.swb_bookError = 'Finish the contact edit before opening a linked contact.';
        return;
      }
      const { host, collectionOwner } = this.runtime;
      const session = host.session;
      const attempt = (this.runtime.openBookAttempt || 0) + 1;
      this.runtime.openBookAttempt = attempt;
      this.data.swb_bookError = '';
      const current = () => dialog.open && this.runtime.openBookAttempt === attempt &&
        host.session === session && host.selectedWebId === collectionOwner;
      try {
        const node = await this.api.loadRegisteredResource(
          collectionOwner, session, id
        );
        if (!current()) {
          return;
        }
        if (!this.api.isPerson(node)) {
          throw new Error('contacts: The linked resource is no longer a contact.');
        }
        if (this.runtime.recipientRequest) {
          await this.actions.swb_prepareRecipient(id, node);
        }
        else {
          await this.actions.selectContact(null);
          if (!current()) {
            return;
          }
          this.runtime.widget.show(node, {
            editable: false,
            sourceLabel: 'Registered contact · ' + id
          });
          document.title = this.api.profileLabel(node) + ' · Contacts';
        }
        if (current()) {
          await this.actions.solidCloseDialog(dialog);
          if (!this.runtime.recipientRequest &&
              matchMedia('(max-width: 719px)').matches) {
            this.container.querySelector('.swb-contact-details').scrollIntoView({
              block: 'nearest', inline: 'start'
            });
          }
        }
      }
      catch (error) {
        if (current()) {
          this.data.swb_bookError = error.message;
        }
      }
    },
    swb_chooseBook(button, url) {
      return this.actions.swb_openBook(button.closest('dialog'), url);
    },
    swb_openAddressBook(form) {
      return this.actions.swb_openBook(form.closest('dialog'), form.elements.book.value);
    },

    swb_localBook() {
      if (this.runtime.widget.draft()) {
        this.runtime.host.message(
          'Finish the contact edit before changing address books.'
        );
        return false;
      }
      localStorage.removeItem(
        'solid-contacts.open-book:' + this.runtime.collectionKey
      );
      this.actions.swb_showBook(null);
      return true;
    },
    swb_recoverContacts() {
      return this.runtime.host.run(async () => {
        await this.api.recoverCollection(
          'contacts',
          this.runtime.collectionKey
        );
        this.runtime.store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey: this.runtime.collectionKey
        });
        this.actions.refreshPeople();
        this.runtime.host.notify(
          'Previous device contacts imported. Original data retained.'
        );
      });
    }
  },
  actions: {
    async swb_openBook(dialog, url) {
      const owner = this.runtime.collectionOwner;
      const key = this.runtime.collectionKey;
      this.data.swb_bookError = '';
      const attempt = (this.runtime.openBookAttempt || 0) + 1;
      this.runtime.openBookAttempt = attempt;
      try {
        if (!owner || this.runtime.widget.draft()) {
          throw new Error(
            'contacts: Choose an account and finish any contact edit first.'
          );
        }
        const session = this.runtime.host.session;
        const book = new this.api.LinkedAddressBook(
          owner,
          url
        );
        await book.open(session?.disconnected || !navigator.onLine ? null : session);
        if (
          this.runtime.openBookAttempt !== attempt ||
          !dialog.open ||
          key !== this.runtime.collectionKey ||
          owner !== this.runtime.host.selectedWebId
        ) {
          return;
        }
        localStorage.setItem('solid-contacts.open-book:' + key, book.url);
        this.actions.swb_showBook(book);
        this.actions.solidCloseDialog(dialog);
      }
      catch (error) {
        if (dialog.open && key === this.runtime.collectionKey &&
            attempt === this.runtime.openBookAttempt) {
          this.data.swb_bookError = error.message;
        }
      }
    },

    swb_showBook(book) {
      this.runtime.linkedBook = book;
      this.runtime.recipientPreparation =
        (this.runtime.recipientPreparation || 0) + 1;
      this.runtime.recipientId = null;
      this.runtime.preparedRecipient = null;
      this.data.swb_recipientSelected = '';
      this.data.swb_recipientDescription = '';
      this.data.swb_recipientUse = { disabled: '' };
      this.data.swb_recipientWebIds = [];
      this.data.swb_bookName = book?.label || 'Device address book';
      this.data.swb_recipientSource =
        book?.url || this.runtime.contactsResource;
      this.data.swb_localBookActions = { hidden: book ? '' : null };
      this.data.swb_linkedBookActions = { hidden: book ? null : '' };
      this.actions.refreshPeople();
      this.actions.selectContact(null);
    },
    async swb_restoreBook() {
      const key = this.runtime.collectionKey;
      const url = localStorage.getItem('solid-contacts.open-book:' + key);
      if (url) {
        const book = new this.api.LinkedAddressBook(
          this.runtime.collectionOwner,
          url
        );
        try {
          await book.open(null);
        }
        catch (error) {
          this.runtime.host.message(error);
          return;
        }
        if (this.runtime.collectionKey === key) {
          this.actions.swb_showBook(book);
        }
      }
    },
    swb_contactsResource() {
      const host = this.runtime.host;
      const owner = host.selectedWebId || 'anonymous';
      const workspace = host.workspaceContext?.id || 'standalone';
      const cacheKey =
        'solid-apps.contacts-resource:' + owner + ':' + workspace;
      const configured =
        host.workspaceContext?.settings.contactsResource ??
        host.preferences.contactsResource;
      let resource = localStorage.getItem(cacheKey) || 'contacts';
      if (host.session || configured) {
        resource = host.resource('contacts');
      }
      // Remember the local dataset's address, not a copy of its native RDF.
      localStorage.setItem(cacheKey, resource);
      return resource;
    },
    async initialize() {
      this.actions.initializeList();
      this.runtime.widget = this.api.profileView(
        this.container.querySelector('.swb-contact-profile'),
        {
          app: this,
          emptyText: 'Select a contact to view their profile.',
          onChange: (...args) => this.actions.publish(...args)
        }
      );
      await this.runtime.host.ready;
      await this.runtime.host.run(async () => {
        const owner = this.runtime.host.selectedWebId || 'anonymous';
        const resource = this.actions.swb_contactsResource();
        this.runtime.collectionKey = owner + ':' + resource;
        this.runtime.collectionOwner = this.runtime.host.selectedWebId || '';
        this.runtime.contactsResource = resource;
        this.runtime.store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey: this.runtime.collectionKey
        });
        this.actions.refreshPeople();
        await this.actions.swb_restoreBook();
      });
      this.actions.swb_renderRecipientPicker();
      this.runtime.host.onContext = async () => {
        if (this.runtime.recipientRequest) {
          await this.actions.swb_finishRecipient({
            error: {
              code: 'cancelled',
              message: 'The account or workspace changed.'
            }
          });
        }
        const owner = this.runtime.host.selectedWebId || 'anonymous';
        const resource = this.actions.swb_contactsResource();
        const key = owner + ':' + resource;
        if (this.runtime.collectionKey === key) {
          return;
        }
        this.runtime.importAttempt = (this.runtime.importAttempt || 0) + 1;
        this.runtime.importCards = [];
        this.data.swb_importRows = [];
        for (const dialog of this.container.querySelectorAll('dialog[open]')) {
          dialog.returnValue = '';
          dialog.close();
        }
        this.runtime.collectionKey = key;
        this.runtime.collectionOwner = this.runtime.host.selectedWebId || '';
        this.runtime.contactsResource = resource;
        this.runtime.linkedBook = null;
        const store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey: key
        });
        if (key !== this.runtime.collectionKey) {
          return;
        }
        this.runtime.store = store;
        this.actions.swb_showBook(null);
        await this.actions.swb_restoreBook();
      };
      this.runtime.host.onConnect = () =>
        this.runtime.host.message(
          'Connected. Choose Sync with Solid to attach your address book.'
        );
      this.runtime.appState = new this.api.AppState();
      this.runtime.host.manage({
        capabilities: [this.api.selectRecipientCapability],
        waitForPresentation: true,
        onRequest: (event) => this.actions.swb_receiveRecipient(event),
        onCancel: (event) => this.actions.swb_cancelRecipientRequest(event),
        onFocus: () => {
          if (this.runtime.recipientRequest) {
            this.container
              .querySelector('.swb-recipient-picker input')
              ?.focus();
          }
        },
        getState: (...args) => this.actions.captureState(...args),
        restoreState: (...args) => this.actions.restoreState(...args)
      });
    },
    captureState() {
      const state = this.runtime.appState;
      state.set(this.api.apps + 'selected', this.runtime.selected, 'iri');
      const search = this.data.peopleModel.state.options.search;
      state.set(this.api.apps + 'filter', search);
      this.api.writeDraft(state, this.runtime.widget.draft());
      return state.snapshot();
    },
    restoreState(snapshot) {
      const state = this.runtime.appState;
      state.restore(snapshot);
      this.actions.setSearch(state.read(this.api.apps + 'filter'));
      this.actions.selectContact(
        state.read(this.api.apps + 'selected', 'iri') || null
      );
      this.runtime.widget.restoreDraft(this.api.readDraft(state));
    },
    cleanup() {
      this.runtime.widget.destroy();
      simply.destroy(this.runtime.emptyListEffect);
      this.data.peopleModel.destroy();
    }
  }
};
