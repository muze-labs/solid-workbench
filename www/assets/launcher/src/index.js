import { E as shortcutMetadataEndpoint, A as solidToast, y as componentSources4$1, t as shell, F as recoverCollection, G as openCollection, H as providerCapabilities, z as readableErrorMessage, u as solidDropdown, v as solidToolbar, s as solidListDetails, w as solidDialog } from '../../shared/ui.js';
import { E as createSolidMetroClient, K as documentUrl, h as httpUrl, p as prefixes, v as valueAt, i as idOf, al as readLaunchContext, f as launchUrl, c as loadDocument, l as local, S as StateGraph, n as named, b as literal, a as apps, R as xsd, I as rdf, a3 as rdfError, G as sameGraph, am as validateAppState, an as ownedQuads, a4 as stateScope, ao as workspaceSettingKeys, F as requireOk, g as graphDigest, U as strongETag, j as prepareDefinition, ae as readFragmentRoute, e as parseLaunchUrl, $ as selectionUrl, a0 as selectRecipientCapability, a1 as browseCapability, x as editPreferencesCapability, y as editProfileCapability, W as WorkspaceBroker, ai as viewResourceCapability, z as exposeDefinition } from '../../shared/data.js';
import { b as backgrounds } from '../../shared/backgrounds.js';

function droppedWebUrl(transfer) {
  const uri = transfer.getData('text/uri-list')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith('#'));
  try {
    return httpUrl(uri || transfer.getData('text/plain').trim());
  }
  catch {
    return '';
  }
}

function isWorkbenchLink(url, from) {
  const target = new URL(url);
  const root = new URL('../', from);
  return target.origin === root.origin &&
    /^(workbench|contacts|files|profile|presenter|notebook|documents|viewer|preferences|account)\/$/
      .test(target.pathname.slice(root.pathname.length)) &&
    target.pathname.startsWith(root.pathname);
}

