import { t as shell, e as readProfile, u as solidDropdown, v as solidToolbar, w as solidDialog } from '../../shared/ui.js';
import { h as httpUrl, d as saveDocument, c as loadDocument, S as StateGraph, H as rdf, n as named, F as sameGraph, b as literal, a4 as readFragment, a5 as cobalt, G as validateFragment, I as writeFragment, Q as xsd, g as prepareDefinition, K as parentContainer, w as writeFragmentRoute, l as local, W as WorkspaceBroker, m as many, v as valueAt, D as createSolidMetroClient, y as exposeDefinition } from '../../shared/data.js';
import { p as purify_default } from '../html.js';

const oa = 'http://www.w3.org/ns/oa#';
const dct = 'http://purl.org/dc/terms/';
const doc$1 = 'https://vocab.muze.nl/documents#';
const member = 'http://www.w3.org/2000/01/rdf-schema#member';
const uuid = () => 'urn:uuid:' + crypto.randomUUID();

// Native group data. View projections never replace this graph.
class AnnotationGroup {
  constructor(turtle = '', base = uuid()) {
    this.graph = new StateGraph(turtle, base);
    const roots = this.graph.quads.filter(
      (quad) =>
        quad.predicate.id === rdf + 'type' &&
        quad.object.id === oa + 'AnnotationCollection'
    );
    if (turtle && roots.length !== 1) {
      throw new Error('documents/annotations: Expected one annotation group.');
    }
    this.root = roots[0]?.subject || named(base);
    if (this.root.termType !== 'NamedNode') {
      throw new Error(
        'documents/annotations: A group needs a stable named identity.'
      );
    }
    if (!turtle) {
      this.graph.add(
        this.root,
        rdf + 'type',
        named(oa + 'AnnotationCollection')
      );
      this.rename('My notes');
    }
    else {
      const source = this.graph.one(this.root, doc$1 + 'document', 'iri', true);
      for (const annotation of this.annotations()) {
        if (annotation.document !== source.id) {
          throw new Error(
            'documents/annotations: A group resource contains another PDF.'
          );
        }
      }
    }
  }
  get name() {
    return this.graph.one(this.root, dct + 'title', 'string', true).value;
  }
  get isSaved() {
    return Boolean(
      this.remote?.source &&
        !this.remote.missing &&
        sameGraph(this.write(), this.remote.source, this.remote.url)
    );
  }
  rename(name) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new Error('documents/annotations: Give the group a name.');
    }
    this.graph.set(this.root, dct + 'title', literal(name.trim()));
  }
  annotations() {
    return this.graph.values(this.root, member).map((subject) => {
      if (subject.termType !== 'NamedNode') {
        throw new Error(
          'documents/annotations: Anonymous annotation identities are unsupported and retained.'
        );
      }
      const graph = this.graph;
      const target = graph.one(subject, oa + 'hasTarget', 'node', true);
      const body = graph.one(subject, oa + 'hasBody', 'node');
      const page = Number(
        graph.one(target, doc$1 + 'page', 'integer', true).value
      );
      if (!Number.isSafeInteger(page) || page < 1) {
        throw new Error('documents/annotations: Invalid page marker.');
      }
      if (
        body &&
        graph.one(body, dct + 'format', 'string', true).value !== 'text/html'
      ) {
        throw new Error(
          'documents/annotations: Unsupported body format retained.'
        );
      }
      const selector = graph.one(target, oa + 'hasSelector', 'node');
      return {
        id: subject.id,
        authors: graph.values(subject, dct + 'creator').map((agent) => ({
          id: agent.id || '',
          label:
            agent.termType === 'Literal'
              ? agent.value
              : graph.values(agent, 'http://xmlns.com/foaf/0.1/nick')[0]
                  ?.value ||
                graph.values(agent, 'http://xmlns.com/foaf/0.1/givenName')[0]
                  ?.value ||
                graph.values(agent, 'http://xmlns.com/foaf/0.1/name')[0]
                  ?.value ||
                graph.values(agent, 'http://schema.org/name')[0]?.value ||
                agent.id ||
                'Unknown author'
        })),
        document: graph.one(target, oa + 'hasSource', 'iri', true).id,
        digest: graph.one(target, doc$1 + 'sha256', 'string', true).value,
        page,
        quote: selector
          ? graph.one(selector, oa + 'exact', 'string')?.value || ''
          : '',
        html: body ? graph.one(body, rdf + 'value', 'string', true).value : '',
        // Shown only as a date; a value that is not one is ignored, not an
        // error, and stays in the graph.
        created:
          graph
            .values(subject, dct + 'created')
            .find(
              (term) =>
                term.termType === 'Literal' &&
                !Number.isNaN(new Date(term.value).getTime())
            )?.value || '',
        paragraph: graph.one(target, doc$1 + 'paragraph', 'string')?.value || '',
        start: graph.one(target, doc$1 + 'pageTextStart', 'integer')?.value,
        end: graph.one(target, doc$1 + 'pageTextEnd', 'integer')?.value
      };
    });
  }
  add({
    document,
    digest,
    page,
    quote = '',
    paragraph = '',
    start,
    end,
    html = '',
    creator = ''
  }) {
    if (
      ![document, digest, quote, paragraph, creator].every(
        (value) => typeof value === 'string'
      )
    ) {
      throw new Error('documents/annotations: Anchor fields must be text.');
    }
    if (typeof html !== 'string') {
      throw new Error('documents/annotations: Expected an HTML body.');
    }
    if (!document || !digest || !Number.isSafeInteger(page) || page < 1) {
      throw new Error(
        'documents/annotations: A document revision and page are required.'
      );
    }
    const source = this.graph.one(this.root, doc$1 + 'document', 'iri');
    if (source && source.id !== document) {
      throw new Error(
        'documents/annotations: Each PDF needs its own group resource.'
      );
    }
    this.graph.set(this.root, doc$1 + 'document', named(document));
    const subject = named(uuid());
    const target = named(uuid());
    const graph = this.graph;
    graph.add(this.root, member, subject);
    graph.add(subject, rdf + 'type', named(oa + 'Annotation'));
    graph.set(subject, oa + 'hasTarget', target);
    graph.set(
      subject,
      oa + 'motivatedBy',
      named(oa + (html ? 'commenting' : 'highlighting'))
    );
    graph.set(
      subject,
      dct + 'created',
      literal(new Date().toISOString(), xsd + 'dateTime')
    );
    if (creator) {
      graph.set(subject, dct + 'creator', named(creator));
    }
    graph.add(target, rdf + 'type', named(oa + 'SpecificResource'));
    graph.set(target, oa + 'hasSource', named(document));
    graph.set(target, doc$1 + 'sha256', literal(digest));
    graph.set(target, doc$1 + 'page', literal(page, xsd + 'integer'));
    if (paragraph) {
      graph.set(target, doc$1 + 'paragraph', literal(paragraph));
    }
    if (quote) {
      const selector = named(uuid());
      graph.set(target, oa + 'hasSelector', selector);
      graph.add(selector, rdf + 'type', named(oa + 'TextQuoteSelector'));
      graph.set(selector, oa + 'exact', literal(quote));
      // PDF.js page text offsets are app hints, not global OA text positions.
      if (Number.isSafeInteger(start) && Number.isSafeInteger(end)) {
        graph.set(
          target,
          doc$1 + 'pageTextStart',
          literal(start, xsd + 'integer')
        );
        graph.set(target, doc$1 + 'pageTextEnd', literal(end, xsd + 'integer'));
      }
    }
    this.setBody(subject.id, html);
    return subject.id;
  }
  remove(id) {
    if (!this.graph.values(this.root, member).some((node) => node.id === id)) {
      return false;
    }
    const graph = this.graph.clone();
    const links = new Set([
      oa + 'hasBody',
      oa + 'hasTarget',
      oa + 'hasSelector',
      dct + 'hasFormat',
      cobalt + 'annotations',
      rdf + 'first',
      rdf + 'rest'
    ]);
    const owned = new Set([id]);
    const collect = (set) => {
      let changed = true;
      while (changed) {
        changed = false;
        for (const quad of graph.quads) {
          if (
            set.has(quad.subject.id) &&
            links.has(quad.predicate.id) &&
            quad.object.termType !== 'Literal' &&
            quad.object.id !== rdf + 'nil' &&
            !set.has(quad.object.id)
          ) {
            set.add(quad.object.id);
            changed = true;
          }
        }
      }
    };
    collect(owned);
    // A body/selector shared by another annotation must survive this deletion.
    const shared = new Set(
      graph.quads
        .filter(
          (quad) =>
            !owned.has(quad.subject.id) &&
            owned.has(quad.object.id) &&
            quad.object.id !== id
        )
        .map((quad) => quad.object.id)
    );
    collect(shared);
    graph.quads = graph.quads.filter(
      (quad) =>
        !(owned.has(quad.subject.id) && !shared.has(quad.subject.id)) &&
        !(
          quad.subject.id === this.root.id &&
          quad.predicate.id === member &&
          quad.object.id === id
        )
    );
    this.graph = graph;
  }
  copyEmptyNoteTo(id, destination) {
    const note = this.annotations().find((entry) => entry.id === id);
    if (!note || note.html || this.fragment(id)) {
      throw new Error(
        'documents/annotations: Only a new empty marker can change destination.'
      );
    }
    if (destination.annotations().some((entry) => entry.id === id)) {
      throw new Error(
        'documents/annotations: Destination already contains this note.'
      );
    }
    const document = destination.graph.one(
      destination.root,
      doc$1 + 'document',
      'iri'
    );
    if (document && document.id !== note.document) {
      throw new Error(
        'documents/annotations: Destination belongs to another PDF.'
      );
    }
    const subject = named(id);
    const target = this.graph.one(subject, oa + 'hasTarget', 'node', true);
    const body = this.graph.one(subject, oa + 'hasBody', 'node');
    const selector = this.graph.one(target, oa + 'hasSelector', 'node');
    const nodes = [subject, target, body, selector]
      .filter(Boolean)
      .map((node) => node.id);
    const graph = destination.graph.clone();
    for (const quad of this.graph.quads) {
      if (nodes.includes(quad.subject.id)) {
        graph.add(quad.subject, quad.predicate.id, quad.object);
      }
    }
    graph.add(destination.root, member, subject);
    graph.set(destination.root, doc$1 + 'document', named(note.document));
    destination.graph = graph;
  }
  detachEmptyNote(id) {
    const note = this.annotations().find((entry) => entry.id === id);
    if (!note || note.html || this.fragment(id)) {
      throw new Error(
        'documents/annotations: The original marker changed; it is retained.'
      );
    }
    const members = this.graph.values(this.root, member);
    this.graph.set(this.root, member, undefined);
    for (const item of members) {
      if (item.id !== id) {
        this.graph.add(this.root, member, item);
      }
    }
    // Retain every other statement, including unknown metadata.
  }
  fragment(id) {
    const body = this.graph.one(named(id), oa + 'hasBody', 'node');
    const source = body && this.cobaltBody(this.graph, body);
    return source ? readFragment(this.graph, source.id) : undefined;
  }
  cobaltBody(graph, body) {
    const candidates = graph
      .values(body, dct + 'hasFormat')
      .filter((node) =>
        graph
          .values(node, rdf + 'type')
          .some((type) => type.id === cobalt + 'Fragment')
      );
    if (candidates.length > 1) {
      throw new Error(
        'documents/annotations: Multiple native Cobalt bodies are retained.'
      );
    }
    if (candidates[0] && candidates[0].termType !== 'NamedNode') {
      throw new Error(
        'documents/annotations: Anonymous native bodies are retained.'
      );
    }
    return candidates[0];
  }
  setBody(id, html, fragment) {
    if (typeof html !== 'string') {
      throw new Error('documents/annotations: Expected an HTML body.');
    }
    const subject = named(id);
    if (fragment !== undefined) {
      validateFragment(fragment);
    }
    const graph = this.graph.clone();
    if (!graph.values(this.root, member).some((node) => node.id === id)) {
      throw new Error('documents/annotations: This note is not in the group.');
    }
    const existing = graph.one(subject, oa + 'hasBody', 'node');
    if (existing) {
      if (
        graph.one(existing, dct + 'format', 'string', true).value !==
        'text/html'
      ) {
        throw new Error('documents/annotations: Unsupported body retained.');
      }
      graph.one(existing, rdf + 'value', 'string', true);
    }
    const body = existing || named(uuid());
    const native = this.cobaltBody(graph, body);
    if (fragment !== undefined) {
      const source = native || named(uuid());
      writeFragment(graph, source.id, fragment);
      graph.add(body, dct + 'hasFormat', source);
    }
    else if (
      native &&
      graph.one(body, rdf + 'value', 'string')?.value !== html
    ) {
      // An HTML-only replacement editor cannot update a native Cobalt value.
      // Retain that graph, but detach its now-stale representation link.
      const formats = graph.values(body, dct + 'hasFormat');
      graph.set(body, dct + 'hasFormat', undefined);
      for (const format of formats) {
        if (format.id !== native.id) {
          graph.add(body, dct + 'hasFormat', format);
        }
      }
    }
    graph.set(subject, oa + 'hasBody', body);
    // Web Annotation motivations: words make a comment, none a highlight.
    // Other motivations (such as tagging) are someone else's and stay.
    const motivations = graph.values(subject, oa + 'motivatedBy');
    if (
      motivations.every((motivation) =>
        [oa + 'highlighting', oa + 'commenting'].includes(motivation.id)
      )
    ) {
      graph.set(
        subject,
        oa + 'motivatedBy',
        named(oa + (html ? 'commenting' : 'highlighting'))
      );
    }
    graph.add(body, rdf + 'type', named(oa + 'TextualBody'));
    graph.set(body, dct + 'format', literal('text/html'));
    graph.set(body, rdf + 'value', literal(html));
    graph.set(
      subject,
      dct + 'modified',
      literal(new Date().toISOString(), xsd + 'dateTime')
    );
    this.graph = graph;
  }
  write() {
    return this.graph.write();
  }
}

async function openGroup(session, address) {
  const url = httpUrl(address);
  const document = await session.perform(() =>
    loadDocument(session.client, url, { redirect: 'error' })
  );
  const group = new AnnotationGroup(document.source, url);
  annotationFolder(
    new URL('.', url).href,
    group.graph.one(group.root, doc$1 + 'document', 'iri', true).id
  );
  group.remote = { ...document, graph: group.graph };
  group.owner = session.webId;
  return group;
}

// The destination is explicitly selected independently of the source PDF.
// Never resolve a relative annotation path against a document on another Pod.
function annotationFolder(address, source) {
  const folder = new URL(httpUrl(address));
  if (!folder.pathname.endsWith('/') || folder.search || folder.hash) {
    throw new Error(
      'documents/annotations: Choose an annotations folder URL ending in /.'
    );
  }
  if (/^https?:/.test(source) && new URL('.', source).href === folder.href) {
    throw new Error(
      'documents/annotations: Choose a separate folder from the PDF.'
    );
  }
  return folder.href;
}

async function createGroupDestination(session, group, address) {
  if (group.remote) {
    throw new Error(
      'documents/annotations: This group already has a Pod resource.'
    );
  }
  const source = group.graph.one(group.root, doc$1 + 'document', 'iri', true).id;
  const folder = annotationFolder(address, source);
  const identity = new TextEncoder().encode(source + '\n' + group.root.id);
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', identity)
  );
  const filename =
    Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('') +
    '.ttl';
  group.remote = { url: new URL(filename, folder).href, missing: true };
  group.owner = session.webId;
  return group.remote.url;
}

async function saveGroup(session, group) {
  if (group.localConflict) {
    throw new Error(
      'documents/annotations: Export this recovered draft before resolving the conflict.'
    );
  }
  if (!group.remote || group.owner !== session.webId) {
    throw new Error(
      'documents/annotations: Open a group with this account first.'
    );
  }
  annotationFolder(
    new URL('.', httpUrl(group.remote.url)).href,
    group.graph.one(group.root, doc$1 + 'document', 'iri', true).id
  );
  const snapshot = { ...group.remote, graph: group.graph.clone() };
  const saved = await session.perform(() =>
    saveDocument(session.client, snapshot, { redirect: 'error' })
  );
  group.remote = saved;
  return saved;
}

