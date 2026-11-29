import template from '../controls.html?template' with { type: 'text' };
import styles from './account.css' with { type: 'text' };
import {
  pictureColorStyle,
  profileInitials
} from '@muze-labs/solid-profile/colours.mjs';

// One view shows at a time; each is named by its data-swb-account-view.
const views = ['connection', 'logout', 'signin', 'waiting'];
export const swbAccount = {
  templates: { 'swb-account-controls': template },
  styles: { 'swb-account-controls': styles },
  events: {
    swbAccountOffer: {
      target: 'window', type: 'message', action: 'swb_accountOffer'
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
      // The trusted host reserves the popup synchronously in this user gesture.
      // Only session operations stay in the host; the app owns form feedback.
      try {
        if (!parent.muzeSolidUiAccountHost.reserveSignIn(window)) {
          throw new Error('account: Allow the sign-in popup, then retry.');
        }
        return this.actions.swb_accountOperation('connect', {
          webId: form.elements.webId.value
        }, 'waiting');
      }
      catch (error) {
        this.data.swb_accountMessage = error.message;
      }
    },
    swb_accountDisconnect() {
      return this.actions.swb_accountOperation('disconnect');
    },
    swb_accountLogout() {
      return this.actions.swb_accountOperation('logout');
    },
    swb_accountLogoutReview() {
      this.actions.swb_accountShow('logout');
    },
    swb_accountSwitch() {
      // Another WebID goes through the host's existing switching path.
      this.runtime.switching = true;
      this.data.webId = '';
      this.data.swb_accountMessage = '';
      this.actions.swb_accountShow('signin');
    },
    swb_accountBack() {
      this.runtime.switching = false;
      this.runtime.draftChanged = false;
      const owner = this.runtime.state?.owner || '';
      this.data.webId = owner;
      this.runtime.peer?.call('draft', owner).catch(() => {});
      this.actions.swb_accountShow('connection');
    },
    swb_accountProfile() {
      return this.actions.swb_accountOperation('profile');
    },
    swb_accountClose() {
      return this.runtime.peer?.call('close', null);
    }
  },
  actions: {
    swb_initializeAccount() {
      this.eventBindings.start();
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
          if (method === 'focus') {
            this.actions.swb_accountFocus();
            return null;
          }
          throw new Error('account: Unsupported host operation.');
        });
      try {
        const state = await this.runtime.peer.call('ready', null);
        this.actions.swb_accountState(state);
      }
      catch (error) {
        this.data.swb_accountMessage = error.message;
      }
    },
    swb_accountState(state) {
      const signedIn = state.controls?.hidden === null;
      const wasSignedIn = this.runtime.signedIn;
      this.runtime.state = state;
      this.runtime.owner = state.owner;
      this.runtime.signedIn = signedIn;
      if (!this.runtime.draftChanged && !this.runtime.switching) {
        this.data.webId = state.webId || '';
      }
      const name = state.name || state.owner || '';
      this.data.swb_accountName = name;
      this.data.swb_accountWebIdText =
        (state.owner || '').replace(/^https?:\/\//, '');
      this.data.swb_accountPicture = {
        'data-initials': profileInitials(name),
        style: pictureColorStyle(state.backgroundColor, state.highlightColor)
      };
      this.data.swb_accountStatus = state.status;
      const connected = state.connection === 'connected';
      const disconnected = state.connection === 'disconnected';
      this.data.swb_accountConnectRow = { hidden: connected ? '' : null };
      this.data.swb_accountDisconnectRow = {
        hidden: disconnected ? '' : null
      };
      this.data.swb_accountBackButton = { hidden: signedIn ? null : '' };
      this.data.swb_accountCancelButton = { hidden: signedIn ? '' : null };
      this.data.swb_accountMessage = state.message;
      this.data.swb_accountDisabled = {
        disabled: this.runtime.busy ? '' : null
      };
      this.api.applyPreferences(state.settings);
      // Keep a step the reader chose, unless signing in or out changed it.
      let view = this.runtime.view;
      if (!signedIn) {
        view = this.runtime.busy && view === 'waiting' ? view : 'signin';
        this.runtime.switching = false;
      }
      else if (!view || wasSignedIn === false || view === 'waiting' &&
          !this.runtime.busy) {
        view = this.runtime.switching ? 'signin' : 'connection';
      }
      this.actions.swb_accountShow(view);
    },
    swb_accountShow(view) {
      const changed = view !== this.runtime.view;
      this.runtime.view = view;
      for (const name of views) {
        const field = 'swb_account' + name[0].toUpperCase() + name.slice(1) +
          'View';
        this.data[field] = { hidden: name === view ? null : '' };
      }
      if (changed && this.runtime.focusReady) {
        this.actions.swb_accountFocus();
      }
    },
    swb_accountFocus(attempt = 0) {
      this.runtime.focusReady = true;
      const view = this.container.querySelector(
        '[data-swb-account-view="' + this.runtime.view + '"]'
      );
      const target = this.runtime.view === 'signin'
        ? view?.querySelector('[name=webId]')
        : view?.querySelector('.solid-title');
      // SimplyFlow shows the view and enables its controls in a later task.
      if (target && !target.matches(':disabled') && target.checkVisibility()) {
        target.focus();
      }
      else if (target && attempt < 20) {
        setTimeout(() => this.actions.swb_accountFocus(attempt + 1), 25);
      }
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
    async swb_accountOperation(method, input = {}, busyView = '') {
      if (this.runtime.busy || !this.runtime.peer) {
        return;
      }
      this.runtime.busy = true;
      this.data.swb_accountDisabled = { disabled: '' };
      this.data.swb_accountMessage = 'Working…';
      const previousView = this.runtime.view;
      if (busyView) {
        this.actions.swb_accountShow(busyView);
      }
      try {
        const state = await this.runtime.peer.call(method, {
          ...input, owner: this.runtime.owner
        }, { timeout: null });
        this.actions.swb_accountState(state);
      }
      catch (error) {
        this.data.swb_accountMessage = error.message;
      }
      finally {
        this.runtime.busy = false;
        this.data.swb_accountDisabled = { disabled: null };
        if (busyView && this.runtime.view === busyView) {
          // A finished or refused sign-in returns to the step it started from.
          this.actions.swb_accountShow(previousView);
        }
      }
    },
    swb_closeAccountPort() {
      this.runtime.peer?.close();
      this.eventBindings.stop();
    }
  }
};
