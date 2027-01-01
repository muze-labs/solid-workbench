import '@muze-labs/solid-app-data/oldm.mjs';
import { designLanguages } from './design/languages.mjs';
import { setDesignLanguage } from './design/design.mjs';
import { workspaceSettingKeys } from '@muze-labs/solid-app-data/workspace-settings.mjs';
import {
  idOf, prefixes, valueAt, loadDocument, saveDocument, httpUrl
} from '@muze-labs/solid-app-data';
import {
  StateGraph,
  named,
  literal
} from '@muze-labs/solid-app-data/state-rdf.mjs';
import {
  readProvider,
  writeProvider,
  validateProvider,
  providerCapabilities
} from './providers.mjs';
export const accentPalette = Object.freeze([
  ['blue', '#0050ef'],
  ['lime', '#a4c400'],
  ['green', '#60a917'],
  ['emerald', '#008a00'],
  ['teal', '#00aba9'],
  ['cyan', '#1ba1e2'],
  ['cobalt', '#0050ef'],
  ['indigo', '#6a00ff'],
  ['violet', '#aa00ff'],
  ['pink', '#f472d0'],
  ['magenta', '#d80073'],
  ['crimson', '#a20025'],
  ['red', '#e51400'],
  ['orange', '#fa6800'],
  ['amber', '#f0a30a'],
  ['yellow', '#e3c800'],
  ['brown', '#825a2c'],
  ['olive', '#6d8764'],
  ['steel', '#647687'],
  ['mauve', '#76608a'],
  ['taupe', '#87794e']
]);
const accentNames = new Set(accentPalette.map(([name]) => name));
const hexColour = /^#[0-9a-f]{6}$/i;