async function discoverShortcutMetadata(url, preference, origin) {
  const endpoint = new URL(shortcutMetadataEndpoint(preference, origin));
  if (endpoint.hash) {
    throw new Error('shortcut-metadata: Use an endpoint URL without a fragment.');
  }
  const client = createSolidMetroClient(endpoint.origin, {
    oidc: false,
    oldm: false
  });
  const response = await client.post(endpoint.href, {
    body: JSON.stringify({ url: documentUrl(url) }),
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    throw new Error('shortcut-metadata: Discovery was unavailable.');
  }
  const metadata = await response.json();
  const title = typeof metadata?.title === 'string'
    ? metadata.title.trim().slice(0, 180)
    : '';
  let icon = '';
  if (typeof metadata?.iconUrl === 'string') {
    try {
      const candidate = new URL(httpUrl(metadata.iconUrl, endpoint));
      if (candidate.origin === endpoint.origin) {
        icon = candidate.href;
      }
    }
    catch {}
  }
  return { title, icon };
}

var shortcutMetadata = /*#__PURE__*/Object.freeze({
  __proto__: null,
  discoverShortcutMetadata: discoverShortcutMetadata,
  droppedWebUrl: droppedWebUrl,
  isWorkbenchLink: isWorkbenchLink
});

var shortcutMetadataSource = new URL('../../authoring/shortcut-metadata.module-source-DK7zxmNK.js', import.meta.url).href;

const locationPredicate = prefixes.apps + 'launchParameterLocation';
const overridePredicate = locationPredicate + 'Override';
const webShortcutPredicate = prefixes.apps + 'webShortcut';
const anonymousPredicate = prefixes.apps + 'anonymousLaunch';
const booleanType = 'http://www.w3.org/2001/XMLSchema#boolean';

function readAnonymous(subject) {
  let value = valueAt(subject, anonymousPredicate);
  if (value === undefined) {
    return false;
  }
  if (Array.isArray(value)) {
    if (value.length !== 1) {
      throw new Error(
        'launcher/shortcuts: Anonymous launch has multiple values.'
      );
    }
    value = value[0];
  }
  if (typeof value === 'boolean' || value instanceof Boolean) {
    return value.valueOf();
  }
  if (
    value instanceof String &&
    String(value.type) === booleanType &&
    !value.language &&
    ['true', 'false', '1', '0'].includes(String(value))
  ) {
    return ['true', '1'].includes(String(value));
  }
  throw new Error('launcher/shortcuts: Anonymous launch must be a boolean.');
}

function readMode(subject, predicate) {
  let value = valueAt(subject, predicate);
  if (value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    if (value.length !== 1) {
      throw new Error('launcher/shortcuts: Launch mode has multiple values.');
    }
    value = value[0];
  }
  if (
    !(typeof value === 'string' || value instanceof String) ||
    value.language ||
    (value.type &&
      String(value.type) !== 'http://www.w3.org/2001/XMLSchema#string')
  ) {
    throw new Error('launcher/shortcuts: Launch mode must be a plain literal.');
  }
  const mode = String(value);
  if (!['fragment', 'query'].includes(mode)) {
    throw new Error('launcher/shortcuts: Unsupported launch mode.');
  }
  return mode;
}

function shortcutLaunch(subject, webId) {
  const override = readMode(subject, overridePredicate);
  const anonymous = readAnonymous(subject);
  const location =
    override || readMode(subject, locationPredicate) || 'fragment';
  const url = httpUrl(idOf(valueAt(subject, prefixes.schema + 'url')));
  const web = String(valueAt(subject, webShortcutPredicate)) === 'true';
  if (web && !override) {
    return { href: url, override, location: '', anonymous, web };
  }
  const fragment = readLaunchContext(url);
  const query = readLaunchContext(url, { parameterLocation: 'query' });
  if (
    fragment.resource &&
    query.resource &&
    fragment.resource !== query.resource
  ) {
    throw new Error(
      'launcher/shortcuts: The URL names two different resources.'
    );
  }
  const resource = fragment.resource || query.resource;
  let href = url;
  if (anonymous || webId) {
    let launchWebId = webId;
    if (anonymous) {
      launchWebId = '';
    }
    href = launchUrl(url, {
      webId: launchWebId,
      resource,
      parameterLocation: location
    });
  }
  else if (resource || fragment.webId || query.webId) {
    href = null;
  }
  return { href, override, location, anonymous };
}

function applyAnonymousLaunch(subject, anonymous) {
  if (!subject?.graph || typeof anonymous !== 'boolean') {
    throw new Error('launcher/shortcuts: Choose a boolean anonymous setting.');
  }
  readAnonymous(subject);
  if (anonymous) {
    subject.graph.set(
      subject.id,
      anonymousPredicate,
      oldm.literal('true', { type: booleanType })
    );
  }
  else {
    subject.graph.delete(subject.id, anonymousPredicate);
  }
  subject.graph.set(
    subject.id,
    prefixes.dcterms + 'modified',
    new Date().toISOString()
  );
}

function applyLaunchOverride(subject, mode) {
  if (!subject?.graph) {
    throw new Error('launcher/shortcuts: Application description not found.');
  }
  if (!['', 'fragment', 'query'].includes(mode)) {
    throw new Error('launcher/shortcuts: Choose a supported launch mode.');
  }
  // Do not overwrite unsupported structured or multiple user settings.
  readMode(subject, overridePredicate);
  if (mode) {
    subject.graph.set(subject.id, overridePredicate, oldm.literal(mode));
  }
  else {
    subject.graph.delete(subject.id, overridePredicate);
  }
  subject.graph.set(
    subject.id,
    prefixes.dcterms + 'modified',
    new Date().toISOString()
  );
}

function applyIconOverride(subject, value) {
  const predicate = prefixes.apps + 'iconOverride';
  const previous = valueAt(subject, predicate);
  if (
    Array.isArray(previous) ||
    (previous && (!previous.id || String(previous.id).startsWith('_:')))
  ) {
    throw new Error('launcher/shortcuts: Icon override must be one image URL.');
  }
  if (value) {
    subject.graph.set(
      subject.id,
      predicate,
      subject.graph.addNamedNode(httpUrl(value))
    );
  }
  else {
    subject.graph.delete(subject.id, predicate);
  }
}

const shortcutOrderPredicate = prefixes.apps + 'shortcutOrder';

function shortcutOrder(subject) {
  const value = valueAt(subject, shortcutOrderPredicate);
  if (value === undefined) {
    return null;
  }
  if (
    Array.isArray(value) ||
    value?.language ||
    (value?.type &&
      String(value.type) !== 'http://www.w3.org/2001/XMLSchema#integer') ||
    !/^[0-9]+$/.test(String(value)) ||
    !Number.isSafeInteger(Number(value))
  ) {
    throw new Error('launcher/shortcuts: Shortcut order must be one integer.');
  }
  return Number(value);
}

// Every shortcut shares one local resource graph. Validate before changing it;
// the caller saves that resource once through the existing collection API.
function applyShortcutOrder(subjects) {
  const modifiedPredicate = prefixes.dcterms + 'modified';
  const timestamps = subjects.map((subject) => {
    const previous = valueAt(subject, modifiedPredicate);
    if (Array.isArray(previous) || previous?.id || previous?.language) {
      throw new Error(
        'launcher/shortcuts: Modification time must be one date.'
      );
    }
    const previousTime = Date.parse(String(previous || ''));
    return new Date(
      Math.max(Date.now(), Number.isFinite(previousTime) ? previousTime + 1 : 0)
    ).toISOString();
  });
  for (const subject of subjects) {
    shortcutOrder(subject);
  }
  for (const [index, subject] of subjects.entries()) {
    // Replica scalar arbitration uses modified time. A move must outrank its
    // older Pod copy, including when two local moves occur in one millisecond.
    subject.graph.set(
      subject.id,
      modifiedPredicate,
      oldm.literal(timestamps[index], {
        type: 'http://www.w3.org/2001/XMLSchema#dateTime'
      })
    );
    subject.graph.set(
      subject.id,
      shortcutOrderPredicate,
      oldm.literal(String(index), {
        type: 'http://www.w3.org/2001/XMLSchema#integer'
      })
    );
  }
}

const groupType = prefixes.apps + 'LauncherGroup';
const groupPredicate = prefixes.apps + 'shortcutGroup';

function shortcutGroup(subject) {
  const groups = this ?? launcherGroups;
  const value = groups.valueAt(subject, groups.groupPredicate);
  if (value === undefined) {
    return '';
  }
  if (Array.isArray(value) || !value?.id || value.id.startsWith('_:')) {
    throw new Error(
      'launcher/groups: Shortcut group must be one named resource.'
    );
  }
  return value.id;
}

function groupDescription(subject) {
  if (![].concat(subject.a || []).includes(groupType)) {
    return null;
  }
  return { id: subject.id, order: shortcutOrder(subject) };
}

function setShortcutGroup(subject, id) {
  const groups = this ?? launcherGroups;
  groups.shortcutGroup(subject);
  if (id) {
    subject.graph.set(
      subject.id,
      groups.groupPredicate,
      subject.graph.addNamedNode(id)
    );
  }
  else {
    subject.graph.delete(subject.id, groups.groupPredicate);
  }
}

const launcherGroups = {
  groupType,
  groupPredicate,
  groupDescription,
  newGroupData,
  setShortcutGroup,
  shortcutGroup,
  valueAt
};

function newGroupData(order) {
  return {
    a: groupType,
    [prefixes.apps + 'shortcutOrder']: oldm.literal(String(order), {
      type: 'http://www.w3.org/2001/XMLSchema#integer'
    })
  };
}

var groupSource = new URL('../../authoring/groups.module-source-VYCK49L-.js', import.meta.url).href;

// An explicit RDF application description supplies presentation, not authority.
async function readApplicationManifest(url, session) {
  url = httpUrl(url);
  const client =
    session?.client ||
    createSolidMetroClient(location.origin, {
      oidc: false,
      oldm: false
    });
  const document = await loadDocument(client, url);
  return applicationManifest(document);
}

function applicationManifest(document) {
  const descriptions = [...document.graph.data].filter((subject) =>
    [].concat(subject.a || []).includes(prefixes.schema + 'SoftwareApplication')
  );
  if (descriptions.length !== 1) {
    throw new Error(
      'launcher: Manifest must describe exactly one application.'
    );
  }
  const node = descriptions[0];
  const image = idOf(valueAt(node, prefixes.schema + 'image'));
  const launch = idOf(valueAt(node, prefixes.schema + 'url'));
  return {
    anonymous: shortcutLaunch(node).anonymous,
    name: String(valueAt(node, prefixes.schema + 'name') || ''),
    url: httpUrl(launch),
    icon: image ? httpUrl(image) : ''
  };
}

const schema = prefixes.schema;
const root = named('urn:muze:solid-workbench:catalogs');
const sourcePredicate = apps + 'catalogSource';
const initializedPredicate = apps + 'catalogInitialized';

function catalogEntries(text, url) {
  const graph = new StateGraph(text, url);
  const index = named(url);
  return graph.values(index, schema + 'hasPart').map((subject) => {
    const name = graph.one(subject, schema + 'name', 'string', true).value;
    const manifest = graph.one(subject, schema + 'subjectOf', 'iri', true).id;
    const icon = graph.one(subject, schema + 'image', 'iri', true).id;
    const description = graph.one(subject, schema + 'description', 'string');
    const category = graph.one(
      subject,
      schema + 'applicationCategory',
      'string'
    );
    const details = graph.one(subject, schema + 'text', 'string');
    const screenshot = graph.one(subject, schema + 'screenshot', 'iri');
    return {
      id: url + '|' + subject.id,
      source: url,
      name,
      manifest: httpUrl(manifest),
      icon: httpUrl(icon),
      description: description?.value || '',
      category: category?.value || 'Other apps',
      details: details?.value || '',
      screenshot: screenshot ? httpUrl(screenshot.id) : ''
    };
  });
}

// Device-local catalog choices and native RDF caches. Shortcut storage stays
// in the existing collection; catalog failures never rewrite that collection.
class AppCatalog {
  constructor({ owner = '', defaultUrl, session, storage } = {}) {
    this.session = session;
    this.defaultUrl = httpUrl(defaultUrl);
    this.storage =
      storage ||
      ((key) =>
        local.indexedDB('solid-workbench-app-catalogs', {
          key: owner + '|' + key
        }));
    this.config = this.storage('sources');
    this.graph = new StateGraph();
    this.sources = new Map();
  }
  async open() {
    this.graph = new StateGraph(await this.config.load());
    if (!this.graph.values(root, initializedPredicate).length) {
      this.graph.add(root, sourcePredicate, named(this.defaultUrl));
      this.graph.set(
        root,
        initializedPredicate,
        literal(true, 'http://www.w3.org/2001/XMLSchema#boolean')
      );
      await this.config.save(this.graph.write());
    }
    for (const term of this.graph.values(root, sourcePredicate)) {
      const url = httpUrl(term.id);
      const cached = await this.storage(url).load();
      this.sources.set(url, {
        url,
        entries: cached ? catalogEntries(cached, url) : [],
        status: cached ? 'Saved on this device' : 'Not loaded yet'
      });
    }
  }
  async addSource(url) {
    url = httpUrl(url);
    if (this.sources.has(url)) {
      return url;
    }
    const next = this.graph.clone();
    next.add(root, sourcePredicate, named(url));
    await this.config.save(next.write());
    this.graph = next;
    this.sources.set(url, { url, entries: [], status: 'Not loaded yet' });
    return url;
  }
  async removeSource(url) {
    const next = this.graph.clone();
    next.set(root, sourcePredicate);
    for (const current of this.sources.keys()) {
      if (current !== url) {
        next.add(root, sourcePredicate, named(current));
      }
    }
    await this.config.save(next.write());
    this.graph = next;
    this.sources.delete(url);
  }
  client() {
    return (
      this.session?.client ||
      createSolidMetroClient(location.origin, {
        oidc: false,
        oldm: false
      })
    );
  }
  async refresh(url) {
    const source = this.sources.get(url);
    try {
      const document = await loadDocument(this.client(), url);
      const entries = catalogEntries(document.source, url);
      // Write resolved RDF so relative catalog links remain meaningful offline.
      const turtle = new StateGraph(document.source, url).write();
      await this.storage(url).save(turtle);
      source.entries = entries;
      source.status = 'Up to date';
    }
    catch (error) {
      source.status =
        (source.entries.length ? 'Showing saved apps. ' : 'Unavailable. ') +
        error.message;
      return new Error(source.status, { cause: error });
    }
  }
  async manifest(url) {
    const cache = this.storage('manifest|' + httpUrl(url));
    let document;
    try {
      document = await loadDocument(this.client(), url);
    }
    catch (error) {
      const text = await cache.load();
      if (!text) {
        throw error;
      }
      document = {
        graph: oldm.context({ prefixes }).parse(text, url, 'text/turtle')
      };
    }
    const result = applicationManifest(document);
    if (document.source !== undefined) {
      await cache.save(new StateGraph(document.source, url).write());
    }
    return result;
  }
}

var catalogSource = new URL('../../authoring/catalog.module-source-DndDGp9d.js', import.meta.url).href;

var backgroundSource = new URL('../../authoring/backgrounds.module-source-CnWlAGu4.js', import.meta.url).href;

var manifestSource = new URL('../../authoring/manifests.module-source-0_-ULta0.js', import.meta.url).href;

const cacheRoot = 'urn:muze:solid-apps:workspace:cache';
const currentRoot = cacheRoot + '/current';
const baselineRoot = cacheRoot + '/baseline';
const text = (g, s, p, required = false) =>
  g.one(s, p, 'string', required)?.value;
const iri = (g, s, p, required = false) => g.one(s, p, 'iri', required)?.id;
function boolean(g, s, p, required = false) {
  const value = g.one(s, p, 'boolean', required)?.value;
  if (value === undefined) {
    return undefined;
  }
  if (!['true', 'false', '1', '0'].includes(value)) {
    throw rdfError('Invalid boolean for ' + p);
  }
  return value === 'true' || value === '1';
}
function scopeFor(node) {
  return node.id + '/state/';
}
function mapScope(term, from, to) {
  return term.termType === 'NamedNode' && term.id.startsWith(from)
    ? named(to + term.id.slice(from.length))
    : term;
}
function exportState(graph, entry) {
  const root = iri(graph, entry, apps + 'state');
  const opaque = text(graph, entry, apps + 'opaqueState');
  if (!root) {
    if (opaque !== undefined) {
      throw rdfError('Opaque state needs an RDF state graph.');
    }
    return null;
  }
  const scope = scopeFor(entry);
  if (root !== scope + 'root') {
    throw rdfError('Unsupported state root.');
  }
  const resultGraph = new StateGraph();
  resultGraph.quads = [...ownedQuads(graph, scope)].map((q) => ({
    ...q,
    subject: mapScope(q.subject, scope, stateScope),
    object: mapScope(q.object, scope, stateScope)
  }));
  const result = { turtle: resultGraph.write() };
  if (opaque !== undefined) {
    result.opaque = opaque;
  }
  return validateAppState(result);
}
function importState(graph, entry, state) {
  validateAppState(state);
  const previous = exportState(graph, entry);
  if (sameState(previous, state)) {
    return;
  }
  if (previous && state && sameGraph(previous.turtle, state.turtle)) {
    graph.set(
      entry,
      apps + 'opaqueState',
      state.opaque === undefined ? undefined : literal(state.opaque)
    );
    return;
  }
  const scope = scopeFor(entry);
  const owned = ownedQuads(graph, scope);
  const blanks = new Set(
    [...owned]
      .flatMap((q) => [q.subject, q.object])
      .filter((t) => t.termType === 'BlankNode')
      .map((t) => t.id)
  );
  if (
    graph.quads.some(
      (q) =>
        !owned.has(q) &&
        q.object.termType === 'BlankNode' &&
        blanks.has(q.object.id)
    )
  ) {
    throw rdfError(
      'Cannot replace state sharing blank nodes with unrelated data.'
    );
  }
  graph.quads = graph.quads.filter((q) => !owned.has(q));
  graph.set(entry, apps + 'state', state ? named(scope + 'root') : undefined);
  graph.set(
    entry,
    apps + 'opaqueState',
    state?.opaque === undefined ? undefined : literal(state.opaque)
  );
  if (!state) {
    return;
  }
  const remapped = new Map();
  const occupied = new Set(
    graph.quads
      .flatMap((q) => [q.subject, q.object])
      .filter((t) => t.termType === 'BlankNode')
      .map((t) => t.id)
  );
  let next = 0;
  function map(term) {
    if (term.termType !== 'BlankNode') {
      return mapScope(term, stateScope, scope);
    }
    if (!remapped.has(term.id)) {
      while (occupied.has('state' + ++next)) {
        /* Find an unused local label. */
      }
      const id = 'state' + next;
      occupied.add(id);
      remapped.set(term.id, { termType: 'BlankNode', id });
    }
    return remapped.get(term.id);
  }
  graph.quads.push(
    ...new StateGraph(state.turtle).quads.map((q) => ({
      ...q,
      subject: map(q.subject),
      object: map(q.object)
    }))
  );
}
function sameState(a, b) {
  if (a === null || b === null) {
    return a === b;
  }
  return a.opaque === b.opaque && sameGraph(a.turtle, b.turtle);
}
function sameWorkspace(a, b) {
  if (!a || !b) {
    return a === b;
  }
  return (
    sameDirectory(a.directory, b.directory) &&
    a.version === b.version &&
    (a.owner || '') === (b.owner || '') &&
    (a.launcher.resource || '') === (b.launcher.resource || '') &&
    a.apps.length === b.apps.length &&
    a.apps.every((entry, index) => {
      const other = b.apps[index];
      return (
        entry.id === other.id &&
        entry.url === other.url &&
        (entry.label || '') === (other.label || '') &&
        sameState(entry.state, other.state)
      );
    })
  );
}
function readWorkspace(graph, root) {
  const node = named(root);
  const version = graph.one(node, apps + 'formatVersion', 'integer');
  if (!version) {
    if (
      [apps + 'owner', apps + 'instances', apps + 'launcherState'].some(
        (predicate) => graph.values(node, predicate).length
      )
    ) {
      throw rdfError('Workspace has no supported formatVersion.');
    }
    return null;
  }
  if (version.value !== '2') {
    throw rdfError('Unsupported workspace format.');
  }
  const ordering = graph.list(node, apps + 'instances');
  const ids = new Set();
  const entries = ordering.values.map((entry) => {
    const id = text(graph, entry, apps + 'instanceId', true);
    if (ids.has(id)) {
      throw rdfError('Duplicate app instance.');
    }
    ids.add(id);
    const result = {
      id,
      url: iri(graph, entry, apps + 'launchUrl', true),
      state: exportState(graph, entry)
    };
    const label = text(graph, entry, 'http://purl.org/dc/terms/title');
    if (label !== undefined) {
      result.label = label;
    }
    return result;
  });
  const launcher = graph.one(node, apps + 'launcherState', 'iri', true);
  const resource =
    text(graph, launcher, apps + 'resourceInput') ??
    iri(graph, launcher, apps + 'resource');
  const result = {
    version: 2,
    apps: entries,
    launcher: resource === undefined ? {} : { resource }
  };
  const owner = iri(graph, node, apps + 'owner');
  if (owner !== undefined) {
    result.owner = owner;
  }
  const directory = readDirectory(graph, root);
  if (directory) {
    result.directory = directory;
  }
  return result;
}
function writeWorkspace(graph, root, snapshot) {
  const node = named(root);
  writeDirectory(graph, root, snapshot.directory);
  const existing = readWorkspace(graph, root);
  const previous = existing
    ? graph.list(node, apps + 'instances')
    : { nodes: [], values: [] };
  const byId = new Map(
    previous.values.map((entry) => [
      text(graph, entry, apps + 'instanceId', true),
      entry
    ])
  );
  const launcher =
    graph.one(node, apps + 'launcherState', 'iri') || named(root + '/launcher');
  graph.add(node, rdf + 'type', named(apps + 'Workspace'));
  graph.set(node, apps + 'formatVersion', literal(2, xsd + 'integer'));
  graph.set(
    node,
    apps + 'owner',
    snapshot.owner ? named(snapshot.owner) : undefined
  );
  graph.set(node, apps + 'launcherState', launcher);
  const input = snapshot.launcher.resource;
  graph.set(
    launcher,
    apps + 'resourceInput',
    input === undefined ? undefined : literal(input)
  );
  let resource;
  try {
    const url = new URL(input);
    if (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    ) {
      resource = named(url.href);
    }
  }
  catch {}
  graph.set(launcher, apps + 'resource', resource);
  const nodes = snapshot.apps.map((entry, index) => {
    const instance =
      byId.get(entry.id) ||
      named(root + '/instance/' + encodeURIComponent(entry.id));
    graph.add(instance, rdf + 'type', named(apps + 'AppInstance'));
    graph.set(instance, apps + 'instanceId', literal(entry.id));
    graph.set(instance, apps + 'launchUrl', named(entry.url));
    graph.set(
      instance,
      'http://purl.org/dc/terms/title',
      entry.label === undefined ? undefined : literal(entry.label)
    );
    importState(graph, instance, entry.state);
    return previous.nodes[index] || named(root + '/order/' + index);
  });
  graph.set(node, apps + 'instances', nodes[0] || named(rdf + 'nil'));
  snapshot.apps.forEach((entry, index) => {
    const instance =
      byId.get(entry.id) ||
      named(root + '/instance/' + encodeURIComponent(entry.id));
    graph.set(nodes[index], rdf + 'first', instance);
    graph.set(
      nodes[index],
      rdf + 'rest',
      nodes[index + 1] || named(rdf + 'nil')
    );
  });
}
function readCache(graph) {
  const root = named(cacheRoot);
  const current = iri(graph, root, apps + 'current');
  if (!current) {
    return null;
  }
  const baseline = iri(graph, root, apps + 'baseline');
  const keys = {};
  const snapshot = readWorkspace(graph, current);
  for (const entry of graph.list(named(current), apps + 'instances').values) {
    const key = text(graph, entry, apps + 'reconnectKey');
    if (key !== undefined) {
      Object.defineProperty(
        keys,
        text(graph, entry, apps + 'instanceId', true),
        { value: key, enumerable: true, configurable: true, writable: true }
      );
    }
  }
  return {
    snapshot,
    keys,
    baseSnapshot: baseline ? readWorkspace(graph, baseline) : null,
    baseDigest: text(graph, root, apps + 'baseDigest') || null,
    baseETag: text(graph, root, apps + 'baseETag') || null,
    baseUrl: iri(graph, root, apps + 'baseUrl') || null,
    dirty: boolean(graph, root, apps + 'dirty') || false
  };
}
function writeCache(graph, saved) {
  writeWorkspace(graph, currentRoot, saved.snapshot);
  const root = named(cacheRoot);
  graph.set(root, apps + 'current', named(currentRoot));
  graph.set(
    root,
    apps + 'baseline',
    saved.baseSnapshot ? named(baselineRoot) : undefined
  );
  if (saved.baseSnapshot) {
    writeWorkspace(graph, baselineRoot, saved.baseSnapshot);
  }
  graph.set(
    root,
    apps + 'baseDigest',
    saved.baseDigest ? literal(saved.baseDigest) : undefined
  );
  graph.set(
    root,
    apps + 'baseETag',
    saved.baseETag ? literal(saved.baseETag) : undefined
  );
  graph.set(
    root,
    apps + 'baseUrl',
    saved.baseUrl ? named(saved.baseUrl) : undefined
  );
  graph.set(root, apps + 'dirty', literal(saved.dirty, xsd + 'boolean'));
  for (const entry of graph.list(named(currentRoot), apps + 'instances')
    .values) {
    graph.set(
      entry,
      apps + 'reconnectKey',
      saved.keys[text(graph, entry, apps + 'instanceId')]
        ? literal(saved.keys[text(graph, entry, apps + 'instanceId')])
        : undefined
    );
  }
}

const titlePredicate = 'http://purl.org/dc/terms/title';
const wavesBackground = 'urn:muze:solid-workbench:background:bg6';
const emptyState = () => ({ version: 2, apps: [], launcher: {} });
function error(message) {
  throw new Error('workspace-directory: ' + message);
}
function validateDirectory(directory) {
  if (
    !directory ||
    !Array.isArray(directory.entries) ||
    directory.entries.length > 40 ||
    typeof directory.active !== 'string'
  ) {
    error('Unsupported workspace directory.');
  }
  if (
    directory.profileStorage !== undefined &&
    (!Array.isArray(directory.profileStorage) ||
      directory.profileStorage.some((url) => typeof url !== 'string'))
  ) {
    error('Cached profile endpoints must be URL strings.');
  }
  for (const url of directory.profileStorage || []) {
    httpUrl(url);
  }
  const ids = new Set();
  for (const entry of directory.entries) {
    if (
      !/^(default|[a-f0-9-]{36})$/.test(entry.id) ||
      ids.has(entry.id) ||
      typeof entry.title !== 'string' ||
      !entry.title.trim() ||
      entry.title.length > 100 ||
      !Array.isArray(entry.storage) ||
      !entry.settings ||
      Object.keys(entry.settings).some(
        (key) => !workspaceSettingKeys.includes(key)
      )
    ) {
      error('Invalid workspace definition.');
    }
    ids.add(entry.id);
    if (
      entry.storage.length > 40 ||
      [...entry.storage, ...Object.values(entry.settings)].some(
        (url) => typeof url !== 'string'
      )
    ) {
      error('Workspace locations must be URL strings.');
    }
    for (const url of [...entry.storage, ...Object.values(entry.settings)]) {
      if (url) {
        httpUrl(url);
      }
    }
    if (
      entry.storage.some((url) => !new URL(url).pathname.endsWith('/')) ||
      (entry.settings.filesRoot &&
        !new URL(entry.settings.filesRoot).pathname.endsWith('/'))
    ) {
      error('Storage folders must end with /.');
    }
    if (entry.background !== undefined) {
      if (typeof entry.background !== 'string') {
        error('The background must be a resource URL.');
      }
      if (
        entry.background &&
        !/^urn:muze:solid-workbench:background:bg[1-6]$/.test(
          entry.background
        ) &&
        !/^urn:uuid:[a-f0-9-]{36}$/.test(entry.background)
      ) {
        httpUrl(entry.background);
      }
    }
    if (entry.saved?.directory) {
      error('Nested workspace directories are unsupported.');
    }
  }
  if (!ids.has(directory.active)) {
    error('The active workspace is missing.');
  }
  return directory;
}
function activeWorkspace(snapshot) {
  return snapshot.directory?.entries.find(
    (entry) => entry.id === snapshot.directory.active
  );
}
function initializeDirectory(snapshot, settings = {}) {
  if (snapshot.directory) {
    if (!snapshot.directory.entries.some((entry) => entry.id === 'default')) {
      snapshot.directory.entries.unshift({
        id: 'default',
        title: 'Solid Workbench',
        storage: [],
        settings: { ...settings },
        saved: emptyState()
      });
    }
    return false;
  }
  snapshot.directory = {
    active: 'default',
    profileStorage: [],
    entries: [
      {
        id: 'default',
        title: 'Solid Workbench',
        background: wavesBackground,
        storage: [],
        settings: { ...settings }
      }
    ]
  };
  return true;
}
function resetDefaultWorkspace(snapshot) {
  const next = structuredClone(snapshot);
  const previous = next.directory.entries.find(
    (entry) => entry.id === 'default'
  );
  const settings = { ...previous?.settings };
  if (settings.launcherResource) {
    settings.launcherResource = new URL(
      './launcher-' + crypto.randomUUID() + '.ttl',
      settings.launcherResource
    ).href;
  }
  const replacement = {
    id: 'default',
    title: 'Solid Workbench',
    storage: [],
    settings
  };
  next.directory.entries = [
    replacement,
    ...next.directory.entries.filter((entry) => entry.id !== 'default')
  ];
  if (next.directory.active === 'default') {
    next.apps = [];
    next.launcher = {};
  }
  else {
    replacement.saved = emptyState();
  }
  return next;
}
function addWorkspace(snapshot, title) {
  const directory = snapshot.directory;
  if (directory.entries.length >= 40 || !title.trim() || title.length > 100) {
    error('Choose a workspace title of 1–100 characters.');
  }
  const defaults = directory.entries.find((entry) => entry.id === 'default');
  const id = crypto.randomUUID();
  const settings = { ...defaults.settings };
  if (settings.launcherResource) {
    settings.launcherResource = new URL(
      './launcher-' + id + '.ttl',
      settings.launcherResource
    ).href;
  }
  const entry = {
    id,
    title: title.trim(),
    background: wavesBackground,
    storage: [],
    settings,
    saved: emptyState()
  };
  directory.entries.push(entry);
  return entry;
}
function removeWorkspace(snapshot, id) {
  if (id === 'default' || id === snapshot.directory.active) {
    error('The default and active workspaces cannot be deleted.');
  }
  snapshot.directory.entries = snapshot.directory.entries.filter(
    (entry) => entry.id !== id
  );
}
function selectWorkspace(snapshot, id) {
  const target = snapshot.directory.entries.find((entry) => entry.id === id);
  if (!target) {
    error('Workspace no longer exists.');
  }
  if (snapshot.directory.active === id) {
    return snapshot;
  }
  const current = activeWorkspace(snapshot);
  current.saved = {
    version: 2,
    apps: snapshot.apps,
    launcher: snapshot.launcher
  };
  const next = {
    ...(target.saved || emptyState()),
    owner: snapshot.owner,
    directory: snapshot.directory
  };
  delete target.saved;
  next.directory.active = id;
  return next;
}
function sameDirectory(a, b) {
  if (!a || !b) {
    return a === b;
  }
  return (
    (a.profileStorage || []).slice().sort().join('\n') ===
      (b.profileStorage || []).slice().sort().join('\n') &&
    a.active === b.active &&
    a.entries.length === b.entries.length &&
    a.entries.every((entry, index) => {
      const other = b.entries[index];
      return (
        entry.id === other.id &&
        entry.title === other.title &&
        (entry.background || '') === (other.background || '') &&
        Boolean(entry.seeded) === Boolean(other.seeded) &&
        entry.storage.slice().sort().join('\n') ===
          other.storage.slice().sort().join('\n') &&
        workspaceSettingKeys.every(
          (key) => (entry.settings[key] || '') === (other.settings[key] || '')
        ) &&
        sameWorkspace(entry.saved || null, other.saved || null)
      );
    })
  );
}
function readDirectory(graph, workspaceRoot) {
  const directory = graph.one(named(workspaceRoot), apps + 'directory', 'iri');
  if (!directory) {
    return undefined;
  }
  const active = graph.one(
    directory,
    apps + 'activeWorkspace',
    'string',
    true
  ).value;
  const entries = graph
    .list(directory, apps + 'workspaces')
    .values.map((node) => {
      const id = graph.one(node, apps + 'workspaceId', 'string');
      // A confirmed absent default record can be recreated by initial setup.
      if (!id && node.id === directory.id + '/default') {
        return null;
      }
      if (!id) {
        error('Workspace definition is incomplete.');
      }
      const settings = {};
      for (const key of workspaceSettingKeys) {
        const value = graph.one(node, apps + key, 'iri');
        if (value) {
          settings[key] = value.id;
        }
      }
      const entry = {
        id: id.value,
        title: graph.one(node, titlePredicate, 'string', true).value,
        background: graph.one(node, apps + 'background', 'iri')?.id || '',
        storage: graph.values(node, apps + 'storageEndpoint').map((term) => {
          if (term.termType !== 'NamedNode') {
            error('Storage endpoints must be resource URLs.');
          }
          return term.id;
        }),
        settings,
        seeded: graph.one(node, apps + 'seeded', 'boolean')?.value === 'true'
      };
      if (entry.id !== active) {
        entry.saved = readWorkspace(graph, node.id + '/saved') || emptyState();
      }
      return entry;
    })
    .filter(Boolean);
  if (!entries.some((entry) => entry.id === active) && active === 'default') {
    entries.unshift({
      id: 'default',
      title: 'Solid Workbench',
      storage: [],
      settings: {}
    });
  }
  const profileStorage = graph
    .values(directory, apps + 'profileStorageEndpoint')
    .map((term) => {
      if (term.termType !== 'NamedNode') {
        error('Cached profile storage must use resource URLs.');
      }
      return term.id;
    });
  return validateDirectory({ active, entries, profileStorage });
}
function writeDirectory(graph, workspaceRoot, directory) {
  if (!directory) {
    return;
  }
  validateDirectory(directory);
  const root = named(workspaceRoot);
  const node =
    graph.one(root, apps + 'directory', 'iri') ||
    named(workspaceRoot + '/directory');
  graph.set(root, apps + 'directory', node);
  graph.set(node, apps + 'activeWorkspace', literal(directory.active));
  graph.set(node, apps + 'profileStorageEndpoint', undefined);
  for (const endpoint of directory.profileStorage || []) {
    graph.add(node, apps + 'profileStorageEndpoint', named(endpoint));
  }
  const order = directory.entries.map((entry, index) => {
    const subject = named(node.id + '/' + entry.id);
    graph.set(subject, apps + 'workspaceId', literal(entry.id));
    graph.set(subject, titlePredicate, literal(entry.title));
    graph.set(
      subject,
      apps + 'background',
      entry.background ? named(entry.background) : undefined
    );
    graph.set(
      subject,
      apps + 'seeded',
      literal(Boolean(entry.seeded), xsd + 'boolean')
    );
    for (const key of workspaceSettingKeys) {
      graph.set(
        subject,
        apps + key,
        entry.settings[key] ? named(entry.settings[key]) : undefined
      );
    }
    graph.set(subject, apps + 'storageEndpoint', undefined);
    for (const endpoint of entry.storage) {
      graph.add(subject, apps + 'storageEndpoint', named(endpoint));
    }
    if (entry.id !== directory.active) {
      writeWorkspace(graph, subject.id + '/saved', entry.saved || emptyState());
    }
    return { node: named(node.id + '/order/' + index), subject };
  });
  graph.set(node, apps + 'workspaces', order[0]?.node || named(rdf + 'nil'));
  for (const [index, item] of order.entries()) {
    graph.set(item.node, rdf + 'first', item.subject);
    graph.set(
      item.node,
      rdf + 'rest',
      order[index + 1]?.node || named(rdf + 'nil')
    );
  }
}

var directory = /*#__PURE__*/Object.freeze({
  __proto__: null,
  activeWorkspace: activeWorkspace,
  addWorkspace: addWorkspace,
  initializeDirectory: initializeDirectory,
  readDirectory: readDirectory,
  removeWorkspace: removeWorkspace,
  resetDefaultWorkspace: resetDefaultWorkspace,
  sameDirectory: sameDirectory,
  selectWorkspace: selectWorkspace,
  validateDirectory: validateDirectory,
  workspaceSettingKeys: workspaceSettingKeys,
  writeDirectory: writeDirectory
});

var shortcutSource = new URL('../../authoring/shortcuts.module-source-bYQ8NLxF.js', import.meta.url).href;

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <p\n  class=\"solid-app-context solid-context\"\n  data-simply-field=\"muzeSolidUiContext\"\n  data-simply-transform=\"escape_html\"\n></p>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    Solid Workbench\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        <li\n  class=\"ds-dropdown-item swb-workspace-menu swb-dropdown-item\"\n  hidden\n  data-simply-field=\"swb_workspaceMenuVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <p class=\"solid-menu-heading\" id=\"solid-launcher-workspaces\">Workspaces</p>\n  <ul aria-labelledby=\"solid-launcher-workspaces\"\n    class=\"ds-dropdown-list swb-dropdown-list\"\n    data-simply-list=\"swb_workspaceMenu\"\n  >\n    <template\n      ><li class=\"ds-dropdown-item swb-dropdown-item\">\n        <button\n          type=\"button\"\n          class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link solid-menu-item swb-account-link swb-dropdown-link\"\n          data-simply-command=\"swb_switchWorkspace\"\n          data-simply-value=\":value.id\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"aria-current disabled aria-label\"\n        >\n          <span\n            data-simply-field=\"title\"\n            data-simply-transform=\"escape_html\"\n          ></span>\n        </button></li\n    ></template>\n  </ul>\n</li>\n\n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

function conflictError() {
  const error = new Error(
    'workspace-state: Your workspace is saved on this device. ' +
      'Review the Pod version before saving.'
  );
  error.code = 'workspace-conflict';
  return error;
}
const emptyWorkspace = () => ({ version: 2, apps: [], launcher: {} });
function validateWorkspace(value) {
  if (
    !value ||
    value.version !== 2 ||
    !Array.isArray(value.apps) ||
    value.apps.length > 100
  ) {
    throw new Error('workspace-state: Unsupported workspace snapshot.');
  }
  if (
    Object.keys(value).some(
      (key) =>
        !['version', 'apps', 'launcher', 'owner', 'directory'].includes(key)
    ) ||
    !value.launcher ||
    typeof value.launcher !== 'object' ||
    Object.keys(value.launcher).some((key) => key !== 'resource') ||
    (value.launcher.resource !== undefined &&
      typeof value.launcher.resource !== 'string')
  ) {
    throw new Error('workspace-state: Unsupported workspace fields.');
  }
  if (value.directory) {
    validateDirectory(value.directory);
    for (const entry of value.directory.entries) {
      if (entry.saved) {
        validateWorkspace(entry.saved);
      }
    }
  }
  const ids = new Set();
  for (const entry of value.apps) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      ids.has(entry.id) ||
      typeof entry.url !== 'string' ||
      (entry.label !== undefined && typeof entry.label !== 'string') ||
      Object.keys(entry).some(
        (key) => !['id', 'url', 'label', 'state'].includes(key)
      )
    ) {
      throw new Error('workspace-state: Invalid or duplicate app instance.');
    }
    httpUrl(entry.url);
    validateAppState(entry.state);
    ids.add(entry.id);
  }
  return structuredClone(value);
}
class WorkspaceState {
  constructor({
    owner = '',
    source,
    indexedDBFactory,
    onStatus = () => {}
  } = {}) {
    this.owner = owner;
    this.factory = indexedDBFactory;
    this.source = source || this.localSource(owner);
    this.onStatus = onStatus;
    this.snapshot = emptyWorkspace();
    this.keys = {};
    this.dirty = false;
    this.baseETag = null;
    this.baseSnapshot = null;
    this.baseUrl = null;
    this.needsValidatorRefresh = false;
    this.work = Promise.resolve();
  }
  localSource(owner) {
    return local.indexedDB('solid-apps-managed-workspaces-native', {
      key: owner || 'anonymous',
      indexedDB: this.factory
    });
  }
  async open() {
    const text = await this.source.load();
    this.localGraph = new StateGraph(text, 'https://workspace.invalid/');
    const saved = readCache(this.localGraph);
    if (saved) {
      this.snapshot = validateWorkspace(saved.snapshot);
      this.keys = saved.keys || {};
      this.baseETag = saved.baseETag || null;
      this.baseDigest = saved.baseDigest;
      this.baseSnapshot = saved.baseSnapshot || null;
      this.baseUrl = saved.baseUrl || null;
      this.dirty = Boolean(saved.dirty);
    }
    return this.snapshot;
  }
  async persist() {
    writeCache(this.localGraph, {
      snapshot: this.snapshot,
      keys: this.keys,
      baseETag: this.baseETag,
      baseDigest: this.baseDigest,
      baseSnapshot: this.baseSnapshot,
      baseUrl: this.baseUrl,
      dirty: this.dirty
    });
    await this.source.save(this.localGraph.write());
  }
  stage(snapshot, keys = this.keys) {
    const next = validateWorkspace({ ...snapshot, owner: this.owner });
    this.dirty ||= !sameWorkspace(next, this.snapshot);
    this.snapshot = next;
    this.keys = { ...keys };
    this.work = this.work
      .catch(() => {})
      .then(async () => {
        await this.persist();
        try {
          await this.prepare();
        }
        catch (error) {
          this.onStatus(error.message);
        }
      });
    return this.work;
  }
  async bind(session, url, { forWrite = false } = {}) {
    await this.work;
    if (this.owner && session.webId !== this.owner) {
      throw new Error(
        'workspace-state: Reopen Launcher to switch workspace accounts.'
      );
    }
    if (!this.owner) {
      const source = this.localSource(session.webId);
      const existing = await source.load();
      if (existing && this.snapshot.apps.length) {
        throw new Error(
          'workspace-state: This account has a saved workspace. Reopen Launcher first.'
        );
      }
      this.owner = session.webId;
      this.source = source;
      if (existing) {
        await this.open();
      }
      this.snapshot.owner = this.owner;
    }
    url = httpUrl(url);
    const previousTarget = this.url || this.baseUrl;
    const changedTarget = previousTarget && previousTarget !== url;
    if (changedTarget) {
      this.baseETag = null;
      this.baseDigest = null;
      this.baseSnapshot = null;
    }
    this.session = session;
    this.url = url;
    this.document = null;
    this.prepared = null;
    this.reviewedDocument = null;
    const response = await session.client.get(url, {
      cache: 'reload',
      headers: { Accept: 'text/turtle' }
    });
    const missing = response.status === 404;
    const recoverDefault =
      missing &&
      !forWrite &&
      !this.dirty &&
      this.baseUrl === url &&
      this.baseSnapshot?.directory &&
      this.snapshot.directory;
    if (recoverDefault) {
      // Keep a native local recovery copy before rebuilding externally deleted
      // default configuration. Failed reads never enter this branch.
      const backup = cacheRoot + '/recovered/' + crypto.randomUUID();
      writeWorkspace(this.localGraph, backup, this.snapshot);
      this.localGraph.add(
        named(cacheRoot),
        apps + 'recoveredDefault',
        named(backup)
      );
      this.snapshot = resetDefaultWorkspace(this.snapshot);
      this.keys = {};
      this.dirty = true;
    }
    if (!missing) {
      requireOk(response);
    }
    const document = {
      url,
      missing,
      etag: response.headers.get('ETag'),
      graph: new StateGraph(missing ? '' : await response.text(), url)
    };
    const remote = readWorkspace(document.graph, url + '#workspace');
    if (remote) {
      validateWorkspace(remote);
      if (remote.owner && remote.owner !== session.webId) {
        throw new Error(
          'workspace-state: Pod workspace belongs to another WebID.'
        );
      }
    }
    const equal = remote && sameWorkspace(remote, this.snapshot);
    const remoteSnapshot = remote ? structuredClone(remote) : null;
    // A workspace projection omits unrelated subjects and unknown terms.
    // They matter when deciding whether it is safe to write after reload.
    document.digest = missing ? 'missing' : await graphDigest(document.graph);
    const known = this.baseUrl === url && this.baseDigest;
    const changed = known
      ? document.digest !== this.baseDigest
      : remote && (this.baseUrl !== url || !document.etag ||
          document.etag !== this.baseETag);
    this.conflict = Boolean(
      !recoverDefault && (this.dirty || forWrite) && !equal && changed
    );
    if (this.conflict) {
      this.dirty = true;
    }
    if (!this.dirty && !forWrite && remote) {
      const previous = new Map(
        this.snapshot.apps.map((entry) => [entry.id, entry.url])
      );
      this.keys = Object.fromEntries(
        jaqt.from(remote.apps)
          .where(
            (entry) =>
              previous.get(entry.id) === entry.url && this.keys[entry.id]
          )
          .select((entry) => [entry.id, this.keys[entry.id]])
          .toArray()
      );
      this.snapshot = remote;
    }
    if (equal) {
      this.dirty = false;
    }
    this.document = document;
    this.baseUrl = url;
    this.needsValidatorRefresh = false;
    this.remoteSnapshot = remote;
    if (!this.conflict) {
      this.baseDigest = document.digest;
      this.baseETag = document.etag;
      this.baseSnapshot = remoteSnapshot;
    }
    await this.persist();
    await this.prepare();
    if (this.conflict) {
      throw conflictError();
    }
    return this.snapshot;
  }
  async reviewConflict(session, url) {
    try {
      await this.bind(session, url, { forWrite: true });
    }
    catch (error) {
      if (error.code !== 'workspace-conflict') {
        throw error;
      }
    }
    this.reviewedDocument = this.document;
    return {
      local: structuredClone(this.snapshot),
      remote: structuredClone(this.remoteSnapshot)
    };
  }
  async resolveConflict(session, url, choice) {
    await this.work;
    if (
      !this.conflict ||
      !this.reviewedDocument ||
      this.reviewedDocument !== this.document ||
      session.webId !== this.owner ||
      url !== this.url ||
      !['local', 'pod'].includes(choice)
    ) {
      throw new Error(
        'workspace-state: Review the current Pod conflict first.'
      );
    }
    if (choice === 'pod') {
      if (!this.remoteSnapshot) {
        throw new Error(
          'workspace-state: No saved Pod workspace is available.'
        );
      }
      const previous = new Map(
        this.snapshot.apps.map((entry) => [entry.id, entry.url])
      );
      this.snapshot = validateWorkspace(this.remoteSnapshot);
      this.keys = Object.fromEntries(
        jaqt.from(this.snapshot.apps)
          .where(
            (entry) =>
              previous.get(entry.id) === entry.url && this.keys[entry.id]
          )
          .select((entry) => [entry.id, this.keys[entry.id]])
          .toArray()
      );
    }
    this.conflict = false;
    this.reviewedDocument = null;
    this.baseETag = this.document.etag;
    this.baseDigest = this.document.digest;
    this.baseSnapshot = this.remoteSnapshot
      ? structuredClone(this.remoteSnapshot)
      : null;
    this.dirty = choice === 'local';
    await this.persist();
    await this.prepare();
  }
  async prepare() {
    this.prepared = null;
    if (!this.document || this.conflict || this.needsValidatorRefresh) {
      return;
    }
    if (!this.document.missing && !strongETag(this.document.etag)) {
      throw new Error(
        'workspace-state: Pod GET supplied no ETag for a safe ' +
          'write at ' +
          this.url +
          '. Check that GET returns and exposes ETag. ' +
          'Local state is retained; Close locally remains available.'
      );
    }
    const draft = {
      ...this.document,
      graph: this.document.graph.clone()
    };
    // SRC27 authorizes this one-time discard at the Pod storage boundary.
    // Keep the source and unrelated subjects intact until explicit saving.
    draft.graph.set(
      named(this.url + '#workspace'),
      apps + 'snapshot',
      undefined
    );
    const snapshot = structuredClone(this.snapshot);
    writeWorkspace(draft.graph, this.url + '#workspace', snapshot);
    this.prepared = {
      draft,
      body: draft.graph.write(),
      snapshot,
      discardsRetiredSnapshot:
        this.document.graph.values(
          named(this.url + '#workspace'),
          apps + 'snapshot'
        ).length > 0,
      url: this.url,
      owner: this.owner,
      headers: {
        'Content-Type': 'text/turtle',
        [draft.missing ? 'If-None-Match' : 'If-Match']: draft.missing
          ? '*'
          : draft.etag
      }
    };
  }
  checkTarget(session, url) {
    if (
      session?.webId !== this.owner ||
      url !== this.url ||
      !this.prepared ||
      this.prepared.owner !== this.owner ||
      this.prepared.url !== url ||
      !sameWorkspace(this.prepared.snapshot, this.snapshot)
    ) {
      throw new Error(
        'workspace-state: Connect and load this workspace target before saving.'
      );
    }
  }
  async save(session, url) {
    await this.work;
    if (this.needsValidatorRefresh) {
      if (session?.webId !== this.owner || url !== this.url) {
        throw new Error(
          'workspace-state: Connect and load this workspace ' +
            'target before saving.'
        );
      }
      await this.bind(session, url, { forWrite: true });
    }
    if (this.conflict) {
      throw conflictError();
    }
    await this.prepare();
    this.checkTarget(session, url);
    const prepared = this.prepared;
    this.saving = true;
    try {
      return await this.writePrepared(session, prepared);
    }
    finally {
      this.saving = false;
    }
  }
  async writePrepared(session, prepared) {
    const { url, body, headers } = prepared;
    const original = this.document;
    let response = await session.client.put(url, { headers, body });
    if (response.status === 412) {
      // Do not reuse this validator, including on exit if the read fails.
      this.needsValidatorRefresh = true;
      this.prepared = null;
      const latest = await session.client.get(url, {
        cache: 'reload',
        headers: { Accept: 'text/turtle' }
      });
      if (latest.status !== 404) {
        requireOk(latest);
        const source = await latest.text();
        const etag = latest.headers.get('ETag');
        if (sameGraph(source, body, url)) {
          // A lost response or overlapping save already applied this edit.
          response = latest;
        }
        else if (!original.missing && !prepared.discardsRetiredSnapshot &&
            strongETag(etag) && etag !== original.etag &&
            sameGraph(source, original.graph.write(), url)) {
          // Only the validator changed. Retry once with that validator.
          response = await session.client.put(url, {
            headers: { ...headers, 'If-Match': etag },
            body
          });
        }
      }
    }
    if (response.status === 412) {
      this.conflict = true;
      this.reviewedDocument = null;
      this.prepared = null;
      this.dirty = true;
      await this.persist();
      throw conflictError();
    }
    requireOk(response);
    this.document = {
      ...prepared.draft,
      missing: false,
      etag: response.headers.get('ETag'),
      digest: await graphDigest(prepared.draft.graph)
    };
    this.baseDigest = this.document.digest;
    this.baseETag = this.document.etag;
    this.baseSnapshot = prepared.snapshot;
    this.needsValidatorRefresh = !strongETag(this.document.etag);
    this.dirty = !sameWorkspace(prepared.snapshot, this.snapshot);
    await this.persist();
    await this.prepare();
    return !this.dirty;
  }
  attemptExit(session, url) {
    if (
      !this.dirty ||
      this.skipExit ||
      this.saving ||
      this.prepared?.discardsRetiredSnapshot
    ) {
      return;
    }
    let result = 'unconfirmed';
    try {
      this.checkTarget(session, url);
      const prepared = this.prepared;
      if (new TextEncoder().encode(prepared.body).byteLength > 60000) {
        throw new Error('workspace-state: Too large for a background save.');
      }
      session
        .perform(
          () =>
            session.client.put(url, {
              headers: prepared.headers,
              body: prepared.body,
              keepalive: true
            }),
          { interactive: false }
        )
        .catch(() => {});
    }
    catch (error) {
      result = error.message;
    }
    try {
      localStorage.setItem(
        'solid-apps.workspace-exit',
        JSON.stringify({
          owner: this.owner,
          url,
          time: new Date().toISOString(),
          result
        })
      );
    }
    catch {}
  }
}

