import { w as solidDialog, v as solidToolbar, t as shell, H as providerCapabilities } from '../../shared/ui.js';
import { l as local, S as StateGraph, H as rdf, n as named, b as literal, a4 as readFragment, h as httpUrl, Q as xsd, c as loadDocument, F as sameGraph, g as prepareDefinition, a as apps, ag as AppState, f as launchUrl, as as textDraft, at as editTextCapability, au as createTextCapability, av as viewTextCapability, a0 as browseCapability, ah as viewResourceCapability, W as WorkspaceBroker, ai as EmbeddedView, E as requireOk, D as createSolidMetroClient, G as validateFragment, _ as selectionUrl, ak as readLaunchContext, y as exposeDefinition } from '../../shared/data.js';
import { r as render } from '../../shared/cobalt.js';
import { d as documentCollections, r as resolveResource, C as CollectionFileOperation, R as ResourceLifecycle, a as CollectionPreference, D as DocumentCollection, c as collectionOperationSource } from '../../shared/document-collections.js';
import { D as DocumentSession, d as documentSessionSource } from '../../shared/document-session.js';
import { w as writeCobaltFragment } from '../../shared/cobalt-html.js';
import { m as muzeSolidCollectionBrowser, c as componentSources3 } from '../../shared/collection-browser.js';
import { m as muzeSolidCollectionDiscovery } from '../../shared/collection-discovery.js';

const presenter = 'https://vocab.muze.nl/presenter#';
const localFields = ['remote', 'etag', 'dirty', 'missing', 'target'];
const cachePredicate = (field) => presenter + 'local-' + field;

// Presenter policy over existing native graph, local Turtle and conditional
// document APIs. Remote replica sync does not supply conditional writes.
class DeckDocument extends DocumentSession {
  constructor({ owner = '', source, baselineFor, onPersist, isRemoved } = {}) {
    super({
      owner,
      messages: {
        account: 'presenter: Connect with this deck’s account before saving.',
        address: 'presenter: Use a deck document URL without a fragment.',
        exists:
          'presenter: A document already exists there. Open it or choose a new URL.'
      }
    });
    this.onPersist = onPersist;
    this.isRemoved = isRemoved;
    this.source =
      source ||
      local.indexedDB('solid-presenter', {
        key: owner || 'anonymous'
      });
    this.baselineFor =
      baselineFor ||
      ((url) =>
        local.indexedDB('solid-presenter-baselines', {
          key: owner + '\n' + url
        }));
  }
  async open() {
    const text = await this.source.load();
    this.graph = new StateGraph(text);
    const roots = this.graph.quads.filter(
      (quad) =>
        quad.predicate.id === rdf + 'type' &&
        quad.object.id === presenter + 'Deck'
    );
    if (!roots.length && !text.trim()) {
      this.root = named('urn:uuid:' + crypto.randomUUID());
      this.graph.add(this.root, rdf + 'type', named(presenter + 'Deck'));
      this.graph.set(this.root, presenter + 'title', literal('Untitled deck'));
      this.dirty = false;
      await this.persist();
    }
    else {
      if (roots.length !== 1 || roots[0].subject.termType !== 'NamedNode') {
        throw new Error(
          'presenter: Expected one named deck. Local data is retained.'
        );
      }
      this.root = roots[0].subject;
      this.url = this.cacheValue('remote');
      this.target = this.cacheValue('target');
      this.etag = this.cacheValue('etag') || null;
      this.dirty = this.cacheValue('dirty') === 'true';
      this.missing = this.cacheValue('missing') === 'true';
      this.validate();
    }
    return this;
  }
  async create() {
    this.requirePresent();
    if (this.dirty) {
      throw new Error('presenter: Save this deck before starting another.');
    }
    await this.pending;
    const candidate = await new DeckDocument({
      owner: this.owner,
      source: local.memory('new-deck')
    }).open();
    await this.source.save(candidate.graph.write());
    this.graph = candidate.graph;
    this.root = candidate.root;
    this.url = '';
    this.target = '';
    this.etag = null;
    this.dirty = false;
    this.missing = false;
    this.revision += 1;
  }
  cacheValue(field) {
    return (
      this.graph.one(this.root, cachePredicate(field), 'string')?.value || ''
    );
  }
  value(subject, property, kind = 'string') {
    const term = this.graph.one(named(subject), presenter + property, kind);
    return kind === 'iri' ? term?.id || '' : term?.value || '';
  }
  get title() {
    return this.value(this.root.id, 'title');
  }
  slides() {
    return this.graph.values(this.root, presenter + 'slide').map((term) => {
      if (term.termType !== 'NamedNode') {
        throw new Error('presenter: Slide identities must be named resources.');
      }
      const position = Number(
        this.graph.one(term, presenter + 'position', 'integer', true).value
      );
      if (!Number.isSafeInteger(position) || position < 0) {
        throw new Error('presenter: Unsupported slide order.');
      }
      return {
        id: term.id,
        position,
        title: this.value(term.id, 'title'),
        layout: this.value(term.id, 'layout')
      };
    });
  }
  regions(slide) {
    return jaqt.from(
      this.graph.values(named(slide), presenter + 'region').map((term) => {
        if (term.termType !== 'NamedNode') {
          throw new Error(
            'presenter: Region identities must be named resources.'
          );
        }
        return {
          id: term.id,
          name: this.value(term.id, 'name'),
          kind: this.value(term.id, 'kind'),
          text: this.value(term.id, 'text'),
          fragment: readFragment(
            this.graph,
            term.id,
            this.value(term.id, 'text')
          ),
          resource: this.value(term.id, 'resource', 'iri'),
          provider: this.value(term.id, 'provider', 'iri')
        };
      })
    )
      .orderBy({
        name: (left, right) =>
          (left.name === 'title' ? 0 : 1) - (right.name === 'title' ? 0 : 1)
      })
      .toArray();
  }
  validate() {
    this.graph.one(this.root, presenter + 'title', 'string', true);
    const positions = new Set();
    for (const slide of this.slides()) {
      if (
        !['text', 'image'].includes(slide.layout) ||
        positions.has(slide.position)
      ) {
        throw new Error(
          'presenter: Unsupported layout or duplicate slide order.'
        );
      }
      positions.add(slide.position);
      const regions = this.regions(slide.id);
      const names = new Set(regions.map((region) => region.name));
      if (regions.length !== 2 || !names.has('title') || !names.has('body')) {
        throw new Error(
          'presenter: This layout requires title and body regions.'
        );
      }
      for (const region of regions) {
        if (region.kind !== (region.name === 'title' ? 'text' : slide.layout)) {
          throw new Error('presenter: Unsupported region kind.');
        }
        if (region.resource) {
          httpUrl(region.resource);
        }
        if (region.provider) {
          httpUrl(region.provider);
        }
      }
    }
  }
  change(subject, property, value, kind = 'string') {
    // Refuse replacing an interpreted multi-value or structured field.
    this.graph.one(named(subject), presenter + property, kind);
    this.graph.set(
      named(subject),
      presenter + property,
      kind === 'iri'
        ? value
          ? named(value)
          : undefined
        : literal(value, xsd + kind)
    );
    this.changed();
  }
  editText(id, fragment) {
    this.graph.one(named(id), presenter + 'text', 'string');
    writeCobaltFragment(this.graph, id, fragment);
    this.change(id, 'text', fragment.text);
  }
  addSlide(layout = 'text', afterId = '') {
    if (!['text', 'image'].includes(layout)) {
      throw new Error('presenter: Choose a supported layout.');
    }
    const slides = this.slides();
    const previous = slides.find((slide) => slide.id === afterId);
    if (afterId && !previous) {
      throw new Error('presenter: The selected slide is unavailable.');
    }
    const position = previous
      ? previous.position + 1
      : Math.max(-1, ...slides.map((slide) => slide.position)) + 1;
    for (const slide of slides) {
      if (slide.position >= position) {
        this.change(slide.id, 'position', slide.position + 1, 'integer');
      }
    }
    const id = 'urn:uuid:' + crypto.randomUUID();
    this.graph.add(this.root, presenter + 'slide', named(id));
    this.change(id, 'position', position, 'integer');
    this.change(id, 'layout', layout);
    for (const name of ['title', 'body']) {
      const region = 'urn:uuid:' + crypto.randomUUID();
      this.graph.add(named(id), presenter + 'region', named(region));
      this.change(region, 'name', name);
      this.change(region, 'kind', name === 'title' ? 'text' : layout);
      if (name === 'title' || layout === 'text') {
        this.change(region, 'text', '');
      }
    }
    return id;
  }
  moveSlide(id, offset) {
    const slides = jaqt.from(this.slides()).orderBy({ position: jaqt.asc }).toArray();
    const index = slides.findIndex((slide) => slide.id === id);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= slides.length) {
      return;
    }
    this.change(
      slides[index].id,
      'position',
      slides[target].position,
      'integer'
    );
    this.change(
      slides[target].id,
      'position',
      slides[index].position,
      'integer'
    );
  }
  removeSlide(id) {
    // Detach only the owned membership; preserve content and unknown statements.
    const keep = this.graph
      .values(this.root, presenter + 'slide')
      .filter((term) => term.id !== id);
    this.graph.set(this.root, presenter + 'slide');
    for (const term of keep) {
      this.graph.add(this.root, presenter + 'slide', term);
    }
    this.changed();
  }
  content() {
    const graph = this.graph.clone();
    for (const field of localFields) {
      graph.set(this.root, cachePredicate(field));
    }
    return graph;
  }
  requirePresent() {
    if (this.isRemoved?.()) {
      throw new Error('presenter: This local deck has been deleted.');
    }
  }
  persist() {
    for (const [field, value] of Object.entries({
      remote: this.url || '',
      target: this.target || '',
      etag: this.etag || '',
      dirty: String(Boolean(this.dirty)),
      missing: String(Boolean(this.missing))
    })) {
      this.graph.set(this.root, cachePredicate(field), literal(value));
    }
    const text = this.graph.write();
    return this.enqueueRecoveryWrite(async () => {
      this.requirePresent();
      await this.source.save(text);
      await this.onPersist?.(text);
    });
  }
  async acknowledgeSave(saved, revision) {
    this.target = '';
    return super.acknowledgeSave(saved, revision);
  }
  async applyFileOperation(operation, session) {
    this.requirePresent();
    this.requireAccount(
      session,
      'presenter: Reconnect this deck’s account before repairing its address.'
    );
    if (![this.url, this.target].includes(operation.source)) {
      return;
    }
    let remote;
    let matches = false;
    if (operation.kind === 'move') {
      remote = await session.perform(() =>
        loadDocument(session.client, operation.target, { redirect: 'error' })
      );
      const baseline = await this.baselineFor(operation.source).load();
      matches =
        (this.etag && this.etag === operation.etag) ||
        (baseline && sameGraph(baseline, remote.source, operation.source));
      if (matches && !remote.etag) {
        await this.baselineFor(operation.target).save(remote.source);
      }
    }
    this.url = remote ? operation.target : '';
    this.missing = false;
    this.target = '';
    this.etag = matches ? remote.etag : null;
    if (!matches) {
      this.changed();
    }
    await this.persist();
  }
  async load(session, address) {
    this.requirePresent();
    if (this.dirty) {
      throw new Error(
        'presenter: Save the local deck before opening another document.'
      );
    }
    this.requireAccount(
      session,
      'presenter: Connect with this deck’s account before opening.'
    );
    const revision = this.revision;
    const document = await session.perform(() =>
      loadDocument(session.client, address)
    );
    if (revision !== this.revision) {
      throw new Error(
        'presenter: The local deck changed while opening. Its edits are retained.'
      );
    }
    const candidate = new DeckDocument({
      owner: this.owner,
      source: local.memory('candidate', {
        turtle: new StateGraph(document.source, document.url).write()
      })
    });
    await candidate.open();
    if (!document.etag) {
      await this.baselineFor(document.url).save(
        new StateGraph(document.source, document.url).write()
      );
    }
    this.graph = candidate.graph;
    this.root = candidate.root;
    this.url = document.url;
    this.target = '';
    this.etag = document.etag;
    this.dirty = false;
    this.revision += 1;
    await this.persist();
  }
}

const registry = named('urn:muze:solid-presenter:drafts');

// Per-copy recovery policy stays in Presenter. Workspace owns the local sources;
// DeckDocument/DocumentSession retain native editing and conditional Pod saves.
class PresenterDecks {
  constructor({ owner = '', store, baselineFor } = {}) {
    this.owner = owner;
    this.store =
      store ||
      ((id) =>
        local.indexedDB('solid-presenter-drafts', {
          key: owner + '\n' + id
        }));
    this.baselineFor = baselineFor;
    this.pending = Promise.resolve();
    this.removed = new Set();
  }
  async open() {
    this.index = new StateGraph(await this.store('index').load());
    this.removed = new Set(
      this.index
        .values(registry, presenter + 'deletedDraft')
        .map((term) => term.id)
    );
    await this.finishDiscards();
    const selected = this.index.one(
      registry,
      presenter + 'selectedDraft',
      'iri'
    );
    if (selected) {
      await this.select(selected.id);
    }
    else {
      await this.create({ initial: true });
    }
    return this;
  }
  async updateIndex(change) {
    const write = this.pending
      .catch(() => {})
      .then(async () => {
        const next = this.index.clone();
        change(next);
        await this.store('index').save(next.write());
        this.index = next;
      });
    this.pending = write;
    return write;
  }
  async record(id, text) {
    if (this.removed.has(id)) {
      throw new Error('presenter-drafts: This local deck has been deleted.');
    }
    const graph = new StateGraph(text);
    const root = graph.quads.find(
      (quad) =>
        quad.predicate.id === rdf + 'type' &&
        quad.object.id === presenter + 'Deck'
    )?.subject;
    if (!root) {
      throw new Error('presenter-drafts: A native deck is required.');
    }
    const title = graph.one(root, presenter + 'title', 'string', true).value;
    const url =
      graph.one(root, presenter + 'local-remote', 'string')?.value || '';
    const target =
      graph.one(root, presenter + 'local-target', 'string')?.value || '';
    const dirty =
      graph.one(root, presenter + 'local-dirty', 'string')?.value === 'true';
    const initialFields = new Set(
      [
        'title',
        'local-remote',
        'local-target',
        'local-dirty',
        'local-etag',
        'local-missing'
      ].map((field) => presenter + field)
    );
    initialFields.add(rdf + 'type');
    const extraData = graph.quads.some(
      (quad) =>
        quad.subject.id !== root.id || !initialFields.has(quad.predicate.id)
    );
    const listed =
      dirty || url || target || title !== 'Untitled deck' || extraData;
    await this.updateIndex((index) => {
      if (this.removed.has(id)) {
        throw new Error('presenter-drafts: This local deck has been deleted.');
      }
      const subject = named(id);
      index.add(registry, presenter + 'draft', subject);
      index.set(subject, presenter + 'title', literal(title));
      index.set(subject, presenter + 'remote', url ? named(url) : undefined);
      index.set(
        subject,
        presenter + 'target',
        target ? named(target) : undefined
      );
      index.set(subject, presenter + 'dirty', literal(dirty, xsd + 'boolean'));
      index.set(
        subject,
        presenter + 'listed',
        literal(Boolean(listed), xsd + 'boolean')
      );
    });
  }
  entries() {
    return this.index
      .values(registry, presenter + 'draft')
      .filter((subject) => !this.removed.has(subject.id))
      .map((subject) => ({
        id: subject.id,
        title:
          this.index.one(subject, presenter + 'title', 'string')?.value ||
          'Untitled deck',
        url: this.index.one(subject, presenter + 'remote', 'iri')?.id || '',
        target: this.index.one(subject, presenter + 'target', 'iri')?.id || '',
        dirty:
          this.index.one(subject, presenter + 'dirty', 'boolean')?.value ===
          'true',
        listed:
          this.index.one(subject, presenter + 'listed', 'boolean')?.value ===
          'true'
      }))
      .filter((entry) => entry.listed);
  }
  matches(entry, address) {
    return (
      entry.id === address ||
      [entry.url, entry.target].includes(address) ||
      this.index
        .values(named(entry.id), presenter + 'alias')
        .some((alias) => alias.id === address)
    );
  }
  find(address) {
    return this.entries().find((entry) => this.matches(entry, address));
  }
  candidate(id) {
    return new DeckDocument({
      owner: this.owner,
      source: this.store(id),
      baselineFor: this.baselineFor,
      onPersist: (text) => this.record(id, text),
      isRemoved: () => this.removed.has(id)
    });
  }
  async read(id) {
    if (this.removed.has(id)) {
      throw new Error('presenter-drafts: This local deck has been deleted.');
    }
    if (
      !this.index
        .values(registry, presenter + 'draft')
        .some((term) => term.id === id)
    ) {
      throw new Error('presenter-drafts: This local deck is not registered.');
    }
    if (!(await this.store(id).load())) {
      throw new Error(
        'presenter-drafts: This local deck is unavailable. Its reference is retained.'
      );
    }
    return this.candidate(id).open();
  }
  async activate(id, candidate) {
    await candidate.persist();
    await this.updateIndex((index) => {
      index.set(registry, presenter + 'selectedDraft', named(id));
    });
    this.current = candidate;
    this.activeId = id;
    return candidate;
  }
  async select(id) {
    if (id === this.activeId) {
      return this.current;
    }
    if (this.current) {
      await this.current.persist();
    }
    const candidate = await this.read(id);
    return this.activate(id, candidate);
  }
  async create({ target = '', initial = false } = {}) {
    await this.current?.persist();
    const id = 'urn:uuid:' + crypto.randomUUID();
    const candidate = await this.candidate(id).open();
    candidate.target = target;
    if (!initial) {
      candidate.changed();
    }
    return this.activate(id, candidate);
  }
  async openAddress(session, address) {
    const cached = this.find(address);
    if (cached) {
      return this.select(cached.id);
    }
    await this.current.persist();
    const id = 'urn:uuid:' + crypto.randomUUID();
    const candidate = await this.candidate(id).open();
    await candidate.load(session, address);
    return this.activate(id, candidate);
  }
  async rememberReference(id, address) {
    await this.updateIndex((index) => {
      index.add(named(id), presenter + 'alias', named(address));
    });
  }
  pendingPurges() {
    return this.index
      .values(registry, presenter + 'purgeAddress')
      .map((term) => term.id);
  }
  async acknowledgePurges(addresses) {
    if (!addresses.length) {
      return;
    }
    const cleared = new Set(addresses);
    await this.updateIndex((index) => {
      index.quads = index.quads.filter(
        (quad) =>
          !(
            quad.subject.id === registry.id &&
            quad.predicate.id === presenter + 'purgeAddress' &&
            cleared.has(quad.object.id)
          )
      );
    });
  }
  async discard(address) {
    await this.current?.pending.catch(() => {});
    const affected = this.entries().filter((entry) =>
      this.matches(entry, address)
    );
    await this.updateIndex((index) => {
      index.add(registry, presenter + 'purgeAddress', named(address));
      for (const entry of affected) {
        index.add(registry, presenter + 'deletedDraft', named(entry.id));
        const addresses = [
          entry.id,
          entry.url,
          entry.target,
          ...index
            .values(named(entry.id), presenter + 'alias')
            .map((term) => term.id)
        ];
        for (const value of addresses.filter(Boolean)) {
          index.add(registry, presenter + 'purgeAddress', named(value));
        }
        if (entry.id === this.activeId) {
          index.set(registry, presenter + 'selectedDraft');
        }
      }
    });
    for (const entry of affected) {
      this.removed.add(entry.id);
    }
    // Drain any source write that started before the durable deletion marker.
    await this.current?.pending.catch(() => {});
    await this.finishDiscards();
    await this.ensureCurrent();
    return this.pendingPurges();
  }
  async ensureCurrent() {
    if (!this.current || this.removed.has(this.activeId)) {
      this.current = null;
      this.activeId = '';
      await this.create({ initial: true });
    }
    return this.current;
  }
  async finishDiscards() {
    const ids = this.index
      .values(registry, presenter + 'draft')
      .filter((term) => this.removed.has(term.id))
      .map((term) => term.id);
    for (const id of ids) {
      const subject = named(id);
      const addresses = [
        ...this.index.values(subject, presenter + 'remote'),
        ...this.index.values(subject, presenter + 'target'),
        ...this.index.values(subject, presenter + 'alias')
      ];
      await this.store(id).save('');
      for (const address of addresses) {
        await this.candidate(id).baselineFor(address.id).save('');
      }
      await this.updateIndex((index) => {
        index.quads = index.quads.filter(
          (quad) =>
            quad.subject.id !== id &&
            !(
              quad.subject.id === registry.id &&
              quad.predicate.id === presenter + 'draft' &&
              quad.object.id === id
            )
        );
        if (
          index.one(registry, presenter + 'selectedDraft', 'iri')?.id === id
        ) {
          index.set(registry, presenter + 'selectedDraft');
        }
      });
    }
  }
  async applyFileOperation(operation, session) {
    if (session?.webId !== this.owner) {
      throw new Error('presenter-drafts: Reconnect the owning account first.');
    }
    const affected = this.entries().filter((entry) =>
      [entry.url, entry.target].includes(operation.source)
    );
    for (const entry of affected) {
      const deck =
        entry.id === this.activeId ? this.current : await this.read(entry.id);
      await deck.applyFileOperation(operation, session);
      // A prior attempt may have stored the repaired copy before its registry
      // write failed. Refresh the summary even when the repair is already done.
      await this.record(entry.id, deck.graph.write());
      if (operation.kind === 'move') {
        await this.rememberReference(entry.id, operation.source);
      }
    }
  }
}

