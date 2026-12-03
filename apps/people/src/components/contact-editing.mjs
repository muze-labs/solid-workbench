import sourcePeopleDetails from '../details.html' with { type: 'text' };

export const solidPeopleEditing = {
  templates: { 'solid-people-details': sourcePeopleDetails },
  actions: {
    solidPeopleSetEditMode(editing) {
      this.runtime.solidPeopleEditing = editing;
      this.data.solidPeopleEditMode = { 'aria-pressed': String(editing) };
      this.data.solidPeopleEditLabel = editing ? 'done' : 'edit';
      if (editing && !this.runtime.selected) {
        this.runtime.host?.notify('Choose a person or organisation to edit.');
      }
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
          if (book) {
            this.actions.solidPeopleSyncBook(book);
          }
          else {
            this.actions.solidPeoplePendingStatus();
            this.actions.solidPeopleSyncLocalStore();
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
      // A failed save keeps its draft: Done must not forget that edit.
      const failed = (this.runtime.solidPeopleFailedSaves ||= new Set());
      const pending = this.runtime.solidPeoplePendingSaves || new Map();
      for (const [key, save] of pending) {
        this.runtime.solidPeopleSaveQueue = (
          this.runtime.solidPeopleSaveQueue || Promise.resolve()
        )
          .then(save)
          .then(() => failed.delete(key))
          .catch((error) => {
            failed.add(key);
            this.runtime.host.message(error);
          });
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
    // After Done everything is saved, so the remembered draft is forgotten.
    // Organisations are saved on Done, not by a field save, so a change to
    // them alone would otherwise leave the draft to return at the next edit.
    // A draft whose field save failed is kept for a retry.
    solidPeopleForgetSavedDraft(source, scope) {
      const origin = source.book?.url || '';
      const id = source.node.id;
      if (
        this.runtime.solidPeopleFailedSaves?.has(
          JSON.stringify([scope, origin, id])
        )
      ) {
        return;
      }
      const key = scope + ':draft:' + JSON.stringify([origin, id]);
      this.runtime.solidPeopleDraftWrites?.delete(key);
      try {
        localStorage.removeItem(key);
      }
      catch {}
    },
    solidPeopleClearDraft(origin, id) {
      const prefix = this.actions.solidPeopleFilterKey();
      const draftKey = prefix + ':draft:' + JSON.stringify([origin || '', id]);
      this.runtime.solidPeopleDraftWrites?.delete(draftKey);
      this.runtime.solidPeoplePendingSaves?.delete(
        JSON.stringify([prefix, origin || '', id])
      );
      try {
        localStorage.removeItem(draftKey);
      }
      catch {}
      this.runtime.solidPeopleEditingSource = null;
      if (this.runtime.profile.subject?.id === id) {
        this.actions.profileCancelEdit?.();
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
      this.actions.solidPeopleSyncLocalStore();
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
      const unsafeWrites = this.api.unsafeDocuments(plan).length > 0;
      if (unsafeWrites && !(await this.actions.solidPeopleAllowUnsafeWrites())) {
        return;
      }
      await this.api.confirmBookChange(book, plan, session, { unsafeWrites });
      if (
        scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected
      ) {
        this.actions.refreshPeople();
        await this.actions.selectContact(selected);
      }
    },
    async solidPeopleSyncLocalStore() {
      const session = this.runtime.host?.session;
      if (
        !this.runtime.solidPeopleStoreSynced ||
        !this.runtime.store ||
        !navigator.onLine ||
        !session ||
        session.disconnected
      ) {
        return;
      }
      try {
        await session.perform(() => this.runtime.store.sync());
      }
      catch (error) {
        if (session === this.runtime.host?.session) {
          this.runtime.host.notify(
            'Saved on this device. ' + (error?.message || String(error)),
            { persistent: true }
          );
        }
      }
    },
    async solidPeopleSyncBook(book) {
      const session = this.runtime.host.session;
      const offlineNotified = (this.runtime.solidPeopleOfflineNotified ||=
        new Set());
      if (
        !navigator.onLine ||
        !session ||
        session.disconnected ||
        session.webId !== book.owner
      ) {
        const shouldNotify = !offlineNotified.has(book.url);
        offlineNotified.add(book.url);
        this.actions.solidPeoplePendingStatus({ notify: shouldNotify });
        return;
      }
      offlineNotified.delete(book.url);
      let firstError = null;
      const failedIds = [];
      for (const [id, pending] of [...book.pendingCards]) {
        if (pending.indexed) {
          continue;
        }
        try {
          let synced = await book.syncCard(id, session);
          while (
            !synced &&
            book.pendingCards.has(id) &&
            !book.pendingCards.get(id).indexed
          ) {
            synced = await book.syncCard(id, session);
          }
        }
        catch (error) {
          failedIds.push(id);
          if (!firstError) {
            firstError = error;
          }
        }
      }
      if (firstError && session === this.runtime.host.session) {
        this.runtime.host.notify(
          'Pending on this device. ' + firstError.message,
          {
            persistent: true,
            action: failedIds.length
              ? {
                  label: 'Reload from Pod',
                  run: () =>
                    this.runtime.host.run(() =>
                      this.actions.solidPeopleReloadBookCards(book, failedIds)
                    )
                }
              : null
          }
        );
      }
      this.actions.solidPeoplePendingStatus();
    },
    async solidPeopleReloadBookCards(book, ids) {
      const session = this.runtime.host.requireSession();
      if (session.webId !== book.owner) {
        return;
      }
      this.runtime.host.notify('Reloading from your Pod…', { progress: true });
      try {
        for (const id of ids) {
          const url = id.split('#')[0];
          await book.cache('draft:' + url).save('');
          book.pendingCards.delete(id);
          this.actions.solidPeopleClearDraft?.(book.url, id);
        }
        await book.open(session);
        await book.loadCachedCards();
        this.actions.refreshPeople();
        if (this.runtime.selected) {
          await this.actions.selectContact(this.runtime.selected);
        }
        this.runtime.host.notify('Reloaded from your Pod.');
      }
      catch (error) {
        this.runtime.host.clearProgress();
        throw error;
      }
    },
    solidPeoplePendingStatus({ notify = false } = {}) {
      const entries =
        this.runtime.solidPeopleSources?.get(this.runtime.selected) || [];
      const pending = entries.filter((entry) =>
        entry.book?.pendingCards.has(entry.node.id)
      );
      const summary = pending
        .map((entry) => 'Pending on this device · ' + entry.label)
        .join(' · ');
      const review = pending.find(
        (entry) => entry.book.pendingCards.get(entry.node.id).indexed
      );
      this.runtime.solidPeopleReview = review;
      this.data.solidPeopleReviewButton = { hidden: review ? null : '' };
      if (notify && summary) {
        this.runtime.host?.notify(summary);
      }
    },
    async swb_deleteLinked(id, book = this.runtime.linkedBook) {
      if (!book) {
        return;
      }
      const activeBook = () => this.actions.solidPeopleAllBooks().includes(book);
      const session = this.runtime.host.requireSession();
      this.runtime.host.notify('Checking contact…', { progress: true });
      let plan;
      try {
        plan = await this.api.prepareBookChange(book, id, {}, session, {
          deleting: true
        });
      }
      finally {
        this.runtime.host.clearProgress();
      }
      if (!activeBook() || id !== this.runtime.selected) {
        return;
      }
      const node = book.cards.get(id) || book.members.get(id);
      const label = node ? this.api.profileLabel(node) : 'this contact';
      const groupNames = plan.groups
        .map((group) => group.name)
        .filter(Boolean);
      const accepted = await this.actions.solidConfirm({
        context: 'People',
        title: 'delete contact',
        message: 'Delete “' + label + '”?',
        detail: groupNames.length
          ? 'Also removes them from: ' + groupNames.join(', ') + '.'
          : '',
        confirmLabel: 'Delete',
        cancelLabel: 'Keep',
        danger: true
      });
      if (
        !accepted ||
        !activeBook() ||
        id !== this.runtime.selected ||
        session !== this.runtime.host.session
      ) {
        return;
      }
      const unsafeWrites = this.api.unsafeDocuments(plan).length > 0;
      if (unsafeWrites && !(await this.actions.solidPeopleAllowUnsafeWrites())) {
        return;
      }
      this.runtime.host.notify('Deleting contact…', { progress: true });
      try {
        await this.api.confirmBookChange(book, plan, session, {
          unsafeWrites
        });
      }
      catch (error) {
        this.runtime.host.clearProgress();
        throw error;
      }
      if (activeBook()) {
        this.actions.solidPeopleClearDraft?.(book.url, id);
        this.actions.solidPeopleSetEditMode(false);
        this.actions.refreshPeople();
        this.actions.selectContact(null);
        this.runtime.host.notify('Contact deleted.');
      }
      else {
        this.runtime.host.clearProgress();
      }
    },
    // Some Pods give no version information (ETag) and accept no N3 Patch
    // for a document, so a write cannot check that nobody changed it in the
    // meantime. Ask once per session whether such unsafe writes may go ahead.
    async solidPeopleAllowUnsafeWrites() {
      const session = this.runtime.host.session;
      if (session && this.runtime.solidPeopleUnsafeWritesAllowed === session) {
        return true;
      }
      const accepted = await this.actions.solidConfirm({
        context: 'People',
        title: 'save without checks?',
        message:
          'Your Pod does not tell People which version of a document it ' +
          'has, so People cannot check that nobody else changed it first.',
        detail:
          'If you continue, a change made elsewhere at the same time can be ' +
          'overwritten. People will not ask again until you reload or sign ' +
          'in again.',
        confirmLabel: 'Continue',
        cancelLabel: 'Cancel'
      });
      if (accepted) {
        this.runtime.solidPeopleUnsafeWritesAllowed = session;
      }
      return accepted;
    },
    async deleteContact(id) {
      this.actions.solidPeopleClearDraft?.('', id);
      this.actions.solidPeopleSetEditMode(false);
      await this.runtime.store.collection.delete(id);
      this.actions.refreshPeople();
      this.actions.selectContact(null);
      await this.actions.solidPeopleSyncLocalStore();
      this.runtime.host.notify('Contact deleted.');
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
      this.runtime.host.notify('Synchronizing contacts…', { progress: true });
      try {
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
          this.runtime.host.clearProgress();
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
          else {
            this.runtime.host.clearProgress();
          }
          return;
        }
        await this.runtime.store.connect(session, this.runtime.contactsResource);
        this.runtime.solidPeopleStoreSynced = true;
        this.actions.refreshPeople();
        if (this.runtime.selected) {
          this.actions.selectContact(this.runtime.selected);
        }
        this.runtime.host.notify('Contacts synchronized with Solid.');
      }
      catch (error) {
        this.runtime.host.clearProgress();
        throw error;
      }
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
      this.actions.solidPeopleForgetSavedDraft(source, scope);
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
      if (sources.length !== 1) {
        return;
      }
      const source = sources[0];
      if (source.book?.canEdit(source.node.id) === false) {
        return;
      }
      if (id && source.book) {
        return this.runtime.host.run(() =>
          this.actions.swb_deleteLinked(source.node.id, source.book)
        );
      }
      if (id) {
        return this.runtime.host.run(async () => {
          const label = this.api.profileLabel(source.node);
          const accepted = await this.actions.solidConfirm({
            context: 'People',
            title: 'delete contact',
            message: 'Delete “' + label + '”?',
            confirmLabel: 'Delete',
            cancelLabel: 'Keep',
            danger: true
          });
          if (accepted && id === this.runtime.selected) {
            await this.actions.deleteContact(id);
          }
        });
      }
    },
    sync() {
      return this.runtime.host.run(this.actions.synchronizeContacts, {
        network: true
      });
    }
  }
};