var template$2 = "<div style=\"display: contents\">\n  <img\n    class=\"swb-launcher-background\"\n    alt=\"\"\n    aria-hidden=\"true\"\n    hidden\n    data-simply-field=\"swb_background\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"src hidden\"\n  />\n</div>\n";

var styles$5 = "@layer page {\n  .swb-launcher .swb-root {\n    --swb-main-padding: 0;\n    --solid-app-header-start: 1.25rem;\n    --solid-app-header-end: calc(var(--solid-title-size) * 0.11 + 2px);\n    --solid-toast-available-width: calc(100vw - 104px);\n    overflow-y: auto;\n    overscroll-behavior: contain;\n  }\n  .swb-launcher .swb-suite-main,\n  .swb-launcher-layout,\n  .swb-saved-apps,\n  .swb-saved-apps > .launcher-frame {\n    display: flex;\n    flex-direction: column;\n    flex: 1 0 auto;\n  }\n  .swb-launcher .swb-suite-main {\n    overflow: visible;\n  }\n  .swb-launcher .swb-suite-header:not([data-muze-solid-ui-content-view]) {\n    position: relative;\n    inset: auto;\n    display: block;\n    background: var(--swb-header-background, transparent);\n  }\n  /* A wallpaper runs behind the title and the home screens together.\n   * Frost the shortcut panels only, leaving the photograph continuous. */\n  .swb-launcher .swb-root:has(.launcher-image)\n    .swb-suite-header:not([data-muze-solid-ui-content-view]) {\n    backdrop-filter: none;\n    box-shadow: none;\n  }\n  .swb-launcher .swb-header-title {\n    min-block-size: 0;\n    padding: 0;\n  }\n  .swb-launcher .solid-corner-button > svg {\n    inline-size: 1.75rem;\n    block-size: 1.75rem;\n  }\n  .swb-launcher .swb-account-button::before { content: none; }\n  .swb-launcher .swb-account-button { block-size: 100%; }\n  .swb-launcher .swb-account-link { justify-content: start; }\n  .swb-workspace-menu {\n    border-block-start: 1px solid var(--solid-divider);\n  }\n  .swb-launcher-background {\n    position: fixed;\n    inset: 0;\n    width: 100%;\n    height: 100%;\n    object-fit: cover;\n    pointer-events: none;\n  }\n  .swb-saved-apps {\n    position: relative;\n  }\n  .swb-launcher .swb-root:has(.launcher-image)\n    :is(.solid-app-context, .swb-header-title, .swb-home-empty,\n        .swb-account-name, .muze-solid-ui-account-status) {\n    color: white;\n    text-shadow: 0 0 1px black, 0 1px 4px black;\n  }\n  .swb-launcher .swb-root:has(.launcher-image) .muze-solid-ui-account-status svg {\n    filter: drop-shadow(0 1px 1px black) drop-shadow(0 0 1px black);\n  }\n  .swb-launcher .solid-dialog {\n    --solid-title-size: 1.25rem;\n  }\n  .swb-launcher .solid-dialog.solid-form-dialog[open] {\n    display: flex;\n    flex-direction: column;\n  }\n  .swb-launcher .solid-form-dialog .solid-dialog-close {\n    position: relative;\n    inset: auto;\n  }\n  .swb-launcher .solid-form-dialog .solid-panel-header {\n    padding-inline-end: 0;\n  }\n  .swb-launcher .solid-toast { transform: none; }\n  .swb-launcher-layout dialog .solid-toasts {\n    position: static;\n    align-self: end;\n    flex: none;\n    max-inline-size: 100%;\n  }\n  .swb-root:has(.swb-launcher-layout dialog:modal) .swb-suite-account-owner .solid-toasts {\n    display: none;\n  }\n  @media (max-width: 30rem) {\n    .swb-launcher .swb-root:has(.swb-account-name span:not(:empty)) {\n      --solid-app-header-start: 3.75rem;\n    }\n  }\n  @media (max-height: 30rem) and (min-aspect-ratio: 1/1) {\n    .swb-launcher .swb-root {\n      --solid-title-size: 2rem;\n      --solid-app-header-start: 0.5rem;\n    }\n  }\n}\n";

const launcherBackground = {
  templates: { 'swb-background': template$2 },
  styles: { 'swb-background': styles$5 },
  events: {
    swbBackgroundError: {
      target() {
        return this.container.querySelector('.swb-launcher-background');
      },
      type: 'error',
      action: 'swb_backgroundFailed'
    }
  },
  actions: {
    swb_backgroundFailed() {
      this.data.swb_background = { hidden: '', src: null, class: 'launcher-frame' };
    },
    swb_renderBackground() {
      const entry = this.api.activeWorkspace(this.runtime.persistence.snapshot);
      const id = entry.background || '';
      const owner = this.runtime.persistence.owner;
      const selection = owner + '\n' + id;
      if (this.runtime.backgroundSelection === selection) {
        return;
      }
      this.runtime.backgroundSelection = selection;
      const loading = this.actions.swb_showBackground(id, owner);
      this.runtime.backgroundReady = loading.catch((error) => {
        if (this.runtime.backgroundSelection === selection) {
          this.actions.swb_backgroundFailed();
          this.runtime.host.message(new Error(
            error.message + ' Your background choice is retained.', { cause: error }
          ));
        }
      });
    },
    async swb_showBackground(id, owner) {
      const selection = owner + '\n' + id;
      this.data.swb_background = { hidden: '', src: null, class: 'launcher-frame' };
      if (this.runtime.backgroundObjectUrl) {
        URL.revokeObjectURL(this.runtime.backgroundObjectUrl);
        this.runtime.backgroundObjectUrl = null;
      }
      if (!id) {
        return;
      }
      const blob = await this.api.backgrounds.loadBackground(
        id,
        owner,
        this.runtime.host.session
      );
      if (this.runtime.backgroundSelection !== selection) {
        return;
      }
      const url = URL.createObjectURL(blob);
      this.runtime.backgroundObjectUrl = url;
      this.data.swb_background = {
        hidden: null, src: url, class: 'launcher-frame launcher-image'
      };
      // Wait for SimplyFlow to bind the blob URL to the actual wallpaper.
      await this.binding.whenIdle();
      const image = this.container.querySelector('.swb-launcher-background');
      if (image?.src === url) {
        await image.decode();
      }
    },
    async swb_stageBackground(id) {
      this.actions.swb_requireOwner();
      const persistence = this.runtime.persistence;
      const previous = structuredClone(persistence.snapshot);
      const next = structuredClone(previous);
      this.api.activeWorkspace(next).background = id;
      try {
        await persistence.stage(next);
      }
      catch (error) {
        persistence.snapshot = previous;
        throw error;
      }
      this.runtime.workspace.extra.directory = next.directory;
      this.runtime.backgroundSelection = null;
    },
    async swb_syncBackgrounds(session, url) {
      for (const entry of this.runtime.persistence.snapshot.directory.entries) {
        if (this.api.backgrounds.isUpload(entry.background || '')) {
          const uploaded = await this.api.backgrounds.uploadBackground(
            entry.background,
            this.runtime.persistence.owner,
            session,
            url
          );
          const previous = structuredClone(this.runtime.persistence.snapshot);
          const next = structuredClone(previous);
          const target = next.directory.entries.find(
            (item) => item.id === entry.id
          );
          // Selecting another photo while uploading supersedes this one.
          if (target?.background !== entry.background) {
            continue;
          }
          target.background = uploaded;
          try {
            await this.runtime.persistence.stage(next);
          }
          catch (error) {
            this.runtime.persistence.snapshot = previous;
            throw error;
          }
          this.runtime.workspace.extra.directory = next.directory;
        }
      }
      this.actions.swb_renderBackground();
    },
    swb_releaseBackground() {
      this.runtime.backgroundSelection = null;
      if (this.runtime.backgroundObjectUrl) {
        URL.revokeObjectURL(this.runtime.backgroundObjectUrl);
      }
    }
  }
};

var template$1 = "<div style=\"display: contents\">\n</div>\n";

var styles$4 = "@layer page {\n}\n";

const workspaceHome = {
  templates: { 'swb-workspace-home': template$1 },
  styles: { 'swb-workspace-home': styles$4 },
  behaviors: { solidToast: solidToast.behaviors.solidToast },
  commands: {
    // A modal makes the home toast inert. Its copy uses the same notice and
    // dismisses it through the shell, keeping focus inside the open dialog.
    solidDismissToast(button) {
      const previous = this.runtime.solidToastReturn;
      if (button.closest('dialog')?.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
      this.runtime.host.view.actions.solidHideToast();
    },
    swb_workspaceRecovery() {
      return this.actions.swb_openDiagnostics();
    }
  },
  actions: {
    swb_openDiagnostics() {
      return this.actions.solidOpenDialog(
        this.container.querySelector('.swb-diagnostics')
      );
    },
    swb_requireOwner() {
      const selected = this.runtime.host.selectedWebId || '';
      if (selected !== this.runtime.persistence?.owner) {
        throw new Error(
          'launcher: Reopen Workbench for the selected WebID. Your other workspace is retained.'
        );
      }
    },
    swb_defaultSettings() {
      const settings = {};
      for (const key of this.api.workspaceSettingKeys) {
        const name = key.replace(/Resource$/, '');
        settings[key] =
          this.runtime.host.preferences[key] ||
          (key === 'filesRoot'
            ? this.runtime.host.session?.storage[0] || ''
            : this.runtime.host.session
              ? this.runtime.host.resource(name)
              : '');
      }
      return settings;
    },
    async swb_initializeDirectory() {
      const persistence = this.runtime.persistence;
      const next = structuredClone(persistence.snapshot);
      this.api.initializeDirectory(next, this.actions.swb_defaultSettings());
      if (this.runtime.host.session) {
        next.directory.profileStorage = [...this.runtime.host.session.storage];
      }
      const entry = this.api.activeWorkspace(next);
      const claimedWorkspace = persistence.owner && !entry.settings.launcherResource;
      if (persistence.owner) {
        const defaults = this.actions.swb_defaultSettings();
        for (const key of this.api.workspaceSettingKeys) {
          entry.settings[key] ||= defaults[key];
        }
      }
      if (claimedWorkspace) {
        await this.api.backgrounds.adoptAnonymousImages(
          next.directory,
          persistence.owner
        );
      }
      let store = await this.actions.swb_openShortcuts(entry);
      if (claimedWorkspace && entry.settings.launcherResource) {
        const previous = await this.actions.swb_openShortcuts({
          ...entry, settings: { ...entry.settings, launcherResource: '' }
        });
        if (previous.collection.list().length) {
          await this.api.recoverCollection(previous.localKey, store.localKey);
          store = await this.actions.swb_openShortcuts(entry);
        }
      }
      await persistence.stage(next);
      this.runtime.launcherAddScreen = '';
      this.runtime.store = store;
      this.runtime.host.workspaceContext = {
        id: entry.id,
        title: entry.title,
        owner: persistence.owner,
        settings: entry.settings,
        save: (values) => this.actions.swb_saveWorkspaceSettings(values)
      };
      this.runtime.workspace.extra.directory = next.directory;
      this.actions.swb_renderDirectory();
      this.actions.render();
    },
    async swb_openShortcuts(entry) {
      const owner = this.runtime.persistence.owner || 'anonymous';
      const resourceKey = entry.settings.launcherResource || entry.id;
      const store = await this.api.openCollection('launcher', {
        localKey: owner + ':' + resourceKey,
        scalarPredicates: [
          this.api.prefixes.schema + 'name',
          this.api.prefixes.schema + 'url',
          this.api.overridePredicate,
          this.api.shortcutOrderPredicate,
          this.api.launcherGroups.groupPredicate,
          this.api.anonymousPredicate,
          this.api.prefixes.schema + 'image',
          this.api.prefixes.apps + 'iconOverride'
        ]
      });
      if (this.runtime.host.session && entry.settings.launcherResource) {
        try {
          await this.runtime.host.session.perform(
            () =>
              store.service.connect({
                solid: this.runtime.host.session.solid,
                resources: {
                  launcher: { url: entry.settings.launcherResource }
                }
              }),
            { interactive: false }
          );
        }
        catch (error) {
          store.readError = error;
        }
      }
      if (!entry.seeded) {
        const roots = [
          ...new Set([
            ...(this.runtime.host.session?.storage ||
              this.runtime.persistence.snapshot.directory?.profileStorage ||
              []),
            ...entry.storage
          ])
        ];
        for (const root of roots) {
          const url = this.api.launchUrl(
            new URL('../files/', location.href).href,
            { webId: this.runtime.host.session?.webId, resource: root }
          );
          if (
            !store.collection
              .list()
              .some(
                (node) =>
                  this.api.idOf(
                    this.api.valueAt(node, this.api.prefixes.schema + 'url')
                  ) === url
              )
          ) {
            await store.collection.create({
              id: 'urn:uuid:' + crypto.randomUUID(),
              a: this.api.prefixes.schema + 'SoftwareApplication',
              schema$name:
                'Files · ' +
                (new URL(root).pathname.split('/').filter(Boolean).at(-1) ||
                  new URL(root).hostname),
              schema$url: { id: url },
              schema$image: {
                id: new URL('../files/icon.svg', location.href).href
              }
            });
          }
        }
        // An anonymous start cannot yet discover profile storage locations.
        entry.seeded = roots.length > 0;
      }
      store.resourceUrl = entry.settings.launcherResource;
      return store;
    },
    swb_renderDirectory() {
      const snapshot = this.runtime.persistence.snapshot;
      const entry = this.api.activeWorkspace(snapshot);
      this.data.swb_workspaceTitle = entry.title;
      document.title = entry.title.trim() || 'Solid Workbench';
      const account = this.runtime.host.view;
      account.runtime.workbench = this;
      account.data.muzeSolidUiContext = entry.title === 'Solid Workbench'
        ? 'Workspace' : 'Solid Workbench';
      account.data.muzeSolidUiTitle = entry.title;
      account.data.swb_workspaceMenuVisibility = {
        hidden: snapshot.directory.entries.length > 1 ? null : ''
      };
      account.data.swb_workspaceMenu = snapshot.directory.entries.map(
        (item) => ({
          id: item.id,
          title: item.title,
          attributes: {
            'aria-current': item.id === entry.id ? 'true' : null,
            'aria-label':
              (item.id === entry.id
                ? 'Current workspace: '
                : 'Switch to workspace: ') + item.title,
            disabled: item.id === entry.id ? '' : null
          }
        })
      );
      this.runtime.preferencesRevision =
        (this.runtime.preferencesRevision || 0) + 1;
      this.actions.swb_renderBackground();
    },
    async swb_saveWorkspaceSettings(values, storage) {
      this.actions.swb_requireOwner();
      const next = structuredClone(this.runtime.persistence.snapshot);
      const entry = this.api.activeWorkspace(next);
      for (const [key, value] of Object.entries(values)) {
        if (!this.api.workspaceSettingKeys.includes(key)) {
          throw new Error('launcher: Unsupported workspace setting.');
        }
        entry.settings[key] = value ? this.api.httpUrl(value) : '';
      }
      if (storage) {
        entry.storage = storage;
        entry.seeded = false;
      }
      this.api.validateDirectory(next.directory);
      await this.runtime.persistence.stage(next);
      this.runtime.workspace.extra.directory = next.directory;
      this.runtime.host.workspaceContext.settings = entry.settings;
      this.actions.swb_renderDirectory();
      return entry.settings;
    },
    async swb_switchWorkspace(id) {
      this.actions.swb_requireOwner();
      const persistence = this.runtime.persistence;
      if (persistence.snapshot.directory.active === id) {
        return;
      }
      this.actions.workspaceMessage('Saving current workspace on this device…');
      await this.runtime.workspace.checkpoint();
      await persistence.work;
      const previous = structuredClone(persistence.snapshot);
      const next = this.api.selectWorkspace(structuredClone(previous), id);
      const entry = this.api.activeWorkspace(next);
      const store = await this.actions.swb_openShortcuts(entry);
      await this.runtime.workspace.prepareViewsForClose();
      try {
        await persistence.stage(next, {});
      }
      catch (error) {
        persistence.snapshot = previous;
        throw error;
      }
      await this.runtime.workspace.closeApps();
      this.runtime.launcherAddScreen = '';
      this.runtime.store = store;
      this.actions.createWorkspace();
      this.runtime.host.workspaceContext = {
        id,
        title: entry.title,
        owner: persistence.owner,
        settings: entry.settings,
        save: (values) => this.actions.swb_saveWorkspaceSettings(values)
      };
      this.actions.render();
      this.actions.swb_renderDirectory();
      this.container.querySelector('.muze-solid-launcher-screens')
        .scrollTo({ left: 0, behavior: 'instant' });
      this.runtime.workspace.restore();
      this.actions.workspaceMessage(
        'Opened ' + entry.title + '. Changes are saved on this device.'
      );
      this.runtime.host.view.container
        .querySelector('.ds-panels-title')
        ?.focus();
    },
    swb_contextFor(record) {
      const url = new URL(record.entry.url);
      let keys = [];
      for (const [app, settings] of [
        ['people', ['contactsResource']],
        ['files', ['filesRoot']],
        [
          'profile',
          this.api.readFragmentRoute(record.entry.url, ['contact']).values
            .contact
            ? ['contactsResource']
            : []
        ]
      ]) {
        const expected = new URL('../' + app + '/', location.href);
        if (
          url.origin === expected.origin &&
          url.pathname === expected.pathname
        ) {
          keys = settings;
        }
      }
      const snapshot = this.runtime.persistence.snapshot;
      const active = this.api.activeWorkspace(snapshot);
      const identity =
        this.api.parseLaunchUrl(record.entry.url).context.webId || '';
      if (!keys.length || identity !== this.runtime.persistence.owner) {
        return null;
      }
      return {
        id: active.id,
        title: active.title,
        owner: this.runtime.persistence.owner,
        settings: Object.fromEntries(
          keys.map((key) => [key, active.settings[key] || ''])
        )
      };
    },
    async swb_saveAppPreferences(record, input) {
      const context = this.actions.swb_contextFor(record);
      if (
        !context ||
        !input ||
        input.id !== context.id ||
        !input.values ||
        Object.keys(input.values).some(
          (key) => !Object.hasOwn(context.settings, key)
        )
      ) {
        throw new Error(
          'launcher: App cannot change these workspace settings.'
        );
      }
      await this.actions.swb_saveWorkspaceSettings(input.values);
      return this.actions.swb_contextFor(record).settings;
    }
  }
};

// The shared header owns the menu DOM; workspace policy stays in Workbench.
const workspaceMenu = {
  commands: {
    swb_switchWorkspace(button, id) {
      button.closest('[popover]').hidePopover();
      const workbench = this.runtime.workbench;
      return workbench.actions.workspaceOperation(() =>
        workbench.actions.swb_switchWorkspace(id)
      );
    }
  }
};

var styles$3 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .swb-managed-workspace {\n    --swb-workspace-space-small: var(--ds-space-d2);\n    --swb-workspace-space: var(--ds-space);\n  }\n}\n\n@layer page {\n  .swb-workspace-entry {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: var(--swb-workspace-space-small);\n    margin-block: var(--swb-workspace-space-small);\n  }\n  .swb-workspace-label {\n    flex: 1 1 15rem;\n    min-width: 0;\n    overflow-wrap: anywhere;\n  }\n  .swb-workspace-permission {\n    display: inline-block;\n    width: auto;\n    margin-inline-end: 0.4rem;\n  }\n  .swb-workspace-status {\n    overflow-wrap: anywhere;\n  }\n  .swb-workspace-source {\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n    max-height: 20rem;\n    overflow-y: auto;\n  }\n  .muze-solid-launcher-workspace-apps {\n    margin-block: var(--swb-workspace-space);\n  }\n}\n";