var draftsSource = new URL('../../authoring/deck-drafts.module-source-BJHUjd52.js', import.meta.url).href;

var deckSource = new URL('../../authoring/deck-data.module-source-lLWt0B6m.js', import.meta.url).href;

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <p\n  class=\"solid-app-context solid-context\"\n  data-simply-field=\"muzeSolidUiContext\"\n  data-simply-transform=\"escape_html\"\n></p>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    Presenter\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

var template$2 = "<div style=\"display:contents\"><fieldset\n  class=\"muze-solid-presenter-controls\"\n  data-simply-field=\"muzeSolidPresenterBusy\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"disabled\"\n>\n  <legend class=\"swb-visually-hidden\">Deck editor</legend>\n  <div\n    class=\"muze-solid-presenter-workspace\"\n    data-simply-field=\"muzeSolidPresenterMode\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"data-muze-solid-presenting\"\n  >\n    <div\n      class=\"muze-solid-presenter-slide-tools muze-solid-presenter-editing solid-toolbar\"\n      aria-label=\"Deck and slide actions\"\n    >\n      <span\n        class=\"solid-toolbar-title muze-solid-presenter-title\"\n        data-simply-field=\"muzeSolidPresenterTitle\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterEditTitle\"\n        aria-label=\"Edit deck title\"\n        title=\"Edit deck title\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#edit-2\"></use>\n        </svg>\n      </button>\n      <div class=\"solid-popup-scope muze-solid-presenter-deck-menu\"\n        style=\"--solid-popup-anchor: --muze-solid-presenter-deck-menu\">\n        <button\n          type=\"button\"\n          class=\"solid-tool solid-popup-trigger\"\n          popovertarget=\"muze-solid-presenter-deck-sheet\"\n        >\n          Deck\n        </button>\n        <div\n          class=\"solid-popup solid-popup-anchored muze-solid-presenter-deck-sheet\"\n          id=\"muze-solid-presenter-deck-sheet\"\n          popover=\"auto\"\n          role=\"group\"\n          aria-label=\"Deck settings\"\n        >\n          <label class=\"solid-label\"\n            >Deck document URL<input\n              class=\"solid-control\"\n              type=\"url\"\n              data-simply-field=\"muzeSolidPresenterUrl\"\n              data-simply-transform=\"escape_html\"\n          /></label>\n          <div class=\"solid-toolbar\">\n            <button\n              class=\"solid-tool\"\n              data-simply-command=\"muzeSolidPresenterSave\"\n            >\n              Save to Pod\n            </button>\n            <button\n              class=\"solid-tool\"\n              data-simply-command=\"muzeSolidPresenterOpen\"\n            >\n              Open from Pod\n            </button>\n          </div>\n          <div class=\"solid-toolbar\">\n            <button\n              class=\"solid-tool\"\n              data-simply-command=\"muzeSolidPresenterNew\"\n            >\n              New deck\n            </button>\n            <button\n              class=\"solid-tool\"\n              data-simply-command=\"muzeSolidPresenterImportLocal\"\n            >\n              Copy signed-out deck\n            </button>\n          </div>\n        </div>\n      </div>\n      <div\n        class=\"muze-solid-presenter-slide-actions\"\n        data-simply-field=\"muzeSolidPresenterSelection\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <button\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidPresenterBackground\"\n          data-simply-field=\"muzeSolidPresenterBackgroundVisibility\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#image\"></use></svg\n          >Background\n        </button>\n        <button\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidPresenterMove\"\n          data-simply-value=\"-1\"\n          aria-label=\"Move slide earlier\"\n          title=\"Move slide earlier\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#arrow-left\"></use>\n          </svg>\n          Move earlier\n        </button>\n        <button\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidPresenterMove\"\n          data-simply-value=\"1\"\n          aria-label=\"Move slide later\"\n          title=\"Move slide later\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#arrow-right\"></use>\n          </svg>\n          Move later\n        </button>\n        <button\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidPresenterRemove\"\n          aria-label=\"Remove slide\"\n          title=\"Remove slide\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#trash-2\"></use>\n          </svg>\n        </button>\n        <div\n          class=\"solid-popup-scope muze-solid-presenter-view-options\"\n        style=\"--solid-popup-anchor: --muze-solid-presenter-view-options\"\n        >\n          <button\n            type=\"button\"\n            class=\"solid-tool solid-popup-trigger\"\n            popovertarget=\"muze-solid-presenter-view-sheet\"\n          >\n            View options\n          </button>\n          <div\n            class=\"solid-popup solid-popup-anchored muze-solid-presenter-deck-sheet\"\n            id=\"muze-solid-presenter-view-sheet\"\n            popover=\"auto\"\n            role=\"group\"\n            aria-label=\"Slide view options\"\n            data-simply-list=\"muzeSolidPresenterRegions\"\n          >\n            <template\n              ><div>\n                <span\n                  data-simply-field=\"label\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n                <button\n                  class=\"solid-tool\"\n                  data-simply-command=\"muzeSolidPresenterRetryRegion\"\n                  data-simply-value=\":value.id\"\n                >\n                  Retry\n                </button>\n                <button\n                  class=\"solid-tool\"\n                  data-simply-command=\"muzeSolidPresenterUseProvider\"\n                  data-simply-value=\":value.id\"\n                >\n                  Use preferred provider\n                </button>\n                <button\n                  class=\"solid-tool\"\n                  data-simply-command=\"muzeSolidPresenterDiscardRegion\"\n                  data-simply-value=\":value.id\"\n                  hidden\n                  data-simply-field=\"discard\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"hidden\"\n                >\n                  Discard view and its draft\n                </button>\n              </div></template\n            >\n          </div>\n        </div>\n      </div>\n    </div>\n    <div class=\"muze-solid-presenter-panels\">\n      <nav\n        class=\"muze-solid-presenter-filmstrip muze-solid-presenter-editing\"\n        aria-label=\"Slides\"\n      >\n        <ol\n          class=\"muze-solid-presenter-list\"\n          data-simply-list=\"muzeSolidPresenterSlides\"\n          data-simply-list-key=\"id\"\n        >\n          <template rel=\"muze-solid-presenter-thumbnail\"></template>\n        </ol>\n      </nav>\n      <section\n        class=\"muze-solid-presenter-current\"\n        aria-label=\"Current slide\"\n        data-simply-field=\"muzeSolidPresenterSelection\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <div class=\"muze-solid-presenter-stage\">\n          <div style=\"display:contents\" data-feature=\"muze-solid-presenter-regions\" data-simply-field=\"layout\"><template id=\"muze-solid-presenter-regions\"><div\n  class=\"muze-solid-presenter-canvas\"\n  data-simply-list=\"muzeSolidPresenterRegions\"\n>\n  <template\n    ><section\n      class=\"muze-solid-presenter-region\"\n      data-simply-field=\"attributes\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"data-region data-kind aria-label\"\n    >\n      <iframe\n        class=\"muze-solid-presenter-frame\"\n        tabindex=\"-1\"\n        referrerpolicy=\"no-referrer\"\n        data-simply-field=\"frame\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"src hidden title data-region-id aria-busy aria-hidden inert data-muze-solid-ui-loading tabindex style\"\n      ></iframe>\n      <p\n        role=\"status\"\n        data-simply-field=\"status\"\n        data-simply-transform=\"escape_html\"\n        class=\"muze-solid-presenter-region-status\"\n      ></p></section\n  ></template>\n</div>\n</template></div>\n        </div>\n        <nav\n          class=\"muze-solid-presenter-navigation solid-toolbar\"\n          aria-label=\"Presentation controls\"\n        >\n          <button\n            class=\"solid-tool\"\n            data-simply-command=\"muzeSolidPresenterStep\"\n            data-simply-value=\"-1\"\n            aria-label=\"Previous slide\"\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#chevron-left\"></use>\n            </svg>\n          </button>\n          <span\n            role=\"status\"\n            data-simply-field=\"muzeSolidPresenterPosition\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n          <button\n            class=\"solid-tool\"\n            data-simply-command=\"muzeSolidPresenterStep\"\n            data-simply-value=\"1\"\n            aria-label=\"Next slide\"\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#chevron-right\"></use>\n            </svg>\n          </button>\n          <button\n            class=\"solid-tool\"\n            data-simply-command=\"muzeSolidPresenterExit\"\n          >\n            Exit presentation\n          </button>\n        </nav>\n      </section>\n      <div\n        class=\"muze-solid-presenter-empty\"\n        data-simply-field=\"muzeSolidPresenterEmpty\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <p>Start with a slide.</p>\n        <button\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidPresenterAdd\"\n          data-simply-value=\"image\"\n        >\n          Add slide\n        </button>\n      </div>\n    </div>\n    <p\n      role=\"status\"\n      class=\"muze-solid-presenter-status muze-solid-presenter-editing\"\n      data-simply-field=\"muzeSolidPresenterStatus\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </div>\n</fieldset>\n\n<dialog\n  class=\"ds-dialog solid-dialog muze-solid-presenter-title-dialog\"\n  data-simply-behavior=\"solidDialog\"\n  aria-labelledby=\"muze-solid-presenter-title-heading\"\n>\n  <form\n    class=\"swb-dialog-form\"\n    data-simply-command=\"muzeSolidPresenterSaveTitle\"\n  >\n    <header class=\"solid-dialog-header\">\n      <h2 id=\"muze-solid-presenter-title-heading\" class=\"swb-dialog-title\">\n        Deck title\n      </h2>\n      <button\n        type=\"button\"\n        class=\"ds-button solid-marker-button solid-dialog-close\"\n        data-simply-command=\"solidCloseDialog\"\n        aria-label=\"Close deck title\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </header>\n    <div class=\"solid-dialog-content\">\n      <label class=\"solid-label\"\n        >Title<input\n          class=\"solid-control\"\n          name=\"deck-title\"\n          data-simply-field=\"muzeSolidPresenterTitleDraft\"\n          autofocus\n      /></label>\n      <p\n        role=\"status\"\n        data-simply-field=\"muzeSolidPresenterStatus\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <footer class=\"solid-dialog-footer\">\n      <button\n        type=\"submit\"\n        class=\"ds-button solid-button solid-button-primary\"\n      >\n        Apply\n      </button>\n      <button\n        type=\"button\"\n        class=\"ds-button solid-button\"\n        data-simply-command=\"solidCloseDialog\"\n      >\n        Cancel\n      </button>\n    </footer>\n  </form>\n</dialog>\n</div>";

var thumbnail = "<li>\n  <button\n    class=\"muze-solid-presenter-slide-button solid-list-state\"\n    data-simply-command=\"muzeSolidPresenterSelect\"\n    data-simply-value=\":value.id\"\n    data-simply-field=\"attributes\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-current aria-label title data-muze-solid-slide\"\n  >\n    <span class=\"muze-solid-presenter-thumbnail\" aria-hidden=\"true\">\n      <img\n        class=\"muze-solid-presenter-thumbnail-image\"\n        alt=\"\"\n        data-simply-field=\"image\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"src hidden\"\n      />\n      <span\n        class=\"muze-solid-presenter-thumbnail-text\"\n        data-simply-field=\"fragment\"\n        data-simply-transform=\"muzeSolidPresenterRichText\"\n      ></span>\n    </span>\n    <span\n      class=\"muze-solid-presenter-thumbnail-number\"\n      data-simply-field=\"number\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </button>\n</li>\n";

