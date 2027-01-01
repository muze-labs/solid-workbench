import styles from './sections.css' with { type: 'text' };
import template from '../sections.html?template' with { type: 'text' };
import { settingsSections as workbench } from '../../../launcher/src/settings-sections.mjs';
import { settingsSections as people } from '../../../people/src/settings-sections.mjs';
import { settingsSections as files } from '../../../files/src/settings-sections.mjs';
import { settingsSections as profile } from '../../../profile/src/settings-sections.mjs';

const common = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'accessibility', label: 'Accessibility' },
  workbench.find(({ id }) => id === 'workspaces'),
  { id: 'language', label: 'Language & region' },
  { id: 'providers', label: 'Opening & default apps' },
  workbench.find(({ id }) => id === 'storage'),
  { id: 'advanced', label: 'About & diagnostics' }
];
const contributions = {
  workbench: workbench.filter(({ id }) => id === 'background'),
  people,
  files,
  profile,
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

export const sections = {
  styles: { 'muze-solid-preferences-sections': styles },
  templates: { 'swb-preferences-sections': template },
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
