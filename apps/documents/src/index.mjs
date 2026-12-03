import '@muze-labs/solid-app-data/simply-runtime.mjs';
import { shell } from '@muze-labs/solid-app-ui';
import {
  solidDialog,
  solidToolbar,
  solidDropdown
} from '@muze-labs/solid-design';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import {
  StateGraph,
  named,
  xsd,
  literal
} from '@muze-labs/solid-app-data/state-rdf.mjs';
import {
  createSolidMetroClient, loadDocument, valueAt, many
} from '@muze-labs/solid-app-data';
import { writeFragmentRoute } from '@muze-labs/solid-app-data/launch.mjs';
import { parentContainer } from '@muze-labs/solid-app-data/link-metadata.mjs';
import { readProfile } from '@muze-labs/solid-profile';
import { WorkspaceBroker } from '@muze-labs/solid-app-data/workspace-broker.mjs';
import { local } from '@muze-labs/solid-workspace';
import DOMPurify from 'dompurify';
import {
  AnnotationGroup,
  openGroup,
  saveGroup,
  createGroupDestination,
  doc
} from './annotations.mjs';
import { muzeDocuments } from './features.mjs';
import { muzeDocumentsNavigation } from './navigation.mjs';
import {
  validateFragment,
  readFragment,
  writeFragment,
  cobalt
} from '@muze-labs/solid-app-data/cobalt-fragment.mjs';
import { ReaderState } from './reader-state.mjs';
import readerSource from './reader-state.mjs?source';
import sources from './features.mjs?entries';
import annotationsSource from './annotations.mjs?source';
import pdfSource from './pdf.mjs?source';
import editorSource from './note-editor.mjs?source';
import accountTemplate from './account-view.html?template' with { type: 'text' };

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
    DOMPurify,
    ReaderState,
    AnnotationGroup,
    openGroup,
    saveGroup,
    createGroupDestination,
    doc,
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