var styles$1 = "@layer theme {\n  .muze-solid-presenter {\n    --muze-presenter-surface: var(--ds-color-background, Canvas);\n    --muze-presenter-color: var(--ds-color, CanvasText);\n  }\n}\n@layer component {\n  .muze-solid-presenter {\n    min-width: 0;\n    color: var(--muze-presenter-color);\n  }\n  .muze-solid-presenter-controls {\n    border: 0;\n    padding: 0;\n    margin: 0;\n    min-width: 0;\n  }\n  .muze-solid-presenter-workspace {\n    --muze-presenter-editing: block;\n  }\n\n  .muze-solid-presenter-slide-actions {\n    display: contents;\n  }\n  .muze-solid-presenter-panels {\n    display: grid;\n    grid-template-columns: 176px minmax(0, 1fr);\n    gap: 16px;\n  }\n  .muze-solid-presenter-filmstrip {\n    max-height: calc(100dvh - 160px);\n    overflow: auto;\n    padding: 12px;\n  }\n  .muze-solid-presenter-list {\n    display: flex;\n    flex-direction: column;\n    gap: 16px;\n    padding: 0;\n    margin: 0;\n    list-style: none;\n  }\n  .muze-solid-presenter-slide-button {\n    display: block;\n    width: 100%;\n    border: 0;\n    padding: 4px;\n    color: inherit;\n    text-align: center;\n  }\n  .muze-solid-presenter-thumbnail {\n    display: grid;\n    place-items: center;\n    position: relative;\n    aspect-ratio: 16/9;\n    background: #243b53;\n    overflow: hidden;\n    container-type: inline-size;\n  }\n  .muze-solid-presenter-thumbnail-image {\n    position: absolute;\n    width: 100%;\n    height: 100%;\n    object-fit: cover;\n  }\n  .muze-solid-presenter-thumbnail-text {\n    z-index: 1;\n    max-width: 84%;\n    color: white;\n    font: 500 5cqw/1.25 system-ui;\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n    text-shadow: 0 1px 3px #0009;\n  }\n  .muze-solid-presenter-thumbnail-number {\n    display: block;\n    font-size: 0.75rem;\n    padding-top: 4px;\n  }\n  .muze-solid-presenter-current {\n    min-width: 0;\n    display: flex;\n    flex-direction: column;\n  }\n  .muze-solid-presenter-view-options {\n    margin-left: auto;\n  }\n  .muze-solid-presenter-stage {\n    display: grid;\n    place-items: center;\n    min-width: 0;\n    min-height: 0;\n    padding: 12px 16px 12px 0;\n  }\n  .muze-solid-presenter-canvas {\n    position: relative;\n    width: min(100%, calc((100dvh - 220px) * 16 / 9));\n    aspect-ratio: 16/9;\n    background: #243b53;\n    overflow: hidden;\n    box-shadow: 0 4px 20px #0003;\n  }\n  .muze-solid-presenter-region {\n    position: absolute;\n    inset: 0;\n  }\n  .muze-solid-presenter-region[data-kind='text'] {\n    z-index: 2;\n  }\n  .muze-solid-presenter-region[data-kind='image'] {\n    z-index: 1;\n  }\n  /* Keep existing two-text drafts readable without offering another template. */\n  .muze-solid-presenter-canvas:has([data-region='body'][data-kind='text'])\n    [data-region='title'] {\n    bottom: 55%;\n  }\n  .muze-solid-presenter-region[data-region='body'][data-kind='text'] {\n    top: 45%;\n  }\n  .muze-solid-presenter-frame {\n    width: 100%;\n    height: 100%;\n    border: 0;\n    position: absolute;\n    inset: 0;\n    background: transparent;\n  }\n  .muze-solid-presenter-region-status {\n    position: absolute;\n    bottom: 0;\n    margin: 0;\n    background: Canvas;\n    color: CanvasText;\n    font-size: 0.875rem;\n    z-index: 3;\n  }\n  .muze-solid-presenter-region-status:empty {\n    display: none;\n  }\n  .muze-solid-presenter-navigation {\n    display: none;\n    align-items: center;\n    justify-content: center;\n  }\n  .muze-solid-presenter-status {\n    margin: 0;\n    padding: 4px 12px;\n    font-size: 0.75rem;\n    opacity: 0.8;\n  }\n  .muze-solid-presenter-empty {\n    min-height: 55vh;\n    display: grid;\n    place-content: center;\n    justify-items: center;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting] {\n    position: fixed;\n    inset: 0;\n    z-index: 110;\n    background: #111;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting]\n    .muze-solid-presenter-editing {\n    display: none;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting]\n    .muze-solid-presenter-panels {\n    display: block;\n    height: 100%;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting]\n    .muze-solid-presenter-current {\n    height: 100%;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting]\n    .muze-solid-presenter-stage {\n    flex: 1;\n    padding: 0;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting]\n    .muze-solid-presenter-canvas {\n    width: min(100vw, calc((100dvh - 48px) * 16 / 9));\n    box-shadow: none;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting]\n    .muze-solid-presenter-frame {\n    pointer-events: none;\n  }\n  .muze-solid-presenter-workspace[data-muze-solid-presenting]\n    .muze-solid-presenter-navigation {\n    display: flex;\n  }\n  @media (max-width: 650px) {\n    .muze-solid-presenter-panels {\n      grid-template-columns: minmax(0, 1fr);\n      gap: 0;\n    }\n    .muze-solid-presenter-filmstrip {\n      padding: 4px 8px;\n      max-height: none;\n    }\n    .muze-solid-presenter-list {\n      flex-direction: row;\n      gap: 8px;\n    }\n    .muze-solid-presenter-list > li {\n      flex: 0 0 88px;\n    }\n    .muze-solid-presenter-stage {\n      padding: 8px;\n    }\n  }\n}\n@layer page {\n  .swb-presenter {\n    --swb-main-padding: 0;\n  }\n  .swb-presenter:has([data-muze-solid-presenting]) .swb-suite-account-owner {\n    visibility: hidden;\n  }\n  @media (max-width: 850px) {\n    .swb-presenter .swb-account-name[data-simply-command='muzeSolidUiOwnProfile'] {\n      display: none;\n    }\n  }\n  @media (max-width: 500px) {\n    .swb-presenter .swb-suite-header:not([data-muze-solid-ui-content-view]) {\n      padding-block-start: 3.5rem;\n    }\n    .swb-presenter .swb-suite-header > .swb-account {\n      position: absolute;\n      inset-block-start: 0;\n      inset-inline-end: 0;\n    }\n    .swb-presenter .muze-solid-ui-app-toolbar {\n      padding: 0;\n    }\n    .swb-presenter .muze-solid-ui-app-toolbar .solid-tool {\n      padding-inline: 6px;\n    }\n  }\n}\n";