var sourceLauncherWorkspace = "<div style=\"display: contents\">\n  <section class=\"swb-managed-workspace\">\n    <h2>Workspace</h2>\n    <p class=\"swb-muted\">\n      Apps opened here belong to this workspace. Allow popups to restore several\n      apps. Participating apps share restoration state with Solid Workbench.\n    </p>\n    <div class=\"swb-actions\">\n      <button\n        class=\"solid-button ds-button\"\n        data-simply-command=\"restoreWorkspace\"\n      >\n        Restore apps\n      </button>\n      <button\n        class=\"solid-button ds-button\"\n        data-simply-command=\"saveWorkspace\"\n        data-simply-field=\"workspaceButtons\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        Save to Pod\n      </button>\n      <button\n        class=\"solid-button ds-button ds-button-primary solid-button-primary\"\n        data-simply-command=\"closeWorkspace\"\n        data-simply-field=\"workspaceButtons\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        Save &amp; close workspace\n      </button>\n      <button\n        class=\"solid-button ds-button\"\n        data-simply-command=\"closeLocally\"\n        data-simply-field=\"workspaceButtons\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        Close locally\n      </button>\n    </div>\n    <p\n      class=\"swb-workspace-status\"\n      role=\"status\"\n      data-simply-field=\"workspaceMessage\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <section\n      hidden\n      data-simply-field=\"conflictAction\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <p>\n        Your local workspace and the Pod version differ. Both have been\n        retained.\n      </p>\n      <button\n        class=\"solid-button ds-button\"\n        data-simply-command=\"reviewConflict\"\n        data-simply-field=\"workspaceButtons\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"disabled\"\n      >\n        Review Pod conflict\n      </button>\n      <div\n        hidden\n        data-simply-field=\"conflictReview\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        <details>\n          <summary>Local workspace</summary>\n          <pre\n            class=\"swb-workspace-source\"\n            data-simply-field=\"localVersion\"\n            data-simply-transform=\"escape_html\"\n          ></pre>\n        </details>\n        <details>\n          <summary>Pod workspace</summary>\n          <pre\n            class=\"swb-workspace-source\"\n            data-simply-field=\"podVersion\"\n            data-simply-transform=\"escape_html\"\n          ></pre>\n        </details>\n        <p>\n          Keeping local replaces the reviewed Pod workspace. Using the Pod\n          version closes managed apps and replaces this local session, including\n          its drafts. Saved app data is unchanged.\n        </p>\n        <div class=\"swb-actions\">\n          <button\n            class=\"solid-button ds-button\"\n            data-simply-command=\"keepLocalWorkspace\"\n            data-simply-field=\"workspaceButtons\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"disabled\"\n          >\n            Keep local and save to Pod\n          </button>\n          <button\n            class=\"solid-button ds-button\"\n            data-simply-command=\"usePodWorkspace\"\n            data-simply-field=\"workspaceButtons\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"disabled\"\n          >\n            Use Pod version and reopen apps\n          </button>\n        </div>\n      </div>\n    </section>\n    <details class=\"muze-solid-launcher-workspace-apps\">\n      <summary>Open apps and permissions</summary>\n      <ul class=\"swb-person-list\" data-simply-list=\"workspaceEntries\">\n        <template\n          ><li class=\"swb-list-item swb-workspace-entry\">\n            <span\n              class=\"swb-workspace-label\"\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              class=\"swb-muted\"\n              data-simply-field=\"status\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <button\n              class=\"solid-button ds-button swb-list-action\"\n              data-simply-command=\"restoreInstance\"\n              data-simply-value=\":value.id\"\n            >\n              Open / focus\n            </button>\n            <button\n              class=\"solid-button ds-button swb-list-action\"\n              data-simply-command=\"closeInstance\"\n              data-simply-value=\":value.id\"\n            >\n              Close / remove\n            </button>\n          </li></template\n        >\n      </ul>\n    </details>\n  </section>\n</div>\n";

const workspaceControls = {
  styles: { 'swb-workspace': styles$3 },
  templates: { 'launcher-workspace': sourceLauncherWorkspace },
  commands: {
    workspaceChanged(element) {
      return this.actions.setResource(element.value);
    },
    restoreWorkspace(...values) {
      return this.actions.handleRestoreWorkspace(...values);
    },
    restoreInstance(_element, id) {
      return this.actions.handleRestoreInstance(id);
    },
    closeInstance(_element, id) {
      return this.actions.handleCloseInstance(id);
    },
    saveWorkspace(...values) {
      return this.actions.handleSaveWorkspace(...values);
    },
    closeWorkspace(...values) {
      return this.actions.handleCloseWorkspace(...values);
    },
    reviewConflict(...values) {
      return this.actions.handleReviewConflict(...values);
    },
    keepLocalWorkspace(...values) {
      return this.actions.handleKeepLocalWorkspace(...values);
    },
    usePodWorkspace(...values) {
      return this.actions.handleUsePodWorkspace(...values);
    },
    closeLocally(...values) {
      return this.actions.handleCloseLocally(...values);
    }
  },
  actions: {
    swb_preferredProvider(capability) {
      if (!this.runtime.host.selectedWebId) {
        return;
      }
      const key = Object.keys(this.api.providerCapabilities).find(
        (key) => this.api.providerCapabilities[key] === capability
      );
      return key ? this.runtime.host.preferences[key]?.url : undefined;
    },
    workspaceMessage: function (message, remember = false) {
      this.runtime.workspaceError = null;
      // Errors start with their module name for developers; people only
      // need the sentence.
      this.data.workspaceMessage = this.api.readableErrorMessage({ message });
      this.data.conflictAction = {
        hidden: this.runtime.persistence?.conflict ? null : ''
      };
      if (remember) {
        try {
          sessionStorage.setItem(
            'solid-apps.workspace-message',
            JSON.stringify({
              owner: this.runtime.host.session?.webId || '',
              message
            })
          );
        }
        catch {}
      }
    },
    workspaceFailure: function (error) {
      if (!this.runtime.persistence?.reviewedDocument) {
        this.data.conflictReview = { hidden: '' };
      }
      this.actions.workspaceMessage(error.message || String(error), true);
      this.runtime.workspaceError = error;
      if (this.runtime.persistence?.conflict) {
        // The way forward belongs with the message: the toast offers the
        // review, instead of a button placed over the Workbench.
        this.runtime.host.notify(this.data.workspaceMessage, {
          persistent: true,
          action: {
            label: 'review',
            run: () => this.actions.swb_openDiagnostics()
          }
        });
        return;
      }
      this.runtime.host.message(error);
    },
    workspaceOperation: async function (
      operation,
      {
        network = false,
        allowConflict = false,
        message = 'Preparing workspace…'
      } = {}
    ) {
      if (this.runtime.workspaceBusy || this.runtime.settingsSyncing) {
        return;
      }
      this.runtime.workspaceBusy = true;
      this.data.workspaceButtons = { disabled: '' };
      try {
        if (!this.runtime.workspace || !this.runtime.persistence) {
          throw new Error('launcher: Workspace is still loading.');
        }
        if (network && this.runtime.persistence.conflict && !allowConflict) {
          throw new Error(
            'launcher: Your local workspace is saved. Review ' +
              'both versions before saving.'
          );
        }
        this.actions.workspaceMessage(message);
        await (network
          ? this.runtime.host.requireSession().perform(operation)
          : operation());
      }
      catch (error) {
        this.actions.workspaceFailure(error);
      }
      finally {
        this.runtime.workspaceBusy = false;
        this.data.workspaceButtons = { disabled: null };
      }
    },
    renderWorkspace: function () {
      this.data.swb_restoreApps = {
        hidden: this.runtime.workspace.instances.size ? null : ''
      };
      this.data.workspaceEntries = jaqt.from([...this.runtime.workspace.instances.values()])
        .where((record) => !record.embedded)
        .select((record) => ({
          id: record.entry.id,
          label: record.entry.label || record.entry.url,
          status: record.restoreError
            ? 'Needs attention: ' + record.restoreError
            : record.registered
              ? record.ready
                ? 'Connected'
                : 'Restoring'
              : record.win && !record.win.closed
                ? 'Opening'
                : 'Saved'
        }))
        .toArray();
    },
    createWorkspace: function () {
      this.runtime.workspace?.dispose();
      this.runtime.workspace = new this.api.WorkspaceBroker({
        openAccountControls: (record) => {
          const app = new URL(record.entry.url);
          const suiteApps = [
            'people',
            'files',
            'profile',
            'preferences',
            'presenter',
            'viewer',
            'documents'
          ];
          const allowed = suiteApps.some((name) => {
            const trusted = new URL('../' + name + '/', location.href);
            return (
              app.origin === trusted.origin && app.pathname === trusted.pathname
            );
          });
          if (!allowed) {
            throw new Error('launcher: Account controls are not granted.');
          }
          window.focus();
          return this.runtime.host.view.commands.call('connectDialog');
        },
        getContext: (record) => this.actions.swb_contextFor(record),
        editPreferences: (record, input) =>
          this.actions.swb_editPreferences(record, input),
        savePreferences: (record, input) =>
          this.actions.swb_saveAppPreferences(record, input),
        resolveProvider: (capability) =>
          this.actions.swb_preferredProvider(capability),
        embeddedProviders: [
          ...['noteBodyProvider', 'pdfViewProvider'].map((key) => ({
            url: new URL('../documents/', location.href).href,
            capability: this.api.providerCapabilities[key]
          })),
          ...['textViewProvider', 'textCreateProvider', 'textEditProvider'].map(
            (key) => ({
              url: new URL('../viewer/', location.href).href,
              capability: this.api.providerCapabilities[key]
            })
          ),
          {
            url: new URL('../profile/', location.href).href,
            capability: this.api.editProfileCapability
          },
          {
            url: new URL('../files/', location.href).href,
            capability: this.api.browseCapability
          },
          {
            url: new URL('../preferences/', location.href).href,
            capability: this.api.editPreferencesCapability
          },
          {
            url: new URL('../people/', location.href).href,
            capability: this.api.selectRecipientCapability
          },
          {
            url: new URL('../viewer/', location.href).href,
            capability: this.api.viewResourceCapability
          }
        ],
        snapshot: this.runtime.persistence.snapshot,
        keys: this.runtime.persistence.keys,
        onMessage: (...args) => this.actions.workspaceNotice(...args),
        onChange: (...args) => this.actions.stageWorkspace(...args)
      });
      this.runtime.host.capabilityBroker = this.runtime.workspace;
      this.runtime.workspace.presentation =
        this.runtime.host.preferences.launchTarget;
      this.data.resource =
        this.runtime.persistence.snapshot.launcher?.resource || '';
      this.actions.renderWorkspace();
    },
    preparePod: async function ({ forWrite = false } = {}) {
      const session = this.runtime.host.requireSession();
      const url = this.runtime.host.resource('workspace');
      if (
        this.runtime.persistence.session !== session ||
        this.runtime.persistence.url !== url ||
        !this.runtime.persistence.document ||
        (!this.runtime.persistence.prepared &&
          !this.runtime.persistence.conflict)
      ) {
        await this.runtime.persistence.bind(session, url, { forWrite });
        if (
          ![...this.runtime.workspace.instances.values()].some(
            (record) => record.win
          )
        ) {
          this.actions.createWorkspace();
        }
      }
      return { session, url };
    },
    saveWorkspace: async function (close = false, { syncing = false } = {}) {
      this.actions.workspaceMessage('Collecting the latest app state…');
      await this.runtime.workspace.checkpoint();
      const { session, url } = await this.actions.preparePod({
        forWrite: true
      });
      this.actions.workspaceMessage(
        'Saving workspace to your Pod… Complete sign-in if requested.'
      );
      await this.actions.swb_syncBackgrounds(session, url);
      for (const entry of this.runtime.persistence.snapshot.directory
        ?.entries || []) {
        const store =
          entry.id === this.runtime.persistence.snapshot.directory.active
            ? this.runtime.store
            : await this.actions.swb_openShortcuts(entry);
        if (store.resourceUrl) {
          await store.connect(session, store.resourceUrl);
        }
      }
      this.actions.render();
      if (!(await this.runtime.persistence.save(session, url))) {
        if (syncing) {
          // A newer selection is already local. Checkpoint it next.
          this.actions.swb_queueSettingsSync();
          return;
        }
        throw new Error(
          'launcher: State changed during saving. Save again before closing.'
        );
      }
      this.actions.workspaceMessage('Workspace saved to your Solid Pod.', true);
      if (close) {
        this.runtime.persistence.skipExit = true;
        await this.runtime.workspace.closeApps();
        this.actions.renderWorkspace();
        this.runtime.host.message('Workspace saved and managed apps closed.');
        this.actions.workspaceMessage(
          'Workspace saved and managed apps closed. You can close this tab.',
          true
        );
        window.close();
      }
    },
    attemptExit: function () {
      if (
        this.runtime.exitAttempted ||
        !this.runtime.persistence ||
        !this.runtime.host.session
      ) {
        return;
      }
      this.runtime.exitAttempted = true;
      this.runtime.persistence.attemptExit(
        this.runtime.host.session,
        this.runtime.host.resource('workspace')
      );
    },
    handleRestoreWorkspace() {
      this.runtime.workspace?.restore();
    },
    handleRestoreInstance(id) {
      const record = this.runtime.workspace.instances.get(id);
      this.runtime.workspace.open(record.entry.url, { id });
    },
    handleCloseInstance(id) {
      this.runtime.host.run(() => this.runtime.workspace.remove(id));
    },
    handleSaveWorkspace() {
      this.actions.workspaceOperation(() => this.actions.saveWorkspace(), {
        network: true
      });
    },
    handleCloseWorkspace() {
      this.actions.workspaceOperation(() => this.actions.saveWorkspace(true), {
        network: true
      });
    },
    handleReviewConflict() {
      this.actions.workspaceOperation(
        async () => {
          const { local, remote } =
            await this.runtime.persistence.reviewConflict(
              this.runtime.host.requireSession(),
              this.runtime.host.resource('workspace')
            );
          if (!this.runtime.persistence.conflict) {
            this.data.conflictReview = { hidden: '' };
            this.actions.workspaceMessage(
              'Latest Pod version loaded. You can retry Save & close.',
              true
            );
            return;
          }
          this.data.localVersion = JSON.stringify(local, null, 2);
          this.data.podVersion = JSON.stringify(remote, null, 2);
          this.data.conflictReview = { hidden: null };
          this.actions.workspaceMessage(
            'Review both versions, then choose which workspace to keep.'
          );
        },
        {
          network: true,
          allowConflict: true,
          message: 'Reading the latest Pod version…'
        }
      );
    },
    handleKeepLocalWorkspace() {
      this.actions.workspaceOperation(
        async () => {
          await this.runtime.persistence.resolveConflict(
            this.runtime.host.requireSession(),
            this.runtime.host.resource('workspace'),
            'local'
          );
          this.data.conflictReview = { hidden: '' };
          await this.actions.saveWorkspace();
        },
        { network: true, allowConflict: true }
      );
    },
    handleUsePodWorkspace() {
      this.actions.workspaceOperation(async () => {
        await this.runtime.workspace.prepareViewsForClose();
        this.runtime.workspace.closing = true;
        try {
          await this.runtime.persistence.resolveConflict(
            this.runtime.host.requireSession(),
            this.runtime.host.resource('workspace'),
            'pod'
          );
        }
        catch (error) {
          this.runtime.workspace.closing = false;
          throw error;
        }
        await this.runtime.workspace.closeApps();
        this.actions.createWorkspace();
        this.data.conflictReview = { hidden: '' };
        this.runtime.workspace.restore();
        this.actions.workspaceMessage(
          'Using the Pod workspace. Restore apps if popups were blocked.',
          true
        );
      });
    },
    handleCloseLocally() {
      this.actions.workspaceOperation(async () => {
        await this.runtime.workspace.checkpoint();
        await this.runtime.persistence.work.catch(() => {});
        await this.runtime.persistence.persist();
        this.runtime.persistence.skipExit = true;
        await this.runtime.workspace.closeApps();
        this.actions.renderWorkspace();
        this.runtime.host.message(
          'Locally saved workspace retained; managed apps closed.'
        );
        this.actions.workspaceMessage(
          'Locally saved workspace retained; managed apps closed. ' +
            'You can close this tab.',
          true
        );
        window.close();
      });
    },
    setResource(value) {
      if (this.runtime.workspace) {
        this.runtime.workspace.launcherState.resource = value;
        return this.runtime.host.run(() => this.runtime.workspace.changed());
      }
    },
    workspaceNotice(message) {
      return this.actions.workspaceFailure(new Error(message));
    },
    async stageWorkspace(snapshot, keys) {
      if (this.runtime.workspace?.closing) {
        return;
      }
      await this.runtime.persistence.stage(
        {
          ...snapshot,
          directory: this.runtime.persistence.snapshot.directory
        },
        keys
      );
      this.actions.renderWorkspace();
    }
  }
};

var styles$2 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .swb-launch-profile {\n    --swb-resource-selection-space: var(--ds-space);\n  }\n}\n\n@layer page {\n  .swb-launch-profile {\n    margin-block: var(--swb-resource-selection-space);\n  }\n}\n";

var sourceLauncherResourceSelection = "<div style=\"display: contents\">\n  <details class=\"swb-launch-profile\">\n    <summary>Open a profile resource</summary>\n    <form\n      class=\"swb-toolbar swb-app-toolbar\"\n      data-simply-command=\"launchProfile\"\n    >\n      <label class=\"solid-label swb-toolbar-label\"\n        >Profile resource URL (optional)<input\n          class=\"solid-control swb-control swb-labeled-control\"\n          name=\"resource\"\n          type=\"url\"\n          placeholder=\"https://example.org/contacts.ttl#alice\"\n          data-simply-field=\"resource\"\n          data-simply-command=\"workspaceChanged\"\n          data-simply-immediate=\"true\" /></label\n      ><label class=\"solid-label swb-toolbar-label\"\n        ><input\n          class=\"solid-choice-input\"\n          type=\"checkbox\"\n          name=\"anonymous\"\n        />\n        Launch anonymously (omit WebID)</label\n      ><button\n        class=\"solid-button ds-button ds-button-primary solid-button-primary swb-toolbar-button\"\n      >\n        Open in Profile\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button swb-toolbar-button\"\n        data-simply-command=\"pickResource\"\n        data-simply-field=\"pickState\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-disabled\"\n      >\n        Choose in Files\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button swb-toolbar-button\"\n        data-simply-command=\"cancelPick\"\n        data-simply-field=\"cancelState\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n        hidden\n      >\n        Cancel selection\n      </button>\n    </form>\n    <p\n      role=\"status\"\n      data-simply-field=\"pickerMessage\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p class=\"swb-muted\">\n      Uses your connected WebID unless anonymous is selected.\n    </p>\n  </details>\n</div>\n";

const resourceSelection = {
  styles: { 'swb-resource-selection': styles$2 },
  templates: { 'launcher-resource-selection': sourceLauncherResourceSelection },
  commands: {
    pickResource(...values) {
      return this.actions.handlePickResource(...values);
    },
    cancelPick(...values) {
      return this.actions.handleCancelPick(...values);
    },
    launchProfile(form) {
      const resource = form.elements.resource.value;
      const anonymous = form.elements.anonymous.checked;
      return this.runtime.host.run(() =>
        this.actions.openProfile(resource, anonymous)
      );
    }
  },
  actions: {
    handlePickResource() {
      if (this.runtime.selection) {
        return;
      }
      this.runtime.host.run(async () => {
        this.runtime.selection = new AbortController();
        // Keep the invoking control focusable for native dialog focus return.
        // The selection guard above prevents duplicate invocations.
        this.data.pickState = { 'aria-disabled': 'true' };
        this.data.cancelState = { hidden: null };
        this.data.pickerMessage = 'Opening resource picker…';
        const workspace = this.runtime.workspace;
        try {
          const target = new URL('../files/', location.href).href;
          const filesUrl = this.runtime.host.session
            ? this.api.launchUrl(target, {
                webId: this.runtime.host.session.webId
              })
            : target;
          const result = await this.runtime.host.muzeSolidUiInvoke(
            this.api.browseCapability,
            filesUrl,
            {},
            'Select a resource'
          );
          if (workspace !== this.runtime.workspace) {
            return;
          }
          this.data.resource = this.api.selectionUrl(result);
          workspace.launcherState.resource = this.data.resource;
          await workspace.changed();
          this.data.pickerMessage =
            'Resource selected. Review the URL before opening.';
        }
        catch (error) {
          this.data.pickerMessage = '';
          throw error;
        }
        finally {
          this.runtime.selection = null;
          this.data.pickState = { 'aria-disabled': 'false' };
          this.data.cancelState = { hidden: '' };
        }
      });
    },
    handleCancelPick() {
      this.runtime.selection?.abort();
      this.runtime.host.view.commands.call('muzeSolidUiCloseCapability');
    },
    openProfile(resource, anonymous) {
      const webId = anonymous ? '' : this.runtime.host.requireSession().webId;
      const target = new URL('../profile/', location.href).href;
      return this.actions.openApplication(
        this.api.launchUrl(target, { webId, resource })
      );
    }
  }
};

const container$1 = function () {
  return this.container;
};

