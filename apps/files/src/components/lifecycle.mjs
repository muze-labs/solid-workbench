import '@muze-labs/solid-app-data/simply-runtime.mjs';
export const lifecycle = {
  actions: {
    async initialize() {
      this.actions.initializeFiles();
      // Deletes made while not connected are carried out on reconnecting.
      this.runtime.pendingDeletesEffect = simply.effect(() => {
        if (this.runtime.host.connection.permitsPodRequests) {
          queueMicrotask(() => this.actions.processPendingDeletes()
            .catch((error) => this.runtime.host.message(error)));
        }
      });
      this.runtime.container =
        this.runtime.host.main.querySelector('.swb-file-controls');
      this.runtime.current = '';
      this.runtime.root = '';
      this.runtime.busy = false;
      this.runtime.pending = null;
      this.runtime.selecting = false;
      this.runtime.restoredFolder = '';
      this.runtime.managedOptions = {
        capabilities: [this.api.browseCapability],
        waitForPresentation: true,
        canClose: async () => ({
          allowed: await this.actions.muzeSolidFilesReleaseView()
        }),
        onRequest: (...args) => this.actions.receiveBrowseRequest(...args),
        onCancel: (...args) => this.actions.cancelBrowseRequest(...args)
      };
      this.runtime.host.onConnect = () =>
        this.actions.muzeSolidFilesRestoreLocation({ refresh: true });
      this.runtime.host.onContext = () =>
        this.actions.muzeSolidFilesRestoreLocation();
      this.runtime.appState = new this.api.AppState();
      this.runtime.host.manage({
        ...this.runtime.managedOptions,
        getState: (...args) => this.actions.captureState(...args),
        restoreState: (...args) => this.actions.restoreState(...args)
      });
    },
    cleanup() {
      simply.destroy(this.runtime.listEffect);
      simply.destroy(this.runtime.filesSortEffect);
      simply.destroy(this.runtime.filesWriteEffect);
      simply.destroy(this.runtime.pendingDeletesEffect);
      this.runtime.files.destroy();
    },
    async muzeSolidFilesRestoreLocation({ refresh = false } = {}) {
      if (!this.runtime.host.session) {
        return;
      }
      const route = this.runtime.host.task
        ? { values: { folder: '', file: '' }, migrated: false, url: location.href }
        : this.api.readFragmentRoute(location.href, ['folder', 'file']);
      if (route.migrated && route.url !== location.href) {
        history.replaceState(history.state, '', route.url);
      }
      this.runtime.lastHistoryUrl = location.href;
      if (
        this.runtime.pending &&
        (this.runtime.pending.selection.folder ||
          this.runtime.pending.selection.defaultFolder) &&
        this.runtime.pickerLocated !== this.runtime.pending.id
      ) {
        if (await this.actions.muzeSolidFilesOpenPickerFolder()) {
          return;
        }
      }
      const folder =
        route.values.folder ||
        this.runtime.restoredFolder ||
        this.actions.locationValue();
      if (!folder) {
        return;
      }
      const openFolder = refresh || folder !== this.runtime.current;
      if (openFolder && !(await this.actions.browse(folder))) {
        return;
      }
      const file = route.values.file;
      if (openFolder || (file && file !== this.runtime.detailsResource)) {
        await this.actions.muzeSolidFilesOpenRouteFile();
      }
    },
    captureState() {
      this.runtime.appState.set(
        this.api.apps + 'folder',
        this.runtime.current || this.runtime.restoredFolder,
        'iri'
      );
      const share = this.runtime.shareSelection;
      for (const [field, key] of [
        ['shareResource', 'resource'],
        ['shareRecipient', 'id'],
        ['shareDocument', 'document']
      ]) {
        this.runtime.appState.set(this.api.apps + field, share?.[key], 'iri');
      }
      this.runtime.appState.set(this.api.apps + 'shareLabel', share?.label);
      this.runtime.appState.set(
        this.api.apps + 'shareSelectionMode',
        share?.mode
      );
      return this.runtime.appState.snapshot();
    },
    async restoreState(state) {
      this.runtime.appState.restore(state);
      const shareId = this.runtime.appState.read(
        this.api.apps + 'shareRecipient',
        'iri'
      );
      if (shareId) {
        this.runtime.shareSelection = {
          id: shareId,
          resource: this.runtime.appState.read(
            this.api.apps + 'shareResource',
            'iri'
          ),
          document: this.runtime.appState.read(
            this.api.apps + 'shareDocument',
            'iri'
          ),
          label: this.runtime.appState.read(this.api.apps + 'shareLabel')
        };
        // A saved WebID-only choice remains readable after that action retired.
        if (
          this.runtime.appState.read(this.api.apps + 'shareSelectionMode') ===
          'webid'
        ) {
          this.runtime.shareSelection.mode = 'webid';
          this.runtime.shareSelection.webId = shareId;
        }
        this.actions.swb_renderShare();
        this.runtime.host.notify(
          'Selection restored. Choose again to load current details. Permissions unchanged.'
        );
      }
      this.runtime.restoredFolder = this.runtime.appState.read(
        this.api.apps + 'folder',
        'iri'
      );
      await this.actions.muzeSolidFilesRestoreLocation();
    }
  }
};
