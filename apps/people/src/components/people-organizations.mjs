const vcardOrganization = 'http://www.w3.org/2006/vcard/ns#Organization';

// The organisation names of a person, one per line.
function organizationNames(text) {
  return String(text || '')
    .split('\n')
    .map((name) => name.trim())
    .filter(Boolean);
}

// An identifier is never a name. An earlier build could save an
// organisation's urn or URL as its name; such names are dropped.
function isIdentifier(name) {
  return /^(urn:|https?:\/\/)/iu.test(name.trim());
}

function sameName(left, right) {
  return (
    left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase()
  );
}

function isOrganization(node) {
  return []
    .concat(node.a || [])
    .some((type) => (type.id || type) === vcardOrganization);
}

// A linked organisation is known by its record, a text-only one by its name.
function rowKey(row) {
  return row.id ? 'id:' + row.id : 'name:' + row.label.toLocaleLowerCase();
}

export const solidPeopleOrganizations = {
  behaviors: {
    solidPeopleOrganizationInput(input) {
      const openList = () => {
        this.actions.solidPeopleFilterOrgSuggestions(input.value, true);
        this.actions.solidPeopleEnsureKnownOrganizations?.();
      };
      const onFocusOut = (event) => {
        const list = input
          .closest('.solid-people-org-field')
          ?.querySelector('.solid-people-org-suggestions');
        if (event.relatedTarget && list?.contains(event.relatedTarget)) {
          return;
        }
        this.actions.solidPeopleCloseOrgSuggestions();
      };
      const onKeyDown = (event) => {
        const items = this.data.solidPeopleOrganizationSuggestions || [];
        const isOpen =
          this.data.solidPeopleOrgListVisibility?.hidden === null &&
          items.length > 0;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          event.stopPropagation();
          if (!isOpen) {
            this.actions.solidPeopleFilterOrgSuggestions(input.value, true);
            if ((this.data.solidPeopleOrganizationSuggestions || []).length) {
              this.actions.solidPeopleSetOrgActive(0, input);
            }
            return;
          }
          const next =
            ((this.runtime.solidPeopleOrgActiveIndex ?? -1) + 1) % items.length;
          this.actions.solidPeopleSetOrgActive(next, input);
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          event.stopPropagation();
          if (!isOpen) {
            return;
          }
          const current = this.runtime.solidPeopleOrgActiveIndex ?? 0;
          const next = (current - 1 + items.length) % items.length;
          this.actions.solidPeopleSetOrgActive(next, input);
          return;
        }
        if (event.key === 'Enter') {
          const active = this.runtime.solidPeopleOrgActiveIndex ?? -1;
          if (isOpen && active >= 0 && items[active]) {
            event.preventDefault();
            event.stopPropagation();
            this.actions.solidPeopleApplyOrgSuggestion(items[active], input);
            return;
          }
          if (input.value.trim()) {
            event.preventDefault();
            event.stopPropagation();
            this.actions.solidPeopleApplyOrgSuggestion(
              { id: '', label: input.value.trim() },
              input
            );
          }
          return;
        }
        if (event.key === 'Tab') {
          // Tab leaves the field for the next control; only the arrow keys
          // move through the suggestions.
          this.actions.solidPeopleCloseOrgSuggestions();
          return;
        }
        if (event.key === 'Escape' && isOpen) {
          event.preventDefault();
          event.stopPropagation();
          this.actions.solidPeopleCloseOrgSuggestions();
        }
      };
      input.addEventListener('focus', openList);
      input.addEventListener('click', openList);
      input.addEventListener('focusout', onFocusOut);
      input.addEventListener('keydown', onKeyDown);
      return () => {
        input.removeEventListener('focus', openList);
        input.removeEventListener('click', openList);
        input.removeEventListener('focusout', onFocusOut);
        input.removeEventListener('keydown', onKeyDown);
      };
    }
  },
  actions: {
    solidPeopleKnownOrganizations() {
      const entries = this.actions.solidPeopleEntries();
      const orgs = [];
      const seenNames = new Set();
      for (const entry of entries) {
        if (!isOrganization(entry.node)) {
          continue;
        }
        const label = this.actions.solidPeopleOrganizationName(entry.node);
        if (!label) {
          continue;
        }
        seenNames.add(label.toLocaleLowerCase());
        orgs.push({
          key: 'id:' + entry.node.id,
          id: entry.node.id,
          label
        });
      }
      for (const entry of entries) {
        const names = organizationNames(
          this.api.readProfile(entry.node).organization
        );
        for (const name of names) {
          const lower = name.toLocaleLowerCase();
          if (isIdentifier(name) || seenNames.has(lower)) {
            continue;
          }
          seenNames.add(lower);
          orgs.push({ key: 'name:' + lower, id: '', label: name });
        }
      }
      orgs.sort((left, right) => left.label.localeCompare(right.label));
      return orgs;
    },
    async solidPeopleEnsureKnownOrganizations() {
      const session = this.runtime.host?.session;
      if (!navigator.onLine || !session || session.disconnected) {
        return;
      }
      if (this.runtime.solidPeopleOrgScan) {
        return this.runtime.solidPeopleOrgScan;
      }
      const uncached = this.actions
        .solidPeopleEntries()
        .filter((entry) => entry.book && !entry.book.cards.has(entry.node.id));
      if (!uncached.length) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const scan = (async () => {
        for (let start = 0; start < uncached.length; start += 4) {
          if (
            scope !== this.actions.solidPeopleFilterKey() ||
            session !== this.runtime.host?.session
          ) {
            return;
          }
          await Promise.all(
            uncached.slice(start, start + 4).map((entry) =>
              entry.book.card(entry.node.id, session).catch(() => {})
            )
          );
        }
        if (
          scope === this.actions.solidPeopleFilterKey() &&
          this.data.solidPeopleOrgListVisibility?.hidden === null
        ) {
          const input = this.container?.querySelector('#solid-people-org-input');
          this.actions.solidPeopleFilterOrgSuggestions(
            input?.value ?? this.data.solidPeopleOrgAddText ?? '',
            true
          );
        }
      })();
      this.runtime.solidPeopleOrgScan = scan;
      try {
        await scan;
      }
      finally {
        if (this.runtime.solidPeopleOrgScan === scan) {
          this.runtime.solidPeopleOrgScan = null;
        }
      }
    },
    solidPeopleFilterOrgSuggestions(query, open) {
      const needle = String(query || '').trim().toLocaleLowerCase();
      const all = this.actions.solidPeopleKnownOrganizations();
      const filtered = needle
        ? all
            .filter((item) => item.label.toLocaleLowerCase().includes(needle))
            .sort((left, right) => {
              const leftStarts = left.label
                .toLocaleLowerCase()
                .startsWith(needle);
              const rightStarts = right.label
                .toLocaleLowerCase()
                .startsWith(needle);
              if (leftStarts !== rightStarts) {
                return leftStarts ? -1 : 1;
              }
              return left.label.localeCompare(right.label);
            })
        : all;
      this.runtime.solidPeopleOrgActiveIndex = -1;
      this.data.solidPeopleOrganizationSuggestions = filtered.map(
        (item, index) => ({
          ...item,
          option: {
            id: 'solid-people-org-opt-' + index,
            'aria-selected': 'false'
          }
        })
      );
      const show = Boolean(open && filtered.length);
      this.data.solidPeopleOrgListVisibility = { hidden: show ? null : '' };
      const input = this.container?.querySelector?.('#solid-people-org-input');
      if (input) {
        input.setAttribute('aria-expanded', String(show));
        input.removeAttribute('aria-activedescendant');
      }
    },
    solidPeopleSetOrgActive(index, input) {
      const items = this.data.solidPeopleOrganizationSuggestions || [];
      this.runtime.solidPeopleOrgActiveIndex = index;
      this.data.solidPeopleOrganizationSuggestions = items.map((item, i) => ({
        ...item,
        option: {
          ...item.option,
          'aria-selected': String(i === index)
        }
      }));
      if (input && items[index]) {
        input.setAttribute('aria-activedescendant', items[index].option.id);
      }
    },
    solidPeopleCloseOrgSuggestions() {
      this.runtime.solidPeopleOrgActiveIndex = -1;
      this.data.solidPeopleOrgListVisibility = { hidden: '' };
      const input = this.container?.querySelector?.('#solid-people-org-input');
      if (input) {
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
      }
    },
    // Choosing a suggestion, or pressing Enter on a typed name, adds it as
    // an organisation row and empties the field for the next one.
    solidPeopleApplyOrgSuggestion(item, input) {
      this.data.solidPeopleOrgAddText = '';
      if (input) {
        input.value = '';
      }
      this.actions.solidPeopleCloseOrgSuggestions();
      this.actions.solidPeopleAddOrganizationRow({
        id: item.id,
        label: item.label
      });
      input?.focus({ preventScroll: true });
    },
    // The saved name of an organisation, or '' when it has none. Never an
    // identifier: people should not see a urn or URL as a name.
    solidPeopleOrganizationName(node) {
      const name = (this.api.readProfile(node).name || '').trim();
      return isIdentifier(name) ? '' : name;
    },
    // The record of a linked organisation: from the listed address books,
    // or from an open address book hidden by the filter, or the device.
    solidPeopleOrganizationNode(id) {
      const entry = this.actions
        .solidPeopleEntries()
        .find((item) => item.node.id === id);
      if (entry) {
        return entry.node;
      }
      const books = [
        this.runtime.linkedBook,
        ...(this.runtime.solidPeopleExtraBooks?.values() || [])
      ].filter(Boolean);
      for (const book of books) {
        const node = book.cards.get(id) || book.members.get(id);
        if (node) {
          return node;
        }
      }
      return this.runtime.store?.collection?.get(id) || null;
    },
    // Incorrect organisation links, removed on Done:
    // - to an organisation that no longer exists. A urn: identity names a
    //   record of the Device address book on this device, so when no open
    //   or hidden address book holds it, the record was deleted. Links to
    //   the Pod are kept: their card may only be out of reach right now.
    // - to an organisation whose name is an identifier. An earlier build
    //   could create such a record from an identifier it showed as a name.
    solidPeopleMissingOrganizations(subject) {
      const store = this.runtime.store;
      const books = [
        this.runtime.linkedBook,
        ...(this.runtime.solidPeopleExtraBooks?.values() || [])
      ].filter(Boolean);
      const deleted = (id) =>
        Boolean(store?.collection) &&
        id.startsWith('urn:') &&
        !store.collection.get(id) &&
        !books.some((book) => book.members.has(id));
      const namedByIdentifier = (id) => {
        const node = this.actions.solidPeopleOrganizationNode(id);
        return Boolean(
          node && isIdentifier(this.api.readProfile(node).name || '')
        );
      };
      return this.api
        .organizationLinks(subject)
        .filter((id) => deleted(id) || namedByIdentifier(id));
    },
    // One row per organisation of the person: each linked organisation,
    // then each saved name that no linked organisation carries.
    solidPeopleOrganizationEditRows(subject) {
      const rows = [];
      for (const id of this.api.organizationLinks(subject)) {
        const node = this.actions.solidPeopleOrganizationNode(id);
        const label = node ? this.actions.solidPeopleOrganizationName(node) : '';
        // Organisations are shown by name only. A link without a name is
        // left out; see solidPeopleMissingOrganizations for removal.
        if (label) {
          rows.push({ id, label });
        }
      }
      const saved = organizationNames(this.api.readProfile(subject).organization);
      for (const name of saved) {
        if (isIdentifier(name)) {
          continue;
        }
        if (!rows.some((row) => sameName(row.label, name))) {
          rows.push({ id: '', label: name });
        }
      }
      return rows;
    },
    // Shows the organisation rows when editing starts or a draft returns.
    // A restored draft keeps its names; a name the person already had keeps
    // its link.
    solidPeopleShowOrganizationRows(values) {
      const subject = this.runtime.profile.subject;
      const start = subject
        ? this.actions.solidPeopleOrganizationEditRows(subject)
        : [];
      this.runtime.solidPeopleOrgStart = start;
      this.runtime.solidPeopleOrgPendingRow = null;
      this.data.solidPeopleOrgAddText = '';
      // An identifier is never restored as a name, also not from a draft
      // remembered by an earlier build.
      const draftList = organizationNames(values.organization).filter(
        (name) => !isIdentifier(name)
      );
      const draftNames = draftList.join('\n');
      const savedText = subject
        ? this.api.readProfile(subject).organization
        : '';
      const unchanged = [savedText, start.map((row) => row.label).join('\n')]
        .map((text) =>
          organizationNames(text)
            .filter((name) => !isIdentifier(name))
            .join('\n')
        )
        .includes(draftNames);
      const rows = unchanged
        ? start
        : draftList.map(
            (name) =>
              start.find((row) => sameName(row.label, name)) || {
                id: '',
                label: name
              }
          );
      this.actions.solidPeopleSetOrganizationRows(rows, { saveDraft: false });
    },
    solidPeopleSetOrganizationRows(rows, { saveDraft = true } = {}) {
      this.data.solidPeopleOrganizationRows = rows.map((row) => ({
        key: rowKey(row),
        id: row.id,
        label: row.label,
        remove: { 'aria-label': 'Remove organisation ' + row.label }
      }));
      if (saveDraft) {
        this.actions.solidPeopleSaveOrganizationDraft();
      }
    },
    // The draft keeps every organisation name, also one still being typed,
    // so reloading the page restores the edit.
    solidPeopleSaveOrganizationDraft() {
      const names = (this.data.solidPeopleOrganizationRows || []).map(
        (row) => row.label
      );
      const typed = (this.data.solidPeopleOrgAddText || '').trim();
      if (typed) {
        names.push(typed);
      }
      this.actions.profileUpdateDraft('organization', names.join('\n'));
    },
    // Adds an organisation unless it is listed already. A linked
    // organisation takes the place of a text-only row with its name.
    solidPeopleAddOrganizationRow(row) {
      if (isIdentifier(row.label)) {
        this.runtime.host?.notify?.('Enter the name of the organisation.');
        return false;
      }
      const rows = this.data.solidPeopleOrganizationRows || [];
      let next;
      if (row.id) {
        if (rows.some((item) => item.id === row.id)) {
          return this.actions.solidPeopleAlreadyListed(row.label);
        }
        const plain = rows.find(
          (item) => !item.id && sameName(item.label, row.label)
        );
        next = plain
          ? rows.map((item) => (item === plain ? row : item))
          : [...rows, row];
      }
      else {
        if (rows.some((item) => sameName(item.label, row.label))) {
          return this.actions.solidPeopleAlreadyListed(row.label);
        }
        next = [...rows, row];
      }
      this.actions.solidPeopleSetOrganizationRows(next);
      return true;
    },
    solidPeopleAlreadyListed(label) {
      this.runtime.host?.notify?.(label + ' is already listed.');
      return false;
    },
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
    // On Done: link the listed organisations and unlink removed ones. A new
    // name links to the one organisation with that name, asks which one when
    // there are several, or becomes a new organisation.
    async solidPeopleCommitOrganization() {
      const source = this.runtime.solidPeopleEditingSource;
      const draft = this.runtime.widget.draft();
      if (!source || !draft || draft.subject !== source.node.id) {
        return;
      }
      // A name left in the add field counts as added.
      const typed = (this.data.solidPeopleOrgAddText || '').trim();
      if (typed) {
        this.data.solidPeopleOrgAddText = '';
        this.actions.solidPeopleAddOrganizationRow({ id: '', label: typed });
      }
      const start = this.runtime.solidPeopleOrgStart || [];
      const rows = this.data.solidPeopleOrganizationRows || [];
      const subject = this.runtime.profile.subject;
      const missing = subject
        ? this.actions.solidPeopleMissingOrganizations(subject)
        : [];
      // Names that are identifiers, saved by an earlier build, are removed.
      const savedNames = subject
        ? organizationNames(this.api.readProfile(subject).organization)
        : [];
      const startKeys = start.map(rowKey);
      const changed =
        missing.length > 0 ||
        savedNames.some(isIdentifier) ||
        rows.length !== start.length ||
        rows.some((row) => !startKeys.includes(rowKey(row)));
      if (!changed) {
        return;
      }
      const scope = this.actions.solidPeopleFilterKey();
      const store = this.runtime.store;
      const key =
        scope +
        ':organizations:' +
        JSON.stringify([
          source.book?.url || '',
          source.node.id,
          rows.map(rowKey)
        ]);
      const pending = (this.runtime.solidPeopleOrganizationSaves ||= new Map());
      if (pending.has(key)) {
        return pending.get(key);
      }
      const current = () =>
        scope === this.actions.solidPeopleFilterKey() &&
        source === this.runtime.solidPeopleEditingSource;
      const save = async () => {
        const entries = this.actions.solidPeopleEntries();
        const startNames = start
          .filter((row) => !row.id)
          .map((row) => row.label.toLocaleLowerCase());
        const resolved = [];
        for (const [index, row] of rows.entries()) {
          if (row.id || startNames.includes(row.label.toLocaleLowerCase())) {
            resolved.push({ id: row.id, label: row.label });
            continue;
          }
          const matches = this.actions.solidPeopleUniqueOrganizations(
            entries.filter(
              (entry) =>
                isOrganization(entry.node) &&
                sameName(
                  this.actions.solidPeopleOrganizationName(entry.node),
                  row.label
                )
            )
          );
          if (matches.length > 1) {
            if (current()) {
              this.actions.solidPeopleSetOrganizationRows(
                [...resolved, ...rows.slice(index)],
                { saveDraft: false }
              );
              this.runtime.solidPeopleOrgPendingRow = rowKey(row);
              await this.actions.solidPeopleShowOrganizationChoices(
                matches,
                'Several organisations are called “' +
                  row.label +
                  '”. Choose the right one, or add a new one.',
                { finishEditing: true, name: row.label }
              );
            }
            return;
          }
          if (matches.length === 1) {
            resolved.push({ id: matches[0].id, label: matches[0].label });
            continue;
          }
          const id = await this.actions.solidPeopleCreateOrganizationRecord(
            source,
            row.label,
            scope
          );
          resolved.push({ id, label: row.label });
        }
        const listed = resolved.filter((row) => row.id).map((row) => row.id);
        const removed = [
          ...start
            .filter((row) => row.id && !listed.includes(row.id))
            .map((row) => row.id),
          ...missing
        ];
        await this.actions.solidPeopleStoreOrganizations(
          source,
          resolved,
          removed,
          store
        );
        if (current()) {
          this.runtime.solidPeopleOrgStart = resolved;
          this.actions.solidPeopleSetOrganizationRows(resolved, {
            saveDraft: false
          });
        }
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
    // Creates the organisation record for a new name. The creation identity
    // is remembered before the write, so a retry after a failed link, even
    // after a reload, finds the same record instead of creating another.
    async solidPeopleCreateOrganizationRecord(source, name, scope) {
      const store = this.runtime.store;
      const key =
        scope +
        ':organization:' +
        JSON.stringify([source.book?.url || '', source.node.id, name]);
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
        return source.book.createCard(
          this.api.newBookCard(name, 'Organization', creationKey)
        );
      }
      const id = 'urn:uuid:' + creationKey;
      if (!store.collection.get(id)) {
        await store.collection.create({
          id,
          a: this.api.prefixes.vcard + 'Organization',
          vcard$fn: name,
          dcterms$modified: new Date().toISOString()
        });
      }
      return id;
    },
    // Saves the organisation names and links of the person being edited.
    // removed: the organisations the user took off the list.
    async solidPeopleStoreOrganizations(source, rows, removed, store) {
      const edits = {
        organization: rows.map((row) => row.label).join('\n'),
        organizationLinks: rows.filter((row) => row.id).map((row) => row.id),
        replacedOrganizations: removed
      };
      if (source.book) {
        await source.book.stageCard(source.node.id, edits);
      }
      else {
        const node = store.collection.get(source.node.id);
        this.api.applyProfileEdits(node, { organization: edits.organization });
        this.api.applyOrganizationLinks(
          node,
          edits.organizationLinks,
          removed
        );
        node.dcterms$modified = new Date().toISOString();
        await store.collection.save(node);
      }
    },
    // A choice from the organisation dialog. While Done waits for it, it
    // settles the ambiguous row; otherwise it adds a row. Saving happens on
    // Done.
    async solidPeopleUseOrganization(id, label) {
      const pendingRow = this.runtime.solidPeopleOrgPendingRow;
      this.runtime.solidPeopleOrgPendingRow = null;
      if (pendingRow) {
        const rows = this.data.solidPeopleOrganizationRows || [];
        this.actions.solidPeopleSetOrganizationRows(
          rows.some((row) => row.id === id)
            ? rows.filter((row) => row.key !== pendingRow)
            : rows.map((row) =>
                row.key === pendingRow ? { id, label } : row
              )
        );
      }
      else {
        this.data.solidPeopleOrgAddText = '';
        this.actions.solidPeopleAddOrganizationRow({ id, label });
      }
      this.actions.refreshPeople();
      await this.actions.solidCloseDialog(
        this.container.querySelector('.solid-people-organization-dialog')
      );
      if (this.runtime.solidPeopleFinishAfterOrganization) {
        this.runtime.solidPeopleFinishAfterOrganization = false;
        await this.commands.call('solidPeopleDone');
      }
      else {
        this.container
          .querySelector('#solid-people-org-input')
          ?.focus({ preventScroll: true });
      }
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
      const rows = (selected, label) =>
        selected.map((entry) => ({
          label: label(entry.node),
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
        entries.filter(
          (entry) =>
            ids.has(entry.node.id) &&
            this.actions.solidPeopleOrganizationName(entry.node)
        ),
        (node) => this.actions.solidPeopleOrganizationName(node)
      );
      this.data.solidPeopleMembers = rows([...members.values()], (node) =>
        this.api.profileLabel(node)
      );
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
    },
    // An organisation can be listed by several open address books. Offer
    // each record once. Its note names the address book and counts linked
    // people, so organisations with the same name can be told apart.
    solidPeopleUniqueOrganizations(entries) {
      const everyone = this.actions.solidPeopleEntries();
      const choices = new Map();
      for (const entry of entries) {
        const label = this.actions.solidPeopleOrganizationName(entry.node);
        if (!label || choices.has(entry.node.id)) {
          continue;
        }
        const people = new Set(
          this.api
            .organizationMembers(entry.node, everyone)
            .map((member) => member.node.id)
        ).size;
        const linked =
          people === 1 ? '1 person linked' : people + ' people linked';
        choices.set(entry.node.id, {
          id: entry.node.id,
          label,
          book: [entry.label, linked].filter(Boolean).join(' · ')
        });
      }
      return [...choices.values()];
    },
    // finishEditing: the user pressed Done, so a choice also ends editing.
    // name: the name a new organisation would get.
    async solidPeopleShowOrganizationChoices(
      choices,
      intro,
      { finishEditing = false, name = '' } = {}
    ) {
      this.runtime.solidPeopleFinishAfterOrganization = finishEditing;
      if (!finishEditing) {
        this.runtime.solidPeopleOrgPendingRow = null;
      }
      this.runtime.newContactKey = crypto.randomUUID();
      this.data.solidPeopleOrganizationName = name;
      this.data.solidPeopleOrganizationIntro = intro;
      this.data.solidPeopleOrganizationCreate = {
        hidden: name ? null : '',
        'aria-label': 'new organisation “' + name + '”'
      };
      this.data.solidPeopleOrganizationChoices = choices;
      await this.actions.solidOpenDialog(
        this.container.querySelector('.solid-people-organization-dialog')
      );
    }
  },
  commands: {
    solidPeopleOrganizationChanged(input) {
      this.data.solidPeopleOrgAddText = input.value;
      this.actions.solidPeopleSaveOrganizationDraft();
      this.actions.solidPeopleFilterOrgSuggestions(input.value, true);
    },
    solidPeoplePickOrganization(button, key) {
      const item = (this.data.solidPeopleOrganizationSuggestions || []).find(
        (entry) => entry.key === key
      );
      if (!item) {
        return;
      }
      const input = button
        .closest('.solid-people-org-field')
        ?.querySelector('#solid-people-org-input');
      this.actions.solidPeopleApplyOrgSuggestion(item, input);
    },
    solidPeopleRemoveOrganization(_button, key) {
      const rows = this.data.solidPeopleOrganizationRows || [];
      const removed = rows.find((row) => row.key === key);
      this.actions.solidPeopleSetOrganizationRows(
        rows.filter((row) => row.key !== key)
      );
      if (removed) {
        this.runtime.host?.notify?.(removed.label + ' removed.');
      }
      // The removed button is gone; continue in the add field.
      this.container
        .querySelector('#solid-people-org-input')
        ?.focus({ preventScroll: true });
    },
    async solidPeopleOfferOrganization() {
      const name = (this.data.solidPeopleOrgAddText || '').trim();
      const listed = (this.data.solidPeopleOrganizationRows || []).map(
        (row) => row.id
      );
      const choices = this.actions.solidPeopleUniqueOrganizations(
        this.actions
          .solidPeopleEntries()
          .filter(
            (entry) =>
              isOrganization(entry.node) && !listed.includes(entry.node.id)
          )
      );
      await this.actions.solidPeopleShowOrganizationChoices(
        choices,
        name
          ? 'Choose an organisation to add, or add “' + name + '” as a new one.'
          : 'Choose an organisation to add.',
        { name }
      );
    },
    solidPeopleSelectOrganization(_button, id) {
      const entry = this.actions
        .solidPeopleEntries()
        .find((item) => item.node.id === id);
      if (entry) {
        return this.actions.solidPeopleUseOrganization(
          id,
          this.actions.solidPeopleOrganizationName(entry.node)
        );
      }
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
          await this.actions.solidPeopleUseOrganization(id, name);
        }
      });
    }
  }
};
