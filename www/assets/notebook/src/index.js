import { v as solidToolbar, w as solidDialog, t as shell } from '../../shared/ui.js';
import { C as COBALT_NOTEBOOK_CLIPBOARD_MIME, w as writeFragmentsToClipboard, a as readFragmentsFromClipboard, c as createLinkAnnotationTag, d as defaultRegistry, e as edit } from '../../shared/cobalt.js';
import { N as NotebookController } from '../controller.js';
import { l as local, S as StateGraph, H as rdf, a4 as readFragment, n as named, b as literal, Q as xsd, c as loadDocument, h as httpUrl, F as sameGraph, g as prepareDefinition, G as validateFragment, _ as selectionUrl, a0 as browseCapability, ak as readLaunchContext, f as launchUrl, W as WorkspaceBroker, y as exposeDefinition } from '../../shared/data.js';
import { D as DocumentSession, d as documentSessionSource } from '../../shared/document-session.js';
import { w as writeCobaltFragment } from '../../shared/cobalt-html.js';
import { r as resolveResource, d as documentCollections, C as CollectionFileOperation, R as ResourceLifecycle, a as CollectionPreference, D as DocumentCollection, c as collectionOperationSource } from '../../shared/document-collections.js';
import { m as muzeSolidCollectionBrowser, c as componentSources3$1 } from '../../shared/collection-browser.js';
import { m as muzeSolidCollectionDiscovery } from '../../shared/collection-discovery.js';

const notebook = 'https://vocab.muze.nl/notebook#';
const registryRoot = named('urn:muze:solid-notebook:library');
const fields = ['url', 'etag', 'dirty', 'target', 'alias'];

// App policy only: native graphs, local sources and HTTP remain library-owned.
class NotebookDocuments extends DocumentSession {
  constructor({ owner = '', store } = {}) {
    super({
      owner,
      requestOptions: { redirect: 'error' },
      keepBaselineWithETag: true,
      messages: {
        account: 'notebook: Connect with this notebook’s account first.',
        address: 'notebook: Use a document URL without a fragment.',
        exists: 'notebook: A file exists there. Choose another filename in Save As.'
      }
    });
    this.store =
      store ||
      ((id) =>
        local.indexedDB('solid-notebook', {
          key: owner + '\n' + id
        }));
  }
  async open() {
    this.index = new StateGraph(await this.store('index').load());
    const selected = this.index.one(registryRoot, notebook + 'selected', 'iri');
    if (selected) {
      await this.select(selected.id);
    }
    else {
      await this.create();
    }
    return this;
  }
  entries() {
    return this.index
      .values(registryRoot, notebook + 'document')
      .map((term) => ({
        id: term.id,
        title:
          this.index.one(term, notebook + 'title', 'string')?.value ||
          'Untitled notebook'
      }));
  }
  async select(id) {
    if (this.graph) {
      await this.persist();
    }
    const graph = new StateGraph(await this.store(id).load());
    const root = this.validate(graph);
    await this.activate(() => {
      this.id = id;
      this.graph = graph;
      this.root = root;
      this.url = graph.one(root, notebook + 'local-url', 'string')?.value || '';
      this.target =
        graph.one(root, notebook + 'local-target', 'string')?.value || '';
      this.etag =
        graph.one(root, notebook + 'local-etag', 'string')?.value || null;
      this.dirty =
        graph.one(root, notebook + 'local-dirty', 'string')?.value === 'true';
      this.revision++;
    });
  }
  async activate(change) {
    const previous = {
      id: this.id,
      graph: this.graph,
      root: this.root,
      url: this.url,
      target: this.target,
      etag: this.etag,
      dirty: this.dirty,
      revision: this.revision,
      index: this.index.clone()
    };
    try {
      change();
      await this.persist();
    }
    catch (error) {
      Object.assign(this, previous);
      throw error;
    }
  }
  validate(graph) {
    const roots = graph.quads.filter(
      (q) =>
        q.predicate.id === rdf + 'type' && q.object.id === notebook + 'Notebook'
    );
    if (roots.length !== 1 || roots[0].subject.termType !== 'NamedNode') {
      throw new Error(
        'notebook: Expected one named Notebook. Data is retained.'
      );
    }
    const root = roots[0].subject;
    this.titleFragment(graph, root);
    const positions = new Set();
    for (const term of graph.values(root, notebook + 'block')) {
      if (term.termType !== 'NamedNode') {
        throw new Error('notebook: Block identities must be named resources.');
      }
      const position = Number(
        graph.one(term, notebook + 'position', 'integer', true).value
      );
      if (
        !Number.isSafeInteger(position) ||
        position < 0 ||
        positions.has(position)
      ) {
        throw new Error('notebook: Invalid or repeated block position.');
      }
      positions.add(position);
      const type = graph.one(term, notebook + 'kind', 'string', true).value;
      if (type !== 'cobalt.rich-text') {
        throw new Error('notebook: This block type cannot be edited here.');
      }
      readFragment(graph, term.id);
    }
    return root;
  }
  get title() {
    return this.graph.one(this.root, notebook + 'title', 'string', true).value;
  }
  titleFragment(graph = this.graph, root = this.root) {
    const title = graph.one(root, notebook + 'title', 'string', true).value;
    const content = graph.one(root, notebook + 'title-content', 'iri');
    if (!content) {
      return { text: title, annotations: [] };
    }
    const fragment = readFragment(graph, content.id);
    if (fragment.text !== title) {
      throw new Error('notebook: Conflicting title content is retained.');
    }
    return fragment;
  }
  editorBlocks() {
    return [
      { id: this.root.id, position: -1, fragment: this.titleFragment() },
      ...this.blocks()
    ];
  }
  blocks() {
    return this.graph.values(this.root, notebook + 'block').map((term) => ({
      id: term.id,
      position: Number(
        this.graph.one(term, notebook + 'position', 'integer', true).value
      ),
      fragment: readFragment(this.graph, term.id)
    }));
  }
  changeTitle(value) {
    this.edit(this.root.id, { text: value, annotations: [] });
  }
  edit(id, fragment) {
    if (id === this.root.id) {
      this.titleFragment();
      const content =
        this.graph.one(this.root, notebook + 'title-content', 'iri') ||
        named('urn:uuid:' + crypto.randomUUID());
      writeCobaltFragment(this.graph, content.id, fragment);
      this.graph.set(this.root, notebook + 'title-content', content);
      this.graph.set(this.root, notebook + 'title', literal(fragment.text));
      this.changed();
      return;
    }
    writeCobaltFragment(this.graph, id, fragment);
    this.changed();
  }
  add(
    fragment = { text: '', annotations: [] },
    position = this.blocks().length
  ) {
    const id = 'urn:uuid:' + crypto.randomUUID();
    for (const block of this.blocks()) {
      if (block.position >= position) {
        this.graph.set(
          named(block.id),
          notebook + 'position',
          literal(block.position + 1, xsd + 'integer')
        );
      }
    }
    this.graph.add(this.root, notebook + 'block', named(id));
    this.graph.set(
      named(id),
      notebook + 'position',
      literal(position, xsd + 'integer')
    );
    this.graph.set(named(id), notebook + 'kind', literal('cobalt.rich-text'));
    this.edit(id, fragment);
    return id;
  }
  remove(id) {
    if (id === this.root.id) {
      throw new Error('notebook: The title cannot be removed.');
    }
    const blocks = this.blocks().filter((b) => b.id !== id);
    this.graph.set(this.root, notebook + 'block');
    blocks
      .sort((a, b) => a.position - b.position)
      .forEach((b, i) => {
        this.graph.add(this.root, notebook + 'block', named(b.id));
        this.graph.set(
          named(b.id),
          notebook + 'position',
          literal(i, xsd + 'integer')
        );
      });
    // Detached content/unknown statements remain in the native graph.
    this.changed();
  }
  async create() {
    if (this.graph) {
      await this.persist();
    }
    await this.activate(() => {
      this.id = 'urn:uuid:' + crypto.randomUUID();
      this.root = named('urn:uuid:' + crypto.randomUUID());
      this.graph = new StateGraph();
      this.graph.add(this.root, rdf + 'type', named(notebook + 'Notebook'));
      this.graph.set(
        this.root,
        notebook + 'title',
        literal('Untitled notebook')
      );
      this.url = '';
      this.target = '';
      this.etag = null;
      this.add();
    });
  }
  content() {
    const graph = this.graph.clone();
    for (const field of fields) {
      graph.set(this.root, notebook + 'local-' + field);
    }
    return graph;
  }
  persist() {
    for (const [field, value] of Object.entries({
      url: this.url || '',
      target: this.target || '',
      etag: this.etag || '',
      dirty: String(this.dirty)
    })) {
      this.graph.set(this.root, notebook + 'local-' + field, literal(value));
    }
    const source = this.graph.write();
    const id = this.id;
    this.index.add(registryRoot, notebook + 'document', named(id));
    this.index.set(named(id), notebook + 'title', literal(this.title));
    this.index.set(
      named(id),
      notebook + 'url',
      literal(this.url || this.target || '')
    );
    this.index.set(named(id), notebook + 'alias');
    for (const alias of this.graph.values(
      this.root,
      notebook + 'local-alias'
    )) {
      this.index.add(named(id), notebook + 'alias', alias);
    }
    this.index.set(registryRoot, notebook + 'selected', named(id));
    const index = this.index.write();
    return this.enqueueRecoveryWrite(async () => {
      await this.store(id).save(source);
      await this.store('index').save(index);
    });
  }
  baselineFor() {
    return this.store('baseline:' + this.id);
  }
  creationFor(url) {
    return this.store('pending:' + this.id + ':' + url);
  }
  savedCopy(url, asNew) {
    if (asNew && url !== this.url) {
      this.graph.set(this.root, notebook + 'local-alias');
    }
  }
  async acknowledgeSave(saved, revision) {
    this.target = '';
    // Notebook's existing save API resolves without returning a remote record.
    await super.acknowledgeSave(saved, revision);
  }
  async load(session, address) {
    this.requireAccount(session);
    await this.persist();
    const revision = this.revision;
    let document;
    try {
      document = await session.perform(() =>
        loadDocument(session.client, address, { redirect: 'error' })
      );
    }
    catch (originalError) {
      let resolution;
      try {
        resolution = await session.perform(
          () => resolveResource(session.client, address),
          { interactive: false }
        );
      }
      catch {
        throw originalError;
      }
      if (resolution.status !== 'available' || resolution.current === address) {
        throw originalError;
      }
      document = await session.perform(() =>
        loadDocument(session.client, resolution.current, { redirect: 'error' })
      );
    }
    const graph = new StateGraph(document.source, document.url);
    const root = this.validate(graph);
    if (revision !== this.revision) {
      throw new Error(
        'notebook: Your edits changed while opening. They are retained.'
      );
    }
    // Each recovery copy keeps the exact native source it was based on.
    const id = 'urn:uuid:' + crypto.randomUUID();
    await this.store('baseline:' + id).save(document.source);
    await this.activate(() => {
      this.id = id;
      this.graph = graph;
      this.root = root;
      this.url = document.url;
      this.target = '';
      this.etag = document.etag;
      this.dirty = false;
      this.revision++;
    });
    if (document.url !== address) {
      await this.rememberReference(address);
    }
  }
  cachedEntry(address) {
    return this.entries().find(
      (entry) =>
        this.index.one(named(entry.id), notebook + 'url', 'string')?.value ===
          address ||
        this.index
          .values(named(entry.id), notebook + 'alias')
          .some((alias) => alias.id === address)
    );
  }
  async openCached(session, address) {
    if (this.url === address || this.target === address) {
      return;
    }
    const cached = this.cachedEntry(address);
    if (cached) {
      await this.select(cached.id);
    }
    else {
      await this.load(session, address);
    }
  }
  hasCached(address) {
    return (
      this.url === address ||
      this.target === address ||
      Boolean(this.cachedEntry(address))
    );
  }
  async rememberReference(address) {
    address = httpUrl(address);
    if (
      address === this.url ||
      this.graph
        .values(this.root, notebook + 'local-alias')
        .some((alias) => alias.id === address)
    ) {
      return;
    }
    this.graph.add(
      this.root,
      notebook + 'local-alias',
      named(httpUrl(address))
    );
    await this.persist();
  }
  async applyFileOperation(operation, session) {
    let remote;
    if (operation.kind === 'move') {
      remote = await session.perform(
        () =>
          loadDocument(session.client, operation.target, { redirect: 'error' }),
        { interactive: false }
      );
    }
    for (const entry of this.entries()) {
      const url = this.index.one(
        named(entry.id),
        notebook + 'url',
        'string'
      )?.value;
      if (url !== operation.source) {
        continue;
      }
      const graph =
        entry.id === this.id
          ? this.graph
          : new StateGraph(await this.store(entry.id).load());
      const root = this.validate(graph);
      const baseline = await this.store('baseline:' + entry.id).load();
      const previousEtag = graph.one(
        root,
        notebook + 'local-etag',
        'string'
      )?.value;
      const matches =
        remote &&
        ((previousEtag && previousEtag === operation.etag) ||
          (baseline && sameGraph(baseline, remote.source, operation.source)));
      const nextEtag = matches ? remote.etag : null;
      const needsReview = operation.kind === 'move' && !matches;
      if (matches) {
        await this.store('baseline:' + entry.id).save(remote.source);
      }
      const nextUrl = operation.kind === 'move' ? operation.target : '';
      if (operation.kind === 'move') {
        graph.add(root, notebook + 'local-alias', named(operation.source));
      }
      graph.set(root, notebook + 'local-url', literal(nextUrl));
      graph.set(root, notebook + 'local-target', literal(''));
      graph.set(root, notebook + 'local-etag', literal(nextEtag || ''));
      if (operation.kind === 'delete' || needsReview) {
        graph.set(root, notebook + 'local-dirty', literal('true'));
      }
      await this.store(entry.id).save(graph.write());
      this.index.set(named(entry.id), notebook + 'url', literal(nextUrl));
      for (const alias of graph.values(root, notebook + 'local-alias')) {
        this.index.add(named(entry.id), notebook + 'alias', alias);
      }
      if (entry.id === this.id) {
        this.url = nextUrl;
        this.target = '';
        this.etag = nextEtag;
        if (operation.kind === 'delete' || needsReview) {
          this.changed();
        }
      }
    }
    await this.persist();
  }
}

var documentSource = new URL('../../authoring/document.module-source-wtoavAKj.js', import.meta.url).href;

var template$3 = "<div style=\"display:contents\"><div\n  data-simply-field=\"muzeSolidNotebookEditorVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <div\n    data-simply-field=\"muzeSolidNotebookLocked\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"inert\"\n  >\n    <div\n      data-simply-field=\"muzeSolidNotebookTitleAttributes\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"data-block-id\"\n    >\n      <h1\n        class=\"muze-solid-notebook-editor muze-solid-notebook-title-editor\"\n        contenteditable=\"true\"\n        aria-label=\"Notebook title\"\n        title=\"Block tools: Ctrl+Space\"\n        spellcheck=\"true\"\n      ></h1>\n    </div>\n  </div>\n</div>\n</div>";

var styles$3 = "@layer component {\n  .muze-solid-notebook-title-editor {\n    margin: 0;\n    margin-inline-start: var(--ds-space, 1.6rem);\n    font-size: 1.6rem;\n    font-weight: 700;\n    line-height: 1.3;\n  }\n}\n";

const muzeSolidNotebookTitle = {
  templates: { 'muze-solid-notebook-title': template$3 },
  styles: { 'muze-solid-notebook-title': styles$3 },
  actions: {
    muzeSolidNotebookProjectTitle() {
      this.data.muzeSolidNotebookTitleAttributes = {
        'data-block-id': this.runtime.documents.root.id
      };
      document.title =
        this.runtime.documents.title.trim() || 'Untitled notebook';
    },
    muzeSolidNotebookRows() {
      return [
        { id: this.runtime.documents.root.id },
        ...this.runtime.blocks.view.current
      ];
    }
  }
};