var template = "<div style=\"display:contents\"><div\n  class=\"muze-documents-content\"\n  data-simply-field=\"muzeDocumentsView\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-documents-view\"\n>\n  <style\n    data-simply-field=\"muzeDocumentsHighlightStyles\"\n    data-simply-transform=\"escape_html\"\n  ></style>\n  <div\n    class=\"muze-documents-loading\"\n    hidden\n    data-simply-field=\"muzeDocumentsLoading\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div class=\"solid-progress\" aria-hidden=\"true\">\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n  </div>\n  <p\n    class=\"solid-status muze-documents-status\"\n    role=\"status\"\n    data-simply-field=\"muzeDocumentsStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <!-- Nothing open yet: Documents is usually opened from Files. -->\n  <div\n    class=\"solid-empty muze-documents-empty\"\n    hidden\n    data-simply-field=\"muzeDocumentsEmpty\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <p class=\"solid-empty-title\">no document open</p>\n    <p class=\"solid-empty-text\">\n      Open a PDF from Files, or open one by its address or from this device.\n    </p>\n    <div class=\"solid-actions\">\n      <button\n        type=\"button\"\n        class=\"solid-button solid-button-primary\"\n        data-simply-command=\"muzeDocumentsDialog\"\n        data-simply-value=\"open\"\n      >\n        Open a PDF…\n      </button>\n      <a class=\"solid-button\" href=\"../files/\">Go to Files</a>\n    </div>\n  </div>\n  <!-- A file that PDF.js cannot read: say so, and offer other ways. -->\n  <div\n    class=\"solid-empty muze-documents-unsupported\"\n    hidden\n    data-simply-field=\"muzeDocumentsUnsupported\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <p class=\"solid-empty-title\">Documents can't show this file</p>\n    <p\n      class=\"solid-empty-text\"\n      data-simply-field=\"muzeDocumentsUnsupportedText\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <div class=\"solid-actions\">\n      <a\n        class=\"solid-button solid-button-primary\"\n        data-simply-field=\"muzeDocumentsUnsupportedFiles\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"href hidden\"\n        >Show in Files</a\n      >\n      <button\n        type=\"button\"\n        class=\"solid-button\"\n        data-simply-command=\"muzeDocumentsDialog\"\n        data-simply-value=\"open\"\n        data-simply-field=\"muzeDocumentsSource\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        Open another PDF…\n      </button>\n    </div>\n  </div>\n  <div\n    class=\"muze-documents-reader\"\n    data-simply-field=\"muzeDocumentsReader\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden inert\"\n  >\n    <div class=\"solid-sides muze-documents-layout\">\n      <aside\n        class=\"solid-side solid-side-start muze-documents-contents\"\n        id=\"muze-documents-contents\"\n        aria-labelledby=\"muze-documents-contents-title\"\n        hidden\n        data-simply-field=\"muzeDocumentsContentsPanel\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <header class=\"solid-side-header\">\n          <h2 class=\"solid-side-title\" id=\"muze-documents-contents-title\">\n            contents\n          </h2>\n          <button\n            type=\"button\"\n            class=\"solid-side-close\"\n            data-simply-command=\"muzeDocumentsSide\"\n            data-simply-value=\"contents\"\n            aria-label=\"Close contents\"\n            title=\"Close contents\"\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#x\"></use>\n            </svg>\n          </button>\n        </header>\n        <div class=\"solid-side-content muze-documents-contents-content\">\n          <!-- Local tabs: Documents switches them with hidden (pivot.md). -->\n          <div\n            class=\"solid-pivot documents-pivot muze-documents-pivot\"\n            data-solid-pivot-ready\n          >\n            <nav\n              class=\"solid-pivot-headers muze-documents-tabs\"\n              aria-label=\"Contents\"\n            >\n              <button\n                type=\"button\"\n                class=\"solid-pivot-header\"\n                aria-controls=\"muze-documents-outline\"\n                data-simply-command=\"muzeDocumentsContentsTab\"\n                data-simply-value=\"outline\"\n                data-simply-field=\"muzeDocumentsOutlineTab\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"aria-pressed\"\n              >\n                outline</button\n              ><button\n                type=\"button\"\n                class=\"solid-pivot-header\"\n                aria-controls=\"muze-documents-thumbnails\"\n                data-simply-command=\"muzeDocumentsContentsTab\"\n                data-simply-value=\"pages\"\n                data-simply-field=\"muzeDocumentsThumbnailsTab\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"aria-pressed\"\n              >\n                pages</button\n              ><button\n                type=\"button\"\n                class=\"solid-pivot-header\"\n                aria-controls=\"muze-documents-bookmarks\"\n                data-simply-command=\"muzeDocumentsContentsTab\"\n                data-simply-value=\"bookmarks\"\n                data-simply-field=\"muzeDocumentsBookmarksTab\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"aria-pressed\"\n              >\n                bookmarks\n              </button>\n            </nav>\n            <section\n              class=\"solid-pivot-panel muze-documents-outline\"\n              id=\"muze-documents-outline\"\n              aria-label=\"Outline\"\n              data-simply-field=\"muzeDocumentsOutlinePanel\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <p\n                class=\"solid-caption\"\n                data-simply-field=\"muzeDocumentsOutlineEmpty\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"hidden\"\n              >\n                This PDF has no outline. Use pages to find your way.\n              </p>\n              <ul\n                class=\"solid-side-links muze-documents-outline-list\"\n                data-simply-list=\"muzeDocumentsOutline\"\n              >\n                <template\n                  ><li>\n                    <button\n                      type=\"button\"\n                      class=\"muze-documents-side-link\"\n                      data-simply-command=\"muzeDocumentsOutline\"\n                      data-simply-value=\":value.page\"\n                      data-simply-field=\"current\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"aria-current\"\n                    >\n                      <span\n                        data-simply-field=\"title\"\n                        data-simply-transform=\"escape_html\"\n                      ></span>\n                    </button></li\n                ></template>\n              </ul>\n            </section>\n            <section\n              class=\"solid-pivot-panel muze-documents-thumbnails\"\n              id=\"muze-documents-thumbnails\"\n              aria-label=\"Pages\"\n              hidden\n              data-simply-field=\"muzeDocumentsThumbnailsPanel\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <ol\n                class=\"solid-strip solid-card-portrait muze-documents-strip\"\n                aria-label=\"Pages\"\n                data-simply-list=\"muzeDocumentsThumbnails\"\n              >\n                <template\n                  ><li>\n                    <button\n                      type=\"button\"\n                      class=\"solid-thumb muze-documents-thumbnail\"\n                      data-simply-command=\"muzeDocumentsOutline\"\n                      data-simply-value=\":value.page\"\n                      data-simply-field=\"attributes\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"aria-label aria-current data-thumbnail-page data-hit style\"\n                    >\n                      <span\n                        class=\"solid-thumb-preview documents-thumb muze-documents-thumb\"\n                        aria-hidden=\"true\"\n                        ><canvas></canvas\n                      ></span>\n                    </button></li\n                ></template>\n              </ol>\n            </section>\n            <section\n              class=\"solid-pivot-panel muze-documents-bookmarks\"\n              id=\"muze-documents-bookmarks\"\n              aria-label=\"Bookmarks\"\n              hidden\n              data-simply-field=\"muzeDocumentsBookmarksPanel\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <ul\n                class=\"solid-side-links muze-documents-bookmark-list\"\n                data-simply-list=\"muzeDocumentsBookmarks\"\n              >\n                <template\n                  ><li class=\"muze-documents-bookmark-row\">\n                    <button\n                      type=\"button\"\n                      class=\"muze-documents-side-link muze-documents-bookmark-open\"\n                      data-simply-command=\"muzeDocumentsOpenBookmark\"\n                      data-simply-value=\":value.id\"\n                      data-simply-field=\"selection\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"aria-current title\"\n                    >\n                      <span\n                        class=\"muze-documents-bookmark-label\"\n                        data-simply-field=\"label\"\n                        data-simply-transform=\"escape_html\"\n                      ></span>\n                      <span\n                        class=\"solid-row-note\"\n                        data-simply-field=\"location\"\n                        data-simply-transform=\"escape_html\"\n                      ></span>\n                    </button>\n                    <button\n                      type=\"button\"\n                      class=\"solid-row-action muze-documents-bookmark-remove\"\n                      title=\"Remove bookmark\"\n                      aria-label=\"Remove bookmark\"\n                      data-simply-command=\"muzeDocumentsRemoveBookmark\"\n                      data-simply-value=\":value.id\"\n                    >\n                      <svg\n                        class=\"ds-icon ds-icon-feather solid-command-icon\"\n                        aria-hidden=\"true\"\n                      >\n                        <use href=\"../assets/feather-icons.svg#x\"></use>\n                      </svg></button></li\n                ></template>\n              </ul>\n              <p\n                class=\"solid-caption documents-panel-note\"\n                data-simply-field=\"muzeDocumentsBookmarksEmpty\"\n                data-simply-transform=\"escape_html\"\n              ></p>\n              <form\n                class=\"solid-fields muze-documents-bookmark-form\"\n                data-simply-command=\"muzeDocumentsBookmark\"\n              >\n                <div class=\"solid-field\">\n                  <label class=\"solid-label\" for=\"muze-documents-bookmark-name\"\n                    >Bookmark this page as</label\n                  >\n                  <input\n                    class=\"solid-control\"\n                    id=\"muze-documents-bookmark-name\"\n                    name=\"label\"\n                    placeholder=\"Optional\"\n                  />\n                </div>\n                <div class=\"solid-actions solid-actions-start\">\n                  <button class=\"solid-button\">Add bookmark</button>\n                </div>\n              </form>\n              <label class=\"solid-choice\">\n                <input\n                  class=\"solid-choice-input\"\n                  type=\"checkbox\"\n                  checked\n                  data-simply-command=\"muzeDocumentsBookmarkScope\"\n                />\n                <span>Show bookmarks in all documents</span>\n              </label>\n              <p class=\"solid-caption documents-panel-note\">\n                Bookmarks are kept on this device.\n              </p>\n            </section>\n          </div>\n        </div>\n      </aside>\n      <main class=\"solid-sides-main muze-documents-main\">\n        <div class=\"muze-documents-paper-frame\">\n          <div\n            class=\"muze-documents-paper-scroll\"\n            data-simply-field=\"muzeDocumentsPageLayout\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"data-reading-mode data-size data-zoomed\"\n            tabindex=\"0\"\n            role=\"region\"\n            aria-label=\"PDF pages\"\n          >\n            <!-- Where the document is and its name, above its first page.\n                 As in People, the context line scrolls away with the pages\n                 and the title stays. -->\n            <header class=\"solid-app-header muze-documents-head\">\n              <p\n                class=\"solid-context muze-documents-context\"\n                data-simply-field=\"muzeDocumentsContext\"\n                data-simply-transform=\"escape_html\"\n              ></p>\n              <h1\n                class=\"solid-title muze-documents-title\"\n                data-simply-field=\"muzeDocumentsTitle\"\n                data-simply-transform=\"escape_html\"\n              ></h1>\n            </header>\n            <div\n              class=\"muze-documents-pages\"\n              data-simply-list=\"muzeDocumentsPages\"\n            >\n              <template\n                ><div\n                  class=\"muze-documents-page-slot\"\n                  role=\"group\"\n                  data-simply-field=\"attributes\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"style data-pdf-page aria-label hidden\"\n                >\n                  <div class=\"muze-documents-paper\" data-pdf-surface></div>\n                  <div\n                    class=\"muze-documents-paragraph-controls\"\n                    data-simply-list=\"markers\"\n                  >\n                    <template\n                      ><button\n                        type=\"button\"\n                        class=\"muze-documents-paragraph-add\"\n                        data-simply-command=\"muzeDocumentsInlineParagraph\"\n                        data-simply-value=\":value.key\"\n                        data-simply-field=\"attributes\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"style aria-label data-active\"\n                      >\n                        +\n                      </button></template\n                    >\n                  </div>\n                </div></template\n              >\n            </div>\n          </div>\n          <button\n            type=\"button\"\n            class=\"solid-command muze-documents-turn muze-documents-turn-previous\"\n            aria-label=\"Turn back\"\n            title=\"Turn back\"\n            data-simply-command=\"muzeDocumentsPage\"\n            data-simply-value=\"-1\"\n            data-simply-field=\"muzeDocumentsPreviousTurn\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n            hidden\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#chevron-left\"></use>\n            </svg>\n          </button>\n          <button\n            type=\"button\"\n            class=\"solid-command muze-documents-turn muze-documents-turn-next\"\n            aria-label=\"Turn forward\"\n            title=\"Turn forward\"\n            data-simply-command=\"muzeDocumentsPage\"\n            data-simply-value=\"1\"\n            data-simply-field=\"muzeDocumentsNextTurn\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden style\"\n            hidden\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#chevron-right\"></use>\n            </svg>\n          </button>\n        </div>\n        <!-- Selected PDF text: highlight it, or comment on it. -->\n        <div\n          class=\"solid-floating-bar muze-documents-selection-bar\"\n          id=\"muze-documents-selection-bar\"\n          popover=\"manual\"\n          role=\"toolbar\"\n          aria-label=\"Note on the selection\"\n          data-simply-field=\"muzeDocumentsSelectionBar\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"style\"\n        >\n          <button\n            type=\"button\"\n            class=\"solid-command\"\n            data-simply-command=\"muzeDocumentsHighlightSelection\"\n          >\n            <svg\n              class=\"ds-icon ds-icon-feather solid-command-icon\"\n              aria-hidden=\"true\"\n            >\n              <use href=\"../assets/feather-icons.svg#edit-3\"></use></svg\n            >highlight\n          </button>\n          <button\n            type=\"button\"\n            class=\"solid-command\"\n            data-simply-command=\"muzeDocumentsSelectionNote\"\n          >\n            <svg\n              class=\"ds-icon ds-icon-feather solid-command-icon\"\n              aria-hidden=\"true\"\n            >\n              <use href=\"../assets/feather-icons.svg#message-square\"></use></svg\n            >comment\n          </button>\n        </div>\n      </main>\n      <aside\n        class=\"solid-side solid-side-end muze-documents-notes\"\n        id=\"muze-documents-annotations\"\n        aria-labelledby=\"muze-documents-notes-title\"\n        hidden\n        data-simply-field=\"muzeDocumentsNotesPanel\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <header class=\"solid-side-header\">\n          <h2 class=\"solid-side-title\" id=\"muze-documents-notes-title\">\n            notes\n          </h2>\n          <button\n            type=\"button\"\n            class=\"solid-side-close\"\n            data-simply-command=\"muzeDocumentsSide\"\n            data-simply-value=\"notes\"\n            aria-label=\"Close notes\"\n            title=\"Close notes\"\n          >\n            <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#x\"></use>\n            </svg>\n          </button>\n        </header>\n        <div class=\"solid-side-content documents-notes muze-documents-notes-content\">\n          <div\n            class=\"solid-empty muze-documents-notes-loading\"\n            role=\"status\"\n            hidden\n            data-simply-field=\"muzeDocumentsNotesLoading\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <div class=\"solid-progress\" aria-hidden=\"true\">\n              <span class=\"solid-progress-dot\"></span>\n              <span class=\"solid-progress-dot\"></span>\n              <span class=\"solid-progress-dot\"></span>\n              <span class=\"solid-progress-dot\"></span>\n              <span class=\"solid-progress-dot\"></span>\n            </div>\n            <p class=\"solid-empty-text\">\n              Loading notes. You can read on meanwhile.\n            </p>\n          </div>\n          <fieldset class=\"solid-choices documents-layers muze-documents-layers\">\n            <legend class=\"solid-legend\">Show notes from</legend>\n            <div style=\"display: contents\" data-simply-list=\"muzeDocumentsLayers\">\n              <template\n                ><label class=\"solid-choice\"\n                  ><input\n                    class=\"solid-choice-input\"\n                    type=\"checkbox\"\n                    data-simply-command=\"muzeDocumentsShowLayer\"\n                    data-simply-value=\":value.id\"\n                    data-simply-field=\"toggle\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"checked disabled\"\n                  />\n                  <span\n                    data-simply-field=\"colour\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"class\"\n                    ><span\n                      data-simply-field=\"name\"\n                      data-simply-transform=\"escape_html\"\n                    ></span></span\n                  ><span\n                    class=\"solid-row-note\"\n                    data-simply-field=\"note\"\n                    data-simply-transform=\"escape_html\"\n                  ></span></label\n              ></template>\n            </div>\n          </fieldset>\n          <div\n            style=\"display: contents\"\n            data-simply-list=\"muzeDocumentsLayerProblems\"\n          >\n            <template\n              ><div class=\"solid-alert solid-alert-warning\" role=\"status\">\n                <svg\n                  class=\"ds-icon ds-icon-feather solid-alert-icon\"\n                  aria-hidden=\"true\"\n                >\n                  <use href=\"../assets/feather-icons.svg#cloud-off\"></use>\n                </svg>\n                <div class=\"solid-alert-body\">\n                  <p\n                    class=\"solid-alert-title\"\n                    data-simply-field=\"title\"\n                    data-simply-transform=\"escape_html\"\n                  ></p>\n                  <p\n                    class=\"solid-alert-text\"\n                    data-simply-field=\"text\"\n                    data-simply-transform=\"escape_html\"\n                  ></p>\n                </div></div\n            ></template>\n          </div>\n          <div class=\"solid-actions solid-actions-start muze-documents-layer-actions\">\n            <button\n              type=\"button\"\n              class=\"solid-button\"\n              data-simply-command=\"muzeDocumentsDialog\"\n              data-simply-value=\"groups\"\n            >\n              Layers…\n            </button>\n          </div>\n          <form\n            class=\"documents-composer solid-fields muze-documents-composer\"\n            hidden\n            data-note-composer\n            data-simply-command=\"muzeDocumentsSaveNote\"\n            data-simply-field=\"muzeDocumentsComposer\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <p\n              class=\"solid-label\"\n              id=\"muze-documents-composer-title\"\n              data-simply-field=\"muzeDocumentsComposerTitle\"\n              data-simply-transform=\"escape_html\"\n            ></p>\n            <blockquote\n              class=\"documents-quote\"\n              data-simply-field=\"muzeDocumentsComposerQuote\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <span\n                data-simply-field=\"muzeDocumentsComposerQuoteText\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </blockquote>\n            <div\n              class=\"solid-field\"\n              data-simply-field=\"muzeDocumentsDestinationField\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <label class=\"solid-label\" for=\"muze-documents-write-to\"\n                >Write to</label\n              >\n              <select\n                class=\"solid-control\"\n                id=\"muze-documents-write-to\"\n                data-note-destination\n                aria-describedby=\"muze-documents-write-to-hint\"\n                data-simply-list=\"muzeDocumentsDestinations\"\n              >\n                <template\n                  ><option\n                    data-simply-field=\"attributes\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"value selected label\"\n                  ></option\n                ></template>\n              </select>\n            </div>\n            <p\n              class=\"solid-hint\"\n              id=\"muze-documents-write-to-hint\"\n              data-simply-field=\"muzeDocumentsComposerHint\"\n              data-simply-transform=\"escape_html\"\n            ></p>\n            <div class=\"solid-field\">\n              <span class=\"solid-label\" id=\"muze-documents-editor-label\"\n                >Note</span\n              >\n              <div\n                class=\"muze-documents-editor\"\n                data-note-editor\n                aria-labelledby=\"muze-documents-editor-label\"\n              ></div>\n              <p\n                class=\"solid-hint\"\n                role=\"status\"\n                data-simply-field=\"muzeDocumentsEditorStatus\"\n                data-simply-transform=\"escape_html\"\n              ></p>\n            </div>\n            <div class=\"solid-actions solid-actions-start\">\n              <button\n                class=\"solid-button solid-button-primary\"\n                title=\"Save (Ctrl+Enter / Cmd+Enter)\"\n                aria-keyshortcuts=\"Control+Enter Meta+Enter\"\n                data-simply-field=\"muzeDocumentsComposerSubmit\"\n                data-simply-transform=\"escape_html\"\n              >\n                Save\n              </button>\n              <button\n                type=\"button\"\n                class=\"solid-button\"\n                data-simply-command=\"muzeDocumentsCloseNote\"\n              >\n                Cancel\n              </button>\n            </div>\n            <div\n              class=\"solid-command-bar solid-toolbar-floating muze-documents-formatting\"\n              data-note-formatting\n              hidden\n              data-simply-field=\"muzeDocumentsFormatting\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden style\"\n              role=\"group\"\n              aria-label=\"Note formatting\"\n            >\n              <button\n                type=\"button\"\n                class=\"solid-command\"\n                data-simply-command=\"muzeDocumentsFormat\"\n                data-simply-value=\"strong\"\n                data-simply-field=\"muzeDocumentsBold\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"aria-pressed\"\n                aria-label=\"Bold\"\n                title=\"Bold\"\n              >\n                <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                  <use href=\"../assets/feather-icons.svg#bold\"></use>\n                </svg>\n              </button>\n              <button\n                type=\"button\"\n                class=\"solid-command\"\n                data-simply-command=\"muzeDocumentsFormat\"\n                data-simply-value=\"em\"\n                data-simply-field=\"muzeDocumentsItalic\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"aria-pressed\"\n                aria-label=\"Italic\"\n                title=\"Italic\"\n              >\n                <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                  <use href=\"../assets/feather-icons.svg#italic\"></use>\n                </svg>\n              </button>\n              <button\n                type=\"button\"\n                class=\"solid-command\"\n                data-simply-command=\"muzeDocumentsLink\"\n                aria-label=\"Link\"\n                title=\"Link\"\n              >\n                <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                  <use href=\"../assets/feather-icons.svg#link\"></use>\n                </svg>\n              </button>\n            </div>\n          </form>\n          <div class=\"muze-documents-note-filters\">\n            <label class=\"solid-search\">\n              <svg\n                class=\"ds-icon ds-icon-feather solid-search-icon\"\n                aria-hidden=\"true\"\n              >\n                <use href=\"../assets/feather-icons.svg#search\"></use>\n              </svg>\n              <input\n                type=\"search\"\n                class=\"solid-control solid-search-input\"\n                aria-label=\"Search notes\"\n                placeholder=\"search notes\"\n                data-simply-field=\"muzeDocumentsAnnotationSearch\"\n                data-simply-command=\"muzeDocumentsSearchAnnotations\"\n                data-simply-immediate=\"true\"\n              />\n            </label>\n            <label class=\"solid-choice\">\n              <input\n                class=\"solid-choice-input\"\n                type=\"checkbox\"\n                data-simply-command=\"muzeDocumentsAnnotationScope\"\n                data-simply-field=\"muzeDocumentsAnnotationScope\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"checked\"\n              />\n              <span>Only notes on pages in view</span>\n            </label>\n          </div>\n          <p\n            class=\"solid-caption\"\n            data-simply-field=\"muzeDocumentsNotesEmpty\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n          <ol\n            class=\"documents-notes-list muze-documents-note-list\"\n            data-simply-list=\"muzeDocumentsNotes\"\n          >\n            <template\n              ><li>\n                <article\n                  class=\"documents-note muze-documents-note-card\"\n                  tabindex=\"-1\"\n                  data-simply-field=\"appearance\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"data-external style data-active data-note-key aria-label\"\n                >\n                  <header class=\"documents-note-head\">\n                    <button\n                      type=\"button\"\n                      class=\"documents-note-anchor muze-documents-note-location\"\n                      data-simply-command=\"muzeDocumentsGoNote\"\n                      data-simply-value=\":value.key\"\n                      data-simply-field=\"location\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"title\"\n                    >\n                      <span\n                        data-simply-field=\"locationLabel\"\n                        data-simply-transform=\"escape_html\"\n                      ></span>\n                    </button>\n                    <div class=\"solid-menu-scope\">\n                      <button\n                        type=\"button\"\n                        class=\"solid-row-action solid-menu-trigger muze-documents-note-more\"\n                        aria-label=\"More for this note\"\n                        title=\"More for this note\"\n                        data-simply-field=\"menuTrigger\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"popovertarget\"\n                      >\n                        <svg\n                          class=\"ds-icon ds-icon-feather solid-command-icon\"\n                          aria-hidden=\"true\"\n                        >\n                          <use\n                            href=\"../assets/feather-icons.svg#more-vertical\"\n                          ></use>\n                        </svg>\n                      </button>\n                      <div\n                        class=\"solid-menu\"\n                        popover\n                        data-simply-field=\"menu\"\n                        data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"id\"\n                      >\n                        <ul role=\"list\">\n                          <li\n                            data-simply-field=\"edit\"\n                            data-simply-transform=\"attributes\"\n                            data-simply-attributes=\"hidden\"\n                          >\n                            <button\n                              type=\"button\"\n                              class=\"solid-menu-item muze-documents-note-edit\"\n                              data-simply-command=\"muzeDocumentsEditNote\"\n                              data-simply-value=\":value.key\"\n                            >\n                              edit\n                            </button>\n                          </li>\n                          <li\n                            data-simply-field=\"copy\"\n                            data-simply-transform=\"attributes\"\n                            data-simply-attributes=\"hidden\"\n                          >\n                            <button\n                              type=\"button\"\n                              class=\"solid-menu-item\"\n                              data-simply-command=\"muzeDocumentsCopyNoteAsk\"\n                              data-simply-value=\":value.key\"\n                            >\n                              copy to another layer…\n                            </button>\n                          </li>\n                          <li\n                            data-simply-field=\"edit\"\n                            data-simply-transform=\"attributes\"\n                            data-simply-attributes=\"hidden\"\n                          >\n                            <button\n                              type=\"button\"\n                              class=\"solid-menu-item\"\n                              data-simply-command=\"muzeDocumentsDeleteNote\"\n                              data-simply-value=\":value.key\"\n                            >\n                              delete\n                            </button>\n                          </li>\n                          <li>\n                            <button\n                              type=\"button\"\n                              class=\"solid-menu-item\"\n                              data-simply-command=\"muzeDocumentsGoNote\"\n                              data-simply-value=\":value.key\"\n                            >\n                              go to the page\n                            </button>\n                          </li>\n                        </ul>\n                      </div>\n                    </div>\n                  </header>\n                  <blockquote\n                    class=\"documents-quote\"\n                    data-simply-field=\"quoteBlock\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"hidden\"\n                  >\n                    <span\n                      data-simply-field=\"quote\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                  </blockquote>\n                  <div\n                    class=\"documents-note-body muze-documents-note-body\"\n                    data-simply-field=\"html\"\n                    data-simply-transform=\"muzeDocumentsHtml\"\n                  ></div>\n                  <p class=\"documents-note-meta\">\n                    <span\n                      data-simply-field=\"colour\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"class\"\n                      ><span\n                        data-simply-field=\"source\"\n                        data-simply-transform=\"escape_html\"\n                      ></span\n                    ></span>\n                    ·\n                    <span\n                      class=\"muze-documents-note-author\"\n                      data-simply-field=\"authorDetails\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"title\"\n                      ><span\n                        data-simply-field=\"author\"\n                        data-simply-transform=\"escape_html\"\n                      ></span\n                    ></span>\n                    <span\n                      data-simply-field=\"dateLabel\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                    <span\n                      class=\"solid-sync\"\n                      data-simply-field=\"sync\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"class hidden\"\n                      ><span\n                        class=\"solid-sync-text\"\n                        data-simply-field=\"syncText\"\n                        data-simply-transform=\"escape_html\"\n                      ></span\n                    ></span>\n                  </p>\n                </article></li\n            ></template>\n          </ol>\n        </div>\n      </aside>\n    </div>\n    <div\n      class=\"solid-search-bar documents-find muze-documents-find\"\n      id=\"muze-documents-find\"\n      hidden\n      data-simply-field=\"muzeDocumentsFindBar\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <label class=\"solid-search\">\n        <svg\n          class=\"ds-icon ds-icon-feather solid-search-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#search\"></use>\n        </svg>\n        <input\n          class=\"solid-control solid-search-input\"\n          type=\"search\"\n          autocomplete=\"off\"\n          aria-label=\"Find in this document\"\n          data-find-input\n          data-simply-command=\"muzeDocumentsFind\"\n          data-simply-immediate=\"true\"\n        />\n      </label>\n      <p\n        class=\"solid-status\"\n        role=\"status\"\n        data-simply-field=\"muzeDocumentsFindStatus\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <button\n        type=\"button\"\n        class=\"solid-row-action\"\n        aria-label=\"Previous match\"\n        title=\"Previous match\"\n        data-simply-command=\"muzeDocumentsFindStep\"\n        data-simply-value=\"-1\"\n        data-simply-field=\"muzeDocumentsFindStepping\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#chevron-up\"></use>\n        </svg>\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-row-action\"\n        aria-label=\"Next match\"\n        title=\"Next match\"\n        data-simply-command=\"muzeDocumentsFindStep\"\n        data-simply-value=\"1\"\n        data-simply-field=\"muzeDocumentsFindStepping\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#chevron-down\"></use>\n        </svg>\n      </button>\n    </div>\n    <nav\n      class=\"solid-command-bar solid-app-bar muze-documents-tools\"\n      aria-label=\"Document\"\n    >\n      <!-- Where you are, with the previous and next page or pair beside it. -->\n      <div class=\"muze-documents-pager\">\n        <button\n          type=\"button\"\n          class=\"solid-command muze-documents-pager-step\"\n          aria-label=\"Previous page\"\n          title=\"Previous page (Page Up)\"\n          data-simply-command=\"muzeDocumentsPage\"\n          data-simply-value=\"-1\"\n          data-simply-field=\"muzeDocumentsPreviousPage\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-command-icon\"\n            aria-hidden=\"true\"\n          >\n            <use href=\"../assets/feather-icons.svg#chevron-left\"></use>\n          </svg>\n        </button>\n        <p class=\"documents-page-status muze-documents-location\">\n          <span\n            class=\"muze-documents-location-full\"\n            aria-live=\"polite\"\n            data-simply-field=\"muzeDocumentsLocation\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n          <!-- A phone has room for the numbers only. -->\n          <span\n            class=\"muze-documents-location-short\"\n            aria-hidden=\"true\"\n            data-simply-field=\"muzeDocumentsLocationShort\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n        </p>\n        <button\n          type=\"button\"\n          class=\"solid-command muze-documents-pager-step\"\n          aria-label=\"Next page\"\n          title=\"Next page (Page Down)\"\n          data-simply-command=\"muzeDocumentsPage\"\n          data-simply-value=\"1\"\n          data-simply-field=\"muzeDocumentsNextPage\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-command-icon\"\n            aria-hidden=\"true\"\n          >\n            <use href=\"../assets/feather-icons.svg#chevron-right\"></use>\n          </svg>\n        </button>\n      </div>\n      <button\n        type=\"button\"\n        class=\"solid-command muze-documents-reader-command\"\n        aria-controls=\"muze-documents-contents\"\n        data-solid-side-toggle\n        data-simply-command=\"muzeDocumentsSide\"\n        data-simply-value=\"contents\"\n        data-simply-field=\"muzeDocumentsContentsToggle\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-expanded\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#list\"></use></svg\n        >contents</button\n      ><button\n        type=\"button\"\n        class=\"solid-command\"\n        aria-controls=\"muze-documents-find\"\n        data-simply-command=\"muzeDocumentsFindToggle\"\n        data-simply-field=\"muzeDocumentsFindToggle\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-expanded\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#search\"></use></svg\n        >find</button\n      ><button\n        type=\"button\"\n        class=\"solid-command muze-documents-reader-command\"\n        aria-controls=\"muze-documents-annotations\"\n        data-solid-side-toggle\n        data-simply-command=\"muzeDocumentsSide\"\n        data-simply-value=\"notes\"\n        data-simply-field=\"muzeDocumentsNotesToggle\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-expanded\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-command-icon\"\n          aria-hidden=\"true\"\n        >\n          <use href=\"../assets/feather-icons.svg#message-square\"></use></svg\n        >notes\n      </button>\n      <div\n        class=\"solid-menu-scope solid-dropdown muze-documents-reader-command muze-documents-view-scope\"\n        data-simply-shortcuts=\"solidDropdown\"\n      >\n        <button\n          type=\"button\"\n          id=\"muze-documents-reading-mode\"\n          class=\"solid-command solid-menu-trigger\"\n          popovertarget=\"muze-documents-reading-menu\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-command-icon\"\n            aria-hidden=\"true\"\n          >\n            <use href=\"../assets/feather-icons.svg#book-open\"></use></svg\n          >view\n        </button>\n        <div\n          id=\"muze-documents-reading-menu\"\n          popover=\"auto\"\n          class=\"solid-menu muze-documents-reading-menu\"\n        >\n          <p class=\"solid-menu-heading\" id=\"muze-documents-pages-heading\">\n            pages\n          </p>\n          <ul\n            role=\"list\"\n            aria-labelledby=\"muze-documents-pages-heading\"\n            data-simply-list=\"muzeDocumentsReadingModes\"\n          >\n            <template\n              ><li>\n                <button\n                  type=\"button\"\n                  class=\"solid-menu-item ds-dropdown-link\"\n                  data-simply-command=\"muzeDocumentsReadingMode\"\n                  data-simply-value=\":value.id\"\n                  data-simply-field=\"selection\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"aria-current\"\n                >\n                  <span\n                    data-simply-field=\"label\"\n                    data-simply-transform=\"escape_html\"\n                  ></span>\n                </button></li\n            ></template>\n          </ul>\n          <p class=\"solid-menu-heading\" id=\"muze-documents-size-heading\">\n            size\n          </p>\n          <ul\n            role=\"list\"\n            aria-labelledby=\"muze-documents-size-heading\"\n            data-simply-list=\"muzeDocumentsSizes\"\n          >\n            <template\n              ><li>\n                <button\n                  type=\"button\"\n                  class=\"solid-menu-item ds-dropdown-link\"\n                  data-simply-command=\"muzeDocumentsSize\"\n                  data-simply-value=\":value.id\"\n                  data-simply-field=\"selection\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"aria-current\"\n                >\n                  <span\n                    data-simply-field=\"label\"\n                    data-simply-transform=\"escape_html\"\n                  ></span>\n                </button></li\n            ></template>\n          </ul>\n          <ul role=\"list\" aria-labelledby=\"muze-documents-size-heading\">\n            <li>\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsZoom\"\n                data-simply-value=\"0.25\"\n              >\n                zoom in\n              </button>\n            </li>\n            <li>\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsZoom\"\n                data-simply-value=\"-0.25\"\n              >\n                zoom out\n              </button>\n            </li>\n          </ul>\n        </div>\n      </div>\n      <div\n        class=\"solid-menu-scope solid-dropdown muze-documents-reader-command muze-documents-more-scope\"\n        data-simply-shortcuts=\"solidDropdown\"\n      >\n        <button\n          type=\"button\"\n          id=\"muze-documents-more\"\n          class=\"solid-command solid-menu-trigger\"\n          popovertarget=\"muze-documents-more-menu\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-command-icon\"\n            aria-hidden=\"true\"\n          >\n            <use href=\"../assets/feather-icons.svg#more-horizontal\"></use></svg\n          >more\n        </button>\n        <div\n          id=\"muze-documents-more-menu\"\n          popover=\"auto\"\n          class=\"solid-menu muze-documents-more-menu\"\n        >\n          <ul role=\"list\">\n            <li>\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsBookmarkPage\"\n              >\n                bookmark this page\n              </button>\n            </li>\n            <li>\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsPageNote\"\n              >\n                note on this page\n              </button>\n            </li>\n            <li>\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsRotate\"\n              >\n                rotate\n              </button>\n            </li>\n            <li>\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsDialog\"\n                data-simply-value=\"groups\"\n              >\n                layers…\n              </button>\n            </li>\n            <li\n              data-simply-field=\"muzeDocumentsShowInFiles\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <a\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-field=\"muzeDocumentsFilesLink\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"href\"\n                >show in files</a\n              >\n            </li>\n            <li>\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsDownload\"\n              >\n                download the original\n              </button>\n            </li>\n            <li\n              data-simply-field=\"muzeDocumentsSource\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <button\n                type=\"button\"\n                class=\"solid-menu-item ds-dropdown-link\"\n                data-simply-command=\"muzeDocumentsDialog\"\n                data-simply-value=\"open\"\n              >\n                open a PDF…\n              </button>\n            </li>\n          </ul>\n        </div>\n      </div>\n    </nav>\n  </div>\n  <dialog\n    class=\"solid-form-dialog\"\n    data-simply-behavior=\"solidDialog\"\n    data-document-dialog=\"open\"\n    aria-labelledby=\"muze-documents-open-title\"\n  >\n    <header class=\"solid-panel-header\">\n      <h2 class=\"solid-panel-title\" id=\"muze-documents-open-title\">\n        open a PDF\n      </h2>\n      <button\n        type=\"button\"\n        class=\"solid-close\"\n        data-simply-command=\"solidCloseDialog\"\n        aria-label=\"Close\"\n        title=\"Close\"\n      >\n        <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </header>\n    <div class=\"solid-panel-content\">\n      <p class=\"solid-hint\">\n        Notes stay on this device until you put a layer in your pod. Reopening\n        a PDF from an address needs a connection.\n      </p>\n      <form\n        class=\"solid-fields\"\n        data-simply-command=\"muzeDocumentsOpen\"\n      >\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-open-url\"\n            >Address of the PDF</label\n          >\n          <input\n            id=\"muze-documents-open-url\"\n            type=\"url\"\n            name=\"url\"\n            required\n            class=\"solid-control\"\n          />\n        </div>\n        <div class=\"solid-actions solid-actions-start\">\n          <button class=\"solid-button solid-button-primary\">Open</button>\n          <button\n            class=\"solid-button\"\n            type=\"button\"\n            data-simply-command=\"muzeDocumentsCancel\"\n          >\n            Stop loading\n          </button>\n        </div>\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-open-file\"\n            >Or a PDF on this device</label\n          >\n          <input\n            id=\"muze-documents-open-file\"\n            class=\"solid-control\"\n            type=\"file\"\n            accept=\"application/pdf\"\n            data-document-file\n          />\n        </div>\n      </form>\n    </div>\n  </dialog>\n\n  <dialog\n    class=\"solid-form-dialog\"\n    data-simply-behavior=\"solidDialog\"\n    data-document-dialog=\"groups\"\n    aria-labelledby=\"muze-documents-layers-title\"\n  >\n    <header class=\"solid-panel-header\">\n      <h2 class=\"solid-panel-title\" id=\"muze-documents-layers-title\">layers</h2>\n      <button\n        type=\"button\"\n        class=\"solid-close\"\n        data-simply-command=\"solidCloseDialog\"\n        aria-label=\"Close\"\n        title=\"Close\"\n      >\n        <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </header>\n    <div class=\"solid-panel-content solid-fields\">\n      <p class=\"solid-hint\">\n        A layer is a set of notes with its own colour. Each layer is one file:\n        on this device, or in a pod where its sharing decides who reads it.\n      </p>\n      <div class=\"solid-field\">\n        <label class=\"solid-label\" for=\"muze-documents-writing-layer\"\n          >New notes go to</label\n        >\n        <select\n          id=\"muze-documents-writing-layer\"\n          class=\"solid-control\"\n          data-document-group\n          data-simply-list=\"muzeDocumentsGroups\"\n        >\n          <template\n            ><option\n              data-simply-field=\"attributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"value selected label\"\n            ></option\n          ></template>\n        </select>\n        <p\n          class=\"solid-hint\"\n          role=\"status\"\n          data-simply-field=\"muzeDocumentsGroupStatus\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n      </div>\n      <div class=\"solid-actions solid-actions-start\">\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeDocumentsSave\"\n        >\n          Save layer to pod\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeDocumentsExport\"\n        >\n          Export as Turtle\n        </button>\n      </div>\n      <form\n        class=\"solid-fields\"\n        data-simply-command=\"muzeDocumentsNewGroup\"\n      >\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-new-layer\"\n            >New layer</label\n          >\n          <input\n            id=\"muze-documents-new-layer\"\n            class=\"solid-control\"\n            name=\"name\"\n            required\n            placeholder=\"Its name\"\n          />\n        </div>\n        <div class=\"solid-actions solid-actions-start\">\n          <button class=\"solid-button\">Make layer</button>\n        </div>\n      </form>\n      <form\n        class=\"solid-fields\"\n        data-simply-command=\"muzeDocumentsPublish\"\n      >\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-layer-folder\"\n            >Put the layer in a pod folder</label\n          >\n          <input\n            id=\"muze-documents-layer-folder\"\n            class=\"solid-control\"\n            type=\"url\"\n            name=\"folder\"\n            required\n            placeholder=\"https://my-pod.example/annotations/\"\n            aria-describedby=\"muze-documents-layer-folder-hint\"\n          />\n          <p class=\"solid-hint\" id=\"muze-documents-layer-folder-hint\">\n            The folder's sharing decides who reads the layer. Choose a private\n            folder for notes of your own.\n          </p>\n        </div>\n        <div class=\"solid-actions solid-actions-start\">\n          <button class=\"solid-button\">Put in folder</button>\n        </div>\n      </form>\n      <form\n        class=\"solid-fields\"\n        data-simply-command=\"muzeDocumentsOpenGroup\"\n      >\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-layer-url\"\n            >Add a layer by its address</label\n          >\n          <input\n            id=\"muze-documents-layer-url\"\n            class=\"solid-control\"\n            type=\"url\"\n            name=\"url\"\n            required\n          />\n        </div>\n        <div class=\"solid-actions solid-actions-start\">\n          <button class=\"solid-button\">Add layer</button>\n        </div>\n      </form>\n      <div class=\"solid-field\">\n        <label class=\"solid-label\" for=\"muze-documents-layer-file\"\n          >Or a layer file on this device</label\n        >\n        <input\n          id=\"muze-documents-layer-file\"\n          class=\"solid-control\"\n          type=\"file\"\n          accept=\".ttl,text/turtle\"\n          data-group-file\n        />\n      </div>\n      <ul\n        role=\"list\"\n        class=\"solid-list muze-documents-external-list\"\n        data-simply-list=\"muzeDocumentsExternalSources\"\n      >\n        <template\n          ><li class=\"muze-documents-external-row\">\n            <span\n              data-simply-field=\"name\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <button\n              type=\"button\"\n              class=\"solid-button\"\n              data-simply-command=\"muzeDocumentsEnableWriting\"\n              data-simply-value=\":value.id\"\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></button></li\n        ></template>\n      </ul>\n    </div>\n  </dialog>\n  <dialog\n    class=\"solid-form-dialog\"\n    data-document-dialog=\"destination\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"muze-documents-destination-title\"\n  >\n    <form data-simply-command=\"muzeDocumentsChooseDestination\">\n      <header class=\"solid-panel-header\">\n        <h2 class=\"solid-panel-title\" id=\"muze-documents-destination-title\">\n          new note\n        </h2>\n        <button\n          type=\"button\"\n          class=\"solid-close\"\n          data-simply-command=\"solidCloseDialog\"\n          aria-label=\"Close\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-close-icon\"\n            aria-hidden=\"true\"\n          >\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </header>\n      <div class=\"solid-panel-content\">\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-destination\"\n            >Write to</label\n          >\n          <select\n            id=\"muze-documents-destination\"\n            name=\"destination\"\n            class=\"solid-control\"\n            data-simply-list=\"muzeDocumentsDestinations\"\n          >\n            <template\n              ><option\n                data-simply-field=\"attributes\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"value selected label\"\n              ></option\n            ></template>\n          </select>\n        </div>\n      </div>\n      <footer class=\"solid-panel-footer solid-actions\">\n        <button class=\"solid-button solid-button-primary\">\n          Continue to editor\n        </button>\n      </footer>\n    </form>\n  </dialog>\n  <dialog\n    class=\"solid-form-dialog\"\n    data-document-dialog=\"copy\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"muze-documents-copy-title\"\n  >\n    <form data-simply-command=\"muzeDocumentsCopyNote\">\n      <header class=\"solid-panel-header\">\n        <h2 class=\"solid-panel-title\" id=\"muze-documents-copy-title\">\n          copy note\n        </h2>\n        <button\n          type=\"button\"\n          class=\"solid-close\"\n          data-simply-command=\"solidCloseDialog\"\n          aria-label=\"Close\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-close-icon\"\n            aria-hidden=\"true\"\n          >\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </header>\n      <div class=\"solid-panel-content solid-fields\">\n        <div class=\"documents-copy-preview\">\n          <blockquote\n            class=\"documents-quote\"\n            data-simply-field=\"muzeDocumentsCopyQuote\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <span\n              data-simply-field=\"muzeDocumentsCopyQuoteText\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </blockquote>\n          <div\n            class=\"documents-note-body\"\n            data-simply-field=\"muzeDocumentsCopyBody\"\n            data-simply-transform=\"muzeDocumentsHtml\"\n          ></div>\n        </div>\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-copy-to\"\n            >Copy to</label\n          >\n          <select\n            id=\"muze-documents-copy-to\"\n            name=\"destination\"\n            class=\"solid-control\"\n            data-simply-list=\"muzeDocumentsCopyDestinations\"\n          >\n            <template\n              ><option\n                data-simply-field=\"attributes\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"value selected label\"\n              ></option\n            ></template>\n          </select>\n          <p class=\"solid-hint\">\n            The copy is a new note in that layer. This note stays as it is.\n          </p>\n        </div>\n      </div>\n      <footer class=\"solid-panel-footer solid-actions\">\n        <button class=\"solid-button solid-button-primary\">Copy</button>\n      </footer>\n    </form>\n  </dialog>\n  <dialog\n    class=\"solid-form-dialog\"\n    data-document-dialog=\"annotation-link\"\n    data-simply-behavior=\"solidDialog\"\n    aria-labelledby=\"muze-documents-link-title\"\n  >\n    <form data-simply-command=\"muzeDocumentsApplyLink\">\n      <header class=\"solid-panel-header\">\n        <h2 class=\"solid-panel-title\" id=\"muze-documents-link-title\">link</h2>\n        <button\n          type=\"button\"\n          class=\"solid-close\"\n          data-simply-command=\"solidCloseDialog\"\n          aria-label=\"Close link\"\n        >\n          <svg\n            class=\"ds-icon ds-icon-feather solid-close-icon\"\n            aria-hidden=\"true\"\n          >\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </header>\n      <div class=\"solid-panel-content\">\n        <div class=\"solid-field\">\n          <label class=\"solid-label\" for=\"muze-documents-link-href\"\n            >Address</label\n          >\n          <input\n            id=\"muze-documents-link-href\"\n            class=\"solid-control\"\n            type=\"url\"\n            name=\"href\"\n            required\n            autofocus\n          />\n        </div>\n        <p\n          class=\"solid-status\"\n          role=\"status\"\n          data-simply-field=\"muzeDocumentsLinkStatus\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n      </div>\n      <footer class=\"solid-panel-footer solid-actions\">\n        <button class=\"solid-button solid-button-primary\">Add link</button>\n      </footer>\n    </form>\n  </dialog>\n</div>\n</div>";

