import { p as pictureColorStyle, a as profileInitials, k as componentSources0$1, l as openInspector, m as applyPreferences, q as suiteAppearance } from '../../shared/ui.js';
import { j as prepareDefinition, z as exposeDefinition, P as PortConnection } from '../../shared/data.js';

var template = "<div style=\"display:contents\"><div class=\"solid-app account-view swb-account-controls\"\n  data-simply-field=\"swb_accountView\" data-simply-transform=\"attributes\"\n  data-simply-attributes=\"style data-account-view\">\n  <div class=\"solid-app-scroll\">\n    <header class=\"solid-app-header\">\n      <p class=\"solid-context\" data-simply-field=\"swb_accountContext\"\n        data-simply-transform=\"escape_html\">Solid Workbench</p>\n      <h1 class=\"solid-title\" tabindex=\"-1\" data-simply-field=\"swb_accountTitle\"\n        data-simply-transform=\"escape_html\">account</h1>\n    </header>\n    <div class=\"solid-app-content\">\n\n      <section data-swb-account-view=\"standalone\" data-simply-field=\"swb_accountViews.standalone\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <p>Open Account from the corner of a Workbench app.</p>\n        <p><a class=\"solid-button\" href=\"../workbench/\">open Workbench</a></p>\n      </section>\n\n      <section data-swb-account-view=\"welcome\" data-simply-field=\"swb_accountViews.welcome\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <p class=\"account-lead\">Workbench keeps your things, such as contacts, files and notes, in a pod: storage on the web that is yours.</p>\n        <p>You choose who keeps your pod and who may see what in it. Any Solid app can work with it, and Workbench keeps nothing itself.</p>\n        <ul class=\"solid-list account-ways\">\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountGo\"\n            data-simply-value=\"signin\">\n            <svg class=\"ds-icon ds-icon-feather solid-row-icon\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#log-in\"></use>\n            </svg>sign in<span class=\"solid-row-note\">with the pod you have</span>\n          </button></li>\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountGo\"\n            data-simply-value=\"getpod\">\n            <svg class=\"ds-icon ds-icon-feather solid-row-icon\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#plus-circle\"></use>\n            </svg>get a pod<span class=\"solid-row-note\">choose who keeps your things</span>\n          </button></li>\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountLocal\">\n            <svg class=\"ds-icon ds-icon-feather solid-row-icon\" aria-hidden=\"true\">\n              <use href=\"../assets/feather-icons.svg#hard-drive\"></use>\n            </svg>not now<span class=\"solid-row-note\">start on this device, and move your things to a pod later</span>\n          </button></li>\n        </ul>\n      </section>\n\n      <section data-swb-account-view=\"connection\" data-simply-field=\"swb_accountViews.connection\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <header class=\"solid-record-head\">\n          <span class=\"solid-record-picture\" aria-hidden=\"true\"\n            data-simply-field=\"swb_accountInitials\" data-simply-transform=\"attributes\"\n            data-simply-attributes=\"data-initials style\"></span>\n          <div class=\"solid-record-titles\">\n            <p class=\"solid-context\" data-simply-field=\"swb_accountKind\"\n              data-simply-transform=\"escape_html\"></p>\n            <h2 class=\"solid-section-title\" data-simply-field=\"swb_accountName\"\n              data-simply-transform=\"escape_html\"></h2>\n            <p class=\"solid-record-subtitle\" data-simply-field=\"swb_accountOwner\"\n              data-simply-transform=\"escape_html\"></p>\n            <p class=\"solid-record-aside\" role=\"status\">\n              <span class=\"solid-sync\" data-simply-field=\"swb_accountStatusClass\"\n                data-simply-transform=\"attributes\" data-simply-attributes=\"class\">\n                <svg class=\"ds-icon ds-icon-feather solid-sync-icon\" aria-hidden=\"true\">\n                  <use data-simply-field=\"swb_accountStatusIcon\" data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"href\"></use>\n                </svg>\n                <span class=\"solid-sync-text\" data-simply-field=\"swb_accountStatus\"\n                  data-simply-transform=\"escape_html\"></span>\n              </span>\n            </p>\n          </div>\n        </header>\n        <div class=\"solid-alert solid-alert-warning\" data-simply-field=\"swb_accountOffline\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n          <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#cloud-off\"></use>\n          </svg>\n          <div class=\"solid-alert-body\">\n            <p class=\"solid-alert-title\">Working offline</p>\n            <p class=\"solid-alert-text\">Your changes are kept on this device.</p>\n          </div>\n        </div>\n        <ul class=\"solid-list solid-action-rows swb-logout-section\"\n          data-simply-field=\"swb_accountControls\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountProfile\">\n            view your public profile<span class=\"solid-row-note\">What anyone can read about you. You can edit it here.</span>\n          </button></li>\n          <li data-simply-field=\"swb_accountConnectRow\" data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\" hidden>\n            <button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountUseCurrent\">\n              connect<span class=\"solid-row-note\">Sync with your pod again.</span>\n            </button>\n          </li>\n          <li data-simply-field=\"swb_accountDisconnectRow\" data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\">\n            <button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountDisconnect\">\n              disconnect<span class=\"solid-row-note\">Pause syncing on this device. Your changes stay here until you connect.</span>\n            </button>\n          </li>\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountGo\"\n            data-simply-value=\"signin\">\n            switch account<span class=\"solid-row-note\">Sign in as someone else. Each account keeps its own things, here and in its pod.</span>\n          </button></li>\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountGo\"\n            data-simply-value=\"logout\">\n            log out<span class=\"solid-row-note\">Log out of Solid Workbench on this device.</span>\n          </button></li>\n        </ul>\n        <dl class=\"solid-properties account-facts\">\n          <div class=\"solid-property\" data-simply-field=\"swb_accountStorageVisibility\"\n            data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n            <dt>your pod</dt><dd data-simply-field=\"swb_accountStorage\"\n              data-simply-transform=\"escape_html\"></dd>\n          </div>\n          <div class=\"solid-property\" data-simply-field=\"swb_accountIssuerVisibility\"\n            data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n            <dt>signed in at</dt><dd data-simply-field=\"swb_accountIssuer\"\n              data-simply-transform=\"escape_html\"></dd>\n          </div>\n          <div class=\"solid-property\"><dt>on this device</dt>\n            <dd>Your local data is kept with this WebID.</dd>\n          </div>\n        </dl>\n      </section>\n\n      <section data-swb-account-view=\"signin\" data-simply-field=\"swb_accountViews.signin\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <div class=\"account-known\" data-simply-field=\"swb_accountKnownVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n          <h2 class=\"solid-legend\" id=\"swb-account-known\">used on this device</h2>\n          <ul class=\"solid-list\" aria-labelledby=\"swb-account-known\"\n            data-simply-list=\"swb_accountKnown\">\n            <template>\n              <li><button type=\"button\" class=\"solid-row\"\n                data-simply-command=\"swb_accountUseKnown\" data-simply-value=\":value.webId\">\n                <span class=\"solid-row-picture\" aria-hidden=\"true\" data-simply-field=\"picture\"\n                  data-simply-transform=\"attributes\" data-simply-attributes=\"data-initials style\"></span>\n                <span data-simply-field=\"name\" data-simply-transform=\"escape_html\"></span>\n                <span class=\"solid-row-note\" data-simply-field=\"address\"\n                  data-simply-transform=\"escape_html\"></span>\n              </button></li>\n            </template>\n          </ul>\n        </div>\n        <form class=\"solid-fields\" data-simply-command=\"swb_accountConnect\">\n          <div class=\"solid-field\">\n            <label class=\"solid-label\" for=\"swb-account-webid\">Your WebID, or where your pod is</label>\n            <input class=\"solid-control\" type=\"text\" inputmode=\"url\" name=\"webId\"\n              id=\"swb-account-webid\" data-simply-field=\"webId\" required\n              autocomplete=\"url\" autocapitalize=\"off\" spellcheck=\"false\"\n              placeholder=\"sam.example\" aria-describedby=\"swb-account-address-hint\">\n            <p class=\"solid-hint\" id=\"swb-account-address-hint\">\n              Your provider gave you this when you got your pod: your own address, such as sam.example, or your provider’s, such as pods.example.\n            </p>\n          </div>\n          <p class=\"solid-actions solid-actions-start\">\n            <button class=\"solid-button solid-button-primary\">Sign in</button>\n            <button type=\"button\" class=\"solid-button\" data-simply-command=\"swb_accountBack\" data-simply-field=\"swb_accountBackLabel\"\n              data-simply-transform=\"escape_html\">Back</button>\n          </p>\n        </form>\n        <ul class=\"solid-list solid-action-rows account-other\">\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountGo\"\n            data-simply-value=\"getpod\">new to Solid? get a pod<span class=\"solid-row-note\">choose who keeps your things</span></button></li>\n        </ul>\n      </section>\n\n      <section data-swb-account-view=\"getpod\" data-simply-field=\"swb_accountViews.getpod\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <form class=\"solid-fields\" data-simply-command=\"swb_accountChooseProvider\" novalidate>\n          <p>Choose who keeps your pod. Apps work the same with each of them, and you can move your things to another later.</p>\n          <fieldset class=\"solid-choices\">\n            <legend class=\"solid-legend\">Keep my pod with</legend>\n            <ul class=\"solid-checklist\" data-simply-list=\"swb_accountProviders\">\n              <template>\n                <li>\n                  <label class=\"solid-check-row\">\n                    <input class=\"solid-choice-input\" type=\"radio\" name=\"provider\"\n                      data-simply-field=\"input\" data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"value\">\n                    <span class=\"solid-check-text\">\n                      <span data-simply-field=\"name\" data-simply-transform=\"escape_html\"></span>\n                      <span class=\"solid-row-note\"><a target=\"_blank\" rel=\"noopener\"\n                        data-simply-field=\"link\" data-simply-transform=\"attributes\"\n                        data-simply-attributes=\"href aria-label hidden\"><span\n                          data-simply-field=\"displayHost\" data-simply-transform=\"escape_html\"></span></a><span\n                        data-simply-field=\"details\" data-simply-transform=\"escape_html\"></span></span>\n                    </span>\n                  </label>\n                </li>\n              </template>\n            </ul>\n            <p class=\"solid-error\" id=\"swb-account-provider-error\" role=\"alert\"\n              data-simply-field=\"swb_accountProviderError\"\n              data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n              Choose who keeps your pod.\n            </p>\n          </fieldset>\n          <p class=\"solid-caption\">Listed from <a href=\"https://solidproject.org/get_a_pod\" target=\"_blank\" rel=\"noopener\">solidproject.org/get_a_pod</a> in random order. Workbench is not one of them, and doesn’t choose for you.</p>\n          <p class=\"solid-actions solid-actions-start\">\n            <button type=\"submit\" class=\"solid-button solid-button-primary\">Continue</button>\n            <button type=\"button\" class=\"solid-button\" data-simply-command=\"swb_accountBack\">Back</button>\n          </p>\n        </form>\n      </section>\n\n      <section data-swb-account-view=\"handoff\" data-simply-field=\"swb_accountViews.handoff\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <ol class=\"account-steps\">\n          <li>Make your account at <span data-simply-field=\"swb_chosenProviderName\"\n            data-simply-transform=\"escape_html\"></span>, in a new tab: a name and a password.</li>\n          <li>Note your WebID, the address of your profile. You sign in with it, here and in other Solid apps.</li>\n          <li>Come back to this tab and sign in. Anything you started on this device moves to your new pod.</li>\n        </ol>\n        <p class=\"solid-actions solid-actions-start\">\n          <button type=\"button\" class=\"solid-button solid-button-primary\"\n            data-simply-command=\"swb_accountOpenProvider\"\n            data-simply-field=\"swb_openProviderLabel\"\n            data-simply-transform=\"escape_html\">Open provider</button>\n          <button type=\"button\" class=\"solid-button\" data-simply-command=\"swb_accountBack\">Back</button>\n        </p>\n        <ul class=\"solid-list solid-action-rows\" data-simply-field=\"swb_accountMadeVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountMadeSignIn\">\n            I have my account: sign in<span class=\"solid-row-note\"\n              data-simply-field=\"swb_chosenProviderAddress\"\n              data-simply-transform=\"escape_html\"></span>\n          </button></li>\n        </ul>\n      </section>\n\n      <section data-swb-account-view=\"signin-again\" data-simply-field=\"swb_accountViews.signin-again\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <p>Your sign-in has ended, so your pod can’t take changes from this device for now.</p>\n        <p class=\"solid-sync solid-sync-pending\">\n          <svg class=\"ds-icon ds-icon-feather solid-sync-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#upload-cloud\"></use>\n          </svg>\n          <span class=\"solid-sync-text\">Your changes are kept on this device.</span>\n        </p>\n        <p class=\"solid-actions solid-actions-start\">\n          <button type=\"button\" class=\"solid-button solid-button-primary\"\n            data-simply-command=\"swb_accountUseCurrent\">Sign in</button>\n          <button type=\"button\" class=\"solid-button\" data-simply-command=\"swb_accountClose\">Not now</button>\n        </p>\n        <ul class=\"solid-list solid-action-rows\">\n          <li><button type=\"button\" class=\"solid-row\" data-simply-command=\"swb_accountGo\"\n            data-simply-value=\"signin\">use another account\n            <span class=\"solid-row-note\">These changes wait on this device until you sign in again.</span>\n          </button></li>\n        </ul>\n      </section>\n\n      <section class=\"solid-fields\" data-swb-account-view=\"logout\" data-simply-field=\"swb_accountViews.logout\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <p>Signing out ends your connection on this device. Your synced data stays in your pod.</p>\n        <p>Your local changes stay on this device with your WebID. Sign in with the same WebID to sync them.</p>\n        <p class=\"solid-actions solid-actions-start\">\n          <button type=\"button\" class=\"solid-button solid-button-primary\"\n            data-simply-command=\"swb_accountLogout\">Log out</button>\n          <button type=\"button\" class=\"solid-button\" data-simply-command=\"swb_accountBack\">Cancel</button>\n        </p>\n      </section>\n\n      <section style=\"display: contents\" data-swb-account-view=\"waiting\" data-simply-field=\"swb_accountViews.waiting\"\n        data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\" hidden>\n        <div class=\"solid-progress\" aria-hidden=\"true\">\n  <span class=\"solid-progress-dot\"></span><span class=\"solid-progress-dot\"></span>\n  <span class=\"solid-progress-dot\"></span><span class=\"solid-progress-dot\"></span>\n  <span class=\"solid-progress-dot\"></span>\n</div>\n\n        <p class=\"solid-status\" role=\"status\" data-simply-field=\"swb_waitingStatus\"\n          data-simply-transform=\"escape_html\"></p>\n        <p class=\"solid-caption\">No window? Allow pop-ups for this site, then open it again.</p>\n        <p class=\"solid-actions solid-actions-start\">\n          <button type=\"button\" class=\"solid-button\" data-simply-command=\"swb_accountReopen\"\n            data-simply-field=\"swb_accountReopenVisibility\" data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\" hidden>Open it again</button>\n          <button type=\"button\" class=\"solid-button\" data-simply-command=\"swb_accountClose\">Cancel</button>\n        </p>\n      </section>\n      <p class=\"swb-account-message\" role=\"status\" data-simply-field=\"swb_accountMessage\"\n        data-simply-transform=\"escape_html\"></p>\n    </div>\n  </div>\n</div>\n</div>";

