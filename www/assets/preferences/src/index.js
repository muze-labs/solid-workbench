import { E as shortcutMetadataEndpoint, y as componentSources4$1, t as shell, R as defaults, s as solidListDetails, S as accentPalette, T as setDesignLanguage, m as applyPreferences, C as announcePreferences, P as PreferenceDrafts, D as PreferenceState, H as providerCapabilities, v as solidToolbar } from '../../shared/ui.js';
import { ak as editPreferenceSectionCapability, as as preferenceSections, f as launchUrl, W as WorkspaceBroker, aj as EmbeddedView, j as prepareDefinition, x as editPreferencesCapability, a0 as selectRecipientCapability, a1 as browseCapability, h as httpUrl, v as valueAt, i as idOf, p as prefixes, E as createSolidMetroClient, c as loadDocument, ae as readFragmentRoute, ai as viewResourceCapability, z as exposeDefinition } from '../../shared/data.js';
import { b as backgrounds } from '../../shared/backgrounds.js';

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

const preferences = {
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

var template$6 = "<div style=\"display:contents\"><section\n  data-simply-field=\"swb_contributionVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n  hidden\n>\n  <p\n    role=\"status\"\n    data-simply-field=\"swb_contributionStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <iframe\n    class=\"muze-solid-preferences-contribution\"\n    title=\"Application settings\"\n    src=\"about:blank\"\n    data-simply-field=\"swb_contributionFrame\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"src hidden title aria-busy\"\n  ></iframe>\n  <div\n    hidden\n    data-simply-field=\"swb_contributionRecovery\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      class=\"solid-tool\"\n      data-simply-command=\"swb_retryContribution\"\n    >\n      Retry section\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-tool\"\n      data-simply-command=\"swb_discardContribution\"\n    >\n      Discard unavailable section\n    </button>\n  </div>\n</section>\n</div>";

var styles$2 = "@layer component {\n  .muze-solid-preferences-contribution {\n    inline-size: 100%;\n    min-block-size: 22rem;\n    border: 0;\n  }\n}\n";

const muzeSolidPreferenceContributions = {
  templates: { 'muze-solid-preference-contributions': template$6 },
  styles: { 'muze-solid-preference-contributions': styles$2 },
  api: {
    EmbeddedView,
    WorkspaceBroker,
    launchUrl,
    preferenceSections,
    editPreferenceSectionCapability
  },
  data: {
    swb_contributionVisibility: { hidden: '' },
    swb_contributionFrame: { src: 'about:blank', hidden: '' },
    swb_contributionStatus: '',
    swb_contributionRecovery: { hidden: '' }
  },
  events: {
    swbContributionMessage: {
      target: 'window',
      type: 'message',
      action: 'swb_attachContribution'
    }
  },
  commands: {
    async swb_retryContribution() {
      const section = this.runtime.contributionSection;
      if (section && (await this.actions.swb_closeContribution())) {
        await this.actions.swb_openContribution(section);
      }
    },
    async swb_discardContribution() {
      if (!this.runtime.contributionFailed) {
        return;
      }
      if (
        window.confirm(
          'Discard this unavailable section? Unsaved edits may be lost.'
        )
      ) {
        await this.actions.swb_closeContribution(true);
        this.actions.swb_selectSection('appearance');
      }
    }
  },
  actions: {
    swb_attachContribution(event) {
      this.runtime.contributionView?.receive(event);
    },
    async swb_closeContribution(discard = false) {
      const view = this.runtime.contributionView;
      if (!view) {
        return true;
      }
      try {
        if (!(await view.close({ discard }))) {
          return false;
        }
      }
      catch (error) {
        this.runtime.contributionFailed = true;
        this.data.swb_contributionRecovery = { hidden: null };
        this.data.swb_contributionStatus = error.message;
        return false;
      }
      this.runtime.contributionBroker?.dispose();
      this.runtime.contributionBroker = null;
      this.runtime.contributionView = null;
      this.runtime.contributionFailed = false;
      this.data.swb_contributionRecovery = { hidden: '' };
      this.data.swb_contributionVisibility = { hidden: '' };
      return true;
    },
    async swb_openContribution(section) {
      const host = this.runtime.host;
      const owner = host.selectedWebId || '';
      const url = this.api.launchUrl(section.url, { webId: owner });
      this.runtime.contributionSection = section;
      this.runtime.contributionFailed = false;
      this.data.swb_contributionRecovery = { hidden: '' };
      this.data.swb_contributionVisibility = { hidden: null };
      const broker = new this.api.WorkspaceBroker({
        embeddedProviders: [
          {
            capability: this.api.editPreferenceSectionCapability,
            url
          }
        ],
        editPreferences: async (record, input) => {
          if (
            this.runtime.contributionBroker !== broker ||
            record.capability !== this.api.editPreferenceSectionCapability ||
            input?.owner !== owner ||
            host.selectedWebId !== owner ||
            !this.runtime.callerWorkspace ||
            !['read', 'settings'].includes(input.operation)
          ) {
            throw new Error(
              'preferences: Section operation is not authorized.'
            );
          }
          const keys = section.workspaceKeys || [];
          if (
            input.operation === 'settings' &&
            Object.keys(input.values || {}).some((key) => !keys.includes(key))
          ) {
            throw new Error('preferences: Setting is outside this section.');
          }
          const snapshot = await this.actions.swb_callWorkspace({
            operation: input.operation,
            id: this.runtime.callerWorkspace,
            revision: input.revision,
            ...(input.operation === 'settings' ? { values: input.values } : {})
          });
          const entry = snapshot.entries.find(
            (item) => item.id === this.runtime.callerWorkspace
          );
          if (!entry) {
            throw new Error('preferences: Workspace no longer exists.');
          }
          return {
            revision: snapshot.revision,
            pending: snapshot.pending,
            settings: Object.fromEntries(
              keys.map((key) => [key, entry.settings[key] || ''])
            )
          };
        }
      });
      this.runtime.contributionBroker = broker;
      const frame = this.container.querySelector(
        '.muze-solid-preferences-contribution'
      );
      const view = new this.api.EmbeddedView({
        broker,
        frame,
        capability: this.api.editPreferenceSectionCapability,
        change: (state) => {
          if (this.runtime.contributionView !== view) {
            return;
          }
          this.data.swb_contributionStatus = state.status;
          if (state.src) {
            this.data.swb_contributionFrame = {
              src: state.src,
              hidden: state.closed ? '' : null,
              title: section.label,
              'aria-busy': state.closed ? 'false' : 'true'
            };
          }
          if (state.ready) {
            this.data.swb_contributionFrame['aria-busy'] = 'false';
            this.data.swb_contributionStatus = '';
          }
          if (state.failed) {
            this.runtime.contributionFailed = true;
            this.data.swb_contributionRecovery = { hidden: null };
          }
        }
      });
      this.runtime.contributionView = view;
      try {
        await view.open(url, {
          owner,
          section: section.id,
          workspace: this.runtime.callerWorkspace || '',
          appearance: {},
          presentation: {
            interaction: 'interactive',
            geometry: 'scroll',
            visible: true,
            width: frame.clientWidth,
            height: frame.clientHeight
          }
        });
      }
      catch (error) {
        if (this.runtime.contributionView === view) {
          this.data.swb_contributionStatus = error.message;
        }
      }
    }
  }
};

var styles$1 = "@layer page {\n  .swb-preferences .swb-suite-main {\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n    padding: 0;\n  }\n  .swb-preferences .swb-preferences-layout {\n    flex: 1;\n    min-height: 0;\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n  }\n  .swb-prefs-shell {\n    flex: 1;\n    min-height: 0;\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n  }\n  .prefs-layout {\n    flex: 1;\n    min-block-size: 0;\n  }\n  .prefs-master {\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n  }\n  @container solid-list-detail (min-width: 40rem) {\n    /* Pearl already supplies a responsive basis. The generic 2:3 split\n     * would add a share of the remaining width on top of that basis. */\n    [data-solid-design=\"pearl\"] .prefs-layout > .prefs-master {\n      flex-grow: 0;\n    }\n  }\n  .prefs-pivot {\n    flex: 1;\n    overflow: auto;\n  }\n  .prefs-pivot > .solid-pivot-headers {\n    position: sticky;\n    inset-block-start: 0;\n    z-index: 1;\n    background: var(--solid-surface);\n  }\n  .prefs-master > .solid-app-bar,\n  .prefs-master > .solid-search-bar {\n    flex: none;\n  }\n  .prefs-detail-body {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .swb-preferences .swb-suite-header:not(\n    [data-muze-solid-ui-content-view],\n    :has(> .muze-solid-ui-embedded:not([hidden]))\n  ) {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr) auto;\n    background: var(--swb-header-background, var(--solid-surface));\n    padding: 3.5rem var(--solid-inset)\n      calc(var(--solid-title-size) * 0.11 + 2px);\n  }\n  .swb-preferences .swb-suite-header:not(\n    [data-muze-solid-ui-content-view],\n    :has(> .muze-solid-ui-embedded:not([hidden]))\n  ):has(.solid-app-context:not(:empty)) {\n    padding-block-start: 1.25rem;\n  }\n  .swb-preferences .solid-app-context {\n    grid-column: 1;\n    padding-inline-end: min(35vw, 12rem);\n  }\n  .swb-preferences .swb-header-title {\n    grid-column: 1 / -1;\n    padding: 0;\n    text-transform: lowercase;\n  }\n  .swb-preferences .swb-suite-status {\n    grid-column: 1 / -1;\n  }\n  .swb-preferences .swb-account-button {\n    block-size: 100%;\n    min-block-size: 100%;\n  }\n  .swb-preferences .swb-account-button::before {\n    content: none;\n  }\n  .swb-preferences .swb-account-link {\n    justify-content: start;\n  }\n  .swb-preferences .solid-toast {\n    transform: none;\n  }\n  @media (max-width: 40rem) {\n    .swb-preferences\n      .swb-suite-header:has(.swb-account-name span:not(:empty))\n      .solid-app-context {\n      padding-inline-end: min(58vw, 18rem);\n    }\n    .swb-preferences\n      .swb-suite-header:has(.swb-account-name span:not(:empty))\n      .swb-header-title {\n      margin-block-start: 1rem;\n    }\n  }\n  .prefs-pivot button.solid-pivot-header {\n    background: transparent;\n    border: 0;\n    padding: 0;\n    cursor: pointer;\n  }\n  .swb-preferences .swb-prefs-status:empty {\n    display: none;\n  }\n  .swb-prefs-conflicts {\n    display: grid;\n    gap: 0.75rem;\n  }\n  .swb-prefs-conflicts:empty {\n    display: none;\n  }\n  @media (max-height: 420px) {\n    .swb-preferences .swb-suite-main {\n      overflow: auto;\n    }\n    .swb-preferences .swb-preferences-layout {\n      overflow: visible;\n    }\n  }\n}\n";

var template$5 = "<div style=\"display:contents\"><section\n  class=\"solid-fields\"\n  hidden\n  data-simply-field=\"swb_panels.appearance\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">design language</legend>\n    <label class=\"solid-field\">\n      <span class=\"solid-label\">Interface style</span>\n      <select class=\"solid-control\" name=\"swb_designLanguage\"\n        data-simply-field=\"designLanguage\" data-simply-command=\"swb_pickDesign\">\n        <option value=\"metro\">Metro · Windows Phone 8</option>\n        <option value=\"tokamak\">Tokamak · KDE</option>\n        <option value=\"material\">Material · Android</option>\n        <option value=\"pearl\">Pearl · iOS</option>\n        <option value=\"fluent\">Fluent · Windows</option>\n      </select>\n    </label>\n    <p class=\"solid-hint\">Changes the interface across apps. Keeps your colour scheme and accent.</p>\n  </fieldset>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">theme</legend>\n    <div class=\"prefs-theme-choices\" role=\"radiogroup\" aria-label=\"Theme preview\">\n      <label class=\"prefs-theme-card\">\n        <input type=\"radio\" name=\"swb_themeCard\" value=\"system\"\n          data-simply-field=\"theme\" data-simply-command=\"swb_pickTheme\" />\n        <span class=\"prefs-theme-swatch prefs-theme-swatch-system\" aria-hidden=\"true\"></span>\n        <span class=\"prefs-theme-name\">Browser default</span>\n      </label>\n      <label class=\"prefs-theme-card\">\n        <input type=\"radio\" name=\"swb_themeCard\" value=\"light\"\n          data-simply-field=\"theme\" data-simply-command=\"swb_pickTheme\" />\n        <span class=\"prefs-theme-swatch prefs-theme-swatch-light\" aria-hidden=\"true\"></span>\n        <span class=\"prefs-theme-name\">Light</span>\n      </label>\n      <label class=\"prefs-theme-card\">\n        <input type=\"radio\" name=\"swb_themeCard\" value=\"dark\"\n          data-simply-field=\"theme\" data-simply-command=\"swb_pickTheme\" />\n        <span class=\"prefs-theme-swatch prefs-theme-swatch-dark\" aria-hidden=\"true\"></span>\n        <span class=\"prefs-theme-name\">Dark</span>\n      </label>\n    </div>\n  </fieldset>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">highlight colour</legend>\n    <div class=\"solid-colour-picker\">\n      <div class=\"solid-colours\">\n        <div style=\"display: contents\" data-simply-list=\"swb_accentTiles\">\n          <template\n            ><label\n              class=\"solid-colour\"\n              data-simply-field=\"tileAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"class style title\"\n              ><input\n                type=\"radio\"\n                name=\"swb_accentChoice\"\n                data-simply-field=\"inputAttributes\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"value aria-label checked\"\n                data-simply-command=\"swb_pickAccent\"\n            /></label\n          ></template>\n        </div>\n        <label\n          class=\"solid-colour solid-colour-other\"\n          title=\"Other highlight colour…\"\n          ><input\n            type=\"color\"\n            aria-label=\"Other highlight colour…\"\n            data-simply-field=\"swb_accentCustomPicker\"\n            data-simply-command=\"swb_pickAccent\"\n          /><svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#plus\"></use></svg\n        ></label>\n      </div>\n    </div>\n    <div class=\"prefs-accent-preview\">\n      <span class=\"prefs-accent-sample\">Highlight text</span>\n      <span\n        class=\"solid-caption\"\n        data-simply-field=\"swb_accentLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </div>\n  </fieldset>\n  <p class=\"solid-actions solid-actions-start\">\n    <button type=\"button\" class=\"solid-button solid-button-quiet\"\n      data-simply-command=\"swb_selectAppRow\" data-simply-value=\"workbench\">\n      Launcher background\n    </button>\n  </p>\n</section>\n<section\n  class=\"solid-fields\"\n  hidden\n  data-simply-field=\"swb_panels.accessibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">reading and spacing</legend>\n    <div class=\"solid-field\">\n      <label class=\"solid-label\" for=\"swb-text-scale\">Text size</label>\n      <input\n        class=\"solid-slider\"\n        id=\"swb-text-scale\"\n        type=\"range\"\n        min=\"90\"\n        max=\"120\"\n        step=\"10\"\n        name=\"textScale\"\n        aria-describedby=\"swb-text-scale-hint\"\n        data-simply-field=\"textScale\"\n        data-simply-command=\"swb_changeSetting\"\n      />\n      <p id=\"swb-text-scale-hint\" class=\"solid-hint\">Choose 90%, 100%, 110% or 120%.</p>\n    </div>\n    <p class=\"prefs-text-sample\">The quick brown fox jumps over the lazy dog — 12:34.</p>\n    <fieldset class=\"solid-choices\">\n      <legend class=\"solid-legend\">Density</legend>\n      <label class=\"solid-choice\"><input class=\"solid-choice-input\" type=\"radio\" name=\"density\" value=\"comfortable\" data-simply-field=\"density\" data-simply-command=\"swb_changeSetting\" /> Comfortable</label>\n      <label class=\"solid-choice\"><input class=\"solid-choice-input\" type=\"radio\" name=\"density\" value=\"compact\" data-simply-field=\"density\" data-simply-command=\"swb_changeSetting\" /> Compact</label>\n    </fieldset>\n  </fieldset>\n</section>\n<section\n  class=\"solid-fields\"\n  hidden\n  data-simply-field=\"swb_panels.language\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">language</legend>\n    <div class=\"solid-field\">\n      <label class=\"solid-label\" for=\"swb-language\">Preferred language</label>\n      <input\n        class=\"solid-control\"\n        id=\"swb-language\"\n        name=\"language\"\n        list=\"swb-language-options\"\n        placeholder=\"en\"\n        aria-describedby=\"swb-language-hint\"\n        data-simply-field=\"language\"\n        data-simply-command=\"swb_changeSetting\"\n      />\n      <datalist id=\"swb-language-options\">\n        <option value=\"en\">English</option>\n        <option value=\"nl\">Nederlands</option>\n        <option value=\"de\">Deutsch</option>\n        <option value=\"fr\">Français</option>\n        <option value=\"es\">Español</option>\n      </datalist>\n      <p class=\"solid-hint\" id=\"swb-language-hint\">\n        Enter a language tag such as en or nl. Workbench currently uses English.\n      </p>\n    </div>\n  </fieldset>\n</section>\n\n\n<div style=\"display:contents\" data-feature=\"swb-provider-preferences\" data-simply-field=\"layout\"><template id=\"swb-provider-preferences\"><section\n  class=\"solid-fields\"\n  hidden\n  data-simply-field=\"swb_panels.providers\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">opening applications</legend>\n    <fieldset class=\"solid-choices\">\n      <legend class=\"solid-legend\">Open applications in</legend>\n      <label class=\"solid-choice\"><input class=\"solid-choice-input\" name=\"launchTarget\" value=\"tab\" type=\"radio\" data-simply-field=\"launchTarget\" data-simply-command=\"swb_changeSetting\" /> New tabs</label>\n      <label class=\"solid-choice\"><input class=\"solid-choice-input\" name=\"launchTarget\" value=\"window\" type=\"radio\" data-simply-field=\"launchTarget\" data-simply-command=\"swb_changeSetting\" /> New windows</label>\n    </fieldset>\n  </fieldset>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">default apps per task</legend>\n    <p class=\"solid-caption\">\n      Choose an installed app, enter a custom app URL, or reset to the built-in default.\n    </p>\n    <label class=\"solid-label\"\n      >Task\n      <span class=\"solid-select-wrap\"\n        ><select\n          class=\"solid-select solid-control swb-control swb-labeled-control\"\n          data-simply-field=\"swb_providerKind\"\n          data-simply-command=\"swb_chooseProviderKind\"\n        >\n          <option value=\"shortcutMetadataProvider\">Shortcut metadata</option>\n          <option value=\"browseProvider\">Files and folders</option>\n          <option value=\"recipientProvider\">Recipients</option>\n          <option value=\"viewProvider\">Resource views</option>\n          <option value=\"textViewProvider\">Text views</option>\n          <option value=\"textCreateProvider\">Create text</option>\n          <option value=\"noteBodyProvider\">Edit annotation body</option><option value=\"pdfViewProvider\">View PDF</option><option value=\"textEditProvider\">Edit text</option></select\n        ><span class=\"solid-chevron\" aria-hidden=\"true\"></span\n      ></span>\n    </label>\n    <p class=\"solid-caption\">\n      Current provider\n      <strong\n        class=\"swb-provider-current\"\n        data-simply-field=\"swb_providerCurrent\"\n        data-simply-transform=\"escape_html\"\n      ></strong>\n    </p>\n    <label class=\"solid-label\"\n      ><span data-simply-field=\"swb_providerLabel\"\n        data-simply-transform=\"escape_html\">Application</span>\n      <span class=\"solid-select-wrap\"\n        ><select\n          class=\"solid-select solid-control swb-control swb-labeled-control\"\n          data-simply-field=\"swb_providerSelect\"\n          data-simply-command=\"swb_chooseProvider\"\n          aria-describedby=\"swb-provider-help swb-preferences-status\"\n        ></select\n        ><span class=\"solid-chevron\" aria-hidden=\"true\"></span\n      ></span>\n    </label>\n    <div\n      hidden\n      data-simply-field=\"swb_providerCustom\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <label class=\"solid-label\"\n        >Custom provider URL\n        <input\n          type=\"url\"\n          name=\"swb_providerUrl\"\n          class=\"solid-control swb-control swb-labeled-control\"\n          data-simply-field=\"swb_providerUrl\"\n          data-simply-command=\"swb_customProvider\"\n          aria-describedby=\"swb-provider-help swb-preferences-status\"\n        />\n      </label>\n    </div>\n    <p class=\"solid-hint\" id=\"swb-provider-help\" data-simply-field=\"swb_providerHelp\"\n      data-simply-transform=\"escape_html\"></p>\n    <p\n      role=\"status\"\n      data-simply-field=\"swb_providerDiscovery\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-field=\"swb_providerRefresh\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      data-simply-command=\"swb_refreshProviders\"\n    >\n      Refresh available apps\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-command=\"swb_resetProvider\"\n    >\n      Use default provider\n    </button>\n  </fieldset>\n</section>\n</template></div>\n</div>";

var template$4 = "<div style=\"display:contents\"><section\n  class=\"solid-fields\"\n  data-swb-preferences-workspace\n  hidden\n  data-simply-field=\"swb_panels.workspaces\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset\n    class=\"solid-form-group\"\n    data-simply-field=\"swb_workspaceFields\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"disabled\"\n  >\n    <legend class=\"solid-form-title\">selected workspace</legend>\n    <label class=\"solid-label\"\n      >Workspace title<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        name=\"title\"\n        data-simply-field=\"swb_workspace.title\"\n        data-simply-command=\"swb_renameWorkspace\"\n        maxlength=\"100\" /></label\n    ><button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-command=\"swb_deleteWorkspace\"\n      data-simply-field=\"swb_deleteButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"disabled\"\n    >\n      Delete workspace\n    </button>\n    <p class=\"solid-caption\">\n      The default and active workspaces cannot be deleted. Linked files and\n      address books are retained.\n    </p>\n  </fieldset>\n  <fieldset class=\"solid-form-group\" data-simply-field=\"swb_workspaceFields\"\n    data-simply-transform=\"attributes\" data-simply-attributes=\"disabled\">\n    <legend class=\"solid-form-title\">new workspace</legend>\n    <label class=\"solid-label\"\n      >New workspace title<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        name=\"swb_newWorkspace\"\n        data-simply-field=\"swb_newWorkspace\"\n        maxlength=\"100\" /></label\n    ><button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-command=\"swb_createWorkspace\"\n    >\n      Create workspace\n    </button>\n  </fieldset>\n</section>\n<section\n  class=\"solid-fields\"\n  data-swb-preferences-workspace\n  hidden\n  data-simply-field=\"swb_panels.background\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset\n    class=\"solid-form-group\"\n    data-simply-field=\"swb_workspaceFields\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"disabled\"\n  >\n    <legend class=\"solid-form-title\">workspace background</legend>\n    <p class=\"solid-caption\">This background is used on the Launcher home screen in the selected workspace.</p>\n    <div class=\"prefs-bg-grid\" role=\"radiogroup\" aria-label=\"Workspace background\">\n      <label class=\"prefs-bg-option\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"none\"\n          data-simply-field=\"swb_backgroundChoice\" data-simply-command=\"swb_changeBackground\" />\n        <span class=\"prefs-bg-thumb\" aria-hidden=\"true\"></span>\n        <span class=\"prefs-bg-label\">None</span>\n      </label>\n      <label class=\"prefs-bg-option\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"bg1\"\n          data-simply-field=\"swb_backgroundChoice\" data-simply-command=\"swb_changeBackground\" />\n        <img class=\"prefs-bg-thumb\" src=\"../assets/backgrounds/bg1.jpg\" alt=\"\" loading=\"lazy\" />\n        <span class=\"prefs-bg-label\">Photo 1</span>\n      </label>\n      <label class=\"prefs-bg-option\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"bg2\"\n          data-simply-field=\"swb_backgroundChoice\" data-simply-command=\"swb_changeBackground\" />\n        <img class=\"prefs-bg-thumb\" src=\"../assets/backgrounds/bg2.jpg\" alt=\"\" loading=\"lazy\" />\n        <span class=\"prefs-bg-label\">Photo 2</span>\n      </label>\n      <label class=\"prefs-bg-option\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"bg3\"\n          data-simply-field=\"swb_backgroundChoice\" data-simply-command=\"swb_changeBackground\" />\n        <img class=\"prefs-bg-thumb\" src=\"../assets/backgrounds/bg3.jpg\" alt=\"\" loading=\"lazy\" />\n        <span class=\"prefs-bg-label\">Photo 3</span>\n      </label>\n      <label class=\"prefs-bg-option\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"bg4\"\n          data-simply-field=\"swb_backgroundChoice\" data-simply-command=\"swb_changeBackground\" />\n        <img class=\"prefs-bg-thumb\" src=\"../assets/backgrounds/bg4.jpg\" alt=\"\" loading=\"lazy\" />\n        <span class=\"prefs-bg-label\">Photo 4</span>\n      </label>\n      <label class=\"prefs-bg-option\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"bg5\"\n          data-simply-field=\"swb_backgroundChoice\" data-simply-command=\"swb_changeBackground\" />\n        <img class=\"prefs-bg-thumb\" src=\"../assets/backgrounds/bg5.jpg\" alt=\"\" loading=\"lazy\" />\n        <span class=\"prefs-bg-label\">Photo 5</span>\n      </label>\n      <label class=\"prefs-bg-option\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"bg6\"\n          data-simply-field=\"swb_backgroundChoice\" data-simply-command=\"swb_changeBackground\" />\n        <img class=\"prefs-bg-thumb\" src=\"../assets/backgrounds/bg6.jpg\" alt=\"\" loading=\"lazy\" />\n        <span class=\"prefs-bg-label\">Photo 6</span>\n      </label>\n      <label class=\"prefs-bg-option\" hidden\n        data-simply-field=\"swb_backgroundCustom\" data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\">\n        <input type=\"radio\" name=\"swb_backgroundChoice\" value=\"custom\"\n          data-simply-field=\"swb_backgroundChoice\" disabled />\n        <span class=\"prefs-bg-thumb\" aria-hidden=\"true\">\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#image\"></use>\n          </svg>\n        </span>\n        <span class=\"prefs-bg-label\">Custom image</span>\n      </label>\n    </div>\n    <label class=\"solid-label\"\n      >Image URL<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        name=\"swb_backgroundUrl\"\n        type=\"url\"\n        data-simply-field=\"swb_backgroundUrl\"\n        data-simply-command=\"swb_changeBackground\" /></label\n    ><label class=\"solid-label\"\n      >Upload image<input\n        class=\"solid-file\"\n        aria-describedby=\"swb-preferences-status\"\n        name=\"swb_backgroundFile\"\n        type=\"file\"\n        accept=\"image/jpeg,image/png,image/webp\"\n        data-simply-command=\"swb_uploadBackground\" /></label\n    >\n  </fieldset>\n</section>\n<section\n  class=\"solid-fields\"\n  data-swb-preferences-workspace\n  hidden\n  data-simply-field=\"swb_panels.storage\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset\n    class=\"solid-form-group\"\n    data-simply-field=\"swb_workspaceFields\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"disabled\"\n  >\n    <legend class=\"solid-form-title\">pod endpoints</legend>\n    <label class=\"solid-label\"\n      >Private storage endpoints (one URL per line)<textarea\n        class=\"solid-control solid-textarea swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        name=\"storage\"\n        data-simply-field=\"swb_workspace.storage\"\n        data-simply-command=\"swb_workspaceStorage\"\n      ></textarea></label\n    >\n  </fieldset>\n  <fieldset class=\"solid-form-group\" data-simply-field=\"swb_workspaceFields\"\n    data-simply-transform=\"attributes\" data-simply-attributes=\"disabled\">\n    <legend class=\"solid-form-title\">workspace resources</legend>\n    <label class=\"solid-label\"\n      >Files starting folder<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        type=\"url\"\n        name=\"filesRoot\"\n        data-simply-field=\"swb_workspace.filesRoot\"\n        data-simply-command=\"swb_workspaceSetting\" /></label\n    ><label class=\"solid-label\"\n      >People address book<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        type=\"url\"\n        name=\"contactsResource\"\n        data-simply-field=\"swb_workspace.contactsResource\"\n        data-simply-command=\"swb_workspaceSetting\" /></label\n    ><label class=\"solid-label\"\n      >Launcher shortcuts resource<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        type=\"url\"\n        name=\"launcherResource\"\n        data-simply-field=\"swb_workspace.launcherResource\"\n        data-simply-command=\"swb_workspaceSetting\"\n    /></label>\n    <p class=\"solid-caption\">\n      These settings belong to the selected workspace. Changes apply to apps on\n      their next launch.\n    </p>\n  </fieldset>\n</section>\n<section\n  class=\"solid-fields\"\n  data-swb-preferences-workspace\n  hidden\n  data-simply-field=\"swb_panels.advanced\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset\n    class=\"solid-form-group\"\n    data-simply-field=\"swb_workspaceFields\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"disabled\"\n  >\n    <legend class=\"solid-form-title\">advanced and recovery</legend>\n    <label class=\"solid-label\"\n      >Workspace state Turtle resource<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        name=\"workspaceResource\"\n        type=\"url\"\n        data-simply-field=\"workspaceResource\"\n        data-simply-command=\"swb_changeSetting\"\n    /></label>\n    <p class=\"solid-caption\">\n      Import shortcuts from an earlier version on this device into the selected\n      workspace. The previous copy is retained.\n    </p>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-command=\"swb_recoverShortcuts\"\n    >\n      Import previous device shortcuts\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-command=\"swb_openDiagnostics\"\n    >\n      Open Workbench diagnostics\n    </button>\n  </fieldset>\n</section>\n</div>";

// This contribution is loaded by Preferences, not by Workbench's home screen.
const swbWorkbenchSettings = {
  templates: { 'swb-workbench-settings': template$4 },
  commands: {
    async swb_refreshWorkspace() {
      const host = this.runtime.host;
      host.notify('Loading workspace settings…', { progress: true });
      try {
        await this.actions.swb_loadWorkspace({ system: true });
      }
      finally {
        host.clearProgress();
      }
    },
    swb_chooseWorkspace(select) {
      this.data.swb_workspaceId = select.value;
      return this.actions.swb_showWorkspace();
    },
    swb_createWorkspace() {
      return this.actions.swb_workspaceOperation('create', {
        title: this.container.querySelector('[name=swb_newWorkspace]').value
      });
    },
    swb_renameWorkspace(input) {
      return this.actions.swb_workspaceOperation('rename', {
        title: input.value
      });
    },
    swb_deleteWorkspace() {
      return this.actions.swb_workspaceOperation('delete');
    },
    swb_workspaceSetting(input) {
      return this.actions.swb_workspaceOperation('settings', {
        values: { [input.name]: input.value.trim() }
      });
    },
    swb_workspaceStorage(input) {
      return this.actions.swb_workspaceOperation('settings', {
        storage: input.value.split(/\s+/).filter(Boolean)
      });
    },
    swb_changeBackground(input) {
      const value = input.value.trim();
      if (input.name === 'swb_backgroundUrl') {
        if (value && input.checkValidity()) {
          return this.actions.swb_applyBackground(value);
        }
        return;
      }
      if (value === 'none') {
        return this.actions.swb_applyBackground('');
      }
      if (/^bg[1-6]$/.test(value)) {
        return this.actions.swb_applyBackground(this.api.backgrounds.presetPrefix + value);
      }
    },
    async swb_uploadBackground(input) {
      try {
        const file = input.files[0];
        if (!file) {
          return;
        }
        const id = await this.api.backgrounds.storeUpload(
          file,
          this.runtime.host.selectedWebId || ''
        );
        await this.actions.swb_applyBackground(id);
        input.value = '';
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
    },
    swb_recoverShortcuts() {
      return this.actions.swb_workspaceOperation('recover-shortcuts');
    },
    async swb_openDiagnostics() {
      const result = await this.actions.swb_workspaceOperation('diagnostics');
      const request = this.runtime.request;
      if (request && result) {
        await this.runtime.host.managed.respond(request.id, {
          result: { diagnostics: true }
        });
      }
    }
  },
  actions: {
    async swb_workspaceStatus(snapshot) {
      if (snapshot?.owner !== (this.runtime.host.selectedWebId || '')) {
        return;
      }
      this.runtime.directory = snapshot;
      if (
        ['workspaces', 'background', 'storage', 'advanced'].includes(
          this.runtime.section
        )
      ) {
        this.data.swb_status =
          snapshot.message ||
          (snapshot.pending
            ? 'Saved on this device. Waiting to synchronize with your Pod.'
            : 'Workspace synchronized with your Pod.');
      }
    },
    async swb_loadWorkspace({ system = false } = {}) {
      this.data.swb_openWorkbench = { hidden: '' };
      if (!system && this.data.swb_app !== 'workbench' && !this.runtime.callerWorkspace) {
        return;
      }
      try {
        const result = await this.actions.swb_callWorkspace({
          operation: 'read'
        });
        this.runtime.directory = result;
        if (this.runtime.sectionStatus) {
          this.runtime.sectionStatus = '';
          this.data.swb_status = '';
        }
        this.data.swb_retryWorkspace = { hidden: '' };
        this.data.swb_workspaces = result.entries.map((entry) => ({
          ...entry,
          option: { value: entry.id, text: entry.title }
        }));
        this.data.swb_workspaceId ||= this.runtime.callerWorkspace || '';
        this.data.swb_workspaceId ||= result.active;
        this.data.swb_workspaceSelect = {
          options: result.entries.map((entry) => ({
            value: entry.id,
            text: entry.title
          })),
          selected: this.data.swb_workspaceId
        };
        await this.actions.swb_showWorkspace();
        if (['workspaces', 'storage', 'background', 'advanced'].includes(
          this.runtime.section
        )) {
          this.data.swb_workspaceVisibility = { hidden: null };
        }
        this.actions.swb_refreshSectionSummaries?.();
      }
      catch (error) {
        if (this.data.swb_app !== 'workbench') {
          return;
        }
        this.runtime.directory = null;
        const connected = Boolean(this.runtime.callerWorkspace);
        this.data.swb_openWorkbench = { hidden: connected ? '' : null };
        this.data.swb_retryWorkspace = { hidden: connected ? null : '' };
        this.data.swb_workspaceFields = { disabled: '' };
        this.runtime.workspaceReadError = error;
        this.runtime.sectionStatus = connected
          ? 'Could not load workspace settings. Try loading them again.'
          : 'Open Preferences from Workbench to edit this workspace.';
        this.data.swb_status = this.runtime.sectionStatus;
        this.data.swb_workspaceVisibility = { hidden: '' };
      }
    },
    swb_callWorkspace(input) {
      const peer = this.runtime.host.managed?.peer;
      if (!peer) {
        throw new Error('preferences: No connected Workbench host.');
      }
      return peer.call('preferences-workspace', {
        ...input,
        owner: this.runtime.host.selectedWebId || ''
      });
    },
    async swb_workspaceOperation(operation, values = {}) {
      this.actions.swb_localWriteStarted();
      try {
        const previousIds =
          this.runtime.directory?.entries.map((entry) => entry.id) || [];
        const previousTarget = this.data.swb_workspaceId;
        const result = await this.actions.swb_callWorkspace({
          operation,
          ...values,
          id: this.data.swb_workspaceId,
          revision: this.runtime.directory?.revision
        });
        this.runtime.directory = result;
        if (operation === 'delete') {
          this.data.swb_workspaceId = result.active;
        }
        if (operation === 'create') {
          await this.runtime.drafts.write(previousTarget, 'swb_newWorkspace');
          this.data.swb_newWorkspace = '';
          this.data.swb_workspaceId = result.entries.find(
            (entry) => !previousIds.includes(entry.id)
          ).id;
        }
        const keys =
          operation === 'rename'
            ? ['title']
            : operation === 'settings'
              ? [
                  ...Object.keys(values.values || {}),
                  ...(values.storage ? ['storage'] : [])
                ]
              : operation === 'background'
                ? ['swb_backgroundUrl']
                : [];
        for (const key of keys) {
          await this.runtime.drafts.write(previousTarget, key);
        }
        this.data.swb_status = result.pending
          ? 'Saved on this device. Workbench will synchronize with your Pod.'
          : 'Workspace synchronized with your Pod.';
        if (operation !== 'diagnostics') {
          await this.actions.swb_loadWorkspace();
        }
        return result;
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
      finally {
        this.actions.swb_localWriteFinished();
      }
    },
    async swb_applyBackground(background) {
      const saved = await this.actions.swb_workspaceOperation('background', { background });
      if (!saved) {
        this.actions.swb_showWorkspace();
      }
    },
    swb_showWorkspace() {
      const entry = this.runtime.directory?.entries.find(
        (item) => item.id === this.data.swb_workspaceId
      );
      this.data.swb_workspaceFields = { disabled: entry ? null : '' };
      if (!entry) {
        this.data.swb_status =
          'This workspace no longer exists. Your drafts ' +
          'are retained. Choose another workspace.';
        return;
      }
      this.data.swb_newWorkspace =
        this.runtime.drafts.read(entry.id, 'swb_newWorkspace') || '';
      if (this.data.swb_app !== 'workbench') {
        Object.assign(this.data, entry.settings);
      }
      this.data.swb_workspace = {
        title: entry.title,
        ...entry.settings,
        storage: entry.storage.join('\n')
      };
      this.data.swb_deleteButton = {
        disabled:
          entry.id === 'default' || entry.id === this.runtime.directory.active
            ? ''
            : null
      };
      const id = entry.background || '';
      const prefix = this.api.backgrounds.presetPrefix;
      const preset = id.startsWith(prefix) ? id.slice(prefix.length) : '';
      this.data.swb_backgroundChoice = !id
        ? 'none'
        : /^bg[1-6]$/.test(preset) ? preset : 'custom';
      this.data.swb_backgroundCustom = {
        hidden: this.data.swb_backgroundChoice === 'custom' ? null : ''
      };
      this.data.swb_backgroundUrl =
        this.runtime.drafts.read(entry.id, 'swb_backgroundUrl') ??
        (id.startsWith('http') ? id : '');
      for (const key of ['title', 'storage', ...Object.keys(entry.settings)]) {
        const text = this.runtime.drafts.read(entry.id, key);
        if (text !== undefined) {
          this.data.swb_workspace[key] = text;
          if (
            this.data.swb_app !== 'workbench' &&
            Object.hasOwn(entry.settings, key)
          ) {
            this.data[key] = text;
          }
        }
      }
    }
  }
};

// App-owned sections consumed by the Preferences application.
const settingsSections$3 = [
  {
    id: 'workspaces',
    label: 'Workspaces'
  },
  {
    id: 'background',
    label: 'Background'
  },
  {
    id: 'storage',
    label: 'Storage'
  },
  {
    id: 'advanced',
    label: 'Advanced'
  }
];

var template$3 = "<div style=\"display:contents\"><section\n  hidden\n  data-simply-field=\"swb_panels.contacts-storage\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">default address book resource</legend>\n    <label class=\"solid-label\"\n      >Address book Turtle resource<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        type=\"url\"\n        name=\"contactsResource\"\n        data-simply-field=\"contactsResource\"\n        data-simply-command=\"swb_changeSetting\"\n    /></label>\n    <p class=\"solid-hint\">Changing this location does not move existing contacts.</p>\n  </fieldset>\n</section>\n</div>";

// App-owned sections consumed by the Preferences application.
const settingsSections$2 = [
  {
    id: 'contacts-storage',
    label: 'People \u00b7 Address book'
  }
];

const solidPeopleSettings = {
  templates: { 'swb-people-settings': template$3 }
};

var template$2 = "<div style=\"display:contents\"><section\n  hidden\n  data-simply-field=\"swb_panels.files-storage\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">starting folder</legend>\n    <label class=\"solid-label\"\n      >Starting folder<input\n        class=\"solid-control swb-control swb-labeled-control\"\n        aria-describedby=\"swb-preferences-status\"\n        type=\"url\"\n        name=\"filesRoot\"\n        data-simply-field=\"filesRoot\"\n        data-simply-command=\"swb_changeSetting\"\n    /></label>\n    <p class=\"solid-hint\">Changing this location does not move existing data.</p>\n  </fieldset>\n</section>\n</div>";

// App-owned sections consumed by the Preferences application.
const settingsSections$1 = [
  {
    id: 'files-storage',
    label: 'Files \u00b7 Storage'
  }
];

const swbFilesSettings = {
  templates: { 'swb-files-settings': template$2 }
};

var template$1 = "<div style=\"display:contents\"></div>";

// App-owned sections consumed by the Preferences application.
const settingsSections = [];

const swbProfileSettings = {
  templates: { 'swb-profile-settings': template$1 }
};

const common = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'accessibility', label: 'Accessibility' },
  settingsSections$3.find(({ id }) => id === 'workspaces'),
  { id: 'language', label: 'Language & region' },
  { id: 'providers', label: 'Opening & default apps' },
  settingsSections$3.find(({ id }) => id === 'storage'),
  { id: 'advanced', label: 'About & diagnostics' }
];
const contributions = {
  workbench: settingsSections$3.filter(({ id }) => id === 'background'),
  people: settingsSections$2,
  files: settingsSections$1,
  profile: settingsSections,
  presenter: [],
  notebook: [],
  viewer: []
};
const sectionIcons = {
  appearance: 'droplet',
  accessibility: 'eye',
  language: 'globe',
  providers: 'grid',
  workspaces: 'layers',
  background: 'image',
  storage: 'hard-drive',
  advanced: 'info',
  'contacts-storage': 'users',
  'files-storage': 'folder',
  'profile-storage': 'user'
};
const appCatalog = [
  { id: 'workbench', label: 'Launcher', note: 'Home screen', icon: 'home' },
  { id: 'people', label: 'People', note: 'Address books', icon: 'users' },
  { id: 'files', label: 'Files', note: 'Storage root', icon: 'folder' },
  { id: 'profile', label: 'Profile', note: 'Public WebID profile', icon: 'user' },
  { id: 'presenter', label: 'Presenter', note: 'Slide decks', icon: 'monitor' },
  { id: 'notebook', label: 'Notebook', note: 'Rich notes', icon: 'book-open' },
  { id: 'viewer', label: 'Resource Viewer', note: 'File viewing', icon: 'file-text' }
];
const themeNames = {
  system: 'browser default',
  light: 'light',
  dark: 'dark'
};

const sections = {
  styles: { 'muze-solid-preferences-sections': styles$1 },
  templates: { 'swb-preferences-sections': template$5 },
  api: { common, contributions, sectionIcons, appCatalog },
  events: {
    swbSectionFocus: {
      target() {
        return this.container;
      },
      type: 'focusin',
      action: 'swb_focusSection'
    },
    swbSearchEscape: {
      target() {
        return this.container;
      },
      type: 'keydown',
      action: 'swb_handleSearchKey'
    }
  },
  commands: {
    swb_choosePivot(_button, tab) {
      this.actions.swb_setPivot(tab);
    },
    swb_selectAppRow(_button, appId, event) {
      return this.actions.swb_openAppSettings(appId, event);
    },
    swb_togglePrefsSearch() {
      const open = this.data.swb_searchBar.hidden !== null;
      this.actions.swb_setPrefsSearch(open);
    },
    swb_filterSections(input) {
      this.data.swb_searchQuery = input.value;
      this.actions.swb_applySectionFilter();
    },
    async swb_chooseSection(button, id, event) {
      if (id.startsWith('app:')) {
        return this.actions.swb_openAppSettings(id.slice(4), event);
      }
      const application = Boolean(button.closest('#swb-preferences-app-sections'));
      if (await this.actions.swb_selectSection(id, { application })) {
        const searching = Boolean(this.data.swb_searchQuery);
        this.actions.swb_setPrefsSearch(false);
        await this.binding.whenIdle();
        if (event?.detail !== 0) {
          this.actions.swb_showSectionDetail();
        }
        else if (searching) {
          await this.actions.swb_focusSelectedSection();
        }
      }
    }
  },
  actions: {
    swb_setPivot(tab) {
      const target = tab === 'applications' ? 'applications' : 'system';
      this.data.swb_pivot = target;
      this.data.swb_backLabel = target;
      this.data.swb_pivotSystemTab = {
        'aria-selected': String(target === 'system')
      };
      this.data.swb_pivotAppsTab = {
        'aria-selected': String(target === 'applications')
      };
      this.actions.swb_applySectionFilter();
    },
    swb_renderAppChoices() {
      const apps = [...this.api.appCatalog];
      const { callerApp, contributions } = this.runtime;
      if (contributions?.length && !apps.some((app) => app.id === callerApp)) {
        const label = contributions.length === 1 ? contributions[0].label : callerApp;
        apps.push({ id: callerApp, label, icon: 'sliders' });
      }
      const cached = this.data.swb_appChoices;
      if (apps.length !== cached.length || apps.some((app, index) =>
        app.id !== cached[index].id || app.label !== cached[index].label
      )) {
        this.data.swb_appChoices = apps.map((app) => ({
          ...app,
          icon: { href: '../assets/feather-icons.svg#' + app.icon },
          attributes: {}
        }));
      }
      const activeApp = this.runtime.appDetail ? this.data.swb_app : '';
      const tabStop = activeApp || apps[0].id;
      for (const app of this.data.swb_appChoices) {
        const active = activeApp === app.id;
        app.note = this.actions.swb_appSummary(app.id);
        app.attributes['aria-current'] = active ? 'true' : null;
        app.attributes['data-solid-section'] = active ? this.runtime.section : null;
        app.attributes['data-swb-app-id'] = app.id;
        app.attributes.tabindex = app.id === tabStop ? '0' : '-1';
      }
    },
    swb_appSummary(app) {
      const workspace = this.runtime.directory?.entries.find(
        (entry) => entry.id === this.data.swb_workspaceId
      );
      const settings = this.runtime.settings?.settings?.() || {};
      const workspaceName = workspace?.title || '';
      const resourceName = (value) => {
        const url = URL.parse(value || '');
        return url && (url.pathname.split('/').filter(Boolean).at(-1) || url.host);
      };
      if (app === 'people') {
        const book = resourceName(workspace?.settings.contactsResource || settings.contactsResource);
        return [book || 'device address book', workspaceName]
          .filter(Boolean).join(' · ');
      }
      if (app === 'files') {
        const storage = workspace?.storage?.length;
        const folder = resourceName(workspace?.settings.filesRoot || settings.filesRoot);
        const pods = storage ? storage + (storage === 1 ? ' pod' : ' pods') : '';
        return [folder, pods].filter(Boolean).join(' · ') || 'choose a starting folder';
      }
      if (app === 'workbench' && workspaceName) {
        return [
          workspace.background ? 'workspace background' : 'no background',
          workspaceName
        ].join(' · ');
      }
      return this.api.appCatalog.find(({ id }) => id === app)?.note || '';
    },
    swb_setPrefsSearch(open) {
      this.data.swb_searchBar = { hidden: open ? null : '' };
      this.data.swb_searchButton = { 'aria-pressed': String(open) };
      if (open) {
        requestAnimationFrame(() => {
          this.container.querySelector('.prefs-master').scrollIntoView({
            block: 'nearest', inline: 'start'
          });
          this.container.querySelector('.swb-prefs-search-bar input')?.focus();
        });
      }
      else {
        this.data.swb_searchQuery = '';
        this.actions.swb_applySectionFilter();
      }
    },
    swb_handleSearchKey(event) {
      if (
        event.key === 'Escape' &&
        event.target.closest?.('.swb-prefs-search-bar')
      ) {
        event.preventDefault();
        this.actions.swb_setPrefsSearch(false);
        this.container
          .querySelector('[data-simply-command="swb_togglePrefsSearch"]')
          ?.focus();
      }
    },
    swb_applySectionFilter() {
      const query = String(this.data.swb_searchQuery || '')
        .trim()
        .toLowerCase();
      const results = [
        ...this.data.swb_sections,
        ...this.data.swb_appChoices.map((app) => ({
          id: 'app:' + app.id,
          label: app.label,
          summary: app.note,
          icon: app.icon,
          attributes: { 'aria-label': app.label }
        }))
      ];
      this.data.swb_searchResults = query ? results.filter((entry) =>
        [entry.label, entry.summary].join(' ').toLowerCase().includes(query)
      ) : [];
      this.data.swb_searchResultsVisibility = { hidden: query ? null : '' };
      this.data.swb_searchEmpty = {
        hidden: query && !this.data.swb_searchResults.length ? null : ''
      };
      this.data.swb_pivotSystemPanel = {
        hidden: !query && this.data.swb_pivot === 'system' ? null : ''
      };
      this.data.swb_pivotAppsPanel = {
        hidden: !query && this.data.swb_pivot === 'applications' ? null : ''
      };
    },
    swb_sectionSummary(id) {
      if (id === 'appearance') {
        const mode = themeNames[this.data.theme] || 'browser default';
        const accent = this.data.accent || 'blue';
        const style = this.data.designLanguage || 'metro';
        const title = style[0].toUpperCase() + style.slice(1);
        return title + ' · ' + mode + ' · ' + accent;
      }
      if (id === 'language') {
        return this.data.language || 'en';
      }
      if (id === 'accessibility') {
        return (this.data.textScale || 100) + '% · ' + (this.data.density || 'comfortable');
      }
      if (id === 'providers') {
        const target = this.data.launchTarget === 'window'
          ? 'new windows'
          : 'new tabs';
        return target + ' · task providers';
      }
      if (id === 'workspaces') {
        return this.data.swb_workspace.title || '';
      }
      return '';
    },
    swb_refreshSectionSummaries() {
      for (const entry of this.data.swb_sections) {
        entry.summary = this.actions.swb_sectionSummary(entry.id);
      }
      this.actions.swb_renderAppChoices();
      this.actions.swb_applySectionFilter();
    },
    async swb_focusSelectedSection(previousFocus) {
      // Let the containing dialog reveal the iframe before moving focus.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (!previousFocus && this.data.swb_conflicts.length) {
        return this.actions.swb_focusReview();
      }
      const doc = this.container.ownerDocument;
      if (previousFocus && doc.activeElement !== previousFocus &&
          doc.activeElement !== doc.body) {
        return;
      }
      const panel = this.container.querySelector('.solid-pivot-panel:not([hidden])');
      const section = panel?.querySelector('[data-solid-sections] [aria-current="true"]');
      (section || panel?.querySelector('[aria-current="true"]'))?.focus();
    },
    swb_focusSection(event) {
      const button = event.target.closest('[data-solid-sections] button');
      if (!button || !this.container.contains(button)) {
        return;
      }
      const id = button.dataset.solidSection;
      const app = button.dataset.swbAppId;
      const rows = app ? this.data.swb_appChoices : this.data.swb_sections;
      for (const entry of rows) {
        entry.attributes.tabindex = entry.id === (app || id) ? '0' : '-1';
      }
    },
    swb_appSections() {
      const app = this.data.swb_app;
      const contributions = app === this.runtime.callerApp && this.runtime.contributions;
      const sections = contributions || this.api.contributions[app];
      return Array.isArray(sections) ? sections : [];
    },
    async swb_openAppSettings(appId, event) {
      const previousFocus = this.container.ownerDocument.activeElement;
      if (!await this.actions.swb_closeContribution()) {
        return;
      }
      this.data.swb_app = appId;
      if (this.runtime.sectionStatus) {
        this.runtime.sectionStatus = '';
        this.data.swb_status = '';
      }
      await this.actions.swb_loadWorkspace();
      await this.actions.swb_selectAppSection({ showEmpty: true });
      this.actions.swb_setPrefsSearch(false);
      await this.binding.whenIdle();
      if (event?.detail === 0) {
        await this.actions.swb_focusSelectedSection(previousFocus);
      }
      else {
        this.actions.swb_showSectionDetail();
      }
    },
    swb_showSectionDetail() {
      const details = this.container.querySelector('.solid-detail');
      details.scrollIntoView({ block: 'nearest', inline: 'start' });
      details.querySelector('h2').focus({ preventScroll: true });
    },
    swb_selectAppSection({ showEmpty = false } = {}) {
      const [section] = this.actions.swb_appSections();
      return this.actions.swb_selectSection(
        section?.id ?? (showEmpty ? null : 'appearance'),
        { application: Boolean(section) || showEmpty }
      );
    },
    swb_renderSystemSections(entries, selected) {
      const current = this.data.swb_sections;
      const sameSections =
        current.length === entries.length &&
        entries.every((entry, index) =>
          entry.id === current[index].id && entry.label === current[index].label &&
          entry.url === current[index].url
        );
      if (!sameSections) {
        this.data.swb_sections = entries.map((entry) => ({
          ...entry,
          icon: {
            href:
              '../assets/feather-icons.svg#' +
              (this.api.sectionIcons[entry.id] || 'sliders')
          },
          rowAttributes: { hidden: null },
          attributes: {}
        }));
      }
      // Preserve row objects so an activated keyboard button keeps its focus.
      const tabStop = selected ?? entries[0]?.id;
      for (const entry of this.data.swb_sections) {
        entry.summary = this.actions.swb_sectionSummary(entry.id);
        entry.attributes['aria-current'] = entry.id === selected ? 'true' : null;
        entry.attributes['aria-label'] = entry.label;
        entry.attributes.tabindex = entry.id === tabStop ? '0' : '-1';
        entry.attributes['data-solid-section'] = entry.id;
      }
    },
    async swb_selectSection(id, { application = false } = {}) {
      if (!(await this.actions.swb_closeContribution())) {
        return false;
      }
      const systemSection = !application && this.api.common.find((entry) => entry.id === id);
      const appSections = this.actions.swb_appSections();
      const section = systemSection || appSections.find((entry) => entry.id === id);
      const appDetail = !systemSection;
      const emptyApp = id === null;
      if (!section && !emptyApp) {
        return false;
      }
      this.runtime.section = id;
      this.runtime.appDetail = appDetail;
      if (this.runtime.sectionStatus && !['background', 'workspaces', 'storage', 'advanced'].includes(id)) {
        this.runtime.sectionStatus = '';
        this.data.swb_status = '';
      }
      if (id === 'providers') {
        this.actions.swb_loadProviders();
      }
      const workspaceSection = appDetail
        ? section === this.api.contributions.workbench[0]
        : ['workspaces', 'storage', 'advanced'].includes(id);
      if (workspaceSection && !this.runtime.directory && !appDetail) {
        await this.actions.swb_loadWorkspace({ system: true });
      }
      this.actions.swb_renderSystemSections(this.api.common, systemSection?.id);
      const subsections = appDetail && appSections.length > 1 ? appSections : [];
      if (subsections.length !== this.data.swb_appSectionRows.length ||
          subsections.some((row, index) =>
            row.id !== this.data.swb_appSectionRows[index].id ||
            row.label !== this.data.swb_appSectionRows[index].label)) {
        this.data.swb_appSectionRows = subsections.map(({ id, label }) => ({
          id, label, attributes: {}
        }));
      }
      for (const row of this.data.swb_appSectionRows) {
        row.attributes['aria-pressed'] = String(row.id === id);
      }
      this.data.swb_appSectionsVisibility = {
        hidden: this.data.swb_appSectionRows.length ? null : ''
      };
      this.actions.swb_renderAppChoices();
      this.actions.swb_setPivot(appDetail ? 'applications' : 'system');
      this.data.swb_workspaceVisibility = {
        hidden: workspaceSection && this.runtime.directory ? null : ''
      };
      const unavailable = workspaceSection && !this.runtime.directory;
      this.data.swb_openWorkbench = {
        hidden: unavailable && !this.runtime.callerWorkspace ? null : ''
      };
      this.data.swb_retryWorkspace = {
        hidden: unavailable && this.runtime.callerWorkspace ? null : ''
      };
      const scopes = {
        providers: 'These settings apply across your workspaces under the selected WebID.',
        appearance: 'Interface style, theme and highlight colour apply across all apps and workspaces.',
        workspaces: 'Each workspace has its own home screen, storage pods and default collections.',
        storage: 'These settings apply to apps the next time they open in this workspace.',
        advanced: 'System information and workspace recovery.',
        background: 'Home screen settings for the selected workspace.'
      };
      this.data.swb_scope = emptyApp
        ? ''
        : scopes[id] && (!appDetail || workspaceSection)
          ? scopes[id]
          : appDetail
            ? this.runtime.callerWorkspace
              ? 'These settings belong to the selected workspace.'
              : 'These are the defaults for this application.'
            : 'These settings apply across all apps and workspaces.';
      const panels = {};
      for (const sections of [this.api.common, ...Object.values(this.api.contributions)]) {
        for (const entry of sections) {
          panels[entry.id] = { hidden: entry.id === id ? null : '' };
        }
      }
      if (section?.url) {
        for (const panel of Object.values(panels)) {
          panel.hidden = '';
        }
      }
      this.data.swb_panels = panels;
      const app = this.data.swb_appChoices.find((entry) => entry.id === this.data.swb_app);
      this.data.swb_sectionTitle = appDetail
        ? app?.label || this.data.swb_app
        : section.label;
      this.data.swb_applicationContext = { hidden: appDetail ? null : '' };
      this.data.swb_sectionTitleAttributes = { 'data-preserve-case': appDetail ? '' : null };
      this.data.swb_appEmpty = { hidden: emptyApp ? null : '' };
      this.data.swb_appEmptyText = this.data.swb_app === 'profile'
        ? 'Your name, contact details and colours are edited on your public profile.'
        : 'This application uses your system preferences.';
      this.data.swb_openProfile = {
        hidden: emptyApp && this.data.swb_app === 'profile' ? null : ''
      };
      document.title = this.data.swb_sectionTitle + ' · Preferences';
      if (section?.url) {
        await this.actions.swb_openContribution(section);
      }
      return true;
    }
  }
};