var styles = "/* Documents: reading a PDF with notes in layers. The screen follows\n * solid-design's Documents example (documents-example.css, docs/documents.md):\n * contents at the start, notes at the end, the pages between, and the app\n * bar at the bottom. What is particular to PDF.js and to this app is here. */\n@layer theme {\n  .muze-documents {\n    --muze-documents-surface: var(--solid-surface, Canvas);\n    --muze-documents-chrome: var(--solid-chrome, Canvas);\n    --muze-documents-text: var(--solid-text, CanvasText);\n    --muze-documents-muted: var(--solid-muted, GrayText);\n    --muze-documents-border: var(--solid-divider, GrayText);\n    --muze-documents-selected: var(--solid-selected, Highlight);\n    --muze-documents-accent: var(--solid-accent, Highlight);\n    --muze-documents-target: var(--solid-target, 44px);\n  }\n}\n\n@layer page {\n  /* The suite shell: Documents fills the window below its header. */\n  .swb-documents {\n    --swb-main-display: flex;\n    --swb-main-bottom: 0px;\n    --swb-content-flex: 1;\n    --swb-content-min-height: 0;\n  }\n  .swb-documents .swb-suite-main {\n    flex-direction: column;\n    padding: 0;\n  }\n  .swb-documents .swb-suite-header {\n    background: var(--swb-header-background, var(--solid-surface));\n  }\n  .swb-documents .swb-header-title {\n    display: var(--swb-header-title-display, block);\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n    text-transform: none;\n    padding-inline: 0;\n    /* Room for descenders below the ellipsis' clipping. */\n    padding-block-end: 0.15em;\n  }\n  .swb-documents .swb-suite-header {\n    padding-block-start: var(--solid-app-header-start, 0.75rem);\n  }\n  /* Where the document is, on its own line above its name. */\n  .swb-documents .swb-suite-header > .solid-app-context {\n    flex-basis: 100%;\n    min-inline-size: 0;\n    margin: 0;\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n  }\n  @media (max-width: 720px) {\n    .swb-documents .swb-suite-header {\n      padding-block-start: 3.5rem;\n      padding-inline-end: var(--solid-inset);\n    }\n  }\n  /* With pages to read, the document's own header above its pages takes\n   * the place and name (.muze-documents-head), and scrolls away with them.\n   * The suite header keeps only the account corner, which floats. */\n  .swb-documents:has(.muze-documents-reader:not([hidden]))\n    .swb-suite-header {\n    padding: 0;\n  }\n  .swb-documents:has(.muze-documents-reader:not([hidden]))\n    .swb-suite-header\n    > :is(.solid-app-context, .swb-header-title) {\n    display: none;\n  }\n  /* The header is solid-design's app header, as in People: sticky, the\n   * context line scrolls away and the title stays above the pages. */\n  .muze-documents-paper-scroll {\n    /* A document's name can be long: a section title, not an app title. */\n    --solid-title-size: clamp(1.5rem, 3vw, 2.25rem);\n    --solid-app-header-start: 0.75rem;\n    --solid-app-header-end: calc(var(--solid-title-size) * 0.11 + 2px);\n    /* What the browser brings into view, such as a find match, stays\n     * below the stuck title. */\n    scroll-padding-block-start: calc(\n      var(--solid-title-size) * 1.05 + var(--solid-app-header-end)\n    );\n  }\n  .muze-documents-head {\n    /* Edge to edge across the reading area, over its padding. */\n    margin: -0.75rem -0.75rem 0;\n    /* Sticky offsets count from inside that padding: scroll it away too,\n     * so none of the context line shows above the stuck title. */\n    inset-block-start: calc(\n      -1 * (var(--solid-app-header-start) + 0.875rem * 1.5 + 0.75rem)\n    );\n    /* Likewise sideways: the header always starts at the window's edge,\n     * also while a zoomed page scrolls sideways. */\n    inset-inline-start: -0.75rem;\n    /* Beside the account corner, not under it. */\n    padding-inline-end: calc(var(--solid-corner-inline-size, 5rem) + 0.5rem);\n  }\n  .muze-documents-paper-scroll:is(\n      [data-reading-mode='single'],\n      [data-reading-mode='spread']\n    )\n    > .muze-documents-head {\n    margin: 0;\n    inset-block-start: calc(\n      -1 * (var(--solid-app-header-start) + 0.875rem * 1.5)\n    );\n  }\n  .muze-documents-head:has(> .muze-documents-title:empty) {\n    display: none;\n  }\n  .muze-documents-context,\n  .muze-documents-title {\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n  }\n  .muze-documents-title {\n    text-transform: none;\n    /* Stuck, the title is at least as tall as the account corner beside it\n     * (3.5rem), so no page shows between them; the name sits in the middle. */\n    padding-block: max(\n      0px,\n      calc(\n        (3.5rem - var(--solid-app-header-end) - var(--solid-title-size) * 1.05) /\n          2\n      )\n    );\n  }\n  /* With the notes panel open, the corner sits above the panel. */\n  .muze-documents-layout:has(> .muze-documents-notes:not([hidden]))\n    .muze-documents-head {\n    padding-inline-end: var(--solid-inset);\n  }\n  .muze-documents-layout > .muze-documents-notes {\n    padding-block-start: 3.5rem;\n  }\n  @media (max-width: 720px) {\n    /* The corner spans the top of a phone screen: the context line starts\n     * below it, and the stuck title stays beside it. */\n    .muze-documents-paper-scroll {\n      --solid-app-header-start: 3.5rem;\n    }\n    .muze-documents-layout > :is(.muze-documents-contents, .muze-documents-notes) {\n      padding-block-start: 3.5rem;\n    }\n  }\n  .swb-documents-layout {\n    height: 100%;\n    min-height: 0;\n  }\n\n  /* The side panels and the pages between them fill the reader. */\n  .muze-documents-layout {\n    flex: 1;\n    min-block-size: 0;\n  }\n  .muze-documents-contents {\n    --solid-side-size: 15rem;\n  }\n  .muze-documents-notes {\n    --solid-side-size: 20rem;\n  }\n  .muze-documents-main {\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n  }\n\n  /* The bar: where you are first, then the commands. */\n  .muze-documents-tools {\n    margin: 0;\n  }\n  .muze-documents-pager {\n    display: flex;\n    align-items: center;\n    min-inline-size: 0;\n    margin-inline-end: auto;\n  }\n  .muze-documents-pager > .documents-page-status {\n    min-inline-size: 0;\n    margin: 0;\n    overflow: hidden;\n    text-overflow: ellipsis;\n  }\n  .muze-documents-pager-step {\n    flex: none;\n    padding-inline: 0.5rem;\n  }\n  /* Keep the commands still while \"page 9\" becomes \"pages 10–11\". */\n  @media (min-width: 48rem) {\n    .muze-documents-pager {\n      min-inline-size: 14rem;\n    }\n  }\n  .muze-documents-location-short {\n    display: none;\n  }\n  @media (max-width: 30rem) {\n    .muze-documents-tools .solid-command {\n      padding-inline: 0.5rem;\n    }\n    .muze-documents-pager-step {\n      padding-inline: 0.25rem;\n    }\n    /* \"3 of 19\" on screen; assistive technology still hears \"page 3 of\n     * 19\" (the same as solid-sr-only). */\n    .muze-documents-location-full {\n      position: absolute;\n      inline-size: 1px;\n      block-size: 1px;\n      overflow: hidden;\n      clip-path: inset(50%);\n      white-space: nowrap;\n    }\n    .muze-documents-location-short {\n      display: inline;\n    }\n    /* The numbers are short; they keep their room before the commands. */\n    .muze-documents-pager,\n    .muze-documents-pager > .documents-page-status {\n      flex: none;\n    }\n  }\n  /* The narrowest phones keep the commands; the page edges' turn buttons,\n   * the swipe and the page keys still turn pages. */\n  @media (max-width: 22rem) {\n    .muze-documents-pager-step {\n      display: none;\n    }\n  }\n\n  /* Contents: outline entries and bookmarks are buttons that look like\n   * solid-side-links' links; the tab headers are buttons too. */\n  /* Long outlines and page strips scroll below the tabs, which stay. */\n  .muze-documents-tabs {\n    position: sticky;\n    inset-block-start: 0;\n    z-index: 1;\n    background: var(--solid-surface);\n  }\n  .muze-documents-tabs > .solid-pivot-header {\n    padding: 0;\n    border: 0;\n    background: none;\n    font-family: inherit;\n    cursor: pointer;\n  }\n  .muze-documents-tabs > .solid-pivot-header[aria-pressed='true'] {\n    color: var(--solid-text);\n  }\n  .muze-documents-side-link {\n    display: flex;\n    align-items: center;\n    gap: 0.5rem;\n    box-sizing: border-box;\n    inline-size: 100%;\n    min-block-size: var(--solid-target);\n    margin: 0;\n    padding-inline: 1rem;\n    border: 0;\n    background: transparent;\n    color: var(--solid-text);\n    font: inherit;\n    text-align: start;\n    cursor: pointer;\n  }\n  .muze-documents-side-link:hover {\n    background: var(--solid-selected);\n  }\n  .muze-documents-side-link:focus-visible {\n    outline-offset: -3px;\n  }\n  .muze-documents-side-link[aria-current]:not([aria-current='false']) {\n    box-shadow: inset 4px 0 var(--solid-accent);\n    font-weight: var(--solid-semibold);\n  }\n  .muze-documents-side-link[aria-current]:not([aria-current='false']):dir(rtl) {\n    box-shadow: inset -4px 0 var(--solid-accent);\n  }\n  .muze-documents-bookmark-row {\n    display: flex;\n    align-items: center;\n  }\n  .muze-documents-bookmark-open {\n    flex: 1;\n    min-inline-size: 0;\n    justify-content: space-between;\n  }\n  .muze-documents-bookmark-label {\n    min-inline-size: 0;\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n  }\n  .muze-documents-bookmark-form,\n  .muze-documents-bookmarks > .solid-choice {\n    margin-block-start: 1rem;\n  }\n\n  /* view sits with the other commands; only more goes to the end. */\n  .muze-documents-tools > .muze-documents-view-scope {\n    margin-inline-start: 0;\n  }\n\n  /* The notes panel: layers, the composer, filters and the notes. */\n  .muze-documents-layers:not(:has(.solid-choice)) {\n    display: none;\n  }\n  .muze-documents-layer-actions {\n    margin-block: 0.5rem 0;\n  }\n  .muze-documents-note-filters {\n    display: grid;\n    gap: 0.5rem;\n    margin-block: 1rem 0.5rem;\n  }\n  .muze-documents-note-filters > .solid-search {\n    max-inline-size: none;\n  }\n  .muze-documents-note-card {\n    cursor: pointer;\n    overflow-wrap: anywhere;\n  }\n  /* The note of the mark under the pointer: background only. */\n  .muze-documents-note-card[data-active] {\n    background: var(--solid-selected);\n  }\n  .muze-documents-note-card[data-external] .documents-note-anchor {\n    font-style: italic;\n  }\n  .muze-documents-notes .solid-alert {\n    margin-block: 0.5rem;\n  }\n\n  /* Find: the bar above the app bar. */\n  .muze-documents-find > .solid-status {\n    flex: 1 1 auto;\n    min-inline-size: 0;\n    margin: 0;\n  }\n\n  /* States in place of the reader. */\n  .muze-documents-empty,\n  .muze-documents-unsupported {\n    padding: 2rem var(--solid-inset, 1rem);\n  }\n\n  /* Inside Files: the light viewer, as Files' own PDF view — pages on the\n   * chrome grey, where you are and find. Notes stay in Documents. */\n  [data-documents-view='preview'] :is(\n    .muze-documents-head,\n    .muze-documents-reader-command,\n    .muze-documents-contents,\n    .muze-documents-notes,\n    .muze-documents-paragraph-controls,\n    .muze-documents-selection-bar\n  ) {\n    display: none;\n  }\n  [data-documents-view='preview'] .muze-documents-paper-scroll {\n    background: var(--solid-chrome);\n  }\n\n  /* Editing a note for another app: only the composer shows. */\n  [data-documents-view='editor'] :is(\n    .muze-documents-contents,\n    .muze-documents-main,\n    .muze-documents-find,\n    .muze-documents-tools,\n    .muze-documents-notes > .solid-side-header,\n    .muze-documents-notes-content > :not(.muze-documents-composer)\n  ) {\n    display: none;\n  }\n  [data-documents-view='editor'] .muze-documents-notes {\n    padding-block-start: 0;\n    position: static;\n    flex: 1;\n    inline-size: auto;\n    max-inline-size: none;\n    border: 0;\n    animation: none;\n  }\n  [data-documents-view='editor'] .muze-documents-layout::before {\n    content: none;\n  }\n  [data-documents-view='editor'] .muze-documents-composer {\n    margin: 0;\n    border: 0;\n  }\n}\n\n@layer component {\n  .muze-documents {\n    height: 100%;\n    min-height: 0;\n    padding: 0;\n    color: var(--muze-documents-text);\n    background: var(--muze-documents-surface);\n  }\n  .muze-documents-content {\n    height: 100%;\n    min-height: 0;\n    display: flex;\n    flex-direction: column;\n    position: relative;\n  }\n  .muze-documents-loading {\n    padding: 0.75rem 1rem 0;\n  }\n  .muze-documents-status {\n    margin: 0;\n    padding: 0.375rem var(--solid-inset, 1rem);\n    color: var(--muze-documents-muted);\n  }\n  .muze-documents-status:empty {\n    display: none;\n  }\n  .muze-documents-reader {\n    flex: 1;\n    min-height: 0;\n    display: flex;\n    flex-direction: column;\n  }\n  .muze-documents-reader[hidden] {\n    display: none;\n  }\n\n  /* The pages. Paper is white in light and dark alike, as the document\n   * was made. */\n  .muze-documents-paper-frame {\n    flex: 1;\n    min-block-size: 0;\n    min-inline-size: 0;\n    display: flex;\n    position: relative;\n    isolation: isolate;\n  }\n  .muze-documents-paper-scroll {\n    scrollbar-gutter: stable;\n    flex: 1;\n    overflow: auto;\n    min-width: 0;\n    padding: 0.75rem;\n    background: var(--muze-documents-surface);\n  }\n  .muze-documents-paper-scroll:focus-visible {\n    outline: 2px solid var(--solid-focus, Highlight);\n    outline-offset: -2px;\n  }\n  .muze-documents-paper-scroll:is(\n    [data-reading-mode='single'],\n    [data-reading-mode='spread']\n  ) {\n    padding: 0;\n  }\n  /* A whole page fits, so it needs no room for a scroll bar. A page that\n   * fits the width or is zoomed may scroll: its scroll bar's room stays\n   * reserved, so the bar appearing cannot change the page's width. */\n  .muze-documents-paper-scroll:is(\n      [data-reading-mode='single'],\n      [data-reading-mode='spread']\n    )[data-size='page']:not([data-zoomed]) {\n    scrollbar-gutter: auto;\n  }\n  /* One or two pages at a time, Documents turns the page on a sideways\n   * swipe (muzeDocumentsSwipe), so the browser should not take it, for\n   * instance to go back in history. A zoomed page wider than the screen\n   * still pans sideways. */\n  .muze-documents-paper-scroll:is(\n      [data-reading-mode='single'],\n      [data-reading-mode='spread']\n    ):not([data-zoomed]) {\n    touch-action: pan-y pinch-zoom;\n  }\n  .muze-documents-pages {\n    position: relative;\n    min-width: 100%;\n    column-gap: 4px;\n  }\n  .muze-documents-page-slot {\n    position: relative;\n    margin-inline: auto;\n    margin-block-end: 1rem;\n    background: #ffffff;\n    color: #000000;\n    outline: 1px solid var(--muze-documents-border);\n  }\n  .muze-documents-paper-scroll:is(\n      [data-reading-mode='single'],\n      [data-reading-mode='spread']\n    )\n    .muze-documents-page-slot {\n    margin-block-end: 0;\n  }\n  .muze-documents-paper-scroll[data-reading-mode='spread']\n    > .muze-documents-pages {\n    display: flex;\n    align-items: flex-start;\n    justify-content: safe center;\n  }\n  .muze-documents-paper-scroll[data-reading-mode='spread']\n    > .muze-documents-pages\n    > .muze-documents-page-slot {\n    flex-shrink: 0;\n    margin-inline: 0;\n  }\n  .muze-documents-paper {\n    position: relative;\n    background: #ffffff;\n    color: #000000;\n    margin-inline: auto;\n  }\n  .muze-documents-paper > canvas {\n    display: block;\n  }\n\n  /* Turning pages, one or two at a time: visible buttons beside the swipe\n   * and the arrow keys. */\n  .muze-documents-turn {\n    --solid-press: 1;\n    position: absolute;\n    inset-block-start: 50%;\n    transform: translateY(-50%);\n    z-index: 2;\n    min-inline-size: var(--muze-documents-target);\n    min-block-size: var(--muze-documents-target);\n    padding: 0;\n    /* The chevrons lie over the pages, which are mostly white in a light\n     * or dark theme. The button (transparent, as the design's commands\n     * are) has a shadow, and the chevron a halo in the surface colour:\n     * light around a dark chevron, dark around a light one, so it shows\n     * over any page. */\n    color: var(--muze-documents-text);\n    box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);\n  }\n  .muze-documents-turn > .ds-icon {\n    filter: drop-shadow(0 0 1px var(--muze-documents-surface))\n      drop-shadow(0 0 1px var(--muze-documents-surface))\n      drop-shadow(0 0 3px var(--muze-documents-surface));\n  }\n  .muze-documents-turn-previous {\n    inset-inline-start: 0;\n  }\n  .muze-documents-turn-next {\n    inset-inline-end: var(--muze-documents-gutter, 0px);\n  }\n\n  /* Page thumbnails: the drawn page inside the strip's paper preview. */\n  .muze-documents-thumb {\n    display: grid;\n    place-items: center;\n    overflow: hidden;\n  }\n  /* The box has the page's shape, so the drawn page fills it. */\n  .muze-documents-thumb > canvas {\n    display: block;\n    inline-size: 100%;\n    block-size: 100%;\n  }\n\n  /* The note editor (Cobalt) inside the composer. */\n  .muze-documents-editor {\n    min-block-size: 6rem;\n    padding: 0.5rem 0.75rem;\n    border: 1px solid var(--muze-documents-border);\n    background: var(--muze-documents-surface);\n    color: var(--muze-documents-text);\n    white-space: pre-wrap;\n  }\n  .muze-documents-editor:focus-within {\n    border-color: var(--muze-documents-accent);\n  }\n  .muze-documents-formatting {\n    border-block-start: 3px solid var(--muze-documents-accent);\n    padding: 0 0.25rem;\n  }\n  .muze-documents-note-body {\n    white-space: pre-wrap;\n  }\n  .muze-documents-note-body:empty {\n    display: none;\n  }\n  .muze-documents-note-body > :first-child {\n    margin-block-start: 0;\n  }\n  .muze-documents-note-body > :last-child {\n    margin-block-end: 0;\n  }\n  .muze-documents-note-body a {\n    color: var(--solid-accent-text, LinkText);\n  }\n  .muze-documents-note-location {\n    padding: 0;\n    border: 0;\n    background: none;\n    color: var(--solid-accent-text, LinkText);\n    font: inherit;\n    font-size: 0.875rem;\n    text-decoration: underline;\n    cursor: pointer;\n  }\n  .muze-documents-external-list {\n    display: grid;\n    gap: 0.5rem;\n    margin: 0;\n    padding: 0;\n  }\n  .muze-documents-external-row {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    justify-content: space-between;\n    gap: 0.5rem;\n    overflow-wrap: anywhere;\n  }\n  .muze-documents :where(input, select) {\n    max-inline-size: 100%;\n  }\n\n  /* A note on a paragraph: a button beside it, the keyboard's way to a\n   * note when text cannot be selected. */\n  .muze-documents-paragraph-controls {\n    position: absolute;\n    inset: 0;\n    pointer-events: none;\n    z-index: 2;\n  }\n  .muze-documents-paragraph-add {\n    position: absolute;\n    pointer-events: auto;\n    inline-size: 44px;\n    block-size: 44px;\n    padding: 0;\n    font-size: 1.5rem;\n    opacity: 0;\n    background: var(--muze-documents-surface);\n    color: var(--muze-documents-text);\n    border: 1px solid var(--muze-documents-border);\n    cursor: pointer;\n  }\n  .muze-documents-paragraph-add:is(:focus, :hover, [data-active]) {\n    opacity: 1;\n  }\n  @media (hover: none) {\n    .muze-documents-paragraph-add {\n      opacity: 1;\n    }\n  }\n\n  /* PDF.js 6.5 display-layer geometry, adapted from Apache-2.0 pdf_viewer.css.\n     Selectors stay scoped to the specialist PDF surface. */\n  .muze-documents-paper .textLayer {\n    position: absolute;\n    inset: 0;\n    line-height: 1;\n    text-align: initial;\n    overflow: clip;\n    transform-origin: 0 0;\n    text-size-adjust: none;\n    forced-color-adjust: none;\n    --min-font-size: 1;\n    --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));\n    --min-font-size-inv: calc(1 / var(--min-font-size));\n  }\n  .muze-documents-paper .textLayer :is(span, br) {\n    color: transparent;\n    position: absolute;\n    white-space: pre;\n    cursor: text;\n    transform-origin: 0 0;\n    user-select: text;\n  }\n  .muze-documents-paper .textLayer > :not(.markedContent),\n  .muze-documents-paper .markedContent span:not(.markedContent) {\n    z-index: 1;\n    --font-height: 0;\n    font-size: calc(var(--text-scale-factor) * var(--font-height));\n    --scale-x: 1;\n    --rotate: 0deg;\n    transform: rotate(var(--rotate)) scaleX(var(--scale-x))\n      scale(var(--min-font-size-inv));\n  }\n  .muze-documents-paper .markedContent {\n    display: contents;\n  }\n  .muze-documents-paper ::selection {\n    background: #70a8ff88;\n    color: transparent;\n  }\n  /* Find marks every match, and the current one more strongly; the words\n   * stay readable through them. */\n  ::highlight(muze-document-search) {\n    background: color-mix(in srgb, var(--solid-accent, #0050ef) 25%, transparent);\n  }\n  ::highlight(muze-document-search-current) {\n    background: color-mix(in srgb, var(--solid-accent, #0050ef) 55%, transparent);\n    text-decoration: underline 3px var(--solid-accent, #0050ef);\n  }\n\n  @media (forced-colors: active) {\n    .muze-documents-page-slot,\n    .muze-documents-editor {\n      outline-color: CanvasText;\n      border-color: CanvasText;\n    }\n    ::highlight(muze-document-search),\n    ::highlight(muze-document-search-current) {\n      background: Highlight;\n    }\n  }\n}\n";

const viewCapability = 'https://vocab.muze.nl/capabilities/view-resource';
const editCapability = 'https://vocab.muze.nl/capabilities/edit-note-body';

