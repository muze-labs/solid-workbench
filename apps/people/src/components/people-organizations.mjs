export const solidPeopleOrganizations = {
  behaviors: {
    solidPeopleOrganizationInput(input) {
      const finish = (event) => {
        // Choosing an existing entity or cancelling must not first create one
        // from the unfinished name. Other focus changes commit the field.
        const command = event.relatedTarget?.closest('[data-simply-command]')
          ?.dataset.simplyCommand;
        if (
          ['solidPeopleOfferOrganization', 'cancelProfile'].includes(command)
        ) {
          return;
        }
        this.runtime.host.run(this.actions.solidPeopleCommitOrganization);
      };
      input.addEventListener('focusout', finish);
      return () => input.removeEventListener('focusout', finish);
    }
  },
  actions: {
    async solidPeopleLoadMembers(id) {
      const scope = this.actions.solidPeopleFilterKey();
      const session = this.runtime.host.session;
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        session === this.runtime.host.session &&
        id === this.runtime.selected;
      const entries = this.actions
        .solidPeopleEntries()
        .filter((entry) => entry.book && !entry.book.cards.has(entry.node.id));
      this.data.solidPeopleMemberStatus = entries.length
        ? 'Looking for people in the available address books…'
        : '';
      let unavailable = 0;
      for (let start = 0; start < entries.length && current(); start += 4) {
        await Promise.all(
          entries.slice(start, start + 4).map(async (entry) => {
            try {
              await entry.book.card(
                entry.node.id,
                navigator.onLine && !session?.disconnected ? session : null
              );
            }
            catch (error) {
              unavailable++;
              if (error.code !== 'uncached' && current()) {
                this.runtime.host.message(error);
              }
            }
          })
        );
      }
      if (current()) {
        this.actions.refreshPeople();
        this.actions.solidPeopleRelationships(id);
        this.data.solidPeopleMemberStatus = unavailable
          ? 'Some cards are unavailable. This list may be incomplete.'
          : '';
      }
    },
    async solidPeopleCommitOrganization() {
      const source = this.runtime.solidPeopleEditingSource;
      const draft = this.runtime.widget.draft();
      if (!source || !draft || draft.subject !== source.node.id) {
        return;
      }
      const name = draft.values.organization?.trim();
      if (!name) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const store = this.runtime.store;
      const entries = this.actions.solidPeopleEntries();
      const key =
        scope +
        ':organization:' +
        JSON.stringify([source.book?.url || '', source.node.id, name]);
      const pending = (this.runtime.solidPeopleOrganizationSaves ||= new Map());
      if (pending.has(key)) {
        return pending.get(key);
      }
      const save = async () => {
        const person = source.book
          ? await source.book.card(source.node.id, null)
          : store.collection.get(source.node.id);
        const links = this.api.organizationLinks(person);
        const linked = entries.find(
          (entry) =>
            links.includes(entry.node.id) &&
            this.api.profileLabel(entry.node) === name
        );
        let id = linked?.node.id;
        if (!id) {
          // Persist the creation identity before either write. Reloading after
          // a failed link must resume the same card, not create another one.
          const state = new this.api.AppState();
          const saved = localStorage.getItem(key);
          if (saved) {
            state.restore({ turtle: saved });
          }
          let creationKey = state.read(this.api.apps + 'creationKey');
          if (!creationKey) {
            creationKey = crypto.randomUUID();
            state.set(this.api.apps + 'creationKey', creationKey);
            localStorage.setItem(key, state.snapshot().turtle);
          }
          if (source.book) {
            id = await source.book.createCard(
              this.api.newBookCard(name, 'Organization', creationKey)
            );
          }
          else {
            id = 'urn:uuid:' + creationKey;
            if (!store.collection.get(id)) {
              await store.collection.create({
                id,
                a: this.api.prefixes.vcard + 'Organization',
                vcard$fn: name,
                dcterms$modified: new Date().toISOString()
              });
            }
          }
        }
        await this.actions.solidPeopleStoreOrganization(
          source,
          id,
          name,
          store
        );
        if (scope === this.actions.solidPeopleFilterKey()) {
          this.actions.refreshPeople();
          if (source.book) {
            this.actions.solidPeopleSyncBook(source.book);
          }
        }
      };
      const operation = (
        this.runtime.solidPeopleSaveQueue || Promise.resolve()
      ).then(save);
      pending.set(key, operation);
      // Retain the normal save queue after a reported failure; the local
      // creation identity and draft remain available for an explicit retry.
      this.runtime.solidPeopleSaveQueue = operation.catch(() => {});
      try {
        await operation;
      }
      finally {
        pending.delete(key);
      }
    },
    async solidPeopleStoreOrganization(source, id, name, store) {
      const edits = { organization: name, organizationEntity: id };
      if (source.book) {
        await source.book.stageCard(source.node.id, edits);
      }
      else {
        const node = store.collection.get(source.node.id);
        this.api.applyProfileEdits(node, edits);
        this.api.applyOrganizationLink(node, id);
        await store.collection.save(node);
      }
    },
    async solidPeopleSaveOrganization(id, name) {
      const source = this.runtime.solidPeopleEditingSource;
      const scope = this.actions.solidPeopleFilterKey();
      await this.actions.solidPeopleStoreOrganization(
        source,
        id,
        name,
        this.runtime.store
      );
      if (source.book) {
        this.actions.solidPeopleSyncBook(source.book);
      }
      if (
        scope !== this.actions.solidPeopleFilterKey() ||
        source !== this.runtime.solidPeopleEditingSource
      ) {
        return;
      }
      this.actions.profileUpdateDraft('organization', name);
      this.actions.refreshPeople();
      this.actions.solidPeopleRelationships(this.runtime.selected);
      await this.actions.solidCloseDialog(
        this.container.querySelector('.solid-people-organization-dialog')
      );
    },
    solidPeopleRelationships(id) {
      const entries = this.actions.solidPeopleEntries();
      const sources = this.runtime.solidPeopleSources.get(id) || [];
      const ids = new Set(
        sources.flatMap((entry) => this.api.organizationLinks(entry.node))
      );
      const members = new Map();
      for (const entry of sources) {
        for (const member of this.api.organizationMembers(
          entry.node,
          entries
        )) {
          members.set(member.node.id, member);
        }
      }
      const rows = (selected) =>
        selected.map((entry) => ({
          label: this.api.profileLabel(entry.node),
          role: this.api.readProfile(entry.node).role,
          link: {
            href: this.actions.solidPeopleHref(
              entry.node.id,
              entry.book?.url || ''
            ),
            'data-person-id': entry.node.id
          }
        }));
      this.data.solidPeopleOrganizations = rows(
        entries.filter((entry) => ids.has(entry.node.id))
      );
      this.data.solidPeopleMembers = rows([...members.values()]);
      const organization = sources.some(
        (entry) => this.actions.contactRow(entry.node).kind === 'organisation'
      );
      this.data.solidPeopleMemberSection = {
        hidden: organization || members.size ? null : ''
      };
      this.data.solidPeopleMemberStatus =
        organization && !members.size
          ? 'No linked people in the loaded cards.'
          : '';
    }
  },
  commands: {
    async solidPeopleOfferOrganization() {
      const name = this.runtime.profile.draftValues.organization.trim();
      this.runtime.newContactKey = crypto.randomUUID();
      this.data.solidPeopleOrganizationName = name;
      this.data.solidPeopleOrganizationChoices = this.actions
        .solidPeopleEntries()
        .filter(
          (entry) => this.actions.contactRow(entry.node).kind === 'organisation'
        )
        .map((entry) => ({
          id: entry.node.id,
          label: this.api.profileLabel(entry.node)
        }));
      await this.actions.solidOpenDialog(
        this.container.querySelector('.solid-people-organization-dialog')
      );
    },
    solidPeopleSelectOrganization(_button, id) {
      return this.runtime.host.run(async () => {
        const entry = this.actions
          .solidPeopleEntries()
          .find((item) => item.node.id === id);
        if (entry) {
          await this.actions.solidPeopleSaveOrganization(
            id,
            this.api.profileLabel(entry.node)
          );
        }
      });
    },
    solidPeopleCreateOrganization() {
      return this.runtime.host.run(async () => {
        const source = this.runtime.solidPeopleEditingSource;
        const selected = this.runtime.selected;
        const name = this.data.solidPeopleOrganizationName;
        const id = await this.actions.addContact(
          name,
          'Organization',
          source.book,
          false
        );
        if (
          selected === this.runtime.selected &&
          source === this.runtime.solidPeopleEditingSource
        ) {
          await this.actions.solidPeopleSaveOrganization(id, name);
        }
      });
    }
  }
};