var template$2 = "<div style=\"display:contents\"><div class=\"muze-solid-notebook-body\">\n  <dialog\n    class=\"ds-dialog solid-dialog muze-solid-notebook-document-dialog\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"muze-solid-notebook-document-heading\"\n  >\n    <header class=\"solid-dialog-header\">\n      <h2 id=\"muze-solid-notebook-document-heading\" class=\"swb-dialog-title\">\n        Notebooks on this device\n      </h2>\n      <button\n        type=\"button\"\n        class=\"ds-button solid-marker-button solid-dialog-close\"\n        data-simply-command=\"solidCloseDialog\"\n        aria-label=\"Close dialog\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </header>\n    <div class=\"solid-dialog-content\">\n      <ul\n        class=\"muze-solid-notebook-documents\"\n        data-simply-list=\"muzeSolidNotebookDocuments\"\n      >\n        <template\n          ><li>\n            <button\n              type=\"button\"\n              class=\"solid-tool\"\n              data-simply-command=\"muzeSolidNotebookSelect\"\n              data-simply-value=\":value.id\"\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></button></li\n        ></template>\n      </ul>\n      <p\n        role=\"status\"\n        data-simply-field=\"muzeSolidNotebookStatus\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n  </dialog>\n  <dialog\n    class=\"ds-dialog solid-dialog muze-solid-notebook-link-dialog\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"muze-solid-notebook-link-heading\"\n  >\n    <form class=\"swb-dialog-form\" data-simply-command=\"muzeSolidNotebookLink\">\n      <header class=\"solid-dialog-header\">\n        <h2 id=\"muze-solid-notebook-link-heading\" class=\"swb-dialog-title\">\n          Add link\n        </h2>\n        <button\n          type=\"button\"\n          class=\"ds-button solid-marker-button solid-dialog-close\"\n          data-simply-command=\"solidCloseDialog\"\n          aria-label=\"Close dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </header>\n      <div class=\"solid-dialog-content\">\n        <label class=\"solid-label\"\n          >Link address\n          <input\n            class=\"solid-control muze-solid-notebook-input\"\n            type=\"url\"\n            name=\"href\"\n            required\n            autofocus\n            placeholder=\"https://example.org/\"\n            data-simply-field=\"muzeSolidNotebookLinkDraft\"\n            data-simply-transform=\"escape_html\"\n          />\n        </label>\n        <p\n          role=\"status\"\n          data-simply-field=\"muzeSolidNotebookStatus\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n      </div>\n      <footer class=\"solid-dialog-footer\">\n        <button class=\"solid-tool\">Apply link</button>\n      </footer>\n    </form>\n  </dialog>\n  <section\n    id=\"muze-solid-notebook-status\"\n    popover\n    class=\"solid-popup muze-solid-notebook-status\"\n    aria-labelledby=\"muze-solid-notebook-status-heading\"\n  >\n    <h2 id=\"muze-solid-notebook-status-heading\">Notebook status</h2>\n    <p\n      data-simply-field=\"muzeSolidNotebookStatusDisplay\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </section>\n  <span\n    class=\"swb-visually-hidden\"\n    role=\"status\"\n    data-simply-field=\"muzeSolidNotebookAnnouncement\"\n    data-simply-transform=\"escape_html\"\n  ></span>\n  <div\n    data-simply-field=\"muzeSolidNotebookEditorVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div\n      data-simply-field=\"muzeSolidNotebookLocked\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"inert\"\n    >\n      <ol\n        class=\"muze-solid-notebook-blocks\"\n        role=\"list\"\n        data-simply-list=\"muzeSolidNotebookBlocks\"\n      >\n        <template>\n          <li\n            data-simply-field=\"attributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"data-block-id\"\n          >\n            <div\n              class=\"muze-solid-notebook-editor\"\n              contenteditable=\"true\"\n              role=\"textbox\"\n              aria-label=\"Rich text block\"\n              aria-multiline=\"true\"\n              title=\"Block tools: Ctrl+Space\"\n              spellcheck=\"true\"\n            ></div>\n          </li>\n        </template>\n      </ol>\n    </div>\n  </div>\n</div>\n</div>";

var styles$2 = "@layer theme {\n  .muze-solid-notebook {\n    --muze-notebook-surface: var(--ds-color-background, Canvas);\n    --muze-notebook-active: color-mix(in srgb, currentColor 4%, transparent);\n    --muze-notebook-focus: color-mix(in srgb, currentColor 35%, transparent);\n  }\n}\n@layer component {\n  .muze-solid-notebook {\n    max-width: 58rem;\n    margin-inline: auto;\n    padding: 12px;\n  }\n  .muze-solid-notebook-document-dialog,\n  .muze-solid-notebook-link-dialog {\n    inline-size: min(30rem, calc(100vw - 2rem));\n  }\n  .muze-solid-notebook-input {\n    width: 100%;\n    min-width: 0;\n    box-sizing: border-box;\n    font: inherit;\n  }\n  .muze-solid-notebook-blocks {\n    display: grid;\n    gap: 12px;\n    padding: 0;\n    list-style: none;\n  }\n  .muze-solid-notebook-editor {\n    min-height: 3rem;\n    padding: 12px;\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n    border: 0;\n    background: transparent;\n  }\n  .muze-solid-notebook-editor:focus,\n  .muze-solid-notebook-collection-link:focus,\n  .muze-solid-notebook-category-heading:focus {\n    background: var(--muze-notebook-active);\n    outline: none;\n    box-shadow: none;\n  }\n  .muze-solid-notebook-editor:focus-visible,\n  .muze-solid-notebook-collection-link:focus-visible,\n  .muze-solid-notebook-category-heading:focus-visible {\n    outline: 1px solid var(--muze-notebook-focus);\n    outline-offset: 2px;\n  }\n  .muze-solid-notebook-documents {\n    padding-inline-start: 1rem;\n  }\n  .muze-solid-notebook-status {\n    inset: 4rem 1rem auto auto;\n    margin: 0;\n    max-inline-size: min(28rem, calc(100vw - 2rem));\n    padding: 12px;\n    background: var(--muze-notebook-surface, Canvas);\n    color: inherit;\n    font: inherit;\n  }\n}\n\n@layer page {\n  :where(.swb-notebook)\n    .swb-suite-header[data-muze-solid-ui-header-layout='compact'] {\n    display: grid;\n    grid-template-columns: auto minmax(0, 1fr) auto;\n    align-items: start;\n  }\n  :where(.swb-notebook) .swb-header-title {\n    grid-column: 1;\n    grid-row: 1;\n  }\n  :where(.swb-notebook) .muze-solid-ui-app-toolbar {\n    grid-column: 2;\n    grid-row: 1;\n    min-inline-size: 0;\n    flex-wrap: wrap;\n  }\n  :where(.swb-notebook) .swb-account {\n    grid-column: 3;\n    grid-row: 1;\n    align-self: start;\n    justify-self: end;\n    margin-inline-start: 0;\n  }\n  :where(.swb-notebook) .swb-suite-status {\n    grid-column: 1 / -1;\n  }\n  @media (max-width: 650px) {\n    :where(.swb-notebook)\n      .swb-suite-header[data-muze-solid-ui-header-layout='compact'] {\n      grid-template-columns: minmax(0, 1fr) auto;\n    }\n    :where(.swb-notebook) .muze-solid-ui-app-toolbar {\n      grid-column: 1 / -1;\n      grid-row: 2;\n    }\n    :where(.swb-notebook) .swb-account {\n      grid-column: 2;\n    }\n  }\n}\n\n@layer component {\n  /* Firefox's relative UA weight resolves to 400 under inherited weight 300. */\n  .muze-solid-notebook-editor strong {\n    font-weight: 700;\n  }\n  /* Cobalt owns this inline selection markup inside the editor surface. */\n  .muze-solid-notebook-editor [data-cobalt-selection='true'] {\n    background: Highlight;\n    color: HighlightText;\n  }\n  .muze-solid-notebook-editor [data-cobalt-selection-active='false'] {\n    background: color-mix(in srgb, Highlight 30%, transparent);\n    color: inherit;\n  }\n}\n";

