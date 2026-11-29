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
    swb_accountMessage: 'Open Account from the account corner of an app.',
    swb_accountName: '',
    swb_accountWebIdText: '',
    swb_accountPicture: { 'data-initials': '', style: null },
    swb_accountConnectRow: { hidden: '' },
    swb_accountDisconnectRow: { hidden: '' },
    swb_accountBackButton: { hidden: '' },
    swb_accountCancelButton: { hidden: null },
    swb_accountConnectionView: { hidden: '' },
    swb_accountLogoutView: { hidden: '' },
    swb_accountSigninView: { hidden: null },
    swb_accountWaitingView: { hidden: '' },
    swb_accountDisabled: { disabled: '' },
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
