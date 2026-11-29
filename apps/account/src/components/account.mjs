import template from '../controls.html?template' with { type: 'text' };
import styles from './account.css' with { type: 'text' };
import { pictureColorStyle, profileInitials } from '@muze-labs/solid-profile/colours.mjs';
const views = {
  standalone: 'account',
  connection: 'account',
  signin: 'sign in',
  'signin-again': 'sign in again',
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

export const swbAccount = {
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
      if (view === 'signin' && this.runtime.accountHome !== 'signin') {
        this.data.webId = '';
      }
      this.actions.swb_showAccountView(view, true);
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
      if (this.runtime.accountHome === 'signin') {
        return this.commands.call('swb_accountClose');
      }
      this.runtime.draftChanged = false;
      this.data.webId = this.runtime.owner || '';
      this.actions.swb_showAccountView(this.runtime.accountHome, true);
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
      this.eventBindings.start();
      this.actions.swb_showAccountView(parent === window ? 'standalone' : 'signin');
      if (parent !== window) {
        parent.postMessage({ type: 'solid-apps:account-ready' }, location.origin);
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
        this.actions.swb_accountState(state);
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
      const switching = view === 'signin' && this.runtime.accountHome !== 'signin';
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
      const { accountView, owner, accountProvider } = this.runtime;
      let context = 'Solid Workbench';
      let title = views[accountView];
      if (accountView === 'logout' || accountView === 'signin-again') {
        context = this.data.swb_accountName;
      }
      else if (accountView === 'signin') {
        context = this.runtime.signedOut ? 'logged out' :
          owner ? 'switch account' : 'Solid Workbench';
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
      const needsSignIn = state.connection === 'sign-in-again';
      const canConnect = state.connection === 'disconnected' ||
        state.connection === 'not-authorized';
      const previousHome = this.runtime.accountHome;
      this.runtime.accountHome = hasAccount
        ? (needsSignIn ? 'signin-again' : 'connection') : 'signin';
      if (!this.runtime.busy && (!previousHome ||
          this.runtime.accountView === previousHome)) {
        this.actions.swb_showAccountView(
          this.runtime.accountHome, Boolean(previousHome && previousHome !== this.runtime.accountHome)
        );
      }
      if (!this.runtime.draftChanged && this.runtime.accountHome === 'signin') {
        this.data.webId = state.webId || '';
      }
      this.data.swb_accountOwner = hasAccount ? displayAddress(state.owner, true) : '';
      this.data.swb_accountName = state.name || state.owner;
      this.actions.swb_accountHeading();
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
      this.data.swb_accountBackLabel = hasAccount ? 'Back' : 'Cancel';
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
        const switching = this.runtime.accountView === 'signin' &&
          this.runtime.accountHome !== 'signin';
        this.data.swb_accountKnownVisibility = {
          hidden: !switching && state.accounts.length ? null : ''
        };
      }
      this.api.applyPreferences(state.settings);
      this.actions.swb_syncAccountTitleSize();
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
          const next = this.runtime.accountHome === 'signin' || view === 'waiting'
            ? 'signin' : view;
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