const muzeDocuments = {
  templates: { 'muze-documents': template },
  styles: { 'muze-documents': styles },
  transformers: {
    muzeDocumentsHtml(context, next) {
      context.value = {
        innerHTML: purify_default.sanitize(context.value, {
          USE_PROFILES: { html: true },
          FORBID_TAGS: [
            'img',
            'video',
            'audio',
            'iframe',
            'form',
            'input',
            'style'
          ],
          FORBID_ATTR: ['style', 'src', 'srcset']
        })
      };
      return next(context);
    }
  },
  events: {
    muzeDocumentsPaperResize: {
      subscribe(notify) {
        const observer = new ResizeObserver(notify);
        observer.observe(
          this.container.querySelector('.muze-documents-paper-frame')
        );
        observer.observe(
          this.container.querySelector('.muze-documents-paper-scroll')
        );
        return () => observer.disconnect();
      },
      action: 'muzeDocumentsResizePaged'
    },
    muzeDocumentsSwipe: {
      subscribe(notify) {
        const scroller = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        const types = ['touchstart', 'touchend', 'touchcancel'];
        for (const type of types) {
          scroller.addEventListener(type, notify, { passive: true });
        }
        return () => {
          for (const type of types) {
            scroller.removeEventListener(type, notify, { passive: true });
          }
        };
      },
      action: 'muzeDocumentsSwipe'
    },
    muzeDocumentsPagedKeys: {
      // Page keys turn pages from anywhere in the reader, such as the
      // command that just switched to one or two pages at a time.
      target() {
        return document;
      },
      type: 'keydown',
      action: 'muzeDocumentsPagedKeys'
    },
    muzeDocumentsNoteCards: {
      subscribe(notify) {
        const list = this.container.querySelector('.muze-documents-note-list');
        const observer = new MutationObserver(notify);
        observer.observe(list, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-note-key', 'data-active']
        });
        return () => observer.disconnect();
      },
      action: 'muzeDocumentsRevealNotes'
    },
    muzeDocumentsCardClick: {
      target() {
        return this.container.querySelector('.muze-documents-notes');
      },
      type: 'click',
      action: 'muzeDocumentsCardClick'
    },
    muzeDocumentsThumbnailsScroll: {
      target() {
        return this.container.querySelector(
          '.muze-documents-contents-content'
        );
      },
      type: 'scroll',
      action: 'muzeDocumentsRenderThumbnails'
    },
    // On a phone the side panels lie over the pages: Escape or a tap on the
    // dimmed pages closes them, as solid-design's side panels do.
    muzeDocumentsSideKeys: {
      target() {
        return this.container;
      },
      type: 'keydown',
      action: 'muzeDocumentsSideKeys'
    },
    muzeDocumentsSideDim: {
      target() {
        return this.container.querySelector('.muze-documents-layout');
      },
      type: 'click',
      action: 'muzeDocumentsSideDim'
    },
    muzeDocumentsFindKeys: {
      target() {
        return this.container.querySelector('[data-find-input]');
      },
      type: 'keydown',
      action: 'muzeDocumentsFindKeys'
    },
    // Pressing a selection command must not clear the selected PDF text.
    muzeDocumentsSelectionBarPress: {
      target() {
        return this.container.querySelector('.muze-documents-selection-bar');
      },
      type: 'pointerdown',
      action: 'muzeDocumentsKeepSelection'
    },
    muzeDocumentsParagraphPointer: {
      subscribe(notify) {
        const surface = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        surface.addEventListener('pointermove', notify);
        surface.addEventListener('pointerup', notify);
        surface.addEventListener('pointerleave', notify);
        return () => {
          surface.removeEventListener('pointermove', notify);
          surface.removeEventListener('pointerup', notify);
          surface.removeEventListener('pointerleave', notify);
        };
      },
      action: 'muzeDocumentsParagraphPointer'
    },
    muzeDocumentsNoteSelection: {
      target() {
        return document;
      },
      type: 'selectionchange',
      action: 'muzeDocumentsNoteSelection'
    },
    muzeDocumentsNoteViewport: {
      subscribe(notify) {
        window.addEventListener('resize', notify);
        window.visualViewport?.addEventListener('resize', notify);
        this.container.addEventListener('scroll', notify, true);
        return () => {
          window.removeEventListener('resize', notify);
          window.visualViewport?.removeEventListener('resize', notify);
          this.container.removeEventListener('scroll', notify, true);
        };
      },
      action: 'muzeDocumentsNotePosition'
    },
    muzeDocumentsNoteGuard: {
      subscribe(notify) {
        for (const type of ['keydown', 'pointerdown', 'click']) {
          this.container.addEventListener(type, notify, true);
        }
        return () => {
          for (const type of ['keydown', 'pointerdown', 'click']) {
            this.container.removeEventListener(type, notify, true);
          }
        };
      },
      action: 'muzeDocumentsNoteGuard'
    },
    muzeDocumentsReaderPageHide: {
      target() {
        return window;
      },
      type: 'pagehide',
      action: 'muzeDocumentsFlushReader'
    },
    muzeDocumentsReaderScroll: {
      target() {
        return this.container.querySelector('.muze-documents-paper-scroll');
      },
      type: 'scroll',
      action: 'muzeDocumentsScroll'
    },
    muzeDocumentsFiles: {
      target() {
        return this.container;
      },
      type: 'change',
      action: 'muzeDocumentsChange'
    },
    muzeDocumentsEditorInput: {
      target() {
        return this.container;
      },
      type: 'cobalt:change',
      action: 'muzeDocumentsEditorChanged'
    }
  },
  commands: {
    muzeDocumentsDialog(_button, name) {
      this.actions.muzeDocumentsCloseMenus();
      const dialog = this.container.querySelector(
        '[data-document-dialog="' + name + '"]'
      );
      return this.actions.solidOpenDialog(dialog);
    },
    // The bar's contents and notes commands open and close a side panel.
    // On a phone only one panel shows at a time, over the pages.
    async muzeDocumentsSide(_button, name) {
      const panel =
        name === 'notes'
          ? this.data.muzeDocumentsNotesPanel
          : this.data.muzeDocumentsContentsPanel;
      const open = panel.hidden !== null;
      await this.actions.muzeDocumentsShowSide(name, open);
      const setting =
        name === 'notes' ? 'annotationsOpen' : 'contentsOpen';
      await this.runtime.host.run(() =>
        this.runtime.readerState.save({ settings: { [setting]: open } })
      );
    },
    muzeDocumentsContentsTab(_button, tab) {
      this.actions.muzeDocumentsShowContentsTab(tab);
      return this.runtime.host.run(() =>
        this.runtime.readerState.save({ settings: { contentsTab: tab } })
      );
    },
    muzeDocumentsOpen(form) {
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsLoad(form.elements.url.value)
      );
    },
    muzeDocumentsCancel() {
      this.runtime.loading?.abort();
    },
    muzeDocumentsReadingMode(button, value = button.value) {
      return this.runtime.host.run(async () => {
        const position = this.actions.muzeDocumentsCapturePosition();
        await this.runtime.readerState.save({ settings: { mode: value } });
        this.runtime.readingMode = value;
        this.data.muzeDocumentsReadingMode = value;
        this.actions.muzeDocumentsReadingChoices();
        const menu = this.container.querySelector(
          '#muze-documents-reading-menu'
        );
        if (menu.matches(':popover-open')) {
          menu.hidePopover();
          this.container.querySelector('#muze-documents-reading-mode').focus();
        }
        await this.actions.muzeDocumentsShow(
          position?.page || this.runtime.page || 1,
          position?.fraction || 0
        );
      });
    },
    muzeDocumentsPage(button, direction) {
      const amount = Number(direction);
      const page =
        this.runtime.effectiveReadingMode === 'spread'
          ? Math.floor((this.runtime.page - 1) / 2) * 2 + 1 + amount * 2
          : this.runtime.page + amount;
      const focused = Boolean(button) && document.activeElement === button;
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsShow(page);
        await this.binding.whenIdle();
        // At the first or last page the button goes away or is disabled;
        // keep the keyboard in the pages rather than losing it.
        if (
          focused &&
          (button.hidden || button.disabled) &&
          (document.activeElement === document.body ||
            document.activeElement === button)
        ) {
          this.container
            .querySelector('.muze-documents-paper-scroll')
            .focus({ preventScroll: true });
        }
      });
    },
    muzeDocumentsZoom(_button, amount) {
      const position = this.actions.muzeDocumentsCapturePosition();
      this.runtime.zoom = Math.min(
        3,
        Math.max(0.5, this.runtime.zoom + Number(amount))
      );
      return this.runtime.host.run(async () => {
        await this.runtime.readerState.save({
          settings: { zoom: this.runtime.zoom }
        });
        await this.actions.muzeDocumentsShow(
          this.runtime.page,
          position?.fraction || 0
        );
      });
    },
    muzeDocumentsSize(_button, size) {
      const position = this.actions.muzeDocumentsCapturePosition();
      this.runtime.size = size;
      // Choosing a size means fitting the page: it ends a zoom, which is
      // otherwise remembered for every document and would keep pages wider
      // than the window.
      this.runtime.zoom = 1;
      this.actions.muzeDocumentsReadingChoices();
      this.actions.muzeDocumentsCloseMenus('#muze-documents-reading-mode');
      return this.runtime.host.run(async () => {
        await this.runtime.readerState.save({ settings: { size, zoom: 1 } });
        await this.actions.muzeDocumentsShow(
          position?.page || this.runtime.page || 1,
          position?.fraction || 0
        );
      });
    },
    muzeDocumentsRotate() {
      // The menu stays open: turning a page round often takes more than
      // one quarter turn. Escape or a click elsewhere closes it.
      this.runtime.rotation = (this.runtime.rotation + 90) % 360;
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsShow(this.runtime.page);
        // The previews turn with the pages.
        await this.actions.muzeDocumentsRenderThumbnails();
      });
    },
    // Find: the bar above the app bar. Typing searches the whole document;
    // Enter and Shift+Enter (or the arrows) step through the matches.
    muzeDocumentsFindToggle() {
      const open = this.data.muzeDocumentsFindBar.hidden !== null;
      this.data.muzeDocumentsFindBar = { hidden: open ? null : '' };
      this.data.muzeDocumentsFindToggle = { 'aria-expanded': String(open) };
      if (open) {
        requestAnimationFrame(() =>
          this.container.querySelector('[data-find-input]').focus()
        );
        return;
      }
      const input = this.container.querySelector('[data-find-input]');
      input.value = '';
      this.actions.muzeDocumentsClearFind();
      this.container
        .querySelector('[data-simply-command="muzeDocumentsFindToggle"]')
        .focus();
    },
    muzeDocumentsFind(input) {
      clearTimeout(this.runtime.findTimer);
      // Wait for a pause in typing: a search reads every page's text.
      this.runtime.findTimer = setTimeout(
        () =>
          this.runtime.host.run(() =>
            this.actions.muzeDocumentsSearch(input.value.trim())
          ),
        250
      );
    },
    muzeDocumentsFindStep(_button, step) {
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsShowMatch(Number(step))
      );
    },
    muzeDocumentsDownload() {
      if (this.runtime.bytes) {
        this.actions.muzeDocumentsDownloadBlob(
          new Blob([this.runtime.bytes], { type: 'application/pdf' }),
          'document.pdf'
        );
      }
    },
    muzeDocumentsNewGroup(form) {
      return this.runtime.host.run(async () => {
        if (!this.runtime.document) {
          throw new Error('documents: Open a PDF before creating a group.');
        }
        const group = new this.api.AnnotationGroup();
        group.rename(form.elements.name.value);
        group.graph.set(
          group.root,
          this.api.doc + 'document',
          this.api.named(this.runtime.document)
        );
        this.runtime.groups.set(group.root.id, group);
        this.runtime.group = group;
        await this.actions.muzeDocumentsPersist();
        this.actions.muzeDocumentsRefresh();
        form.reset();
      });
    },
    muzeDocumentsPageNote() {
      this.actions.muzeDocumentsCloseMenus('#muze-documents-more');
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote({ page: this.runtime.page })
      );
    },
    async muzeDocumentsChooseDestination(form) {
      const group = this.runtime.groups.get(form.elements.destination.value);
      if (!group || (group.external && !group.allowWriting)) {
        return;
      }
      const anchor = this.runtime.pendingAnchor;
      this.runtime.pendingAnchor = null;
      this.runtime.group = group;
      await this.actions.solidCloseDialog(form.closest('dialog'));
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote(anchor, true)
      );
    },
    muzeDocumentsInlineParagraph(_button, key) {
      const marker = this.runtime.paragraphMarkers?.find(
        (item) => item.key === key
      );
      if (marker) {
        return this.runtime.host.run(() =>
          this.actions.muzeDocumentsAddNote({
            page: marker.page,
            paragraph: marker.paragraph
          })
        );
      }
    },
    muzeDocumentsEnableWriting(_button, id) {
      return this.runtime.host.run(async () => {
        const group = this.runtime.groups.get(id);
        group.allowWriting = !group.allowWriting;
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
      });
    },
    muzeDocumentsParagraphNote(_button, paragraph) {
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote({
          page: this.runtime.page,
          paragraph
        })
      );
    },
    muzeDocumentsOutline(_button, page) {
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsShow(Number(page));
        if (this.actions.muzeDocumentsNarrow()) {
          this.actions.muzeDocumentsHideSidebars();
        }
      });
    },
    muzeDocumentsSelectionNote() {
      const selection = this.runtime.pdf?.selection();
      this.actions.muzeDocumentsHideSelectionBar();
      if (!selection) {
        this.data.muzeDocumentsStatus =
          'Select text in the PDF first, or use note on this page.';
        return;
      }
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote(selection)
      );
    },
    // A highlight is a note without words: it goes straight into the layer
    // that takes new notes, and shows in the notes panel.
    muzeDocumentsHighlightSelection() {
      const selection = this.runtime.pdf?.selection();
      this.actions.muzeDocumentsHideSelectionBar();
      if (!selection) {
        return;
      }
      getSelection().removeAllRanges();
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddHighlight(selection)
      );
    },
    muzeDocumentsEditNote(_button, key) {
      this.actions.muzeDocumentsCloseMenus();
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === key
      );
      const group = item
        ? this.runtime.groups.get(item.groupId)
        : this.runtime.group;
      if (!group || (group.external && !group.allowWriting)) {
        return;
      }
      this.runtime.group = group;
      const id = item?.id || key;
      this.runtime.newNote = false;
      return this.runtime.host.run(() => this.actions.muzeDocumentsEdit(id));
    },
    muzeDocumentsAnnotationScope(input) {
      this.runtime.notes.state.options.scope = input.checked
        ? 'visible'
        : 'all';
      this.data.muzeDocumentsAnnotationScope = {
        checked: input.checked ? '' : null
      };
      this.actions.muzeDocumentsRefresh();
    },
    muzeDocumentsShowLayer(input, id) {
      const group = this.runtime.groups.get(id);
      if (!group) {
        return;
      }
      group.hidden = !input.checked;
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
      });
    },
    muzeDocumentsDeleteNote(_button, key) {
      this.actions.muzeDocumentsCloseMenus();
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === key
      );
      const group = item && this.runtime.groups.get(item.groupId);
      if (!group || (group.external && !group.allowWriting)) {
        return;
      }
      return this.runtime.host.run(async () => {
        if (this.runtime.editing && this.runtime.noteId === item.id) {
          throw new Error('documents: Finish editing this note first.');
        }
        group.remove(item.id);
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
        this.runtime.host.notify(
          group.remote
            ? 'Note deleted on this device. Save the layer to your pod to ' +
                'delete it there too.'
            : 'Note deleted.'
        );
      });
    },
    // Copying makes a new note in the other layer; this one stays as it is.
    muzeDocumentsCopyNoteAsk(_button, key) {
      this.actions.muzeDocumentsCloseMenus();
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === key
      );
      if (!item) {
        return;
      }
      const destinations = this.data.muzeDocumentsGroups.filter(
        (group) => group.id !== item.groupId
      );
      if (!destinations.length) {
        this.runtime.host.notify(
          'Make another layer first, under layers… in more.'
        );
        return;
      }
      this.runtime.copyKey = key;
      this.data.muzeDocumentsCopyQuote = { hidden: item.quote ? null : '' };
      this.data.muzeDocumentsCopyQuoteText = item.quote;
      this.data.muzeDocumentsCopyBody = item.html;
      this.data.muzeDocumentsCopyDestinations = destinations.map(
        (group, index) => ({
          attributes: {
            ...group.attributes,
            selected: index === 0 ? '' : null
          }
        })
      );
      return this.actions.solidOpenDialog(
        this.container.querySelector('[data-document-dialog="copy"]')
      );
    },
    muzeDocumentsCopyNote(form) {
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === this.runtime.copyKey
      );
      const source = item && this.runtime.groups.get(item.groupId);
      const destination = this.runtime.groups.get(
        form.elements.destination.value
      );
      return this.runtime.host.run(async () => {
        if (!source || !destination) {
          throw new Error('documents: Choose a layer to copy the note to.');
        }
        if (destination.external && !destination.allowWriting) {
          throw new Error('documents: That layer is read only here.');
        }
        const id = destination.add({
          document: item.document,
          digest: item.digest,
          page: item.page,
          quote: item.quote,
          paragraph: item.paragraph,
          start: item.start === undefined ? undefined : Number(item.start),
          end: item.end === undefined ? undefined : Number(item.end),
          creator:
            this.runtime.owner || destination.root.id + '#anonymous-author'
        });
        if (item.html) {
          destination.setBody(id, item.html, source.fragment(item.id));
        }
        await this.actions.muzeDocumentsPersist(destination);
        await this.actions.solidCloseDialog(form.closest('dialog'));
        this.actions.muzeDocumentsRefresh();
        this.runtime.host.notify(
          'Copied to ' + destination.name + '. The original stays as it is.'
        );
      });
    },
    muzeDocumentsSearchAnnotations(input) {
      this.runtime.notes.state.options.search = input.value
        .trim()
        .toLowerCase();
    },
    muzeDocumentsGoNote(_button, id) {
      this.actions.muzeDocumentsCloseMenus();
      return this.runtime.host.run(async () => {
        const note = this.runtime.notes.state.data.find(
          (item) => item.key === id || item.id === id
        );
        if (!note) {
          return;
        }
        if (note.digest !== this.runtime.digest) {
          this.data.muzeDocumentsStatus =
            'This annotation belongs to a different PDF revision. Its original anchor is retained.';
          return;
        }
        await this.actions.muzeDocumentsShow(note.page);
        if (this.actions.muzeDocumentsNarrow()) {
          this.actions.muzeDocumentsHideSidebars();
        }
        this.container.querySelector('.muze-documents-paper-scroll')?.focus();
        this.actions.muzeDocumentsActivateNotes([note.key]);
        const paragraph = this.runtime.pdf.paragraphs.find(
          (entry) => entry.id === note.paragraph
        );
        if (paragraph) {
          this.runtime.pdf.layer
            .querySelector('#' + CSS.escape(paragraph.ids[0]))
            ?.scrollIntoView({ block: 'nearest' });
        }
      });
    },
    muzeDocumentsExport() {
      if (this.runtime.group) {
        this.actions.muzeDocumentsDownloadBlob(
          new Blob([this.runtime.group.write()], { type: 'text/turtle' }),
          'annotations.ttl'
        );
      }
    },
    muzeDocumentsOpenGroup(form) {
      return this.runtime.host.run(async () => {
        const address = form.elements.url.value;
        const session = this.runtime.host.session || {
          client: this.api.createSolidMetroClient(address, {
            oidc: false,
            oldm: false
          }),
          perform: (operation) => operation(),
          webId: ''
        };
        const group = await this.api.openGroup(session, address);
        const source = group.graph.one(
          group.root,
          this.api.doc + 'document',
          'iri',
          true
        );
        if (source.id !== this.runtime.document) {
          throw new Error('documents: This group belongs to another PDF URI.');
        }
        if (
          this.runtime.editing ||
          this.runtime.saving ||
          this.runtime.persistFailed
        ) {
          throw new Error(
            'documents: Finish or preserve the current edit first.'
          );
        }
        await this.actions.muzeDocumentsAttachGroup(group);
      });
    },
    muzeDocumentsSave() {
      const group = this.runtime.group;
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsSaveGroup(group)
      );
    },
    muzeDocumentsPublish(form) {
      const group = this.runtime.group;
      const folder = form.elements.folder.value;
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsSaveGroup(group, folder)
      );
    },
    muzeDocumentsFormat(_button, command) {
      const editor = this.runtime.noteEditor?.editor;
      const range = this.runtime.noteRange;
      if (editor && range && range.end > range.start) {
        editor.focus(range.start, range.end);
        editor.applyCommand(
          command,
          range,
          !editor.getCommandState(command, range.start)
        );
        this.actions.muzeDocumentsNoteSelection();
      }
    },
    async muzeDocumentsSaveNote() {
      if (this.runtime.finishingNote) {
        return;
      }
      this.runtime.finishingNote = true;
      try {
        await this.actions.muzeDocumentsFinishNote(true);
      }
      catch (error) {
        this.data.muzeDocumentsEditorStatus = error.message;
      }
      finally {
        this.runtime.finishingNote = false;
      }
    },
    async muzeDocumentsCloseNote() {
      if (this.runtime.finishingNote) {
        return;
      }
      try {
        await this.actions.muzeDocumentsFinishNote(false);
      }
      catch (error) {
        this.data.muzeDocumentsEditorStatus = error.message;
      }
    },
    async muzeDocumentsLink() {
      const range = this.runtime.noteRange;
      if (!range || range.end <= range.start) {
        this.data.muzeDocumentsEditorStatus = 'Select the text to link.';
        return;
      }
      const dialog = this.container.querySelector(
        '[data-document-dialog="annotation-link"]'
      );
      dialog.querySelector('form').reset();
      // The dialog moves focus away from Cobalt and changes its selection.
      this.runtime.noteLinkRange = { ...range };
      this.data.muzeDocumentsLinkStatus = '';
      await this.actions.solidOpenDialog(dialog);
      dialog.querySelector('input').focus();
    },
    async muzeDocumentsApplyLink(form) {
      try {
        const editor = this.runtime.noteEditor.editor;
        const range = this.runtime.noteLinkRange;
        const href = new URL(form.elements.href.value).href;
        this.api.validateFragment({
          text: editor.getText(),
          annotations: [
            {
              range: [range.start, range.end],
              order: 0,
              tag: this.runtime.noteEditor.createLinkAnnotationTag(href)
            }
          ]
        });
        await this.actions.solidCloseDialog(form.closest('dialog'));
        editor.focus(range.start, range.end);
        editor.applyCommand('link', range, href);
        this.actions.muzeDocumentsNoteSelection();
      }
      catch (error) {
        this.data.muzeDocumentsLinkStatus = error.message;
      }
    }
  },
  actions: {
    muzeDocumentsReadingChoices() {
      const mode = this.runtime.readingMode || 'continuous';
      const size = this.runtime.size || 'width';
      this.data.muzeDocumentsReadingModes = [
        { id: 'continuous', label: 'one below the other' },
        { id: 'single', label: 'one at a time' },
        { id: 'spread', label: 'two side by side' }
      ].map((entry) => ({
        ...entry,
        selection: { 'aria-current': entry.id === mode ? 'true' : null }
      }));
      this.data.muzeDocumentsSizes = [
        { id: 'width', label: 'fit the width' },
        { id: 'page', label: 'whole page' }
      ].map((entry) => ({
        ...entry,
        selection: { 'aria-current': entry.id === size ? 'true' : null }
      }));
    },
    // One below the other: fit the pages again when the scroller has lost
    // room since they were laid out (see scrollRoomObserver). A layout in
    // progress measures the room itself; whether it lost room afterwards
    // is checked once it has finished.
    muzeDocumentsCheckRoom() {
      if (this.runtime.positioning) {
        this.runtime.roomCheckPending = true;
        return;
      }
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const lostRoom = scroller.clientWidth < this.runtime.layoutRoom;
      if (
        lostRoom &&
        this.runtime.readerReady &&
        (this.runtime.readingMode || 'continuous') === 'continuous'
      ) {
        const position = this.actions.muzeDocumentsCapturePosition();
        this.runtime.host.run(() =>
          this.actions.muzeDocumentsShow(
            position?.page || this.runtime.page,
            position?.fraction || 0
          )
        );
      }
    },
    // The width the pages have in the scroller. Where the stylesheet keeps
    // room for its scroll bar, that room is not theirs. Where it keeps none,
    // whole pages fit without one, so a scroll bar still there from the
    // pages shown before does not count.
    muzeDocumentsPageRoom() {
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const reserved = getComputedStyle(scroller).scrollbarGutter !== 'auto';
      return reserved ? scroller.clientWidth : scroller.offsetWidth;
    },
    // One or two pages at a time. "fit the width" gives the pages all the
    // room there is, so a page taller than the room scrolls; "whole page"
    // also fits the pages below the document's header. A zoom magnifies
    // the fitted pages.
    muzeDocumentsPagedLayout(number) {
      const frame = this.container.querySelector('.muze-documents-paper-frame');
      // The header's own height is the same before and after the reading
      // mode changes.
      const head = this.container.querySelector('.muze-documents-head');
      const height = frame.clientHeight - head.offsetHeight;
      const room = this.actions.muzeDocumentsPageRoom();
      const wantsSpread = this.runtime.readingMode === 'spread';
      const spread = wantsSpread && room >= 720;
      const first = spread ? number - ((number - 1) % 2) : number;
      const pdf = this.runtime.pdf;
      const pages = [first];
      if (spread && first < pdf.document.numPages) {
        pages.push(first + 1);
      }
      const tallest = Math.max(
        ...pages.map((page) => {
          const size = pdf.pageDimensions(page, this.runtime.rotation);
          return size.height / size.width;
        })
      );
      const gap = parseFloat(
        getComputedStyle(frame.querySelector('.muze-documents-pages')).columnGap
      );
      const zoom = this.runtime.zoom;
      const wholePage = this.runtime.size === 'page';
      // The width of a page with this height-to-width ratio.
      const fitted = (pageRoom, ratio) =>
        wholePage
          ? Math.min(pageRoom, Math.floor((height / ratio) * 100) / 100)
          : pageRoom;
      if (spread) {
        const pageRoom = (room - gap) / 2;
        const width = fitted(pageRoom, tallest) * zoom;
        // Zoomed wider than half the room, one page shows at a time.
        if (zoom <= 1 || width <= pageRoom) {
          return { mode: 'spread', width: Math.max(1, width) };
        }
      }
      const page = pdf.pageDimensions(number, this.runtime.rotation);
      const width = fitted(room, page.height / page.width) * zoom;
      return { mode: 'single', width: Math.max(1, width) };
    },
    muzeDocumentsResizePaged() {
      if (
        !this.runtime.pdf ||
        !this.runtime.readerReady ||
        this.runtime.effectiveReadingMode === 'continuous'
      ) {
        return;
      }
      if (this.runtime.positioning) {
        this.runtime.pagedResizePending = true;
        return;
      }
      const layout = this.actions.muzeDocumentsPagedLayout(this.runtime.page);
      if (
        layout.mode === this.runtime.effectiveReadingMode &&
        Math.abs(layout.width - this.runtime.readerWidth) < 0.01
      ) {
        return;
      }
      const position = this.actions.muzeDocumentsCapturePosition();
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsShow(
          position?.page || this.runtime.page,
          position?.fraction || 0
        )
      );
    },
    // One or two pages at a time, a sideways swipe turns the page, as the
    // turn buttons and the page keys do.
    muzeDocumentsSwipe(event) {
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      if (event.type === 'touchstart') {
        const touch = event.touches.length === 1 ? event.touches[0] : null;
        this.runtime.swipe = touch
          ? { x: touch.clientX, y: touch.clientY, left: scroller.scrollLeft }
          : null;
        return;
      }
      const start = this.runtime.swipe;
      this.runtime.swipe = null;
      if (
        !start ||
        event.type !== 'touchend' ||
        this.runtime.effectiveReadingMode === 'continuous' ||
        !this.runtime.pdf
      ) {
        return;
      }
      const touch = event.changedTouches[0];
      const across = touch.clientX - start.x;
      const down = touch.clientY - start.y;
      if (Math.abs(across) < 48 || Math.abs(across) < 2 * Math.abs(down)) {
        return;
      }
      // Selecting text with a finger moves sideways too.
      if (String(getSelection() || '')) {
        return;
      }
      // A zoomed page wider than the screen pans first; at its edge the
      // next swipe turns the page.
      const widest = scroller.scrollWidth - scroller.clientWidth;
      if (
        (across < 0 && start.left < widest - 1) ||
        (across > 0 && start.left > 1)
      ) {
        return;
      }
      return this.commands.muzeDocumentsPage.call(
        this,
        null,
        across < 0 ? 1 : -1
      );
    },
    muzeDocumentsPagedKeys(event) {
      // Leave the keys to places that use them themselves: text fields,
      // menus, dialogs, the side panels and their tabs.
      const ownKeys = event.target.closest?.(
        'input, textarea, select, [contenteditable], dialog, [popover], ' +
          '.solid-side, .solid-pivot-headers'
      );
      if (
        this.runtime.effectiveReadingMode === 'continuous' ||
        event.defaultPrevented ||
        ownKeys ||
        !this.container.querySelector('.muze-documents-reader').checkVisibility() ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        !this.runtime.pdf
      ) {
        return;
      }
      const directions = {
        PageDown: 1,
        ArrowRight: 1,
        PageUp: -1,
        ArrowLeft: -1
      };
      if (event.key in directions) {
        event.preventDefault();
        const direction = directions[event.key];
        // A page taller than the reading area (fitted to the width, or
        // zoomed) scrolls first: PageDown turns once the end of the page
        // is in view, PageUp once its start is. The start is where the
        // page was shown, below the document's header.
        const scroller = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        const start = this.runtime.pagedAnchorScroll || 0;
        const end = scroller.scrollHeight - scroller.clientHeight;
        const step = scroller.clientHeight * 0.9;
        if (event.key === 'PageDown' && scroller.scrollTop < end - 1) {
          scroller.scrollTop = Math.min(end, scroller.scrollTop + step);
          return;
        }
        if (event.key === 'PageUp' && scroller.scrollTop > start + 1) {
          scroller.scrollTop = Math.max(start, scroller.scrollTop - step);
          return;
        }
        return this.commands.muzeDocumentsPage.call(this, null, direction);
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        return this.runtime.host.run(() =>
          this.actions.muzeDocumentsShow(
            event.key === 'Home' ? 1 : this.runtime.pdf.document.numPages
          )
        );
      }
    },
    muzeDocumentsNickname(value) {
      const name = String(value || '')
        .trim()
        .split(/\s+/)[0];
      return name && !/^(?:https?:|urn:)/i.test(name) ? name.slice(0, 40) : '';
    },
    muzeDocumentsAuthorLabel(author) {
      const nickname =
        this.runtime.authorLabels?.get(author.id) ||
        (author.label !== author.id
          ? this.actions.muzeDocumentsNickname(author.label)
          : '');
      if (nickname) {
        return nickname;
      }
      let hash = 2166136261;
      for (const character of author.id || 'unknown') {
        hash = Math.imul(hash ^ character.codePointAt(0), 16777619) >>> 0;
      }
      const symbols = [
        '🦊',
        '🦉',
        '🐬',
        '🦋',
        '🌿',
        '🌻',
        '🍀',
        '🌙',
        '⭐',
        '🐢',
        '🐙',
        '🦩',
        '🐼',
        '🐳',
        '🐝',
        '🪶'
      ];
      return (
        symbols[hash % symbols.length] + symbols[(hash >>> 8) % symbols.length]
      );
    },
    muzeDocumentsProfileNickname(subject) {
      for (const predicate of [
        'http://xmlns.com/foaf/0.1/nick',
        'http://xmlns.com/foaf/0.1/givenName',
        'http://xmlns.com/foaf/0.1/firstName',
        'http://www.w3.org/2006/vcard/ns#given-name',
        'https://schema.org/givenName',
        'http://schema.org/givenName'
      ]) {
        const value = this.api.many(this.api.valueAt(subject, predicate))[0];
        const nickname = this.actions.muzeDocumentsNickname(
          typeof value === 'string' || value instanceof String ? value : ''
        );
        if (nickname) {
          return nickname;
        }
      }
      return this.actions.muzeDocumentsNickname(
        this.api.readProfile(subject).name
      );
    },
    async muzeDocumentsResolveAuthors(notes) {
      this.runtime.authorLookups ||= new Set();
      this.runtime.authorLabels ||= new Map();
      this.runtime.authorQueue ||= [];
      for (const author of notes.flatMap((note) => note.authors)) {
        if (
          !/^https?:/.test(author.id) ||
          author.label !== author.id ||
          this.runtime.authorLookups.has(author.id)
        ) {
          continue;
        }
        this.runtime.authorLookups.add(author.id);
        this.runtime.authorQueue.push({
          id: author.id,
          owner: this.runtime.owner
        });
      }
      if (this.runtime.authorBusy) {
        return;
      }
      this.runtime.authorBusy = true;
      try {
        while (this.runtime.authorQueue.length) {
          const { id, owner } = this.runtime.authorQueue.shift();
          if (owner !== this.runtime.owner) {
            continue;
          }
          try {
            const store = this.actions.muzeDocumentsStore(
              'author:' + id,
              owner
            );
            const cached = await store.load();
            let subject;
            const currentSession = this.runtime.host.session;
            if (currentSession?.webId === id && currentSession.profile) {
              subject = currentSession.profile;
            }
            else if (cached) {
              subject = oldm
                .context({})
                .parse(cached, id, 'text/turtle')
                .get(id);
            }
            else {
              const session = this.runtime.host.session;
              const client =
                session?.client ||
                this.api.createSolidMetroClient(id, {
                  oidc: false,
                  oldm: false
                });
              const read = () =>
                this.api.loadDocument(client, id, { redirect: 'error' });
              const profile = session
                ? await session.perform(read)
                : await read();
              if (owner !== this.runtime.owner) {
                continue;
              }
              await store.save(profile.source);
              subject = profile.graph.get(id);
            }
            const nickname = this.actions.muzeDocumentsProfileNickname(subject);
            if (nickname && owner === this.runtime.owner) {
              this.runtime.authorLabels.set(id, nickname);
              for (const note of this.runtime.notes.state.data) {
                note.author = note.authors.length
                  ? note.authors
                      .map((author) =>
                        this.actions.muzeDocumentsAuthorLabel(author)
                      )
                      .join(', ')
                  : 'Unknown author';
              }
            }
          }
          catch {
            /* A cached/generated avatar remains usable without the profile. */
          }
        }
      }
      finally {
        this.runtime.authorBusy = false;
      }
    },
    muzeDocumentsEmptyBody(body) {
      if (
        body.fragment &&
        this.api.validateFragment(body.fragment).text.trim()
      ) {
        return false;
      }
      return !this.api.DOMPurify.sanitize(body.html, {
        ALLOWED_TAGS: [],
        ALLOWED_ATTR: []
      })
        .replace(/&(?:nbsp|#0*160|#x0*a0);/gi, ' ')
        .trim();
    },
    muzeDocumentsActivateNotes(keys) {
      this.runtime.activeNoteKeys = keys;
      for (const note of this.runtime.notes.state.data) {
        note.appearance = {
          ...note.appearance,
          'data-active': keys.includes(note.key) ? '' : null
        };
      }
      requestAnimationFrame(() => this.actions.muzeDocumentsRevealNotes());
    },
    muzeDocumentsRevealNotes() {
      const keys = this.runtime.activeNoteKeys || [];
      const panel = this.container.querySelector('.muze-documents-notes');
      if (!keys.length || !panel.checkVisibility()) {
        return;
      }
      // SimplyFlow batches bindings; measure the card after its key is rendered.
      const card = [
        ...panel.querySelectorAll('[data-note-key][data-active]')
      ].find((item) => keys.includes(item.dataset.noteKey));
      if (!card) {
        return;
      }
      // The panel's content scrolls below its fixed header.
      const scroller = panel.querySelector('.solid-side-content');
      const bounds = scroller.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      if (box.top < bounds.top) {
        scroller.scrollTop += box.top - bounds.top;
      }
      else if (box.bottom > bounds.bottom) {
        scroller.scrollTop += box.bottom - bounds.bottom;
      }
    },
    muzeDocumentsCardClick(event) {
      if (
        event.target.closest(
          'a, button, input, select, textarea, summary, [contenteditable]'
        )
      ) {
        return;
      }
      const card = event.target.closest('[data-note-key]');
      if (card) {
        return this.commands.muzeDocumentsGoNote.call(
          this,
          card,
          card.dataset.noteKey
        );
      }
    },
    muzeDocumentsHitNotes(event) {
      const targets =
        event.type === 'pointerleave'
          ? []
          : this.runtime.highlightTargets || [];
      const keys = targets
        .filter((entry) =>
          entry.ranges.some((range) =>
            [...range.getClientRects()].some(
              (rect) =>
                event.clientX >= rect.left &&
                event.clientX <= rect.right &&
                event.clientY >= rect.top &&
                event.clientY <= rect.bottom
            )
          )
        )
        .map((entry) => entry.key);
      const hit = keys.join('|');
      if (
        hit !== this.runtime.lastHitKeys ||
        (keys.length && event.type !== 'pointermove')
      ) {
        this.actions.muzeDocumentsActivateNotes(keys);
      }
      this.runtime.lastHitKeys = hit;
    },
    // Layers are coloured like collections: lines on a metro map, never in
    // the accent colour. A layer keeps the colour it was given on this
    // device. The values are solid-design's accent colours (accents.css).
    muzeDocumentsLayerColour(group) {
      const palette = {
        teal: '#00aba9',
        amber: '#f0a30a',
        magenta: '#d80073',
        emerald: '#008a00',
        orange: '#fa6800',
        violet: '#aa00ff',
        crimson: '#a20025',
        lime: '#a4c400',
        indigo: '#6a00ff',
        brown: '#825a2c',
        olive: '#6d8764'
      };
      if (!palette[group.colour]) {
        const used = new Set(
          [...this.runtime.groups.values()].map((entry) => entry.colour)
        );
        const names = Object.keys(palette);
        group.colour =
          names.find((name) => !used.has(name)) ||
          names[this.runtime.groups.size % names.length];
      }
      return { name: group.colour, value: palette[group.colour] };
    },
    // Below 40rem the side panels lie over the pages (solid-design's
    // container query on .solid-sides).
    muzeDocumentsNarrow() {
      const layout = this.container.querySelector('.muze-documents-layout');
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      // Before the reader shows, the window is the best measure.
      return (layout.clientWidth || innerWidth) <= 40 * rem;
    },
    async muzeDocumentsShowSide(name, open, { focus = true } = {}) {
      const isNotes = name === 'notes';
      const panelKey = isNotes
        ? 'muzeDocumentsNotesPanel'
        : 'muzeDocumentsContentsPanel';
      const toggleKey = isNotes
        ? 'muzeDocumentsNotesToggle'
        : 'muzeDocumentsContentsToggle';
      const narrow = this.actions.muzeDocumentsNarrow();
      if (open && narrow) {
        // One panel at a time over the pages.
        this.actions.muzeDocumentsShowSide(isNotes ? 'contents' : 'notes', false, {
          focus: false
        });
      }
      const panel = this.container.querySelector(
        isNotes ? '.muze-documents-notes' : '.muze-documents-contents'
      );
      const hadFocus = panel.contains(document.activeElement);
      this.data[panelKey] = { hidden: open ? null : '' };
      this.data[toggleKey] = { 'aria-expanded': String(open) };
      if (open && isNotes) {
        this.actions.muzeDocumentsActivateNotes(
          this.runtime.activeNoteKeys || []
        );
      }
      if (open && !isNotes && this.runtime.contentsTab === 'pages') {
        this.actions.muzeDocumentsThumbnailRows();
        requestAnimationFrame(() =>
          this.actions.muzeDocumentsRenderThumbnails()
        );
      }
      if (!open && !isNotes) {
        this.runtime.pdf?.retainThumbnails();
      }
      if (!focus) {
        return;
      }
      await this.binding.whenIdle();
      if (open && narrow) {
        // Over the pages, the panel takes focus.
        panel
          .querySelector(
            '.solid-side-content :is(a[href], button, input, select, textarea)'
          )
          ?.focus();
      }
      else if (!open && hadFocus) {
        this.container
          .querySelector(
            '.muze-documents-tools [aria-controls="' + panel.id + '"]'
          )
          ?.focus();
      }
    },
    muzeDocumentsShowContentsTab(tab) {
      this.runtime.contentsTab = tab;
      const panels = {
        outline: ['muzeDocumentsOutlinePanel', 'muzeDocumentsOutlineTab'],
        pages: ['muzeDocumentsThumbnailsPanel', 'muzeDocumentsThumbnailsTab'],
        bookmarks: ['muzeDocumentsBookmarksPanel', 'muzeDocumentsBookmarksTab']
      };
      for (const [name, [panel, header]] of Object.entries(panels)) {
        this.data[panel] = { hidden: name === tab ? null : '' };
        this.data[header] = { 'aria-pressed': String(name === tab) };
      }
      if (tab === 'pages') {
        this.actions.muzeDocumentsThumbnailRows();
        requestAnimationFrame(() =>
          this.actions.muzeDocumentsRenderThumbnails()
        );
      }
      else {
        this.runtime.pdf?.retainThumbnails();
      }
    },
    muzeDocumentsRememberDesktopPanes() {
      this.runtime.desktopPanes = {
        contents: this.data.muzeDocumentsContentsPanel.hidden === null,
        notes: this.data.muzeDocumentsNotesPanel.hidden === null
      };
    },
    muzeDocumentsRestoreDesktopPanes() {
      const saved = this.runtime.desktopPanes;
      if (!saved) {
        return;
      }
      this.actions.muzeDocumentsShowSide('contents', saved.contents, {
        focus: false
      });
      this.actions.muzeDocumentsShowSide('notes', saved.notes, {
        focus: false
      });
    },
    muzeDocumentsHideSidebars() {
      const panels = this.container.querySelectorAll(
        '.muze-documents-contents, .muze-documents-notes'
      );
      if ([...panels].some((panel) => panel.contains(document.activeElement))) {
        this.container.querySelector('.muze-documents-paper-scroll').focus();
      }
      this.actions.muzeDocumentsShowSide('contents', false, { focus: false });
      if (!this.runtime.editing) {
        this.actions.muzeDocumentsShowSide('notes', false, { focus: false });
      }
    },
    muzeDocumentsSideKeys(event) {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        !this.actions.muzeDocumentsNarrow() ||
        event.target.closest('dialog, [popover], [data-note-editor]')
      ) {
        return;
      }
      const panel = event.target.closest(
        '.muze-documents-contents, .muze-documents-notes'
      );
      if (panel) {
        event.preventDefault();
        this.actions.muzeDocumentsShowSide(
          panel.matches('.muze-documents-notes') ? 'notes' : 'contents',
          false
        );
      }
    },
    // A tap on the dimmed pages (the layout's ::before) closes the panel.
    muzeDocumentsSideDim(event) {
      if (
        event.target === event.currentTarget &&
        this.actions.muzeDocumentsNarrow()
      ) {
        this.actions.muzeDocumentsHideSidebars();
      }
    },
    // Native popover menus close themselves on outside clicks; a command in
    // a menu closes its menu and returns focus to the menu's button.
    muzeDocumentsCloseMenus(trigger = '') {
      for (const menu of this.container.querySelectorAll(
        '.solid-menu:popover-open'
      )) {
        menu.hidePopover();
      }
      if (trigger) {
        this.container.querySelector(trigger)?.focus();
      }
    },
    muzeDocumentsKeepSelection(event) {
      event.preventDefault();
    },
    muzeDocumentsShowSelectionBar(range) {
      const bar = this.container.querySelector('.muze-documents-selection-bar');
      if (!bar.matches(':popover-open')) {
        bar.showPopover();
      }
      this.data.muzeDocumentsSelectionBar = {
        style: this.actions.solidToolbarPlacement(
          bar,
          range.getBoundingClientRect()
        )
      };
    },
    muzeDocumentsHideSelectionBar() {
      const bar = this.container.querySelector('.muze-documents-selection-bar');
      if (bar?.matches(':popover-open')) {
        bar.hidePopover();
      }
    },

    muzeDocumentsThumbnailRows() {
      const count = this.runtime.pdf?.document.numPages || 0;
      // Pages with a match for find are marked at their edge.
      const hits = new Set(
        (this.runtime.findMatches || []).map((match) => match.page)
      );
      // Change existing rows in place, so drawn thumbnails stay.
      if (this.data.muzeDocumentsThumbnails.length === count && count) {
        for (const row of this.data.muzeDocumentsThumbnails) {
          row.attributes['aria-label'] =
            'Page ' + row.page + (hits.has(row.page) ? ', found' : '');
          row.attributes['aria-current'] =
            this.runtime.page === row.page ? 'true' : null;
          row.attributes['data-hit'] = hits.has(row.page) ? '' : null;
        }
        return;
      }
      this.data.muzeDocumentsThumbnails = Array.from(
        { length: count },
        (_, index) => ({
          page: index + 1,
          attributes: {
            'aria-label':
              'Page ' + (index + 1) + (hits.has(index + 1) ? ', found' : ''),
            'aria-current': this.runtime.page === index + 1 ? 'true' : null,
            'data-thumbnail-page': String(index + 1),
            'data-hit': hits.has(index + 1) ? '' : null
          }
        })
      );
    },
    // Draws the previews near the visible part of the pages panel. One
    // pass runs at a time; a request during a pass asks for one more pass,
    // and every caller waits until the passes are done.
    muzeDocumentsRenderThumbnails() {
      if (this.runtime.thumbnailRendering) {
        this.runtime.thumbnailAgain = true;
        return this.runtime.thumbnailRendering;
      }
      this.runtime.thumbnailRendering = (async () => {
        do {
          this.runtime.thumbnailAgain = false;
          await this.actions.muzeDocumentsDrawThumbnails();
        } while (this.runtime.thumbnailAgain);
      })().finally(() => {
        this.runtime.thumbnailRendering = null;
      });
      return this.runtime.thumbnailRendering;
    },
    async muzeDocumentsDrawThumbnails() {
      const pdf = this.runtime.pdf;
      if (
        !pdf ||
        this.data.muzeDocumentsThumbnailsPanel.hidden !== null ||
        this.data.muzeDocumentsContentsPanel.hidden !== null
      ) {
        return;
      }
      try {
        // Rows just set (a document that has loaded) are not in the panel
        // until SimplyFlow has rendered them.
        await this.binding.whenIdle();
        const panel = this.container.querySelector(
          '.muze-documents-contents-content'
        );
        const bounds = panel.getBoundingClientRect();
        const nearby = [
          ...panel.querySelectorAll('[data-thumbnail-page]')
        ].filter((button) => {
          const rect = button.getBoundingClientRect();
          return (
            rect.bottom > bounds.top - 180 && rect.top < bounds.bottom + 180
          );
        });
        pdf.retainThumbnails(
          new Set(nearby.map((button) => Number(button.dataset.thumbnailPage)))
        );
        // First give each preview box its page's shape (the design's card
        // ratio), so a landscape page gets a landscape box. Shapes change
        // the panel's layout, so draw only once they are all in place.
        let reshaped = false;
        for (const button of nearby) {
          const number = Number(button.dataset.thumbnailPage);
          await pdf.measure(number);
          const page = pdf.pageDimensions(number, this.runtime.rotation);
          const row = this.data.muzeDocumentsThumbnails[number - 1];
          const shape = '--solid-card-ratio: ' +
            (page.width / page.height).toFixed(4);
          if (row && row.attributes.style !== shape) {
            row.attributes.style = shape;
            reshaped = true;
          }
        }
        if (reshaped) {
          await this.binding.whenIdle();
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        for (const button of nearby) {
          if (
            pdf !== this.runtime.pdf ||
            this.data.muzeDocumentsThumbnailsPanel.hidden !== null ||
            this.data.muzeDocumentsContentsPanel.hidden !== null
          ) {
            break;
          }
          // The drawn page fills its box.
          const box = button.querySelector('.muze-documents-thumb');
          await pdf.thumbnail(
            button.querySelector('canvas'),
            Number(button.dataset.thumbnailPage),
            {
              width: box.clientWidth,
              height: box.clientHeight,
              rotation: this.runtime.rotation
            }
          );
        }
      }
      catch (error) {
        this.data.muzeDocumentsStatus = error.message;
      }
    },

    muzeDocumentsNoteSelection() {
      // Selected PDF text offers highlight and comment beside it.
      const selection = getSelection();
      const inPaper =
        selection?.rangeCount &&
        !selection.isCollapsed &&
        selection.anchorNode?.parentElement?.closest('.muze-documents-paper');
      if (inPaper && !this.runtime.preview && this.runtime.pdf?.selection()) {
        const range = selection.getRangeAt(0);
        const bounds = range.getBoundingClientRect();
        this.actions.muzeDocumentsHitNotes({
          clientX: bounds.left + 1,
          clientY: bounds.top + bounds.height / 2
        });
        this.actions.muzeDocumentsShowSelectionBar(range);
      }
      else if (
        !this.container
          .querySelector('.muze-documents-selection-bar')
          .contains(document.activeElement)
      ) {
        this.actions.muzeDocumentsHideSelectionBar();
      }
      const editor = this.runtime.noteEditor?.editor;
      if (!editor || !this.runtime.editing) {
        return;
      }
      const range = editor.getSelection();
      if (range) {
        this.runtime.noteRange = range;
      }
      const selected = this.runtime.noteRange;
      const rangeKey = selected ? selected.start + ':' + selected.end : '';
      const visible =
        selected?.end > selected?.start &&
        rangeKey !== this.runtime.noteDismissedRange;
      this.data.muzeDocumentsFormatting = {
        ...this.data.muzeDocumentsFormatting,
        hidden: visible ? null : ''
      };
      for (const [name, command] of [
        ['Bold', 'strong'],
        ['Italic', 'em']
      ]) {
        this.data['muzeDocuments' + name] = {
          'aria-pressed': String(
            Boolean(selected && editor.getCommandState(command, selected.start))
          )
        };
      }
      requestAnimationFrame(() => this.actions.muzeDocumentsNotePosition());
    },
    muzeDocumentsNotePosition() {
      if (
        !this.runtime.noteEditor ||
        !this.runtime.editing ||
        this.data.muzeDocumentsFormatting.hidden !== null
      ) {
        return;
      }
      const toolbar = this.container.querySelector('[data-note-formatting]');
      const editor = this.runtime.noteEditor.editor;
      const anchor = editor.getCaretClientRect(this.runtime.noteRange.start);
      if (!anchor) {
        return;
      }
      this.data.muzeDocumentsFormatting = {
        ...this.data.muzeDocumentsFormatting,
        style: this.actions.solidToolbarPlacement(toolbar, anchor)
      };
    },
    muzeDocumentsNoteGuard(event) {
      const editor = this.runtime.noteEditor?.editor;
      if (
        !editor ||
        !this.runtime.editing ||
        event.target.closest('[data-document-dialog="annotation-link"]')
      ) {
        return;
      }
      if (
        event.type === 'pointerdown' &&
        event.target.closest('[data-note-formatting] button')
      ) {
        event.preventDefault();
      }
      if (
        event.type === 'click' &&
        event.target.closest('[data-note-editor] a')
      ) {
        event.preventDefault();
      }
      if (
        event.type !== 'keydown' ||
        event.isComposing ||
        editor.isComposing()
      ) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) {
          this.commands.muzeDocumentsSaveNote.call(this);
        }
        return;
      }
      if (
        event.key === 'Escape' &&
        this.data.muzeDocumentsFormatting.hidden !== null &&
        event.target.closest('[data-note-composer]')
      ) {
        // Escape leaves the note, keeping unsaved words on this device.
        event.preventDefault();
        event.stopPropagation();
        this.commands.muzeDocumentsCloseNote.call(this);
      }
      else if (
        event.key === 'Escape' &&
        this.data.muzeDocumentsFormatting.hidden === null
      ) {
        event.preventDefault();
        event.stopPropagation();
        const range = this.runtime.noteRange;
        this.runtime.noteDismissedRange = range.start + ':' + range.end;
        this.data.muzeDocumentsFormatting = { hidden: '' };
        editor.focus(range.start, range.end);
      }
      else if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k' &&
        event.target.closest('[data-note-editor]')
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.actions.muzeDocumentsNoteSelection();
        this.commands.muzeDocumentsLink.call(this);
      }
    },
    async muzeDocumentsSaveGroup(group, folder = '') {
      if (!group) {
        throw new Error('documents: Select an annotation group first.');
      }
      if (this.runtime.saving) {
        throw new Error('documents: Wait for the current group save.');
      }
      const session = this.runtime.host.requireSession();
      this.runtime.saving = true;
      try {
        if (folder) {
          await this.api.createGroupDestination(session, group, folder);
        }
        await this.actions.muzeDocumentsPersist(group);
        await this.api.saveGroup(session, group);
        await this.actions.muzeDocumentsPersist(group);
        if (group === this.runtime.group) {
          this.data.muzeDocumentsGroupStatus =
            'Group saved to ' + group.remote.url;
        }
      }
      finally {
        this.runtime.saving = false;
      }
    },
    async muzeDocumentsInitialize() {
      const host = this.runtime.host;
      this.runtime.generation = 0;
      this.eventBindings.start();
      host.capabilityBroker = new this.api.WorkspaceBroker({
        resolveProvider: (capability) =>
          capability === editCapability
            ? host.preferences.noteBodyProvider?.url || location.href
            : undefined
      });
      const list = simply.model({
        data: [],
        options: {
          document: '',
          visible: [],
          hidden: [],
          scope: 'all',
          search: ''
        }
      });
      list.addEffect(simply.model.sort({ sortBy: 'page', direction: 'asc' }));
      list.addEffect(function (input) {
        return simply.effect(() =>
          input.current.filter(
            (note) =>
              note.document === this.state.options.document &&
              !this.state.options.hidden.includes(note.groupId) &&
              (this.state.options.scope === 'all' ||
                this.state.options.visible.includes(note.key)) &&
              (!this.state.options.search ||
                [note.searchText, note.author, note.groupName]
                  .join(' ')
                  .toLowerCase()
                  .includes(this.state.options.search))
          )
        );
      });
      this.runtime.notes = list;
      const groups = simply.model({ data: [], options: { document: '' } });
      groups.addEffect(function (input) {
        return simply.effect(() =>
          input.current.filter(
            (group) => group.document === this.state.options.document
          )
        );
      });
      this.runtime.groupList = groups;
      this.runtime.panelToggleEffect = simply.effect(() => {
        this.data.muzeDocumentsNotesToggle = {
          'aria-expanded': String(
            this.data.muzeDocumentsNotesPanel.hidden === null
          )
        };
      });
      this.runtime.notesEffect = simply.effect(() => {
        this.data.muzeDocumentsNotes = list.view.current;
        this.data.muzeDocumentsNotesEmpty = list.view.current.length
          ? ''
          : list.state.options.search
            ? 'No notes match this search.'
            : list.state.options.scope === 'all'
              ? 'No notes on this document yet. Select text to highlight ' +
                'or comment on it, or use note on this page under more.'
              : 'No notes on the pages in view.';
        this.actions.muzeDocumentsResolveAuthors(list.view.current);
      });
      let width = 0;
      this.runtime.resizeObserver = new ResizeObserver(([entry]) => {
        const nextWidth = Math.round(entry.contentRect.width);
        if (nextWidth > 0 && nextWidth !== width) {
          width = nextWidth;
          const narrow = this.actions.muzeDocumentsNarrow();
          if (narrow && !this.runtime.narrowReader) {
            this.actions.muzeDocumentsRememberDesktopPanes();
            this.actions.muzeDocumentsHideSidebars();
          }
          else if (!narrow && this.runtime.narrowReader) {
            this.actions.muzeDocumentsRestoreDesktopPanes();
          }
          this.runtime.narrowReader = narrow;
          // The pages follow the room, as the window or a side panel
          // changes it, and keep the reading position. (One or two at a
          // time follow it through muzeDocumentsResizePaged.)
          const room = this.container.querySelector(
            '.muze-documents-paper-scroll'
          ).clientWidth;
          const needsResize =
            this.runtime.readingMode === 'continuous' &&
            room !== this.runtime.layoutRoom;
          if (needsResize && this.runtime.readerReady) {
            const position = this.actions.muzeDocumentsCapturePosition();
            host.run(() =>
              this.actions.muzeDocumentsShow(
                position?.page || this.runtime.page,
                position?.fraction || 0
              )
            );
          }
        }
      });
      // The pages' room changes with the window and as side panels open.
      this.runtime.resizeObserver.observe(
        this.container.querySelector('.muze-documents-paper-frame')
      );
      // A scroll bar that appears once the pages are in takes room from
      // them without changing the frame's size, so a page fitted before
      // would run under the scroll bar. Fit the pages again when they lose
      // room. Only shrinking counts: narrower pages could otherwise lose the
      // scroll bar again and switch back and forth.
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      this.runtime.scrollRoomObserver = new ResizeObserver(() =>
        this.actions.muzeDocumentsCheckRoom()
      );
      this.runtime.scrollRoomObserver.observe(scroller);
      host.manage({
        capabilities: [
          viewCapability,
          editCapability,
          'https://vocab.muze.nl/capabilities/view-pdf'
        ],
        canClose: async () => {
          try {
            await this.actions.muzeDocumentsFlushReader();
            await this.runtime.pending;
          }
          catch {
            return { allowed: false };
          }
          return {
            allowed:
              !this.runtime.editing &&
              !this.runtime.saving &&
              !this.runtime.persistFailed
          };
        },
        onRequest: (request) => this.actions.muzeDocumentsRequest(request),
        onView: async (input) => {
          if (input.generation !== this.runtime.viewGeneration) {
            throw new Error('documents: Retired view generation.');
          }
          if (input.operation === 'prepare') {
            await this.actions.muzeDocumentsFlushReader();
            await this.runtime.pending;
            if (
              this.runtime.editing ||
              this.runtime.saving ||
              this.runtime.persistFailed
            ) {
              return { allowed: false };
            }
            this.runtime.frozen = true;
            this.runtime.generation += 1;
            this.runtime.loading?.abort();
            this.data.muzeDocumentsReader = { hidden: null, inert: '' };
            return { allowed: true, frozen: true };
          }
          if (this.runtime.frozen) {
            throw new Error('documents: This view is prepared for removal.');
          }
          if (input.operation === 'refresh') {
            await this.actions.muzeDocumentsLoad(this.runtime.document);
            return { ready: true };
          }
          if (input.operation === 'update') {
            return { revision: input.revision };
          }
          throw new Error('documents: Unsupported view operation.');
        },
        onCancel: () => this.runtime.loading?.abort()
      });
      host.beforeAccountLeave = async () => {
        await this.actions.muzeDocumentsFlushReader();
        await this.runtime.pending;
        if (
          this.runtime.editing ||
          this.runtime.saving ||
          this.runtime.persistFailed
        ) {
          throw new Error(
            'documents: Finish or preserve the annotation edit first.'
          );
        }
      };
      host.onConnect = () => this.actions.muzeDocumentsAccount();
      await host.ready;
      await this.actions.muzeDocumentsAccount();
      if (!host.task && host.launch?.resource) {
        await host.run(() =>
          this.actions.muzeDocumentsLoad(host.launch.resource)
        );
      }
      else if (!host.task) {
        this.data.muzeDocumentsEmpty = { hidden: null };
        this.data.muzeDocumentsReader = { hidden: '', inert: '' };
      }
    },
    async muzeDocumentsAccount() {
      this.runtime.loading?.abort();
      this.runtime.generation += 1;
      if (
        this.runtime.owner !== undefined &&
        this.runtime.owner !== (this.runtime.host.selectedWebId || '')
      ) {
        await this.runtime.pdf?.dispose();
        this.runtime.pdf = null;
        this.runtime.bytes = null;
        this.runtime.document = '';
        this.runtime.digest = '';
        this.runtime.readerReady = false;
        this.runtime.positioning = false;
        this.runtime.viewportToken = (this.runtime.viewportToken || 0) + 1;
        this.data.muzeDocumentsPreviousTurn.hidden = '';
        this.data.muzeDocumentsNextTurn.hidden = '';
        this.data.muzeDocumentsPages = [];
        this.data.muzeDocumentsOutline = [];
        this.data.muzeDocumentsOutlineEmpty = { hidden: null };
        this.data.muzeDocumentsLocation = '';
        this.data.muzeDocumentsLocationShort = '';
        this.actions.muzeDocumentsSetTitle('');
        CSS.highlights?.delete('muze-document-notes');
      }
      const owner = this.runtime.host.selectedWebId || '';
      if (!this.runtime.readerState || owner !== this.runtime.owner) {
        if (this.runtime.bookmarks) {
          this.runtime.bookmarks.state.data = [];
        }
        this.actions.muzeDocumentsClearFind();
        this.runtime.readerState = new this.api.ReaderState(
          this.api.local.indexedDB('solid-document-reader', {
            key: owner + '\nreader'
          }),
          owner
        );
        this.runtime.readerPosition = null;
        this.actions.muzeDocumentsApplySettings(
          await this.runtime.readerState.read()
        );
      }
      if (this.runtime.owner !== owner) {
        this.runtime.authorLabels = new Map();
        this.runtime.authorLookups = new Set();
        this.runtime.authorQueue = [];
      }
      await this.actions.muzeDocumentsBookmarks();
      this.runtime.owner = owner;
      this.runtime.notes.state.data = [];
      this.runtime.notes.state.options.visible = [];
      this.runtime.groups.clear();
      this.runtime.group = null;
      const source = this.api.local.indexedDB('solid-document-annotations', {
        key: this.runtime.owner + '\nindex'
      });
      this.runtime.indexSource = source;
      this.runtime.index = new this.api.StateGraph((await source.load()) || '');
      const root = this.api.named('urn:muze:documents:index');
      // Each layer loads on its own: one that cannot be read is listed with
      // its problem, and the others stay usable.
      this.runtime.layerProblems = [];
      this.data.muzeDocumentsNotesLoading = { hidden: null };
      try {
        for (const entry of this.runtime.index.values(
          root,
          this.api.doc + 'group'
        )) {
          try {
            const group = await this.actions.muzeDocumentsReadGroup(entry);
            if (group) {
              this.runtime.groups.set(group.cacheId, group);
            }
          }
          catch (error) {
            this.runtime.layerProblems.push({
              id: entry.id,
              document: this.runtime.index.one(
                entry,
                this.api.doc + 'document',
                'iri'
              )?.id,
              title: "A layer didn't load",
              text:
                error.message.replace(/^documents[^:]*: /, '') +
                ' Its notes are kept on this device as they were.'
            });
          }
        }
      }
      finally {
        this.data.muzeDocumentsNotesLoading = { hidden: '' };
      }
      this.actions.muzeDocumentsRefresh();
    },
    async muzeDocumentsReadGroup(entry) {
      const index = this.runtime.index;
      const doc = this.api.doc;
      const saved = await this.actions.muzeDocumentsStore(entry.id).load();
      if (!saved) {
        return null;
      }
      const group = new this.api.AnnotationGroup(saved);
      const flag = (name) =>
        index.one(entry, doc + name, 'boolean')?.value === 'true';
      group.external = flag('external');
      group.allowWriting = flag('allowWriting');
      group.hidden = flag('hidden');
      group.colour = index.one(entry, doc + 'colour', 'string')?.value;
      group.cacheId = entry.id;
      group.localBase = saved;
      group.localConflict = flag('conflictDraft');
      const remote = index.one(entry, doc + 'resource', 'iri');
      if (remote) {
        group.owner = this.runtime.owner;
        group.remote = {
          url: remote.id,
          missing: flag('pendingCreation'),
          etag: index.one(entry, doc + 'etag', 'string')?.value,
          source:
            (await this.actions
              .muzeDocumentsStore('baseline:' + entry.id)
              .load()) || undefined
        };
      }
      return group;
    },
    muzeDocumentsStore(id, owner = this.runtime.owner) {
      return this.api.local.indexedDB('solid-document-annotations', {
        key: owner + '\n' + id
      });
    },
    async muzeDocumentsPersist(group = this.runtime.group) {
      if (!group) {
        return;
      }
      const turtle = group.write();
      let cacheId = group.cacheId || group.root.id;
      let store = this.actions.muzeDocumentsStore(cacheId);
      const owner = this.runtime.owner;
      const indexSource = this.runtime.indexSource;
      const write = async () => {
        const current = await store.load();
        if (owner !== this.runtime.owner) {
          throw new Error('documents: Account changed before preservation.');
        }
        if (current && current !== group.localBase && current !== turtle) {
          // Preserve both versions durably; a recovery copy is not permission
          // to overwrite the other tab's version or publish a resolved merge.
          const otherVersion = new this.api.AnnotationGroup(current);
          otherVersion.cacheId = cacheId;
          otherVersion.localBase = current;
          this.runtime.groups.set(cacheId, otherVersion);
          cacheId = 'urn:uuid:' + crypto.randomUUID();
          store = this.actions.muzeDocumentsStore(cacheId, owner);
          group.cacheId = cacheId;
          group.localConflict = true;
          this.runtime.groups.set(cacheId, group);
        }
        await store.save(turtle);
        group.localBase = turtle;
        const root = this.api.named('urn:muze:documents:index');
        const entry = this.api.named(cacheId);
        const index = new this.api.StateGraph((await indexSource.load()) || '');
        index.add(root, this.api.doc + 'group', entry);
        index.set(
          entry,
          this.api.doc + 'colour',
          this.api.literal(this.actions.muzeDocumentsLayerColour(group).name)
        );
        index.set(
          entry,
          this.api.doc + 'hidden',
          this.api.literal(Boolean(group.hidden), this.api.xsd + 'boolean')
        );
        index.set(
          entry,
          this.api.doc + 'external',
          this.api.literal(Boolean(group.external), this.api.xsd + 'boolean')
        );
        index.set(
          entry,
          this.api.doc + 'allowWriting',
          this.api.literal(
            Boolean(group.allowWriting),
            this.api.xsd + 'boolean'
          )
        );
        index.set(
          entry,
          this.api.doc + 'conflictDraft',
          this.api.literal(
            Boolean(group.localConflict),
            this.api.xsd + 'boolean'
          )
        );
        index.set(
          entry,
          this.api.doc + 'document',
          group.graph.one(group.root, this.api.doc + 'document', 'iri', true)
        );
        if (group.remote) {
          index.set(
            entry,
            this.api.doc + 'resource',
            this.api.named(group.remote.url)
          );
          index.set(
            entry,
            this.api.doc + 'pendingCreation',
            this.api.literal(
              Boolean(group.remote.missing),
              this.api.xsd + 'boolean'
            )
          );
          index.set(
            entry,
            this.api.doc + 'etag',
            this.api.literal(group.remote.etag || '')
          );
          if (group.remote.source !== undefined) {
            await this.actions
              .muzeDocumentsStore('baseline:' + cacheId, owner)
              .save(group.remote.source);
          }
        }
        await indexSource.save(index.write());
      };
      this.runtime.pending = (this.runtime.pending || Promise.resolve())
        .catch(() => {})
        .then(async () => {
          if (owner !== this.runtime.owner) {
            throw new Error('documents: Account changed before preservation.');
          }
          if (!navigator.locks) {
            throw new Error(
              'documents: This browser cannot safely coordinate local edits. Export your group.'
            );
          }
          await navigator.locks.request('muze-documents:' + owner, write);
        });
      try {
        await this.runtime.pending;
        group.persistFailed = false;
        this.runtime.persistFailed = [...this.runtime.groups.values()].some(
          (entry) => entry.persistFailed
        );
        this.data.muzeDocumentsGroupStatus =
          'Saved on this device. Pod publication is separate.';
        if (group.localConflict) {
          this.data.muzeDocumentsGroupStatus =
            'Another tab changed this group. Your draft is saved separately on this device; export it to resolve later.';
        }
      }
      catch (error) {
        group.persistFailed = true;
        this.runtime.persistFailed = true;
        this.data.muzeDocumentsGroupStatus = error.message;
        throw error;
      }
    },
    async muzeDocumentsChange(event) {
      try {
        if (event.target.matches('[data-document-file]')) {
          const file = event.target.files[0];
          if (file) {
            if (file.size > 32 * 1024 * 1024) {
              throw new Error('documents: The PDF exceeds the 32 MiB limit.');
            }
            await this.actions.muzeDocumentsLoad(
              '',
              new Uint8Array(await file.arrayBuffer()),
              file.name
            );
          }
        }
        if (event.target.matches('[data-note-destination]')) {
          this.actions.muzeDocumentsComposerHint(
            this.runtime.groups.get(event.target.value)
          );
        }
        if (event.target.matches('[data-document-group]')) {
          this.runtime.group = this.runtime.groups.get(event.target.value);
          this.actions.muzeDocumentsRefresh();
        }
        if (event.target.matches('[data-group-file]')) {
          const file = event.target.files[0];
          if (file) {
            const group = new this.api.AnnotationGroup(await file.text());
            const source = group.graph.one(
              group.root,
              this.api.doc + 'document',
              'iri',
              true
            );
            if (source.id !== this.runtime.document) {
              throw new Error(
                'documents: This file belongs to a different PDF.'
              );
            }
            if (this.runtime.groups.has(group.root.id)) {
              throw new Error(
                'documents: This group is already present. Import will not overwrite it.'
              );
            }
            await this.actions.muzeDocumentsAttachGroup(group);
          }
        }
      }
      catch (error) {
        this.data.muzeDocumentsStatus = error.message;
      }
    },
    async muzeDocumentsAttachGroup(group) {
      if (
        [...this.runtime.groups.values()].some(
          (loaded) => loaded.root.id === group.root.id
        )
      ) {
        throw new Error(
          'documents: This group is already loaded; existing edits are retained.'
        );
      }
      group.external = true;
      group.allowWriting = false;
      this.runtime.groups.set(group.root.id, group);
      await this.actions.muzeDocumentsPersist(group);
      this.actions.muzeDocumentsRefresh();
    },
    // The header says where the document is and its name, as Viewer does;
    // "show in files" leads to it. Inside Files the host shows both.
    muzeDocumentsSetTitle(url, fallbackName = '') {
      const remote = /^https?:/.test(url || '');
      const folder = remote ? this.api.parentContainer(url) : '';
      this.data.muzeDocumentsShowInFiles = { hidden: remote ? null : '' };
      this.data.muzeDocumentsFilesLink = {
        href: remote
          ? this.api.writeFragmentRoute(
              new URL('../files/', location.href).href,
              { folder, file: url }
            )
          : null
      };
      if (this.runtime.host.task) {
        return;
      }
      const decode = (value) => {
        try {
          return decodeURIComponent(value);
        }
        catch {
          return value;
        }
      };
      let name = fallbackName;
      if (!name && url) {
        try {
          const segment = new URL(url, location.href).pathname
            .split('/')
            .filter(Boolean)
            .pop();
          name = segment ? decode(segment) : '';
        }
        catch {
          name = '';
        }
      }
      const place = remote
        ? [
            new URL(folder).host,
            ...new URL(folder).pathname.split('/').filter(Boolean).map(decode)
          ].join(' / ')
        : url || fallbackName
          ? 'on this device'
          : '';
      const title = name || 'Documents';
      document.title = name ? name + ' · Documents' : 'Documents';
      // The reader shows them above the pages; the suite header shows them
      // when there are no pages, such as for a file Documents cannot show.
      this.data.muzeDocumentsTitle = name;
      this.data.muzeDocumentsContext = place ? 'Documents · ' + place : '';
      if (this.runtime.host.view?.data) {
        this.runtime.host.view.data.muzeSolidUiTitle = title;
        this.runtime.host.view.data.muzeSolidUiContext = place
          ? 'Documents · ' + place
          : '';
      }
    },
    // opened: called once the PDF is open and its pages are known, before
    // they are laid out and drawn (see muzeDocumentsRequest).
    async muzeDocumentsLoad(url, localBytes, localName = '', { opened } = {}) {
      if (this.runtime.frozen) {
        throw new Error('documents: This view is prepared for removal.');
      }
      if (this.runtime.editing) {
        throw new Error('documents: Finish the annotation edit first.');
      }
      await this.actions.muzeDocumentsFlushReader();
      await this.runtime.pending;
      this.runtime.loading?.abort();
      const controller = new AbortController();
      this.runtime.loading = controller;
      const generation = ++this.runtime.generation;
      this.data.muzeDocumentsLoading = { hidden: null };
      this.data.muzeDocumentsEmpty = { hidden: '' };
      this.data.muzeDocumentsStatus = 'Loading PDF…';
      try {
        const engine = await import('../../pdf.js');
        const host = this.runtime.host;
        const client =
          host.session?.client ||
          this.api.createSolidMetroClient(url || location.href, {
            oidc: false,
            oldm: false
          });
        const read = () =>
          engine.readPdfBytes(client, url, {
            signal: controller.signal,
            progress: (size) => {
              this.data.muzeDocumentsStatus =
                'Loaded ' + Math.round(size / 1024) + ' KiB…';
            }
          });
        const bytes =
          localBytes ||
          (host.session ? await host.session.perform(read) : await read());
        const digest = [
          ...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
        ]
          .map((value) => value.toString(16).padStart(2, '0'))
          .join('');
        let pdf;
        try {
          pdf = await engine.openPdf(bytes, { signal: controller.signal });
        }
        catch (error) {
          if (controller.signal.aborted || error.name === 'AbortError') {
            throw error;
          }
          // Inside Files, Files says it cannot preview the file; its own
          // pane already offers the other ways to open it.
          if (this.runtime.preview) {
            throw new Error('documents: This file is not a readable PDF.');
          }
          // The bytes arrived but are not a PDF this reader can show.
          this.actions.muzeDocumentsShowUnsupported(url, localName);
          return;
        }
        if (
          generation !== this.runtime.generation ||
          controller.signal.aborted
        ) {
          await pdf.dispose();
          return;
        }
        this.actions.muzeDocumentsClearFind();
        this.runtime.readerReady = false;
        this.runtime.viewportToken = (this.runtime.viewportToken || 0) + 1;
        await this.runtime.pdf?.dispose();
        this.runtime.pdf = pdf;
        this.runtime.layoutKey = '';
        this.data.muzeDocumentsPages = Array.from(
          { length: pdf.document.numPages },
          (_unused, index) => ({
            id: index + 1,
            attributes: {
              'data-pdf-page': String(index + 1),
              'aria-label': 'Page ' + (index + 1),
              style: ''
            },
            markers: []
          })
        );
        this.runtime.bytes = bytes;
        this.runtime.fileName = localName || '';
        this.data.muzeDocumentsUnsupported = { hidden: '' };
        this.data.muzeDocumentsReader = { hidden: null, inert: null };
        this.runtime.document = url || 'urn:sha256:' + digest;
        this.runtime.digest = digest;
        this.actions.muzeDocumentsSetTitle(url, localName);
        if (this.runtime.bookmarks?.state.options.document) {
          this.runtime.bookmarks.state.options.document = this.runtime.document;
        }
        this.runtime.group = null;
        const savedReader = await this.runtime.readerState.read(
          this.runtime.document,
          digest
        );
        this.actions.muzeDocumentsApplySettings(savedReader);
        this.runtime.readerPosition = null;
        this.runtime.rotation = 0;
        await this.actions.solidCloseDialog(
          this.container.querySelector('[data-document-dialog="open"]')
        );
        this.data.muzeDocumentsOutline = await pdf.outline();
        this.actions.muzeDocumentsThumbnailRows();
        if (
          this.data.muzeDocumentsContentsPanel.hidden === null &&
          this.runtime.contentsTab === 'pages'
        ) {
          requestAnimationFrame(() =>
            this.actions.muzeDocumentsRenderThumbnails()
          );
        }
        this.data.muzeDocumentsOutlineEmpty = {
          hidden: this.data.muzeDocumentsOutline.length ? '' : null
        };
        this.data.muzeDocumentsLoading = { hidden: '' };
        this.data.muzeDocumentsStatus = '';
        await opened?.();
        await this.binding.whenIdle();
        await this.actions.muzeDocumentsShow(
          savedReader.position?.page || 1,
          savedReader.position?.fraction || 0
        );
        this.actions.muzeDocumentsRefresh();
      }
      finally {
        if (generation === this.runtime.generation) {
          this.data.muzeDocumentsLoading = { hidden: '' };
          // A failed first load leaves the way to open another.
          if (
            !this.runtime.pdf &&
            !this.runtime.host.task &&
            this.data.muzeDocumentsUnsupported.hidden !== null
          ) {
            this.data.muzeDocumentsEmpty = { hidden: null };
          }
        }
      }
    },
    muzeDocumentsShowUnsupported(url, localName) {
      const name =
        localName ||
        decodeURIComponent(
          new URL(url || location.href).pathname.split('/').pop() || ''
        ) ||
        'This file';
      this.actions.muzeDocumentsSetTitle(url, localName);
      this.data.muzeDocumentsStatus = '';
      this.data.muzeDocumentsReader = { hidden: '', inert: '' };
      this.data.muzeDocumentsUnsupported = { hidden: null };
      this.data.muzeDocumentsUnsupportedText =
        name +
        ' is not a PDF that Documents can read. Another app may show it.';
      this.data.muzeDocumentsUnsupportedFiles = {
        href: this.data.muzeDocumentsFilesLink.href,
        hidden: this.data.muzeDocumentsFilesLink.href ? null : ''
      };
    },
    muzeDocumentsApplySettings(settings) {
      // Inside Files, Documents is a light viewer: pages one below the
      // other at the pane's width, without panels. Its settings stay as the
      // reader left them.
      const preview = this.runtime.preview;
      this.runtime.readingMode = preview
        ? 'continuous'
        : settings.mode || 'continuous';
      this.runtime.size = preview ? 'width' : settings.size || 'width';
      this.runtime.zoom = preview ? 1 : settings.zoom;
      this.data.muzeDocumentsReadingMode = this.runtime.readingMode;
      this.actions.muzeDocumentsReadingChoices();
      this.actions.muzeDocumentsShowContentsTab(settings.contentsTab || 'outline');
      const narrow = this.actions.muzeDocumentsNarrow();
      const contents = !preview && settings.contentsOpen;
      const notes = !preview && settings.annotationsOpen;
      this.runtime.desktopPanes = { contents, notes };
      this.actions.muzeDocumentsShowSide('contents', contents && !narrow, {
        focus: false
      });
      this.actions.muzeDocumentsShowSide('notes', notes && !narrow, {
        focus: false
      });
    },
    // The document's header sits above the pages inside the reader, so
    // the pages start this far down the scrolling area.
    muzeDocumentsHeadRoom() {
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const pages = scroller.querySelector('.muze-documents-pages');
      return (
        pages.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        parseFloat(getComputedStyle(scroller).paddingBlockStart)
      );
    },
    // The title stays stuck at the top while the pages scroll under it, so
    // a page brought to the top starts just below it.
    muzeDocumentsStuckTitle() {
      const head = this.container.querySelector('.muze-documents-head');
      if (!head.offsetHeight) {
        return 0;
      }
      // The negative sticky top is the part that scrolls away.
      return head.offsetHeight + parseFloat(getComputedStyle(head).top);
    },
    muzeDocumentsCapturePosition() {
      if (!this.runtime.readerReady || !this.runtime.pdf) {
        return null;
      }
      const page = this.runtime.page;
      const slot = this.container.querySelector(
        '[data-pdf-page="' + page + '"]'
      );
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      if (!slot?.offsetHeight) {
        return null;
      }
      // Removing the loading status can make the paper viewport taller after
      // restoration. The browser then clamps scrollTop to its new maximum.
      const anchor = Math.min(
        this.runtime.pagedAnchorScroll || 0,
        scroller.scrollHeight - scroller.clientHeight
      );
      return {
        document: this.runtime.document,
        digest: this.runtime.digest,
        page,
        fraction:
          this.runtime.effectiveReadingMode !== 'continuous' &&
          Math.abs(scroller.scrollTop - anchor) <= 1
            ? this.runtime.pagedFraction || 0
            : Math.max(
                0,
                Math.min(
                  0.999,
                  (scroller.scrollTop -
                    this.actions.muzeDocumentsHeadRoom() +
                    this.actions.muzeDocumentsStuckTitle() -
                    slot.offsetTop) /
                    slot.offsetHeight
                )
              ),
        readAt: Date.now()
      };
    },
    muzeDocumentsRememberPosition() {
      const position = this.actions.muzeDocumentsCapturePosition();
      if (!position) {
        return;
      }
      this.runtime.readerPosition = position;
      clearTimeout(this.runtime.readerTimer);
      const reader = this.runtime.readerState;
      this.runtime.readerTimer = setTimeout(() => {
        reader.save({ position }).catch((error) => {
          this.data.muzeDocumentsStatus = error.message;
        });
      }, 100);
    },
    async muzeDocumentsFlushReader() {
      clearTimeout(this.runtime.readerTimer);
      const reader = this.runtime.readerState;
      if (reader) {
        if (this.runtime.readerPosition) {
          await reader.save({ position: this.runtime.readerPosition });
        }
        await reader.pending;
      }
    },
    muzeDocumentsScroll() {
      if (
        this.runtime.scrollFrame ||
        !this.runtime.readerReady ||
        this.runtime.positioning
      ) {
        return;
      }
      this.runtime.scrollFrame = requestAnimationFrame(() => {
        this.runtime.scrollFrame = null;
        this.runtime.host.run(() => this.actions.muzeDocumentsRenderViewport());
      });
    },
    muzeDocumentsPageSize(number) {
      const row = this.data.muzeDocumentsPages[number - 1];
      const size = this.runtime.pdf.size(
        number,
        this.runtime.readerWidth,
        this.runtime.zoom,
        this.runtime.rotation
      );
      const style = 'width:' + size.width + 'px;height:' + size.height + 'px';
      const changed = row.attributes.style !== style;
      if (changed) {
        row.attributes.style = style;
      }
      return changed;
    },
    muzeDocumentsActivate(number) {
      const pdf = this.runtime.pdf;
      this.runtime.page = number;
      pdf.page = number;
      for (const row of this.data.muzeDocumentsThumbnails) {
        row.attributes['aria-current'] = row.page === number ? 'true' : null;
      }
      for (const entry of this.data.muzeDocumentsOutline) {
        entry.current = {
          'aria-current': entry.page === number ? 'page' : null
        };
      }
      const total = pdf.document.numPages;
      const spreadEnd =
        this.runtime.effectiveReadingMode === 'spread'
          ? Math.min(number - ((number - 1) % 2) + 1, total)
          : number;
      const first =
        this.runtime.effectiveReadingMode === 'spread'
          ? number - ((number - 1) % 2)
          : number;
      const numbers =
        (spreadEnd > first ? first + '–' + spreadEnd : number) + ' of ' + total;
      this.data.muzeDocumentsLocation =
        (spreadEnd > first ? 'pages ' : 'page ') + numbers;
      this.data.muzeDocumentsLocationShort = numbers;
      this.data.muzeDocumentsPreviousPage = { disabled: first > 1 ? null : '' };
      this.data.muzeDocumentsNextPage = {
        disabled: spreadEnd < total ? null : ''
      };
      this.actions.muzeDocumentsHighlights();
    },
    async muzeDocumentsRenderViewport() {
      const pdf = this.runtime.pdf;
      if (!pdf || !this.runtime.readerReady || this.runtime.positioning) {
        return;
      }
      const token = (this.runtime.viewportToken =
        (this.runtime.viewportToken || 0) + 1);
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const viewport = scroller.getBoundingClientRect();
      const nearby = [];
      let current = this.runtime.page;
      let largestVisiblePart = 0;
      let currentVisiblePart = 0;
      let currentHeight = 0;
      for (const slot of this.container.querySelectorAll('[data-pdf-page]')) {
        if (slot.hidden) {
          continue;
        }
        const bounds = slot.getBoundingClientRect();
        const visiblePart = Math.max(
          0,
          Math.min(bounds.bottom, viewport.bottom) -
            Math.max(bounds.top, viewport.top)
        );
        const number = Number(slot.dataset.pdfPage);
        if (number === this.runtime.page) {
          currentVisiblePart = visiblePart;
          currentHeight = bounds.height;
        }
        if (visiblePart > largestVisiblePart) {
          largestVisiblePart = visiblePart;
          current = number;
        }
        if (
          bounds.bottom >= viewport.top - viewport.height &&
          bounds.top <= viewport.bottom + viewport.height
        ) {
          nearby.push({ number, slot });
        }
      }
      // Keep a deliberately selected short page current while it remains
      // substantially visible alongside a neighbour.
      if (
        currentHeight > 0 &&
        currentVisiblePart >= Math.min(viewport.height, currentHeight) / 2
      ) {
        current = this.runtime.page;
      }
      if (
        this.runtime.effectiveReadingMode === 'continuous' &&
        scroller.scrollHeight > scroller.clientHeight + 1
      ) {
        if (scroller.scrollTop <= 1) {
          current = 1;
        }
        else if (
          scroller.scrollTop + scroller.clientHeight >=
          scroller.scrollHeight - 1
        ) {
          current = pdf.document.numPages;
        }
      }
      if (this.runtime.effectiveReadingMode !== 'continuous') {
        current = this.runtime.page;
      }
      this.actions.muzeDocumentsActivate(current);
      pdf.retain(new Set(nearby.map((entry) => entry.number)));
      // Render the page being read before its surrounding prefetch buffer.
      nearby.sort(
        (left, right) =>
          Math.abs(left.number - current) - Math.abs(right.number - current)
      );
      let resized = false;
      for (const { number, slot } of nearby) {
        await pdf.render(
          slot.querySelector('[data-pdf-surface]'),
          number,
          this.runtime.readerWidth,
          this.runtime.zoom,
          this.runtime.rotation
        );
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        resized = this.actions.muzeDocumentsPageSize(number) || resized;
      }
      this.actions.muzeDocumentsActivate(current);
      this.actions.muzeDocumentsRememberPosition();
      if (resized) {
        this.actions.muzeDocumentsScroll();
      }
    },
    async muzeDocumentsReaderLayout() {
      // SimplyFlow batches style/list bindings. Scroll restoration and paged
      // viewport checks need both the reading mode attribute and final page
      // geometry to settle before returning.
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      for (let frame = 0; frame < 120; frame += 1) {
        for (
          let index = 1;
          index <= this.data.muzeDocumentsPages.length;
          index += 1
        ) {
          this.actions.muzeDocumentsPageSize(index);
        }
        const slots = [...this.container.querySelectorAll('[data-pdf-page]')];
        const modeSettled =
          !this.runtime.effectiveReadingMode ||
          scroller?.dataset.readingMode === this.runtime.effectiveReadingMode;
        if (
          modeSettled &&
          slots.length === this.data.muzeDocumentsPages.length &&
          slots.every((slot, index) => {
            if (
              this.data.muzeDocumentsPages[index].attributes.hidden !== null
            ) {
              return slot.hidden;
            }
            if (slot.hidden) {
              return false;
            }
            const size = this.runtime.pdf.size(
              index + 1,
              this.runtime.readerWidth,
              this.runtime.zoom,
              this.runtime.rotation
            );
            return (
              Math.abs(slot.offsetHeight - size.height) <= 1 &&
              Math.abs(slot.offsetWidth - size.width) <= 1
            );
          })
        ) {
          return;
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      throw new Error('documents: Reader page layout did not settle.');
    },
    async muzeDocumentsShow(page, fraction = 0) {
      const pdf = this.runtime.pdf;
      if (!pdf) {
        return;
      }
      const number = Math.min(pdf.document.numPages, Math.max(1, page));
      const token = (this.runtime.viewportToken =
        (this.runtime.viewportToken || 0) + 1);
      this.runtime.positioning = true;
      try {
        const mode = this.runtime.readingMode || 'continuous';
        const paged = mode !== 'continuous';
        // The scroller's padding and scroll bar depend on the reading mode
        // and size: set them first, so the room measured is the pages'.
        // (A spread that had to show single pages keeps doing so until
        // the room is measured.)
        this.data.muzeDocumentsPageLayout = {
          'data-reading-mode':
            paged && this.runtime.effectiveReadingMode === 'single'
              ? 'single'
              : mode,
          'data-size': this.runtime.size || 'width',
          'data-zoomed': this.runtime.zoom > 1 ? '' : null
        };
        await this.binding.whenIdle();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        const scroller = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        // The room between the side panels, not the whole reader. Recorded
        // at once: the room observers compare the scroller with it.
        const availableWidth = this.actions.muzeDocumentsPageRoom();
        this.runtime.layoutRoom = availableWidth;
        let layout;
        if (paged) {
          if (mode === 'spread' && availableWidth >= 720) {
            const first = number - ((number - 1) % 2);
            await pdf.measure(first);
            if (first < pdf.document.numPages) {
              await pdf.measure(first + 1);
            }
          }
          else {
            await pdf.measure(number);
          }
          if (
            pdf !== this.runtime.pdf ||
            token !== this.runtime.viewportToken
          ) {
            return;
          }
          layout = this.actions.muzeDocumentsPagedLayout(number);
        }
        const effectiveMode = layout?.mode || 'continuous';
        this.runtime.effectiveReadingMode = effectiveMode;
        pdf.readingMode = effectiveMode;
        this.data.muzeDocumentsPageLayout = {
          'data-reading-mode': effectiveMode,
          'data-size': this.runtime.size || 'width',
          'data-zoomed': this.runtime.zoom > 1 ? '' : null
        };
        const first =
          effectiveMode === 'spread'
            ? Math.floor((number - 1) / 2) * 2 + 1
            : number;
        const last = effectiveMode === 'spread' ? first + 1 : first;
        this.data.muzeDocumentsPreviousTurn.hidden =
          paged && first > 1 ? null : '';
        this.data.muzeDocumentsNextTurn.hidden =
          paged && last < pdf.document.numPages ? null : '';
        // Forward sits beside the scroll bar, where there is one, so the
        // bar can still be dragged.
        const gutter =
          scroller.offsetWidth - this.actions.muzeDocumentsPageRoom();
        this.data.muzeDocumentsNextTurn.style =
          '--muze-documents-gutter: ' + gutter + 'px';
        for (const row of this.data.muzeDocumentsPages) {
          row.attributes.hidden =
            effectiveMode === 'continuous' ||
            row.id === first ||
            (effectiveMode === 'spread' && row.id === first + 1)
              ? null
              : '';
        }
        this.runtime.readerWidth = layout?.width ?? availableWidth;
        // "whole page": one page below the other, each as tall as the
        // reading area. One or two at a time always show whole pages.
        if (!paged && this.runtime.size === 'page') {
          await pdf.measure(number);
          if (
            pdf !== this.runtime.pdf ||
            token !== this.runtime.viewportToken
          ) {
            return;
          }
          const page = pdf.pageDimensions(number, this.runtime.rotation);
          const style = getComputedStyle(scroller);
          // A whole page fits below the title, which stays at the top.
          const room =
            scroller.clientHeight -
            parseFloat(style.paddingBlockStart) -
            parseFloat(style.paddingBlockEnd) -
            this.actions.muzeDocumentsStuckTitle();
          const fit = Math.floor(((room * page.width) / page.height) * 100) / 100;
          this.runtime.readerWidth = Math.max(
            1,
            Math.min(this.runtime.readerWidth, fit)
          );
        }
        const key = [
          effectiveMode,
          this.runtime.readerWidth,
          this.runtime.zoom,
          this.runtime.rotation
        ].join('/');
        if (key !== this.runtime.layoutKey) {
          pdf.clearViews();
          this.runtime.layoutKey = key;
          for (let index = 1; index <= pdf.document.numPages; index += 1) {
            this.actions.muzeDocumentsPageSize(index);
          }
        }
        await this.actions.muzeDocumentsReaderLayout();
        const slot = this.container.querySelector(
          '[data-pdf-page="' + number + '"]'
        );
        await pdf.render(
          slot.querySelector('[data-pdf-surface]'),
          number,
          this.runtime.readerWidth,
          this.runtime.zoom,
          this.runtime.rotation
        );
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        if (effectiveMode === 'spread') {
          const other = number === first ? first + 1 : first;
          if (other <= pdf.document.numPages) {
            const otherSlot = this.container.querySelector(
              '[data-pdf-page="' + other + '"]'
            );
            await pdf.render(
              otherSlot.querySelector('[data-pdf-surface]'),
              other,
              this.runtime.readerWidth,
              this.runtime.zoom,
              this.runtime.rotation
            );
            this.actions.muzeDocumentsPageSize(other);
          }
        }
        this.actions.muzeDocumentsPageSize(number);
        await this.actions.muzeDocumentsReaderLayout();
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        if (effectiveMode !== 'continuous') {
          const retained =
            effectiveMode === 'spread' ? [first, first + 1] : [number];
          pdf.retain(new Set(retained));
        }
        // The start of the document shows its whole header; anywhere else,
        // the page or the place on it comes up to just below the title.
        const along = slot.offsetTop + slot.offsetHeight * fraction;
        scroller.scrollTop =
          along > 0
            ? along +
              this.actions.muzeDocumentsHeadRoom() -
              this.actions.muzeDocumentsStuckTitle()
            : 0;
        this.runtime.pagedFraction = fraction;
        this.runtime.pagedAnchorScroll = scroller.scrollTop;
        this.runtime.readerReady = true;
        this.actions.muzeDocumentsActivate(number);
        this.actions.muzeDocumentsRememberPosition();
      }
      finally {
        if (token === this.runtime.viewportToken) {
          this.runtime.positioning = false;
          this.actions.muzeDocumentsScroll();
          if (this.runtime.pagedResizePending) {
            this.runtime.pagedResizePending = false;
            requestAnimationFrame(() =>
              this.actions.muzeDocumentsResizePaged()
            );
          }
          if (this.runtime.roomCheckPending) {
            this.runtime.roomCheckPending = false;
            requestAnimationFrame(() => this.actions.muzeDocumentsCheckRoom());
          }
        }
      }
    },
    muzeDocumentsRefresh() {
      const list = this.runtime.groupList;
      list.state.options.document = this.runtime.document || '';
      list.state.data = [...this.runtime.groups].map(([id, group]) => ({
        id,
        document: group.graph.one(group.root, this.api.doc + 'document', 'iri')
          ?.id
      }));
      const sources = list.view.current.map((entry) =>
        this.runtime.groups.get(entry.id)
      );
      const idOf = (group) => group.cacheId || group.root.id;
      const writable = (group) => !group.external || group.allowWriting;
      const groups = sources.filter(writable);
      this.data.muzeDocumentsExternalSources = sources
        .filter((group) => group.external)
        .map((group) => ({
          id: idOf(group),
          name: group.name + (group.remote ? ' — ' + group.remote.url : ''),
          label: group.allowWriting ? 'Use for reading only' : 'Allow writing'
        }));
      if (!groups.includes(this.runtime.group)) {
        this.runtime.group = groups[0] || null;
      }
      this.data.muzeDocumentsGroups = groups.map((group) => ({
        id: idOf(group),
        name: group.name,
        attributes: {
          label:
            group.name +
            ' (' +
            this.actions.muzeDocumentsLayerPlace(group) +
            ')' +
            (group.localConflict ? ', conflict draft' : ''),
          value: idOf(group),
          selected: group === this.runtime.group ? '' : null
        }
      }));
      // The layers this document's notes come from, each shown or hidden.
      this.data.muzeDocumentsLayers = sources.map((group) => {
        const count = group.annotations().length;
        return {
          id: idOf(group),
          name: group.name,
          note:
            this.actions.muzeDocumentsLayerPlace(group) +
            (writable(group) ? '' : ', read only') +
            ' · ' +
            count,
          colour: {
            class:
              'solid-collection-text solid-accent-' +
              this.actions.muzeDocumentsLayerColour(group).name
          },
          toggle: { checked: group.hidden ? null : '', disabled: null }
        };
      });
      this.data.muzeDocumentsLayerProblems = (
        this.runtime.layerProblems || []
      ).filter(
        (problem) => !problem.document || problem.document === this.runtime.document
      );
      const hidden = sources.filter((group) => group.hidden).map(idOf);
      // Publish the source and its viewport filter as one model change.
      simply.batch(() => {
        this.runtime.notes.state.options.document = this.runtime.document || '';
        this.runtime.notes.state.options.hidden = hidden;
        this.runtime.notes.state.data = sources.flatMap((group) =>
          group.annotations().map((note) => {
            const key = idOf(group) + '\n' + note.id;
            const colour = this.actions.muzeDocumentsLayerColour(group);
            const sync = this.actions.muzeDocumentsLayerSync(group);
            const where = note.paragraph
              ? 'paragraph on page ' + note.page
              : 'page ' + note.page;
            return {
              ...note,
              groupName: group.name,
              searchText: new DOMParser().parseFromString(
                purify_default.sanitize(note.html, {
                  ALLOWED_TAGS: [],
                  ALLOWED_ATTR: []
                }),
                'text/html'
              ).body.textContent,
              locationLabel: where,
              location: { title: 'Go to ' + where },
              quoteBlock: { hidden: note.quote ? null : '' },
              groupId: idOf(group),
              key,
              author: note.authors.length
                ? note.authors
                    .map((author) =>
                      this.actions.muzeDocumentsAuthorLabel(author)
                    )
                    .join(', ')
                : 'Unknown author',
              authorDetails: {
                title: note.authors
                  .map((author) => author.id)
                  .filter(Boolean)
                  .join('\n')
              },
              dateLabel: this.actions.muzeDocumentsDateLabel(note.created),
              source: group.name,
              colour: {
                class: 'solid-collection-text solid-accent-' + colour.name
              },
              sync: sync.attributes,
              syncText: sync.text,
              menuTrigger: { popovertarget: 'muze-documents-note-menu-' + note.id },
              menu: { id: 'muze-documents-note-menu-' + note.id },
              appearance: {
                'data-external': group.external ? '' : null,
                'data-note-key': key,
                'data-active': this.runtime.activeNoteKeys?.includes(key)
                  ? ''
                  : null,
                'aria-label':
                  (note.html ? 'Note' : 'Highlight') + ' on ' + where,
                style: '--documents-layer:' + colour.value + ';'
              },
              edit: { hidden: writable(group) ? null : '' },
              copy: { hidden: groups.length > 1 || !writable(group) ? null : '' }
            };
          })
        );
        this.data.muzeDocumentsGroupStatus = this.runtime.group?.localConflict
          ? 'Another tab changed this layer. Your version is kept separately ' +
            'on this device; export it to merge later.'
          : this.runtime.group?.remote
            ? this.runtime.group.isSaved
              ? 'Saved to ' + this.runtime.group.remote.url + '.'
              : 'Changes are on this device. Save the layer to your pod to ' +
                'put them there.'
            : 'This layer is on this device only.';
        this.actions.muzeDocumentsHighlights();
      });
    },
    muzeDocumentsDateLabel(value) {
      const date = new Date(value);
      return value && !Number.isNaN(date.getTime())
        ? '· ' +
            date.toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short'
            })
        : '';
    },
    // Where a layer is kept, in the words the sync states use.
    muzeDocumentsLayerPlace(group) {
      if (!group.remote) {
        return 'on this device';
      }
      try {
        return 'in ' + new URL(group.remote.url).host;
      }
      catch {
        return 'in a pod';
      }
    },
    // A note shows its layer's sync state; saved notes show none.
    muzeDocumentsLayerSync(group) {
      if (group.persistFailed) {
        return {
          attributes: { class: 'solid-sync solid-sync-failed', hidden: null },
          text: 'not saved'
        };
      }
      if (!group.remote) {
        return {
          attributes: { class: 'solid-sync solid-sync-local', hidden: null },
          text: 'saved on this device'
        };
      }
      if (group.external && !group.allowWriting) {
        return { attributes: { class: 'solid-sync', hidden: '' }, text: '' };
      }
      return group.isSaved
        ? { attributes: { class: 'solid-sync', hidden: '' }, text: '' }
        : {
            attributes: { class: 'solid-sync solid-sync-local', hidden: null },
            text: 'saved on this device'
          };
    },
    muzeDocumentsHighlights() {
      if (!CSS.highlights || !this.runtime.pdf) {
        return;
      }
      this.actions.muzeDocumentsFindHighlights();
      // The light viewer inside Files shows the document only.
      if (this.runtime.preview) {
        return;
      }
      this.actions.muzeDocumentsParagraphControls();
      const sourceRanges = new Map();
      for (const note of this.runtime.notes?.state.data || []) {
        if (!sourceRanges.has(note.groupId)) {
          const group = this.runtime.groups.get(note.groupId);
          if (!group || group.hidden) {
            continue;
          }
          sourceRanges.set(note.groupId, {
            name:
              group === this.runtime.group
                ? 'muze-document-notes'
                : 'muze-document-source-' + sourceRanges.size,
            colour: this.actions.muzeDocumentsLayerColour(group).value,
            ranges: []
          });
        }
      }
      const visible = [];
      this.runtime.highlightTargets = [];
      const viewport = this.container
        .querySelector('.muze-documents-paper-scroll')
        .getBoundingClientRect();
      const intersects = (bounds) =>
        bounds.width > 0 &&
        bounds.height > 0 &&
        bounds.bottom > viewport.top &&
        bounds.top < viewport.bottom &&
        bounds.right > viewport.left &&
        bounds.left < viewport.right;
      for (const note of this.runtime.notes?.state.data || []) {
        if (!sourceRanges.has(note.groupId)) {
          continue;
        }
        const noteRanges = [];
        const view = this.runtime.pdf.views.get(note.page);
        const layer = view?.layer;
        if (note.digest !== this.runtime.digest || !layer) {
          continue;
        }
        if (note.paragraph) {
          const paragraph = view.paragraphs.find(
            (entry) => entry.id === note.paragraph
          );
          for (const id of paragraph?.ids || []) {
            const node = layer.querySelector('#' + CSS.escape(id));
            if (node) {
              const range = document.createRange();
              range.selectNodeContents(node);
              noteRanges.push(range);
            }
          }
        }
        else if (!note.quote) {
          if (intersects(layer.getBoundingClientRect())) {
            visible.push(note.key);
          }
          continue;
        }
        else {
          const text = layer.textContent;
          const start = Number(note.start);
          const end = Number(note.end);
          if (
            !Number.isSafeInteger(start) ||
            text.slice(start, end) !== note.quote
          ) {
            continue;
          }
          const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          let offset = 0;
          let began = false;
          let node;
          while ((node = walker.nextNode())) {
            if (!began && start <= offset + node.length) {
              range.setStart(node, start - offset);
              began = true;
            }
            if (began && end <= offset + node.length) {
              range.setEnd(node, end - offset);
              noteRanges.push(range);
              break;
            }
            offset += node.length;
          }
        }
        if (
          noteRanges.some((range) =>
            [...range.getClientRects()].some(intersects)
          )
        ) {
          visible.push(note.key);
        }
        sourceRanges.get(note.groupId).ranges.push(...noteRanges);
        this.runtime.highlightTargets.push({
          key: note.key,
          ranges: noteRanges
        });
      }
      if (
        visible.join('|') !== this.runtime.notes.state.options.visible.join('|')
      ) {
        this.runtime.notes.state.options.visible = visible;
      }
      for (const name of this.runtime.highlightNames || []) {
        CSS.highlights.delete(name);
      }
      this.runtime.highlightNames = [...sourceRanges.values()].map(
        (source) => source.name
      );
      // A mark is a tint with a line under it, in its layer's colour, so it
      // also shows to someone who cannot tell the colours apart.
      this.data.muzeDocumentsHighlightStyles = [...sourceRanges.values()]
        .map(
          (source) =>
            '.muze-documents-paper ::highlight(' +
            source.name +
            ') { background: color-mix(in srgb, ' +
            source.colour +
            ' 30%, transparent); text-decoration: underline 2px ' +
            source.colour +
            '; }'
        )
        .join('\n');
      for (const source of sourceRanges.values()) {
        CSS.highlights.set(source.name, new Highlight(...source.ranges));
      }
    },
    // Find: every match on a drawn page, and the current one apart.
    muzeDocumentsFindHighlights() {
      const matches = this.runtime.findMatches || [];
      const current = matches[this.runtime.findAt];
      const others = [];
      this.runtime.findRange = null;
      for (const match of matches) {
        const range = this.actions.muzeDocumentsMatchRange(match);
        if (!range) {
          continue;
        }
        if (match === current) {
          this.runtime.findRange = range;
        }
        else {
          others.push(range);
        }
      }
      if (!matches.length) {
        CSS.highlights.delete('muze-document-search');
        CSS.highlights.delete('muze-document-search-current');
        return;
      }
      CSS.highlights.set('muze-document-search', new Highlight(...others));
      CSS.highlights.set(
        'muze-document-search-current',
        new Highlight(...(this.runtime.findRange ? [this.runtime.findRange] : []))
      );
    },
    muzeDocumentsParagraphControls() {
      const markers = [];
      for (const row of this.data.muzeDocumentsPages) {
        const page = Number(row.attributes['data-pdf-page']);
        const view = this.runtime.pdf.views.get(page);
        const layer = view?.layer;
        const next = [];
        if (layer) {
          const paper = layer.getBoundingClientRect();
          for (const [index, paragraph] of view.paragraphs.entries()) {
            const rects = paragraph.ids.flatMap((id) => {
              const node = layer.querySelector('#' + CSS.escape(id));
              if (!node) {
                return [];
              }
              const range = document.createRange();
              range.selectNodeContents(node);
              return [...range.getClientRects()]
                .filter((rect) => rect.width && rect.height)
                .map(({ top, left, right, bottom, width, height }) => ({
                  top,
                  left,
                  right,
                  bottom,
                  width,
                  height
                }));
            });
            if (!rects.length) {
              continue;
            }
            const top = Math.min(...rects.map((rect) => rect.top));
            const right = Math.max(...rects.map((rect) => rect.right));
            const marker = {
              key: page + ':' + paragraph.id,
              page,
              paragraph: paragraph.id,
              rects,
              attributes: {
                style:
                  'top:' +
                  Math.max(0, top - paper.top - 12) +
                  'px;left:' +
                  Math.min(paper.width - 44, right - paper.left + 4) +
                  'px;',
                'aria-label':
                  'Add note to paragraph ' + (index + 1) + ' on page ' + page,
                'data-active': null
              }
            };
            next.push(marker);
          }
        }
        if (
          row.markers?.map((item) => item.key).join('|') ===
          next.map((item) => item.key).join('|')
        ) {
          for (let index = 0; index < next.length; index += 1) {
            row.markers[index].attributes.style = next[index].attributes.style;
            next[index].attributes = row.markers[index].attributes;
          }
        }
        else {
          row.markers = next;
        }
        markers.push(...next);
      }
      this.runtime.paragraphMarkers = markers;
    },
    muzeDocumentsParagraphPointer(event) {
      this.actions.muzeDocumentsHitNotes(event);
      for (const marker of this.runtime.paragraphMarkers || []) {
        const active =
          event.type !== 'pointerleave' &&
          marker.rects.some(
            (rect) =>
              event.clientX >= rect.left &&
              event.clientX <= rect.right + 48 &&
              event.clientY >= rect.top - 12 &&
              event.clientY <= rect.bottom + 12
          );
        marker.attributes['data-active'] = active ? '' : null;
      }
    },
    // The layer that takes new notes, made on this device if there is none.
    muzeDocumentsWritingGroup() {
      if (!this.runtime.group) {
        const group = new this.api.AnnotationGroup();
        this.runtime.groups.set(group.root.id, group);
        this.runtime.group = group;
      }
      return this.runtime.group;
    },
    async muzeDocumentsAddHighlight(anchor) {
      if (!this.runtime.document) {
        throw new Error('documents: Open a PDF first.');
      }
      const group = this.actions.muzeDocumentsWritingGroup();
      if (group.external && !group.allowWriting) {
        throw new Error('documents: This layer is read only here.');
      }
      group.hidden = false;
      group.add({
        ...anchor,
        document: this.runtime.document,
        digest: this.runtime.digest,
        creator: this.runtime.owner || group.root.id + '#anonymous-author'
      });
      await this.actions.muzeDocumentsPersist(group);
      this.actions.muzeDocumentsRefresh();
      if (this.actions.muzeDocumentsNarrow()) {
        this.runtime.host.notify('Highlighted in ' + group.name + '.');
      }
      else {
        await this.actions.muzeDocumentsShowSide('notes', true, {
          focus: false
        });
      }
    },
    async muzeDocumentsAddNote(anchor, destinationChosen = false) {
      if (this.runtime.editing) {
        throw new Error('documents: Finish the note you are writing first.');
      }
      if (
        !destinationChosen &&
        this.runtime.host.preferences.noteBodyProvider &&
        this.data.muzeDocumentsGroups.length > 1
      ) {
        this.runtime.pendingAnchor = anchor;
        this.data.muzeDocumentsDestinations = this.data.muzeDocumentsGroups;
        await this.actions.solidOpenDialog(
          this.container.querySelector('[data-document-dialog="destination"]')
        );
        return;
      }
      if (this.runtime.saving) {
        throw new Error(
          'documents: Wait for the group save before adding a note.'
        );
      }
      if (!this.runtime.document) {
        throw new Error('documents: Open a PDF first.');
      }
      this.actions.muzeDocumentsWritingGroup();
      const id = this.runtime.group.add({
        ...anchor,
        document: this.runtime.document,
        digest: this.runtime.digest,
        creator:
          this.runtime.owner || this.runtime.group.root.id + '#anonymous-author'
      });
      this.runtime.newNote = true;
      await this.actions.muzeDocumentsPersist();
      this.actions.muzeDocumentsRefresh();
      await this.actions.muzeDocumentsEdit(id);
    },
    async muzeDocumentsEdit(id) {
      for (const dialog of this.container.querySelectorAll('dialog[open]')) {
        await this.actions.solidCloseDialog(dialog);
      }
      if (this.runtime.saving) {
        throw new Error('documents: Wait for the group save before editing.');
      }
      const group = this.runtime.group;
      if (group.external && !group.allowWriting) {
        throw new Error(
          'documents: Enable writing for this annotation source first.'
        );
      }
      const note = group.annotations().find((item) => item.id === id);
      const fragment = group.fragment(id);
      this.runtime.noteId = id;
      this.runtime.noteGroup = group;
      const host = this.runtime.host;
      const provider = host.preferences.noteBodyProvider?.url;
      if (provider) {
        this.runtime.editing = true;
        let result;
        try {
          result = await host.muzeSolidUiInvoke(
            editCapability,
            provider,
            { version: 1, id, html: note.html, fragment },
            'Edit annotation'
          );
        }
        catch (error) {
          if (this.runtime.newNote) {
            group.remove(id);
            this.runtime.newNote = false;
            await this.actions.muzeDocumentsPersist(group);
            this.actions.muzeDocumentsRefresh();
          }
          throw error;
        }
        finally {
          this.runtime.editing = false;
        }
        if (
          result?.version !== 1 ||
          result.id !== id ||
          typeof result.html !== 'string'
        ) {
          throw new Error(
            'documents: The editor returned an invalid annotation body.'
          );
        }
        if (this.actions.muzeDocumentsEmptyBody(result)) {
          group.remove(id);
        }
        else {
          group.setBody(id, result.html, result.fragment);
        }
        this.runtime.newNote = false;
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
        return;
      }
      await this.actions.muzeDocumentsOpenEditor(
        note.html,
        id,
        'local',
        fragment
      );
    },
    async muzeDocumentsOpenEditor(html, id, scope = 'local', fragment) {
      await this.actions.muzeDocumentsFlushReader();
      this.runtime.editorReturnFocus = document.activeElement;
      this.data.muzeDocumentsDestinations = this.data.muzeDocumentsGroups;
      const note =
        scope === 'local'
          ? this.runtime.noteGroup
              ?.annotations()
              .find((item) => item.id === id)
          : null;
      const where = note
        ? note.paragraph
          ? 'paragraph on page ' + note.page
          : 'page ' + note.page
        : '';
      this.data.muzeDocumentsComposerTitle = where
        ? (this.runtime.newNote ? 'New note on ' : 'Note on ') + where
        : 'Note';
      this.data.muzeDocumentsComposerQuote = {
        hidden: note?.quote ? null : ''
      };
      this.data.muzeDocumentsComposerQuoteText = note?.quote || '';
      this.data.muzeDocumentsComposerSubmit = this.runtime.newNote
        ? 'Add'
        : 'Save';
      this.actions.muzeDocumentsComposerHint(
        scope === 'local' ? this.runtime.noteGroup : null
      );
      this.data.muzeDocumentsDestinationField = {
        hidden:
          this.runtime.newNote &&
          scope === 'local' &&
          this.data.muzeDocumentsGroups.length > 1
            ? null
            : ''
      };
      const module = await import('../../note-editor.js');
      this.runtime.noteEditor?.editor.destroy();
      this.runtime.editorId = id;
      this.runtime.editorSource = this.actions.muzeDocumentsStore(
        'draft:' + scope + ':' + id
      );
      const saved = await this.runtime.editorSource.load();
      const draft = new this.api.StateGraph(saved || '');
      this.runtime.editorGraph = draft;
      const recovered = draft.one(
        this.api.named(id),
        this.api.doc + 'draftHtml',
        'string'
      )?.value;
      const initial = draft.one(
        this.api.named(id),
        this.api.doc + 'initialHtml',
        'string'
      )?.value;
      this.runtime.editorConflict =
        recovered !== undefined && initial !== html && recovered !== html;
      // A prior provider result may already be the caller's current value.
      // Keep recovery until acknowledged by content, without blocking reopening.
      this.runtime.editorInitial =
        recovered === html ? html : (initial ?? html);
      const nativeDraft = draft
        .values(
          this.api.named(id),
          'http://www.w3.org/1999/02/22-rdf-syntax-ns#type'
        )
        .some((type) => type.id === this.api.cobalt + 'Fragment');
      const recoveredFragment = nativeDraft
        ? this.api.readFragment(draft, id)
        : undefined;
      this.runtime.noteEditor = module.openNoteEditor(
        this.container.querySelector('[data-note-editor]'),
        recovered ?? html,
        recovered === undefined ? fragment : recoveredFragment
      );
      this.runtime.editing = true;
      this.runtime.noteRange = null;
      this.runtime.noteDismissedRange = '';
      this.data.muzeDocumentsFormatting = { hidden: '' };
      this.data.muzeDocumentsEditorStatus =
        recovered === undefined
          ? ''
          : 'Recovered annotation draft. Review before use.';
      if (this.runtime.editorConflict) {
        this.data.muzeDocumentsEditorStatus =
          'This recovered draft conflicts with a newer note. The draft is retained on this device; saving is blocked.';
      }
      // The composer sits at the top of the notes panel.
      const editor = this.runtime.noteEditor.editor;
      this.data.muzeDocumentsComposer = { hidden: null };
      await this.actions.muzeDocumentsShowSide('notes', true, { focus: false });
      await this.binding.whenIdle();
      // The note can be finished while the panel opens, for example by the
      // app that asked Documents to edit it.
      if (this.runtime.noteEditor?.editor !== editor) {
        return;
      }
      const composer = this.container.querySelector('[data-note-composer]');
      composer.scrollIntoView({ block: 'nearest' });
      requestAnimationFrame(() => {
        if (this.runtime.noteEditor?.editor === editor) {
          editor.focus();
        }
      });
    },
    // Say who will read the note: a layer on this device is yours alone; a
    // layer in a pod is read by whoever its file is shared with.
    muzeDocumentsComposerHint(group) {
      this.data.muzeDocumentsComposerHint = !group
        ? ''
        : !group.remote
          ? 'Only you can read it. It stays on this device until you put ' +
            'the layer in your pod.'
          : 'It goes in ' +
            group.remote.url +
            '. Whoever that file is shared with can read it.';
    },
    muzeDocumentsEditorChanged() {
      if (!this.runtime.noteEditor || !this.runtime.editing) {
        return;
      }
      const body = this.runtime.noteEditor.body();
      const graph = this.runtime.editorGraph.clone();
      this.api.writeFragment(graph, this.runtime.editorId, body.fragment);
      this.runtime.editorGraph = graph;
      graph.set(
        this.api.named(this.runtime.editorId),
        this.api.doc + 'draftHtml',
        this.api.literal(body.html)
      );
      graph.set(
        this.api.named(this.runtime.editorId),
        this.api.doc + 'initialHtml',
        this.api.literal(this.runtime.editorInitial)
      );
      const source = this.runtime.editorSource;
      this.runtime.editorPending = (
        this.runtime.editorPending || Promise.resolve()
      )
        .catch(() => {})
        .then(() => source.save(graph.write()));
      this.runtime.editorPending.catch((error) => {
        this.data.muzeDocumentsStatus = error.message;
      });
    },
    async muzeDocumentsFinishNote(apply) {
      if (!this.runtime.noteEditor) {
        return;
      }
      if (apply && this.runtime.editorConflict) {
        throw new Error(
          'documents: This draft belongs to an earlier note version. It is retained; saving is blocked.'
        );
      }
      if (this.runtime.noteEditor.editor.isComposing()) {
        throw new Error('documents: Finish composing text first.');
      }
      this.actions.muzeDocumentsEditorChanged();
      await this.runtime.editorPending;
      const body = this.runtime.noteEditor.body();
      const wasNew = this.runtime.newNote;
      const empty = apply && this.actions.muzeDocumentsEmptyBody(body);
      // Emptying a note on selected text leaves its highlight; other empty
      // notes have nothing left and go.
      const current = this.runtime.noteGroup
        ?.annotations()
        .find((item) => item.id === this.runtime.noteId);
      const keepHighlight =
        empty && !wasNew && Boolean(current?.quote || current?.paragraph);
      const remove = empty && !keepHighlight;
      if (this.runtime.noteRequest) {
        await this.runtime.host.managed.respond(
          this.runtime.noteRequest,
          apply
            ? { result: { version: 1, id: this.runtime.editorId, ...body } }
            : {
                error: {
                  code: 'cancelled',
                  message: 'Annotation editing cancelled.'
                }
              }
        );
      }
      else if (remove || (!apply && wasNew)) {
        this.runtime.noteGroup.remove(this.runtime.noteId);
        await this.actions.muzeDocumentsPersist(this.runtime.noteGroup);
      }
      else if (keepHighlight) {
        this.runtime.noteGroup.setBody(this.runtime.noteId, '');
        await this.actions.muzeDocumentsPersist(this.runtime.noteGroup);
      }
      else if (apply) {
        if (this.runtime.newNote) {
          const destinationId = this.container.querySelector(
            '[data-note-destination]'
          ).value;
          const destination = this.runtime.groups.get(destinationId);
          const source = this.runtime.noteGroup;
          if (
            !destination ||
            (destination.external && !destination.allowWriting)
          ) {
            throw new Error(
              'documents: Choose an enabled writing destination.'
            );
          }
          if (destination !== source) {
            source.copyEmptyNoteTo(this.runtime.noteId, destination);
            destination.setBody(this.runtime.noteId, body.html, body.fragment);
            await this.actions.muzeDocumentsPersist(destination);
            this.runtime.noteGroup = destination;
            this.runtime.group = destination;
            this.runtime.newNote = false;
            source.detachEmptyNote(this.runtime.noteId);
            await this.actions.muzeDocumentsPersist(source);
          }
        }
        this.runtime.noteGroup.setBody(
          this.runtime.noteId,
          body.html,
          body.fragment
        );
        await this.actions.muzeDocumentsPersist(this.runtime.noteGroup);
      }
      if ((apply || wasNew) && !this.runtime.noteRequest) {
        await this.runtime.editorSource.save('');
      }
      await this.actions.solidCloseDialog(
        this.container.querySelector('[data-document-dialog="annotation-link"]')
      );
      this.data.muzeDocumentsComposer = { hidden: '' };
      this.runtime.noteEditor.editor.destroy();
      this.runtime.noteEditor = null;
      this.runtime.newNote = false;
      this.runtime.noteRequest = null;
      this.runtime.editing = false;
      this.data.muzeDocumentsFormatting = { hidden: '' };
      this.actions.muzeDocumentsRefresh();
      if (!this.runtime.editorTask) {
        this.runtime.host.notify(
          remove
            ? 'Note removed.'
            : keepHighlight
              ? 'The words are gone; the highlight stays.'
              : apply
                ? 'Note saved on this device.'
                : wasNew
                  ? 'New note discarded.'
                  : 'Your unsaved words are kept on this device.'
        );
      }
      this.actions.muzeDocumentsScroll();
      const previousFocus = this.runtime.editorReturnFocus;
      const focusTarget =
        previousFocus?.isConnected && previousFocus.checkVisibility()
          ? previousFocus
          : this.container.querySelector('.muze-documents-paper-scroll');
      focusTarget?.focus();
    },
    async muzeDocumentsRequest({ id, capability, input, requester }) {
      this.data.muzeDocumentsSource = { hidden: '' };
      let answered = false;
      try {
        if (capability === editCapability) {
          // Another app asks Documents to edit a note's words: only the
          // composer shows.
          this.runtime.editorTask = true;
          this.data.muzeDocumentsView = {
            ...this.data.muzeDocumentsView,
            'data-documents-view': 'editor'
          };
          this.data.muzeDocumentsEmpty = { hidden: '' };
          if (
            input?.version !== 1 ||
            typeof input.html !== 'string' ||
            typeof input.id !== 'string'
          ) {
            throw new Error('documents: Invalid annotation editor input.');
          }
          this.runtime.noteRequest = id;
          await this.actions.muzeDocumentsOpenEditor(
            input.html,
            input.id,
            requester?.origin + '/' + requester?.application,
            input.fragment
          );
          return;
        }
        if (input?.access !== 'direct' || input.version !== 1) {
          throw new Error(
            'documents: PDF viewing requires direct resource access.'
          );
        }
        if (
          input.presentation?.interaction !== 'interactive' ||
          input.presentation.geometry !== 'scroll'
        ) {
          throw new Error(
            'documents: PDF reading needs an interactive scrolling view.'
          );
        }
        this.runtime.viewGeneration = input.generation;
        // Files shows a PDF in the light viewer: pages and find.
        this.runtime.preview = true;
        this.data.muzeDocumentsView = {
          ...this.data.muzeDocumentsView,
          'data-documents-view': 'preview'
        };
        // The view is ready once the PDF is open: Files then shows the
        // frame, and the pages are laid out and drawn in view. Files hides
        // the frame until then, and a hidden frame gets few animation
        // frames (Firefox: about one a second), which the layout waits for.
        const ready = () => {
          answered = true;
          return this.runtime.host.managed.respond(id, {
            result: {
              version: 1,
              generation: input.generation,
              ready: true,
              presentation:
                input.presentation.interaction +
                '-' +
                input.presentation.geometry,
              appearance: [],
              limitations: ['PDF page appearance is retained.'],
              constraints: { minWidth: 0, minHeight: 0, overflow: 'scroll' }
            }
          });
        };
        await this.actions.muzeDocumentsLoad(input.resource, undefined, '', {
          opened: ready
        });
        if (!answered) {
          await ready();
        }
      }
      catch (error) {
        this.data.muzeDocumentsStatus = error.message;
        // After the answer, the frame shows; the status explains there.
        if (!answered) {
          await this.runtime.host.managed.respond(id, {
            error: { code: 'unsupported', message: error.message }
          });
        }
      }
    },
    muzeDocumentsDownloadBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
};

