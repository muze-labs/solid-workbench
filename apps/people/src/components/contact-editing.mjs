import sourcePeopleDetails from '../details.html' with { type: 'text' };

export const solidPeopleEditing = {
  templates: { 'solid-people-details': sourcePeopleDetails },
  actions: {
    solidPeopleSetEditMode(editing) {
      this.runtime.solidPeopleEditing = editing;
      this.data.solidPeopleEditMode = { 'aria-pressed': String(editing) };
      this.data.solidPeopleEditLabel = editing ? 'done' : 'edit';
      this.data.solidPeopleEditHint = editing
        ? 'Choose a person or organisation to edit.' : '';
    },
    solidPeopleRememberDraft() {
      const profile = this.runtime.profile;
      const id = profile.subject?.id;
      if (!id || profile.saving || this.runtime.solidPeopleRestoringDraft) {
        return;
      }
      const editingSource = this.runtime.solidPeopleEditingSource;
      const book = editingSource ? editingSource.book : this.runtime.linkedBook;
      const origin = book?.url || '';
      const key =
        this.actions.solidPeopleFilterKey() +
        ':draft:' +
        JSON.stringify([origin, id]);
      const draft = this.runtime.widget.draft();
      const pending = this.runtime.solidPeopleDraftWrites;
      if (!draft) {
        return;
      }
      const properties = this.data.solidPeoplePropertyInputs.map((row) => ({
        key: row.key,
        value: row.value
      }));
      const kinds = this.data.solidPeopleContactGroups.flatMap((group) =>
        ['website', 'webId'].includes(group.id)
          ? []
          : group.rows.map((row) => ({
              field: group.id,
              value: row.value,
              kind: row.kind
            }))
      );
      pending.set(key, { draft, properties, kinds });
      this.actions.solidPeopleQueueSave(book, id, draft, properties, kinds);
      clearTimeout(this.runtime.solidPeopleDraftTimer);
      this.runtime.solidPeopleDraftTimer = setTimeout(
        this.actions.solidPeopleFlushDrafts,
        160
      );
    },
    solidPeopleQueueSave(book, id, draft, properties, kinds) {
      const definitions = [
        ...this.api.profile.fields,
        ...this.actions.solidPeopleKnownProperties()
      ];
      const input = {
        ...draft.values,
        ...Object.fromEntries(properties.map((row) => [row.key, row.value]))
      };
      const edits = {};
      for (const field of definitions) {
        if (
          input[field.name] !== undefined &&
          this.api.validProfileInput(field, input[field.name])
        ) {
          // Commit the organisation with its named entity when leaving edit mode.
          if (field.name === 'organization') {
            continue;
          }
          edits[field.name] = input[field.name];
        }
      }
      edits.contactKinds = kinds.filter(
        (row) =>
          row.value &&
          this.api.validProfileInput(
            definitions.find((field) => field.name === row.field),
            row.value
          )
      );
      if (draft.addresses) {
        edits.addresses = draft.addresses;
      }
      if (!Object.keys(edits).length) {
        return;
      }
      const store = this.runtime.store;
      const key = this.actions.solidPeopleFilterKey();
      const save = async () => {
        if (book) {
          await book.stageCard(id, edits, definitions);
        }
        else {
          const node = store.collection.get(id);
          await this.api.applyContactEdits(node, edits, definitions);
          await store.collection.save(node);
        }
        if (key === this.actions.solidPeopleFilterKey()) {
          this.actions.refreshPeople();
          this.actions.solidPeoplePendingStatus();
          if (book) {
            this.actions.solidPeopleSyncBook(book);
          }
        }
      };
      const pending = (this.runtime.solidPeoplePendingSaves ||= new Map());
      pending.set(JSON.stringify([key, book?.url || '', id]), save);
      clearTimeout(this.runtime.solidPeopleSaveTimer);
      this.runtime.solidPeopleSaveTimer = setTimeout(
        this.actions.solidPeopleFlushSaves,
        500
      );
    },
    solidPeopleFlushSaves() {
      clearTimeout(this.runtime.solidPeopleSaveTimer);
      for (const save of this.runtime.solidPeoplePendingSaves?.values() || []) {
        this.runtime.solidPeopleSaveQueue = (
          this.runtime.solidPeopleSaveQueue || Promise.resolve()
        )
          .then(save)
          .catch((error) => this.runtime.host.message(error));
      }
      this.runtime.solidPeoplePendingSaves?.clear();
      return this.runtime.solidPeopleSaveQueue;
    },
    solidPeopleFlushDrafts() {
      clearTimeout(this.runtime.solidPeopleDraftTimer);
      for (const [key, entry] of this.runtime.solidPeopleDraftWrites) {
        const state = new this.api.AppState();
        this.api.writeDraft(state, entry.draft);
        this.actions.solidPeopleWritePropertyDraft(
          state,
          entry.draft,
          entry.properties
        );
        for (const [index, row] of entry.kinds.entries()) {
          const item = this.api.named(this.api.stateRoot + '-contact-' + index);
          state.graph.add(
            this.api.named(this.api.stateRoot),
            this.api.apps + 'contactInput',
            item
          );
          for (const field of ['field', 'value', 'kind']) {
            state.set(this.api.apps + field, row[field], 'string', item);
          }
        }
        try {
          localStorage.setItem(key, state.snapshot().turtle);
          this.runtime.solidPeopleDraftWrites.delete(key);
        }
        catch (error) {
          this.runtime.host.message(
            new Error('Device draft could not be saved. ' + error.message)
          );
        }
      }
    },
    solidPeopleResumeDraft(origin, id) {
      const key =
        this.actions.solidPeopleFilterKey() +
        ':draft:' +
        JSON.stringify([origin || '', id]);
      this.actions.solidPeopleFlushDrafts();
      const turtle = localStorage.getItem(key);
      if (
        turtle &&
        this.runtime.profile.options.editable &&
        !this.runtime.profile.saving
      ) {
        const state = new this.api.AppState();
        state.restore({ turtle });
        this.runtime.widget.restoreDraft(this.api.readDraft(state));
        this.actions.solidPeopleRestorePropertyDraft(state);
        for (const item of state.graph.values(
          this.api.named(this.api.stateRoot),
          this.api.apps + 'contactInput'
        )) {
          const field = state.read(this.api.apps + 'field', 'string', item);
          const value = state.read(this.api.apps + 'value', 'string', item);
          const group = this.data.solidPeopleContactGroups.find(
            (group) => group.id === field
          );
          const row = group?.rows.find((row) => row.value === value);
          if (row) {
            row.kind = state.read(this.api.apps + 'kind', 'string', item);
          }
        }
      }
    },
    async addContact(
      name,
      kind = 'Individual',
      book = this.actions.solidPeopleDefaultWriteBook(),
      select = true
    ) {
      if (book === undefined) {
        throw new Error('people: Choose a writable address book.');
      }
      if (book) {
        const card = this.api.newBookCard(
          name || 'Unnamed contact',
          kind,
          this.runtime.newContactKey || crypto.randomUUID()
        );
        const id = await book.createCard(card);
        this.actions.solidPeopleSyncBook(book);
        if (this.actions.solidPeopleAllBooks().includes(book)) {
          this.actions.refreshPeople();
          if (select) {
            await this.actions.selectContact(id);
            location.hash = this.actions.solidPeopleHref(id, book.url);
          }
        }
        return id;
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
      if (select) {
        await this.actions.selectContact(node.id);
        location.hash = this.actions.solidPeopleHref(node.id, '');
      }
      return node.id;
    },
    async saveContact(
      id,
      edits,
      book = this.runtime.linkedBook,
      selected = id
    ) {
      const scope = this.actions.solidPeopleFilterKey();
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected;
      this.actions.solidPeopleFlushDrafts();
      const draftKey =
        scope + ':draft:' + JSON.stringify([book?.url || '', id]);
      if (book) {
        await book.stageCard(
          id,
          edits,
          this.actions.solidPeopleKnownProperties()
        );
        localStorage.removeItem(draftKey);
        if (!current()) {
          return;
        }
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
        const pending = book.pendingCards.get(id);
        if (
          pending &&
          navigator.onLine &&
          !this.runtime.host.session?.disconnected
        ) {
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
        ...this.api.profile.fields,
        ...this.actions.solidPeopleKnownProperties()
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
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        session === this.runtime.host.session &&
        selected === this.runtime.selected &&
        book.pendingCards.get(id)?.draft === pending.draft;
      const { name, webId } = this.api.readProfile(book.cards.get(id));
      const plan = await this.api.prepareBookChange(
        book,
        id,
        { name, webId },
        session,
        { draft: pending.draft }
      );
      if (!current()) {
        return;
      }
      if (plan.groups.length) {
        this.data.swb_affectedGroups = plan.groups;
        const dialog = this.container.querySelector('.swb-group-review');
        dialog.returnValue = '';
        const closed = new Promise((resolve) =>
          dialog.addEventListener('close', resolve, { once: true })
        );
        await this.actions.solidOpenDialog(dialog);
        await closed;
        if (dialog.returnValue !== 'apply' || !current()) {
          return;
        }
      }
      await this.api.confirmBookChange(book, plan, session);
      if (
        scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected
      ) {
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
      }
    },
    async solidPeopleSyncBook(book) {
      const session = this.runtime.host.session;
      if (
        !navigator.onLine ||
        !session ||
        session.disconnected ||
        session.webId !== book.owner
      ) {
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
            this.runtime.host.message(
              new Error('Pending on this device. ' + error.message)
            );
          }
          return;
        }
      }
      this.actions.solidPeoplePendingStatus();
    },
    solidPeoplePendingStatus() {
      const entries =
        this.runtime.solidPeopleSources?.get(this.runtime.selected) || [];
      const pending = entries.filter((entry) =>
        entry.book?.pendingCards.has(entry.node.id)
      );
      this.data.solidPeoplePending = pending
        .map((entry) => 'Pending on this device · ' + entry.label)
        .join(' · ');
      const review = pending.find(
        (entry) => entry.book.pendingCards.get(entry.node.id).indexed
      );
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
          'people: Reopen People for the selected WebID. Previous data is retained.'
        );
      }
      const resource = this.actions.swb_contactsResource();
      const localKey = session.webId + ':' + resource;
      if (this.runtime.collectionKey !== localKey) {
        if (this.runtime.collectionOwner === session.webId &&
            this.runtime.contactsResource === 'contacts' &&
            this.runtime.store.collection.list().length) {
          await this.api.recoverCollection(this.runtime.collectionKey, localKey);
        }
        this.runtime.store = await this.api.openCollection('contacts', {
          scalarPredicates: this.api.scalarPredicates,
          localKey
        });
        this.runtime.collectionKey = localKey;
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
          localStorage.setItem(
            this.actions.solidPeopleFilterKey() + ':primary',
            native
          );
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
        return this.commands.call('solidPeopleDone');
      }
      else if (
        editing && location.hash.startsWith('#solid-person/') &&
        this.runtime.profile.options.editable
      ) {
        return this.commands.call('editProfile');
      }
    },
    async solidPeopleDone() {
      const source = this.runtime.solidPeopleEditingSource;
      const scope = this.actions.solidPeopleFilterKey();
      const current = () =>
        source === this.runtime.solidPeopleEditingSource &&
        scope === this.actions.solidPeopleFilterKey();
      this.actions.solidPeopleRememberDraft();
      this.actions.solidPeopleFlushDrafts();
      await this.actions.solidPeopleFlushSaves();
      if (!current()) {
        return;
      }
      try {
        await this.actions.solidPeopleCommitOrganization();
      }
      catch (error) {
        this.runtime.host.message(error);
        return;
      }
      if (!current()) {
        return;
      }
      this.actions.solidPeopleSetEditMode(false);
      await this.actions.selectContact(this.runtime.selected);
    },
    solidPeopleReviewPending() {
      const entry = this.runtime.solidPeopleReview;
      if (entry && !this.runtime.solidPeopleReviewing) {
        return this.runtime.host.run(async () => {
          this.runtime.solidPeopleReviewing = true;
          this.data.visibility = { hidden: '' };
          try {
            await this.actions.solidPeopleReviewCard(
              entry.book,
              entry.node.id,
              this.runtime.selected
            );
          }
          finally {
            this.runtime.solidPeopleReviewing = false;
            if (
              this.runtime.profile.options?.editable &&
              this.runtime.selected
            ) {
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
          await entry.book.checkAccess(
            entry.node.id,
            this.runtime.host.requireSession()
          );
          if (
            selected === this.runtime.selected &&
            entry === this.runtime.solidPeopleEditSources?.get(key)
          ) {
            await this.actions.selectContact(selected);
          }
        });
      }
    },
    solidPeopleEditSource(_button, key) {
      const entry = this.runtime.solidPeopleEditSources?.get(key);
      const selected = this.runtime.selected;
      if (
        !entry ||
        entry.book?.canEdit(entry.node.id) === false ||
        this.runtime.profile.saving ||
        this.runtime.widget.draft()
      ) {
        return;
      }
      this.runtime.solidPeopleEditingSource = entry;
      this.runtime.widget.show(entry.node, {
        editable: true,
        showEditButton: false,
        sourceLabel: entry.label,
        onSave: (edits) =>
          this.actions.saveContact(entry.node.id, edits, entry.book, selected)
      });
      this.actions.solidPeopleResumeDraft(entry.book?.url, entry.node.id);
      if (!this.runtime.widget.draft()) {
        this.commands.call('editProfile');
      }
    },
    newContact() {
      this.actions.solidPeopleWriteBookChoices();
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
      const sources = this.runtime.solidPeopleSources.get(id) || [];
      if (
        sources.length !== 1 ||
        sources[0].book !== (this.runtime.linkedBook || null)
      ) {
        return;
      }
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
