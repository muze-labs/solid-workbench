import { accountAddress, authorizeProvider } from '@muze-labs/solid-app-data/provider-login.mjs';
import '@muze-labs/solid-app-data/simply-runtime.mjs';
import { PortConnection } from '@muze-labs/solid-app-data/capabilities.mjs';
import {
  editProfileCapability,
  editPreferencesCapability,
  capabilityError
} from '@muze-labs/solid-app-data/capabilities.mjs';
import { LocalAccountIndex } from '@muze-labs/solid-app-data/local-account-index.mjs';
import {
  launchUrl,
  parseLaunchUrl,
  writeFragmentRoute
} from '@muze-labs/solid-app-data/launch.mjs';
import { loadDocument } from '@muze-labs/solid-app-data';
import { readProfile } from '@muze-labs/solid-profile';
import {
  connectSession,
  logoutAccount,
  httpUrl
} from '@muze-labs/solid-app-data';
import { defaults, applyPreferences } from '@muze-labs/solid-preferences';
import { preferenceConsumer } from '@muze-labs/solid-preferences/consumer.mjs';
import { WorkspaceBroker } from '@muze-labs/solid-app-data/workspace-broker.mjs';
import { ManagedApp } from '@muze-labs/solid-app-data/capabilities.mjs';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import {
  solidDialog,
  solidDropdown,
  solidToast,
  account,
  muzeSolidUiAppToolbar,
  muzeSolidUiCapabilityDialog,
  sessionServices,
  sessionRecovery,
  accountLifecycle,
  muzeSolidUiAccountPresenter,
  muzeSolidUiPopoverLifecycle,
  suiteAppearance
} from './features.mjs';
import sources from './features.mjs?entries';