const muzeSolidNotebook = {
  templates: { 'muze-solid-notebook': template$2 },
  styles: { 'muze-solid-notebook': styles$2 },
  components: { solidDialog, solidToolbar },
  api: {
    muzeSolidNotebookStatusIcons: {
      local: { icon: 'hard-drive', label: 'Saved on this device' },
      synced: { icon: 'check-circle', label: 'Saved on this device and Pod' },
      busy: { icon: 'loader', label: 'Notebook operation in progress' },
      attention: { icon: 'alert-triangle', label: 'Notebook needs attention' },
      selection: { icon: 'type', label: 'Notebook selection' }
    }
  },
  events: {
    muzeSolidNotebookMount: {
      subscribe(notify) {
        const observer = new MutationObserver((changes) => {
          if (
            changes.some(
              (change) =>
                !change.target.closest?.('.muze-solid-notebook-editor')
            )
          ) {
            notify();
          }
        });
        observer.observe(this.container, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-block-id', 'inert', 'hidden']
        });
        notify();
        return () => {
          observer.disconnect();
          this.runtime.pickerBroker?.dispose();
          this.runtime.pickerBroker = null;
        };
      },
      action: 'muzeSolidNotebookMount'
    },
    muzeSolidNotebookChange: {
      target() {
        return this.container;
      },
      type: 'cobalt:change',
      action: 'muzeSolidNotebookChange'
    },
    muzeSolidNotebookFocus: {
      target() {
        return this.container;
      },
      type: 'focusin',
      action: 'muzeSolidNotebookFocus'
    },
    muzeSolidNotebookSelection: {
      target() {
        return document;
      },
      type: 'selectionchange',
      action: 'muzeSolidNotebookSelection'
    },
    muzeSolidNotebookLinkClose: {
      target() {
        return this.container.querySelector('.muze-solid-notebook-link-dialog');
      },
      type: 'close',
      action: 'muzeSolidNotebookRestoreLinkFocus'
    }
  },
  commands: {
    muzeSolidNotebookNew() {
      return this.actions.muzeSolidNotebookRun(() =>
        this.actions.muzeSolidNotebookCreateDocument()
      );
    },
    async muzeSolidNotebookSelect(element, id) {
      const dialog = element?.closest('dialog');
      const selected = await this.actions.muzeSolidNotebookRun(async () => {
        await this.actions.muzeSolidNotebookFlush();
        await this.runtime.documents.select(id);
        this.runtime.collection = null;
        this.runtime.collectionUrl = '';
        this.actions.muzeSolidNotebookDocumentRoute();
        this.actions.muzeSolidNotebookProject({ focusFirst: true });
        this.actions.muzeSolidNotebookShowEditor();
      });
      if (selected && dialog) {
        await this.actions.solidCloseDialog(dialog);
        this.actions.muzeSolidNotebookMount();
      }
    },
    muzeSolidNotebookOpen() {
      return this.actions.muzeSolidNotebookPickDocument('open');
    },
    muzeSolidNotebookSave() {
      if (!this.runtime.documents.url && !this.runtime.documents.target) {
        return this.actions.muzeSolidNotebookPickDocument('save');
      }
      return this.actions.muzeSolidNotebookSave(false);
    },
    muzeSolidNotebookSaveAs() {
      return this.actions.muzeSolidNotebookPickDocument('save');
    },
    muzeSolidNotebookRecent() {
      if (!this.runtime.busy) {
        this.runtime.documentsList.state.data =
          this.runtime.documents.entries();
        return this.actions.solidOpenDialog(
          this.container.querySelector('.muze-solid-notebook-document-dialog')
        );
      }
    },
    async muzeSolidNotebookEditLink() {
      if (this.runtime.busy) {
        return;
      }
      const editor = this.runtime.editors.get(this.runtime.active);
      const range = editor?.getSelection() ||
        this.runtime.range || { start: 0, end: 0 };
      this.runtime.linkTarget = {
        id: this.runtime.active,
        range: { start: range.start, end: range.end }
      };
      this.data.muzeSolidNotebookLinkDraft = { value: '' };
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-notebook-link-dialog')
      );
    },
    async muzeSolidNotebookLink(form) {
      const target = this.runtime.linkTarget;
      this.runtime.active = target.id;
      this.runtime.range = target.range;
      const applied = await this.actions.muzeSolidNotebookFormat(
        'link',
        form.elements.href.value
      );
      if (applied) {
        const inserted = target.range.start === target.range.end;
        const offset =
          target.range.end +
          (inserted ? new URL(form.elements.href.value).href.length : 0);
        this.runtime.linkTarget = {
          id: this.runtime.active,
          range: { start: offset, end: offset }
        };
        await this.actions.solidCloseDialog(form.closest('dialog'));
      }
    }
  },
  actions: {
    async muzeSolidNotebookCreateDocument() {
      await this.actions.muzeSolidNotebookFlush();
      if (this.runtime.documents.owner && !this.runtime.collection) {
        await this.actions.muzeSolidNotebookEnsureDefaultCollection();
      }
      await this.runtime.documents.create();
      await this.actions.muzeSolidNotebookCollectionCreateDraft();
      this.actions.muzeSolidNotebookProject({ focusFirst: true });
      this.actions.muzeSolidNotebookShowEditor();
      this.actions.muzeSolidNotebookDocumentRoute();
    },

    muzeSolidNotebookRestoreLinkFocus() {
      const target = this.runtime.linkTarget;
      const editor = this.runtime.editors.get(target?.id);
      if (editor) {
        editor.focus(target.range.start, target.range.end);
      }
      this.runtime.linkTarget = null;
    },
    async muzeSolidNotebookInitialize() {
      const host = this.runtime.host;
      host.view.data.muzeSolidUiTitle = 'Notebook';
      host.view.data.muzeSolidUiHeader = {
        ...host.view.data.muzeSolidUiHeader,
        'data-muze-solid-ui-header-layout': 'compact'
      };
      host.view.data.muzeSolidUiAppToolbar = { hidden: null };
      const tools = [
        ['New', 'New', 'file-plus', 'New notebook'],
        ['Open', 'Open', 'folder', 'Open notebook'],
        ['Recent', '', 'clock', 'Notebooks on this device'],
        ['Collections', 'Collections', 'book-open', 'Notebook collections'],
        ['CollectionTools', '', 'more-vertical', 'Collection options'],
        ['Save', 'Save', 'save', 'Save notebook'],
        ['SaveAs', 'Save As', 'copy', 'Save notebook as'],
        ['Status', '', 'loader', 'Notebook status']
      ];
      host.view.data.muzeSolidUiAppTools = tools.map(
        ([action, label, icon, description]) => ({
          command: action,
          label,
          icon: { href: '../assets/feather-icons.svg#' + icon },
          attributes: {
            title: description,
            'aria-label': description,
            'data-muze-solid-action': 'muzeSolidNotebook' + action,
            popovertarget:
              action === 'Status' ? 'muze-solid-notebook-status' : null
          }
        })
      );
      const status = host.view.data.muzeSolidUiAppTools.find(
        (tool) => tool.command === 'Status'
      );
      simply.effect(() => {
        const busy = this.data.muzeSolidNotebookBusy.disabled === '';
        const kind = busy ? 'busy' : this.data.muzeSolidNotebookStatusKind;
        const state = this.api.muzeSolidNotebookStatusIcons[kind];
        const message = busy
          ? 'Notebook operation in progress. Your edits are retained.'
          : this.data.muzeSolidNotebookStatus;
        status.icon.href = '../assets/feather-icons.svg#' + state.icon;
        status.attributes['aria-label'] =
          state.label + '. Show notebook status';
        status.attributes.title = message;
        this.data.muzeSolidNotebookStatusDisplay = message;
      });
      host.onAppAction = (command) => {
        if (command.startsWith('block:')) {
          return this.commands.call(
            'muzeSolidNotebookBlockCommand',
            null,
            command.slice('block:'.length)
          );
        }
        return this.commands.call('muzeSolidNotebook' + command);
      };
      this.runtime.controller = new this.api.NotebookController();
      this.runtime.editors = new Map();
      this.actions.muzeSolidNotebookInitializeTools();
      for (const key of ['blocks', 'documentsList']) {
        const projection = simply.model({ data: [], options: {} });
        projection.addEffect(function (input) {
          return simply.effect(() =>
            [...input.current].sort((a, b) =>
              key === 'blocks'
                ? a.position - b.position
                : a.title.localeCompare(b.title)
            )
          );
        });
        this.runtime[key] = projection;
      }
      simply.effect(() => {
        this.data.muzeSolidNotebookBlocks = this.runtime.blocks.view.current;
        this.data.muzeSolidNotebookDocuments =
          this.runtime.documentsList.view.current;
      });
      host.manage({
        capabilities: [],
        getState: () => null,
        canClose: async () => {
          if (this.runtime.busy) {
            return { allowed: false };
          }
          try {
            await this.actions.muzeSolidNotebookFlush();
            return { allowed: true };
          }
          catch {
            return { allowed: false };
          }
        }
      });
      host.beforeAccountLeave = () => {
        if (this.runtime.busy) {
          throw new Error('notebook: Wait for the current document operation.');
        }
        return this.actions.muzeSolidNotebookFlush();
      };
      host.onConnect = () => this.actions.muzeSolidNotebookAccount();
      this.eventBindings.start();
      await host.ready;
      await this.actions.muzeSolidNotebookAccount();
    },
    async muzeSolidNotebookAccount() {
      const owner = this.runtime.host.selectedWebId || '';
      if (this.runtime.documents?.owner === owner) {
        for (const item of [
          'collection',
          'fileOperation',
          'collectionPreference'
        ]) {
          if (this.runtime[item]) {
            this.runtime[item].session = this.runtime.host.session;
          }
        }
        return;
      }
      if (this.runtime.documents) {
        await this.actions.muzeSolidNotebookFlush();
      }
      const documents = await new this.api.NotebookDocuments({ owner }).open();
      if (owner !== (this.runtime.host.selectedWebId || '')) {
        return;
      }
      this.runtime.documents = documents;
      this.actions.muzeSolidNotebookProject({ focusFirst: true });
      this.runtime.collectionRouteMode = 'replace';
      try {
        await this.actions.muzeSolidNotebookRun(() =>
          this.actions.muzeSolidNotebookInitializeCollections(owner)
        );
      }
      finally {
        this.runtime.collectionRouteMode = 'push';
      }
    },
    muzeSolidNotebookProject({ focusFirst = false } = {}) {
      if (
        this.container.contains(document.activeElement) &&
        document.activeElement.matches('.muze-solid-notebook-editor')
      ) {
        document.activeElement.blur();
      }
      this.actions.muzeSolidNotebookResetTools();
      this.runtime.controller.clearSelection();
      for (const editor of this.runtime.editors.values()) {
        editor.destroy();
      }
      this.runtime.editors.clear();
      const documents = this.runtime.documents;
      const blocks = documents.editorBlocks();
      this.runtime.focusFirst = focusFirst;
      if (focusFirst) {
        this.runtime.focusBlock = null;
      }
      if (this.runtime.focusBlock) {
        this.runtime.active = this.runtime.focusBlock.id;
      }
      else if (
        this.runtime.active !== null &&
        !blocks.some((block) => block.id === this.runtime.active)
      ) {
        this.runtime.active = blocks[0]?.id;
        this.runtime.range = null;
      }
      this.actions.muzeSolidNotebookProjectTitle();
      this.data.muzeSolidNotebookUrl = documents.url;
      this.runtime.blocks.state.data = documents.blocks().map((block) => ({
        ...block,
        attributes: { 'data-block-id': block.id }
      }));
      this.runtime.documentsList.state.data = documents.entries();
      this.actions.muzeSolidNotebookStatus();
      requestAnimationFrame(() => this.actions.muzeSolidNotebookMount());
    },
    muzeSolidNotebookMount() {
      if (!this.runtime.documents) {
        return;
      }
      const ordered = [];
      for (const row of this.container.querySelectorAll('[data-block-id]')) {
        const id = row.dataset.blockId;
        const field = row.querySelector('.muze-solid-notebook-editor');
        const block = this.runtime.documents
          .editorBlocks()
          .find((item) => item.id === id);
        if (!field || !block) {
          continue;
        }
        let editor = this.runtime.editors.get(id);
        if (editor && editor.element !== field) {
          editor.destroy();
          this.runtime.editors.delete(id);
          editor = null;
        }
        if (!editor) {
          editor = this.api.editCobalt(field, block.fragment);
          this.runtime.editors.set(id, editor);
        }
        ordered.push(editor);
      }
      this.runtime.controller.setAdapters(ordered);
      if (this.data.muzeSolidNotebookOverviewVisibility.hidden !== '') {
        return;
      }
      this.actions.muzeSolidNotebookScheduleTools();
      if (this.runtime.focusFirst && ordered.length) {
        // The model's displayed order can differ from native RDF subject order.
        const firstBody = this.runtime.blocks.view.current[0]?.id;
        if (
          (this.runtime.documents.blocks().length && !firstBody) ||
          (firstBody && !this.runtime.editors.has(firstBody))
        ) {
          return;
        }
        const first = (
          this.runtime.editors.get(firstBody) || ordered[0]
        ).element.closest('[data-block-id]');
        this.runtime.focusBlock = { id: first.dataset.blockId, offset: 0 };
      }
      if (this.runtime.focusBlock) {
        const editor = this.runtime.editors.get(this.runtime.focusBlock.id);
        if (
          editor &&
          editor.element.checkVisibility({ visibilityProperty: true }) &&
          !this.runtime.busy &&
          !editor.element.closest('[inert]') &&
          !this.container.querySelector('dialog[open]')
        ) {
          this.runtime.active = this.runtime.focusBlock.id;
          editor.focus(this.runtime.focusBlock.offset);
          if (document.activeElement === editor.element) {
            this.runtime.focusBlock = null;
            this.runtime.focusFirst = false;
          }
        }
      }
    },
    muzeSolidNotebookFocus(event) {
      const row = event.target.closest('[data-block-id]');
      if (row) {
        this.runtime.active = row.dataset.blockId;
        if (this.runtime.focusFirst && !this.runtime.busy) {
          this.runtime.focusFirst = false;
          this.runtime.focusBlock = null;
        }
      }
    },
    muzeSolidNotebookSelection() {
      const editor = this.runtime.editors.get(this.runtime.active);
      const range = editor?.getSelection();
      if (range) {
        this.runtime.range = range;
      }
    },
    muzeSolidNotebookChange(event) {
      if (this.runtime.structuring) {
        return;
      }
      const id = event.target.closest('[data-block-id]')?.dataset.blockId;
      if (!id || !this.runtime.editors.has(id)) {
        return;
      }
      try {
        this.runtime.documents.edit(id, event.detail.fragment);
        document.title =
          this.runtime.documents.title.trim() || 'Untitled notebook';
        return this.actions.muzeSolidNotebookStoreEdit();
      }
      catch (error) {
        this.actions.muzeSolidNotebookReport(error.message);
      }
    },
    muzeSolidNotebookStoreEdit() {
      const documents = this.runtime.documents;
      this.actions.muzeSolidNotebookReport(
        'Saving changes on this device.',
        'busy'
      );
      const feedbackVersion = this.runtime.feedbackVersion;
      return documents
        .persist()
        .then(() => {
          // A late acknowledgement must not replace newer feedback or another file.
          if (
            documents === this.runtime.documents &&
            feedbackVersion === this.runtime.feedbackVersion
          ) {
            this.actions.muzeSolidNotebookStatus();
          }
        })
        .catch((error) => {
          if (documents === this.runtime.documents) {
            this.actions.muzeSolidNotebookReport(error.message);
          }
        });
    },
    muzeSolidNotebookStatus() {
      const local = this.runtime.documents.dirty;
      this.actions.muzeSolidNotebookReport(
        local
          ? 'Saved on this device. Pod copy has not been updated.'
          : 'Saved on this device and Pod.',
        local ? 'local' : 'synced'
      );
    },
    muzeSolidNotebookReport(message, kind = 'attention') {
      this.runtime.feedbackVersion = (this.runtime.feedbackVersion || 0) + 1;
      this.data.muzeSolidNotebookStatus = message;
      this.data.muzeSolidNotebookStatusKind = kind;
      this.data.muzeSolidNotebookAnnouncement =
        kind === 'attention' ? message : '';
    },
    muzeSolidNotebookPickDocument(mode) {
      return this.actions.muzeSolidNotebookRun(async () => {
        await this.actions.muzeSolidNotebookFlush();
        const host = this.runtime.host;
        const session = host.requireSession();
        const documents = this.runtime.documents;
        let suggestedName = '';
        if (mode === 'save') {
          const title =
            documents.title.replaceAll('/', '-').replaceAll('\\', '-').trim() ||
            'notebook';
          suggestedName = /\.ttl$/i.test(title) ? title : title + '.ttl';
        }
        const url = await this.actions.muzeSolidNotebookChooseResource(
          mode,
          suggestedName,
          mode === 'open' ? 'Open notebook' : 'Save notebook as'
        );
        if (
          documents !== this.runtime.documents ||
          documents.owner !== host.selectedWebId ||
          host.session !== session
        ) {
          throw new Error(
            'notebook: Account changed; selection was not applied.'
          );
        }
        if (new URL(url).pathname.endsWith('/')) {
          throw new Error('notebook: Choose a notebook file, not a folder.');
        }
        if (mode === 'open') {
          await documents.load(session, url);
          await this.actions.muzeSolidNotebookUpdateCollectionEntry('', false);
        }
        else {
          const reserved = documents.target;
          await documents.save(session, url, true);
          await this.actions.muzeSolidNotebookUpdateCollectionEntry(reserved);
        }
        this.actions.muzeSolidNotebookProject({ focusFirst: mode === 'open' });
        this.actions.muzeSolidNotebookDocumentRoute();
        this.actions.muzeSolidNotebookShowEditor();
      });
    },
    async muzeSolidNotebookFlush() {
      await this.runtime.collectionEdit;
      if (!this.runtime.documents) {
        return;
      }
      for (const editor of this.runtime.editors.values()) {
        if (editor.isComposing()) {
          throw new Error(
            'notebook: Finish composing text before changing documents.'
          );
        }
      }
      await this.runtime.documents.persist();
    },
    async muzeSolidNotebookRun(work) {
      if (this.runtime.busy) {
        return;
      }
      for (const editor of this.runtime.editors.values()) {
        if (editor.isComposing()) {
          this.actions.muzeSolidNotebookReport(
            'Finish composing text before changing documents.'
          );
          return;
        }
      }
      this.runtime.busy = true;
      this.data.muzeSolidNotebookLocked = { inert: '' };
      this.data.muzeSolidNotebookBusy = { disabled: '' };
      for (const tool of this.runtime.host.view.data.muzeSolidUiAppTools) {
        tool.attributes.disabled = tool.command === 'Status' ? null : '';
      }
      try {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await work();
        return true;
      }
      catch (error) {
        if (error.code === 'cancelled') {
          this.actions.muzeSolidNotebookStatus();
        }
        else {
          this.actions.muzeSolidNotebookReport(error.message);
        }
        return false;
      }
      finally {
        this.data.muzeSolidNotebookLocked = { inert: null };
        this.runtime.busy = false;
        this.data.muzeSolidNotebookBusy = { disabled: null };
        this.actions.muzeSolidNotebookUpdateDocumentTools();
        if (this.runtime.pendingNavigation) {
          this.runtime.pendingNavigation = false;
          this.actions.muzeSolidNotebookNavigate();
        }
      }
    },
    muzeSolidNotebookSave(asNew) {
      return this.actions.muzeSolidNotebookRun(async () => {
        await this.actions.muzeSolidNotebookFlush();
        await this.runtime.documents.save(
          this.runtime.host.requireSession(),
          this.runtime.documents.url || this.runtime.documents.target,
          asNew || !this.runtime.documents.url
        );
        await this.actions.muzeSolidNotebookUpdateCollectionEntry();
        this.actions.muzeSolidNotebookDocumentRoute();
        this.actions.muzeSolidNotebookStatus();
      });
    },
    muzeSolidNotebookFormat(command, value) {
      try {
        if (this.runtime.busy) {
          return false;
        }
        if (
          [...this.runtime.editors.values()].some((editor) =>
            editor.isComposing()
          )
        ) {
          throw new Error('notebook: Finish composing text before formatting.');
        }
        const controller = this.runtime.controller;
        if (command === 'link') {
          const href = new URL(value);
          if (!['http:', 'https:', 'mailto:'].includes(href.protocol)) {
            throw new Error('notebook: Unsupported link address.');
          }
          value = href.href;
        }
        if (controller.hasSelection()) {
          // Each adapter's cobalt:change event uses the normal autosave path.
          const result = controller.applyCommandToSelection(
            command,
            value ?? controller.getSelectionCommandState(command) === undefined
          );
          if (result) {
            const row =
              this.actions.muzeSolidNotebookRows()[result.focus.noteIndex];
            this.runtime.editors.get(row.id).focus(result.focus.offset);
          }
          return Boolean(result);
        }
        const editor = this.runtime.editors.get(this.runtime.active);
        const range = this.runtime.range;
        if (!editor || !range) {
          throw new Error('notebook: Select text to format it.');
        }
        if (command === 'link' && range.start === range.end) {
          const point = this.actions.muzeSolidNotebookPoint();
          return this.actions.muzeSolidNotebookEdit(() =>
            controller.pasteFragments(point.noteIndex, range.start, [
              {
                type: 'cobalt.rich-text',
                data: {
                  text: value,
                  annotations: [
                    {
                      range: [0, value.length],
                      order: 0,
                      tag: this.api.createLinkAnnotationTag(value)
                    }
                  ]
                }
              }
            ])
          );
        }
        if (range.start === range.end) {
          throw new Error('notebook: Select text to format it.');
        }
        editor.focus(range.start, range.end);
        editor.applyCommand(
          command,
          range,
          value ?? !editor.getCommandState(command, range.start)
        );
        return true;
      }
      catch (error) {
        this.actions.muzeSolidNotebookReport(error.message);
        return false;
      }
    }
  }
};

var template$1 = "<div style=\"display:contents\"><div\n  class=\"solid-toolbar solid-toolbar-floating muze-solid-notebook-block-tools\"\n  role=\"group\"\n  data-simply-field=\"muzeSolidNotebookBlockToolbar\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"style aria-label aria-hidden inert data-muze-solid-notebook-tool-block\"\n>\n  <div style=\"display: contents\" data-simply-list=\"muzeSolidNotebookBlockTools\">\n    <template>\n      <button\n        type=\"button\"\n        class=\"solid-tool solid-tool-stacked\"\n        data-simply-command=\"muzeSolidNotebookBlockCommand\"\n        data-simply-value=\":value.id\"\n        data-simply-field=\"attributes\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled title aria-label aria-pressed data-muze-solid-action\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use\n            data-simply-field=\"icon\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href\"\n          ></use>\n        </svg>\n        <span\n          data-simply-field=\"label\"\n          data-simply-transform=\"escape_html\"\n        ></span>\n      </button>\n    </template>\n  </div>\n</div>\n</div>";

var styles$1 = "@layer component {\n  .muze-solid-notebook-block-tools {\n    /* Keep its box measurable so placement and reveal bind together. */\n    visibility: hidden;\n    z-index: 40;\n    max-inline-size: calc(100vw - 16px);\n    max-block-size: calc(100dvh - 16px);\n    overflow: auto;\n  }\n}\n";