const muzeSolidPresenter = {
  components: { solidToolbar, solidDialog },
  transformers: {
    muzeSolidPresenterRichText(context, next) {
      const api = this.app.api;
      context.value = {
        innerHTML: api.renderCobalt(
          api.validateFragment(context.value || { text: '', annotations: [] })
        )
      };
      return next(context);
    }
  },
  templates: {
    'muze-solid-presenter': template$2,
    'muze-solid-presenter-thumbnail': thumbnail
  },
  styles: { 'muze-solid-presenter': styles$1 },
  events: {
    muzeSolidPresenterFullscreen: {
      target() {
        return document;
      },
      type: 'fullscreenchange',
      action: 'muzeSolidPresenterFullscreen'
    },
    muzeSolidPresenterKey: {
      target: 'window',
      type: 'keydown',
      action: 'muzeSolidPresenterKey'
    }
  },
  commands: {
    muzeSolidPresenterEditTitle() {
      this.data.muzeSolidPresenterTitleDraft = this.runtime.deck.title;
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-presenter-title-dialog')
      );
    },
    muzeSolidPresenterSaveTitle(form) {
      const title = new FormData(form).get('deck-title');
      return this.actions.muzeSolidPresenterRun(
        async () => {
          this.runtime.deck.change(this.runtime.deck.root.id, 'title', title);
          await this.actions.muzeSolidPresenterPersist();
          await this.actions.solidCloseDialog(form.closest('dialog'));
        },
        { disableControls: false }
      );
    },
    muzeSolidPresenterBackground() {
      const image = this.data.muzeSolidPresenterRegions.find(
        (region) => region.kind === 'image'
      );
      if (image) {
        return this.actions.muzeSolidPresenterRun(() =>
          this.actions.muzeSolidPresenterEditRegion(image.id)
        );
      }
    },
    muzeSolidPresenterNew() {
      return this.commands.call('muzeSolidPresenterNewDeck');
    },
    muzeSolidPresenterImportLocal() {
      return this.actions.muzeSolidPresenterRun(async () => {
        const deck = this.runtime.deck;
        if (!deck.owner) {
          throw new Error(
            'presenter: Choose an account first to copy your signed-out deck.'
          );
        }
        if (deck.dirty || deck.slides().length) {
          throw new Error(
            'presenter: Start an empty deck before copying your signed-out deck.'
          );
        }
        const signedOut = await new this.api.PresenterDecks().open();
        const saved = signedOut.current;
        if (!saved.slides().length) {
          throw new Error(
            'presenter: No signed-out deck was found on this device.'
          );
        }
        deck.graph = saved.content();
        deck.root = saved.root;
        deck.url = '';
        deck.etag = null;
        deck.dirty = true;
        deck.revision += 1;
        await this.actions.muzeSolidPresenterPersist();
        await this.actions.muzeSolidPresenterShowSlide();
      });
    },
    muzeSolidPresenterAdd(_element, layout) {
      return this.actions.muzeSolidPresenterRun(async () => {
        if (!(await this.actions.muzeSolidPresenterCloseViews())) {
          return;
        }
        this.runtime.selected = this.runtime.deck.addSlide(
          layout,
          this.runtime.selected
        );
        await this.actions.muzeSolidPresenterPersist();
        await this.actions.muzeSolidPresenterShowSlide();
        await this.actions.muzeSolidPresenterRevealSlide();
      });
    },
    muzeSolidPresenterSelect(_element, id) {
      return this.actions.muzeSolidPresenterRun(() =>
        this.actions.muzeSolidPresenterSelect(id)
      );
    },
    muzeSolidPresenterMove(_element, offset) {
      return this.actions.muzeSolidPresenterRun(
        async () => {
          this.runtime.deck.moveSlide(this.runtime.selected, Number(offset));
          await this.actions.muzeSolidPresenterPersist();
          this.data.muzeSolidPresenterStatus =
            'Slide position: ' +
            this.data.muzeSolidPresenterPosition.replace(' / ', ' of ') +
            '. ' +
            this.data.muzeSolidPresenterStatus;
          await this.actions.muzeSolidPresenterRevealSlide();
        },
        { disableControls: false }
      );
    },
    muzeSolidPresenterRemove() {
      return this.actions.muzeSolidPresenterRun(async () => {
        if (!(await this.actions.muzeSolidPresenterCloseViews())) {
          return;
        }
        const slides = this.runtime.slides.view.current;
        const index = slides.findIndex(
          (slide) => slide.id === this.runtime.selected
        );
        const previous = slides[index - 1]?.id || '';
        this.runtime.deck.removeSlide(this.runtime.selected);
        this.runtime.selected = previous;
        await this.actions.muzeSolidPresenterPersist();
        await this.actions.muzeSolidPresenterShowSlide();
        await this.actions.muzeSolidPresenterRevealSlide();
      });
    },
    muzeSolidPresenterSave() {
      return this.actions.muzeSolidPresenterRun(async () => {
        await this.actions.muzeSolidPresenterCollectAll();
        const previous = this.runtime.deck.target;
        await this.runtime.deck.save(
          this.runtime.host.requireSession(),
          this.data.muzeSolidPresenterUrl
        );
        await this.actions.muzeSolidPresenterPersist();
        await this.actions.muzeSolidPresenterUpdateCollectionSummary(previous);
      });
    },
    muzeSolidPresenterOpen() {
      return this.actions.muzeSolidPresenterRun(async () => {
        await this.actions.muzeSolidPresenterOpenDeck(
          this.data.muzeSolidPresenterUrl
        );
        await this.actions.muzeSolidPresenterShowDeck();
      });
    },
    muzeSolidPresenterPresent() {
      const workspace = this.container.querySelector(
        '.muze-solid-presenter-workspace'
      );
      const fullscreen = this.runtime.selected
        ? workspace.requestFullscreen?.().catch(() => {})
        : null;
      return this.actions.muzeSolidPresenterRun(async () => {
        if (!this.runtime.selected) {
          throw new Error('presenter: Add a slide before presenting.');
        }
        await this.actions.muzeSolidPresenterCollectAll();
        await fullscreen;
        this.runtime.presenting = true;
        this.data.muzeSolidPresenterMode = { 'data-muze-solid-presenting': '' };
        await new Promise((resolve) => requestAnimationFrame(resolve));
        this.runtime.focusPresentation = true;
        await this.actions.muzeSolidPresenterResize();
      });
    },
    muzeSolidPresenterExit() {
      this.actions.muzeSolidPresenterExit();
    },
    muzeSolidPresenterStep(_element, offset) {
      return this.actions.muzeSolidPresenterRun(() =>
        this.actions.muzeSolidPresenterStep(Number(offset))
      );
    }
  },
  actions: {
    async muzeSolidPresenterInitialize() {
      const host = this.runtime.host;
      host.onAppAction = (command) => {
        if (command.startsWith('muzeSolidPresenter')) {
          return this.commands.call(command);
        }
        if (command === 'add') {
          if (this.data.muzeSolidPresenterOverviewVisibility.hidden !== '') {
            return this.commands.call('muzeSolidPresenterNewDeck');
          }
          return this.commands.muzeSolidPresenterAdd.call(this, null, 'image');
        }
        if (command === 'present') {
          return this.commands.muzeSolidPresenterPresent.call(this);
        }
      };
      host.view.data.muzeSolidUiAppTools = [
        {
          command: 'add',
          label: 'Add slide',
          icon: { href: '../assets/feather-icons.svg#plus' },
          attributes: { 'data-muze-solid-action': 'add' }
        },
        {
          command: 'present',
          label: 'Present',
          icon: { href: '../assets/feather-icons.svg#play' },
          attributes: { 'data-muze-solid-action': 'present' }
        }
      ];
      for (const [command, label, icon] of [
        ['Collections', 'Collections', 'book-open'],
        ['CollectionTools', '', 'more-vertical'],
        ['CurrentDeck', 'Current deck', 'file-text'],
        ['Save', 'Save', 'save'],
        ['Status', '', 'info']
      ]) {
        host.view.data.muzeSolidUiAppTools.push({
          command: 'muzeSolidPresenter' + command,
          label,
          icon: { href: '../assets/feather-icons.svg#' + icon },
          attributes: {
            'aria-label':
              command === 'Status'
                ? 'Presenter status'
                : label || 'Collection options',
            popovertarget:
              command === 'Status' ? 'muze-solid-presenter-status' : null,
            'data-muze-solid-action': 'muzeSolidPresenter' + command
          }
        });
      }
      const statusTool = host.view.data.muzeSolidUiAppTools.find(
        (tool) => tool.command === 'muzeSolidPresenterStatus'
      );
      simply.effect(() => {
        const overview =
          this.data.muzeSolidPresenterOverviewVisibility.hidden !== '';
        this.data.muzeSolidPresenterStatusDisplay = overview
          ? this.data.muzeSolidPresenterCollectionMessage
          : this.data.muzeSolidPresenterStatus;
        const busy = this.data.muzeSolidPresenterBusy.disabled === '';
        for (const entry of this.data.muzeSolidCollectionEntries) {
          if (entry.entryActionAttributes) {
            entry.entryActionAttributes.disabled = busy ? '' : null;
          }
        }
        const attention =
          overview &&
          (this.runtime.collectionFailure ||
            this.runtime.collection?.error ||
            !this.runtime.collection);
        const dirty = overview
          ? this.runtime.collection?.dirty
          : this.runtime.deck?.dirty;
        const icon = busy
          ? 'loader'
          : attention
            ? 'alert-triangle'
            : dirty
              ? 'hard-drive'
              : 'check-circle';
        statusTool.icon.href = '../assets/feather-icons.svg#' + icon;
        statusTool.attributes['aria-label'] = attention
          ? 'Presenter needs attention. Show status'
          : 'Show Presenter status';
      });
      host.view.data.muzeSolidUiAppToolbar = { hidden: null };
      this.runtime.thumbnailUrls = new Map();
      const slides = simply.model({ data: [], options: {} });
      slides.addEffect(function (input) {
        return simply.effect(() =>
          jaqt.from(input.current)
            .orderBy({ position: jaqt.asc })
            .toArray()
        );
      });
      this.runtime.slides = slides;
      this.runtime.slideEffect = simply.effect(() => {
        this.data.muzeSolidPresenterSlides = slides.view.current;
      });
      this.runtime.appState = new this.api.AppState();
      host.manage({
        capabilities: [],
        canClose: async () => ({
          allowed:
            !this.runtime.busy &&
            (await this.actions.muzeSolidPresenterCloseViews())
        }),
        getState: () => {
          this.runtime.appState.set(
            this.api.apps + 'presenterSlide',
            this.runtime.selected,
            'iri'
          );
          return this.runtime.appState.snapshot();
        },
        restoreState: async (state) => {
          this.runtime.appState.restore(state);
          const selected = this.runtime.appState.read(
            this.api.apps + 'presenterSlide',
            'iri'
          );
          // Initial managed state can arrive after the local deck has opened.
          // An absent bookmark must not erase that deck's current selection.
          if (!selected || selected === this.runtime.selected) {
            return;
          }
          if (
            this.runtime.deck &&
            this.data.muzeSolidPresenterEditorVisibility.hidden === null
          ) {
            await this.actions.muzeSolidPresenterSelect(selected);
          }
          else {
            this.runtime.selected = selected;
          }
        }
      });
      host.beforeAccountLeave = async () => {
        if (
          this.runtime.busy ||
          !(await this.actions.muzeSolidPresenterCloseViews())
        ) {
          throw new Error(
            'presenter: Finish the current task before changing accounts.'
          );
        }
        await this.runtime.deck?.persist();
      };
      host.onConnect = () => this.actions.muzeSolidPresenterAccount();
      host.onContext = () => this.actions.muzeSolidPresenterAccount();
      this.eventBindings.start();
      await host.ready;
      if (host.managed?.ready) {
        host.capabilityBroker = undefined;
      }
      await this.actions.muzeSolidPresenterAccount();
    },
    async muzeSolidPresenterAccount() {
      const host = this.runtime.host;
      const owner = host.selectedWebId || '';
      if (this.runtime.deck?.owner === owner) {
        return;
      }
      if (this.runtime.openingAccount) {
        return this.runtime.openingAccount;
      }
      const open = async () => {
        await this.runtime.deck?.persist();
        if (!(await this.actions.muzeSolidPresenterCloseViews())) {
          return;
        }
        for (const url of this.runtime.thumbnailUrls.values()) {
          if (url) {
            URL.revokeObjectURL(url);
          }
        }
        this.runtime.thumbnailUrls.clear();
        this.runtime.decks = await new this.api.PresenterDecks({
          owner
        }).open();
        this.runtime.deck = this.runtime.decks.current;
        this.runtime.collection = null;
        this.runtime.collectionUrl = '';
        if (this.runtime.collectionList) {
          this.runtime.collectionList.state.data = [];
          this.runtime.collectionGroups.state.data = [];
        }
        await this.actions.muzeSolidPresenterFinishLocalCleanup();
        if (!host.managed?.ready) {
          this.runtime.broker ||= new this.api.WorkspaceBroker({
            resolveProvider: (capability) => {
              const key = Object.keys(this.api.providerCapabilities).find(
                (key) => this.api.providerCapabilities[key] === capability
              );
              return host.preferences[key]?.url;
            },
            embeddedProviders: [
              ...[
                this.api.viewResourceCapability,
                this.api.viewTextCapability,
                this.api.createTextCapability,
                this.api.editTextCapability
              ].map((capability) => ({
                capability,
                url: new URL('../viewer/', location.href).href
              })),
              {
                capability: this.api.browseCapability,
                url: new URL('../files/', location.href).href
              },
              {
                capability:
                  'https://vocab.muze.nl/capabilities/edit-preferences',
                url: new URL('../preferences/', location.href).href
              }
            ]
          });
        }
        this.data.muzeSolidPresenterUrl = this.runtime.deck.url || '';
        this.actions.muzeSolidPresenterProject();
        this.data.muzeSolidPresenterStatus =
          'Local deck restored on this device.';
        await this.actions.muzeSolidPresenterInitializeCollections(owner);
      };
      this.runtime.openingAccount = open();
      try {
        await this.runtime.openingAccount;
      }
      finally {
        this.runtime.openingAccount = null;
      }
    },
    async muzeSolidPresenterRun(operation, { disableControls = true } = {}) {
      if (this.runtime.busy) {
        return;
      }
      this.runtime.busy = true;
      if (disableControls) {
        for (const tool of this.runtime.host.view.data.muzeSolidUiAppTools) {
          tool.attributes = {
            ...tool.attributes,
            disabled: tool.attributes.popovertarget ? null : ''
          };
        }
        this.data.muzeSolidPresenterBusy = { disabled: '' };
      }
      try {
        await operation();
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          this.data.muzeSolidPresenterStatus = error.message;
        }
      }
      finally {
        this.runtime.busy = false;
        if (disableControls) {
          for (const tool of this.runtime.host.view.data.muzeSolidUiAppTools) {
            tool.attributes = { ...tool.attributes, disabled: null };
          }
          this.data.muzeSolidPresenterBusy = { disabled: null };
        }
        this.actions.muzeSolidPresenterUpdateCollectionTools();
        if (this.runtime.pendingCollectionNavigation) {
          this.runtime.pendingCollectionNavigation = false;
          await this.actions.muzeSolidPresenterCollectionHistory();
        }
        if (this.runtime.focusPresentation) {
          this.runtime.focusPresentation = false;
          this.actions.muzeSolidPresenterFocus(
            '[data-simply-command="muzeSolidPresenterExit"]',
            true
          );
        }
      }
    },
    cleanup() {
      if (this.runtime.slideEffect) {
        simply.destroy(this.runtime.slideEffect);
      }
      this.runtime.slides?.destroy();
    },
    muzeSolidPresenterProject() {
      const deck = this.runtime.deck;
      this.data.muzeSolidPresenterTitle = deck.title || 'Untitled presentation';
      if (this.data.muzeSolidPresenterEditorVisibility?.hidden !== '') {
        document.title = deck.title.trim() || 'Untitled presentation';
      }
      simply.untracked(() => {
        this.runtime.slides.state.data = deck.slides().map((slide) => {
          const regions = deck.regions(slide.id);
          const text = regions.find((region) => region.name === 'title');
          const image = regions.find((region) => region.kind === 'image');
          const number = slide.position + 1;
          const url =
            image?.resource && this.runtime.thumbnailUrls.get(image.resource);
          return {
            ...slide,
            number,
            fragment: text?.fragment || { text: '', annotations: [] },
            image: { src: url || null, hidden: url ? null : '' },
            attributes: {
              'data-muze-solid-slide': slide.id,
              'aria-current':
                slide.id === this.runtime.selected ? 'true' : null,
              'aria-label':
                'Slide ' +
                number +
                (text?.fragment.text ? ': ' + text.fragment.text : ''),
              title: text?.fragment.text || 'Slide ' + number
            }
          };
        });
      });
      this.actions.muzeSolidPresenterThumbnails();
      const ordered = jaqt.from(deck.slides())
        .orderBy({ position: jaqt.asc })
        .toArray();
      this.data.muzeSolidPresenterPosition =
        ordered.findIndex((slide) => slide.id === this.runtime.selected) +
        1 +
        ' / ' +
        ordered.length;
    },
    async muzeSolidPresenterPersist() {
      await this.runtime.deck.persist();
      this.actions.muzeSolidPresenterProject();
      this.data.muzeSolidPresenterStatus = this.runtime.deck.dirty
        ? 'Saved on this device. Pod copy has not been updated.'
        : this.runtime.deck.url
          ? 'Saved on this device and Pod.'
          : 'Saved on this device.';
      await this.runtime.host.managed?.publish();
    },
    async muzeSolidPresenterSelect(id) {
      if (!(await this.actions.muzeSolidPresenterCloseViews())) {
        return;
      }
      this.runtime.selected = id;
      await this.actions.muzeSolidPresenterShowSlide();
    },
    async muzeSolidPresenterShowSlide() {
      const slides = jaqt.from(this.runtime.deck.slides())
        .orderBy({ position: jaqt.asc })
        .toArray();
      const slide =
        slides.find((slide) => slide.id === this.runtime.selected) || slides[0];
      this.runtime.selected = slide?.id || '';
      this.data.muzeSolidPresenterSelection = { hidden: slide ? null : '' };
      this.data.muzeSolidPresenterEmpty = { hidden: slide ? '' : null };
      this.data.muzeSolidPresenterSlideTitle = slide?.title || '';
      this.actions.muzeSolidPresenterProject();
      this.data.muzeSolidPresenterBackgroundVisibility = {
        hidden:
          slide &&
          this.runtime.deck
            .regions(slide.id)
            .some((region) => region.kind === 'image')
            ? null
            : ''
      };
      this.data.muzeSolidPresenterRegions = slide
        ? this.runtime.deck.regions(slide.id).map((region) => ({
            ...region,
            label: region.name === 'title' ? 'Title' : 'Content',
            editLabel:
              region.kind === 'image'
                ? 'Choose image'
                : region.text
                  ? 'Edit text'
                  : 'Create text',
            attributes: {
              'data-region': region.name,
              'data-kind': region.kind,
              'aria-label': region.name
            },
            status: '',
            discard: { hidden: '' },
            frame: {
              hidden: '',
              src: 'about:blank',
              title: region.name,
              'data-region-id': region.id
            }
          }))
        : [];
      const results = await Promise.allSettled(
        this.data.muzeSolidPresenterRegions.map((region) =>
          this.actions.muzeSolidPresenterOpenRegion(region.id)
        )
      );
      for (const result of results) {
        if (result.status === 'rejected') {
          this.data.muzeSolidPresenterStatus = result.reason.message;
        }
      }
    },
    async muzeSolidPresenterStep(offset) {
      const slides = this.runtime.slides.view.current;
      const index = slides.findIndex(
        (slide) => slide.id === this.runtime.selected
      );
      const next = slides[index + offset];
      if (next) {
        await this.actions.muzeSolidPresenterSelect(next.id);
      }
    },
    async muzeSolidPresenterRevealSlide() {
      const deck = this.runtime.deck;
      const selected = this.runtime.selected;
      if (!deck.slides().some((slide) => slide.id === selected)) {
        return;
      }
      await this.binding.whenIdle();
      if (this.runtime.deck !== deck || this.runtime.selected !== selected) {
        return;
      }
      const button = this.container.querySelector(
        '[data-muze-solid-slide="' + CSS.escape(selected) + '"]'
      );
      button?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'instant'
      });
    },
    async muzeSolidPresenterFocus(selector, presenting, selectText = false) {
      const deck = this.runtime.deck;
      const focus = () => {
        if (
          this.runtime.presenting !== presenting ||
          this.runtime.deck !== deck ||
          (selectText &&
            this.data.muzeSolidPresenterEditorVisibility.hidden === '')
        ) {
          return;
        }
        const button = this.container.closest('#app').querySelector(selector);
        if (!button?.isConnected) {
          return;
        }
        if (button.matches(':disabled') || !button.checkVisibility()) {
          requestAnimationFrame(focus);
          return;
        }
        button.focus();
        if (selectText) {
          button.select?.();
        }
      };
      await Promise.all([
        this.binding.whenIdle(),
        this.runtime.host.view.binding.whenIdle()
      ]);
      focus();
    },
    async muzeSolidPresenterExit() {
      this.runtime.presenting = false;
      if (document.fullscreenElement) {
        await document.exitFullscreen?.().catch(() => {});
      }
      this.data.muzeSolidPresenterMode = { 'data-muze-solid-presenting': null };
      this.actions.muzeSolidPresenterFocus(
        '[data-muze-solid-action="present"]',
        false
      );
      requestAnimationFrame(() => this.actions.muzeSolidPresenterResize());
    },
    muzeSolidPresenterFullscreen() {
      if (!document.fullscreenElement && this.runtime.presenting) {
        this.actions.muzeSolidPresenterExit();
      }
    },
    async muzeSolidPresenterThumbnails() {
      const deck = this.runtime.deck;
      const owner = deck.owner;
      for (const slide of deck.slides()) {
        const image = deck
          .regions(slide.id)
          .find((region) => region.kind === 'image' && region.resource);
        if (!image || this.runtime.thumbnailUrls.has(image.resource)) {
          continue;
        }
        this.runtime.thumbnailUrls.set(image.resource, null);
        try {
          const host = this.runtime.host;
          const client =
            host.session?.client ||
            this.api.createSolidMetroClient(image.resource, {
              oidc: false,
              oldm: false
            });
          const read = async () =>
            this.api.requireOk(await client.get(image.resource));
          const response = host.session
            ? await host.session.perform(read)
            : await read();
          const blob = await response.blob();
          if (
            !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(
              blob.type
            )
          ) {
            continue;
          }
          if (this.runtime.deck.owner !== owner) {
            continue;
          }
          this.runtime.thumbnailUrls.set(
            image.resource,
            URL.createObjectURL(blob)
          );
          this.actions.muzeSolidPresenterProject();
        }
        catch {
          /* Keep the text thumbnail usable when image bytes are offline. */
        }
      }
    },
    muzeSolidPresenterKey(event) {
      if (
        !this.runtime.presenting ||
        event.defaultPrevented ||
        event.target.closest('input, textarea, select, dialog')
      ) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        this.actions.muzeSolidPresenterExit();
      }
      else if (
        ['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp'].includes(event.key)
      ) {
        event.preventDefault();
        const offset = ['ArrowLeft', 'PageUp'].includes(event.key) ? -1 : 1;
        this.actions.muzeSolidPresenterRun(() =>
          this.actions.muzeSolidPresenterStep(offset)
        );
      }
    }
  }
};

var template$1 = "<div\n  class=\"muze-solid-presenter-canvas\"\n  data-simply-list=\"muzeSolidPresenterRegions\"\n>\n  <template\n    ><section\n      class=\"muze-solid-presenter-region\"\n      data-simply-field=\"attributes\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"data-region data-kind aria-label\"\n    >\n      <iframe\n        class=\"muze-solid-presenter-frame\"\n        tabindex=\"-1\"\n        referrerpolicy=\"no-referrer\"\n        data-simply-field=\"frame\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"src hidden title data-region-id aria-busy aria-hidden inert data-muze-solid-ui-loading tabindex style\"\n      ></iframe>\n      <p\n        role=\"status\"\n        data-simply-field=\"status\"\n        data-simply-transform=\"escape_html\"\n        class=\"muze-solid-presenter-region-status\"\n      ></p></section\n  ></template>\n</div>\n";