export const defaults = Object.freeze({
  designLanguage: 'metro',
  theme: 'system',
  accent: 'blue',
  noteBodyProvider: null,
  pdfViewProvider: null,
  browseProvider: null,
  shortcutMetadataProvider: null,
  recipientProvider: null,
  viewProvider: null,
  textViewProvider: null,
  textCreateProvider: null,
  textEditProvider: null,
  textScale: '100',
  density: 'comfortable',
  language: 'en',
  launchTarget: 'tab',
  workspaceResource: '',
  contactsResource: '',
  launcherResource: '',
  filesRoot: ''
});
const namespace = prefixes.apps;
function readWorkspaceResource(subject) {
  let value = valueAt(subject, namespace + 'workspaceResource');
  if (value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    if (value.length !== 1) {
      throw new Error(
        'solid-preferences: Workspace resource has multiple values.'
      );
    }
    value = value[0];
  }
  if (!value?.id || String(value.id).startsWith('_:')) {
    throw new Error(
      'solid-preferences: Workspace resource must be a named URL.'
    );
  }
  return httpUrl(value.id);
}
function readLaunchTarget(subject) {
  let value = valueAt(subject, namespace + 'launchTarget');
  if (value === undefined) {
    return defaults.launchTarget;
  }
  if (Array.isArray(value)) {
    if (value.length !== 1) {
      throw new Error(
        'solid-preferences: App launch target has multiple values.'
      );
    }
    value = value[0];
  }
  if (
    !(typeof value === 'string' || value instanceof String) ||
    value.language ||
    (value.type &&
      String(value.type) !== 'http://www.w3.org/2001/XMLSchema#string') ||
    !['tab', 'window'].includes(String(value))
  ) {
    throw new Error('solid-preferences: Unsupported app launch target.');
  }
  return String(value);
}
export function readPreferences(document) {
  const subject = document.graph.get(document.url + '#solid-apps');
  return Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => {
      let value;
      if (Object.hasOwn(providerCapabilities, key)) {
        value = readProvider(
          new StateGraph(
            document.source ?? document.graph.originalSource ?? '',
            document.url
          ),
          document.url,
          providerCapabilities[key]
        );
      }
      else if (key === 'workspaceResource') {
        value = readWorkspaceResource(subject);
      }
      else if (key === 'launchTarget') {
        value = readLaunchTarget(subject);
      }
      else {
        value = idOf(valueAt(subject, namespace + key) ?? fallback);
      }
      return [key, value];
    })
  );
}
export function validatePreferences(settings) {
  for (const key of Object.keys(providerCapabilities)) {
    validateProvider(settings[key] ?? null);
  }
  if (!['tab', 'window'].includes(settings.launchTarget)) {
    throw new Error('solid-preferences: Choose new tabs or new windows.');
  }
  if (!Object.hasOwn(designLanguages, settings.designLanguage ?? 'metro')) {
    throw new Error('solid-preferences: Choose a supported interface style.');
  }
  if (!['system', 'light', 'dark'].includes(settings.theme)) {
    throw new Error('solid-preferences: Choose a supported theme.');
  }
  const accent = settings.accent ?? defaults.accent;
  if (!accentNames.has(accent) && !hexColour.test(String(accent))) {
    throw new Error('solid-preferences: Choose a supported accent colour.');
  }
  if (!['90', '100', '110', '120'].includes(settings.textScale)) {
    throw new Error('solid-preferences: Choose a supported text size.');
  }
  if (!['comfortable', 'compact'].includes(settings.density)) {
    throw new Error('solid-preferences: Choose a supported density.');
  }
  if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(settings.language)) {
    throw new Error('solid-preferences: Use a language tag such as en or nl.');
  }
  for (const key of [
    'contactsResource',
    'launcherResource',
    'workspaceResource',
    'filesRoot'
  ]) {
    if (!settings[key]) {
      continue;
    }
    const url = new URL(httpUrl(settings[key]));
    if (url.hash) {
      throw new Error(
        'solid-preferences: Storage locations cannot contain a fragment.'
      );
    }
    if (key === 'filesRoot' && !url.pathname.endsWith('/')) {
      throw new Error('solid-preferences: The files root must end with /.');
    }
  }
  return settings;
}
export async function loadPreferences(session, workspace) {
  if (!session.preferencesUrl) {
    throw new Error(
      'solid-preferences: Your profile does not link to a preferences file (pim:preferencesFile).'
    );
  }
  const document = await loadDocument(session.client, session.preferencesUrl, {
    allowMissing: true
  });
  return {
    document,
    settings: {
      ...readPreferences(document),
      ...workspace?.settings
    }
  };
}
export async function savePreferences(session, document, settings, workspace) {
  validatePreferences({ ...defaults, ...settings });
  if (workspace) {
    const choices = Object.fromEntries(
      Object.entries(settings).filter(([key]) =>
        Object.hasOwn(workspace.settings, key)
      )
    );
    if (Object.keys(choices).length) {
      await workspace.save(choices);
    }
  }
  const keys = Object.keys(defaults).filter(
    (key) =>
      Object.hasOwn(settings, key) &&
      !(workspace && workspaceSettingKeys.includes(key))
  );
  const subject = document.graph.get(document.url + '#solid-apps');
  readLaunchTarget(subject);
  readWorkspaceResource(subject);
  const source =
    document.source ??
    document.graph.originalSource ??
    (await document.graph.write());
  const graph = new StateGraph(source, document.url);
  const subjectId = named(document.url + '#solid-apps');
  const resourceKeys = [
    'contactsResource',
    'launcherResource',
    'workspaceResource',
    'filesRoot'
  ];
  for (const key of keys) {
    if (Object.hasOwn(providerCapabilities, key)) {
      writeProvider(
        graph,
        document.url,
        settings[key],
        providerCapabilities[key]
      );
      continue;
    }
    let value;
    if (settings[key]) {
      value = resourceKeys.includes(key)
        ? named(settings[key])
        : literal(String(settings[key]));
    }
    graph.set(subjectId, namespace + key, value);
  }
  const saved = await saveDocument(session.client, { ...document, graph });
  const result = {
    ...saved,
    graph: oldm
      .context({ prefixes })
      .parse(saved.source, saved.url, 'text/turtle')
  };
  return {
    document: result,
    settings: {
      ...readPreferences(result),
      ...workspace?.settings
    }
  };
}
export function applyPreferences(settings, root = document.documentElement) {
  const doc = root.ownerDocument;
  let designReady;
  if (doc?.querySelector?.('link[data-solid-sheet]')) {
    // The initial Metro links are already active. Later switches keep the
    // old sheets enabled until the entire requested design is available.
    const language = settings.designLanguage || defaults.designLanguage;
    const initial = !root.dataset.solidDesign;
    root.dataset.solidDesign ??= 'metro';
    if (!initial || language !== 'metro') {
      designReady = Promise.resolve(setDesignLanguage(language, doc))
        .catch((error) => {
          console.warn('solid-preferences: Interface style unavailable.', error);
        });
    }
  }
  root.lang = settings.language;
  root.style.fontSize = settings.textScale + '%';
  root.dataset.density = settings.density;
  root.classList.toggle('solid-density-compact', settings.density === 'compact');
  for (const name of [...root.classList]) {
    if (name.startsWith('solid-accent-')) {
      root.classList.remove(name);
    }
  }
  root.style.removeProperty('--solid-custom-accent');
  const accent = settings.accent || defaults.accent;
  if (hexColour.test(String(accent))) {
    root.classList.add('solid-accent-custom');
    root.style.setProperty('--solid-custom-accent', String(accent).toLowerCase());
  }
  else if (accentNames.has(accent)) {
    root.classList.add('solid-accent-' + accent);
  }
  const body = root.ownerDocument.body;
  body.classList.remove('ds-darkmode-auto', 'ds-lightmode', 'ds-darkmode');
  body.classList.add(
    settings.theme === 'system'
      ? 'ds-darkmode-auto'
      : settings.theme === 'dark'
        ? 'ds-darkmode'
        : 'ds-lightmode'
  );
  return designReady;
}