const muzeSolidNotebookBlockTools = {
  templates: { 'muze-solid-notebook-block-tools': template$1 },
  styles: { 'muze-solid-notebook-block-tools': styles$1 },
  components: { solidToolbar },
  events: {
    muzeSolidNotebookToolsEvents: {
      subscribe(notify) {
        const target = this.container.ownerDocument.defaultView;
        const types = [
          'keydown',
          'pointerdown',
          'pointerup',
          'focusin',
          'selectionchange',
          'cobalt:change',
          'compositionstart',
          'compositionend'
        ];
        for (const type of types) {
          target.addEventListener(type, notify, true);
        }
        return () => {
          for (const type of types) {
            target.removeEventListener(type, notify, true);
          }
          cancelAnimationFrame(this.runtime.toolsFrame);
        };
      },
      action: 'muzeSolidNotebookToolsEvent'
    },
    muzeSolidNotebookToolsViewport: {
      subscribe(notify) {
        const target = this.container.ownerDocument.defaultView;
        target.addEventListener('scroll', notify, true);
        target.addEventListener('resize', notify);
        target.visualViewport?.addEventListener('resize', notify);
        target.visualViewport?.addEventListener('scroll', notify);
        const observer = new ResizeObserver(notify);
        observer.observe(
          this.container.querySelector('.muze-solid-notebook-block-tools')
        );
        return () => {
          observer.disconnect();
          target.removeEventListener('scroll', notify, true);
          target.removeEventListener('resize', notify);
          target.visualViewport?.removeEventListener('resize', notify);
          target.visualViewport?.removeEventListener('scroll', notify);
        };
      },
      action: 'muzeSolidNotebookPositionTools'
    }
  },
  commands: {
    muzeSolidNotebookBlockCommand(button, id) {
      if (this.runtime.busy) {
        return;
      }
      if (id === 'Dock') {
        this.runtime.toolsDocked = !this.runtime.toolsDocked;
        this.runtime.toolsRequested = false;
        this.runtime.toolsDismissed = '';
        const editor = this.runtime.editors.get(this.runtime.active);
        const range = editor?.getSelection();
        const focusTools =
          this.runtime.toolsDocked ||
          this.runtime.controller.hasSelection() ||
          range?.end > range?.start;
        this.runtime.toolsFocusRequested = focusTools;
        this.actions.muzeSolidNotebookRefreshTools();
        if (!focusTools) {
          editor?.focus(this.runtime.range?.end || 0);
        }
        return;
      }
      if (id === 'Close') {
        return this.actions.muzeSolidNotebookDismissTools();
      }
      const editor = this.runtime.editors.get(this.runtime.active);
      const definition =
        editor && this.api.muzeSolidNotebookToolbars[editor.getType()];
      const tool = definition?.tools.find((item) => item.id === id);
      if (!tool) {
        return;
      }
      const state = definition.state
        ? this.actions[definition.state](tool, editor, this.runtime.range)
        : {};
      if (state.disabled !== null && state.disabled !== undefined) {
        return;
      }
      return this.commands.call(tool.command, button, tool.value);
    }
  },
  actions: {
    muzeSolidNotebookInitializeTools() {
      this.runtime.documentTools =
        this.runtime.host.view.data.muzeSolidUiAppTools;
      this.runtime.toolsDocked = false;
      this.runtime.toolsRows = [];
      this.runtime.toolsContext = '';
      this.runtime.toolsDockControl = simply.signal({
        id: 'Dock',
        command: 'block:Dock',
        icon: { href: '../assets/feather-icons.svg#layout' },
        attributes: {
          'data-muze-solid-action': 'muzeSolidNotebookBlockDock'
        }
      });
      simply.effect(() => {
        this.data.muzeSolidNotebookBusy.disabled;
        this.actions.muzeSolidNotebookScheduleTools();
      });
    },
    muzeSolidNotebookScheduleTools() {
      cancelAnimationFrame(this.runtime.toolsFrame);
      this.runtime.toolsFrame = requestAnimationFrame(() =>
        this.actions.muzeSolidNotebookRefreshTools()
      );
    },
    muzeSolidNotebookToolsEvent(event) {
      const field = event.target.closest?.('.muze-solid-notebook-editor');
      const editing = field && this.container.contains(field);
      const button = event.target.closest?.('[data-muze-solid-action]');
      const tools = button?.dataset.muzeSolidAction.startsWith(
        'muzeSolidNotebookBlock'
      );
      if (event.type === 'pointerdown' && tools) {
        // Keep the editor's native selection while activating its controls.
        event.preventDefault();
      }
      if (event.type === 'focusin') {
        if (editing) {
          const id = field.closest('[data-block-id]').dataset.blockId;
          if (id !== this.runtime.active) {
            this.runtime.range = this.runtime.editors
              .get(id)
              ?.getSelection() || { start: 0, end: 0 };
          }
          this.runtime.active = id;
        }
        else if (!tools) {
          this.runtime.toolsRequested = false;
          this.runtime.toolsFocusRequested = false;
        }
      }
      if (
        event.type === 'keydown' &&
        !event.isComposing &&
        !this.runtime.editors.get(this.runtime.active)?.isComposing?.()
      ) {
        if (editing && event.ctrlKey && event.code === 'Space') {
          event.preventDefault();
          event.stopImmediatePropagation();
          const editor = this.runtime.editors.get(this.runtime.active);
          this.runtime.toolsRequested =
            this.runtime.active + '\n' + editor.getType();
          this.runtime.toolsDismissed = '';
          this.runtime.toolsFocusRequested = true;
        }
        else if (
          event.key === 'Escape' &&
          (tools ||
            (editing &&
              !this.runtime.toolsDocked &&
              this.runtime.toolsVisible))
        ) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (editing && this.runtime.controller.hasSelection()) {
            this.runtime.controller.clearSelection();
            this.actions.muzeSolidNotebookStatus();
          }
          return this.actions.muzeSolidNotebookDismissTools();
        }
      }
      this.actions.muzeSolidNotebookScheduleTools();
    },
    muzeSolidNotebookDismissTools() {
      this.runtime.toolsRequested = false;
      this.runtime.toolsFocusRequested = false;
      this.runtime.toolsDismissed = this.runtime.toolsSelection || '';
      this.actions.muzeSolidNotebookRefreshTools();
      const editor = this.runtime.editors.get(this.runtime.active);
      const range = this.runtime.range;
      editor?.focus(range?.start || 0, range?.end || 0);
    },
    muzeSolidNotebookResetTools() {
      this.runtime.toolsRequested = false;
      this.runtime.toolsDismissed = '';
      this.runtime.toolsFocusRequested = false;
      this.runtime.toolsContext = null;
      this.actions.muzeSolidNotebookScheduleTools();
    },
    muzeSolidNotebookRefreshTools() {
      if (this.runtime.busy) {
        this.runtime.toolsFocusRequested = false;
      }
      const focused = document.activeElement?.closest(
        '.muze-solid-notebook-editor'
      );
      if (focused && this.container.contains(focused)) {
        this.runtime.active =
          focused.closest('[data-block-id]').dataset.blockId;
      }
      const editor = this.runtime.editors?.get(this.runtime.active);
      const definition =
        editor && this.api.muzeSolidNotebookToolbars[editor.getType()];
      const context =
        editor && definition
          ? this.runtime.active + '\n' + editor.getType()
          : '';
      const changed = context !== this.runtime.toolsContext;
      if (changed) {
        this.runtime.toolsContext = context;
        if (this.runtime.toolsRequested !== context) {
          this.runtime.toolsRequested = false;
          this.runtime.toolsFocusRequested = false;
        }
        this.runtime.toolsDismissed = '';
        this.runtime.toolsRows = simply.signal(
          definition
            ? definition.tools.map((tool) => ({
                id: tool.id,
                command: 'block:' + tool.id,
                label: tool.label,
                icon: { href: '../assets/feather-icons.svg#' + tool.icon },
                attributes: {
                  'aria-label': tool.label,
                  title: tool.label,
                  'data-muze-solid-action': 'muzeSolidNotebookBlock' + tool.id
                }
              }))
            : []
        );
      }
      const range = editor?.getSelection();
      if (range) {
        this.runtime.range = range;
      }
      const selection = this.runtime.controller?.getSelection();
      const selected =
        this.runtime.controller?.hasSelection() || range?.end > range?.start;
      const signature = selected
        ? context +
          '\n' +
          JSON.stringify(
            this.runtime.controller.hasSelection() ? selection : range
          )
        : '';
      this.runtime.toolsSelection = signature;
      if (!selected) {
        this.runtime.toolsDismissed = '';
      }
      for (const row of this.runtime.toolsRows) {
        const tool = definition.tools.find((item) => item.id === row.id);
        Object.assign(
          row.attributes,
          definition.state
            ? this.actions[definition.state](tool, editor, this.runtime.range)
            : {}
        );
        if (this.runtime.busy || editor.isComposing?.()) {
          row.attributes.disabled = '';
        }
      }
      const docked = Boolean(this.runtime.toolsDocked);
      const dock = this.runtime.toolsDockControl;
      dock.label = docked ? 'Float' : 'Dock';
      Object.assign(dock.attributes, {
        title: docked ? 'Float block toolbar' : 'Dock block toolbar',
        'aria-label': docked ? 'Float block toolbar' : 'Dock block toolbar',
        disabled: this.runtime.busy ? '' : null
      });
      if (changed || docked !== this.runtime.toolsWasDocked) {
        this.runtime.toolsWasDocked = docked;
        this.runtime.host.view.data.muzeSolidUiAppTools = [
          ...this.runtime.documentTools,
          ...(docked && definition
            ? [
                ...this.runtime.toolsRows.map((row) => ({ ...row, label: '' })),
                dock
              ]
            : [])
        ];
        this.data.muzeSolidNotebookBlockTools = definition
          ? [
              ...this.runtime.toolsRows,
              dock,
              {
                id: 'Close',
                label: 'Close',
                icon: { href: '../assets/feather-icons.svg#x' },
                attributes: {
                  'aria-label': 'Close block toolbar',
                  'data-muze-solid-action': 'muzeSolidNotebookBlockClose'
                }
              }
            ]
          : [];
      }
      const active = document.activeElement;
      const inEditor = editor?.element.contains(active);
      const inTools = active?.dataset?.muzeSolidAction?.startsWith(
        'muzeSolidNotebookBlock'
      );
      const visible =
        definition &&
        !docked &&
        !this.runtime.busy &&
        !editor.isComposing?.() &&
        !this.runtime.notebookPointer &&
        (inEditor || inTools) &&
        ((selected && signature !== this.runtime.toolsDismissed) ||
          this.runtime.toolsRequested);
      this.runtime.toolsVisible = Boolean(visible);
      this.data.muzeSolidNotebookBlockToolbar = {
        ...this.data.muzeSolidNotebookBlockToolbar,
        style: visible
          ? this.data.muzeSolidNotebookBlockToolbar.style
          : 'visibility:hidden;',
        inert: visible ? null : '',
        'aria-hidden': visible ? null : 'true',
        'aria-label': definition?.label || 'Block tools',
        'data-muze-solid-notebook-tool-block': this.runtime.active || ''
      };
      this.actions.muzeSolidNotebookPositionTools();
    },
    muzeSolidNotebookPositionTools() {
      const toolbar = this.container.querySelector(
        '.muze-solid-notebook-block-tools'
      );
      const editor = this.runtime.editors?.get(this.runtime.active);
      if (!editor) {
        return;
      }
      if (this.runtime.toolsVisible) {
        const selection = document.getSelection();
        const range = editor.getSelection();
        const anchor =
          range &&
          selection.rangeCount &&
          editor.element.contains(selection.anchorNode)
            ? selection.getRangeAt(0).getBoundingClientRect()
            : editor.getCaretClientRect(this.runtime.range?.end || 0) ||
              editor.getClientRect();
        const viewport = window.visualViewport;
        const width = Math.max(0, (viewport?.width || innerWidth) - 16);
        const height = Math.max(0, (viewport?.height || innerHeight) - 16);
        this.data.muzeSolidNotebookBlockToolbar.style =
          'visibility:visible;max-inline-size:' +
          width +
          'px;max-block-size:' +
          height +
          'px;' +
          this.actions.solidToolbarPlacement(toolbar, anchor);
      }
      if (this.runtime.toolsFocusRequested) {
        const root = this.runtime.toolsDocked
          ? this.runtime.host.view.container
          : toolbar;
        const button = root.querySelector(
          '[data-muze-solid-action^="muzeSolidNotebookBlock"]:not(:disabled)'
        );
        if (
          button?.checkVisibility({ visibilityProperty: true }) &&
          !button.closest('[inert]')
        ) {
          button.focus();
          this.runtime.toolsFocusRequested = false;
        }
        else {
          this.runtime.toolsFrame = requestAnimationFrame(() =>
            this.actions.muzeSolidNotebookPositionTools()
          );
        }
      }
    }
  }
};

const muzeSolidNotebookRichTextTools = {
  api: {
    muzeSolidNotebookToolbars: {
      'cobalt.rich-text': {
        label: 'Rich text tools',
        state: 'muzeSolidNotebookRichTextToolState',
        tools: [
          {
            id: 'strong',
            label: 'Bold',
            icon: 'bold',
            command: 'muzeSolidNotebookBlockFormat',
            value: 'strong'
          },
          {
            id: 'em',
            label: 'Italic',
            icon: 'italic',
            command: 'muzeSolidNotebookBlockFormat',
            value: 'em'
          },
          {
            id: 'underline',
            label: 'Underline',
            icon: 'underline',
            command: 'muzeSolidNotebookBlockFormat',
            value: 'underline'
          },
          {
            id: 'EditLink',
            label: 'Link',
            icon: 'link',
            command: 'muzeSolidNotebookEditLink'
          }
        ]
      }
    }
  },
  commands: {
    muzeSolidNotebookBlockFormat(_button, command) {
      return this.actions.muzeSolidNotebookFormat(command);
    }
  },
  actions: {
    muzeSolidNotebookRichTextToolState(tool, editor, range) {
      const controller = this.runtime.controller;
      const selected = controller.hasSelection() || range?.end > range?.start;
      if (tool.id === 'EditLink') {
        return { disabled: null };
      }
      const state = controller.hasSelection()
        ? controller.getSelectionCommandState(tool.value)
        : range && editor.getCommandState(tool.value, range.start);
      return {
        disabled: selected ? null : '',
        'aria-pressed': String(Boolean(state))
      };
    }
  }
};

