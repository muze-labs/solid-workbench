import sourceContactsDetails from '../details.html' with { type: 'text' };

export const contactEditing = {
  templates: { 'contacts-details': sourceContactsDetails },
  actions: {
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
      this.actions.selectContact(node.id);
    },
    async saveContact(id, edits) {
      const book = this.runtime.linkedBook;
      if (book) {
        const current = this.api.readProfile(book.cards.get(id));
        if (
          ['name', 'webId'].some(
            (field) =>
              edits[field] !== undefined && edits[field] !== current[field]
          )
        ) {
          const session = this.runtime.host.requireSession();
          const plan = await this.api.prepareBookChange(
            book,
            id,
            edits,
            session
          );
          if (
            book !== this.runtime.linkedBook ||
            id !== this.runtime.selected
          ) {
            return;
          }
          if (plan.groups.length) {
            this.data.swb_affectedGroups = plan.groups;
            const dialog = this.container.querySelector('.swb-group-review');
            dialog.returnValue = '';
            const closed = new Promise((resolve) =>
              dialog.addEventListener('close', resolve, { once: true })
            );
            this.actions.solidOpenDialog(dialog);
            await closed;
            if (dialog.returnValue !== 'apply') {
              return;
            }
          }
          if (
            book !== this.runtime.linkedBook ||
            id !== this.runtime.selected ||
            session !== this.runtime.host.session
          ) {
            return;
          }
          await this.api.confirmBookChange(book, plan, session);
          if (book === this.runtime.linkedBook) {
            this.actions.refreshPeople();
            await this.actions.selectContact(id);
          }
          return;
        }
        const synced = await book.saveCard(
          id,
          edits,
          this.runtime.host.session
        );
        if (book === this.runtime.linkedBook) {
          this.actions.refreshPeople();
          await this.actions.selectContact(id);
          this.runtime.host.notify(
            synced
              ? 'Contact saved.'
              : 'Saved on this device. Reopen the card and save when connected to update the Pod.'
          );
        }
        return;
      }
      const node = this.runtime.store.collection.get(id);
      this.api.applyProfileEdits(node, edits);
      await this.runtime.store.collection.save(node);
      this.actions.refreshPeople();
      this.actions.selectContact(id);
      this.runtime.host.notify(
        'Saved on this device. Use Sync with Solid to synchronize.'
      );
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
          'contacts: Reopen Contacts for the selected WebID. Previous data is retained.'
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
          localStorage.setItem('solid-contacts.open-book:' + key, native);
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
