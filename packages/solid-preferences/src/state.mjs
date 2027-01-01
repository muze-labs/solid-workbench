import { local } from '@muze-labs/solid-workspace';
import { graphDigest } from '@muze-labs/solid-app-data/graph-digest.mjs';
import { loadDocument, saveDocument } from '@muze-labs/solid-app-data';
import {
  StateGraph,
  apps,
  named,
  literal,
  sameTerm
} from '@muze-labs/solid-app-data/state-rdf.mjs';
import { defaults, readPreferences, validatePreferences } from './index.mjs';
import {
  providerCapabilities,
  providerChoice,
  setProviderChoice,
  sameProvider,
  writeProvider
} from './providers.mjs';

const root = 'urn:muze:preferences:';
const resources = [
  'workspaceResource',
  'contactsResource',
  'launcherResource',
  'filesRoot'
];
const subject = (scope) => named(root + scope);
function term(key, value) {
  return resources.includes(key) && value ? named(value) : literal(value);
}
function value(graph, scope, key) {
  const values = graph.values(subject(scope), apps + key);
  if (values.length > 1) {
    throw new Error('preferences-state: Multiple cached values for ' + key);
  }
  const entry = values[0];
  if (Object.hasOwn(providerCapabilities, key) && scope !== 'draft' &&
      scope !== 'reviewed' && entry) {
    return entry.termType === 'NamedNode' ? providerChoice(graph, entry) : null;
  }
  return entry?.termType === 'NamedNode' ? entry.id : entry?.value;
}
function put(graph, scope, key, text) {
  if (scope === 'reviewed') {
    graph.set(subject(scope), apps + key,
      text === undefined ? undefined : literal(text));
    return;
  }
  if (Object.hasOwn(providerCapabilities, key) && scope !== 'draft') {
    const suffix = key === 'browseProvider' ? 'provider' : key;
    const node = named(root + scope + ':' + suffix);
    setProviderChoice(graph, node, text);
    graph.set(
      subject(scope),
      apps + key,
      text === undefined ? undefined : text === null ? literal('') : node
    );
    return;
  }
  graph.set(
    subject(scope),
    apps + key,
    text === undefined ? undefined : term(key, text)
  );
}
function equal(key, left, right) {
  return Object.hasOwn(providerCapabilities, key)
    ? sameProvider(left, right) : left === right;
}
function lock(name, operation) {
  if (globalThis.navigator?.locks) {
    return navigator.locks.request(name, operation);
  }
  return operation();
}

// These choices are reversible. Never treat a link, provider binding,
// unsupported literal or deletion as an ordinary presentation change.
const reversible = [
  'designLanguage', 'theme', 'accent', 'density', 'textScale', 'language',
  'launchTarget'
];
const confirmed = subject('confirmed');
const presence = apps + 'presentPreference';
const protectedDigest = apps + 'protectedDigest';
async function comparison(graph, url, missing) {
  const rest = graph.clone();
  const node = named(url + '#solid-apps');
  const present = [];
  for (const key of reversible) {
    const field = rest.one(node, apps + key, 'string');
    if (field) {
      validatePreferences({ ...defaults, [key]: field.value });
      present.push(key);
      rest.set(node, apps + key, undefined);
    }
  }
  return {
    present,
    empty: !rest.quads.length,
    digest: missing ? 'missing' : await graphDigest(rest)
  };
}
function rememberComparison(graph, comparison) {
  graph.set(confirmed, protectedDigest, literal(comparison.digest));
  graph.set(confirmed, presence, undefined);
  for (const key of comparison.present) {
    graph.add(confirmed, presence, named(apps + key));
  }
}
function protectedChange(graph, next, rejected) {
  if (rejected && (rejected.digest !== next.digest ||
      rejected.present.some((key) => !next.present.includes(key)))) {
    return true;
  }
  const previous = graph.one(confirmed, protectedDigest, 'string')?.value;
  if (!previous) {
    return false;
  }
  const removed = graph.values(confirmed, presence).some(
    (field) => !next.present.some((key) => apps + key === field.id)
  );
  return removed || (previous !== next.digest &&
    !(previous === 'missing' && next.empty));
}
function declined() {
  const error = new Error(
    'preferences-state: Your Pod declined the update. ' +
      'Your choices are saved here. Retry sync in Preferences.'
  );
  error.status = 412;
  return error;
}