// Notebook-level interaction policy follows Cobalt's example app. The controller
// owns ranges and editing algorithms; this feature applies results to native RDF.
const muzeSolidNotebookInteractions = {
  events: {
    muzeSolidNotebookInteraction: {
      subscribe(notify) {
        const target = this.container.ownerDocument.defaultView;
        const types = [
          'keydown',
          'beforeinput',
          'copy',
          'cut',
          'paste',
          'click',
          'mousedown',
          'mousemove',
          'mouseup',
          'compositionstart',
          'touchstart',
          'focusin'
        ];
        for (const type of types) {
          target.addEventListener(type, notify, true);
        }
        return () => {
          for (const type of types) {
            target.removeEventListener(type, notify, true);
          }
          this.runtime.notebookPointer = false;
        };
      },
      action: 'muzeSolidNotebookInteraction'
    }
  },
  actions: {
    muzeSolidNotebookPoint() {
      const rows = this.actions.muzeSolidNotebookRows();
      const noteIndex = rows.findIndex((row) => row.id === this.runtime.active);
      const editor = this.runtime.editors.get(this.runtime.active);
      const range = editor?.getSelection() || this.runtime.range;
      return noteIndex >= 0 && range
        ? { noteIndex, offset: range.start }
        : null;
    },
    muzeSolidNotebookInteraction(event) {
      const controller = this.runtime.controller;
      if (!controller) {
        return;
      }
      if (event.type === 'click') {
        return this.actions.muzeSolidNotebookFocusBelow(event);
      }
      const field = event.target.closest?.('.muze-solid-notebook-editor');
      const inside = field && this.container.contains(field);
      if (event.type === 'mousedown') {
        this.runtime.notebookPress = {
          x: event.clientX,
          y: event.clientY
        };
      }
      if (['mousedown', 'mousemove', 'mouseup'].includes(event.type)) {
        return this.actions.muzeSolidNotebookPointer(event, inside);
      }
      if (event.type === 'focusin') {
        controller.setSelectionActive(Boolean(inside));
        return;
      }
      if (!inside || this.runtime.busy) {
        return;
      }
      if (event.type === 'touchstart') {
        // Leave touch caret handles and selection menus to the browser/editor.
        controller.clearSelection();
        return;
      }
      if (event.type === 'compositionstart') {
        // Keep native IME local to the active editor; never delete other notes
        // on provisional candidates or a cancelled composition.
        controller.clearSelection();
        return;
      }
      const id = field.closest('[data-block-id]').dataset.blockId;
      this.runtime.active = id;
      const editor = this.runtime.editors.get(id);
      if (!editor || editor.isComposing() || event.isComposing) {
        return;
      }
      const point = this.actions.muzeSolidNotebookPoint();
      if (!point) {
        return;
      }
      const stop = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (['copy', 'cut', 'paste'].includes(event.type)) {
        return this.actions.muzeSolidNotebookClipboard(event, point);
      }
      if (event.type === 'beforeinput') {
        if (
          controller.hasSelection() &&
          [
            'deleteContentBackward',
            'deleteContentForward',
            'deleteByCut'
          ].includes(event.inputType)
        ) {
          stop();
          return this.actions.muzeSolidNotebookEdit(() =>
            controller.deleteSelection()
          );
        }
        if (event.inputType === 'insertParagraph') {
          stop();
          return this.actions.muzeSolidNotebookEditStructure('split');
        }
        const range = editor.getSelection();
        if (range && range.start === range.end) {
          if (
            event.inputType === 'deleteContentBackward' &&
            range.start === 0 &&
            point.noteIndex > 0
          ) {
            stop();
            return this.actions.muzeSolidNotebookEditStructure('join');
          }
          if (
            event.inputType === 'deleteContentForward' &&
            range.end === editor.getLength() &&
            point.noteIndex < this.actions.muzeSolidNotebookRows().length - 1
          ) {
            stop();
            return this.actions.muzeSolidNotebookEditStructure('joinNext');
          }
        }
        if (
          controller.hasSelection() &&
          event.inputType === 'insertText' &&
          event.data
        ) {
          stop();
          return this.actions.muzeSolidNotebookEdit(() =>
            controller.replaceSelectionWithFragments([
              this.actions.muzeSolidNotebookFragment(event.data)
            ])
          );
        }
        return;
      }
      if (event.type !== 'keydown') {
        return;
      }
      const key = event.key;
      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'k') {
        stop();
        return this.commands.muzeSolidNotebookEditLink.call(this);
      }
      if (key === 'Escape' && controller.hasSelection()) {
        stop();
        controller.clearSelection();
        this.actions.muzeSolidNotebookStatus();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'a') {
        controller.clearSelection(); // Let the editor select its native text.
        return;
      }
      if (key === 'Enter' && !event.altKey && !event.metaKey) {
        if (!event.shiftKey) {
          stop();
          return this.actions.muzeSolidNotebookEditStructure('split');
        }
        if (controller.hasSelection()) {
          stop();
          return this.actions.muzeSolidNotebookEdit(() =>
            controller.replaceSelectionWithFragments([
              this.actions.muzeSolidNotebookFragment('\n')
            ])
          );
        }
        return;
      }
      if (controller.hasSelection() && (event.ctrlKey || event.metaKey)) {
        const definition = this.api.defaultRegistry.findByShortcut(event);
        if (definition) {
          stop();
          return this.actions.muzeSolidNotebookFormat(definition.name);
        }
      }
      if (
        key.startsWith('Arrow') &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey
      ) {
        if (['ArrowUp', 'ArrowDown'].includes(key)) {
          controller.prepareVerticalNavigation(point.noteIndex);
        }
        else {
          controller.resetVerticalNavigation();
        }
        const direction = key.slice(5);
        if (event.shiftKey) {
          const moved = controller['extend' + direction](
            point.noteIndex,
            point.offset
          );
          if (moved) {
            stop();
            this.actions.muzeSolidNotebookSelectionFeedback();
          }
        }
        else {
          controller.clearSelection();
          const range = editor.getSelection();
          if (
            range &&
            range.start === range.end &&
            controller['move' + direction](point.noteIndex, point.offset)
          ) {
            stop();
          }
        }
        return;
      }
      controller.resetVerticalNavigation();
      if (controller.hasSelection()) {
        if (['Backspace', 'Delete'].includes(key)) {
          stop();
          return this.actions.muzeSolidNotebookEdit(() =>
            controller.deleteSelection()
          );
        }
        if (
          key.length === 1 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          return; // beforeinput owns replacement with actual native input text.
        }
      }
      const range = editor.getSelection();
      if (
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        range &&
        range.start === range.end
      ) {
        if (key === 'Backspace' && range.start === 0 && point.noteIndex > 0) {
          stop();
          return this.actions.muzeSolidNotebookEditStructure('join');
        }
        if (
          key === 'Delete' &&
          range.end === editor.getLength() &&
          point.noteIndex < this.actions.muzeSolidNotebookRows().length - 1
        ) {
          stop();
          return this.actions.muzeSolidNotebookEditStructure('joinNext');
        }
      }
    },
    muzeSolidNotebookSelectionFeedback() {
      this.actions.muzeSolidNotebookScheduleTools();
      const controller = this.runtime.controller;
      const range = controller.getOrderedSelection();
      if (!range) {
        return;
      }
      if (!controller.hasSelection()) {
        this.actions.muzeSolidNotebookStatus();
        return;
      }
      const text = controller.copySelection()?.text || '';
      let location = 'note ' + range.start.noteIndex;
      if (range.start.noteIndex === 0) {
        location =
          range.end.noteIndex === 0
            ? 'the title'
            : 'the title to note ' + range.end.noteIndex;
      }
      else if (range.start.noteIndex !== range.end.noteIndex) {
        location =
          'notes ' + range.start.noteIndex + ' to ' + range.end.noteIndex;
      }
      this.actions.muzeSolidNotebookReport(
        'Selected ' + text.length + ' characters in ' + location + '.',
        'selection'
      );
    },
    muzeSolidNotebookFragment(text) {
      return { type: 'cobalt.rich-text', data: { text, annotations: [] } };
    },
    muzeSolidNotebookEditStructure(operation) {
      const point = this.actions.muzeSolidNotebookPoint();
      if (!point) {
        return;
      }
      const controller = this.runtime.controller;
      return this.actions.muzeSolidNotebookEdit(() => {
        if (controller.hasSelection()) {
          return operation === 'split'
            ? controller.replaceSelectionWithFragments([
                this.actions.muzeSolidNotebookFragment(''),
                this.actions.muzeSolidNotebookFragment('')
              ])
            : controller.deleteSelection();
        }
        if (operation === 'split') {
          const editor = this.runtime.editors.get(this.runtime.active);
          const split = editor.splitFragment(point.offset);
          return {
            focus: { noteIndex: point.noteIndex + 1, offset: 0 },
            replacement: {
              noteIndex: point.noteIndex,
              removeNoteIndex: point.noteIndex,
              fragments: [split.before, split.after]
            }
          };
        }
        const joined =
          operation === 'joinNext'
            ? controller.joinWithNext(point.noteIndex, point.offset)
            : controller.joinWithPrevious(point.noteIndex);
        return joined
          ? {
              focus: joined.focus,
              replacement: {
                noteIndex: joined.noteIndex,
                removeNoteIndex: joined.removeNoteIndex,
                fragment: joined.fragment
              }
            }
          : null;
      });
    },
    muzeSolidNotebookEdit(work) {
      if (
        this.runtime.busy ||
        [...this.runtime.editors.values()].some((e) => e.isComposing())
      ) {
        this.actions.muzeSolidNotebookReport(
          'Finish the current edit before changing notes.'
        );
        return;
      }
      this.runtime.structuring = true;
      try {
        const rows = this.actions.muzeSolidNotebookRows();
        const result = work();
        if (!result) {
          return;
        }
        const documents = this.runtime.documents;
        for (const row of rows) {
          const editor = this.runtime.editors.get(row.id);
          if (editor) {
            documents.edit(row.id, editor.getValue());
          }
        }
        const ids = rows.map((row) => row.id);
        const replacement = result.replacement;
        if (replacement) {
          const fragments = replacement.fragments || [replacement.fragment];
          const start = replacement.noteIndex;
          const end = replacement.removeNoteIndex;
          const inserted = [rows[start].id];
          documents.edit(
            inserted[0],
            this.api.validateFragment(fragments[0].data)
          );
          for (let i = start + 1; i <= end; i++) {
            documents.remove(rows[i].id);
          }
          for (let i = 1; i < fragments.length; i++) {
            inserted.push(
              documents.add(
                this.api.validateFragment(fragments[i].data),
                start + i - 1
              )
            );
          }
          ids.splice(start, end - start + 1, ...inserted);
        }
        this.runtime.focusBlock = {
          id: ids[result.focus.noteIndex],
          offset: result.focus.offset
        };
        this.actions.muzeSolidNotebookProject();
        return this.actions.muzeSolidNotebookRun(() => documents.persist());
      }
      catch (error) {
        this.actions.muzeSolidNotebookReport(error.message);
      }
      finally {
        this.runtime.structuring = false;
      }
    },
    muzeSolidNotebookClipboardFragments(clipboard) {
      const serialized = clipboard.getData(
        this.api.COBALT_NOTEBOOK_CLIPBOARD_MIME
      );
      if (!serialized) {
        return this.api
          .readFragmentsFromClipboard(clipboard)
          .map((fragment) => ({
            type: 'cobalt.rich-text',
            data: this.api.validateFragment(fragment)
          }));
      }
      // Cobalt's example wraps typed fragments; its public rich-text writer
      // emits raw fragments. Retain empty notes and refuse unknown note types.
      const value = JSON.parse(serialized);
      if (!Array.isArray(value.fragments)) {
        throw new Error('notebook: Unsupported notebook clipboard data.');
      }
      return value.fragments.map((fragment) => {
        if (
          fragment.type !== undefined &&
          fragment.type !== 'cobalt.rich-text'
        ) {
          throw new Error(
            'notebook: This clipboard note type cannot be edited here.'
          );
        }
        return {
          type: 'cobalt.rich-text',
          data: this.api.validateFragment(
            fragment.type ? fragment.data : fragment
          )
        };
      });
    },
    muzeSolidNotebookClipboard(event, point) {
      if (!event.clipboardData) {
        return;
      }
      const controller = this.runtime.controller;
      try {
        if (event.type === 'paste') {
          const fragments = this.actions.muzeSolidNotebookClipboardFragments(
            event.clipboardData
          );
          if (
            !fragments.length ||
            (!controller.hasSelection() && fragments.length === 1)
          ) {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          return this.actions.muzeSolidNotebookEdit(() =>
            controller.hasSelection()
              ? controller.replaceSelectionWithFragments(fragments)
              : controller.pasteFragments(
                  point.noteIndex,
                  point.offset,
                  fragments
                )
          );
        }
        if (!controller.hasSelection()) {
          return;
        }
        const clipboard = controller.copySelection();
        if (!clipboard) {
          return;
        }
        this.api.writeFragmentsToClipboard(
          event.clipboardData,
          clipboard.fragments.map((fragment) =>
            this.api.validateFragment(fragment.data)
          )
        );
        event.preventDefault();
        event.stopPropagation();
        if (event.type === 'cut') {
          return this.actions.muzeSolidNotebookEdit(() =>
            controller.deleteSelection()
          );
        }
      }
      catch (error) {
        event.preventDefault();
        event.stopPropagation();
        this.actions.muzeSolidNotebookReport(error.message);
      }
    },
    muzeSolidNotebookFocusBelow(event) {
      if (
        event.button !== 0 ||
        this.runtime.busy ||
        this.data.muzeSolidNotebookOverviewVisibility.hidden !== ''
      ) {
        return;
      }
      const target = event.target;
      const main = this.container.closest('main');
      if (
        !main?.contains(target) ||
        target.closest(
          'a, button, input, select, textarea, dialog, [popover], ' +
            '[contenteditable], [inert]'
        )
      ) {
        return;
      }
      const row = this.actions.muzeSolidNotebookRows().at(-1);
      const editor = this.runtime.editors.get(row?.id);
      if (!editor || editor.isComposing()) {
        return;
      }
      const bounds = editor.element.getBoundingClientRect();
      if (
        event.clientY < bounds.bottom ||
        event.clientX < bounds.left ||
        event.clientX > bounds.right
      ) {
        return;
      }
      // A drag ending below the document must retain its text selection.
      const press = this.runtime.notebookPress;
      if (
        !press ||
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5
      ) {
        return;
      }
      this.runtime.controller.clearSelection();
      this.runtime.active = row.id;
      editor.focus(editor.getLength());
    },
    muzeSolidNotebookPointer(event, inside) {
      const controller = this.runtime.controller;
      if (this.runtime.busy || event.sourceCapabilities?.firesTouchEvents) {
        return;
      }
      if (event.type === 'mousedown') {
        if (!inside || event.button !== 0) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (event.detail >= 3) {
          this.runtime.notebookPointer = false;
          controller.selectParagraphAtClientPosition(
            event.clientX,
            event.clientY
          );
        }
        else if (event.detail === 2) {
          this.runtime.notebookPointer = false;
          controller.selectWordAtClientPosition(event.clientX, event.clientY);
        }
        else {
          const point = controller.getPointAtClientPosition(
            event.clientX,
            event.clientY
          );
          if (point) {
            this.runtime.notebookPointer = true;
            controller.startPointerSelection(point);
          }
        }
      }
      else if (this.runtime.notebookPointer) {
        const point = controller.getPointAtClientPosition(
          event.clientX,
          event.clientY
        );
        if (point) {
          controller.updatePointerSelection(point);
        }
        event.preventDefault();
        event.stopPropagation();
        if (event.type === 'mouseup') {
          this.runtime.notebookPointer = false;
          controller.finishPointerSelection();
          if (controller.hasSelection()) {
            this.actions.muzeSolidNotebookSelectionFeedback();
          }
        }
      }
    }
  }
};

