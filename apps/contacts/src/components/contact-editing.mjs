import sourceContactsDetails from '../details.html' with { type: 'text' };

export const contactEditing = {
  templates: { 'contacts-details': sourceContactsDetails },
  actions: {
    solidPeopleSetEditMode(editing) {
      this.runtime.solidPeopleEditing = editing;
      this.data.solidPeopleEditMode = { 'aria-pressed': String(editing) };
      this.data.solidPeopleEditLabel = editing ? 'done' : 'edit';
    },
    solidPeopleRememberDraft() {
      const profile = this.runtime.profile;
      const id = profile.subject?.id;
      if (!id || profile.saving) {
        return;
      }
      const editingSource = this.runtime.solidPeopleEditingSource;
      const book = editingSource ? editingSource.book : this.runtime.linkedBook;
      const origin = book?.url || '';
      const key = this.actions.solidPeopleFilterKey() + ':draft:' + JSON.stringify([origin, id]);
      const draft = this.runtime.widget.draft();
      const pending = this.runtime.solidPeopleDraftWrites;
      if (!draft) {
        pending.delete(key);
        localStorage.removeItem(key);
        return;
      }
      const properties = this.data.solidPeoplePropertyInputs.map(row => ({
        key: row.key, value: row.value
      }));
      pending.set(key, { draft, properties });
      clearTimeout(this.runtime.solidPeopleDraftTimer);
      this.runtime.solidPeopleDraftTimer = setTimeout(this.actions.solidPeopleFlushDrafts, 160);
    },
    solidPeopleFlushDrafts() {
      clearTimeout(this.runtime.solidPeopleDraftTimer);
      for (const [key, entry] of this.runtime.solidPeopleDraftWrites) {
        const state = new this.api.AppState();
        this.api.writeDraft(state, entry.draft);
        this.actions.solidPeopleWritePropertyDraft(state, entry.draft, entry.properties);
        try {
          localStorage.setItem(key, state.snapshot().turtle);
          this.runtime.solidPeopleDraftWrites.delete(key);
        }
        catch (error) {
          this.runtime.host.message(new Error('Device draft could not be saved. ' + error.message));
        }
      }
    },
    solidPeopleResumeDraft(origin, id) {
      const key = this.actions.solidPeopleFilterKey() + ':draft:' + JSON.stringify([origin || '', id]);
      this.actions.solidPeopleFlushDrafts();
      const turtle = localStorage.getItem(key);
      if (turtle && this.runtime.profile.options.editable && !this.runtime.profile.saving) {
        const state = new this.api.AppState();
        state.restore({ turtle });
        this.runtime.widget.restoreDraft(this.api.readDraft(state));
        this.actions.solidPeopleRestorePropertyDraft(state);
      }
    },
    async addContact(name, kind = 'Individual') {
      const book = this.runtime.linkedBook;
      if (book) {
        const session = this.runtime.host.requireSession();
        const card = this.api.newBookCard(
          name || 'Unnamed contact',
          kind,
          this.runtime.newContactKey
        );
        const { id } = await this.api.importLinkedCard(book, card, session);
        await book.open(session);
        if (book === this.runtime.linkedBook) {
          this.actions.refreshPeople();
          await this.actions.selectContact(id);
        }
        return;
      }
      if (!this.runtime.store) {
        return;
      }
      const node = await this.runtime.store.collection.create({
        id: 'urn:uuid:' + crypto.randomUUID(),
        a: this.api.prefixes.vcard + kind,
        vcard$fn: name,
        dcterms$modified: new Date().toISOString()
      });
      this.actions.refreshPeople();
      await this.actions.selectContact(node.id);
    },
    async saveContact(id, edits, book = this.runtime.linkedBook, selected = id) {
      const scope = this.actions.solidPeopleFilterKey();
      const current = () => scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected;
      this.actions.solidPeopleFlushDrafts();
      const draftKey = scope + ':draft:' + JSON.stringify([book?.url || '', id]);
      if (book) {
        await book.stageCard(id, edits, this.actions.solidPeopleKnownProperties());
        localStorage.removeItem(draftKey);
        if (!current()) {
          return;
        }
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
        const pending = book.pendingCards.get(id);
        if (pending && navigator.onLine && !this.runtime.host.session?.disconnected) {
          if (pending.indexed && this.runtime.host.session) {
            await this.actions.solidPeopleReviewCard(book, id, selected);
          }
          else {
            this.actions.solidPeopleSyncBook(book);
          }
        }
        return;
      }
      const store = this.runtime.store;
      const node = store.collection.get(id);
      this.api.applyProfileEdits(node, edits, [
        ...this.api.profile.fields, ...this.actions.solidPeopleKnownProperties()
      ]);
      await store.collection.save(node);
      localStorage.removeItem(draftKey);
      if (current()) {
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
        this.runtime.host.notify('Saved on this device.');
      }
    },
    async solidPeopleReviewCard(book, id, selected) {
      const session = this.runtime.host.requireSession();
      const pending = book.pendingCards.get(id);
      if (!pending?.indexed) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const current = () => scope === this.actions.solidPeopleFilterKey() &&
        session === this.runtime.host.session && selected === this.runtime.selected &&
        book.pendingCards.get(id)?.draft === pending.draft;
      const { name, webId } = this.api.readProfile(book.cards.get(id));
      const plan = await this.api.prepareBookChange(book, id, { name, webId }, session,
        { draft: pending.draft });
      if (!current()) {
        return;
      }
      if (plan.groups.length) {
        this.data.swb_affectedGroups = plan.groups;
        const dialog = this.container.querySelector('.swb-group-review');
        dialog.returnValue = '';
        const closed = new Promise(resolve =>
          dialog.addEventListener('close', resolve, { once: true }));
        await this.actions.solidOpenDialog(dialog);
        await closed;
        if (dialog.returnValue !== 'apply' || !current()) {
          return;
        }
      }
      await this.api.confirmBookChange(book, plan, session);
      if (scope === this.actions.solidPeopleFilterKey() && selected === this.runtime.selected) {
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
      }
    },
    async solidPeopleSyncBook(book) {
      const session = this.runtime.host.session;
      if (!navigator.onLine || !session || session.disconnected || session.webId !== book.owner) {
        return;
      }
      for (const [id, pending] of book.pendingCards) {
        if (pending.indexed) {
          continue;
        }
        try {
          await book.syncCard(id, session);
        }
        catch (error) {
          if (session === this.runtime.host.session) {
            this.runtime.host.message(new Error('Pending on this device. ' + error.message));
          }
          return;
        }
      }
      this.actions.solidPeoplePendingStatus();
    },
    solidPeoplePendingStatus() {
      const entries = this.runtime.solidPeopleSources?.get(this.runtime.selected) || [];
      const pending = entries.filter(entry => entry.book?.pendingCards.has(entry.node.id));
      this.data.solidPeoplePending = pending.map(entry =>
        'Pending on this device · ' + entry.label).join(' · ');
      const review = pending.find(entry => entry.book.pendingCards.get(entry.node.id).indexed);
      this.runtime.solidPeopleReview = review;
      this.data.solidPeopleReviewButton = { hidden: review ? null : '' };
    },
    async swb_deleteLinked(id) {
      const book = this.runtime.linkedBook;
      const session = this.runtime.host.requireSession();
      const plan = await this.api.prepareBookChange(book, id, {}, session, {
        deleting: true
      });
      if (book !== this.runtime.linkedBook || id !== this.runtime.selected) {
        return;
      }
      this.data.swb_deleteCard = plan.card.url;
      this.data.swb_deleteMetadata = plan.tombstone.url;
      this.data.swb_deleteGroups = plan.groups;
      this.data.swb_deleteSummary = plan.groups.length
        ? 'Memberships to remove'
        : 'No groups in this book reference this card.';
      const dialog = this.container.querySelector('.swb-delete-review');
      dialog.returnValue = '';
      const closed = new Promise((resolve) =>
        dialog.addEventListener('close', resolve, { once: true })
      );
      this.actions.solidOpenDialog(dialog);
      await closed;
      if (
        dialog.returnValue !== 'delete' ||
        book !== this.runtime.linkedBook ||
        id !== this.runtime.selected ||
        session !== this.runtime.host.session
      ) {
        return;
      }
      await this.api.confirmBookChange(book, plan, session);
      if (book === this.runtime.linkedBook) {
        this.actions.refreshPeople();
        this.actions.selectContact(null);
        this.runtime.host.notify(
          'Contact removed from the book and card marked deleted on the Pod.'
        );
      }
    },
    async deleteContact(id) {
      await this.runtime.store.collection.delete(id);
      this.actions.refreshPeople();
      this.actions.selectContact(null);
      this.runtime.host.notify('Contact marked deleted.');
    },
    async synchronizeContacts() {
      const session = this.runtime.host.requireSession();
      if (
        this.runtime.collectionOwner &&
        this.runtime.collectionOwner !== session.webId
      ) {
        throw new Error(
          'contacts: Reopen People for the selected WebID. Previous data is retained.'
        );
      }
      if (
        !this.runtime.collectionOwner ||
        this.runtime.contactsResource === 'contacts'
      ) {
        const resource = this.actions.swb_contactsResource();
        const key = session.webId + ':' + resource;
        if (this.runtime.store.collection.list().length) {
          await this.api.recoverCollection(this.runtime.collectionKey, key);
        }
        this.runtime.store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey: key
        });
        this.runtime.collectionKey = key;
        this.runtime.collectionOwner = session.webId;
        this.runtime.contactsResource = resource;
      }
      const key = this.runtime.collectionKey;
      const native = await this.api.configuredAddressBook(
        session,
        this.runtime.contactsResource
      );
      if (
        key !== this.runtime.collectionKey ||
        session !== this.runtime.host.session
      ) {
        return;
      }
      if (native) {
        const book = new this.api.LinkedAddressBook(session.webId, native);
        await book.open(session);
        if (
          key === this.runtime.collectionKey &&
          session === this.runtime.host.session
        ) {
          localStorage.setItem(this.actions.solidPeopleFilterKey() + ':primary', native);
          this.actions.swb_showBook(book);
          this.runtime.host.notify(
            'Opened the SolidOS address book. Your default device contacts are retained.'
          );
        }
        return;
      }
      await this.runtime.store.connect(session, this.runtime.contactsResource);
      this.actions.refreshPeople();
      if (this.runtime.selected) {
        this.actions.selectContact(this.runtime.selected);
      }
      this.runtime.host.notify('Contacts synchronized with Solid.');
    }
  },
  commands: {
    solidPeopleToggleEditing() {
      if (this.runtime.profile.saving) {
        return;
      }
      const editing = !this.runtime.solidPeopleEditing;
      this.actions.solidPeopleSetEditMode(editing);
      if (!editing && this.runtime.widget.draft()) {
        this.container.querySelector('.swb-profile-form').requestSubmit();
      }
      else if (editing && location.hash.startsWith('#solid-person/')) {
        this.commands.call('editProfile');
      }
    },
    solidPeopleDone() {
      this.actions.solidPeopleSetEditMode(false);
      this.container.querySelector('.swb-profile-form').requestSubmit();
    },
    solidPeopleReviewPending() {
      const entry = this.runtime.solidPeopleReview;
      if (entry && !this.runtime.solidPeopleReviewing) {
        return this.runtime.host.run(async () => {
          this.runtime.solidPeopleReviewing = true;
          this.data.visibility = { hidden: '' };
          try {
            await this.actions.solidPeopleReviewCard(entry.book, entry.node.id, this.runtime.selected);
          }
          finally {
            this.runtime.solidPeopleReviewing = false;
            if (this.runtime.profile.options?.editable && this.runtime.selected) {
              this.data.visibility = { hidden: null };
            }
          }
        });
      }
    },
    solidPeopleCheckAccess(_button, key) {
      const entry = this.runtime.solidPeopleEditSources?.get(key);
      const selected = this.runtime.selected;
      if (entry?.book) {
        return this.runtime.host.run(async () => {
          await entry.book.checkAccess(entry.node.id, this.runtime.host.requireSession());
          if (selected === this.runtime.selected && entry === this.runtime.solidPeopleEditSources?.get(key)) {
            await this.actions.selectContact(selected);
          }
        });
      }
    },
    solidPeopleEditSource(_button, key) {
      const entry = this.runtime.solidPeopleEditSources?.get(key);
      const selected = this.runtime.selected;
      if (!entry || entry.book?.canEdit(entry.node.id) === false ||
          this.runtime.profile.saving || this.runtime.widget.draft()) {
        return;
      }
      this.runtime.solidPeopleEditingSource = entry;
      this.runtime.widget.show(entry.node, {
        editable: true, showEditButton: false, sourceLabel: entry.label,
        onSave: (edits) => this.actions.saveContact(entry.node.id, edits, entry.book, selected)
      });
      this.actions.solidPeopleResumeDraft(entry.book?.url, entry.node.id);
      if (!this.runtime.widget.draft()) {
        this.commands.call('editProfile');
      }
    },
    newContact() {
      this.runtime.newContactKey = crypto.randomUUID();
      return this.actions.solidOpenDialog(
        this.container.querySelector('.new-contact-dialog')
      );
    },
    cancelNew() {
      return this.actions.solidCloseDialog(
        this.container.querySelector('.new-contact-dialog')
      );
    },
    add(form) {
      const name = form.elements.name.value.trim();
      return this.runtime.host.run(async () => {
        await this.actions.addContact(name, form.elements.kind.value);
        form.reset();
        await this.actions.solidCloseDialog(
          this.container.querySelector('.new-contact-dialog')
        );
      });
    },
    remove() {
      const id = this.runtime.selected;
      if (id && this.runtime.linkedBook) {
        return this.runtime.host.run(() => this.actions.swb_deleteLinked(id));
      }
      if (
        id &&
        confirm(
          'Delete this contact? A tombstone will remain in your address book.'
        )
      ) {
        return this.runtime.host.run(() => this.actions.deleteContact(id));
      }
    },
    sync() {
      return this.runtime.host.run(this.actions.synchronizeContacts, {
        network: true
      });
    }
  }
};
