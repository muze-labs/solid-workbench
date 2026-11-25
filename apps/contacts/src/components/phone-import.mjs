import template from '../phone-import.html' with { type: 'text' };

export const swbPhoneImport = {
  templates: { 'swb-phone-import': template },
  commands: {
    swb_openImport() {
      if (this.runtime.widget.draft()) {
        this.runtime.host.message(
          'Finish editing the contact before importing.'
        );
        return;
      }
      const dialog = this.container.querySelector('.swb-phone-import');
      dialog.querySelector('form').reset();
      this.data.swb_importStatus = '';
      this.data.swb_importRows = [];
      this.runtime.importCards = [];
      this.runtime.importAttempt = (this.runtime.importAttempt || 0) + 1;
      this.runtime.importKey = this.runtime.collectionKey;
      this.runtime.importBook = this.runtime.linkedBook;
      const destination = dialog.querySelector('[name="destination"]');
      destination.value = this.runtime.importBook ? 'linked' : 'device';
      this.data.swb_importLinkedOption = {
        disabled: this.runtime.importBook ? null : ''
      };
      this.data.swb_importLinkedLabel =
        this.runtime.importBook?.url ||
        'Open a SolidOS book in Contacts to import there';
      return this.actions.solidOpenDialog(dialog);
    },
    async swb_previewImport(input) {
      const file = input.files[0];
      const attempt = ++this.runtime.importAttempt;
      this.runtime.importCards = [];
      this.data.swb_importRows = [];
      this.data.swb_importStatus = '';
      if (!file) {
        return;
      }
      try {
        const cards = await this.api.parsePhoneContacts(await file.text());
        if (
          this.runtime.importAttempt === attempt &&
          input.closest('dialog').open &&
          this.runtime.importKey === this.runtime.collectionKey
        ) {
          this.runtime.importCards = cards;
          this.actions.swb_importPreview(input.form);
        }
      }
      catch (error) {
        if (this.runtime.importAttempt === attempt) {
          this.data.swb_importStatus = error.message;
        }
      }
    },
    swb_importDestination(select) {
      this.actions.swb_importPreview(select.form);
    },
    async swb_saveImport(form) {
      if (
        this.runtime.importing ||
        this.runtime.importKey !== this.runtime.collectionKey
      ) {
        return;
      }
      const chosen = Array.from(
        form.querySelectorAll('[name="include"]'),
        (checkbox) => checkbox.checked
      );
      const rows = this.runtime.importCards.filter((_row, i) => chosen[i]);
      if (!rows.length) {
        this.data.swb_importStatus = 'Select at least one contact.';
        return;
      }
      const linked = form.elements.destination.value === 'linked';
      const book = this.runtime.importBook;
      const store = this.runtime.store;
      const key = this.runtime.importKey;
      const dialog = form.closest('dialog');
      let saved = 0,
        existing = 0;
      this.runtime.importing = true;
      this.data.swb_importBusy = { disabled: '' };
      try {
        for (const row of rows) {
          if (
            this.runtime.collectionKey !== key ||
            !dialog.open ||
            (linked && book !== this.runtime.linkedBook)
          ) {
            throw new Error('contacts: The import destination changed.');
          }
          const result = linked
            ? await this.api.importLinkedCard(
                book,
                row,
                this.runtime.host.requireSession()
              )
            : await this.api.importDeviceCard(store, row);
          if (result.added) {
            saved++;
          }
          else {
            existing++;
          }
        }
        if (linked) {
          await book.open(this.runtime.host.session);
        }
        if (this.runtime.collectionKey === key) {
          this.actions.refreshPeople();
          await this.actions.solidCloseDialog(dialog);
          this.runtime.host.notify(
            saved +
              (saved === 1 ? ' contact imported.' : ' contacts imported.') +
              (existing ? ' Already in this book: ' + existing + '.' : '')
          );
        }
      }
      catch (error) {
        this.data.swb_importStatus = saved + ' completed. ' + error.message;
        this.actions.refreshPeople();
      }
      finally {
        this.runtime.importing = false;
        this.data.swb_importBusy = { disabled: null };
      }
    }
  },
  actions: {
    swb_importPreview(form) {
      const linked = form.elements.destination.value === 'linked';
      const book = this.runtime.importBook;
      const contacts =
        linked && book
          ? [...book.members.values()].map(
              (person) => book.cards.get(person.id) || person
            )
          : this.runtime.store.collection.list();
      const names = new Set(),
        emails = new Set(),
        keys = new Set();
      const normalize = (text) => text.trim().toLowerCase();
      for (const contact of contacts) {
        const profile = this.api.readProfile(contact);
        names.add(normalize(profile.name));
        profile.email
          .split('\n')
          .filter(Boolean)
          .forEach((email) => emails.add(normalize(email)));
      }
      this.data.swb_importRows = this.runtime.importCards.map((row) => {
        const duplicate =
          keys.has(row.key) ||
          names.has(normalize(row.label)) ||
          row.emails.some((email) => emails.has(email));
        keys.add(row.key);
        names.add(normalize(row.label));
        row.emails.forEach((email) => emails.add(email));
        return {
          label: row.label,
          info: row.summary,
          selected: !duplicate,
          warning: [
            duplicate && 'Possible duplicate',
            row.skipped && 'Skipped fields or labels: ' + row.skipped
          ]
            .filter(Boolean)
            .join('. ')
        };
      });
      this.data.swb_importStatus = this.runtime.importCards.length
        ? 'Review the selected contacts before importing.'
        : '';
    }
  }
};