var template = "<div style=\"display:contents\"><section\n  class=\"muze-solid-notebook-collections-overview\"\n  data-simply-field=\"muzeSolidNotebookOverviewVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n  aria-label=\"Notebook collection\"\n>\n  <div style=\"display:contents\" data-feature=\"muze-solid-collection-browser\" data-simply-field=\"layout\"><template id=\"muze-solid-collection-browser\"><div\n  class=\"solid-list-details muze-solid-collection-browser-layout\"\n  data-simply-field=\"muzeSolidCollectionAppearance\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-layout\"\n>\n  <nav\n    class=\"ds-panels-pane ds-panels-list swb-list-pane muze-solid-collection-browser-categories\"\n    aria-label=\"Categories\"\n  >\n    <ul\n      class=\"muze-solid-collection-browser-entries\"\n      data-simply-list=\"muzeSolidCollectionCategories\"\n    >\n      <template\n        ><li>\n          <a\n            class=\"solid-list-row solid-list-state\"\n            data-simply-command=\"muzeSolidCollectionCategory\"\n            data-simply-value=\":value.id\"\n            data-simply-field=\"attributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href,aria-current,data-muze-solid-collection-category\"\n          >\n            <span\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </nav>\n  <section\n    class=\"ds-panels-pane ds-panels-details swb-list-pane muze-solid-collection-browser-details\"\n    aria-labelledby=\"muze-solid-collection-browser-heading\"\n  >\n    <h2\n      id=\"muze-solid-collection-browser-heading\"\n      class=\"muze-solid-collection-browser-heading\"\n      data-simply-field=\"muzeSolidCollectionCategoryTitle\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <ul\n      class=\"muze-solid-collection-browser-entries\"\n      data-simply-list=\"muzeSolidCollectionEntries\"\n    >\n      <template\n        ><li class=\"muze-solid-collection-browser-item\">\n          <a\n            class=\"solid-tool muze-solid-collection-browser-link\"\n            data-simply-command=\"muzeSolidCollectionChoose\"\n            data-simply-value=\":value.id\"\n            data-simply-field=\"linkAttributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href,data-muze-solid-collection-entry,aria-label\"\n          >\n            <svg\n              class=\"ds-icon ds-icon-feather muze-solid-collection-browser-new-icon\"\n              aria-hidden=\"true\"\n              data-simply-field=\"iconAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <use href=\"../assets/feather-icons.svg#plus\"></use>\n            </svg>\n            <span\n              class=\"muze-solid-collection-browser-preview\"\n              aria-hidden=\"true\"\n              data-simply-field=\"previewVisibility\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <img\n                class=\"muze-solid-collection-browser-preview-image\"\n                alt=\"\"\n                data-simply-field=\"previewImage\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"src hidden\"\n              />\n              <span\n                class=\"muze-solid-collection-browser-preview-title\"\n                data-simply-field=\"previewTitle\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n              <span\n                class=\"muze-solid-collection-browser-preview-body\"\n                data-simply-field=\"previewBody\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </span>\n            <span\n              class=\"muze-solid-collection-browser-local-status\"\n              role=\"img\"\n              hidden\n              data-simply-field=\"localStatusAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden title aria-label\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use\n                  data-simply-field=\"localStatusIcon\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"href\"\n                ></use>\n              </svg>\n            </span>\n            <span\n              class=\"muze-solid-collection-browser-title\"\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              class=\"muze-solid-collection-browser-detail\"\n              data-simply-field=\"detail\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a>\n          <div\n            class=\"muze-solid-collection-browser-overlay\"\n            hidden\n            data-simply-field=\"entryActionVisibility\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <button\n              type=\"button\"\n              class=\"solid-tool muze-solid-collection-browser-delete\"\n              data-simply-command=\"muzeSolidCollectionEntryAction\"\n              data-simply-value=\":value.id\"\n              data-simply-field=\"entryActionAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-label title disabled\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use href=\"../assets/feather-icons.svg#trash-2\"></use>\n              </svg>\n            </button>\n          </div></li\n      ></template>\n    </ul>\n  </section>\n</div>\n</template></div>\n</section>\n<dialog\n  class=\"ds-dialog solid-dialog muze-solid-notebook-collection-dialog\"\n  data-simply-behavior=\"solidDialog\"\n  aria-labelledby=\"muze-solid-notebook-collection-options-heading\"\n>\n  <header class=\"solid-dialog-header\">\n    <h2\n      id=\"muze-solid-notebook-collection-options-heading\"\n      tabindex=\"-1\"\n      class=\"swb-dialog-title\"\n    >\n      Collection options\n    </h2>\n    <button\n      type=\"button\"\n      class=\"ds-button solid-marker-button solid-dialog-close\"\n      data-simply-command=\"solidCloseDialog\"\n      aria-label=\"Close dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n  </header>\n  <div\n    class=\"solid-dialog-content muze-solid-notebook-collections-content\"\n  >\n    <p\n      data-simply-field=\"muzeSolidNotebookCollectionMessage\"\n      data-simply-transform=\"escape_html\"\n      role=\"status\"\n    ></p>\n    <div\n      class=\"muze-solid-notebook-collection-tools\"\n      role=\"group\"\n      aria-label=\"Collection operations\"\n    >\n      <button\n        type=\"button\"\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidNotebookCreateCollection\"\n      >\n        Create collection\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidNotebookOpenCollection\"\n      >\n        Open collection\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidNotebookDefaultCollection\"\n      >\n        Make default\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidNotebookSyncCollection\"\n      >\n        Sync / retry\n      </button>\n    </div>\n    <div style=\"display:contents\" data-feature=\"muze-solid-collection-discovery\" data-simply-field=\"layout\"><template id=\"muze-solid-collection-discovery\"><section aria-label=\"Registered resources\">\n  <p\n    role=\"status\"\n    data-simply-field=\"muzeSolidCollectionDiscoveryStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <div\n    hidden\n    data-simply-field=\"muzeSolidRegisteredCollectionSection\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <h3>Registered collections</h3>\n    <ul\n      aria-label=\"Registered collections\"\n      data-simply-list=\"muzeSolidRegisteredCollections\"\n    >\n      <template\n        ><li>\n          <a\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-muze-solid-registered-resource\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              data-simply-field=\"id\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </div>\n  <div\n    hidden\n    data-simply-field=\"muzeSolidRegisteredItemSection\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <h3>Linked items</h3>\n    <ul aria-label=\"Linked items\" data-simply-list=\"muzeSolidRegisteredItems\">\n      <template\n        ><li>\n          <a\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-muze-solid-registered-resource\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              data-simply-field=\"id\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </div>\n</section>\n</template></div>\n    <section\n      data-simply-field=\"muzeSolidNotebookCollectionVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <label class=\"solid-label\"\n        >Find notebook\n        <input\n          type=\"search\"\n          class=\"solid-control muze-solid-notebook-input\"\n          data-simply-command=\"muzeSolidNotebookCollectionFilter\"\n          data-simply-immediate=\"true\"\n          data-simply-field=\"muzeSolidNotebookCollectionSearch\"\n          data-simply-transform=\"escape_html\"\n      /></label>\n      <label class=\"solid-label\"\n        >Collection title\n        <input\n          name=\"title\"\n          required\n          class=\"solid-control muze-solid-notebook-input\"\n          data-simply-command=\"muzeSolidNotebookRenameCollection\"\n          data-simply-immediate=\"true\"\n          data-simply-field=\"muzeSolidNotebookCollectionName\"\n          data-simply-transform=\"escape_html\"\n        />\n      </label>\n      <div class=\"muze-solid-notebook-collection-tools\">\n        <button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidNotebookCollectionAdd\"\n        >\n          Add existing file\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidNotebookCollectionAddCurrent\"\n        >\n          Add current notebook\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidNotebookCollectionDestination\"\n        >\n          Creation folder\n        </button>\n      </div>\n      <form\n        data-simply-command=\"muzeSolidNotebookCollectionCreateGroup\"\n        class=\"muze-solid-notebook-collection-form\"\n      >\n        <label class=\"solid-label\"\n          >New category\n          <input\n            name=\"title\"\n            required\n            class=\"solid-control muze-solid-notebook-input\"\n        /></label>\n        <button class=\"solid-tool\">Add category</button>\n      </form>\n      <h3>Documents in this view</h3>\n      <ul\n        class=\"muze-solid-collection-browser-entries\"\n        data-simply-list=\"muzeSolidCollectionManagementEntries\"\n      >\n        <template\n          ><li>\n            <button\n              type=\"button\"\n              class=\"solid-tool\"\n              data-simply-command=\"muzeSolidNotebookCollectionEntry\"\n              data-simply-value=\":value.id\"\n              data-simply-field=\"actionAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-label\"\n            >\n              <span\n                data-simply-field=\"title\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </button></li\n        ></template>\n      </ul>\n    </section>\n    <section\n      data-simply-field=\"muzeSolidNotebookOperationVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      aria-label=\"Recorded file operation\"\n    >\n      <p\n        data-simply-field=\"muzeSolidNotebookOperationMessage\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <button\n        type=\"button\"\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidNotebookOperationRetry\"\n      >\n        Retry file operation\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-tool\"\n        data-simply-command=\"muzeSolidNotebookOperationCancel\"\n      >\n        Stop operation, retain files\n      </button>\n    </section>\n  </div>\n</dialog>\n<dialog\n  class=\"ds-dialog solid-dialog muze-solid-notebook-entry-dialog\"\n  data-simply-behavior=\"solidDialog\"\n  aria-labelledby=\"muze-solid-notebook-entry-heading\"\n>\n  <header class=\"solid-dialog-header\">\n    <h2\n      id=\"muze-solid-notebook-entry-heading\"\n      class=\"swb-dialog-title\"\n      data-simply-field=\"muzeSolidNotebookEntryTitle\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <button\n      type=\"button\"\n      class=\"ds-button solid-marker-button solid-dialog-close\"\n      data-simply-command=\"solidCloseDialog\"\n      aria-label=\"Close dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n  </header>\n  <div\n    class=\"solid-dialog-content muze-solid-notebook-collections-content\"\n  >\n    <p\n      data-simply-field=\"muzeSolidNotebookEntryUrl\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <label class=\"solid-label\"\n      >Add to category\n      <span class=\"solid-select-wrap\"\n        ><select\n          name=\"group\"\n          data-simply-command=\"muzeSolidNotebookCollectionAssignGroup\"\n          class=\"solid-select solid-control muze-solid-notebook-input\"\n          data-simply-list=\"muzeSolidCollectionEntryGroups\"\n        >\n          <template\n            ><option\n              data-simply-field=\"option\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"value,label,selected\"\n            ></option\n          ></template></select\n        ><span\n          class=\"solid-chevron\"\n          aria-hidden=\"true\"\n        ></span></span\n    ></label>\n\n    <button\n      type=\"button\"\n      class=\"solid-tool\"\n      data-simply-command=\"muzeSolidNotebookCollectionRefresh\"\n    >\n      Reload file (retain local drafts)\n    </button>\n\n    <button\n      type=\"button\"\n      class=\"solid-tool\"\n      data-simply-command=\"muzeSolidNotebookCollectionClearGroups\"\n    >\n      Clear all groups\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-tool\"\n      data-simply-command=\"muzeSolidNotebookCollectionRemove\"\n    >\n      Remove from collection (keep file)\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-tool\"\n      data-simply-command=\"muzeSolidNotebookCollectionMove\"\n    >\n      Move file…\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-tool\"\n      data-simply-command=\"muzeSolidNotebookCollectionDelete\"\n    >\n      Permanently delete file…\n    </button>\n    <p\n      role=\"status\"\n      data-simply-field=\"muzeSolidNotebookCollectionMessage\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </div>\n</dialog>\n</div>";

var styles = "@layer page {\n  .swb-notebook:has([data-muze-solid-notebook-mode='overview']) {\n    --swb-main-display: flex;\n    --swb-main-overflow: hidden;\n    --swb-main-padding: 0;\n    --swb-content-flex: 1;\n    --swb-content-min-height: 0;\n    --swb-content-overflow: hidden;\n  }\n}\n@layer component {\n  .muze-solid-notebook-application:has(\n    [data-muze-solid-notebook-mode='overview']\n  ),\n  .muze-solid-notebook-mode[data-muze-solid-notebook-mode='overview'] {\n    block-size: 100%;\n    min-block-size: 0;\n  }\n  .muze-solid-notebook-mode[data-muze-solid-notebook-mode='overview'] {\n    display: flex;\n    flex-direction: column;\n  }\n  .muze-solid-notebook-mode[data-muze-solid-notebook-mode='overview']\n    > .muze-solid-notebook-editor-container {\n    display: contents;\n  }\n  .muze-solid-notebook-collections-overview {\n    display: flex;\n    flex-direction: column;\n    flex: 1;\n    min-block-size: 0;\n    inline-size: 100%;\n    box-sizing: border-box;\n  }\n  .muze-solid-notebook-collections-overview[hidden] {\n    display: none;\n  }\n  .muze-solid-notebook-collection-dialog,\n  .muze-solid-notebook-entry-dialog {\n    inline-size: min(42rem, calc(100vw - 2rem));\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-notebook-collections-content {\n    display: grid;\n    gap: 12px;\n  }\n  .muze-solid-notebook-collection-tools {\n    display: flex;\n    flex-wrap: wrap;\n    gap: 6px;\n    margin-block: 12px;\n  }\n  .muze-solid-notebook-collection-form {\n    display: flex;\n    align-items: end;\n    flex-wrap: wrap;\n    gap: 6px;\n    margin-block: 12px;\n  }\n  .muze-solid-notebook-collection-form label {\n    flex: 1 1 12rem;\n    min-inline-size: 0;\n  }\n}\n";

