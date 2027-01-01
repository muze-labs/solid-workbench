import { pictureColorStyle } from '@muze-labs/solid-profile/colours.mjs';
import { readableErrorMessage } from './session-services.mjs';
import template from '../account-dialog.html?template' with { type: 'text' };
export const muzeSolidUiAccountPresenter = {
  templates: { 'muze-solid-ui-account-dialog': template },
  behaviors: {
    muzeSolidUiAccountFrame(frame) {
      const observer = new MutationObserver(() =>
        this.actions.muzeSolidUiFocusAccount()
      );
      observer.observe(frame, {
        attributes: true, attributeFilter: ['hidden']
      });
      return () => observer.disconnect();
    },
    muzeSolidUiConnectionDialog(dialog) {
      const cancel = (event) => {
        if (event.cancelable) {
          event.preventDefault();
        }
        this.commands.call('closeConnect');
      };
      dialog.addEventListener('cancel', cancel);
      return () => dialog.removeEventListener('cancel', cancel);
    }
  },
  actions: {
    muzeSolidUiInitializeAccount() {
      const frame = this.runtime.root.querySelector(
        '.muze-solid-ui-account-frame'
      );
      this.runtime.accountFrame = frame;
      this.runtime.accountUrl = new URL('../account/?dialog', location.href).href;
      this.runtime.accountListener = (event) =>
        this.actions.muzeSolidUiAttachAccount(event);
      window.addEventListener('message', this.runtime.accountListener);
      // A MessagePort cannot transfer a popup WindowProxy. Reserve it directly
      // in the trusted frame's click stack, so Metro receives a real user gesture.
      this.runtime.accountHost = {
        focusSignIn: (source) => {
          const popup = this.runtime.accountActivePopup;
          if (this.actions.muzeSolidUiAccountSource(source) && popup && !popup.closed) {
            popup.focus();
            return true;
          }
          return false;
        },
        reserveSignIn: (source) => {
          if (!this.actions.muzeSolidUiAccountSource(source) ||
              !this.runtime.accountPeer) {
            throw new Error('solid-app-ui: Account controls are unavailable.');
          }
          this.runtime.accountPopup?.close();
          this.runtime.accountPopup = window.open(
            '', '_blank', 'popup,width=520,height=720'
          );
          return Boolean(this.runtime.accountPopup);
        }
      };
      globalThis.muzeSolidUiAccountHost = this.runtime.accountHost;
    },
    muzeSolidUiAccountSource(source) {
      const frame = this.runtime.accountFrame;
      return this.runtime.dialog.open && source === frame.contentWindow &&
        frame.src === this.runtime.accountUrl;
    },
    muzeSolidUiAccountSnapshot() {
      const session = this.runtime.session;
      const profile = session?.profile
        ? this.api.readProfile(session.profile) : {};
      let onboarding = '';
      try {
        onboarding = localStorage.getItem('solid-apps.onboarding') || '';
      }
      catch {}
      return {
        owner: this.runtime.host.selectedWebId,
        signedOut: Boolean(this.runtime.accountSignedOut) ||
          (!this.runtime.host.selectedWebId && onboarding === 'signed-out'),
        webId: this.runtime.accountDraft ?? this.data.webId,
        status: this.data.muzeSolidUiAccountStatus,
        statusIcon: this.data.muzeSolidUiStatusIcon?.href || '',
        connection: this.runtime.accountConnection || 'signed-out',
        name: this.runtime.accountName || '',
        backgroundColor: profile.backgroundColor || '',
        highlightColor: profile.highlightColor || '',
        hasSession: Boolean(session),
        storage: session?.storage?.[0] || '',
        issuer: session?.issuer || '',
        controls: { hidden: this.data.logoutVisibility.hidden },
        settings: {
          designLanguage: this.runtime.settings.designLanguage,
          theme: this.runtime.settings.theme,
          textScale: this.runtime.settings.textScale,
          density: this.runtime.settings.density,
          language: this.runtime.settings.language,
          accent: this.runtime.settings.accent
        }
      };
    },
    muzeSolidUiPublishAccount() {
      this.runtime.accountPeer?.call(
        'state', this.actions.muzeSolidUiAccountSnapshot(), { timeout: 2000 }
      ).catch(() => {});
    },
    async muzeSolidUiOpenAccount() {
      this.runtime.accountPeer?.close();
      this.runtime.accountPeer = null;
      clearTimeout(this.runtime.accountLoadTimer);
      this.runtime.accountPresented = false;
      this.runtime.accountFocusRequested = false;
      this.data.muzeSolidUiAccountView = { 'data-solid-view': 'loading' };
      const generation = (this.runtime.accountGeneration || 0) + 1;
      this.runtime.accountGeneration = generation;
      // Workbench can request controls while a previous presentation is closing.
      await Promise.all([this.runtime.accountClosing, this.runtime.opening]);
      if (generation !== this.runtime.accountGeneration) {
        return;
      }
      this.data.muzeSolidUiAccountFrame = { src: 'about:blank', hidden: '' };
      this.actions.solidOpenDialog(this.runtime.dialog);
      // Commit the blank binding before reloading, including on Retry.
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (generation !== this.runtime.accountGeneration) {
        return;
      }
      this.data.muzeSolidUiAccountFrame = {
        src: this.runtime.accountUrl, hidden: ''
      };
      this.runtime.accountLoadTimer = setTimeout(() => {
        if (!this.runtime.accountPresented && this.runtime.dialog.open) {
          this.data.muzeSolidUiAccountView = { 'data-solid-view': 'failed' };
        }
      }, 8000);
    },
    muzeSolidUiAttachAccount(event) {
      if (event.origin !== location.origin ||
          event.data?.type !== 'solid-apps:account-ready' ||
          !this.actions.muzeSolidUiAccountSource(event.source) ||
          this.runtime.accountPeer) {
        return;
      }
      const channel = new MessageChannel();
      const peer = new this.api.PortConnection(channel.port1,
        (method, input) => this.actions.muzeSolidUiAccountRequest(
          peer, method, input
        ));
      this.runtime.accountPeer = peer;
      event.source.postMessage(
        { type: 'solid-apps:account-port' }, location.origin, [channel.port2]
      );
    },
    muzeSolidUiFocusAccount() {
      if (!this.runtime.accountPresented ||
          this.runtime.accountFocusRequested ||
          !this.runtime.accountPeer || this.runtime.accountFrame.hidden ||
          !this.runtime.dialog.open) {
        return;
      }
      this.runtime.accountFocusRequested = true;
      this.runtime.accountPeer.call('focus', null).catch(() => {});
    },
    async muzeSolidUiAccountRequest(peer, method, input) {
      if (peer !== this.runtime.accountPeer || !this.runtime.dialog.open) {
        throw new Error('solid-app-ui: Account dialog is no longer active.');
      }
      if (method === 'ready') {
        const accounts = await this.runtime.accountIndex.listAccounts()
          .catch(() => []);
        if (peer !== this.runtime.accountPeer || !this.runtime.dialog.open) {
          return null;
        }
        return {
          ...this.actions.muzeSolidUiAccountSnapshot(),
          accounts: accounts.map(({ webId, label, backgroundColor, highlightColor }) => ({
            webId, label, pictureStyle: pictureColorStyle(backgroundColor, highlightColor)
          }))
        };
      }
      if (method === 'present') {
        // Keep the loading view until Account has rendered its first step.
        this.runtime.accountPresented = true;
        clearTimeout(this.runtime.accountLoadTimer);
        this.data.muzeSolidUiAccountView = { 'data-solid-view': 'ready' };
        this.data.muzeSolidUiAccountFrame = {
          src: this.runtime.accountUrl, hidden: null
        };
        this.actions.muzeSolidUiFocusAccount();
        return null;
      }
      if (method === 'draft' && typeof input === 'string') {
        this.runtime.accountDraft = input;
        return null;
      }
      if (method === 'close') {
        // Reply before disposing the port/frame that owns this request.
        setTimeout(() => {
          if (peer === this.runtime.accountPeer) {
            this.commands.call('closeConnect');
          }
        }, 0);
        return null;
      }
      if (method === 'local') {
        try {
          localStorage.setItem('solid-apps.onboarding', 'local');
        }
        catch {}
        setTimeout(async () => {
          if (peer === this.runtime.accountPeer) {
            await this.commands.call('closeConnect');
            this.actions.notify(
              'Working on this device. Sign in when you want your things in a pod.'
            );
          }
        }, 0);
        return null;
      }
      if (input?.owner !== this.runtime.host.selectedWebId) {
        throw new Error('solid-app-ui: Account changed. Reopen account controls.');
      }
      if (method === 'connect') {
        const popup = this.runtime.accountPopup;
        this.runtime.accountPopup = null;
        this.runtime.accountActivePopup = popup;
        if (!popup) {
          throw new Error('solid-app-ui: Allow the sign-in popup, then retry.');
        }
        try {
          const webId = this.api.accountAddress(input.webId);
          const host = this.runtime.host;
          if (host.selectedWebId && webId !== host.selectedWebId &&
              host.managed?.peer) {
            await host.managed.peer.call('account-controls', {});
            return {
              ...this.actions.muzeSolidUiAccountSnapshot(),
              feedback: 'Switch accounts in Workbench. Your edits are retained.'
            };
          }
          const previousError = this.runtime.messageError;
          if (!await this.actions.connectAccount(webId, popup)) {
            const error = this.runtime.messageError;
            return {
              ...this.actions.muzeSolidUiAccountSnapshot(),
              feedback: (error !== previousError && readableErrorMessage(error)) ||
                'Could not connect. Try again.'
            };
          }
          this.runtime.accountDraft = undefined;
          setTimeout(() => {
            if (peer === this.runtime.accountPeer) {
              this.commands.call('closeConnect');
            }
          }, 0);
        }
        finally {
          popup.close();
          this.runtime.accountActivePopup = null;
        }
      }
      else if (method === 'profile' && this.data.logoutVisibility.hidden === null) {
        if (this.actions.muzeSolidUiInProfile?.()) {
          // Profile is the page behind Account: closing Account shows it.
          setTimeout(() => {
            if (peer === this.runtime.accountPeer) {
              this.commands.call('closeConnect');
            }
          }, 0);
        }
        else {
          // Profile opens over Account; closing it returns here.
          this.commands.call('muzeSolidUiOwnProfile');
        }
      }
      else if (method === 'disconnect') {
        await this.commands.call('muzeSolidUiDisconnect');
      }
      else if (method === 'logout') {
        this.runtime.accountDraft = undefined;
        await this.commands.call('logout');
      }
      else {
        throw new Error('solid-app-ui: Unsupported account operation.');
      }
      return this.actions.muzeSolidUiAccountSnapshot();
    },
    async muzeSolidUiCloseAccount() {
      const generation = (this.runtime.accountGeneration || 0) + 1;
      this.runtime.accountGeneration = generation;
      clearTimeout(this.runtime.accountLoadTimer);
      this.runtime.accountPeer?.close();
      this.runtime.accountPeer = null;
      this.runtime.accountPopup?.close();
      this.runtime.accountActivePopup?.close();
      this.runtime.accountPopup = null;
      // Keep the focused child document until native close restores its caller.
      const closing = this.actions.solidCloseDialog(this.runtime.dialog);
      this.runtime.accountClosing = closing;
      await closing;
      if (this.runtime.accountClosing === closing) {
        this.runtime.accountClosing = null;
      }
      if (generation === this.runtime.accountGeneration) {
        this.data.muzeSolidUiAccountFrame = { src: 'about:blank', hidden: '' };
      }
    },
    muzeSolidUiCleanupAccount() {
      this.actions.muzeSolidUiCloseAccount();
      window.removeEventListener('message', this.runtime.accountListener);
      if (globalThis.muzeSolidUiAccountHost === this.runtime.accountHost) {
        delete globalThis.muzeSolidUiAccountHost;
      }
    }
  }
};
