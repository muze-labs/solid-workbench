import '@muze-labs/solid-app-data/simply-runtime.mjs';
import {
  solidToolbar,
  solidDialog,
  solidListDetails
} from '@muze-labs/solid-design';
import accountTemplate from './account-view.html?template' with { type: 'text' };
import { writeDraft, readDraft } from '@muze-labs/solid-profile/state.mjs';
import { AppState } from '@muze-labs/solid-app-data/app-state.mjs';
import { profileCopies } from './public-profile.mjs';
import { savePublicProfile } from './save-public-profile.mjs';
import { apps } from '@muze-labs/solid-app-data/state-rdf.mjs';
import { shell } from '@muze-labs/solid-app-ui';
import { openCollection } from '@muze-labs/solid-app-data/collection.mjs';
import { createSolidMetroClient, httpUrl, profileSubject } from '@muze-labs/solid-app-data';
import {
  profileView,
  profileComponents,
  profileDefaults,
  profileSources
} from '@muze-labs/solid-profile/view.mjs';
import { scalarPredicates, applyProfileEdits } from '@muze-labs/solid-profile';
import { editProfileCapability } from '@muze-labs/solid-app-data/capabilities.mjs';
import { readFragmentRoute } from '@muze-labs/solid-app-data/launch.mjs';
import {
  profileResource,
  lifecycle,
  muzeSolidProfileCapability
} from './features.mjs';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import sources from './features.mjs?entries';
const host = shell({
  acceptLaunch: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main,
  components: {
    solidToolbar,
    solidDialog,
    solidListDetails,
    ...profileComponents,
    profileResource,
    lifecycle,
    muzeSolidProfileCapability
  },
  data: {
    profile: profileDefaults(),
    url: '',
    swb_profileShell: {
      class: host.embedded ? 'solid-app swb-profile-shell' : 'swb-profile-shell'
    },
    swb_profileTaskHeader: { hidden: host.embedded ? null : '' },
    profileBarEdit: { disabled: '', 'aria-pressed': 'false' },
    profileBarShare: { disabled: '' }
  },
  api: {
    editProfileCapability,
    readFragmentRoute,
    writeDraft,
    readDraft,
    AppState,
    apps,
    shell,
    openCollection,
    createSolidMetroClient,
    httpUrl,
    profileCopies,
    profileSubject,
    savePublicProfile,
    profileView,
    scalarPredicates,
    applyProfileEdits
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, { ...profileSources, ...sources });
simply.installEvents(ui);
host.inspectApp = ui;
// The account corner asks this: showing your own profile, its name opens
// Account rather than a second copy of the same profile.
host.showsOwnProfile = () =>
  Boolean(host.selectedWebId) &&
  ui.runtime.profile?.subject?.id === host.selectedWebId;
await ui.actions.initialize();
ui.definition.instances = {
  account: host.view
};
window.solidProfile = { host, ui };
globalThis.muzeSolidProfileApp = ui;
