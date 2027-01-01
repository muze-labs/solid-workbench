import styles from './account.css' with { type: 'text' };
import { openInspector } from '../inspector-entry.mjs';
const profileChangeKey = 'solid-apps.profile-change:';
const signInRequiredKey = 'solid-apps.sign-in-required:';

function signInNoticeKey({ session, host }) {
  // A newer login can arrive before a queued notice is delivered.
  if (!session?.issuer || session.webId !== host.selectedWebId ||
      session.disconnected || session.hasUsableAccessToken) {
    return null;
  }
  return signInRequiredKey + session.issuer + '|' + session.webId;
}

export const account = {
  styles: { 'swb-account': styles },
  api: { openInspector },
  commands: {
    swbInspectApp() {
      this.runtime.menu.hidePopover();
      return this.api.openInspector(
        this.runtime.host.inspectApp,
        this,
        this.container.querySelector('[popovertarget="muze-solid-ui-account-menu"]')
      );
    },
    muzeSolidUiOwnProfile() {
      this.runtime.menu?.hidePopover();
      if (this.actions.muzeSolidUiInProfile()) {
        // Profile already shows the profile, so its name opens Account.
        return this.actions.muzeSolidUiOpenAccount();
      }
      return this.actions.run(async () => {
        const session = this.actions.requireSession();
        const provider = this.api.launchUrl(
          new URL('../profile/', location.href).href,
          {
            webId: session.webId,
            resource: session.webId
          }
        );
        const result = await this.actions.muzeSolidUiInvokeCapability(
          this.api.editProfileCapability,
          provider,
          { '@id': session.webId },
          'Your profile'
        );
        if (result?.['@id'] !== session.webId) {
          throw new Error(
            'solid-app-ui: The provider returned a different profile.'
          );
        }
        const document = await session.perform(() =>
          this.api.loadDocument(session.client, session.webId, { cache: 'reload' })
        );
        const subject = document.graph.get(session.webId);
        if (this.actions.muzeSolidUiRefreshAccountProfile(session, subject)) {
          this.actions.notify('Profile saved to Solid.');
        }
      });
    },
    preferences() {
      this.runtime.menu.hidePopover();
      if (this.runtime.host.onOpenPreferences) {
        return this.runtime.host.onOpenPreferences();
      }
      return this.actions.run(async () => {
        const host = this.runtime.host;
        const app = document.body.dataset.swbApp || 'workbench';
        const address = this.api.writeFragmentRoute(
          new URL('../preferences/', location.href).href,
          { app }
        );
        const provider = this.api.launchUrl(
          address,
          { webId: host.selectedWebId }
        );
        const result = await this.actions.muzeSolidUiInvokeCapability(
          this.api.editPreferencesCapability,
          provider,
          {
            owner: host.selectedWebId,
            app,
            workspace: host.workspaceContext?.id || '',
            ...(host.preferenceSections
              ? { sections: host.preferenceSections } : {})
          },
          'Preferences'
        );
        await host.onPreferencesTaskComplete?.(result);
      });
    },
    connectDialog() {
      this.runtime.menu.hidePopover();
      return this.actions.muzeSolidUiOpenAccount();
    },
    closeConnect() {
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      if (this.runtime.connecting) {
        this.runtime.session?.cancelSignIn();
      }
      return this.actions.muzeSolidUiCloseAccount();
    },
    muzeSolidUiDisconnect() {
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      return this.actions.run(async () => {
        this.runtime.session?.disconnect();
        this.data.muzeSolidUiRecoveryVisibility = { hidden: '' };
        this.actions.muzeSolidUiAccountStatus();
      });
    },
    logout() {
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      return this.actions.run(async () => {
        await this.runtime.host.beforeAccountLeave?.();
        await this.runtime.host.capabilityBroker?.closeApps();
        const remembered = localStorage.getItem('solid-apps.webId');
        if (!remembered || remembered === this.runtime.host.selectedWebId) {
          await this.runtime.accountIndex.ensurePlaceholder();
        }
        this.api.logoutAccount(this.runtime.host.selectedWebId);
        this.runtime.session?.logout();
        localStorage.setItem(
          'solid-apps.disconnected:' + this.runtime.host.selectedWebId, 'true'
        );
        const owner = this.runtime.host.selectedWebId;
        if (localStorage.getItem('solid-apps.webId') === owner) {
          localStorage.removeItem('solid-apps.webId');
        }
        localStorage.setItem('solid-apps.logout:' + owner, crypto.randomUUID());
        try {
          localStorage.setItem('solid-apps.onboarding', 'signed-out');
        }
        catch {}
        this.actions.muzeSolidUiSignedOut();
      });
    }
  },
  actions: {
    muzeSolidUiInProfile() {
      return this.runtime.host.showsOwnProfile?.() === true;
    },
    muzeSolidUiAccountBroker() {
      this.runtime.accountBroker ||= new this.api.WorkspaceBroker({
        embeddedProviders: [
          {
            capability: this.api.editProfileCapability,
            url: new URL('../profile/', location.href).href
          },
          {
            capability: this.api.editPreferencesCapability,
            url: new URL('../preferences/', location.href).href
          }
        ]
      });
      return this.runtime.accountBroker;
    },
    muzeSolidUiSignedOut() {
      this.runtime.accountDraft = undefined;
      this.runtime.accountSignedOut = true;
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      this.runtime.selectedWebId = this.runtime.host.selectedWebId;
      this.runtime.session?.logout();
      this.runtime.session = null;
      this.runtime.pendingAccountProfile = null;
      this.data.logoutVisibility = { hidden: '' };
      this.runtime.accountName = '';
      this.data.webId = '';
      this.actions.message('');
      this.actions.muzeSolidUiCloseAccount();
      this.data.muzeSolidUiRecoveryVisibility = { hidden: '' };
      this.actions.muzeSolidUiAccountStatus();
    },
    muzeSolidUiAccountStatus() {
      const session = this.runtime.session;
      const owner = this.runtime.host.selectedWebId;
      const signedOut = this.runtime.accountSignedOut || !owner;
      let connection = signedOut ? 'signed-out' : 'not-authorized';
      let status = signedOut ? 'Sign in' : 'Not connected';
      let icon = 'cloud-off';
      if (this.runtime.connecting) {
        status = 'Connecting';
        connection = 'connecting';
      }
      else if (!signedOut && (session?.disconnected ||
          localStorage.getItem('solid-apps.disconnected:' + owner) === 'true')) {
        connection = 'disconnected';
        status = 'Disconnected';
      }
      else if (this.data.muzeSolidUiRecoveryVisibility.hidden === null) {
        connection = 'sign-in-again';
        status = 'Sign in again';
        icon = 'log-in';
      }
      else if (session?.hasUsableAccessToken || session?.hasStoredAuthorization) {
        connection = 'connected';
        status = session.hasUsableAccessToken ? 'Connected' : 'Session available';
        icon = 'cloud';
      }
      else if (session) {
        status = 'Public access';
      }
      if (!navigator.onLine && connection !== 'sign-in-again' && !signedOut) {
        status = 'Offline';
        icon = 'cloud-off';
      }
      this.runtime.accountConnection = connection;
      this.data.muzeSolidUiConnection = {
        permitsPodRequests: Boolean(session) && navigator.onLine &&
          !['signed-out', 'disconnected', 'sign-in-again'].includes(connection)
      };
      this.data.muzeSolidUiAccountStatus = status;
      const name = this.runtime.accountName || owner;
      this.data.accountName = signedOut ? '' : name;
      this.data.muzeSolidUiProfileButton = {
        hidden: signedOut ? '' : null,
        'aria-label': 'View and edit profile for ' + name
      };
      this.data.muzeSolidUiSignInButton = { hidden: signedOut ? null : '' };
      this.data.muzeSolidUiStatusButton = {
        hidden: signedOut ? '' : null,
        'aria-label': status + '. Open account',
        title: status,
        class: 'solid-button-quiet solid-button ds-button ds-button-naked ' +
          'muze-solid-ui-account-status solid-corner-button' +
          (connection === 'sign-in-again' ? ' solid-sync-signin' : '')
      };
      this.data.muzeSolidUiStatusIcon = {
        href: '../assets/feather-icons.svg#' + icon
      };
      if (typeof this.actions.muzeSolidUiMeasureCorner === 'function') {
        this.actions.muzeSolidUiMeasureCorner();
      }
      this.actions.muzeSolidUiPublishAccount?.();
    },
    muzeSolidUiShowAccount(session) {
      const profile = this.api.readProfile(session.profile);
      const name = profile.name.trim();
      this.runtime.accountName = name;
      this.runtime.accountIndex.updateLabel(session.webId, name, profile)
        ?.catch((error) => this.actions.message(error));
      this.actions.muzeSolidUiAccountStatus();
    },
    muzeSolidUiRefreshAccountProfile(session, subject) {
      if (this.runtime.session !== session || subject?.id !== session.webId) {
        return false;
      }
      session.profile = subject;
      this.actions.muzeSolidUiShowAccount(session);
      return true;
    },
    muzeSolidUiProfileSaved(webId) {
      try {
        localStorage.setItem(profileChangeKey + webId, crypto.randomUUID());
      }
      catch {
        // Browser storage failure does not undo the saved profile.
      }
    },
    async muzeSolidUiRefreshPendingProfile() {
      const pending = this.runtime.pendingAccountProfile;
      if (!pending) {
        return;
      }
      const { session } = pending;
      if (this.runtime.session !== session) {
        this.runtime.pendingAccountProfile = null;
        return;
      }
      if (pending.loading || session.disconnected || !navigator.onLine) {
        return;
      }
      pending.loading = true;
      try {
        const document = await session.perform(
          () => this.api.loadDocument(session.client, session.webId, {
            cache: 'reload'
          }),
          { interactive: false }
        );
        if (this.runtime.pendingAccountProfile === pending &&
            !session.disconnected && navigator.onLine &&
            this.actions.muzeSolidUiRefreshAccountProfile(
              session, document.graph.get(session.webId)
            )) {
          this.runtime.pendingAccountProfile = null;
        }
      }
      catch {
        // Keep the header and retry on the next online or visible event.
      }
      finally {
        pending.loading = false;
      }
    },
    async muzeSolidUiResolveSignIn(address, popup, options, requireCurrent) {
      try {
        const session = await this.api.connectSession(address, popup, options);
        if (session.issuer || new URL(address).hash) {
          return session;
        }
      }
      catch (error) {
        requireCurrent();
        if (new URL(address).hash || error.code === 'disconnected') {
          throw error;
        }
      }
      const account = await this.api.authorizeProvider(
        address, popup, requireCurrent, options.onProvider
      );
      const key = 'solid-apps.disconnected:' + account.webId;
      const disconnected = localStorage.getItem(key);
      localStorage.removeItem(key);
      try {
        const session = await this.api.connectSession(account.webId, popup, options);
        requireCurrent();
        if (session.issuer !== address) {
          throw new Error('solid-app-ui: The WebID does not name this provider.');
        }
        const site = address + '|' + session.webId;
        this.actions.muzeSolidUiInstallProviderLogin(site, account);
        return session;
      }
      catch (error) {
        if (disconnected !== null) {
          localStorage.setItem(key, disconnected);
        }
        throw error;
      }
    },
    muzeSolidUiInstallProviderLogin(site, account) {
      const { tokens } = metro.tokenStore(site);
      tokens.set('access_token', account.tokens.get('access_token'));
      if (account.tokens.has('refresh_token')) {
        tokens.set('refresh_token', account.tokens.get('refresh_token'));
      }
      else {
        tokens.delete('refresh_token');
      }
      const identity = metro.oidcStore(site);
      identity.set('id_token', account.identity);
      identity.set('id_token_claims', account.claims);
    },
    async connectAccount(webId, popup) {
      const attempt = (this.runtime.accountAttempt || 0) + 1;
      this.runtime.accountAttempt = attempt;
      const requireCurrent = () => {
        if (attempt !== this.runtime.accountAttempt) {
          const error = new Error('solid-app-ui: Connection cancelled.');
          error.code = 'cancelled';
          throw error;
        }
      };
      this.data.connectButton = { disabled: '' };
      this.runtime.connecting = true;
      this.actions.muzeSolidUiAccountStatus();
      this.actions.message('Reading profile…');
      try {
        const previous = this.runtime.session;
        const ownerBeforeSignIn = this.runtime.host.selectedWebId;
        if (ownerBeforeSignIn && ownerBeforeSignIn !== webId) {
          await this.runtime.host.beforeAccountLeave?.();
        }
        requireCurrent();
        localStorage.removeItem('solid-apps.disconnected:' + webId);
        if (previous?.webId === webId) {
          previous.reconnect();
          await previous.signIn(popup);
          requireCurrent();
          this.actions.muzeSolidUiAuthenticationRestored();
          this.actions.muzeSolidUiRefreshPendingProfile();
          await this.runtime.accountIndex.bindAccount(webId, { promote: false });
          requireCurrent();
          this.actions.muzeSolidUiConnectionConfirmed(webId);
          this.actions.message('');
          return true;
        }
        const options = {
          onProvider: (issuer) => this.runtime.accountPeer?.call(
            'provider', issuer, { timeout: 2000 }
          ).catch(() => {}),
          onAuthenticationRequired: (...args) =>
            this.actions.muzeSolidUiAuthenticationRequired(...args),
          onAuthenticationRestored: (...args) => {
            if (this.runtime.session?.webId === webId) {
              this.actions.muzeSolidUiAuthenticationRestored(...args);
            }
          }
        };
        const session = await this.actions.muzeSolidUiResolveSignIn(
          webId, popup, options, requireCurrent
        );
        requireCurrent();
        // Discovery and initial app reads may all be public. Explicit Connect
        // must finish sign-in before publishing the new session or closing its UI.
        webId = session.webId;
        await session.signIn(popup);
        requireCurrent();
        const owner = this.runtime.host.selectedWebId;
        if (!owner) {
          await this.runtime.host.beforeAccountLeave?.();
        }
        requireCurrent();
        const localAccount = await this.runtime.accountIndex.bindAccount(webId, {
          label: this.api.readProfile(session.profile).name.trim(),
          preferencesUrl: session.preferencesUrl,
          contactsUrl: this.runtime.settings?.contactsResource ||
            (session.storage?.[0]
              ? new URL('apps/solid-apps/contacts.ttl', session.storage[0]).href
              : ''),
          promote: !owner
        });
        requireCurrent();
        this.actions.muzeSolidUiConnectionConfirmed(webId);
        if (owner !== webId && !localAccount.promoted &&
            this.runtime.host.accountChanged) {
          await this.runtime.host.accountChanged(session);
          return true;
        }
        previous?.cancelSignIn();
        this.runtime.accountSignedOut = false;
        this.runtime.session = session;
        this.runtime.selectedWebId = session.webId;
        this.data.webId = session.webId;
        this.data.logoutVisibility = { hidden: null };
        try {
          localStorage.setItem('solid-apps.webId', webId);
          localStorage.removeItem('solid-apps.onboarding');
        }
        catch {}
        this.runtime.preferences.reset();
        this.actions.muzeSolidUiShowAccount(session);
        let preferenceError = '';
        await session.perform(async () => {
          try {
            await this.runtime.preferences.load(session);
          }
          catch (error) {
            preferenceError =
              error.code === 'sign_in_required' ? '' : error;
          }
          await this.runtime.host.onConnect?.(session, localAccount);
          if (this.runtime.pendingWorkspaceOwner === session.webId) {
            this.runtime.pendingWorkspaceOwner = null;
            this.runtime.host.managed?.peer?.close();
            this.runtime.host.managed?.announce();
          }
        });
        this.actions.message(preferenceError);
        this.actions.notify('Connected to Solid.');
        return true;
      }
      catch (error) {
        this.actions.message(error);
        return false;
      }
      finally {
        this.runtime.connecting = false;
        this.data.connectButton = { disabled: null };
        this.actions.muzeSolidUiAccountStatus();
      }
    },
    async restoreAccount(webId) {
      const attempt = this.runtime.accountAttempt || 0;
      if (
        this.runtime.session ||
        localStorage.getItem('solid-apps.disconnected:' + webId) === 'true'
      ) {
        this.data.webId = webId;
        this.data.logoutVisibility = { hidden: null };
        this.actions.muzeSolidUiAccountStatus();
        return;
      }
      const session = await this.api.connectSession(webId, null, {
        interactive: false,
        onAuthenticationRequired: (...args) =>
          this.actions.muzeSolidUiAuthenticationRequired(...args),
        onAuthenticationRestored: (...args) =>
          this.actions.muzeSolidUiAuthenticationRestored(...args)
      });
      if (attempt !== (this.runtime.accountAttempt || 0)) {
        session.cancelSignIn();
        return;
      }
      this.runtime.accountSignedOut = false;
      this.runtime.session = session;
      this.runtime.selectedWebId = session.webId;
      if (webId !== session.webId && localStorage.getItem('solid-apps.webId') === webId) {
        localStorage.setItem('solid-apps.webId', session.webId);
      }
      this.data.webId = session.webId;
      this.data.logoutVisibility = { hidden: null };
      this.actions.muzeSolidUiShowAccount(session);
      await session.perform(
        async () => {
          try {
            await this.runtime.preferences.load(session);
          }
          catch (error) {
            if (error.code !== 'sign_in_required') {
              this.actions.message(error);
            }
          }
          await this.runtime.host.onConnect?.(session);
        },
        { interactive: false }
      );
    },
    muzeSolidUiConnectionConfirmed(webId) {
      // Raw OAuth store events occur during authorization. A sessionless peer
      // must wait for completion before starting its noninteractive restoration.
      localStorage.setItem('solid-apps.connected:' + webId, crypto.randomUUID());
    },
    muzeSolidUiShareSignInRequired() {
      const key = signInNoticeKey(this.runtime);
      if (!key || this.runtime.connecting) {
        return;
      }
      // Only a live event matters. A later startup checks its own session.
      try {
        localStorage.setItem(key, crypto.randomUUID());
      }
      catch {
        // Local recovery still works when storage is full.
      }
    },
    muzeSolidUiRestoreSharedAccount() {
      const host = this.runtime.host;
      const webId = host.selectedWebId;
      if (this.runtime.session || this.runtime.connecting || !webId ||
          localStorage.getItem('solid-apps.disconnected:' + webId) === 'true') {
        return;
      }
      if (this.runtime.sharedAccountRestore) {
        return this.runtime.sharedAccountRestore;
      }
      const attempt = this.runtime.accountAttempt || 0;
      const restoring = this.actions.run(async () => {
        await host.ready;
        if (this.runtime.session || this.runtime.connecting ||
            host.selectedWebId !== webId ||
            attempt !== (this.runtime.accountAttempt || 0) ||
            localStorage.getItem('solid-apps.disconnected:' + webId) === 'true') {
          return;
        }
        // Reuse startup's noninteractive path for this already-selected owner.
        await this.actions.restoreAccount(webId);
        if (this.runtime.session?.hasUsableAccessToken) {
          this.actions.muzeSolidUiSharedAuthorization();
        }
      }).finally(() => {
        if (this.runtime.sharedAccountRestore === restoring) {
          this.runtime.sharedAccountRestore = null;
        }
      });
      this.runtime.sharedAccountRestore = restoring;
      return restoring;
    },
    accountRemoved(event) {
      if (event.key?.startsWith(signInRequiredKey)) {
        if (event.newValue && event.key === signInNoticeKey(this.runtime)) {
          this.actions.muzeSolidUiAuthenticationRequired({
            pending: false, shared: true
          });
        }
        return;
      }
      if (event.key?.startsWith(profileChangeKey)) {
        const session = this.runtime.session;
        if (event.newValue && session &&
            event.key === profileChangeKey + session.webId) {
          this.runtime.pendingAccountProfile = { session, loading: false };
          return this.actions.muzeSolidUiRefreshPendingProfile();
        }
        return;
      }
      if (event.key === 'solid-apps.preferences-change') {
        if (
          event.newValue?.startsWith(
            (this.runtime.host.selectedWebId || '') + '\n'
          )
        ) {
          this.runtime.preferences
            .refresh()
            .catch((error) => this.actions.message(error));
        }
        return;
      }
      if (!this.runtime.session && event.key ===
          'solid-apps.connected:' + this.runtime.host.selectedWebId) {
        return this.actions.muzeSolidUiRestoreSharedAccount();
      }
      if (event.key === 'solid-apps.webId' && event.newValue === null) {
        if (event.oldValue === this.runtime.host.selectedWebId) {
          this.actions.muzeSolidUiSignedOut();
        }
        return;
      }
      if (event.key === 'solid-apps.logout:' + this.runtime.host.selectedWebId) {
        this.actions.muzeSolidUiSignedOut();
        return;
      }
      if (event.key?.startsWith('solid-apps.disconnected:')) {
        if (event.key !==
            'solid-apps.disconnected:' + this.runtime.host.selectedWebId) {
          return;
        }
        if (this.runtime.session?.disconnected) {
          this.runtime.session.cancelSignIn();
          this.data.muzeSolidUiRecoveryVisibility = { hidden: '' };
        }
        if (event.newValue !== 'true' &&
            this.runtime.session?.hasUsableAccessToken) {
          this.actions.muzeSolidUiSharedAuthorization();
        }
        this.actions.muzeSolidUiAccountStatus();
        if (event.newValue !== 'true') {
          return this.actions.muzeSolidUiRefreshPendingProfile();
        }
        return;
      }
      if (
        !this.runtime.session?.disconnected &&
        this.runtime.session?.hasUsableAccessToken
      ) {
        this.actions.muzeSolidUiSharedAuthorization();
      }
    }
  }
};
