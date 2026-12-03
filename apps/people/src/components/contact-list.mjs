import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import styles from './contact-list.css' with { type: 'text' };
import sourcePeopleList from '../list.html?template' with { type: 'text' };

import toolbar from '../toolbar.html?template' with { type: 'text' };

export const solidPeopleList = {
  styles: { 'swb-contact-list': styles },
  templates: {
    'solid-people-list': sourcePeopleList,
    'solid-people-toolbar': toolbar
  },
  behaviors: {
    solidPeopleSearchKeys(input) {
      const dismiss = (event) => {
        if (event.key !== 'Escape' || event.isComposing) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const scope = input.closest('.solid-pane-end, .swb-recipient-picker');
        const button = scope.querySelector(
          '[data-simply-command=solidPeopleToggleSearch]'
        );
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
      const input = bar
        .closest('.solid-pane-end, .swb-recipient-picker')
        .querySelector('input[type="search"]');
      const picker = Boolean(bar.closest('.swb-recipient-picker'));
      const state = picker
        ? this.data.solidPeoplePickerSearch
        : this.data.solidPeopleSearch;
      const open = state['aria-expanded'] !== 'true';
      if (open) {
        if (!picker) {
          this.container.querySelector('.swb-people-list').scrollIntoView({
            block: 'nearest',
            inline: 'start',
            behavior: 'instant'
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
        this.data.solidPeopleResultCount =
          people.length + (people.length === 1 ? ' result' : ' results');
        this.data.empty = people.length
          ? ''
          : model.state.data.length
            ? 'No matching contacts.'
            : this.actions
                  .solidPeopleAllBooks()
                  .every((book) =>
                    this.runtime.solidPeopleHiddenBooks?.has(book?.url || '')
                  )
              ? 'No address books selected.'
              : 'No contacts yet.';
        const groups = new Map();
        for (const person of people) {
          const letter = person.letter;
          if (!groups.has(letter)) {
            groups.set(letter, {
              letter,
              people: [],
              toggle: { 'aria-label': 'Show letter index from ' + letter }
            });
          }
          groups.get(letter).people.push(person);
        }
        this.data.swb_letterGroups = [...groups.values()];
        const alphabet = new Set([
          '#',
          ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
          ...groups.keys()
        ]);
        this.data.solidPeopleIndexTiles = Array.from(alphabet, (letter) => ({
          letter,
          tile: groups.has(letter)
            ? {
                disabled: null,
                'aria-disabled': null,
                'aria-label': 'Jump to ' + letter
              }
            : {
                disabled: '',
                'aria-disabled': 'true',
                'aria-label': 'No contacts under ' + letter
              }
        }));
      });
    },
    filterPeople(rows, search) {
      return jaqt
        .from(rows)
        .where((row) => this.actions.matchesPerson(row, search))
        .orderBy({
          sortKey: (left, right) => this.actions.comparePeople(left, right)
        })
        .toArray();
    },
    solidPeopleBookColour(book) {
      const books = [
        this.runtime.linkedBook,
        ...this.runtime.solidPeopleExtraBooks.values()
      ];
      if (books.length < 2) {
        return { class: '' };
      }
      // Use named collection colours outside the blue interaction accent.
      const palette = [
        'teal',
        'amber',
        'violet',
        'magenta',
        'crimson',
        'emerald',
        'orange',
        'olive',
        'pink',
        'brown',
        'lime',
        'mauve'
      ];
      const identity = (entry) => entry?.url || 'device';
      const accent = this.runtime.host.preferences?.accent;
      const colours = palette.filter((colour) => colour !== accent);
      const identities = [...new Set(books.map(identity))].sort();
      const used = new Set();
      const assigned = new Map();
      for (const id of identities) {
        let hash = 0;
        for (const character of id) {
          hash = (hash * 31 + character.codePointAt(0)) >>> 0;
        }
        let slot = hash % colours.length;
        for (let step = 0; step < colours.length; step++) {
          const candidate = colours[(slot + step) % colours.length];
          if (!used.has(candidate)) {
            used.add(candidate);
            assigned.set(id, candidate);
            break;
          }
        }
        if (!assigned.has(id)) {
          assigned.set(id, colours[slot]);
        }
      }
      return {
        class:
          'solid-collection-text solid-accent-' + assigned.get(identity(book))
      };
    },
    solidPeopleRememberPhoto(url, blob) {
      const photos = this.runtime.solidPeoplePhotos;
      if (!photos.has(url)) {
        photos.set(url, URL.createObjectURL(blob));
        this.actions.refreshPeople();
      }
      const activePhotos = (
        this.runtime.profile.draftValues?.photos ??
        this.data.profile.photos ??
        ''
      )
        .split('\n')
        .filter(Boolean);
      if (activePhotos[0] === url) {
        this.data.profile.portrait = { src: photos.get(url), hidden: null };
        if (activePhotos.length === 1) {
          this.data.profile.photoAction = { hidden: '' };
        }
      }
    },
    solidPeopleLoadPhoto(url, { reportError = false } = {}) {
      const target = String(url || '').trim();
      const photos = this.runtime.solidPeoplePhotos;
      const failed = (this.runtime.solidPeoplePhotoFailed ||= new Set());
      if (
        !target ||
        !navigator.onLine ||
        !photos ||
        photos.has(target) ||
        (!reportError && failed.has(target))
      ) {
        return Promise.resolve();
      }
      if (reportError) {
        failed.delete(target);
      }
      const loads = (this.runtime.solidPeoplePhotoLoads ||= new Map());
      if (loads.has(target)) {
        return loads.get(target);
      }
      const session = this.runtime.host?.session;
      const request = (async () => {
        try {
          const src = await this.api.profile.photoUrl(
            target,
            (blob) => {
              if (this.runtime.solidPeoplePhotos === photos) {
                this.actions.solidPeopleRememberPhoto(target, blob);
              }
            },
            session
          );
          URL.revokeObjectURL(src);
        }
        catch (error) {
          if (this.runtime.solidPeoplePhotos === photos) {
            failed.add(target);
          }
          if (reportError) {
            this.runtime.host?.notify(
              error?.message || 'Could not load the selected photo.',
              { persistent: true }
            );
          }
        }
        finally {
          if (loads.get(target) === request) {
            loads.delete(target);
          }
        }
      })();
      loads.set(target, request);
      return request;
    },
    solidPeopleClearPhotos() {
      for (const src of this.runtime.solidPeoplePhotos.values()) {
        URL.revokeObjectURL(src);
      }
      this.runtime.solidPeoplePhotos = new Map();
      this.runtime.solidPeoplePhotoLoads = new Map();
      this.runtime.solidPeoplePhotoFailed = new Set();
      this.data.profile.portrait = { src: null, hidden: '' };
    },
    refreshPeople() {
      const groups = this.api.groupPeople(this.actions.solidPeopleEntries());
      const sources = new Map();
      const rows = [];
      const pendingPhotos = [];
      for (const group of groups) {
        const row = this.actions.contactRow(group[0].node);
        row.bookColour = this.actions.solidPeopleBookColour(group[0].book);
        sources.set(row.id, group);
        row.selection.href = this.actions.solidPeopleHref(
          row.id,
          group[0].book?.url || ''
        );
        if (row.photoUrl && !row.portrait.src) {
          pendingPhotos.push(row.photoUrl);
        }
        if (group.length > 1) {
          row.search = group
            .map((entry) => this.actions.contactRow(entry.node).search)
            .join(' ');
        }
        rows.push(row);
      }
      this.runtime.solidPeopleSources = sources;
      this.data.peopleModel.state.data = rows;
      for (const photoUrl of pendingPhotos) {
        this.actions.solidPeopleLoadPhoto?.(photoUrl);
      }
      const extra = [...this.runtime.solidPeopleExtraBooks.values()];
      this.actions.solidPeopleShowBookFilters();
      this.data.swb_bookName = [
        this.runtime.linkedBook?.label || 'Device address book',
        ...extra.map((book) => book.label || book.url)
      ].join(' · ');
      this.data.swb_recipientSource = this.data.swb_bookName;
      if (this.runtime.host.view && !this.runtime.host.task) {
        const workspace = this.runtime.host.workspaceContext?.title;
        const count = extra.length + 1;
        const books =
          count === 1 ? this.data.swb_bookName : count + ' address books';
        this.runtime.host.view.data.muzeSolidUiContext = [workspace, books]
          .filter(Boolean)
          .join(' · ');
      }
    },
    contactRow(node) {
      const label =
        this.api.contactListLabel?.(node) || this.api.profileLabel(node);
      const sortKey = this.api.contactSortKey?.(node) || label;
      const initial = [...sortKey.trim().normalize('NFD')][0] || '#';
      const profile = this.api.readProfile(node);
      const name = profile.name || label;
      const words = name
        .trim()
        .split(/[\s,]+/u)
        .filter(Boolean);
      const ends = words.length > 1 ? [words[0], words.at(-1)] : words;
      const organization = []
        .concat(node.a || [])
        .some(
          (type) =>
            (type.id || type) === 'http://www.w3.org/2006/vcard/ns#Organization'
        );
      const photoUrl = profile.photos?.split('\n')[0] || '';
      const photo = this.runtime.solidPeoplePhotos?.get(photoUrl);
      return {
        id: node.id,
        recipientSelection: {
          'aria-pressed': String(node.id === this.runtime.recipientId)
        },
        pictureClass: {
          class:
            'solid-people-initials solid-row-picture' +
            (organization ? ' solid-row-picture-plain' : '')
        },
        kind: organization ? 'organisation' : 'person',
        photoUrl,
        portrait: { src: photo || null, hidden: photo ? null : '' },
        label,
        sortKey,
        note:
          profile.organization
            .split('\n')
            .filter((name) => name && !/^(urn:|https?:\/\/)/iu.test(name))
            .join(', ') || profile.role,
        initials: ends
          .map((word) => [...word][0])
          .join('')
          .toLocaleUpperCase(),
        letter: /\p{L}/u.test(initial) ? initial.toLocaleUpperCase() : '#',
        selection: {
          href: this.actions.solidPeopleHref(node.id),
          'data-person-id': node.id,
          'aria-current': node.id === this.runtime.selected ? 'true' : null
        },
        search: [label, sortKey, ...Object.values(profile)]
          .join(' ')
          .toLowerCase()
      };
    },
    setSearch(value) {
      this.data.peopleModel.state.options.search = value ?? '';
      return this.actions.publish();
    },
    async selectContact(id) {
      this.actions.solidPeopleRememberDraft?.();
      this.actions.solidPeopleFlushDrafts?.();
      await this.actions.solidPeopleFlushSaves?.();
      this.actions.solidPeopleCloseOrgSuggestions?.();
      this.container.querySelector('#solid-people-record-menu:popover-open')?.hidePopover();
      const selection = Symbol();
      this.runtime.solidPeopleSelection = selection;
      this.runtime.selected = id;
      this.data.visibility = { hidden: '' };
      this.runtime.solidPeopleEditSources = new Map();
      this.runtime.solidPeopleEditingSource = null;
      this.actions.solidPeoplePendingStatus();
      for (const person of this.data.peopleModel.state.data) {
        person.selection['aria-current'] = person.id === id ? 'true' : null;
      }
      const book = this.runtime.linkedBook;
      let node;
      let editable = true;
      let sourceLabel = book?.url || 'Your private address book';
      const key = this.runtime.collectionKey;
      const current = () =>
        selection === this.runtime.solidPeopleSelection &&
        key === this.runtime.collectionKey &&
        book === this.runtime.linkedBook;
      if (id && this.runtime.solidPeopleSources.has(id)) {
        const { entries, missing } =
          await this.actions.solidPeopleReadCards(id);
        if (!current()) {
          return;
        }
        const multiple = this.runtime.solidPeopleSources.get(id).length > 1;
        for (const [index, entry] of entries.entries()) {
          this.runtime.solidPeopleEditSources.set(String(index), entry);
        }
        for (const candidate of this.actions.solidPeopleAllBooks()) {
          if (
            !entries.some((entry) => entry.book === candidate) &&
            candidate?.canEdit(candidate.id) !== false
          ) {
            this.runtime.solidPeopleEditSources.set(
              'new:' + (candidate?.url || ''),
              {
                book: candidate,
                node: null,
                label:
                  (candidate?.label ||
                    candidate?.url ||
                    'Device address book') + ' · add changes here'
              }
            );
          }
        }
        const destination = entries.find(
          (entry) => entry.book?.canEdit(entry.node.id) !== false
        );
        this.runtime.solidPeopleEditingSource = destination || null;
        editable = [...this.runtime.solidPeopleEditSources.values()].some(
          (entry) => !entry.node || entry.book?.canEdit(entry.node.id) !== false
        );
        node = multiple
          ? (await this.api.mergedPerson(id, entries, { display: true })).node
          : entries[0].node;
        if (!current()) {
          return;
        }
        sourceLabel = entries.map((entry) => entry.label).join(' · ');
        this.data.solidPeopleWriteSource = [
          ...this.runtime.solidPeopleEditSources
        ].flatMap(([key, entry]) =>
          entry.node && entry.book?.canEdit(entry.node.id) === false
            ? []
            : [
                {
                  option: {
                    value: key,
                    label: entry.label,
                    selected: entry === destination ? '' : null,
                    'aria-current': entry === destination ? 'true' : null
                  }
                }
              ]
        );
        const canDelete =
          !multiple && entries[0].book?.canEdit(entries[0].node.id) !== false;
        const canEditGroups = book?.members.has(id) &&
          entries.some((entry) => entry.book === book);
        this.data.solidPeopleRecordActions = {
          more: { hidden: canDelete || canEditGroups ? null : '' },
          deletion: { hidden: canDelete ? null : '' },
          groups: { hidden: canEditGroups ? null : '' }
        };
        if (missing.length) {
          sourceLabel += ' · Unavailable offline: ' + missing.join(', ');
        }
        if (book || this.runtime.solidPeopleExtraBooks.size) {
          this.actions.refreshPeople();
        }
      }
      this.actions.solidPeopleRelationships?.(id);
      this.actions.solidPeoplePendingStatus();
      document.title = node
        ? this.api.profileLabel(node) + ' · People'
        : 'People';
      this.data.visibility = { hidden: node && editable ? null : '' };
      this.runtime.widget.show(node, {
        editable,
        showEditButton: false,
        sourceLabel,
        onSave: (edits) => {
          const entry = this.runtime.solidPeopleEditingSource;
          return this.actions.saveContact(entry.node.id, edits, entry.book, id);
        }
      });
      if (node && this.data.solidPeopleOrganizations?.length) {
        this.data.profile.contactByline = this.api.readProfile(node).role;
      }
      if (
        node &&
        navigator.onLine &&
        this.data.profile.photos &&
        !this.runtime.solidPeoplePhotos.has(
          this.data.profile.photos.split('\n')[0]
        )
      ) {
        this.actions.solidPeopleLoadPhoto(
          this.data.profile.photos.split('\n')[0]
        );
      }
      if (node && this.actions.contactRow(node).kind === 'organisation') {
        this.actions.solidPeopleLoadMembers(id);
      }
      if (node && editable) {
        if (this.runtime.solidPeopleEditing) {
          this.commands.call('editProfile');
        }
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
      return (a.sortKey || a.label).localeCompare(b.sortKey || b.label);
    }
  },
  commands: {
    solidPeopleToggleSearch(button) {
      this.actions.solidPeopleToggleSearch(button);
    },
    solidPeopleIndex(button) {
      const list =
        button.closest('.swb-recipient-picker') ||
        button
          .closest('.solid-people-browser')
          .querySelector('.swb-people-list');
      list.scrollIntoView({
        block: 'nearest',
        inline: 'start',
        behavior: 'instant'
      });
      const alphabet = list.querySelector('.swb-people-alphabet');
      const first = alphabet.querySelector('.swb-letter:not(:disabled)');
      if (first) {
        this.commands.call('swb_chooseLetter', first);
      }
    },
    async swb_chooseLetter(button) {
      const alphabet = button.closest('.swb-people-alphabet');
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
        const heading = [...alphabet.querySelectorAll(selector)].find(
          (item) => item.textContent.trim() === letter
        );
        if (!heading) {
          return;
        }
        heading.focus({ preventScroll: true });
        const scroller = alphabet.closest(
          '.solid-people-picker-scroll, .solid-people-page-scroll'
        );
        const group = heading.closest('[data-solid-group]');
        if (open || !scroller || !group) {
          heading.scrollIntoView({ block: 'nearest', behavior: 'instant' });
          return;
        }
        const viewport = scroller.getBoundingClientRect();
        const header = scroller.querySelector('.swb-suite-header');
        const bar = alphabet.closest('.swb-people-list')
          ?.querySelector('.solid-pane-end');
        const top = Math.max(
          viewport.top, header?.getBoundingClientRect().bottom ?? viewport.top
        );
        const bottom = Math.min(
          viewport.bottom, bar?.getBoundingClientRect().top ?? viewport.bottom
        );
        const middle = top + (Math.max(top, bottom) - top) / 2;
        // The sticky letter can already be displaced from its group.
        scroller.scrollBy({
          top: group.getBoundingClientRect().top - middle + heading.offsetHeight / 2,
          behavior: 'instant'
        });
      };
      const doc = alphabet.ownerDocument;
      const box = alphabet.closest(
        '.swb-people-scroll, .solid-people-picker-scroll'
      );
      if (
        !box ||
        !doc.startViewTransition ||
        doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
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
