export const accountLifecycle = {
  events: {
    muzeSolidUiOffline: {
      target: 'window',
      type: 'offline',
      action: 'muzeSolidUiAccountStatus'
    },
    swbAccountStorage: {
      target: 'window',
      type: 'storage',
      action: 'accountRemoved'
    },
    swbPreferencesOnline: {
      target: 'window',
      type: 'online',
      action: 'swb_refreshPreferences'
    },
    swbPreferencesVisible: {
      target() {
        return this.container.ownerDocument;
      },
      type: 'visibilitychange',
      action: 'swb_refreshPreferences'
    },
    swbAccountLaunchChange: {
      target: 'window',
      type: 'hashchange',
      action: 'launchChanged',
      when() {
        return this.runtime.acceptLaunch;
      }
    },
    muzeSolidUiCornerResize: {
      subscribe(notify) {
        const corner = this.container?.querySelector?.('.solid-app-corner');
        if (!corner || typeof ResizeObserver === 'undefined') {
          return () => {};
        }
        const observer = new ResizeObserver(notify);
        observer.observe(corner);
        return () => observer.disconnect();
      },
      action: 'muzeSolidUiMeasureCorner'
    }
  },
  actions: {
    muzeSolidUiMeasureCorner() {
      const corner = this.container?.querySelector?.('.solid-app-corner');
      const root = this.runtime.root;
      if (!corner || !root?.style) {
        return;
      }
      const width = Math.ceil(corner.getBoundingClientRect().width);
      root.style.setProperty('--solid-corner-inline-size', width + 'px');
    },
    initialize() {
      const page = this.runtime.root.ownerDocument?.documentElement;
      let showApp;
      if (page?.hasAttribute('data-solid-opening')) {
        this.runtime.opening = new Promise((resolve) => {
          // A stalled store, stylesheet or image must not lock out the app.
          const timeout = setTimeout(() => showApp(), 5000);
          showApp = () => {
            clearTimeout(timeout);
            page.removeAttribute('data-solid-opening');
            showApp = null;
            resolve();
          };
        });
      }
      this.runtime.preferences = this.api.preferenceConsumer({
        getSession: () => this.runtime.session,
        getOwner: () => this.runtime.host.selectedWebId,
        onChange: (values, designReady) => {
          if (showApp) {
            Promise.allSettled([designReady, this.runtime.host.openingContent])
              .then(() => showApp?.());
          }
          this.runtime.settings = {
            ...values,
            ...this.runtime.workspaceContext?.settings
          };
          const error = this.runtime.messageError;
          if (error?.preferenceConflicts &&
              !this.runtime.preferences.state?.pending().length) {
            if (this.data.solidNotice?.text === this.data.message) {
              this.actions.solidHideToast();
            }
            this.actions.message('');
          }
          this.runtime.host.onPreferences?.(this.runtime.settings);
          this.actions.muzeSolidUiPublishAccount?.();
        }
      });
      this.api.applyPreferences(this.runtime.settings);
      this.actions.muzeSolidUiAccountStatus();
      let remembered = '';
      try {
        remembered = localStorage.getItem('solid-apps.webId') || '';
        if (remembered) {
          remembered = this.api.httpUrl(remembered);
        }
      }
      catch {}
      const launch = this.runtime.host.launch;
      const different =
        launch.webId && remembered && launch.webId !== remembered;
      const webId = launch.webId || remembered;
      this.runtime.selectedWebId = remembered || launch.webId || '';
      this.actions.muzeSolidUiAccountStatus();
      this.runtime.preferences
        .refresh()
        .catch((error) => {
          showApp?.();
          this.actions.message(error);
        });

      const localAccount = window.top !== window
        ? Promise.resolve()
        : (remembered
          ? this.runtime.accountIndex.bindAccount(remembered, { promote: false })
          : this.runtime.accountIndex.ensurePlaceholder()
        ).catch((error) => this.actions.message(error));
      this.runtime.host.ready = localAccount;
      if (different) {
        this.actions.message(
          'This link names a different WebID. Open account to connect before opening it.'
        );
      }
      else if (webId && !this.runtime.host.launchError) {
        this.runtime.host.ready = new Promise((resolve) => {
          setTimeout(
            () =>
              localAccount.then(() => this.actions.run(
                () => this.actions.restoreAccount(webId)
              )).finally(resolve),
            0
          );
        });
      }
      this.eventBindings.start();
      this.actions.muzeSolidUiMeasureCorner();
    },
    async swb_refreshPreferences() {
      this.actions.muzeSolidUiAccountStatus();
      this.actions.muzeSolidUiRefreshPendingProfile();
      if (document.visibilityState !== 'hidden') {
        try {
          await this.runtime.preferences.refresh();
          const session = this.runtime.session;
          if (session && navigator.onLine) {
            await session.perform(
              () => this.runtime.preferences.load(session),
              { interactive: false }
            );
          }
        }
        catch (error) {
          this.actions.message(error);
        }
      }
    },
    launchChanged() {
      try {
        const parsed = this.api.parseLaunchUrl(location.href);
        const next = parsed.context;
        const address = this.runtime.addressLaunch;
        if (
          !this.runtime.host.launchError &&
          next.webId === address.webId &&
          next.resource === address.resource
        ) {
          if (parsed.url !== location.href) {
            history.replaceState(history.state, '', parsed.url);
            this.runtime.addressLaunch = { webId: '', resource: '' };
          }
          return;
        }
      }
      catch {}
      window.location.reload();
    },
    cleanup() {
      this.actions.muzeSolidUiCleanupAccount();
      this.actions.muzeSolidUiCleanupCapability();
      this.runtime.accountBroker?.dispose();
    }
  }
};