// Finding text and bookmarks: the ways back to a place in a document.
const muzeDocumentsNavigation = {
  commands: {
    // A bookmark named in the bookmarks tab.
    muzeDocumentsBookmark(form) {
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsAddBookmark(
          form.elements.label.value.trim()
        );
        form.reset();
      });
    },
    // "bookmark this page" in more.
    muzeDocumentsBookmarkPage() {
      this.actions.muzeDocumentsCloseMenus('#muze-documents-more');
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddBookmark('')
      );
    },
    muzeDocumentsBookmarkScope(input) {
      this.runtime.bookmarks.state.options.document = input.checked
        ? ''
        : this.runtime.document || '__none__';
    },
    muzeDocumentsOpenBookmark(_button, id) {
      return this.runtime.host.run(async () => {
        const bookmark = this.runtime.bookmarks.state.data.find(
          (item) => item.id === id
        );
        if (!bookmark) {
          return;
        }
        if (bookmark.document !== this.runtime.document) {
          if (!/^https?:/.test(bookmark.document)) {
            throw new Error(
              'documents/navigation: Reopen the local PDF before using this bookmark.'
            );
          }
          await this.actions.muzeDocumentsLoad(bookmark.document);
        }
        if (bookmark.digest !== this.runtime.digest) {
          this.data.muzeDocumentsStatus =
            'This document has changed. The original bookmark is retained.';
          return;
        }
        await this.actions.muzeDocumentsShow(bookmark.page, bookmark.fraction);
        this.runtime.activeBookmark = bookmark.id;
        for (const item of this.runtime.bookmarks.state.data) {
          item.selection = {
            'aria-current': item.id === bookmark.id ? 'true' : null,
            title: item.document
          };
        }

        if (this.actions.muzeDocumentsNarrow()) {
          this.actions.muzeDocumentsHideSidebars();
        }
        this.container.querySelector('.muze-documents-paper-scroll').focus();
      });
    },
    muzeDocumentsRemoveBookmark(_button, id) {
      return this.runtime.host.run(async () => {
        await this.runtime.readerState.save({ removeBookmark: id });
        await this.actions.muzeDocumentsBookmarks();
      });
    }
  },
  actions: {
    // An unnamed bookmark keeps an empty name; the list shows its page.
    async muzeDocumentsAddBookmark(label) {
      const position = this.actions.muzeDocumentsCapturePosition();
      if (!position) {
        throw new Error(
          'documents/navigation: Open a document before bookmarking.'
        );
      }
      await this.runtime.readerState.save({
        bookmark: {
          ...position,
          id: 'urn:uuid:' + crypto.randomUUID(),
          label
        }
      });
      await this.actions.muzeDocumentsBookmarks();
      this.runtime.host.notify(
        'Page ' + position.page + (label ? ', ' + label : '') + '.',
        { title: 'Bookmarked' }
      );
    },
    async muzeDocumentsBookmarks() {
      if (!this.runtime.bookmarks) {
        const model = simply.model({ data: [], options: { document: '' } });
        model.addEffect(function (input) {
          return simply.effect(() =>
            input.current.filter(
              (item) =>
                !this.state.options.document ||
                item.document === this.state.options.document
            )
          );
        });
        model.addEffect(
          simply.model.sort({
            sortBy: 'page',
            direction: 'asc',
            sortFn(left, right) {
              return (
                left.document.localeCompare(right.document) ||
                left.page - right.page
              );
            }
          })
        );
        this.runtime.bookmarks = model;
        this.runtime.bookmarkEffect = simply.effect(() => {
          this.data.muzeDocumentsBookmarks = model.view.current;
          this.data.muzeDocumentsBookmarksEmpty = model.view.current.length
            ? ''
            : 'No bookmarks yet. Bookmark a page with bookmark this page ' +
              'under more.';
        });
      }
      const reader = this.runtime.readerState;
      const entries = await reader.bookmarks();
      if (reader !== this.runtime.readerState) {
        return;
      }
      this.runtime.bookmarks.state.data = entries.map((item) => ({
        ...item,
        location: 'page ' + item.page,
        selection: {
          'aria-current':
            item.id === this.runtime.activeBookmark ? 'true' : null,
          title: item.document
        },
        source: item.document.startsWith('urn:')
          ? 'Local document'
          : item.document
      }));
    },
    // Search every page's text. Matches are marked on the pages as they are
    // drawn, the current one in the accent; pages with a match are marked
    // among the thumbnails.
    async muzeDocumentsSearch(query) {
      const pdf = this.runtime.pdf;
      const generation = (this.runtime.searchGeneration || 0) + 1;
      this.runtime.searchGeneration = generation;
      this.runtime.findMatches = [];
      this.runtime.findAt = 0;
      if (!pdf || query.length < 2) {
        this.actions.muzeDocumentsClearFind();
        return;
      }
      this.data.muzeDocumentsFindStatus = 'searching…';
      const matches = [];
      await pdf.search(
        query,
        () =>
          pdf === this.runtime.pdf &&
          generation === this.runtime.searchGeneration,
        (match) => matches.push(match)
      );
      if (
        generation !== this.runtime.searchGeneration ||
        pdf !== this.runtime.pdf
      ) {
        return;
      }
      this.runtime.findMatches = matches;
      // Start at the first match on or after the page being read.
      const next = matches.findIndex((match) => match.page >= this.runtime.page);
      this.runtime.findAt = next < 0 ? 0 : next;
      this.data.muzeDocumentsFindStepping = {
        disabled: matches.length < 2 ? '' : null
      };
      this.actions.muzeDocumentsThumbnailRows();
      if (!matches.length) {
        this.data.muzeDocumentsFindStatus =
          'not found. Scanned pages may have no text.';
        this.actions.muzeDocumentsHighlights();
        return;
      }
      await this.actions.muzeDocumentsShowMatch(0);
    },
    async muzeDocumentsShowMatch(step) {
      const matches = this.runtime.findMatches || [];
      if (!matches.length) {
        return;
      }
      this.runtime.findAt =
        (this.runtime.findAt + step + matches.length) % matches.length;
      const match = matches[this.runtime.findAt];
      const pages = [...new Set(matches.map((each) => each.page))];
      const listed =
        pages.length > 8
          ? pages.slice(0, 8).join(', ') + '…'
          : pages.join(', ');
      this.data.muzeDocumentsFindStatus =
        this.runtime.findAt +
        1 +
        ' of ' +
        matches.length +
        ', on ' +
        (pages.length === 1 ? 'page ' : 'pages ') +
        listed;
      if (
        match.page !== this.runtime.page ||
        this.runtime.effectiveReadingMode === 'continuous'
      ) {
        await this.actions.muzeDocumentsShow(match.page);
      }
      this.actions.muzeDocumentsHighlights();
      const current = this.runtime.findRange;
      current?.startContainer.parentElement?.scrollIntoView({
        block: 'center',
        inline: 'nearest'
      });
    },
    muzeDocumentsClearFind() {
      clearTimeout(this.runtime.findTimer);
      this.runtime.searchGeneration = (this.runtime.searchGeneration || 0) + 1;
      this.runtime.findMatches = [];
      this.runtime.findAt = 0;
      this.data.muzeDocumentsFindStatus = '';
      this.data.muzeDocumentsFindStepping = { disabled: '' };
      CSS.highlights?.delete('muze-document-search');
      CSS.highlights?.delete('muze-document-search-current');
      this.actions.muzeDocumentsThumbnailRows();
    },
    muzeDocumentsFindKeys(event) {
      if (event.isComposing) {
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        return this.runtime.host.run(() =>
          this.actions.muzeDocumentsShowMatch(event.shiftKey ? -1 : 1)
        );
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.commands.muzeDocumentsFindToggle.call(this);
      }
    },
    // The text range of a match on a drawn page, or null.
    muzeDocumentsMatchRange(match) {
      const layer = this.runtime.pdf?.views.get(match.page)?.layer;
      if (layer?.textContent.slice(match.start, match.end) !== match.quote) {
        return null;
      }
      const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let offset = 0;
      let began = false;
      let node;
      while ((node = walker.nextNode())) {
        if (!began && match.start <= offset + node.length) {
          range.setStart(node, match.start - offset);
          began = true;
        }
        if (began && match.end <= offset + node.length) {
          range.setEnd(node, match.end - offset);
          return range;
        }
        offset += node.length;
      }
      return null;
    }
  }
};