var styles = "@layer component {\n  .swb-provider-current {\n    overflow-wrap: anywhere;\n  }\n}\n";

var template = "<section\n  class=\"solid-fields\"\n  hidden\n  data-simply-field=\"swb_panels.providers\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">opening applications</legend>\n    <fieldset class=\"solid-choices\">\n      <legend class=\"solid-legend\">Open applications in</legend>\n      <label class=\"solid-choice\"><input class=\"solid-choice-input\" name=\"launchTarget\" value=\"tab\" type=\"radio\" data-simply-field=\"launchTarget\" data-simply-command=\"swb_changeSetting\" /> New tabs</label>\n      <label class=\"solid-choice\"><input class=\"solid-choice-input\" name=\"launchTarget\" value=\"window\" type=\"radio\" data-simply-field=\"launchTarget\" data-simply-command=\"swb_changeSetting\" /> New windows</label>\n    </fieldset>\n  </fieldset>\n  <fieldset class=\"solid-form-group\">\n    <legend class=\"solid-form-title\">default apps per task</legend>\n    <p class=\"solid-caption\">\n      Choose an installed app, enter a custom app URL, or reset to the built-in default.\n    </p>\n    <label class=\"solid-label\"\n      >Task\n      <span class=\"solid-select-wrap\"\n        ><select\n          class=\"solid-select solid-control swb-control swb-labeled-control\"\n          data-simply-field=\"swb_providerKind\"\n          data-simply-command=\"swb_chooseProviderKind\"\n        >\n          <option value=\"shortcutMetadataProvider\">Shortcut metadata</option>\n          <option value=\"browseProvider\">Files and folders</option>\n          <option value=\"recipientProvider\">Recipients</option>\n          <option value=\"viewProvider\">Resource views</option>\n          <option value=\"textViewProvider\">Text views</option>\n          <option value=\"textCreateProvider\">Create text</option>\n          <option value=\"noteBodyProvider\">Edit annotation body</option><option value=\"pdfViewProvider\">View PDF</option><option value=\"textEditProvider\">Edit text</option></select\n        ><span class=\"solid-chevron\" aria-hidden=\"true\"></span\n      ></span>\n    </label>\n    <p class=\"solid-caption\">\n      Current provider\n      <strong\n        class=\"swb-provider-current\"\n        data-simply-field=\"swb_providerCurrent\"\n        data-simply-transform=\"escape_html\"\n      ></strong>\n    </p>\n    <label class=\"solid-label\"\n      ><span data-simply-field=\"swb_providerLabel\"\n        data-simply-transform=\"escape_html\">Application</span>\n      <span class=\"solid-select-wrap\"\n        ><select\n          class=\"solid-select solid-control swb-control swb-labeled-control\"\n          data-simply-field=\"swb_providerSelect\"\n          data-simply-command=\"swb_chooseProvider\"\n          aria-describedby=\"swb-provider-help swb-preferences-status\"\n        ></select\n        ><span class=\"solid-chevron\" aria-hidden=\"true\"></span\n      ></span>\n    </label>\n    <div\n      hidden\n      data-simply-field=\"swb_providerCustom\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <label class=\"solid-label\"\n        >Custom provider URL\n        <input\n          type=\"url\"\n          name=\"swb_providerUrl\"\n          class=\"solid-control swb-control swb-labeled-control\"\n          data-simply-field=\"swb_providerUrl\"\n          data-simply-command=\"swb_customProvider\"\n          aria-describedby=\"swb-provider-help swb-preferences-status\"\n        />\n      </label>\n    </div>\n    <p class=\"solid-hint\" id=\"swb-provider-help\" data-simply-field=\"swb_providerHelp\"\n      data-simply-transform=\"escape_html\"></p>\n    <p\n      role=\"status\"\n      data-simply-field=\"swb_providerDiscovery\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-field=\"swb_providerRefresh\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      data-simply-command=\"swb_refreshProviders\"\n    >\n      Refresh available apps\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button\"\n      data-simply-command=\"swb_resetProvider\"\n    >\n      Use default provider\n    </button>\n  </fieldset>\n</section>\n";