export function shell({
  acceptLaunch = false,
  embeddedContentOnly = false,
  errorToasts = false,
  toastMessages = false,
  overrides = {},
  templates = {},
  accountOptions = {},
  preferenceOptions = {}
} = {}) {
  const root = document.querySelector('#app');
  const task = new URL(location.href).searchParams.has('solid-apps-task');
  let launch = { webId: '', resource: '' };
  let addressLaunch = launch;
  let launchError = '';
  if (acceptLaunch || task) {
    try {
      let parsed = parseLaunchUrl(location.href);
      const current = new URL(location.href);
      const legacyLaunch =
        !parsed.context.webId &&
        !parsed.context.resource &&
        (current.searchParams.has('webid') ||
          current.searchParams.has('resource'));
      if (legacyLaunch) {
        parsed = parseLaunchUrl(location.href, { parameterLocation: 'query' });
        parsed = {
          context: parsed.context,
          url: launchUrl(location.href, {
            webId: parsed.context.webId,
            resource: parsed.context.resource
          })
        };
      }
      launch = parsed.context;
      addressLaunch = launch;
      // Consume task context before Metro examines the URL for OAuth responses.
      // The provider keeps the validated context in host.launch.
      const address = task ? launchUrl(parsed.url) : parsed.url;
      if (address !== location.href) {
        history.replaceState(history.state, '', address);
        addressLaunch =
          legacyLaunch && !task ? launch : { webId: '', resource: '' };
      }
    }
    catch (error) {
      launchError = error.message;
    }
  }
  const runtime = {
    root,
    errorToasts,
    toastMessages,
    acceptLaunch: acceptLaunch || task,
    addressLaunch,
    session: null,
    accountIndex: new LocalAccountIndex(),
    settings: { ...defaults },
    templates,
    preferenceOptions
  };
  const host = {
    main: root.querySelector('.swb-app-content'),
    task,
    embedded: task && window.parent !== window,
    launch,
    launchError,
    get session() {
      return runtime.session;
    },
    get connection() {
      return host.view.data.muzeSolidUiConnection;
    },
    get preferences() {
      return runtime.settings;
    },
    // Selection scopes local data; only session authorizes Pod requests.
    get selectedWebId() {
      return runtime.session?.webId || runtime.selectedWebId || '';
    },
    onConnect: null,
    onPreferences: null,
    onContext: null,
    get workspaceContext() {
      return runtime.workspaceContext;
    },
    set workspaceContext(value) {
      runtime.workspaceContext = value;
    }
  };
  runtime.host = host;
  const definition = {
    container: root.querySelector('.swb-suite-account-owner'),
    components: {
      solidDialog,
      solidDropdown,
      solidToast,
      muzeSolidUiAppToolbar,
      account: templates.account === undefined
        ? account
        : { ...account, templates: { 'suite-account': templates.account } },
      sessionServices,
      sessionRecovery,
      accountLifecycle,
      muzeSolidUiAccountPresenter,
      muzeSolidUiPopoverLifecycle,
      muzeSolidUiCapabilityDialog,
      suiteAppearance,
      ...accountOptions.components
    },
    data: {
      muzeSolidUiAppTools: [],
      muzeSolidUiAppToolbar: { hidden: '' },
      muzeSolidUiConnection: { permitsPodRequests: false },
      // Capture the app heading before its tab follows the active content.
      muzeSolidUiTitle: document.title,
      solidNotice: {
        title: '', text: '', visibility: { hidden: '' },
        action: { hidden: '' }, actionLabel: '',
        progressBar: { hidden: '', value: '0', max: '1' },
        progressDots: { hidden: '' }
      },
      muzeSolidUiEmbedded: { hidden: host.embedded ? null : '' },
      muzeSolidUiHeader: {
        'data-muze-solid-ui-content-view':
          embeddedContentOnly && host.embedded ? '' : null
      },
      muzeSolidUiMenuVisibility: { hidden: host.embedded ? '' : null },
      swbInspectVisibility: { hidden: window.top === window ? null : '' },
      muzeSolidUiDialog: {
        title: '',
        context: '',
        header: { hidden: null },
        close: { 'aria-label': 'Close dialog' },
        failureTitle: '',
        message: '',
        loading: { hidden: '' },
        loadingText: '',
        frame: { src: 'about:blank', hidden: '' },
        fallbackLabel: '',
        fallback: { href: '', hidden: '' },
        discard: { hidden: '' }
      },
      muzeSolidUiRecoveryVisibility: { hidden: '' },
      muzeSolidUiRecoveryButton: { disabled: null },
      muzeSolidUiRecoveryError: '',
      muzeSolidUiAccountView: { 'data-solid-view': 'loading' },
      muzeSolidUiAccountFrame: { src: 'about:blank', hidden: '' },
      accountName: '',
      muzeSolidUiProfileButton: { 'aria-label': 'View and edit your profile' },
      webId: launch.webId,
      logoutVisibility: { hidden: '' },
      message: launchError,
      headerMessage: errorToasts || toastMessages ? '' : launchError,
      connectButton: { disabled: null }
    },
    api: {
      PortConnection,
      readProfile,
      editProfileCapability,
      editPreferencesCapability,
      capabilityError,
      launchUrl,
      loadDocument,
      connectSession,
      accountAddress,
      authorizeProvider,
      logoutAccount,
      httpUrl,
      applyPreferences,
      preferenceConsumer,
      WorkspaceBroker,
      parseLaunchUrl,
      writeFragmentRoute,
      ManagedApp
    },
    runtime,
    ...overrides
  };
  const view = simply.app(prepareDefinition(definition));
  exposeDefinition(view, {
    ...sources,
    ...accountOptions.sources,
    account: {
      ...sources.account,
      templates: {
        'suite-account': { origin: 'packages/solid-app-ui/src/account.html' }
      }
    }
  });
  simply.installEvents(view);
  for (const name of [
    'manage',
    'message',
    'notify',
    'clearProgress',
    'run',
    'resource',
    'requireSession'
  ]) {
    host[name] = (...args) => view.actions[name](...args);
  }
  host.view = view;
  host.openAccount = () => view.actions.muzeSolidUiOpenAccount();
  host.readLocalPreferences = async () => {
    const state = await runtime.preferences.refresh();
    return { owner: state.owner, values: state.settings() };
  };
  runtime.dialog = root.querySelector('.connect-dialog');
  runtime.menu = root.querySelector('#muze-solid-ui-account-menu');
  view.actions.muzeSolidUiInitializeAccount();
  view.actions.muzeSolidUiInitializeCapability();
  host.muzeSolidUiInvoke = (...args) =>
    view.actions.muzeSolidUiInvokeCapability(...args);
  if (launchError && (errorToasts || toastMessages)) {
    view.actions.message(new Error(launchError));
  }
  view.actions.initialize();

  return host;
}