const doc = 'https://vocab.muze.nl/documents#';
const root = named('urn:muze:documents:reader');

const contentsTabs = ['outline', 'pages', 'bookmarks'];
const sizes = ['width', 'page'];

function settings(graph) {
  const zoom = Number(graph.one(root, doc + 'zoom', 'decimal')?.value ?? 1);
  if (!Number.isFinite(zoom) || zoom < 0.5 || zoom > 3) {
    throw new Error('documents/reader-state: Unsupported saved zoom.');
  }
  const boolean = (name) => {
    const value = graph.one(root, doc + name, 'boolean')?.value ?? 'false';
    if (!['true', 'false', '1', '0'].includes(value)) {
      throw new Error('documents/reader-state: Unsupported saved visibility.');
    }
    return value === 'true' || value === '1';
  };
  const mode =
    graph.one(root, doc + 'readingMode', 'string')?.value ?? 'continuous';
  if (!['continuous', 'single', 'spread'].includes(mode)) {
    throw new Error('documents/reader-state: Unsupported reading mode.');
  }
  const contentsTab =
    graph.one(root, doc + 'contentsTab', 'string')?.value ?? 'outline';
  if (!contentsTabs.includes(contentsTab)) {
    throw new Error('documents/reader-state: Unsupported contents tab.');
  }
  const size = graph.one(root, doc + 'pageSize', 'string')?.value ?? 'width';
  if (!sizes.includes(size)) {
    throw new Error('documents/reader-state: Unsupported page size.');
  }
  // Before the contents panel held the outline, the outline had its own
  // panel; an open outline still opens the contents.
  const contentsOpen =
    graph.one(root, doc + 'contentsOpen', 'boolean')
      ? boolean('contentsOpen')
      : boolean('outlineOpen');
  return {
    mode,
    zoom,
    size,
    contentsOpen,
    contentsTab,
    annotationsOpen: boolean('annotationsOpen')
  };
}