const launcherScreens = {
  events: {
    muzeSolidLauncherScreenScroll: {
      target() {
        return this.container.querySelector('.muze-solid-launcher-screens');
      },
      type: 'scroll',
      action: 'muzeSolidLauncherScrollAvailability'
    },
    muzeSolidLauncherScreenResize: {
      subscribe(notify) {
        const observer = new ResizeObserver(notify);
        observer.observe(
          this.container.querySelector('.muze-solid-launcher-screens')
        );
        return () => observer.disconnect();
      },
      action: 'muzeSolidLauncherScrollAvailability'
    },
    muzeSolidLauncherScreenFocus: {
      target: container$1,
      type: 'focusin',
      action: 'muzeSolidLauncherRevealFocus'
    }
  },
  commands: {
    muzeSolidLauncherPreviousScreen() {
      this.actions.muzeSolidLauncherScrollScreens(-1);
    },
    muzeSolidLauncherNextScreen() {
      this.actions.muzeSolidLauncherScrollScreens(1);
    },
    muzeSolidLauncherMoveHere(button) {
      const id = this.runtime.swbShortcutMoving;
      if (id) {
        const group = button.closest('[data-muze-solid-launcher-screen]')
          .dataset.muzeSolidLauncherScreen;
        this.actions.swbShortcutCancelMove();
        return this.actions.swbMoveShortcut(id, null, false, group);
      }
    },
    muzeSolidLauncherDropOnNewScreen() {
      const id = this.runtime.swbShortcutMoving;
      if (id) {
        this.actions.swbShortcutCancelMove();
        return this.actions.swbMoveShortcut(id, null, false, 'new');
      }
    }
  },
  actions: {
    muzeSolidLauncherScrollAvailability() {
      const scroller = this.container.querySelector(
        '.muze-solid-launcher-screens'
      );
      const offset = Math.abs(scroller.scrollLeft);
      const left = offset > 1;
      const right =
        scroller.scrollWidth - scroller.clientWidth - offset > 1;
      const focused = document.activeElement;
      const command = focused?.dataset?.simplyCommand;
      const focusWillHide =
        (!left && command === 'muzeSolidLauncherPreviousScreen') ||
        (!right && command === 'muzeSolidLauncherNextScreen');
      this.data.muzeSolidLauncherPrevious = { hidden: left ? null : '' };
      this.data.muzeSolidLauncherNext = { hidden: right ? null : '' };
      this.data.muzeSolidLauncherNavigation = {
        hidden: left || right ? null : ''
      };
      if (focusWillHide) {
        const selector = left
          ? '[data-simply-command=muzeSolidLauncherPreviousScreen]'
          : right
            ? '[data-simply-command=muzeSolidLauncherNextScreen]'
            : '.swb-add-shortcut';
        requestAnimationFrame(() => {
          if (
            document.activeElement === focused ||
            document.activeElement === document.body
          ) {
            this.container.querySelector(selector)?.focus();
          }
        });
      }
    },
    muzeSolidLauncherDragScroll() {
      if (
        this.runtime.launcherDragScroll ||
        !this.runtime.swbShortcutDragging
      ) {
        return;
      }
      const step = () => {
        const point = this.runtime.launcherDragPoint;
        if (!point || !this.runtime.swbShortcutDragging) {
          this.runtime.launcherDragScroll = null;
          return;
        }
        const scroller = this.container.querySelector(
          '.muze-solid-launcher-screens'
        );
        const edgeSpeed = (position, size) => {
          const band = Math.min(64, size / 4);
          if (position < band) {
            return -12 * Math.max(0, 1 - position / band);
          }
          if (position > size - band) {
            return 12 * Math.max(0, 1 - (size - position) / band);
          }
          return 0;
        };
        scroller.scrollLeft += edgeSpeed(point.x, innerWidth);
        const page = scroller.closest('.swb-root');
        page.scrollTop += edgeSpeed(point.y, innerHeight);
        this.runtime.launcherDragScroll = requestAnimationFrame(step);
      };
      this.runtime.launcherDragScroll = requestAnimationFrame(step);
    },
    muzeSolidLauncherInitializeScreens() {
      const owner = this;
      const screens = simply.model({ data: [] });
      screens.addEffect(function (input) {
        return simply.effect(() => {
          const shortcuts = owner.runtime.shortcuts.view.current;
          const descriptions = jaqt.from(input.current)
            .orderBy({ order: owner.actions.swbCompareShortcutOrder })
            .toArray();
          const known = new Set(descriptions.map((group) => group.id));
          // Keep unknown group links intact and visible on a recoverable screen.
          for (const row of shortcuts) {
            if (row.group && !known.has(row.group)) {
              descriptions.push({ id: row.group });
              known.add(row.group);
            }
          }
          const rows = [{ id: '' }, ...descriptions];

          return rows.map((group, index) => ({
            ...group,
            attributes: {
              'data-muze-solid-launcher-screen': group.id,
              'aria-label': 'Screen ' + (index + 1),
              class: 'launcher-screen muze-solid-launcher-screen'
            },
            shortcuts: jaqt.from(shortcuts)
              .where((row) => row.group === group.id)
              .toArray(),
            endAttributes: {
              class: 'solid-tool muze-solid-launcher-screen-end'
            }
          }));
        });
      });
      this.runtime.launcherScreens = screens;
      this.runtime.launcherScreenEffect = simply.effect(() => {
        this.data.muzeSolidLauncherScreens = screens.view.current;
        cancelAnimationFrame(this.runtime.launcherScreenLayout);
        this.runtime.launcherScreenLayout = requestAnimationFrame(() => {
          this.runtime.launcherScreenLayout = requestAnimationFrame(() =>
            this.actions.muzeSolidLauncherScrollAvailability()
          );
        });
      });
    },
    async muzeSolidLauncherTrimScreens() {
      const collection = this.runtime.store.collection;
      const subjects = collection.list();
      const occupied = new Set(
        subjects
          .filter((subject) =>
            []
              .concat(subject.a || [])
              .includes(this.api.prefixes.schema + 'SoftwareApplication')
          )
          .map((subject) => this.api.launcherGroups.shortcutGroup(subject))
      );
      const groups = jaqt.from(subjects)
        .select(this.api.launcherGroups.groupDescription)
        .where(Boolean)
        .orderBy({ order: this.actions.swbCompareShortcutOrder })
        .toArray();
      for (const group of groups.reverse()) {
        if (occupied.has(group.id)) {
          break;
        }
        await collection.delete(group.id);
        if (this.runtime.launcherAddScreen === group.id) {
          this.runtime.launcherAddScreen = '';
        }
      }
    },
    async muzeSolidLauncherCreateScreen() {
      this.actions.swb_requireOwner();
      const subject = await this.runtime.store.collection.create(
        this.api.launcherGroups.newGroupData(
          this.runtime.launcherScreens.state.data.length
        )
      );
      this.actions.render();
      return subject.id;
    },
    muzeSolidLauncherScrollScreens(direction) {
      const scroller = this.container.querySelector(
        '.muze-solid-launcher-screens'
      );
      const style = getComputedStyle(scroller);
      const screen = scroller.querySelector('.launcher-screen');
      const step = screen.offsetWidth + parseFloat(style.columnGap);
      scroller.scrollBy({
        left: direction * step * (style.direction === 'rtl' ? -1 : 1),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth'
      });
    },
    muzeSolidLauncherRevealFocus(event) {
      if (event.target.closest('.muze-solid-launcher-screens')) {
        event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  }
};

// The existing SimplyFlow event extension owns registration and cleanup.
const container = function () {
  return this.container;
};

const shortcutMenu = {
  events: {
    swbShortcutContext: {
      target: container,
      type: 'contextmenu',
      action: 'swbShortcutContext'
    },
    swbShortcutPress: {
      target: container,
      type: 'pointerdown',
      action: 'swbShortcutPress'
    },
    swbShortcutMotion: {
      target: container,
      type: 'pointermove',
      action: 'swbShortcutMotion'
    },
    swbShortcutRelease: {
      target: container,
      type: 'pointerup',
      action: 'swbShortcutRelease'
    },
    swbShortcutCancel: {
      target: container,
      type: 'pointercancel',
      action: 'swbShortcutCancelPress'
    },
    swbShortcutKeys: {
      target: container,
      type: 'keydown',
      action: 'swbShortcutKeys'
    },
    swbShortcutDrag: {
      target: container,
      type: 'dragstart',
      action: 'swbShortcutDrag'
    },
    swbShortcutDragOver: {
      target() {
        return this.container.ownerDocument;
      },
      type: 'dragover',
      action: 'swbShortcutDragOver'
    },
    swbShortcutDragLeave: {
      target: container,
      type: 'dragleave',
      action: 'swbShortcutDragLeave'
    },
    swbShortcutMoveFocus: {
      target: container,
      type: 'focusin',
      action: 'swbShortcutMovePreview'
    },
    swbShortcutPointerLeave: {
      target: container,
      type: 'pointerleave',
      action: 'swbShortcutPointerLeave'
    },
    swbShortcutDrop: {
      target: container,
      type: 'drop',
      action: 'swbShortcutDrop'
    },
    swbShortcutDragEnd: {
      target: container,
      type: 'dragend',
      action: 'swbShortcutDragEnd'
    }
  },
  commands: {
    swbShortcutAdd() {
      // The floating action adds to the screen occupying the largest visible area.
      const viewport = this.container
        .querySelector('.muze-solid-launcher-screens')
        .getBoundingClientRect();
      let selected = '';
      let largest = -1;
      for (const screen of this.container.querySelectorAll(
        '[data-muze-solid-launcher-screen]:not([hidden])'
      )) {
        const rect = screen.getBoundingClientRect();
        const visible = Math.max(
          0,
          Math.min(rect.right, viewport.right) -
            Math.max(rect.left, viewport.left)
        );
        if (
          visible > largest &&
          screen.dataset.muzeSolidLauncherScreen !== 'new'
        ) {
          selected = screen.dataset.muzeSolidLauncherScreen;
          largest = visible;
        }
      }
      this.actions.swbShortcutCancelMove();
      this.runtime.launcherAddScreen = selected;
      return this.commands.call('muzeSolidCatalogOpen');
    },
    swbShortcutMoveEarlier(button, id) {
      return this.actions.swbShortcutStep(button, id, -1);
    },
    swbShortcutMoveLater(button, id) {
      return this.actions.swbShortcutStep(button, id, 1);
    },
    swbShortcutMoveTo(button, id) {
      this.actions.swbShortcutCloseMenu(button);
      this.runtime.swbShortcutMoving = id;
      this.data.muzeSolidLauncherDropScreen = {
        hidden: null,
        'aria-label':
          'Screen ' + (this.data.muzeSolidLauncherScreens.length + 1)
      };
      this.data.muzeSolidLauncherDragScreens = {
        class:
          'launcher muze-solid-launcher-screens muze-solid-launcher-screens-moving'
      };
      this.runtime.host.notify(
        'Choose a shortcut or a screen’s Move here control. Escape cancels.'
      );
    },
    async swbShortcutDelete(button, id) {
      this.actions.swbShortcutCloseMenu(button);
      await this.actions.handleRemove(id);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const next =
        this.container.querySelector('.swb-shortcut-link') ||
        this.container.querySelector('.swb-add-shortcut');
      next?.focus();
    }
  },
  actions: {
    swbShortcutRelease() {
      const link = this.runtime.swbShortcutHeldLink;
      this.runtime.swbShortcutHeldLink = null;
      this.actions.swbShortcutCancelPress();
      if (link?.isConnected) {
        // Native popover light-dismiss may run after the pointer release that
        // ended a hold outside the newly opened menu. Restore it afterward.
        requestAnimationFrame(() => {
          if (link.isConnected) {
            this.actions.swbShortcutShowMenu(link);
          }
        });
      }
    },
    swbShortcutCancelPress() {
      clearTimeout(this.runtime.swbShortcutPress?.timer);
      this.runtime.swbShortcutPress = null;
    },
    swbShortcutPress(event) {
      const link = event.target.closest('.swb-shortcut-link');
      if (!link || event.button !== 0) {
        return;
      }
      this.actions.swbShortcutCancelPress();
      const press = { x: event.clientX, y: event.clientY };
      press.timer = setTimeout(() => {
        if (!link.isConnected || this.runtime.swbShortcutPress !== press) {
          return;
        }
        this.runtime.swbShortcutIgnoreClickUntil = Date.now() + 1200;
        this.runtime.swbShortcutHeldLink = link;
        this.actions.swbShortcutShowMenu(link);
      }, 550);
      this.runtime.swbShortcutPress = press;
    },
    swbShortcutMotion(event) {
      this.actions.swbShortcutMovePreview(event);
      const press = this.runtime.swbShortcutPress;
      if (
        press &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10
      ) {
        this.actions.swbShortcutCancelPress();
      }
    },
    swbShortcutContext(event) {
      const link = event.target.closest('.swb-shortcut-link');
      if (link) {
        event.preventDefault();
        this.actions.swbShortcutCancelPress();
        this.runtime.swbShortcutHeldLink = link;
        this.actions.swbShortcutShowMenu(link);
      }
    },
    swbShortcutShowMenu(link) {
      const shortcut = link.closest('[data-swb-shortcut]');
      const menu = shortcut.querySelector('[popover]');
      menu.showPopover();
      const row = this.data.shortcuts.find(
        (item) => item.id === shortcut.dataset.swbShortcut
      );
      row.menuPlacement = {
        style: this.actions.solidToolbarPlacement(
          menu,
          link.getBoundingClientRect()
        )
      };
      menu.querySelector('button').focus();
    },
    swbShortcutCloseMenu(button) {
      const shortcut = button.closest('[data-swb-shortcut]');
      shortcut.querySelector('[popover]').hidePopover();
      shortcut.querySelector('.swb-shortcut-link').focus();
    },
    swbShortcutKeys(event) {
      const link = event.target.closest('.swb-shortcut-link');
      if (
        link &&
        (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
      ) {
        event.preventDefault();
        this.actions.swbShortcutShowMenu(link);
        return;
      }
      if (event.key === 'Escape' && this.runtime.swbShortcutMoving) {
        this.actions.swbShortcutCancelMove();
        this.runtime.host.notify('Move cancelled.');
      }
      const menu = event.target.closest('.swb-shortcut-menu');
      if (!menu) {
        return;
      }
      if (event.key === 'Tab') {
        // Leave the composite menu using the browser's normal Tab order.
        this.actions.swbShortcutCloseMenu(event.target);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        this.actions.swbShortcutCloseMenu(event.target);
        return;
      }
      const buttons = [...menu.querySelectorAll('button:not(:disabled)')];
      const index = buttons.indexOf(event.target);
      let next;
      if (event.key === 'ArrowDown') {
        next = (index + 1) % buttons.length;
      }
      if (event.key === 'ArrowUp') {
        next = (index + buttons.length - 1) % buttons.length;
      }
      if (event.key === 'Home') {
        next = 0;
      }
      if (event.key === 'End') {
        next = buttons.length - 1;
      }
      if (next !== undefined) {
        event.preventDefault();
        buttons[next].focus();
      }
    },
    swbShortcutDrag(event) {
      const link = event.target.closest('.swb-shortcut-link');
      if (!link) {
        return;
      }
      this.actions.swbShortcutCancelPress();
      this.runtime.swbShortcutDragging = link.closest(
        '[data-swb-shortcut]'
      ).dataset.swbShortcut;
      this.data.muzeSolidLauncherDragScreens = {
        class:
          'launcher muze-solid-launcher-screens muze-solid-launcher-screens-dragging'
      };
      this.data.muzeSolidLauncherDropScreen = {
        hidden: null,
        'aria-label':
          'Screen ' + (this.data.muzeSolidLauncherScreens.length + 1)
      };
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(
        'text/plain',
        this.runtime.swbShortcutDragging
      );
    },
    swbShortcutDragOver(event) {
      this.runtime.launcherDragPoint = { x: event.clientX, y: event.clientY };
      this.actions.muzeSolidLauncherDragScroll();
      const target = this.actions.swbShortcutDestination(event.target);
      const internal = this.runtime.swbShortcutDragging;
      const external = this.container.contains(event.target) &&
        event.dataTransfer.types.some((type) =>
          type === 'text/uri-list' || type === 'text/plain'
        );
      this.actions.swbShortcutPreview(target, external && !internal);
      if ((internal || external) && target) {
        event.preventDefault();
        event.dataTransfer.dropEffect = internal ? 'move' : 'copy';
      }
    },
    swbShortcutDragLeave(event) {
      if (!this.runtime.swbShortcutDragging &&
          !this.actions.swbShortcutDestination(event.relatedTarget)) {
        this.actions.swbShortcutClearPreview();
      }
    },
    swbShortcutMovePreview(event) {
      if (this.runtime.swbShortcutMoving) {
        this.actions.swbShortcutPreview(
          this.actions.swbShortcutDestination(event.target)
        );
      }
    },
    swbShortcutPointerLeave() {
      if (!this.runtime.swbShortcutDragging) {
        this.actions.swbShortcutClearPreview();
      }
    },
    swbShortcutClearPreview() {
      clearTimeout(this.runtime.shortcutPreviewTimer);
      this.runtime.shortcutPreviewTarget = '';
      this.runtime.shortcuts.state.options.insertBefore = '';
    },
    swbShortcutCancelMove() {
      this.runtime.swbShortcutMoving = null;
      this.data.muzeSolidLauncherDropScreen = { hidden: '' };
      this.data.muzeSolidLauncherDragScreens = {
        class: 'launcher muze-solid-launcher-screens'
      };
      this.actions.swbShortcutClearPreview();
    },
    swbShortcutDestination(element) {
      const shortcut = element?.closest?.('[data-swb-shortcut]');
      if (shortcut) {
        return shortcut.dataset.swbShortcut;
      }
      const end = element?.closest?.('.muze-solid-launcher-screen-end');
      const screen = element?.closest?.('[data-muze-solid-launcher-screen]');
      if (end || screen) {
        const id = (end || screen).closest('[data-muze-solid-launcher-screen]')
          .dataset.muzeSolidLauncherScreen;
        return 'end:' + id;
      }
      return '';
    },
    swbShortcutPreview(target = '', external = false) {
      const moving =
        this.runtime.swbShortcutDragging || this.runtime.swbShortcutMoving;
      const destination = (moving || external) && target !== moving
        ? target : '';
      if (!this.runtime.swbShortcutDragging) {
        this.runtime.shortcuts.state.options.insertBefore = destination;
        return;
      }
      if (this.runtime.shortcutPreviewTarget === destination) {
        return;
      }
      clearTimeout(this.runtime.shortcutPreviewTimer);
      this.runtime.shortcutPreviewTarget = destination;
      // Native dragleave fires between child nodes as well as whole screens.
      // Wait for a stable successor instead of flashing an intermediate slot.
      this.runtime.shortcutPreviewTimer = setTimeout(() => {
        this.runtime.shortcuts.state.options.insertBefore = destination;
      }, 100);
    },
    swbShortcutDrop(event) {
      const target = this.actions.swbShortcutDestination(event.target);
      const id = this.runtime.swbShortcutDragging;
      if (!target) {
        return;
      }
      if (!id) {
        const url = this.api.shortcutMetadata.droppedWebUrl(event.dataTransfer);
        this.actions.swbShortcutClearPreview();
        if (!url) {
          return;
        }
        event.preventDefault();
        const destination = target.startsWith('end:')
          ? { group: target.slice(4) }
          : { before: target };
        return this.runtime.host.run(() =>
          this.actions.addShortcut({ url, destination, mode: '' })
        );
      }
      event.preventDefault();
      this.actions.swbShortcutDragEnd();
      return target.startsWith('end:')
        ? this.actions.swbMoveShortcut(id, null, false, target.slice(4))
        : this.actions.swbMoveShortcut(id, target);
    },
    swbShortcutDragEnd() {
      if (!this.runtime.swbShortcutDragging) {
        return;
      }
      cancelAnimationFrame(this.runtime.launcherDragScroll);
      this.runtime.launcherDragScroll = null;
      this.runtime.launcherDragPoint = null;
      this.data.muzeSolidLauncherDragScreens = {
        class: 'launcher muze-solid-launcher-screens'
      };
      this.data.muzeSolidLauncherDropScreen = { hidden: '' };
      this.runtime.swbShortcutDragging = null;
      this.actions.swbShortcutClearPreview();
      this.runtime.swbShortcutIgnoreClickUntil = Date.now() + 300;
    },
    swbShortcutStep(button, id, direction) {
      this.actions.swbShortcutCloseMenu(button);
      const group = this.data.shortcuts.find((row) => row.id === id)?.group;
      const ids = this.data.shortcuts
        .filter((row) => row.group === group)
        .map((row) => row.id);
      const index = ids.indexOf(id);
      const next = index + direction;
      if (next < 0 || next >= ids.length) {
        return;
      }
      return this.actions.swbMoveShortcut(id, ids[next], direction > 0);
    },
    swbMoveShortcut(id, target, after = false, group) {
      return this.runtime.host.run(async () => {
        this.actions.swb_requireOwner();
        if (id === target) {
          return;
        }
        const source = this.data.shortcuts.find((row) => row.id === id);
        const destination = this.data.shortcuts.find(
          (row) => row.id === target
        );
        if (!source || (target !== null && !destination)) {
          throw new Error('launcher: The shortcut changed; choose it again.');
        }
        group ??= destination?.group ?? source.group;
        if (group === 'new') {
          group = await this.actions.muzeSolidLauncherCreateScreen();
        }
        const ids = this.data.shortcuts
          .filter((row) => row.group === group && row.id !== id)
          .map((row) => row.id);
        const position =
          target === null ? ids.length : ids.indexOf(target) + (after ? 1 : 0);
        ids.splice(position, 0, id);
        const subjects = ids.map((key) =>
          this.runtime.store.collection.get(key)
        );
        this.api.launcherGroups.shortcutGroup(
          this.runtime.store.collection.get(id)
        );
        this.api.applyShortcutOrder(subjects);
        this.api.launcherGroups.setShortcutGroup(
          this.runtime.store.collection.get(id),
          group
        );
        // Collection resource writes snapshot the entire shared native graph.
        await this.runtime.store.collection.save(subjects[0]);
        await this.actions.muzeSolidLauncherTrimScreens();
        this.actions.render();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        for (const item of this.container.querySelectorAll(
          '[data-swb-shortcut]'
        )) {
          if (item.dataset.swbShortcut === id) {
            item.querySelector('.swb-shortcut-link').focus();
          }
        }
        this.runtime.host.notify('Shortcut order saved on this device.');
      });
    }
  }
};

var styles$1 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .swb-saved-apps,\n  .muze-solid-launcher-suite-apps {\n    --swb-shortcuts-space: var(--ds-space);\n    --swb-shortcuts-accent: var(--ds-primary);\n    --swb-shortcuts-surface: var(--ds-color-background);\n  }\n}\n\n@layer page {\n  .swb-app-grid {\n    display: grid;\n    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));\n    gap: var(--swb-shortcuts-space);\n  }\n  .swb-app-card {\n    padding: var(--swb-shortcuts-space);\n    border-block-start: 0.25rem solid var(--swb-shortcuts-accent);\n    background: var(--swb-shortcuts-surface);\n  }\n  .swb-app-card-title {\n    margin-block-start: 0;\n  }\n  .swb-app-card-action {\n    margin-bottom: 0;\n  }\n\n  .muze-solid-launcher-navigation, .muze-solid-launcher-screen-list {\n    display: contents;\n  }\n  .swb-saved-apps .launcher {\n    flex: 1 0 auto;\n    padding-block-end: 5rem;\n  }\n  .muze-solid-launcher-chevron {\n    position: fixed;\n  }\n  .swb-shortcut > .swb-muted:empty {\n    display: none;\n  }\n  .swb-shortcut > .swb-muted:not(:empty) {\n    margin: 0;\n    font-size: 0.75rem;\n    overflow: auto;\n  }\n  /* Built-in artwork keeps its own colours, even on a similar tile fill. */\n  .launcher-shortcut-tile img {\n    filter: drop-shadow(0 0 1px black) drop-shadow(0 1px 1px black);\n  }\n  .swb-shortcut-menu {\n    /* Shortcut menus open at the chosen link rather than the account corner. */\n    position: fixed;\n    position-area: none;\n    inset: auto;\n    margin: 0;\n    max-inline-size: calc(100vw - 16px);\n    max-block-size: calc(100dvh - 16px);\n    text-shadow: none;\n  }\n  .muze-solid-launcher-screens-dragging,\n  .muze-solid-launcher-screens-moving {\n    scroll-snap-type: none;\n    --muze-solid-launcher-end-display: inline-flex;\n  }\n  :is(.muze-solid-launcher-screens-dragging,\n      .muze-solid-launcher-screens-moving) .launcher-screen {\n    outline: 2px dashed currentColor;\n    outline-offset: -2px;\n    min-block-size: 8rem;\n  }\n  .muze-solid-launcher-screen-end {\n    display: var(--muze-solid-launcher-end-display, none);\n    min-inline-size: var(--solid-target);\n    min-block-size: var(--solid-target);\n  }\n  .muze-solid-launcher-screens-moving {\n    --muze-solid-launcher-move-label-display: inline;\n  }\n  .muze-solid-launcher-move-label {\n    display: var(--muze-solid-launcher-move-label-display, none);\n  }\n  /* The first screen is also the drop target on an empty workspace. */\n  .swb-saved-apps .launcher-screen:has(.launcher-grid):not(:has(.swb-shortcut)) {\n    background: transparent;\n    border-color: transparent;\n    box-shadow: none;\n    backdrop-filter: none;\n  }\n  .swb-home-empty {\n    position: absolute;\n    inset-block-start: 0.5rem;\n    margin: 0 var(--solid-inset);\n    pointer-events: none;\n  }\n  .swb-add-shortcut {\n    position: fixed;\n    inset-inline-start: max(16px, env(safe-area-inset-left));\n    inset-block-end: max(16px, env(safe-area-inset-bottom));\n    z-index: 4;\n    inline-size: 56px;\n    block-size: 56px;\n    min-inline-size: 56px;\n    padding: 0;\n    border: 0;\n    border-radius: 50%;\n    justify-content: center;\n  }\n}\n";

var sourceLauncherNavigation = "<div style=\"display: contents\">\n  <details class=\"muze-solid-launcher-suite-apps\">\n    <summary>Suite apps</summary>\n    <div class=\"swb-app-grid\">\n      <article class=\"swb-app-card\">\n        <h2 class=\"swb-app-card-title\">People</h2>\n        <p>Your address book and contact profiles</p>\n        <a\n          class=\"ds-button swb-app-card-action\"\n          href=\"../people/\"\n          target=\"_blank\"\n          rel=\"opener\"\n          data-simply-command=\"launchApp\"\n          data-simply-field=\"contactsLink\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n          >Open contacts</a\n        >\n      </article>\n      <article class=\"swb-app-card\">\n        <h2 class=\"swb-app-card-title\">Files</h2>\n        <p>Browse and manage your Solid files</p>\n        <a\n          class=\"ds-button swb-app-card-action\"\n          href=\"../files/\"\n          target=\"_blank\"\n          rel=\"opener\"\n          data-simply-command=\"launchApp\"\n          data-simply-field=\"filesLink\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n          >Open files</a\n        >\n      </article>\n      <article class=\"swb-app-card\">\n        <h2 class=\"swb-app-card-title\">Profile</h2>\n        <p>View and edit profiles</p>\n        <a\n          class=\"ds-button swb-app-card-action\"\n          href=\"../profile/\"\n          target=\"_blank\"\n          rel=\"opener\"\n          data-simply-command=\"launchApp\"\n          data-simply-field=\"profileLink\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n          >Open profile</a\n        >\n      </article>\n      <article class=\"swb-app-card\">\n        <h2 class=\"swb-app-card-title\">Presenter</h2>\n        <p>Create and present slides with text and images</p>\n        <a\n          class=\"ds-button swb-app-card-action\"\n          href=\"../presenter/\"\n          data-simply-field=\"presenterLink\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n          target=\"_blank\"\n          rel=\"opener\"\n          data-simply-command=\"launchApp\"\n          >Open Presenter</a\n        >\n      </article>\n      <article class=\"swb-app-card\">\n        <h2 class=\"swb-app-card-title\">Notebook</h2>\n        <p>Write and save rich-text notebook documents</p>\n        <a class=\"ds-button swb-app-card-action\" href=\"../notebook/\"\n          data-simply-field=\"notebookLink\" data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n          target=\"_blank\" rel=\"opener\" data-simply-command=\"launchApp\"\n          >Open Notebook</a>\n      </article>\n    </div>\n  </details>\n</div>\n";

