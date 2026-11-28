import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import styles from './contact-list.css' with { type: 'text' };
import sourceContactsList from '../list.html?template' with { type: 'text' };

export const contactList = {
  styles: { 'swb-contact-list': styles },
  templates: { 'contacts-list': sourceContactsList },
  actions: {
    initializeList() {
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
            const grid =
              this.data.swb_letterNavigation?.['data-index'] === 'open';
            const label = grid
              ? 'Jump to ' + letter
              : 'Show letter index from ' + letter;
            groups.set(letter, {
              letter,
              people: [],
              toggle: {
                'aria-label': label,
                'aria-expanded': String(grid)
              }
            });
          }
          groups.get(letter).people.push(person);
        }
        this.data.swb_letterGroups = [...groups.values()];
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
    refreshPeople() {
      const book = this.runtime.linkedBook;
      const nodes = book
        ? [...book.members.values()].map(
            (item) => book.cards.get(item.id) || item
          )
        : this.runtime.store.collection.list();
      this.data.peopleModel.state.data = jaqt
        .from(nodes)
        .where((node) => this.api.isPerson(node))
        .select((node) => this.actions.contactRow(node))
        .toArray();
    },
    contactRow(node) {
      const label =
        this.api.contactListLabel?.(node) || this.api.profileLabel(node);
      const initial = [...label.trim().normalize('NFD')][0] || '#';
      return {
        id: node.id,
        label,
        letter: /\p{L}/u.test(initial) ? initial.toLocaleUpperCase() : '#',
        selection: {
          'aria-current': node.id === this.runtime.selected ? 'page' : null
        },
        search: [label, ...Object.values(this.api.readProfile(node))]
          .join(' ')
          .toLowerCase()
      };
    },
    setSearch(value) {
      this.data.peopleModel.state.options.search = value ?? '';
      return this.actions.publish();
    },
    async selectContact(id) {
      this.runtime.selected = id;
      for (const person of this.data.peopleModel.state.data) {
        person.selection['aria-current'] = person.id === id ? 'page' : null;
      }
      const book = this.runtime.linkedBook;
      let node;
      if (id && book) {
        node =
          book.cards.get(id) ||
          (await book.card(id, this.runtime.host.session));
        if (
          book !== this.runtime.linkedBook ||
          id !== this.runtime.selected ||
          book.owner !== this.runtime.host.selectedWebId
        ) {
          return;
        }
        this.actions.refreshPeople();
      }
      else if (id) {
        node = this.runtime.store.collection.get(id);
      }
      document.title = node
        ? this.api.profileLabel(node) + ' · Contacts'
        : 'Contacts';
      this.data.visibility = { hidden: node ? null : '' };
      this.runtime.widget.show(node, {
        editable: true,
        showEditButton: false,
        sourceLabel: book?.url || 'Your private address book',
        onSave: (edits) => this.actions.saveContact(id, edits)
      });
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
    swb_chooseLetter(button) {
      const alphabet = button.closest('.swb-contacts-alphabet');
      const letter = button.textContent;
      const open = this.data.swb_letterNavigation?.['data-index'] !== 'open';
      this.data.swb_letterNavigation = { 'data-index': open ? 'open' : null };
      requestAnimationFrame(() => {
        const heading = [...alphabet.querySelectorAll('.swb-letter')].find(
          (item) => item.textContent === letter
        );
        heading?.focus();
        heading?.scrollIntoView({ block: 'nearest' });
      });
    },
    search(element) {
      this.actions.setSearch(element.value);
    },
    async select(_element, id) {
      await this.runtime.host.run(() => this.actions.selectContact(id));
      if (matchMedia('(max-width: 719px)').matches) {
        this.container.querySelector('.swb-contact-details').scrollIntoView({
          block: 'nearest',
          inline: 'start'
        });
      }
    }
  }
};