function position(graph, document) {
  if (!document) {
    return null;
  }
  const subject = named(document);
  const page = graph.one(subject, doc + 'readingPage', 'integer');
  if (!page) {
    return null;
  }
  const result = {
    document,
    page: Number(page.value),
    fraction: Number(
      graph.one(subject, doc + 'readingFraction', 'decimal', true).value
    ),
    digest: graph.one(subject, doc + 'readingDigest', 'string', true).value,
    readAt: Number(graph.one(subject, doc + 'lastRead', 'integer', true).value)
  };
  validatePosition(result);
  return result;
}

function validatePosition(value) {
  if (
    !value.document ||
    typeof value.digest !== 'string' ||
    !Number.isSafeInteger(value.page) ||
    value.page < 1 ||
    !Number.isFinite(value.fraction) ||
    value.fraction < 0 ||
    value.fraction >= 1 ||
    !Number.isSafeInteger(value.readAt) ||
    value.readAt < 0
  ) {
    throw new Error('documents/reader-state: Invalid reading position.');
  }
}

// Account-scoped, device-local reader preferences and per-document bookmarks.
// Re-read under a shared lock, changing only the fields this action owns.
class ReaderState {
  constructor(store, owner, locks = globalThis.navigator?.locks) {
    this.store = store;
    this.lockName = 'muze-documents-reader:' + owner;
    this.locks = locks;
    this.pending = Promise.resolve();
  }
  async read(document, digest) {
    await this.pending;
    const graph = new StateGraph((await this.store.load()) || '');
    const saved = position(graph, document);
    return {
      ...settings(graph),
      position: saved?.digest === digest ? saved : null
    };
  }
  async bookmarks() {
    await this.pending;
    const graph = new StateGraph((await this.store.load()) || '');
    return graph.values(root, doc + 'bookmark').map((subject) => ({
      id: subject.id,
      document: graph.one(subject, doc + 'document', 'iri', true).id,
      label: graph.one(subject, doc + 'label', 'string', true).value,
      page: Number(
        graph.one(subject, doc + 'readingPage', 'integer', true).value
      ),
      fraction: Number(
        graph.one(subject, doc + 'readingFraction', 'decimal', true).value
      ),
      digest: graph.one(subject, doc + 'readingDigest', 'string', true).value
    }));
  }
  save(update) {
    const change = structuredClone(update);
    this.pending = this.pending
      .catch(() => {})
      .then(async () => {
        if (!this.locks) {
          throw new Error(
            'documents/reader-state: Local storage coordination is unavailable.'
          );
        }
        return this.locks.request(this.lockName, async () => {
          const graph = new StateGraph((await this.store.load()) || '');
          if (change.settings) {
            const { zoom, contentsOpen, annotationsOpen, mode } =
              change.settings;
            const { contentsTab, size } = change.settings;
            if (contentsTab !== undefined) {
              if (!contentsTabs.includes(contentsTab)) {
                throw new Error(
                  'documents/reader-state: Invalid contents tab.'
                );
              }
              graph.set(root, doc + 'contentsTab', literal(contentsTab));
            }
            if (size !== undefined) {
              if (!sizes.includes(size)) {
                throw new Error('documents/reader-state: Invalid page size.');
              }
              graph.set(root, doc + 'pageSize', literal(size));
            }
            if (mode !== undefined) {
              if (!['continuous', 'single', 'spread'].includes(mode)) {
                throw new Error(
                  'documents/reader-state: Invalid reading mode.'
                );
              }
              graph.set(root, doc + 'readingMode', literal(mode));
            }
            if (zoom !== undefined) {
              if (!Number.isFinite(zoom) || zoom < 0.5 || zoom > 3) {
                throw new Error('documents/reader-state: Invalid zoom.');
              }
              graph.set(root, doc + 'zoom', literal(zoom, xsd + 'decimal'));
            }
            for (const [key, value] of Object.entries({
              contentsOpen,
              annotationsOpen
            })) {
              if (value !== undefined) {
                if (typeof value !== 'boolean') {
                  throw new Error(
                    'documents/reader-state: Invalid visibility.'
                  );
                }
                graph.set(root, doc + key, literal(value, xsd + 'boolean'));
              }
            }
          }
          if (change.position) {
            validatePosition(change.position);
            const previous = position(graph, change.position.document);
            // A delayed flush must not replace a more recently observed position
            // from another open reader of the same document.
            if (!previous || change.position.readAt >= previous.readAt) {
              const saved = change.position;
              const subject = named(saved.document);
              graph.set(
                subject,
                doc + 'readingPage',
                literal(saved.page, xsd + 'integer')
              );
              graph.set(
                subject,
                doc + 'readingFraction',
                literal(saved.fraction, xsd + 'decimal')
              );
              graph.set(subject, doc + 'readingDigest', literal(saved.digest));
              graph.set(
                subject,
                doc + 'lastRead',
                literal(saved.readAt, xsd + 'integer')
              );
            }
          }
          if (change.bookmark) {
            const saved = change.bookmark;
            validatePosition(saved);
            if (
              typeof saved.label !== 'string' ||
              typeof saved.id !== 'string' ||
              !saved.id.startsWith('urn:uuid:')
            ) {
              throw new Error('documents/reader-state: Invalid bookmark.');
            }
            const subject = named(saved.id);
            const members = graph.values(root, doc + 'bookmark');
            if (!members.some((item) => item.id === saved.id)) {
              graph.add(root, doc + 'bookmark', subject);
            }
            graph.set(subject, doc + 'document', named(saved.document));
            graph.set(subject, doc + 'label', literal(saved.label));
            graph.set(
              subject,
              doc + 'readingPage',
              literal(saved.page, xsd + 'integer')
            );
            graph.set(
              subject,
              doc + 'readingFraction',
              literal(saved.fraction, xsd + 'decimal')
            );
            graph.set(subject, doc + 'readingDigest', literal(saved.digest));
          }
          if (change.removeBookmark) {
            // Detach membership only; retain unknown/shared bookmark statements.
            graph.quads = graph.quads.filter(
              (quad) =>
                !(
                  quad.subject.id === root.id &&
                  quad.predicate.id === doc + 'bookmark' &&
                  quad.object.id === change.removeBookmark
                )
            );
          }
          await this.store.save(graph.write());
        });
      });
    return this.pending;
  }
}