var sourceLauncherShortcuts = "<div style=\"display:contents\"><div style=\"display: contents\">\n  <section class=\"swb-saved-apps\">\n    <h2 class=\"swb-visually-hidden\">Your shortcuts</h2>\n    <p class=\"swb-visually-hidden\" id=\"swb-shortcut-menu-help\">\n      Right-click, hold, or press Shift+F10 for settings and movement.\n    </p>\n    <div data-simply-field=\"swb_background\" data-simply-transform=\"attributes\"\n      data-simply-attributes=\"class\" class=\"launcher-frame\">\n    <div\n      class=\"muze-solid-launcher-navigation\"\n      data-simply-field=\"muzeSolidLauncherNavigation\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    >\n      <button\n        class=\"launcher-step muze-solid-launcher-chevron\"\n        data-simply-command=\"muzeSolidLauncherPreviousScreen\"\n        aria-label=\"Previous screen\" aria-controls=\"solid-launcher-screens\"\n        data-launcher-step=\"-1\"\n        data-simply-field=\"muzeSolidLauncherPrevious\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n        hidden\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#chevron-left\"></use>\n        </svg>\n      </button>\n      <button\n        class=\"launcher-step muze-solid-launcher-chevron\"\n        data-simply-command=\"muzeSolidLauncherNextScreen\"\n        aria-label=\"Next screen\" aria-controls=\"solid-launcher-screens\"\n        data-launcher-step=\"1\"\n        data-simply-field=\"muzeSolidLauncherNext\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n        hidden\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#chevron-right\"></use>\n        </svg>\n      </button>\n    </div>\n    <div\n      id=\"solid-launcher-screens\" aria-label=\"Home screens\" role=\"region\"\n      class=\"launcher muze-solid-launcher-screens\"\n      data-simply-field=\"muzeSolidLauncherDragScreens\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"class\"\n    >\n      <div\n        class=\"muze-solid-launcher-screen-list\"\n        data-simply-list=\"muzeSolidLauncherScreens\"\n      >\n        <template\n          ><section\n            data-simply-field=\"attributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"class data-muze-solid-launcher-screen aria-label\"\n          >\n            <div>\n              <ul\n                class=\"launcher-grid swb-launcher-grid swb-shortcut-list\"\n                data-simply-list=\"shortcuts\"\n              >\n                <template\n                  ><li\n                    class=\"swb-shortcut swb-list-item\"\n                    data-simply-field=\"shortcutAttributes\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"data-swb-shortcut class\"\n                  >\n                    <a\n                      class=\"launcher-shortcut swb-shortcut-link\"\n                      draggable=\"true\"\n                      aria-haspopup=\"menu\"\n                      aria-describedby=\"swb-shortcut-menu-help\"\n                      data-simply-command=\"launchApp\"\n                      data-simply-field=\"link\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"class href target rel title\"\n                    >\n                      <span class=\"launcher-shortcut-icon\">\n                        <svg\n                          class=\"ds-icon ds-icon-feather swb-app-icon\"\n                          aria-hidden=\"true\"\n                          data-simply-field=\"spriteVisibility\"\n                          data-simply-transform=\"attributes\"\n                          data-simply-attributes=\"hidden\"\n                        >\n                          <use\n                            data-simply-field=\"spriteIcon\"\n                            data-simply-transform=\"attributes\"\n                            data-simply-attributes=\"href\"\n                          ></use>\n                        </svg>\n                        <img\n                          class=\"swb-shortcut-image\"\n                          alt=\"\"\n                          width=\"64\"\n                          height=\"64\"\n                          data-simply-field=\"icon\"\n                          data-simply-transform=\"attributes\"\n                          data-simply-attributes=\"crossorigin src hidden\" />\n                      </span>\n                      <span class=\"launcher-shortcut-label muze-solid-launcher-label\"\n                        data-simply-field=\"label\"\n                        data-simply-transform=\"escape_html\"></span>\n                    </a>\n                    <div\n                      class=\"solid-menu swb-shortcut-menu\"\n                      popover\n                      role=\"menu\"\n                      data-simply-field=\"menuPlacement\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"style\"\n                      aria-label=\"Shortcut actions\"\n                    >\n                      <button\n                        type=\"button\"\n                        role=\"menuitem\"\n                        tabindex=\"-1\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"swb_shortcutSettings\"\n                        data-simply-value=\":value.id\"\n                      >\n                        Settings\n                      </button>\n                      <button\n                        type=\"button\"\n                        role=\"menuitem\"\n                        tabindex=\"-1\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"swbShortcutMoveEarlier\"\n                        data-simply-value=\":value.id\"\n                      >\n                        Move earlier\n                      </button>\n                      <button\n                        type=\"button\"\n                        role=\"menuitem\"\n                        tabindex=\"-1\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"swbShortcutMoveLater\"\n                        data-simply-value=\":value.id\"\n                      >\n                        Move later\n                      </button>\n                      <button\n                        type=\"button\"\n                        role=\"menuitem\"\n                        tabindex=\"-1\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"swbShortcutMoveTo\"\n                        data-simply-value=\":value.id\"\n                      >\n                        Move to…\n                      </button>\n                      <button\n                        type=\"button\"\n                        role=\"menuitem\"\n                        tabindex=\"-1\"\n                        class=\"solid-menu-item\"\n                        data-simply-command=\"swbShortcutDelete\"\n                        data-simply-value=\":value.id\"\n                      >\n                        Delete shortcut\n                      </button>\n                    </div>\n                    <dialog\n                      class=\"ds-dialog solid-dialog solid-form-dialog muze-solid-launcher-shortcut-settings\"\n                      data-simply-behavior=\"solidDialog\"\n                      aria-label=\"Shortcut settings\"\n                    >\n                      <header class=\"solid-dialog-header solid-panel-header\">\n                        <h2 class=\"swb-dialog-title solid-panel-title\">Shortcut settings</h2>\n                        <button\n                          type=\"button\"\n                          class=\"ds-button solid-close solid-dialog-close\"\n                          aria-label=\"Close shortcut settings\"\n                          data-simply-command=\"solidCloseDialog\"\n                        >\n                          <svg\n                            class=\"ds-icon ds-icon-feather\"\n                            aria-hidden=\"true\"\n                          >\n                            <use href=\"../assets/feather-icons.svg#x\"></use>\n                          </svg>\n                        </button>\n                      </header>\n                      <div class=\"solid-dialog-content solid-panel-content\">\n                        <label class=\"solid-label\"\n                          >Name<input\n                            class=\"solid-control swb-control swb-labeled-control\"\n                            name=\"swb_shortcutName\"\n                            data-simply-field=\"label\"\n                        /></label>\n                        <label class=\"solid-label\"\n                          >Icon URL override<input\n                            class=\"solid-control swb-control swb-labeled-control\"\n                            name=\"swb_shortcutIcon\"\n                            type=\"url\"\n                            data-simply-field=\"iconUrl\"\n                        /></label>\n                        <p>Leave blank to use the application's icon.</p>\n                        <button\n                          type=\"button\"\n                          class=\"solid-button ds-button\"\n                          data-simply-command=\"swb_editShortcut\"\n                          data-simply-value=\":value.id\"\n                        >\n                          Save name and icon\n                        </button>\n                        <label class=\"solid-label\"\n                          >Launch mode<span\n                            class=\"solid-select-wrap\"\n                            ><select\n                              class=\"solid-select solid-control swb-control swb-labeled-control\"\n                              data-simply-field=\"mode\"\n                              data-simply-command=\"setLaunchMode\"\n                              data-simply-value=\":value.id\"\n                            >\n                              <option value=\"\">Follow application</option>\n                              <option value=\"fragment\">URL fragment (#)</option>\n                              <option value=\"query\">\n                                URL query (?)\n                              </option></select\n                            ><span\n                              class=\"solid-chevron\"\n                              aria-hidden=\"true\"\n                            ></span></span></label\n                        ><label class=\"solid-label\"\n                          ><input\n                            class=\"solid-choice-input\"\n                            type=\"checkbox\"\n                            data-simply-field=\"anonymous\"\n                            data-simply-command=\"setAnonymous\"\n                            data-simply-value=\":value.id\"\n                          />\n                          Launch anonymously (omit WebID)</label\n                        ><button\n                          class=\"solid-button ds-button\"\n                          data-simply-command=\"remove\"\n                          data-simply-value=\":value.id\"\n                        >\n                          Remove shortcut\n                        </button>\n                        <p\n                          class=\"swb-muted\"\n                          data-simply-field=\"modeNote\"\n                          data-simply-transform=\"escape_html\"\n                        ></p>\n                      </div>\n                      <div style=\"display: contents\" data-simply-list=\"dialogNotices\">\n                        <template><div\n  class=\"solid-toasts\"\n  role=\"status\"\n  aria-live=\"polite\"\n  aria-atomic=\"true\"\n>\n  <aside\n    class=\"ds-toast solid-toast\"\n    data-simply-behavior=\"solidToast\"\n    hidden\n    data-simply-field=\"solidNotice.visibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden inert data-solid-closing data-solid-toast-closing\"\n  >\n    <div class=\"solid-toast-body\">\n      <p\n        class=\"solid-toast-title\"\n        data-simply-field=\"solidNotice.title\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <p\n        class=\"swb-toast-text solid-toast-text\"\n        data-simply-field=\"solidNotice.text\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <button\n      type=\"button\"\n      class=\"solid-button solid-toast-action\"\n      data-simply-command=\"solidToastAction\"\n      data-simply-field=\"solidNotice.action\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    ><span\n        data-simply-field=\"solidNotice.actionLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span></button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked swb-toast-dismiss solid-toast-dismiss\"\n      data-simply-command=\"solidDismissToast\"\n      aria-label=\"Dismiss notification\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n    <progress\n      class=\"solid-progress-bar solid-toast-progress\"\n      hidden\n      data-simply-field=\"solidNotice.progressBar\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden value max\"\n    ></progress>\n    <div\n      class=\"solid-progress solid-toast-progress\"\n      aria-hidden=\"true\"\n      hidden\n      data-simply-field=\"solidNotice.progressDots\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n  </aside>\n</div>\n</template>\n                      </div>\n                    </dialog>\n                    <p\n                      class=\"swb-muted\"\n                      role=\"status\"\n                      data-simply-field=\"problem\"\n                      data-simply-transform=\"escape_html\"\n                    ></p></li\n                ></template>\n              </ul>\n              <button\n                class=\"solid-tool muze-solid-launcher-screen-end\"\n                data-simply-command=\"muzeSolidLauncherMoveHere\" aria-label=\"Move here\"\n                data-simply-field=\"endAttributes\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"class\"\n              >\n                <span class=\"muze-solid-launcher-move-label\">Move here</span>\n              </button>\n            </div>\n          </section></template\n        >\n      </div>\n      <section\n        class=\"launcher-screen muze-solid-launcher-screen\"\n        data-muze-solid-launcher-screen=\"new\"\n        data-simply-field=\"muzeSolidLauncherDropScreen\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden aria-label\"\n        hidden\n        aria-label=\"Next screen\"\n      >\n        <h2 class=\"swb-visually-hidden\">New screen</h2>\n        <button\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidLauncherDropOnNewScreen\" aria-label=\"Move here\"\n        >\n          <span class=\"muze-solid-launcher-move-label\">Move here</span>\n        </button>\n      </section>\n    </div>\n    </div>\n    <p\n      class=\"swb-empty swb-home-empty\"\n      data-simply-field=\"empty\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <button\n      type=\"button\"\n      class=\"solid-toolbar solid-toolbar-floating swb-add-shortcut\"\n      data-simply-command=\"swbShortcutAdd\"\n      aria-label=\"Add apps\"\n      title=\"Add apps\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#plus\"></use>\n      </svg>\n    </button>\n  </section>\n</div>\n</div>";