// Cache native fields and baselines; remote graphs retain unknown RDF.
export class PreferenceState {
  constructor({ owner, url = '', source, onChange = () => {} }) {
    this.owner = owner || '';
    this.url = url;
    this.key = this.owner + '\n' + url;
    this.source =
      source ||
      local.indexedDB('solid-apps-preferences-native', {
        key: this.key
      });
    this.onChange = onChange;
    this.graph = new StateGraph('', root);
  }
  async open() {
    this.graph = new StateGraph(await this.source.load(), root);
    return this.settings();
  }
  settings() {
    return Object.fromEntries(
      Object.entries(defaults).map(([key, fallback]) => {
        const pending = value(this.graph, 'pending', key);
        const confirmed = value(this.graph, 'confirmed', key);
        const effective = pending === undefined ? confirmed : pending;
        return [key, effective === undefined ? fallback : effective];
      })
    );
  }
  drafts() {
    return Object.fromEntries(
      Object.keys(defaults)
        .filter((key) => value(this.graph, 'draft', key) !== undefined)
        .map((key) => [key, value(this.graph, 'draft', key)])
    );
  }
  confirmed(key) {
    return value(this.graph, 'confirmed', key) ?? defaults[key];
  }
  pending() {
    return Object.keys(defaults).filter(
      (key) => value(this.graph, 'pending', key) !== undefined
    );
  }
  async update(operation) {
    return lock('preferences-data:' + this.key, async () => {
      await this.open();
      const previous = this.graph.clone();
      try {
        await operation();
        await this.source.save(this.graph.write());
      }
      catch (error) {
        this.graph = previous;
        throw error;
      }
      this.onChange(this.settings());
      return this.settings();
    });
  }
  async draft(key, text) {
    if (!Object.hasOwn(defaults, key)) {
      throw new Error('preferences-state: Unknown setting.');
    }
    return this.update(() => {
      this.graph.set(subject('draft'), apps + key, literal(text));
    });
  }
  async change(key, text) {
    if (!Object.hasOwn(defaults, key)) {
      throw new Error('preferences-state: Unknown setting.');
    }
    return this.update(() => {
      validatePreferences({ ...this.settings(), [key]: text });
      if (value(this.graph, 'pending', key) === undefined) {
        const baseline = value(this.graph, 'confirmed', key);
        // No confirmed baseline means this field was not available offline.
        put(this.graph, 'baseline', key, baseline);
      }
      put(this.graph, 'reviewed', key, undefined);
      put(this.graph, 'pending', key, text);
      const draft = value(this.graph, 'draft', key);
      if (draft === text || (Object.hasOwn(providerCapabilities, key) &&
          (text === null || draft === text.url))) {
        this.graph.set(subject('draft'), apps + key, undefined);
      }
    });
  }
  async refresh(session) {
    this.assertOwner(session);
    const document = await loadDocument(session.client, this.url, {
      allowMissing: true
    });
    const settings = readPreferences(document);
    const baseline = await comparison(
      new StateGraph(document.source || '', this.url), this.url, document.missing
    );
    await this.update(() => {
      if (!this.pending().length) {
        rememberComparison(this.graph, baseline);
      }
      for (const [key, text] of Object.entries(settings)) {
        put(this.graph, 'confirmed', key, text);
      }
    });
    return document;
  }
  assertOwner(session) {
    if (
      !session ||
      session.webId !== this.owner ||
      session.preferencesUrl !== this.url
    ) {
      throw new Error('preferences-state: Connect as this preferences owner.');
    }
  }
  async synchronize(session) {
    this.assertOwner(session);
    return lock('preferences-sync:' + this.key, async () => {
      await this.open();
      this.review = null;
      if (!this.pending().length) {
        await this.refresh(session);
        return;
      }
      await this.savePending(session);
    });
  }
  async savePending(session, rejected) {
    const remote = await loadDocument(session.client, this.url, {
      allowMissing: !rejected || rejected.missing,
      cache: 'reload'
    });
    const current = readPreferences(remote);
    const remoteGraph = new StateGraph(remote.source || '', this.url);
    const next = await comparison(remoteGraph, this.url, remote.missing);
    const version = await graphDigest(remoteGraph);
    // A fallback is not evidence of an acknowledged native write.
    const reachedPod = (key, desired) => {
      if (Object.hasOwn(providerCapabilities, key)) {
        return sameProvider(current[key], desired);
      }
      const terms = remoteGraph.values(
        named(this.url + '#solid-apps'),
        apps + key
      );
      if (resources.includes(key) && !desired) {
        return terms.length === 0;
      }
      return terms.length === 1 && sameTerm(terms[0], term(key, desired));
    };
    const patch = {};
    const conflicts = [];
    let needsWrite = false;
    await this.update(() => {
      const unsafe = protectedChange(this.graph, next, rejected?.comparison);
      const known = this.graph.values(confirmed, protectedDigest).length > 0;
      for (const key of this.pending()) {
        const desired = value(this.graph, 'pending', key);
        patch[key] = desired;
        if (reachedPod(key, desired)) {
          continue;
        }
        needsWrite = true;
        const baseline = value(this.graph, 'baseline', key);
        const unchanged = baseline === undefined
          ? remote.missing || equal(key, current[key], defaults[key])
          : equal(key, current[key], baseline);
        const reviewed = value(this.graph, 'reviewed', key) === version;
        const preferLocal = known && reversible.includes(key);
        if (!reviewed && (unsafe || (!unchanged && !preferLocal))) {
          conflicts.push(key);
        }
      }
      for (const [key, text] of Object.entries(current)) {
        put(this.graph, 'confirmed', key, text);
      }
    });
    if (conflicts.length) {
      const error = new Error(
        'preferences-state: Your Pod data changed. ' +
          'Review your choices in Preferences.'
      );
      error.code = 'document_conflict';
      error.preferenceConflicts = conflicts;
      this.review = new Map(conflicts.map((key) => [
        key, { local: patch[key], remote: current[key], version }
      ]));
      throw error;
    }
    const graph = remoteGraph.clone();
    if (needsWrite) {
      if (rejected && rejected.etag === remote.etag &&
          rejected.missing === remote.missing) {
        throw declined();
      }
      for (const [key, text] of Object.entries(patch)) {
        if (reachedPod(key, text)) {
          continue;
        }
        if (Object.hasOwn(providerCapabilities, key)) {
          writeProvider(graph, this.url, text, providerCapabilities[key]);
          continue;
        }
        graph.set(
          named(this.url + '#solid-apps'),
          apps + key,
          resources.includes(key) && !text ? undefined : term(key, text)
        );
      }
      try {
        await saveDocument(session.client, { ...remote, graph });
      }
      catch (error) {
        if (error.status !== 412) {
          throw error;
        }
        // Reconcile once, taking a fresh baseline even for legacy caches.
        if (rejected) {
          throw declined();
        }
        return this.savePending(session, { ...remote, comparison: next });
      }
    }
    const saved = needsWrite ? await comparison(graph, this.url, false) : next;
    await this.update(() => {
      rememberComparison(this.graph, saved);
      for (const [key, text] of Object.entries(patch)) {
        put(this.graph, 'reviewed', key, undefined);
        put(this.graph, 'confirmed', key, text);
        if (equal(key, value(this.graph, 'pending', key), text)) {
          put(this.graph, 'pending', key, undefined);
          put(this.graph, 'baseline', key, undefined);
        }
        else {
          put(this.graph, 'baseline', key, text);
        }
      }
    });
  }
  async resolve(key, keepLocal) {
    const shown = this.review?.get(key);
    return this.update(() => {
      if (
        !shown ||
        !equal(key, shown.local, value(this.graph, 'pending', key)) ||
        !equal(key, shown.remote, value(this.graph, 'confirmed', key))
      ) {
        throw new Error(
          'preferences-state: These choices changed. Review them again.'
        );
      }
      if (keepLocal) {
        put(this.graph, 'reviewed', key, shown.version);
        put(this.graph, 'baseline', key, this.confirmed(key));
      }
      else {
        for (const scope of ['pending', 'baseline', 'draft', 'reviewed']) {
          put(this.graph, scope, key, undefined);
        }
      }
    });
  }
}