const muzeSolidPresenterRegions = {
  templates: { 'muze-solid-presenter-regions': template$1 },
  events: {
    muzeSolidPresenterMessages: {
      target: 'window',
      type: 'message',
      action: 'muzeSolidPresenterMessage'
    },
    muzeSolidPresenterResize: {
      subscribe(notify) {
        const observer = new ResizeObserver(notify);
        observer.observe(this.container);
        const frames = new Set();
        const trackFrames = () => {
          for (const frame of frames) {
            if (!this.container.contains(frame)) {
              observer.unobserve(frame);
              frames.delete(frame);
            }
          }
          for (const frame of this.container.querySelectorAll(
            '.muze-solid-presenter-frame'
          )) {
            if (!frames.has(frame)) {
              frames.add(frame);
              observer.observe(frame);
            }
          }
        };
        const changes = new MutationObserver(trackFrames);
        changes.observe(this.container, { childList: true, subtree: true });
        trackFrames();
        return () => {
          observer.disconnect();
          changes.disconnect();
        };
      },
      action: 'muzeSolidPresenterResize'
    }
  },
  commands: {
    muzeSolidPresenterUseProvider(_element, id) {
      return this.actions.muzeSolidPresenterRun(async () => {
        const region = this.actions.muzeSolidPresenterRegion(id);
        const previous = this.runtime.views.get(id);
        if (previous && !(await previous.close())) {
          return;
        }
        this.runtime.views.delete(id);
        const provider = await this.actions
          .muzeSolidPresenterBroker()
          .embeddedProvider(
            region.kind === 'text'
              ? this.api.editTextCapability
              : this.api.viewResourceCapability
          );
        this.runtime.deck.change(id, 'provider', provider, 'iri');
        region.provider = provider;
        await this.actions.muzeSolidPresenterPersist();
        await this.actions.muzeSolidPresenterOpenRegion(id);
      });
    },
    muzeSolidPresenterEditRegion(_element, id) {
      return this.actions.muzeSolidPresenterRun(() =>
        this.actions.muzeSolidPresenterEditRegion(id)
      );
    },
    muzeSolidPresenterRetryRegion(_element, id) {
      return this.actions.muzeSolidPresenterRun(() =>
        this.actions.muzeSolidPresenterOpenRegion(id)
      );
    },
    muzeSolidPresenterDiscardRegion(_element, id) {
      return this.actions.muzeSolidPresenterRun(async () => {
        const view = this.runtime.views.get(id);
        if (view) {
          await view.close({ discard: true });
          this.runtime.views.delete(id);
        }
      });
    }
  },
  actions: {
    muzeSolidPresenterBroker() {
      const host = this.runtime.host;
      return host.managed?.ready ? host.managed : this.runtime.broker;
    },
    muzeSolidPresenterRegion(id) {
      return this.data.muzeSolidPresenterRegions.find(
        (region) => region.id === id
      );
    },
    muzeSolidPresenterMessage(event) {
      for (const [id, view] of this.runtime.views) {
        view.receive(event);
        if (
          event.data?.type === 'solid-apps:text-changed' &&
          event.source === view.frame.contentWindow &&
          event.origin === view.url?.origin &&
          event.data.generation === view.generation
        ) {
          this.actions.muzeSolidPresenterCollectText(id).catch((error) => {
            this.data.muzeSolidPresenterStatus = error.message;
          });
        }
      }
    },
    muzeSolidPresenterPresentation(frame) {
      const size = frame.getBoundingClientRect();
      return {
        interaction:
          !this.runtime.presenting &&
          this.actions.muzeSolidPresenterRegion(frame.dataset.regionId)
            ?.kind === 'text'
            ? 'interactive'
            : 'passive',
        geometry: 'bounded',
        fit:
          this.actions.muzeSolidPresenterRegion(frame.dataset.regionId)
            ?.kind === 'image'
            ? 'cover'
            : 'contain',
        width: size.width,
        height: size.height,
        visible: !document.hidden
      };
    },
    muzeSolidPresenterAppearance(region) {
      return {
        font: 'system-ui',
        fontSize: region.name === 'title' ? 28 : 18,
        lineHeight: 1.5,
        foreground: '#111827',
        background: region.kind === 'text' ? 'transparent' : '#243b53'
      };
    },
    async muzeSolidPresenterResize() {
      const revision = (this.runtime.resizeRevision || 0) + 1;
      this.runtime.resizeRevision = revision;
      for (const [id, view] of this.runtime.views) {
        if (revision !== this.runtime.resizeRevision) {
          return;
        }
        if (!view.support || view.retired) {
          continue;
        }
        const region = this.actions.muzeSolidPresenterRegion(id);
        try {
          await view.update(
            this.actions.muzeSolidPresenterAppearance(region),
            this.actions.muzeSolidPresenterPresentation(view.frame)
          );
          if (
            revision !== this.runtime.resizeRevision ||
            this.runtime.views.get(id) !== view
          ) {
            continue;
          }
          region.status = '';
          region.frame = {
            ...region.frame,
            style: '',
            tabindex:
              !this.runtime.presenting && region.kind === 'text' ? '0' : '-1'
          };
        }
        catch (error) {
          if (
            revision === this.runtime.resizeRevision &&
            this.runtime.views.get(id) === view
          ) {
            region.status = error.message;
            // Keep the measured geometry: display:none would trigger another
            // resize and replace the useful fit error with a zero-size failure.
            region.frame = { ...region.frame, style: 'visibility:hidden' };
          }
        }
      }
    },
    muzeSolidPresenterFrame(id) {
      return new Promise((resolve, reject) => {
        const check = () => {
          const frame = [
            ...this.container.querySelectorAll('.muze-solid-presenter-frame')
          ].find((frame) => frame.dataset.regionId === id);
          if (frame) {
            clearTimeout(timer);
            observer.disconnect();
            resolve(frame);
          }
        };
        const observer = new MutationObserver(check);
        observer.observe(this.container, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-region-id']
        });
        const timer = setTimeout(() => {
          observer.disconnect();
          reject(
            new Error(
              'presenter: The region did not appear. Select the slide again.'
            )
          );
        }, 3000);
        check();
      });
    },
    async muzeSolidPresenterOpenRegion(id) {
      const region = this.actions.muzeSolidPresenterRegion(id);
      const previous = this.runtime.views.get(id);
      if (previous) {
        try {
          if (!(await previous.close())) {
            return;
          }
          this.runtime.views.delete(id);
        }
        catch (error) {
          region.status = 'Could not confirm safe closure. ' + error.message;
          region.discard = { hidden: null };
          return;
        }
      }
      if (region.kind === 'image' && !region.resource) {
        region.status = '';
        return;
      }
      try {
        const frame = await this.actions.muzeSolidPresenterFrame(id);
        const broker = this.actions.muzeSolidPresenterBroker();
        const capability =
          region.kind === 'text'
            ? this.api.editTextCapability
            : this.api.viewResourceCapability;
        const provider = await broker.embeddedProvider(capability);
        if (
          region.provider &&
          new URL(region.provider).href !== new URL(provider).href
        ) {
          throw new Error(
            'presenter: The saved viewer differs from your current preference. Choose Use preferred viewer to update its saved binding.'
          );
        }
        const view = new this.api.EmbeddedView({
          broker,
          frame,
          capability,
          change: (state) => {
            if (this.runtime.views.get(id) !== view) {
              return;
            }
            if (state.src) {
              region.frame = {
                ...region.frame,
                src: state.src,
                hidden: state.closed ? '' : null,
                'aria-busy': state.closed ? 'false' : 'true',
                'aria-hidden': 'true',
                inert: '',
                'data-muze-solid-ui-loading': state.closed ? null : ''
              };
            }
            region.status = state.ready || state.closed ? '' : state.status;
            if (state.ready) {
              region.frame = {
                ...region.frame,
                // The replacement provider has confirmed a usable surface.
                // Retire visibility left by the previous failed view update.
                style: '',
                'aria-busy': 'false',
                tabindex: region.kind === 'text' ? '0' : '-1',
                'aria-hidden': null,
                inert: null,
                'data-muze-solid-ui-loading': null
              };
            }
            if (state.failed) {
              region.frame = { ...region.frame, hidden: '' };
              region.discard = { hidden: null };
            }
          }
        });
        this.runtime.views.set(id, view);
        const url = this.api.launchUrl(provider, {
          webId: this.runtime.host.selectedWebId,
          ...(region.kind === 'image' ? { resource: region.resource } : {})
        });
        // Reveal the empty frame before measuring the bounded content area.
        region.frame = { ...region.frame, hidden: null };
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await view.open(url, {
          ...(region.kind === 'text'
            ? {
                access: 'host-draft',
                id,
                text: region.text,
                fragment: region.fragment,
                surface: 'slide-text'
              }
            : { resource: region.resource, contentKind: 'image' }),
          appearance: this.actions.muzeSolidPresenterAppearance(region),
          presentation: this.actions.muzeSolidPresenterPresentation(frame)
        });
        if (region.kind === 'text' && !this.runtime.presenting) {
          await this.actions.muzeSolidPresenterCollectText(id);
        }
      }
      catch (error) {
        region.status = error.message;
      }
    },
    async muzeSolidPresenterCollectAll() {
      for (const [id, view] of this.runtime.views) {
        if (view.support?.editable) {
          await this.actions.muzeSolidPresenterCollectText(id);
        }
      }
    },
    async muzeSolidPresenterCollectText(id) {
      const region = this.actions.muzeSolidPresenterRegion(id);
      const view = this.runtime.views.get(id);
      if (!region || !view || view.retired || region.kind !== 'text') {
        return;
      }
      this.runtime.collections ||= new Map();
      const previous = this.runtime.collections.get(id);
      if (previous) {
        previous.again = true;
        return previous.promise;
      }
      const state = { again: false, promise: null };
      this.runtime.collections.set(id, state);
      const collect = async () => {
        do {
          state.again = false;
          const result = await view.operation('read');
          if (result.id !== id || this.runtime.views.get(id) !== view) {
            throw new Error('presenter: Stale editor reply.');
          }
          if (!Number.isSafeInteger(result.revision) || result.revision < 0) {
            throw new Error('presenter: Invalid editor revision.');
          }
          const fragment = this.api.validateFragment(result.fragment);
          if (JSON.stringify(region.fragment) !== JSON.stringify(fragment)) {
            this.runtime.deck.editText(id, fragment);
            region.fragment = fragment;
            region.text = fragment.text;
          }
          // A prior write may have failed after updating the in-memory graph.
          // Always confirm durable deck storage before acknowledging the draft.
          await this.actions.muzeSolidPresenterPersist();
          await view.operation('acknowledge', { revision: result.revision });
        } while (state.again);
      };
      state.promise = collect();
      try {
        await state.promise;
      }
      finally {
        this.runtime.collections.delete(id);
      }
    },
    async muzeSolidPresenterCloseViews() {
      await this.actions.muzeSolidPresenterCollectAll();
      const closed = [];
      let allowed = true;
      for (const [id, view] of this.runtime.views) {
        const region = this.actions.muzeSolidPresenterRegion(id);
        try {
          if (!(await view.close())) {
            this.data.muzeSolidPresenterStatus =
              'Finish the current view before changing slides.';
            region.discard = { hidden: null };
            allowed = false;
            break;
          }
          this.runtime.views.delete(id);
          closed.push(id);
        }
        catch (error) {
          region.status = 'Could not confirm safe closure. ' + error.message;
          region.discard = { hidden: null };
          allowed = false;
          break;
        }
      }
      if (!allowed) {
        // A later region can veto closure. Reopen already released read-only
        // siblings from the unchanged deck; retain the vetoing frame and draft.
        const results = await Promise.allSettled(
          closed.map((id) => this.actions.muzeSolidPresenterOpenRegion(id))
        );
        for (const result of results) {
          if (result.status === 'rejected') {
            this.data.muzeSolidPresenterStatus = result.reason.message;
          }
        }
      }
      return allowed;
    },
    async muzeSolidPresenterEditRegion(id) {
      const region = this.actions.muzeSolidPresenterRegion(id);
      const host = this.runtime.host;
      const broker = this.actions.muzeSolidPresenterBroker();
      const image = region.kind === 'image';
      const capability = image
        ? this.api.browseCapability
        : region.text
          ? this.api.editTextCapability
          : this.api.createTextCapability;
      const provider = await broker.embeddedProvider(capability);
      const input = image
        ? {}
        : {
            version: 1,
            access: 'host-draft',
            id,
            text: region.text
          };
      let result;
      host.capabilityBroker = broker.target ? broker : undefined;
      try {
        result = await host.muzeSolidUiInvoke(
          capability,
          this.api.launchUrl(provider, { webId: host.selectedWebId }),
          input,
          image ? 'Choose an image' : 'Edit text'
        );
      }
      finally {
        host.capabilityBroker = undefined;
      }
      if (image) {
        const url = this.api.httpUrl(result?.['@id']);
        this.runtime.deck.change(id, 'resource', url, 'iri');
        region.resource = url;
      }
      else {
        const draft = this.api.textDraft({ ...result, access: 'host-draft' });
        if (draft.id !== id) {
          throw new Error('presenter: The editor returned another region.');
        }
        this.runtime.deck.change(id, 'text', draft.text);
        region.text = draft.text;
        region.editLabel = draft.text ? 'Edit text' : 'Create text';
      }
      const viewer = await broker.embeddedProvider(
        image ? this.api.viewResourceCapability : this.api.viewTextCapability
      );
      this.runtime.deck.change(id, 'provider', viewer, 'iri');
      region.provider = viewer;
      await this.actions.muzeSolidPresenterPersist();
      await this.actions.muzeSolidPresenterOpenRegion(id);
    }
  }
};

var template = "<div style=\"display:contents\"><section\n  class=\"muze-solid-presenter-collections-overview\"\n  data-simply-field=\"muzeSolidPresenterOverviewVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n  aria-label=\"Deck collection\"\n>\n  <div style=\"display:contents\" data-feature=\"muze-solid-collection-browser\" data-simply-field=\"layout\"><template id=\"muze-solid-collection-browser\"><div\n  class=\"solid-list-details muze-solid-collection-browser-layout\"\n  data-simply-field=\"muzeSolidCollectionAppearance\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-layout\"\n>\n  <nav\n    class=\"ds-panels-pane ds-panels-list swb-list-pane muze-solid-collection-browser-categories\"\n    aria-label=\"Categories\"\n  >\n    <ul\n      class=\"muze-solid-collection-browser-entries\"\n      data-simply-list=\"muzeSolidCollectionCategories\"\n    >\n      <template\n        ><li>\n          <a\n            class=\"solid-list-row solid-list-state\"\n            data-simply-command=\"muzeSolidCollectionCategory\"\n            data-simply-value=\":value.id\"\n            data-simply-field=\"attributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href,aria-current,data-muze-solid-collection-category\"\n          >\n            <span\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </nav>\n  <section\n    class=\"ds-panels-pane ds-panels-details swb-list-pane muze-solid-collection-browser-details\"\n    aria-labelledby=\"muze-solid-collection-browser-heading\"\n  >\n    <h2\n      id=\"muze-solid-collection-browser-heading\"\n      class=\"muze-solid-collection-browser-heading\"\n      data-simply-field=\"muzeSolidCollectionCategoryTitle\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <ul\n      class=\"muze-solid-collection-browser-entries\"\n      data-simply-list=\"muzeSolidCollectionEntries\"\n    >\n      <template\n        ><li class=\"muze-solid-collection-browser-item\">\n          <a\n            class=\"solid-tool muze-solid-collection-browser-link\"\n            data-simply-command=\"muzeSolidCollectionChoose\"\n            data-simply-value=\":value.id\"\n            data-simply-field=\"linkAttributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href,data-muze-solid-collection-entry,aria-label\"\n          >\n            <svg\n              class=\"ds-icon ds-icon-feather muze-solid-collection-browser-new-icon\"\n              aria-hidden=\"true\"\n              data-simply-field=\"iconAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <use href=\"../assets/feather-icons.svg#plus\"></use>\n            </svg>\n            <span\n              class=\"muze-solid-collection-browser-preview\"\n              aria-hidden=\"true\"\n              data-simply-field=\"previewVisibility\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <img\n                class=\"muze-solid-collection-browser-preview-image\"\n                alt=\"\"\n                data-simply-field=\"previewImage\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"src hidden\"\n              />\n              <span\n                class=\"muze-solid-collection-browser-preview-title\"\n                data-simply-field=\"previewTitle\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n              <span\n                class=\"muze-solid-collection-browser-preview-body\"\n                data-simply-field=\"previewBody\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </span>\n            <span\n              class=\"muze-solid-collection-browser-local-status\"\n              role=\"img\"\n              hidden\n              data-simply-field=\"localStatusAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden title aria-label\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use\n                  data-simply-field=\"localStatusIcon\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"href\"\n                ></use>\n              </svg>\n            </span>\n            <span\n              class=\"muze-solid-collection-browser-title\"\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              class=\"muze-solid-collection-browser-detail\"\n              data-simply-field=\"detail\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a>\n          <div\n            class=\"muze-solid-collection-browser-overlay\"\n            hidden\n            data-simply-field=\"entryActionVisibility\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <button\n              type=\"button\"\n              class=\"solid-tool muze-solid-collection-browser-delete\"\n              data-simply-command=\"muzeSolidCollectionEntryAction\"\n              data-simply-value=\":value.id\"\n              data-simply-field=\"entryActionAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-label title disabled\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use href=\"../assets/feather-icons.svg#trash-2\"></use>\n              </svg>\n            </button>\n          </div></li\n      ></template>\n    </ul>\n  </section>\n</div>\n</template></div>\n</section>\n<dialog\n  class=\"ds-dialog solid-dialog muze-solid-presenter-collection-dialog\"\n  data-simply-behavior=\"solidDialog\"\n  aria-labelledby=\"muze-solid-presenter-collection-heading\"\n>\n  <header class=\"solid-dialog-header\">\n    <h2\n      id=\"muze-solid-presenter-collection-heading\"\n      tabindex=\"-1\"\n      class=\"swb-dialog-title\"\n    >\n      Deck collections\n    </h2>\n    <button\n      type=\"button\"\n      class=\"ds-button solid-marker-button solid-dialog-close\"\n      data-simply-command=\"solidCloseDialog\"\n      aria-label=\"Close dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n  </header>\n  <div class=\"solid-dialog-content\">\n    <div class=\"muze-solid-presenter-collection-tools\">\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterCreateCollection\"\n      >\n        Create collection\n      </button>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterOpenCollection\"\n      >\n        Open collection\n      </button>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterDefaultCollection\"\n      >\n        Make default\n      </button>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterSyncCollection\"\n      >\n        Sync / Retry\n      </button>\n    </div>\n    <div style=\"display:contents\" data-feature=\"muze-solid-collection-discovery\" data-simply-field=\"layout\"><template id=\"muze-solid-collection-discovery\"><section aria-label=\"Registered resources\">\n  <p\n    role=\"status\"\n    data-simply-field=\"muzeSolidCollectionDiscoveryStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <div\n    hidden\n    data-simply-field=\"muzeSolidRegisteredCollectionSection\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <h3>Registered collections</h3>\n    <ul\n      aria-label=\"Registered collections\"\n      data-simply-list=\"muzeSolidRegisteredCollections\"\n    >\n      <template\n        ><li>\n          <a\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-muze-solid-registered-resource\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              data-simply-field=\"id\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </div>\n  <div\n    hidden\n    data-simply-field=\"muzeSolidRegisteredItemSection\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <h3>Linked items</h3>\n    <ul aria-label=\"Linked items\" data-simply-list=\"muzeSolidRegisteredItems\">\n      <template\n        ><li>\n          <a\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-muze-solid-registered-resource\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              data-simply-field=\"id\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </div>\n</section>\n</template></div>\n    <label class=\"solid-label\"\n      >Collection name\n      <input\n        class=\"solid-control\"\n        data-simply-field=\"muzeSolidPresenterCollectionName\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"value\"\n        data-simply-command=\"muzeSolidPresenterRenameCollection\"\n      />\n    </label>\n    <form\n      class=\"muze-solid-presenter-collection-form\"\n      data-simply-command=\"muzeSolidPresenterCollectionGroup\"\n    >\n      <label class=\"solid-label\"\n        >New category<input\n          class=\"solid-control\"\n          name=\"title\"\n          required\n      /></label>\n      <button class=\"solid-tool\" type=\"submit\">Add category</button>\n    </form>\n    <button\n      class=\"solid-tool\"\n      data-simply-command=\"muzeSolidPresenterCollectionAdd\"\n    >\n      Add existing deck\n    </button>\n    <ul\n      class=\"muze-solid-collection-browser-entries\"\n      data-simply-list=\"muzeSolidCollectionManagementEntries\"\n    >\n      <template\n        ><li>\n          <button\n            class=\"solid-tool\"\n            data-simply-command=\"muzeSolidPresenterCollectionEntry\"\n            data-simply-value=\":value.id\"\n            data-simply-field=\"actionAttributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"aria-label\"\n          >\n            <span\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </button></li\n      ></template>\n    </ul>\n    <section\n      data-simply-field=\"muzeSolidPresenterOperationVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      aria-label=\"Recorded file operation\"\n    >\n      <p\n        data-simply-field=\"muzeSolidPresenterOperationMessage\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterOperationRetry\"\n      >\n        Retry file operation\n      </button>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterOperationCancel\"\n      >\n        Stop operation, retain files\n      </button>\n    </section>\n  </div>\n</dialog>\n<dialog\n  class=\"ds-dialog solid-dialog muze-solid-presenter-entry-dialog\"\n  data-simply-behavior=\"solidDialog\"\n  aria-labelledby=\"muze-solid-presenter-entry-heading\"\n>\n  <header class=\"solid-dialog-header\">\n    <h2\n      id=\"muze-solid-presenter-entry-heading\"\n      tabindex=\"-1\"\n      class=\"swb-dialog-title\"\n      data-simply-field=\"muzeSolidPresenterEntryTitle\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <button\n      type=\"button\"\n      class=\"ds-button solid-marker-button solid-dialog-close\"\n      data-simply-command=\"solidCloseDialog\"\n      aria-label=\"Close dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n  </header>\n  <div class=\"solid-dialog-content\">\n    <p\n      data-simply-field=\"muzeSolidPresenterEntryUrl\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <label class=\"solid-label\"\n      >Category\n      <span class=\"solid-select-wrap\"\n        ><select\n          class=\"solid-select solid-control\"\n          data-simply-command=\"muzeSolidPresenterEntryGroup\"\n          data-simply-list=\"muzeSolidCollectionEntryGroups\"\n        >\n          <template\n            ><option\n              data-simply-field=\"option\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"value label\"\n            ></option\n          ></template></select\n        ><span class=\"solid-chevron\" aria-hidden=\"true\"></span\n      ></span>\n    </label>\n    <button\n      class=\"solid-tool\"\n      data-simply-command=\"muzeSolidPresenterClearGroups\"\n    >\n      Clear categories\n    </button>\n    <div class=\"muze-solid-presenter-collection-tools\">\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterRemoveReference\"\n      >\n        Remove from collection\n      </button>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterMoveDeck\"\n      >\n        Move file\n      </button>\n      <button\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidPresenterDeleteDeck\"\n      >\n        Permanently delete file\n      </button>\n    </div>\n    <p>\n      Removing a link leaves the source file intact. Confirmed deletion removes\n      the deck and its local drafts and previews. There is no recovery copy.\n    </p>\n  </div>\n</dialog>\n\n<section\n  id=\"muze-solid-presenter-status\"\n  popover\n  class=\"solid-popup muze-solid-presenter-status-popover\"\n  aria-labelledby=\"muze-solid-presenter-status-heading\"\n>\n  <h2 id=\"muze-solid-presenter-status-heading\">Presenter status</h2>\n  <p\n    data-simply-field=\"muzeSolidPresenterStatusDisplay\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n</section>\n</div>";