const shortcuts = {
  components: { shortcutMenu, launcherScreens },
  styles: { 'swb-workbench-shortcuts': styles$1 },
  templates: {
    'launcher-navigation': sourceLauncherNavigation,
    'launcher-shortcuts': sourceLauncherShortcuts
  },
  events: {
    swbShortcutIconError: {
      subscribe(notify) {
        this.container.addEventListener('error', notify, true);
        return () => this.container.removeEventListener('error', notify, true);
      },
      action: 'swbShortcutIconError'
    }
  },
  commands: {
    async muzeSolidLauncherAddDialog() {
      await this.commands.call('muzeSolidCatalogOpen');
      this.actions.muzeSolidCatalogSelectCategory('manual');
      this.actions.muzeSolidCatalogFocusDetails();
    },
    swb_shortcutSettings(button, id) {
      button.closest('[popover]')?.hidePopover();
      const dialog = button.closest('li').querySelector('dialog');
      const row = this.data.shortcuts.find(shortcut => shortcut.id === id);
      // Bind the shared notice only in the settings dialog being used.
      row.dialogNotices = [{ solidNotice: this.runtime.host.view.data.solidNotice }];
      dialog.addEventListener('close', () => { row.dialogNotices = []; },
        { once: true });
      return this.actions.solidOpenDialog(dialog);
    },
    swb_editShortcut(button, id) {
      const details = button.closest('dialog');
      return this.runtime.host.run(async () => {
        const node = this.runtime.store.collection.get(id);
        const name = details
          .querySelector('[name="swb_shortcutName"]')
          .value.trim();
        const icon = details
          .querySelector('[name="swb_shortcutIcon"]')
          .value.trim();
        const previous = this.api.valueAt(
          node,
          this.api.prefixes.schema + 'name'
        );
        if (
          Array.isArray(previous) ||
          previous?.language ||
          (previous &&
            typeof previous !== 'string' &&
            !(previous instanceof String))
        ) {
          throw new Error(
            'launcher: This shortcut has a structured name and cannot be renamed here.'
          );
        }
        const request = this.runtime.shortcutLookups?.get(id);
        if (request) {
          request.useTitle &&= name === String(previous);
          request.useIcon &&= !icon;
        }
        this.api.applyIconOverride(node, icon);
        node.schema$name = name;
        await this.runtime.store.collection.save(node);
        await this.actions.solidCloseDialog(details);
        this.actions.render();
      });
    },
    setAnonymous(element, id) {
      const value = element.checked;
      return this.runtime.host.run(() =>
        this.actions.setShortcutIdentity(id, value)
      );
    },
    setLaunchMode(element, id) {
      const value = element.value;
      return this.runtime.host.run(() =>
        this.actions.setShortcutMode(id, value)
      );
    },
    launchApp(element) {
      if (Date.now() < (this.runtime.swbShortcutIgnoreClickUntil || 0)) {
        return;
      }
      if (this.runtime.swbShortcutMoving) {
        const id = element.closest('[data-swb-shortcut]').dataset.swbShortcut;
        const moving = this.runtime.swbShortcutMoving;
        this.actions.swbShortcutCancelMove();
        return this.actions.swbMoveShortcut(moving, id);
      }
      if (element.relList.contains('noopener')) {
        return this.runtime.host.run(() => {
          this.actions.swb_requireOwner();
          window.open(element.href, '_blank', 'noopener,noreferrer');
        });
      }
      this.runtime.host.run(() => {
        if (!element.getAttribute('href')) {
          throw new Error('launcher: Connect to Solid to open this resource.');
        }
        this.actions.openApplication(element.href, {
          label: element.textContent.trim()
        });
      });
    },
    add(form) {
      const values = {
        url: form.elements.url.value,
        name: form.elements.name.value.trim(),
        mode: form.elements.launchMode.value,
        anonymous: form.elements.anonymous.checked,
        manifest: form.elements.manifest.value.trim(),
        icon: form.elements.icon.value.trim(),
        localOnly: form.elements.localOnly.checked
      };
      return this.actions.muzeSolidCatalogOperation(async () => {
        await this.actions.addShortcut(values);
        form.reset();
        await this.actions.solidCloseDialog(form.closest('dialog'));
      });
    },
    remove(_element, id) {
      return this.actions.handleRemove(id);
    },
    sync(...values) {
      return this.actions.handleSync(...values);
    }
  },
  actions: {
    swbShortcutIconError(event) {
      const image = event.target;
      if (!image.matches?.('.swb-shortcut-image') ||
          image.crossOrigin !== 'anonymous' || !image.currentSrc) {
        return;
      }
      const failures = (this.runtime.shortcutIconFailures ||= new Set());
      if (!failures.has(image.currentSrc)) {
        failures.add(image.currentSrc);
        this.actions.render();
      }
    },
    openApplication: function (href, options) {
      this.actions.swb_requireOwner();
      if (!this.runtime.workspace) {
        throw new Error('launcher: Workspace is still loading.');
      }
      return this.runtime.workspace.open(href, options);
    },
    renderLinks: function () {
      for (const name of ['people', 'files', 'profile', 'presenter']) {
        const target = new URL('../' + name + '/', location.href).href;
        let href = target;
        if (this.runtime.host.session) {
          href = this.api.launchUrl(target, {
            webId: this.runtime.host.session.webId
          });
        }
        this.data[name + 'Link'] = { href };
      }
    },
    render() {
      if (!this.runtime.store) {
        return;
      }
      const groups = jaqt.from(this.runtime.store.collection.list())
        .select(this.api.launcherGroups.groupDescription)
        .where(Boolean)
        .toArray();
      const shortcuts = jaqt.from(this.runtime.store.collection.list())
        .select(this.actions.shortcutRow).toArray();
      simply.batch(() => {
        const previousGroups = this.runtime.launcherScreens.state.data;
        if (groups.length !== previousGroups.length || groups.some((group, index) =>
          group.id !== previousGroups[index].id || group.order !== previousGroups[index].order)) {
          this.runtime.launcherScreens.state.data = groups;
        }
        this.runtime.shortcuts.state.data = shortcuts;
      });
    },
    handleRemove(id) {
      this.runtime.shortcutLookups?.delete(id);
      return this.runtime.host.run(async () => {
        await this.runtime.store.collection.delete(id);
        await this.actions.muzeSolidLauncherTrimScreens();
        this.actions.render();
        this.runtime.host.notify('Shortcut marked deleted.');
      });
    },
    handleSync() {
      this.actions.swb_requireOwner();
      this.runtime.host.run(
        async () => {
          await this.runtime.store.connect(
            this.runtime.host.requireSession(),
            this.runtime.store.resourceUrl ||
              this.runtime.host.resource('launcher')
          );
          this.actions.render();
          this.runtime.host.notify('Shortcuts synchronized with Solid.');
        },
        { network: true }
      );
    },
    async setShortcutIdentity(id, value) {
      const subject = this.runtime.store.collection.get(id);
      this.api.applyAnonymousLaunch(subject, value);
      await this.runtime.store.collection.save(subject);
      this.actions.render();
      this.runtime.host.notify('Launch identity saved on this device.');
    },
    async setShortcutMode(id, value) {
      const subject = this.runtime.store.collection.get(id);
      this.api.applyLaunchOverride(subject, value);
      await this.runtime.store.collection.save(subject);
      this.actions.render();
      this.runtime.host.notify('Launch mode saved on this device.');
    },
    async addShortcut({
      url,
      name,
      mode,
      anonymous,
      manifest = '',
      icon = '',
      description,
      localOnly = false,
      destination
    }) {
      this.actions.swb_requireOwner();
      const override = icon;
      let manifestIcon = '';
      if (manifest) {
        description ||= await this.api.readApplicationManifest(
          manifest,
          this.runtime.host.session
        );
        url ||= description.url;
        name ||= description.name;
        manifestIcon = description.icon;
      }
      url = this.api.httpUrl(url);
      if (icon) {
        icon = this.api.httpUrl(icon);
      }
      if (!['', 'fragment', 'query'].includes(mode)) {
        throw new Error('launcher: Choose a supported launch mode.');
      }
      const web = !manifest && (Boolean(destination) || (!mode && !anonymous)) &&
        !this.api.shortcutMetadata.isWorkbenchLink(url, location.href);
      const fallbackName = name || new URL(url).hostname;
      const store = this.runtime.store;
      const row = destination?.before && this.data.shortcuts.find(
        (item) => item.id === destination.before
      );
      if (destination?.before && !row) {
        throw new Error('launcher: The destination changed; drop the link again.');
      }
      let group = destination
        ? row?.group ?? destination.group
        : this.runtime.launcherAddScreen;
      if (group === 'new') {
        group = await this.actions.muzeSolidLauncherCreateScreen();
      }
      const subject = await store.collection.create({
        id: 'urn:uuid:' + crypto.randomUUID(),
        a: this.api.prefixes.schema + 'SoftwareApplication',
        schema$name: fallbackName,
        ...(web ? { [this.api.webShortcutPredicate]: true } : {}),
        ...(group ? { [this.api.launcherGroups.groupPredicate]: { id: group } } : {}),
        schema$url: { id: url },
        ...(manifestIcon ? { schema$image: { id: manifestIcon } } : {}),
        ...(manifest
          ? { schema$subjectOf: { id: this.api.httpUrl(manifest) } }
          : {}),
        dcterms$modified: new Date().toISOString()
      }, { save: !row });
      if (override) {
        this.api.applyIconOverride(subject, override);
      }
      if (mode) {
        this.api.applyLaunchOverride(subject, mode);
      }
      if (anonymous) {
        this.api.applyAnonymousLaunch(subject, true);
      }
      if (row) {
        const subjects = this.data.shortcuts
          .filter((item) => item.group === group)
          .map((item) => store.collection.get(item.id));
        const index = subjects.findIndex((item) => item.id === row.id);
        subjects.splice(index, 0, subject);
        this.api.applyShortcutOrder(subjects);
      }
      if (mode || anonymous || override || row) {
        await store.collection.save(subject);
      }
      this.actions.render();
      this.runtime.host.notify('Shortcut saved on this device.');
      if (web && !localOnly && (!name || !icon)) {
        const owner = this.runtime.host.selectedWebId;
        this.actions.swbDiscoverShortcut({
          store, owner, id: subject.id, url, fallbackName,
          useTitle: !name, useIcon: !icon
        });
      }
    },
    async swbDiscoverShortcut(request) {
      const { store, owner, id, url, fallbackName } = request;
      const host = this.runtime.host;
      const pending = (this.runtime.shortcutLookups ||= new Map());
      pending.set(id, request);
      const current = () => this.runtime.store === store &&
        host.selectedWebId === owner && pending.get(id) === request;
      try {
        await host.ready;
        if (!current() || !navigator.onLine) {
          return;
        }
        const preferences = await host.readLocalPreferences();
        if (!current() || preferences.owner !== owner) {
          return;
        }
        const metadata = await this.api.shortcutMetadata.discoverShortcutMetadata(
          url, preferences.values.shortcutMetadataProvider, location.origin
        );
        if (!current()) {
          return;
        }
        const subject = store.collection.list().find((item) => item.id === id);
        const { idOf, valueAt, prefixes } = this.api;
        if (!subject || idOf(valueAt(subject, prefixes.schema + 'url')) !== url) {
          return;
        }
        let changed = false;
        if (request.useTitle && metadata.title
          && String(valueAt(subject, prefixes.schema + 'name')) === fallbackName) {
          subject.schema$name = metadata.title;
          changed = true;
        }
        if (request.useIcon && metadata.icon
          && !valueAt(subject, prefixes.apps + 'iconOverride')
          && !valueAt(subject, prefixes.schema + 'image')) {
          subject.graph.set(
            id, prefixes.schema + 'image', subject.graph.addNamedNode(metadata.icon)
          );
          changed = true;
        }
        if (changed) {
          subject.dcterms$modified = new Date().toISOString();
          await store.collection.save(subject);
          if (current()) {
            this.actions.render();
          }
        }
      }
      catch {
        // Discovery is optional. Keep the locally saved shortcut usable.
      }
      finally {
        if (pending.get(id) === request) {
          pending.delete(id);
        }
      }
    },
    shortcutRow(node) {
      const application = []
        .concat(node.a || [])
        .includes(this.api.prefixes.schema + 'SoftwareApplication');
      if (!application) {
        return { application: false };
      }
      const url = this.api.idOf(
        this.api.valueAt(node, this.api.prefixes.schema + 'url')
      );
      let settings = {
        href: null,
        override: '',
        location: '',
        anonymous: false
      };
      let problem = '';
      try {
        settings = this.api.shortcutLaunch(
          node,
          this.runtime.host.session?.webId
        );
      }
      catch (error) {
        problem = error.message;
      }
      let modeNote = '';
      if (settings.location === 'query') {
        modeNote =
          'Query mode sends your WebID and resource URL to the app’s server.';
        if (settings.anonymous) {
          modeNote =
            'Query mode sends only a specified resource URL to the app’s server.';
        }
      }
      else if (settings.location === 'fragment') {
        modeNote = 'Uses URL fragment (#).';
      }
      let icon = '';
      let override = '';
      try {
        const custom = this.api.idOf(
          this.api.valueAt(node, this.api.prefixes.apps + 'iconOverride')
        );
        override = custom ? this.api.httpUrl(custom) : '';
        const value = this.api.idOf(
          this.api.valueAt(node, this.api.prefixes.schema + 'image')
        );
        icon = override || (value ? this.api.httpUrl(value) : '');
      }
      catch {}
      const sprite = new URL('../assets/feather-icons.svg', location.href);
      const homeStyles = {
        people: { symbol: 'users', artwork: true },
        files: { symbol: 'folder', artwork: true },
        notebook: {
          symbol: 'book-open', artwork: true, tile: 'launcher-shortcut-tile'
        },
        presenter: {
          symbol: 'airplay', artwork: true,
          tile: 'launcher-shortcut-tile solid-accent-lime'
        },
        preferences: {
          symbol: 'settings', tile: 'launcher-shortcut-tile solid-accent-steel'
        },
        profile: { artwork: true, symbol: 'user' },
        workbench: { artwork: true, symbol: 'grid' }
      };
      const address = url?.split(/[?#]/, 1)[0];
      const appName = Object.keys(homeStyles).find((app) =>
        address === new URL('../' + app + '/', location.href).href
      );
      const homeStyle = homeStyles[appName];
      if (homeStyle && !override) {
        const symbol = sprite.href + '#' + homeStyle.symbol;
        const artwork = new URL('icon.svg', address).href;
        // Adapt built-in default art in the view. A chosen image and the RDF
        // used by other apps keep their original meaning.
        if (!icon || icon === artwork || icon === symbol) {
          icon = homeStyle.artwork ? artwork : symbol;
        }
      }
      const discoveredIcon = settings.web && icon && !override;
      if (discoveredIcon && this.runtime.shortcutIconFailures?.has(icon)) {
        icon = '';
      }
      icon ||= sprite.href + '#grid';
      const usesSprite = icon.startsWith(sprite.href + '#');
      let order = null;
      try {
        order = this.api.shortcutOrder(node);
      }
      catch (error) {
        problem ||= error.message;
      }
      const label = String(
        this.api.valueAt(node, this.api.prefixes.schema + 'name') || url
      );
      const view = {
        dialogNotices: [],
        id: node.id,
        order,
        group: this.api.launcherGroups.shortcutGroup(node),
        menuPlacement: {},
        shortcutAttributes: {
          'data-swb-shortcut': node.id,
          class: 'swb-shortcut swb-list-item'
        },
        iconUrl: override,
        icon: {
          src: usesSprite ? null : icon,
          hidden: usesSprite ? '' : null,
          crossorigin: !usesSprite && discoveredIcon ? 'anonymous' : null
        },
        spriteIcon: { href: usesSprite ? icon : null },
        spriteVisibility: { hidden: usesSprite ? null : '' },
        label,
        mode: settings.override,
        anonymous: settings.anonymous,
        modeNote,
        problem,
        link: {
          class: 'launcher-shortcut swb-shortcut-link' +
            (homeStyle?.tile ? ' ' + homeStyle.tile : ''),
          href: settings.href,
          target: '_blank',
          rel: settings.web ? 'noopener noreferrer' : 'opener',
          title: label
        }
      };
      return {
        application,
        view
      };
    },
    initializeShortcuts() {
      const owner = this;
      const list = simply.model({ data: [], options: { insertBefore: '' } });
      list.addEffect(function (input) {
        return simply.effect(() =>
          jaqt.from(input.current)
            .where(owner.actions.isShortcut)
            .select(owner.actions.shortcutView)
            .orderBy({ order: owner.actions.swbCompareShortcutOrder })
            .toArray()
        );
      });
      this.runtime.shortcuts = list;
      this.actions.muzeSolidLauncherInitializeScreens();
      this.runtime.shortcutEffect = simply.effect(() => {
        this.data.shortcuts = list.view.current;
        this.data.empty = list.view.current.length
          ? ''
          : 'Add links to other applications you use.';
      });
      this.runtime.shortcutPreviewEffect = simply.effect(() => {
        const target = list.state.options.insertBefore;
        const firstInGroup = new Set();
        for (const row of list.view.current) {
          const first = !firstInGroup.has(row.group);
          firstInGroup.add(row.group);
          row.shortcutAttributes.class =
            row.id === target
              ? 'swb-shortcut swb-list-item solid-insert-before' +
                (first ? ' solid-insert-inside' : '')
              : 'swb-shortcut swb-list-item';
        }

        for (const screen of this.runtime.launcherScreens.view.current || []) {
          screen.endAttributes.class =
            'solid-tool muze-solid-launcher-screen-end' +
            (target === 'end:' + screen.id
              ? ' solid-insert-before' +
                (screen.shortcuts.length ? '' : ' solid-insert-inside')
              : '');
        }
      });
    },
    isShortcut(row) {
      return row.application;
    },
    swbCompareShortcutOrder(a, b) {
      // Unpositioned new shortcuts follow the explicitly ordered ones.
      return (
        (a.order ?? Number.MAX_SAFE_INTEGER) -
        (b.order ?? Number.MAX_SAFE_INTEGER)
      );
    },
    shortcutView(row) {
      return row.view;
    }
  }
};

const lifecycle = {
  events: {
    swbWorkspaceOnline: {
      target: 'window',
      type: 'online',
      action: 'swb_queueSettingsSync'
    },
    swbWorkspaceBeforeUnload: {
      target: 'window',
      type: 'beforeunload',
      action: 'attemptExit'
    },
    swbWorkspacePageHide: {
      target: 'window',
      type: 'pagehide',
      action: 'attemptExit'
    }
  },
  actions: {
    async initialize() {
      this.actions.initializeShortcuts();
      this.runtime.store = undefined;
      this.runtime.selection = undefined;
      this.runtime.workspace = undefined;
      this.runtime.persistence = undefined;
      this.runtime.workspaceBusy = false;
      this.runtime.container = this.runtime.host.main;
      this.runtime.host.onPreferencesTaskComplete = (result) => {
        if (result?.diagnostics) {
          return this.actions.swb_openDiagnostics();
        }
      };
      this.runtime.host.onAuthenticationRestored = () => {
        const error = this.runtime.workspaceError;
        if (
          error?.code === 'sign_in_required' &&
          this.data.workspaceMessage === error.message
        ) {
          this.actions.workspaceMessage('');
          sessionStorage.removeItem('solid-apps.workspace-message');
        }
      };
      this.runtime.host.beforeAccountLeave = async () => {
        await this.runtime.workspace?.checkpoint();
        await this.runtime.persistence?.work;
        await this.runtime.persistence?.persist();
      };
      this.runtime.host.accountChanged = async (session) => {
        // Other app windows can acquire edits while the sign-in popup is open.
        await this.runtime.host.beforeAccountLeave();
        await this.runtime.workspace?.closeApps();
        localStorage.setItem('solid-apps.webId', session.webId);
        try {
          localStorage.removeItem('solid-apps.onboarding');
        }
        catch {}
        window.location.reload();
      };
      this.runtime.host.onConnect = async (session, localAccount) => {
        if (localAccount?.promoted && this.runtime.persistence &&
            !this.runtime.persistence.owner) {
          this.runtime.persistence = new this.api.WorkspaceState({
            owner: session.webId,
            onStatus: (message) => this.actions.workspaceFailure(new Error(message))
          });
          await this.runtime.persistence.open();
        }
        this.actions.renderLinks();
        if (this.runtime.store) {
          this.actions.render();
        }
        if (this.runtime.persistence) {
          try {
            await this.actions.preparePod();
            await this.actions.swb_initializeDirectory();
          }
          catch (error) {
            this.actions.workspaceFailure(error);
          }
        }
      };
      this.actions.renderLinks();
      await this.runtime.host.ready;
      await this.runtime.host.run(async () => {
        this.runtime.persistence = new this.api.WorkspaceState({
          owner: this.runtime.host.selectedWebId || '',
          onStatus: (message) =>
            this.actions.workspaceFailure(new Error(message))
        });
        await this.runtime.persistence.open();
        this.api.initializeDirectory(
          this.runtime.persistence.snapshot,
          this.actions.swb_defaultSettings()
        );
        this.actions.createWorkspace();
        this.actions.workspaceMessage(
          'Saved on this device. Save to Pod to use your workspace elsewhere.'
        );
        try {
          const previous = JSON.parse(
            sessionStorage.getItem('solid-apps.workspace-message')
          );
          if (previous?.owner === (this.runtime.host.session?.webId || '')) {
            this.actions.workspaceMessage(
              'Previous attempt: ' + previous.message
            );
          }
        }
        catch {}
        if (this.runtime.host.session) {
          try {
            await this.actions.preparePod();
          }
          catch (error) {
            this.actions.workspaceFailure(error);
          }
        }
        await this.actions.swb_initializeDirectory();
        this.runtime.workspace.extra.directory =
          this.runtime.persistence.snapshot.directory;
        this.runtime.restoreTimer = setTimeout(
          () => this.runtime.workspace.restore(),
          900
        );
      });
      this.runtime.host.onPreferences = (values) => {
        if (this.runtime.workspace) {
          this.runtime.workspace.presentation = values.launchTarget;
        }
      };
      this.runtime.exitAttempted = false;
      this.eventBindings.start();
      this.actions.swb_maybeOpenOnboarding();
    },
    swb_maybeOpenOnboarding() {
      const host = this.runtime.host;
      if (window !== window.top || host.task || host.session ||
          host.selectedWebId || host.launchError) {
        return;
      }
      let onboarding = '';
      try {
        onboarding = localStorage.getItem('solid-apps.onboarding') || '';
      }
      catch {}
      if (onboarding === 'local') {
        return;
      }
      host.openAccount();
    },
    cleanup() {
      clearTimeout(this.runtime.shortcutPreviewTimer);
      cancelAnimationFrame(this.runtime.launcherDragScroll);
      cancelAnimationFrame(this.runtime.launcherScreenLayout);
      this.actions.swb_releaseBackground();
      clearTimeout(this.runtime.restoreTimer);
      clearTimeout(this.runtime.settingsSyncTimer);
      this.runtime.selection?.abort();
      this.runtime.workspace?.dispose();
      simply.destroy(this.runtime.launcherScreenEffect);
      this.runtime.launcherScreens.destroy();
      simply.destroy(this.runtime.shortcutEffect);
      simply.destroy(this.runtime.shortcutPreviewEffect);
      this.runtime.shortcuts.destroy();
    }
  }
};

// Preferences requests domain operations; Workbench keeps the live writer.
const workspaceSettingsService = {
  actions: {
    async swb_editPreferences(record, input) {
      const expected = new URL('../preferences/', location.href);
      const caller = new URL(record.entry.url);
      if (
        caller.origin !== expected.origin ||
        caller.pathname !== expected.pathname ||
        input?.owner !== this.runtime.persistence.owner
      ) {
        throw new Error('launcher: This settings request is not authorized.');
      }
      this.actions.swb_requireOwner();
      if (input.operation === 'read') {
        return this.actions.swb_preferencesSnapshot();
      }
      if (
        this.runtime.workspaceBusy ||
        (this.runtime.settingsSyncing && input.operation !== 'background') ||
        input.revision !== this.runtime.preferencesRevision
      ) {
        throw new Error(
          'launcher: Workspace changed. Refresh settings before retrying.'
        );
      }
      this.runtime.workspaceBusy = true;
      try {
        const next = structuredClone(this.runtime.persistence.snapshot);
        const entry = next.directory.entries.find(
          (item) => item.id === input.id
        );
        if (input.operation !== 'create' && !entry) {
          throw new Error('launcher: This workspace no longer exists.');
        }
        if (input.operation === 'sync') {
          this.actions.swb_queueSettingsSync();
          return this.actions.swb_preferencesSnapshot();
        }
        if (input.operation === 'create') {
          this.api.addWorkspace(next, input.title);
        }
        else if (input.operation === 'delete') {
          this.api.removeWorkspace(next, input.id);
        }
        else if (input.operation === 'rename') {
          entry.title = input.title;
        }
        else if (input.operation === 'settings') {
          for (const [key, text] of Object.entries(input.values || {})) {
            if (!this.api.workspaceSettingKeys.includes(key)) {
              throw new Error('launcher: Unsupported workspace setting.');
            }
            entry.settings[key] = text ? this.api.httpUrl(text) : '';
            if (key === 'filesRoot' && text && !text.endsWith('/')) {
              throw new Error(
                'launcher: Files starting folder must end with /.'
              );
            }
          }
          if (input.storage) {
            entry.storage = input.storage.map((url) => this.api.httpUrl(url));
            if (entry.storage.some((url) => !url.endsWith('/'))) {
              throw new Error('launcher: Storage endpoints must end with /.');
            }
            entry.seeded = false;
          }
        }
        else if (input.operation === 'background') {
          const id = input.background;
          if (
            id &&
            !this.api.backgrounds.isUpload(id) &&
            !/^urn:muze:solid-workbench:background:bg[1-6]$/.test(id)
          ) {
            this.api.httpUrl(id);
          }
          entry.background = id;
        }
        else if (input.operation === 'recover-shortcuts') {
          const active = next.directory.active === entry.id;
          const store = active
            ? this.runtime.store
            : await this.actions.swb_openShortcuts(entry);
          await this.api.recoverCollection('launcher', store.localKey);
          if (active) {
            this.runtime.store = await this.actions.swb_openShortcuts(entry);
            this.actions.render();
          }
        }
        else if (input.operation === 'diagnostics') {
          return this.actions.swb_preferencesSnapshot();
        }
        else {
          throw new Error('launcher: Unsupported settings operation.');
        }
        this.api.validateDirectory(next.directory);
        const previous = this.runtime.persistence.snapshot;
        try {
          await this.runtime.persistence.stage(next);
        }
        catch (error) {
          this.runtime.persistence.snapshot = previous;
          throw error;
        }
        this.runtime.workspace.extra.directory = next.directory;
        this.runtime.host.workspaceContext.settings =
          this.api.activeWorkspace(next).settings;
        this.actions.swb_renderDirectory();
        this.actions.swb_queueSettingsSync();
        return this.actions.swb_preferencesSnapshot();
      }
      finally {
        this.runtime.workspaceBusy = false;
      }
    },
    swb_preferencesSnapshot() {
      const directory = this.runtime.persistence.snapshot.directory;
      const applications = [];
      for (const node of this.runtime.store.collection.list()) {
        // The collection also contains screen groups and unrelated RDF.
        const { view } = this.actions.shortcutRow(node);
        if (!view?.link.href) {
          continue;
        }
        const capabilities = new Set();
        for (const record of this.runtime.workspace.instances.values()) {
          if (record.registered && record.entry.url === view.link.href) {
            for (const capability of record.capabilities) {
              capabilities.add(capability);
            }
          }
        }
        applications.push({
          name: view.label,
          url: view.link.href,
          manifest: this.api.idOf(this.api.valueAt(node,
            this.api.prefixes.schema + 'subjectOf')),
          capabilities: [...capabilities],
          live: capabilities.has(this.api.browseCapability)
        });
      }
      return {
        owner: this.runtime.persistence.owner,
        revision: this.runtime.preferencesRevision,
        applications,
        active: directory.active,
        entries: directory.entries.map(
          ({ id, title, settings, storage, background }) => ({
            id,
            title,
            settings,
            storage,
            background
          })
        ),
        pending: this.runtime.persistence.dirty,
        message: this.runtime.settingsSyncError || ''
      };
    },
    swb_notifyPreferences() {
      for (const record of this.runtime.workspace.instances.values()) {
        if (
          record.registered &&
          record.capabilities.includes(this.api.editPreferencesCapability)
        ) {
          record.peer
            .call('preferences-update', this.actions.swb_preferencesSnapshot())
            .catch(() => {});
        }
      }
    },
    swb_queueSettingsSync() {
      clearTimeout(this.runtime.settingsSyncTimer);
      this.runtime.settingsSyncTimer = setTimeout(async () => {
        if (!this.runtime.host.session || !navigator.onLine) {
          return;
        }
        if (this.runtime.workspaceBusy || this.runtime.settingsSyncing) {
          this.actions.swb_queueSettingsSync();
          return;
        }
        this.runtime.settingsSyncing = true;
        try {
          await this.runtime.host.session.perform(
            () => this.actions.saveWorkspace(false, { syncing: true }),
            { interactive: false }
          );
          this.runtime.settingsSyncError = '';
        }
        catch (error) {
          this.runtime.settingsSyncError = error.message;
          this.actions.workspaceFailure(error);
        }
        finally {
          this.runtime.settingsSyncing = false;
          this.actions.swb_notifyPreferences();
        }
      }, 700);
    }
  }
};

var template = "<div style=\"display:contents\"><dialog\n  class=\"ds-dialog solid-dialog solid-form-dialog muze-solid-catalog-dialog\"\n  data-simply-behavior=\"solidDialog\"\n  aria-labelledby=\"muze-solid-catalog-title\"\n>\n  <header class=\"solid-dialog-header solid-panel-header\">\n    <h2 id=\"muze-solid-catalog-title\" class=\"swb-dialog-title solid-panel-title\">\n      Choose an app to add to Workbench\n    </h2>\n    <button\n      type=\"button\"\n      class=\"ds-button solid-close solid-dialog-close\"\n      data-simply-command=\"muzeSolidCatalogClose\"\n      aria-label=\"Close app catalog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n  </header>\n  <p\n    class=\"muze-solid-catalog-status\"\n    role=\"status\"\n    data-simply-field=\"muzeSolidCatalogStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <fieldset\n    class=\"muze-solid-catalog-controls\"\n    data-simply-field=\"muzeSolidCatalogBusy\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"disabled\"\n  >\n    <legend class=\"swb-visually-hidden\">App catalog</legend>\n    <div\n      class=\"ds-panels solid-list-details muze-solid-catalog-layout\"\n      data-simply-shortcuts=\"solidSections\"\n    >\n      <nav\n        class=\"ds-panels-pane ds-panels-list ds-navbar-side swb-list-pane muze-solid-catalog-categories\"\n        aria-label=\"App categories\"\n      >\n        <ul\n          class=\"ds-navbar-nav\"\n          data-solid-sections\n          data-simply-list=\"muzeSolidCatalogCategories\"\n        >\n          <template\n            ><li>\n              <button\n                type=\"button\"\n                data-simply-command=\"muzeSolidCatalogCategory\"\n                data-simply-value=\":value.id\"\n                data-simply-field=\"attributes\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"class aria-current tabindex data-muze-solid-catalog-category\"\n              >\n                <span\n                  data-simply-field=\"label\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n              </button></li\n          ></template>\n        </ul>\n      </nav>\n      <section\n        class=\"ds-panels-pane ds-panels-details swb-list-pane muze-solid-catalog-details\"\n        aria-label=\"Apps in category\"\n      >\n        <button\n          type=\"button\"\n          class=\"solid-tool solid-list-back\"\n          data-simply-command=\"solidShowList\"\n        >\n          Back to categories\n        </button>\n        <h3\n          tabindex=\"-1\"\n          class=\"muze-solid-catalog-heading\"\n          data-simply-field=\"muzeSolidCatalogCategoryTitle\"\n          data-simply-transform=\"escape_html\"\n        ></h3>\n        <div\n          data-simply-field=\"muzeSolidCatalogAppsPanel\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <div class=\"solid-toolbar\">\n            <label\n              class=\"solid-list-search\"\n            >\n              <span class=\"solid-list-search-label\">Search apps</span>\n              <svg\n  class=\"ds-icon ds-icon-feather solid-list-search-icon solid-search-icon\"\n  aria-hidden=\"true\"\n>\n  <use href=\"../assets/feather-icons.svg#search\"></use>\n</svg>\n\n              <input\n                type=\"search\"\n                class=\"solid-control swb-control solid-toolbar-input solid-list-search-input\"\n                placeholder=\"Search apps\"\n                data-simply-command=\"muzeSolidCatalogSearch\"\n                data-simply-immediate=\"true\"\n              />\n            </label>\n            <button\n              type=\"button\"\n              class=\"solid-tool\"\n              data-simply-command=\"muzeSolidCatalogRefresh\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use href=\"../assets/feather-icons.svg#refresh-cw\"></use></svg\n              >Refresh\n            </button>\n          </div>\n          <ul\n            class=\"muze-solid-catalog-apps\"\n            data-simply-list=\"muzeSolidCatalogApps\"\n          >\n            <template\n              ><li class=\"muze-solid-catalog-card\">\n                <img\n                  class=\"muze-solid-catalog-icon\"\n                  alt=\"\"\n                  loading=\"lazy\"\n                  width=\"40\"\n                  height=\"40\"\n                  data-simply-field=\"image\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"src\"\n                />\n                <h3\n                  class=\"muze-solid-catalog-name\"\n                  data-simply-field=\"name\"\n                  data-simply-transform=\"escape_html\"\n                ></h3>\n                <p\n                  class=\"muze-solid-catalog-description\"\n                  data-simply-field=\"description\"\n                  data-simply-transform=\"escape_html\"\n                ></p>\n                <div\n                  class=\"solid-toolbar-group muze-solid-catalog-actions\"\n                >\n                  <button\n                    type=\"button\"\n                    class=\"solid-tool\"\n                    data-simply-field=\"addAttributes\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"aria-label\"\n                    data-simply-command=\"muzeSolidCatalogAdd\"\n                    data-simply-value=\":value.id\"\n                  >\n                    <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                      <use href=\"../assets/feather-icons.svg#plus\"></use></svg\n                    >Add app\n                  </button>\n                  <a\n                    href=\"#muze-solid-catalog-info\"\n                    data-simply-command=\"muzeSolidCatalogInfo\"\n                    data-simply-value=\":value.id\"\n                    data-simply-field=\"infoAttributes\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"aria-label data-muze-solid-catalog-entry\"\n                    >More info</a\n                  >\n                </div>\n              </li></template\n            >\n          </ul>\n          <p\n            data-simply-field=\"muzeSolidCatalogEmpty\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n        <div\n          data-simply-field=\"muzeSolidCatalogManualPanel\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <div style=\"display:contents\" data-feature=\"muze-solid-catalog-manual\" data-simply-field=\"layout\"><template id=\"muze-solid-catalog-manual\"><form class=\"muze-solid-catalog-manual-form\" data-simply-command=\"add\">\n  <label class=\"solid-label\"\n    >Name<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"name\"\n  /></label>\n  <label class=\"solid-label\"\n    >Application URL<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"url\"\n      type=\"url\"\n  /></label>\n  <label class=\"solid-label\"\n    >Application manifest URL (optional)<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"manifest\"\n      type=\"url\"\n  /></label>\n  <label class=\"solid-label\"\n    >Icon URL (optional)<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"icon\"\n      type=\"url\"\n  /></label>\n  <p>\n    Enter an application URL, or use its RDF manifest. You can change the name\n    and icon. For a compatible Workbench app on another origin, choose a\n    launch mode under Launch options.\n  </p>\n  <label class=\"solid-label\">\n    <input type=\"checkbox\" name=\"localOnly\" class=\"solid-choice-input\" />\n    Add without looking up the title or icon\n  </label>\n  <details>\n    <summary>Launch options</summary>\n    <label class=\"solid-label\"\n      >Launch mode<span class=\"solid-select-wrap\"\n        ><select\n          class=\"solid-select solid-control swb-control swb-labeled-control\"\n          name=\"launchMode\"\n        >\n          <option value=\"\">Follow application</option>\n          <option value=\"fragment\">URL fragment (#)</option>\n          <option value=\"query\">URL query (?)</option></select\n        ><span\n          class=\"solid-chevron\"\n          aria-hidden=\"true\"\n        ></span></span\n    ></label>\n    <label class=\"solid-label\"\n      ><input\n        class=\"solid-choice-input\"\n        type=\"checkbox\"\n        name=\"anonymous\"\n      />\n      Launch anonymously (omit WebID)</label\n    >\n    <p class=\"swb-muted\">\n      Anonymous applies to this shortcut. It does not sign you out of the\n      receiving app.\n    </p>\n  </details>\n\n  <button\n    class=\"solid-button ds-button ds-button-primary solid-button-primary\"\n  >\n    Add shortcut\n  </button>\n</form>\n</template></div>\n        </div>\n        <div\n          data-simply-field=\"muzeSolidCatalogSourcesPanel\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <details class=\"muze-solid-catalog-source-panel\">\n            <summary>Catalog sources</summary>\n            <ul\n              class=\"muze-solid-catalog-sources\"\n              data-simply-list=\"muzeSolidCatalogSources\"\n            >\n              <template\n                ><li>\n                  <p\n                    class=\"swb-resource-url\"\n                    data-simply-field=\"url\"\n                    data-simply-transform=\"escape_html\"\n                  ></p>\n                  <p\n                    role=\"status\"\n                    data-simply-field=\"status\"\n                    data-simply-transform=\"escape_html\"\n                  ></p>\n                  <button\n                    type=\"button\"\n                    class=\"solid-tool\"\n                    data-simply-command=\"muzeSolidCatalogRemoveSource\"\n                    data-simply-value=\":value.id\"\n                  >\n                    Remove source\n                  </button>\n                </li></template\n              >\n            </ul>\n            <form\n              class=\"solid-toolbar\"\n              data-simply-command=\"muzeSolidCatalogAddSource\"\n            >\n              <label\n                class=\"solid-label solid-toolbar-field\"\n                ><span>Catalog URL</span>\n                <input\n                  class=\"solid-control swb-control solid-toolbar-input\"\n                  type=\"url\"\n                  name=\"catalogUrl\"\n                  required\n                  placeholder=\"https://example.org/apps/index.ttl\"\n                />\n              </label>\n              <button class=\"solid-tool\">Add source</button>\n            </form>\n            <p>\n              Sources and saved listings stay on this device. Added apps stay in\n              Workbench when a source is removed.\n            </p>\n          </details>\n        </div>\n        <article\n          id=\"muze-solid-catalog-info\"\n          data-simply-field=\"muzeSolidCatalogInfoPanel\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <button\n            type=\"button\"\n            class=\"solid-tool\"\n            data-simply-command=\"muzeSolidCatalogInfoBack\"\n          >\n            Back to apps\n          </button>\n          <h4\n            tabindex=\"-1\"\n            data-simply-field=\"muzeSolidCatalogInfo.name\"\n            data-simply-transform=\"escape_html\"\n          ></h4>\n          <p\n            class=\"muze-solid-catalog-info-text\"\n            data-simply-field=\"muzeSolidCatalogInfo.text\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n          <img\n            class=\"muze-solid-catalog-screenshot\"\n            loading=\"lazy\"\n            data-simply-field=\"muzeSolidCatalogInfo.screenshot\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"src alt hidden\"\n          />\n          <button\n            type=\"button\"\n            class=\"solid-button ds-button ds-button-primary solid-button-primary\"\n            data-simply-command=\"muzeSolidCatalogAdd\"\n            data-simply-field=\"muzeSolidCatalogInfo.add\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"data-simply-value aria-label\"\n          >\n            Add app\n          </button>\n        </article>\n      </section>\n    </div>\n  </fieldset>\n  <div\n  class=\"solid-toasts\"\n  role=\"status\"\n  aria-live=\"polite\"\n  aria-atomic=\"true\"\n>\n  <aside\n    class=\"ds-toast solid-toast\"\n    data-simply-behavior=\"solidToast\"\n    hidden\n    data-simply-field=\"solidNotice.visibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden inert data-solid-closing data-solid-toast-closing\"\n  >\n    <div class=\"solid-toast-body\">\n      <p\n        class=\"solid-toast-title\"\n        data-simply-field=\"solidNotice.title\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <p\n        class=\"swb-toast-text solid-toast-text\"\n        data-simply-field=\"solidNotice.text\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <button\n      type=\"button\"\n      class=\"solid-button solid-toast-action\"\n      data-simply-command=\"solidToastAction\"\n      data-simply-field=\"solidNotice.action\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    ><span\n        data-simply-field=\"solidNotice.actionLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span></button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked swb-toast-dismiss solid-toast-dismiss\"\n      data-simply-command=\"solidDismissToast\"\n      aria-label=\"Dismiss notification\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n    <progress\n      class=\"solid-progress-bar solid-toast-progress\"\n      hidden\n      data-simply-field=\"solidNotice.progressBar\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden value max\"\n    ></progress>\n    <div\n      class=\"solid-progress solid-toast-progress\"\n      aria-hidden=\"true\"\n      hidden\n      data-simply-field=\"solidNotice.progressDots\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n  </aside>\n</div>\n\n</dialog>\n</div>";

var styles = "@layer theme {\n  .muze-solid-catalog-dialog {\n    --muze-catalog-border: var(--ds-grey-medium, GrayText);\n    --muze-catalog-surface: var(--ds-color-background, Canvas);\n  }\n}\n@layer page {\n  .muze-solid-catalog-dialog {\n    inline-size: min(64rem, calc(100vw - 2rem));\n    block-size: min(46rem, calc(100dvh - 2rem));\n  }\n  .muze-solid-catalog-status {\n    flex: none;\n    padding-inline: 16px;\n    margin-block: 8px;\n  }\n  .muze-solid-catalog-status:empty {\n    display: none;\n  }\n  .muze-solid-catalog-layout {\n    /* Keep offscreen accessible labels inside the scrolling panes. */\n    position: relative;\n  }\n  .muze-solid-catalog-details {\n    padding: 12px;\n    box-sizing: border-box;\n  }\n  .muze-solid-catalog-heading {\n    margin-block: 0 12px;\n  }\n  .muze-solid-catalog-manual-form {\n    display: grid;\n    gap: 12px;\n  }\n  .muze-solid-catalog-screenshot {\n    display: block;\n    max-inline-size: 100%;\n    block-size: auto;\n    max-block-size: 60dvh;\n    object-fit: contain;\n    margin-block: 12px;\n  }\n  .muze-solid-catalog-info-text {\n    white-space: pre-wrap;\n  }\n  .muze-solid-catalog-controls {\n    border: 0;\n    padding: 0;\n    margin: 0;\n    min-inline-size: 0;\n    min-block-size: 0;\n    flex: 1;\n  }\n  .muze-solid-catalog-apps {\n    display: grid;\n    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));\n    gap: 12px;\n    list-style: none;\n    padding: 0;\n    margin-block: 12px;\n  }\n  .muze-solid-catalog-card {\n    display: grid;\n    grid-template-columns: 40px minmax(0, 1fr);\n    align-content: start;\n    gap: 8px 12px;\n    padding: 16px;\n    border: 1px solid var(--muze-catalog-border, GrayText);\n    background: var(--muze-catalog-surface, Canvas);\n  }\n  .muze-solid-catalog-actions {\n    grid-column: 1 / -1;\n  }\n  .muze-solid-catalog-icon {\n    object-fit: contain;\n    /* Standalone SVGs can use black strokes even in a dark host theme. */\n    background: #edf4f8;\n    padding: 4px;\n    box-sizing: border-box;\n  }\n  .muze-solid-catalog-name {\n    margin: 0;\n    align-self: center;\n    font-size: 1rem;\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-catalog-description {\n    grid-column: 1 / -1;\n    margin: 0;\n  }\n  .muze-solid-catalog-source-panel {\n    margin-block: 16px;\n  }\n  .muze-solid-catalog-sources {\n    padding-inline-start: 20px;\n  }\n}\n\n@layer page {\n  @media (max-width: 719px) {\n    .muze-solid-catalog-dialog {\n      inline-size: 100%;\n      block-size: 100dvh;\n    }\n  }\n}\n";

var manual = "<form class=\"muze-solid-catalog-manual-form\" data-simply-command=\"add\">\n  <label class=\"solid-label\"\n    >Name<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"name\"\n  /></label>\n  <label class=\"solid-label\"\n    >Application URL<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"url\"\n      type=\"url\"\n  /></label>\n  <label class=\"solid-label\"\n    >Application manifest URL (optional)<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"manifest\"\n      type=\"url\"\n  /></label>\n  <label class=\"solid-label\"\n    >Icon URL (optional)<input\n      class=\"solid-control swb-control swb-labeled-control\"\n      name=\"icon\"\n      type=\"url\"\n  /></label>\n  <p>\n    Enter an application URL, or use its RDF manifest. You can change the name\n    and icon. For a compatible Workbench app on another origin, choose a\n    launch mode under Launch options.\n  </p>\n  <label class=\"solid-label\">\n    <input type=\"checkbox\" name=\"localOnly\" class=\"solid-choice-input\" />\n    Add without looking up the title or icon\n  </label>\n  <details>\n    <summary>Launch options</summary>\n    <label class=\"solid-label\"\n      >Launch mode<span class=\"solid-select-wrap\"\n        ><select\n          class=\"solid-select solid-control swb-control swb-labeled-control\"\n          name=\"launchMode\"\n        >\n          <option value=\"\">Follow application</option>\n          <option value=\"fragment\">URL fragment (#)</option>\n          <option value=\"query\">URL query (?)</option></select\n        ><span\n          class=\"solid-chevron\"\n          aria-hidden=\"true\"\n        ></span></span\n    ></label>\n    <label class=\"solid-label\"\n      ><input\n        class=\"solid-choice-input\"\n        type=\"checkbox\"\n        name=\"anonymous\"\n      />\n      Launch anonymously (omit WebID)</label\n    >\n    <p class=\"swb-muted\">\n      Anonymous applies to this shortcut. It does not sign you out of the\n      receiving app.\n    </p>\n  </details>\n\n  <button\n    class=\"solid-button ds-button ds-button-primary solid-button-primary\"\n  >\n    Add shortcut\n  </button>\n</form>\n";

const muzeSolidLauncherCatalog = {
  templates: {
    'muze-solid-launcher-catalog': template,
    'muze-solid-catalog-manual': manual
  },
  styles: { 'muze-solid-launcher-catalog': styles },
  commands: {
    async muzeSolidCatalogOpen() {
      this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-catalog-dialog')
      );
      return this.actions.muzeSolidCatalogOperation(async () => {
        if (!this.runtime.catalog) {
          await this.runtime.host.ready;
          const catalog = new this.api.AppCatalog({
            owner: this.runtime.host.selectedWebId || '',
            session: this.runtime.host.session,
            defaultUrl: new URL('../catalog/index.ttl', location.href).href
          });
          await catalog.open();
          this.runtime.catalog = catalog;
          this.actions.muzeSolidCatalogInitializeList();
          this.actions.muzeSolidCatalogRender();
          await this.actions.muzeSolidCatalogRefresh();
        }
        else {
          this.actions.muzeSolidCatalogRender();
        }
      });
    },
    muzeSolidCatalogClose(button) {
      return this.actions.solidCloseDialog(button.closest('dialog'));
    },
    muzeSolidCatalogCategory(_button, id, event) {
      this.actions.muzeSolidCatalogSelectCategory(id);
      if (event?.detail !== 0) {
        this.actions.muzeSolidCatalogFocusDetails();
      }
    },
    muzeSolidCatalogInfo(_link, id) {
      const entry = this.runtime.catalogModel.state.data.find(
        (row) => row.id === id
      );
      if (!entry) {
        return;
      }
      this.runtime.catalogInfo = id;
      this.data.muzeSolidCatalogInfo = {
        name: entry.name,
        text: entry.details || entry.description,
        screenshot: {
          src: entry.screenshot || null,
          alt: entry.name + ' app preview',
          hidden: entry.screenshot ? null : ''
        },
        add: {
          'data-simply-value': entry.id,
          'aria-label': 'Add ' + entry.name
        }
      };
      this.actions.muzeSolidCatalogPanels('info');
      this.actions.muzeSolidCatalogFocusDetails('h4');
    },
    async muzeSolidCatalogInfoBack() {
      const id = this.runtime.catalogInfo;
      this.actions.muzeSolidCatalogPanels('apps');
      await this.binding.whenIdle();
      const links = this.container.querySelectorAll(
        '[data-simply-command="muzeSolidCatalogInfo"]'
      );
      for (const link of links) {
        if (link.getAttribute('data-muze-solid-catalog-entry') === id) {
          link.focus();
          break;
        }
      }
    },
    muzeSolidCatalogSearch(input) {
      this.runtime.catalogModel.state.options.search = input.value;
    },
    muzeSolidCatalogRefresh() {
      return this.actions.muzeSolidCatalogOperation(() =>
        this.actions.muzeSolidCatalogRefresh()
      );
    },
    muzeSolidCatalogAddSource(form) {
      const url = form.elements.catalogUrl.value.trim();
      return this.actions.muzeSolidCatalogOperation(async () => {
        const source = await this.runtime.catalog.addSource(url);
        form.reset();
        const error = await this.runtime.catalog.refresh(source);
        this.actions.muzeSolidCatalogRender();
        if (error) {
          throw error;
        }
      });
    },
    muzeSolidCatalogRemoveSource(_button, url) {
      return this.actions.muzeSolidCatalogOperation(async () => {
        await this.runtime.catalog.removeSource(url);
        this.actions.muzeSolidCatalogRender();
      });
    },
    muzeSolidCatalogAdd(_button, id) {
      return this.actions.muzeSolidCatalogOperation(async () => {
        this.actions.swb_requireOwner();
        const entry = this.runtime.catalogModel.state.data.find(
          (row) => row.id === id
        );
        if (!entry) {
          throw new Error('launcher/catalog: App is no longer listed.');
        }
        this.runtime.catalog.session = this.runtime.host.session;
        const description = await this.runtime.catalog.manifest(entry.manifest);
        const alreadyAdded = this.runtime.store.collection
          .list()
          .some(
            (node) =>
              this.api.idOf(
                this.api.valueAt(node, this.api.prefixes.schema + 'url')
              ) === description.url
          );
        if (!alreadyAdded) {
          await this.actions.addShortcut({
            manifest: entry.manifest,
            description,
            url: description.url,
            name: description.name,
            mode: '',
            anonymous: description.anonymous,
            icon: ''
          });
        }
        this.data.muzeSolidCatalogStatus = alreadyAdded
          ? description.name + ' is already in your apps.'
          : description.name + ' added to your apps.';
        this.runtime.host.notify(this.data.muzeSolidCatalogStatus);
        await this.actions.solidCloseDialog(
          this.container.querySelector('.muze-solid-catalog-dialog')
        );
      });
    }
  },
  actions: {
    muzeSolidCatalogPanels(panel) {
      for (const name of ['Apps', 'Manual', 'Sources', 'Info']) {
        this.data['muzeSolidCatalog' + name + 'Panel'] = {
          hidden: name.toLowerCase() === panel ? null : ''
        };
      }
    },
    async muzeSolidCatalogFocusDetails(heading = 'h3') {
      await this.binding.whenIdle();
      const pane = this.container.querySelector('.muze-solid-catalog-details');
      pane.scrollIntoView({ block: 'nearest' });
      pane.querySelector(heading).focus({ preventScroll: true });
    },
    muzeSolidCatalogSelectCategory(id) {
      const choices = this.data.muzeSolidCatalogCategories;
      const choice = choices.find((entry) => entry.id === id) || choices[0];
      const selected = choice?.id || 'all';
      this.runtime.catalogCategory = selected;
      if (this.runtime.catalogModel) {
        this.runtime.catalogModel.state.options.category = selected;
      }
      // Update attributes in place so category activation preserves focus.
      for (const entry of choices) {
        entry.attributes['aria-current'] =
          entry.id === selected ? 'page' : null;
        entry.attributes.tabindex = entry.id === selected ? '0' : '-1';
      }
      this.data.muzeSolidCatalogCategoryTitle = choice?.label || 'All apps';
      this.actions.muzeSolidCatalogPanels(
        selected === 'manual' || selected === 'sources' ? selected : 'apps'
      );
    },
    muzeSolidCatalogRenderCategories() {
      const entries = this.runtime.catalogModel?.state.data || [];
      const names = new Set(entries.map((entry) => entry.category));
      const categories = jaqt.from(
          [...names].map((label) => ({
            id: 'category:' + label,
            label
          }))
        )
        .orderBy({ label: (a, b) => a.label.localeCompare(b.label) })
        .toArray();
      const choices = [
        { id: 'all', label: 'All apps' },
        ...categories,
        { id: 'manual', label: 'Add a link manually' },
        { id: 'sources', label: 'Catalog sources' }
      ];
      const selected = this.runtime.catalogCategory || 'all';
      this.data.muzeSolidCatalogCategories = choices.map((choice) => ({
        ...choice,
        attributes: {
          class:
            'solid-list-row solid-list-state swb-section-choice',
          'data-muze-solid-catalog-category': choice.id,
          'aria-current': choice.id === selected ? 'page' : null,
          tabindex: choice.id === selected ? '0' : '-1'
        }
      }));
      this.data.muzeSolidCatalogCategoryTitle =
        choices.find((choice) => choice.id === selected)?.label || 'All apps';
    },
    async muzeSolidCatalogOperation(action) {
      if (this.runtime.catalogBusy) {
        return;
      }
      this.runtime.catalogBusy = true;
      this.data.muzeSolidCatalogBusy = { disabled: '' };
      this.data.muzeSolidCatalogStatus = 'Loading…';
      try {
        await action();
        if (this.data.muzeSolidCatalogStatus === 'Loading…') {
          this.data.muzeSolidCatalogStatus = '';
        }
      }
      catch (error) {
        this.data.muzeSolidCatalogStatus = '';
        this.runtime.host.message(error);
      }
      finally {
        this.runtime.catalogBusy = false;
        this.data.muzeSolidCatalogBusy = { disabled: null };
      }
    },
    async muzeSolidCatalogRefresh() {
      const catalog = this.runtime.catalog;
      catalog.session = this.runtime.host.session;
      // A failed source records its own status and keeps the previous entries.
      const results = await Promise.all(
        [...catalog.sources.keys()].map((url) => catalog.refresh(url))
      );
      this.actions.muzeSolidCatalogRender();
      const failure = results.find(Boolean);
      if (failure) {
        throw failure;
      }
    },
    muzeSolidCatalogRender() {
      const sources = [...this.runtime.catalog.sources.values()];
      this.data.muzeSolidCatalogSources = sources.map((source) => ({
        id: source.url,
        url: source.url,
        status: source.status
      }));
      this.runtime.catalogModel.state.data = sources.flatMap((source) =>
        source.entries.map((entry) => ({
          ...entry,
          image: { src: entry.icon },
          addAttributes: { 'aria-label': 'Add ' + entry.name },
          infoAttributes: {
            'aria-label': 'More info about ' + entry.name,
            'data-muze-solid-catalog-entry': entry.id
          }
        }))
      );
      this.actions.muzeSolidCatalogRenderCategories();
      this.actions.muzeSolidCatalogSelectCategory(
        this.runtime.catalogCategory || 'all'
      );
    },
    muzeSolidCatalogInitializeList() {
      const owner = this;
      const list = simply.model({
        data: [],
        options: { search: '', category: this.runtime.catalogCategory || 'all' }
      });
      list.addEffect(function (input) {
        return simply.effect(() =>
          jaqt.from(input.current)
            .where((entry) =>
              owner.actions.muzeSolidCatalogMatches(
                entry,
                this.state.options.search,
                this.state.options.category
              )
            )
            .orderBy({ name: owner.actions.muzeSolidCatalogCompare })
            .toArray()
        );
      });
      this.runtime.catalogModel = list;
      this.runtime.catalogEffect = simply.effect(() => {
        this.data.muzeSolidCatalogApps = list.view.current;
        this.data.muzeSolidCatalogEmpty = list.view.current.length
          ? ''
          : 'No apps found. Try another search or catalog source.';
      });
    },
    muzeSolidCatalogCompare(a, b) {
      return a.name.localeCompare(b.name);
    },
    muzeSolidCatalogMatches(entry, search, category) {
      const inCategory =
        category === 'all' || category === 'category:' + entry.category;
      return (
        inCategory &&
        (entry.name + ' ' + entry.description)
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );
    }
  }
};

var componentSources0 = { "launcherBackground": { url: new URL('../../authoring/background-launcherBackground.entries-z7o3fGZV.js', import.meta.url).href } };

var componentSources1 = { "workspaceHome": { url: new URL('../../authoring/workspace-home-workspaceHome.entries-B7oPjPNw.js', import.meta.url).href }, "workspaceMenu": { url: new URL('../../authoring/workspace-home-workspaceMenu.entries-JdYNjla9.js', import.meta.url).href } };

var componentSources2 = { "workspaceControls": { url: new URL('../../authoring/workspace-controls-workspaceControls.entries-DnCDKTAo.js', import.meta.url).href } };

var componentSources3 = { "resourceSelection": { url: new URL('../../authoring/resource-selection-resourceSelection.entries-BYW0IS7H.js', import.meta.url).href } };

var componentSources4 = { "shortcuts": { url: new URL('../../authoring/shortcuts-shortcuts.entries-DWLeGA3I.js', import.meta.url).href } };

var componentSources5 = { "lifecycle": { url: new URL('../../authoring/lifecycle-lifecycle.entries-LlcVYhd0.js', import.meta.url).href } };

var componentSources7 = { "workspaceSettingsService": { url: new URL('../../authoring/workspace-settings-service-workspaceSettingsService.entries-C5goxfJF.js', import.meta.url).href } };

var componentSources9 = { "muzeSolidLauncherCatalog": { url: new URL('../../authoring/catalog-muzeSolidLauncherCatalog.entries-CvR8XzSF.js', import.meta.url).href } };

var sources = { "launcherBackground": componentSources0["launcherBackground"], "workspaceHome": componentSources1["workspaceHome"], "workspaceMenu": componentSources1["workspaceMenu"], "workspaceControls": componentSources2["workspaceControls"], "resourceSelection": componentSources3["resourceSelection"], "shortcuts": componentSources4["shortcuts"], "lifecycle": componentSources5["lifecycle"], "solidDialog": componentSources4$1["solidDialog"], "solidDropdown": componentSources4$1["solidDropdown"], "solidListDetails": componentSources4$1["solidListDetails"], "workspaceSettingsService": componentSources7["workspaceSettingsService"], "solidToolbar": componentSources4$1["solidToolbar"], "muzeSolidLauncherCatalog": componentSources9["muzeSolidLauncherCatalog"] };

const host = shell({
  errorToasts: true,
  accountOptions: {
    components: { workspaceMenu },
    sources: { workspaceMenu: sources.workspaceMenu }
  },
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main,
  components: {
    solidDialog,
    solidListDetails,
    solidToolbar,
    solidDropdown,
    workspaceControls,
    workspaceSettingsService,
    workspaceHome,
    launcherBackground,
    resourceSelection,
    shortcuts,
    muzeSolidLauncherCatalog,
    lifecycle
  },
  data: {
    solidNotice: host.view.data.solidNotice,
    muzeSolidLauncherDropScreen: {hidden: ''},
    muzeSolidLauncherDragScreens: {class: 'launcher muze-solid-launcher-screens'},
    muzeSolidLauncherPrevious: {hidden: ''},
    muzeSolidLauncherNext: {hidden: ''},
    muzeSolidLauncherNavigation: {hidden: ''},
    muzeSolidCatalogApps: [],
    muzeSolidCatalogSources: [],
    muzeSolidCatalogStatus: '',
    muzeSolidCatalogCategories: [],
    muzeSolidCatalogCategoryTitle: 'All apps',
    muzeSolidCatalogAppsPanel: { hidden: null },
    muzeSolidCatalogManualPanel: { hidden: '' },
    muzeSolidCatalogSourcesPanel: { hidden: '' },
    muzeSolidCatalogInfoPanel: { hidden: '' },
    muzeSolidCatalogInfo: {
      name: '',
      text: '',
      screenshot: { src: null, hidden: '' },
      add: {}
    },
    muzeSolidCatalogEmpty: '',
    muzeSolidCatalogBusy: { disabled: null },
    swb_background: { src: null, hidden: '', class: 'launcher-frame' },
    swb_workspaceTitle: 'Solid Workbench',
    swb_workspaceMenu: [],
    swb_restoreApps: { hidden: '' },
    shortcuts: [],
    empty: '',
    resource: '',
    pickerMessage: '',
    pickState: { 'aria-disabled': 'false' },
    cancelState: { hidden: '' },
    workspaceEntries: [],
    workspaceMessage: 'Loading workspace…',
    workspaceButtons: { disabled: null },
    conflictAction: { hidden: '' },
    conflictReview: { hidden: '' },
    localVersion: '',
    podVersion: '',
    contactsLink: { href: '../people/' },
    filesLink: { href: '../files/' },
    presenterLink: { href: '../presenter/' },
    notebookLink: { href: '../notebook/' },
    profileLink: { href: '../profile/' }
  },
  api: {
    AppCatalog,
    readableErrorMessage,
    viewResourceCapability,
    providerCapabilities,
    backgrounds,
    ...directory,
    readApplicationManifest,
    shell,
    WorkspaceBroker,
    WorkspaceState,
    editProfileCapability,
    editPreferencesCapability,
    browseCapability,
    selectRecipientCapability,
    selectionUrl,
    openCollection,
    recoverCollection,
    prefixes,
    valueAt,
    idOf,
    httpUrl,
    launchUrl,
    parseLaunchUrl,
    readFragmentRoute,
    launcherGroups: { ...launcherGroups },
    shortcutMetadata,
    shortcutOrder,
    applyShortcutOrder,
    shortcutOrderPredicate,
    shortcutLaunch,
    applyLaunchOverride,
    overridePredicate,
    applyAnonymousLaunch,
    applyIconOverride,
    anonymousPredicate,
    webShortcutPredicate
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
ui.definition.modules = {
  launcherGroups: {
    sourceUrl: groupSource,
    origin: 'apps/launcher/src/groups.mjs',
    dependencies: ['oldm', './shortcuts.mjs', '@muze-labs/solid-app-data']
  },
  shortcutMetadata: {
    sourceUrl: shortcutMetadataSource,
    origin: 'apps/launcher/src/shortcut-metadata.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-app-data/url.mjs',
      '@muze-labs/solid-preferences/providers.mjs'
    ]
  },
  catalog: {
    sourceUrl: catalogSource,
    origin: 'apps/launcher/src/catalog.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-app-data/state-rdf.mjs',
      '@muze-labs/solid-workspace',
      './manifests.mjs'
    ]
  },
  backgrounds: {
    sourceUrl: backgroundSource,
    origin: 'apps/launcher/src/backgrounds.mjs',
    dependencies: ['@muze-labs/solid-app-data']
  },
  manifests: {
    sourceUrl: manifestSource,
    origin: 'apps/launcher/src/manifests.mjs',
    dependencies: ['@muze-labs/solid-app-data', './shortcuts.mjs']
  },
  shortcuts: {
    sourceUrl: shortcutSource,
    origin: 'apps/launcher/src/shortcuts.mjs',
    dependencies: [
      '@muze-labs/solid-app-data',
      '@muze-labs/solid-app-data/launch.mjs'
    ]
  }
};
// The active workspace chooses its photo during initialization. Let the
// shell wait for that first image without delaying the launcher itself.
const startup = ui.actions.initialize();
host.openingContent = startup.then(() => ui.runtime.backgroundReady);
await startup;
ui.definition.instances = {
  account: host.view
};
window.solidLauncher = {
  host,
  ui,
  get workspace() {
    return ui.runtime.workspace;
  },
  get persistence() {
    return ui.runtime.persistence;
  },
  get store() {
    return ui.runtime.store;
  }
};
globalThis.muzeSolidLauncherApp = ui;
//# sourceMappingURL=index.js.map
