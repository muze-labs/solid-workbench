import '@muze-labs/solid-app-data/simply-runtime.mjs';
import { PortConnection } from '@muze-labs/solid-app-data/capabilities.mjs';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import { applyPreferences } from '@muze-labs/solid-preferences';
import { openInspector } from '@muze-labs/solid-app-ui/inspector-entry.mjs';
import { swbAccount, suiteAppearance } from './features.mjs';
import sources from './features.mjs?entries';

const definition = {
  container: document.querySelector('#app'),
  components: { suiteAppearance, swbAccount },
  data: {
    webId: '',
    swb_accountStatus: '',
    swb_waitingStatus: '',
    swb_accountReopenVisibility: { hidden: '' },
    swb_accountMessage: '',
    swb_accountControls: { hidden: '' },
    swb_accountView: {},
    swb_accountViews: {},
    swb_accountKnown: [],
    swb_accountKnownVisibility: { hidden: '' },
    swb_accountProviders: [],
    swb_accountProviderError: { hidden: '' },
    swb_chosenProviderName: '',
    swb_chosenProviderAddress: '',
    swb_openProviderLabel: '',
    swb_accountMadeVisibility: { hidden: '' },
    swbInspectVisibility: { hidden: window.top === window ? null : '' }
  },
  commands: {
    swbInspectApp() {
      return this.api.openInspector(this);
    }
  },
  api: { PortConnection, applyPreferences, openInspector },
  runtime: {}
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
simply.installEvents(ui);
ui.actions.swb_initializeAccount();
globalThis.swbAccountApp = ui;
