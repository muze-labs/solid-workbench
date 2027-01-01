import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import { providerCapabilities } from '@muze-labs/solid-preferences/providers.mjs';
import { viewResourceCapability } from '@muze-labs/solid-app-data/embedded-view.mjs';
import { readFragmentRoute } from '@muze-labs/solid-app-data/launch.mjs';
import {
  loadDocument,
  createSolidMetroClient,
  prefixes,
  idOf,
  valueAt,
  httpUrl
} from '@muze-labs/solid-app-data';
import {
  browseCapability,
  selectRecipientCapability
} from '@muze-labs/solid-app-data/capabilities.mjs';
import { shell } from '@muze-labs/solid-app-ui';
import {
  solidListDetails,
  solidToolbar
} from '@muze-labs/solid-design';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import { editPreferencesCapability } from '@muze-labs/solid-app-data/capabilities.mjs';
import { setDesignLanguage } from '@muze-labs/solid-preferences/design/design.mjs';
import { PreferenceDrafts } from '@muze-labs/solid-preferences/drafts.mjs';
import { PreferenceState } from '@muze-labs/solid-preferences/state.mjs';
import { announcePreferences } from '@muze-labs/solid-preferences/consumer.mjs';
import {
  applyPreferences,
  defaults,
  accentPalette
} from '@muze-labs/solid-preferences';
import * as backgrounds from '../../launcher/src/backgrounds.mjs';
import { preferences } from './components/preferences.mjs';
import { muzeSolidPreferenceContributions } from './components/contributions.mjs';
import { sections } from './components/sections.mjs';
import {
  swbProviderPreferences,
  swbWorkbenchSettings,
  solidPeopleSettings,
  swbFilesSettings,
  swbProfileSettings
} from './features.mjs';
import sources from './features.mjs?entries';
import accountTemplate from './account-view.html?template' with { type: 'text' };

const host = shell({
  acceptLaunch: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main,
  components: {
    solidListDetails: { ...solidListDetails, styles: {} },
    solidToolbar,
    preferences,
    swbProviderPreferences,
    sections,
    muzeSolidPreferenceContributions,
    swbWorkbenchSettings,
    solidPeopleSettings,
    swbFilesSettings,
    swbProfileSettings
  },
  data: {
    swb_applicationContext: { hidden: '' },
    swb_appEmpty: { hidden: '' },
    swb_appEmptyText: '',
    swb_openProfile: { hidden: '' },
    swb_backLabel: 'system',
    swb_pivot: 'system',
    swb_pivotSystemTab: { 'aria-selected': 'true' },
    swb_pivotAppsTab: { 'aria-selected': 'false' },
    swb_pivotSystemPanel: { hidden: null },
    swb_pivotAppsPanel: { hidden: '' },
    swb_appChoices: [],
    swb_searchBar: { hidden: '' },
    swb_searchButton: { 'aria-pressed': 'false' },
    swb_searchQuery: '',
    swb_searchResults: [],
    swb_searchResultsVisibility: { hidden: '' },
    swb_searchEmpty: { hidden: '' },
    swb_accentTiles: [],
    swb_accentCustomPicker: '#0050ef',
    swb_accentLabel: 'blue',
    swb_sections: [],
    swb_appSectionRows: [],
    swb_appSectionsVisibility: { hidden: '' },
    swb_syncMark: { class: 'solid-sync', hidden: '' },
    swb_syncIcon: {},
    swb_syncText: '',
    swb_retryVisibility: { hidden: '' },
    swb_sectionTitle: 'Appearance',
    swb_sectionTitleAttributes: { 'data-preserve-case': null },
    swb_panels: {},
    swb_app: 'workbench',
    swb_workspaceFields: { disabled: null },
    swb_workspace: {},
    swb_workspaces: [],
    swb_workspaceId: '',
    swb_workspaceVisibility: { hidden: '' },
    swb_openWorkbench: { hidden: '' },
    swb_retryWorkspace: { hidden: '' },
    swb_scope: '',
    swb_status: '',
    swb_conflicts: [],
    swb_newWorkspace: '',
    swb_providerCurrent: 'Built-in Files',
    swb_providerUrl: '',
    swb_providerKind: 'browseProvider',
    swb_providerSelect: { options: [], selected: 'builtin' },
    swb_providerCustom: { hidden: '' },
    swb_providerDiscovery: '',
    swb_backgroundChoice: 'none',
    swb_backgroundCustom: { hidden: '' },
    swb_backgroundUrl: '',
    swb_advanced: { hidden: '' },
    ...defaults
  },
  api: {
    viewResourceCapability,
    readFragmentRoute,
    providerCapabilities,
    loadDocument,
    createSolidMetroClient,
    prefixes,
    idOf,
    valueAt,
    httpUrl,
    browseCapability,
    selectRecipientCapability,
    PreferenceState,
    PreferenceDrafts,
    announcePreferences,
    applyPreferences,
    setDesignLanguage,
    defaults,
    accentPalette,
    editPreferencesCapability,
    backgrounds
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
host.onOpenPreferences = () => ui.actions.swb_selectSection('appearance');
await ui.actions.swb_initializePreferences();
globalThis.swbPreferencesApp = ui;
