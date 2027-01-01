const settingNames = {
  designLanguage: 'Interface style',
  theme: 'Theme',
  textScale: 'Text size',
  accent: 'Accent colour',
  filesRoot: 'Files starting folder'
};
function settingName(id) {
  const words = id.replace(/[A-Z]/g, (letter) => ' ' + letter.toLowerCase());
  return settingNames[id] || words[0].toUpperCase() + words.slice(1);
}

export const preferences = {
  events: {
    swbPreferencesInput: {
      target() {
        return this.container;
      },
      type: 'input',
      action: 'swb_preserveDraft'
    },
    swbPreferencesEnter: {
      target() {
        return this.container;
      },
      type: 'keydown',
      action: 'swb_commitText'
    },
    swbPreferencesOnline: {
      target: 'window',
      type: 'online',
      action: 'swb_synchronize'
    }
  },
  commands: {
    swb_changeSetting(input) {
      return this.actions.swb_applySetting(input.name, input.value);
    },
    async swb_pickDesign(input) {
      const host = this.runtime.host;
      const language = input.value;
      const request = Symbol();
      this.runtime.designRequest = request;
      this.data.designLanguage = language;
      host.notify('Loading interface style…', { progress: true });
      try {
        // Save only after the new sheets load. A newer choice supersedes
        // this request without changing the open apps or the saved value.
        const selected = await this.api.setDesignLanguage(language);
        if (request !== this.runtime.designRequest) {
          return;
        }
        if (selected) {
          await this.actions.swb_applySetting('designLanguage', selected);
        }
        const settings = this.runtime.settings.settings();
        if (settings.designLanguage !== selected) {
          this.data.designLanguage = settings.designLanguage;
          this.api.applyPreferences(settings);
        }
      }
      catch (error) {
        if (request === this.runtime.designRequest) {
          this.data.designLanguage = document.documentElement.dataset.solidDesign;
          host.notify(
            'Could not load this style. Check your connection and try again.'
          );
        }
      }
      finally {
        if (request === this.runtime.designRequest) {
          host.clearProgress();
        }
      }
    },
    swb_pickTheme(input) {
      return this.actions.swb_applySetting('theme', input.value);
    },
    swb_pickAccent(input) {
      const value = String(input.value || '').trim().toLowerCase();
      if (value) {
        return this.actions.swb_applySetting('accent', value);
      }
    },
    async swb_retrySync() {
      this.runtime.host.notify('Syncing preferences…', { progress: true });
      try {
        await this.actions.swb_synchronize({ interactive: true });
        if (this.runtime.directory?.message) {
          await this.actions.swb_workspaceOperation('sync');
        }
      }
      finally {
        this.runtime.host.clearProgress();
      }
    },
    swb_keepLocal(_button, id) {
      return this.actions.swb_resolveConflict(id, true);
    },
    swb_useRemote(_button, id) {
      return this.actions.swb_resolveConflict(id, false);
    }
  },
  actions: {
    swb_commitText(event) {
      const input = event.target;
      const command = input.dataset?.simplyCommand;
      if (
        event.key !== 'Enter' ||
        input.tagName !== 'INPUT' ||
        input.type === 'file' ||
        !command
      ) {
        return;
      }
      event.preventDefault();
      return this.commands.call(command, input, input.value, event);
    },
    cleanup() {
      this.runtime.contributionBroker?.dispose();
      this.actions.swb_cleanupProviders();
      clearTimeout(this.runtime.syncTimer);
    },
    swb_localWriteStarted() {
      this.runtime.localWrites = (this.runtime.localWrites || 0) + 1;
      this.runtime.localSaving = true;
    },
    swb_localWriteFinished() {
      this.runtime.localWrites -= 1;
      this.runtime.localSaving = this.runtime.localWrites > 0;
    },
    async swb_initializePreferences() {
      const host = this.runtime.host;
      host.onAuthenticationRestored = () => {
        if (
          this.runtime.syncError?.code === 'sign_in_required' &&
          this.data.swb_status === this.runtime.syncErrorMessage
        ) {
          this.data.swb_status =
            'Signed in. Your choices are retained; retry synchronization.';
        }
      };
      host.onConnect = () => this.actions.swb_loadSettings();
      host.onPreferences = () => this.actions.swb_receiveSharedSettings();
      await host.ready;
      this.actions.swb_initializeProviders();
      await this.actions.swb_loadSettings();
      host.manage({
        capabilities: [this.api.editPreferencesCapability],
        waitForPresentation: true,
        onFocus: () => this.actions.swb_focusSelectedSection(),
        onRequest: (event) => this.actions.swb_receivePreferences(event),
        onCancel: () => {
          this.runtime.request = null;
        },
        onPreferences: (snapshot) => this.actions.swb_workspaceStatus(snapshot),
        getState: () => null,
        restoreState: () => {},
        canClose: async () => {
          if (this.runtime.localWrites) {
            return { allowed: false, saving: true };
          }
          return { allowed: await this.actions.swb_closeContribution() };
        }
      });
      const route = this.api.readFragmentRoute(location.href, ['app']);
      if (route.migrated && route.url !== location.href) {
        history.replaceState(history.state, '', route.url);
      }
      const app = route.values.app;
      if (app) {
        this.data.swb_app = app === 'launcher' ? 'workbench' : app;
        await this.actions.swb_loadWorkspace();
        await this.actions.swb_selectAppSection();
      }
      else {
        await this.actions.swb_selectSection('appearance');
      }
      this.eventBindings.start();
      if (this.data.swb_conflicts.length) {
        await this.actions.swb_focusReview();
      }
    },
    swb_refreshAppearanceControls() {
      const accent = String(this.data.accent || 'blue').toLowerCase();
      const palette = this.api.accentPalette || [];
      const tiles = palette.map(([name, hex]) => ({
        tileAttributes: {
          class: 'solid-colour',
          style: '--solid-colour: ' + hex,
          title: name === 'blue' ? 'blue (default)' : name
        },
        inputAttributes: {
          value: name,
          'aria-label': name === 'blue' ? 'blue (default)' : name,
          checked: accent === name ? '' : null
        }
      }));
      const isHex = /^#[0-9a-f]{6}$/i.test(accent);
      if (isHex) {
        tiles.push({
          tileAttributes: {
            class: 'solid-colour solid-colour-added',
            style: '--solid-colour: ' + accent,
            title: accent
          },
          inputAttributes: {
            value: accent,
            'aria-label': 'Custom colour ' + accent,
            checked: ''
          }
        });
      }
      this.data.swb_accentTiles = tiles;
      const found = palette.find(([name]) => name === accent);
      this.data.swb_accentCustomPicker = isHex
        ? accent
        : found?.[1] || '#0050ef';
      this.data.swb_accentLabel = isHex
        ? 'Custom (' + accent + ')'
        : accent === 'blue'
          ? 'blue (default)'
          : accent;
      this.actions.swb_refreshSectionSummaries?.();
    },
    async swb_receiveSharedSettings() {
      const state = this.runtime.settings;
      if (!state || state.owner !== this.runtime.host.selectedWebId) {
        return;
      }
      try {
        await state.open();
        const drafts = state.drafts();
        const values = state.settings();
        for (const key of Object.keys(this.api.defaults)) {
          if (!Object.hasOwn(drafts, key)) {
            this.data[key] = values[key];
          }
        }
        this.api.applyPreferences(values);
        this.actions.swb_refreshAppearanceControls();
        this.actions.swb_renderProvider();
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
    },
    async swb_receivePreferences(event) {
      const host = this.runtime.host;
      const input = event.input;
      if (
        event.capability !== this.api.editPreferencesCapability ||
        input?.owner !== host.selectedWebId ||
        typeof input.app !== 'string' || !input.app.trim() ||
        input.app.length > 200
      ) {
        await host.managed.respond(event.id, {
          error: {
            code: 'denied',
            message: 'preferences: Invalid app or owner context.'
          }
        });
        return;
      }
      let contributions;
      try {
        contributions = this.api.preferenceSections(
          input.sections, event.requester?.origin
        );
      }
      catch (error) {
        await host.managed.respond(event.id, {
          error: { code: 'denied', message: error.message }
        });
        return;
      }
      if (!await this.actions.swb_closeContribution()) {
        await host.managed.respond(event.id, {
          error: { code: 'busy', message: 'Finish the current section first.' }
        });
        return;
      }
      this.runtime.contributions = input.sections ? contributions : null;
      this.runtime.request = event;
      this.runtime.callerApp = input.app === 'launcher' ? 'workbench' : input.app;
      this.data.swb_app = this.runtime.callerApp;
      this.runtime.callerWorkspace = input.workspace;
      await this.actions.swb_loadSettings();
      await this.actions.swb_loadWorkspace();
      await this.actions.swb_selectAppSection();
      await this.binding.whenIdle();
      host.managed.presentationReady();
    },
    async swb_loadSettings() {
      const host = this.runtime.host;
      const owner = host.selectedWebId || '';
      const url =
        host.session?.preferencesUrl ||
        localStorage.getItem('solid-apps.preferences-url:' + owner) ||
        '';
      this.data.swb_conflicts = [];
      this.runtime.settings = new this.api.PreferenceState({ owner, url });
      this.runtime.drafts = new this.api.PreferenceDrafts(owner);
      await this.runtime.drafts.open();
      await this.runtime.settings.open();
      Object.assign(
        this.data,
        this.runtime.settings.settings(),
        this.runtime.settings.drafts()
      );
      this.api.applyPreferences(this.runtime.settings.settings());
      this.actions.swb_refreshAppearanceControls();
      await this.actions.swb_synchronize();
      this.actions.swb_renderProvider();
    },
    async swb_preserveDraft(event) {
      const input = event.target;
      if (!input.name || input.type === 'file') {
        return;
      }
      this.actions.swb_localWriteStarted();
      try {
        const workspaceField =
          input.closest('[data-swb-preferences-workspace]') ||
          (this.runtime.callerWorkspace &&
            ['filesRoot', 'contactsResource', 'launcherResource'].includes(
              input.name
            ));
        if (workspaceField) {
          await this.runtime.drafts.write(
            this.data.swb_workspaceId || 'new',
            input.name,
            input.value
          );
        }
        else if (Object.hasOwn(this.api.defaults, input.name)) {
          await this.runtime.settings.draft(input.name, input.value);
        }
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
      finally {
        this.actions.swb_localWriteFinished();
      }
    },
    async swb_applySetting(key, text) {
      if (
        this.runtime.callerWorkspace &&
        ['filesRoot', 'contactsResource', 'launcherResource'].includes(key)
      ) {
        this.actions.swb_localWriteStarted();
        try {
          await this.runtime.drafts.write(
            this.runtime.callerWorkspace,
            key,
            text
          );
          await this.actions.swb_workspaceOperation('settings', {
            values: { [key]: text }
          });
        }
        finally {
          this.actions.swb_localWriteFinished();
        }
        return;
      }
      this.actions.swb_localWriteStarted();
      try {
        // Keep invalid input as a recoverable draft before validation.
        await this.runtime.settings.draft(key, text);
        const values = await this.runtime.settings.change(key, text);
        this.data[key] = text;
        this.api.applyPreferences(values);
        this.actions.swb_refreshAppearanceControls();
        this.api.announcePreferences(this.runtime.host.selectedWebId || '');
        this.data.swb_status = '';
        this.actions.swb_setSyncMark('pending', 'waiting to sync', 'upload-cloud');
        clearTimeout(this.runtime.syncTimer);
        this.runtime.syncTimer = setTimeout(
          () => this.actions.swb_synchronize(),
          400
        );
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
      finally {
        this.actions.swb_localWriteFinished();
      }
    },
    swb_setSyncMark(state, text, icon, retryable = false) {
      this.data.swb_syncMark = {
        class: 'solid-sync solid-sync-' + state,
        hidden: text ? null : ''
      };
      this.data.swb_syncText = text;
      this.data.swb_syncIcon = { href: '../assets/feather-icons.svg#' + icon };
      this.data.swb_retryVisibility = { hidden: retryable ? null : '' };
    },
    async swb_synchronize({ interactive = false } = {}) {
      if (!this.runtime.settings) {
        return;
      }
      const session = this.runtime.host.session;
      if (
        !session?.preferencesUrl ||
        session.disconnected ||
        !navigator.onLine
      ) {
        this.data.swb_status = '';
        const offline = !navigator.onLine;
        this.actions.swb_setSyncMark?.(
          offline ? 'offline' : 'pending',
          offline ? 'offline · changes stay on this device' : 'saved on this device',
          offline ? 'cloud-off' : 'hard-drive'
        );
        return;
      }
      try {
        this.actions.swb_setSyncMark?.('pending', 'syncing', 'upload-cloud');
        await session.perform(
          () => this.runtime.settings.synchronize(session),
          { interactive }
        );
        Object.assign(
          this.data,
          this.runtime.settings.settings(),
          this.runtime.settings.drafts()
        );
        this.api.applyPreferences(this.runtime.settings.settings());
        this.actions.swb_refreshAppearanceControls();
        this.actions.swb_renderProvider();
        this.api.announcePreferences(session.webId);
        this.data.swb_status = '';
        this.actions.swb_setSyncMark?.('synced', 'saved to your pod', 'check');
        this.runtime.syncError = null;
        this.data.swb_conflicts = [];
      }
      catch (error) {
        const connectionRequired = [
          'sign_in_required',
          'disconnected'
        ].includes(error.code);
        this.data.swb_status = connectionRequired
          ? ''
          : 'Your choices are retained. ' + error.message;
        const conflicts = error.preferenceConflicts || [];
        if (conflicts.length) {
          this.data.swb_status =
            'Your Pod data changed. Choose which settings to keep.';
        }
        const state = conflicts.length ? 'conflict' :
          connectionRequired ? 'signin' : 'failed';
        const marks = {
          conflict: ['review choices', 'alert-triangle'],
          signin: ['sign in to sync', 'log-in'],
          failed: ['not saved to your pod', 'alert-circle']
        };
        this.actions.swb_setSyncMark?.(state, ...marks[state], !conflicts.length);
        this.runtime.syncError = error;
        this.runtime.syncErrorMessage = this.data.swb_status;
        this.data.swb_conflicts = conflicts.map((id) => {
          const { local, remote } = this.runtime.settings.review.get(id);
          const device = this.actions.swb_preferenceLabel(id, local);
          const pod = this.actions.swb_preferenceLabel(id, remote);
          return {
            id,
            name: settingName(id),
            label: 'On this device “' + device + '”. On your Pod “' + pod + '”.'
          };
        });
      }
    },
    async swb_focusReview() {
      await this.binding.whenIdle();
      const list = this.container.querySelector('.swb-prefs-conflicts');
      list.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      list.focus({ preventScroll: true });
    },
    swb_preferenceLabel(id, value) {
      if (id === 'theme' && value === 'system') {
        return 'Browser default';
      }
      if (id === 'theme' || id === 'designLanguage') {
        return value[0].toUpperCase() + value.slice(1);
      }
      return Object.hasOwn(this.api.providerCapabilities, id)
        ? this.actions.swb_providerLabel(value, id)
        : String(value);
    },
    async swb_resolveConflict(id, keepLocal) {
      const host = this.runtime.host;
      host.notify('Saving your choice…', { progress: true });
      this.actions.swb_localWriteStarted();
      try {
        await this.runtime.settings.resolve(id, keepLocal);
        Object.assign(
          this.data,
          this.runtime.settings.settings(),
          this.runtime.settings.drafts()
        );
        this.api.applyPreferences(this.runtime.settings.settings());
        this.actions.swb_refreshAppearanceControls();
        this.actions.swb_renderProvider();
        this.api.announcePreferences(this.runtime.host.selectedWebId || '');
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
      finally {
        this.actions.swb_localWriteFinished();
      }
      try {
        await this.actions.swb_synchronize({ interactive: true });
        if (this.data.swb_conflicts.length) {
          await this.actions.swb_focusReview();
        }
        else {
          this.actions.swb_showSectionDetail();
        }
      }
      finally {
        host.clearProgress();
      }
    }
  }
};