var styles = "@layer page {\n  .swb-presenter:has([data-muze-solid-presenter-collection-mode='overview']) {\n    --swb-main-display: flex;\n    --swb-main-overflow: hidden;\n    --swb-main-padding: 0;\n    --swb-content-flex: 1;\n    --swb-content-min-height: 0;\n    --swb-content-overflow: hidden;\n  }\n}\n@layer component {\n  .muze-solid-presenter[data-muze-solid-presenter-collection-mode='overview'] {\n    display: flex;\n    flex-direction: column;\n    block-size: 100%;\n    min-block-size: 0;\n  }\n  .muze-solid-presenter-collections-overview {\n    display: flex;\n    flex-direction: column;\n    flex: 1;\n    min-block-size: 0;\n    inline-size: 100%;\n    max-inline-size: 80rem;\n    box-sizing: border-box;\n  }\n  .muze-solid-presenter-collections-overview[hidden],\n  .muze-solid-presenter-editor[hidden] {\n    display: none;\n  }\n  .muze-solid-presenter-collection-dialog,\n  .muze-solid-presenter-entry-dialog {\n    inline-size: min(42rem, calc(100vw - 2rem));\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-presenter-collection-tools,\n  .muze-solid-presenter-collection-form {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: end;\n    gap: 6px;\n    margin-block: 12px;\n  }\n  .muze-solid-presenter-status-popover {\n    inset: 4rem 1rem auto auto;\n    margin: 0;\n    max-inline-size: min(28rem, calc(100vw - 2rem));\n    padding: 12px;\n    background: var(--muze-presenter-surface, Canvas);\n    color: var(--muze-presenter-color, CanvasText);\n    font: inherit;\n  }\n}\n";

// Preview data is a projection. It never becomes the current editable deck.
function firstSlidePreview(deck) {
  const slide = jaqt.from(deck.slides()).orderBy({ position: jaqt.asc }).toArray()[0];
  if (!slide) {
    return { title: 'No slides yet', body: '', image: '' };
  }
  const regions = deck.regions(slide.id);
  return {
    title:
      regions.find((region) => region.name === 'title')?.fragment.text || '',
    body:
      regions.find((region) => region.name === 'body' && region.kind === 'text')
        ?.fragment.text || '',
    image: regions.find((region) => region.kind === 'image')?.resource || ''
  };
}

const muzeSolidPresenterPreviews = {
  events: {
    muzeSolidPresenterPreviewCards: {
      subscribe(notify) {
        const visible = new IntersectionObserver((entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              visible.unobserve(entry.target);
              notify(entry.target.dataset.muzeSolidCollectionEntry);
            }
          }
        });
        const observe = () => {
          for (const link of this.container.querySelectorAll(
            '[data-muze-solid-collection-entry]:not([data-muze-solid-collection-entry="new"])'
          )) {
            visible.observe(link);
          }
        };
        const changes = new MutationObserver(observe);
        changes.observe(this.container, { childList: true, subtree: true });
        observe();
        return () => {
          changes.disconnect();
          visible.disconnect();
          for (const record of this.runtime.deckPreviews?.records.values() ||
            []) {
            if (record.imageUrl) {
              URL.revokeObjectURL(record.imageUrl);
            }
          }
        };
      },
      action: 'muzeSolidPresenterRequestPreview'
    }
  },
  actions: {
    muzeSolidPresenterPreviewState() {
      return (this.runtime.deckPreviews ||= {
        records: new Map(),
        attempted: new Set(),
        queue: Promise.resolve(),
        generation: 0,
        writes: new Set()
      });
    },
    muzeSolidPresenterPreviewFields(address) {
      const deck = this.runtime.deck;
      const state = this.actions.muzeSolidPresenterPreviewState();
      const record = state.records.get(deck.owner + '\n' + address);
      const current = [
        deck.url,
        deck.target,
        this.runtime.decks?.activeId
      ].includes(address);
      const preview = current ? firstSlidePreview(deck) : record;
      const imageUrl = preview?.image === record?.image ? record?.imageUrl : '';
      return {
        previewVisibility: { hidden: null },
        previewTitle: preview ? preview.title : 'Loading preview…',
        previewBody: preview?.body || '',
        previewImage: { src: imageUrl || null, hidden: imageUrl ? null : '' }
      };
    },
    muzeSolidPresenterProjectPreview(address) {
      const entry = this.runtime.collectionList?.state.data.find(
        (entry) => entry.document === address
      );
      if (entry) {
        Object.assign(
          entry,
          this.actions.muzeSolidPresenterPreviewFields(address)
        );
      }
    },
    muzeSolidPresenterRequestPreview(id) {
      const entry = this.runtime.collectionList?.state.data.find(
        (entry) => entry.id === id && !entry.deleted
      );
      if (!entry) {
        return;
      }
      const owner = this.runtime.deck.owner;
      const address = entry.document;
      const state = this.actions.muzeSolidPresenterPreviewState();
      const key =
        owner +
        '\n' +
        address +
        '\n' +
        ([
          this.runtime.deck.url,
          this.runtime.deck.target,
          this.runtime.decks?.activeId
        ].includes(address)
          ? this.runtime.deck.revision
          : 'remote');
      if (state.attempted.has(key)) {
        return;
      }
      state.attempted.add(key);
      // Serial reads bound optional traffic even when several cards intersect.
      state.queue = state.queue
        .catch(() => {})
        .then(async () => {
          const stillListed = this.runtime.collectionList?.state.data.some(
            (entry) =>
              entry.id === id && entry.document === address && !entry.deleted
          );
          if (
            !stillListed ||
            this.runtime.deck.owner !== owner ||
            this.data.muzeSolidPresenterOverviewVisibility.hidden === ''
          ) {
            state.attempted.delete(key);
            return;
          }
          await this.actions.muzeSolidPresenterLoadPreview(owner, address);
        });
      return state.queue;
    },
    async muzeSolidPresenterLoadPreview(owner, address) {
      const state = this.actions.muzeSolidPresenterPreviewState();
      const key = owner + '\n' + address;
      const source = this.api.local.indexedDB('solid-presenter-previews', {
        key
      });
      const session = this.runtime.host.session;
      const generation = state.generation;
      const active = () =>
        this.runtime.deck.owner === owner &&
        this.runtime.host.session === session &&
        state.generation === generation;
      const project = async (text) => {
        const deck = await new this.api.DeckDocument({
          owner,
          source: this.api.local.memory(key, {
            turtle: new StateGraph(text, address).write()
          })
        }).open();
        if (!active()) {
          return;
        }
        const previous = state.records.get(key);
        if (previous?.imageUrl) {
          URL.revokeObjectURL(previous.imageUrl);
        }
        const record = firstSlidePreview(deck);
        state.records.set(key, record);
        this.actions.muzeSolidPresenterProjectPreview(address);
        if (record.image) {
          await this.actions.muzeSolidPresenterPreviewImage(
            record,
            owner,
            session,
            address,
            generation
          );
        }
        if (active()) {
          this.actions.muzeSolidPresenterProjectPreview(address);
        }
      };
      try {
        const current = this.runtime.deck;
        const local = this.runtime.decks?.find(address);
        if (local || [current.url, current.target].includes(address)) {
          const deck =
            !local || local.id === this.runtime.decks.activeId
              ? current
              : await this.runtime.decks.read(local.id);
          const text = deck.content().write();
          if (!active()) {
            return;
          }
          await this.actions.muzeSolidPresenterPreviewWrite(() =>
            source.save(text)
          );
          if (!active()) {
            await source.save('');
            return;
          }
          await project(text);
          return;
        }
        const cached = await source.load();
        if (cached) {
          try {
            await project(cached);
          }
          catch {
            // A malformed preview cache must not prevent a fresh native read.
          }
        }
        if (!session || session.webId !== owner) {
          return;
        }
        const remote = await session.perform(
          () =>
            this.api.loadDocument(session.client, address, {
              redirect: 'error'
            }),
          { interactive: false }
        );
        if (active()) {
          await project(remote.source);
          if (active()) {
            await this.actions.muzeSolidPresenterPreviewWrite(() =>
              source.save(remote.source)
            );
            if (!active()) {
              await source.save('');
            }
          }
        }
      }
      catch {
        if (active() && !state.records.has(key)) {
          state.records.set(key, {
            title: 'Preview unavailable',
            body: '',
            image: ''
          });
          this.actions.muzeSolidPresenterProjectPreview(address);
        }
        // An optional preview never replaces the current draft or opens sign-in.
      }
    },
    muzeSolidPresenterPreviewWrite(work) {
      const state = this.actions.muzeSolidPresenterPreviewState();
      const write = Promise.resolve().then(work);
      state.writes.add(write);
      return write.finally(() => state.writes.delete(write));
    },
    async muzeSolidPresenterPurgePreviews(addresses) {
      if (!addresses.length) {
        return;
      }
      const owner = this.runtime.deck.owner;
      const state = this.actions.muzeSolidPresenterPreviewState();
      state.generation += 1;
      state.attempted.clear();
      // Wait only for local cache writes already started, never network reads.
      // Clearing afterwards prevents a pending commit from restoring raw bytes.
      await Promise.allSettled([...state.writes]);
      for (const address of addresses) {
        const key = owner + '\n' + address;
        const source = this.api.local.indexedDB('solid-presenter-previews', {
          key
        });
        const record = state.records.get(key);
        let image = record?.image;
        const text = await source.load();
        if (!image && text) {
          try {
            const deck = await new this.api.DeckDocument({
              owner,
              source: this.api.local.memory(key, {
                turtle: new StateGraph(text, address).write()
              })
            }).open();
            image = firstSlidePreview(deck).image;
          }
          catch {
            /* A malformed cached preview is still removed below. */
          }
        }
        await source.save('');
        if (record?.imageUrl) {
          URL.revokeObjectURL(record.imageUrl);
        }
        state.records.delete(key);
        if (image && globalThis.caches) {
          const cache = await caches.open('solid-presenter-preview-images');
          await cache.delete(
            this.actions.muzeSolidPresenterPreviewImageKey(owner, image)
          );
        }
      }
    },
    muzeSolidPresenterPreviewImageKey(owner, image) {
      return new URL(
        '/.muze-solid-presenter-preview/' +
          encodeURIComponent(owner) +
          '/' +
          encodeURIComponent(image),
        location.origin
      ).href;
    },
    async muzeSolidPresenterPreviewImage(
      record,
      owner,
      session,
      address,
      generation
    ) {
      const active = () =>
        this.runtime.deck.owner === owner &&
        this.runtime.host.session === session &&
        this.actions.muzeSolidPresenterPreviewState().generation === generation;
      let cache;
      const cacheKey = this.actions.muzeSolidPresenterPreviewImageKey(
        owner,
        record.image
      );
      const apply = async (response) => {
        const blob = await response.blob();
        if (
          !active() ||
          !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(
            blob.type
          )
        ) {
          return;
        }
        if (record.imageUrl) {
          URL.revokeObjectURL(record.imageUrl);
        }
        record.imageUrl = URL.createObjectURL(blob);
      };
      try {
        cache = await caches.open('solid-presenter-preview-images');
        const cached = await cache.match(cacheKey);
        if (cached) {
          await apply(cached);
          this.actions.muzeSolidPresenterProjectPreview(address);
        }
      }
      catch {
        /* A blocked browser cache must not block the card. */
      }
      try {
        if (!session || session.webId !== owner) {
          return;
        }
        const response = await session.perform(
          async () =>
            this.api.requireOk(await session.client.get(record.image)),
          { interactive: false }
        );
        if (active()) {
          const copy = response.clone();
          await apply(response);
          if (active() && record.imageUrl && cache) {
            await this.actions.muzeSolidPresenterPreviewWrite(() =>
              cache.put(cacheKey, copy)
            );
          }
        }
      }
      catch {
        /* Keep cached image bytes or the native text preview. */
      }
    }
  }
};

