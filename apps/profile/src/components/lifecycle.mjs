export const lifecycle = {
  actions: {
    async initialize() {
      if (this.runtime.host.embedded) {
        this.eventBindings.start();
        this.actions.swb_syncProfileTitleSize();
      }
      this.runtime.container = this.runtime.host.main.querySelector(
        '.swb-profile-content'
      );
      this.runtime.widget = this.api.profileView(this.runtime.container, {
        app: this,
        linkTarget: this.runtime.host.embedded ? '_top' : null,
        emptyText: 'Enter a profile URL or connect to view your own profile.',
        onChange: () => {
          const copies = this.runtime.publicProfileCopies;
          if (
            copies &&
            !this.runtime.host.task &&
            !this.runtime.profile.saving
          ) {
            const draft = this.runtime.widget.draft();
            if (draft) {
              this.data.profile.syncVisibility = { hidden: null };
              this.data.profile.syncAttributes = {
                class:
                  'solid-sync solid-sync-' +
                  (navigator.onLine ? 'pending' : 'offline')
              };
              this.data.profile.syncIcon = {
                href:
                  '../assets/feather-icons.svg#' +
                  (navigator.onLine ? 'upload-cloud' : 'cloud-off')
              };
              this.data.profile.syncText = navigator.onLine
                ? 'draft kept on this device'
                : 'offline · waiting to sync';
              this.data.profile.discardVisibility = { hidden: null };
            }
            this.actions.swb_updateProfileBar?.();
            this.runtime.profileDraftWrite = Promise.resolve(
              this.runtime.profileDraftWrite
            )
              .then(() => copies.remember(draft))
              .catch((error) => this.runtime.host.message(error));
          }
          return this.runtime.host.managed
            ?.publish()
            .catch((error) => this.runtime.host.message(error));
        }
      });
      this.runtime.launchPending =
        Boolean(this.runtime.host.launch.resource) && !this.runtime.host.task;
      this.runtime.launchAttempted = false;
      const contactRoute = this.api.readFragmentRoute(location.href, [
        'contact'
      ]);
      if (contactRoute.migrated && contactRoute.url !== location.href) {
        history.replaceState(history.state, '', contactRoute.url);
      }
      this.runtime.contactId = contactRoute.values.contact || null;
      if (this.runtime.contactId && this.runtime.launchPending) {
        this.runtime.launchPending = false;
        this.runtime.host.message(
          'profile: This link mixes a local contact with a Pod resource.'
        );
      }
      else if (this.runtime.contactId && !this.runtime.host.launchError) {
        await this.runtime.host.ready;
        await this.runtime.host.run(async () => {
          const owner = this.runtime.host.selectedWebId || 'anonymous';
          const resource = this.runtime.host.session
            ? this.runtime.host.resource('contacts')
            : 'contacts';
          this.runtime.store = await this.api.openCollection('contacts', {
            scalarPredicates: this.api.scalarPredicates,
            localKey: owner + ':' + resource
          });
          this.actions.showLocalContact();
        });
      }
      this.runtime.host.onContext = async () => {
        if (!this.runtime.contactId && this.runtime.publicProfileCopies) {
          this.runtime.publicProfileCopies = null;
          this.runtime.openProfileAttempt++;
          this.runtime.widget.show(null);
        }
        if (this.runtime.contactId) {
          const owner = this.runtime.host.selectedWebId || 'anonymous';
          this.runtime.store = await this.api.openCollection('contacts', {
            scalarPredicates: this.api.scalarPredicates,
            localKey: owner + ':' + this.runtime.host.resource('contacts')
          });
          this.actions.showLocalContact();
        }
      };
      this.runtime.host.onConnect = async () => {
        await this.actions.openLaunch();
        await this.actions.muzeSolidProfileOpen();
      };
      await this.runtime.host.ready;
      if (!this.runtime.launchAttempted) {
        await this.runtime.host.run(this.actions.openLaunch, { network: true });
      }
      const owner = this.runtime.host.selectedWebId;
      if (
        owner &&
        !this.runtime.launchAttempted &&
        !this.runtime.contactId &&
        !this.runtime.host.task &&
        localStorage.getItem('solid-profile.last-own-profile') === owner
      ) {
        await this.runtime.host.run(() => this.actions.showRemote(owner));
      }
      this.runtime.appState = new this.api.AppState();
      this.runtime.host.manage({
        capabilities: [this.api.editProfileCapability],
        waitForPresentation: true,
        onRequest: (...args) => this.actions.muzeSolidProfileReceive(...args),
        onCancel: (...args) => this.actions.muzeSolidProfileCancel(...args),
        canClose: (...args) => this.actions.muzeSolidProfileCanClose(...args),
        getState: (...args) => this.actions.captureState(...args),
        restoreState: (...args) => this.actions.restoreState(...args)
      });
    },
    cleanup() {
      this.runtime.widget.destroy();
    },
    captureState() {
      this.runtime.appState.set(this.api.apps + 'resourceInput', this.data.url);
      let resource;
      try {
        resource = this.api.httpUrl(this.data.url);
      }
      catch {}
      this.runtime.appState.set(this.api.apps + 'resource', resource, 'iri');
      this.runtime.appState.set(
        this.api.apps + 'contact',
        this.runtime.contactId,
        'iri'
      );
      this.api.writeDraft(this.runtime.appState, this.runtime.widget.draft());
      return this.runtime.appState.snapshot();
    },
    async restoreState(state) {
      this.runtime.appState.restore(state);
      const url = this.runtime.appState.read(this.api.apps + 'resourceInput');
      if (url && !this.runtime.contactId) {
        this.runtime.launchPending = false;
        await this.actions.showRemote(url);
      }
      this.runtime.widget.restoreDraft(
        this.api.readDraft(this.runtime.appState)
      );
    }
  }
};
