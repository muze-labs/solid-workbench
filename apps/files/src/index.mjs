import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import {
  readableErrorMessage
} from '@muze-labs/solid-app-ui/components/session-services.mjs';
import {
  EmbeddedView,
  viewResourceCapability
} from '@muze-labs/solid-app-data/embedded-view.mjs';
import { WorkspaceBroker } from '@muze-labs/solid-app-data/workspace-broker.mjs';
import { readRecipient } from '@muze-labs/solid-app-data/recipient.mjs';
import { readProfile } from '@muze-labs/solid-profile';
import {
  launchUrl,
  readFragmentRoute,
  writeFragmentRoute
} from '@muze-labs/solid-app-data/launch.mjs';
import { solidConfirm, solidDialog, solidToast } from '@muze-labs/solid-design';
import fileDataSource from './data.mjs?source';
import {
  acceptHint,
  compareEntries,
  describeEntry,
  listFolder,
  matchesAccept,
  readDownload,
  sortOrders,
  uploadFiles
} from './data.mjs';
import accountTemplate from './account-view.html?template' with { type: 'text' };
import { AppState } from '@muze-labs/solid-app-data/app-state.mjs';
import { apps } from '@muze-labs/solid-app-data/state-rdf.mjs';
import { shell } from '@muze-labs/solid-app-ui';
import {
  browseCapability,
  browseRequest,
  selectRecipientCapability
} from '@muze-labs/solid-app-data/capabilities.mjs';
import { httpUrl } from '@muze-labs/solid-app-data';
import {
  linkState,
  parentContainer,
  unmarkResourceDeleted
} from '@muze-labs/solid-app-data/link-metadata.mjs';
import trashSource from './trash.mjs?source';
import {
  loadPendingDeletes,
  savePendingDeletes
} from './pending-deletes.mjs';
import {
  daysKept,
  deletePermanently,
  deletionSummary,
  moveToTrash,
  newEntryId,
  prepareTrash,
  removeEntry,
  restoreEntry,
  storageRoot,
  trashEntries
} from './trash.mjs';
import {
  muzeSolidFileDetails,
  swbFileSharing,
  fileNavigation,
  fileEditing,
  resourcePicker,
  lifecycle
} from './features.mjs';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import sources from './features.mjs?entries';
const host = shell({
  acceptLaunch: true,
  toastMessages: true,
  templates: { account: accountTemplate }
});
host.preferenceSections = [
  {
    id: 'files-storage',
    label: 'Files · Storage',
    url: new URL('./settings.html', location.href).href,
    workspaceKeys: ['filesRoot']
  }
];
const definition = {
  // The browser's own mode attribute must also be inside the binding scope.
  container: host.main,
  components: {
    solidDialog,
    solidConfirm,
    solidToast,
    muzeSolidFileDetails,
    swbFileSharing,
    fileNavigation,
    fileEditing,
    resourcePicker,
    lifecycle
  },
  data: {
    solidNotice: {
      title: '', text: '', visibility: { hidden: '' },
      action: { hidden: '' }, actionLabel: '',
      progressBar: { hidden: '', value: '0', max: '1' },
      progressDots: { hidden: '' }
    },
    solidConfirm: {
      context: '',
      title: '',
      message: '',
      detail: '',
      detailState: { hidden: '' },
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      accept: { class: 'solid-button solid-button-primary solid-confirm-accept' }
    },
    muzeSolidFilesHeaderLocation: { hidden: '' },
    muzeSolidFilesPodName: '',
    muzeSolidFilesPodLink: {},
    muzeSolidFilesTrail: { hidden: '' },
    muzeSolidFilesFolders: [],
    muzeSolidFilesFolderName: 'Files',
    muzeSolidFilesFolderState: { hidden: '' },
    muzeSolidFilesBlockedFolder: '',
    muzeSolidFilesFolderNotice: '',
    muzeSolidFilesFolderNoticeTitle: '',
    muzeSolidFilesGroups: [],
    muzeSolidFilesParent: { disabled: '' },
    muzeSolidFilesSearchPanel: { hidden: '' },
    muzeSolidFilesSearchButton: { 'aria-expanded': 'false' },
    muzeSolidFilesSearchQuery: '',
    muzeSolidFilesSearchResults: '',
    muzeSolidFilesSortButton: {
      'aria-label': 'Sort folder: Name (A–Z)',
      title: 'Sort folder: Name (A–Z)'
    },
    muzeSolidFilesSortNameAsc: { 'aria-current': 'true' },
    muzeSolidFilesSortNameDesc: { 'aria-current': null },
    muzeSolidFilesSortModifiedDesc: { 'aria-current': null, disabled: '' },
    muzeSolidFilesSortModifiedAsc: { 'aria-current': null, disabled: '' },
    muzeSolidFilesWriteTools: { disabled: '' },
    muzeSolidFilesDeleteTools: { disabled: '' },
    muzeSolidFilesTrashEntries: [],
    muzeSolidFilesTrashStatus: '',
    muzeSolidFilesExisting: { message: '', allState: { hidden: '' } },
    muzeSolidFilesTrashRestored: { hidden: '' },
    muzeSolidFilesTrashRestoredText: '',
    muzeSolidFilesTrashRestoredAction: { hidden: '' },
    muzeSolidFilesTrashRestoredActionLabel: '',
    muzeSolidFilesTrashError: { hidden: '' },
    muzeSolidFilesTrashErrorText: '',
    muzeSolidFilesLocation: { 'data-muze-solid-files-detail': null },
    muzeSolidFilesDetails: { 'data-solid-current': null },
    muzeSolidFilesDetailName: '',
    muzeSolidFilesTitle: {},
    muzeSolidFilesDetailContext: '',
    muzeSolidFilesDetailContextState: { 'aria-hidden': 'true' },
    muzeSolidFilesLoadingText: '',
    muzeSolidFilesOpenLabel: 'Open in app',
    muzeSolidFilesViewerLink: {},
    muzeSolidFilesViewerAlternative: { hidden: '' },
    muzeSolidFilesViewTitle: '',
    muzeSolidFilesViewIcon: {},
    muzeSolidFilesDetailResource: '',
    muzeSolidFilesProvider: '',
    muzeSolidFilesViewStatus: '',
    muzeSolidFilesViewNotice: '',
    muzeSolidFilesRecovery: { hidden: '' },
    muzeSolidFilesRetry: { hidden: '' },
    muzeSolidFilesBlocked: { hidden: '' },
    muzeSolidFilesViewState: {},
    muzeSolidFilesLoading: { hidden: '' },
    muzeSolidFilesStandalone: {},
    muzeSolidFilesDiscard: { hidden: '' },
    muzeSolidFilesFrame: { hidden: '' },
    entries: [],
    muzeSolidFilesEmpty: {},
    muzeSolidFilesEmptyTitle: '',
    muzeSolidFilesEmptyText: '',
    empty: '',
    picker: { hidden: '' },
    editing: { hidden: host.task ? '' : null },
    requester: '',
    muzeSolidFilesPickerTitle: 'Select a resource',
    muzeSolidFilesPickerDescription: '',
    muzeSolidFilesPickerSave: { hidden: '' },
    muzeSolidFilesPickerFolder: { hidden: '' },
    muzeSolidFilesPickerName: { value: '' },
    swb_pickerUpload: { hidden: '' },
    swb_pickerFileInput: { accept: null },
    pickerEntries: [],
    swb_shareVisible: { hidden: '' },
    swb_shareResource: '',
    swb_sharePerson: '',
    swb_shareId: '',
    swb_shareDocument: '',
    swb_shareEmail: '',
    swb_sharePhone: '',
    swb_shareWebId: ''
  },
  api: {
    EmbeddedView,
    WorkspaceBroker,
    viewResourceCapability,
    listFolder,
    acceptHint,
    describeEntry,
    matchesAccept,
    compareEntries,
    sortOrders,
    readDownload,
    uploadFiles,
    AppState,
    apps,
    shell,
    browseCapability,
    browseRequest,
    selectRecipientCapability,
    readRecipient,
    readProfile,
    launchUrl,
    readFragmentRoute,
    writeFragmentRoute,
    httpUrl,
    linkState,
    parentContainer,
    unmarkResourceDeleted,
    daysKept,
    deletePermanently,
    deletionSummary,
    moveToTrash,
    newEntryId,
    prepareTrash,
    removeEntry,
    restoreEntry,
    readableErrorMessage,
    storageRoot,
    trashEntries,
    loadPendingDeletes,
    savePendingDeletes
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
ui.definition.modules = {
  fileData: {
    sourceUrl: fileDataSource,
    origin: 'apps/files/src/data.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-app-data/link-metadata.mjs'
    ]
  },
  trash: {
    sourceUrl: trashSource,
    origin: 'apps/files/src/trash.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-app-data/link-metadata.mjs',
      '@muze-labs/solid-app-data/file-copy.mjs',
      '@muze-labs/solid-app-data/state-rdf.mjs'
    ]
  }
};
simply.installEvents(ui);
await ui.actions.initialize();
ui.actions.muzeSolidFilesInitializeDetails();
ui.definition.instances = {
  account: host.view
};
window.solidFiles = { host, ui };
globalThis.muzeSolidFilesApp = ui;