var styles = "@layer page {\n  .swb-account-controls {\n    background: var(--solid-surface);\n    color: var(--solid-text);\n    overflow-wrap: anywhere;\n  }\n  .swb-account-controls :is(.solid-context, .swb-account-message):empty {\n    display: none;\n  }\n  .swb-account-controls [data-swb-account-view] > p:not([class]),\n  .swb-account-controls [data-swb-account-view] > form > p:not([class]) {\n    max-inline-size: 34rem;\n  }\n}\n";

// First six hosted pod providers from https://solidproject.org/get_a_pod.
// Each entry pairs the directory's registration link and metadata with its
// verified OpenID Provider issuer address for signing in afterwards.
const podProviders = [
  {
    id: 'brolly.id',
    name: 'brolly.id',
    url: 'https://www.brolly.id/',
    displayHost: 'www.brolly.id',
    organization: 'Stucco Software',
    location: 'US',
    issuer: 'https://brolly.id/'
  },
  {
    id: 'data-pod',
    name: 'Data Pod',
    url: 'https://igrant.io/datapod.html',
    displayHost: 'igrant.io/datapod.html',
    organization: 'iGrant.io.Sweden',
    location: 'EU',
    issuer: 'https://datapod.igrant.io/'
  },
  {
    id: 'inrupt-pod-spaces',
    name: 'Inrupt Pod Spaces',
    url: 'https://start.inrupt.com/profile',
    displayHost: 'start.inrupt.com/profile',
    organization: 'Inrupt Inc.',
    location: 'US & EU; or Asia Pacific',
    issuer: 'https://login.inrupt.com/'
  },
  {
    id: 'privatedatapod.com',
    name: 'privatedatapod.com',
    url: 'https://privatedatapod.com/',
    displayHost: 'privatedatapod.com',
    organization: 'Pod42 LLC',
    location: 'US',
    issuer: 'https://privatedatapod.com/'
  },
  {
    id: 'redpencil.io',
    name: 'redpencil.io',
    url: 'https://solid.redpencil.io/',
    displayHost: 'solid.redpencil.io',
    organization: 'redpencil.io',
    location: 'EU',
    issuer: 'https://solid.redpencil.io/'
  },
  {
    id: 'solid.openlinksw.com',
    name: 'solid.openlinksw.com',
    url: 'https://solid.openlinksw.com:8445/register',
    displayHost: 'solid.openlinksw.com:8445',
    organization: 'OpenLink Software',
    location: 'US',
    issuer: 'https://solid.openlinksw.com:8445/'
  }
];

