import '@muze-labs/solid-app-data/simply-runtime.mjs';
import {
  edit as editCobalt,
  render as renderCobalt,
  createLinkAnnotationTag,
  readFragmentFromClipboard
} from '@muze-labs/cobalt-rich-text-note';
import { StateGraph } from '@muze-labs/solid-app-data/state-rdf.mjs';
import {
  readFragment,
  validateFragment
} from '@muze-labs/solid-app-data/cobalt-fragment.mjs';
import { writeCobaltFragment, cobaltBody }
  from '@muze-labs/solid-app-data/cobalt-html.mjs';
import { local } from '@muze-labs/solid-workspace';
import { AppState } from '@muze-labs/solid-app-data/app-state.mjs';
import { apps } from '@muze-labs/solid-app-data/state-rdf.mjs';
import {
  viewTextCapability,
  createTextCapability,
  editTextCapability,
  textDraft
} from '@muze-labs/solid-app-data/text-capabilities.mjs';
import { launchUrl } from '@muze-labs/solid-app-data/launch.mjs';
import { parentContainer } from '@muze-labs/solid-app-data/link-metadata.mjs';
import { shell } from '@muze-labs/solid-app-ui';
import {
  readableErrorMessage
} from '@muze-labs/solid-app-ui/components/session-services.mjs';
import {
  createSolidMetroClient,
  requireOk,
  httpUrl
} from '@muze-labs/solid-app-data';
import {
  viewResourceCapability,
  viewAppearance,
  viewPresentation
} from '@muze-labs/solid-app-data/embedded-view.mjs';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import accountTemplate from './account-view.html?template' with { type: 'text' };
import {
  muzeSolidViewer,
  muzeSolidTextEditor,
  muzeSolidCobaltEditor
} from './features.mjs';
import sources from './features.mjs?entries';
const host = shell({
  acceptLaunch: true,
  embeddedContentOnly: true,
  toastMessages: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main.querySelector('.muze-solid-viewer'),
  components: { muzeSolidViewer, muzeSolidTextEditor, muzeSolidCobaltEditor },
  data: {
    muzeSolidCobaltVisibility: { hidden: '' },
    muzeSolidCobaltFragment: { text: '', annotations: [] },
    muzeSolidCobaltTools: { hidden: '' },
    muzeSolidCobaltLinkPanel: { hidden: '' },
    muzeSolidCobaltDockLabel: 'Dock',
    muzeSolidCobaltStatus: '',
    muzeSolidCobaltBold: {},
    muzeSolidCobaltItalic: {},
    muzeSolidViewerDisplay: { hidden: null },
    muzeSolidTextVisibility: { hidden: '' },
    muzeSolidTextTitle: '',
    muzeSolidTextDraft: '',
    muzeSolidTextStatus: '',
    muzeSolidViewerResource: host.launch?.resource || '',
    muzeSolidViewerStatus: '',
    muzeSolidViewerLoadingStatus: '',
    muzeSolidViewerAlert: { hidden: '' },
    muzeSolidViewerAlertTitle: '',
    muzeSolidViewerAlertIcon: {},
    muzeSolidViewerActions: { hidden: '' },
    muzeSolidViewerOpenLink: { hidden: '' },
    muzeSolidViewerDownloadButton: {},
    muzeSolidViewerOpenLabel: '',
    muzeSolidViewerFolder: { hidden: '' },
    muzeSolidViewerMissing: { hidden: '' },
    muzeSolidViewerSignIn: { hidden: '' },
    muzeSolidViewerCopyAction: { hidden: '' },
    muzeSolidViewerStatusStyle: { 'data-muze-solid-viewer-state': 'empty' },
    muzeSolidViewerRetry: { hidden: '' },
    muzeSolidViewerText: '',
    muzeSolidViewerTextBar: { hidden: '' },
    muzeSolidViewerWrapButton: { 'aria-pressed': 'false' },
    muzeSolidViewerAppearance: { style: '' },
    muzeSolidViewerImage: { hidden: '' },
    muzeSolidViewerStandalone: { hidden: host.task ? '' : null }
  },
  api: {
    editCobalt,
    renderCobalt,
    createLinkAnnotationTag,
    readFragmentFromClipboard,
    StateGraph,
    readFragment,
    validateFragment,
    writeCobaltFragment,
    cobaltBody,
    local,
    AppState,
    apps,
    viewTextCapability,
    createTextCapability,
    editTextCapability,
    textDraft,
    createSolidMetroClient,
    readableErrorMessage,
    requireOk,
    httpUrl,
    launchUrl,
    parentContainer,
    viewResourceCapability,
    viewAppearance,
    viewPresentation
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
simply.installEvents(ui);
await ui.actions.muzeSolidViewerInitialize();
globalThis.muzeSolidViewerApp = ui;