const muzeSolidNotebookCollections = {
  templates: { 'muze-solid-notebook-collections': template },
  styles: { 'muze-solid-notebook-collections': styles },
  components: { muzeSolidCollectionBrowser, muzeSolidCollectionDiscovery },
  api: {
    muzeSolidRegisteredDocument: {
      collectionType: documentCollections + 'Collection',
      type: notebook + 'Notebook',
      label: 'Notebook',
      title: notebook + 'title'
    },
    muzeSolidCollectionBrowser: {
      allLabel: 'All notebooks',
      newLabel: 'New notebook',
      create: 'muzeSolidNotebookCollectionNew',
      select: 'muzeSolidNotebookCollectionSelect',
      project: 'muzeSolidNotebookProjectCollection',
      route: 'muzeSolidNotebookCollectionRoute',
      link: 'muzeSolidNotebookCollectionLink'
    }
  },
  events: {
    muzeSolidNotebookEntryClose: {
      target() {
        return this.container.querySelector(
          '.muze-solid-notebook-entry-dialog'
        );
      },
      type: 'close',
      action: 'muzeSolidNotebookRestoreEntryFocus'
    },
    muzeSolidNotebookNavigation: {
      target() {
        return window;
      },
      type: 'popstate',
      action: 'muzeSolidNotebookNavigate'
    }
  },
  commands: {
    muzeSolidNotebookCollectionTools() {
      this.actions.muzeSolidNotebookProjectCollection();
      this.actions.muzeSolidDiscoverCollections();
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-notebook-collection-dialog')
      );
    },
    async muzeSolidNotebookCollections() {
      if (this.runtime.busy) {
        return;
      }
      if (
        !this.runtime.collection &&
        !this.runtime.collectionUrl &&
        this.runtime.documents.owner
      ) {
        await this.actions.muzeSolidNotebookCollectionRun(() =>
          this.actions.muzeSolidNotebookEnsureDefaultCollection()
        );
      }
      this.actions.muzeSolidNotebookShowOverview();
      requestAnimationFrame(() =>
        this.actions.muzeSolidNotebookShowCategories()
      );
    },
    muzeSolidNotebookCreateCollection() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const url = await this.actions.muzeSolidNotebookChooseResource(
          'save',
          'collection.ttl',
          'Create collection'
        );
        await this.actions.muzeSolidNotebookUseCollection(url, {
          create: {
            title: 'Notebooks',
            destination: new URL('./', url).href
          }
        });
        await this.actions.muzeSolidNotebookCloseCollectionDialogs();
        this.actions.muzeSolidNotebookShowOverview();
      });
    },
    muzeSolidNotebookOpenCollection() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const url = await this.actions.muzeSolidNotebookChooseResource(
          'open',
          '',
          'Open collection'
        );
        await this.actions.muzeSolidNotebookUseCollection(url);
        await this.actions.muzeSolidNotebookCloseCollectionDialogs();
        this.actions.muzeSolidNotebookShowOverview();
      });
    },
    muzeSolidNotebookDefaultCollection() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const collection = this.actions.muzeSolidNotebookRequireCollection();
        await collection.sync();
        await this.runtime.collectionPreference.save(collection.url);
        this.runtime.collectionFailure = null;
      });
    },
    muzeSolidNotebookSyncCollection() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        if (!this.runtime.collection && this.runtime.collectionUrl) {
          const pending =
            this.runtime.collectionPreference.pending ===
            this.runtime.collectionUrl;
          await this.actions.muzeSolidNotebookUseCollection(
            this.runtime.collectionUrl,
            pending
              ? {
                  create: {
                    title: 'Notebooks',
                    destination: new URL('./', this.runtime.collectionUrl).href
                  }
                }
              : undefined
          );
          await this.runtime.collection.sync();
        }
        else {
          await this.actions.muzeSolidNotebookRequireCollection().sync();
        }
        const preference = this.runtime.collectionPreference;
        if (
          !preference.value &&
          preference.pending === this.runtime.collection?.url
        ) {
          const selected = await preference.save(preference.pending, {
            onlyIfMissing: true
          });
          if (selected !== this.runtime.collection.url) {
            await this.actions.muzeSolidNotebookUseCollection(selected);
          }
        }
        this.runtime.collectionFailure = null;
      });
    },
    muzeSolidNotebookRenameCollection(input) {
      if (!input.value.trim()) {
        input.setCustomValidity('Choose a collection title.');
        return;
      }
      input.setCustomValidity('');
      return this.actions.muzeSolidNotebookEditCollection((collection) =>
        collection.rename(input.value)
      );
    },
    muzeSolidNotebookCollectionDestination() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const url = await this.actions.muzeSolidNotebookChooseResource(
          'resource',
          '',
          'Choose creation folder'
        );
        await this.actions
          .muzeSolidNotebookRequireCollection()
          .setDestination(url);
      });
    },
    async muzeSolidNotebookCollectionNew() {
      const created = await this.commands.call('muzeSolidNotebookNew');
      if (!created) {
        await this.commands.call('muzeSolidNotebookCollectionTools');
      }
      return created;
    },
    muzeSolidNotebookCollectionAdd() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const url = await this.actions.muzeSolidNotebookChooseResource(
          'open',
          '',
          'Add existing notebook'
        );
        await this.actions.muzeSolidNotebookRequireCollection().addDocument({
          document: url,
          title: new URL(url).pathname.split('/').at(-1),
          kind: 'cobalt.notebook',
          managed: false
        });
      });
    },
    muzeSolidNotebookCollectionAddCurrent() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const documents = this.runtime.documents;
        if (!documents.url && !documents.target) {
          throw new Error(
            'notebook: Save this local notebook before adding it to a collection.'
          );
        }
        await this.actions.muzeSolidNotebookRequireCollection().addDocument({
          document: documents.url || documents.target,
          title: documents.title,
          kind: 'cobalt.notebook',
          managed: Boolean(documents.target)
        });
      });
    },
    muzeSolidNotebookCollectionFilter(element) {
      this.runtime.collectionList.state.options.search = element.value;
    },
    muzeSolidNotebookCollectionGroupFilter(element) {
      this.runtime.collectionList.state.options.group = element.value;
    },
    muzeSolidNotebookCollectionCreateGroup(form) {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        await this.actions
          .muzeSolidNotebookRequireCollection()
          .addGroup(form.elements.title.value);
        form.reset();
      });
    },
    muzeSolidNotebookCollectionAssignGroup(select) {
      return this.actions.muzeSolidNotebookEditCollection(() => {
        const entry = this.actions.muzeSolidNotebookCollectionEntry(
          this.runtime.collectionEntry
        );
        const group = select.value;
        if (!group) {
          return;
        }
        return this.runtime.collection.setGroups(entry.id, [
          ...new Set([...entry.groups, group])
        ]);
      });
    },
    muzeSolidNotebookCollectionClearGroups() {
      return this.actions.muzeSolidNotebookCollectionRun(() =>
        this.actions
          .muzeSolidNotebookRequireCollection()
          .setGroups(this.runtime.collectionEntry, [])
      );
    },
    async muzeSolidNotebookCollectionSelect(element, id) {
      const selected = await this.actions.muzeSolidNotebookCollectionRun(
        async () => {
          await this.actions.muzeSolidNotebookOpenCollectionEntry(id);
        }
      );
      if (selected) {
        this.actions.muzeSolidNotebookShowEditor();
      }
    },
    muzeSolidNotebookCollectionEntry(element, id) {
      const entry = this.actions.muzeSolidNotebookCollectionEntry(id);
      this.runtime.collectionEntry = id;
      this.data.muzeSolidNotebookEntryTitle = entry.title;
      this.data.muzeSolidNotebookEntryUrl = entry.document;
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-notebook-entry-dialog')
      );
    },
    muzeSolidNotebookCollectionRefresh() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const entry = this.actions.muzeSolidNotebookCollectionEntry(
          this.runtime.collectionEntry
        );
        await this.runtime.documents.load(
          this.runtime.host.requireSession(),
          entry.document
        );
        await this.runtime.collection.updateSummary(
          entry.id,
          this.runtime.documents.title
        );
        this.actions.muzeSolidNotebookProject({ focusFirst: true });
        this.actions.muzeSolidNotebookShowEditor();
        this.actions.muzeSolidNotebookCollectionRoute(entry.document);
        await this.actions.muzeSolidNotebookCloseCollectionDialogs();
      });
    },
    muzeSolidNotebookCollectionRemove() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        await this.actions
          .muzeSolidNotebookRequireCollection()
          .removeReference(this.runtime.collectionEntry);
        await this.actions.solidCloseDialog(
          this.container.querySelector('.muze-solid-notebook-entry-dialog')
        );
      });
    },
    muzeSolidNotebookCollectionMove() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const entry = this.actions.muzeSolidNotebookCollectionEntry(
          this.runtime.collectionEntry
        );
        const target = await this.actions.muzeSolidNotebookChooseResource(
          'save',
          new URL(entry.document).pathname.split('/').at(-1),
          'Move notebook to'
        );
        if (
          !confirm(
            'Move this file to ' +
              target +
              '? Compatible apps can follow the old address to the new file.'
          )
        ) {
          return;
        }
        await this.actions.muzeSolidNotebookStartOperation(
          'move',
          entry,
          target
        );
      });
    },
    muzeSolidNotebookCollectionDelete() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        const entry = this.actions.muzeSolidNotebookCollectionEntry(
          this.runtime.collectionEntry
        );
        if (
          !confirm(
            'Permanently delete ' +
              entry.title +
              '? This removes the Pod file. Other links to it will stop working. There is no recovery copy. Local drafts are retained.'
          )
        ) {
          return;
        }
        await this.actions.muzeSolidNotebookStartOperation('delete', entry);
      });
    },
    muzeSolidNotebookOperationRetry() {
      return this.actions.muzeSolidNotebookCollectionRun(async () => {
        await this.runtime.fileOperation.retry();
        await this.actions.muzeSolidNotebookFinishOperation();
      });
    },
    muzeSolidNotebookOperationCancel() {
      return this.actions.muzeSolidNotebookCollectionRun(() =>
        this.runtime.fileOperation.cancel()
      );
    }
  },
  actions: {
    async muzeSolidNotebookOpenCollectionEntry(id) {
      await this.actions.muzeSolidNotebookFlush();
      const entry = this.actions.muzeSolidNotebookCollectionEntry(id);
      const documents = this.runtime.documents;
      let url = entry.document;
      let selectionURI = entry.document;
      // Cached drafts stay available even when metadata cannot be reached.
      if (!documents.hasCached(url)) {
        const session = this.runtime.host.requireSession();
        const result = await session.perform(
          () => this.api.resolveResource(session.client, url),
          { interactive: false }
        );
        if (result.status !== 'available') {
          throw new Error(
            'notebook: This file has been deleted. Its collection reference is retained.'
          );
        }
        url = result.current;
        if (url !== entry.document && !result.temporary) {
          await this.runtime.collection.repairReference(entry.id, url);
          selectionURI = url;
        }
      }
      await documents.openCached(this.runtime.host.session, url);
      await documents.rememberReference(entry.document);
      await this.runtime.collection.updateSummary(entry.id, documents.title);
      this.actions.muzeSolidNotebookProject({ focusFirst: true });
      this.actions.muzeSolidNotebookCollectionRoute(selectionURI);
    },
    async muzeSolidNotebookNavigate() {
      if (this.runtime.busy) {
        this.runtime.pendingNavigation = true;
        return;
      }
      this.runtime.collectionRouteMode = 'replace';
      try {
        await this.actions.muzeSolidNotebookCollectionRun(async () => {
          await this.actions.muzeSolidNotebookFlush();
          const launch = this.api.readLaunchContext(location.href);
          if (launch.webId && launch.webId !== this.runtime.documents.owner) {
            throw new Error(
              'notebook: Switch to the linked account before opening this address.'
            );
          }
          const member = new URLSearchParams(location.hash.slice(1)).get(
            'document'
          );
          const category =
            new URLSearchParams(location.hash.slice(1)).get('category') || '';
          const resource =
            launch.resource || (await this.runtime.collectionPreference.load());
          if (!resource) {
            this.runtime.collection = null;
            this.runtime.collectionUrl = '';
            this.actions.muzeSolidNotebookShowOverview();
            return;
          }
          try {
            await this.actions.muzeSolidNotebookUseCollection(resource);
          }
          catch (error) {
            if (!launch.resource) {
              throw error;
            }
            await this.runtime.documents.openCached(
              this.runtime.host.session,
              resource
            );
            this.runtime.collection = null;
            this.runtime.collectionUrl = '';
            this.actions.muzeSolidNotebookProject({ focusFirst: true });
            this.actions.muzeSolidNotebookShowEditor();
            return;
          }
          this.runtime.collectionList.state.options.group = category;
          this.actions.muzeSolidNotebookProjectCollection();
          const entry = this.runtime.collection
            .state()
            .entries.find(
              (entry) => !entry.deleted && entry.document === member
            );
          if (entry) {
            await this.actions.muzeSolidNotebookOpenCollectionEntry(entry.id);
            this.actions.muzeSolidNotebookShowEditor();
          }
          else {
            this.actions.muzeSolidNotebookShowOverview();
          }
        });
      }
      finally {
        this.runtime.collectionRouteMode = 'push';
      }
    },
    muzeSolidNotebookRestoreEntryFocus() {
      if (this.data.muzeSolidNotebookOverviewVisibility.hidden === '') {
        this.actions.muzeSolidNotebookMount();
        return;
      }
      const previousFocus = document.activeElement;
      requestAnimationFrame(() => {
        if (
          document.activeElement !== previousFocus &&
          document.activeElement !== document.body
        ) {
          return;
        }
        const index = this.runtime.collectionList.view.current.findIndex(
          (entry) => entry.id === this.runtime.collectionEntry
        );
        const buttons = this.container.querySelectorAll(
          '[data-simply-command="muzeSolidNotebookCollectionEntry"]'
        );
        const target =
          buttons[index] ||
          (this.container.querySelector(
            '.muze-solid-notebook-collection-dialog'
          ).open
            ? this.container.querySelector(
                '#muze-solid-notebook-collection-options-heading'
              )
            : this.container.querySelector(
                '.muze-solid-collection-browser-categories [aria-current="page"]'
              ));
        target.focus();
      });
    },
    muzeSolidNotebookShowOverview() {
      const previousFocus = document.activeElement;
      this.actions.muzeSolidNotebookResetTools();
      this.runtime.controller.clearSelection();
      this.runtime.active = null;
      this.actions.muzeSolidNotebookProjectCollection();
      this.runtime.documentsList.state.data = this.runtime.documents.entries();
      this.data.muzeSolidNotebookMode = {
        'data-muze-solid-notebook-mode': 'overview'
      };
      this.data.muzeSolidNotebookEditorVisibility = { hidden: '' };
      this.data.muzeSolidNotebookOverviewVisibility = { hidden: null };
      if (this.runtime.collection) {
        this.actions.muzeSolidNotebookCollectionRoute();
      }
      this.actions.muzeSolidNotebookUpdateDocumentTools();
      document.title = this.runtime.collection?.state().title || 'Notebook';
      this.actions.muzeSolidNotebookReport(
        this.data.muzeSolidNotebookCollectionMessage,
        this.runtime.collectionFailure ||
          this.runtime.collection?.error ||
          !this.runtime.collection
          ? 'attention'
          : this.runtime.collection.dirty
            ? 'local'
            : 'synced'
      );
      requestAnimationFrame(() => {
        if (
          document.activeElement === previousFocus ||
          document.activeElement === document.body
        ) {
          this.container
            .querySelector('.muze-solid-collection-browser-details')
            ?.scrollIntoView({ block: 'nearest' });
        }
      });
    },
    muzeSolidNotebookShowEditor() {
      this.data.muzeSolidNotebookMode = {
        'data-muze-solid-notebook-mode': 'editor'
      };
      this.data.muzeSolidNotebookOverviewVisibility = { hidden: '' };
      this.data.muzeSolidNotebookEditorVisibility = { hidden: null };
      this.actions.muzeSolidNotebookUpdateDocumentTools();
      document.title =
        this.runtime.documents.title.trim() || 'Untitled notebook';
      requestAnimationFrame(() => this.actions.muzeSolidNotebookMount());
    },
    muzeSolidNotebookUpdateDocumentTools() {
      const overview =
        this.data.muzeSolidNotebookOverviewVisibility.hidden !== '';
      for (const tool of this.runtime.host.view.data.muzeSolidUiAppTools) {
        const documentSave = ['Save', 'SaveAs'].includes(tool.command);
        tool.attributes.disabled =
          tool.command !== 'Status' &&
          (this.runtime.busy || (overview && documentSave))
            ? ''
            : null;
      }
    },
    async muzeSolidNotebookEnsureDefaultCollection() {
      const preference = this.runtime.collectionPreference;
      const url = await preference.load();
      if (url) {
        await this.actions.muzeSolidNotebookUseCollection(url);
        return;
      }
      if (preference.error) {
        if (preference.pending) {
          try {
            await this.actions.muzeSolidNotebookUseCollection(
              preference.pending
            );
          }
          catch {
            // Preserve the reserved URI even when its local cache is absent.
          }
        }
        throw preference.error;
      }
      const session = this.runtime.host.requireSession();
      const destination = session.storage[0];
      if (!destination) {
        throw new Error(
          'notebook: Your profile does not advertise storage for a default collection. Choose Create collection or Open collection.'
        );
      }
      const next =
        preference.pending ||
        new URL(
          'notebook-collection-' + crypto.randomUUID() + '.ttl',
          destination
        ).href;
      await preference.prepareDefault(next);
      await this.actions.muzeSolidNotebookUseCollection(next, {
        create: { title: 'Notebooks', destination }
      });
      await this.runtime.collection.sync();
      const selected = await preference.save(next, { onlyIfMissing: true });
      if (selected !== next) {
        await this.actions.muzeSolidNotebookUseCollection(selected);
      }
    },
    muzeSolidNotebookRequireCollection() {
      if (!this.runtime.collection) {
        throw new Error('notebook: Create or open a collection first.');
      }
      return this.runtime.collection;
    },
    muzeSolidNotebookCollectionEntry(id) {
      const entry = this.actions
        .muzeSolidNotebookRequireCollection()
        .state()
        .entries.find((entry) => entry.id === id && !entry.deleted);
      if (!entry) {
        throw new Error('notebook: This collection entry is unavailable.');
      }
      return entry;
    },
    async muzeSolidNotebookInitializeCollections(owner) {
      this.runtime.collection = null;
      this.runtime.collectionUrl = '';
      this.runtime.fileOperation = await new this.api.CollectionFileOperation({
        owner,
        session: this.runtime.host.session
      }).open();
      this.runtime.collectionPreference = new this.api.CollectionPreference({
        owner,
        app: 'urn:muze:solid-app:notebook',
        session: this.runtime.host.session
      });
      const browser = this.actions.muzeSolidCollectionInitialize();
      this.runtime.collectionList = browser.entries;
      this.runtime.collectionGroups = browser.groups;
      const launch = this.runtime.host.launch?.resource;
      if (launch) {
        const address = new URLSearchParams(location.hash.slice(1));
        const member = address.get('document');
        const category = address.get('category') || '';
        const create = address.get('create') === 'notebook';
        try {
          await this.actions.muzeSolidNotebookUseCollection(launch);
        }
        catch (error) {
          try {
            await this.runtime.documents.openCached(
              this.runtime.host.session,
              launch
            );
            this.runtime.collectionUrl = '';
            this.actions.muzeSolidNotebookProject({ focusFirst: true });
            this.actions.muzeSolidNotebookProjectCollection();
            this.actions.muzeSolidNotebookShowEditor();
            return;
          }
          catch {
            this.runtime.collectionFailure = error;
            this.actions.muzeSolidNotebookProjectCollection();
            this.actions.muzeSolidNotebookShowOverview();
            return;
          }
        }
        this.runtime.collectionList.state.options.group = category;
        this.actions.muzeSolidNotebookProjectCollection();
        if (create) {
          await this.actions.muzeSolidNotebookCreateDocument();
          return;
        }
        const entry = this.runtime.collection
          .state()
          .entries.find((entry) => entry.document === member && !entry.deleted);
        if (entry) {
          await this.actions.muzeSolidNotebookOpenCollectionEntry(entry.id);
          this.actions.muzeSolidNotebookShowEditor();
        }
        else {
          this.actions.muzeSolidNotebookShowOverview();
        }
        return;
      }
      if (owner) {
        try {
          await this.actions.muzeSolidNotebookEnsureDefaultCollection();
        }
        catch (error) {
          this.runtime.collectionFailure = error;
        }
      }
      if (
        new URLSearchParams(location.hash.slice(1)).get('create') === 'notebook'
      ) {
        await this.actions.muzeSolidNotebookCreateDocument();
        return;
      }
      this.actions.muzeSolidNotebookShowOverview();
    },
    async muzeSolidNotebookUseCollection(url, options) {
      await this.actions.muzeSolidNotebookFlush();
      const documents = this.runtime.documents;
      if (url !== this.runtime.collectionUrl) {
        this.runtime.collectionList.state.options.group = '';
        this.runtime.collectionList.state.options.search = '';
      }
      this.runtime.collectionUrl = url;
      this.runtime.collection = null;
      this.runtime.collectionFailure = null;
      const collection = new this.api.DocumentCollection({
        url,
        owner: this.runtime.documents.owner,
        session: this.runtime.host.session
      });
      await collection.open(options);
      if (
        documents !== this.runtime.documents ||
        documents.owner !== this.runtime.host.selectedWebId
      ) {
        throw new Error(
          'notebook: Account changed; collection selection was not applied.'
        );
      }
      this.runtime.collection = collection;
      this.actions.muzeSolidNotebookCollectionRoute();
      this.actions.muzeSolidNotebookProjectCollection();
    },
    muzeSolidNotebookCollectionLink(
      document = '',
      create = false,
      category = this.runtime.collectionList?.state.options.group || ''
    ) {
      const url = new URL(location.href);
      const route = new URLSearchParams(url.hash.slice(1));
      for (const key of [
        'resource',
        'document',
        'create',
        'category',
        'webid'
      ]) {
        route.delete(key);
      }
      if (this.runtime.collectionUrl) {
        route.set('resource', this.runtime.collectionUrl);
      }
      if (this.runtime.documents.owner) {
        route.set('webid', this.runtime.documents.owner);
      }
      if (document) {
        route.set('document', document);
      }
      if (create) {
        route.set('create', 'notebook');
      }
      if (category) {
        route.set('category', category);
      }
      url.hash = route.toString();
      return url.href;
    },
    async muzeSolidNotebookCloseCollectionDialogs() {
      for (const selector of [
        '.muze-solid-notebook-entry-dialog',
        '.muze-solid-notebook-collection-dialog'
      ]) {
        const dialog = this.container.querySelector(selector);
        if (dialog.open) {
          await this.actions.solidCloseDialog(dialog);
        }
      }
    },
    muzeSolidNotebookShowCategories() {
      const category = this.container.querySelector(
        '.muze-solid-collection-browser-categories a[aria-current="page"]'
      );
      if (category && !category.closest('[hidden]')) {
        this.commands.call('solidShowList', category);
      }
    },
    muzeSolidNotebookDocumentRoute() {
      const documents = this.runtime.documents;
      const address = documents.url || documents.target;
      if (
        this.runtime.collection
          ?.state()
          .entries.some((entry) => !entry.deleted && entry.document === address)
      ) {
        this.actions.muzeSolidNotebookCollectionRoute(address);
        return;
      }
      const url = new URL(location.href);
      const route = new URLSearchParams(url.hash.slice(1));
      route.delete('document');
      route.delete('create');
      route.delete('category');
      if (documents.url) {
        route.set('resource', documents.url);
      }
      else {
        route.delete('resource');
      }
      if (documents.owner) {
        route.set('webid', documents.owner);
      }
      else {
        route.delete('webid');
      }
      url.hash = route.toString();
      if (url.href !== location.href) {
        const method =
          this.runtime.collectionRouteMode === 'push'
            ? 'pushState'
            : 'replaceState';
        history[method](null, '', url);
      }
    },
    muzeSolidNotebookCollectionRoute(documentUrl = '') {
      if (!this.runtime.collectionUrl) {
        return;
      }
      const url = this.actions.muzeSolidNotebookCollectionLink(documentUrl);
      if (url !== location.href) {
        const method =
          this.runtime.collectionRouteMode === 'push'
            ? 'pushState'
            : 'replaceState';
        history[method](null, '', url);
      }
    },
    muzeSolidNotebookProjectCollection({ preserveTitleInput = false } = {}) {
      const collection = this.runtime.collection;
      const state = collection?.state();
      if (!preserveTitleInput) {
        this.data.muzeSolidNotebookCollectionName = {
          value: state?.title || ''
        };
      }
      this.data.muzeSolidNotebookCollectionVisibility = {
        hidden: state ? null : ''
      };
      this.runtime.collectionList.state.data = (state?.entries || []).map(
        (entry) => ({
          ...entry,
          ownership: entry.managed ? 'Created here' : 'Linked file',
          actionAttributes: { 'aria-label': 'Actions for ' + entry.title }
        })
      );
      this.runtime.collectionGroups.state.data = state?.groups || [];
      const unavailable = this.runtime.collectionUrl && !collection;
      this.data.muzeSolidNotebookCollectionMessage = unavailable
        ? 'This collection is unavailable. Its reference is retained. Reconnect and retry.'
        : collection?.error?.message ||
          (state
            ? collection.dirty
              ? 'Collection changes are saved on this device. Sync to update the Pod.'
              : 'Collection is saved on this device and Pod.'
            : this.runtime.collectionFailure?.message ||
              this.runtime.collectionPreference?.error?.message ||
              'Create or open a collection, then make it your default. Local notebooks remain available through Recent.');
      const operation = this.runtime.fileOperation?.pending;
      if (this.runtime.collectionFailure) {
        this.data.muzeSolidNotebookCollectionMessage =
          this.runtime.collectionFailure.message;
      }
      this.data.muzeSolidNotebookCollectionFeedbackVisibility = {
        hidden:
          !state || this.runtime.collectionFailure || collection?.error
            ? null
            : ''
      };
      this.data.muzeSolidNotebookOperationVisibility = {
        hidden: operation ? null : ''
      };
      this.data.muzeSolidNotebookOperationMessage = operation
        ? operation.kind +
          ': ' +
          operation.source +
          ' — ' +
          operation.stage +
          '. Retry to finish; local drafts remain available.'
        : '';
    },
    async muzeSolidNotebookEditCollection(work) {
      const collection = this.actions.muzeSolidNotebookRequireCollection();
      const version = (this.runtime.collectionEditVersion || 0) + 1;
      this.runtime.collectionEditVersion = version;
      // The workspace admits and orders saves. Track its latest promise so
      // account changes and document navigation wait for local persistence.
      const pending = work(collection);
      this.runtime.collectionEdit = pending;
      try {
        await pending;
        if (
          collection === this.runtime.collection &&
          version === this.runtime.collectionEditVersion
        ) {
          this.actions.muzeSolidNotebookProjectCollection({
            preserveTitleInput: true
          });
          this.actions.muzeSolidNotebookReport(
            this.data.muzeSolidNotebookCollectionMessage,
            'local'
          );
        }
      }
      catch (error) {
        this.actions.muzeSolidNotebookReport(error.message, 'attention');
        this.data.muzeSolidNotebookCollectionMessage = error.message;
      }
      finally {
        if (this.runtime.collectionEdit === pending) {
          this.runtime.collectionEdit = null;
        }
      }
    },
    async muzeSolidNotebookCollectionRun(work) {
      const result = await this.actions.muzeSolidNotebookRun(work);
      this.actions.muzeSolidNotebookProjectCollection();
      if (!result) {
        this.data.muzeSolidNotebookCollectionMessage =
          this.data.muzeSolidNotebookStatus;
        this.data.muzeSolidNotebookCollectionFeedbackVisibility = {
          hidden: null
        };
      }
      if (
        result &&
        this.data.muzeSolidNotebookOverviewVisibility.hidden !== ''
      ) {
        const collection = this.runtime.collection;
        this.actions.muzeSolidNotebookReport(
          this.data.muzeSolidNotebookCollectionMessage,
          this.runtime.collectionFailure || collection?.error || !collection
            ? 'attention'
            : collection.dirty
              ? 'local'
              : 'synced'
        );
      }
      return result;
    },
    async muzeSolidNotebookCollectionCreateDraft() {
      const collection = this.runtime.collection;
      if (!collection) {
        return;
      }
      const documents = this.runtime.documents;
      documents.target = new URL(
        'notebook-' + crypto.randomUUID() + '.ttl',
        collection.state().destination
      ).href;
      await documents.persist();
      const entry = await collection.addDocument({
        document: documents.target,
        title: documents.title,
        kind: 'cobalt.notebook',
        managed: true
      });
      const category = this.runtime.collectionList.state.options.group;
      if (category) {
        await collection.setGroups(entry, [category]);
      }
      this.actions.muzeSolidNotebookCollectionRoute(documents.target);
      this.actions.muzeSolidNotebookProjectCollection();
    },
    async muzeSolidNotebookUpdateCollectionEntry(reserved = '', sync = true) {
      const collection = this.runtime.collection;
      const documents = this.runtime.documents;
      const entry = collection
        ?.state()
        .entries.find(
          (entry) =>
            [documents.url, reserved].includes(entry.document) && !entry.deleted
        );
      if (entry) {
        if (reserved && reserved !== documents.url) {
          await collection.repairReference(entry.id, documents.url);
        }
        await collection.updateSummary(entry.id, documents.title);
        if (sync) {
          await collection.sync();
        }
      }
    },
    async muzeSolidNotebookStartOperation(kind, entry, target = '') {
      const documents = this.runtime.documents;
      if (
        (documents.url === entry.document ||
          documents.target === entry.document) &&
        documents.dirty
      ) {
        throw new Error(
          'notebook: Save this notebook’s Pod changes before moving or deleting its file.'
        );
      }
      await this.runtime.fileOperation.begin({
        kind,
        source: entry.document,
        target,
        confirmed: true,
        collection: this.runtime.collection.url,
        entry: entry.id
      });
      await this.actions.muzeSolidNotebookFinishOperation();
    },
    async muzeSolidNotebookFinishOperation() {
      const operation = await this.runtime.fileOperation.finish({
        collection: this.runtime.collection,
        openCollection: async (url) => {
          await this.actions.muzeSolidNotebookUseCollection(url);
          return this.runtime.collection;
        },
        applyLocal: (completed) =>
          this.runtime.documents.applyFileOperation(
            completed,
            this.runtime.host.requireSession()
          )
      });
      if (!operation) {
        return;
      }
      const dialog = this.container.querySelector(
        '.muze-solid-notebook-entry-dialog'
      );
      if (dialog.open) {
        await this.actions.solidCloseDialog(dialog);
      }
    },
    async muzeSolidNotebookChooseResource(mode, suggestedName, title) {
      const host = this.runtime.host;
      const session = host.requireSession();
      let broker = host.managed?.ready ? host.managed : null;
      if (!broker) {
        this.runtime.pickerBroker ||= new this.api.WorkspaceBroker({
          resolveProvider: (capability) =>
            capability === this.api.browseCapability
              ? host.preferences.browseProvider?.url
              : undefined,
          embeddedProviders: [
            {
              capability: this.api.browseCapability,
              url: new URL('../files/', location.href).href
            }
          ]
        });
        broker = this.runtime.pickerBroker;
      }
      const provider = await broker.embeddedProvider(this.api.browseCapability);
      const previous = host.capabilityBroker;
      if (broker.target) {
        host.capabilityBroker = broker;
      }
      let result;
      try {
        result = await host.muzeSolidUiInvoke(
          this.api.browseCapability,
          this.api.launchUrl(provider, { webId: this.runtime.documents.owner }),
          mode === 'save' ? { mode, suggestedName } : { mode },
          title
        );
      }
      finally {
        host.capabilityBroker = previous;
      }
      if (
        host.session !== session ||
        session.webId !== this.runtime.documents.owner
      ) {
        throw new Error(
          'notebook: Account changed; the selection was not applied.'
        );
      }
      return this.api.selectionUrl(result);
    }
  }
};