function shuffledProviders(random = Math.random) {
  const list = podProviders.slice();
  for (let index = list.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = list[index];
    list[index] = list[swap];
    list[swap] = current;
  }
  return list;
}

function findProvider(id) {
  return podProviders.find((provider) => provider.id === id) || null;
}

const views = {
  standalone: 'account',
  welcome: 'welcome',
  connection: 'account',
  signin: 'sign in',
  'signin-again': 'sign in again',
  getpod: 'get a pod',
  handoff: 'get a pod',
  logout: 'log out',
  waiting: 'signing in'
};

function displayAddress(value, includePath = false) {
  const url = URL.parse(value || '');
  if (!url) {
    return value || '';
  }
  return includePath
    ? url.host + (url.pathname === '/' ? '' : url.pathname) + url.hash
    : url.host;
}

const swbAccount = {
  templates: { 'swb-account-controls': template },
  styles: { 'swb-account-controls': styles },
  events: {
    swbAccountOffer: {
      target: 'window', type: 'message', action: 'swb_accountOffer'
    },
    swbAccountResize: {
      target() {
        return window.frameElement?.ownerDocument.defaultView || window;
      },
      type: 'resize', action: 'swb_syncAccountTitleSize'
    },
    swbAccountDraft: {
      target() {
        return this.container;
      },
      type: 'input', action: 'swb_accountDraft'
    },
    swbAccountProviderChange: {
      target() {
        return this.container;
      },
      type: 'change', action: 'swb_accountProviderChange'
    },
    swbAccountEscape: {
      target: 'window', type: 'keydown', action: 'swb_accountEscape'
    },
    swbAccountUnload: {
      target: 'window', type: 'pagehide', action: 'swb_closeAccountPort'
    }
  },
  commands: {
    swb_accountConnect(form) {
      return this.actions.swb_beginSignIn(form.elements.webId.value);
    },
    swb_accountUseCurrent() {
      return this.actions.swb_beginSignIn(this.runtime.owner);
    },
    swb_accountUseKnown(_button, webId) {
      return this.actions.swb_beginSignIn(webId);
    },
    swb_accountGo(_button, view) {
      if (this.runtime.busy) {
        return;
      }
      this.data.swb_accountMessage = '';
      if (this.runtime.accountView && this.runtime.accountView !== view) {
        this.runtime.accountTrail.push(this.runtime.accountView);
      }
      if (view === 'signin' && this.runtime.hasAccount) {
        this.data.webId = '';
      }
      if (view === 'getpod') {
        this.actions.swb_prepareProviders();
      }
      this.actions.swb_showAccountView(view, true);
    },
    swb_accountLocal() {
      if (this.runtime.busy) {
        return;
      }
      return this.runtime.peer?.call('local', null);
    },
    swb_accountChooseProvider(form) {
      if (this.runtime.busy) {
        return;
      }
      const checked = form.querySelector('input[name=provider]:checked');
      const choice = checked ? checked.value : '';
      if (!choice) {
        this.data.swb_accountProviderError = { hidden: null };
        form.querySelector('input[name=provider]')?.focus();
        return;
      }
      this.data.swb_accountProviderError = { hidden: '' };
      this.runtime.accountTrail.push('getpod');
      if (choice === 'organisation' || choice === 'own') {
        this.runtime.draftChanged = true;
        this.data.webId = '';
        this.actions.swb_showAccountView('signin', true);
        return;
      }
      const provider = findProvider(choice);
      if (!provider) {
        return;
      }
      this.runtime.chosenProvider = provider;
      this.data.swb_chosenProviderName = provider.name;
      this.data.swb_openProviderLabel = 'Open ' + provider.name;
      this.data.swb_chosenProviderAddress = displayAddress(provider.issuer);
      this.data.swb_accountMadeVisibility = { hidden: '' };
      this.actions.swb_showAccountView('handoff', true);
    },
    swb_accountOpenProvider() {
      const provider = this.runtime.chosenProvider;
      if (!provider) {
        return;
      }
      window.open(provider.url, '_blank', 'noopener');
      this.data.swb_accountMadeVisibility = { hidden: null };
    },
    swb_accountMadeSignIn() {
      const provider = this.runtime.chosenProvider;
      if (!provider || this.runtime.busy) {
        return;
      }
      this.runtime.accountTrail.push('handoff');
      this.runtime.draftChanged = true;
      this.data.webId = displayAddress(provider.issuer);
      this.actions.swb_showAccountView('signin', true);
    },
    swb_accountProfile() {
      return this.runtime.peer?.call('profile', { owner: this.runtime.owner });
    },
    swb_accountReopen() {
      if (!parent.muzeSolidUiAccountHost.focusSignIn(window)) {
        this.actions.swb_beginSignIn(this.runtime.signInAddress);
      }
    },
    swb_accountBack() {
      if (this.runtime.busy) {
        return;
      }
      this.data.swb_accountMessage = '';
      this.data.swb_accountProviderError = { hidden: '' };
      const previous = this.runtime.accountTrail.pop();
      if (previous) {
        if (previous === 'connection' || previous === 'signin-again') {
          this.runtime.draftChanged = false;
          this.data.webId = this.runtime.owner || '';
        }
        return this.actions.swb_showAccountView(previous, true);
      }
      if (this.runtime.accountHome === 'connection' ||
          this.runtime.accountHome === 'signin-again') {
        this.runtime.draftChanged = false;
        this.data.webId = this.runtime.owner || '';
        return this.actions.swb_showAccountView(this.runtime.accountHome, true);
      }
      if (this.runtime.accountView !== 'welcome') {
        return this.actions.swb_showAccountView('welcome', true);
      }
      return this.commands.call('swb_accountClose');
    },
    swb_accountDisconnect() {
      return this.actions.swb_accountOperation('disconnect');
    },
    swb_accountLogout() {
      return this.actions.swb_accountOperation('logout');
    },
    swb_accountClose() {
      return this.runtime.peer?.call('close', null);
    }
  },
  actions: {
    swb_initializeAccount() {
      this.runtime.accountTrail = [];
      this.runtime.chosenProvider = null;
      this.eventBindings.start();
      this.actions.swb_showAccountView(parent === window ? 'standalone' : 'welcome');
      if (parent !== window) {
        parent.postMessage({ type: 'solid-apps:account-ready' }, location.origin);
      }
    },
    async swb_prepareProviders() {
      const items = shuffledProviders().map((provider) => ({
        input: { value: provider.id },
        name: provider.name,
        link: {
          href: provider.url,
          'aria-label': provider.displayHost + ', ' + provider.name +
            ' website, in a new tab',
          hidden: null
        },
        displayHost: provider.displayHost,
        details: ' · ' + provider.organization + ' · ' + provider.location
      }));
      items.push(
        {
          input: { value: 'organisation' },
          name: 'my work or school',
          link: { href: '', 'aria-label': '', hidden: '' },
          displayHost: '',
          details: 'If they give you a pod, ask them for its address and ' +
            'sign in with it.'
        },
        {
          input: { value: 'own' },
          name: 'my own server',
          link: { href: '', 'aria-label': '', hidden: '' },
          displayHost: '',
          details: 'Install a Solid server where you like, then sign in ' +
            'with its address.'
        }
      );
      this.data.swb_accountProviders = items;
      this.data.swb_accountProviderError = { hidden: '' };
      await this.binding.whenIdle();
      for (const radio of this.container.querySelectorAll(
        'input[name=provider]'
      )) {
        radio.checked = false;
      }
    },
    swb_accountProviderChange(event) {
      if (event.target.name === 'provider') {
        this.data.swb_accountProviderError = { hidden: '' };
      }
    },
    async swb_accountOffer(event) {
      if (event.source !== parent || event.origin !== location.origin ||
          event.data?.type !== 'solid-apps:account-port' || !event.ports[0] ||
          this.runtime.peer) {
        return;
      }
      this.runtime.peer = new this.api.PortConnection(event.ports[0],
        (method, input) => {
          if (method === 'state') {
            this.actions.swb_accountState(input);
            return null;
          }
          if (method === 'provider' && this.runtime.accountView === 'waiting') {
            this.actions.swb_waitForProvider(input);
            return null;
          }
          if (method === 'focus') {
            this.actions.swb_focusAccountView();
            return null;
          }
          throw new Error('account: Unsupported host operation.');
        });
      try {
        const state = await this.runtime.peer.call('ready', null);
        await this.actions.swb_accountState(state);
        await this.binding.whenIdle();
        await this.runtime.peer.call('present', null);
      }
      catch (error) {
        this.data.swb_accountMessage = error.message;
      }
    },
    swb_showAccountView(view, focus = false) {
      if (!Object.hasOwn(views, view)) {
        return;
      }
      this.runtime.accountView = view;
      const switching = view === 'signin' && Boolean(this.runtime.hasAccount);
      this.data.swb_accountKnownVisibility = {
        hidden: !switching && this.data.swb_accountKnown.length ? null : ''
      };
      this.data.swb_accountView['data-account-view'] = view;
      this.actions.swb_accountHeading();
      this.data.swb_accountViews = Object.fromEntries(
        Object.keys(views).map((name) => [name, {
          hidden: name === view ? null : ''
        }])
      );
      if (focus) {
        this.actions.swb_focusAccountView();
      }
    },
    swb_accountHeading() {
      const { accountView, hasAccount, accountProvider, chosenProvider } =
        this.runtime;
      let context = 'Solid Workbench';
      let title = views[accountView];
      if (accountView === 'logout' || accountView === 'signin-again') {
        context = this.data.swb_accountName;
      }
      else if (accountView === 'signin') {
        context = this.runtime.signedOut ? 'logged out' :
          hasAccount ? 'switch account' : 'welcome';
      }
      else if (accountView === 'getpod') {
        context = 'welcome';
      }
      else if (accountView === 'handoff') {
        context = 'get a pod';
        if (chosenProvider) {
          title = 'at ' + chosenProvider.name;
        }
      }
      else if (accountView === 'waiting' && accountProvider) {
        context = 'sign in';
        title = 'at ' + accountProvider;
      }
      this.data.swb_accountContext = context;
      this.data.swb_accountTitle = title;
    },
    async swb_focusAccountView() {
      await this.binding.whenIdle();
      const target = this.runtime.accountView === 'signin'
        ? '[name=webId]' : '.solid-title';
      this.container.querySelector(target)?.focus();
    },
    swb_syncAccountTitleSize() {
      const frame = window.frameElement;
      if (frame?.matches('.muze-solid-ui-account-frame')) {
        const { fontSize } = frame.ownerDocument.defaultView.getComputedStyle(frame);
        this.data.swb_accountView.style = '--solid-title-size: ' + fontSize;
      }
    },
    swb_accountState(state) {
      this.runtime.owner = state.owner;
      this.runtime.signedOut = state.signedOut;
      this.runtime.accountIssuer = state.issuer;
      const hasAccount = state.controls.hidden === null;
      this.runtime.hasAccount = hasAccount;
      const needsSignIn = state.connection === 'sign-in-again';
      const canConnect = state.connection === 'disconnected' ||
        state.connection === 'not-authorized';
      const previousHome = this.runtime.accountHome;
      this.runtime.accountHome = hasAccount
        ? (needsSignIn ? 'signin-again' : 'connection')
        : (state.signedOut || Boolean(state.webId) ? 'signin' : 'welcome');
      if (!this.runtime.draftChanged && !hasAccount) {
        this.data.webId = state.webId || '';
      }
      this.data.swb_accountOwner = hasAccount ? displayAddress(state.owner, true) : '';
      this.data.swb_accountName = state.name || state.owner;
      this.data.swb_accountInitials = {
        'data-initials': profileInitials(state.name || state.owner),
        style: pictureColorStyle(state.backgroundColor, state.highlightColor)
      };
      this.data.swb_accountKind = state.connection === 'disconnected'
        ? 'disconnected' : canConnect ? '' : 'signed in as';
      const offline = state.status === 'Offline';
      const [kind, icon, status] = offline
        ? ['offline', 'cloud-off', 'offline · changes stay on this device']
        : needsSignIn
          ? ['signin', 'log-in', 'sign in to sync']
          : canConnect
            ? ['pending', 'upload-cloud', 'syncing paused']
            : ['pending', 'cloud', 'ready to sync'];
      this.data.swb_accountStatus = status;
      this.data.swb_accountStatusClass = { class: 'solid-sync solid-sync-' + kind };
      this.data.swb_accountStatusIcon = { href: '../assets/feather-icons.svg#' + icon };
      this.data.swb_accountOffline = { hidden: offline ? null : '' };
      this.data.swb_accountStorage = displayAddress(state.storage);
      this.data.swb_accountStorageVisibility = { hidden: state.storage ? null : '' };
      this.data.swb_accountIssuer = displayAddress(state.issuer);
      this.data.swb_accountIssuerVisibility = {
        hidden: state.issuer && state.connection !== 'not-authorized' ? null : ''
      };
      this.data.swb_accountControls = state.controls;
      this.data.swb_accountBackLabel = 'Back';
      this.data.swb_accountConnectRow = { hidden: canConnect ? null : '' };
      this.data.swb_accountDisconnectRow = {
        hidden: state.hasSession && state.connection !== 'disconnected'
          ? null : ''
      };
      if (state.accounts) {
        this.data.swb_accountKnown = state.accounts.map(({ label, webId, pictureStyle }) => ({
          webId, name: label || displayAddress(webId), address: displayAddress(webId),
          picture: {
            'data-initials': profileInitials(label || webId),
            style: pictureStyle
          }
        }));
        const switching = this.runtime.accountView === 'signin' && hasAccount;
        this.data.swb_accountKnownVisibility = {
          hidden: !switching && state.accounts.length ? null : ''
        };
      }
      if (!this.runtime.busy && (!previousHome ||
          this.runtime.accountView === previousHome)) {
        this.runtime.accountTrail = [];
        this.actions.swb_showAccountView(
          this.runtime.accountHome,
          Boolean(previousHome && previousHome !== this.runtime.accountHome)
        );
      }
      else {
        this.actions.swb_accountHeading();
      }
      const designReady = this.api.applyPreferences(state.settings);
      this.actions.swb_syncAccountTitleSize();
      return designReady;
    },
    swb_beginSignIn(webId) {
      if (this.runtime.busy || !this.runtime.peer) {
        return;
      }
      // Reserve the popup in the originating click or form submission.
      this.runtime.signInAddress = webId;
      try {
        if (!parent.muzeSolidUiAccountHost.reserveSignIn(window)) {
          throw new Error('account: Allow the sign-in popup, then retry.');
        }
        return this.actions.swb_accountOperation('connect', { webId });
      }
      catch (error) {
        this.data.swb_accountMessage = error.message;
        const address = displayAddress(URL.parse(webId) ? webId : 'https://' + webId);
        this.runtime.accountProvider = address;
        this.data.swb_waitingStatus = 'Open the sign-in window to continue.';
        this.data.swb_accountReopenVisibility = { hidden: null };
        this.actions.swb_showAccountView('waiting', true);
      }
    },
    swb_waitForProvider(address) {
      this.runtime.accountProvider = displayAddress(
        URL.parse(address) ? address : 'https://' + address
      );
      const provider = this.runtime.accountProvider;
      this.data.swb_waitingStatus = provider
        ? 'Finish signing in at ' + provider + ', in the window that opened.'
        : 'Finish signing in using the window that opened.';
      this.actions.swb_accountHeading();
    },
    swb_accountEscape(event) {
      // Escape in a child document does not reach the parent's native dialog.
      if (event.key === 'Escape' && !event.defaultPrevented &&
          !event.isComposing && !event.repeat &&
          !this.container.ownerDocument.querySelector(':modal, :popover-open')) {
        event.preventDefault();
        this.runtime.peer?.call('close', null).catch(() => {});
      }
    },
    swb_accountDraft(event) {
      if (event.target.name === 'webId') {
        this.runtime.draftChanged = true;
        this.runtime.peer?.call('draft', event.target.value).catch(() => {});
      }
    },
    async swb_accountOperation(method, input = {}) {
      if (this.runtime.busy || !this.runtime.peer) {
        return;
      }
      this.runtime.busy = true;
      const view = this.runtime.accountView;
      if (method === 'connect') {
        const issuer = input.webId === this.runtime.owner && this.runtime.accountIssuer;
        this.actions.swb_waitForProvider(issuer || input.webId);
        this.data.swb_accountReopenVisibility = { hidden: null };
        this.actions.swb_showAccountView('waiting', true);
      }
      this.data.swb_accountMessage = method === 'connect' ? '' : 'Working…';
      try {
        const state = await this.runtime.peer.call(method, {
          ...input, owner: this.runtime.owner
        }, { timeout: null });
        this.actions.swb_accountState(state);
        this.data.swb_accountMessage = state.feedback || '';
      }
      catch (error) {
        this.data.swb_accountMessage = error.message;
      }
      finally {
        this.runtime.busy = false;
        if (method === 'connect') {
          this.runtime.accountProvider = '';
          const next = this.runtime.hasAccount && view !== 'waiting'
            ? view : 'signin';
          this.actions.swb_showAccountView(next, true);
        }
      }
    },
    swb_closeAccountPort() {
      this.runtime.peer?.close();
      this.eventBindings.stop();
    }
  }
};

var componentSources0 = { "swbAccount": { url: new URL('../../authoring/account-swbAccount.entries-BL7BwbnC.js', import.meta.url).href } };

var sources = { "swbAccount": componentSources0["swbAccount"], "suiteAppearance": componentSources0$1["suiteAppearance"] };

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
ui.actions.swb_initializeAccount();
globalThis.swbAccountApp = ui;
//# sourceMappingURL=index.js.map
