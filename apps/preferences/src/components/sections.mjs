import styles from './sections.css' with { type: 'text' };
import template from '../sections.html?template' with { type: 'text' };
import { settingsSections as workbench } from '../../../launcher/src/settings-sections.mjs';
import { settingsSections as people } from '../../../people/src/settings-sections.mjs';
import { settingsSections as files } from '../../../files/src/settings-sections.mjs';
import { settingsSections as profile } from '../../../profile/src/settings-sections.mjs';

const common = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'language', label: 'Language' },
  { id: 'opening', label: 'Opening applications' },
  { id: 'providers', label: 'Default apps' }
];
const contributions = {
  workbench,
  people,
  files,
  profile,
  presenter: [],
  notebook: [],
  viewer: []
};
const sectionIcons = {
  appearance: 'droplet',
  language: 'globe',
  opening: 'external-link',
  providers: 'grid',
  workspaces: 'layers',
  background: 'image',
  'workbench-storage': 'hard-drive',
  'contacts-storage': 'users',
  'files-storage': 'folder',
  'profile-storage': 'user'
};
const appCatalog = [
  { id: 'workbench', label: 'Solid Workbench', note: 'Home & workspaces', icon: 'home' },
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
    async swb_selectAppRow(_button, appId) {
      this.data.swb_app = appId;
      await this.actions.swb_loadWorkspace();
      this.actions.swb_setPivot('system');
      await this.actions.swb_selectSection('appearance');
    },
    swb_togglePrefsSearch() {
      const open = this.data.swb_searchBar.hidden !== null;
      this.actions.swb_setPrefsSearch(open);
    },
    swb_filterSections(input) {
      this.data.swb_searchQuery = input.value;
      this.actions.swb_applySectionFilter();
    },
    async swb_chooseSection(_button, id, event) {
      await this.actions.swb_selectSection(id);
      // Keyboard activation stays in the section list; Tab enters its controls.
      if (event?.detail === 0) {
        return;
      }
      const details = this.container.querySelector('.ds-panels-details');
      details.scrollIntoView({ block: 'nearest' });
      details.querySelector('h2').focus({ preventScroll: true });
    },
    async swb_chooseApp(select) {
      this.data.swb_app = select.value;
      await this.actions.swb_loadWorkspace();
      this.actions.swb_selectSection('appearance');
    }
  },
  actions: {
    swb_setPivot(tab) {
      const target = tab === 'applications' ? 'applications' : 'system';
      this.data.swb_pivot = target;
      this.data.swb_pivotSystemTab = {
        'aria-selected': String(target === 'system')
      };
      this.data.swb_pivotAppsTab = {
        'aria-selected': String(target === 'applications'),
        hidden: this.data.swb_applicationChoice?.hidden ?? null
      };
      this.data.swb_pivotSystemPanel = {
        hidden: target === 'system' ? null : ''
      };
      this.data.swb_pivotAppsPanel = {
        hidden: target === 'applications' ? null : ''
      };
      this.actions.swb_renderAppChoices();
    },
    swb_renderAppChoices() {
      this.data.swb_appChoices = this.api.appCatalog.map((app) => ({
        id: app.id,
        label: app.label,
        note: app.note,
        icon: { href: '../assets/feather-icons.svg#' + app.icon },
        attributes: {
          'aria-current': this.data.swb_app === app.id ? 'true' : null
        }
      }));
    },
    swb_setPrefsSearch(open) {
      this.data.swb_searchBar = { hidden: open ? null : '' };
      this.data.swb_searchButton = { 'aria-pressed': String(open) };
      if (open) {
        this.actions.swb_setPivot('system');
        requestAnimationFrame(() =>
          this.container
            .querySelector('.swb-prefs-search-bar input')
            ?.focus()
        );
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
      let visible = 0;
      for (const entry of this.data.swb_sections) {
        const haystack = (
          entry.label +
          ' ' +
          (entry.summary || '')
        ).toLowerCase();
        const matches = !query || haystack.includes(query);
        entry.rowAttributes = { hidden: matches ? null : '' };
        if (matches) {
          visible += 1;
        }
      }
      this.data.swb_searchEmpty = {
        hidden: query && visible === 0 ? null : ''
      };
    },
    swb_sectionSummary(id) {
      if (id === 'appearance') {
        const mode = themeNames[this.data.theme] || 'browser default';
        const accent = this.data.accent || 'blue';
        return mode + ' · ' + accent;
      }
      if (id === 'language') {
        return this.data.language || 'en';
      }
      if (id === 'opening') {
        return this.data.launchTarget === 'window'
          ? 'new windows'
          : 'new tabs';
      }
      if (id === 'providers') {
        return 'task providers';
      }
      return '';
    },
    swb_refreshSectionSummaries() {
      for (const entry of this.data.swb_sections) {
        entry.summary = this.actions.swb_sectionSummary(entry.id);
      }
      this.actions.swb_applySectionFilter();
    },
    swb_focusSelectedSection() {
      this.container
        .querySelector('[data-solid-sections] [aria-current="page"]')
        ?.focus();
    },
    swb_focusSection(event) {
      const button = event.target.closest('[data-solid-sections] button');
      if (!button || !this.container.contains(button)) {
        return;
      }
      const id = button.dataset.solidSection;
      for (const entry of this.data.swb_sections) {
        entry.attributes.tabindex = entry.id === id ? '0' : '-1';
      }
    },
    async swb_selectSection(id) {
      if (!(await this.actions.swb_closeContribution())) {
        return;
      }
      this.runtime.section = id;
      if (id === 'providers') {
        this.actions.swb_loadProviders();
      }
      const entries = [
        ...this.api.common,
        ...(this.runtime.contributions ||
          this.api.contributions[this.data.swb_app] ||
          [])
      ];
      const current = this.data.swb_sections;
      const sameSections =
        current.length === entries.length &&
        entries.every((entry, index) => entry.id === current[index].id);
      if (!sameSections) {
        this.data.swb_sections = entries.map((entry) => ({
          ...entry,
          icon: {
            href:
              '../assets/feather-icons.svg#' +
              (this.api.sectionIcons[entry.id] || 'sliders')
          },
          summary: this.actions.swb_sectionSummary(entry.id),
          rowAttributes: { hidden: null },
          attributes: {}
        }));
      }
      // Preserve row objects so an activated keyboard button keeps its focus.
      for (const entry of this.data.swb_sections) {
        entry.summary = this.actions.swb_sectionSummary(entry.id);
        entry.attributes['aria-current'] = entry.id === id ? 'page' : null;
        entry.attributes['aria-label'] = entry.label;
        entry.attributes.class =
          'solid-row solid-list-row solid-list-state swb-section-choice';
        entry.attributes.tabindex = entry.id === id ? '0' : '-1';
        entry.attributes['data-solid-section'] = entry.id;
      }
      this.actions.swb_renderAppChoices();
      this.actions.swb_applySectionFilter();
      this.data.swb_workspaceVisibility = {
        hidden:
          this.data.swb_app === 'workbench' &&
          this.runtime.directory &&
          !this.api.common.some((entry) => entry.id === id)
            ? null
            : ''
      };
      this.data.swb_scope = this.api.common.some((entry) => entry.id === id)
        ? 'These settings apply across all apps and workspaces.'
        : this.runtime.callerWorkspace || this.data.swb_app === 'workbench'
          ? 'These settings belong to the selected workspace.'
          : 'These are the defaults for this application.';
      const panels = {};
      for (const sections of [
        this.api.common,
        ...Object.values(this.api.contributions)
      ]) {
        for (const section of sections) {
          panels[section.id] = { hidden: section.id === id ? null : '' };
        }
      }
      const contribution = this.runtime.contributions?.find(
        (entry) => entry.id === id
      );
      if (contribution) {
        for (const panel of Object.values(panels)) {
          panel.hidden = '';
        }
      }
      this.data.swb_panels = panels;
      this.data.swb_sectionTitle =
        entries.find((entry) => entry.id === id)?.label || 'Appearance';
      document.title = this.data.swb_sectionTitle + ' · Preferences';
      if (contribution) {
        await this.actions.swb_openContribution(contribution);
      }
    }
  }
};