var componentSources0 = { "muzeSolidNotebookTitle": { url: new URL('../../authoring/title-muzeSolidNotebookTitle.entries-pmjA0gzT.js', import.meta.url).href } };

var componentSources1 = { "muzeSolidNotebook": { url: new URL('../../authoring/component-muzeSolidNotebook.entries-C9PhUqwk.js', import.meta.url).href } };

var componentSources2 = { "muzeSolidNotebookBlockTools": { url: new URL('../../authoring/block-tools-muzeSolidNotebookBlockTools.entries-jYZSqX9P.js', import.meta.url).href } };

var componentSources3 = { "muzeSolidNotebookRichTextTools": { url: new URL('../../authoring/rich-text-tools-muzeSolidNotebookRichTextTools.entries-BaNBW7wd.js', import.meta.url).href } };

var componentSources4 = { "muzeSolidNotebookInteractions": { url: new URL('../../authoring/interactions-muzeSolidNotebookInteractions.entries-CL2Kyd6X.js', import.meta.url).href } };

var componentSources5 = { "muzeSolidNotebookCollections": { url: new URL('../../authoring/collections-muzeSolidNotebookCollections.entries-DHLdPbLQ.js', import.meta.url).href } };

var sources = { "muzeSolidNotebookTitle": componentSources0["muzeSolidNotebookTitle"], "muzeSolidNotebook": componentSources1["muzeSolidNotebook"], "muzeSolidNotebookBlockTools": componentSources2["muzeSolidNotebookBlockTools"], "muzeSolidNotebookRichTextTools": componentSources3["muzeSolidNotebookRichTextTools"], "muzeSolidNotebookInteractions": componentSources4["muzeSolidNotebookInteractions"], "muzeSolidNotebookCollections": componentSources5["muzeSolidNotebookCollections"], "muzeSolidCollectionBrowser": componentSources3$1["muzeSolidCollectionBrowser"] };

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <p\n  class=\"solid-app-context solid-context\"\n  data-simply-field=\"muzeSolidUiContext\"\n  data-simply-transform=\"escape_html\"\n></p>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    Notebook\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

const host = shell({
  acceptLaunch: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main.querySelector('[data-notebook-app]'),
  components: {
    muzeSolidNotebook,
    muzeSolidNotebookTitle,
    muzeSolidNotebookBlockTools,
    muzeSolidNotebookRichTextTools,
    muzeSolidNotebookInteractions,
    muzeSolidNotebookCollections,
    muzeSolidCollectionBrowser
  },
  data: {
    muzeSolidNotebookTitleAttributes: {},
    muzeSolidNotebookLinkDraft: { value: '' },
    muzeSolidNotebookUrl: '',
    muzeSolidNotebookStatus: 'Opening local notebook…',
    muzeSolidNotebookStatusKind: 'busy',
    muzeSolidNotebookStatusDisplay: 'Opening local notebook…',
    muzeSolidNotebookAnnouncement: '',
    muzeSolidNotebookBlocks: [],
    muzeSolidNotebookDocuments: [],
    muzeSolidNotebookOverviewVisibility: { hidden: null },
    muzeSolidNotebookMode: { 'data-muze-solid-notebook-mode': 'overview' },
    muzeSolidNotebookEditorVisibility: { hidden: '' },
    muzeSolidCollectionEntries: [],
    muzeSolidCollectionManagementEntries: [],
    muzeSolidCollectionCategories: [],
    muzeSolidCollectionGroups: [],
    muzeSolidCollectionEntryGroups: [],
    muzeSolidNotebookCollectionVisibility: { hidden: '' },
    muzeSolidNotebookOperationVisibility: { hidden: '' },
    muzeSolidNotebookBusy: { disabled: null },
    muzeSolidNotebookLocked: { inert: null },
    muzeSolidNotebookBlockTools: [],
    muzeSolidNotebookBlockToolbar: {
      style: 'visibility:hidden;',
      inert: '',
      'aria-hidden': 'true'
    }
  },
  api: {
    DocumentSession,
    editCobalt: edit,
    NotebookController,
    NotebookDocuments,
    DocumentCollection,
    CollectionPreference,
    ResourceLifecycle,
    CollectionFileOperation,
    resolveResource,
    WorkspaceBroker,
    launchUrl,
    readLaunchContext,
    browseCapability,
    selectionUrl,
    defaultRegistry,
    createLinkAnnotationTag,
    readFragmentsFromClipboard,
    writeFragmentsToClipboard,
    validateFragment,
    COBALT_NOTEBOOK_CLIPBOARD_MIME
  },
  runtime: { host, busy: false }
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
  documents: {
    sourceUrl: documentSource,
    origin: 'apps/notebook/src/document.mjs',
    dependencies: ['@muze-labs/solid-workspace', '@muze-labs/solid-app-data']
  }
};
simply.installEvents(ui);
globalThis.muzeSolidNotebookApp = ui;
try {
  await ui.actions.muzeSolidNotebookInitialize();
}
catch (error) {
  ui.actions.muzeSolidNotebookReport(
    error.message + ' Local notebooks are retained.'
  );
}
//# sourceMappingURL=index.js.map
