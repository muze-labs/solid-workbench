import card from '../person.html?template' with { type: 'text' };

export const solidPeopleEditor = {
  events: {
    solidPeopleWriteMenuToggle: {
      target() {
        return this.container.querySelector('#solid-people-write-menu');
      },
      type: 'toggle',
      action: 'solidPeoplePlaceWriteMenu'
    },
    solidPeopleWriteMenuResize: {
      target() {
        return window.visualViewport || window;
      },
      type: 'resize',
      action: 'solidPeoplePlaceWriteMenu'
    },
    solidPeopleWriteMenuPageScroll: {
      target() {
        return this.container.closest('.solid-people-page-scroll');
      },
      type: 'scroll',
      action: 'solidPeoplePlaceWriteMenu'
    },
    solidPeopleWriteMenuDetailScroll: {
      target() {
        return this.container.querySelector('.swb-contact-details');
      },
      type: 'scroll',
      action: 'solidPeoplePlaceWriteMenu'
    }
  },
  behaviors: {
    solidPeopleEditKeys(form) {
      const keydown = (event) => {
        if (event.isComposing || event.altKey || event.metaKey) {
          return;
        }
        const input = event.target;
        const line = input.closest('.contact-edit-line');
        if (!line) {
          return;
        }
        if (input.tagName === 'SELECT') {
          if (event.key === 'Enter') {
            event.preventDefault();
            line.querySelector('input, textarea')?.focus();
          }
          return;
        }
        if (input.tagName !== 'INPUT') {
          return;
        }
        const section = line.closest('.contact-edit-group');
        if (event.key === 'Enter' && !event.ctrlKey) {
          const add = section.querySelector(
            '[data-simply-command=solidPeopleAddValue], [data-simply-command=solidPeopleAddProperty]'
          );
          if (add) {
            event.preventDefault();
            add.click();
          }
        }
        else if (event.key === 'Backspace' && !input.value) {
          const remove = line.querySelector(
            '[data-simply-command=solidPeopleRemoveValue], [data-simply-command=solidPeopleRemoveProperty]'
          );
          if (remove) {
            event.preventDefault();
            remove.click();
          }
        }
        else if (
          ['ArrowUp', 'ArrowDown'].includes(event.key) &&
          input.getAttribute('role') !== 'combobox'
        ) {
          const inputs = [
            ...section.querySelectorAll('input.contact-edit-value')
          ];
          const next =
            inputs[
              inputs.indexOf(input) + (event.key === 'ArrowDown' ? 1 : -1)
            ];
          if (next) {
            event.preventDefault();
            next.focus();
          }
        }
      };
      form.addEventListener('keydown', keydown);
      return () => form.removeEventListener('keydown', keydown);
    }
  },
  templates: { 'solid-people-card': card },
  actions: {
    solidPeoplePlaceWriteMenu() {
      const menu = this.container.querySelector('#solid-people-write-menu');
      if (!menu.matches(':popover-open')) {
        return;
      }
      const button = this.container.querySelector(
        '[popovertarget=solid-people-write-menu]'
      );
      // Reuse the suite's viewport placement: CSS anchor positioning can
      // leave this nested, scrolling popup offscreen in Firefox.
      this.data.solidPeopleWriteMenuPlacement = {
        style: this.actions.solidToolbarPlacement(
          menu,
          button.getBoundingClientRect()
        )
      };
    },
    solidPeopleEditRows(values) {
      this.actions.solidPeopleSetEditMode(true);
      this.data.solidPeoplePhotoLabel = values.photos
        ? 'change photo'
        : 'add photo';
      this.data.solidPeopleContactGroups = [
        'phone',
        'email',
        'website'
      ].map((id) => ({
        id,
        label: id,
        add: 'add ' + id,
        otherValues: this.data.solidPeopleOtherValues?.[id] || '',
        rows: values[id]
          .split('\n')
          .filter(Boolean)
          .map((value) => this.actions.solidPeopleValueRow(id, value))
      }));
      this.actions.solidPeopleShowOrganizationRows(values);
    },
    solidPeopleValueRow(field, value) {
      return {
        id: crypto.randomUUID(),
        value,
        label: field === 'webId' ? 'same as' : field,
        kind: this.api.contactKind(this.runtime.profile.subject, field, value),
        kindControl: {
          hidden: ['website', 'webId'].includes(field) ? '' : null
        },
        input: {
          value,
          type: field === 'phone' ? 'tel' : field === 'email' ? 'email' : 'url',
          inputmode:
            field === 'phone' ? 'tel' : field === 'email' ? 'email' : 'url'
        },
        remove: { 'aria-label': 'Remove ' + field }
      };
    },
    solidPeopleSaveValues(group) {
      this.actions.profileUpdateDraft(
        group.id,
        group.rows.map((row) => row.value).join('\n')
      );
    }
  },
  commands: {
    async cancelProfile() {
      const source = this.runtime.solidPeopleEditingSource;
      if (!source || this.runtime.profile.saving) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const key =
        scope +
        ':draft:' +
        JSON.stringify([source.book?.url || '', source.node.id]);
      this.runtime.solidPeopleDraftWrites.delete(key);
      this.runtime.solidPeoplePendingSaves?.delete(
        JSON.stringify([scope, source.book?.url || '', source.node.id])
      );
      localStorage.removeItem(key);
      this.actions.profileCancelEdit();
      await this.actions.selectContact(this.runtime.selected);
    },
    solidPeopleContactKind(input, id) {
      for (const group of this.data.solidPeopleContactGroups) {
        const row = group.rows.find((row) => row.id === id);
        if (row) {
          row.kind = input.value;
          this.api.profile.onChange();
          return;
        }
      }
    },
    saveProfile(form) {
      for (const field of this.api.profile.fields) {
        const input = form.elements.namedItem(field.name);
        if (
          input &&
          input.value !== this.runtime.profile.draftValues[field.name]
        ) {
          this.actions.profileUpdateDraft(field.name, input.value);
        }
      }
      return this.commands.call('solidPeopleDone');
    },
    editProfile() {
      const entry = this.runtime.solidPeopleEditingSource;
      if (this.runtime.profile.saving) {
        return;
      }
      if (!entry) {
        this.data.solidPeopleDestinationChoices =
          this.data.solidPeopleWriteSource;
        return this.actions.solidOpenDialog(
          this.container.querySelector('.solid-people-destination-dialog')
        );
      }
      const selected = this.runtime.selected;
      this.runtime.widget.show(entry.node, {
        editable: true,
        showEditButton: false,
        sourceLabel: entry.label,
        onSave: (edits) =>
          this.actions.saveContact(entry.node.id, edits, entry.book, selected)
      });
      const definitions = [
        ...this.api.profile.fields,
        ...this.actions.solidPeopleKnownProperties()
      ];
      const values = this.api.readProfile(entry.node, definitions);
      const otherValues = {};
      for (const field of definitions) {
        const lines = [];
        for (const other of this.runtime.solidPeopleEditSources.values()) {
          if (!other.node || other === entry) {
            continue;
          }
          let value = this.api.readProfile(other.node, definitions)[
            field.name
          ];
          // An identifier saved as an organisation name by an earlier
          // build is not a name; it is not offered.
          if (field.name === 'organization') {
            value = value
              .split('\n')
              .filter((name) => !/^(urn:|https?:\/\/)/iu.test(name.trim()))
              .join('\n');
          }
          if (value && value !== values[field.name]) {
            lines.push(value + ' · ' + other.label);
          }
        }
        otherValues[field.name] = [...new Set(lines)].join('\n');
      }
      this.data.solidPeopleOtherValues = otherValues;
      this.runtime.solidPeopleRestoringDraft = true;
      try {
        this.actions.profileBeginEdit();
        this.actions.solidPeopleResumeDraft(entry.book?.url, entry.node.id);
      }
      finally {
        this.runtime.solidPeopleRestoringDraft = false;
      }
      this.binding.whenIdle().then(() => {
        if (
          selected === this.runtime.selected &&
          entry === this.runtime.solidPeopleEditingSource &&
          this.data.profile.formVisibility.hidden === null
        ) {
          this.container
            .querySelector('.solid-people-editor [name=name]')
            ?.focus();
        }
      });
    },
    async solidPeopleChooseWriteSource(input) {
      this.actions.solidPeopleRememberDraft();
      this.actions.solidPeopleFlushDrafts();
      const entry = this.runtime.solidPeopleEditSources.get(input.value);
      if (
        !entry ||
        (entry.node && entry.book?.canEdit(entry.node.id) === false)
      ) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const selected = this.runtime.selected;
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        selected === this.runtime.selected;
      await this.actions.solidPeopleFlushSaves();
      if (!current()) {
        return;
      }
      if (!entry.node) {
        const source = this.runtime.profile.subject;
        const identity = this.runtime.selected;
        const kind =
          this.actions.contactRow(source).kind === 'organisation'
            ? 'Organization'
            : 'Individual';
        this.runtime.newContactKey = crypto.randomUUID();
        const id = await this.actions.addContact(
          this.api.profileLabel(source),
          kind,
          entry.book,
          false
        );
        if (!current()) {
          return;
        }
        if (entry.book) {
          await entry.book.stageCard(id, { personIdentity: identity });
          entry.node = await entry.book.card(id, null);
        }
        else {
          entry.node = this.runtime.store.collection.get(id);
          this.api.applyPersonIdentity(entry.node, identity);
          await this.runtime.store.collection.save(entry.node);
        }
        this.actions.refreshPeople();
      }
      if (!current()) {
        return;
      }
      this.runtime.solidPeopleEditingSource = entry;
      for (const row of this.data.solidPeopleWriteSource) {
        row.option.selected = row.option.value === input.value ? '' : null;
        row.option['aria-current'] =
          row.option.value === input.value ? 'true' : null;
      }
      input.closest('[popover]')?.hidePopover();
      this.commands.call('editProfile');
    },
    async solidPeopleConfirmDestination(form) {
      await this.commands.call(
        'solidPeopleChooseWriteSource',
        form.elements.destination
      );
      await this.actions.solidCloseDialog(form.closest('dialog'));
    },
    solidPeopleRemovePhoto() {
      const remaining = this.runtime.profile.draftValues.photos
        .split('\n')
        .filter(Boolean)
        .slice(1);
      this.actions.profileUpdateDraft('photos', remaining.join('\n'));
      this.data.solidPeoplePhotoLabel = remaining.length
        ? 'change photo'
        : 'add photo';
      const next = remaining[0];
      const cached = next ? this.runtime.solidPeoplePhotos?.get(next) : null;
      this.data.profile.portrait = cached
        ? { src: cached, hidden: null }
        : { src: null, hidden: '' };
      if (next && !cached) {
        this.actions.solidPeopleLoadPhoto?.(next);
      }
    },
    async solidPeopleEditPhoto() {
      const host = this.runtime.host;
      if (this.data.profile.linkActions.hidden !== null) {
        host.message('Connect through Workbench to choose a photo from Files.');
        return;
      }
      const subject = this.runtime.profile.subject;
      const owner = host.selectedWebId;
      const api = this.api.profile;
      try {
        const provider = api.launchUrl(
          new URL('../files/', location.href).href,
          { webId: owner }
        );
        const book =
          this.runtime.solidPeopleEditingSource?.book ||
          this.runtime.linkedBook;
        const request = {
          mode: 'open',
          accept: [...api.photoMediaTypes],
          defaultFolder: 'pictures'
        };
        if (book?.url) {
          const bookFolder = new URL('./', book.url).href;
          const storage = host.session?.storage?.[0] || '';
          const isRoot =
            (storage && bookFolder === storage) ||
            new URL(bookFolder).pathname === '/';
          if (!isRoot) {
            request.folder = bookFolder;
          }
        }
        const result = await host.muzeSolidUiInvoke(
          api.browseCapability,
          provider,
          request,
          'Choose a profile photo'
        );
        if (
          subject !== this.runtime.profile.subject ||
          owner !== host.selectedWebId ||
          this.data.profile.formVisibility.hidden !== null
        ) {
          return;
        }
        const url = api.selectionUrl(result);
        const remaining = this.runtime.profile.draftValues.photos
          .split('\n')
          .filter(Boolean)
          .slice(1);
        this.actions.profileUpdateDraft(
          'photos',
          [...new Set([url, ...remaining])].join('\n')
        );
        this.data.solidPeoplePhotoLabel = 'change photo';
        const cached = this.runtime.solidPeoplePhotos?.get(url);
        if (cached) {
          this.data.profile.portrait = { src: cached, hidden: null };
        }
        else {
          this.actions.solidPeopleLoadPhoto?.(url, { reportError: true });
        }
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          host.message(error);
        }
      }
    },
    async solidPeopleAddValue(button, id) {
      const group = this.data.solidPeopleContactGroups.find(
        (item) => item.id === id
      );
      group.rows = [...group.rows, this.actions.solidPeopleValueRow(id, '')];
      await this.binding.whenIdle();
      const inputs = button.closest('section').querySelectorAll('input');
      inputs[inputs.length - 1]?.focus();
    },
    solidPeopleContactValue(input, id) {
      for (const group of this.data.solidPeopleContactGroups) {
        const row = group.rows.find((item) => item.id === id);
        if (row) {
          row.value = input.value;
          row.input.value = input.value;
          this.actions.solidPeopleSaveValues(group);
          return;
        }
      }
    },
    async solidPeopleRemoveValue(button, id) {
      const section = button.closest('section');
      for (const group of this.data.solidPeopleContactGroups) {
        const index = group.rows.findIndex((item) => item.id === id);
        if (index !== -1) {
          group.rows = group.rows.filter((item) => item.id !== id);
          this.actions.solidPeopleSaveValues(group);
          await this.binding.whenIdle();
          const next =
            section.querySelectorAll('input')[index] ||
            section.querySelector('.contact-edit-add');
          next?.focus();
          return;
        }
      }
    }
  }
};