const swbProviderPreferences = {
  styles: { 'swb-provider-preferences': styles },
  templates: { 'swb-provider-preferences': template },
  events: {
    swbProviderDraft: {
      target() {
        return this.container;
      },
      type: 'input',
      action: 'swb_preserveProviderDraft'
    }
  },
  commands: {
    swb_chooseProviderKind(select) {
      if (!Object.hasOwn(this.api.providerCapabilities, select.value)) {
        return;
      }
      this.data.swb_providerKind = select.value;
      this.runtime.providerKey = select.value;
      this.runtime.customProvider = false;
      this.runtime.providerModel.state.data = [];
      return this.actions.swb_loadProviders();
    },
    swb_chooseProvider(select) {
      if (select.value === 'custom') {
        this.runtime.customProvider = true;
        this.actions.swb_renderProvider();
        return;
      }
      const choice = this.runtime.providerModel.state.data.find(
        (row) => row.id === select.value
      );
      if (choice) {
        return this.actions.swb_saveProvider(choice.choice);
      }
    },
    swb_customProvider(input) {
      return this.actions.swb_saveProvider({
        application: input.value,
        url: input.value
      });
    },
    swb_resetProvider() {
      return this.actions.swb_saveProvider(null);
    },
    swb_refreshProviders() {
      return this.actions.swb_loadProviders();
    }
  },
  actions: {
    swb_providerKey() {
      return this.runtime.providerKey || 'browseProvider';
    },
    swb_providerCapability() {
      return this.api.providerCapabilities[this.actions.swb_providerKey()];
    },
    swb_initializeProviders() {
      const owner = this;
      const list = simply.model({ data: [], options: {} });
      list.addEffect(function (input) {
        return simply.effect(() =>
          jaqt.from(input.current)
            .where(owner.actions.swb_isProvider)
            .toArray()
        );
      });
      this.runtime.providerModel = list;
      this.runtime.providerEffect = simply.effect(() => {
        this.runtime.providerRows = list.view.current;
        this.actions.swb_renderProvider();
      });
    },
    swb_isProvider(row) {
      return row.supported;
    },
    swb_cleanupProviders() {
      this.runtime.providerGeneration =
        (this.runtime.providerGeneration || 0) + 1;
      simply.destroy(this.runtime.providerEffect);
      this.runtime.providerModel.destroy();
    },
    swb_providerLabel(value, key = this.actions.swb_providerKey()) {
      if (key === 'shortcutMetadataProvider') {
        const endpoint = shortcutMetadataEndpoint(value, location.origin);
        return value ? endpoint : endpoint + ' (deployment default)';
      }
      return value
        ? value.url + ' (' + value.application + ')'
        : key === 'browseProvider'
          ? 'Built-in Files'
          : key === 'recipientProvider'
            ? 'Built-in People'
            : 'Built-in Resource Viewer';
    },
    swb_renderProvider() {
      const state = this.runtime.settings;
      if (!state) {
        return;
      }
      const key = this.actions.swb_providerKey();
      const choice = state.settings()[key];
      const metadata = key === 'shortcutMetadataProvider';
      this.data.swb_providerLabel = metadata ? 'Service' : 'Application';
      this.data.swb_providerHelp = metadata
        ? 'Use a shortcut metadata endpoint. It receives the public URLs you add.'
        : 'Saved apps appear when they declare the selected operation. ' +
          'A custom app must implement the Workbench selection protocol.';
      this.data.swb_providerRefresh = { hidden: metadata ? '' : null };
      const rows = this.runtime.providerRows || [];
      const known = rows.find(
        (row) =>
          row.choice &&
          choice &&
          row.choice.application === choice.application &&
          row.choice.url === choice.url
      );
      const draft = state.drafts()[key];
      this.data.swb_providerCurrent = this.actions.swb_providerLabel(choice);
      this.data.swb_providerUrl = draft || choice?.url || '';
      const custom =
        this.runtime.customProvider ||
        Boolean(draft) ||
        Boolean(choice && !known);
      this.data.swb_providerCustom = { hidden: custom ? null : '' };
      this.data.swb_providerSelect = {
        options: [
          { value: 'builtin', text: this.actions.swb_providerLabel(null) },
          ...rows.map((row) => ({ value: row.id, text: row.label })),
          { value: 'custom', text: metadata ? 'Custom service URL' : 'Custom app URL' }
        ],
        selected: custom ? 'custom' : known?.id || 'builtin'
      };
    },
    async swb_preserveProviderDraft(event) {
      if (event.target.name !== 'swb_providerUrl') {
        return;
      }
      this.actions.swb_localWriteStarted();
      try {
        await this.runtime.settings.draft(
          this.actions.swb_providerKey(),
          event.target.value
        );
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
      finally {
        this.actions.swb_localWriteFinished();
      }
    },
    async swb_saveProvider(choice) {
      this.actions.swb_localWriteStarted();
      try {
        const state = this.runtime.settings;
        const owner = this.runtime.host.selectedWebId || '';
        if (!owner) {
          throw new Error(
            'preferences: Select a WebID before choosing a provider.'
          );
        }
        if (state.owner !== owner) {
          throw new Error('preferences: Identity changed; reopen Preferences.');
        }
        const key = this.actions.swb_providerKey();
        if (key === 'shortcutMetadataProvider' && choice
          && new URL(choice.url).hash) {
          throw new Error('preferences: Use a service endpoint without a fragment.');
        }
        await state.change(key, choice);
        this.runtime.customProvider = false;
        this.actions.swb_renderProvider();
        this.api.announcePreferences(owner);
        this.data.swb_status = 'Default app saved on this device.';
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
    async swb_loadProviders() {
      const generation = (this.runtime.providerGeneration || 0) + 1;
      this.runtime.providerGeneration = generation;
      const owner = this.runtime.host.selectedWebId || '';
      const key = this.actions.swb_providerKey();
      const capability = this.actions.swb_providerCapability();
      this.actions.swb_renderProvider();
      if (key === 'shortcutMetadataProvider') {
        this.runtime.providerModel.state.data = [];
        this.data.swb_providerDiscovery = '';
        return;
      }
      const candidates = new Map();
      this.data.swb_providerDiscovery = 'Checking saved app declarations…';
      let unavailable = 0;
      let applications = [];
      try {
        const snapshot = await this.actions.swb_callWorkspace({
          operation: 'read'
        });
        applications = snapshot.applications || [];
      }
      catch {
        this.data.swb_providerDiscovery =
          'Open Preferences from Workbench to list its saved apps. Custom URLs remain available.';
      }
      for (const app of applications) {
        let choice = null;
        try {
          if (
            (app.capabilities?.includes(capability) ||
              (app.live && capability === this.api.browseCapability)) &&
            app.url
          ) {
            choice = { application: app.url, url: app.url };
          }
          else if (app.manifest) {
            const session = this.runtime.host.session;
            const client =
              session?.client ||
              this.api.createSolidMetroClient(location.origin, {
                oidc: false,
                oldm: false
              });
            const read = () => this.api.loadDocument(client, app.manifest);
            const document = session
              ? await session.perform(read, { interactive: false })
              : await read();
            const descriptions = [...document.graph.data].filter((node) =>
              []
                .concat(node.a || [])
                .includes(this.api.prefixes.schema + 'SoftwareApplication')
            );
            if (descriptions.length === 1) {
              const node = descriptions[0];
              const capabilities = [].concat(
                this.api.valueAt(
                  node,
                  'https://vocab.muze.nl/capability#provides'
                ) || []
              );
              if (
                capabilities.some((term) => this.api.idOf(term) === capability)
              ) {
                choice = {
                  application: new URL(node.id).href,
                  url: this.api.httpUrl(
                    this.api.idOf(
                      this.api.valueAt(node, this.api.prefixes.schema + 'url')
                    )
                  )
                };
              }
            }
          }
          const candidate = choice || { application: app.url, url: app.url };
          if (candidate.url) {
            const id = candidate.application + '\n' + candidate.url;
            candidates.set(id, {
              id,
              choice: candidate,
              supported: Boolean(choice),
              label:
                (app.name || 'Saved app') +
                ' — ' +
                new URL(candidate.url).origin
            });
          }
        }
        catch {
          unavailable += 1;
        }
      }
      if (
        generation !== this.runtime.providerGeneration ||
        key !== this.actions.swb_providerKey() ||
        owner !== (this.runtime.host.selectedWebId || '')
      ) {
        return;
      }
      this.runtime.providerModel.state.data = [...candidates.values()];
      if (applications.length) {
        this.data.swb_providerDiscovery = unavailable
          ? 'Some manifests are unavailable. Custom URL entry is still available.'
          : 'Available apps checked. Undeclared apps can be entered by URL.';
      }
      else if (this.data.swb_providerDiscovery.startsWith('Checking')) {
        this.data.swb_providerDiscovery =
          'No saved apps declare this selection operation yet.';
      }
      this.actions.swb_renderProvider();
    }
  }
};

var componentSources0$1 = { "preferences": { url: new URL('../../authoring/preferences-preferences.entries-CoOXpM-x.js', import.meta.url).href } };

var componentSources1 = { "sections": { url: new URL('../../authoring/sections-sections.entries-7I6iePYA.js', import.meta.url).href } };

var componentSources0 = { "swbWorkbenchSettings": { url: new URL('../../authoring/settings-editor-swbWorkbenchSettings.entries-CK-d_I41.js', import.meta.url).href } };

var componentSources3 = { "swbWorkbenchSettings": componentSources0["swbWorkbenchSettings"] };

var componentSources4 = { "solidPeopleSettings": { url: new URL('../../authoring/settings-sections-solidPeopleSettings.entries-BHBDY_H8.js', import.meta.url).href } };

var componentSources5 = { "swbFilesSettings": { url: new URL('../../authoring/settings-sections-swbFilesSettings.entries-CZcEQd3D.js', import.meta.url).href } };

var componentSources6 = { "swbProfileSettings": { url: new URL('../../authoring/settings-sections-swbProfileSettings.entries-C_8d1BMM.js', import.meta.url).href } };

var componentSources7 = { "swbProviderPreferences": { url: new URL('../../authoring/providers-swbProviderPreferences.entries-BAy2KC8w.js', import.meta.url).href } };

var componentSources9 = { "muzeSolidPreferenceContributions": { url: new URL('../../authoring/contributions-muzeSolidPreferenceContributions.entries-DinRs09j.js', import.meta.url).href } };

var sources = { "preferences": componentSources0$1["preferences"], "sections": componentSources1["sections"], "solidListDetails": componentSources4$1["solidListDetails"], "swbWorkbenchSettings": componentSources3["swbWorkbenchSettings"], "solidPeopleSettings": componentSources4["solidPeopleSettings"], "swbFilesSettings": componentSources5["swbFilesSettings"], "swbProfileSettings": componentSources6["swbProfileSettings"], "swbProviderPreferences": componentSources7["swbProviderPreferences"], "solidToolbar": componentSources4$1["solidToolbar"], "muzeSolidPreferenceContributions": componentSources9["muzeSolidPreferenceContributions"] };

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <p\n  class=\"solid-app-context solid-context\"\n  data-simply-field=\"muzeSolidUiContext\"\n  data-simply-transform=\"escape_html\"\n></p>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    Preferences\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

const host = shell({
  acceptLaunch: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main,
  components: {
    solidListDetails: { ...solidListDetails, styles: {} },
    solidToolbar,
    preferences,
    swbProviderPreferences,
    sections,
    muzeSolidPreferenceContributions,
    swbWorkbenchSettings,
    solidPeopleSettings,
    swbFilesSettings,
    swbProfileSettings
  },
  data: {
    swb_applicationContext: { hidden: '' },
    swb_appEmpty: { hidden: '' },
    swb_appEmptyText: '',
    swb_openProfile: { hidden: '' },
    swb_backLabel: 'system',
    swb_pivot: 'system',
    swb_pivotSystemTab: { 'aria-selected': 'true' },
    swb_pivotAppsTab: { 'aria-selected': 'false' },
    swb_pivotSystemPanel: { hidden: null },
    swb_pivotAppsPanel: { hidden: '' },
    swb_appChoices: [],
    swb_searchBar: { hidden: '' },
    swb_searchButton: { 'aria-pressed': 'false' },
    swb_searchQuery: '',
    swb_searchResults: [],
    swb_searchResultsVisibility: { hidden: '' },
    swb_searchEmpty: { hidden: '' },
    swb_accentTiles: [],
    swb_accentCustomPicker: '#0050ef',
    swb_accentLabel: 'blue',
    swb_sections: [],
    swb_appSectionRows: [],
    swb_appSectionsVisibility: { hidden: '' },
    swb_syncMark: { class: 'solid-sync', hidden: '' },
    swb_syncIcon: {},
    swb_syncText: '',
    swb_retryVisibility: { hidden: '' },
    swb_sectionTitle: 'Appearance',
    swb_sectionTitleAttributes: { 'data-preserve-case': null },
    swb_panels: {},
    swb_app: 'workbench',
    swb_workspaceFields: { disabled: null },
    swb_workspace: {},
    swb_workspaces: [],
    swb_workspaceId: '',
    swb_workspaceVisibility: { hidden: '' },
    swb_openWorkbench: { hidden: '' },
    swb_retryWorkspace: { hidden: '' },
    swb_scope: '',
    swb_status: '',
    swb_conflicts: [],
    swb_newWorkspace: '',
    swb_providerCurrent: 'Built-in Files',
    swb_providerUrl: '',
    swb_providerKind: 'browseProvider',
    swb_providerSelect: { options: [], selected: 'builtin' },
    swb_providerCustom: { hidden: '' },
    swb_providerDiscovery: '',
    swb_backgroundChoice: 'none',
    swb_backgroundCustom: { hidden: '' },
    swb_backgroundUrl: '',
    swb_advanced: { hidden: '' },
    ...defaults
  },
  api: {
    viewResourceCapability,
    readFragmentRoute,
    providerCapabilities,
    loadDocument,
    createSolidMetroClient,
    prefixes,
    idOf,
    valueAt,
    httpUrl,
    browseCapability,
    selectRecipientCapability,
    PreferenceState,
    PreferenceDrafts,
    announcePreferences,
    applyPreferences,
    setDesignLanguage,
    defaults,
    accentPalette,
    editPreferencesCapability,
    backgrounds
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
host.onOpenPreferences = () => ui.actions.swb_selectSection('appearance');
await ui.actions.swb_initializePreferences();
globalThis.swbPreferencesApp = ui;
//# sourceMappingURL=index.js.map