const muzeSolidPresenterCollections = {
  templates: { 'muze-solid-presenter-collections': template },
  styles: { 'muze-solid-presenter-collections': styles },
  components: {
    muzeSolidCollectionBrowser,
    muzeSolidCollectionDiscovery,
    solidDialog,
    muzeSolidPresenterPreviews
  },
  api: {
    muzeSolidRegisteredDocument: {
      collectionType: documentCollections + 'Collection',
      type: presenter + 'Deck',
      label: 'Deck',
      title: presenter + 'title'
    },
    muzeSolidCollectionBrowser: {
      cards: true,
      allLabel: 'All decks',
      newLabel: 'New deck',
      create: 'muzeSolidPresenterNewDeck',
      select: 'muzeSolidPresenterCollectionSelect',
      entryAction: 'muzeSolidPresenterRemoveDeck',
      project: 'muzeSolidPresenterProjectCollection',
      route: 'muzeSolidPresenterCollectionRoute',
      link: 'muzeSolidPresenterCollectionLink'
    }
  },
  events: {
    muzeSolidPresenterCollectionNavigation: {
      target() {
        return window;
      },
      type: 'popstate',
      action: 'muzeSolidPresenterCollectionHistory'
    }
  },
  commands: {
    muzeSolidPresenterCollections() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        if (!(await this.actions.muzeSolidPresenterCloseViews())) {
          return;
        }
        await this.runtime.deck.persist();
        if (
          !this.runtime.collection &&
          !this.runtime.collectionUrl &&
          this.runtime.deck.owner
        ) {
          await this.actions.muzeSolidPresenterDefaultDeckCollection();
        }
        this.actions.muzeSolidPresenterShowCollection();
      });
    },
    muzeSolidPresenterCurrentDeck() {
      return this.actions.muzeSolidPresenterCollectionRun(() =>
        this.actions.muzeSolidPresenterShowDeck()
      );
    },
    muzeSolidPresenterCollectionTools() {
      this.actions.muzeSolidPresenterProjectCollection();
      this.actions.muzeSolidDiscoverCollections();
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-presenter-collection-dialog')
      );
    },
    muzeSolidPresenterNewDeck() {
      return this.actions.muzeSolidPresenterCollectionRun(() =>
        this.actions.muzeSolidPresenterCreateDeck()
      );
    },
    muzeSolidPresenterCollectionSelect(_element, id) {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const entry = this.runtime.collectionList.state.data.find(
          (entry) => entry.id === id && !entry.deleted
        );
        if (!entry) {
          throw new Error('presenter: This deck is unavailable.');
        }
        await this.actions.muzeSolidPresenterOpenDeck(entry.document);
        if (entry.management !== false) {
          await this.runtime.collection.updateSummary(
            id,
            this.runtime.deck.title
          );
        }
        await this.actions.muzeSolidPresenterShowDeck();
      });
    },
    muzeSolidPresenterCreateCollection() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const url =
          await this.actions.muzeSolidPresenterChooseCollectionResource(
            'save',
            'collection.ttl',
            'Create deck collection'
          );
        await this.actions.muzeSolidPresenterUseCollection(url, {
          create: { title: 'Decks', destination: new URL('./', url).href }
        });
        await this.actions.muzeSolidPresenterCloseCollectionDialogs();
        this.actions.muzeSolidPresenterShowCollection();
      });
    },
    muzeSolidPresenterOpenCollection() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const url =
          await this.actions.muzeSolidPresenterChooseCollectionResource(
            'open',
            '',
            'Open deck collection'
          );
        await this.actions.muzeSolidPresenterUseCollection(url);
        await this.actions.muzeSolidPresenterCloseCollectionDialogs();
        this.actions.muzeSolidPresenterShowCollection();
      });
    },
    muzeSolidPresenterDefaultCollection() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const collection = this.actions.muzeSolidPresenterRequireCollection();
        await collection.sync();
        await this.runtime.collectionPreference.save(collection.url);
      });
    },
    muzeSolidPresenterSyncCollection() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        await this.actions.muzeSolidPresenterFinishLocalCleanup();
        if (!this.runtime.collection) {
          if (this.runtime.collectionUrl) {
            const url = this.runtime.collectionUrl;
            const pending = this.runtime.collectionPreference.pending === url;
            await this.actions.muzeSolidPresenterUseCollection(
              url,
              pending
                ? {
                    create: {
                      title: 'Decks',
                      destination: new URL('./', url).href
                    }
                  }
                : undefined
            );
          }
          else {
            await this.actions.muzeSolidPresenterDefaultDeckCollection();
          }
        }
        const collection = this.actions.muzeSolidPresenterRequireCollection();
        await collection.sync();
        const preference = this.runtime.collectionPreference;
        if (!preference.value && preference.pending === collection.url) {
          const selected = await preference.save(collection.url, {
            onlyIfMissing: true
          });
          if (selected !== collection.url) {
            await this.actions.muzeSolidPresenterUseCollection(selected);
          }
        }
      });
    },
    muzeSolidPresenterRenameCollection(input) {
      return this.actions.muzeSolidPresenterCollectionRun(() =>
        this.actions.muzeSolidPresenterRequireCollection().rename(input.value)
      );
    },
    muzeSolidPresenterCollectionGroup(form) {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        await this.actions
          .muzeSolidPresenterRequireCollection()
          .addGroup(form.elements.title.value);
        form.reset();
      });
    },
    muzeSolidPresenterCollectionAdd() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const url =
          await this.actions.muzeSolidPresenterChooseCollectionResource(
            'open',
            '',
            'Add existing deck'
          );
        await this.actions.muzeSolidPresenterRequireCollection().addDocument({
          document: url,
          title: new URL(url).pathname.split('/').at(-1),
          kind: 'muze.presenter',
          managed: false
        });
      });
    },
    muzeSolidPresenterCollectionEntry(_element, id) {
      const entry = this.actions.muzeSolidPresenterCollectionEntry(id);
      this.runtime.collectionEntry = id;
      this.data.muzeSolidPresenterEntryTitle = entry.title;
      this.data.muzeSolidPresenterEntryUrl = entry.document;
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-presenter-entry-dialog')
      );
    },
    muzeSolidPresenterEntryGroup(select) {
      if (!select.value) {
        return;
      }
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const entry = this.actions.muzeSolidPresenterCollectionEntry(
          this.runtime.collectionEntry
        );
        const groups = [...new Set([...entry.groups, select.value])];
        await this.actions
          .muzeSolidPresenterRequireCollection()
          .setGroups(entry.id, groups);
        select.value = '';
      });
    },
    muzeSolidPresenterClearGroups() {
      return this.actions.muzeSolidPresenterCollectionRun(() =>
        this.actions
          .muzeSolidPresenterRequireCollection()
          .setGroups(this.runtime.collectionEntry, [])
      );
    },
    muzeSolidPresenterRemoveReference() {
      return this.commands.call('muzeSolidPresenterRemoveDeck', null, {
        id: this.runtime.collectionEntry,
        linkOnly: true
      });
    },
    muzeSolidPresenterDeleteDeck() {
      return this.commands.call(
        'muzeSolidPresenterRemoveDeck',
        null,
        this.runtime.collectionEntry
      );
    },
    muzeSolidPresenterRemoveDeck(_element, value) {
      const id = typeof value === 'string' ? value : value?.id;
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const row = this.runtime.collectionList.state.data.find(
          (entry) => entry.id === id && !entry.deleted
        );
        if (!row) {
          throw new Error('presenter: This deck is unavailable.');
        }
        const pending = this.runtime.fileOperation?.pending;
        if (pending?.kind === 'delete' && pending.source === row.document) {
          await this.runtime.fileOperation.retry();
          await this.actions.muzeSolidPresenterFinishFileOperation();
          return;
        }
        const kind = value?.linkOnly
          ? 'link'
          : this.actions.muzeSolidPresenterDeletionKind(row);
        const consequence =
          kind === 'link'
            ? 'Remove it from this collection and this device? The source file will remain.'
            : kind === 'local'
              ? 'Delete it from this device? Unsaved changes will be discarded.'
              : 'Permanently delete the Pod file and all copies on this device? Other links will stop working. Unsaved changes will be discarded.';
        const location = kind === 'local' ? '' : '\n' + row.document;
        if (!confirm(row.title + location + '\n\n' + consequence)) {
          return;
        }
        if (kind === 'pod') {
          const session = this.runtime.host.requireSession();
          const remote = await session.perform(
            () =>
              this.api.loadDocument(session.client, row.document, {
                allowMissing: true,
                redirect: 'error'
              }),
            { interactive: false }
          );
          if (!remote.missing) {
            await this.actions.muzeSolidPresenterStartFileOperation(
              'delete',
              row
            );
            return;
          }
        }
        const member = this.runtime.collection
          ?.state()
          .entries.find((entry) => entry.id === row.id && !entry.deleted);
        if (member) {
          await this.runtime.collection.removeReference(member.id);
        }
        await this.actions.muzeSolidPresenterDiscardDeck(row.document);
      });
    },
    muzeSolidPresenterMoveDeck() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        const entry = this.actions.muzeSolidPresenterCollectionEntry(
          this.runtime.collectionEntry
        );
        const target =
          await this.actions.muzeSolidPresenterChooseCollectionResource(
            'save',
            new URL(entry.document).pathname.split('/').at(-1),
            'Move deck to'
          );
        if (
          !confirm(
            'Move this file to ' +
              target +
              '? Compatible apps can follow its old address.'
          )
        ) {
          return;
        }
        await this.actions.muzeSolidPresenterStartFileOperation(
          'move',
          entry,
          target
        );
      });
    },
    muzeSolidPresenterOperationRetry() {
      return this.actions.muzeSolidPresenterCollectionRun(async () => {
        await this.runtime.fileOperation.retry();
        await this.actions.muzeSolidPresenterFinishFileOperation();
      });
    },
    muzeSolidPresenterOperationCancel() {
      return this.actions.muzeSolidPresenterCollectionRun(() =>
        this.runtime.fileOperation.cancel()
      );
    }
  },
  actions: {
    async muzeSolidPresenterCreateDeck() {
      if (!(await this.actions.muzeSolidPresenterCloseViews())) {
        throw new Error(
          'presenter: Finish the current view before starting another deck.'
        );
      }
      const collection = this.runtime.collection;
      const target = collection
        ? new URL(
            'deck-' + crypto.randomUUID() + '.ttl',
            collection.state().destination
          ).href
        : '';
      const deck = await this.runtime.decks.create({ target });
      this.runtime.deck = deck;
      if (collection) {
        const id = await collection.addDocument({
          document: target,
          title: deck.title,
          kind: 'muze.presenter',
          managed: true
        });
        const group = this.runtime.collectionList.state.options.group;
        if (group) {
          await collection.setGroups(id, [group]);
        }
      }
      this.runtime.selected = '';
      await this.actions.muzeSolidPresenterShowDeck();
      this.actions.muzeSolidPresenterFocus(
        '[data-simply-command="muzeSolidPresenterEditTitle"]',
        this.runtime.presenting,
        true
      );
    },

    async muzeSolidPresenterInitializeCollections(owner) {
      const browser = this.actions.muzeSolidCollectionInitialize();
      this.runtime.collectionList = browser.entries;
      this.runtime.collectionGroups = browser.groups;
      browser.entries.state.options.group = '';
      browser.entries.state.options.search = '';
      this.runtime.collection = null;
      this.runtime.collectionUrl = '';
      this.runtime.collectionFailure = null;
      this.runtime.collectionPreference = new this.api.CollectionPreference({
        owner,
        app: 'urn:muze:solid-app:presenter',
        session: this.runtime.host.session
      });
      // Each app journals its own operation: opening Presenter must not replace
      // or adopt an unfinished Notebook operation for the same account.
      this.runtime.fileOperation = await new this.api.CollectionFileOperation({
        owner,
        session: this.runtime.host.session,
        store: this.api.local.indexedDB('solid-presenter-file-operation', {
          key: owner
        })
      }).open();
      await this.actions.muzeSolidPresenterCollectionRun(() =>
        this.actions.muzeSolidPresenterNavigateCollection(true)
      );
    },
    async muzeSolidPresenterDefaultDeckCollection() {
      const preference = this.runtime.collectionPreference;
      const value = await preference.load();
      if (value) {
        await this.actions.muzeSolidPresenterUseCollection(value);
        return;
      }
      if (preference.error) {
        this.runtime.collectionUrl = preference.pending || '';
        if (preference.pending) {
          try {
            await this.actions.muzeSolidPresenterUseCollection(
              preference.pending
            );
          }
          catch {
            /* Keep the reserved reference and its access error. */
          }
        }
        throw preference.error;
      }
      const destination = this.runtime.host.requireSession().storage[0];
      if (!destination) {
        throw new Error(
          'presenter: Choose a collection; this profile advertises no storage.'
        );
      }
      const url =
        preference.pending ||
        new URL(
          'presenter-collection-' + crypto.randomUUID() + '.ttl',
          destination
        ).href;
      await preference.prepareDefault(url);
      await this.actions.muzeSolidPresenterUseCollection(url, {
        create: { title: 'Decks', destination }
      });
      await this.runtime.collection.sync();
      const selected = await preference.save(url, { onlyIfMissing: true });
      if (selected !== url) {
        await this.actions.muzeSolidPresenterUseCollection(selected);
      }
    },
    async muzeSolidPresenterUseCollection(url, options) {
      await this.runtime.deck.persist();
      const deck = this.runtime.deck;
      this.runtime.collectionUrl = url;
      this.runtime.collection = null;
      this.runtime.collectionList.state.options.group = '';
      const collection = new this.api.DocumentCollection({
        url,
        owner: deck.owner,
        session: this.runtime.host.session
      });
      await collection.open(options);
      if (
        deck !== this.runtime.deck ||
        deck.owner !== this.runtime.host.selectedWebId
      ) {
        throw new Error(
          'presenter: Account changed; collection selection was not applied.'
        );
      }
      this.runtime.collection = collection;
      this.runtime.collectionFailure = null;
      this.actions.muzeSolidPresenterProjectCollection();
    },
    muzeSolidPresenterCollectionHistory() {
      if (this.runtime.busy) {
        this.runtime.pendingCollectionNavigation = true;
        return;
      }
      return this.actions.muzeSolidPresenterCollectionRun(() =>
        this.actions.muzeSolidPresenterNavigateCollection('history')
      );
    },
    async muzeSolidPresenterNavigateCollection(initial = false) {
      const first = initial === true;
      if (this.runtime.busy && !first && initial !== 'history') {
        this.runtime.pendingCollectionNavigation = true;
        return;
      }
      this.runtime.collectionRouteMode = 'replace';
      const resource =
        this.api.readLaunchContext(location.href).resource ||
        (first ? this.runtime.host.launch?.resource : '');
      try {
        const route = new URLSearchParams(location.hash.slice(1));
        if (
          route.get('webid') &&
          route.get('webid') !== this.runtime.deck.owner
        ) {
          throw new Error(
            'presenter: Connect the linked account before opening this address.'
          );
        }
        if (route.get('draft')) {
          const draft = this.runtime.decks.find(route.get('draft'));
          if (!draft) {
            throw new Error(
              'presenter: This deck is stored on another device or account.'
            );
          }
          if (resource) {
            try {
              await this.actions.muzeSolidPresenterUseCollection(resource);
            }
            catch (error) {
              this.runtime.collectionFailure = error;
            }
          }
          await this.actions.muzeSolidPresenterOpenDeck(draft.id);
          await this.actions.muzeSolidPresenterShowDeck();
          return;
        }
        if (resource) {
          try {
            await this.actions.muzeSolidPresenterUseCollection(resource);
          }
          catch (collectionError) {
            try {
              await this.actions.muzeSolidPresenterOpenDeck(resource);
              this.runtime.collection = null;
              this.runtime.collectionUrl = '';
              await this.actions.muzeSolidPresenterShowDeck();
              return;
            }
            catch {
              this.runtime.collectionFailure = collectionError;
              this.actions.muzeSolidPresenterShowCollection(false);
              return;
            }
          }
        }
        else if (this.runtime.deck.owner) {
          await this.actions.muzeSolidPresenterDefaultDeckCollection();
        }
        const group = route.get('category') || '';
        this.runtime.collectionList.state.options.group = group;
        const selected = route.get('document');
        if (
          selected &&
          this.runtime.collection
            ?.state()
            .entries.some(
              (entry) => !entry.deleted && entry.document === selected
            )
        ) {
          await this.actions.muzeSolidPresenterOpenDeck(selected);
          await this.actions.muzeSolidPresenterShowDeck();
        }
        else if (route.get('create') === 'deck') {
          await this.actions.muzeSolidPresenterCreateDeck();
        }
        else {
          this.actions.muzeSolidPresenterShowCollection(false);
        }
      }
      catch (error) {
        this.runtime.collectionFailure = error;
        this.actions.muzeSolidPresenterShowCollection(false);
      }
      finally {
        this.runtime.collectionRouteMode = 'push';
      }
    },
    async muzeSolidPresenterOpenDeck(address) {
      const deck = this.runtime.deck;
      if (
        [deck.url, deck.target, this.runtime.decks.activeId].includes(address)
      ) {
        return;
      }
      if (!(await this.actions.muzeSolidPresenterCloseViews())) {
        throw new Error(
          'presenter: Finish the current view before opening another deck.'
        );
      }
      const cached = this.runtime.decks.find(address);
      if (cached) {
        this.runtime.deck = await this.runtime.decks.select(cached.id);
        this.runtime.selected = '';
        return;
      }
      const session = this.runtime.host.requireSession();
      const resolved = await session.perform(
        () => this.api.resolveResource(session.client, address),
        { interactive: false }
      );
      if (resolved.status !== 'available') {
        throw new Error(
          'presenter: This deck is deleted or unavailable. Its reference is retained.'
        );
      }
      this.runtime.deck = await this.runtime.decks.openAddress(
        session,
        resolved.current
      );
      if (address !== resolved.current) {
        await this.runtime.decks.rememberReference(
          this.runtime.decks.activeId,
          address
        );
      }
      const entry = this.runtime.collection
        ?.state()
        .entries.find((entry) => !entry.deleted && entry.document === address);
      if (entry && address !== resolved.current && !resolved.temporary) {
        await this.runtime.collection.repairReference(
          entry.id,
          resolved.current
        );
      }
      this.runtime.selected = '';
    },
    muzeSolidPresenterShowCollection(updateRoute = true) {
      this.data.muzeSolidPresenterCollectionMode = {
        'data-muze-solid-presenter-collection-mode': 'overview'
      };
      this.data.muzeSolidPresenterOverviewVisibility = { hidden: null };
      this.data.muzeSolidPresenterEditorVisibility = { hidden: '' };
      this.actions.muzeSolidPresenterProjectCollection();
      if (updateRoute) {
        this.actions.muzeSolidPresenterCollectionRoute();
      }
      this.actions.muzeSolidPresenterUpdateCollectionTools();
      document.title = this.runtime.collection?.state().title || 'Presenter';
      if (!updateRoute) {
        requestAnimationFrame(() =>
          this.container
            .querySelector('.muze-solid-collection-browser-details')
            ?.scrollIntoView({ block: 'nearest' })
        );
      }
      if (updateRoute) {
        requestAnimationFrame(() =>
          this.container
            .querySelector(
              '.muze-solid-collection-browser-categories [aria-current="page"]'
            )
            ?.focus()
        );
      }
    },
    async muzeSolidPresenterShowDeck() {
      this.runtime.deck.requirePresent();
      this.data.muzeSolidPresenterOverviewVisibility = { hidden: '' };
      this.data.muzeSolidPresenterEditorVisibility = { hidden: null };
      this.data.muzeSolidPresenterCollectionMode = {
        'data-muze-solid-presenter-collection-mode': 'editor'
      };
      this.data.muzeSolidPresenterUrl =
        this.runtime.deck.url || this.runtime.deck.target || '';
      this.actions.muzeSolidPresenterUpdateCollectionTools();
      await this.actions.muzeSolidPresenterCloseCollectionDialogs();
      await this.actions.muzeSolidPresenterShowSlide();
      this.actions.muzeSolidPresenterCollectionRoute(
        this.runtime.deck.url ||
          this.runtime.deck.target ||
          this.runtime.decks.activeId
      );
      document.title =
        this.runtime.deck.title.trim() || 'Untitled presentation';
    },
    muzeSolidPresenterUpdateCollectionTools() {
      const overview =
        this.data.muzeSolidPresenterOverviewVisibility?.hidden !== '';
      for (const tool of this.runtime.host.view.data.muzeSolidUiAppTools) {
        if (tool.command === 'add') {
          tool.label = overview ? 'New deck' : 'Add slide';
          tool.attributes['aria-label'] = tool.label;
        }
        if (tool.command === 'present') {
          tool.attributes.hidden = overview ? '' : null;
        }
        tool.attributes.disabled = tool.attributes.popovertarget
          ? null
          : this.runtime.busy ||
              (overview &&
                ['present', 'muzeSolidPresenterSave'].includes(tool.command))
            ? ''
            : null;
      }
    },
    muzeSolidPresenterRequireCollection() {
      if (!this.runtime.collection) {
        throw new Error('presenter: Create or open a collection first.');
      }
      return this.runtime.collection;
    },
    muzeSolidPresenterCollectionEntry(id) {
      const entry = this.actions
        .muzeSolidPresenterRequireCollection()
        .state()
        .entries.find((entry) => entry.id === id && !entry.deleted);
      if (!entry) {
        throw new Error('presenter: This collection entry is unavailable.');
      }
      return entry;
    },
    muzeSolidPresenterDeletionKind(row) {
      const member = this.runtime.collection
        ?.state()
        .entries.find((entry) => entry.id === row.id && !entry.deleted);
      if (member && !member.managed) {
        return 'link';
      }
      const draft = this.runtime.decks.find(row.document);
      return (draft && !draft.url) || row.document.startsWith('urn:')
        ? 'local'
        : 'pod';
    },
    async muzeSolidPresenterFinishLocalCleanup() {
      const decks = this.runtime.decks;
      await decks.finishDiscards();
      await decks.ensureCurrent();
      const changed = this.runtime.deck !== decks.current;
      this.runtime.deck = decks.current;
      if (changed) {
        this.runtime.selected = '';
        await this.actions.muzeSolidPresenterShowSlide();
      }
      if (
        this.runtime.collectionList &&
        (!this.runtime.collection ||
          this.runtime.collection.owner === decks.owner)
      ) {
        this.actions.muzeSolidPresenterProjectCollection();
      }
      const addresses = decks.pendingPurges();
      await this.actions.muzeSolidPresenterPurgePreviews(addresses);
      await decks.acknowledgePurges(addresses);
    },
    async muzeSolidPresenterDiscardDeck(address) {
      const decks = this.runtime.decks;
      if (
        decks.matches(
          {
            id: decks.activeId,
            url: this.runtime.deck.url,
            target: this.runtime.deck.target
          },
          address
        )
      ) {
        for (const [id, view] of this.runtime.views) {
          await view.close({ discard: true });
          this.runtime.views.delete(id);
        }
        await Promise.allSettled(
          [...(this.runtime.collections?.values() || [])].map(
            (collection) => collection.promise
          )
        );
        for (const url of this.runtime.thumbnailUrls.values()) {
          if (url) {
            URL.revokeObjectURL(url);
          }
        }
        this.runtime.thumbnailUrls.clear();
      }
      await decks.discard(address);
      await this.actions.muzeSolidPresenterFinishLocalCleanup();
      await this.actions.muzeSolidPresenterCloseCollectionDialogs();
      this.actions.muzeSolidPresenterShowCollection(false);
      this.actions.muzeSolidPresenterCollectionRoute();
      const next = this.data.muzeSolidCollectionEntries[0];
      if (next) {
        this.actions.muzeSolidPresenterFocus(
          '[data-muze-solid-collection-entry="' + CSS.escape(next.id) + '"]',
          this.runtime.presenting
        );
      }
    },
    muzeSolidPresenterProjectCollection() {
      const collection = this.runtime.collection;
      const state = collection?.state();
      const drafts = this.runtime.decks.entries();
      const members = state?.entries || [];
      const represented = new Set(
        members.filter((entry) => !entry.deleted).map((entry) => entry.document)
      );
      const rows = members.map((entry) => {
        const draft = this.runtime.decks.find(entry.document);
        return {
          ...entry,
          title: draft?.title || entry.title,
          localStatus: draft
            ? !draft.url
              ? 'Local only'
              : draft.dirty
                ? 'Local changes'
                : ''
            : ''
        };
      });
      for (const draft of drafts) {
        if (
          [draft.url, draft.target].some(
            (address) => address && represented.has(address)
          )
        ) {
          continue;
        }
        rows.push({
          id: 'local:' + draft.id,
          document: draft.url || draft.target || draft.id,
          title: draft.title,
          groups: [],
          management: false,
          localStatus: !draft.url
            ? 'Local only'
            : draft.dirty
              ? 'Local changes'
              : ''
        });
      }
      this.runtime.collectionList.state.data = rows.map((entry) => {
        const kind = this.actions.muzeSolidPresenterDeletionKind(entry);
        const pending = this.runtime.fileOperation?.pending;
        const label =
          pending?.kind === 'delete' && pending.source === entry.document
            ? 'Retry delete'
            : kind === 'link'
              ? 'Remove link'
              : 'Delete';
        return {
          ...entry,
          ...this.actions.muzeSolidPresenterPreviewFields(entry.document),
          entryActionVisibility: { hidden: null },
          entryActionLabel: label,
          localStatusAttributes: {
            hidden: entry.localStatus ? null : '',
            title: entry.localStatus || null,
            'aria-label': entry.localStatus || null
          },
          localStatusIcon: {
            href:
              '../assets/feather-icons.svg#' +
              (entry.localStatus === 'Local only' ? 'hard-drive' : 'edit-3')
          },
          entryActionAttributes: {
            'aria-label':
              label + (kind === 'link' ? ' to ' : ' ') + entry.title,
            title: label,
            disabled: this.runtime.busy ? '' : null
          },
          actionAttributes: { 'aria-label': 'Actions for ' + entry.title }
        };
      });
      this.runtime.collectionGroups.state.data = state?.groups || [];
      this.data.muzeSolidPresenterCollectionName = {
        value: state?.title || ''
      };
      this.data.muzeSolidPresenterCollectionMessage =
        this.runtime.collectionFailure?.message ||
        collection?.error?.message ||
        (this.runtime.collectionUrl && !collection
          ? 'This collection is unavailable. Its reference is retained. Reconnect and retry.'
          : state
            ? collection.dirty
              ? 'Collection changes are saved on this device. Sync to update the Pod.'
              : 'Collection is saved on this device and Pod.'
            : 'Connect to open a deck collection, or create a deck on this device.');
      const pending = this.runtime.fileOperation?.pending;
      this.data.muzeSolidPresenterOperationVisibility = {
        hidden: pending ? null : ''
      };
      this.data.muzeSolidPresenterOperationMessage = pending
        ? pending.kind + ': ' + pending.source + ' — ' + pending.stage
        : '';
    },
    muzeSolidPresenterCollectionLink(
      member = '',
      create = false,
      group = this.runtime.collectionList?.state.options.group || ''
    ) {
      const url = new URL(location.href);
      const route = new URLSearchParams(url.hash.slice(1));
      for (const key of [
        'resource',
        'document',
        'create',
        'draft',
        'category',
        'webid'
      ]) {
        route.delete(key);
      }
      if (this.runtime.collectionUrl) {
        route.set('resource', this.runtime.collectionUrl);
      }
      if (this.runtime.deck.owner) {
        route.set('webid', this.runtime.deck.owner);
      }
      if (member && member.startsWith('urn:uuid:')) {
        route.set('draft', member);
      }
      else if (member) {
        const belongs = this.runtime.collection
          ?.state()
          .entries.some((entry) => !entry.deleted && entry.document === member);
        if (belongs) {
          route.set('document', member);
        }
        else {
          route.set('resource', member);
        }
      }
      if (create) {
        route.set('create', 'deck');
      }
      if (group) {
        route.set('category', group);
      }
      url.hash = route.toString();
      return url.href;
    },
    muzeSolidPresenterCollectionRoute(member = '') {
      const url = this.actions.muzeSolidPresenterCollectionLink(member);
      if (url !== location.href) {
        const method =
          this.runtime.collectionRouteMode === 'replace'
            ? 'replaceState'
            : 'pushState';
        history[method](null, '', url);
      }
    },
    async muzeSolidPresenterCollectionRun(work) {
      return this.actions.muzeSolidPresenterRun(async () => {
        this.runtime.collectionFailure = null;
        try {
          await work();
        }
        catch (error) {
          this.runtime.collectionFailure = error;
          if (this.runtime.decks?.removed.has(this.runtime.decks.activeId)) {
            this.actions.muzeSolidPresenterShowCollection(false);
            await this.actions.muzeSolidPresenterCloseCollectionDialogs();
          }
          throw error;
        }
        finally {
          this.actions.muzeSolidPresenterProjectCollection();
        }
      });
    },
    async muzeSolidPresenterChooseCollectionResource(
      mode,
      suggestedName,
      title
    ) {
      const host = this.runtime.host;
      const session = host.requireSession();
      const broker = this.actions.muzeSolidPresenterBroker();
      const provider = await broker.embeddedProvider(this.api.browseCapability);
      const previous = host.capabilityBroker;
      host.capabilityBroker = broker.target ? broker : undefined;
      let result;
      try {
        result = await host.muzeSolidUiInvoke(
          this.api.browseCapability,
          this.api.launchUrl(provider, { webId: session.webId }),
          mode === 'save' ? { mode, suggestedName } : { mode },
          title
        );
      }
      finally {
        host.capabilityBroker = previous;
      }
      if (
        host.session !== session ||
        session.webId !== this.runtime.deck.owner
      ) {
        throw new Error(
          'presenter: Account changed; the selection was not applied.'
        );
      }
      return this.api.selectionUrl(result);
    },
    async muzeSolidPresenterCloseCollectionDialogs() {
      for (const selector of [
        '.muze-solid-presenter-collection-dialog',
        '.muze-solid-presenter-entry-dialog'
      ]) {
        const dialog = this.container.querySelector(selector);
        if (dialog.open) {
          await this.actions.solidCloseDialog(dialog);
        }
      }
    },
    async muzeSolidPresenterUpdateCollectionSummary(previous = '') {
      const deck = this.runtime.deck;
      const collection = this.runtime.collection;
      const entry = collection
        ?.state()
        .entries.find(
          (entry) =>
            !entry.deleted && [deck.url, previous].includes(entry.document)
        );
      if (entry) {
        if (previous && previous !== deck.url) {
          await collection.repairReference(entry.id, deck.url);
        }
        await collection.updateSummary(entry.id, deck.title);
        await collection.sync();
      }
      this.actions.muzeSolidPresenterProjectCollection();
      this.actions.muzeSolidPresenterCollectionRoute(deck.url);
    },
    async muzeSolidPresenterStartFileOperation(kind, entry, target = '') {
      if (kind === 'move') {
        await this.actions.muzeSolidPresenterCollectAll();
      }
      const deck = this.runtime.deck;
      if (
        kind === 'move' &&
        [deck.url, deck.target].includes(entry.document) &&
        deck.dirty
      ) {
        throw new Error(
          'presenter: Save this deck before moving its Pod file.'
        );
      }
      await this.runtime.fileOperation.begin({
        kind,
        target,
        source: entry.document,
        collection:
          entry.management === false ? '' : this.runtime.collection.url,
        entry: entry.management === false ? '' : entry.id,
        confirmed: true
      });
      await this.actions.muzeSolidPresenterFinishFileOperation();
    },
    async muzeSolidPresenterFinishFileOperation() {
      const operation = await this.runtime.fileOperation.finish({
        collection: this.runtime.collection,
        openCollection: async (url) => {
          await this.actions.muzeSolidPresenterUseCollection(url);
          return this.runtime.collection;
        },
        applyLocal: async (completed) => {
          if (completed.kind === 'move') {
            await this.runtime.decks.applyFileOperation(
              completed,
              this.runtime.host.requireSession()
            );
          }
          else {
            await this.actions.muzeSolidPresenterDiscardDeck(completed.source);
          }
        }
      });
      if (!operation) {
        return;
      }
      this.data.muzeSolidPresenterUrl =
        this.runtime.deck.url || this.runtime.deck.target || '';
      await this.actions.muzeSolidPresenterCloseCollectionDialogs();
    }
  }
};