var readerSource = new URL('../../authoring/reader-state.module-source-Ci3NWtvQ.js', import.meta.url).href;

var componentSources0 = { "muzeDocuments": { url: new URL('../../authoring/component-muzeDocuments.entries-DzoFsckC.js', import.meta.url).href } };

var sources = { "muzeDocuments": componentSources0["muzeDocuments"] };

var annotationsSource = new URL('../../authoring/annotations.module-source-DdHbhxom.js', import.meta.url).href;

var pdfSource = new URL('../../authoring/pdf.module-source--qhvAyHK.js', import.meta.url).href;

var editorSource = new URL('../../authoring/note-editor.module-source-DsZg9nSM.js', import.meta.url).href;

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <p\n  class=\"solid-app-context solid-context\"\n  data-simply-field=\"muzeSolidUiContext\"\n  data-simply-transform=\"escape_html\"\n></p>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    Documents\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

const host = shell({
  acceptLaunch: true,
  embeddedContentOnly: true,
  toastMessages: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main.querySelector('[data-documents-app]'),
  components: {
    solidDialog,
    solidToolbar,
    solidDropdown,
    muzeDocuments,
    muzeDocumentsNavigation
  },
  data: {
    muzeDocumentsView: { 'data-documents-view': 'reader' },
    muzeDocumentsTitle: '',
    muzeDocumentsContext: '',
    muzeDocumentsLoading: { hidden: '' },
    muzeDocumentsEmpty: { hidden: '' },
    muzeDocumentsUnsupported: { hidden: '' },
    muzeDocumentsUnsupportedText: '',
    muzeDocumentsUnsupportedFiles: { href: null, hidden: '' },
    muzeDocumentsContentsPanel: { hidden: '' },
    muzeDocumentsContentsToggle: { 'aria-expanded': 'false' },
    muzeDocumentsOutlineTab: { 'aria-pressed': 'true' },
    muzeDocumentsThumbnailsTab: { 'aria-pressed': 'false' },
    muzeDocumentsBookmarksTab: { 'aria-pressed': 'false' },
    muzeDocumentsOutlinePanel: { hidden: null },
    muzeDocumentsThumbnailsPanel: { hidden: '' },
    muzeDocumentsBookmarksPanel: { hidden: '' },
    muzeDocumentsBookmarks: [],
    muzeDocumentsBookmarksEmpty: '',
    muzeDocumentsReadingMode: 'continuous',
    muzeDocumentsReadingModes: [],
    muzeDocumentsSizes: [],
    muzeDocumentsPreviousTurn: { hidden: '' },
    muzeDocumentsNextTurn: { hidden: '', style: null },
    muzeDocumentsPageLayout: {
      'data-reading-mode': 'continuous',
      'data-size': 'width',
      'data-zoomed': null
    },
    muzeDocumentsStatus: '',
    muzeDocumentsHighlightStyles: '',
    muzeDocumentsPages: [],
    muzeDocumentsLocation: '',
    muzeDocumentsLocationShort: '',
    muzeDocumentsPreviousPage: { disabled: '' },
    muzeDocumentsNextPage: { disabled: '' },
    muzeDocumentsSource: { hidden: null },
    muzeDocumentsShowInFiles: { hidden: '' },
    muzeDocumentsFilesLink: { href: null },
    muzeDocumentsSelectionBar: { style: '' },
    muzeDocumentsFindBar: { hidden: '' },
    muzeDocumentsFindToggle: { 'aria-expanded': 'false' },
    muzeDocumentsFindStatus: '',
    muzeDocumentsFindStepping: { disabled: '' },
    muzeDocumentsNotesPanel: { hidden: '' },
    muzeDocumentsNotesToggle: { 'aria-expanded': 'false' },
    muzeDocumentsNotesLoading: { hidden: '' },
    muzeDocumentsLayers: [],
    muzeDocumentsLayerProblems: [],
    muzeDocumentsGroups: [],
    muzeDocumentsNotes: [],
    muzeDocumentsAnnotationScope: { checked: null },
    muzeDocumentsAnnotationSearch: '',
    muzeDocumentsNotesEmpty: '',
    muzeDocumentsExternalSources: [],
    muzeDocumentsDestinations: [],
    muzeDocumentsDestinationField: { hidden: '' },
    muzeDocumentsComposer: { hidden: '' },
    muzeDocumentsComposerTitle: '',
    muzeDocumentsComposerQuote: { hidden: '' },
    muzeDocumentsComposerQuoteText: '',
    muzeDocumentsComposerHint: '',
    muzeDocumentsComposerSubmit: 'Save',
    muzeDocumentsCopyQuote: { hidden: '' },
    muzeDocumentsCopyQuoteText: '',
    muzeDocumentsCopyBody: '',
    muzeDocumentsCopyDestinations: [],
    muzeDocumentsThumbnails: [],
    muzeDocumentsOutline: [],
    muzeDocumentsOutlineEmpty: { hidden: null },
    muzeDocumentsGroupStatus: 'This layer is on this device only.',
    muzeDocumentsReader: { hidden: null },
    muzeDocumentsEditorStatus: '',
    muzeDocumentsLinkStatus: '',
    muzeDocumentsFormatting: { hidden: '' },
    muzeDocumentsBold: { 'aria-pressed': 'false' },
    muzeDocumentsItalic: { 'aria-pressed': 'false' }
  },
  api: {
    StateGraph,
    xsd,
    validateFragment,
    readFragment,
    writeFragment,
    cobalt,
    named,
    literal,
    createSolidMetroClient,
    loadDocument,
    valueAt,
    many,
    readProfile,
    WorkspaceBroker,
    local,
    DOMPurify: purify_default,
    ReaderState,
    AnnotationGroup,
    openGroup,
    saveGroup,
    createGroupDestination,
    doc: doc$1,
    writeFragmentRoute,
    parentContainer
  },
  runtime: {
    host,
    groups: new Map(),
    page: 1,
    zoom: 1,
    rotation: 0,
    size: 'width',
    contentsTab: 'outline'
  }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
ui.definition.modules = {
  readerState: {
    sourceUrl: readerSource,
    origin: 'apps/documents/src/reader-state.mjs',
    dependencies: ['@muze-labs/solid-app-data']
  },
  annotations: {
    sourceUrl: annotationsSource,
    origin: 'apps/documents/src/annotations.mjs',
    dependencies: ['@muze-labs/solid-app-data']
  },
  pdf: {
    sourceUrl: pdfSource,
    origin: 'apps/documents/src/pdf.mjs',
    dependencies: ['pdfjs-dist', '@muze-labs/solid-app-data']
  },
  noteEditor: {
    sourceUrl: editorSource,
    origin: 'apps/documents/src/note-editor.mjs',
    dependencies: ['@muze-labs/cobalt-rich-text-note']
  }
};
simply.installEvents(ui);
await ui.actions.muzeDocumentsInitialize();
globalThis.muzeSolidDocumentsApp = ui;
//# sourceMappingURL=index.js.map
