import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import styles from './contact-list.css' with { type: 'text' };
import sourceContactsList from '../list.html?template' with { type: 'text' };

import toolbar from '../toolbar.html?template' with { type: 'text' };

export const contactList = {
  styles: { 'swb-contact-list': styles },
  templates: { 'contacts-list': sourceContactsList, 'solid-people-toolbar': toolbar },
  behaviors: {
    solidPeopleSearchKeys(input) {
      const dismiss = (event) => {
        if (event.key !== 'Escape' || event.isComposing) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const bar = input.closest('.solid-people-actions');
        const button = bar.querySelector('[aria-controls]');
        this.actions.solidPeopleToggleSearch(button);
      };
      input.addEventListener('keydown', dismiss);
      return () => input.removeEventListener('keydown', dismiss);
    }
  },
  actions: {
    solidPeopleSetSearchOpen(picker, open) {
      const field = picker ? 'solidPeoplePickerSearch' : 'solidPeopleSearch';
      this.data[field] = {
        hidden: open ? null : '',
        'aria-expanded': String(open)
      };
    },
    async solidPeopleToggleSearch(button) {
      const bar = button.closest('.solid-people-actions');
      const input = bar.querySelector('input[type="search"]');
      const picker = Boolean(bar.closest('.swb-recipient-picker'));
      const state = picker
        ? this.data.solidPeoplePickerSearch
        : this.data.solidPeopleSearch;
      const open = state['aria-expanded'] !== 'true';
      if (open) {
        if (!picker) {
          this.container.querySelector('.swb-contacts-list').scrollIntoView({
            block: 'nearest', inline: 'start', behavior: 'instant'
          });
        }
        this.actions.solidPeopleSetSearchOpen(picker, true);
        await this.binding.whenIdle();
        if (input.checkVisibility()) {
          input.focus();
        }
        return;
      }

      // Moving focus commits the native change event before clearing the filter.
      button.focus();
      if (picker) {
        this.data.peopleModel.state.options.recipientSearch = '';
      }
      else {
        this.actions.setSearch('');
      }
      this.actions.solidPeopleSetSearchOpen(picker, false);
    },
    initializeList() {
      this.actions.solidPeopleSetSearchOpen(false, false);
      this.actions.solidPeopleSetSearchOpen(true, false);
      const model = simply.model({
        data: [],
        options: { search: '', recipientSearch: '', pickingRecipient: false }
      });
      const owner = this;
      model.addEffect(function (input) {
        return simply.effect(() => {
          const options = this.state.options;
          const search = options.pickingRecipient
            ? options.recipientSearch
            : options.search;
          return owner.actions.filterPeople(input.current, search);
        });
      });
      this.data.peopleModel = model;
      this.runtime.emptyListEffect = simply.effect(() => {
        const people = model.view.current;
        this.data.empty = people.length
          ? ''
          : model.state.data.length
            ? 'No matching contacts.'
            : 'No contacts yet.';
        const groups = new Map();
        for (const person of people) {
          const letter = person.letter;
          if (!groups.has(letter)) {
            groups.set(letter, {
              letter, people: [],
              toggle: { 'aria-label': 'Show letter index from ' + letter }
            });
          }
          groups.get(letter).people.push(person);
        }
        this.data.swb_letterGroups = [...groups.values()];
        const alphabet = new Set(['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...groups.keys()]);
        this.data.solidPeopleIndexTiles = Array.from(alphabet, letter => ({
          letter,
          tile: groups.has(letter)
            ? { disabled: null, 'aria-disabled': null, 'aria-label': 'Jump to ' + letter }
            : { disabled: '', 'aria-disabled': 'true', 'aria-label': 'No contacts under ' + letter }
        }));
      });
    },
    filterPeople(rows, search) {
      return jaqt
        .from(rows)
        .where((row) => this.actions.matchesPerson(row, search))
        .orderBy({
          label: (left, right) => this.actions.comparePeople(left, right)
        })
        .toArray();
    },
    solidPeopleBookColour(book) {
      const books = [this.runtime.linkedBook, ...this.runtime.solidPeopleExtraBooks.values()];
      if (books.length < 2) {
        return { class: '' };
      }
      // Use named collection colours outside the blue interaction accent.
      const palette = ['teal', 'amber', 'violet', 'magenta', 'crimson',
        'emerald', 'orange', 'olive', 'pink', 'brown', 'lime', 'mauve'];
      const index = books.indexOf(book);
      return { class: index < 0 ? '' :
        'solid-collection-text solid-accent-' + palette[index % palette.length] };
    },
    solidPeopleRememberPhoto(url, blob) {
      const photos = this.runtime.solidPeoplePhotos;
      if (!photos.has(url)) {
        photos.set(url, URL.createObjectURL(blob));
        this.actions.refreshPeople();
      }
      this.data.profile.portrait = { src: photos.get(url), hidden: null };
    },
    solidPeopleClearPhotos() {
      for (const src of this.runtime.solidPeoplePhotos.values()) {
        URL.revokeObjectURL(src);
      }
      this.runtime.solidPeoplePhotos = new Map();
      this.data.profile.portrait = { src: null, hidden: '' };
    },
    refreshPeople() {
      const groups = this.api.groupPeople(this.actions.solidPeopleEntries());
      const sources = new Map();
      const rows = [];
      for (const group of groups) {
        const row = this.actions.contactRow(group[0].node);
        row.bookColour = this.actions.solidPeopleBookColour(group[0].book);
        sources.set(row.id, group);
        row.selection.href = this.actions.solidPeopleHref(row.id, group[0].book?.url || '');
        if (group.length > 1) {
          row.search = group.map((entry) => this.actions.contactRow(entry.node).search).join(' ');
        }
        rows.push(row);
      }
      this.runtime.solidPeopleSources = sources;
      this.data.peopleModel.state.data = rows;
      const extra = [...this.runtime.solidPeopleExtraBooks.values()];
      this.actions.solidPeopleShowBookFilters();
      this.data.swb_bookName = [this.runtime.linkedBook?.label || 'Device address book',
        ...extra.map((book) => book.label || book.url)].join(' · ');
      this.data.swb_recipientSource = this.data.swb_bookName;
      if (this.runtime.host.view && !this.runtime.host.task) {
        const workspace = this.runtime.host.workspaceContext?.title;
        const count = extra.length + 1;
        const books = count === 1 ? this.data.swb_bookName : count + ' address books';
        this.runtime.host.view.data.muzeSolidUiContext = [workspace, books].filter(Boolean).join(' · ');
      }
    },
    contactRow(node) {
      const label =
        this.api.contactListLabel?.(node) || this.api.profileLabel(node);
      const initial = [...label.trim().normalize('NFD')][0] || '#';
      const profile = this.api.readProfile(node);
      const name = profile.name || label;
      const words = name.trim().split(/[\s,]+/u).filter(Boolean);
      const ends = words.length > 1 ? [words[0], words.at(-1)] : words;
      const organization = [].concat(node.a || []).some(type =>
        (type.id || type) === 'http://www.w3.org/2006/vcard/ns#Organization');
      const photo = this.runtime.solidPeoplePhotos?.get(profile.photos?.split('\n')[0]);
      return {
        id: node.id,
        pictureClass: { class: 'solid-people-initials solid-row-picture' +
          (organization ? ' solid-row-picture-plain' : '') },
        kind: organization ? 'organisation' : 'person',
        portrait: { src: photo || null, hidden: photo ? null : '' },
        label,
        note: profile.organization || profile.role,
        initials: ends.map((word) => [...word][0]).join('').toLocaleUpperCase(),
        letter: /\p{L}/u.test(initial) ? initial.toLocaleUpperCase() : '#',
        selection: {
          href: this.actions.solidPeopleHref(node.id),
          'data-person-id': node.id,
          'aria-current': node.id === this.runtime.selected ? 'page' : null
        },
        search: [label, ...Object.values(profile)]
          .join(' ')
          .toLowerCase()
      };
    },
    setSearch(value) {
      this.data.peopleModel.state.options.search = value ?? '';
      return this.actions.publish();
    },
    async selectContact(id) {
      const selection = Symbol();
      this.runtime.solidPeopleSelection = selection;
      this.runtime.selected = id;
      this.data.visibility = { hidden: '' };
      this.data.solidPeopleSourceRows = [];
      this.runtime.solidPeopleEditSources = new Map();
      this.runtime.solidPeopleEditingSource = null;
      this.actions.solidPeoplePendingStatus();
      for (const person of this.data.peopleModel.state.data) {
        person.selection['aria-current'] = person.id === id ? 'page' : null;
      }
      const book = this.runtime.linkedBook;
      let node;
      let editable = true;
      let sourceLabel = book?.url || 'Your private address book';
      const key = this.runtime.collectionKey;
      let details = [];
      const current = () => selection === this.runtime.solidPeopleSelection &&
        key === this.runtime.collectionKey && book === this.runtime.linkedBook;
      if (id && this.runtime.solidPeopleSources.has(id)) {
        const { entries, missing } = await this.actions.solidPeopleReadCards(id);
        if (!current()) {
          return;
        }
        const multiple = this.runtime.solidPeopleSources.get(id).length > 1;
        editable = !multiple && entries[0].book === book && book?.canEdit(id) !== false;
        node = multiple ? (await this.api.mergedPerson(id, entries)).node : entries[0].node;
        if (!current()) {
          return;
        }
        sourceLabel = entries.map((entry) => entry.label).join(' · ');
        if (multiple || !editable) {
          details = entries.map((entry, index) => {
            const { node: source, label } = entry;
            const key = String(index);
            this.runtime.solidPeopleEditSources.set(key, entry);
            const definitions = [...this.api.profile.fields, ...this.actions.solidPeopleKnownProperties()];
            const values = this.api.readProfile(source, definitions);
            const addresses = this.api.profile.readAddresses(source);
            const fields = definitions
              .filter((field) => values[field.name])
              .map((field) => ({ label: field.label, value: values[field.name] }));
            for (const address of addresses) {
              fields.push({ label: 'Address', value: address.label });
            }
            const locked = entry.book?.canEdit(source.id) === false;
            return { colour: this.actions.solidPeopleBookColour(entry.book),
              label: locked ? label + ' · read only' : label, fields, key,
              edit: { hidden: locked ? '' : null }, check: { hidden: locked ? null : '' },
              editLabel: 'Edit ' + label };
          });
          for (const label of missing) {
            details.push({ label: label + ' · Unavailable offline', fields: [], edit: { hidden: '' }, check: { hidden: '' } });
          }
        }
        if (missing.length) {
          sourceLabel += ' · Unavailable offline: ' + missing.join(', ');
        }
        if (book || this.runtime.solidPeopleExtraBooks.size) {
          this.actions.refreshPeople();
        }
      }
      this.data.solidPeopleSourceRows = details;
      this.actions.solidPeoplePendingStatus();
      document.title = node
        ? this.api.profileLabel(node) + ' · People'
        : 'People';
      this.data.visibility = { hidden: node && editable ? null : '' };
      this.runtime.widget.show(node, {
        editable,
        showEditButton: false,
        sourceLabel,
        onSave: (edits) => this.actions.saveContact(id, edits)
      });
      if (node && editable) {
        this.actions.solidPeopleResumeDraft(book?.url, id);
      }
      return this.actions.publish();
    },
    publish() {
      return this.runtime.host.managed
        ?.publish()
        .catch((error) => this.runtime.host.message(error));
    },
    matchesPerson(row, search) {
      return row.search.includes(search.toLowerCase());
    },
    comparePeople(a, b) {
      return a.label.localeCompare(b.label);
    }
  },
  commands: {
    solidPeopleToggleSearch(button) {
      this.actions.solidPeopleToggleSearch(button);
    },
    solidPeopleIndex(button) {
      const list = button.closest('.solid-people-browser').querySelector('.swb-contacts-list');
      list.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' });
      const alphabet = list.querySelector('.swb-contacts-alphabet');
      const first = alphabet.querySelector('.swb-letter:not(:disabled)');
      if (first) {
        this.commands.call('swb_chooseLetter', first);
      }
    },
    async swb_chooseLetter(button) {
      const alphabet = button.closest('.swb-contacts-alphabet');
      const letter = button.textContent.trim();
      const open = this.data.swb_letterNavigation?.['data-index'] !== 'open';
      while (this.runtime.solidPeopleLetterTransition) {
        const previous = this.runtime.solidPeopleLetterTransition;
        previous.skipTransition();
        await previous.finished;
      }
      const show = async () => {
        this.data.swb_letterNavigation = { 'data-index': open ? 'open' : null };
        await this.binding.whenIdle();
        const selector = open ? '.solid-people-jump' : '.swb-letter';
        const heading = [...alphabet.querySelectorAll(selector)]
          .find(item => item.textContent.trim() === letter);
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      };
      const doc = alphabet.ownerDocument;
      const box = alphabet.closest('.swb-contacts-scroll, .solid-people-picker-scroll');
      if (!box || !doc.startViewTransition ||
          doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await show();
        return;
      }
      // Snapshot just the scrollport. The toolbar and open card stay still.
      box.style.viewTransitionName = 'solid-letter-list';
      doc.documentElement.dataset.solidLetters = open ? 'index' : 'list';
      try {
        const transition = doc.startViewTransition(show);
        // A skipped snapshot can reject ready while its UI update still succeeds.
        transition.ready.catch(() => {});
        this.runtime.solidPeopleLetterTransition = transition;
        await transition.finished;
      }
      finally {
        box.style.removeProperty('view-transition-name');
        delete doc.documentElement.dataset.solidLetters;
        this.runtime.solidPeopleLetterTransition = null;
      }
    },
    search(element) {
      this.actions.setSearch(element.value);
    }
  }
};