var componentSources0 = { "muzeSolidPresenter": { url: new URL('../../authoring/presenter-muzeSolidPresenter.entries-Cr76dRYR.js', import.meta.url).href } };

var componentSources1 = { "muzeSolidPresenterRegions": { url: new URL('../../authoring/regions-muzeSolidPresenterRegions.entries-LecF3ZgI.js', import.meta.url).href } };

var componentSources2 = { "muzeSolidPresenterCollections": { url: new URL('../../authoring/collections-muzeSolidPresenterCollections.entries-DdN7Rty_.js', import.meta.url).href } };

var componentSources4 = { "muzeSolidPresenterPreviews": { url: new URL('../../authoring/previews-muzeSolidPresenterPreviews.entries-CAwigsBF.js', import.meta.url).href } };

var sources = { "muzeSolidPresenter": componentSources0["muzeSolidPresenter"], "muzeSolidPresenterRegions": componentSources1["muzeSolidPresenterRegions"], "muzeSolidPresenterCollections": componentSources2["muzeSolidPresenterCollections"], "muzeSolidCollectionBrowser": componentSources3["muzeSolidCollectionBrowser"], "muzeSolidPresenterPreviews": componentSources4["muzeSolidPresenterPreviews"] };

const host = shell({
  acceptLaunch: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main.querySelector('.muze-solid-presenter'),
  components: {
    muzeSolidPresenter,
    muzeSolidPresenterRegions,
    muzeSolidPresenterCollections,
    muzeSolidCollectionBrowser
  },
  data: {
    muzeSolidPresenterOverviewVisibility: { hidden: null },
    muzeSolidPresenterEditorVisibility: { hidden: '' },
    muzeSolidPresenterCollectionMode: {
      'data-muze-solid-presenter-collection-mode': 'overview'
    },
    muzeSolidPresenterCollectionMessage: 'Opening deck collections…',
    muzeSolidPresenterOperationVisibility: { hidden: '' },
    muzeSolidCollectionEntries: [],
    muzeSolidCollectionCategories: [],
    muzeSolidPresenterEmpty: { hidden: null },
    muzeSolidPresenterBusy: { disabled: null },
    muzeSolidPresenterTitle: '',
    muzeSolidPresenterUrl: '',
    muzeSolidPresenterStatus: 'Opening local deck…',
    muzeSolidPresenterSlides: [],
    muzeSolidPresenterRegions: [],
    muzeSolidPresenterSlideTitle: '',
    muzeSolidPresenterBackgroundVisibility: { hidden: '' },
    muzeSolidPresenterPosition: '',
    muzeSolidPresenterSelection: { hidden: '' },
    muzeSolidPresenterMode: { 'data-muze-solid-presenting': null }
  },
  api: {
    local,
    loadDocument,
    DocumentCollection,
    CollectionPreference,
    ResourceLifecycle,
    CollectionFileOperation,
    resolveResource,
    readLaunchContext,
    selectionUrl,
    DocumentSession,
    renderCobalt: render,
    validateFragment,
    createSolidMetroClient,
    requireOk,
    DeckDocument,
    PresenterDecks,
    EmbeddedView,
    WorkspaceBroker,
    viewResourceCapability,
    browseCapability,
    viewTextCapability,
    createTextCapability,
    editTextCapability,
    textDraft,
    providerCapabilities,
    launchUrl,
    httpUrl,
    AppState,
    apps
  },
  runtime: { host, views: new Map(), selected: '', busy: false }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
ui.definition.modules = {
  collectionFileOperation: {
    sourceUrl: collectionOperationSource,
    origin: 'packages/solid-app-data/src/collection-file-operation.mjs',
    dependencies: ['@muze-labs/solid-app-data']
  },
  documentSession: {
    sourceUrl: documentSessionSource,
    origin: 'packages/solid-app-data/src/document-session.mjs',
    dependencies: ['@muze-labs/solid-app-data']
  },
  deckDrafts: {
    sourceUrl: draftsSource,
    origin: 'apps/presenter/src/deck-drafts.mjs',
    dependencies: ['@muze-labs/solid-app-data', '@muze-labs/solid-workspace']
  },
  deckData: {
    sourceUrl: deckSource,
    origin: 'apps/presenter/src/deck-data.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-workspace'
    ]
  }
};
simply.installEvents(ui);
await ui.actions.muzeSolidPresenterInitialize();
globalThis.muzeSolidPresenterApp = ui;
//# sourceMappingURL=index.js.map
