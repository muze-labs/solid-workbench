const selectRecipientCapability =
  'https://vocab.muze.nl/capabilities/select-recipient';
function recipientId(result) {
  const id = result?.['@id'];
  if (typeof id !== 'string') {
    throw capabilityError('Provider did not return a recipient identifier.');
  }
  const uuid = /^urn:uuid:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (uuid.test(id)) {
    return id;
  }
  selectionUrl(result);
  // Validate without normalising a native RDF subject's identity.
  return id;
}
const editPreferencesCapability =
  'https://vocab.muze.nl/capabilities/edit-preferences';
const editProfileCapability =
  'https://vocab.muze.nl/capabilities/edit-profile';
const browseCapability = 'https://vocab.muze.nl/capabilities/browse';
const MEDIA_TYPE = /^[a-z0-9!#$&^_.+-]+\/(?:\*|[a-z0-9!#$&^_.+-]+)$/i;

function browseRequest(input) {
  const allowed = [
    '@context',
    'mode',
    'suggestedName',
    'accept',
    'folder',
    'defaultFolder'
  ];
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => !allowed.includes(key))
  ) {
    throw capabilityError('Unsupported resource selection request.', 'invalid');
  }
  const mode = input.mode === undefined ? 'resource' : input.mode;
  if (
    !['resource', 'open', 'save'].includes(mode) ||
    (input.suggestedName !== undefined &&
      (mode !== 'save' || typeof input.suggestedName !== 'string'))
  ) {
    throw capabilityError('Unsupported resource selection mode.', 'invalid');
  }
  const result = { mode, suggestedName: input.suggestedName ?? '' };
  if (input.accept !== undefined) {
    if (
      mode === 'save' ||
      !Array.isArray(input.accept) ||
      !input.accept.length ||
      input.accept.some(
        (item) => typeof item !== 'string' || !MEDIA_TYPE.test(item.trim())
      )
    ) {
      throw capabilityError('Unsupported media type filter.', 'invalid');
    }
    result.accept = [
      ...new Set(input.accept.map((item) => item.trim().toLowerCase()))
    ];
  }
  if (input.folder !== undefined) {
    let parsed;
    try {
      parsed = new URL(selectionUrl({ '@id': input.folder }));
    }
    catch {
      throw capabilityError('Unsupported starting folder.', 'invalid');
    }
    if (!parsed.pathname.endsWith('/')) {
      throw capabilityError('Starting folder URL must end with /.', 'invalid');
    }
    result.folder = parsed.href;
  }
  if (input.defaultFolder !== undefined) {
    if (
      typeof input.defaultFolder !== 'string' ||
      !input.defaultFolder.trim() ||
      /[\\/?#]/.test(input.defaultFolder) ||
      input.defaultFolder.trim() === '.' ||
      input.defaultFolder.trim() === '..'
    ) {
      throw capabilityError('Unsupported default folder name.', 'invalid');
    }
    result.defaultFolder = input.defaultFolder.trim();
  }
  return result;
}
function capabilityError(message, code = 'failed') {
  const error = new Error('capabilities: ' + message);
  error.code = code;
  return error;
}
function selectionUrl(result) {
  try {
    const url = new URL(result?.['@id']);
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      throw new Error();
    }
    return url.href;
  }
  catch {
    throw capabilityError('Provider did not return a safe resource URL.');
  }
}
function serializable(value) {
  function visit(item, depth) {
    if (depth > 30) {
      throw capabilityError('State nesting is too deep.');
    }
    if (
      item === null ||
      typeof item === 'string' ||
      typeof item === 'boolean' ||
      (typeof item === 'number' && Number.isFinite(item))
    ) {
      return;
    }
    if (
      typeof item !== 'object' ||
      (!Array.isArray(item) &&
        ![Object.prototype, null].includes(Object.getPrototypeOf(item)))
    ) {
      throw capabilityError('State must contain only JSON values.');
    }
    for (const child of Object.values(item)) {
      visit(child, depth + 1);
    }
  }
  visit(value, 0);
  const text = JSON.stringify(value);
  return JSON.parse(text);
}

// Wire validation stays independent of any RDF library. Persistence parses the
// graph and enforces native terms before changing its authoritative checkpoint.
function restorationState(value) {
  if (value === null) {
    return null;
  }
  if (
    !value ||
    typeof value.turtle !== 'string' ||
    (value.opaque !== undefined && typeof value.opaque !== 'string') ||
    Object.keys(value).some((key) => !['turtle', 'opaque'].includes(key))
  ) {
    throw capabilityError(
      'App state requires Turtle and an optional opaque string.'
    );
  }
  return serializable(value);
}

// A private MessagePort owns its calls, cancellation and exactly-once replies.
class PortConnection {
  constructor(port, handle, { timeout = 60000 } = {}) {
    this.port = port;
    this.handle = handle;
    this.timeout = timeout;
    this.pending = new Map();
    this.active = new Map();
    this.closed = false;
    port.onmessage = (event) => this.receive(event.data);
    port.onmessageerror = () => this.close('Message could not be decoded.');
    port.start?.();
  }
  async receive(message) {
    if (this.closed) {
      return;
    }
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      this.close('Invalid capability frame.');
      return;
    }
    if (message.type === 'disconnect') {
      this.close('Application disconnected.', false);
      return;
    }
    const validId = typeof message.id === 'string' && message.id.length > 0;
    const validType = ['call', 'reply', 'cancel'].includes(message.type);
    const validMethod =
      message.type !== 'call' ||
      (typeof message.method === 'string' && message.method.length > 0);
    const validError =
      message.type !== 'reply' ||
      message.error === undefined ||
      (message.error &&
        typeof message.error.code === 'string' &&
        typeof message.error.message === 'string');
    if (!validId || !validType || !validMethod || !validError) {
      this.close('Invalid capability frame.');
      return;
    }
    if (message.type === 'reply') {
      const pending = this.pending.get(message.id);
      if (pending) {
        if (message.error) {
          pending.reject(
            capabilityError(message.error.message, message.error.code)
          );
        }
        else {
          pending.resolve(message.result);
        }
      }
      return;
    }
    if (message.type === 'cancel') {
      this.active.get(message.id)?.abort();
      return;
    }
    if (message.type !== 'call' || this.active.has(message.id)) {
      return;
    }
    if (this.active.size >= 32) {
      this.port.postMessage({
        type: 'reply',
        id: message.id,
        error: { code: 'busy', message: 'capabilities: Too many active calls.' }
      });
      return;
    }
    const controller = new AbortController();
    this.active.set(message.id, controller);
    try {
      const result = await this.handle(message.method, message.input, {
        signal: controller.signal
      });
      if (!this.closed && !controller.signal.aborted) {
        this.port.postMessage({ type: 'reply', id: message.id, result });
      }
    }
    catch (error) {
      if (!this.closed && !controller.signal.aborted) {
        this.port.postMessage({
          type: 'reply',
          id: message.id,
          error: { code: error.code || 'failed', message: error.message }
        });
      }
    }
    finally {
      this.active.delete(message.id);
    }
  }
  call(method, input, { signal, timeout = this.timeout } = {}) {
    if (this.closed || signal?.aborted || this.pending.size >= 32) {
      return Promise.reject(
        capabilityError('Connection unavailable or cancelled.')
      );
    }
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const finish = (callback, value) => {
        if (this.pending.delete(id)) {
          clearTimeout(timer);
          signal?.removeEventListener('abort', cancel);
          callback(value);
        }
      };
      const cancel = () => {
        this.port.postMessage({ type: 'cancel', id });
        finish(reject, capabilityError('Selection cancelled.', 'cancelled'));
      };
      const timer =
        timeout === null
          ? null
          : setTimeout(() => {
              this.port.postMessage({ type: 'cancel', id });
              finish(reject, capabilityError('Request timed out.', 'timeout'));
            }, timeout);
      this.pending.set(id, {
        resolve: (value) => finish(resolve, value),
        reject: (error) => finish(reject, error)
      });
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        this.port.postMessage({ type: 'call', id, method, input });
      }
      catch (error) {
        finish(reject, error);
      }
    });
  }
  close(message = 'Application disconnected.', notify = true) {
    if (this.closed) {
      return;
    }
    this.closed = true;
    if (notify) {
      try {
        this.port.postMessage({ type: 'disconnect' });
      }
      catch {
        // Local settlement must still complete if the port is already gone.
      }
    }
    for (const call of this.pending.values()) {
      call.reject(capabilityError(message, 'disconnected'));
    }
    for (const controller of this.active.values()) {
      controller.abort();
    }
    this.active.clear();
    this.port.close();
  }
}

// Own one private-port participation, independently of window launch policy.
// The host adapter must authenticate the window/source/origin before connecting.
class CapabilityParticipant {
  constructor({
    name,
    capabilities = [],
    getState = () => null,
    restoreState = () => {},
    onRequest,
    onCancel,
    onView,
    onState,
    onContext = () => {},
    beforeCheckpoint = () => {},
    canClose = () => ({ allowed: true }),
    transient = false,
    embedded = false
  } = {}) {
    Object.assign(this, {
      name,
      capabilities,
      getState,
      restoreState,
      onRequest,
      onCancel,
      onView,
      onState,
      onContext,
      beforeCheckpoint,
      canClose,
      transient,
      embedded
    });
    this.generation = crypto.randomUUID();
    this.incoming = new Map();
    this.ready = false;
  }
  async connect(port, { state = null, identity = null } = {}) {
    this.disconnect();
    const peer = new PortConnection(port, (method, input, options) =>
      this.handle(method, input, options)
    );
    this.peer = peer;
    try {
      const registered = await peer.call('register', {
        name: this.name,
        restoring: true,
        generation: this.generation,
        capabilities: this.capabilities
      });
      if (this.peer !== peer || peer.closed) {
        return;
      }
      await this.onContext(registered?.context || null);
      if (this.peer !== peer || peer.closed) {
        return;
      }
      if (identity !== this.restorationIdentity) {
        this.restorationIdentity = identity;
        this.restoreError = '';
        this.restoring = Promise.resolve().then(() => this.restoreState(state));
      }
      await this.restoring;
      if (this.peer !== peer || peer.closed) {
        return;
      }
      this.ready = true;
      await this.publish(peer);
      await peer.call('ready', null);
    }
    catch (error) {
      if (this.peer !== peer || peer.closed) {
        return;
      }
      this.ready = false;
      this.restoreError = error.message;
      await peer
        .call('restore-error', { message: error.message })
        .catch(() => {});
      this.onState?.(error.message, error);
    }
  }
  async handle(method, input, { signal }) {
    if (method === 'view' && this.embedded && this.onView) {
      return this.onView(input);
    }
    if (method === 'can-close') {
      return this.canClose();
    }
    if (method === 'checkpoint') {
      if (!this.ready) {
        throw capabilityError(
          this.restoreError ||
            'App is still restoring. Finish connecting or reload it.',
          'restoring'
        );
      }
      await this.beforeCheckpoint();
      return restorationState(await this.getState());
    }
    if (
      method !== 'capability' ||
      !this.capabilities.includes(input.capability)
    ) {
      throw capabilityError('Unsupported operation.', 'denied');
    }
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const cancel = () => {
        this.incoming.delete(id);
        this.onCancel?.({ id });
        reject(capabilityError('Selection cancelled.', 'cancelled'));
      };
      signal.addEventListener('abort', cancel, { once: true });
      const complete = (result) => {
        signal.removeEventListener('abort', cancel);
        resolve(result);
      };
      this.incoming.set(id, { complete });
      this.onRequest?.({ ...input, id });
    });
  }
  async publish(peer = this.peer) {
    if (this.transient) {
      return;
    }
    if (this.ready && peer && !peer.closed) {
      const state = restorationState(await this.getState());
      if (this.ready && this.peer === peer && !peer.closed) {
        return peer.call('state', state);
      }
    }
  }
  async respond(id, response) {
    const request = this.incoming.get(id);
    if (!request) {
      throw capabilityError('Selection request is no longer active.');
    }
    this.incoming.delete(id);
    request.complete(response);
  }
  disconnect() {
    this.ready = false;
    this.peer?.close();
  }
}

class ManagedApp extends CapabilityParticipant {
  constructor(options = {}) {
    const task = new URL(location.href).searchParams.has('solid-apps-task');
    const embedded = task && window.parent !== window;
    super({ ...options, transient: task, embedded });
    this.onPreferences = options.onPreferences || (() => {});
    this.onFocus = options.onFocus || (() => {});
    this.waitForPresentation = options.waitForPresentation || false;
    this.task = task;
    this.parent = this.embedded ? window.parent : window.opener;
    this.listen = (event) => this.offer(event);
    window.addEventListener('message', this.listen);
    try {
      this.resume = this.task
        ? null
        : JSON.parse(sessionStorage.getItem('solid-apps.managed') || 'null');
    }
    catch {}
    this.tick = setInterval(() => this.announce(), 400);
    window.addEventListener('pageshow', () => this.announce());
    window.addEventListener('pagehide', () => this.peer?.close());
    if (this.task && this.parent) {
      // No credentials or resource data: the host validates source and origin
      // before transferring its scoped port in response to this readiness ping.
      queueMicrotask(() =>
        this.parent.postMessage(
          {
            type: 'solid-apps:embedded-ready',
            generation: this.generation,
            presentation: this.waitForPresentation ? 'explicit' : 'load'
          },
          '*'
        )
      );
    }
  }
  presentationReady({ ownHeader = false } = {}) {
    if (!this.task || !this.parent || !this.resume) {
      return;
    }
    const { id, origin } = this.resume;
    // Allow queued bindings to settle without requiring a hidden frame to paint.
    setTimeout(() => {
      if (this.ready && this.resume?.id === id) {
        this.parent.postMessage(
          { type: 'solid-apps:presentation-ready', id, ...(ownHeader ? { ownHeader } : {}) },
          origin
        );
      }
    }, 0);
  }

  requestPresentationClose() {
    if (!this.embedded || !this.ready || !this.parent || !this.resume) {
      return false;
    }
    const { id, key, origin } = this.resume;
    // Presentation remains reachable if the broker port disconnects: the host
    // must still offer its ordinary unsaved-edit/discard guard in that case.
    this.parent.postMessage(
      { type: 'solid-apps:presentation-close', id, key },
      origin
    );
    return true;
  }

  announce() {
    if (this.task) {
      return;
    }
    if (this.resume && this.parent?.closed) {
      this.peer?.close('Workspace closed.');
      window.close();
    }
    else if (this.resume && this.parent) {
      this.parent.postMessage(
        {
          type: 'solid-apps:resume',
          ...this.resume,
          generation: this.generation,
          reconnect: !this.peer || this.peer.closed
        },
        this.resume.origin
      );
    }
  }
  async offer(event) {
    const message = event.data;
    if (message?.type === 'solid-apps:presentation-focus') {
      if (
        this.task &&
        this.ready &&
        this.peer &&
        !this.peer.closed &&
        event.source === this.parent &&
        event.origin === this.resume?.origin &&
        message.id === this.resume.id &&
        message.key === this.resume.key
      ) {
        await this.onFocus();
      }
      return;
    }
    if (
      !this.parent ||
      event.source !== this.parent ||
      message?.type !== 'solid-apps:offer' ||
      !event.ports[0] ||
      typeof message.id !== 'string' ||
      typeof message.key !== 'string'
    ) {
      return;
    }
    // Retire the old channel before browser storage can fail. Direct port
    // consumers also retire it in connect(); disconnect is idempotent.
    this.disconnect();
    this.parentTarget =
      typeof message.focusTarget === 'string' &&
      /^solid-apps-launcher-[0-9a-f-]{36}$/.test(message.focusTarget)
        ? message.focusTarget
        : null;
    this.resume = { id: message.id, key: message.key, origin: event.origin };
    if (!this.task) {
      sessionStorage.setItem('solid-apps.managed', JSON.stringify(this.resume));
    }
    await this.connect(event.ports[0], {
      state: message.state,
      identity: JSON.stringify(this.resume)
    });
  }
  async handle(method, input, options) {
    if (
      method === 'preferences-update' &&
      this.capabilities.includes(editPreferencesCapability)
    ) {
      return this.onPreferences(input);
    }
    return super.handle(method, input, options);
  }
  async respond(id, response) {
    await super.respond(id, response);
    try {
      // Targeting the existing context during this gesture activates tabs in
      // browsers which ignore cross-origin opener.focus(). Never navigate it.
      if (
        this.parent &&
        !this.parent.closed &&
        this.parentTarget &&
        window.navigator.userActivation?.isActive
      ) {
        const destination = window.open('', this.parentTarget);
        if (destination && destination !== this.parent) {
          destination.close();
        }
      }
      this.parent?.focus();
    }
    catch {}
  }
  embeddedProvider(capability) {
    if (!this.peer || !this.ready) {
      throw capabilityError(
        'Open this app through Launcher to use embedded capabilities.'
      );
    }
    return this.peer.call('embed-provider', { capability });
  }
  beginEmbedded(url, capability, presentation = 'task') {
    if (!this.peer || !this.ready) {
      throw capabilityError(
        'Open this app through Launcher to use embedded capabilities.'
      );
    }
    return this.peer.call('embed', { url, capability, presentation });
  }
  requestEmbedded(id, input, options) {
    return this.peer.call(
      'embed-call',
      { id, input: serializable(input) },
      { ...options, timeout: null }
    );
  }
  updateEmbeddedView(id, input) {
    return this.peer.call('embed-view', { id, input });
  }
  canCloseEmbedded(id) {
    return this.peer.call('embed-can-close', { id });
  }
  endEmbedded(id) {
    return this.peer.call('embed-close', { id });
  }
}

function markDefinitionMaps(definition) {
  if (definition.api) {
    simply.mergeable(definition.api);
  }
  const events = definition.events;
  if (events) {
    simply.mergeable(events);
    for (const descriptor of Object.values(events)) {
      if (descriptor) {
        simply.mergeable(descriptor);
      }
    }
  }
  for (const component of Object.values(definition.components || {})) {
    if (component) {
      markDefinitionMaps(component);
    }
  }
}

function destroyWorkbenchApp() {
  const errors = [];
  try {
    this.eventBindings?.destroy();
  }
  catch (error) {
    errors.push(error);
  }
  try {
    if (Object.hasOwn(this.actions || {}, 'cleanup')) {
      this.actions.cleanup();
    }
  }
  catch (error) {
    errors.push(error);
  }
  if (errors.length === 1) {
    throw errors[0];
  }
  if (errors.length > 1) {
    throw new AggregateError(errors, 'solid-app-data: App cleanup failed');
  }
}

function prepareDefinition(definition) {
  markDefinitionMaps(definition);
  return { destroy: destroyWorkbenchApp, ...definition };
}

// SimplyFlow owns composition, bindings and runtime feature definitions.
// Sources contain optional same-build authoring URLs, never startup payloads.
function exposeDefinition(view, sources) {
  const options = view.components.app;
  const sections = [
    'templates',
    'styles',
    'commands',
    'actions',
    'shortcuts',
    'behaviors',
    'routes',
    'transformers',
    'events'
  ];
  view.definition = {
    components: options.components,
    overrides: Object.fromEntries(
      sections.map((name) => [name, options[name] || {}])
    ),
    sources,
    get dependencies() {
      return Object.keys(view.api || {});
    },
    context: 'this.data, this.actions, this.api, this.runtime, this.container'
  };
  return view;
}

// RFC 3987 characters, with percent escapes kept verbatim.
const ucschar = '\\u00A0-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFEF\\u{10000}-\\u{1FFFD}\\u{20000}-\\u{2FFFD}\\u{30000}-\\u{3FFFD}\\u{40000}-\\u{4FFFD}\\u{50000}-\\u{5FFFD}\\u{60000}-\\u{6FFFD}\\u{70000}-\\u{7FFFD}\\u{80000}-\\u{8FFFD}\\u{90000}-\\u{9FFFD}\\u{A0000}-\\u{AFFFD}\\u{B0000}-\\u{BFFFD}\\u{C0000}-\\u{CFFFD}\\u{D0000}-\\u{DFFFD}\\u{E1000}-\\u{EFFFD}';
const iprivate = '\\uE000-\\uF8FF\\u{F0000}-\\u{FFFFD}\\u{100000}-\\u{10FFFD}';
const nameChars = `a-zA-Z0-9._~!$&'()*+,;=\\-${ucschar}`;
const component = extra => new RegExp(`^(?:[${nameChars}${extra}]|%[0-9a-fA-F]{2})*$`, 'u');
const pathPattern = component(':@/');
const queryPattern = component(':@/?'+iprivate);
const fragmentPattern = component(':@/?');
const userPattern = component(':');
const hostPattern = component('');

function parts(value, requireAbsolute=false, requireHTTPHost=true) {
	if (typeof value != 'string') throw new TypeError('Expected an IRI string')
	if (/[\u0000-\u0020\u007F-\u009F]/.test(value)) throw new TypeError(`Invalid IRI: ${value}`)
	const match = /^(?:([a-z][a-z0-9+.-]*):)?(?:\/\/([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/is.exec(value);
	if (!match) throw new TypeError(`Invalid IRI: ${value}`)
	const [, scheme, authority, path, query, fragment] = match;
	if (requireAbsolute && !scheme) throw new TypeError(`Expected an absolute IRI: ${value}`)
	if (!pathPattern.test(path) || (query && !queryPattern.test(query.slice(1)))
		|| (fragment && !fragmentPattern.test(fragment.slice(1)))
		|| (!scheme && authority === undefined && path.split('/')[0].includes(':'))) {
		throw new TypeError(`Invalid IRI: ${value}`)
	}
	if (authority !== undefined) {
		const host = authority.slice(authority.lastIndexOf('@')+1);
		const user = authority.includes('@') ? authority.slice(0, authority.lastIndexOf('@')) : '';
		const match = /^(\[[^\]]+\]|[^:]*)(?::([0-9]*))?$/.exec(host);
		if (!userPattern.test(user) || !match) throw new TypeError(`Invalid IRI authority: ${value}`)
		if (match[1].startsWith('[')) {
			// URL is used only to validate IPv6, never to transform an IRI.
			if (!/^\[v[0-9a-f]+\.[a-z0-9._~!$&'()*+,;=:\-]+\]$/i.test(match[1])) {
				try { new URL(`http://${match[1]}/`); }
				catch { throw new TypeError(`Invalid IP literal: ${value}`) }
			}
		} else if (!hostPattern.test(match[1])) throw new TypeError(`Invalid IRI host: ${value}`)
		if (requireHTTPHost && /^https?$/i.test(scheme) && !match[1]) throw new TypeError(`Missing HTTP host: ${value}`)
	} else if (requireHTTPHost && /^https?$/i.test(scheme)) throw new TypeError(`Missing HTTP authority: ${value}`)
	return {scheme, authority, path, query, fragment}
}

// Validation depends only on the string, never on mutable prefixes or bases.
// Bound retention so repeated predicates/datatypes are cheap on large datasets.
const validatedIRIs = new Set();
function absoluteIRI(value) {
	if (!validatedIRIs.has(value)) {
		parts(value, true);
		if (validatedIRIs.size >= 1024) validatedIRIs.delete(validatedIRIs.values().next().value);
		validatedIRIs.add(value);
	}
	return value
}

function join({scheme, authority, path, query, fragment}) {
	return (scheme ? scheme+':' : '') + (authority === undefined ? '' : '//'+authority)
		+ path + (query ?? '') + (fragment ?? '')
}

// RFC 3986 section 5.2.4. Preserve empty path segments and percent escapes.
function removeDotSegments(path) {
	let output = '';
	while (path) {
		if (path.startsWith('../')) path = path.slice(3);
		else if (path.startsWith('./')) path = path.slice(2);
		else if (path.startsWith('/./') || path == '/.') path = '/'+path.slice(3);
		else if (path.startsWith('/../') || path == '/..') {
			path = '/'+path.slice(4);
			output = output.slice(0, Math.max(0, output.lastIndexOf('/')));
		} else if (path == '.' || path == '..') path = '';
		else {
			const end = path.indexOf('/', path.startsWith('/') ? 1 : 0);
			if (end < 0) { output += path; path = ''; }
			else { output += path.slice(0, end); path = path.slice(end); }
		}
	}
	return output
}

// Namespace strings are concatenated with a local name before they identify a
// resource. For example, <http://> plus localhost is a complete HTTP identifier.
function namespaceIRI(value) {
	parts(value, true, false);
	return value
}

function resolveNamespaceReference(value, base) {
	return resolveReference(value, base, namespaceIRI)
}

function resolveIRIReference(value, base) {
	return resolveReference(value, base, absoluteIRI)
}

function resolveReference(value, base, validate) {
	if (typeof value == 'string' && /^[a-z][a-z0-9+.-]*:/i.test(value)) return validate(value)
	const ref = parts(value);
	if (base == null) throw new TypeError(`Cannot resolve a relative IRI without a base: ${value}`)
	const target = parts(base, true);
	if (ref.authority !== undefined) {
		target.authority = ref.authority;
		target.path = removeDotSegments(ref.path);
		target.query = ref.query;
	} else if (!ref.path) {
		target.query = ref.query ?? target.query;
	} else {
		if (!ref.path.startsWith('/') && target.authority === undefined && !target.path.startsWith('/')) {
			throw new TypeError(`Base IRI does not support relative paths: ${base}`)
		}
		const directory = target.authority !== undefined && !target.path ? '/'
			: target.path.slice(0, target.path.lastIndexOf('/')+1);
		target.path = removeDotSegments(ref.path.startsWith('/') ? ref.path : directory+ref.path);
		target.query = ref.query;
	}
	target.fragment = ref.fragment;
	return validate(join(target))
}

function expandIRI(value, namespaceFor, separator, base) {
	value = value?.id ?? value;
	if (typeof value != 'string') throw new TypeError('Expected an IRI string')
	const index = value.indexOf(separator);
	if (index >= 0) {
		const prefix = value.slice(0, index);
		const namespace = namespaceFor(prefix);
		if (namespace !== undefined) return absoluteIRI(namespaceIRI(namespace)+value.slice(index+separator.length))
		// An unresolved OLDM shorthand must not silently become a relative path.
		if (separator != ':' && !/[:/?#]/.test(prefix)) throw new TypeError(`Unknown prefix: ${prefix}`)
	}
	return resolveIRIReference(value, base)
}

function shortenIRI(value, entries, separator, canonicalize=value => value) {
	value = canonicalize(value);
	for (const [prefix, iri] of entries) {
		const namespace = canonicalize(iri);
		if (value.startsWith(namespace)) {
			namespaceIRI(iri);
			return prefix+separator+value.slice(namespace.length)
		}
	}
	return value
}

function relativeIRI(value, base, separator='$') {
	const target = parts(value, true);
	if (base == null) return value
	const origin = parts(base, true);
	if (target.scheme !== origin.scheme || target.authority !== origin.authority) return value
	const suffix = (target.query ?? '')+(target.fragment ?? '');
	const candidates = [];
	if (target.path == origin.path) {
		if (target.query == origin.query) candidates.push(target.fragment ?? '');
		if (target.query !== undefined) candidates.push(suffix);
	}
	if (origin.authority !== undefined || origin.path.startsWith('/')) {
		const directory = origin.authority !== undefined && !origin.path ? '/' : origin.path.slice(0, origin.path.lastIndexOf('/')+1);
		const from = directory.split('/').slice(0, -1);
		const to = target.path.split('/');
		let common = 0;
		while (common < from.length && common < to.length-1 && from[common] == to[common]) common++;
		let path = '../'.repeat(from.length-common)+to.slice(common).join('/');
		if (!path || path.startsWith('/') || path.split('/')[0].includes(':') || path.split('/')[0].includes(separator)) path = './'+path;
		candidates.push(path+suffix);
		if (target.path.startsWith('/') && !target.path.startsWith('//')) candidates.push(target.path+suffix);
	}
	// A relative spelling is useful only if it preserves the exact RDF identifier.
	return candidates.filter(candidate => {
		try { return resolveIRIReference(candidate, base) === value }
		catch { return false }
	}).sort((a, b) => a.length-b.length)[0] ?? value
}

// Turtle adapter support: escape reserved local-name characters, preserving %HH.
const pnBase = 'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}';
const pnChars = pnBase+'0-9_\\-\\u00B7\\u0300-\\u036F\\u203F-\\u2040';
const prefixPattern = new RegExp(`^(?:[${pnBase}](?:[${pnChars}.]*[${pnChars}])?)?$`, 'u');
const firstLocal = new RegExp(`^[${pnBase}_:0-9]$`, 'u');
const restLocal = new RegExp(`^[${pnChars}:]$`, 'u');
function turtlePrefixedIRI(value, entries) {
	for (const [prefix, namespace] of entries) {
		if (!prefixPattern.test(prefix) || !value.startsWith(namespace)) continue
		const local = Array.from(value.slice(namespace.length));
		let escaped = '';
		let valid = true;
		for (let i=0; i<local.length; i++) {
			const char = local[i];
			if (char == '%' && /^[0-9a-f]{2}$/i.test(local.slice(i+1, i+3).join(''))) {
				escaped += local.slice(i, i+3).join(''); i += 2;
			} else if ((i ? restLocal : firstLocal).test(char) || (char == '.' && i && i < local.length-1)) escaped += char;
			else if ("_~.-!$&'()*+,;=/?#@%".includes(char)) escaped += '\\'+char;
			else { valid = false; break }
		}
		if (valid) return prefix+':'+escaped
	}
	return null
}

// Stop as soon as a matching namespace is found; avoid materializing all
// context prefixes for every property in a combined graph view.
function* orderedPrefixes(context)
{
	for (const prefix of context.prefixOrder) {
		yield [prefix, context.prefixes[prefix]];
	}
}

function oldm$2(options)
{
	return new Context(options)
}

const rdfType = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const rdfFirst = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#first';
const rdfRest = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#rest';

const aliases = {
	'http://schema.org/': 'https://schema.org/'
};

const prefixes$1 = {
	acl:    'http://www.w3.org/ns/auth/acl#',
	acp:    'http://www.w3.org/ns/solid/acp#',
	dcterms:'http://purl.org/dc/terms/',
	foaf:   'http://xmlns.com/foaf/0.1/',
	ldn:    'https://www.w3.org/ns/ldn#',
	ldp:    'http://www.w3.org/ns/ldp#',
	notify: 'http://www.w3.org/ns/solid/notifications#',
	oidc:   'http://www.w3.org/ns/solid/oidc#',
	owl:    'http://www.w3.org/2002/07/owl#',
	pim:    'http://www.w3.org/ns/pim/space#',
	rdf:    'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
	rdfs:   'http://www.w3.org/2000/01/rdf-schema#',
	schema: 'https://schema.org/',
	solid:  'http://www.w3.org/ns/solid/terms#',
	stat:   'http://www.w3.org/ns/posix/stat#',
	turtle: 'http://www.w3.org/ns/iana/media-types/text/turtle#',
	vcard:  'http://www.w3.org/2006/vcard/ns#',
	xsd:    'http://www.w3.org/2001/XMLSchema#'
};

function literal$2(value, options={})
{
	let result;
	if (typeof value == 'string' || value instanceof String) {
		result = new String(value);
	}
	else if (typeof value == 'number' || value instanceof Number) {
		result = new Number(value);
	}
	else {
		throw new TypeError('literal expects a string or number')
	}

	const type = options.type ?? value?.type;
	const language = options.language ?? value?.language;
	if (type !== undefined) {
		result.type = absoluteIRI(type);
	}
	if (language !== undefined) {
		result.language = language;
	}
	return result
}

function one$1(values, whichOne='last')
{
	let result = values;
	if (Array.isArray(values)) {
		if (whichOne=='last') {
			result = values[values.length-1];
		} else if (whichOne=='first') {
			result = values[0];
		} else if (typeof whichOne=='function') {
			result = whichOne(values);			
		} else {
			throw new Error('Unknown value for whichOne parameter')
		}
	}
	return result
}

function many$3(values)
{
	if (Array.isArray(values)) {
		return values
	}
	if (values == null) {
		return []
	}
	return [values]
}

function first$1(...values)
{
	for (const value of values) {
		if (value!==null && value!==undefined) {
			return value
		}
	}
	return null
}

function values$1(value)
{
	if (Array.isArray(value) && !(value instanceof Collection$1)) {
		return value
	}
	if (value === undefined) {
		return []
	}
	return [value]
}

function mergeValue(existing, value, graph, property)
{
	const result = values$1(existing);
	for (const item of values$1(value)) {
		const comparable = comparisonValue(item, graph, property);
		if (!result.some(existingItem => sameValue(comparisonValue(existingItem, graph, property), comparable))) {
			result.push(item);
		}
	}
	if (result.length == 0) {
		return undefined
	}
	if (result.length == 1) {
		return result[0]
	}
	return result
}

function sameValue(left, right)
{
	if (left === right) {
		return true
	}
	if (left instanceof NamedNode && right instanceof NamedNode) {
		return left.id == right.id
	}
	if (left instanceof NamedNode && typeof right == 'string') {
		return left.id == right
	}
	if (typeof left == 'string' && right instanceof NamedNode) {
		return left == right.id
	}
	if (left instanceof Collection$1 && right instanceof Collection$1) {
		return left.length == right.length
			&& left.every((item, index) => sameValue(item, right[index]))
	}
	if (isLiteral(left) && isLiteral(right)) {
		return String(left) == String(right)
			&& left?.type == right?.type
			&& (left?.language ?? '') == (right?.language ?? '')
	}
	return false
}

function comparisonValue(value, graph, property)
{
	// A primitive string in .a is a class IRI. Only boxed strings are literals here.
	if (property == 'a' && typeof value == 'string') {
		return value
	}
	if (!graph || (typeof value != 'string' && !(value instanceof String))) {
		return value
	}
	const defaultType = value.language
		? 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString'
		: 'http://www.w3.org/2001/XMLSchema#string';
	return literal$2(value, {
		type: graph.fullURI(value.type ?? defaultType),
		language: value.language ?? ''
	})
}


function sameSourceValue(left, right)
{
	if (left === right) {
		return true
	}
	if (left instanceof NamedNode && right instanceof NamedNode) {
		return left.id == right.id
	}
	if (left instanceof NamedNode && typeof right == 'string') {
		return left.id == right
	}
	if (typeof left == 'string' && right instanceof NamedNode) {
		return left == right.id
	}
	if (left instanceof Collection$1 && right instanceof Collection$1) {
		return left.length == right.length
			&& left.every((item, index) => sameSourceValue(item, right[index]))
	}
	if (isLiteral(left) && isLiteral(right)) {
		const leftType = left?.type;
		const rightType = right?.type;
		const leftLanguage = left?.language;
		const rightLanguage = right?.language;
		return String(left) == String(right)
			&& (!leftType || !rightType || leftType == rightType)
			&& (!leftLanguage || !rightLanguage || leftLanguage == rightLanguage)
	}
	return false
}

function resolveValue(value, subjects, context)
{
	if (value instanceof Collection$1) {
		const collection = new Collection$1(context);
		for (const item of value) {
			collection.push(resolveValue(item, subjects, context));
		}
		return collection
	}
	if (Array.isArray(value)) {
		return value.map(item => resolveValue(item, subjects, context))
	}
	if (value instanceof NamedNode && subjects[value.id]) {
		return subjects[value.id]
	}
	return value
}

function isLiteral(value)
{
	return (
		value instanceof String
		|| value instanceof Number
		|| typeof value == 'boolean'
		|| typeof value == 'string'
		|| typeof value == 'number'
	)
}

class Context {
	#buildingSubjects = false

	constructor(options)
	{
		const clientPrefixes = options?.prefixes ?? {};
		this.prefixes = {...prefixes$1, ...clientPrefixes};
		this.prefixOrder = [
			...Object.keys(clientPrefixes),
			...Object.keys(prefixes$1).filter(prefix => !(prefix in clientPrefixes))
		];
		if (!this.prefixes['xsd']) {
			this.prefixes['xsd'] = 'http://www.w3.org/2001/XMLSchema#';
			this.prefixOrder.push('xsd');
		}
		this.parser = options?.parser;
		this.writer = options?.writer;
		this.patchWriter = options?.patchWriter;
		this.graphs = [];
		this.graphsByUrl = Object.create(null);
		this.defaultGraph = options?.defaultGraph ?? null;
		this.separator = options?.separator ?? '$';
		this.baseURI = options?.baseURI;
		this.aliases = {...aliases, ...(options?.aliases ?? {})};

		Object.defineProperty(this, 'subjects', {
			get() {
				return this.getSubjects()
			}
		});

		Object.defineProperty(this, 'data', {
			get() {
				return Object.values(this.subjects)
			}
		});
	}

	parse(input, url, type)
	{
		const {quads, prefixes} = this.parser(input, url, type);
		if (prefixes) {
			for (let prefix in prefixes) {
				let prefixURL = prefixes[prefix];
				prefixURL = resolveNamespaceReference(prefixURL, url);

				if (!this.prefixes[prefix]) {
					this.prefixes[prefix] = prefixURL;
					this.prefixOrder.push(prefix);
				}
			}
		}
		return this.addGraph(new Graph(quads, url, type, prefixes, this, input))
	}

	addGraph(graph)
	{
		if (!graph?.url) {
			throw new Error('Cannot add graph without a url')
		}

		const existing = this.graphsByUrl[graph.url];
		if (existing) {
			const index = this.graphs.indexOf(existing);
			if (index >= 0) {
				this.graphs[index] = graph;
			}
		} else {
			this.graphs.push(graph);
		}
		this.graphsByUrl[graph.url] = graph;
		return graph
	}

	graph(url)
	{
		return this.graphsByUrl[this.fullURI(url)]
	}

	set(subject, predicate, value, options={})
	{
		return this.resolveGraph(subject, options).set(subject, predicate, value, {prefixPreference: 'context'})
	}

	add(subject, predicate, value, options={})
	{
		return this.resolveGraph(subject, options).add(subject, predicate, value, {prefixPreference: 'context'})
	}

	delete(subject, predicate=null, value=undefined, options={})
	{
		const graph = this.resolveGraph(subject, options);
		if (arguments.length < 3) {
			return graph.delete(subject, predicate, undefined, {prefixPreference: 'context', hasValue: false})
		}
		return graph.delete(subject, predicate, value, {prefixPreference: 'context', hasValue: true})
	}

	resolveGraph(subject, options={})
	{
		if (options.graph) {
			return this.getGraphOption(options.graph)
		}

		if (subject instanceof BlankNode$1 && subject.graph instanceof Graph) {
			return subject.graph
		}

		const id = this.subjectID(subject);
		if (id) {
			const exactGraph = this.graphsByUrl[id];
			if (exactGraph) {
				return exactGraph
			}

			const documentGraph = this.graphsByUrl[this.documentURL(id)];
			if (documentGraph) {
				return documentGraph
			}

			const subjectSources = this.graphs.filter(graph => graph.subjects[id]);
			if (subjectSources.length == 1) {
				return subjectSources[0]
			}
			if (subjectSources.length > 1) {
				throw new Error(`Cannot choose a source graph for ${id}. Use context.set/add/delete(..., { graph }) or graph.set/add/delete(...) to choose one explicitly.`)
			}
		}

		if (this.defaultGraph) {
			return this.getGraphOption(this.defaultGraph)
		}

		if (this.graphs.length == 1) {
			return this.graphs[0]
		}

		throw new Error('Cannot choose a source graph. Use context.set/add/delete(..., { graph }) or graph.set/add/delete(...) to choose one explicitly.')
	}

	getGraphOption(graph)
	{
		if (graph instanceof Graph) {
			if (!this.graphs.includes(graph)) {
				throw new Error('The selected graph is not part of this context')
			}
			return graph
		}

		const resolved = this.graph(graph);
		if (!resolved) {
			throw new Error(`Unknown graph: ${graph}`)
		}
		return resolved
	}

	documentURL(id)
	{
		try {
			const url = new URL(id);
			url.hash = '';
			return url.href
		} catch(err) {
			return id
		}
	}

	sources(subject, predicate=null, value=undefined)
	{
		if (!subject) {
			return [...this.graphs]
		}

		if (subject instanceof BlankNode$1 && !(subject instanceof NamedNode)) {
			return this.sourcesForBlankNode(subject, predicate, value, arguments.length >= 3)
		}

		const id = this.subjectID(subject);
		if (!id) {
			return []
		}

		return this.graphs.filter(graph => {
			const graphSubject = graph.subjects[id];
			return graphSubject
				&& this.subjectHasSource(graphSubject, predicate, value, arguments.length >= 3)
		})
	}

	sourcesForBlankNode(subject, predicate, value, hasValue)
	{
		const graph = subject.graph;
		if (!(graph instanceof Graph)) {
			return []
		}
		if (this.subjectHasSource(subject, predicate, value, hasValue)) {
			return [graph]
		}
		return []
	}

	subjectHasSource(subject, predicate, value, hasValue)
	{
		if (!predicate) {
			return true
		}

		const property = subject.graph instanceof Graph
			? subject.graph.propertyName(predicate == 'a' ? rdfType : this.fullURI(predicate), 'context')
			: this.propertyName(predicate);
		if (!(property in subject)) {
			return false
		}
		if (!hasValue) {
			return true
		}

		if (property == 'a' && subject.graph instanceof Graph) {
			const graph = subject.graph;
			value = graph.normalizeTypeValue(value, 'context');
			const comparable = comparisonValue(value, graph, 'a');
			return values$1(subject.a).some(item => sameValue(comparisonValue(item, graph, 'a'), comparable))
		}

		return values$1(subject[property]).some(item => sameSourceValue(item, value))
	}

	subjectID(subject)
	{
		if (subject?.id) {
			return this.fullURI(subject.id)
		}
		if (typeof subject == 'string') {
			return this.fullURI(subject)
		}
		return null
	}

	propertyName(predicate)
	{
		if (predicate?.id) {
			predicate = predicate.id;
		}
		const fullPredicate = predicate == 'a' ? rdfType : this.fullURI(predicate);
		if (fullPredicate == rdfType) {
			return 'a'
		}
		return shortenIRI(fullPredicate, orderedPrefixes(this), this.separator, iri => this.canonicalURI(iri))
	}

	get(shortID)
	{
		return this.subjects[this.fullURI(shortID)]
	}

	getSubjects()
	{
		const subjects = Object.create(null);

		this.#buildingSubjects = true;
		try {
			for (const graph of this.graphs) {
				for (const id of Object.keys(graph.subjects)) {
					if (!subjects[id]) {
						subjects[id] = this.contextSubject(new NamedNode(id, this));
					}
				}
			}

			for (const graph of this.graphs) {
				for (const [id, subject] of Object.entries(graph.subjects)) {
					this.mergeSubject(subjects[id], subject, subjects);
				}
			}
		} finally {
			this.#buildingSubjects = false;
		}

		return subjects
	}

	mergeSubject(target, source, subjects)
	{
		for (const [predicate, value] of Object.entries(source)) {
			if (predicate == 'id') {
				continue
			}

			const contextPredicate = predicate == 'a'
				? 'a'
				: this.propertyName(source.graph.fullURI(predicate, null, 'source'));
			target[contextPredicate] = mergeValue(
				target[contextPredicate],
				resolveValue(value, subjects, this),
				contextPredicate == 'a' ? source.graph : null, contextPredicate
			);
		}
	}

	contextSubject(subject)
	{
		const context = this;
		return new Proxy(subject, {
			set(target, property, value, receiver) {
				if (context.#buildingSubjects || typeof property == 'symbol' || property == 'id' || property == 'graph') {
					return Reflect.set(target, property, value, receiver)
				}

				context.set(target.id, property, value);
				context.updateContextProperty(target, property);
				return true
			},

			deleteProperty(target, property) {
				if (context.#buildingSubjects || typeof property == 'symbol' || property == 'id' || property == 'graph') {
					return Reflect.deleteProperty(target, property)
				}

				context.delete(target.id, property);
				context.updateContextProperty(target, property);
				return true
			}
		})
	}

	updateContextProperty(target, property)
	{
		const updated = this.get(target.id);
		if (updated && property in updated) {
			target[property] = updated[property];
		} else {
			delete target[property];
		}
	}

	fullURI(value, separator=null)
	{
		return expandIRI(value, prefix => Object.hasOwn(this.prefixes, prefix) ? this.prefixes[prefix] : undefined, separator ?? this.separator, this.baseURI)
	}

	shortURI(iri, separator=null)
	{
		return shortenIRI(absoluteIRI(iri), orderedPrefixes(this), separator ?? this.separator)
	}

	relativeURI(iri, base=this.baseURI)
	{
		return relativeIRI(iri, base, this.separator)
	}

	canonicalURI(uri)
	{
		uri = String(uri);
		for (const [alias, canonical] of Object.entries(this.aliases)) {
			if (uri.startsWith(alias)) {
				return canonical + uri.substring(alias.length)
			}
		}
		return uri
	}

	setType(literal, shortType)
	{
		if (!shortType) {
			return literal
		}
		if (typeof literal == 'string') {
			literal = new String(literal);
		} else if (typeof literal == 'number') {
			literal = new Number(literal);
		}
		if (typeof literal !== 'object') {
			throw new Error('cannot set type on ',literal,shortType)
		}
		literal.type = this.fullURI(shortType);
		return literal
	}

	getType(literal)
	{
		if (literal && typeof literal == 'object') {
			return literal.type
		}
		return null
	}
}

class Graph
{
	#blankNodes = Object.create(null)

	constructor(quads, url, mimetype, prefixes, context, originalSource=null)
	{
		this.mimetype = mimetype;
		this.url      = url;
		this.baseURI = url.split('#')[0];
		this.prefixes = prefixes;
		this.context  = context;
		this.originalSource = originalSource;
		this.subjects = Object.create(null);
		this.#readCollections(quads);
		for (let quad of quads) {
			let subject;
			if (quad.subject.termType=='BlankNode') {
				if (quad.predicate.id == rdfFirst || quad.predicate.id == rdfRest) {
					continue
				}
				subject = this.addBlankNode(quad.subject.id);
			} else {
				subject = this.addNamedNode(quad.subject.id);
			}
			subject.addPredicate(quad.predicate.id, quad.object);
		}
		if (this.subjects[url]) {
			this.primary = this.subjects[url];
		} else {
			this.primary = null;
		}
		Object.defineProperty(this, 'data', {
			get() {
				return Object.values(this.subjects)
			}
		});
	}

	#readCollections(quads)
	{
		const first = new Map();
		const rest = new Map();
		for (const quad of quads) {
			if (quad.subject.termType != 'BlankNode') {
				continue
			}
			if (quad.predicate.id == rdfFirst) {
				first.set(quad.subject.id, quad.object);
			}
			else if (quad.predicate.id == rdfRest) {
				rest.set(quad.subject.id, quad.object.id);
			}
		}

		const collections = new Map();
		for (const quad of quads) {
			if (quad.object.termType == 'BlankNode'
				&& quad.predicate.id != rdfRest && first.has(quad.object.id)) {
				collections.set(quad.object.id, this.addCollection(quad.object.id));
			}
		}

		for (const [head, collection] of collections) {
			const visited = new Set();
			let id = head;
			while (first.has(id) && !visited.has(id)) {
				visited.add(id);
				collection.push(this.getValue(first.get(id)));
				id = rest.get(id);
			}
		}
	}

	addNamedNode(uri)
	{
		// make sure any relative uri subject ids are fully qualified
		const absURI = this.fullURI(uri);
		if (!this.subjects[absURI]) {
			this.subjects[absURI] = new NamedNode(absURI, this);
		}
		return this.subjects[absURI]
	}

	addBlankNode(id)
	{
		if (!this.#blankNodes[id]) {
			this.#blankNodes[id] = new BlankNode$1(this);
		}
		return this.#blankNodes[id]
	}

	addCollection(id)
	{
		if (!this.#blankNodes[id]) {
			this.#blankNodes[id] = new Collection$1(this);
		}
		return this.#blankNodes[id]
	}

	write()
	{
		return this.context.writer(this)
	}

	patch()
	{
		if (!this.context.patchWriter) {
			throw new Error('Cannot generate a patch without a configured patchWriter')
		}
		return this.context.patchWriter(this)
	}

	get(shortID)
	{
		return this.subjects[this.fullURI(shortID)]
	}

	prefixEntries(preference='source')
	{
		const sourcePrefixes = this.prefixes ?? {};
		const sourceOrder = Object.keys(sourcePrefixes);
		const contextPrefixes = this.context.prefixes ?? {};
		const contextOrder = this.context.prefixOrder ?? Object.keys(contextPrefixes);
		const entries = [];
		const seen = new Set();
		const seenIRIs = new Set();
		const add = (prefixes, order, skipKnownIRIs=false) => {
			for (const prefix of order) {
				if (!Object.prototype.hasOwnProperty.call(prefixes, prefix)) {
					continue
				}
				const iri = prefixes[prefix];
				if (!seen.has(prefix) && (!skipKnownIRIs || !seenIRIs.has(iri))) {
					entries.push([prefix, iri]);
					seen.add(prefix);
					seenIRIs.add(iri);
				}
			}
			for (const prefix of Object.keys(prefixes)) {
				const iri = prefixes[prefix];
				if (!seen.has(prefix) && (!skipKnownIRIs || !seenIRIs.has(iri))) {
					entries.push([prefix, iri]);
					seen.add(prefix);
					seenIRIs.add(iri);
				}
			}
		};

		if (preference == 'context') {
			add(contextPrefixes, contextOrder);
			add(sourcePrefixes, sourceOrder, true);
		} else {
			add(sourcePrefixes, sourceOrder);
			add(contextPrefixes, contextOrder, true);
		}
		return entries
	}

	prefixDeclarations(preference='source')
	{
		return Object.fromEntries(this.prefixEntries(preference))
	}

	propertyName(predicate, preference='source')
	{
		if (predicate?.id) {
			predicate = predicate.id;
		}
		const fullPredicate = predicate == 'a' ? rdfType : this.fullURI(predicate, null, preference);
		if (predicate == 'a' || fullPredicate == rdfType) {
			return 'a'
		}
		return shortenIRI(fullPredicate, this.prefixEntries('source'), this.context.separator, iri => this.context.canonicalURI(iri))
	}

	set(subject, predicate, value, options={})
	{
		const preference = options.prefixPreference ?? 'source';
		const node = this.ensureSubject(subject, preference);
		const property = this.propertyName(predicate, preference);

		if (property == 'a') {
			node.a = this.normalizeTypeValues(value, preference);
		} else {
			node[property] = this.normalizeValues(value, preference);
		}
		return node
	}

	add(subject, predicate, value, options={})
	{
		const preference = options.prefixPreference ?? 'source';
		const node = this.ensureSubject(subject, preference);
		const property = this.propertyName(predicate, preference);
		const newValue = property == 'a'
			? this.normalizeTypeValues(value, preference)
			: this.normalizeValues(value, preference);

		node[property] = mergeValue(node[property], newValue, this, property);
		return node
	}

	delete(subject, predicate=null, value=undefined, options={})
	{
		const preference = options.prefixPreference ?? 'source';
		const hasValue = options.hasValue ?? arguments.length >= 3;
		const node = this.findSubject(subject, preference);
		if (!node) {
			return false
		}

		if (!predicate) {
			if (node.id) {
				delete this.subjects[node.id];
				if (this.primary === node) {
					this.primary = null;
				}
			}
			return true
		}

		const property = this.propertyName(predicate, preference);
		if (!(property in node)) {
			return false
		}

		if (!hasValue) {
			delete node[property];
			return true
		}

		const deleteValues = (property == 'a'
			? values$1(this.normalizeTypeValues(value, preference))
			: values$1(this.normalizeValues(value, preference)))
			.map(item => comparisonValue(item, this, property));
		const remaining = values$1(node[property])
			.filter(item => !deleteValues.some(deleteValue => sameValue(comparisonValue(item, this, property), deleteValue)));

		if (remaining.length == values$1(node[property]).length) {
			return false
		}
		if (remaining.length == 0) {
			delete node[property];
		} else if (remaining.length == 1) {
			node[property] = remaining[0];
		} else {
			node[property] = remaining;
		}
		return true
	}

	ensureSubject(subject, preference='source')
	{
		if (subject instanceof BlankNode$1 && !(subject instanceof NamedNode)) {
			if (subject.graph !== this) {
				throw new Error('Cannot write a blank node into a different graph')
			}
			return subject
		}

		if (subject instanceof NamedNode) {
			return this.addNamedNode(subject.id)
		}

		return this.addNamedNode(this.fullURI(subject, null, preference))
	}

	findSubject(subject, preference='source')
	{
		if (subject instanceof BlankNode$1 && !(subject instanceof NamedNode)) {
			return subject.graph === this ? subject : null
		}
		const id = subject?.id ? subject.id : this.fullURI(subject, null, preference);
		return this.subjects[id]
	}

	normalizeValues(value, preference='source')
	{
		if (Array.isArray(value) && !(value instanceof Collection$1)) {
			return value.map(item => this.normalizeValue(item, preference))
		}
		return this.normalizeValue(value, preference)
	}

	normalizeValue(value, preference='source')
	{
		if (value instanceof Collection$1) {
			const collection = new Collection$1(this);
			for (const item of value) {
				collection.push(this.normalizeValue(item, preference));
			}
			return collection
		}
		if (value instanceof NamedNode) {
			return this.addNamedNode(value.id)
		}
		if (value instanceof BlankNode$1) {
			if (value.graph !== this) {
				throw new Error('Cannot write a blank node into a different graph')
			}
			return value
		}
		if ((value instanceof String || value instanceof Number)
			&& value.type !== undefined) {
			const type = this.fullURI(value.type, null, preference);
			if (type !== value.type) {
				return literal$2(value, {type})
			}
		}
		if (this.looksLikeURI(value, preference)) {
			return this.addNamedNode(this.fullURI(value, null, preference))
		}
		return value
	}

	normalizeTypeValues(value, preference='source')
	{
		if (Array.isArray(value) && !(value instanceof Collection$1)) {
			return value.map(item => this.normalizeTypeValue(item, preference))
		}
		return this.normalizeTypeValue(value, preference)
	}

	normalizeTypeValue(value, preference='source')
	{
		if (value instanceof Collection$1 && value.graph === this) {
			return value
		}
		if (value instanceof String || value instanceof Number || value instanceof Collection$1
			|| (value instanceof BlankNode$1 && !(value instanceof NamedNode))) {
			return this.normalizeValue(value, preference)
		}
		return this.fullURI(value, null, preference)
	}

	looksLikeURI(value, preference='source')
	{
		if (typeof value != 'string') {
			return false
		}
		if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
			return true
		}
		const index = value.indexOf(this.context.separator);
		return index >= 0 && this.prefixEntries(preference).some(([prefix]) => prefix == value.slice(0, index))
	}

	fullURI(value, separator=null, preference='source')
	{
		return expandIRI(value, prefix => this.prefixEntries(preference).find(([name]) => name == prefix)?.[1], separator ?? this.context.separator, this.baseURI)
	}

	shortURI(iri, separator=null, preference='source')
	{
		return shortenIRI(absoluteIRI(iri), this.prefixEntries(preference), separator ?? this.context.separator)
	}

	relativeURI(iri, base=this.baseURI)
	{
		return relativeIRI(iri, base, this.context.separator)
	}

	/**
	 * This sets the type of a literal, usually one of the xsd types
	 */
	setType(literal, type)
	{
		const fullType = this.fullURI(type);
		return this.context.setType(literal, fullType)
	}

	/**
	 * This returns the type of a literal, or null
	 */
	getType(literal)
	{
		return this.context.getType(literal)
	}

	setLanguage(value, language)
	{
		if (typeof value == 'string' || typeof value == 'number') {
			value = literal$2(value);
		}
		if (typeof value !== 'object') {
			throw new Error('cannot set language on ',value)
		}
		value.language = language;
		return value
	}

	getValue(object)
	{
		let result;
		if (object.termType=='Literal') {
			result = object.value;
			let datatype = object.datatype?.id;
			if (datatype) {
				result = this.setType(result, datatype);
			}
			let language = object.language;
			if (language) {
				result = literal$2(result, {language});
			}
		} else if (object.termType=='BlankNode') {
			result = this.addBlankNode(object.id);
		} else {
			result = this.addNamedNode(object.id);
		}
		return result
	}


}

let BlankNode$1 = class BlankNode
{

	constructor(graph)
	{
		Object.defineProperty(this, 'graph', {
			value: graph,
			writable: false,
			enumerable: false
		});
	}

	addPredicate(predicate, object)
	{
		if (predicate.id) {
			predicate = predicate.id;
		}
		if (predicate==rdfType) {
			const type = object.termType == 'NamedNode' ? object.id : this.graph.getValue(object);
			this.addType(object.termType == 'Literal' && typeof type == 'string' ? literal$2(type) : type);
		} else {
			const value = this.graph.getValue(object);
			predicate = this.graph.propertyName(predicate);
			if (!this[predicate]) {
				this[predicate] = value;
			} else if (Array.isArray(this[predicate])) {
				this[predicate].push(value);
			} else {
				this[predicate] = [ this[predicate], value];
			}
		}
	}

	/**
	 * Class IRIs use strings; other rdf:type objects keep their RDF term kind.
	 */
	addType(type)
	{
		type = this.graph.normalizeTypeValue(type);
		if (this.a === undefined) {
			this.a = type;
		} else {
			if (!Array.isArray(this.a) || this.a instanceof Collection$1) {
				this.a = [ this.a ];
			}
			this.a.push(type);
		}
	}
};

class NamedNode extends BlankNode$1
{
	constructor(id, graph)
	{
		super(graph);
		Object.defineProperty(this, 'id', {
			value: id,
			writable: false,
			enumerable: true
		});
	}
}

let Collection$1 = class Collection extends Array
{
	constructor(graph)
	{
		super();
		Object.defineProperty(this, 'graph', {
			value: graph,
			writable: false,
			enumerable: false
		});
	}
};

var coreModule = /*#__PURE__*/Object.freeze({
  __proto__: null,
  BlankNode: BlankNode$1,
  Collection: Collection$1,
  Context: Context,
  Graph: Graph,
  NamedNode: NamedNode,
  aliases: aliases,
  default: oldm$2,
  first: first$1,
  literal: literal$2,
  many: many$3,
  one: one$1,
  prefixes: prefixes$1,
  rdfType: rdfType
});

const RDF_FIRST = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#first';
const RDF_REST = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#rest';
const RDF_LANG_STRING = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString';
const RDF_NIL = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#nil';
const XSD = 'http://www.w3.org/2001/XMLSchema#';

function namedNode(id) {
	return {termType: 'NamedNode', id}
}

function blankNode(id) {
	return {termType: 'BlankNode', id}
}

function variable(id) {
	return {termType: 'Variable', id}
}

function literal$1(value, datatype=XSD+'string', language='') {
	return {
		termType: 'Literal',
		value,
		datatype: namedNode(datatype),
		language
	}
}

function quad(subject, predicate, object) {
	return {subject, predicate, object}
}

class TurtleParser {
	#input
	#url
	#base
	#position = 0
	#blankNode = 0
	#quads = []
	#prefixes = Object.create(null)
	#blankNodes = Object.create(null)

	constructor(input, url) {
		this.#input = input;
		this.#url = url;
		this.#base = url;
		this.#prefixes.rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
		this.#prefixes.xsd = XSD;
	}

	parse() {
		while (!this.done()) {
			this.skip();
			if (this.done()) {
				break
			}
			if (this.matchDirective()) {
				this.parseDirective();
			} else {
				this.parseTriples();
			}
		}
		return {
			quads: this.#quads,
			prefixes: this.#prefixes
		}
	}

	matchDirective() {
		return this.startsWith('@prefix')
			|| this.startsWith('@base')
			|| this.startsWith('PREFIX')
			|| this.startsWith('BASE')
	}

	parseDirective() {
		if (this.consume('@prefix') || this.consume('PREFIX')) {
			this.skip();
			const prefix = this.readPrefixLabel();
			this.skip();
			const iri = this.readIRIReference();
			this.#prefixes[prefix] = resolveNamespaceReference(iri, this.#base);
			this.skip();
			if (this.peek() == '.') {
				this.#position++;
			}
			return
		}
		if (this.consume('@base') || this.consume('BASE')) {
			this.skip();
			this.#base = this.resolveIRI(this.readIRIReference());
			this.skip();
			if (this.peek() == '.') {
				this.#position++;
			}
			return
		}
		this.error('Expected directive');
	}

	parseTriples() {
		const subject = this.parseSubject();
		this.skip();
		this.parsePredicateObjectList(subject);
		this.skip();
		this.expect('.');
	}

	parsePredicateObjectList(subject) {
		while (true) {
			this.skip();
			if (this.peek() == ']' || this.peek() == '.') {
				return
			}
			const predicate = this.parsePredicate();
			this.skip();
			this.parseObjectList(subject, predicate);
			this.skip();
			if (this.peek() != ';') {
				return
			}
			while (this.peek() == ';') {
				this.#position++;
				this.skip();
				if (this.peek() == ']' || this.peek() == '.') {
					return
				}
				break
			}
		}
	}

	parseObjectList(subject, predicate) {
		while (true) {
			const object = this.parseObject();
			this.#quads.push(quad(subject, predicate, object));
			this.skip();
			if (this.peek() != ',') {
				return
			}
			this.#position++;
			this.skip();
		}
	}

	parseSubject() {
		this.skip();
		const char = this.peek();
		if (char == '[') {
			return this.parseBlankNodePropertyList()
		}
		if (char == '(') {
			return this.parseCollection()
		}
		return this.parseResource()
	}

	parsePredicate() {
		if (this.tokenIs('a')) {
			this.#position++;
			return namedNode(rdfType)
		}
		return this.parseResource()
	}

	parseObject() {
		this.skip();
		const char = this.peek();
		if (char == '[') {
			return this.parseBlankNodePropertyList()
		}
		if (char == '(') {
			return this.parseCollection()
		}
		if (char == '<' || char == '_' || this.looksLikePrefixedName()) {
			return this.parseResource()
		}
		if (char == '"' || char == "'") {
			return this.parseStringLiteral()
		}
		if (this.startsWith('true') && this.tokenEnds(4)) {
			this.#position += 4;
			return literal$1('true', XSD+'boolean')
		}
		if (this.startsWith('false') && this.tokenEnds(5)) {
			this.#position += 5;
			return literal$1('false', XSD+'boolean')
		}
		return this.parseNumericLiteral()
	}

	parseResource() {
		this.skip();
		if (this.peek() == '<') {
			return namedNode(this.resolveIRI(this.readIRIReference()))
		}
		if (this.startsWith('_:')) {
			return this.readBlankNodeLabel()
		}
		return namedNode(this.expandPrefixedName(this.readPrefixedName()))
	}

	parseBlankNodePropertyList() {
		this.expect('[');
		this.skip();
		const node = this.newBlankNode();
		if (this.peek() == ']') {
			this.#position++;
			return node
		}
		this.parsePredicateObjectList(node);
		this.skip();
		this.expect(']');
		return node
	}

	parseCollection() {
		this.expect('(');
		this.skip();
		if (this.peek() == ')') {
			this.#position++;
			return namedNode(RDF_NIL)
		}
		let firstNode = null;
		let previousNode = null;
		while (this.peek() != ')') {
			const currentNode = this.newBlankNode();
			if (previousNode) {
				this.#quads.push(quad(previousNode, namedNode(RDF_REST), currentNode));
			}
			const object = this.parseObject();
			this.#quads.push(quad(currentNode, namedNode(RDF_FIRST), object));
			firstNode ??= currentNode;
			previousNode = currentNode;
			this.skip();
		}
		this.expect(')');
		this.#quads.push(quad(previousNode, namedNode(RDF_REST), namedNode(RDF_NIL)));
		return firstNode
	}

	parseStringLiteral() {
		const value = this.readString();
		this.skip();
		if (this.peek() == '@') {
			this.#position++;
			return literal$1(value, RDF_LANG_STRING, this.readLanguageTag())
		}
		if (this.consume('^^')) {
			this.skip();
			const datatype = this.parseResource();
			return literal$1(value, datatype.id)
		}
		return literal$1(value)
	}

	parseNumericLiteral() {
		const rest = this.#input.slice(this.#position);
		// Turtle 1.1 numeric grammar: a decimal needs fractional digits.
		// Match doubles first so 1.e2 stays valid, but 1234. ends an integer.
		// https://www.w3.org/TR/turtle/#grammar-production-NumericLiteral
		const double = /^[+-]?(?:[0-9]+\.[0-9]*|\.[0-9]+|[0-9]+)[eE][+-]?[0-9]+/;
		const decimal = /^[+-]?[0-9]*\.[0-9]+/;
		const integer = /^[+-]?[0-9]+/;
		const match = rest.match(double) || rest.match(decimal) || rest.match(integer);
		if (!match) {
			this.error('Expected object');
		}
		const value = match[0];
		this.#position += value.length;
		let datatype = XSD+'integer';
		if (/[eE]/.test(value)) {
			datatype = XSD+'double';
		} else if (value.includes('.')) {
			datatype = XSD+'decimal';
		}
		return literal$1(value, datatype)
	}

	readIRIReference() {
		this.expect('<');
		let result = '';
		while (!this.done()) {
			const char = this.next();
			if (char == '>') {
				return result
			}
			if (char == '\\') {
				result += this.readEscape();
			} else {
				result += char;
			}
		}
		this.error('Unclosed IRI reference');
	}

	readString() {
		const quote = this.next();
		let triple = false;
		if (this.peek() == quote && this.#input[this.#position+1] == quote) {
			triple = true;
			this.#position += 2;
		}
		let result = '';
		while (!this.done()) {
			if (triple && this.peek() == quote && this.#input[this.#position+1] == quote && this.#input[this.#position+2] == quote) {
				this.#position += 3;
				return result
			}
			const char = this.next();
			if (!triple && char == quote) {
				return result
			}
			if (char == '\\') {
				result += this.readEscape();
			} else {
				result += char;
			}
		}
		this.error('Unclosed string literal');
	}

	readEscape() {
		const char = this.next();
		switch (char) {
			case 't': return '\t'
			case 'b': return '\b'
			case 'n': return '\n'
			case 'r': return '\r'
			case 'f': return '\f'
			case '"': return '"'
			case "'": return "'"
			case '\\': return '\\'
			case 'u': return String.fromCodePoint(parseInt(this.readChars(4), 16))
			case 'U': return String.fromCodePoint(parseInt(this.readChars(8), 16))
			default: return char
		}
	}

	readPrefixLabel() {
		const name = this.readName();
		this.expect(':');
		return name
	}

	readPrefixedName() {
		const prefix = this.readName();
		this.expect(':');
		const local = this.readLocalName();
		return {prefix, local}
	}

	readBlankNodeLabel() {
		this.expect('_');
		this.expect(':');
		const id = this.readName();
		if (!id) {
			this.error('Expected blank node label');
		}
		this.#blankNodes[id] ??= blankNode(id);
		return this.#blankNodes[id]
	}

	readLanguageTag() {
		const match = this.#input.slice(this.#position).match(/^[a-zA-Z]+(?:-[a-zA-Z0-9]+)*/);
		if (!match) {
			this.error('Expected language tag');
		}
		this.#position += match[0].length;
		return match[0]
	}

	readName() {
		const match = this.#input.slice(this.#position).match(/^[A-Za-z][A-Za-z0-9_-]*/);
		if (!match) {
			return ''
		}
		this.#position += match[0].length;
		return match[0]
	}

	readLocalName() {
		let local = '';
		while (!this.done()) {
			const char = this.peek();
			if (char == '\\') {
				this.#position++;
				const escaped = this.next();
				if (!escaped || !"_~.-!$&'()*+,;=/?#@%".includes(escaped)) this.error('Invalid local-name escape');
				local += escaped;
				continue
			}
			if (/\s/.test(char) || [';', ',', '[', ']', '(', ')', '<', '>', '"', "'", '#'].includes(char)) break
			if (char == '.' && (!this.#input[this.#position+1] || /[\s;,\[\]()#]/.test(this.#input[this.#position+1]))) break
			local += char;
			this.#position++;
		}
		return local
	}

	readChars(length) {
		const result = this.#input.slice(this.#position, this.#position+length);
		if (result.length != length || !/^[0-9a-fA-F]+$/.test(result)) {
			this.error('Invalid unicode escape');
		}
		this.#position += length;
		return result
	}

	expandPrefixedName({prefix, local}) {
		if (!(prefix in this.#prefixes)) {
			this.error(`Unknown prefix: ${prefix}`);
		}
		return this.#prefixes[prefix]+local
	}

	resolveIRI(iri) {
		return resolveIRIReference(iri, this.#base)
	}

	newBlankNode() {
		return blankNode(`b${++this.#blankNode}`)
	}

	looksLikePrefixedName() {
		const rest = this.#input.slice(this.#position);
		return /^([A-Za-z][A-Za-z0-9_-]*)?:/.test(rest)
	}

	tokenIs(token) {
		return this.startsWith(token) && this.tokenEnds(token.length)
	}

	tokenEnds(length) {
		const next = this.#input[this.#position+length];
		return !next || /[\s;,\.\[\]\(\)]/.test(next)
	}

	skip() {
		while (!this.done()) {
			const char = this.peek();
			if (/\s/.test(char)) {
				this.#position++;
				continue
			}
			if (char == '#') {
				while (!this.done() && this.peek() != '\n' && this.peek() != '\r') {
					this.#position++;
				}
				continue
			}
			break
		}
	}

	startsWith(value) {
		return this.#input.startsWith(value, this.#position)
	}

	consume(value) {
		if (!this.startsWith(value)) {
			return false
		}
		this.#position += value.length;
		return true
	}

	expect(value) {
		if (!this.consume(value)) {
			this.error(`Expected ${value}`);
		}
	}

	peek() {
		return this.#input[this.#position]
	}

	next() {
		return this.#input[this.#position++]
	}

	done() {
		return this.#position >= this.#input.length
	}

	error(message) {
		const line = this.#input.slice(0, this.#position).split(/\r\n|\r|\n/).length;
		const lineStart = Math.max(this.#input.lastIndexOf('\n', this.#position-1), this.#input.lastIndexOf('\r', this.#position-1)) + 1;
		const column = this.#position - lineStart + 1;
		throw new SyntaxError(`${message} at ${line}:${column}`)
	}
}

const turtleParser = (input, uri) => new TurtleParser(input, uri).parse();

const turtleWriter = async (source) => {
	const writer = new TurtleWriter(source);
	return writer.write()
};

class TurtleWriter {
	#source
	#prefixes
	#usedPrefixes = new Set()
	#blankNode = 0
	#blankNodeIds = new Map()
	#referenceCounts = new WeakMap()

	constructor(source) {
		this.#source = source;
		this.#prefixes = source.prefixEntries('source');
	}

	write() {
		this.countAnonymousReferences();
		const lines = [];
		for (const [id, subject] of Object.entries(this.#source.subjects)) {
			const properties = this.getProperties(subject);
			if (!properties.length) {
				continue
			}
			lines.push(`${this.resource(id)} ${this.propertyList(properties)} .`);
			lines.push('');
		}
		// Labeled nodes are queued before their properties are written. A cycle
		// therefore refers back to its label instead of expanding recursively.
		for (const [subject, id] of this.#blankNodeIds) {
			if (subject instanceof Collection$1) {
				lines.push(...this.collectionStatements(subject, id));
			}
			else {
				const properties = this.getProperties(subject);
				if (properties.length) {
					lines.push(`_:${id} ${this.propertyList(properties)} .`);
				}
			}
		}
		const declarations = [`@base <${absoluteIRI(this.#source.baseURI)}> .`];
		for (const [prefix, iri] of this.#prefixes) {
			if (this.#usedPrefixes.has(prefix)) {
				declarations.push(`@prefix ${prefix}: <${this.escapeIRI(iri)}> .`);
			}
		}
		return [...declarations, '', ...lines].join('\n').trim()+'\n'
	}

	countAnonymousReferences() {
		const visited = new WeakSet();
		const pending = Object.values(this.#source.subjects)
			.flatMap(subject => Object.values(subject));
		while (pending.length) {
			const value = pending.pop();
			if (value instanceof NamedNode) {
				continue
			}
			if (value instanceof BlankNode$1 || value instanceof Collection$1) {
				const count = this.#referenceCounts.get(value) ?? 0;
				this.#referenceCounts.set(value, count+1);
				if (visited.has(value)) {
					continue
				}
				visited.add(value);
				pending.push(...Object.values(value));
			}
			else if (Array.isArray(value)) {
				pending.push(...value);
			}
		}
	}

	getProperties(subject) {
		const properties = [];
		if (subject.a && this.values(subject.a).length) {
			const types = this.values(subject.a).map(type => (typeof type == 'string' || type?.id)
				? this.resource(this.#source.fullURI(type))
				: this.object(type));
			properties.push(['a', types]);
		}
		for (const [predicate, value] of Object.entries(subject)) {
			if (predicate == 'id' || predicate == 'a') {
				continue
			}
			const values = this.values(value);
			if (!values.length) {
				continue
			}
			properties.push([
				this.resource(this.#source.fullURI(predicate)),
				values.map(item => this.object(item))
			]);
		}
		return properties
	}

	propertyList(properties) {
		return properties
			.map(([predicate, objects]) => `${predicate} ${objects.join(', ')}`)
			.join(' ;\n\t')
	}

	object(value) {
		if (value instanceof Collection$1) {
			if (value.length && this.#referenceCounts.get(value) > 1) {
				return `_:${this.blankNodeID(value)}`
			}
			return `(${value.map(item => this.object(item)).join(' ')})`
		}
		if (value instanceof NamedNode) {
			return this.resource(value.id)
		}
		if (value instanceof BlankNode$1) {
			return this.blankNode(value)
		}
		return this.literal(value)
	}

	blankNode(value) {
		if (this.#referenceCounts.get(value) > 1) {
			return `_:${this.blankNodeID(value)}`
		}
		const properties = this.getProperties(value);
		if (!properties.length) {
			return `_:${this.blankNodeID(value)}`
		}
		return `[ ${this.propertyList(properties)} ]`
	}

	collectionStatements(collection, id) {
		const lines = [];
		let subject = `_:${id}`;
		for (let index=0; index<collection.length; index++) {
			const rest = index+1 < collection.length
				? `_:b${++this.#blankNode}`
				: this.resource(RDF_NIL);
			const object = this.object(collection[index]);
			lines.push(`${subject} ${this.resource(RDF_FIRST)} ${object} ;`+
				` ${this.resource(RDF_REST)} ${rest} .`);
			subject = rest;
		}
		return lines
	}

	literal(value) {
		let raw = value;
		if (value instanceof String) {
			raw = String(value);
		} else if (value instanceof Number) {
			raw = String(Number(value));
		} else if (typeof value == 'boolean' || typeof value == 'number') {
			raw = String(value);
		}

		const quoted = `"${this.escapeString(String(raw))}"`;
		const language = value?.language;
		if (language) {
			return `${quoted}@${language}`
		}

		const type = this.#source.getType(value);
		if (!type || type == XSD+'string' || type == 'xsd$string') {
			return quoted
		}
		return `${quoted}^^${this.resource(this.#source.fullURI(type))}`
	}

	resource(id) {
		const prefixed = turtlePrefixedIRI(absoluteIRI(id), this.#prefixes);
		if (prefixed !== null) {
			this.#usedPrefixes.add(prefixed.slice(0, prefixed.indexOf(':')));
			return prefixed
		}
		return `<${this.#source.relativeURI(id)}>`
	}

	values(value) {
		if (Array.isArray(value) && !(value instanceof Collection$1)) {
			return value
		}
		return [value]
	}

	blankNodeID(node) {
		if (!this.#blankNodeIds.has(node)) {
			this.#blankNodeIds.set(node, `b${++this.#blankNode}`);
		}
		return this.#blankNodeIds.get(node)
	}

	escapeIRI(value) {
		return String(value).replace(/\\/g, '\\\\').replace(/>/g, '\\>')
	}

	escapeString(value) {
		return value
			.replace(/\\/g, '\\\\')
			.replace(/"/g, '\\"')
			.replace(/\n/g, '\\n')
			.replace(/\r/g, '\\r')
			.replace(/\t/g, '\\t')
	}
}


const turtlePatchWriter = async (source) => {
	if (source.originalSource == null) {
		throw new Error('Cannot generate a patch without the original graph source')
	}

	const currentSource = await turtleWriter(source);
	const original = turtleParser(source.originalSource, source.url).quads;
	const current = turtleParser(currentSource, source.url).quads;
	const patch = solidPatchChanges(original, current, {
		quad,
		variable,
		blankNode
	});

	return serializePatch(source, patch.inserts, patch.deletes, patch.where)
};

function diffQuads(original, current)
{
	const originalByKey = new Map(original.map(quad => [quadKey(quad), quad]));
	const currentByKey = new Map(current.map(quad => [quadKey(quad), quad]));

	const deletes = [];
	const inserts = [];
	for (const [key, quad] of originalByKey) {
		if (!currentByKey.has(key)) {
			deletes.push(quad);
		}
	}
	for (const [key, quad] of currentByKey) {
		if (!originalByKey.has(key)) {
			inserts.push(quad);
		}
	}
	return {inserts, deletes}
}

function quadKey(quad)
{
	return [
		termKey(quad.subject),
		termKey(quad.predicate),
		termKey(quad.object)
	].join(' ')
}

function termKey(term)
{
	if (!term) {
		return ''
	}
	if (term.termType == 'Literal') {
		return [
			'Literal',
			term.value,
			term.language ?? '',
			term.datatype?.id ?? ''
		].join('\u0000')
	}
	return `${term.termType}\u0000${term.id ?? ''}`
}

function solidPatchChanges(original, current, factory)
{
	const originalAnonymous = anonymousUnits(original);
	const currentAnonymous = anonymousUnits(current);
	const {deletedUnits, insertedUnits} = diffAnonymousUnits(originalAnonymous.units, currentAnonymous.units);
	const anonymousDeletes = [];
	const anonymousInserts = [];
	const where = [];

	for (const unit of deletedUnits) {
		assertOwnedAnonymousUnit(unit, 'delete');
		const variableQuads = mapBlankNodes(unit.quads, name => factory.variable(name), factory.quad, 'old');
		where.push(...variableQuads);
		anonymousDeletes.push(...variableQuads);
	}

	for (const unit of insertedUnits) {
		assertOwnedAnonymousUnit(unit, 'insert');
		anonymousInserts.push(...mapBlankNodes(unit.quads, name => factory.blankNode(name), factory.quad, 'insert'));
	}

	const plainOriginal = original.filter(quad => !originalAnonymous.quadKeys.has(quadKey(quad)));
	const plainCurrent = current.filter(quad => !currentAnonymous.quadKeys.has(quadKey(quad)));
	const plainDiff = diffQuads(plainOriginal, plainCurrent);

	assertPatchable(plainDiff.inserts, 'insert changes outside an owned anonymous value');
	assertPatchable(plainDiff.deletes, 'delete changes outside an owned anonymous value');

	return {
		where,
		deletes: [...plainDiff.deletes, ...anonymousDeletes],
		inserts: [...plainDiff.inserts, ...anonymousInserts]
	}
}

function anonymousUnits(quads)
{
	const outgoing = blankSubjectIndex(quads);
	const incoming = blankObjectIndex(quads);
	const units = [];
	const quadKeys = new Set();

	for (const edge of quads) {
		if (!isBlankNode(edge.object) || isBlankNode(edge.subject)) {
			continue
		}
		const closure = blankNodeClosure(edge.object, outgoing);
		const canonical = canonicalBlankNode(edge.object, outgoing);
		const unitQuads = [edge, ...closure.quads];
		for (const quad of unitQuads) {
			quadKeys.add(quadKey(quad));
		}
		units.push({
			edge,
			quads: unitQuads,
			blankNodeIds: closure.blankNodeIds,
			incoming,
			cyclic: closure.cyclic || canonical.cyclic,
			signature: [termKey(edge.subject), termKey(edge.predicate), canonical.key].join(' ')
		});
	}

	return {units, quadKeys}
}

function blankSubjectIndex(quads)
{
	const index = new Map();
	for (const quad of quads) {
		if (!isBlankNode(quad.subject)) {
			continue
		}
		const id = termValue(quad.subject);
		if (!index.has(id)) {
			index.set(id, []);
		}
		index.get(id).push(quad);
	}
	return index
}

function blankObjectIndex(quads)
{
	const index = new Map();
	for (const quad of quads) {
		if (!isBlankNode(quad.object)) {
			continue
		}
		const id = termValue(quad.object);
		if (!index.has(id)) {
			index.set(id, []);
		}
		index.get(id).push(quad);
	}
	return index
}

function blankNodeClosure(root, outgoing)
{
	const blankNodeIds = new Set();
	const quads = [];
	const stack = [root];
	let cyclic = false;

	while (stack.length) {
		const term = stack.pop();
		const id = termValue(term);
		if (blankNodeIds.has(id)) {
			cyclic = true;
			continue
		}
		blankNodeIds.add(id);
		for (const quad of outgoing.get(id) ?? []) {
			quads.push(quad);
			if (isBlankNode(quad.object)) {
				stack.push(quad.object);
			}
		}
	}

	return {quads, blankNodeIds, cyclic}
}

function canonicalBlankNode(term, outgoing, memo=new Map(), path=new Set())
{
	const id = termValue(term);
	if (memo.has(id)) {
		return memo.get(id)
	}
	if (path.has(id)) {
		return {key: '[cycle]', cyclic: true}
	}

	path.add(id);
	let cyclic = false;
	const properties = (outgoing.get(id) ?? []).map(quad => {
		const object = canonicalTerm(quad.object, outgoing, memo, path);
		cyclic ||= object.cyclic;
		return `${termKey(quad.predicate)} ${object.key}`
	}).sort();
	path.delete(id);

	const result = {
		key: `BlankNode(${properties.join('|')})`,
		cyclic
	};
	memo.set(id, result);
	return result
}

function canonicalTerm(term, outgoing, memo, path)
{
	if (isBlankNode(term)) {
		return canonicalBlankNode(term, outgoing, memo, path)
	}
	return {key: termKey(term), cyclic: false}
}

function diffAnonymousUnits(original, current)
{
	const originalBySignature = groupUnitsBySignature(original);
	const currentBySignature = groupUnitsBySignature(current);
	const signatures = new Set([...originalBySignature.keys(), ...currentBySignature.keys()]);
	const deletedUnits = [];
	const insertedUnits = [];

	for (const signature of signatures) {
		const originalUnits = originalBySignature.get(signature) ?? [];
		const currentUnits = currentBySignature.get(signature) ?? [];
		const unchanged = Math.min(originalUnits.length, currentUnits.length);
		deletedUnits.push(...originalUnits.slice(unchanged));
		insertedUnits.push(...currentUnits.slice(unchanged));
	}

	return {deletedUnits, insertedUnits}
}

function groupUnitsBySignature(units)
{
	const grouped = new Map();
	for (const unit of units) {
		if (!grouped.has(unit.signature)) {
			grouped.set(unit.signature, []);
		}
		grouped.get(unit.signature).push(unit);
	}
	return grouped
}

function assertOwnedAnonymousUnit(unit, operation)
{
	if (unit.cyclic) {
		throw new Error(`Cannot generate a Solid PATCH to ${operation} a cyclic anonymous value; use graph.write() and PUT instead`)
	}

	for (const id of unit.blankNodeIds) {
		const incoming = unit.incoming.get(id) ?? [];
		if (incoming.length != 1) {
			throw new Error(`Cannot generate a Solid PATCH to ${operation} a shared anonymous value; use graph.write() and PUT instead`)
		}
	}
}

function mapBlankNodes(quads, createTerm, createQuad, prefix)
{
	const terms = new Map();
	const mapTerm = term => {
		if (!isBlankNode(term)) {
			return term
		}
		const id = termValue(term);
		if (!terms.has(id)) {
			terms.set(id, createTerm(`${prefix}${terms.size}`));
		}
		return terms.get(id)
	};
	return quads.map(quad => createQuad(mapTerm(quad.subject), quad.predicate, mapTerm(quad.object)))
}

function assertPatchable(quads, operation)
{
	const hasBlankNode = quads.some(quad =>
		isBlankNode(quad.subject)
		|| isBlankNode(quad.predicate)
		|| isBlankNode(quad.object)
	);
	if (hasBlankNode) {
		throw new Error(`Cannot generate a Solid PATCH with blank nodes in ${operation}; use graph.write() and PUT instead`)
	}
}

function isBlankNode(term)
{
	return term?.termType == 'BlankNode'
}

function termValue(term)
{
	return term?.id ?? term?.value ?? ''
}

function serializePatch(source, inserts, deletes, where=[])
{
	const prefixes = {
		...source.prefixDeclarations('source'),
		solid: 'http://www.w3.org/ns/solid/terms#'
	};
	const usedPrefixes = new Set(['solid']);

	const predicates = [];
	if (where.length) {
		predicates.push(`solid:where ${formula(source, where, usedPrefixes)}`);
	}
	if (deletes.length) {
		predicates.push(`solid:deletes ${formula(source, deletes, usedPrefixes)}`);
	}
	if (inserts.length) {
		predicates.push(`solid:inserts ${formula(source, inserts, usedPrefixes)}`);
	}

	let patch = `_:patch a solid:InsertDeletePatch`;
	if (predicates.length) {
		patch += ';\n\t' + predicates.join(';\n\t');
	}
	const lines = Object.entries(prefixes)
		.filter(([prefix]) => usedPrefixes.has(prefix))
		.map(([prefix, iri]) => `@prefix ${prefix}: <${escapeIRI(iri)}> .`);
	return [...lines, '', `${patch} .`].join('\n')+'\n'
}

function formula(source, quads, usedPrefixes)
{
	if (!quads.length) {
		return '{}'
	}
	const lines = quads.map(quad => `\n\t\t${quadToString(source, quad, usedPrefixes)}`);
	return `{${lines.join('')}\n\t}`
}

function quadToString(source, quad, usedPrefixes)
{
	return `${termToString(source, quad.subject, usedPrefixes)} ${quad.predicate.id == rdfType ? 'a' : termToString(source, quad.predicate, usedPrefixes)} ${termToString(source, quad.object, usedPrefixes)} .`
}

function termToString(source, term, usedPrefixes)
{
	if (term.termType == 'Variable') {
		return `?${term.id}`
	}
	if (term.termType == 'NamedNode') {
		return resource$1(source, term.id, usedPrefixes)
	}
	if (term.termType == 'BlankNode') {
		return `_:${term.id}`
	}
	if (term.termType == 'Literal') {
		return literalToString(source, term, usedPrefixes)
	}
	throw new Error(`Cannot serialize unknown RDF term type: ${term.termType}`)
}

function literalToString(source, term, usedPrefixes)
{
	const quoted = `"${escapeString(String(term.value))}"`;
	if (term.language) {
		return `${quoted}@${term.language}`
	}
	const datatype = term.datatype?.id;
	if (datatype && datatype != XSD+'string') {
		return `${quoted}^^${resource$1(source, datatype, usedPrefixes)}`
	}
	return quoted
}

function resource$1(source, id, usedPrefixes)
{
	const prefixed = turtlePrefixedIRI(absoluteIRI(id), source.prefixEntries('source'));
	if (prefixed !== null) {
		usedPrefixes.add(prefixed.slice(0, prefixed.indexOf(':')));
		return prefixed
	}
	return `<${id}>`
}

function escapeIRI(value)
{
	return String(value).replace(/\\/g, '\\\\').replace(/>/g, '\\>')
}

function escapeString(value)
{
	return value
		.replace(/\\/g, '\\\\')
		.replace(/"/g, '\\"')
		.replace(/\n/g, '\\n')
		.replace(/\r/g, '\\r')
		.replace(/\t/g, '\\t')
}

/** The RDF backend selected by this application's build and Node tests. */

const { default: createContext, ...core$1 } = coreModule;

const oldm$1 = {
  ...core$1,
  relativeIRI,
  turtlePrefixedIRI,
  turtleParser,
  turtleWriter,
  turtlePatchWriter,
  context({
    parser = turtleParser,
    writer = turtleWriter,
    patchWriter = turtlePatchWriter,
    ...options
  } = {}) {
    return createContext({ ...options, parser, writer, patchWriter });
  }
};

globalThis.oldm = oldm$1;

// App-owned resource choices; common appearance and identity stay shared.
const workspaceSettingKeys = [
  'contactsResource',
  'filesRoot',
  'launcherResource'
];

/**
 * Metro core: fetch-compatible client, request, response and URL helpers.
 * Higher-level API helpers, middleware, tracing and formdata helpers live in
 * separate packages and are re-exported by @muze-nl/metro.
 */
/**
 * base URL used to link to more information about an error message
 */
const metroURL$1 = 'https://metro.muze.nl/details/';

/**
 * Symbols:
 * - isProxy: used to test if an object is a metro Proxy to another object
 * - source: used to return the actual source (target) of a metro Proxy
 */
if (!Symbol.metroProxy) {
	Symbol.metroProxy = Symbol('isProxy');
}
if (!Symbol.metroSource) {
	Symbol.metroSource = Symbol('source');
}

/**
 * Metro HTTP Client with middleware support
 * @method get
 * @method post
 * @method put
 * @method delete
 * @method patch
 * @method head
 * @method options
 * @method query
 * @method fetch
 */
class Client
{
	clientOptions = {
		url: typeof window != 'undefined' ? url(window.location) : url('https://localhost'),
		verbs: ['get','post','put','delete','patch','head','options','query']
	}

	static tracers = {}

	/**
	 * @typedef {Object} ClientOptions
	 * @property {Array} middlewares - list of middleware functions
	 * @property {string|URL} url - default url of the client
	 * @property {[string]} verbs - a list of verb methods to expose, e.g. ['get','post']
	 * 
	 * Constructs a new metro client. Can have any number of params.
	 * @params {ClientOptions|URL|Function|Client}
	 * @returns {Client} - A metro client object with given or default verb methods
	 */
	constructor(...options)
	{
		for (let option of options) {
			if (typeof option == 'string' || option instanceof String) {
				this.clientOptions.url = url(this.clientOptions.url.href, option);
			} else if (option instanceof Client) {
				Object.assign(this.clientOptions, option.clientOptions);
			} else if (option instanceof Function) {
				this.#addMiddlewares([option]);
			} else if (option && typeof option == 'object') {
				for (let param in option) {
					if (param == 'middlewares') {
						this.#addMiddlewares(option[param]);
					} else if (param == 'url') {
						this.clientOptions.url = url(this.clientOptions.url.href, option[param]);
					} else if (typeof option[param] == 'function') {
						this.clientOptions[param] = option[param](this.clientOptions[param], this.clientOptions);
					} else {
						this.clientOptions[param] = option[param];
					}
				}
			}
		}

		for (const verb of this.clientOptions.verbs) {
			this[verb] = async function(...options) {
				return this.fetch(
					request(
						this.clientOptions,
						...options,
						{method: verb.toUpperCase()}
					),
					fetchOptionsFrom(...options)
				)
			};
		}
		//NOTE: intentionally not Object.freeze()-ing this, so that metro.api can extend this class
	}

	#addMiddlewares(middlewares)
	{
		if (typeof middlewares == 'function') {
			middlewares = [ middlewares ];
		}
		let index = middlewares.findIndex(m => typeof m != 'function');
		if (index>=0) {
			throw metroError('metro.client: middlewares must be a function or an array of functions '
				+metroURL$1+'client/invalid-middlewares/', middlewares[index])
		}
		if (!Array.isArray(this.clientOptions.middlewares)) {
			this.clientOptions.middlewares = [];
		}
		this.clientOptions.middlewares = this.clientOptions.middlewares.concat(middlewares);
	}

	/**
	 * Mimics the standard browser fetch method, but uses any middleware installed through
	 * the constructor.
	 * @param {Request|string|Object} - Required. The URL or Request object, accepts all types that are accepted by metro.request
	 * @param {Object} - Optional. Any object that is accepted by metro.request
	 * @return {Promise<Response|*>} - The metro.response to this request, or any other result as changed by any included middleware.
	 */
	fetch(req, options)
	{
		req = request(req, options);
		if (!req.url) {
			throw metroError('metro.client.'+req.method.toLowerCase()+': Missing url parameter '+metroURL$1+'client/fetch-missing-url/', req)
		}
		if (!options) {
			options = {};
		}
		if (!(typeof options === 'object') 
			|| options instanceof String) 
		{
			throw metroError('metro.client.fetch: Invalid options parameter '+metroURL$1+'client/fetch-invalid-options/', options)
		}

		options = Object.assign({}, this.clientOptions, options);
		const traceContext = createTraceContext(req, options);
		const middlewareContext = createMiddlewareContext(this, options, traceContext);
		const middlewares = this.clientOptions?.middlewares || [];
		const next = createMiddlewareChain(middlewares, traceContext, middlewareContext);
		return next(req)
	}

	with(...options) {
		return new Client(deepClone(this.clientOptions), ...options)
	}

	get location() {
		return this.clientOptions.url
	}

}


/**
 * The last fetch in every middleware chain: sends the request with the
 * platform fetch and wraps the result as a metro response.
 */
async function browserFetch(req)
{
	if (req[Symbol.metroProxy]) {
		req = req[Symbol.metroSource];
	}
	const res = await fetch(req);
	return response(res)
}

/**
 * Returns the entry point of the middleware chain. The middleware added last
 * runs first; each receives the next one, ending with browserFetch. The chain
 * is built per request, because every request has its own trace context.
 */
function createMiddlewareChain(middlewares, traceContext, middlewareContext)
{
	let next;
	for (const middleware of [browserFetch, ...middlewares]) {
		next = traceMiddleware(middleware, next, traceContext, middlewareContext);
	}
	return next
}

/**
 * Wraps one middleware so tracers observe its request, response or error.
 */
function traceMiddleware(middleware, next, traceContext, middlewareContext)
{
	const tracers = traceContext.tracers;
	return async function(req) {
		callTracers(tracers, 'request', req, middleware, traceContext);
		let res;
		try {
			res = await middleware(req, next, middlewareContext);
		}
		catch(error) {
			callTracers(tracers, 'error', error, req, middleware, traceContext);
			throw error
		}
		callTracers(tracers, 'response', res, middleware, traceContext);
		return res
	}
}

let traceContextId = 0;
const TRACE_OPTION_KEYS = ['trace', 'tracer', 'tracers'];

function fetchOptionsFrom(...options)
{
	const result = {};
	for (const option of options) {
		if (!isPlainObject(option)) {
			continue
		}
		for (const key of TRACE_OPTION_KEYS) {
			if (key in option) {
				result[key] = option[key];
			}
		}
	}
	return result
}

function createTraceContext(req, options={})
{
	const parent = traceParentFrom(options.trace || options.tracer || options.tracers);
	let localTracers = [];
	if (parent) {
		localTracers = parent.localTracers || [];
	} else {
		localTracers = normalizeTracers(options.trace)
			.concat(normalizeTracers(options.tracer))
			.concat(normalizeTracers(options.tracers));
	}
	const globalTracers = Object.values(Client.tracers || {});
	const context = {
		__metroTraceContext: true,
		id: 'metro-trace-context-'+(++traceContextId),
		parent,
		request: req,
		options,
		globalTracers,
		localTracers,
		tracers: globalTracers.concat(localTracers)
	};
	return context
}

function traceParentFrom(value)
{
	if (!value) {
		return null
	}
	if (value.context?.__metroTraceContext) {
		return value.context
	}
	if (value.__metroTraceContext) {
		return value
	}
	return null
}

function normalizeTracers(value)
{
	if (!value || value.__metroTraceContext || value.context?.__metroTraceContext) {
		return []
	}
	if (Array.isArray(value)) {
		return value.flatMap(normalizeTracers)
	}
	if (isTracer(value)) {
		return [value]
	}
	if (isPlainObject(value)) {
		return Object.values(value).flatMap(normalizeTracers)
	}
	return []
}

function isTracer(value)
{
	return value && typeof value == 'object' && [
		'request', 'response', 'error', 'event', 'diagnostic', 'span', 'link', 'current'
	].some(name => typeof value[name] == 'function')
}

function createMiddlewareContext(client, options, traceContext)
{
	const trace = createTraceAPI(traceContext);
	return Object.freeze({
		client,
		options,
		trace,
		fetch(req, fetchOptions={}) {
			return client.fetch(req, Object.assign({}, fetchOptions, { trace }))
		}
	})
}

function createTraceAPI(context)
{
	const api = {
		__metroTraceContext: true,
		context,
		event(name, data={}) {
			callTracers(context.tracers, 'event', name, data, context);
		},
		diagnostic(diagnostic={}) {
			callTracers(context.tracers, 'diagnostic', diagnostic, context);
		},
		current() {
			for (const tracer of context.tracers) {
				if (typeof tracer.current == 'function') {
					const current = tracer.current(context);
					if (current) {
						return current
					}
				}
			}
			return { traceId: null, spanId: null }
		},
		async span(name, fn, data={}) {
			const tracer = context.tracers.find(tracer => typeof tracer.span == 'function');
			if (!tracer) {
				return fn()
			}
			return tracedSpan(tracer, name, fn, data, context)
		},
		link(key) {
			let traceId = null;
			for (const tracer of context.tracers) {
				if (typeof tracer.link == 'function') {
					traceId = tracer.link(key, undefined, context) || traceId;
				}
			}
			return traceId
		},
		options(extra={}) {
			return Object.assign({}, extra, { trace: api })
		}
	};
	return api
}

/**
 * Tracers observe requests, they must not change them. A failing tracer is
 * reported, but never alters the request's outcome or stops other tracers.
 */
function callTracers(tracers, method, ...args)
{
	for (const tracer of tracers) {
		if (tracer && typeof tracer[method] == 'function') {
			callTracer(tracer, method, args);
		}
	}
}

/**
 * A span tracer runs the traced work itself. The work still runs exactly
 * once, and only its own result or error reaches the caller, even when the
 * tracer fails before or after running it. A tracer that rethrows the
 * work's own error is reported as failing as well.
 */
async function tracedSpan(tracer, name, fn, data, context)
{
	let work = null;
	const run = () => {
		if (!work) {
			work = (async () => fn())();
		}
		return work
	};
	try {
		await tracer.span(name, run, data, context);
	}
	catch(error) {
		metroConsole$1.error('metro: tracer.span() failed', error);
	}
	return run()
}

function callTracer(tracer, method, args)
{
	const reportFailure = error => {
		metroConsole$1.error('metro: tracer.'+method+'() failed', error);
	};
	try {
		const result = tracer[method].call(tracer, ...args);
		if (typeof result?.then == 'function') {
			result.then(undefined, reportFailure);
		}
	}
	catch(error) {
		reportFailure(error);
	}
}

function isPlainObject(value)
{
	return value && typeof value == 'object'
		&& (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
}

/**
 * Returns a new metro Client object.
 * @param {...ClientOptions|string|URL}
 * @return Client
 */
function client(...options)
{
	return new Client(...deepClone(options))
}

/*
//FIXME: is this needed?
function appendHeaders(r, headers)
{
	if (!Array.isArray(headers)) {
		headers = [headers]
	}
	headers.forEach((header) => {
		if (typeof header == 'function') {
			let result = header(r.headers, r)
			if (result) {
				if (!Array.isArray(result)) {
					result = [result]
				}
				headers = headers.concat(result)
			}
		}
	})
	headers.forEach((header) => {
		Object.entries(header).forEach(([name,value]) => {			
			r.headers.append(name, value)
		})
	})
}
*/

function getRequestParams(req, current)
{
	let params = current || {};
	if (!params.url && current.url) {
		params.url = current.url;
	}
	// function to fetch all relevant properties of a Request
	for(let prop of ['method','headers','body','mode','credentials','cache','redirect',
		'referrer','referrerPolicy','integrity','keepalive','signal',
		'priority','url']) {
		let value = req[prop];
		if (typeof value=='undefined' || value == null) {
			continue
		}
		if (value?.[Symbol.metroProxy]) {
			value = value[Symbol.metroSource];
		}
		if (typeof value == 'function') {
			params[prop] = value(params[prop], params);
		} else {
			if (prop == 'url') {
				params.url = url(params.url, value);
			} else if (prop == 'headers') {
				//FIXME: test and see if appendHeaders is needed
				params.headers = new Headers(current.headers);
				if (!(value instanceof Headers)) {
					value = new Headers(req.headers);
				}
				for (let [key, val] of value.entries()) {
					params.headers.set(key, val);
				}
			} else {
				params[prop] = value;
			}
		}
	}
	if (req instanceof Request && typeof req.data !== 'undefined') {
		// Request.body is always transformed into ReadableStreem
		// metro.request.data is the original body passed to Request()
		params.body = req.data;
	}
	return params
}

/**
 * @typedef {Request} MetroRequest
 * @property {Symbol(source)} - returns the target Request of this Proxy
 * @property {Symbol(isProxy)} - returns true
 * @method with - returns a new MetroRequest, with the given options added
 * @param {<RequestOptions|Request|string|URL|URLSearchParams|FormData|ReadableStream|
 *   Blob|ArrayBuffer|DataView|TypedArray>} ...options - request options, handled in order
 * 
 * Returns a new metro Request object
 * @param {<RequestOptions|Request|string|URL|URLSearchParams|FormData|ReadableStream|
 *   Blob|ArrayBuffer|DataView|TypedArray>} ...options - request options, handled in order
 * @return {MetroRequest} - a new metro Request object
 */
function request(...options)
{
	// the standard Request constructor is a minefield
	// so first gather all the options together into a single
	// javascript object, then set it in one go
	let requestParams = {
		url: typeof window != 'undefined' ? url(window.location) : url('https://localhost/'),
		duplex: 'half' // required when setting body to ReadableStream, just set it here by default already
	};
	for (let option of options) {
		if (typeof option == 'string'
			|| option instanceof URL
			|| option instanceof URLSearchParams
		) {
			requestParams.url = url(requestParams.url, option);
		} else if (option && (
			option instanceof FormData
			|| option instanceof ReadableStream
			|| option instanceof Blob
			|| option instanceof ArrayBuffer
			|| option instanceof DataView
			|| ArrayBuffer.isView(option)
		)) {
			requestParams.body = option;
		} else if (option && typeof option == 'object') {
			Object.assign(requestParams, getRequestParams(option, requestParams));
		}
	}
	let r = new Request(requestParams.url, requestParams);
	let data = requestParams.body;
	if (data) {
		if (typeof data == 'object'
			&& !(data instanceof String)
			&& !(data instanceof ReadableStream)
			&& !(data instanceof Blob)
			&& !(data instanceof ArrayBuffer)
			&& !(data instanceof DataView)
			&& !(data instanceof FormData)
			&& !(data instanceof URLSearchParams)
			&& !ArrayBuffer.isView(data)
		) {
			// if we are here, body is set with an object of a type
			// not natively understood by Request, coerce it to a string
			// using toString({headers}) instead of just toString()
			if (typeof data.toString == 'function') {
				requestParams.body = data.toString({headers:r.headers});
				r = new Request(requestParams.url, requestParams);
			}
		}
	}
	Object.freeze(r);
	return new Proxy(r, {
		get(target, prop) {
			let result;
			switch(prop) {
				case Symbol.metroSource:
					result = target;
				break
				case Symbol.metroProxy:
					result = true;
				break
				case 'with':
					result = function(...options) {
						if (typeof data !== 'undefined') { // data is kept in a seperate value, if it set earlier
							options.unshift({ body: data }); // unshifted so it can be overridden by options
						}
						return request(target, ...options)
					};
				break
				case 'data':
					result = data;
				break
				default:
					if (target[prop] instanceof Function) {
						if (prop === 'clone') {
							result = function() {
								const cloned = target.clone();

								if (typeof data != 'undefined' 
									&& !(typeof ReadableStream != 'undefined'
										&& data instanceof ReadableStream)) {
									return request(cloned, { body: data })
								}

								return request(cloned)
							};
						} else {
							result = target[prop].bind(target);
						}
					} else {
						result = target[prop];
					}
				break
			}
			return result
		}
	})
}

function getResponseParams(res, current)
{
	// function to fetch all relevant properties of a Response
	let params = current || {};
	if (!params.url && current.url) {
		params.url = current.url;
	}
	for(let prop of ['status','statusText','headers','body','url','type','redirected']) {
		let value = res[prop];
		if (typeof value == 'undefined' || value == null) {
			continue
		}
		if (value?.[Symbol.metroProxy]) {
			value = value[Symbol.metroSource];
		}
		if (typeof value == 'function') {
			params[prop] = value(params[prop], params);
		} else {
			if (prop == 'url') {
				//TODO: check if this should use metro.url
				params.url = new URL(value, params.url || 'https://localhost/');
			} else {
				params[prop] = value;
			}
		}
	}
	if (res instanceof Response && typeof res.data !== 'undefined') {
		// Response.body is always transformed into ReadableStreem FIXME: check this
		// metro.response.data is the original body passed to Response()
		params.body = res.data;
	}
	return params
}

/**
 * @typedef {Response} MetroResponse
 * @property {Symbol(source)} - returns the target Response of this Proxy
 * @property {Symbol(isProxy)} - returns true
 * @method with - returns a new MetroResponse, with the given options added
 * @param {<ResponseOptions|Response|string|URLSearchParams|FormData|ReadableStream|
 *   Blob|ArrayBuffer|DataView|TypedArray>} ...options - respomse options, handled in order
 * 
 * Returns a new metro Response object
 * @param {<ResponseOptions|Response|string|URLSearchParams|FormData|ReadableStream|
 *   Blob|ArrayBuffer|DataView|TypedArray>} ...options - request options, handled in order
 * @return {MetroResponse} - a new metro Response object
 */
function response(...options)
{
	let responseParams = {};
	for (let option of options) {
		if (typeof option == 'string') {
			responseParams.body = option;
		} else if (option instanceof Response) {
			Object.assign(responseParams, getResponseParams(option, responseParams));
		} else if (option && typeof option == 'object') {
			if (option instanceof FormData
				|| option instanceof Blob
				|| option instanceof ArrayBuffer
				|| option instanceof DataView
				|| option instanceof ReadableStream
				|| option instanceof URLSearchParams
				|| option instanceof String
				|| ArrayBuffer.isView(option)
			) {
				responseParams.body = option;
			} else {
				Object.assign(responseParams, getResponseParams(option, responseParams));
			}
		}
	}
	let data = responseParams.body;
	// if response status is 'null body status', don't set a body
	// that is response.status in [101, 204, 205, 304 ] 
	// see: https://fetch.spec.whatwg.org/#statuses
	if ([101, 204, 205, 304 ].includes(responseParams.status)) {
		// Preserve the existing bodyless-response data contract for middleware.
		if (!data) {
			data = undefined;
		}
		responseParams.body = null;
	}
	let r = new Response(responseParams.body, responseParams);	
	Object.freeze(r);
	return new Proxy(r, {
		get(target, prop) {
			let result;
			switch(prop) {
				case Symbol.metroProxy:
					result = true;
				break
				case Symbol.metroSource:
					result = target;
				break
				case 'with':
					result = function(...options) {
						if (typeof data !== 'undefined') {
							options.unshift({body: data});
						}
						return response(target, ...options)
					};
				break
				case 'data':
					// body is turned into ReadableStream
					// data is the original body param
					result = data;
				break
				case 'ok':
					result = (target.status>=200) && (target.status<300);
				break
				default:
					if (typeof target[prop] == 'function') {
						result = target[prop].bind(target);
					} else {
						result = target[prop];
					}
				break
			}
			return result
		}
	})
}

function appendSearchParams(url, params)
{
	if (typeof params == 'function') {
		params(url.searchParams, url);
	} else {
		params = new URLSearchParams(params);
		params.forEach((value,key) => {
			url.searchParams.append(key, value);
		});
	}
}

function appendHashParams(value, params)
{
	const target = value[Symbol.metroSource] || value;
	if (!(params instanceof URLSearchParams)) {
		params = new URLSearchParams(params);
	}
	let hash = target.hash || '#';
	hash += '?' + params;
	return url(target, { hash })
}

/**
 * @typedef {URL} MetroURL
 * @property {Symbol(source)} - returns the target Request of this Proxy
 * @property {Symbol(isProxy)} - returns true
 * @method with - returns a new MetroRequest, with the given options added
 * @param {<URL|URLSearchParams|string|Object|Function>} ...options - url options, handled in order
 * 
 * Returns a new metro URL object
 * @param {<URL|URLSearchParams|string|Object|Function>} ...options - url options, handled in order
 * @return {MetroURL} - a new metro URL object
 */
function url(...options)
{
	let validParams = ['hash','fragment','host','hostname','href',
		'password','pathname','port','protocol','username','search','searchParams','hashParams'];
	let u = new URL('https://localhost/');
	let hParams = null;
	for (let option of options) {
		if (typeof option == 'string' || option instanceof String) {
			// option is a relative or absolute url
			u = new URL(option, u);
		} else if (option instanceof URL 
			|| (typeof Location != 'undefined' 
				&& option instanceof Location)
		) {
			u = new URL(option);
		} else if (option instanceof URLSearchParams) {
			appendSearchParams(u, option);
		} else if (option && typeof option == 'object') {
			for (let param in option) {
				switch(param) {
					case 'search':
						if (typeof option.search == 'function') {
							option.search(u.search, u);
						} else {
							u.search = new URLSearchParams(option.search);
						}
					break
					case 'searchParams':
						appendSearchParams(u, option.searchParams);
					break
					default:
						if (!validParams.includes(param)) {
							throw metroError('metro.url: unknown url parameter '+metroURL$1+'url/unknown-param-name/', param)
						}
						if (param=='fragment') {
							let fragment = option.fragment;
							if (fragment && typeof fragment == 'string' && fragment[0]!='#') {
								fragment = '#'+fragment;
							}
							option.hash = fragment;
							param = 'hash';
						} else if (param=='hashParams') {
							hParams = option.hashParams; // add at the end
						}
						if (typeof option[param] == 'function') {
							option[param](u[param], u);
						} else if (
							typeof option[param] == 'string' || option[param] instanceof String 
							|| typeof option[param] == 'number' || option[param] instanceof Number
							|| typeof option[param] == 'boolean' || option[param] instanceof Boolean
						) {
							u[param] = ''+option[param];
						} else if (typeof option[param] == 'object' && option[param].toString) {
							u[param] = option[param].toString();
						} else {
							throw metroError('metro.url: unsupported value for '+param+' '+metroURL$1+'url/unsupported-param-value/', options[param])
						}
					break
				}
			}
		} else {
			throw metroError('metro.url: unsupported option value '+metroURL$1+'url/unsupported-option-value/', option)
		}
	}
	if (hParams) {
		if (!u.hash) {
			u.hash = '#';
		}
		if (typeof hParams=='string') {
			u.hash += hParams;
		} else {
			u = appendHashParams(u, hParams);
		}
	}
	Object.freeze(u);
	return new Proxy(u, {
		get(target, prop) {
			let result;
			switch(prop) {
				case Symbol.metroProxy:
					result = true;
				break
				case Symbol.metroSource:
					result = target;
				break
				case 'with':
					result = function(...options) {
						return url(target, ...options)
					};
				break
				case 'filename':
					result = target.pathname.split('/').pop();
				break
				case 'folderpath':
					result = target.pathname.substring(0,target.pathname.lastIndexOf('/')+1);
				break
				case 'authority':
					result = target.username ?? '';
					result += target.password ? ':'+target.password : '';
					result += result ? '@' : '';
					result += target.hostname;
					result += target.port ? ':'+target.port : '';
					result += '/';
					result = target.protocol + '//' + result;
				break
				case 'fragment':
					result = target.hash.substring(1);
				break
				case 'scheme':
					if (target.protocol) {
						result = target.protocol.substring(0, target.protocol.length-1);
					} else {
						result = '';
					}
				break
				default:
					if (target[prop] instanceof Function) {
						result = target[prop].bind(target);
					} else {
						result = target[prop];
					}
				break
			}
			return result
		}
	})
}

const metroConsole$1 = {
	error: (message, ...details) => {
		console.error('Ⓜ️  ',message, ...details);
	},
	info: (message, ...details) => {
		console.info('Ⓜ️  ',message, ...details);
	},
	group: (name) => {
		console.group('Ⓜ️  '+name);
	},
	groupEnd: (name) => {
		console.groupEnd('Ⓜ️  '+name);
	}
};


/**
 * Custom Metro Error function that outputs to the console then throws an error
 */
function metroError(message, ...details) {
	metroConsole$1.error(message, ...details);
	return new Error(message, ...details)
}

function deepClone(object) {
	if (Array.isArray(object)) {
		return object.slice().map(deepClone)
	}
	if (object && typeof object==='object') {
		if (object.__proto__?.constructor==Object || !object.__proto__) { // plain objects
			let result = Object.assign({}, object);
			Object.keys(result).forEach(key => {
				result[key] = deepClone(object[key]);
			});
			return result
		} else {
			return object // don't clone custom classes or functions
		}
	}
	return object
}

var core = /*#__PURE__*/Object.freeze({
  __proto__: null,
  Client: Client,
  client: client,
  deepClone: deepClone,
  metroError: metroError,
  request: request,
  response: response,
  url: url
});

/*
TODO: add assertExplain global flag, so that if assert() fails, you can call explain() with
  the same pattern and it will return text explanation of why it failed, each assertion function must 
  then check assertExplain, and return a text explanation of what fails or succeeds
  top level can then filter to show only the failures
  (so that not(x) can show the succeeds message of x)
*/

let assertEnabled$2 = false;

/**
 * Enables assertion testing with assert()
 */
function enable$2() {
	assertEnabled$2 = true;
}

/**
 * Disables assertion testing with assert()
 */
function disable$2() {
	assertEnabled$2 = false;
}

function appendPath$2(path='', key) {
	if (typeof path == 'undefined' || path == null) {
		path = '';
	}
	if (typeof key == 'number') {
		return `${path}[${key}]`
	}
	return `${path}.${key}`
}

function pathToArray$2(path='') {
	if (Array.isArray(path)) {
		return path
	}
	if (!path) {
		return []
	}
	let result = [];
	let matcher = /(?:^|\.)([^.\[\]]+)|\[(\d+)\]/g;
	let match;
	while ((match = matcher.exec(path))) {
		if (typeof match[1] != 'undefined') {
			result.push(match[1]);
		} else if (typeof match[2] != 'undefined') {
			result.push(Number(match[2]));
		}
	}
	return result
}

function pathToString$2(path=[]) {
	if (typeof path == 'string') {
		return path.startsWith('.') ? path.slice(1) : path
	}
	return path.map((part, index) => {
		if (typeof part == 'number') {
			return `[${part}]`
		}
		return `${index ? '.' : ''}${part}`
	}).join('')
}


function describeFunction$2(value) {
	if (value === String) {
		return 'string'
	}
	if (value === Number) {
		return 'number'
	}
	if (value === Boolean) {
		return 'boolean'
	}
	return value.name || 'function'
}

function clip$2(text, maxLength=60) {
	if (text.length <= maxLength) {
		return text
	}
	return text.slice(0, maxLength - 1)+'…'
}

function quoteString$2(value) {
	return `'${clip$2(String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n'))}'`
}

function jsonSummary$2(value) {
	try {
		let json = JSON.stringify(value);
		if (typeof json == 'string') {
			return clip$2(json)
		}
	} catch(e) {
		// fall through to the generic object description below
	}
	let name = value?.constructor?.name;
	if (name && name != 'Object') {
		return name
	}
	return Object.prototype.toString.call(value)
}

function formatValue$2(value) {
	if (typeof value == 'string') {
		return quoteString$2(value)
	}
	if (typeof value == 'undefined') {
		return 'undefined'
	}
	if (value === null) {
		return 'null'
	}
	if (typeof value == 'function') {
		return describeFunction$2(value)
	}
	if (value instanceof RegExp) {
		return value.toString()
	}
	if (typeof value == 'number' || typeof value == 'boolean' || typeof value == 'bigint') {
		return String(value)
	}
	if (typeof value == 'symbol') {
		return value.toString()
	}
	return jsonSummary$2(value)
}

function describeExpected$2(value) {
	if (value === String || value === Number || value === Boolean) {
		return describeFunction$2(value)
	}
	if (typeof value == 'function') {
		return describeFunction$2(value)
	}
	if (value instanceof RegExp) {
		return value.toString()
	}
	if (Array.isArray(value)) {
		return '['+value.map(describeExpected$2).join(', ')+']'
	}
	return formatValue$2(value)
}

function describeOneOf$2(patterns) {
	return patterns.map(describeExpected$2).join(', ')
}

function conciseMessage$2(message, actual, expected) {
	if (message == 'data and pattern are not equal') {
		return `expected ${formatValue$2(expected)}, found ${formatValue$2(actual)}`
	}
	if (message == 'data does not match pattern' || /^data\[\d+\] does not match pattern$/.test(message)) {
		return `expected ${describeExpected$2(expected)}, found ${formatValue$2(actual)}`
	}
	if (message == 'data is undefined, should match pattern') {
		return `missing; expected ${describeExpected$2(expected)}`
	}
	if (message == 'data is required') {
		return 'required'
	}
	if (message == 'data is an empty string, which is not allowed') {
		return 'empty string is not allowed'
	}
	if (message == 'data is not an object, pattern is') {
		return 'data is not an object'
	}
	if (message == 'data is not an instanceof pattern') {
		return `expected instance of ${describeExpected$2(expected)}, found ${formatValue$2(actual)}`
	}
	if (message == 'data does not match oneOf patterns' || message == 'data does not match anyOf patterns') {
		return `expected one of ${describeOneOf$2(expected)}, found ${formatValue$2(actual)}`
	}
	if (message == 'data matches pattern, when required not to') {
		return `must not match ${describeExpected$2(expected)}`
	}
	return message
}

function formatIssue$2(issue, options={}) {
	if (!issue || typeof issue != 'object') {
		return String(issue)
	}
	let path = issue.pathString || pathToString$2(issue.path || []) || 'value';
	let indent = options.indent ?? '';
	return `${indent}${path}: ${issue.message}`
}

function formatIssues$2(issues, options={}) {
	if (!issues) {
		return false
	}
	let indent = options.indent ?? '  - ';
	return (Array.isArray(issues) ? issues : [issues]).map(issue => formatIssue$2(issue, { ...options, indent }))
}

function issueFromProblem$2(problem) {
	if (!problem || typeof problem != 'object') {
		return {
			path: [],
			pathString: '',
			message: String(problem),
			expected: undefined,
			actual: undefined
		}
	}
	let path = pathToArray$2(problem.path);
	let pathString = pathToString$2(path);
	let actual = problem.actual ?? problem.found;
	let expected = describeExpected$2(problem.expected);
	let message = conciseMessage$2(problem.message, actual, problem.expected);
	return {
		path,
		pathString,
		message,
		expected,
		actual
	}
}

function problemsToIssues$2(problems) {
	if (!problems) {
		return []
	}
	let result = [];
	for (let problem of Array.isArray(problems) ? problems : [problems]) {
		if (!problem) {
			continue
		}
		if (problem && typeof problem == 'object' && problem.problems) {
			let nested = problemsToIssues$2(problem.problems);
			if (nested.length) {
				result = result.concat(nested);
				continue
			}
		}
		result.push(issueFromProblem$2(problem));
	}
	return result
}

/**
 * This function will check the source for the assertions in test, if
 * assertion checking is enabled.
 * If it is, and any assertion fails, it will throw an assertError
 * with a list of problems and other details.
 */
function assert$2(source, test) {
	if (assertEnabled$2) {
		let problems = fails$2(source,test);
		if (problems) {
			let assertionIssues = problemsToIssues$2(problems);
			let formattedIssues = formatIssues$2(assertionIssues);
			let message = 'Assertions failed:\n'+formattedIssues.join('\n');
			console.error('🅰️  '+message);
			throw new Error(message, {
				cause: { problems, issues: assertionIssues, source } 
			})
		}
	}
}

/**
 * Tests a given value against a pattern, only if the value is not null or undefined
 */
function Optional$2(pattern) {
	return function _Optional(data, root, path) {
		if (typeof data != 'undefined' && data!=null && typeof pattern != 'undefined' ) {
			return fails$2(data, pattern, root, path)
		}
	}
}

/**
 * Tests a given value against a pattern, always.
 */
function Required$2(pattern) {
	return function _Required(data, root, path) {
		if (data==null || typeof data == 'undefined') {
			return error$2('data is required', data, pattern || 'any value', path)
		} else if (typeof pattern != 'undefined') {
			return fails$2(data, pattern, root, path)
		} else {
			return false
		}
	}
}

/**
 * Tests a given value against a pattern, only if the value is not null or undefined
 * If null or undefined, it does print a warning to the console.
 */
function Recommended$2(pattern) {
	return function _Recommended(data, root, path) {
		if (data==null || typeof data == 'undefined') {
			warn$2('data does not contain recommended value', data, pattern, path);
			return false
		} else {
			return fails$2(data, pattern, root, path)
		}
	}
}

/**
 * Tests a given value against a set of patterns, untill one succeeds
 * Returns an error if none succeed
 */
function oneOf$2(...patterns) { 
	return function _oneOf(data, root, path) {
		for(let pattern of patterns) {
			if (!fails$2(data, pattern, root, path)) {
				return false
			}
		}
		return error$2('data does not match oneOf patterns', data, patterns, path)
	}
}

/**
 * Tests a given array of values against a set of patterns
 * If any value does not match one of the patterns, it will return an error
 * If not given an array to test, it will return an error
 */
function anyOf$3(...patterns) {
	return function _anyOf(data, root, path) {
		if (!Array.isArray(data)) {
			return error$2('data is not an array',data,'anyOf',path)
		}
		for (let [index, value] of data.entries()) {
			let itemPath = appendPath$2(path, index);
			if (oneOf$2(...patterns)(value, root, itemPath)) {
				return error$2('data does not match anyOf patterns',value,patterns,itemPath)
			}
		}
		return false
	}
}

function allOf$3(...patterns) {
	return function _allOf(data, root, path) {
		let problems = [];
		for (let pattern of patterns) {
			problems = problems.concat(fails$2(data, pattern, root, path));
		}
		problems = problems.filter(Boolean);
		if (problems.length) {
			return error$2('data does not match all given patterns', data, patterns, path, problems)
		}
	}
}

/**
 * Tests a given value to see if it is a valid (and absolute) URL, by
 * parsing it with the URL() constructor, and then testing the href
 * value to be equal to the initial value.
 */
function validURL$2(data, root, path) {
	try {
		if (data instanceof URL) {
			data = data.href;
		}
		let url = new URL(data);
		if (url.href!=data) {
			if (!(url.href+'/'==data || url.href==data+'/')) {
				// new URL() always adds a / as path
				return error$2('data is not a valid url',data,'validURL',path)
			}
		}
	} catch(e) {
		return error$2('data is not a valid url',data,'validURL',path)
	}
}

/**
 * Tests a given value to see if it looks like a valid email address, by
 * testing it against a regular expression. So there are no guarantees that
 * it is an actual working email address, just that it looks like one.
 */
function validEmail$2(data, root, path) {
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data)) {
		return error$2('data is not a valid email',data,'validEmail',path)
	}
}

/**
 * Tests a given value to see if it is an object which is an instance of the given
 * constructor
 */
function instanceOf$2(constructor) {
	return function _instanceOf(data, root, path) {
		if (!(data instanceof constructor)) {
			return error$2('data is not an instanceof pattern',data,constructor,path)
		}
	}
}

/**
 * Runs the given test pattern on a value, if the test succeeds, it fails
 * the not() test.
 */
function not$3(pattern) {
	return function _not(data, root, path) {
		if (!fails$2(data, pattern, root, path)) {
			return error$2('data matches pattern, when required not to', data, pattern, path)
		}
	}
}

/**
 * Returns structured, path-aware issues if the data fails to satisfy
 * the assertions in the given pattern, or false otherwise.
 * @param {any} data    The data to match
 * @param {any} pattern The pattern to match
 * @param {any} root    Root object for assertions, set to data by default
 * @return {Array|false} Array with structured issues if the pattern fails, false otherwise
 */
function issues$2(data, pattern, root) {
	let problems = fails$2(data, pattern, root);
	if (!problems) {
		return false
	}
	return problemsToIssues$2(problems)
}

/**
 * returns an array of problems if the data fails to satisfy 
 * the assertions in the given pattern, false otherwise
 * @param {any} data    The data to match
 * @param {any} pattern The pattern to match
 * @param {any} root    Root object for assertions, set to data by default
 * @return {Array|false} Array with problems if the pattern fails, false otherwise
 */
function fails$2(data, pattern, root, path='') {
	if (typeof root == 'undefined') {
		root = data;
	}
	let problems = [];
	if (pattern === Boolean) {
		if (typeof data != 'boolean' && !(data instanceof Boolean)) {
			problems.push(error$2('data is not a boolean', data, pattern, path));
		}		
	} else if (pattern === Number) {
		if (typeof data != 'number' && !(data instanceof Number)) {
			problems.push(error$2('data is not a number', data, pattern, path));
		}
	} else if (pattern === String) {
		if (typeof data != 'string' && !(data instanceof String)) {
			problems.push(error$2('data is not a string', data, pattern, path));
		}
		if (data == "") {
			problems.push(error$2('data is an empty string, which is not allowed', data, pattern, path));
		}
	} else if (pattern instanceof RegExp) {
    	if (Array.isArray(data)) {
			let index = data.findIndex((element,index) => fails$2(element,pattern,root,appendPath$2(path, index)));
            if (index>-1) {
            	problems.push(error$2('data['+index+'] does not match pattern', data[index], pattern, appendPath$2(path, index)));
            }
        } else if (typeof data == 'undefined') {
        	problems.push(error$2('data is undefined, should match pattern', data, pattern, path));
    	} else if (!pattern.test(data)) {
        	problems.push(error$2('data does not match pattern', data, pattern, path));
        }
    } else if (pattern instanceof Function) {
        let problem = pattern(data, root, path);
        if (problem) {
        	if (Array.isArray(problem)) {
        		problems = problems.concat(problem);
        	} else {
	        	problems.push(problem);
	        }
        }
    } else if (Array.isArray(pattern)) {
		if (!Array.isArray(data)) {
			problems.push(error$2('data is not an array',data,[],path));
		} else {
			for (let p of pattern) {
				for (let index of data.keys()) {
					let problem = fails$2(data[index], p, root, appendPath$2(path, index));
					if (Array.isArray(problem)) {
						problems = problems.concat(problem);
					} else if (problem) {
						problems.push(problem);
					}
				}
			}
		}
    } else if (pattern && typeof pattern == 'object') {
        if (Array.isArray(data)) {
            let index = data.findIndex((element,index) => fails$2(element,pattern,root,appendPath$2(path, index)));
            if (index>-1) {
            	problems.push(error$2('data['+index+'] does not match pattern', data[index], pattern, appendPath$2(path, index)));
            }
        } else if (!data || typeof data != 'object') {
        	problems.push(error$2('data is not an object, pattern is', data, pattern, path));
        } else {
        	if (data instanceof URLSearchParams) {
        		data = Object.fromEntries(data);
        	}
        	if (pattern instanceof Function) {
        		let result = fails$2(data, pattern, root, path);
	            if (result) {
	            	problems = problems.concat(result);
	            }
        	} else {
		        for (const [patternKey, subpattern] of Object.entries(pattern)) {
		            let result = fails$2(data[patternKey], subpattern, root, appendPath$2(path, patternKey));
		            if (result) {
		            	problems = problems.concat(result);
		            }
		        }
		    }
	    }
    } else {
    	if (pattern!=data) {
    		problems.push(error$2('data and pattern are not equal', data, pattern, path));
    	}
    }
    if (problems.length) {
    	return problems
    }
    return false
}

/**
 * Returns an object with message, found and expected properties
 */ 
function error$2(message, found, expected, path='', problems) {
	let pathParts = pathToArray$2(path);
	let result = {
		path,
		pathString: pathToString$2(pathParts),
		pathParts,
		message,
		found,
		expected
	};
	if (problems) {
		result.problems = problems;
	}
	return result
}

function warn$2(message, data, pattern, path) {
	console.warn('🅰️  Assert: '+path, message, pattern, data);
}

var assertApi$2 = /*#__PURE__*/Object.freeze({
  __proto__: null,
  Optional: Optional$2,
  Recommended: Recommended$2,
  Required: Required$2,
  allOf: allOf$3,
  anyOf: anyOf$3,
  assert: assert$2,
  disable: disable$2,
  enable: enable$2,
  error: error$2,
  fails: fails$2,
  formatIssue: formatIssue$2,
  formatIssues: formatIssues$2,
  instanceOf: instanceOf$2,
  issues: issues$2,
  not: not$3,
  oneOf: oneOf$2,
  validEmail: validEmail$2,
  validURL: validURL$2,
  warn: warn$2
});

globalThis.assert = { ...assertApi$2 };

function tokenStore(site) {
	let localState, localTokens;
	if (typeof localStorage !== 'undefined') {
		localState = {
			get: ()      => localStorage.getItem('metro/state:'+site),
			set: (value) => localStorage.setItem('metro/state:'+site, value),
			has: ()      => localStorage.getItem('metro/state:'+site)!==null,
			delete: ()   => localStorage.removeItem('metro/state:'+site)
		};
		localTokens = {
			get: (name)        => JSON.parse(localStorage.getItem(site+':'+name)),
			set: (name, value) => localStorage.setItem(site+':'+name, JSON.stringify(value)),
			has: (name)        => localStorage.getItem(site+':'+name)!==null,
			delete: (name)     => localStorage.removeItem(site+':'+name)
		};
	} else {
		let stateMap = new Map();
		localState = {
			get: ()      => stateMap.get('metro/state:'+site),
			set: (value) => stateMap.set('metro/state:'+site, value),
			has: ()      => stateMap.has('metro/state:'+site),
			delete: ()   => stateMap.delete('metro/state:'+site)
		};
		localTokens = new Map();
	}
	return {
		state: localState,
		tokens: localTokens
	}
}

const pendingTokenRequests = new Map();

const SUPPORTED_TOKEN_TYPES = new Map([
	['bearer', 'Bearer'],
	['dpop', 'DPoP']
]);

const SUPPORTED_TOKEN_ENDPOINT_AUTH_METHODS = new Set([
	'none',
	'client_secret_post',
	'client_secret_basic'
]);

/**
 * oauth2mw returns a middleware for @muze-nl/metro that
 * implements oauth2 authentication in the metro client.
 * it supports the authorization_code, refresh_token and
 * client_credentials grant_type.
 * Since implicit flow is deemed insecure, it is not supported.
 * by default it will use PKCE and generate a random code_verifier,
 * to skip this, set options.oauth2_configuration.code_verifier to false
 */
function oauth2mw(options)
{
	const defaultOptions = {
		client: client(),
		force_authorization: false,
		site: 'default',
		oauth2_configuration: {
			authorization_endpoint: '/authorize',
			token_endpoint: '/token',
			redirect_uri: globalThis.document?.location.href,
			grant_type: 'authorization_code',
			code_verifier: generateCodeVerifier(64)
		},
		authorize_callback: async url => {
			if (window.location.href != url.href) {
				window.location.replace(url.href);
			}
			return false
		}
	};

	assert$2(options, {});

	const oauth2 = Object.assign({}, defaultOptions.oauth2_configuration, options?.oauth2_configuration);
	options = Object.assign({}, defaultOptions, options);
	options.oauth2_configuration = oauth2;

	// Requests that share stored tokens must also share token requests. The
	// default stores of all middleware instances for one site share storage.
	const tokenStoreKey = options.tokens ?? 'site:'+options.site;
	const store = tokenStore(options.site);
	if (!options.tokens) {
		options.tokens = store.tokens;
	}
	if (!options.state) {
		options.state = store.state;
	}

	assert$2(options, {
		oauth2_configuration: {
			client_id: Required$2(/.+/),
			grant_type: 'authorization_code',
			authorization_endpoint: Required$2(validURL$2),
			token_endpoint: Required$2(validURL$2),
			redirect_uri: Required$2(validURL$2)
		}
	});

	for (let option in oauth2) {
		switch(option) {
			case 'access_token':
			case 'authorization_code':
			case 'refresh_token':
				options.tokens.set(option, normalizeInitialToken(option, oauth2[option]));
			break
		}
	}

	/**
	 * This is the Metro middleware function. It lets public requests pass through
	 * unchanged, but retries through the OAuth2 flow when the resource responds
	 * as if authorization is required. Exceptions from downstream middleware are
	 * intentionally not caught here; network/programming errors should remain
	 * visible to the caller instead of being mistaken for an auth challenge.
	 */
	return async function(req, next) {
		if (options.force_authorization) {
			return oauth2authorized(req, next)
		}
		const res = await next(req);
		if (res.ok || !shouldAuthorizeResponse(res)) {
			return res
		}
		return oauth2authorized(req, next)
	}

	/**
	 * Implements the OAuth2 authorization flow for a single request. It retrieves
	 * an authorization code from the current location when returning from a
	 * redirect, fetches or refreshes an access token when needed, and finally
	 * sends the request with the correct Authorization header.
	 */
	async function oauth2authorized(req, next, retryState = {})
	{
		getTokensFromLocation();
		const accessToken = options.tokens.get('access_token');
		const refreshToken = options.tokens.get('refresh_token');
		const tokenIsExpired = isExpired(accessToken);
		if (!accessToken || (tokenIsExpired && !refreshToken)) {
			const token = await requestToken(fetchAccessToken);
			if (!token) {
				throw authorizationNotCompleted(req)
			}
			return oauth2authorized(req, next)
		} else if (tokenIsExpired && refreshToken) {
			const token = await requestToken(refreshAccessToken);
			if (!token) {
				throw authorizationNotCompleted(req)
			}
			return oauth2authorized(req, next)
		} else {
			const authorizedReq = request(req, {
				headers: {
					Authorization: accessToken.type+' '+accessToken.value
				}
			});
			const res = await next(authorizedReq);
			if (!shouldAuthorizeResponse(res) || retryState.handledRejectedToken) {
				return res
			}
			if (options.tokens.get('access_token')?.value !== accessToken.value) {
				// another request already replaced the rejected token
				return oauth2authorized(req, next, { handledRejectedToken: true })
			}
			options.tokens.delete('access_token');
			let tokenRequest = fetchAccessToken;
			if (refreshToken) {
				tokenRequest = refreshAccessToken;
			}
			const token = await requestToken(tokenRequest);
			if (!token) {
				throw authorizationNotCompleted(req)
			}
			return oauth2authorized(req, next, { handledRejectedToken: true })
		}
	}

	/**
	 * Runs one token request (authorization or refresh) per token store at a
	 * time. Concurrent requests wait for the same result instead of each
	 * exchanging the refresh token or opening an authorization window.
	 */
	function requestToken(tokenRequest)
	{
		if (!pendingTokenRequests.has(tokenStoreKey)) {
			const pending = tokenRequest().finally(() => {
				pendingTokenRequests.delete(tokenStoreKey);
			});
			pendingTokenRequests.set(tokenStoreKey, pending);
		}
		return pendingTokenRequests.get(tokenStoreKey)
	}

	/**
	 * Fetches the authorization_code from a redirected URI or hash fragment,
	 * validates the stored state, and removes OAuth2 callback parameters from the
	 * browser URL. Authorization endpoint errors are surfaced immediately.
	 */
	function getTokensFromLocation()
	{
		if (typeof window !== 'undefined' && window?.location) {
			let url$1 = url(window.location);
			let code, state, params;
			// RFC 6749 callbacks carry code/error. RFC 9207 issuer support
			// is optional; validateIssuer enforces the provider's declared policy.
			if (url$1.searchParams.has('code') || url$1.searchParams.has('error')) {
				params = url$1.searchParams;
				url$1 = url$1.with({ search:'' });
				history.pushState({},'',url$1.href);
			} else if (url$1.hash) {
				let query = url$1.hash.substr(1);
				params = new URLSearchParams('?'+query);
				if (!params.has('code') && !params.has('error')) {
					return
				}
				url$1 = url$1.with({ hash:'' });
				history.pushState({},'',url$1.href);
			}
			if (params) {
				validateIssuer(params.get('iss'));
				if (params.has('error')) {
					throw metroError('oauth2mw: authorization failed: '+params.get('error')+(params.get('error_description') ? ' ('+params.get('error_description')+')' : ''))
				}
				code = params.get('code');
				state = params.get('state');
				validateState(state);
				if (code) {
					options.tokens.set('authorization_code', code);
				}
			}
		}
	}

	/**
	 * Fetches an access token. For authorization_code flow, this first asks the
	 * configured authorize_callback to obtain an authorization code. Token
	 * responses are validated and normalized before they are stored.
	 */
	async function fetchAccessToken()
	{
		if (oauth2.grant_type === 'authorization_code' && !options.tokens.has('authorization_code')) {
			let authReqURL = await getAuthorizationCodeURL();
			if (!options.authorize_callback || typeof options.authorize_callback !== 'function') {
				throw metroError('oauth2mw: oauth2 with grant_type:authorization_code requires a callback function in client options.authorize_callback')
			}
			let authorization = await options.authorize_callback(authReqURL);
			if (authorization) {
				storeAuthorizationResult(authorization);
			} else {
				return false
			}
		}
		let tokenReq = getAccessTokenRequest();
		// The issuer may redeem the code even if the response is lost or rejected.
		// Retire it before dispatch so the next attempt starts a fresh login.
		options.tokens.delete('authorization_code');
		let response = await options.client.post(tokenReq);
		if (!response.ok) {
			let msg = await response.text();
			throw metroError('OAuth2mw: fetch access_token: '+response.status+': '+response.statusText+' ('+msg+')', {cause: tokenReq} )
		}
		let data = await response.json();
		storeTokenResponse(data);
		return data
	}

	/**
	 * Fetches a new access token using the stored refresh token. If the server
	 * returns a replacement refresh token, it replaces the stored token; if not,
	 * the existing refresh token remains valid until the provider rejects it.
	 */
	async function refreshAccessToken()
	{
		let refreshTokenReq = getAccessTokenRequest('refresh_token');
		let response = await options.client.post(refreshTokenReq);
		if (!response.ok) {
			let msg = await response.text();
			throw metroError('OAuth2mw: refresh access_token: '+response.status+': '+response.statusText+' ('+msg+')', {cause: refreshTokenReq} )
		}
		let data = await response.json();
		storeTokenResponse(data);
		return data
	}

	/**
	 * Returns the front-channel authorization URL used to obtain an authorization
	 * code. Client secrets are deliberately never included here; confidential
	 * client authentication belongs at the token endpoint only.
	 */
	async function getAuthorizationCodeURL()
	{
		if (!oauth2.authorization_endpoint) {
			throw metroError('oauth2mw: Missing options.oauth2_configuration.authorization_endpoint')
		}
		let url$1 = url(oauth2.authorization_endpoint, {hash: ''});
		assert$2(oauth2, {
			client_id: /.+/,
			redirect_uri: /.+/,
			scope: /.*/
		});
		let search = {
			response_type: 'code',
			client_id:     oauth2.client_id,
			redirect_uri:  oauth2.redirect_uri,
			state:         oauth2.state || createState(40)
		};
		if (oauth2.response_type) {
			search.response_type = oauth2.response_type;
		}
		if (oauth2.response_mode) {
			search.response_mode = oauth2.response_mode;
		}
		options.state.set(search.state);
		if (oauth2.code_verifier) {
			options.tokens.set('code_verifier', oauth2.code_verifier);
			search.code_challenge = await generateCodeChallenge(oauth2.code_verifier);
			search.code_challenge_method = 'S256';
		}
		if (oauth2.scope) {
			search.scope = oauth2.scope;
		}
		if (oauth2.prompt) {
			search.prompt = oauth2.prompt;
		}
		if (oauth2.login_hint) {
			search.login_hint = oauth2.login_hint;
		}
		if (oauth2.nonce) {
			search.nonce = oauth2.nonce;
		}
		return url(url$1, { search })
	}

	/**
	 * Returns a token endpoint request for the configured grant_type. The returned
	 * request contains the form-encoded body and, when needed, the token endpoint
	 * client authentication headers.
	 */
	function getAccessTokenRequest(grant_type=null)
	{
		assert$2(oauth2, {
			client_id: /.+/,
			redirect_uri: /.+/
		});
		if (!oauth2.token_endpoint) {
			throw metroError('oauth2mw: Missing options.endpoints.token url')
		}
		let url$1 = url(oauth2.token_endpoint, {hash: ''});
		let params = {
			grant_type: grant_type || oauth2.grant_type
		};
		let headers = {};
		applyTokenEndpointAuthentication(params, headers);
		if (oauth2.scope) {
			params.scope = oauth2.scope;
		}
		switch(params.grant_type) {
			case 'authorization_code':
				params.redirect_uri = oauth2.redirect_uri;
				params.code = options.tokens.get('authorization_code');
				const code_verifier = options.tokens.get('code_verifier');
				if (code_verifier) {
					params.code_verifier = code_verifier;
				}
			break
			case 'client_credentials':
			break
			case 'refresh_token':
				params.refresh_token = tokenValue(options.tokens.get('refresh_token'));
			break
			default:
				throw new Error('Unknown grant_type: '+params.grant_type)
		}
		return request(url$1, {method: 'POST', headers, body: new URLSearchParams(params) })
	}

	/**
	 * Adds client authentication to the token endpoint request. Public clients use
	 * token_endpoint_auth_method 'none'; confidential clients can use
	 * client_secret_post or client_secret_basic.
	 */
	function applyTokenEndpointAuthentication(params, headers)
	{
		const method = tokenEndpointAuthMethod(oauth2);
		if (method === 'none') {
			params.client_id = oauth2.client_id;
			return
		}
		if (!oauth2.client_secret) {
			throw metroError('oauth2mw: token_endpoint_auth_method '+method+' requires oauth2_configuration.client_secret')
		}
		if (method === 'client_secret_post') {
			params.client_id = oauth2.client_id;
			params.client_secret = oauth2.client_secret;
			return
		}
		if (method === 'client_secret_basic') {
			headers.Authorization = basicAuth(oauth2.client_id, oauth2.client_secret);
			return
		}
	}

	/**
	 * Stores the authorization code returned by the authorize_callback. Callbacks
	 * may return either a plain code string or an object containing code/state.
	 */
	function storeAuthorizationResult(authorization)
	{
		let code = authorization;
		if (authorization && typeof authorization === 'object') {
			validateIssuer(authorization.iss);
			if (authorization.error) {
				throw metroError('oauth2mw: authorization failed: '+authorization.error)
			}
			validateState(authorization.state);
			code = authorization.authorization_code || authorization.code;
		}
		if (!code) {
			throw metroError('oauth2mw: authorization callback did not return an authorization code')
		}
		options.tokens.set('authorization_code', code);
	}

	/**
	 * Checks the iss parameter of an authorization response (RFC 9207), so an
	 * authorization code from another issuer is never sent to this issuer's
	 * token endpoint. Only checked when oauth2_configuration.issuer is known;
	 * iss is required when the issuer says it always sends it.
	 */
	function validateIssuer(iss)
	{
		if (!oauth2.issuer) {
			return
		}
		if (iss === undefined || iss === null) {
			if (oauth2.authorization_response_iss_parameter_supported) {
				throw metroError('oauth2mw: authorization response is missing iss, expected '+oauth2.issuer)
			}
			return
		}
		if (iss !== oauth2.issuer) {
			throw metroError('oauth2mw: authorization response is from issuer '+iss+', expected '+oauth2.issuer)
		}
	}

	/**
	 * Validates the OAuth2 state value to protect the authorization response from
	 * being accepted in the wrong client flow.
	 */
	function validateState(state)
	{
		let storedState = options.state.get();
		if (!state || state!==storedState) {
			throw metroError('oauth2mw: authorization state mismatch')
		}
	}

	/**
	 * Validates and stores a token endpoint response. Unknown extra fields are
	 * ignored, as required by OAuth2, while access_token/token_type are required.
	 */
	function storeTokenResponse(data)
	{
		const token = validateTokenResponse(data, oauth2.token_type);
		options.tokens.set('access_token', token);
		if (data.refresh_token) {
			options.tokens.set('refresh_token', { value: data.refresh_token });
		}
	}
}

/**
 * Returns true when a resource response should trigger OAuth2 authorization.
 * A 401 means missing or invalid credentials (RFC 6750 section 3.1). A
 * Bearer/DPoP insufficient_scope challenge is not recoverable by simply
 * retrying login, so it is passed back to the caller. A 400 is a malformed
 * request, which a new token cannot fix, unless its challenge says the token
 * is invalid.
 */
function shouldAuthorizeResponse(res)
{
	if (!res) {
		return false
	}
	const challenge = parseBearerChallenge(res.headers?.get('WWW-Authenticate'));
	if (res.status === 400) {
		return challenge?.error === 'invalid_token'
	}
	if (challenge?.error === 'insufficient_scope') {
		return false
	}
	return res.status === 401
}

/**
 * Normalizes tokens supplied directly in oauth2_configuration so older calling
 * code can still pass plain token strings while the middleware internally uses
 * token objects for access tokens.
 */
function normalizeInitialToken(name, token)
{
	if (name === 'access_token' && token && typeof token === 'object') {
		return token
	}
	if (name === 'access_token') {
		return { value: token, type: 'Bearer', expires: null }
	}
	if (name === 'refresh_token' && token && typeof token === 'object') {
		return token
	}
	return token
}

/**
 * Validates the client-relevant fields of a token endpoint response and returns
 * the internal access-token shape used by the middleware.
 */
function validateTokenResponse(data, requiredTokenType)
{
	if (!data || typeof data !== 'object') {
		throw metroError('OAuth2mw: token endpoint did not return a JSON object')
	}
	if (!data.access_token) {
		throw metroError('OAuth2mw: token response did not include access_token')
	}
	if (!data.token_type) {
		throw metroError('OAuth2mw: token response did not include token_type')
	}
	const tokenType = normalizeTokenType(data.token_type);
	if (requiredTokenType && tokenType !== normalizeTokenType(requiredTokenType)) {
		// e.g. a Bearer token where a DPoP-bound token was requested: an
		// unbound token must not be used or stored (RFC 9449 section 5.10)
		throw metroError('OAuth2mw: token endpoint returned a '+tokenType+' token, but '+requiredTokenType+' is required')
	}
	return {
		value: data.access_token,
		expires: data.expires_in === undefined ? null : getExpires(data.expires_in),
		type: tokenType,
		scope: data.scope
	}
}

/**
 * Normalizes supported token types to the spelling used in Authorization
 * headers. Unsupported token types are rejected because the client would not
 * know how to use them safely.
 */
function normalizeTokenType(type)
{
	const normalized = SUPPORTED_TOKEN_TYPES.get(String(type).toLowerCase());
	if (!normalized) {
		throw metroError('OAuth2mw: unsupported token_type '+type)
	}
	return normalized
}

/**
 * Determines the token endpoint authentication method. The legacy default is
 * kept for compatibility: clients with a secret use client_secret_post, public
 * clients use none.
 */
function tokenEndpointAuthMethod(oauth2)
{
	const method = oauth2.token_endpoint_auth_method || (oauth2.client_secret ? 'client_secret_post' : 'none');
	if (!SUPPORTED_TOKEN_ENDPOINT_AUTH_METHODS.has(method)) {
		throw metroError('oauth2mw: unsupported token_endpoint_auth_method '+method)
	}
	return method
}

/**
 * Builds a client_secret_basic Authorization header value for the token
 * endpoint. The credentials are form-encoded before base64 encoding.
 */
function basicAuth(clientId, clientSecret)
{
	const value = formEncode(clientId)+':'+formEncode(clientSecret);
	return 'Basic '+base64_encode(value)
}

function formEncode(value)
{
	return encodeURIComponent(value).replace(/%20/g, '+')
}

function base64_encode(value)
{
	if (typeof btoa === 'function') {
		return btoa(value)
	}
	return Buffer.from(value, 'binary').toString('base64')
}

/**
 * Returns the raw token value from either the current object form or the older
 * plain-string form.
 */
function tokenValue(token)
{
	return token && typeof token === 'object' ? token.value : token
}

/**
 * Returns true if the access token is expired. Tokens without an expires value
 * are treated as having unknown/non-expiring lifetime.
 */
function isExpired(token)
{
	if (!token) {
		return true
	}
	if (!token.expires) {
		return false
	}
	let expires = new Date(token.expires);
	let now = new Date();
	return now.getTime() > expires.getTime();
}

/**
 * Returns a Date based on a duration, which can either be a Date instance or a
 * number of seconds from now.
 */
function getExpires(duration)
{
	if (duration instanceof Date) {
		return new Date(duration.getTime());
	}
	if (typeof duration === 'number') {
		let date = new Date();
		date.setSeconds(date.getSeconds() + duration);
		return date;
	}
	throw new TypeError('Unknown expires type '+duration);
}

/**
 * Returns a PKCE code_verifier. The result is already base64url encoded and can
 * be stored until the matching authorization code is exchanged.
 */
function	generateCodeVerifier(size=64)
{
	const code_verifier = new Uint8Array(size);
	globalThis.crypto.getRandomValues(code_verifier);
	return base64url_encode(code_verifier)
}

/**
 * Returns the PKCE S256 code_challenge derived from a code_verifier. This is
 * async because it uses WebCrypto's SHA-256 digest API.
 */
async function generateCodeChallenge(code_verifier)
{
	const encoder = new TextEncoder();
	const data = encoder.encode(code_verifier);
	const challenge = await globalThis.crypto.subtle.digest('SHA-256', data);
	return base64url_encode(challenge)
}

/**
 * Base64url encoding for byte buffers. Used for PKCE verifier/challenge and
 * generated state values.
 */
function base64url_encode(buffer)
{
	const byteString = Array.from(new Uint8Array(buffer), b => String.fromCharCode(b)).join('');
    return btoa(byteString)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

/**
 * Creates a random OAuth2 state value. Uses cryptographic randomness when
 * available, with the previous Math.random fallback kept only for older/test
 * environments where WebCrypto is absent.
 */
function createState(length)
{
	const bytes = new Uint8Array(Math.ceil(length * 3 / 4) + 1);
	if (globalThis.crypto?.getRandomValues) {
		globalThis.crypto.getRandomValues(bytes);
		return base64url_encode(bytes).slice(0, length)
	}
	const validChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	let randomState = '';
	let counter = 0;
    while (counter < length) {
        randomState += validChars.charAt(Math.floor(Math.random() * validChars.length));
        counter++;
    }
	return randomState
}

/**
 * No access token was obtained, e.g. because authorize_callback returned no
 * authorization code: it declined, or it is redirecting the browser to the
 * authorization endpoint. The request is not sent, so it must not look like
 * a successful response.
 */
function authorizationNotCompleted(req)
{
	const error = new Error('oauth2mw: authorization was not completed for '
		+ req.url + '; no access token was obtained');
	error.code = 'authorization_not_completed';
	error.request = req;
	return error
}

/**
 * Recognizes code and error callbacks before issuer/state validation. The
 * issuer response parameter is optional under RFC 9207 sections 2.4 and 3.
 */
function isRedirected$1() {
	const url = new URL(document.location.href);
	if (url.searchParams.has('code') || url.searchParams.has('error')) {
		return true
	}
	const params = new URLSearchParams(url.hash.slice(1));
	return params.has('code') || params.has('error')
}

/**
 * Parses Bearer and DPoP WWW-Authenticate challenge headers into a small object
 * so the middleware can distinguish invalid_token from insufficient_scope and
 * similar OAuth2 resource-server errors.
 */
function parseBearerChallenge(value)
{
	if (!value || typeof value !== 'string') {
		return null
	}
	const trimmed = value.trim();
	const index = trimmed.search(/\s/);
	const scheme = index < 0 ? trimmed : trimmed.slice(0, index);
	const rest = index < 0 ? '' : trimmed.slice(index + 1);
	if (!['bearer', 'dpop'].includes(scheme.toLowerCase())) {
		return null
	}
	const result = { scheme };
	const pattern = /([A-Za-z][A-Za-z0-9_-]*)=("(?:[^"\\]|\\.)*"|[^,\s]*)/g;
	let match;
	while ((match = pattern.exec(rest))) {
		let value = match[2];
		if (value.startsWith('"') && value.endsWith('"')) {
			value = value.slice(1, -1).replace(/\\"/g, '"');
		}
		result[match[1]] = value;
	}
	return result
}

const encoder$1 = new TextEncoder();
const decoder$1 = new TextDecoder();
function buf(input) {
    if (typeof input === 'string') {
        return encoder$1.encode(input);
    }
    return decoder$1.decode(input);
}
function checkRsaKeyAlgorithm(algorithm) {
    if (typeof algorithm.modulusLength !== 'number' || algorithm.modulusLength < 2048) {
        throw new OperationProcessingError(`${algorithm.name} modulusLength must be at least 2048 bits`);
    }
}
function subtleAlgorithm(key) {
    switch (key.algorithm.name) {
        case 'ECDSA':
            return { name: key.algorithm.name, hash: 'SHA-256' };
        case 'RSA-PSS':
            checkRsaKeyAlgorithm(key.algorithm);
            return {
                name: key.algorithm.name,
                saltLength: 256 >> 3,
            };
        case 'RSASSA-PKCS1-v1_5':
            checkRsaKeyAlgorithm(key.algorithm);
            return { name: key.algorithm.name };
        case 'Ed25519':
            return { name: key.algorithm.name };
    }
    throw new UnsupportedOperationError();
}
async function jwt(header, claimsSet, key) {
    if (key.usages.includes('sign') === false) {
        throw new TypeError('private CryptoKey instances used for signing assertions must include "sign" in their "usages"');
    }
    const input = `${b64u(buf(JSON.stringify(header)))}.${b64u(buf(JSON.stringify(claimsSet)))}`;
    const signature = b64u(await crypto.subtle.sign(subtleAlgorithm(key), key, buf(input)));
    return `${input}.${signature}`;
}
let encodeBase64Url;
if (Uint8Array.prototype.toBase64) {
    encodeBase64Url = (input) => {
        if (input instanceof ArrayBuffer) {
            input = new Uint8Array(input);
        }
        return input.toBase64({ alphabet: 'base64url', omitPadding: true });
    };
}
else {
    const CHUNK_SIZE = 0x8000;
    encodeBase64Url = (input) => {
        if (input instanceof ArrayBuffer) {
            input = new Uint8Array(input);
        }
        const arr = [];
        for (let i = 0; i < input.byteLength; i += CHUNK_SIZE) {
            arr.push(String.fromCharCode.apply(null, input.subarray(i, i + CHUNK_SIZE)));
        }
        return btoa(arr.join('')).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    };
}
function b64u(input) {
    return encodeBase64Url(input);
}
class UnsupportedOperationError extends Error {
    constructor(message) {
        var _a;
        super(message !== null && message !== void 0 ? message : 'operation not supported');
        this.name = this.constructor.name;
        (_a = Error.captureStackTrace) === null || _a === void 0 ? void 0 : _a.call(Error, this, this.constructor);
    }
}
class OperationProcessingError extends Error {
    constructor(message) {
        var _a;
        super(message);
        this.name = this.constructor.name;
        (_a = Error.captureStackTrace) === null || _a === void 0 ? void 0 : _a.call(Error, this, this.constructor);
    }
}
function psAlg(key) {
    switch (key.algorithm.hash.name) {
        case 'SHA-256':
            return 'PS256';
        default:
            throw new UnsupportedOperationError('unsupported RsaHashedKeyAlgorithm hash name');
    }
}
function rsAlg(key) {
    switch (key.algorithm.hash.name) {
        case 'SHA-256':
            return 'RS256';
        default:
            throw new UnsupportedOperationError('unsupported RsaHashedKeyAlgorithm hash name');
    }
}
function esAlg(key) {
    switch (key.algorithm.namedCurve) {
        case 'P-256':
            return 'ES256';
        default:
            throw new UnsupportedOperationError('unsupported EcKeyAlgorithm namedCurve');
    }
}
function determineJWSAlgorithm(key) {
    switch (key.algorithm.name) {
        case 'RSA-PSS':
            return psAlg(key);
        case 'RSASSA-PKCS1-v1_5':
            return rsAlg(key);
        case 'ECDSA':
            return esAlg(key);
        case 'Ed25519':
            return 'Ed25519';
        default:
            throw new UnsupportedOperationError('unsupported CryptoKey algorithm name');
    }
}
function isCryptoKey$1(key) {
    return key instanceof CryptoKey;
}
function isPrivateKey(key) {
    return isCryptoKey$1(key) && key.type === 'private';
}
function isPublicKey(key) {
    return isCryptoKey$1(key) && key.type === 'public';
}
function epochTime() {
    return Math.floor(Date.now() / 1000);
}
async function generateProof(keypair, htu, htm, nonce, accessToken, additional) {
    const privateKey = keypair === null || keypair === void 0 ? void 0 : keypair.privateKey;
    const publicKey = keypair === null || keypair === void 0 ? void 0 : keypair.publicKey;
    if (!isPrivateKey(privateKey)) {
        throw new TypeError('"keypair.privateKey" must be a private CryptoKey');
    }
    if (!isPublicKey(publicKey)) {
        throw new TypeError('"keypair.publicKey" must be a public CryptoKey');
    }
    if (publicKey.extractable !== true) {
        throw new TypeError('"keypair.publicKey.extractable" must be true');
    }
    if (typeof htu !== 'string') {
        throw new TypeError('"htu" must be a string');
    }
    if (typeof htm !== 'string') {
        throw new TypeError('"htm" must be a string');
    }
    if (nonce !== undefined && typeof nonce !== 'string') {
        throw new TypeError('"nonce" must be a string or undefined');
    }
    if (accessToken !== undefined && typeof accessToken !== 'string') {
        throw new TypeError('"accessToken" must be a string or undefined');
    }
    const claimsSet = Object.assign(Object.create(null), additional, {
        iat: epochTime(),
        jti: crypto.randomUUID(),
        htm,
        nonce,
        htu,
        ath: accessToken ? b64u(await crypto.subtle.digest('SHA-256', buf(accessToken))) : undefined,
    });
    return jwt({
        alg: determineJWSAlgorithm(privateKey),
        typ: 'dpop+jwt',
        jwk: await publicJwk(publicKey),
    }, claimsSet, privateKey);
}
async function publicJwk(key) {
    const { kty, e, n, x, y, crv } = await crypto.subtle.exportKey('jwk', key);
    return { kty, crv, e, n, x, y };
}
async function generateKeyPair(alg, options) {
    var _a;
    let algorithm;
    if (alg.length === 0) {
        throw new TypeError('"alg" must be a non-empty string');
    }
    switch (alg) {
        case 'PS256':
            algorithm = {
                name: 'RSA-PSS',
                hash: 'SHA-256',
                modulusLength: 2048,
                publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
            };
            break;
        case 'RS256':
            algorithm = {
                name: 'RSASSA-PKCS1-v1_5',
                hash: 'SHA-256',
                modulusLength: 2048,
                publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
            };
            break;
        case 'ES256':
            algorithm = { name: 'ECDSA', namedCurve: 'P-256' };
            break;
        case 'Ed25519':
            algorithm = { name: 'Ed25519' };
            break;
        default:
            throw new UnsupportedOperationError();
    }
    return (crypto.subtle.generateKey(algorithm, (_a = void 0 ) !== null && _a !== void 0 ? _a : false, ['sign', 'verify']));
}

function keysStore() {
	return new Promise((resolve, reject) => {
		const request = globalThis.indexedDB.open('metro', 1);

		request.onupgradeneeded = () => request.result.createObjectStore('keyPairs', { keyPath: 'domain'});

		request.onerror = (event) => {
			reject(event);
		};

		request.onsuccess = (event) => {
			const db = event.target.result;
			resolve({
				set: function(value, key) {
					return new Promise((resolve, reject) => {
						const tx = db.transaction('keyPairs', 'readwrite', {durability: 'strict'});
						const objectStore = tx.objectStore('keyPairs');
						tx.oncomplete = () => {
							resolve();
						};
						tx.onerror = reject;
						objectStore.put(value, key);
					})
				},
				get: function(key) {
					return new Promise((resolve, reject) => {
						const tx = db.transaction('keyPairs', 'readonly');
						const objectStore = tx.objectStore('keyPairs');
						const request = objectStore.get(key);
						request.onsuccess = () => {
							resolve(request.result);
						};
						request.onerror = reject;
						tx.onerror = reject;
					})
				},
				clear: function() {
					return new Promise((resolve,reject) => {
						const tx = db.transaction('keyPairs', 'readwrite');
						const objectStore = tx.objectStore('keyPairs');
						const request = objectStore.clear();
						request.onsuccess = () => {
							resolve();
						};
						request.onerror = reject;
						tx.onerror = reject;						
					})
				}
			});
		};
	})
}

/**
 * The latest DPoP-Nonce each server sent, by origin. Nonces are short-lived
 * and specific to a server, so they are kept in memory and shared by all
 * dpopmw instances.
 */
const serverNonces = new Map();

function dpopmw(options) {

	assert$2(options, {
		site: Required$2(validURL$2),
		token_endpoint: Required$2(validURL$2),
		dpop_signing_alg_values_supported: Optional$2([]) // this property is unfortunately rarely supported
	});

	/**
	 * Sends the request with a DPoP proof when it needs one. When the server
	 * asks for a nonce (use_dpop_nonce), the request is sent once more with a
	 * proof that includes the nonce it supplied (RFC 9449 sections 8 and 9).
	 */
	return async (req, next) => {
		const keyPair = await keyPairFor(options.site);
		const origin = url(req.url).origin;
		let res = await next(await withProof(req, keyPair));
		rememberNonce(origin, res);
		if (needsProof(req) && await asksForNonce(res)) {
			res = await next(await withProof(req, keyPair));
			rememberNonce(origin, res);
		}
		return res
	}

	function needsProof(req)
	{
		return req.url.startsWith(options.token_endpoint)
			|| isDPoPAuthorization(req.headers.get('Authorization'))
	}

	/**
	 * Token endpoint requests get a proof, so the issuer binds the tokens to
	 * this key. Requests with a DPoP-bound access token get a proof with the
	 * token's hash. Bearer tokens, and Authorization headers for other
	 * schemes, are sent unchanged.
	 */
	async function withProof(req, keyPair)
	{
		if (!needsProof(req)) {
			return req
		}
		const nonce = serverNonces.get(url(req.url).origin);
		const htu = targetURI(req.url);
		if (req.url.startsWith(options.token_endpoint)) {
			const proof = await generateProof(keyPair, htu, req.method, nonce);
			return req.with({
				headers: {
					'DPoP': proof
				}
			})
		}
		const accessToken = req.headers.get('Authorization').split(' ')[1];
		const proof = await generateProof(keyPair, htu, req.method, nonce, accessToken);
		return req.with({
			headers: {
				'Authorization': 'DPoP '+accessToken,
				'DPoP': proof
			}
		})
	}
}

/**
 * Returns the DPoP key pair for a site, creating it the first time. The key
 * is not extractable, so a script on the page cannot copy it.
 */
async function keyPairFor(site)
{
	const keys = await keysStore();
	let keyInfo = await keys.get(site);
	if (!keyInfo) {
		// FIXME fetch from dpop_signing_alg_values_supported
		// which is unfortunately not available usually
		const keyPair = await generateKeyPair('ES256');
		keyInfo = { domain: site, keyPair };
		await keys.set(keyInfo);
	}
	return keyInfo.keyPair
}

/**
 * The htu claim of a proof is the request URI without its query and
 * fragment (RFC 9449 section 4.2).
 */
function targetURI(url)
{
	const target = new URL(url);
	target.search = '';
	target.hash = '';
	return target.href
}

function rememberNonce(origin, res)
{
	const nonce = res.headers.get('DPoP-Nonce');
	if (nonce) {
		serverNonces.set(origin, nonce);
	}
}

/**
 * A resource server asks for a nonce with a 401 DPoP challenge, the token
 * endpoint with a 400 error response; both include a DPoP-Nonce header.
 */
async function asksForNonce(res)
{
	if (!res.headers.get('DPoP-Nonce')) {
		return false
	}
	if (res.status == 401) {
		const challenge = parseBearerChallenge(res.headers.get('WWW-Authenticate'));
		return challenge?.error == 'use_dpop_nonce'
	}
	if (res.status == 400) {
		const body = await res.clone().json().catch(() => null);
		return body?.error == 'use_dpop_nonce'
	}
	return false
}

function isDPoPAuthorization(value)
{
	return /^DPoP\s/i.test(value || '')
}

/*
TODO: add assertExplain global flag, so that if assert() fails, you can call explain() with
  the same pattern and it will return text explanation of why it failed, each assertion function must 
  then check assertExplain, and return a text explanation of what fails or succeeds
  top level can then filter to show only the failures
  (so that not(x) can show the succeeds message of x)
*/

let assertEnabled$1 = false;

/**
 * Enables assertion testing with assert()
 */
function enable$1() {
	assertEnabled$1 = true;
}

/**
 * Disables assertion testing with assert()
 */
function disable$1() {
	assertEnabled$1 = false;
}

function appendPath$1(path='', key) {
	if (typeof path == 'undefined' || path == null) {
		path = '';
	}
	if (typeof key == 'number') {
		return `${path}[${key}]`
	}
	return `${path}.${key}`
}

function pathToArray$1(path='') {
	if (Array.isArray(path)) {
		return path
	}
	if (!path) {
		return []
	}
	let result = [];
	let matcher = /(?:^|\.)([^.\[\]]+)|\[(\d+)\]/g;
	let match;
	while ((match = matcher.exec(path))) {
		if (typeof match[1] != 'undefined') {
			result.push(match[1]);
		} else if (typeof match[2] != 'undefined') {
			result.push(Number(match[2]));
		}
	}
	return result
}

function pathToString$1(path=[]) {
	if (typeof path == 'string') {
		return path.startsWith('.') ? path.slice(1) : path
	}
	return path.map((part, index) => {
		if (typeof part == 'number') {
			return `[${part}]`
		}
		return `${index ? '.' : ''}${part}`
	}).join('')
}


function describeFunction$1(value) {
	if (value === String) {
		return 'string'
	}
	if (value === Number) {
		return 'number'
	}
	if (value === Boolean) {
		return 'boolean'
	}
	return value.name || 'function'
}

function clip$1(text, maxLength=60) {
	if (text.length <= maxLength) {
		return text
	}
	return text.slice(0, maxLength - 1)+'…'
}

function quoteString$1(value) {
	return `'${clip$1(String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n'))}'`
}

function jsonSummary$1(value) {
	try {
		let json = JSON.stringify(value);
		if (typeof json == 'string') {
			return clip$1(json)
		}
	} catch(e) {
		// fall through to the generic object description below
	}
	let name = value?.constructor?.name;
	if (name && name != 'Object') {
		return name
	}
	return Object.prototype.toString.call(value)
}

function formatValue$1(value) {
	if (typeof value == 'string') {
		return quoteString$1(value)
	}
	if (typeof value == 'undefined') {
		return 'undefined'
	}
	if (value === null) {
		return 'null'
	}
	if (typeof value == 'function') {
		return describeFunction$1(value)
	}
	if (value instanceof RegExp) {
		return value.toString()
	}
	if (typeof value == 'number' || typeof value == 'boolean' || typeof value == 'bigint') {
		return String(value)
	}
	if (typeof value == 'symbol') {
		return value.toString()
	}
	return jsonSummary$1(value)
}

function describeExpected$1(value) {
	if (value === String || value === Number || value === Boolean) {
		return describeFunction$1(value)
	}
	if (typeof value == 'function') {
		return describeFunction$1(value)
	}
	if (value instanceof RegExp) {
		return value.toString()
	}
	if (Array.isArray(value)) {
		return '['+value.map(describeExpected$1).join(', ')+']'
	}
	return formatValue$1(value)
}

function describeOneOf$1(patterns) {
	return patterns.map(describeExpected$1).join(', ')
}

function conciseMessage$1(message, actual, expected) {
	if (message == 'data and pattern are not equal') {
		return `expected ${formatValue$1(expected)}, found ${formatValue$1(actual)}`
	}
	if (message == 'data does not match pattern' || /^data\[\d+\] does not match pattern$/.test(message)) {
		return `expected ${describeExpected$1(expected)}, found ${formatValue$1(actual)}`
	}
	if (message == 'data is undefined, should match pattern') {
		return `missing; expected ${describeExpected$1(expected)}`
	}
	if (message == 'data is required') {
		return 'required'
	}
	if (message == 'data is an empty string, which is not allowed') {
		return 'empty string is not allowed'
	}
	if (message == 'data is not an object, pattern is') {
		return 'data is not an object'
	}
	if (message == 'data is not an instanceof pattern') {
		return `expected instance of ${describeExpected$1(expected)}, found ${formatValue$1(actual)}`
	}
	if (message == 'data does not match oneOf patterns' || message == 'data does not match anyOf patterns') {
		return `expected one of ${describeOneOf$1(expected)}, found ${formatValue$1(actual)}`
	}
	if (message == 'data matches pattern, when required not to') {
		return `must not match ${describeExpected$1(expected)}`
	}
	return message
}

function formatIssue$1(issue, options={}) {
	if (!issue || typeof issue != 'object') {
		return String(issue)
	}
	let path = issue.pathString || pathToString$1(issue.path || []) || 'value';
	let indent = options.indent ?? '';
	return `${indent}${path}: ${issue.message}`
}

function formatIssues$1(issues, options={}) {
	if (!issues) {
		return false
	}
	let indent = options.indent ?? '  - ';
	return (Array.isArray(issues) ? issues : [issues]).map(issue => formatIssue$1(issue, { ...options, indent }))
}

function issueFromProblem$1(problem) {
	if (!problem || typeof problem != 'object') {
		return {
			path: [],
			pathString: '',
			message: String(problem),
			expected: undefined,
			actual: undefined
		}
	}
	let path = pathToArray$1(problem.path);
	let pathString = pathToString$1(path);
	let actual = problem.actual ?? problem.found;
	let expected = describeExpected$1(problem.expected);
	let message = conciseMessage$1(problem.message, actual, problem.expected);
	return {
		path,
		pathString,
		message,
		expected,
		actual
	}
}

function problemsToIssues$1(problems) {
	if (!problems) {
		return []
	}
	let result = [];
	for (let problem of Array.isArray(problems) ? problems : [problems]) {
		if (!problem) {
			continue
		}
		if (problem && typeof problem == 'object' && problem.problems) {
			let nested = problemsToIssues$1(problem.problems);
			if (nested.length) {
				result = result.concat(nested);
				continue
			}
		}
		result.push(issueFromProblem$1(problem));
	}
	return result
}

/**
 * This function will check the source for the assertions in test, if
 * assertion checking is enabled.
 * If it is, and any assertion fails, it will throw an assertError
 * with a list of problems and other details.
 */
function assert$1(source, test) {
	if (assertEnabled$1) {
		let problems = fails$1(source,test);
		if (problems) {
			let assertionIssues = problemsToIssues$1(problems);
			let formattedIssues = formatIssues$1(assertionIssues);
			let message = 'Assertions failed:\n'+formattedIssues.join('\n');
			console.error('🅰️  '+message);
			throw new Error(message, {
				cause: { problems, issues: assertionIssues, source } 
			})
		}
	}
}

/**
 * Tests a given value against a pattern, only if the value is not null or undefined
 */
function Optional$1(pattern) {
	return function _Optional(data, root, path) {
		if (typeof data != 'undefined' && data!=null && typeof pattern != 'undefined' ) {
			return fails$1(data, pattern, root, path)
		}
	}
}

/**
 * Tests a given value against a pattern, always.
 */
function Required$1(pattern) {
	return function _Required(data, root, path) {
		if (data==null || typeof data == 'undefined') {
			return error$1('data is required', data, pattern || 'any value', path)
		} else if (typeof pattern != 'undefined') {
			return fails$1(data, pattern, root, path)
		} else {
			return false
		}
	}
}

/**
 * Tests a given value against a pattern, only if the value is not null or undefined
 * If null or undefined, it does print a warning to the console.
 */
function Recommended$1(pattern) {
	return function _Recommended(data, root, path) {
		if (data==null || typeof data == 'undefined') {
			warn$1('data does not contain recommended value', data, pattern, path);
			return false
		} else {
			return fails$1(data, pattern, root, path)
		}
	}
}

/**
 * Tests a given value against a set of patterns, untill one succeeds
 * Returns an error if none succeed
 */
function oneOf$1(...patterns) { 
	return function _oneOf(data, root, path) {
		for(let pattern of patterns) {
			if (!fails$1(data, pattern, root, path)) {
				return false
			}
		}
		return error$1('data does not match oneOf patterns', data, patterns, path)
	}
}

/**
 * Tests a given array of values against a set of patterns
 * If any value does not match one of the patterns, it will return an error
 * If not given an array to test, it will return an error
 */
function anyOf$2(...patterns) {
	return function _anyOf(data, root, path) {
		if (!Array.isArray(data)) {
			return error$1('data is not an array',data,'anyOf',path)
		}
		for (let [index, value] of data.entries()) {
			let itemPath = appendPath$1(path, index);
			if (oneOf$1(...patterns)(value, root, itemPath)) {
				return error$1('data does not match anyOf patterns',value,patterns,itemPath)
			}
		}
		return false
	}
}

function allOf$2(...patterns) {
	return function _allOf(data, root, path) {
		let problems = [];
		for (let pattern of patterns) {
			problems = problems.concat(fails$1(data, pattern, root, path));
		}
		problems = problems.filter(Boolean);
		if (problems.length) {
			return error$1('data does not match all given patterns', data, patterns, path, problems)
		}
	}
}

/**
 * Tests a given value to see if it is a valid (and absolute) URL, by
 * parsing it with the URL() constructor, and then testing the href
 * value to be equal to the initial value.
 */
function validURL$1(data, root, path) {
	try {
		if (data instanceof URL) {
			data = data.href;
		}
		let url = new URL(data);
		if (url.href!=data) {
			if (!(url.href+'/'==data || url.href==data+'/')) {
				// new URL() always adds a / as path
				return error$1('data is not a valid url',data,'validURL',path)
			}
		}
	} catch(e) {
		return error$1('data is not a valid url',data,'validURL',path)
	}
}

/**
 * Tests a given value to see if it looks like a valid email address, by
 * testing it against a regular expression. So there are no guarantees that
 * it is an actual working email address, just that it looks like one.
 */
function validEmail$1(data, root, path) {
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data)) {
		return error$1('data is not a valid email',data,'validEmail',path)
	}
}

/**
 * Tests a given value to see if it is an object which is an instance of the given
 * constructor
 */
function instanceOf$1(constructor) {
	return function _instanceOf(data, root, path) {
		if (!(data instanceof constructor)) {
			return error$1('data is not an instanceof pattern',data,constructor,path)
		}
	}
}

/**
 * Runs the given test pattern on a value, if the test succeeds, it fails
 * the not() test.
 */
function not$2(pattern) {
	return function _not(data, root, path) {
		if (!fails$1(data, pattern, root, path)) {
			return error$1('data matches pattern, when required not to', data, pattern, path)
		}
	}
}

/**
 * Returns structured, path-aware issues if the data fails to satisfy
 * the assertions in the given pattern, or false otherwise.
 * @param {any} data    The data to match
 * @param {any} pattern The pattern to match
 * @param {any} root    Root object for assertions, set to data by default
 * @return {Array|false} Array with structured issues if the pattern fails, false otherwise
 */
function issues$1(data, pattern, root) {
	let problems = fails$1(data, pattern, root);
	if (!problems) {
		return false
	}
	return problemsToIssues$1(problems)
}

/**
 * returns an array of problems if the data fails to satisfy 
 * the assertions in the given pattern, false otherwise
 * @param {any} data    The data to match
 * @param {any} pattern The pattern to match
 * @param {any} root    Root object for assertions, set to data by default
 * @return {Array|false} Array with problems if the pattern fails, false otherwise
 */
function fails$1(data, pattern, root, path='') {
	if (typeof root == 'undefined') {
		root = data;
	}
	let problems = [];
	if (pattern === Boolean) {
		if (typeof data != 'boolean' && !(data instanceof Boolean)) {
			problems.push(error$1('data is not a boolean', data, pattern, path));
		}		
	} else if (pattern === Number) {
		if (typeof data != 'number' && !(data instanceof Number)) {
			problems.push(error$1('data is not a number', data, pattern, path));
		}
	} else if (pattern === String) {
		if (typeof data != 'string' && !(data instanceof String)) {
			problems.push(error$1('data is not a string', data, pattern, path));
		}
		if (data == "") {
			problems.push(error$1('data is an empty string, which is not allowed', data, pattern, path));
		}
	} else if (pattern instanceof RegExp) {
    	if (Array.isArray(data)) {
			let index = data.findIndex((element,index) => fails$1(element,pattern,root,appendPath$1(path, index)));
            if (index>-1) {
            	problems.push(error$1('data['+index+'] does not match pattern', data[index], pattern, appendPath$1(path, index)));
            }
        } else if (typeof data == 'undefined') {
        	problems.push(error$1('data is undefined, should match pattern', data, pattern, path));
    	} else if (!pattern.test(data)) {
        	problems.push(error$1('data does not match pattern', data, pattern, path));
        }
    } else if (pattern instanceof Function) {
        let problem = pattern(data, root, path);
        if (problem) {
        	if (Array.isArray(problem)) {
        		problems = problems.concat(problem);
        	} else {
	        	problems.push(problem);
	        }
        }
    } else if (Array.isArray(pattern)) {
		if (!Array.isArray(data)) {
			problems.push(error$1('data is not an array',data,[],path));
		} else {
			for (let p of pattern) {
				for (let index of data.keys()) {
					let problem = fails$1(data[index], p, root, appendPath$1(path, index));
					if (Array.isArray(problem)) {
						problems = problems.concat(problem);
					} else if (problem) {
						problems.push(problem);
					}
				}
			}
		}
    } else if (pattern && typeof pattern == 'object') {
        if (Array.isArray(data)) {
            let index = data.findIndex((element,index) => fails$1(element,pattern,root,appendPath$1(path, index)));
            if (index>-1) {
            	problems.push(error$1('data['+index+'] does not match pattern', data[index], pattern, appendPath$1(path, index)));
            }
        } else if (!data || typeof data != 'object') {
        	problems.push(error$1('data is not an object, pattern is', data, pattern, path));
        } else {
        	if (data instanceof URLSearchParams) {
        		data = Object.fromEntries(data);
        	}
        	if (pattern instanceof Function) {
        		let result = fails$1(data, pattern, root, path);
	            if (result) {
	            	problems = problems.concat(result);
	            }
        	} else {
		        for (const [patternKey, subpattern] of Object.entries(pattern)) {
		            let result = fails$1(data[patternKey], subpattern, root, appendPath$1(path, patternKey));
		            if (result) {
		            	problems = problems.concat(result);
		            }
		        }
		    }
	    }
    } else {
    	if (pattern!=data) {
    		problems.push(error$1('data and pattern are not equal', data, pattern, path));
    	}
    }
    if (problems.length) {
    	return problems
    }
    return false
}

/**
 * Returns an object with message, found and expected properties
 */ 
function error$1(message, found, expected, path='', problems) {
	let pathParts = pathToArray$1(path);
	let result = {
		path,
		pathString: pathToString$1(pathParts),
		pathParts,
		message,
		found,
		expected
	};
	if (problems) {
		result.problems = problems;
	}
	return result
}

function warn$1(message, data, pattern, path) {
	console.warn('🅰️  Assert: '+path, message, pattern, data);
}

var assertApi$1 = /*#__PURE__*/Object.freeze({
  __proto__: null,
  Optional: Optional$1,
  Recommended: Recommended$1,
  Required: Required$1,
  allOf: allOf$2,
  anyOf: anyOf$2,
  assert: assert$1,
  disable: disable$1,
  enable: enable$1,
  error: error$1,
  fails: fails$1,
  formatIssue: formatIssue$1,
  formatIssues: formatIssues$1,
  instanceOf: instanceOf$1,
  issues: issues$1,
  not: not$2,
  oneOf: oneOf$1,
  validEmail: validEmail$1,
  validURL: validURL$1,
  warn: warn$1
});

globalThis.assert = { ...assertApi$1 };

function jsonmw(options)
{
    options = Object.assign({
        contentType: 'application/json',
        reviver: null,
        replacer: null,
        space: ''
    }, options);

    return async function json(req, next) {
        if (!req.headers.get('Accept')) {
            req = req.with({
                headers: {
                    'Accept': options.accept ?? options.contentType
                }
            });
        }
        if (req.method!=='GET' && req.method!=='HEAD') {
            //https://developer.mozilla.org/en-US/docs/Web/API/Request/body
            if (req.data && typeof req.data=='object' && !(req.data instanceof ReadableStream)) {
                const contentType = req.headers.get('Content-Type');
                if (!contentType || isPlainText$1(contentType)) {
                    req = req.with({
                        headers: {
                            'Content-Type':options.contentType,
                        }
                    });
                }
                if (isJSON(req.headers.get('Content-Type'))) {
                    req = req.with({
                        body: JSON.stringify(req.data, options.replacer, options.space)
                    });
                }
            }
        }
        let res = await next(req);
        if (res && isJSON(res.headers?.get('Content-Type'))) {
            let tempRes = res.clone();
            let body = await tempRes.text();
            if (body === '') {
                // e.g. 204 No Content or HEAD: there is no JSON to parse
                return res
            }
            try {
                let json = JSON.parse(body, options.reviver);
                return res.with({
                    body: json
                })
            }
            catch(error) {
                // the status already reports an HTTP failure, so an
                // unparseable error body is left as text
                if (!res.ok) {
                    return res
                }
                throw parseError(req, res, error)
            }
        }
        return res
    }
}

/**
 * The error's cause is the JSON.parse error. The request and the unparsed
 * response remain available for inspection.
 */
function parseError(req, res, cause)
{
    const message = 'jsonmw: could not parse '
        + res.headers.get('Content-Type') + ' response from ' + req.url;
    const error = new Error(message, { cause });
    error.request = req;
    error.response = res;
    return error
}

/*
  this matches:
  - application/json
  - application/ld+json
  - application/json; charset=utf-8
  - application/ld+json; charset=utf-8
*/
const jsonRE = /^application\/([a-zA-Z0-9\-_]+\+)?json\b/;
function isJSON(contentType)
{
    return jsonRE.exec(contentType)
}

function isPlainText$1(contentType)
{
    return /^text\/plain\b/.exec(contentType)
}

function throwermw(options) {

	return async function thrower(req, next) {
		let res = await next(req);
		if (!res.ok) {
			if (options && typeof options[res.status] == 'function') {
				res = options[res.status].apply(res, req);
			} else {
				throw new Error(res.status+': '+res.statusText, {
					cause: res
				})
			}
		}
		return res
	}

}

const MustInclude = (...options) =>
	(value) => {
		if (Array.isArray(value) && options.filter(o => !value.includes(o)).length == 0) {
			return false
		} else {
			return error$1('data must be an array which includes',value,options)
		}
	};

//TODO: add link to spec
// FIXME: enter correct values
const validJWA = [
	'HS256','HS384','HS512','RS256','RS384','RS512','ES256','ES384','ES512'
];

//TODO: add link to spec
const validAuthMethods = [
	'none', 'client_secret_post', 'client_secret_basic','client_secret_jwt','private_key_jwt'
];

/**
 * This module adheres to OpenID Connect Discovery 1.0 incorporating errata set 2 - december 15, 2023
 * https://openid.net/specs/openid-connect-discovery-1_0.html
 */

/**
 * Given options.issuer will get the .well-known/openid-configuration information
 * parse it, assert if follows the specification and return it as a javascript object
 * @param options.issuer Required: URL with the root of the oidc issuer
 * @param options.client Optional: metro client to use in the request
 * @returns object with openid-configuration
 * @throws Error when a network error occurs while fetching openid-configuration
 * @throws assertError when either the options or the openid-configuration fail assertions (and assertion testing is enabled)
 */
async function oidcDiscovery(options={}) {
	assert$1(options, {
		client: Optional$1(instanceOf$1(client().constructor)),
		issuer: Required$1(validURL$1)
	});

	const defaultOptions = {
		client: client().with(throwermw()).with(jsonmw()),
		requireDynamicRegistration: false
	};

	options = Object.assign({},defaultOptions,options);
	options.client = options.client.with(throwermw()).with(jsonmw());
	requireSecureURL('issuer', options.issuer);

	function MustUseHTTPS(url) {
		if (isSecureURL(url)) {
			return false
		}
		return error$1('url must use https', url)
	}

	// https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderMetadata
	// @TODO: this is a first approximation of the specced requirements, needs to implement
	// all MUST/MUST NOT etc. notes in the specification.
	const openid_provider_metadata = {
		issuer: Required$1(allOf$2(options.issuer, MustUseHTTPS)),
		authorization_endpoint: Required$1(validURL$1),
		token_endpoint: Required$1(validURL$1),
		userinfo_endpoint: Recommended$1(validURL$1), // todo: test for https protocol
		jwks_uri: Required$1(validURL$1),
		registration_endpoint: options.requireDynamicRegistration 
			? Required$1(validURL$1) 
			: Recommended$1(validURL$1),
		scopes_supported: Recommended$1(MustInclude('openid')),
		response_types_supported: options.requireDynamicRegistration
			? Required$1(MustInclude('code','id_token','id_token token')) 
			: Required$1([]),
		response_modes_supported: Optional$1([]),
		grant_types_supported: options.requireDynamicRegistration
			? Optional$1(MustInclude('authorization_code')) // implicit is required according to the spec, but not used in web apps
			: Optional$1([]),
		acr_values_supported: Optional$1([]),
		subject_types_supported: Required$1([]),
		id_token_signing_alg_values_supported: Required$1(MustInclude('RS256')),
		id_token_encryption_alg_values_supported: Optional$1([]),
		id_token_encryption_enc_values_supported: Optional$1([]),
		userinfo_signing_alg_values_supported: Optional$1([]),
		userinfo_encryption_alg_values_supported: Optional$1([]),
		userinfo_encryption_enc_values_supported: Optional$1([]),
		request_object_signing_alg_values_supported: Optional$1(MustInclude('RS256')), // not testing for 'none'
		request_object_encryption_alg_values_supported: Optional$1([]),
		request_object_encryption_enc_values_supported: Optional$1([]),
		token_endpoint_auth_methods_supported: Optional$1(anyOf$2(...validAuthMethods)),
		token_endpoint_auth_signing_alg_values_supported: Optional$1(MustInclude('RS256')),
		display_values_supported: Optional$1(anyOf$2('page','popup','touch','wap')),
		claim_types_supported: Optional$1(anyOf$2('normal','aggregated','distributed')),
		claims_supported: Recommended$1([]),
		service_documentation: Optional$1(validURL$1),
		claims_locales_supported: Optional$1([]),
		ui_locales_supported: Optional$1([]),
		claims_parameter_supported: Optional$1(Boolean),
		request_parameter_supported: Optional$1(Boolean),
		request_uri_parameter_supported: Optional$1(Boolean),
		op_policy_uri: Optional$1(validURL$1),
		op_tos_uri: Optional$1(validURL$1)	
	};

	// fetch openid configuration from wellknown and return the json
	const configURL = url(options.issuer, '.well-known/openid-configuration');

	const response = await options.client.get(
		// https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderConfigurationRequest
		// note: this allows path components in the options.issuer url
		configURL
	);
	const openid_config = response.data;
	// the full metadata schema is a diagnostic, only checked when assertions
	// are enabled; the checks that protect the login always run
	assert$1(openid_config, openid_provider_metadata);
	checkProviderMetadata(openid_config, options.issuer);
	return openid_config
}

const REQUIRED_ENDPOINTS = ['authorization_endpoint', 'token_endpoint', 'jwks_uri'];

/**
 * The metadata the login depends on, checked whether or not assertions are
 * enabled: the document must describe the issuer it was fetched for
 * (Discovery section 4.3), so iss checks compare against the right issuer,
 * and every endpoint that receives codes, tokens or keys must use https.
 */
function checkProviderMetadata(config, issuer)
{
	if (!config || typeof config !== 'object') {
		throw metroError('metro.oidc.discovery: openid-configuration for '+issuer+' is not a JSON object')
	}
	if (!sameIssuer(config.issuer, issuer)) {
		throw metroError('metro.oidc.discovery: openid-configuration is for issuer '+config.issuer+', expected '+issuer)
	}
	requireSecureURL('issuer', config.issuer);
	for (const name of REQUIRED_ENDPOINTS) {
		if (!config[name]) {
			throw metroError('metro.oidc.discovery: openid-configuration for '+issuer+' has no '+name)
		}
		requireSecureURL(name, config[name]);
	}
	if (config.registration_endpoint) {
		requireSecureURL('registration_endpoint', config.registration_endpoint);
	}
}

/**
 * Issuer identifiers must be identical. The only difference allowed is a
 * trailing slash, which WebID profiles and discovery documents often
 * disagree on.
 */
function sameIssuer(discovered, requested)
{
	if (typeof discovered != 'string') {
		return false
	}
	return withoutTrailingSlash(discovered) === withoutTrailingSlash(String(requested))
}

function withoutTrailingSlash(value)
{
	return value.replace(/\/$/, '')
}

function requireSecureURL(name, value)
{
	if (!isSecureURL(value)) {
		throw metroError('metro.oidc.discovery: '+name+' must use https: '+value)
	}
}

/**
 * https is required; plain http is only accepted on the local machine, for
 * development servers.
 */
function isSecureURL(value)
{
	let url;
	try {
		url = new URL(String(value));
	}
	catch(e) {
		return false
	}
	if (url.protocol == 'https:') {
		return true
	}
	return url.protocol == 'http:' && isLoopback(url.hostname)
}

function isLoopback(hostname)
{
	return hostname == 'localhost'
		|| hostname.endsWith('.localhost')
		|| hostname == '127.0.0.1'
		|| hostname == '[::1]'
}

/**
 * This module adheres to OpenID Connect Dynamic Client Registration 1.0 
 * incorporating errata set 2 - december 15, 2023
 * https://openid.net/specs/openid-connect-registration-1_0.html
 */

async function register(options)
{

    // https://openid.net/specs/openid-connect-registration-1_0.html#ClientMetadata
	const openid_client_metadata = {
		redirect_uris: Required$1([validURL$1]),
		response_types: Optional$1([]),
		grant_types: Optional$1(anyOf$2('authorization_code','refresh_token')), //TODO: match response_types with grant_types
		application_type: Optional$1(oneOf$1('native','web')),
		contacts: Optional$1([validEmail$1]),
		client_name: Optional$1(String),
		logo_uri: Optional$1(validURL$1),
		client_uri: Optional$1(validURL$1),
		policy_uri: Optional$1(validURL$1),
		tos_uri: Optional$1(validURL$1),
		jwks_uri: Optional$1(validURL$1),
		jwks: Optional$1(validURL$1),
		sector_identifier_uri: Optional$1(validURL$1),
		subject_type: Optional$1(String),
		id_token_signed_response_alg: Optional$1(oneOf$1(...validJWA)),
		id_token_encrypted_response_alg: Optional$1(oneOf$1(...validJWA)),
		id_token_encrypted_response_enc: Optional$1(oneOf$1(...validJWA)),
		userinfo_signed_response_alg: Optional$1(oneOf$1(...validJWA)),
		userinfo_encrypted_response_alg: Optional$1(oneOf$1(...validJWA)),
		userinfo_encrypted_response_enc: Optional$1(oneOf$1(...validJWA)),
		request_object_signing_alg: Optional$1(oneOf$1(...validJWA)),
		request_object_encryption_alg: Optional$1(oneOf$1(...validJWA)),
		request_object_encryption_enc: Optional$1(oneOf$1(...validJWA)),
		token_endpoint_auth_method: Optional$1(oneOf$1(...validAuthMethods)),
		token_endpoint_auth_signing_alg: Optional$1(oneOf$1(...validJWA)),
		default_max_age: Optional$1(Number),
		require_auth_time: Optional$1(Boolean),
		default_acr_values: Optional$1([String]),
		initiate_login_uri: Optional$1([validURL$1]),
		request_uris: Optional$1([validURL$1])
	};

	assert$1(options, {
		client: Optional$1(instanceOf$1(client().constructor)),
		registration_endpoint: validURL$1, 
		client_info: openid_client_metadata
	});

	const defaultOptions = {
		client: client().with(throwermw()).with(jsonmw()),
		client_info: {
			redirect_uris: [ globalThis.document?.location.href ]
		}
	};

	options = Object.assign({}, defaultOptions, options);
	options.client = options.client.with(throwermw()).with(jsonmw());
	if (!options.client_info) {
		options.client_info = {};
	} 
	if (!options.client_info.redirect_uris) {
		options.client_info.redirect_uris = [ globalThis.document?.location.href ];
	}
	let response = await options.client
		.post(options.registration_endpoint, {
			body: options.client_info
		});
	let info = response.data;
	if (!info.client_id) {
		throw metroError('metro.oidc: Error: dynamic registration of client failed, no client_id returned', response)
	}
	options.client_info = Object.assign(options.client_info, info);
	return options.client_info
}

function oidcStore(site) {
	let store;
	if (typeof localStorage !== 'undefined') {
		store = {
			get: (name)        => JSON.parse(localStorage.getItem('metro/oidc:'+site+':'+name)),
			set: (name, value) => localStorage.setItem('metro/oidc:'+site+':'+name, JSON.stringify(value)),
			has: (name)        => localStorage.getItem('metro/oidc:'+site+':'+name)!==null
		};
	} else {
		let storeMap = new Map();
		store = {
			get: (name)        => JSON.parse(storeMap.get('metro/oidc:'+site+':'+name)||null),
			set: (name, value) => storeMap.set('metro/oidc:'+site+':'+name, JSON.stringify(value)),
			has: (name)        => storeMap.has('metro/oidc:'+site+':'+name)
		};
	}
	return store
}

const encoder = new TextEncoder(), decoder = new TextDecoder(), strictDecoder = new TextDecoder("utf-8", { fatal: true });
function concat(...buffers) {
  const size = buffers.reduce((acc, { length }) => acc + length, 0), buf = new Uint8Array(size);
  let i = 0;
  for (const buffer of buffers)
    buf.set(buffer, i), i += buffer.length;
  return buf;
}
const NON_ASCII = /[^\x00-\x7f]/;
function encode(string) {
  if (typeof string == "string" && string.length >= 128) {
    if (NON_ASCII.test(string))
      throw new TypeError("non-ASCII string encountered in encode()");
    return encoder.encode(string);
  }
  const bytes = new Uint8Array(string.length);
  for (let i = 0; i < string.length; i++) {
    const code = string.charCodeAt(i);
    if (code > 127)
      throw new TypeError("non-ASCII string encountered in encode()");
    bytes[i] = code;
  }
  return bytes;
}
function decodeBase64(encoded, url = false) {
  if (Uint8Array.fromBase64)
    return Uint8Array.fromBase64(encoded, { alphabet: url ? "base64url" : "base64" });
  if (url) {
    if (encoded.includes("+") || encoded.includes("/"))
      throw new TypeError("Invalid base64url");
    encoded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  }
  const binary = atob(encoded), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++)
    bytes[i] = binary.charCodeAt(i);
  return bytes;
}

class JOSEError extends Error {
  static code = "ERR_JOSE_GENERIC";
  code = "ERR_JOSE_GENERIC";
  constructor(message, options) {
    super(message, options), this.name = this.constructor.name, Error.captureStackTrace?.(this, this.constructor);
  }
}
class JWTClaimValidationFailed extends JOSEError {
  static code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
  code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
  claim;
  reason;
  payload;
  constructor(message, payload, claim = "unspecified", reason = "unspecified") {
    super(message, { cause: { claim, reason, payload } }), this.claim = claim, this.reason = reason, this.payload = payload;
  }
}
class JWTExpired extends JOSEError {
  static code = "ERR_JWT_EXPIRED";
  code = "ERR_JWT_EXPIRED";
  claim;
  reason;
  payload;
  constructor(message, payload, claim = "unspecified", reason = "unspecified") {
    super(message, { cause: { claim, reason, payload } }), this.claim = claim, this.reason = reason, this.payload = payload;
  }
}
class JOSEAlgNotAllowed extends JOSEError {
  static code = "ERR_JOSE_ALG_NOT_ALLOWED";
  code = "ERR_JOSE_ALG_NOT_ALLOWED";
}
class JOSENotSupported extends JOSEError {
  static code = "ERR_JOSE_NOT_SUPPORTED";
  code = "ERR_JOSE_NOT_SUPPORTED";
}
class JWSInvalid extends JOSEError {
  static code = "ERR_JWS_INVALID";
  code = "ERR_JWS_INVALID";
}
class JWTInvalid extends JOSEError {
  static code = "ERR_JWT_INVALID";
  code = "ERR_JWT_INVALID";
}
class JWKSInvalid extends JOSEError {
  static code = "ERR_JWKS_INVALID";
  code = "ERR_JWKS_INVALID";
}
class JWKSNoMatchingKey extends JOSEError {
  static code = "ERR_JWKS_NO_MATCHING_KEY";
  code = "ERR_JWKS_NO_MATCHING_KEY";
  constructor(message = "no applicable key found in the JSON Web Key Set", options) {
    super(message, options);
  }
}
class JWKSMultipleMatchingKeys extends JOSEError {
  [Symbol.asyncIterator] = async function* () {
  };
  static code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
  code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
  constructor(message = "multiple matching keys found in the JSON Web Key Set", options) {
    super(message, options);
  }
}
class JWSSignatureVerificationFailed extends JOSEError {
  static code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";
  code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";
  constructor(message = "signature verification failed", options) {
    super(message, options);
  }
}

const invalid = "The input to be decoded is not correctly encoded.";
function decode(input) {
  try {
    return decodeBase64(typeof input == "string" ? input : decoder.decode(input), !0);
  } catch (cause) {
    throw new TypeError(invalid, { cause });
  }
}

function isObject$1(input) {
  if (typeof input != "object" || input === null || Object.prototype.toString.call(input) !== "[object Object]")
    return false;
  const prototype = Object.getPrototypeOf(input);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}
function isJwkSet(input) {
  return isObject$1(input) && Array.isArray(input.keys) && Array.from(input.keys).every(isObject$1);
}
function isDisjoint(...headers) {
  const parameters = /* @__PURE__ */ new Set();
  for (const header of headers)
    if (header)
      for (const parameter of Object.keys(header)) {
        if (parameters.has(parameter))
          return false;
        parameters.add(parameter);
      }
  return true;
}
function decodeBase64url(value, label, ErrorClass) {
  try {
    return decode(value);
  } catch (cause) {
    throw new ErrorClass(`Failed to base64url decode the ${label}`, { cause });
  }
}
function encodeAsciiMember(value, label, ErrorClass) {
  try {
    return encode(value);
  } catch (cause) {
    throw new ErrorClass(`The ${label} is not a valid base64url string`, { cause });
  }
}
function parseJoseHeader(encodedProtectedHeader, ErrorClass, message) {
  let parsed;
  try {
    parsed = JSON.parse(strictDecoder.decode(decode(encodedProtectedHeader)));
  } catch (cause) {
    throw new ErrorClass(message, { cause });
  }
  if (!isObject$1(parsed))
    throw new ErrorClass(message);
  return parsed;
}
const JWS_RECOGNIZED = { __proto__: null, b64: true };
function validateAlgorithms(option, algorithms) {
  if (algorithms !== void 0 && (!Array.isArray(algorithms) || algorithms.some((s) => typeof s != "string")))
    throw new TypeError(`"${option}" option must be an array of strings`);
  return algorithms === void 0 ? void 0 : new Set(algorithms);
}
function validateCrit(Err, recognizedDefault, recognizedOption, protectedHeader, joseHeader) {
  if (joseHeader.crit !== void 0 && protectedHeader?.crit === void 0)
    throw new Err('"crit" (Critical) Header Parameter MUST be integrity protected');
  if (!protectedHeader || protectedHeader.crit === void 0)
    return [];
  if (!Array.isArray(protectedHeader.crit) || protectedHeader.crit.length === 0 || protectedHeader.crit.some((input) => typeof input != "string" || input.length === 0))
    throw new Err('"crit" (Critical) Header Parameter MUST be an array of non-empty strings when present');
  const recognized = recognizedOption === void 0 ? recognizedDefault : { __proto__: null, ...recognizedOption, ...recognizedDefault };
  for (const parameter of protectedHeader.crit) {
    if (!(parameter in recognized))
      throw new JOSENotSupported(`Extension Header Parameter "${parameter}" is not recognized`);
    if (!Object.hasOwn(joseHeader, parameter) || joseHeader[parameter] === void 0)
      throw new Err(`Extension Header Parameter "${parameter}" is missing`);
    if (recognized[parameter] && (!Object.hasOwn(protectedHeader, parameter) || protectedHeader[parameter] === void 0))
      throw new Err(`Extension Header Parameter "${parameter}" MUST be integrity protected`);
  }
  return protectedHeader.crit;
}
function validateB64(protectedHeader, extensions) {
  if (extensions.includes("b64")) {
    const b64 = protectedHeader.b64;
    if (typeof b64 != "boolean")
      throw new JWSInvalid('The "b64" (base64url-encode payload) Header Parameter must be a boolean');
    return b64;
  }
  return true;
}

const tag = (key) => key[Symbol.toStringTag], jwkMatchesOp = (entry, key, usage) => {
  const { alg } = entry;
  if (key.use !== void 0) {
    const expected = "sig" ;
    if (key.use !== expected)
      throw new TypeError(`Invalid key for this operation, its "use" must be "${expected}" when present`);
  }
  if (key.alg !== void 0 && key.alg !== alg)
    throw new TypeError(`Invalid key for this operation, its "alg" must be "${alg}" when present`);
  if (Array.isArray(key.key_ops)) {
    const expectedKeyOp = usage;
    if (!key.key_ops.includes(expectedKeyOp))
      throw new TypeError(`Invalid key for this operation, its "key_ops" must include "${expectedKeyOp}" when present`);
  }
};
async function prepareKey(entry, key, usage) {
  const { alg, secret } = entry;
  if (secret && key instanceof Uint8Array)
    return key;
  let normalized, keyObject;
  if (isObject$1(key)) {
    if (normalized = normalizeJwk(key), typeof normalized.kty != "string")
      throw invalidKeyType(alg, key, secret);
    if (!(secret ? normalized.kty === "oct" && typeof normalized.k == "string" : normalized.kty !== "oct" && (normalized.d === void 0 && normalized.priv === void 0)))
      throw new TypeError(secret ? 'JSON Web Key for symmetric algorithms must have JWK "kty" (Key Type) equal to "oct" and the JWK "k" (Key Value) present' : `JSON Web Key for this operation must be a ${"public"} JWK`);
    if (jwkMatchesOp(entry, normalized, usage), normalized.kty === "oct")
      return decode(normalized.k);
    if (!Object.isFrozen(key)) {
      const { key_ops } = key;
      Array.isArray(key_ops) && Object.freeze(key_ops), Object.freeze(key);
    }
  } else {
    if (!isKeyLike(key))
      throw invalidKeyType(alg, key, secret);
    const expectedType = secret ? "secret" : "public";
    if (key.type !== expectedType && (secret || ["secret", "public", "private"].includes(key.type)))
      throw new TypeError(`${tag(key)} instances must be of type "${expectedType}" for the ${alg} algorithm`);
    if (isCryptoKey(key))
      return key;
    if (keyObject = key, keyObject.type === "secret")
      return keyObject.export();
  }
  cache ||= /* @__PURE__ */ new WeakMap();
  const cacheKey = key;
  let cached = cache.get(cacheKey);
  if (cached?.[alg])
    return cached[alg];
  if (cached || cache.set(cacheKey, cached = {}), keyObject && typeof keyObject.toCryptoKey == "function") {
    const isPublic = keyObject.type === "public", crv = nist[keyObject.asymmetricKeyDetails?.namedCurve], params = entry.resolve?.({ crv, asymmetricKeyType: keyObject.asymmetricKeyType }) ?? entry.subtle;
    return cached[alg] = keyObject.toCryptoKey(params, isPublic, entry.usages[isPublic ? 0 : 1]);
  }
  return normalized ??= keyObject.export({ format: "jwk" }), normalized.alg = alg, cached[alg] = await jwkToKey(entry, normalized);
}
let cache;
const nist = {
  __proto__: null,
  prime256v1: "P-256",
  secp384r1: "P-384",
  secp521r1: "P-521"
};
const isCryptoKey = (key) => {
  if (key?.[Symbol.toStringTag] === "CryptoKey")
    return true;
  try {
    return key instanceof CryptoKey;
  } catch {
    return false;
  }
}, isKeyObject = (key) => key?.[Symbol.toStringTag] === "KeyObject", isKeyLike = (key) => isCryptoKey(key) || isKeyObject(key);
function message(msg, actual, ...types) {
  if (types.length > 2) {
    const last = types.pop();
    msg += `one of type ${types.join(", ")}, or ${last}.`;
  } else types.length === 2 ? msg += `one of type ${types[0]} or ${types[1]}.` : msg += `of type ${types[0]}.`;
  return actual == null ? msg += ` Received ${actual}` : typeof actual == "function" && actual.name ? msg += ` Received function ${actual.name}` : typeof actual == "object" && actual != null && actual.constructor?.name && (msg += ` Received an instance of ${actual.constructor.name}`), msg;
}
function invalidKeyType(alg, actual, secret) {
  const types = ["CryptoKey", "KeyObject", "JSON Web Key"];
  return secret && types.push("Uint8Array"), new TypeError(message(`Key for the ${alg} algorithm must be `, actual, ...types));
}
const unusable = (name, prop = "algorithm.name") => new TypeError(`CryptoKey does not support this operation, its ${prop} must be ${name}`);
function checkUsage(key, usage) {
  if (!key.usages.includes(usage))
    throw new TypeError(`CryptoKey does not support this operation, its usages must include ${usage}.`);
}
function checkModulusLength(alg, key) {
  const { modulusLength } = key.algorithm;
  if (typeof modulusLength != "number" || modulusLength < 2048)
    throw new TypeError(`${alg} requires key modulusLength to be 2048 bits or larger`);
}
function checkCryptoKey(key, expected, usage) {
  const algorithm = key.algorithm;
  if (algorithm.name !== expected.name)
    throw unusable(expected.name);
  if (expected.hash && algorithm.hash?.name !== expected.hash)
    throw unusable(expected.hash, "algorithm.hash");
  if (expected.namedCurve && algorithm.namedCurve !== expected.namedCurve)
    throw unusable(expected.namedCurve, "algorithm.namedCurve");
  if (expected.length !== void 0 && algorithm.length !== expected.length)
    throw unusable(expected.length, "algorithm.length");
  checkUsage(key, usage);
}
function snapshotJwk(jwk) {
  return { __proto__: null, ...jwk };
}
function normalizeJwk(jwk) {
  const normalized = snapshotJwk(jwk);
  if (normalized.ext !== void 0 && typeof normalized.ext != "boolean")
    throw new TypeError('"ext" (Extractable) Parameter must be a boolean');
  if (normalized.key_ops !== void 0) {
    const value = normalized.key_ops, keyOps = Array.isArray(value) ? [...value] : void 0;
    if (!keyOps || keyOps.some((operation) => typeof operation != "string") || new Set(keyOps).size !== keyOps.length)
      throw new TypeError('"key_ops" (Key Operations) Parameter must be an array of unique strings');
    normalized.key_ops = keyOps;
  }
  return normalized;
}
async function jwkToKey(entry, jwk, extractable) {
  if (!entry.kty.includes(jwk.kty))
    throw new JOSENotSupported('Invalid or unsupported JWK "alg" (Algorithm) Parameter value');
  const algorithm = entry.resolve?.({ kty: jwk.kty, crv: jwk.crv }) ?? entry.subtle, isPrivate = !!(jwk.d || jwk.priv), keyData = { ...jwk, ext: extractable ?? jwk.ext };
  return keyData.kty !== "AKP" && delete keyData.alg, delete keyData.use, crypto.subtle.importKey("jwk", keyData, algorithm, keyData.ext ?? !isPrivate, jwk.key_ops ?? entry.usages[isPrivate ? 1 : 0]);
}
async function rawKey(key, expected, usage, extractable = false) {
  return key instanceof Uint8Array && (key = await crypto.subtle.importKey("raw", key, expected, extractable, [usage])), checkCryptoKey(key, expected, usage), key;
}

function table(entries) {
  const out = { __proto__: null };
  for (const alg in entries)
    out[alg] = { ...entries[alg], alg };
  return out;
}

const sig = [["verify"], ["sign"]];
function hmac(bits) {
  const subtle = { name: "HMAC", hash: `SHA-${bits}` };
  return { kty: ["oct"], secret: true, subtle, signing: subtle, usages: sig };
}
function rsa(bits, saltLength) {
  const subtle = { name: saltLength ? "RSA-PSS" : "RSASSA-PKCS1-v1_5", hash: `SHA-${bits}` };
  return {
    kty: ["RSA"],
    subtle,
    signing: saltLength ? { ...subtle, saltLength } : subtle,
    usages: sig,
    minRsaBits: 2048
  };
}
function ecdsa(crv, bits) {
  return {
    kty: ["EC"],
    crv,
    subtle: { name: "ECDSA", namedCurve: crv },
    signing: { name: "ECDSA", hash: `SHA-${bits}` },
    usages: sig
  };
}
function eddsa() {
  const subtle = { name: "Ed25519" };
  return {
    kty: ["OKP"],
    crv: "Ed25519",
    subtle,
    signing: subtle,
    usages: sig
  };
}
function mldsa(parameterSet) {
  const subtle = { name: `ML-DSA-${parameterSet}` };
  return {
    kty: ["AKP"],
    subtle,
    signing: subtle,
    usages: sig
  };
}
const JWS = table({
  HS256: hmac(256),
  HS384: hmac(384),
  HS512: hmac(512),
  RS256: rsa(256),
  RS384: rsa(384),
  RS512: rsa(512),
  PS256: rsa(256, 32),
  PS384: rsa(384, 48),
  PS512: rsa(512, 64),
  ES256: ecdsa("P-256", 256),
  ES384: ecdsa("P-384", 384),
  ES512: ecdsa("P-521", 512),
  EdDSA: eddsa(),
  Ed25519: eddsa(),
  "ML-DSA-44": mldsa(44),
  "ML-DSA-65": mldsa(65),
  "ML-DSA-87": mldsa(87)
});
function jwsAlgorithm(alg) {
  const entry = typeof alg == "string" ? JWS[alg] : void 0;
  if (!entry)
    throw new JOSENotSupported(`alg ${alg} is not supported either by JOSE or your javascript runtime`);
  return entry;
}

function prepareVerify(options) {
  return [options && validateAlgorithms("algorithms", options.algorithms), options?.crit];
}
function parseProtectedHeader(encodedProtectedHeader) {
  return encodedProtectedHeader === void 0 ? {} : parseJoseHeader(encodedProtectedHeader, JWSInvalid, "JWS Protected Header is invalid");
}
function encodeCompactUnencodedPayload(payload) {
  try {
    return encode(payload);
  } catch (cause) {
    throw new JWSInvalid("JWS Compact Serialization payload must use only ASCII characters", {
      cause
    });
  }
}
async function verifySignature(jws, shared, key, encodeUnencodedPayload, parsedProtected) {
  const { protected: encodedProtectedHeader, header, payload: inputPayload } = jws, protectedHeader = parseProtectedHeader(encodedProtectedHeader);
  if (!isDisjoint(protectedHeader, header))
    throw new JWSInvalid("JWS Protected and JWS Unprotected Header Parameter names must be disjoint");
  const joseHeader = { ...protectedHeader, ...header }, b64 = validateB64(protectedHeader, validateCrit(JWSInvalid, JWS_RECOGNIZED, shared[1], protectedHeader, joseHeader)), { alg } = joseHeader;
  if (typeof alg != "string" || !alg)
    throw new JWSInvalid('JWS "alg" (Algorithm) Header Parameter missing or invalid');
  if (shared[0] && !shared[0].has(alg))
    throw new JOSEAlgNotAllowed('"alg" (Algorithm) Header Parameter value not allowed');
  if (b64) {
    if (typeof inputPayload != "string")
      throw new JWSInvalid("JWS Payload must be a string");
  } else if (typeof inputPayload != "string" && !(inputPayload instanceof Uint8Array))
    throw new JWSInvalid("JWS Payload must be a string or an Uint8Array instance");
  const signingPayload = b64 || typeof inputPayload != "string" ? inputPayload : encodeUnencodedPayload(inputPayload);
  let resolvedKey = false;
  typeof key == "function" && (key = await key(protectedHeader, jws), resolvedKey = true);
  const entry = jwsAlgorithm(alg), signingInput = concat(encodedProtectedHeader !== void 0 ? encode(encodedProtectedHeader) : new Uint8Array(), encode("."), typeof signingPayload == "string" ? shared[2] ??= encodeAsciiMember(signingPayload, "payload", JWSInvalid) : signingPayload), signature = decodeBase64url(jws.signature, "signature", JWSInvalid), verificationKey = await prepareKey(entry, key, "verify"), cryptoKey = await rawKey(verificationKey, entry.subtle, "verify");
  entry.minRsaBits && checkModulusLength(entry.alg, cryptoKey);
  let verified = false;
  try {
    verified = await crypto.subtle.verify(entry.signing, cryptoKey, signature, signingInput);
  } catch (cause) {
    throw new JWSSignatureVerificationFailed(void 0, { cause });
  }
  if (!verified)
    throw new JWSSignatureVerificationFailed();
  const result = { payload: typeof signingPayload == "string" ? decodeBase64url(signingPayload, "payload", JWSInvalid) : signingPayload };
  return encodedProtectedHeader !== void 0 && (result.protectedHeader = protectedHeader), header !== void 0 && (result.unprotectedHeader = header), resolvedKey ? [{ ...result, key: verificationKey }, b64] : [result, b64];
}
async function verifyCompact(jws, shared, key) {
  if (jws instanceof Uint8Array && (jws = decoder.decode(jws)), typeof jws != "string")
    throw new JWSInvalid("Compact JWS must be a string or Uint8Array");
  const { 0: protectedHeader, 1: payload, 2: signature, length } = jws.split(".");
  if (length !== 3)
    throw new JWSInvalid("Invalid Compact JWS");
  return verifySignature({ payload, protected: protectedHeader, signature }, shared, key, encodeCompactUnencodedPayload);
}

const epoch = (date) => Math.floor(date.getTime() / 1e3), multipliers = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
  w: 604800,
  y: 31557600
}, REGEX = /^(\+|\-)? ?(\d+|\d+\.\d+) ?(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)(?: (ago|from now))?$/i, checkFailed = "check_failed";
function invalidDuration() {
  throw new TypeError("Invalid time period format");
}
function secs(str) {
  typeof str != "string" && invalidDuration();
  const matched = REGEX.exec(str);
  (!matched || matched[4] && matched[1]) && invalidDuration();
  const value = parseFloat(matched[2]), durationSeconds = Math.round(value * multipliers[matched[3][0].toLowerCase()]);
  return Number.isFinite(durationSeconds) || invalidDuration(), matched[1] === "-" || matched[4] === "ago" ? -durationSeconds : durationSeconds;
}
function validateInput(label, input) {
  if (!Number.isFinite(input))
    throw new TypeError(`Invalid ${label} input`);
  return input;
}
const normalizeTyp = (value) => {
  const normalized = value.toLowerCase();
  return value.includes("/") ? normalized : `application/${normalized}`;
}, checkAudiencePresence = (audPayload, audOption) => typeof audPayload == "string" ? audOption.includes(audPayload) : Array.isArray(audPayload) ? audOption.some((aud) => audPayload.includes(aud)) : false;
function validateNumericDate(claimsSet, claim, required = false) {
  const value = claimsSet[claim];
  if (!(value === void 0 && !required)) {
    if (typeof value != "number")
      throw new JWTClaimValidationFailed(`"${claim}" claim must be a number`, claimsSet, claim, "invalid");
    return value;
  }
}
function unexpectedClaim(claimsSet, claim) {
  throw new JWTClaimValidationFailed(`unexpected "${claim}" claim value`, claimsSet, claim, checkFailed);
}
function validateClaimsSet(protectedHeader, claimsSetBytes, options = {}) {
  let claimsSet;
  try {
    claimsSet = JSON.parse(strictDecoder.decode(claimsSetBytes));
  } catch (cause) {
    throw new JWTInvalid("JWT Claims Set must be a top-level JSON object", { cause });
  }
  if (!isObject$1(claimsSet))
    throw new JWTInvalid("JWT Claims Set must be a top-level JSON object");
  const { typ } = options;
  if (typ !== void 0 && (typeof protectedHeader.typ != "string" || normalizeTyp(protectedHeader.typ) !== normalizeTyp(typ)))
    throw new JWTClaimValidationFailed('unexpected "typ" JWT header value', claimsSet, "typ", checkFailed);
  const { requiredClaims = [], issuer, subject, audience, maxTokenAge } = options, presenceCheck = [...requiredClaims];
  maxTokenAge !== void 0 && presenceCheck.push("iat"), audience !== void 0 && presenceCheck.push("aud"), subject !== void 0 && presenceCheck.push("sub"), issuer !== void 0 && presenceCheck.push("iss");
  for (const claim of new Set(presenceCheck.reverse()))
    if (!Object.hasOwn(claimsSet, claim))
      throw new JWTClaimValidationFailed(`missing required "${claim}" claim`, claimsSet, claim, "missing");
  issuer !== void 0 && !(Array.isArray(issuer) ? issuer : [issuer]).includes(claimsSet.iss) && unexpectedClaim(claimsSet, "iss"), subject !== void 0 && claimsSet.sub !== subject && unexpectedClaim(claimsSet, "sub"), audience !== void 0 && !checkAudiencePresence(claimsSet.aud, typeof audience == "string" ? [audience] : audience) && unexpectedClaim(claimsSet, "aud");
  const { clockTolerance } = options;
  let tolerance = 0;
  if (typeof clockTolerance == "string")
    tolerance = secs(clockTolerance);
  else if (clockTolerance !== void 0) {
    if (typeof clockTolerance != "number")
      throw new TypeError("Invalid clockTolerance option type");
    tolerance = clockTolerance;
  }
  validateInput("clockTolerance option", tolerance);
  const { currentDate } = options, now = validateInput("currentDate option", epoch(currentDate === void 0 ? /* @__PURE__ */ new Date() : currentDate)), iat = validateNumericDate(claimsSet, "iat", maxTokenAge !== void 0), nbf = validateNumericDate(claimsSet, "nbf");
  if (nbf !== void 0 && nbf > now + tolerance)
    throw new JWTClaimValidationFailed('"nbf" claim timestamp check failed', claimsSet, "nbf", checkFailed);
  const exp = validateNumericDate(claimsSet, "exp");
  if (exp !== void 0 && exp <= now - tolerance)
    throw new JWTExpired('"exp" claim timestamp check failed', claimsSet, "exp", checkFailed);
  if (maxTokenAge !== void 0) {
    const age = now - iat, max = validateInput("maxTokenAge option", typeof maxTokenAge == "number" ? maxTokenAge : secs(maxTokenAge));
    if (age - tolerance > max)
      throw new JWTExpired('"iat" claim timestamp check failed (too far in the past)', claimsSet, "iat", checkFailed);
    if (age < -tolerance)
      throw new JWTClaimValidationFailed('"iat" claim timestamp check failed (it should be in the past)', claimsSet, "iat", checkFailed);
  }
  return claimsSet;
}

async function jwtVerify(jwt, key, options) {
  const [verified, b64] = await verifyCompact(jwt, prepareVerify(options), key);
  if (!b64)
    throw new JWTInvalid("JWTs MUST NOT use unencoded payload");
  const payload = validateClaimsSet(verified.protectedHeader, verified.payload, options);
  return { ...verified, payload };
}

function isUsableJWK(jwk, entry, alg, kid) {
  const { kty, key_ops: keyOps, ext, kid: jwkKid, alg: jwkAlg, use, crv } = jwk;
  return (ext === void 0 || typeof ext == "boolean") && (keyOps === void 0 || Array.isArray(keyOps) && keyOps.every((operation, index) => typeof operation == "string" && keyOps.indexOf(operation) === index) && keyOps.includes("verify")) && entry.kty.includes(kty) && (kid === void 0 || typeof kid == "string" && kid === jwkKid) && (jwkAlg === void 0 ? kty !== "AKP" : alg === jwkAlg) && (use === void 0 || use === "sig") && (!entry.crv || crv === entry.crv);
}
async function importWithAlgCache(cache, jwk, entry) {
  const cached = cache.get(jwk) || cache.set(jwk, {}).get(jwk), { alg } = entry;
  if (cached[alg] === void 0) {
    const pending = jwkToKey(entry, jwk, true).then((key) => {
      if (key.type !== "public")
        throw new JWKSInvalid("JSON Web Key Set members must be public keys");
      return cached[alg] = key, key;
    }).catch((error) => {
      throw cached[alg] === pending && delete cached[alg], error;
    });
    cached[alg] = pending;
  }
  return cached[alg];
}
function createLocalJWKSet(jwks) {
  let snapshot;
  try {
    snapshot = structuredClone(jwks);
  } catch (cause) {
    throw new JWKSInvalid("JSON Web Key Set malformed", { cause });
  }
  if (!isJwkSet(snapshot))
    throw new JWKSInvalid("JSON Web Key Set malformed");
  const metadata = snapshot.keys.map((jwk) => {
    const normalized = snapshotJwk(jwk);
    return Array.isArray(normalized.key_ops) && (normalized.key_ops = [...normalized.key_ops]), normalized;
  }), cached = /* @__PURE__ */ new WeakMap();
  return Object.defineProperty(async (protectedHeader, token) => {
    const { alg, kid } = { ...protectedHeader, ...token?.header }, entry = typeof alg == "string" ? JWS[alg] : void 0;
    if (!entry || entry.secret)
      throw new JOSENotSupported('Unsupported "alg" value for a JSON Web Key Set');
    const candidates = snapshot.keys.filter((_, index) => isUsableJWK(metadata[index], entry, alg, kid)), { 0: jwk, length } = candidates;
    if (!length)
      throw new JWKSNoMatchingKey();
    if (length !== 1) {
      const error = new JWKSMultipleMatchingKeys();
      throw error[Symbol.asyncIterator] = async function* () {
        for (const jwk2 of candidates)
          try {
            yield await importWithAlgCache(cached, jwk2, entry);
          } catch {
          }
      }, error;
    }
    return importWithAlgCache(cached, jwk, entry);
  }, "jwks", {
    value: () => structuredClone(snapshot)
  });
}

const jwksCache = new WeakMap();

function keySetFor(jwks) {
	if (!jwks || !Array.isArray(jwks.keys)) {
		throw metroError('metro.oidc: Error: jwks must be an object with a keys array')
	}
	if (!jwksCache.has(jwks)) {
		jwksCache.set(jwks, createLocalJWKSet(jwks));
	}
	return jwksCache.get(jwks)
}

function supportedAlgorithms(openidConfiguration = {}) {
	const algorithms = openidConfiguration.id_token_signing_alg_values_supported;
	if (Array.isArray(algorithms) && algorithms.length) {
		return algorithms.filter(algorithm => algorithm !== 'none')
	}
	return ['RS256']
}

/**
 * Validate an OpenID Connect ID Token.
 *
 * This intentionally keeps jose behind a tiny Metro/OIDC helper so the public
 * OIDC middleware API can stay small while still delegating JWT/JWS/JWKS
 * validation to a mature library.
 */
async function validateIdToken(idToken, options = {}) {
	if (!idToken) {
		throw metroError('metro.oidc: Error: token response did not include an id_token')
	}
	if (!options.jwks) {
		throw metroError('metro.oidc: Error: cannot validate id_token without jwks')
	}
	if (!options.issuer) {
		throw metroError('metro.oidc: Error: cannot validate id_token without issuer')
	}
	if (!options.client_id) {
		throw metroError('metro.oidc: Error: cannot validate id_token without client_id')
	}

	const { payload, protectedHeader } = await jwtVerify(
		idToken,
		keySetFor(options.jwks),
		{
			issuer: options.issuer,
			audience: options.client_id,
			algorithms: options.algorithms || supportedAlgorithms(options.openid_configuration),
			clockTolerance: options.clockTolerance ?? 60,
			requiredClaims: ['iss', 'sub', 'aud', 'exp', 'iat']
		}
	);

	if (options.nonce !== undefined && payload.nonce !== options.nonce) {
		throw metroError('metro.oidc: Error: id_token nonce mismatch')
	}

	return {
		header: protectedHeader,
		claims: payload
	}
}

const pendingClientSetups = new Map();

/**
 * A browser app cannot keep a client secret, so it registers as a public
 * client (Solid-OIDC section 11.3: secrets should not be stored in browser
 * storage). The refresh_token grant is requested so issuers hand out refresh
 * tokens. Metadata supplied by the app takes precedence.
 */
const BROWSER_CLIENT_METADATA = {
	token_endpoint_auth_method: 'none',
	grant_types: ['authorization_code', 'refresh_token'],
	response_types: ['code']
};

function sharedClientSetup(key, setup) {
	if (!pendingClientSetups.has(key)) {
		const pending = setup().finally(() => {
			pendingClientSetups.delete(key);
		});
		pendingClientSetups.set(key, pending);
	}
	return pendingClientSetups.get(key)
}

function oidcmw(options={}) {

	const defaultOptions = {
		client: client(),
		force_authorization: false,
		use_dpop: true,
		authorize_callback: async url => {
			if (window.location.href != url.href) {
				window.location.replace(url.href);
			}
			return false
		}
	};

	options = Object.assign({}, defaultOptions, options);
	const requestedClientInfo = options.client_info;

	assert$1(options, {
		client: Required$1(instanceOf$1(client().constructor)), // required because it is set in defaultOptions
		client_info: Required$1(),
		issuer: Required$1(validURL$1),
		oauth2: Optional$1({}),
		openid_configuration: Optional$1()
	});

	// Discovery and client registration belong to the issuer. Tokens belong to
	// the user they were issued for, so a login as one user can never reuse
	// another user's tokens at the same issuer.
	const account = accountFor(options);
	const expectedClaims = expectedClaimsFor(options);
	const site = siteFor(options.issuer, account);
	const clientSetupKey = options.issuer + ' '
		+ JSON.stringify(requestedClientInfo?.redirect_uris ?? null);
	let userStore = options.store;
	if (!options.store) {
		options.store = oidcStore(options.issuer);
		userStore = oidcStore(site);
	}
	if (!options.openid_configuration && options.store.has('openid_configuration')) {
		options.openid_configuration = options.store.get('openid_configuration');
	}
	if (!options.client_info?.client_id && options.store.has('client_info')) {
		const storedClientInfo = options.store.get('client_info');
		if (clientInfoMatchesRequest(storedClientInfo, requestedClientInfo)) {
			options.client_info = storedClientInfo;
		}
	}

	/**
	 * Discovers the issuer and registers this client once. Concurrent requests
	 * wait for the same registration, so tokens are never issued to one
	 * registered client while another client_id is stored.
	 */
	async function prepareClient()
	{
		if (options.openid_configuration && options.client_info?.client_id) {
			return
		}
		const prepared = await sharedClientSetup(clientSetupKey, discoverAndRegister);
		options.openid_configuration = prepared.openid_configuration;
		options.client_info = prepared.client_info;
		options.store.set('openid_configuration', options.openid_configuration);
		options.store.set('client_info', options.client_info);
	}

	async function discoverAndRegister()
	{
		let openid_configuration = options.openid_configuration;
		if (!openid_configuration) {
			openid_configuration = await oidcDiscovery({
				issuer: options.issuer,
				client: options.client.with(options.issuer)
			});
		}
		let client_info = options.client_info;
		if (!client_info?.client_id) {
			if (!openid_configuration.registration_endpoint) {
				throw metroError('metro.oidcmw: Error: issuer '+options.issuer+' does not support dynamic client registration, but you haven\'t specified a client_id')
			}
			client_info = await register({
				registration_endpoint: openid_configuration.registration_endpoint,
				client: options.client,
				client_info: Object.assign({}, BROWSER_CLIENT_METADATA, client_info)
			});
			if (client_info.token_endpoint_auth_method == 'none') {
				// a public client has no use for a secret, so it is not stored
				delete client_info.client_secret;
			}
		}
		return { openid_configuration, client_info }
	}

	/**
	 * The id_token must carry the nonce of the authorization request that
	 * produced it. Storing the nonce when that request starts means a request
	 * waiting for someone else's login, or the first request after a redirect
	 * back from the issuer, cannot replace it.
	 */
	function rememberNonce(authorizeCallback)
	{
		if (typeof authorizeCallback != 'function') {
			return authorizeCallback
		}
		return async url => {
			userStore.set('pending_nonce', url.searchParams.get('nonce'));
			return authorizeCallback(url)
		}
	}

	return async (req, next) => {
		let res;
		if (!options.force_authorization) {
			// Middleware that turns responses into errors or data, such as
			// thrower and getdata, belongs outside oidcmw, so the status of the
			// actual response is visible here.
			res = await next(req);
			if (res.ok || (res.status!=401 && res.status!=403)) {
				return res
			}
		}
		await prepareClient();

		// now initialize an oauth2 client stack, using options.client as default
		// with forceAuthentication: true
		const scope = options.scope || defaultScope(options);
		const nonce = options.nonce || generateCodeVerifier(32);

		const oauth2Options = Object.assign(
			{
				site,
				client: options.client,
				force_authorization: true,
				authorize_callback: rememberNonce(options.authorize_callback),
				oauth2_configuration: {
					client_id: options.client_info?.client_id,
					client_secret: options.client_info?.client_secret,
					token_endpoint_auth_method: options.client_info?.token_endpoint_auth_method,
					grant_type: 'authorization_code',
					response_type: 'code',
					response_mode: 'query',
					authorization_endpoint: options.openid_configuration.authorization_endpoint,
					token_endpoint: options.openid_configuration.token_endpoint,
					scope, //FIXME: should only use scopes supported by server
					redirect_uri: options.client_info.redirect_uris[0],
					login_hint: options.login_hint ?? options.webid,
					issuer: options.openid_configuration.issuer,
					authorization_response_iss_parameter_supported:
						options.openid_configuration.authorization_response_iss_parameter_supported,
					token_type: options.use_dpop ? 'DPoP' : undefined,
					nonce
				}
			}
			//...
		);
		
		const storeIdToken = async (req, next) => {
			const tokenEndpoint = url(options.openid_configuration.token_endpoint, { hash: '' }).href;
			const requestUrl = url(req.url, { hash: '' }).href;
			if (requestUrl !== tokenEndpoint) {
				return next(req)
			}
			// Fetch consumes the outgoing body; inspect the grant before dispatch.
			const isRefresh = await grantTypeOf(req) == 'refresh_token';
			const res = await next(req);
			const contentType = res.headers.get('content-type');
			if (!res.ok || !contentType?.startsWith('application/json')) {
				// oauth2mw reports the token endpoint's own error
				return res
			}

			let data = res.data;
			if (!data || typeof data !== 'object' || data instanceof ReadableStream) {
				const res2 = res.clone(); // otherwise res.body can't be read again
				data = await res2.json();
			}

			const id_token = data?.id_token;
			if (isRefresh && !id_token) {
				// a refresh response may omit the id_token; the stored one stays
				return res
			}
			const jwks = await getJwks();
			const validation = await validateIdToken(id_token, {
				issuer: options.openid_configuration.issuer,
				client_id: options.client_info.client_id,
				jwks,
				openid_configuration: options.openid_configuration,
				nonce: isRefresh ? undefined : userStore.get('pending_nonce')
			});
			if (isRefresh) {
				assertSameUserAsLogin(validation.claims, userStore.get('id_token_claims'));
			}
			assertExpectedUser(validation.claims, expectedClaims);
			userStore.set('id_token', id_token);
			userStore.set('id_token_claims', validation.claims);
			return res
		};

		const getJwks = async () => {
			if (!options.jwks) {
				const jwksClient = options.client.with(throwermw()).with(jsonmw());
				const response = await jwksClient.get(options.openid_configuration.jwks_uri);
				options.jwks = response.data;
			}
			return options.jwks
		};

		let oauth2client = options.client.with(options.issuer).with(storeIdToken);

		if (options.use_dpop) {
			const dpopOptions = {
				site: options.issuer,
				token_endpoint: options.openid_configuration.token_endpoint,
				dpop_signing_alg_values_supported: options.openid_configuration.dpop_signing_alg_values_supported
			};
			oauth2client = oauth2client.with(dpopmw(dpopOptions)); // add DPoP headers in requests with Authorization headers
		}
		oauth2Options.client = oauth2client; // make sure token requests use the OIDC token-observing stack

		oauth2client = oauth2client.with(oauth2mw(oauth2Options));

		res = await oauth2client.fetch(req);

		return res
	}

}

function clientInfoMatchesRequest(storedClientInfo, requestedClientInfo) {
	if (!storedClientInfo?.client_id) {
		return false
	}
	if (!Array.isArray(requestedClientInfo?.redirect_uris)) {
		return true
	}
	const storedRedirectUris = new Set(storedClientInfo.redirect_uris || []);
	return requestedClientInfo.redirect_uris.every(uri => storedRedirectUris.has(uri))
}

/**
 * A WebID identifies the user when available (Solid-OIDC puts it in the
 * webid claim); otherwise login_hint and expected_claims do.
 */
function accountFor(options) {
	return options.webid ?? options.login_hint
}

function expectedClaimsFor(options) {
	if (options.webid) {
		return Object.assign({ webid: options.webid }, options.expected_claims)
	}
	return options.expected_claims || {}
}

/**
 * Solid-OIDC issuers only include the webid claim when the webid scope is
 * requested (Solid-OIDC section 7). It is requested when a WebID is given or
 * the issuer lists it in scopes_supported, which marks a Solid-OIDC issuer.
 */
function defaultScope(options) {
	const supported = options.openid_configuration?.scopes_supported;
	const solidIssuer = Array.isArray(supported) && supported.includes('webid');
	if (options.webid || solidIssuer) {
		return 'openid webid'
	}
	return 'openid'
}

function siteFor(issuer, account) {
	if (!account) {
		return issuer
	}
	return issuer + '|' + account
}

/**
 * Refuses tokens issued for another user than the one requested, e.g. when
 * the issuer still has a login session for a different account.
 */
function assertExpectedUser(claims, expectedClaims) {
	for (const [name, expected] of Object.entries(expectedClaims)) {
		const actual = claimValue(claims, name);
		if (actual !== expected) {
			throw metroError('metro.oidcmw: id_token is for a different user: '
				+ 'expected ' + name + ' ' + expected + ', got ' + actual)
		}
	}
}

async function grantTypeOf(req) {
	const body = await req.clone().text();
	return new URLSearchParams(body).get('grant_type')
}

/**
 * An id_token from a refresh has no nonce of its own. It must describe the
 * same login: same issuer (checked by validateIdToken) and same subject.
 */
function assertSameUserAsLogin(claims, loginClaims) {
	if (loginClaims && claims.sub !== loginClaims.sub) {
		throw metroError('metro.oidcmw: refreshed id_token is for a different user: '
			+ 'expected sub ' + loginClaims.sub + ', got ' + claims.sub)
	}
}

/**
 * Solid-OIDC issuers put the WebID in the webid claim; older issuers only
 * use sub for it.
 */
function claimValue(claims, name) {
	if (name == 'webid' && claims.webid === undefined) {
		return claims.sub
	}
	return claims[name]
}

function isRedirected() {
	return isRedirected$1()
}

function idToken(options) {
	if (!options.store) {
		if (!options.issuer) {
			throw metroError('Must supply options.issuer or options.store to get the id_token')
		}
		options.store = oidcStore(siteFor(options.issuer, accountFor(options)));
	}
	return options.store.get('id_token')
}

function idTokenClaims(options) {
	if (!options.store) {
		if (!options.issuer) {
			throw metroError('Must supply options.issuer or options.store to get the id_token claims')
		}
		options.store = oidcStore(siteFor(options.issuer, accountFor(options)));
	}
	return options.store.get('id_token_claims')
}

const oidc = {
	oidcmw,
	discover: oidcDiscovery,
	register,
	isRedirected,
	idToken,
	idTokenClaims
};

const DEFAULT_OPTIONS = {
	name: 'Metro trace',
	view: 'tree',
	persist: true,
	autoPrint: true,
	includeRawTrace: false,
	maxAge: 10 * 60 * 1000,
	maxTraces: 20,
	slowStepMs: 1000,
	store: null,
	expectedStatus: status => status < 400,
	console: typeof console != 'undefined' ? console : null
};

const SEVERITY_WEIGHT = {
	ok: 0,
	info: 1,
	warning: 2,
	error: 3,
	blocked: 4
};

const SEVERITY_SYMBOL = {
	ok: '✓',
	info: 'ℹ',
	warning: '⚠',
	error: '✖',
	blocked: '⛔',
	skipped: '⏭',
	pending: '…'
};

/**
 * Create a Metro tracer that stores spans/events and can render them as a
 * console graph. This module is intentionally separate from the Metro core;
 * install it with metro.trace.add('graph', metro.trace.graph()).
 */
function graph$1(options={})
{
	return new GraphTracer(options)
}

/**
 * Alias for graph(), matching the intended use: a local, browser-console trace.
 */
function localConsole(options={})
{
	return graph$1(options)
}

class GraphTracer
{
	constructor(options={})
	{
		this.options = Object.assign({}, DEFAULT_OPTIONS, options);
		if (!this.options.store) {
			this.options.store = this.options.persist ? localStorageStore(this.options) : memoryStore();
		}
		this.store = this.options.store;
		this.defaultState = traceState();
		this.runs = new Map();
		this.lastTraceId = null;
		this.store.cleanup?.(this.options);
	}

	request(req, middleware, context=null)
	{
		const state = this.state(context);
		if (!state.activeTraceId) {
			this.startTrace(requestName(req), {}, context);
		}
		this.startSpan(middlewareName(middleware), {
			kind: middlewareKind(middleware),
			method: req?.method,
			url: safeURL(req?.url)
		}, context);
	}

	response(res, middleware, context=null)
	{
		const state = this.state(context);
		const span = state.stack.pop();
		if (!span) {
			return
		}
		span.end = now();
		span.duration = span.end - span.start;
		span.response = responseSummary(res);
		span.status = 'ok';
		span.severity = 'ok';

		this.addResponseDiagnostics(span, res, context);
		this.store.saveSpan(span);
		this.finishTraceIfComplete(null, context);
	}

	error(error, req, middleware, context=null)
	{
		const state = this.state(context);
		const span = state.stack.pop();
		if (!span) {
			return
		}
		span.end = now();
		span.duration = span.end - span.start;
		span.status = 'error';
		span.severity = 'error';
		span.error = errorSummary(error);
		this.store.saveSpan(span);
		const message = error?.message || 'Middleware failed';
		const trace = this.store.read(span.traceId);
		const alreadyReported = trace?.diagnostics?.some(diagnostic => diagnostic.data?.errorMessage == message);
		if (span.kind == 'fetch' || !alreadyReported) {
			this.diagnostic({
				traceId: span.traceId,
				spanId: span.spanId,
				severity: 'error',
				code: span.kind == 'fetch' ? 'network-error' : 'middleware-error',
				message,
				data: {
					middleware: middlewareName(middleware),
					method: req?.method,
					url: safeURL(req?.url),
					name: error?.name,
					errorMessage: message
				}
			}, context);
		}
		this.finishTraceIfComplete('error', context);
	}

	/**
	 * Add a custom event to the current trace. Use from/to metadata to make it
	 * appear in sequence diagrams.
	 */
	event(name, data={}, context=null)
	{
		const state = this.state(context);
		const traceId = data.traceId || state.activeTraceId || state.lastTraceId || this.lastTraceId || this.startTrace(this.options.name, {}, context);
		const parent = data.parentSpanId || state.stack[state.stack.length - 1]?.spanId || state.activeParentSpanId || null;
		const event = {
			id: id('event'),
			traceId,
			spanId: parent,
			time: now(),
			name,
			severity: data.severity || 'info',
			data: sanitizeData(data)
		};
		this.store.saveEvent(event);
		return event
	}

	/**
	 * Record a manual span. This is useful for middleware internals that are not
	 * represented by a Metro fetch call, for example token validation or PKCE.
	 */
	async span(name, fn, data={}, context=null)
	{
		this.startSpan(name, data, context);
		try {
			const result = await fn();
			this.response(data.response || {status: 200}, {name}, context);
			return result
		} catch(error) {
			this.error(error, null, {name}, context);
			throw error
		}
	}

	startTrace(name, data={}, context=null)
	{
		const state = this.state(context);
		const trace = {
			id: data.traceId || id('trace'),
			name,
			start: now(),
			status: 'running',
			severity: 'ok',
			data: sanitizeData(data)
		};
		state.activeTraceId = trace.id;
		state.lastTraceId = trace.id;
		this.lastTraceId = trace.id;
		this.store.saveTrace(trace);
		return trace.id
	}

	startSpan(name, data={}, context=null)
	{
		const state = this.state(context);
		const traceId = data.traceId || state.activeTraceId || this.startTrace(this.options.name, {}, context);
		const parentSpanId = data.parentSpanId || state.stack[state.stack.length - 1]?.spanId || state.activeParentSpanId || null;
		const span = {
			traceId,
			spanId: id('span'),
			parentSpanId,
			name,
			kind: data.kind || 'manual',
			start: now(),
			status: 'running',
			severity: 'ok',
			data: sanitizeData(data)
		};
		state.stack.push(span);
		this.store.saveSpan(span);
		return span
	}

	diagnostic(diagnostic, context=null)
	{
		const state = this.state(context);
		const currentSpan = state.stack[state.stack.length - 1];
		const traceId = diagnostic.traceId || currentSpan?.traceId || state.activeTraceId || state.lastTraceId || this.lastTraceId;
		if (!traceId) {
			return null
		}
		const result = Object.assign({
			id: id('diagnostic'),
			traceId,
			spanId: diagnostic.spanId || currentSpan?.spanId || null,
			time: now(),
			severity: 'warning'
		}, diagnostic);
		result.data = sanitizeData(result.data || {});
		this.store.saveDiagnostic(result);
		return result
	}

	current(context=null)
	{
		const state = this.state(context);
		return {
			traceId: state.activeTraceId,
			spanId: state.stack[state.stack.length - 1]?.spanId || state.activeParentSpanId || null
		}
	}

	/**
	 * Remember a trace id under a stable key, for example an OAuth state value.
	 * The key is local to this trace store.
	 */
	link(key, traceId=undefined, context=null)
	{
		const state = this.state(context);
		traceId = traceId || state.activeTraceId || state.lastTraceId || this.lastTraceId;
		if (key && traceId) {
			this.store.link(key, traceId);
		}
		return traceId
	}

	/**
	 * Resume adding manual events/spans to a trace after a redirect or popup.
	 */
	resume(traceId, parentSpanId=null, context=null)
	{
		if (!traceId) {
			return null
		}
		const state = this.state(context);
		state.activeTraceId = traceId;
		state.activeParentSpanId = parentSpanId;
		state.lastTraceId = traceId;
		this.lastTraceId = traceId;
		return this.current(context)
	}

	resumeLink(key, parentSpanId=null, context=null)
	{
		return this.resume(this.store.lookup(key), parentSpanId, context)
	}

	pause(context=null)
	{
		if (context?.__metroTraceContext) {
			this.runs.delete(context.id);
			return
		}
		this.defaultState = traceState();
	}

	get(traceId=this.lastTraceId)
	{
		return this.store.read(traceId)
	}

	print(traceId=this.lastTraceId, options={})
	{
		const trace = typeof traceId == 'object' ? traceId : this.get(traceId);
		if (!trace) {
			return null
		}
		return printTrace(trace, Object.assign({}, this.options, options))
	}

	printLast(options={})
	{
		return this.print(this.lastTraceId || this.store.lastTraceId?.(), options)
	}

	render(traceId=this.lastTraceId, options={})
	{
		const trace = typeof traceId == 'object' ? traceId : this.get(traceId);
		if (!trace) {
			return ''
		}
		return renderTrace(trace, Object.assign({}, this.options, options))
	}

	clear()
	{
		this.store.clear();
		this.defaultState = traceState();
		this.runs.clear();
		this.lastTraceId = null;
	}

	addResponseDiagnostics(span, res, context=null)
	{
		if (span.duration >= this.options.slowStepMs) {
			span.severity = maxSeverity(span.severity, 'warning');
			this.diagnostic({
				traceId: span.traceId,
				spanId: span.spanId,
				severity: 'warning',
				code: 'slow-step',
				message: `${span.name} took ${formatDuration(span.duration)}`,
				data: { threshold: this.options.slowStepMs, actual: span.duration }
			}, context);
		}
		if (!res || typeof res.status == 'undefined' || span.kind != 'fetch') {
			return
		}
		if (this.statusExpected(res.status, span) === false) {
			const severity = res.status >= 500 ? 'error' : 'warning';
			span.status = severity == 'error' ? 'error' : 'warning';
			span.severity = maxSeverity(span.severity, severity);
			this.diagnostic({
				traceId: span.traceId,
				spanId: span.spanId,
				severity,
				code: 'unexpected-status',
				message: `${span.name} returned unexpected HTTP ${res.status}`,
				data: { status: res.status, url: span.data?.url }
			}, context);
		}
	}

	statusExpected(status, span)
	{
		const expected = this.options.expectedStatus;
		if (typeof expected == 'function') {
			return expected(status, span)
		}
		if (Array.isArray(expected)) {
			return expected.includes(status)
		}
		return status < 400
	}

	finishTraceIfComplete(status=null, context=null)
	{
		const state = this.state(context);
		if (state.stack.length || !state.activeTraceId) {
			return
		}
		if (context?.parent) {
			this.runs.delete(context.id);
			return
		}
		const trace = this.store.read(state.activeTraceId);
		if (!trace) {
			this.pause(context);
			return
		}
		trace.end = now();
		trace.duration = trace.end - trace.start;
		trace.status = status || traceStatus(trace);
		trace.severity = traceSeverity(trace);
		this.store.saveTrace(trace);
		state.lastTraceId = trace.id;
		this.lastTraceId = trace.id;
		if (this.options.autoPrint) {
			this.print(trace.id);
		}
		this.pause(context);
	}

	state(context=null)
	{
		if (!context?.__metroTraceContext) {
			return this.defaultState
		}
		let state = this.runs.get(context.id);
		if (state) {
			return state
		}
		state = traceState();
		const parentState = context.parent ? this.runs.get(context.parent.id) : null;
		if (parentState) {
			state.activeTraceId = parentState.activeTraceId;
			state.activeParentSpanId = parentState.stack[parentState.stack.length - 1]?.spanId || parentState.activeParentSpanId || null;
			state.lastTraceId = parentState.lastTraceId;
		}
		this.runs.set(context.id, state);
		return state
	}
}

function traceState()
{
	return {
		stack: [],
		activeTraceId: null,
		activeParentSpanId: null,
		lastTraceId: null
	}
}

function renderTrace(trace, options={})
{
	options = Object.assign({}, DEFAULT_OPTIONS, options);
	const diagnostics = trace.diagnostics || [];
	const lines = [];
	lines.push(`${traceTitle(trace)} ${trace.status || ''} ${formatDuration(trace.duration || elapsed(trace))}`.trim());
	const primary = primaryDiagnostic(diagnostics);
	if (primary) {
		lines.push('');
		lines.push('Primary diagnostic:');
		lines.push(`${symbol(primary.severity)} ${primary.code}: ${primary.message}`);
	}
	if (diagnostics.length) {
		lines.push('');
		lines.push('Diagnostics:');
		for (const diagnostic of diagnostics) {
			lines.push(`${symbol(diagnostic.severity)} ${diagnostic.code}: ${diagnostic.message}`);
		}
	}
	lines.push('');
	lines.push(options.view == 'sequence' ? renderSequence(trace, options) : renderTree(trace, options));
	return lines.join('\n')
}

function renderTree(trace, options={})
{
	const spans = trace.spans || [];
	const events = trace.events || [];
	const children = new Map();
	for (const span of spans) {
		const parent = span.parentSpanId || '';
		if (!children.has(parent)) {
			children.set(parent, []);
		}
		children.get(parent).push(span);
	}
	for (const group of children.values()) {
		group.sort((a, b) => a.start - b.start);
	}
	const eventsBySpan = new Map();
	for (const event of events) {
		const spanId = event.spanId || '';
		if (!eventsBySpan.has(spanId)) {
			eventsBySpan.set(spanId, []);
		}
		eventsBySpan.get(spanId).push(event);
	}
	for (const group of eventsBySpan.values()) {
		group.sort((a, b) => a.time - b.time);
	}
	const roots = children.get('') || [];
	const lines = [];
	if (!roots.length && !events.length) {
		return '(empty trace)'
	}
	for (let index=0; index<roots.length; index++) {
		appendSpan(lines, roots[index], children, eventsBySpan, '', index == roots.length - 1);
	}
	for (const event of eventsBySpan.get('') || []) {
		lines.push(`${symbol(event.severity)} ${event.name}${eventLabel(event)}`);
	}
	return lines.join('\n')
}

function renderSequence(trace, options={})
{
	const arrows = sequenceArrows(trace);
	if (!arrows.length) {
		return renderTree(trace, options)
	}
	const actors = collectActors(arrows);
	const width = Math.max(14, ...actors.map(actor => actor.length));
	const gap = '    ';
	const lines = [];
	lines.push(actors.map(actor => pad(actor, width)).join(gap));
	lines.push(actors.map(() => pad('│', width)).join(gap));
	for (const arrow of arrows) {
		lines.push(sequenceLine(actors, arrow, width, gap));
	}
	return lines.join('\n')
}

function printTrace(trace, options={})
{
	const output = renderTrace(trace, options);
	const out = options.console || console;
	if (!out) {
		return output
	}
	const title = `${symbol(trace.severity)} ${traceTitle(trace)} ${trace.status || ''} ${formatDuration(trace.duration || elapsed(trace))}`.trim();
	if (out.groupCollapsed) {
		out.groupCollapsed('Ⓜ️  '+title);
	} else if (out.group) {
		out.group('Ⓜ️  '+title);
	}
	printDiagnostics(trace.diagnostics || [], out);
	for (const line of output.split('\n')) {
		printLine(line, out);
	}
	if (options.includeRawTrace && out.dir) {
		out.dir(trace);
	}
	if (out.groupEnd) {
		out.groupEnd();
	}
	return output
}

function memoryStore()
{
	let traces = new Map();
	let spans = new Map();
	let events = new Map();
	let diagnostics = new Map();
	let links = new Map();
	let last = null;
	return {
		saveTrace(trace) { traces.set(trace.id, Object.assign({}, trace)); last = trace.id; },
		saveSpan(span) { spans.set(span.spanId, Object.assign({}, span)); },
		saveEvent(event) { events.set(event.id, Object.assign({}, event)); },
		saveDiagnostic(diagnostic) { diagnostics.set(diagnostic.id, Object.assign({}, diagnostic)); },
		read(traceId) { return assemble(traceId, traces, spans, events, diagnostics) },
		lastTraceId() { return last },
		link(key, traceId) { links.set(key, traceId); },
		lookup(key) { return links.get(key) },
		cleanup() {},
		clear() { traces.clear(); spans.clear(); events.clear(); diagnostics.clear(); links.clear(); last = null; }
	}
}

function localStorageStore(options={})
{
	const storage = options.storage || safeLocalStorage$1();
	if (!storage) {
		return memoryStore()
	}
	const prefix = options.prefix || 'metro:trace:';
	const key = suffix => prefix + suffix;
	return {
		saveTrace(trace) { safeStore(() => {
			storage.setItem(key(`trace:${trace.id}`), JSON.stringify(trace));
			storage.setItem(key('last'), trace.id);
			updateIndex(storage, prefix, trace.id);
		}); },
		saveSpan(span) { safeStore(() => storage.setItem(key(`span:${span.traceId}:${span.spanId}`), JSON.stringify(span))); },
		saveEvent(event) { safeStore(() => storage.setItem(key(`event:${event.traceId}:${event.id}`), JSON.stringify(event))); },
		saveDiagnostic(diagnostic) { safeStore(() => storage.setItem(key(`diagnostic:${diagnostic.traceId}:${diagnostic.id}`), JSON.stringify(diagnostic))); },
		read(traceId) { return safeStore(() => readLocalTrace(storage, prefix, traceId), null) },
		lastTraceId() { return safeStore(() => storage.getItem(key('last')), null) },
		link(linkKey, traceId) { safeStore(() => storage.setItem(key(`link:${linkKey}`), traceId)); },
		lookup(linkKey) { return safeStore(() => storage.getItem(key(`link:${linkKey}`)), null) },
		cleanup(cleanupOptions=options) { safeStore(() => cleanupLocalStorage(storage, prefix, cleanupOptions)); },
		clear() { safeStore(() => clearLocalStorage(storage, prefix)); }
	}
}


function safeStore(fn, fallback=undefined)
{
	try {
		return fn()
	} catch(e) {
		return fallback
	}
}

function appendSpan(lines, span, children, eventsBySpan, prefix, isLast)
{
	const branch = isLast ? '└─ ' : '├─ ';
	lines.push(`${prefix}${branch}${spanLine(span)}`);
	const childPrefix = prefix + (isLast ? '   ' : '│  ');
	const childSpans = children.get(span.spanId) || [];
	const childEvents = eventsBySpan.get(span.spanId) || [];
	const items = [
		...childSpans.map(item => ({type: 'span', item, time: item.start})),
		...childEvents.map(item => ({type: 'event', item, time: item.time}))
	].sort((a, b) => a.time - b.time);
	for (let index=0; index<items.length; index++) {
		const item = items[index];
		const last = index == items.length - 1;
		if (item.type == 'span') {
			appendSpan(lines, item.item, children, eventsBySpan, childPrefix, last);
		} else {
			lines.push(`${childPrefix}${last ? '└─ ' : '├─ '}${symbol(item.item.severity)} ${item.item.name}${eventLabel(item.item)}`);
		}
	}
}

function spanLine(span)
{
	const status = span.status == 'running' ? 'pending' : span.severity || span.status || 'ok';
	const response = span.response?.status ? ` HTTP ${span.response.status}` : '';
	const url = span.data?.url ? ` ${displayURL$1(span.data.url)}` : '';
	return `${symbol(status)} ${span.name}${response}${url} ${formatDuration(span.duration || elapsed(span))}`.trim()
}

function eventLabel(event)
{
	if (event.data?.label) {
		return ` — ${event.data.label}`
	}
	if (event.data?.url) {
		return ` ${displayURL$1(event.data.url)}`
	}
	return ''
}

function sequenceArrows(trace)
{
	const arrows = [];
	const spans = [...(trace.spans || [])].sort((a, b) => a.start - b.start);
	const roots = spans.filter(span => !span.parentSpanId);
	for (const span of roots) {
		arrows.push({
			from: 'App',
			to: 'Metro',
			label: `${span.data?.method || ''} ${displayURL$1(span.data?.url)}`.trim() || span.name,
			severity: span.severity,
			time: span.start
		});
	}
	for (const span of spans) {
		if (span.kind == 'fetch' || span.name == 'browserFetch') {
			const host = hostActor(span.data?.url);
			arrows.push({
				from: 'Metro',
				to: host,
				label: `${span.data?.method || 'GET'} ${pathLabel(span.data?.url)}`,
				severity: span.severity,
				time: span.start
			});
			if (span.response || span.error || span.status == 'running') {
				arrows.push({
					from: host,
					to: 'Metro',
					label: span.error ? `error: ${span.error.message}` : (span.response?.status ? `${span.response.status}` : 'pending'),
					severity: span.severity,
					time: span.end || now()
				});
			}
		}
	}
	for (const event of trace.events || []) {
		if (event.data?.from && event.data?.to) {
			arrows.push({
				from: event.data.from,
				to: event.data.to,
				label: event.data.label || event.name,
				severity: event.severity,
				time: event.time
			});
		}
	}
	return arrows.sort((a, b) => a.time - b.time)
}

function collectActors(arrows)
{
	const actors = [];
	for (const arrow of arrows) {
		if (!actors.includes(arrow.from)) {
			actors.push(arrow.from);
		}
		if (!actors.includes(arrow.to)) {
			actors.push(arrow.to);
		}
	}
	return actors
}

function sequenceLine(actors, arrow, width, gap)
{
	const from = actors.indexOf(arrow.from);
	const to = actors.indexOf(arrow.to);
	const left = Math.min(from, to);
	const right = Math.max(from, to);
	const cells = actors.map(() => pad('│', width));
	const label = `${symbol(arrow.severity)} ${arrow.label}`.trim();
	for (let index=left; index<=right; index++) {
		if (index == from) {
			cells[index] = pad(from < to ? '├' : '◀', width);
		} else if (index == to) {
			cells[index] = pad(from < to ? '▶' : '┤', width);
		} else {
			cells[index] = pad('─', width);
		}
	}
	return cells.join(gap) + '  ' + label
}

function printDiagnostics(diagnostics, out)
{
	const primary = primaryDiagnostic(diagnostics);
	if (primary && out.error) {
		out.error(`${symbol(primary.severity)} ${primary.code}: ${primary.message}`);
	}
	for (const diagnostic of diagnostics) {
		if (diagnostic == primary) {
			continue
		}
		printLine(`${symbol(diagnostic.severity)} ${diagnostic.code}: ${diagnostic.message}`, out);
	}
}

function printLine(line, out)
{
	if (/✖|⛔/.test(line) && out.error) {
		out.error(line);
	} else if (/⚠/.test(line) && out.warn) {
		out.warn(line);
	} else if (out.log) {
		out.log(line);
	}
}

function assemble(traceId, traces, spans, events, diagnostics)
{
	const trace = traces.get(traceId);
	if (!trace) {
		return null
	}
	const result = Object.assign({}, trace);
	result.spans = [...spans.values()].filter(span => span.traceId == traceId);
	result.events = [...events.values()].filter(event => event.traceId == traceId);
	result.diagnostics = [...diagnostics.values()].filter(diagnostic => diagnostic.traceId == traceId);
	result.status = result.status == 'running' ? traceStatus(result) : result.status;
	result.severity = traceSeverity(result);
	return result
}

function readLocalTrace(storage, prefix, traceId)
{
	if (!traceId) {
		return null
	}
	const trace = parseJSON(storage.getItem(prefix + `trace:${traceId}`));
	if (!trace) {
		return null
	}
	trace.spans = [];
	trace.events = [];
	trace.diagnostics = [];
	for (let index=0; index<storage.length; index++) {
		const key = storage.key(index);
		if (key?.startsWith(prefix + `span:${traceId}:`)) {
			trace.spans.push(parseJSON(storage.getItem(key)));
		} else if (key?.startsWith(prefix + `event:${traceId}:`)) {
			trace.events.push(parseJSON(storage.getItem(key)));
		} else if (key?.startsWith(prefix + `diagnostic:${traceId}:`)) {
			trace.diagnostics.push(parseJSON(storage.getItem(key)));
		}
	}
	trace.spans = trace.spans.filter(Boolean);
	trace.events = trace.events.filter(Boolean);
	trace.diagnostics = trace.diagnostics.filter(Boolean);
	trace.status = trace.status == 'running' ? traceStatus(trace) : trace.status;
	trace.severity = traceSeverity(trace);
	return trace
}

function updateIndex(storage, prefix, traceId)
{
	const indexKey = prefix + 'index';
	const index = parseJSON(storage.getItem(indexKey)) || [];
	const next = [traceId, ...index.filter(id => id != traceId)];
	storage.setItem(indexKey, JSON.stringify(next));
}

function cleanupLocalStorage(storage, prefix, options={})
{
	const indexKey = prefix + 'index';
	const index = parseJSON(storage.getItem(indexKey)) || [];
	const maxAge = options.maxAge ?? DEFAULT_OPTIONS.maxAge;
	const maxTraces = options.maxTraces ?? DEFAULT_OPTIONS.maxTraces;
	const keep = [];
	const remove = [];
	const cutoff = now() - maxAge;
	for (const traceId of index) {
		const trace = parseJSON(storage.getItem(prefix + `trace:${traceId}`));
		if (!trace || trace.start < cutoff || keep.length >= maxTraces) {
			remove.push(traceId);
		} else {
			keep.push(traceId);
		}
	}
	for (const traceId of remove) {
		removeTrace(storage, prefix, traceId);
	}
	storage.setItem(indexKey, JSON.stringify(keep));
}

function clearLocalStorage(storage, prefix)
{
	const keys = [];
	for (let index=0; index<storage.length; index++) {
		const key = storage.key(index);
		if (key?.startsWith(prefix)) {
			keys.push(key);
		}
	}
	for (const key of keys) {
		storage.removeItem(key);
	}
}

function removeTrace(storage, prefix, traceId)
{
	const keys = [];
	for (let index=0; index<storage.length; index++) {
		const key = storage.key(index);
		if (key == prefix + `trace:${traceId}`
			|| key?.startsWith(prefix + `span:${traceId}:`)
			|| key?.startsWith(prefix + `event:${traceId}:`)
			|| key?.startsWith(prefix + `diagnostic:${traceId}:`)) {
			keys.push(key);
		}
	}
	for (const key of keys) {
		storage.removeItem(key);
	}
}

function traceStatus(trace)
{
	const spans = trace.spans || [];
	if (spans.some(span => span.status == 'running')) {
		return 'incomplete'
	}
	if ((trace.diagnostics || []).some(diagnostic => diagnostic.severity == 'error' || diagnostic.severity == 'blocked')) {
		return 'error'
	}
	if ((trace.diagnostics || []).some(diagnostic => diagnostic.severity == 'warning')) {
		return 'warning'
	}
	return 'ok'
}

function traceSeverity(trace)
{
	let severity = trace.status == 'running' ? 'pending' : 'ok';
	for (const span of trace.spans || []) {
		severity = maxSeverity(severity, span.severity || span.status || 'ok');
	}
	for (const diagnostic of trace.diagnostics || []) {
		severity = maxSeverity(severity, diagnostic.severity || 'warning');
	}
	return severity
}

function primaryDiagnostic(diagnostics)
{
	return [...diagnostics].sort((a, b) => (SEVERITY_WEIGHT[b.severity] || 0) - (SEVERITY_WEIGHT[a.severity] || 0))[0]
}

function maxSeverity(a, b)
{
	return (SEVERITY_WEIGHT[b] || 0) > (SEVERITY_WEIGHT[a] || 0) ? b : a
}

function symbol(status)
{
	return SEVERITY_SYMBOL[status] || SEVERITY_SYMBOL.info
}

function requestName(req)
{
	return `${req?.method || 'GET'} ${displayURL$1(req?.url)}`
}

function middlewareName(middleware)
{
	return middleware?.displayName || middleware?.traceName || middleware?.name || 'anonymous middleware'
}

function middlewareKind(middleware)
{
	return middlewareName(middleware) == 'browserFetch' ? 'fetch' : 'middleware'
}

function responseSummary(res)
{
	if (!res) {
		return null
	}
	return {
		status: res.status,
		statusText: res.statusText,
		ok: res.ok,
		url: safeURL(res.url),
		redirected: res.redirected,
		type: res.type
	}
}

function errorSummary(error)
{
	return {
		name: error?.name,
		message: error?.message || String(error),
		stack: error?.stack
	}
}

function traceTitle(trace)
{
	return trace?.name || trace?.id || 'Metro trace'
}

function safeURL(value)
{
	if (!value) {
		return value
	}
	try {
		const url = new URL(value, typeof window != 'undefined' ? window.location.href : 'https://localhost/');
		url.username = '';
		url.password = '';
		for (const param of [...url.searchParams.keys()]) {
			if (isSecretName(param)) {
				url.searchParams.set(param, '…');
			}
		}
		return url.href
	} catch(e) {
		return String(value)
	}
}

function displayURL$1(value)
{
	if (!value) {
		return ''
	}
	try {
		const url = new URL(value, 'https://localhost/');
		return url.origin == 'https://localhost' ? url.pathname + url.search : url.href
	} catch(e) {
		return String(value)
	}
}

function hostActor(value)
{
	try {
		return new URL(value, 'https://localhost/').host || 'Network'
	} catch(e) {
		return 'Network'
	}
}

function pathLabel(value)
{
	try {
		const url = new URL(value, 'https://localhost/');
		return url.pathname + url.search
	} catch(e) {
		return displayURL$1(value)
	}
}

function sanitizeData(data)
{
	const result = {};
	for (const [key, value] of Object.entries(data || {})) {
		if (['traceId', 'parentSpanId', 'severity'].includes(key)) {
			continue
		}
		if (isSecretName(key)) {
			result[key] = '…';
		} else if (value instanceof URL) {
			result[key] = safeURL(value.href);
		} else if (typeof value == 'string' && looksLikeURL(value)) {
			result[key] = safeURL(value);
		} else if (value == null || ['string','number','boolean'].includes(typeof value)) {
			result[key] = value;
		} else {
			result[key] = String(value);
		}
	}
	return result
}

function isSecretName(name)
{
	return /token|secret|password|credential|cookie|authorization|verifier|assertion|code/i.test(name)
}

function looksLikeURL(value)
{
	return /^https?:\/\//.test(value) || /^\//.test(value)
}

function formatDuration(duration)
{
	if (typeof duration != 'number' || Number.isNaN(duration)) {
		return ''
	}
	if (duration < 1000) {
		return `${Math.round(duration)}ms`
	}
	return `${(duration / 1000).toFixed(2)}s`
}

function elapsed(item)
{
	return item?.start ? now() - item.start : 0
}

function now()
{
	return Date.now()
}

function id(prefix)
{
	return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`
}

function pad(value, width)
{
	value = String(value);
	return value + ' '.repeat(Math.max(0, width - value.length))
}

function parseJSON(value)
{
	try {
		return value ? JSON.parse(value) : null
	} catch(e) {
		return null
	}
}

function safeLocalStorage$1()
{
	try {
		return typeof localStorage != 'undefined' ? localStorage : null
	} catch(e) {
		return null
	}
}

const metroConsole = {
	info: (message, ...details) => console.info('Ⓜ️  ', message, ...details),
	group: name => console.group('Ⓜ️  ' + name),
	groupEnd: name => console.groupEnd('Ⓜ️  ' + name)
};

/**
 * Adds a named global tracer. Global tracers see all Metro clients.
 * Prefer client-scoped tracers for complex applications.
 */
function add(name, tracer) {
	Client.tracers[name] = tracer;
}

/** Remove a named global tracer. */
function remove(name) {
	delete Client.tracers[name];
}

/** Remove all global tracers. */
function clear$1() {
	Client.tracers = {};
}

/**
 * Returns a small console.group tracer for quick request/response debugging.
 */
function group() {
	let group = 0;
	return {
		request: (req, middleware) => {
			group++;
			metroConsole.group(group);
			metroConsole.info(req?.url, req, middleware);
		},
		response: (res, middleware) => {
			metroConsole.info(res?.body ? res.body[Symbol.metroSource] : null, res, middleware);
			metroConsole.groupEnd(group);
			group--;
		},
		error: (error) => {
			metroConsole.info(error);
			metroConsole.groupEnd(group);
			group--;
		}
	}
}

var trace = {
	add,
	delete: remove,
	remove,
	clear: clear$1,
	group,
	graph: (...args) => graph$1(...args),
	localConsole: (...args) => localConsole(...args)
};

var trace$1 = /*#__PURE__*/Object.freeze({
  __proto__: null,
  GraphTracer: GraphTracer,
  add: add,
  clear: clear$1,
  default: trace,
  delete: remove,
  graph: graph$1,
  group: group,
  localConsole: localConsole,
  remove: remove
});

function getdatamw(options = {})
{

	return async function getdata(req, next) {
		let res = await next(req);
		if (res.ok) {
			if (options.alwaysData) {
				let data = res.data;
				if (data == null) {
					data = {};
				}
				if (options.responseProperty && (typeof data!='object' && typeof data!='function')) {
					throw new TypeError('getdata: responseProperty requires response.data to be an object')
				}
				if (options.responseProperty) {
					Object.defineProperty(data, options.responseProperty, {
						value: res,
						enumerable: false,
						configurable: true
					});
				}
				return data
			}
			if (res.data) {
				return res.data
			}
		}
		return res
	}

}

function traceEvent(name, data={}, context=null)
{
	for (const tracer of tracersFor(context)) {
		if (tracer && typeof tracer.event == 'function') {
			tracer.event.call(tracer, name, data, context);
		}
	}
}

function traceDiagnostic(diagnostic={}, context=null)
{
	for (const tracer of tracersFor(context)) {
		if (tracer && typeof tracer.diagnostic == 'function') {
			tracer.diagnostic.call(tracer, diagnostic, context);
		}
	}
}

function tracersFor(context)
{
	return context?.tracers || Object.values(Client.tracers || {})
}

const DEFAULT_BACKOFF_STATUSES = [429, 503];

function backoffmw(options={})
{
	options = Object.assign({
		name: 'backoff',
		store: memoryBackoffStore(),
		scope: 'origin',
		statuses: DEFAULT_BACKOFF_STATUSES,
		maxDelay: 60000,
		sleep,
		now: () => Date.now()
	}, options);

	async function backoff(req, next, context) {
		const key = backoffKey(req, options);
		const until = options.store.get(key) || 0;
		const wait = Math.max(0, until - options.now());
		if (wait > 0) {
			traceEvent('server backoff wait', {
				severity: 'warning',
				label: formatDelay$1(wait),
				method: req.method,
				url: req.url,
				wait,
				key
			}, context);
			await options.sleep(wait, req.signal);
		}
		const res = await next(req);
		const delay = responseBackoffDelay(res, options);
		if (delay > 0) {
			options.store.set(key, options.now() + delay);
			traceEvent('server requested backoff', {
				severity: res.status >= 400 ? 'warning' : 'info',
				label: formatDelay$1(delay),
				method: req.method,
				url: req.url,
				status: res.status,
				delay,
				key
			}, context);
			traceDiagnostic({
				severity: res.status >= 400 ? 'warning' : 'info',
				code: 'server-backoff',
				message: `Server asked Metro to back off ${formatDelay$1(delay)}`,
				data: {
					method: req.method,
					url: req.url,
					status: res.status,
					delay,
					key
				}
			}, context);
		}
		return res
	}
	backoff.traceName = options.name;
	return backoff
}

function responseBackoffDelay(res, options={})
{
	options = Object.assign({
		statuses: DEFAULT_BACKOFF_STATUSES,
		maxDelay: 60000
	}, options);
	if (!res?.headers) {
		return 0
	}
	const retryAfter = parseRetryAfter(res.headers.get('Retry-After'));
	if (retryAfter > 0 && statusAllowsBackoff(res.status, options)) {
		return capDelay(retryAfter, options.maxDelay)
	}
	const rateLimitReset = parseRateLimitReset(res.headers.get('RateLimit-Reset'));
	const rateLimitRemaining = parseNumberHeader(res.headers.get('RateLimit-Remaining'));
	if (rateLimitReset > 0 && rateLimitRemaining === 0) {
		return capDelay(rateLimitReset, options.maxDelay)
	}
	const combinedRateLimit = parseCombinedRateLimit(res.headers.get('RateLimit'));
	if (combinedRateLimit.delay > 0 && combinedRateLimit.remaining === 0) {
		return capDelay(combinedRateLimit.delay, options.maxDelay)
	}
	return 0
}

function parseRetryAfter(value, now=Date.now())
{
	if (!value) {
		return 0
	}
	value = String(value).trim();
	if (/^\d+$/.test(value)) {
		return parseInt(value, 10) * 1000
	}
	const date = Date.parse(value);
	if (!Number.isNaN(date)) {
		return Math.max(0, date - now)
	}
	return 0
}

function parseRateLimitReset(value)
{
	if (!value) {
		return 0
	}
	const match = String(value).trim().match(/^\d+(?:\.\d+)?/);
	if (!match) {
		return 0
	}
	return Math.ceil(parseFloat(match[0]) * 1000)
}

function parseCombinedRateLimit(value)
{
	const result = { remaining: null, delay: 0 };
	if (!value) {
		return result
	}
	// Current drafts use a single RateLimit field with structured parameters.
	// We only need the two common client hints here: r=remaining and t=seconds.
	for (const part of String(value).split(/[;,]/)) {
		const [rawName, rawValue] = part.split('=').map(item => item?.trim());
		const name = rawName?.toLowerCase();
		const value = rawValue?.replace(/^"|"$/g, '');
		if (name == 'r') {
			result.remaining = parseNumberHeader(value);
		} else if (name == 't') {
			result.delay = parseRateLimitReset(value);
		}
	}
	return result
}

function memoryBackoffStore()
{
	const values = new Map();
	return {
		get(key) { return values.get(key) || 0 },
		set(key, until) { values.set(key, until); },
		clear(key=null) {
			if (key == null) {
				values.clear();
			} else {
				values.delete(key);
			}
		}
	}
}

function localStorageBackoffStore(options={})
{
	const storage = options.storage || safeLocalStorage();
	if (!storage) {
		return memoryBackoffStore()
	}
	const prefix = options.prefix || 'metro:backoff:';
	return {
		get(key) {
			const until = parseInt(storage.getItem(prefix + key), 10);
			return Number.isNaN(until) ? 0 : until
		},
		set(key, until) {
			storage.setItem(prefix + key, String(until));
		},
		clear(key=null) {
			if (key != null) {
				storage.removeItem(prefix + key);
				return
			}
			const keys = [];
			for (let index=0; index<storage.length; index++) {
				const name = storage.key(index);
				if (name?.startsWith(prefix)) {
					keys.push(name);
				}
			}
			for (const name of keys) {
				storage.removeItem(name);
			}
		}
	}
}

function sleep(ms, signal)
{
	if (!ms || ms <= 0) {
		return Promise.resolve()
	}
	if (signal?.aborted) {
		return Promise.reject(signal.reason || new Error('Request was aborted'))
	}
	return new Promise((resolve, reject) => {
		const timer = setTimeout(done, ms);
		function done() {
			cleanup();
			resolve();
		}
		function abort() {
			cleanup();
			reject(signal.reason || new Error('Request was aborted'));
		}
		function cleanup() {
			clearTimeout(timer);
			signal?.removeEventListener?.('abort', abort);
		}
		signal?.addEventListener?.('abort', abort, { once: true });
	})
}

function statusAllowsBackoff(status, options)
{
	return options.statuses == '*' || options.statuses.includes(status)
}

function capDelay(delay, maxDelay)
{
	if (!maxDelay || maxDelay < 0) {
		return delay
	}
	return Math.min(delay, maxDelay)
}

function parseNumberHeader(value)
{
	if (value == null) {
		return null
	}
	const match = String(value).trim().match(/^\d+(?:\.\d+)?/);
	return match ? Number(match[0]) : null
}

function backoffKey(req, options)
{
	if (typeof options.scope == 'function') {
		return options.scope(req)
	}
	const url = new URL(req.url);
	if (options.scope == 'url') {
		return url.href
	}
	if (options.scope == 'path') {
		return `${url.origin}${url.pathname}`
	}
	return url.origin
}

function formatDelay$1(delay)
{
	return delay < 1000 ? `${Math.round(delay)}ms` : `${(delay / 1000).toFixed(delay < 10000 ? 1 : 0)}s`
}

function safeLocalStorage()
{
	try {
		return typeof localStorage != 'undefined' ? localStorage : null
	} catch(e) {
		return null
	}
}

backoffmw.memoryStore = memoryBackoffStore;
backoffmw.localStorageStore = localStorageBackoffStore;
backoffmw.parseRetryAfter = parseRetryAfter;
backoffmw.responseDelay = responseBackoffDelay;

const DEFAULT_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];
const DEFAULT_RETRY_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function retrymw(options={})
{
	if (typeof options == 'number') {
		options = { attempts: options };
	}
	options = Object.assign({
		name: 'retry',
		attempts: 3,
		delay: 250,
		factor: 2,
		maxDelay: 30000,
		jitter: true,
		methods: DEFAULT_RETRY_METHODS,
		status: DEFAULT_RETRY_STATUS,
		respectRetryAfter: true,
		respectRateLimit: true,
		sleep,
		random: Math.random
	}, options);

	async function retry(req, next, context) {
		const attempts = attemptsFor(options.attempts, req);
		if (attempts <= 1 || !methodCanRetry(req, options)) {
			return next(req)
		}
		let lastError = null;
		for (let attempt=1; attempt<=attempts; attempt++) {
			try {
				if (attempt > 1) {
					traceEvent('retry attempt', {
						severity: 'info',
						label: `${attempt}/${attempts}`,
						attempt,
						attempts,
						method: req.method,
						url: req.url
					}, context);
				}
				const res = await next(req.with ? req.with() : req);
				if (!responseCanRetry(res, options) || attempt >= attempts) {
					return res
				}
				const delay = retryDelay(options, attempt, res);
				traceEvent('retry scheduled', {
					severity: 'warning',
					label: `${res.status}, ${formatDelay(delay)}`,
					attempt,
					attempts,
					status: res.status,
					method: req.method,
					url: req.url,
					delay
				}, context);
				traceDiagnostic({
					severity: 'warning',
					code: 'retry',
					message: `Retrying ${req.method} ${displayURL(req.url)} after HTTP ${res.status}`,
					data: { attempt, attempts, status: res.status, delay, method: req.method, url: req.url }
				}, context);
				await options.sleep(delay, req.signal);
			} catch(error) {
				lastError = error;
				if (!errorCanRetry(error, options) || attempt >= attempts || req.signal?.aborted) {
					throw error
				}
				const delay = retryDelay(options, attempt);
				traceEvent('retry scheduled', {
					severity: 'warning',
					label: `${error.name || 'Error'}, ${formatDelay(delay)}`,
					attempt,
					attempts,
					method: req.method,
					url: req.url,
					delay
				}, context);
				traceDiagnostic({
					severity: 'warning',
					code: 'retry',
					message: `Retrying ${req.method} ${displayURL(req.url)} after ${error.message || error}`,
					data: { attempt, attempts, delay, method: req.method, url: req.url, error: error.message }
				}, context);
				await options.sleep(delay, req.signal);
			}
		}
		throw lastError
	}
	retry.traceName = options.name;
	return retry
}

function retryDelay(options, attempt, res=null)
{
	let serverDelay = 0;
	if (res && (options.respectRetryAfter || options.respectRateLimit)) {
		serverDelay = responseBackoffDelay(res, {
			statuses: options.status,
			maxDelay: options.maxDelay
		});
	}
	let delay = delayFor$1(options.delay, attempt, res);
	if (delay > 0 && options.factor && attempt > 1) {
		delay = delay * Math.pow(options.factor, attempt - 1);
	}
	if (options.jitter && delay > 0) {
		delay = delay * (0.5 + options.random());
	}
	if (options.maxDelay && options.maxDelay > 0) {
		delay = Math.min(delay, options.maxDelay);
	}
	return Math.max(serverDelay, Math.round(delay))
}

function methodCanRetry(req, options)
{
	if (options.methods == '*') {
		return true
	}
	return options.methods.map(method => method.toUpperCase()).includes(req.method.toUpperCase())
}

function responseCanRetry(res, options)
{
	if (typeof options.when == 'function') {
		return options.when(res)
	}
	return options.status == '*' || options.status.includes(res.status)
}

function errorCanRetry(error, options)
{
	if (typeof options.onError == 'function') {
		return options.onError(error)
	}
	return error?.name != 'AbortError' && error?.name != 'TimeoutError'
}

function attemptsFor(attempts, req)
{
	return typeof attempts == 'function' ? attempts(req) : attempts
}

function delayFor$1(delay, attempt, res)
{
	return typeof delay == 'function' ? delay(attempt, res) : delay
}

function formatDelay(delay)
{
	return delay < 1000 ? `${Math.round(delay)}ms` : `${(delay / 1000).toFixed(delay < 10000 ? 1 : 0)}s`
}

function displayURL(value)
{
	try {
		const url = new URL(value, 'https://localhost/');
		return url.origin == 'https://localhost' ? url.pathname + url.search : url.href
	} catch(e) {
		return String(value)
	}
}

function abortmw(options={})
{
	if (isAbortSignal(options)) {
		options = { signal: options };
	}
	if (typeof options == 'function') {
		options = { signal: options };
	}
	options = Object.assign({
		name: 'abort'
	}, options);

	async function abort(req, next, context) {
		const signal = signalFor(options.signal, req);
		if (!signal) {
			return next(req)
		}
		if (signal.aborted) {
			const error = signal.reason || abortError();
			traceDiagnostic({
				severity: 'error',
				code: 'aborted',
				message: error.message || 'Request was aborted',
				data: { method: req.method, url: req.url }
			}, context);
			throw error
		}
		traceEvent('abort signal attached', {
			severity: 'info',
			method: req.method,
			url: req.url
		}, context);
		return next(req.with({ signal: combineSignals(req.signal, signal) }))
	}
	abort.traceName = options.name;
	return abort
}

/**
 * Returns a signal that aborts when any of the given signals aborts, with
 * that signal's reason.
 *
 * AbortSignal.any() lets the platform release the combined signal once it
 * is no longer used. The fallback for older runtimes keeps its listeners on
 * the source signals until one of them aborts, so a long-lived source
 * signal accumulates one listener per combined signal.
 */
function combineSignals(...signals)
{
	signals = signals.filter(Boolean);
	if (!signals.length) {
		return null
	}
	if (signals.length == 1) {
		return signals[0]
	}
	if (typeof AbortSignal != 'undefined' && typeof AbortSignal.any == 'function') {
		return AbortSignal.any(signals)
	}
	const controller = new AbortController();
	const cleanup = [];
	const abort = event => {
		for (const remove of cleanup) {
			remove();
		}
		const source = event?.target || signals.find(signal => signal.aborted);
		if (!controller.signal.aborted) {
			controller.abort(source?.reason || abortError());
		}
	};
	for (const signal of signals) {
		if (signal.aborted) {
			abort({ target: signal });
			break
		}
		signal.addEventListener('abort', abort, { once: true });
		cleanup.push(() => signal.removeEventListener('abort', abort));
	}
	return controller.signal
}

function abortError(message='Request was aborted')
{
	if (typeof DOMException != 'undefined') {
		return new DOMException(message, 'AbortError')
	}
	const error = new Error(message);
	error.name = 'AbortError';
	return error
}

function signalFor(signal, req)
{
	return typeof signal == 'function' ? signal(req) : signal
}

function isAbortSignal(value)
{
	return value && typeof value == 'object'
		&& typeof value.aborted == 'boolean'
		&& typeof value.addEventListener == 'function'
}

abortmw.combineSignals = combineSignals;
abortmw.abortError = abortError;

function timeoutmw(options=30000)
{
	if (typeof options == 'number') {
		options = { ms: options };
	}
	options = Object.assign({
		ms: 30000,
		name: 'timeout'
	}, options);

	async function timeout(req, next, context) {
		const ms = delayFor(options.ms, req);
		if (!ms || ms <= 0) {
			return next(req)
		}
		const controller = new AbortController();
		const timer = setTimeout(() => {
			controller.abort(timeoutError(ms));
		}, ms);
		const signal = combineSignals(req.signal, options.signal, controller.signal);
		traceEvent('timeout armed', {
			severity: 'info',
			label: `${ms}ms`,
			method: req.method,
			url: req.url,
			ms
		}, context);
		try {
			return await next(req.with({ signal }))
		} catch(error) {
			if (controller.signal.aborted) {
				traceDiagnostic({
					severity: 'error',
					code: 'timeout',
					message: `Request timed out after ${ms}ms`,
					data: { method: req.method, url: req.url, ms }
				}, context);
			}
			throw error
		} finally {
			clearTimeout(timer);
		}
	}
	timeout.traceName = options.name;
	return timeout
}

function timeoutError(ms)
{
	const error = new Error(`Request timed out after ${ms}ms`);
	error.name = 'TimeoutError';
	error.code = 'ETIMEDOUT';
	return error
}

function delayFor(ms, req)
{
	return typeof ms == 'function' ? ms(req) : ms
}

timeoutmw.timeoutError = timeoutError;

function echomw() {
	return async function echo(req) {
		let options = {
			status: 200,
			statusText: 'OK',
			url: req.url,
			headers: req.headers,
			body: req.body
		};
		return response(options)
	}
}

const baseResponse = {
	status: 200,
	statusText: 'OK',
	headers: {
		'Content-Type':'application/json'
	}
};

const badRequest = (error) => {
	return {
		status: error.code,
		statusText: error.message,
		headers: {
			'Content-Type':'application/json'
		},
		body: JSON.stringify(error)
	}
};

const status = {
	'/400/': 'Bad Request',
	'/401/': 'Unauthorized',
	'/402/': 'Payment Required',
	'/403/': 'Forbidden',
	'/404/': 'Not Found',
	'/405/': 'Method Not Allowed',
	'/406/': 'Not Acceptable',
	'/407/': 'Proxy Authentication Required',
	'/408/': 'Request Timeout',
	'/409/': 'Conflict',
	'/410/': 'Gone',
	'/411/': 'Length Required',
	'/412/': 'Precondition Failed',
	'/413/': 'Payload Too Large',
	'/414/': 'URI Too Long',
	'/415/': 'Unsupported Media Type',
	'/416/': 'Range Not Satisfiable',
	'/417/': 'Expectation Failed',
	'/418/': "I'm a teapot",
	'/421/': 'Misdireceted Request',
	'/422/': 'Unprocessable Content',
	'/423/': 'Locked',
	'/424/': 'Failed Dependency',
	'/425/': 'Too Early',
	'/426/': 'Upgrade Required',
	'/428/': 'Precondition Required',
	'/429/': 'Too Many Requests',
	'/431/': 'Request Header Fields Too Large',
	'/451/': 'Unavailable For Legal Reasons',

	'/500/': 'Internal Server Error',
	'/501/': 'Not Implemented',
	'/502/': 'Bad Gateway',
	'/503/': 'Service Unavailable',
	'/504/': 'Gateway Timeout',
	'/505/': 'HTTP Version Not Supported',
	'/506/': 'Variant Also Negotiated',
	'/507/': 'Insufficient Storage',
	'/508/': 'Loop Detected',
	'/510/': 'Not Extended',
	'/511/': 'Network Authentication Required'
};

function errormw(options)
{

	const customStatus = Object.assign({}, status, options);

	return async function error(req) {
		let url$1 = url(req.url);
		if (status[url$1.pathname]) {
			let error = {
				code: parseInt(url$1.pathname.substring(1)),
				message: customStatus[url$1.pathname]
			};
			return response(badRequest(error))
		} else {
			return response(baseResponse)
		}
	}

}

var mw = {
	json: jsonmw,
	thrower: throwermw,
	getdata: getdatamw,
	retry: retrymw,
	timeout: timeoutmw,
	abort: abortmw,
	backoff: backoffmw,
	echoMock: echomw,
	errorMock: errormw
};

/**
 * Metro API Client, extends Client
 * @param base ClientOptions|URL|String
 * @param methods {name:function,...} list of API methods to expose
 * This class extends the metro client to allow you to add your own
 * api client methods. Methods are bound to this API object.
 * All default client methods (get/post/put/etc.) still work, unless overridden.
 * The constructor does not add middleware. Use api() for the default
 * thrower/getdata middleware stack, or pass a configured client.
 */
class API extends Client
{
	#methods = null
	#base    = ''

	constructor(base, methods={}, bind=null)
	{
		if (base instanceof Client) {
			super(base.clientOptions);
		} else {
			let baseURL = base;
			if (base && typeof base == 'object' && !(base instanceof URL)) {
				baseURL = base.url;
			}
			try {
				new URL(baseURL);
			} catch {
				throw new TypeError(
					'metro-api: API base must be an absolute URL or Metro client',
					{ cause: base }
				)
			}
			super(base);
		}
		if (!bind) {
			bind = this;
		}
		this.#methods = methods;
		this.#base = base;
		for (const methodName in methods) {
			if (typeof methods[methodName] == 'function') {
				// all methods have a this pointing to the (root) API class
				// so that you can do this.get()/this.post() or this.section.method()
				// inside an API method
				this[methodName] = methods[methodName].bind(bind);
			} else if (methods[methodName] && typeof methods[methodName] == 'object' 
				&& (Object.getPrototypeOf(methods[methodName])===null 
					|| Object.getPrototypeOf(methods[methodName]).constructor===Object) 
				) {
				// allows for api.section.method()
				this[methodName] = new this.constructor(base, methods[methodName], bind);
			} else { 
				// allows you to set any other values in the client api
				this[methodName] = methods[methodName];
			}
		}		
	}

	extend(methods) {
		return new this.constructor(this.#base, Object.assign({}, this.#methods, methods))
	}
}

/**
 * Returns a new Metro API object, with thrower/getdata middleware stack and the given methods.
 * @param metroClient|URL|String url or metro client
 * @param {name:function,...} list of API methods to expose
 * @return API
 */
function api(base, methods)
{
	return new API(client(base, throwermw(), getdatamw()), methods)
}

/**
 * Returns a new Metro API object, with json/thrower/getdata middleware stack and the given methods.
 * @param metroClient|URL|String url or metro client
 * @param {name:function,...} list of API methods to expose
 * @return API
 */
function jsonApi(base, methods)
{
	return new API(client(base, jsonmw(), throwermw(), getdatamw()), methods)
}

function parse(url$1) {
	const hash = url(url$1).hash.substr(1);
	const query = /\?[^#]*/.exec(hash)?.[0];
	return new URLSearchParams(query)
}

function append(url$1, params) {
	url$1 = url(url$1);
	if (!(params instanceof URLSearchParams)) {
		params = new URLSearchParams(params);
	}
	let hash = url$1.hash || '#';
	hash+='?'+params;
	return url$1.with({hash})
}

function clear(url$1) {
	url$1 = url(url$1);
	let hash = url$1.hash.replace(/\?[^#]*/, '');
	if (hash.substr(0,2)==='##') {
		hash = hash.substr(1);
	}
	return url$1.with({hash})
}

var hashParams = /*#__PURE__*/Object.freeze({
  __proto__: null,
  append: append,
  clear: clear,
  parse: parse
});

const metroURL = 'https://metro.muze.nl/details/';

if (!Symbol.metroProxy) {
	Symbol.metroProxy = Symbol('isProxy');
}
if (!Symbol.metroSource) {
	Symbol.metroSource = Symbol('source');
}

/**
 * @typedef {FormData} MetroFormData
 * @property {Symbol(source)} - returns the target Request of this Proxy
 * @property {Symbol(isProxy)} - returns true
 * @method with - returns a new MetroRequest, with the given options added
 * @param {<FormData|Object>} ...options - url options, handled in order
 * 
 * Returns a new metro FormData object
 * @param {<FormData|Object>} ...options - formdata options, handled in order
 * @return {MetroURL} - a new metro FormData object
 */
function formdata(...options)
{
	var params = new FormData();
	for (let option of options) {
		if (typeof HTMLFormElement != 'undefined' && option instanceof HTMLFormElement) {
			option = new FormData(option);
		}
		if (option instanceof FormData) {
			for (let entry of option.entries()) {
				params.append(entry[0],entry[1]);
			}
		} else if (option && typeof option == 'object') {
			for (let entry of Object.entries(option)) {
				if (Array.isArray(entry[1])) {
					for (let value of entry[1]) {
						params.append(entry[0], value);
					}
				} else {
					params.append(entry[0],entry[1]);
				}
			}
		} else {
			throw metroError('metro.formdata: unknown option type '+metroURL+'formdata/unknown-option-value/', option)
		}
	}
	Object.freeze(params);
	return new Proxy(params, {
		get(target, prop) {
			let result;
			switch(prop) {
				case Symbol.metroProxy:
					result = true;
				break
				case Symbol.metroSource:
					result = target;
				break
				//TODO: add toString() that can check
				//headers param: toString({headers:request.headers})
				//for the content-type
				case 'with':
					result = function(...options) {
						return formdata(target, ...options)
					};
				break
				default:
					if (target[prop] instanceof Function) {
						result = target[prop].bind(target);
					} else {
						result = target[prop];
					}
				break
			}
			return result
		}
	})
}

const metro$1 = Object.assign({}, core, {
	API,
	api,
	jsonApi,
	mw,
	trace: trace$1,
	hashParams,
	formdata
});

function oldmmw(options)
{
	options = Object.assign({
		contentType: 'text/turtle'
	}, options);

	const context = options.context ?? oldm$1.context(options);

	async function oldmmw(req, next) {
		if (!req.headers.get('Accept')) {
			req = req.with({
				headers: {
					'Accept': options.accept ?? options.contentType
				}
			});
		}
		if (req.method!=='GET' && req.method!=='HEAD') {
			//https://developer.mozilla.org/en-US/docs/Web/API/Request/body
			if (req.data && typeof req.data=='object' && !(req.data instanceof ReadableStream)) {
				const contentType = req.headers.get('Content-Type');
				if (!contentType || isPlainText(contentType)) {
					req = req.with({
						headers: {
							'Content-Type': options.contentType,
						}
					});
				}
				if (isLinkedData(req.headers.get('Content-Type'))) {
					req = req.with({
						body: await writeRequestData(req)
					});
				}
			}
		}
		let res = await next(req);
		if (res && isLinkedData(res.headers?.get('Content-Type'))) {
			return res.with({
				body: await parseResponseData(req, res)
			})
		}
		return res
	}

	async function writeRequestData(req)
	{
		try {
			return await context.writer(req.data)
		}
		catch(error) {
			let message = 'oldmmw: could not write request data as '
				+ req.headers.get('Content-Type') + ' for ' + req.url;
			if (context.writer === oldm$1.context().writer) {
				message += '; the default writer expects an OLDM Graph';
			}
			throw linkedDataError(message, error, req)
		}
	}

	async function parseResponseData(req, res)
	{
		const contentType = res.headers.get('Content-Type');
		const body = await res.clone().text();
		try {
			return context.parse(body, req.url, contentType)
		}
		catch(error) {
			// the status already reports an HTTP failure, so an
			// unparseable error body is left as text
			if (!res.ok) {
				return body
			}
			const message = 'oldmmw: could not parse ' + contentType
				+ ' response from ' + req.url;
			throw linkedDataError(message, error, req, res)
		}
	}

	oldmmw.context = context;
	return oldmmw
}

/**
 * The error's cause is the parser or writer error. The request and, for
 * parse errors, the unparsed response remain available for inspection.
 */
function linkedDataError(message, cause, request, response)
{
	const error = new Error(message, { cause });
	error.request = request;
	if (response) {
		error.response = response;
	}
	return error
}

const mimetypes = [
	/^text\/turtle\b/,
	/^application\/n-quads\b/,
	/^text\/x-nquads\b/,
	/^application\/n-triples\b/,
	/^application\/trig\b/
];

function isLinkedData(contentType) {
	for (const re of mimetypes) {
		if (re.exec(contentType)) {
			return true
		}
	}
	return false
}
function isPlainText(contentType) {
	return /^text\/plain\b/.exec(contentType)
}

/**
 * checks if data is a wrapper object for one of the primitive types
 *
 * @param  {mixed}  data The data to check
 * @return {Boolean}     True if data is a primitive wrapper object
 */
function isPrimitiveWrapper$1(data)
{
    return [String, Boolean, Number, BigInt].includes(data?.constructor)
}

/**
 * Selects only one of the matching values. You can specify whether to return
 * the 'last' value, or the 'first'. Or you can pass a function as the whichOne
 * parameter and let it decide which value to return.
 * 
 * @param function selectFn The selector, e.g. `_.name`
 * @param {mixed} whichOne Default value 'last'. Either 'first', 'last' or a function with (array) => value
 * @return {mixed} One of the matching values
 */
function one(selectFn, whichOne='last')
{
    return (data, key, context) => {
        if (typeof selectFn !== 'function') {
            let selectFnOriginal = selectFn;
            selectFn = (o) => {
                return from(o[key]).select(selectFnOriginal);
            };
        }
        let result = selectFn(data, key, context);
        if (Array.isArray(result)) {
            if (whichOne=='last') {
                result = result[result.length - 1];
            } else if (whichOne=='first') {
                result = result[0];
            } else if (typeof whichOne == 'function') {
                result = whichOne(result);
            }
        }
        return result
    }
}

/**
 * Turns the selected value into an array, if it wasn't already an array
 * 
 * @param {function} selectFn the selector function, e.g. _.name
 * @return {array}
 */
function many$2(selectFn)
{
    return (data, key, context) => {
        if (typeof selectFn !== 'function') {
            let selectFnOriginal = selectFn;
            selectFn = (o) => {
                return from(o[key]).select(selectFnOriginal);
            };
        }
        let result = selectFn(data, key, context);
        if (result == null) {
            result = [];
        } else if (!Array.isArray(result)) {
            result = [result];
        }
        return result
    }
}

/**
 * Returns the first matching value that is not null or undefined or an empty string.
 * 
 * @param {...mixed} args A list of selector functions or static values.
 * @return the first selected value that is not empty (null, undefined or "")
 */
function first(...args)
{
    return (data, key, context) => {
        let result = null;
        for (let arg of args) {
            if (typeof arg == 'function') {
                result = arg(data, key, context);
                if (result!=null && result!==undefined && result!=="") {
                    return result
                }
            } else if (arg!==null && arg!==undefined && arg!=="") {
                return arg
            }
        }
        return null
    }
}



/**
 * implements a minimal graphql-alike selection syntax, using plain javascript
 * use with from(...arr).select
 *
 * @param  {object|function} filter Which keys with which values you want
 * @return Function a function that selects values from objects as defined by filter
 */
function getSelectFn(filter)
{
    let fns = [];
    if (filter instanceof Function) {
        fns.push(filter);
    } else for (const [filterKey, filterValue] of Object.entries(filter)) {
        if (filterValue instanceof Function) {
            fns.push( (data) => {
                if (filterKey=='_') {
                    return filterValue(data, filterKey, 'select')
                } else {
                    return {
                        [filterKey]: filterValue(data, filterKey, 'select')
                    }
                }
            });
        } else if (!isPrimitiveWrapper$1(filterValue)) {
            fns.push( (data) => {
                if (filterKey=='_') {
                    return from(data[filterKey]).select(filterValue)
                } else {
                    return {
                        [filterKey]: from(data[filterKey]).select(filterValue)
                    }
                }
            });
        } else {
            fns.push( () => {
                if (filterKey=='_') {
                    return filterValue
                } else {
                    return {
                        [filterKey]: filterValue
                    }
                }
            });
        }
    }
    if (fns.length==1) {
        return fns[0]
    }
    return (data) => {
        let result = {};
        for (let fn of fns) {
            Object.assign(result, fn(data));
        }
        return result
    }
}

/**
 * This function checks whether the given data matches the given pattern
 * Pattern can be a function, a regular expression, an object or a literal value
 * The pattern is matched recursively
 * Use with from(...arr).where
 *
 * @param  {mixed} pattern The pattern to test
 * @return Function        The filter function
 */
function getMatchFn(pattern)
{
    let fns = [];
    if (Array.isArray(pattern)) {
        fns.push(anyOf$1(...pattern));
    } else if (pattern instanceof RegExp) {
        fns.push((data) => pattern.test(data));
    } else if (pattern instanceof Function) {
        fns.push((data) => pattern(data));
    } else if (!isPrimitiveWrapper$1(pattern)) {
        let patternMatches = {};
        for (const [wKey, wVal] of Object.entries(pattern)) {
            patternMatches[wKey] = getMatchFn(wVal);
        }
        let matchFn = (data) => {
            if (Array.isArray(data)) {
                return data.filter(element => matchFn(element)).length>0
            }
            if (isPrimitiveWrapper$1(data)) {
                return false
            }
            for (let wKey in patternMatches) {
                let patternMatchFn = patternMatches[wKey];
                if (!patternMatchFn(data?.[wKey])) {
                    return false
                }
            }
            return true
        };
        fns.push(matchFn);
    } else {
        fns.push((data) => {
            if (Array.isArray(data)) {
                return data.filter(element => pattern==element).length>0
            } else {
                return pattern==data
            }
        });
    }
    if (fns.length==1) {
        return fns[0]
    }
    return (data) => {
        for (let fn of fns) {
            if (!fn(data)) {
                return false
            }
        }
        return true
    }
}

/**
 * If used in a pattern for orderBy(), denotes that the key
 * value should be sorted ascending
 */
const asc = Symbol('asc');

/**
 * If used in a pattern for orderBy(), denotes that the key
 * value should be sorted descending
 */
const desc = Symbol('desc');

/**
 * Returns a function to sort an array according to the pattern. A pattern is
 * an object with keys which are a sub pattern object or
 * one of the asc/desc symbols, or a custom sort(a,b) function
 * @param  {mixed} pattern The comparison pattern
 * @return Function The function to use with toSorted()
 */
function getSortFn(pattern)
{
    let comparisons = Object.entries(pattern);
    let fns = [];
    for (let [key,compare] of comparisons) {
        if (compare instanceof Function) {
            fns.push(compare);
        } else if (compare === asc) {
            fns.push((a,b) => (a[key]>b[key] ? 1 : a[key]<b[key] ? -1: 0));
        } else if (compare === desc) {
            fns.push((a,b) => (a[key]<b[key] ? 1 : a[key]>b[key] ? -1: 0));
        } else if (!isPrimitiveWrapper$1(compare)) {
            let subFn = getSortFn(compare);
            fns.push((a,b) => subFn(a[key],b[key]));
        } else {
            throw new Error('Unknown sort order',compare)
        }
    }
    if (fns.length==1) {
        return fns[0] // special case, if you only have one sort element, just return that, it is faster
    }
    return (a,b) => {
        for (let fn of fns) {
            let result = fn(a,b);
            if (result!==0) {
                return result
            }
        }
        return 0
    }
}

/**
 * Like getSelectFn this accepts an object, but function values must be
 * reducers.
 * @param  {object|function} filter Which keys with which values you want
 * @return Function a function that reduces values
 */
function getAggregateFn(filter)
{
    let fns = [];
    if (filter instanceof Function) {
        fns.push(filter);
    } else for (const [filterKey, filterValue] of Object.entries(filter)) {
        if (filterValue instanceof Function) {
            fns.push( (a, o, i, l) => {
                if (isPrimitiveWrapper$1(a)) {
                    a = {};
                }
                if (o.reduce) {
                    a[filterKey] = o.reduce(filterValue, a[filterKey] || []);
                } else {
                    a[filterKey] = filterValue(a[filterKey] || [], o, i, l);
                }
                return a
            });
        } else if (!isPrimitiveWrapper$1(filterValue)) {
            fns.push( (a, o) => {
                if (isPrimitiveWrapper$1(a)) {
                    a = {};
                }
                a[filterKey] = from(o[filterKey]).reduce(filterValue, []);
                return a
            });
        } else {
            fns.push( (a) => {
                if (isPrimitiveWrapper$1(a)) {
                    a = {};
                }
                a[filterKey] = filterValue;
                return a
            });
        }
    }
    if (fns.length==1) {
        return fns[0]
    }
    return (a, o, i, l) => {
        let result = {};
        for (let fn of fns) {
            Object.assign(result, fn(a, o, i, l));
        }
        return result
    }
}

/**
 * This is an alternative implementation of Object.groupBy
 * With support for objects being part of multiple groups
 * So if pointerFn() returns an array, each element of the
 * array is a group
 *
 */
function getMatchingGroups(data, pointerFn)
{
    let result = {};
    for (let entity of data) {
        let groups = pointerFn(entity);
        if (!Array.isArray(groups)) {
            groups = [groups];
        }
        for (let group of groups) {
            if (typeof group!='string' && !(group instanceof String)) {
                console.warn('JAQT: groupBy(selector) can only handle string values, got:',group);
                continue
            }
            if (!result[group]) {
                result[group] = [];
            }
            result[group].push(entity);
        }
    }
    return result
}

/**
 * Returns a function that groups an array by one or more values defined in the pattern
 *
 * @param (object) data     The data to parse and get the group from
 * @param (array) properties  The properties to group by, in order, should be pointer functions
 */
function groupBy(data, pointerFunctions)
{
    let pointerFn = pointerFunctions.shift();
    if (typeof pointerFn=='string') {
        pointerFn = _[pointerFn];
    }
    if (typeof pointerFn != 'function') {
        throw new Error('groupBy parameters must be either a property name or a pointer function (e.g.: _.name)')
    }
    let groups = getMatchingGroups(data, pointerFn);
    if (pointerFunctions.length) {
        for (let group in groups) {
            groups[group] = groupBy(groups[group], pointerFunctions);
        }
    }
    return groups
}

/**
 * Creates a function to sum (add) all grouped values, assumes/enforces all values are floats
 *
 * @param fetchFn   the function that fetches the correct value, e.g. _.price
 * @return Function function (value, accumulator) => accumulator + value
 */
function sum(fetchFn)
{
    return (a,o) => {
        if (Array.isArray(a)) {
            a = 0;
        }
        a += parseFloat(fetchFn(o)) || 0;
        return a
    }
}

/**
 * Creates a function to average all grouped values, assumes/enforces all values are floats
 *
 * @param fetchFn   the function that fetches the correct value, e.g. _.price
 * @return Function function (value, accumulator) => average(accumulator + value)
 */
function avg(fetchFn)
{
    return (a,o,count) => {
        return +a + ((parseFloat(fetchFn(o)) || 0) - a) / (count+1)
    }
}

/**
 * Creates a function that removes duplicate values from the grouped data
 *
 * @param fetchFn   the function that fetches the correct value, e.g. _.name
 * @return Function
 */
function distinct(fetchFn)
{
    return (a, o, context) => {
        let v;
        if (context=='select') {
            // a is the data param in select() context, o is the key
            v = fetchFn(a);
            if (Array.isArray(v)) { 
                return v.filter((val,i,arr) => arr.indexOf(val)===i)
            }
        } else { 
            // assume context is reduce, since context is the 3rd param, in reduce that contains the index
            // a is the accumulator, o is the current object/value
            let v = fetchFn(o);
            if (!a.includes[v]) {
                a.push(v);
            }
        }
        return a
    }
}

/**
 * Creates a function to count all grouped values
 *
 * @param fetchFn   the function that fetches the correct value, e.g. _.price
 * @return Function function (value, accumulator) => accumulator + 1
 */
function count()
{
    return (a) => {
        if (Array.isArray(a)) {
            a = 0;
        }
        return a+1
    }
}

/**
 * Creates a function to find the maximum value in all grouped values, assumes/enforces all values are floats
 *
 * @param fetchFn   the function that fetches the correct value, e.g. _.price
 * @return Function function (value, accumulator) => Math.max(accumulator, value)
 */
function max(fetchFn)
{
    return (a,o) => {
        if (Array.isArray(a)) {
            a = Number.NEGATIVE_INFINITY;
        }
        let value = parseFloat(fetchFn(o));
        if (!isNaN(value) && value>a) {
            a = value;
        }
        return a
    }
}

/**
 * Creates a function to find the minimum value in all grouped values, assumes/enforces all values are floats
 *
 * @param fetchFn   the function that fetches the correct value, e.g. _.price
 * @return Function function (value, accumulator) => Math.min(accumulator, value)
 */
function min(fetchFn)
{
    return (a,o) => {
        if (Array.isArray(a)) {
            a = Number.POSITIVE_INFINITY;
        }
        let value = parseFloat(fetchFn(o));
        if (!isNaN(value) && value<a) {
            a = value;
        }
        return a
    }
}


/**
 * MatchIf conditionally applies a where pattern.
 * If test is truthy, the pattern must match. If test is falsy,
 * the condition is ignored.
 *
 * @param  {mixed} test     Whether to apply the pattern
 * @param  {mixed} pattern  The pattern to test when test is truthy
 * @return {function}       True if test is falsy or the pattern matches
 */
function matchIf(test, pattern)
{
    if (!test) {
        return () => true
    }

    let matchFn = getMatchFn(pattern);
    return data => matchFn(data)
}

/**
 * Not inverts the result from the matches function.
 * It returns a function expecting a data parameter and inverts the result
 * of matching that data with the pattern given to not()
 *
 * @param  {mixed} pattern The pattern to match not
 * @return {function}      A function that inverts the match, with a single data parameter
 */
function not$1(...pattern)
{
    let matchFn = getMatchFn(pattern);
    return data => !matchFn(data)
}

/**
 * AnyOf returns a function that returns true if any of the patterns match the data parameter
 *
 * @param  {...mixed} patterns The patterns to test
 * @return {Boolean}           True if at least one pattern matches
 */
function anyOf$1(...patterns)
{
    let matchFns = patterns.map(pattern => getMatchFn(pattern));
    return data => matchFns.some(fn => fn(data))
}

/**
 * AllOf returns a function that returns true if all of the patterns match the data parameter
 *
 * @param  {...mixed} patterns The patterns to test
 * @return {Boolean}           True if all of the patterns match
 */
function allOf$1(...patterns)
{
    let matchFns = patterns.map(pattern => getMatchFn(pattern));
    return data => matchFns
        .map(matchFn => matchFn(data))
        .filter(value => !value)
        .length===0
}

/**
 * Handler for proxying functions like filter, map, etc. So that
 * results of those functions will still be proxied when using from()
 * and you can chain .select() after it
 *
 * @type {Object}
 */
const FunctionProxyHandler = {
    apply(target, thisArg, argumentsList)
    {
        let result = target.apply(thisArg,argumentsList);
        if (typeof result === 'object') {
            return new Proxy(result, DataProxyHandler)
        }
        return result
    }
};

/**
 * Handler for proxying data returned with from()
 *
 * @type {Object}
 */
const DataProxyHandler = {
    get(target, property)
    {
        let result = null;
        if (typeof property === 'symbol') { // handles iterators and other stuff we don't want to change
            result = target[property];
        }
        if (property==='toArray') {
            result = function() {
                if (Array.isArray(target)) {
                    return Array.from(target)
                }
                return [target]
            };
        }
        if (Array.isArray(target)) {
            switch(property) {
                case 'where':
                    result = function(shape) {
                        let matchFn = getMatchFn(shape);
                        return new Proxy(target
                            .filter(element => matchFn(element))
                            , DataProxyHandler)
                    };
                break
                case 'select':
                    result = function(filter) {
                        let selectFn = getSelectFn(filter);
                        return new Proxy(target
                            .map(selectFn)
                            , DataProxyHandler)
                    };
                break
                case 'reduce':
                    result = function(pattern, initial=[]) {
                        let aggregateFn = getAggregateFn(pattern);
                        let temp = target.reduce(aggregateFn, initial);
                        if (Array.isArray(temp)) {
                            return new Proxy(temp, DataProxyHandler)
                        } else if (!isPrimitiveWrapper$1(temp)) {
                            return new Proxy(temp, GroupByProxyHandler)
                        } else {
                            return temp
                        }
                    };
                break
                case 'orderBy':
                    result = function(pattern) {
                        let sortFn = getSortFn(pattern);
                        return new Proxy(target
                            .toSorted(sortFn)
                            , DataProxyHandler)
                    };
                break
                case 'groupBy':
                    result = function(...groups) {
                        let temp = groupBy(target, groups);
                        return new Proxy(temp
                            , GroupByProxyHandler)
                    };
                break
            }
        }
        if (!result && target && typeof target==='object') {
            if (property==='select') {
                result = function(filter) {
                    let selector = getSelectFn(filter);
                    return new Proxy(selector(target), DataProxyHandler)
                };
            }
        }
        if (!result && target && typeof target[property]==='function'
        ) {
            result = new Proxy(target[property], FunctionProxyHandler);
        }
        if (!result) {
            result = target[property];
        }
        return result
    }
};

const GroupByProxyHandler = {
    get(target, property)
    {
        let result = null;
        switch(property) {
            case 'select':
                result = function(filter) {
                    let selectFn = getSelectFn(filter);
                    let result = {};
                    for (let group in target) {
                        if (Array.isArray(target[group])) {
                            result[group] = new Proxy(target[group].map(selectFn), DataProxyHandler);
                        } else {
                            result[group] = new Proxy(target[group], GroupByProxyHandler);
                        }
                    }
                    return result
                };
            break
            case 'reduce':
                result = function(pattern, initial=[]) {
                    let aggregateFn = getAggregateFn(pattern);
                    let result = {};
                    for (let group in target) {
                        if (Array.isArray(target[group])) {
                            let temp = target[group].reduce(aggregateFn, initial);
                            if (Array.isArray(temp)) {
                                result[group] = new Proxy(temp, DataProxyHandler);
                            } else if (!isPrimitiveWrapper$1(temp)) {
                                result[group] = new Proxy(temp, GroupByProxyHandler);
                            } else {
                                result[group] = temp;
                            }
                        } else {
                            result[group] = new Proxy(target[group], GroupByProxyHandler);
                        }
                    }
                    return result
                };
            break
            default:
                if (Array.isArray(target[property])) {
                    result = from(target[property]);
                } else {
                    result = target[property];
                }
            break
        }
        return result
    }
};

/**
 * Handler for proxying null of undefined values, so that
 * you can still chain the from.where.select functions
 *
 * @type {Object}
 */
const EmptyHandler = {
    get(target, property)
    {
        let result = null;
        switch(property) {
            case 'toArray':
                result = function() {
                    return []
                };
            break
            case 'where':
                result = function() {
                    return new Proxy(new Null(), EmptyHandler)
                };
            break
            case 'reduce':
            case 'select':
                result = function() {
                    return null
                };
            break
            case 'orderBy':
                result = function() {
                    return new Proxy(new Null(), EmptyHandler)
                };
            break
            case 'groupBy':
                result = function() {
                    return new Proxy(new Null(), EmptyHandler)
                };
            break
        }
        if (!result && typeof target?.[property] == 'function') {
            result = target[property];
        }
        return result
    }
};

class Null 
{
    toJSON() {
        return null
    }
}

/**
 * This returns a proxy object for the given data, that adds
 * .where() and .select() functions
 *
 * @param  {mixed} data The data to proxy
 * @return {Proxy}      The proxy
 */
function from(data)
{
    if (!data || typeof data !== 'object') {
        return new Proxy(new Null(), EmptyHandler)
    }
    return new Proxy(data, DataProxyHandler)
}

/**
 * This is the function factory that builds the _ function
 * It will return a function that walks over the root object to
 * return the correct data
 *
 * @param {array} path The list of properties to access in order
 * @return {function} The accessor function that returns the data matching the path
 */
function getPointerFn(path)
{
    /**
     * The json pointer function
     * @param  {mixed} data Any data
     * @param  {string} key Optional key for data objects in select context or group in groupBy context
     * @return {mixed} data or data[key]
     */
    return (data, key) => {
        if (path?.length>0) {
            let localPath = path.slice();
            let prop = localPath.shift();
            while(prop) {
                if (Array.isArray(data) && parseInt(prop)!=prop) {
                    localPath.unshift(prop); // put it back to call in .map
                    return data.map(getPointerFn(localPath))
                } else if (typeof data?.[prop] != 'undefined') {
                    data = data[prop];
                } else {
                    data = null;
                }
                prop = localPath.shift();
            }
            return data
        } else if (key && key!=='_') {
            if (typeof data?.[key] != 'undefined') {
                return data[key]
            } else {
                return null
            }
        } else {
            return data
        }
    }
}

/**
 * Handler for the getval proxy, used to implement _
 * The get trap handles things like _.key, it returns a function
 * so that select can apply it on result objects
 *
 * @type {Object}
 */
const pointerHandler = (path) => {
    if (!path) {
        path = [];
    }
    return {
        get(target, property)
        {
            if (property=='constructor' || typeof property == 'symbol') {
                return target[property]
            }
            // creates a new path, which is passed to pointerFn en pointerHandler
            // so it is kept in a new stack frame
            let newpath = path.concat([property]);
            return new Proxy(getPointerFn(newpath), pointerHandler(newpath))
        },
        apply(target, thisArg, argumentsList)
        {
            let result = target(...argumentsList);
            if (Array.isArray(result)) {
                result = result.flat(Infinity);
            }
            return result
        }
    }
};

/**
 * Placeholder in select queries that gets replaced with the
 * object or value being selected, or a specific key of that object
 *
 * @type {Proxy}
 */
const _ = new Proxy(getPointerFn(), pointerHandler());

var jaqt$1 = /*#__PURE__*/Object.freeze({
  __proto__: null,
  _: _,
  allOf: allOf$1,
  anyOf: anyOf$1,
  asc: asc,
  avg: avg,
  count: count,
  desc: desc,
  distinct: distinct,
  first: first,
  from: from,
  getAggregateFn: getAggregateFn,
  getMatchFn: getMatchFn,
  getSortFn: getSortFn,
  many: many$2,
  matchIf: matchIf,
  max: max,
  min: min,
  not: not$1,
  one: one,
  sum: sum
});

/*
TODO: add assertExplain global flag, so that if assert() fails, you can call explain() with
  the same pattern and it will return text explanation of why it failed, each assertion function must 
  then check assertExplain, and return a text explanation of what fails or succeeds
  top level can then filter to show only the failures
  (so that not(x) can show the succeeds message of x)
*/

let assertEnabled = false;

/**
 * Enables assertion testing with assert()
 */
function enable() {
	assertEnabled = true;
}

/**
 * Disables assertion testing with assert()
 */
function disable() {
	assertEnabled = false;
}

function appendPath(path='', key) {
	if (typeof path == 'undefined' || path == null) {
		path = '';
	}
	if (typeof key == 'number') {
		return `${path}[${key}]`
	}
	return `${path}.${key}`
}

function pathToArray(path='') {
	if (Array.isArray(path)) {
		return path
	}
	if (!path) {
		return []
	}
	let result = [];
	let matcher = /(?:^|\.)([^.\[\]]+)|\[(\d+)\]/g;
	let match;
	while ((match = matcher.exec(path))) {
		if (typeof match[1] != 'undefined') {
			result.push(match[1]);
		} else if (typeof match[2] != 'undefined') {
			result.push(Number(match[2]));
		}
	}
	return result
}

function pathToString(path=[]) {
	if (typeof path == 'string') {
		return path.startsWith('.') ? path.slice(1) : path
	}
	return path.map((part, index) => {
		if (typeof part == 'number') {
			return `[${part}]`
		}
		return `${index ? '.' : ''}${part}`
	}).join('')
}


function describeFunction(value) {
	if (value === String) {
		return 'string'
	}
	if (value === Number) {
		return 'number'
	}
	if (value === Boolean) {
		return 'boolean'
	}
	if (value === Array) {
		return 'array'
	}
	if (value === Object) {
		return 'object'
	}
	return value.name || 'function'
}

function clip(text, maxLength=60) {
	if (text.length <= maxLength) {
		return text
	}
	return text.slice(0, maxLength - 1)+'…'
}

function quoteString(value) {
	return `'${clip(String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n'))}'`
}

function jsonSummary(value) {
	try {
		let json = JSON.stringify(value);
		if (typeof json == 'string') {
			return clip(json)
		}
	} catch(e) {
		// fall through to the generic object description below
	}
	let name = value?.constructor?.name;
	if (name && name != 'Object') {
		return name
	}
	return Object.prototype.toString.call(value)
}

function formatValue(value) {
	if (typeof value == 'string') {
		return quoteString(value)
	}
	if (typeof value == 'undefined') {
		return 'undefined'
	}
	if (value === null) {
		return 'null'
	}
	if (typeof value == 'function') {
		return describeFunction(value)
	}
	if (value instanceof RegExp) {
		return value.toString()
	}
	if (typeof value == 'number' || typeof value == 'boolean' || typeof value == 'bigint') {
		return String(value)
	}
	if (typeof value == 'symbol') {
		return value.toString()
	}
	return jsonSummary(value)
}

function describeExpected(value) {
	if (value === String || value === Number || value === Boolean || value === Array || value === Object) {
		return describeFunction(value)
	}
	if (typeof value == 'function') {
		return describeFunction(value)
	}
	if (value instanceof RegExp) {
		return value.toString()
	}
	if (Array.isArray(value)) {
		return '['+value.map(describeExpected).join(', ')+']'
	}
	return formatValue(value)
}

function describeOneOf(patterns) {
	return patterns.map(describeExpected).join(', ')
}

function conciseMessage(message, actual, expected) {
	if (message == 'data and pattern are not equal') {
		return `expected ${formatValue(expected)}, found ${formatValue(actual)}`
	}
	if (message == 'data does not match pattern' || /^data\[\d+\] does not match pattern$/.test(message)) {
		return `expected ${describeExpected(expected)}, found ${formatValue(actual)}`
	}
	if (message == 'data is undefined, should match pattern') {
		return `missing; expected ${describeExpected(expected)}`
	}
	if (message == 'data is required') {
		return 'required'
	}
	if (message == 'data is an empty string, which is not allowed') {
		return 'empty string is not allowed'
	}
	if (message == 'data is not an object, pattern is') {
		return 'data is not an object'
	}
	if (message == 'data is not an instanceof pattern') {
		return `expected instance of ${describeExpected(expected)}, found ${formatValue(actual)}`
	}
	if (message == 'data does not match oneOf patterns' || message == 'data does not match anyOf patterns') {
		return `expected one of ${describeOneOf(expected)}, found ${formatValue(actual)}`
	}
	if (message == 'data matches pattern, when required not to') {
		return `must not match ${describeExpected(expected)}`
	}
	return message
}

function formatIssue(issue, options={}) {
	if (!issue || typeof issue != 'object') {
		return String(issue)
	}
	let path = issue.pathString || pathToString(issue.path || []) || 'value';
	let indent = options.indent ?? '';
	return `${indent}${path}: ${issue.message}`
}

function formatIssues(issues, options={}) {
	if (!issues) {
		return false
	}
	let indent = options.indent ?? '  - ';
	return (Array.isArray(issues) ? issues : [issues]).map(issue => formatIssue(issue, { ...options, indent }))
}

function issueFromProblem(problem) {
	if (!problem || typeof problem != 'object') {
		return {
			path: [],
			pathString: '',
			message: String(problem),
			expected: undefined,
			actual: undefined
		}
	}
	let path = pathToArray(problem.path);
	let pathString = pathToString(path);
	let actual = problem.actual ?? problem.found;
	let expected = describeExpected(problem.expected);
	let message = conciseMessage(problem.message, actual, problem.expected);
	return {
		path,
		pathString,
		message,
		expected,
		actual
	}
}

function problemsToIssues(problems) {
	if (!problems) {
		return []
	}
	let result = [];
	for (let problem of Array.isArray(problems) ? problems : [problems]) {
		if (!problem) {
			continue
		}
		if (problem && typeof problem == 'object' && problem.problems) {
			let nested = problemsToIssues(problem.problems);
			if (nested.length) {
				result = result.concat(nested);
				continue
			}
		}
		result.push(issueFromProblem(problem));
	}
	return result
}

function assertionError(source, problems, message='Assertions failed', ErrorType=Error) {
	let assertionIssues = problemsToIssues(problems);
	let formattedIssues = formatIssues(assertionIssues);
	return new ErrorType(message+':\n'+formattedIssues.join('\n'), {
		cause: { problems, issues: assertionIssues, source }
	})
}

/**
 * This function will check the source for the assertions in test, if
 * assertion checking is enabled.
 * If it is, and any assertion fails, it will throw an assertError
 * with a list of problems and other details.
 */
function assert(source, test) {
	if (assertEnabled) {
		let problems = fails(source,test);
		if (problems) {
			let error = assertionError(source, problems);
			console.error('🅰️  '+error.message);
			throw error
		}
	}
}

/**
 * Always checks the source for the assertions in test. If any assertion
 * fails, it throws an error with normalized issues in its cause.
 */
function check(source, test, message='Assertions failed', ErrorType=Error) {
	let problems = fails(source,test);
	if (problems) {
		throw assertionError(source, problems, message, ErrorType)
	}
}

/**
 * Tests a given value against a pattern, only if the value is not null or undefined
 */
function Optional(pattern) {
	return function _Optional(data, root, path) {
		if (typeof data != 'undefined' && data!=null && typeof pattern != 'undefined' ) {
			return fails(data, pattern, root, path)
		}
	}
}

/**
 * Tests a given value against a pattern, always.
 */
function Required(pattern) {
	return function _Required(data, root, path) {
		if (data==null || typeof data == 'undefined') {
			return error('data is required', data, pattern || 'any value', path)
		} else if (typeof pattern != 'undefined') {
			return fails(data, pattern, root, path)
		} else {
			return false
		}
	}
}

/**
 * Tests a given value against a pattern, only if the value is not null or undefined
 * If null or undefined, it does print a warning to the console.
 */
function Recommended(pattern) {
	return function _Recommended(data, root, path) {
		if (data==null || typeof data == 'undefined') {
			warn('data does not contain recommended value', data, pattern, path);
			return false
		} else {
			return fails(data, pattern, root, path)
		}
	}
}

/**
 * Tests a given value against a set of patterns, untill one succeeds
 * Returns an error if none succeed
 */
function oneOf(...patterns) { 
	return function _oneOf(data, root, path) {
		for(let pattern of patterns) {
			if (!fails(data, pattern, root, path)) {
				return false
			}
		}
		return error('data does not match oneOf patterns', data, patterns, path)
	}
}

/**
 * Tests a given array of values against a set of patterns
 * If any value does not match one of the patterns, it will return an error
 * If not given an array to test, it will return an error
 */
function anyOf(...patterns) {
	return function _anyOf(data, root, path) {
		if (!Array.isArray(data)) {
			return error('data is not an array',data,'anyOf',path)
		}
		for (let [index, value] of data.entries()) {
			let itemPath = appendPath(path, index);
			if (oneOf(...patterns)(value, root, itemPath)) {
				return error('data does not match anyOf patterns',value,patterns,itemPath)
			}
		}
		return false
	}
}

function allOf(...patterns) {
	return function _allOf(data, root, path) {
		let problems = [];
		for (let pattern of patterns) {
			problems = problems.concat(fails(data, pattern, root, path));
		}
		problems = problems.filter(Boolean);
		if (problems.length) {
			return error('data does not match all given patterns', data, patterns, path, problems)
		}
	}
}

/**
 * Tests a given value to see if it is a valid (and absolute) URL, by
 * parsing it with the URL() constructor, and then testing the href
 * value to be equal to the initial value.
 */
function validURL(data, root, path) {
	try {
		if (data instanceof URL) {
			data = data.href;
		}
		let url = new URL(data);
		if (url.href!=data) {
			if (!(url.href+'/'==data || url.href==data+'/')) {
				// new URL() always adds a / as path
				return error('data is not a valid url',data,'validURL',path)
			}
		}
	} catch(e) {
		return error('data is not a valid url',data,'validURL',path)
	}
}

/**
 * Tests a given value to see if it looks like a valid email address, by
 * testing it against a regular expression. So there are no guarantees that
 * it is an actual working email address, just that it looks like one.
 */
function validEmail(data, root, path) {
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data)) {
		return error('data is not a valid email',data,'validEmail',path)
	}
}

/**
 * Tests a given value to see if it is an object which is an instance of the given
 * constructor
 */
function instanceOf(constructor) {
	return function _instanceOf(data, root, path) {
		if (!(data instanceof constructor)) {
			return error('data is not an instanceof pattern',data,constructor,path)
		}
	}
}

/**
 * Runs the given test pattern on a value, if the test succeeds, it fails
 * the not() test.
 */
function not(pattern) {
	return function _not(data, root, path) {
		if (!fails(data, pattern, root, path)) {
			return error('data matches pattern, when required not to', data, pattern, path)
		}
	}
}

/**
 * Returns structured, path-aware issues if the data fails to satisfy
 * the assertions in the given pattern, or false otherwise.
 * @param {any} data    The data to match
 * @param {any} pattern The pattern to match
 * @param {any} root    Root object for assertions, set to data by default
 * @return {Array|false} Array with structured issues if the pattern fails, false otherwise
 */
function issues(data, pattern, root) {
	let problems = fails(data, pattern, root);
	if (!problems) {
		return false
	}
	return problemsToIssues(problems)
}

/**
 * returns an array of problems if the data fails to satisfy 
 * the assertions in the given pattern, false otherwise
 * @param {any} data    The data to match
 * @param {any} pattern The pattern to match
 * @param {any} root    Root object for assertions, set to data by default
 * @return {Array|false} Array with problems if the pattern fails, false otherwise
 */
function fails(data, pattern, root, path='') {
	if (typeof root == 'undefined') {
		root = data;
	}
	let problems = [];
	if (pattern === Boolean) {
		if (typeof data != 'boolean' && !(data instanceof Boolean)) {
			problems.push(error('data is not a boolean', data, pattern, path));
		}		
	} else if (pattern === Number) {
		if (typeof data != 'number' && !(data instanceof Number)) {
			problems.push(error('data is not a number', data, pattern, path));
		}
	} else if (pattern === String) {
		if (typeof data != 'string' && !(data instanceof String)) {
			problems.push(error('data is not a string', data, pattern, path));
		}
		if (data == "") {
			problems.push(error('data is an empty string, which is not allowed', data, pattern, path));
		}
	} else if (pattern === Array) {
		if (!Array.isArray(data)) {
			problems.push(error('data is not an array', data, pattern, path));
		}
	} else if (pattern === Object) {
		if (!data || typeof data != 'object' || Array.isArray(data)) {
			problems.push(error('data is not an object', data, pattern, path));
		}
	} else if (pattern instanceof RegExp) {
    	if (Array.isArray(data)) {
			let index = data.findIndex((element,index) => fails(element,pattern,root,appendPath(path, index)));
            if (index>-1) {
            	problems.push(error('data['+index+'] does not match pattern', data[index], pattern, appendPath(path, index)));
            }
        } else if (typeof data == 'undefined') {
        	problems.push(error('data is undefined, should match pattern', data, pattern, path));
    	} else if (!pattern.test(data)) {
        	problems.push(error('data does not match pattern', data, pattern, path));
        }
    } else if (pattern instanceof Function) {
        let problem = pattern(data, root, path);
        if (problem) {
        	if (Array.isArray(problem)) {
        		problems = problems.concat(problem);
        	} else {
	        	problems.push(problem);
	        }
        }
    } else if (Array.isArray(pattern)) {
		if (!Array.isArray(data)) {
			problems.push(error('data is not an array',data,[],path));
		} else {
			for (let p of pattern) {
				for (let index of data.keys()) {
					let problem = fails(data[index], p, root, appendPath(path, index));
					if (Array.isArray(problem)) {
						problems = problems.concat(problem);
					} else if (problem) {
						problems.push(problem);
					}
				}
			}
		}
    } else if (pattern && typeof pattern == 'object') {
        if (Array.isArray(data)) {
            let index = data.findIndex((element,index) => fails(element,pattern,root,appendPath(path, index)));
            if (index>-1) {
            	problems.push(error('data['+index+'] does not match pattern', data[index], pattern, appendPath(path, index)));
            }
        } else if (!data || typeof data != 'object') {
        	problems.push(error('data is not an object, pattern is', data, pattern, path));
        } else {
        	if (data instanceof URLSearchParams) {
        		data = Object.fromEntries(data);
        	}
        	if (pattern instanceof Function) {
        		let result = fails(data, pattern, root, path);
	            if (result) {
	            	problems = problems.concat(result);
	            }
        	} else {
		        for (const [patternKey, subpattern] of Object.entries(pattern)) {
		            let result = fails(data[patternKey], subpattern, root, appendPath(path, patternKey));
		            if (result) {
		            	problems = problems.concat(result);
		            }
		        }
		    }
	    }
    } else {
    	if (pattern!=data) {
    		problems.push(error('data and pattern are not equal', data, pattern, path));
    	}
    }
    if (problems.length) {
    	return problems
    }
    return false
}

/**
 * Returns an object with message, found and expected properties
 */ 
function error(message, found, expected, path='', problems) {
	let pathParts = pathToArray(path);
	let result = {
		path,
		pathString: pathToString(pathParts),
		pathParts,
		message,
		found,
		expected
	};
	if (problems) {
		result.problems = problems;
	}
	return result
}

function warn(message, data, pattern, path) {
	console.warn('🅰️  Assert: '+path, message, pattern, data);
}

var assertApi = /*#__PURE__*/Object.freeze({
  __proto__: null,
  Optional: Optional,
  Recommended: Recommended,
  Required: Required,
  allOf: allOf,
  anyOf: anyOf,
  assert: assert,
  check: check,
  disable: disable,
  enable: enable,
  error: error,
  fails: fails,
  formatIssue: formatIssue,
  formatIssues: formatIssues,
  instanceOf: instanceOf,
  issues: issues,
  not: not,
  oneOf: oneOf,
  validEmail: validEmail,
  validURL: validURL,
  warn: warn
});

globalThis.assert = { ...assertApi };

const vocabulary = oldm$1.context();

function propertyValue(subject, iri) {
  const owner = subject?.graph ?? vocabulary;
  return subject?.[owner.propertyName(iri)]
}

const BASIC_CONTAINER = 'http://www.w3.org/ns/ldp#BasicContainer';
const SOLID_RESPONSE = Symbol.for('muze.metro-solid.response');

function ensureSlash$3(url) {
  return String(url).endsWith('/') ? String(url) : `${url}/`
}

function ids(value) {
  return from(oldm$1.many(value))
    .select(item => typeof item === 'string' ? item : item?.id)
    .where(Boolean)
    .toArray()
}

function solidApi(base, methods) {
  const linkedData = oldmmw();

  return new metro$1.API(metro$1.client(
    base,
    linkedData,
    metro$1.mw.thrower(),
    metro$1.mw.getdata({
      alwaysData: true,
      responseProperty: SOLID_RESPONSE
    })
  ), {
    create(url, body, options = {}) {
      const headers = new Headers(options.headers);
      if (!headers.has('If-None-Match')) {
        headers.set('If-None-Match', '*');
      }

      return this.put(String(url), {
        ...options,
        body,
        headers
      })
    },

    createContainer(url, options = {}) {
      const headers = new Headers(options.headers);
      if (!headers.has('If-None-Match')) {
        headers.set('If-None-Match', '*');
      }
      if (!headers.has('Link')) {
        headers.set('Link', `<${options.containerType ?? BASIC_CONTAINER}>; rel="type"`);
      }

      return this.put(ensureSlash$3(url), {
        ...options,
        body: options.body ?? '',
        headers
      })
    },

    async postToContainer(url, body, options = {}) {
      const result = await this.post(ensureSlash$3(url), {
        ...options,
        body,
        headers: new Headers(options.headers)
      });
      const response = result[SOLID_RESPONSE];
      return {
        response,
        location: response.headers.get('Location'),
        etag: response.headers.get('ETag')
      }
    },

    async contains(url, options = {}) {
      const headers = new Headers(options.headers);
      if (!headers.has('Accept')) {
        headers.set('Accept', 'text/turtle');
      }
      const result = await this.get(ensureSlash$3(url), {
        ...options,
        headers
      });
      const response = result[SOLID_RESPONSE];

      return from(oldm$1.many(propertyValue(result?.primary, 'http://www.w3.org/ns/ldp#contains')))
        .select(resource => {
          const id = typeof resource === 'string' ? resource : resource?.id;
          return { id, url: id, resource, response }
        })
        .where(entry => entry.id)
        .toArray()
    },

    async discoverProfile(webId, options = {}) {
      const headers = new Headers(options.headers);
      if (!headers.has('Accept')) {
        headers.set('Accept', 'text/turtle');
      }
      const webIdIssues = issues(webId, allOf(String, validURL));
      if (webIdIssues) {
        throw new TypeError(`metro-solid: webId must be a fully qualified URL: ${webIdIssues[0].message}`)
      }

      const subjectId = webId;
      const result = await this.get(subjectId, {
        ...options,
        headers
      });
      const profile = result?.primary;
      if (!profile?.id) {
        throw new Error(`metro-solid: WebID did not resolve to a profile subject: ${subjectId}`)
      }

      return profile
    },

    async discoverStorage(webId, options = {}) {
      const profile = await this.discoverProfile(webId, options);
      const storageUrls = [...new Set(from(ids(propertyValue(profile, 'http://www.w3.org/ns/pim/space#storage')))
        .select(ensureSlash$3)
        .toArray())];

      return from(storageUrls)
        .select(url => ({
          profile,
          id: url,
          url
        }))
        .toArray()
    },

    async discoverWebId(webId, options = {}) {
      const profile = await this.discoverProfile(webId, options);
      const storage = [...new Set(from(ids(propertyValue(profile, 'http://www.w3.org/ns/pim/space#storage')))
        .select(ensureSlash$3)
        .toArray())];

      return {
        webId,
        profile,
        storage,
        issuer: ids(propertyValue(profile, 'http://www.w3.org/ns/solid/terms#oidcIssuer'))[0] ?? null,
        inbox: ids(propertyValue(profile, 'http://www.w3.org/ns/ldp#inbox'))[0] ?? null
      }
    },

    ...methods,
    oldm: linkedData.context
  })
}

// Browser and test code share Metro's client class and credential stores.

globalThis.metro = {
  Client, client, response, oidcStore, isExpired, tokenStore, trace, solidApi
};

function httpUrl(input, base) {
  const url = new URL(input, base);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error(
      'solid-app-data: Use an HTTP or HTTPS URL without credentials.'
    );
  }
  return url.href;
}
function documentUrl(input) {
  const url = new URL(httpUrl(input));
  url.hash = '';
  return url.href;
}

const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const xsd = 'http://www.w3.org/2001/XMLSchema#';
const apps = 'https://vocab.muze.nl/solid-apps#';
const stateScope = 'urn:muze:solid-apps:state:';
const stateRoot = stateScope + 'root';
const named = (id) => ({ termType: 'NamedNode', id });
const literal = (value, type = xsd + 'string') => ({
  termType: 'Literal',
  value: String(value),
  datatype: named(type),
  language: ''
});
function rdfError(message) {
  return new Error('state-rdf: ' + message);
}
function quoted(value) {
  return (
    '"' +
    value.replace(/["\\\u0000-\u001f]/g, (character) => {
      if (character === '"' || character === '\\') {
        return '\\' + character;
      }
      return '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0');
    }) +
    '"'
  );
}
function termText(term) {
  if (term.termType === 'NamedNode') {
    return (
      '<' +
      term.id.replace(
        /[<>"{}|^`\\\u0000-\u0020]/g,
        (character) =>
          '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0')
      ) +
      '>'
    );
  }
  if (term.termType === 'BlankNode') {
    return '_:' + term.id;
  }
  const text = quoted(term.value);
  if (term.language) {
    return text + '@' + term.language;
  }
  return text + '^^' + termText(term.datatype);
}
const tripleText = (quad) =>
  [quad.subject, quad.predicate, quad.object].map(termText).join(' ') + ' .';
function sameTerm(left, right) {
  return Boolean(left && right && termText(left) === termText(right));
}

// Keep raw triples authoritative: OLDM's object writer preserves reachable
// cycles, but omits anonymous components not reached from a named subject.
// Compact spelling never changes these raw terms.
class StateGraph {
  constructor(text = '', base = stateRoot) {
    try {
      const parsed = oldm.turtleParser(text, base);
      this.quads = parsed.quads;
      this.prefixes = parsed.prefixes;
      this.base = base;
    }
    catch (error) {
      throw rdfError('Invalid Turtle. ' + error.message);
    }
  }
  clone() {
    const graph = new StateGraph('', this.base);
    graph.quads = structuredClone(this.quads);
    graph.prefixes = { ...this.prefixes };
    return graph;
  }
  assertWritable() {
    const forbidden = this.quads.find(
      (quad) => quad.object.datatype?.id === rdf + 'JSON'
    );
    if (forbidden) {
      throw rdfError(
        'Cannot write RDF JSON at ' +
          forbidden.predicate.id +
          '. This value is retained; resolve its representation before saving.'
      );
    }
  }
  write() {
    this.assertWritable();
    const bindings = new Map(Object.entries(this.prefixes));
    const defaults = { apps, state: stateScope, ...oldm.prefixes };
    for (const [prefix, namespace] of Object.entries(defaults)) {
      if ([...bindings.values()].includes(namespace)) {
        continue;
      }
      let alias = prefix;
      let suffix = 1;
      while (bindings.has(alias)) {
        alias = prefix + suffix++;
      }
      bindings.set(alias, namespace);
    }
    const entries = [...bindings].sort((a, b) => b[1].length - a[1].length);
    const used = new Set();
    const resource = (id) => {
      const reference = termText(named(oldm.relativeIRI(id, this.base)));
      const prefixed = oldm.turtlePrefixedIRI(id, entries);
      if (prefixed !== null && prefixed.length < reference.length) {
        used.add(prefixed.slice(0, prefixed.indexOf(':')));
        return prefixed;
      }
      return reference;
    };
    const object = (term) => {
      if (term.termType === 'NamedNode') {
        return resource(term.id);
      }
      if (term.termType === 'BlankNode' || term.language) {
        return termText(term);
      }
      const text = quoted(term.value);
      return text + '^^' + resource(term.datatype.id);
    };
    const subjects = new Map();
    const unique = new Map(this.quads.map((quad) => [tripleText(quad), quad]));
    for (const key of [...unique.keys()].sort()) {
      const quad = unique.get(key);
      const subject = object(quad.subject);
      if (!subjects.has(subject)) {
        subjects.set(subject, []);
      }
      const predicate =
        quad.predicate.id === rdf + 'type' ? 'a' : resource(quad.predicate.id);
      subjects.get(subject).push(predicate + ' ' + object(quad.object));
    }
    const statements = [...subjects].map(
      ([subject, properties]) =>
        subject + ' ' + properties.join(' ;\n    ') + ' .'
    );
    const declarations = [...used]
      .sort()
      .map(
        (prefix) =>
          '@prefix ' +
          prefix +
          ': ' +
          termText(named(bindings.get(prefix))) +
          ' .'
      );
    return (
      [
        '@base ' + termText(named(this.base)) + ' .',
        ...declarations,
        '',
        ...statements
      ].join('\n') + '\n'
    );
  }
  values(subject, predicate) {
    return this.quads
      .filter(
        (quad) =>
          sameTerm(quad.subject, subject) && quad.predicate.id === predicate
      )
      .map((quad) => quad.object)
      .filter(
        (term, index, terms) =>
          terms.findIndex((other) => sameTerm(other, term)) === index
      );
  }
  one(subject, predicate, kind, required = false) {
    const values = this.values(subject, predicate);
    if (!values.length && !required) {
      return undefined;
    }
    const term = values[0];
    const valid =
      kind === 'node'
        ? term && ['NamedNode', 'BlankNode'].includes(term.termType)
        : kind === 'iri'
          ? term?.termType === 'NamedNode'
          : term?.termType === 'Literal' &&
            !term.language &&
            term.datatype.id === xsd + kind;
    if (values.length !== 1 || !valid) {
      throw rdfError('Expected one ' + kind + ' value for ' + predicate + '.');
    }
    return term;
  }
  set(subject, predicate, value) {
    this.quads = this.quads.filter(
      (quad) =>
        !sameTerm(quad.subject, subject) || quad.predicate.id !== predicate
    );
    if (value !== undefined) {
      this.quads.push({ subject, predicate: named(predicate), object: value });
    }
  }
  add(subject, predicate, value) {
    if (
      !this.values(subject, predicate).some((term) => sameTerm(term, value))
    ) {
      this.quads.push({ subject, predicate: named(predicate), object: value });
    }
  }
  list(subject, predicate) {
    let node = this.one(subject, predicate, 'node', true);
    const nodes = [],
      values = [],
      seen = new Set();
    while (!sameTerm(node, named(rdf + 'nil'))) {
      const key = termText(node);
      if (seen.has(key) || seen.size >= 100) {
        throw rdfError('Workspace ordering is cyclic or exceeds 100 apps.');
      }
      seen.add(key);
      nodes.push(node);
      values.push(this.one(node, rdf + 'first', 'iri', true));
      node = this.one(node, rdf + 'rest', 'node', true);
    }
    return { nodes, values };
  }
}

// Exact isomorphism; blank labels and triple order are not graph identity.
// Bound ambiguous searches conservatively: inequality may cause review, never
// incorrectly acknowledge a remote change as our own accepted baseline.
function sameGraph(left, right, base = stateRoot) {
  if (left === right) {
    return true;
  }
  const a = new StateGraph(left, base).quads,
    b = new StateGraph(right, base).quads;
  const unique = (quads) => [
    ...new Map(quads.map((q) => [tripleText(q), q])).values()
  ];
  const source = unique(a),
    target = unique(b);
  if (source.length !== target.length) {
    return false;
  }
  const blanks = (quads) => [
    ...new Set(
      quads
        .flatMap((q) => [q.subject, q.object])
        .filter((term) => term.termType === 'BlankNode')
        .map((term) => term.id)
    )
  ];
  const first = blanks(source),
    second = blanks(target);
  if (first.length !== second.length) {
    return false;
  }
  const targetSet = new Set(target.map(tripleText));
  if (source.every((q) => targetSet.has(tripleText(q)))) {
    return true;
  }
  if (!first.length) {
    return source.every((q) => targetSet.has(tripleText(q)));
  }
  const signature = (quads, id) =>
    quads
      .filter(
        (q) =>
          (q.subject.termType === 'BlankNode' && q.subject.id === id) ||
          (q.object.termType === 'BlankNode' && q.object.id === id)
      )
      .map((q) =>
        [q.subject, q.predicate, q.object]
          .map((term) => {
            if (term.termType !== 'BlankNode') {
              return termText(term);
            }
            return term.id === id ? 'self' : 'blank';
          })
          .join(' ')
      )
      .sort()
      .join('\n');
  const groups = new Map();
  for (const id of second) {
    const key = signature(target, id);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(id);
  }
  const candidates = new Map(
    first.map((id) => [id, groups.get(signature(source, id)) || []])
  );
  first.sort((a, b) => candidates.get(a).length - candidates.get(b).length);
  const mapping = new Map(),
    used = new Set();
  let budget = 1000000;
  function search(index) {
    if (--budget < 0) {
      return false;
    }
    if (index === first.length) {
      return true;
    }
    const id = first[index];
    for (const candidate of candidates.get(id)) {
      if (used.has(candidate)) {
        continue;
      }
      mapping.set(id, candidate);
      used.add(candidate);
      const possible = source.every((q) => {
        if (--budget < 0) {
          return false;
        }
        if (
          [q.subject, q.object].some(
            (term) => term.termType === 'BlankNode' && !mapping.has(term.id)
          )
        ) {
          return true;
        }
        const mapped = (term) =>
          term.termType === 'BlankNode'
            ? { termType: 'BlankNode', id: mapping.get(term.id) }
            : term;
        return targetSet.has(
          tripleText({
            ...q,
            subject: mapped(q.subject),
            object: mapped(q.object)
          })
        );
      });
      if (possible && search(index + 1)) {
        return true;
      }
      mapping.delete(id);
      used.delete(candidate);
    }
    return false;
  }
  return search(0);
}

function ownedQuads(graph, scope) {
  const included = new Set(
    graph.quads.filter(
      (q) =>
        q.subject.termType === 'NamedNode' && q.subject.id.startsWith(scope)
    )
  );
  let size;
  do {
    size = included.size;
    const blanks = new Set(
      [...included]
        .filter((q) => q.object.termType === 'BlankNode')
        .map((q) => q.object.id)
    );
    for (const quad of graph.quads) {
      if (
        quad.subject.termType === 'BlankNode' &&
        blanks.has(quad.subject.id)
      ) {
        included.add(quad);
      }
    }
  } while (included.size !== size);
  return included;
}

// Metro 0.9.x does not expose structured token-endpoint errors. Classify only
// invalid_grant on a refresh request; network errors and access denial pass on.
function authorizationTransport(issuer, tokens, base) {
  return metro.client(base).with(async (request, next) => {
    const metadata = metro.oidcStore(issuer).get('openid_configuration');
    if (request.method !== 'POST' || request.url !== metadata?.token_endpoint) {
      return next(request);
    }
    const form = new URLSearchParams(await request.clone().text());
    const response = await next(request);
    if (form.get('grant_type') !== 'refresh_token' || response.status !== 400) {
      return response;
    }
    let problem;
    try {
      problem = await response.clone().json();
    }
    catch {
      return response;
    }
    if (problem?.error !== 'invalid_grant') {
      return response;
    }
    const current = tokens.get('refresh_token');
    const value = typeof current === 'object' ? current?.value : current;
    if (value === form.get('refresh_token')) {
      tokens.delete('refresh_token');
      tokens.delete('access_token');
    }
    const error = new Error('solid-app-data: Refresh authorization expired.');
    error.code = 'refresh_rejected';
    throw error;
  });
}

// The OIDC public scope option is fixed before lazy discovery. Decorate only
// the authorization request, after Metro has discovered provider capabilities.
function refreshAuthorizationUrl(input, issuer) {
  const url = new URL(input);
  const metadata = metro.oidcStore(issuer).get('openid_configuration');
  if (metadata?.scopes_supported?.includes('offline_access')) {
    const scopes = new Set((url.searchParams.get('scope') || '').split(' '));
    scopes.add('offline_access');
    url.searchParams.set('scope', [...scopes].join(' ').trim());
    url.searchParams.set('prompt', 'consent');
  }
  return url;
}

/**
 * Searches window.location.search for a code parameter. If not set and
 * window.location.hash is not empty, it will try to interpret the hash as a
 * query string. If a code param is found, it messages the opener with the code
 * and state. If not, it messages the opener with an error.
 *
 * The opener window must have a strict match with the origin of the popup page.
 */
function handleRedirect(origin = null) {
	let success = false;

	origin = origin || window.location.origin;

	let params = new URLSearchParams(window.location.search);
	if (!params.has('code') && !params.has('error') && window.location.hash) {
		let query = window.location.hash.substring(1);
		params = new URLSearchParams('?'+query);
	}

	let parent = (window.parent !== window) ? window.parent : window.opener;
	if (! parent) {
		console.error('No parent window found, cannot post authorization code (or error)');
	} else {
		let message;

		if (params.has('code')) {
			success = true;
			message = {
				authorization_code: params.get('code'),
				state: params.get('state'),
				iss: params.get('iss')
			};
		} else if (params.has('error')) {
			message = {
				error: params.get('error'),
				error_description: params.get('error_description'),
				state: params.get('state'),
				iss: params.get('iss')
			};
		} else {
			message = { error: 'Could not find an authorization_code' };
		}

		parent.postMessage(message, origin);
	}

	return success
}

/**
 * Opens a new window to the oauth2 authorization endpoint.
 * Returns a Promise, which resolves with the authorization response
 * { authorization_code, state, iss } when login was successful, or rejects
 * with an error if not, including when the user closes the popup. oauth2mw
 * checks the state and iss of that response.
 */
function authorizePopup(authorizationCodeURL, options = {}) {
	const url = new URL(authorizationCodeURL, window.location.href);
	const expectedState = url.searchParams.get('state');
	const redirectUri = url.searchParams.get('redirect_uri');
	const expectedOrigin = redirectUri ? new URL(redirectUri, window.location.href).origin : window.location.origin;

	return new Promise((resolve, reject) => {
		let settled = false;
		let closedWatcher = null;
		const cleanup = () => {
			settled = true;
			clearInterval(closedWatcher);
			if (typeof removeEventListener === 'function') {
				removeEventListener('message', handler);
			}
		};
		const handler = (event) => {
			if (event.origin && event.origin !== expectedOrigin) {
				return
			}
			if (event.data.authorization_code) {
				if (expectedState && event.data.state !== expectedState) {
					cleanup();
					reject('OAuth2 authorization state mismatch');
					return
				}
				cleanup();
				resolve({
					authorization_code: event.data.authorization_code,
					state: event.data.state,
					iss: event.data.iss
				});
			} else if (event.data.error) {
				if (expectedState && event.data.state && event.data.state !== expectedState) {
					cleanup();
					reject('OAuth2 authorization state mismatch');
					return
				}
				cleanup();
				reject(event.data.error_description || event.data.error);
			} else {
				cleanup();
				reject('Unknown authorization error');
			}
		};
		addEventListener('message', handler);
		const popup = options.popup || window.open(authorizationCodeURL);
		if (!popup || popup.closed) {
			cleanup();
			reject('OAuth2 popup was blocked');
			return
		}
		if (options.popup) {
			popup.location.href = authorizationCodeURL;
		}
		// Browsers do not report a closed window, so check for it. Without this
		// the promise never settles when the user closes the popup.
		if (!settled) {
			closedWatcher = setInterval(() => {
				if (popup.closed) {
					cleanup();
					reject('OAuth2 popup was closed');
				}
			}, POPUP_CLOSED_CHECK_MS);
		}
	})
}

const POPUP_CLOSED_CHECK_MS = 500;

function createSolidMetroClient(input, options = {}) {
  const providedClient = options.metroClient ?? options.metro ?? options.client;
  let metroClient = providedClient ?? input;

  if (!(metroClient instanceof metro$1.Client)) {
    metroClient = metro$1.client(metroClient);
  }

  // A provided Metro client is treated as already configured by default.
  // Pass configureMetro: true to explicitly add JSFS-Solid's middleware stack.
  if (providedClient && options.configureMetro !== true) {
    return metroClient
  }

  if (options.oidc !== false && oidc?.oidcmw && typeof metroClient?.with === 'function') {
    metroClient = metroClient.with(oidc.oidcmw(options));
  }

  if (options.oldm !== false && typeof oldmmw === 'function' && typeof metroClient?.with === 'function') {
    metroClient = metroClient.with(oldmmw(options));
  }

  return metroClient
}

function ensureSlash$2(value) {
  return String(value).endsWith('/') ? String(value) : `${value}/`
}

function isAbsoluteUrl(value) {
  return /^https?:\/\//i.test(String(value))
}

function normalizePath(path = '/') {
  const text = String(path || '/');
  if (isAbsoluteUrl(text)) {
    return text
  }

  const parts = [];
  for (const part of text.split('/')) {
    if (!part || part === '.') {
      continue
    }
    if (part === '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }

  return `/${parts.join('/')}`
}

function joinPath(base = '/', path = '/') {
  if (isAbsoluteUrl(path)) {
    return path
  }
  const basePath = normalizePath(base);
  const next = normalizePath(path);
  if (basePath === '/') {
    return next
  }
  if (next === '/') {
    return basePath
  }
  return normalizePath(`${basePath}/${next}`)
}

function resolveSolidUrl(rootUrl, basePath, path = '/') {
  if (isAbsoluteUrl(path)) {
    return path
  }
  const fullPath = joinPath(basePath, path).replace(/^\//, '');
  return new URL(fullPath, ensureSlash$2(rootUrl)).href
}

function pathFromUrl(rootUrl, resourceUrl) {
  const root = new URL(ensureSlash$2(rootUrl));
  const url = new URL(resourceUrl, root);
  if (url.origin === root.origin && url.pathname.startsWith(root.pathname)) {
    return `/${url.pathname.slice(root.pathname.length)}`.replace(/\/\//g, '/')
  }
  return url.pathname
}

function filename(pathOrUrl) {
  const text = isAbsoluteUrl(pathOrUrl) ? new URL(pathOrUrl).pathname : String(pathOrUrl);
  const clean = text.endsWith('/') ? text.slice(0, -1) : text;
  return clean.split('/').filter(Boolean).pop() ?? ''
}

function readContentType(response) {
  return response.headers.get('Content-Type') ?? 'application/octet-stream'
}

function isTextLike(type) {
  return /^text\//.test(type) || /\b(json|xml|javascript|turtle|ld\+json)\b/.test(type)
}

function isJsonLike(type) {
  return /\bjson\b|ld\+json/.test(type)
}

function many$1(value) {
  if (value == null) {
    return []
  }
  return Array.isArray(value) ? value : [value]
}

function ensureSlash$1(url) {
  return String(url).endsWith('/') ? String(url) : `${url}/`
}

function hasType(resource, type) {
  return many$1(resource?.a).includes(type)
}

class SolidAdapter {
  #rootUrl
  #basePath
  #metro
  #solid
  #options

  constructor(rootUrl, path = '/', options = {}) {
    if (typeof path === 'object' && path !== null) {
      options = path;
      path = options.path ?? '/';
    }

    if (!rootUrl && !options.rootUrl) {
      throw new TypeError('SolidAdapter: rootUrl is required')
    }

    const actualRootUrl = rootUrl ?? options.rootUrl;
    const metroClient = createSolidMetroClient(actualRootUrl, options);

    this.#rootUrl = String(actualRootUrl);
    this.#basePath = path;
    this.#metro = metroClient;
    this.#solid = options.solid ?? solidApi(metroClient);
    this.#options = options;
  }

  get name() {
    return 'SolidAdapter'
  }

  get rootUrl() {
    return this.#rootUrl
  }

  get metro() {
    return this.#metro
  }

  get solid() {
    return this.#solid
  }

  get path() {
    return this.#basePath
  }

  supportsWrite() {
    return true
  }

  supportsStreamingRead() {
    return false
  }

  supportsStreamingWrite() {
    return false
  }

  supportsDirectories() {
    return true
  }

  cd(path = '/') {
    return new SolidAdapter(this.#rootUrl, joinPath(this.#basePath, path), this.#options)
  }

  url(path = '/') {
    return resolveSolidUrl(this.#rootUrl, this.#basePath, path)
  }

  readStream() {
    throw new Error('SolidAdapter does not support streaming reads')
  }

  writeStream() {
    throw new Error('SolidAdapter does not support streaming writes')
  }

  async read(path = '/') {
    const url = this.url(path);
    const response = await this.#metro.get(url);
    const type = readContentType(response);

    const result = {
      type,
      name: filename(path),
      http: {
        headers: response.headers,
        status: response.status,
        url: response.url ?? url
      }
    };

    if (response.data) {
      result.data = response.data;
    }

    if (isJsonLike(type) && typeof response.json === 'function') {
      result.contents = await response.json();
    } else if (isTextLike(type) && typeof response.text === 'function') {
      result.contents = await response.text();
    } else if (typeof response.blob === 'function') {
      result.contents = await response.blob();
    } else {
      result.contents = response.body ?? response.data ?? null;
    }

    return result
  }

  async write(path, contents, metadata = {}) {
    const url = this.url(path);
    const headers = new Headers(metadata.headers);
    if (metadata.type && !headers.has('Content-Type')) {
      headers.set('Content-Type', metadata.type);
    }
    const response = await this.#metro.put(url, {
      body: contents,
      headers
    });

    return {
      type: metadata.type ?? headers.get('Content-Type'),
      name: filename(path),
      http: {
        headers: response.headers,
        status: response.status,
        url: response.url ?? url
      }
    }
  }

  async remove(path) {
    return this.#metro.delete(this.url(path))
  }

  async delete(path) {
    return this.remove(path)
  }

  async exists(path) {
    return this.#metro.head(this.url(path))
  }

  async list(path = '/') {
    const url = this.url(path);
    const entries = await this.#solid.contains(url);

    return entries.map(entry => {
      const resource = entry.resource;
      const entryUrl = isAbsoluteUrl(entry.id) ? entry.id : new URL(entry.id, url).href;
      const path = pathFromUrl(this.#rootUrl, entryUrl);
      const isContainer = hasType(resource, 'http://www.w3.org/ns/ldp#Container') || entryUrl.endsWith('/');

      return {
        filename: filename(entryUrl),
        path,
        url: entryUrl,
        type: isContainer ? 'folder' : 'file',
        resource
      }
    })
  }

  async mkdir(path = '/') {
    return this.#solid.createContainer(this.url(path))
  }

  async rmdir(path = '/') {
    return this.#metro.delete(ensureSlash$1(this.url(path)))
  }
}

// Finding the storage (Pod) a resource belongs to.
// Solid Protocol 0.11 §4.1: a storage is the root container of everything in
// it, and its root advertises Link rel="type" pim:Storage. Storages on one
// server use non-overlapping URI space, so an address inside a storage's root
// belongs to that storage.

const storageType = 'http://www.w3.org/ns/pim/space#Storage';

// Link header targets with a given relation, e.g. rel="type" or rel="acl".
function linkTargets(header, relation, base) {
  const targets = [];
  for (const match of (header || '').matchAll(/<([^>]+)>\s*((?:;[^,]*)?)/g)) {
    const rel = match[2].match(/;\s*rel\s*=\s*(?:"([^"]*)"|([^;\s]+))/i);
    const relations = (rel?.[1] || rel?.[2] || '').toLowerCase().split(/\s+/);
    if (relations.includes(relation)) {
      targets.push(new URL(match[1], base).href);
    }
  }
  return targets;
}

// The folder an address is in, or the folder itself: "https://pod/a/b.txt"
// and "https://pod/a/" both give "https://pod/a/".
function folderOf(url) {
  const folder = new URL(url);
  folder.hash = '';
  folder.search = '';
  if (!folder.pathname.endsWith('/')) {
    folder.pathname = folder.pathname.replace(/[^/]*$/, '');
  }
  return folder.href;
}

// Which of the given storage roots holds this address, or undefined.
function storageHolding(roots, url) {
  const address = new URL(url).href;
  return [...roots].find((root) => address.startsWith(root));
}

// The storage root a resource belongs to. The user's own storages are known
// from their profile (pim:storage); elsewhere this walks up the folders
// until one says it is a storage, as §4.1 describes for clients.
async function storageRoot({ storage = [], client }, url) {
  const own = storageHolding(storage, url);
  if (own) {
    return own;
  }
  let folder = folderOf(url);
  while (true) {
    const response = await client.head(folder);
    const types = linkTargets(response.headers.get('Link'), 'type', folder);
    if (types.includes(storageType)) {
      return folder;
    }
    if (new URL(folder).pathname === '/') {
      throw new Error(
        'solid-app-data: The storage this item belongs to was not found.'
      );
    }
    folder = new URL('../', folder).href;
  }
}

const prefixes = {
  vcard: 'http://www.w3.org/2006/vcard/ns#',
  foaf: 'http://xmlns.com/foaf/0.1/',
  schema: 'https://schema.org/',
  dcterms: 'http://purl.org/dc/terms/',
  pim: 'http://www.w3.org/ns/pim/space#',
  lm: 'https://purl.org/pdsinterop/link-metadata#',
  apps: 'https://vocab.muze.nl/solid-apps#'
};
const many = (value) =>
  value == null ? [] : Array.isArray(value) ? value : [value];
const valueAt = (subject, iri) =>
  subject?.[subject.graph?.propertyName(iri) ?? iri];
const idOf = (value) => value?.id ?? String(value ?? '');
function profileSubject(document, resource) {
  const subject = document.graph.get(resource);
  if (resource === document.url) {
    const topics = many(valueAt(subject, prefixes.foaf + 'primaryTopic'));
    const [topic] = topics;
    if (topics.length === 1 && topic instanceof oldm.NamedNode &&
        topic.id.startsWith(document.url + '#')) {
      return topic;
    }
  }
  return subject;
}

// Requests that may change a resource. Every other method only reads.
function isWrite(request) {
  return !['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase());
}

function requireOk(response) {
  if (response.status < 200 || response.status >= 300) {
    const error = new Error(
      response.status === 412
        ? 'This resource changed elsewhere. Reload before saving.'
        : `Request failed (${response.status}).`
    );
    error.status = response.status;
    throw error;
  }
  return response;
}
async function loadDocument(
  client,
  url,
  { allowMissing = false, redirect, cache } = {}
) {
  url = documentUrl(url);
  const response = await client.get(url, {
    ...(redirect ? { redirect } : {}),
    ...(cache ? { cache } : {}),
    headers: { Accept: 'text/turtle' }
  });
  if (allowMissing && response.status === 404) {
    return {
      url,
      missing: true,
      etag: null,
      acceptPatch: response.headers.get('Accept-Patch'),
      graph: oldm.context({ prefixes }).parse('', url, 'text/turtle')
    };
  }
  requireOk(response);
  const source = await response.text();
  return {
    url,
    missing: false,
    etag: response.headers.get('ETag'),
    acceptPatch: response.headers.get('Accept-Patch'),
    wacAllow: response.headers.get('WAC-Allow'),
    source,
    graph: oldm.context({ prefixes }).parse(source, url, 'text/turtle')
  };
}
async function copyDocument(document) {
  return {
    ...document,
    graph: oldm
      .context({ prefixes })
      .parse(await document.graph.write(), document.url, 'text/turtle')
  };
}
function documentError(code, message, cause) {
  const error = new Error('solid-app-data: ' + message, { cause });
  error.code = code;
  return error;
}
function strongETag(value) {
  // HTTP opaque tags exclude quotes and control characters; weak tags cannot
  // protect an If-Match write.
  return (
    typeof value === 'string' && /^"[\x21\x23-\x7e\x80-\xff]*"$/.test(value)
  );
}
async function documentForSave(client, document, options) {
  if (document.missing || strongETag(document.etag)) {
    return document;
  }
  if (document.source === undefined) {
    throw documentError(
      'validator_missing',
      'This server supplied no ETag. Safe editing requires a conditional write.'
    );
  }
  const remote = await loadDocument(client, document.url, options);
  if (!sameGraph(document.source, remote.source, document.url)) {
    throw documentError(
      'document_conflict',
      'This resource changed elsewhere. Review its current contents before saving.'
    );
  }
  if (!strongETag(remote.etag)) {
    if (options.unconditional) {
      // The user allowed unsafe writes for this Pod. The graph was compared
      // just now, but a change made elsewhere after that can be overwritten.
      return { ...document, etag: null };
    }
    throw documentError(
      'validator_missing',
      'Your Pod is not providing the version information needed for a safe save.'
    );
  }
  return { ...document, etag: remote.etag };
}
// options.unconditional: write without a version check when the Pod gives no
// ETag. Only pass it after the user agreed to unsafe writes.
async function saveDocument(client, document, options = {}) {
  document = await documentForSave(client, document, options);
  const source = await document.graph.write();
  const precondition = {};
  if (document.missing) {
    precondition['If-None-Match'] = '*';
  }
  else if (document.etag) {
    precondition['If-Match'] = document.etag;
  }
  let response;
  try {
    response = await client.put(document.url, {
      ...(options.redirect ? { redirect: options.redirect } : {}),
      body: source,
      headers: { 'Content-Type': 'text/turtle', ...precondition }
    });
  }
  catch (error) {
    if (error.code) {
      throw error;
    }
    throw documentError(
      'save_unconfirmed',
      'Could not confirm whether your Pod saved these changes.',
      error
    );
  }
  requireOk(response);
  return {
    ...document,
    source,
    missing: false,
    etag: response.headers.get('ETag')
  };
}
// Clear credentials through the public stores even after a disconnected reload.
// The remembered issuer is discovery metadata, never an authorization token.
function logoutAccount(webId, issuer) {
  if (!issuer) {
    issuer = localStorage.getItem('solid-apps.issuer:' + webId);
  }
  if (!issuer) {
    return;
  }
  const account = issuer + '|' + webId;
  const oauth = metro.tokenStore(account);
  for (const name of [
    'access_token',
    'refresh_token',
    'authorization_code',
    'code_verifier'
  ]) {
    oauth.tokens.delete(name);
  }
  oauth.state.delete();
  const identity = metro.oidcStore(account);
  for (const name of ['id_token', 'id_token_claims', 'pending_nonce']) {
    identity.set(name, null);
  }
}

async function connectSession(
  webId,
  popup,
  {
    interactive = true,
    onAuthenticationRequired,
    onProvider,
    onAuthenticationRestored = () => {}
  } = {}
) {
  webId = httpUrl(webId);
  let disconnectKey = 'solid-apps.disconnected:' + webId;
  let logoutKey = 'solid-apps.logout:' + webId;
  let logoutGeneration = localStorage.getItem(logoutKey);
  function requireConnected() {
    if (localStorage.getItem(disconnectKey) === 'true') {
      const error = new Error(
        'solid-app-data: Disconnected. Connect to resume Pod access.'
      );
      error.code = 'disconnected';
      throw error;
    }
  }
  requireConnected();
  const discovery = metro.solidApi(webId);
  let profile = await discovery.discoverWebId(webId);
  if (webId === documentUrl(webId) && !profile.issuer && !profile.storage.length) {
    const subject = profileSubject({ graph: profile.profile.graph, url: webId }, webId);
    if (subject && subject.id !== webId) {
      webId = subject.id;
      // Metro extracts the issuer, storage and inbox from the selected person.
      // Reuse the graph it just loaded for this same-document WebID.
      profile = await metro.solidApi(webId, {
        discoverProfile: () => subject
      }).discoverWebId(webId);
      disconnectKey = 'solid-apps.disconnected:' + webId;
      logoutKey = 'solid-apps.logout:' + webId;
      logoutGeneration = localStorage.getItem(logoutKey);
    }
  }
  requireConnected();
  localStorage.setItem('solid-apps.issuer:' + webId, profile.issuer || '');
  let authPopup = popup;
  let active = true;
  let operations = 0;
  let interactiveOperations = 0;
  const recoveryEnabled = typeof onAuthenticationRequired === 'function';
  let pendingAuthorization = null;
  let cancellationGeneration = 0;
  const base = profile.storage[0] || documentUrl(webId);
  const account = profile.issuer + '|' + webId;
  const oauth = metro.tokenStore(account);
  function signInRequired() {
    const error = new Error(
      'solid-app-data: Sign in again to continue. Your edits are retained.'
    );
    error.code = 'sign_in_required';
    return error;
  }
  function requireActive() {
    requireConnected();
    if (!active || localStorage.getItem(logoutKey) !== logoutGeneration) {
      throw new Error(
        'solid-app-data: This Solid session has been logged out.'
      );
    }
  }
  const options = {
    client: authorizationTransport(profile.issuer, oauth.tokens, base),
    configureMetro: true,
    issuer: profile.issuer,
    webid: webId,
    oidc: Boolean(profile.issuer),
    oldm: false,
    client_info: {
      client_name: 'Muze Solid Apps',
      redirect_uris: [new URL('../redirect.html', location.href).href]
    },
    authorize_callback: async (url, completion) => {
      requireActive();
      onProvider?.(profile.issuer);
      if (interactiveOperations === 0 && (operations > 0 || !interactive)) {
        onAuthenticationRequired?.({ pending: false });
        throw signInRequired();
      }
      if ((!authPopup || authPopup.closed) && recoveryEnabled) {
        authPopup = await new Promise((resolve, reject) => {
          pendingAuthorization = { resolve, reject, completion };
          onAuthenticationRequired({ pending: true });
        });
        pendingAuthorization = null;
        requireActive();
      }
      if (!authPopup || authPopup.closed) {
        authPopup = window.open('', '_blank', 'popup,width=520,height=720');
      }
      if (!authPopup || authPopup.closed) {
        throw new Error(
          'solid-app-data: Sign-in popup was blocked. Allow popups and retry.'
        );
      }
      const authorizationWindow = authPopup;
      try {
        return await authorizePopup(
          refreshAuthorizationUrl(url, profile.issuer),
          { popup: authorizationWindow }
        );
      }
      finally {
        authorizationWindow.close();
        if (authPopup === authorizationWindow) {
          authPopup = null;
        }
      }
    }
  };
  // Test ordinary Bearer login only for this issuer from the local preview.
  if (
    (profile.issuer === 'https://solid-01.muze.nl' ||
      profile.issuer === 'https://solid-01.muze.nl/') &&
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  ) {
    options.use_dpop = false;
  }
  function cancellationError() {
    const error = new Error(
      'solid-app-data: Sign-in cancelled. Your edits are retained.'
    );
    error.code = 'cancelled';
    return error;
  }
  // Storages where reads carry the login from the start, instead of first
  // being tried without it. They start as the user's own storages; another
  // storage is added once a read in it needed the login. Solid Protocol 0.11
  // §4.1: storages use non-overlapping URI space, so everything below such a
  // root is in that storage. The list belongs to this session: signing out
  // forgets it.
  const signedInStorages = new Set(profile.storage);
  // A read in this folder needed the login. The folder counts at once, so
  // the next read below it is not first tried without the login; the whole
  // storage follows when its root is found.
  function rememberSignedInStorage(url) {
    if (storageHolding(signedInStorages, url)) {
      return;
    }
    signedInStorages.add(folderOf(url));
    storageRoot({ client: signedInClient }, url)
      .then((root) => signedInStorages.add(root))
      .catch(() => {
        // The folder is still remembered; that is enough to go on with.
      });
  }
  // When a request carries the user's login (Solid-OIDC access token):
  // - 'writes': writes always carry it, so each write and its body are sent
  //   once. Reads carry it in a storage where the login is known to be
  //   needed (see signedInStorages) while the login is usable. Other reads
  //   carry it only after the server asks (401 or 403), so public reads
  //   elsewhere do not reveal who the user is.
  // - 'challenge': only after the server asks. Used for inbox notifications
  //   (Linked Data Notifications), whose senders need not sign in.
  // - 'always': every request carries it.
  // With askToSignIn false, a request that needs a new sign-in fails with
  // sign_in_required instead of asking the user.
  function sessionClient({ login = 'writes', askToSignIn = true } = {}) {
    return metro.client(base).with(async (request) => {
      // Only with a usable login: a read must not start a sign-in just
      // because its storage usually needs one. Without it, reads wait for
      // the server to ask, as elsewhere.
      const knownToNeedLogin = session.hasUsableAccessToken &&
        Boolean(storageHolding(signedInStorages, request.url));
      const sendsLogin = login === 'always' ||
        (login === 'writes' && (isWrite(request) || knownToNeedLogin));
      // Set when this request was first sent without the login and the
      // server asked for it (Solid Protocol 0.11 §2.1: 401; some Pods 403).
      let askedForLogin = false;
      const generation = cancellationGeneration;
      function requireCurrentAttempt() {
        requireActive();
        if (generation !== cancellationGeneration) {
          throw cancellationError();
        }
      }
      // Metro's authorization callback has no request cancellation context.
      // Scope this transport gate to the original request. A late token response
      // cannot dispatch its write after cancellation, or cancel a later retry.
      const transport = options.client.with(async (outgoing, next) => {
        requireCurrentAttempt();
        const response = await next(outgoing);
        if (
          outgoing.url === request.url &&
          !outgoing.headers.has('Authorization') &&
          [401, 403].includes(response.status)
        ) {
          askedForLogin = true;
        }
        const metadata = metro
          .oidcStore(profile.issuer)
          .get('openid_configuration');
        if (outgoing.url === metadata?.token_endpoint) {
          requireCurrentAttempt();
        }
        return response;
      });
      let completeAuthorization;
      let failAuthorization;
      const completion = new Promise((resolve, reject) => {
        completeAuthorization = resolve;
        failAuthorization = reject;
      });
      // Most requests have no waiting sign-in UI. Keep their failures owned by
      // the request, while allowing a pending sign-in command to join it.
      completion.catch(() => {});
      const authorized = createSolidMetroClient(base, {
        ...options,
        client: transport,
        authorize_callback: (url) => {
          if (!askToSignIn) {
            throw signInRequired();
          }
          return options.authorize_callback(url, completion);
        },
        force_authorization: sendsLogin
      });
      try {
        const response = await recoverRequest(request, (retry) =>
          authorized.fetch(retry)
        );
        completeAuthorization();
        if (login === 'writes' && askedForLogin && response.ok) {
          rememberSignedInStorage(request.url);
        }
        return response;
      }
      catch (error) {
        failAuthorization(error);
        throw error;
      }
    });
  }
  const client = sessionClient();
  const inboxClient = sessionClient({ login: 'challenge' });
  const signedInClient = sessionClient({ login: 'always', askToSignIn: false });
  async function recoverRequest(request, next) {
    requireActive();
    const retry = request.clone();
    try {
      const response = await next(request);
      if (response.ok && session.hasUsableAccessToken) {
        onAuthenticationRestored();
      }
      return response;
    }
    catch (error) {
      if (!['refresh_rejected', 'authorization_changed'].includes(error.code)) {
        throw error;
      }
      // The refresh failed before the authorized resource request was sent.
      // Retry this request once, preserving its body and conditional headers.
      requireActive();
      return next(retry);
    }
  }
  const session = {
    webId,
    profile: profile.profile,
    storage: profile.storage,
    issuer: profile.issuer,
    client,
    solid: metro.solidApi(client),
    // Send notifications to an inbox with this client: like reads, it adds
    // the login only when the inbox asks for it.
    inboxClient,
    // A WAC-Allow header describes the agent that sent the request (WAC
    // §6.1), so for an anonymous request it describes nobody in particular.
    // Use this for requests whose WAC-Allow decides what the user may do.
    // send(client) makes the request. It carries the login when that works
    // without asking the user to sign in. Otherwise it is sent as usual and
    // asUser is false: the response does not tell the user's own access.
    async sendAsUser(send) {
      // Fall back to session.client, so wrappers an app adds to it still apply.
      if (!profile.issuer) {
        // Without an issuer there is no login: requests are always the user's.
        return { result: await send(session.client), asUser: true };
      }
      if (session.hasStoredAuthorization) {
        try {
          return { result: await send(signedInClient), asUser: true };
        }
        catch (error) {
          if (error.code !== 'sign_in_required') {
            throw error;
          }
        }
      }
      return { result: await send(session.client), asUser: false };
    },
    preferencesUrl: idOf(
      many(valueAt(profile.profile, prefixes.pim + 'preferencesFile'))[0]
    ),
    get hasStoredAuthorization() {
      return Boolean(
        oauth.tokens.get('access_token') || oauth.tokens.get('refresh_token')
      );
    },
    get hasUsableAccessToken() {
      const token = oauth.tokens.get('access_token');
      return Boolean(token && !metro.isExpired(token));
    },
    get disconnected() {
      return localStorage.getItem(disconnectKey) === 'true';
    },
    disconnect() {
      localStorage.setItem(disconnectKey, 'true');
      session.cancelSignIn();
    },
    reconnect() {
      localStorage.removeItem(disconnectKey);
    },
    useSharedAuthorization() {
      if (
        session.disconnected ||
        !session.hasUsableAccessToken ||
        !pendingAuthorization
      ) {
        return false;
      }
      const error = new Error(
        'solid-app-data: Authorization renewed elsewhere.'
      );
      error.code = 'authorization_changed';
      pendingAuthorization.reject(error);
      pendingAuthorization = null;
      return true;
    },
    cancelSignIn() {
      cancellationGeneration += 1;
      pendingAuthorization?.reject(cancellationError());
      pendingAuthorization = null;
      authPopup?.close();
      authPopup = null;
    },
    async signIn(popup) {
      requireActive();
      authPopup = popup;
      if (pendingAuthorization) {
        const pending = pendingAuthorization;
        pending.resolve(popup);
        // The queued request already owns authorization and this popup. A
        // parallel probe can start a second OAuth flow in the same window.
        await pending.completion;
        if (!session.hasUsableAccessToken) {
          throw signInRequired();
        }
        return;
      }
      // A forced authorized GET validates renewal even for a public profile.
      // It does not reload app state or replay any application operation.
      return session.perform(async () => {
        const probe = sessionClient({ login: 'always' });
        requireOk(await probe.get(documentUrl(webId)));
      });
    },
    logout() {
      session.cancelSignIn();
      active = false;
      authPopup?.close();
      authPopup = null;
      if (!profile.issuer) {
        return;
      }
      logoutAccount(webId, profile.issuer);
    },
    async perform(operation, { interactive = true } = {}) {
      requireActive();
      operations += 1;
      if (interactive) {
        interactiveOperations += 1;
      }
      try {
        return await operation();
      }
      finally {
        operations -= 1;
        if (interactive) {
          interactiveOperations -= 1;
        }
        if (operations === 0) {
          authPopup?.close();
          authPopup = null;
        }
      }
    }
  };
  return session;
}

function accountAddress(input) {
  const address = String(input || '').trim();
  if (!address || /\s/.test(address)) {
    throw new Error('solid-app-data: Enter your WebID or your provider’s address.');
  }
  return httpUrl(address.includes('://') ? address : 'https://' + address);
}

async function authorizeProvider(issuer, popup, requireCurrent, onProvider) {
  const providerStore = metro.oidcStore(issuer);
  const metadata = providerStore.get('openid_configuration') ||
    await oidcDiscovery({ issuer });
  if (httpUrl(metadata.issuer) !== issuer) {
    throw new Error('solid-app-data: The provider returned a different issuer.');
  }
  requireCurrent();
  const redirect = new URL('../redirect.html', location.href).href;
  let registration = providerStore.get('client_info');
  if (!registration?.client_id || !registration.redirect_uris?.includes(redirect)) {
    if (!metadata.registration_endpoint) {
      throw new Error('solid-app-data: This provider cannot register Workbench.');
    }
    registration = await register({
      registration_endpoint: metadata.registration_endpoint,
      client: metro.client(),
      client_info: {
        client_name: 'Muze Solid Apps',
        redirect_uris: [redirect],
        token_endpoint_auth_method: 'none',
        response_types: ['code'],
        grant_types: ['authorization_code', 'refresh_token']
      }
    });
  }
  requireCurrent();
  providerStore.set('openid_configuration', metadata);
  providerStore.set('client_info', registration);
  const tokens = new Map();
  const state = new Map();
  const nonce = crypto.randomUUID();
  const probe = new URL('../redirect.html', location.href);
  probe.searchParams.set('solid-sign-in', nonce);
  let identity;
  const transport = metro.client(issuer).with(async (request, next) => {
    requireCurrent();
    if (request.url === probe.href) {
      // Finish Metro's authorization without sending a token to a resource.
      return metro.response(null, { status: 204 });
    }
    const response = await next(request);
    if (request.url === metadata.token_endpoint && response.ok) {
      identity = (await response.clone().json()).id_token;
    }
    return response;
  }).with(dpopmw({
    site: issuer, token_endpoint: metadata.token_endpoint,
    dpop_signing_alg_values_supported: metadata.dpop_signing_alg_values_supported
  }));
  const client = transport.with(oauth2mw({
    client: transport,
    tokens,
    state: {
      get: () => state.get('value'),
      set: (value) => state.set('value', value),
      has: () => state.has('value'),
      delete: () => state.delete('value')
    },
    force_authorization: true,
    oauth2_configuration: {
      client_id: registration.client_id,
      token_endpoint_auth_method: 'none',
      token_type: 'DPoP',
      grant_type: 'authorization_code',
      response_type: 'code',
      response_mode: 'query',
      authorization_endpoint: metadata.authorization_endpoint,
      token_endpoint: metadata.token_endpoint,
      redirect_uri: redirect,
      scope: 'openid webid',
      issuer,
      authorization_response_iss_parameter_supported:
        metadata.authorization_response_iss_parameter_supported,
      nonce
    },
    authorize_callback: (url) => {
      onProvider?.(issuer);
      return authorizePopup(refreshAuthorizationUrl(url, issuer), { popup });
    }
  }));
  await client.get(probe.href);
  requireCurrent();
  const response = await metro.client().get(metadata.jwks_uri);
  if (!response.ok) {
    throw new Error('solid-app-data: The provider’s signing keys are unavailable.');
  }
  const { claims } = await validateIdToken(identity, {
    issuer,
    client_id: registration.client_id,
    jwks: await response.json(),
    openid_configuration: metadata,
    nonce
  });
  const webId = httpUrl(claims.webid || claims.sub);
  requireCurrent();
  return { webId, tokens, identity, claims };
}

const { BlankNode, Collection } = oldm$1;

function emptyGraph({
  context = oldm$1.context(), url = `urn:uuid:${globalThis.crypto.randomUUID()}`,
  prefixes = {}, baseURI = url.split('#')[0]
} = {}) {
  const graph = new oldm$1.Graph([], url, 'text/turtle', prefixes, context);
  graph.baseURI = baseURI;
  return graph
}

function parseGraph(turtle, { url, prefixes = {}, baseURI } = {}) {
  if (typeof turtle !== 'string') {
    throw new TypeError('solid-workspace: expected Turtle text')
  }
  const graph = oldm$1.context({ prefixes }).parse(turtle, url, 'text/turtle');
  if (baseURI !== undefined) {
    graph.baseURI = baseURI;
  }
  return graph
}

// A detached native graph captures an admitted save or a tentative replica merge.
// Only the workspace publishes it into the live context after I/O succeeds.
function copyGraph(source, options = {}) {
  if (!(source instanceof oldm$1.Graph)) {
    throw new TypeError('solid-workspace: expected an OLDM Graph')
  }
  const graph = emptyGraph({
    url: source.url,
    prefixes: source.prefixDeclarations(),
    ...options,
    baseURI: options.baseURI ?? source.baseURI
  });
  importGraph(graph, source);
  return graph
}

function mergeGraphs(sources, { baseURI = sources[0]?.baseURI, prefixes: preferredPrefixes = {} } = {}) {
  const prefixes = {};
  for (const source of sources) {
    for (const [prefix, iri] of Object.entries(source.prefixDeclarations())) {
      if (!Object.hasOwn(prefixes, prefix)) {
        prefixes[prefix] = iri;
      }
    }
  }
  Object.assign(prefixes, preferredPrefixes);
  const graph = emptyGraph({ prefixes, baseURI });
  for (const source of sources) {
    importGraph(graph, source);
  }
  return graph
}

function importGraph(graph, source) {
  const copied = new WeakMap();
  for (const subject of source.data) {
    writeSubjectToGraph({ graph, subject, copied });
  }
}

function isObject(value) {
  return Boolean(value && typeof value === 'object'
    && !Array.isArray(value) && !isPrimitiveWrapper(value))
}

function valueKey(value) {
  if (value instanceof Collection) return `list:${JSON.stringify(sortObject(value))}`
  if (isPrimitiveWrapper(value)) {
    return `literal:${JSON.stringify(sortObject(primitiveWrapperData(value)))}`
  }

  if (isObject(value)) {
    return value.id ? `id:${value.id}` : `json:${JSON.stringify(sortObject(value))}`
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return `literal:${JSON.stringify({ value })}`
  }

  return `${typeof value}:${String(value)}`
}

function sortObject(value, seen = new Map()) {
  if (isPrimitiveWrapper(value)) return { literal: primitiveWrapperData(value) }
  if (!value || typeof value !== 'object') return value
  if (seen.has(value)) return { reference: seen.get(value) }
  seen.set(value, value.id ?? seen.size);
  if (Array.isArray(value)) {
    const items = Array.from(value, item => sortObject(item, seen));
    return value instanceof Collection ? { list: items } : items
  }
  return Object.fromEntries(Object.entries(value)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => [key, sortObject(item, seen)]))
}

function isPrimitiveWrapper(value) {
  return value instanceof String || value instanceof Number || value instanceof Boolean
}

function primitiveWrapperData(value) {
  const data = {
    value: value.type ? String(value) : value.valueOf()
  };

  for (const [key, item] of Object.entries(value)) {
    if (!/^\d+$/.test(key)) {
      if (key === 'language' && !item) {
        continue
      }
      if (value instanceof String && key === 'type' && item === 'http://www.w3.org/2001/XMLSchema#string') {
        continue
      }
      data[key] = item;
    }
  }

  return data
}

function writeSubjectToGraph({
  graph, subject, id = subject.id, copied = new WeakMap(), replace = false
}) {
  if (copied.has(subject)) {
    return copied.get(subject)
  }
  const node = id ? graph.addNamedNode(id) : new BlankNode(graph);
  copied.set(subject, node);
  for (const [predicate, value] of Object.entries(subject)) {
    if (predicate === 'id') {
      continue
    }
    const name = predicate === 'a'
      ? 'a' : subject.graph?.fullURI(predicate) ?? predicate;
    const imported = graphValueFromObjectValue({ graph, value, copied, replace });
    if (replace || (Array.isArray(value) && value.length === 0)) {
      graph.set(node, name, imported);
    }
    else {
      graph.add(node, name, imported);
    }
  }
  return node
}

function graphValueFromObjectValue({ graph, value, copied, replace = false }) {
  if (value instanceof String || value instanceof Number) {
    return oldm$1.literal(value)
  }
  if (value instanceof Boolean) {
    return Object.assign(new Boolean(value.valueOf()), value)
  }
  if (value instanceof Collection) {
    if (copied.has(value)) {
      return copied.get(value)
    }
    const list = new Collection(graph);
    copied.set(value, list);
    for (const item of value) {
      list.push(graphValueFromObjectValue({
        graph, value: item, copied, replace
      }));
    }
    return list
  }
  if (Array.isArray(value)) {
    return value.map(item => graphValueFromObjectValue({
      graph, value: item, copied, replace
    }))
  }
  if (isObject(value)) {
    if (value.id || value instanceof BlankNode) {
      return writeSubjectToGraph({ graph, subject: value, copied, replace })
    }
    throw new TypeError(
      'solid-workspace: RDF objects need an id or an OLDM BlankNode; '
      + 'encode application literals explicitly'
    )
  }
  return value
}

const modified = 'http://purl.org/dc/terms/modified';
const deleted = 'https://purl.org/pdsinterop/link-metadata#deleted';

function isDeleted(subject, context = subject.graph ?? oldm$1.context()) {
  return Object.hasOwn(subject, deleted)
    || Object.hasOwn(subject, context.propertyName(deleted))
}

// Keep the subject and its facts: deletion invalidates them for normal views,
// but does not destroy the data needed for undo. Return a rollback for failed I/O.
function markDeleted(subject, now = new Date().toISOString()) {
  const context = subject.graph ?? oldm$1.context();
  const keys = new Set([deleted, modified,
    context.propertyName(deleted), context.propertyName(modified)]);
  const previous = Object.entries(subject)
    .filter(([key]) => keys.has(key));

  function clear() {
    for (const key of Object.keys(subject)) {
      if (keys.has(key)) {
        delete subject[key];
      }
    }
  }

  clear();
  subject[context.propertyName(deleted)] = 'Deleted by the user';
  subject[context.propertyName(modified)] = now;

  return () => {
    clear();
    for (const [key, value] of previous) {
      subject[key] = value;
    }
  }
}

// Ownership and scalar policy are explicit; no application vocabulary belongs here.
function mergeReplicas(graphs, {
  scalarPredicates = [], ownedPredicates = [], baseURI, prefixes
} = {}) {
  const copies = graphs.map(graph => copyGraph(graph));
  const snapshots = copies.map(context => {
    const subjects = new Map();
    visit(context.subjects, subject => {
      if (subject.id) {
        subjects.set(subject.id, { subject, context });
      }
    });
    return subjects
  });
  const owners = editOwners(snapshots, ownedPredicates);
  const versions = new Map();
  for (const subjects of snapshots) {
    const groups = new Map();
    for (const [id, candidate] of subjects) {
      const root = editRoot(id, owners);
      if (!groups.has(root)) {
        groups.set(root, new Map());
      }
      groups.get(root).set(id, candidate);
    }
    for (const [root, members] of groups) {
      const candidates = versions.get(root) ?? [];
      candidates.push({ root: subjects.get(root), members });
      versions.set(root, candidates);
    }
  }
  const scalars = new Set([modified, deleted, ...scalarPredicates]);
  for (const candidates of versions.values()) {
    const dated = candidates.filter(candidate => timestamp(candidate.root) != null);
    if (dated.length === 0) {
      continue
    }
    dated.sort((left, right) => timestamp(left.root) - timestamp(right.root)
      || Number(isDeleted(left.root.subject, left.root.context))
      - Number(isDeleted(right.root.subject, right.root.context))
      || revisionKey(left, scalars).localeCompare(revisionKey(right, scalars)));
    const winner = dated.at(-1);
    // Capture before modifying any candidate, including the winning graph.
    const selected = new Map([...winner.members].map(([id, member]) => [
      id, Object.entries(member.subject)
        .map(([key, value]) => [predicateIRI(key, member), value])
        .filter(([iri]) => scalars.has(iri))
    ]));
    for (const candidate of candidates) {
      for (const [id, member] of candidate.members) {
        for (const key of Object.keys(member.subject)) {
          if (scalars.has(predicateIRI(key, member))) {
            delete member.subject[key];
          }
        }
        for (const [iri, value] of selected.get(id) ?? []) {
          member.subject[member.context.propertyName(iri)] = value;
        }
      }
    }
  }
  importAnonymousValuesOnce(copies);
  return mergeGraphs(copies, { baseURI, prefixes })
}

// A blank node has no identity outside the graph it was parsed from, so the
// same anonymous value read from two replicas would otherwise be imported
// twice, and again on every later sync. Identical anonymous values of one
// subject and predicate state the same fact (RDF 1.1 Semantics, simple
// entailment), so each is imported once. Different values are all kept.
function importAnonymousValuesOnce(copies) {
  const seen = new Map();
  const visited = new Set();
  for (const context of copies) {
    visit(context.subjects, subject => {
      if (!subject.id || visited.has(subject)) {
        return
      }
      visited.add(subject);
      for (const [key, value] of Object.entries(subject)) {
        // An RDF list is one ordered value, not a set of anonymous values.
        if (key === 'id' || value instanceof oldm$1.Collection) {
          continue
        }
        const items = values(value);
        if (!items.some(item => item instanceof oldm$1.BlankNode)) {
          continue
        }
        const factKey = subject.id + '\n' + predicateIRI(key, { context });
        if (!seen.has(factKey)) {
          seen.set(factKey, new Set());
        }
        const known = seen.get(factKey);
        const kept = items.filter(item => {
          if (!(item instanceof oldm$1.BlankNode)) {
            return true
          }
          const identity = anonymousKey(item, context);
          if (known.has(identity)) {
            return false
          }
          known.add(identity);
          return true
        });
        if (kept.length !== items.length) {
          subject[key] = Array.isArray(value) ? kept : kept[0];
        }
      }
    });
  }
}

// Compare anonymous values by full predicate IRIs, so replicas using different
// prefixes for the same vocabulary still match.
function anonymousKey(node, context, path = new Set()) {
  if (path.has(node)) {
    return 'cycle'
  }
  path.add(node);
  const entries = Object.entries(node)
    .map(([key, value]) => [
      predicateIRI(key, { context }),
      values(value)
        .map(item => item instanceof oldm$1.BlankNode
          ? anonymousKey(item, context, path)
          : valueKey(item))
        .sort()
    ])
    .sort(([left], [right]) => left.localeCompare(right));
  path.delete(node);
  return JSON.stringify(entries)
}

function editOwners(snapshots, predicates) {
  const owners = new Map();
  for (const subjects of snapshots) {
    for (const [id, candidate] of subjects) {
      for (const predicate of predicates) {
        for (const child of values(field(candidate, predicate))) {
          // rdf:nil represents an empty Collection, not a shared owned subject.
          if (child?.id === 'http://www.w3.org/1999/02/22-rdf-syntax-ns#nil') {
            continue
          }
          if (!(child instanceof oldm$1.NamedNode)) {
            throw new TypeError('solid-workspace: owned links must reference named subjects')
          }
          const parent = owners.get(child.id);
          if (parent && parent !== id) {
            throw new Error(`solid-workspace: multiple owners for ${child.id}`)
          }
          owners.set(child.id, id);
        }
      }
    }
  }
  return owners
}

function editRoot(id, owners) {
  const visited = new Set();
  while (owners.has(id)) {
    if (visited.has(id)) {
      throw new Error(`solid-workspace: ownership cycle at ${id}`)
    }
    visited.add(id);
    id = owners.get(id);
  }
  return id
}

function revisionKey(candidate, scalars) {
  return JSON.stringify([...candidate.members].sort(([a], [b]) => a.localeCompare(b))
    .map(([id, member]) => [id, scalarKey(member, scalars)]))
}

function values(value) {
  return Array.isArray(value) ? value : value == null ? [] : [value]
}

function predicateIRI(key, { context }) {
  if (key === 'id') return key
  return key === 'a' ? 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type' : context.fullURI(key)
}

function field(candidate, iri) {
  if (!candidate) {
    return undefined
  }
  return Object.entries(candidate.subject).find(([key]) => predicateIRI(key, candidate) === iri)?.[1]
}

function timestamp(candidate) {
  const times = values(field(candidate, modified)).map(value => Date.parse(String(value))).filter(Number.isFinite);
  return times.length ? Math.max(...times) : null
}

function scalarKey(candidate, scalars) {
  return JSON.stringify([...scalars].sort().map(iri => {
    const value = field(candidate, iri);
    return valueKey(value)
  }))
}

function visit(value, fn, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || value instanceof String || value instanceof Number || value instanceof Boolean || seen.has(value)) return
  seen.add(value);
  fn(value);
  for (const item of Object.values(value)) visit(item, fn, seen);
}

function collection(options = {}) {
  return {
    kind: 'collection',
    ...options
  }
}

class WorkspaceCollection {
  constructor(workspace, name, descriptor = {}) {
    check(descriptor, Object, 'solid-workspace: collection descriptor must be an object', TypeError);
    check(descriptor.sources, Optional(Array), 'solid-workspace: collection sources must be an array', TypeError);

    this.workspace = workspace;
    this.name = name;
    this.descriptor = descriptor;
  }

  list() {
    const className = this.descriptor.shape?.for;
    return from(this.workspace.sourceSubjects(this.descriptor.sources))
      .where(object => !isDeleted(object))
      .where(object => !this.workspace.recordFor(object)?.deleted)
      .where(object => !className || oldm$1.many(object.a).includes(className))
      .toArray()
  }

  get(id) {
    return this.list().find(object => object.id === id) ?? null
  }

  async create(object = {}, options = {}) {
    const createIn = options.createIn ?? this.descriptor.createIn;
    if (!createIn) {
      throw new Error(`solid-workspace: collection ${this.name} needs createIn to create objects`)
    }

    let data = { ...object };
    if (this.descriptor.shape?.applyDefaults) {
      data = this.descriptor.shape.applyDefaults(object);
    }

    if (this.descriptor.shape) {
      this.descriptor.shape.assert(data, {
        message: `solid-workspace: ${this.name} object does not match its shape`
      });
    }

    return this.workspace.createIn(createIn, data, {
      ...options,
      save: options.save ?? false
    })
  }

  update(object, changes = {}) {
    if (changes.id != null && changes.id !== object.id) {
      throw new Error('solid-workspace: an update cannot change subject identity')
    }
    if (!this.workspace.recordFor(object)) {
      throw new Error('solid-workspace: cannot update a detached subject')
    }
    return writeSubjectToGraph({
      graph: object.graph, subject: changes, id: object.id, replace: true
    })
  }

  delete(object, options = {}) {
    return this.workspace.delete(object, options)
  }

  save(object, options = {}) {
    return this.workspace.save(object, options)
  }

  saveAll() {
    const className = this.descriptor.shape?.for;
    const subjects = this.workspace.sourceSubjects(this.descriptor.sources)
      .filter(object => !className || oldm$1.many(object.a).includes(className));
    return this.workspace.saveAll(subjects)
  }
}

function resource(idOrOptions, options = {}) {
  let config = { ...idOrOptions };
  if (typeof idOrOptions === 'string') {
    config = { ...options, id: idOrOptions };
  }

  if (!config.id) {
    throw new TypeError('solid-workspace: resource id is required')
  }

  if (!config.local && !config.remote) {
    throw new TypeError('solid-workspace: resource() needs a local or remote replica')
  }

  if (config.local) {
    assertWorkspaceSource(config.local, 'local');
  }
  if (config.remote) {
    assertWorkspaceSource(config.remote, 'remote');
  }

  return Object.freeze({
    ...config,
    workspacePart: 'resource',
    type: config.type ?? 'replicated-resource',
    id: String(config.id)
  })
}

const solid = {
  resource(url, options = {}) {
    return source('resource', url, {
      type: 'solid-resource',
      ...options
    })
  },
  container(url, options = {}) {
    return source('container', ensureSlash(url), {
      type: 'solid-container',
      ...options
    })
  },
  client(client, options = {}) {
    if (!client) {
      throw new TypeError('solid-workspace: solid client is required')
    }

    return Object.freeze({
      ...options,
      workspacePart: 'client',
      type: options.type ?? 'solid-api-client',
      client
    })
  }
};

const graph = {
  resource(options = {}) {
    return graphResource(options)
  }
};

// Owns configured sources, replica associations and reference resolution.
// Registration does not load graphs or change persistence status.
class WorkspaceSources {
  #sourceById
  #resourceById
  #sourcePatterns

  constructor() {
    this.sources = [];
    this.resources = [];
    this.#sourceById = new Map();
    this.#resourceById = new Map();
    this.#sourcePatterns = new Map();
  }

  add(sourceOrSources) {
    const selected = Array.isArray(sourceOrSources)
      ? sourceOrSources : [sourceOrSources];
    // Validate the complete batch before changing the registry.
    const sources = normalizeSources(selected);
    for (const source of sources) {
      const index = this.sources.findIndex(item => item.id === source.id);
      if (index >= 0) {
        this.sources[index] = source;
      }
      else {
        this.sources.push(source);
      }
      this.#sourceById.set(source.id, source);
      this.#sourcePatterns.set(source.id, source.id);
    }
    return sources
  }

  addResource(part) {
    if (part?.workspacePart !== 'resource') {
      throw new TypeError('solid-workspace: addResource() expects a resource() workspace part')
    }

    const existing = this.#resourceById.get(part.id);
    let current = {
      id: part.id,
      type: part.type ?? 'replicated-resource',
      local: null,
      remote: null
    };
    if (existing) {
      current = { ...existing };
    }

    current.baseURI = part.baseURI ?? current.baseURI;
    current.prefixes = part.prefixes ?? current.prefixes;
    current.scalarPredicates = part.scalarPredicates ?? current.scalarPredicates ?? [];
    current.ownedPredicates = part.ownedPredicates ?? current.ownedPredicates ?? [];

    let remoteSource = current.remote;
    if (part.remote) {
      remoteSource = resourceReplicaSource(part.remote, {
        resource: current,
        replica: 'remote'
      });
    }

    let localSource = current.local;
    if (part.local) {
      localSource = resourceReplicaSource(part.local, {
        resource: current,
        replica: 'local',
        syncTo: remoteSource?.id
      });
    }
    else if (current.local && remoteSource) {
      localSource = resourceReplicaSource(current.local, {
        resource: current,
        replica: 'local',
        syncTo: remoteSource.id
      });
    }

    if (localSource) {
      current.local = this.add(localSource)[0];
    }
    if (remoteSource) {
      current.remote = this.add(remoteSource)[0];
    }

    const index = this.resources.findIndex(item => item.id === current.id);
    if (index >= 0) {
      this.resources[index] = current;
    }
    else {
      this.resources.push(current);
    }
    this.#resourceById.set(current.id, current);
    this.#sourcePatterns.set(current.id, (current.local ?? current.remote).id);

    return current
  }

  isResource(value) {
    return Boolean(value?.workspacePart === 'resource'
      || (typeof value === 'string' && this.#resourceById.has(value)))
  }

  sourceIds(sources) {
    return new Set(sources.map(source => (
      this.#sourcePatterns.get(source?.id ?? source) ?? source?.id ?? source
    )))
  }

  resolveSources(sources = this.sources) {
    const selected = Array.isArray(sources) ? sources : [sources];
    return selected.map(source => this.resolveSource(source))
  }

  resolveSource(sourceOrId) {
    if (!sourceOrId) {
      throw new TypeError('solid-workspace: source is required')
    }

    if (typeof sourceOrId === 'string') {
      const descriptor = this.#sourceById.get(sourceOrId);
      if (!descriptor) {
        throw new Error(`solid-workspace: unknown source ${sourceOrId}`)
      }
      return descriptor
    }

    return sourceOrId
  }

  resolveResource(resourceOrId) {
    if (!resourceOrId) {
      throw new TypeError('solid-workspace: resource is required')
    }

    if (typeof resourceOrId === 'string') {
      const logicalResource = this.#resourceById.get(resourceOrId);
      if (!logicalResource) {
        throw new Error(`solid-workspace: unknown resource ${resourceOrId}`)
      }
      return logicalResource
    }

    if (resourceOrId.workspacePart === 'resource') {
      return this.#resourceById.get(resourceOrId.id) ?? resourceOrId
    }

    return resourceOrId
  }

  resolveCreateSource(sourceOrResourceOrId) {
    if (this.isResource(sourceOrResourceOrId)) {
      const logicalResource = this.resolveResource(sourceOrResourceOrId);
      if (!logicalResource.local) {
        throw new Error(`solid-workspace: resource ${logicalResource.id} needs a local replica for local-first writes`)
      }
      return logicalResource.local
    }

    return this.resolveSource(sourceOrResourceOrId)
  }
}

function graphResource(options = {}) {
  check(options, Object, 'solid-workspace: graph resource options must be an object', TypeError);
  if (!options.id) {
    throw new TypeError('solid-workspace: graph resource id is required')
  }
  if (!options.url) {
    throw new TypeError('solid-workspace: graph resource url is required')
  }
  if (typeof options.load !== 'function') {
    throw new TypeError('solid-workspace: graph resource load() is required')
  }

  return Object.freeze({
    ...options,
    workspacePart: 'source',
    kind: 'resource',
    type: options.type ?? 'graph-resource',
    readOnly: Boolean(options.readOnly),
    shape: options.shape ?? null,
    options: options.options ?? {},
    writeOptions: options.writeOptions,
    id: options.id,
    url: String(options.url)
  })
}

function source(kind, url, options) {
  if (!url) {
    throw new TypeError('solid-workspace: source url is required')
  }

  return Object.freeze({
    ...options,
    workspacePart: 'source',
    kind,
    type: options.type ?? kind,
    id: options.id ?? String(url),
    url: String(url),
    readOnly: Boolean(options.readOnly),
    shape: options.shape ?? null,
    options: options.options ?? {}
  })
}

function assertWorkspaceSource(descriptor, role = 'source') {
  if (descriptor?.workspacePart !== 'source') {
    throw new TypeError(`solid-workspace: resource ${role} replica must be a source from a factory`)
  }
}

function resourceReplicaSource(descriptor, { resource, replica, syncTo } = {}) {
  assertWorkspaceSource(descriptor, replica);

  return Object.freeze({
    ...descriptor,
    baseURI: resource.baseURI ?? descriptor.baseURI,
    prefixes: resource.prefixes ?? descriptor.prefixes,
    logicalResource: resource.id,
    replica,
    syncTo: syncTo ?? descriptor.syncTo
  })
}

function normalizeSources(sources) {
  check(sources, Array, 'solid-workspace: sources must be an array', TypeError);

  return sources.map(descriptor => {
    check(descriptor, {
      kind: oneOf('resource', 'container')
    }, 'solid-workspace: sources must be solid.resource() or solid.container() descriptors', TypeError);

    return descriptor
  })
}

function ensureSlash(url) {
  return String(url).endsWith('/') ? String(url) : `${url}/`
}

function resourceSources(logicalResource) {
  return [logicalResource.local, logicalResource.remote].filter(Boolean)
}

function recordSourceId(record) {
  return record.source?.parent?.id ?? record.source?.id ?? null
}

// Owns the association between installed OLDM graphs and source metadata.
// Transport and replica policy never modify the graph/source indexes directly.
class WorkingGraphs {
  #graphSources
  #records
  #objects

  constructor(context) {
    this.context = context;
    this.#graphSources = new Map();
    this.#records = [];
    this.#objects = new WeakMap();
  }

  graph(source) {
    return this.context.graph(source.url) ?? null
  }

  snapshot(url) {
    return copyGraph(this.context.graph(url))
  }

  replaceSource(descriptor) {
    for (const [url, owner] of this.#graphSources) {
      if (recordSourceId({ source: owner }) === descriptor.id) {
        const source = owner.parent
          ? { ...owner, parent: descriptor, readOnly: descriptor.readOnly }
          : descriptor;
        this.#graphSources.set(url, source);
      }
    }
    for (const record of this.#records) {
      const source = this.#graphSources.get(record.sourceUrl);
      if (source) {
        record.source = source;
        record.sourceId = recordSourceId(record);
        record.readOnly = Boolean(source.readOnly);
      }
    }
  }

  installGraph(source, snapshot) {
    const options = {
      context: this.context,
      url: source.url,
      baseURI: source.baseURI,
      prefixes: { ...snapshot?.prefixDeclarations(), ...source.prefixes }
    };
    const graph = snapshot ? copyGraph(snapshot, options) : emptyGraph({
      ...options, prefixes: source.prefixes
    });
    this.context.addGraph(graph);
    this.#graphSources.set(graph.url, source);
    this.refreshGraphRecords(graph, source);
    return graph
  }

  refreshGraphRecords(graph, source) {
    const retained = new Map(this.#records
      .filter(record => record.sourceUrl === graph.url)
      .map(record => [record.object, record]));
    this.#records = this.#records.filter(record => record.sourceUrl !== graph.url);
    this.#objects = new WeakMap();
    for (const record of this.#records) {
      this.#objects.set(record.object, record);
    }
    for (const object of graph.data) {
      if (Object.keys(object).length > 1) {
        const record = retained.get(object);
        if (record) {
          record.source = source;
          this.#records.push(record);
          this.#objects.set(object, record);
        }
        else {
          this.track(object, {
            source, sourceUrl: graph.url, data: graph, status: 'loaded'
          });
        }
      }
    }
  }

  clearSourceGraphs(source) {
    for (const [url, owner] of this.#graphSources) {
      if (recordSourceId({ source: owner }) === source.id) {
        this.installGraph(owner, null);
        this.#graphSources.delete(url);
      }
    }
  }

  recordFor(object) {
    const graph = object?.graph;
    if (!graph || this.context.graph(graph.url) !== graph) {
      return null
    }
    const source = this.#graphSources.get(graph.url);
    if (!source || graph.get(object.id) !== object) {
      return null
    }
    return this.#objects.get(object) ?? this.track(object, {
      source, sourceUrl: graph.url, data: graph, status: 'loaded'
    })
  }

  track(object, options = {}) {
    check(object, Object, 'solid-workspace: can only track object values', TypeError);

    const record = {
      object,
      source: options.source ?? null,
      sourceId: recordSourceId(options),
      sourceUrl: options.sourceUrl ?? options.source?.url ?? object.id ?? null,
      data: options.data ?? null,
      response: options.response ?? null,
      status: options.status ?? 'loaded',
      readOnly: Boolean(options.readOnly ?? options.source?.readOnly),
      created: Boolean(options.created),
      deleted: Boolean(options.deleted),
      error: null
    };

    this.#records.push(record);
    this.#objects.set(object, record);
    return record
  }

  sourcesOf(object, predicate, value) {
    let graphs;
    if (arguments.length < 3) {
      graphs = this.context.sources(object, predicate);
    }
    else {
      graphs = this.context.sources(object, predicate, value);
    }
    return graphs.map(graph => ({
      sourceUrl: graph.url,
      source: this.#graphSources.get(graph.url) ?? null,
      record: this.#records.find(record => (
        record.sourceUrl === graph.url && record.object.id === object.id
      )) ?? null
    }))
  }

  subjects(ids) {
    const subjects = [];
    for (const [url, source] of this.#graphSources) {
      if (ids.size === 0 || ids.has(recordSourceId({ source }))) {
        const graph = this.context.graph(url);
        for (const object of graph.data) {
          if (Object.keys(object).length > 1) {
            subjects.push(object);
          }
        }
      }
    }
    return subjects
  }

  create(descriptor, object) {
    let source = descriptor;
    if (descriptor.kind === 'container') {
      source = {
        ...descriptor,
        kind: 'resource',
        url: `urn:solid-workspace:new:${globalThis.crypto.randomUUID()}`,
        parent: descriptor,
        createContainer: descriptor.url
      };
    }
    let graph = this.context.graph(source.url);
    if (!graph) {
      graph = this.installGraph(source, null);
    }
    const node = writeSubjectToGraph({
      graph,
      subject: object,
      id: object.id ?? `urn:uuid:${globalThis.crypto.randomUUID()}`
    });
    this.refreshGraphRecords(graph, source);
    const record = this.#objects.get(node) ?? this.track(node, {
      source, sourceUrl: graph.url, data: graph
    });
    record.status = 'new';
    record.created = true;
    return node
  }

  relocate(record, location) {
    const previous = record.source;
    const source = { ...previous, url: location };
    delete source.createContainer;
    const graph = this.context.graph(previous.url);
    this.installGraph(previous, null);
    this.#graphSources.delete(previous.url);
    graph.url = source.url;
    graph.baseURI = source.url.split('#')[0];
    this.context.addGraph(graph);
    this.#graphSources.set(source.url, source);
    record.source = source;
    record.sourceUrl = source.url;
    this.#records.push(record);
    this.#objects.set(record.object, record);
  }
}

function updateRecordStatus(record, status) {
  record.status = status.status;
  record.error = status.error ?? null;
  record.response = status.response ?? record.response;
  return statusFor(record, status)
}

function statusFor(record, status = {}) {
  return {
    object: record.object,
    sourceUrl: record.sourceUrl,
    source: record.source,
    ...status
  }
}

function sourceStatus(source, status = {}) {
  return {
    id: source.id,
    type: source.type ?? source.kind ?? 'source',
    url: source.url ?? null,
    local: Boolean(source.local),
    logicalResource: source.logicalResource ?? null,
    replica: source.replica ?? null,
    state: status.state ?? 'idle',
    error: status.error ?? null,
    syncPending: Boolean(status.syncPending),
    pendingFrom: oldm$1.many(status.pendingFrom)
  }
}

function workspaceState(status) {
  const states = Object.values(status.sources).map(status => status.state);

  if (states.length === 0) {
    return 'idle'
  }

  if (states.some(state => state === 'ready' || state === 'sync-pending')) {
    return 'ready'
  }

  if (states.some(state => state === 'opening' || state === 'syncing')) {
    return 'opening'
  }

  return 'error'
}

function resourceState(status, logicalResource) {
  const states = resourceSources(logicalResource)
    .map(source => status.sources[source.id]?.state)
    .filter(Boolean);

  if (states.length === 0) {
    return 'idle'
  }

  if (states.some(state => state === 'sync-pending')) {
    return 'sync-pending'
  }

  if (states.some(state => state === 'ready')) {
    return 'ready'
  }

  if (states.some(state => state === 'opening' || state === 'syncing')) {
    return 'opening'
  }

  return states[0] ?? 'idle'
}

function sourceFailureState(error) {
  const status = errorStatus(error);

  if (status === 401 || status === 403) {
    return 'auth-needed'
  }

  if (!status) {
    return 'offline'
  }

  return 'error'
}

function errorStatus(error) {
  return error?.status ?? error?.cause?.status
}

class WorkspaceStatus {
  constructor() {
    this.value = { state: 'idle', error: null, sources: {}, resources: {} };
  }

  source(descriptor, status = {}) {
    const source = descriptor?.parent ?? descriptor;

    if (!source?.id) {
      return null
    }

    const current = this.value?.sources?.[source.id] ?? {};
    const next = sourceStatus(source, {
      ...current,
      ...status
    });
    this.value.sources[source.id] = next;
    return next
  }

  resource(logicalResource, status = {}) {
    if (!logicalResource?.id) {
      return null
    }

    const current = this.value?.resources?.[logicalResource.id] ?? {};
    const next = {
      id: logicalResource.id,
      type: logicalResource.type ?? 'replicated-resource',
      local: logicalResource.local?.id ?? null,
      remote: logicalResource.remote?.id ?? null,
      state: status.state ?? current.state ?? 'idle',
      error: Object.hasOwn(status, 'error') ? status.error : current.error ?? null
    };
    this.value.resources[logicalResource.id] = next;
    return next
  }

  pending(from, targets) {
    for (const source of targets) {
      const current = this.value.sources[source.id] ?? sourceStatus(source, { state: 'idle' });
      let state = 'sync-pending';
      if (current.state === 'opening' || current.state === 'syncing') {
        state = current.state;
      }

      this.source(source, {
        ...current,
        state,
        syncPending: true,
        pendingFrom: [...new Set([
          ...oldm$1.many(current.pendingFrom),
          ...oldm$1.many(from)
        ])]
      });
    }

    return this
  }

  clearPending(source) {
    const current = this.value.sources[source.id] ?? sourceStatus(source, { state: 'idle' });
    let state = current.state;
    if (current.state === 'sync-pending') {
      state = 'ready';
    }

    this.source(source, {
      ...current,
      state,
      syncPending: false,
      pendingFrom: []
    });
    return this
  }
}

// Translates native graph reads/writes to source adapters or the Solid client.
// It does not publish working graphs or decide replica/save state transitions.
class SourceIO {
  constructor(solid, workspace) {
    this.solid = solid;
    // Forward the existing adapter context; transport never reads its state.
    this.workspace = workspace;
  }

  contains(source) {
    assertSolidClient(this.solid);
    return this.solid.contains(source.url, source.options)
  }

  async read(source, options = {}) {
    if (source.kind !== 'resource') {
      throw new Error('solid-workspace: graphs can only be loaded from resource sources')
    }

    if (typeof source.load === 'function') {
      const turtle = await source.load({
        source, workspace: this.workspace, ...options.readOptions
      });
      return parseGraph(turtle, source)
    }

    assertSolidClient(this.solid);
    try {
      const response = await this.solid.get(source.url, requestOptions({
        ...source.options,
        ...options.readOptions
      }));

      if (response instanceof oldm$1.Graph) {
        return copyGraph(response, { url: source.url })
      }
      return parseGraph(response, source)
    }
    catch (error) {
      const status = errorStatus(error);
      if (status === 404 || status === 410) {
        return emptyGraph(source)
      }
      throw error
    }
  }

  async write(source, snapshot, options = {}) {
    if (typeof source.save === 'function') {
      const result = await source.save(await this.serialize(source, snapshot), {
        source,
        workspace: this.workspace,
        ...options
      });
      if (result?.ok === false) {
        throw result.error ?? new Error('solid-workspace: source save failed', { cause: result })
      }
      return result
    }

    assertSolidClient(this.solid);
    const response = await this.solid.put(source.url, bodyOptions(await this.serialize(source, snapshot), writeOptions(source, options)));
    assertWriteSucceeded(response);
    return response
  }

  async create(source, snapshot, options = {}) {
    assertSolidClient(this.solid);
    const turtle = await this.serialize(source, snapshot);
    const request = writeOptions(source, options);
    const response = source.createContainer
      ? await this.solid.postToContainer(source.createContainer, turtle, request)
      : await this.solid.create(source.url, turtle, request);
    assertWriteSucceeded(response);
    return response
  }

  serialize(source, snapshot) {
    const output = source.prefixes ? copyGraph(snapshot, {
      prefixes: { ...snapshot.prefixDeclarations(), ...source.prefixes }
    }) : snapshot;
    return output.write()
  }

  async remove(url, options = {}) {
    assertSolidClient(this.solid);
    const response = await this.solid.delete(url, requestOptions(options));
    assertWriteSucceeded(response);
    return response
  }
}

function assertWriteSucceeded(response) {
  if (response?.ok === false) {
    throw new Error(
      `solid-workspace: remote save failed (${response.status})`,
      { cause: response }
    )
  }
}

function assertSolidClient(solid) {
  if (!solid) {
    throw new TypeError('solid-workspace: a Solid API client is required for Solid sources')
  }
}

function writeOptions(source, options) {
  const headers = new Headers(source?.writeOptions?.headers);
  for (const [key, value] of new Headers(options?.headers)) {
    headers.set(key, value);
  }
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'text/turtle');
  }

  return {
    ...source?.writeOptions,
    ...options,
    headers
  }
}

function requestOptions(options = {}) {
  return {
    ...options,
    headers: new Headers(options.headers)
  }
}

function bodyOptions(body, options = {}) {
  return {
    ...options,
    body,
    headers: new Headers(options.headers)
  }
}

// A failed operation must not poison the next one. Admission advances the
// revision synchronously, before a save waits behind any in-flight operation.
class ResourceOperations {
  #operations
  #revisions

  constructor() {
    this.#operations = new Map();
    this.#revisions = new Map();
  }

  admit(key) {
    this.#revisions.set(key, this.revision(key) + 1);
  }

  revision(key) {
    return this.#revisions.get(key) ?? 0
  }

  sequence(key, operation) {
    const previous = this.#operations.get(key) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    this.#operations.set(key, current);
    current.finally(() => {
      if (this.#operations.get(key) === current) {
        this.#operations.delete(key);
      }
    }).catch(() => {});
    return current
  }
}

class ReplicaSync {
  constructor({ graphs, io, state, operations }) {
    this.graphs = graphs;
    this.io = io;
    this.state = state;
    this.operations = operations;
  }

  open(resource, options = {}) {
    return this.operations.sequence(resource.id, () => this.openReplica(resource, options))
  }

  sync(resource, options = {}) {
    return this.operations.sequence(resource.id, () => this.syncReplica(resource, options))
  }

  async openReplica(logicalResource, options) {
    const revision = this.operations.revision(logicalResource.id);
    const sources = resourceSources(logicalResource);
    const loaded = [];
    const failures = [];
    this.state.value.state = 'opening';
    this.state.value.error = null;
    this.state.resource(logicalResource, { state: 'opening', error: null });

    for (const source of sources) {
      this.state.source(source, { state: 'opening', error: null });
      try {
        const snapshot = await this.io.read(source, options);
        loaded.push({ source, snapshot });
        this.state.source(source, { state: 'ready', error: null });
      }
      catch (error) {
        failures.push({ source, error });
        this.state.source(source, { state: sourceFailureState(error), error });
      }
    }

    const isCurrent = () => this.operations.revision(logicalResource.id) === revision;
    const local = loaded.find(entry => entry.source === logicalResource.local);
    const remote = loaded.find(entry => entry.source === logicalResource.remote);
    if (isCurrent() && local && remote) {
      try {
        local.snapshot = mergeReplicas([local.snapshot, remote.snapshot], logicalResource);
        await this.io.write(local.source, local.snapshot, options.writeOptions);
      }
      catch (error) {
        failures.push({ source: local.source, error });
        this.state.source(local.source, { state: sourceFailureState(error), error });
      }
    }
    // A save admitted during a read owns the newer working value. Its queued
    // commit follows this open; publishing the read now would undo that edit.
    if (isCurrent()) {
      for (const { source, snapshot } of loaded) {
        if (failures.some(failure => failure.source === source)) {
          continue
        }
        this.graphs.installGraph(source, snapshot);
      }
    }
    this.state.value.lastOpen = { resource: logicalResource, sources, loaded, failures };
    this.state.value.state = workspaceState(this.state.value);
    this.state.value.error = failures[0]?.error ?? null;
    this.state.resource(logicalResource, {
      state: failures.some(failure => failure.source === logicalResource.local) ? 'error' : resourceState(this.state.value, logicalResource),
      error: failures[0]?.error ?? null
    });
    if (options.throwOnError && failures.length) {
      throw failures[0].error
    }
  }

  async syncReplica(logicalResource, options = {}) {
    const localSource = logicalResource.local;
    const remoteSource = logicalResource.remote;
    if (!localSource || !remoteSource) {
      throw new Error(`solid-workspace: resource ${logicalResource.id} needs local and remote replicas to sync`)
    }
    if (remoteSource.readOnly) {
      throw new Error(`solid-workspace: source ${remoteSource.id} is read-only`)
    }

    const revision = this.operations.revision(logicalResource.id);
    const isCurrent = () => this.operations.revision(logicalResource.id) === revision;
    this.state.resource(logicalResource, { state: 'syncing', error: null });
    this.state.source(remoteSource, { state: 'syncing', error: null });
    let activeSource = remoteSource;
    let snapshot;
    let localSaved = false;
    try {
      const remoteGraph = await this.io.read(remoteSource, options);
      if (!isCurrent()) {
        return this.pendingReplica(logicalResource)
      }
      snapshot = mergeReplicas([
        remoteGraph,
        this.graphs.graph(localSource)
      ], logicalResource);

      activeSource = localSource;
      await this.io.write(localSource, snapshot, options.localWriteOptions ?? options.writeOptions);
      localSaved = true;
      this.state.source(localSource, { state: 'ready', error: null });
      if (!isCurrent()) {
        return this.pendingReplica(logicalResource)
      }

      activeSource = remoteSource;
      const response = await this.io.write(remoteSource, snapshot, options.writeOptions);
      if (!isCurrent()) {
        return this.pendingReplica(logicalResource)
      }
      this.publishReplica(localSource, snapshot);
      this.publishReplica(remoteSource, snapshot);
      this.state.clearPending(remoteSource);
      this.state.resource(logicalResource, { state: 'ready', error: null });
      return { ok: true, status: 'synced', resource: logicalResource, source: remoteSource, sourceUrl: remoteSource.url, graph: snapshot, response }
    }
    catch (error) {
      // A failed remote write still leaves the merged local resource usable.
      if (localSaved && isCurrent()) {
        this.publishReplica(localSource, snapshot);
      }
      this.pendingReplica(logicalResource);
      this.state.source(activeSource, { state: sourceFailureState(error), error });
      this.state.resource(logicalResource, {
        state: activeSource === localSource ? 'error' : 'sync-pending', error
      });
      return { ok: false, status: this.state.value.sources[activeSource.id].state, resource: logicalResource, source: activeSource, sourceUrl: activeSource.url, localSaved, error }
    }
  }

  publishReplica(source, snapshot) {
    this.graphs.installGraph(source, snapshot);
    this.state.source(source, { state: 'ready', error: null });
  }

  pendingReplica(logicalResource) {
    this.state.pending(logicalResource.local.id, [logicalResource.remote]);
    this.state.source(logicalResource.remote, { state: 'sync-pending' });
    this.state.resource(logicalResource, { state: 'sync-pending', error: null });
    return { ok: true, status: 'sync-pending', resource: logicalResource }
  }
}

// Admission, validation, save/delete outcomes and rollback for working subjects.
// All writes share operation ordering with replica open/sync.
class WorkspaceWrites {
  constructor({ sources, graphs, io, state, operations }) {
    this.sources = sources;
    this.graphs = graphs;
    this.io = io;
    this.state = state;
    this.operations = operations;
  }

  async createIn(sourceOrId, object, options = {}) {
    const descriptor = this.sources.resolveCreateSource(sourceOrId);

    if (descriptor.readOnly) {
      throw new Error(`solid-workspace: source ${descriptor.id} is read-only`)
    }

    object = this.graphs.create(descriptor, object);

    if (options.save === false) {
      return object
    }

    const result = await this.save(object, options);
    if (!result.ok) {
      throw result.error ?? new Error(`solid-workspace: create failed: ${result.status}`, { cause: result })
    }
    return object
  }

  save(object, options = {}) {
    const record = this.graphs.recordFor(object);
    if (!record) {
      return Promise.reject(new Error('solid-workspace: cannot save an object that is not tracked by this workspace'))
    }
    if (record.source.logicalResource) {
      record.deleted = isDeleted(object);
    }
    const key = record.source.logicalResource ?? record.source.id;
    this.operations.admit(key);
    const snapshot = this.graphs.snapshot(record.sourceUrl);
    return this.operations.sequence(key, () => this.saveRecord(record, options, snapshot))
  }

  async saveRecord(record, options, snapshot) {
    const issues = validateRecord(record);
    if (issues) {
      return updateRecordStatus(record, {
        ok: false,
        status: 'validation_failed',
        issues
      })
    }

    if (record.readOnly) {
      return updateRecordStatus(record, {
        ok: false,
        status: 'read_only',
        error: new Error(`solid-workspace: source ${record.source?.id ?? record.sourceUrl} is read-only`)
      })
    }

    try {
      if (typeof record.source?.save === 'function') {
        const response = await this.io.write(record.source, snapshot, options);
        record.sourceUrl = record.source.url;
        record.created = false;
        this.state.source(record.source, { state: 'ready', error: null });
        const syncTo = options.syncTo ?? record.source.syncTo;
        if (syncTo) {
          this.state.pending(record.source.id, this.sources.resolveSources(syncTo));
        }
        return updateRecordStatus(record, {
          ok: true,
          status: record.deleted ? 'deleted' : 'saved',
          response
        })
      }

      if (record.deleted) {
        const response = await this.io.remove(record.sourceUrl, options);
        this.graphs.installGraph(record.source, null);
        this.state.source(record.source, { state: 'ready', error: null });
        return updateRecordStatus(record, { ok: true, status: 'deleted', response })
      }

      const source = { ...record.source, url: record.sourceUrl };
      const response = record.created
        ? await this.io.create(source, snapshot, options)
        : await this.io.write(source, snapshot, options);
      const created = record.created;
      if (record.source.createContainer && response.location) {
        this.graphs.relocate(record, response.location);
      }
      record.created = false;
      this.state.source(record.source, { state: 'ready', error: null });
      return updateRecordStatus(record, {
        ok: true, status: created ? 'created' : 'saved', response
      })
    }
    catch (error) {
      this.state.source(record.source, {
        state: sourceFailureState(error),
        error
      });
      return updateRecordStatus(record, { ok: false, status: 'error', error })
    }
  }

  async delete(object, options = {}) {
    const record = this.graphs.recordFor(object);

    if (!record) {
      throw new Error('solid-workspace: cannot delete an object that is not tracked by this workspace')
    }

    if (record.readOnly) {
      return statusFor(record, {
        ok: false,
        status: 'read_only',
        error: new Error('solid-workspace: source is read-only')
      })
    }
    const wasDeleted = record.deleted;
    const rollback = record.source.logicalResource ? markDeleted(object) : null;
    record.deleted = true;
    if (options.save === false) {
      record.status = 'deleted_pending';
      return statusFor(record, { ok: true, status: record.status })
    }

    const result = await this.save(object, options);
    if (!result.ok) {
      record.deleted = wasDeleted;
      rollback?.();
    }
    return result
  }

  async saveAll(records) {
    const statuses = [];

    for (const recordOrObject of records) {
      const object = recordOrObject?.object ?? recordOrObject;
      statuses.push(await this.save(object));
    }

    const failures = statuses.filter(status => !status.ok);

    if (failures.length > 0) {
      const error = new Error('solid-workspace: saveAll failed', {
        cause: {
          failures
        }
      });
      error.statuses = statuses;
      throw error
    }

    return statuses
  }
}

function validateRecord(record) {
  if (record.source.shape) {
    return record.source.shape.fails(record.object)
  }
  return false
}

function workspace(options = {}) {
  return new SolidWorkspace(options)
}

class SolidWorkspace {
  #sources
  #graphs
  #io
  #state
  #replicas
  #writes

  constructor(options = {}) {
    check(options, Object, 'solid-workspace: workspace options must be an object', TypeError);
    this.#sources = new WorkspaceSources();
    this.#graphs = new WorkingGraphs(options.context ?? oldm$1.context(options));
    this.#state = new WorkspaceStatus();
    this.#io = new SourceIO(options.solid, this);
    const dependencies = {
      graphs: this.#graphs,
      io: this.#io,
      state: this.#state,
      operations: new ResourceOperations()
    };
    this.#replicas = new ReplicaSync(dependencies);
    this.#writes = new WorkspaceWrites({ ...dependencies, sources: this.#sources });
    if (options.sources) {
      this.addSource(options.sources);
    }
    if (options.resources) {
      this.add(options.resources);
    }
    this.collections = Object.fromEntries(
      Object.entries(options.collections ?? {}).map(([name, descriptor]) => [
        name,
        new WorkspaceCollection(this, name, descriptor)
      ])
    );
  }

  get context() {
    return this.#graphs.context
  }

  get status() {
    return this.#state.value
  }

  get sources() {
    return this.#sources.sources
  }

  get resources() {
    return this.#sources.resources
  }

  get solid() {
    return this.#io.solid
  }


  add(part) {
    if (Array.isArray(part)) {
      for (const item of part) {
        this.add(item);
      }
      return this
    }

    if (part?.workspacePart === 'source') {
      this.addSource(part);
      return this
    }

    if (part?.workspacePart === 'resource') {
      this.addResource(part);
      return this
    }

    if (part?.workspacePart === 'client') {
      this.setClient(part.client);
      return this
    }

    throw new TypeError('solid-workspace: add() expects a workspace part from a factory')
  }

  addSource(sourceOrSources) {
    const sources = this.#sources.add(sourceOrSources);
    for (const source of sources) {
      this.#acceptSource(source);
    }
    return sources.length === 1 ? sources[0] : sources
  }

  #acceptSource(source) {
    this.#graphs.replaceSource(source);
    this.#state.source(source, this.status.sources[source.id] ?? { state: 'idle' });
  }

  addResource(part) {
    const resource = this.#sources.addResource(part);
    for (const source of resourceSources(resource)) {
      this.#acceptSource(source);
    }
    this.#state.resource(resource);
    return resource
  }

  setClient(client) {
    this.#io.solid = client;
    return this
  }

  async open(options = {}) {
    if (this.#sources.isResource(options)) {
      return this.openResource(options)
    }

    if (isOpenAllOptions(options) && this.resources.length > 0) {
      const resourceSourceIds = new Set(this.resources.flatMap(item => (
        resourceSources(item).map(source => source.id)
      )));
      for (const item of this.resources) {
        await this.openResource(item, options);
      }
      const directSources = this.sources.filter(source => !resourceSourceIds.has(source.id));
      if (directSources.length > 0) {
        await this.load({
          ...options,
          sources: directSources,
          throwOnError: options.throwOnError ?? false
        });
      }
      return this
    }

    if (Array.isArray(options) && options.some(item => this.#sources.isResource(item))) {
      for (const item of options) {
        if (this.#sources.isResource(item)) {
          await this.openResource(item);
        }
        else {
          await this.load({ sources: item, throwOnError: false });
        }
      }
      return this
    }

    if (options?.resources) {
      const resources = Array.isArray(options.resources) ? options.resources : [options.resources];
      for (const item of resources) {
        await this.openResource(item, options);
      }
      return this
    }

    if (
      typeof options === 'string'
      || Array.isArray(options)
      || options?.workspacePart === 'source'
    ) {
      return this.load({ sources: options, throwOnError: false })
    }

    return this.load({
      throwOnError: false,
      ...options
    })
  }

  async openResource(resourceOrId, options = {}) {
    const resource = this.#sources.resolveResource(resourceOrId);
    await this.#replicas.open(resource, options);
    return this
  }

  async load(options = {}) {
    const sources = this.#sources.resolveSources(options.sources ?? this.sources);
    const failures = [];
    const loaded = [];
    const throwOnError = options.throwOnError ?? true;

    this.status.state = 'opening';
    this.status.error = null;

    for (const source of sources) {
      try {
        loaded.push(await this.loadSource(source));
      }
      catch (error) {
        failures.push({ source, error });
        if (throwOnError) {
          this.status.state = 'error';
          this.status.error = error;
          throw error
        }
      }
    }

    this.status.lastOpen = { sources, loaded, failures };
    this.status.state = workspaceState(this.status);
    this.status.error = failures[0]?.error ?? null;
    return this
  }

  async loadSource(sourceOrId) {
    const descriptor = this.#sources.resolveSource(sourceOrId);
    this.#state.source(descriptor, { state: 'opening', error: null });

    try {
      if (descriptor.kind === 'container') {
        const entries = await this.#io.contains(descriptor);
        this.#graphs.clearSourceGraphs(descriptor);

        for (const entry of entries) {
          await this.loadSource({
            ...descriptor,
            append: true,
            kind: 'resource',
            url: entry.url,
            parent: descriptor
          });
        }

        this.#state.source(descriptor, { state: 'ready', error: null });
        return entries
      }

      const snapshot = await this.#io.read(descriptor);
      const graph = this.#graphs.installGraph(descriptor, snapshot);
      this.#state.source(descriptor, { state: 'ready', error: null });
      return graph.data

    }

    catch (error) {
      this.#state.source(descriptor, {
        state: sourceFailureState(error),
        error
      });
      throw error
    }
  }

  graph(sourceOrResource) {
    let source;
    if (this.#sources.isResource(sourceOrResource)) {
      const resource = this.#sources.resolveResource(sourceOrResource);
      source = resource.local ?? resource.remote;
    }
    else {
      source = this.#sources.resolveSource(sourceOrResource);
    }
    return this.#graphs.graph(source)
  }

  sourceSubjects(sources = this.sources) {
    return this.#graphs.subjects(this.#sources.sourceIds(sources))
  }

  recordFor(object) {
    return this.#graphs.recordFor(object)
  }

  sourceOf(...args) {
    return oldm$1.one(this.sourcesOf(...args), 'first') ?? null
  }

  sourcesOf(...args) {
    return this.#graphs.sourcesOf(...args)
  }

  createIn(source, object, options = {}) {
    return this.#writes.createIn(source, object, options)
  }

  save(object, options = {}) {
    return this.#writes.save(object, options)
  }

  delete(object, options = {}) {
    return this.#writes.delete(object, options)
  }

  saveAll(objects = this.sourceSubjects()) {
    return this.#writes.saveAll(objects)
  }

  sync(resourceOrId, options = {}) {
    return this.#replicas.sync(this.#sources.resolveResource(resourceOrId), options)
  }
}

function isOpenAllOptions(options) {
  return Boolean(
    isObject(options)
    && !Array.isArray(options)
    && !options.sources
    && !options.resources
    && !options.workspacePart
  )
}

function openIndexedDatabase({ indexedDB, name, version, storeName }) {
  const factory = indexedDB ?? globalThis.indexedDB;
  if (!factory) {
    throw new TypeError('solid-workspace: IndexedDB is not available')
  }

  return new Promise((resolve, reject) => {
    const request = factory.open(name, version);
    request.onerror = () => reject(request.error ?? new Error(`solid-workspace: could not open IndexedDB database ${name}`));
    request.onblocked = () => reject(new Error(`solid-workspace: IndexedDB database ${name} is blocked`));
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!objectStoreExists(database.objectStoreNames, storeName)) {
        database.createObjectStore(storeName, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
  })
}

function indexedDBGet(database, storeName, key) {
  const transaction = database.transaction(storeName, 'readonly');
  return indexedDBRequest(
    transaction, transaction.objectStore(storeName).get(key)
  )
}

function indexedDBPut(database, storeName, value) {
  const transaction = database.transaction(storeName, 'readwrite');
  return indexedDBRequest(
    transaction, transaction.objectStore(storeName).put(value)
  )
}

function indexedDBRequest(transaction, request) {
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error ?? new Error('solid-workspace: IndexedDB request failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('solid-workspace: IndexedDB transaction aborted'));
    transaction.onerror = () => reject(transaction.error ?? request.error ?? new Error('solid-workspace: IndexedDB transaction failed'));
    transaction.oncomplete = () => resolve(request.result);
  })
}

function objectStoreExists(objectStoreNames, storeName) {
  if (typeof objectStoreNames?.contains === 'function') {
    return objectStoreNames.contains(storeName)
  }

  return oldm$1.many(objectStoreNames).includes(storeName)
}

function turtleText(value) {
  if (typeof value !== 'string') {
    throw new TypeError('solid-workspace: local sources store Turtle text')
  }
  return value
}

const local = {
  memory(id, options = {}) {
    if (typeof id !== 'string' || !id) {
      throw new TypeError('solid-workspace: memory source id must be a string')
    }
    const url = options.url ?? `memory://${encodeURIComponent(id)}`;
    let turtle = turtleText(options.turtle ?? '');
    return graphResource({
      ...options, id, url, local: true, type: 'local-memory',
      async load() {
        return turtle
      },
      async save(value) {
        turtle = turtleText(value);
        return { ok: true, status: 'saved', sourceUrl: url }
      }
    })
  },

  indexedDB(name, options = {}) {
    if (typeof name !== 'string' || !name) {
      throw new TypeError('solid-workspace: IndexedDB database name is required')
    }
    const storeName = options.store ?? 'resources';
    const key = options.key ?? options.id ?? 'default';
    const id = options.id ?? `${name}:${key}`;
    const url = options.url ?? `indexeddb://${encodeURIComponent(name)}/${encodeURIComponent(storeName)}/${encodeURIComponent(key)}`;
    const initialTurtle = turtleText(options.turtle ?? '');
    const {
      indexedDB, databaseVersion = 1, ...sourceOptions
    } = options;

    async function database() {
      return openIndexedDatabase({
        indexedDB, name, version: databaseVersion, storeName
      })
    }

    return graphResource({
      ...sourceOptions, id, url, local: true, type: 'local-indexeddb',
      async load() {
        const db = await database();
        try {
          const entry = await indexedDBGet(db, storeName, key);
          return entry ? turtleText(entry.turtle) : initialTurtle
        }
        finally {
          db.close?.();
        }
      },
      async save(value) {
        const turtle = turtleText(value);
        const db = await database();
        try {
          await indexedDBPut(db, storeName, {
            key, turtle, updatedAt: new Date().toISOString()
          });
        }
        finally {
          db.close?.();
        }
        return { ok: true, status: 'saved', sourceUrl: url }
      }
    })
  }
};

const base = 'urn:muze:local-accounts:';
const root = named(base + 'root');
const pendingOwner = apps + 'promotionOwner';
const peopleScope = 'solid-people.books:[';
const peopleResource = 'solid-apps.contacts-resource:';

// These are the existing local source keys. Preferences use an empty owner
// followed by a newline; collections add a resource or workspace identifier.
const stores = [
  { name: 'solid-apps-managed-workspaces-native', anonymous: 'anonymous' },
  { name: 'solid-apps-preference-drafts', anonymous: 'anonymous' },
  { name: 'solid-apps-preferences-native', anonymous: '\n', prefix: '\n' },
  { name: 'solid-apps', anonymous: 'anonymous:', prefix: ':' }
];

let pending = Promise.resolve();
function lock(operation) {
  if (globalThis.navigator?.locks) {
    return navigator.locks.request('solid-apps-account-index', operation);
  }
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

// The local source API opens a single key. Promotion needs to discover all
// resource keys and rename each database's records in one transaction.
function collectionRecords(factory, name, mode, visit) {
  return new Promise((resolve, reject) => {
    const open = factory.open(name);
    let missing = false;
    let abandoned = false;
    open.onupgradeneeded = () => {
      missing = true;
      open.transaction.abort();
    };
    open.onerror = () => missing ? resolve(false) : reject(open.error);
    open.onblocked = () => {
      abandoned = true;
      reject(new Error('local-account-index: Device storage is busy.'));
    };
    open.onsuccess = () => {
      const database = open.result;
      if (abandoned || !database.objectStoreNames.contains('resources')) {
        database.close();
        resolve(false);
        return;
      }
      let found = false;
      let failure;
      const transaction = database.transaction('resources', mode);
      transaction.oncomplete = () => {
        database.close();
        resolve(found);
      };
      transaction.onabort = () => {
        database.close();
        reject(failure || transaction.error);
      };
      const store = transaction.objectStore('resources');
      const records = store.getAll();
      records.onsuccess = () => {
        try {
          found = visit(records.result, store);
        }
        catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    };
  });
}

function collectionKey(key, owner, contactsUrl) {
  if (key === 'anonymous:contacts' && contactsUrl) {
    return owner + ':' + contactsUrl;
  }
  return owner + key.slice('anonymous'.length);
}

function storageKeys(storage) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index));
}

function promotePeopleDrafts(storage, owner, contactsUrl) {
  const anonymous = peopleScope + '"anonymous:';
  for (const key of storageKeys(storage)) {
    let target;
    if (key.startsWith(anonymous)) {
      // People uses a JSON pair as its local key. The first item is the
      // collection key, followed by workspace and any draft identifier.
      const start = peopleScope.length;
      const end = key.indexOf('",', anonymous.length) + 1;
      if (!end) {
        continue;
      }
      const collection = JSON.parse(key.slice(start, end));
      target = peopleScope +
        JSON.stringify(collectionKey(collection, owner, contactsUrl)) +
        key.slice(end);
    }
    else if (key.startsWith(peopleResource + 'anonymous:')) {
      target = peopleResource + owner + key.slice(
        (peopleResource + 'anonymous').length
      );
    }
    if (!target) {
      continue;
    }
    let value = storage.getItem(key);
    if (value === 'contacts' && key.startsWith(peopleResource) && contactsUrl) {
      value = contactsUrl;
    }
    const existing = storage.getItem(target);
    if (existing !== null && existing !== value) {
      throw new Error('local-account-index: A local People draft changed during sign-in.');
    }
    storage.setItem(target, value);
    storage.removeItem(key);
  }
}

function deviceData(factory) {
  return {
    async exists(owner) {
      const ownerScope = peopleScope + JSON.stringify(owner + ':').slice(0, -1);
      if (storageKeys(localStorage).some((key) => key.startsWith(ownerScope))) {
        return true;
      }
      for (const { name, prefix } of stores) {
        const found = await collectionRecords(factory, name, 'readonly',
          (rows) => rows.some(({ key, turtle }) => turtle && (prefix
            ? String(key).startsWith(owner + prefix)
            : key === owner)));
        if (found) {
          return true;
        }
      }
      return false;
    },
    async promote(owner, { preferencesUrl, contactsUrl }) {
      for (const { name, anonymous, prefix } of stores) {
        await collectionRecords(factory, name, 'readwrite', (rows, store) => {
          const byKey = new Map(rows.map((record) => [record.key, record]));
          for (const record of rows) {
            const { key, turtle } = record;
            const matches = prefix
              ? String(key).startsWith(anonymous) : key === anonymous;
            if (!matches || !turtle) {
              continue;
            }
            let destination = prefix ? owner + prefix +
              key.slice(anonymous.length) : owner;
            if (name === 'solid-apps-preferences-native' &&
                key === anonymous && preferencesUrl) {
              destination += preferencesUrl;
            }
            if (name === 'solid-apps') {
              destination = collectionKey(key, owner, contactsUrl);
            }
            const existing = byKey.get(destination);
            if (existing?.turtle && existing.turtle !== turtle) {
              throw new Error(
                'local-account-index: Local data changed during sign-in. ' +
                'Your device data is retained.'
              );
            }
            if (!existing?.turtle) {
              const moved = { ...record, key: destination };
              store.put(moved);
              byKey.set(destination, moved);
            }
            store.delete(key);
          }
        });
      }
      promotePeopleDrafts(localStorage, owner, contactsUrl);
    }
  };
}

class LocalAccountIndex {
  constructor({
    indexedDB = globalThis.indexedDB,
    source = local.indexedDB('solid-apps-account-index', {
      indexedDB, key: 'root'
    }),
    data = deviceData(indexedDB)
  } = {}) {
    this.source = source;
    this.data = data;
  }

  async read() {
    return new StateGraph(await this.source.load(), base);
  }

  entries(graph) {
    return graph.values(root, apps + 'accountEntry')
      .filter((node) => node.termType === 'NamedNode')
      .map((node) => ({
        node,
        webId: graph.one(node, apps + 'webId', 'iri')?.id || '',
        localNamespace: graph.one(node, apps + 'localNamespace', 'string')?.value,
        label: graph.one(node, apps + 'accountLabel', 'string')?.value || '',
        backgroundColor: graph.one(node, apps + 'accountBackground', 'string')?.value || '',
        highlightColor: graph.one(node, apps + 'accountHighlight', 'string')?.value || '',
        lastUsed: graph.one(node, apps + 'lastUsed', 'string')?.value || ''
      }));
  }

  async listAccounts() {
    return this.entries(await this.read()).filter((entry) => entry.webId)
      .sort((a, b) => b.lastUsed.localeCompare(a.lastUsed))
      .map(({ webId, label, backgroundColor, highlightColor }) => ({
        webId, label,
        ...(backgroundColor || highlightColor ? { backgroundColor, highlightColor } : {})
      }));
  }

  addEntry(graph) {
    const node = named(base + crypto.randomUUID());
    graph.add(root, apps + 'accountEntry', node);
    graph.set(node, apps + 'localNamespace', literal('anonymous'));
    return node;
  }

  ensurePlaceholder() {
    return lock(async () => {
      const graph = await this.read();
      const active = graph.one(root, apps + 'activeAccount', 'iri');
      const placeholder = this.entries(graph).find((entry) => !entry.webId);
      if (placeholder && active?.id === placeholder.node.id) {
        return;
      }
      const node = placeholder?.node || this.addEntry(graph);
      graph.set(root, apps + 'activeAccount', node);
      await this.source.save(graph.write());
    });
  }

  setAccount(graph, node, webId, label) {
    graph.set(node, apps + 'webId', named(webId));
    graph.set(node, apps + 'localNamespace', literal(webId));
    graph.set(node, apps + 'lastUsed', literal(new Date().toISOString()));
    if (label) {
      graph.set(node, apps + 'accountLabel', literal(label));
    }
  }

  async finishPromotion(graph) {
    const target = graph.one(root, pendingOwner, 'iri')?.id;
    if (!target) {
      return;
    }
    const placeholder = this.entries(graph).find((entry) => !entry.webId);
    const preferencesUrl = graph.one(root, apps + 'promotionPreferences', 'iri')?.id;
    const contactsUrl = graph.one(root, apps + 'promotionContacts', 'iri')?.id;
    // Each database commits independently. The root reserves the first WebID
    // until all moves finish, so retry cannot give a partial migration to a
    // different account.
    await this.data.promote(target, { preferencesUrl, contactsUrl });
    this.setAccount(graph, placeholder.node, target, '');
    graph.set(root, pendingOwner, undefined);
    graph.set(root, apps + 'promotionPreferences', undefined);
    graph.set(root, apps + 'promotionContacts', undefined);
    await this.source.save(graph.write());
  }

  bindAccount(rawWebId, {
    label = '', preferencesUrl = '', contactsUrl = '', promote = true
  } = {}) {
    const webId = httpUrl(rawWebId);
    return lock(async () => {
      const graph = await this.read();
      if (promote || graph.one(root, pendingOwner, 'iri')?.id === webId) {
        await this.finishPromotion(graph);
      }
      const entries = this.entries(graph);
      let account = entries.find((entry) => entry.webId === webId)?.node;
      let promoted = false;
      if (!account && promote && !await this.data.exists(webId)) {
        const placeholder = entries.find((entry) => !entry.webId);
        account = placeholder?.node || this.addEntry(graph);
        graph.set(root, pendingOwner, named(webId));
        if (preferencesUrl) {
          graph.set(root, apps + 'promotionPreferences', named(preferencesUrl));
        }
        if (contactsUrl) {
          graph.set(root, apps + 'promotionContacts', named(contactsUrl));
        }
        await this.source.save(graph.write());
        await this.finishPromotion(graph);
        promoted = true;
      }
      account ||= this.addEntry(graph);
      this.setAccount(graph, account, webId, label);
      graph.set(root, apps + 'activeAccount', account);
      await this.source.save(graph.write());
      return { promoted };
    });
  }

  updateLabel(rawWebId, label, { backgroundColor = '', highlightColor = '' } = {}) {
    const webId = httpUrl(rawWebId);
    return lock(async () => {
      const graph = await this.read();
      const entry = this.entries(graph).find((item) => item.webId === webId);
      if (entry && (entry.label !== label ||
          entry.backgroundColor !== backgroundColor ||
          entry.highlightColor !== highlightColor)) {
        graph.set(entry.node, apps + 'accountLabel', label ? literal(label) : undefined);
        graph.set(entry.node, apps + 'accountBackground',
          backgroundColor ? literal(backgroundColor) : undefined);
        graph.set(entry.node, apps + 'accountHighlight',
          highlightColor ? literal(highlightColor) : undefined);
        await this.source.save(graph.write());
      }
    });
  }
}

function launchValue(value, name) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`solid-app-data/launch: ${name} must be a full URL.`);
  }
  try {
    return httpUrl(value);
  }
  catch (cause) {
    throw new Error(
      `solid-app-data/launch: ${name} must be an HTTP(S) URL without credentials.`,
      { cause }
    );
  }
}

function parameterLocation(value) {
  if (!['fragment', 'query'].includes(value)) {
    throw new Error('solid-app-data/launch: Unsupported parameter location.');
  }
  return value;
}

function launchParts(applicationUrl, location = 'fragment') {
  const url = new URL(applicationUrl);
  if (parameterLocation(location) === 'query') {
    return {
      url,
      prefix: null,
      query: url.search.slice(1),
      params: url.searchParams
    };
  }
  const fragment = url.hash.slice(1);
  const separator = fragment.indexOf('?');
  let prefix = null;
  let query = fragment;
  if (separator !== -1) {
    prefix = fragment.slice(0, separator);
    query = fragment.slice(separator + 1);
  }
  return { url, prefix, query, params: new URLSearchParams(query) };
}

function parseLaunchUrl(
  applicationUrl,
  { parameterLocation: location = 'fragment' } = {}
) {
  const { url, prefix, query, params } = launchParts(applicationUrl, location);
  const context = { webId: '', resource: '' };
  const hasContext = params.has('webid') || params.has('resource');
  if (hasContext && /%(?![0-9a-f]{2})/i.test(query)) {
    throw new Error('solid-app-data/launch: Malformed launch URL encoding.');
  }
  for (const [key, property] of [
    ['webid', 'webId'],
    ['resource', 'resource']
  ]) {
    const values = params.getAll(key);
    if (values.length > 1) {
      throw new Error(`solid-app-data/launch: Duplicate ${key} parameter.`);
    }
    if (values.length) {
      context[property] = launchValue(values[0], key);
    }
  }
  if (prefix !== null) {
    url.hash = prefix;
  }
  return { context, url: url.href };
}

function readLaunchContext(applicationUrl, options) {
  return parseLaunchUrl(applicationUrl, options).context;
}

function removeContext(params) {
  params.delete('webid');
  params.delete('resource');
}

function fragmentValue(prefix, params) {
  const query = params.toString();
  if (prefix !== null) {
    if (query) {
      return prefix + '?' + query;
    }
    return prefix;
  }
  return query;
}

function launchUrl(
  applicationUrl,
  { webId = '', resource = '', parameterLocation: location = 'fragment' } = {}
) {
  const parts = launchParts(launchValue(applicationUrl, 'Application'), location);
  const { url } = parts;
  let { prefix, params } = parts;
  if (
    location === 'fragment' && prefix === null && url.hash &&
    !params.has('webid') && !params.has('resource')
  ) {
    prefix = url.hash.slice(1);
    params = new URLSearchParams();
  }
  if (webId !== '') {
    params.set('webid', launchValue(webId, 'WebID'));
  }
  else {
    params.delete('webid');
  }
  if (resource) {
    params.set('resource', launchValue(resource, 'Resource'));
  }
  else {
    params.delete('resource');
  }
  if (location === 'query') {
    url.search = params.toString();
    const fragment = launchParts(url.href);
    if (fragment.params.has('webid') || fragment.params.has('resource')) {
      removeContext(fragment.params);
      url.hash = fragmentValue(fragment.prefix, fragment.params);
    }
  }
  else {
    if (url.searchParams.has('webid') || url.searchParams.has('resource')) {
      removeContext(url.searchParams);
    }
    url.hash = fragmentValue(prefix, params);
  }
  return url.href;
}

function fragmentRouteParts(applicationUrl) {
  const url = new URL(applicationUrl);
  const fragment = url.hash.slice(1);
  const separator = fragment.indexOf('?');
  if (separator !== -1) {
    return {
      url,
      prefix: fragment.slice(0, separator),
      suffix: fragment.slice(separator + 1)
    };
  }
  return { url, prefix: fragment, suffix: null };
}

function readFragmentRoute(applicationUrl, keys = []) {
  const { url, prefix, suffix } = fragmentRouteParts(applicationUrl);
  const routeParams = new URLSearchParams(prefix.includes('=') ? prefix : '');
  const suffixParams = suffix !== null ? new URLSearchParams(suffix) : null;
  const values = {};
  let migrated = false;
  for (const key of keys) {
    let value = '';
    if (routeParams.has(key)) {
      value = routeParams.get(key) || '';
    }
    else if (suffixParams?.has(key)) {
      value = suffixParams.get(key) || '';
    }
    else if (url.searchParams.has(key)) {
      value = url.searchParams.get(key) || '';
      if (value) {
        routeParams.set(key, value);
      }
      migrated = true;
    }
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      migrated = true;
    }
    values[key] = value;
  }
  if (migrated) {
    const nextPrefix = routeParams.toString();
    url.hash =
      suffix !== null
        ? nextPrefix
          ? nextPrefix + '?' + suffix
          : '?' + suffix
        : nextPrefix;
  }
  return { values, migrated, url: url.href };
}

function writeFragmentRoute(
  applicationUrl,
  updates = {},
  { clearQuery = Object.keys(updates) } = {}
) {
  const { url, prefix, suffix } = fragmentRouteParts(applicationUrl);
  const routeParams = new URLSearchParams(prefix.includes('=') ? prefix : '');
  for (const [key, value] of Object.entries(updates)) {
    if (value) {
      routeParams.set(key, value);
    }
    else {
      routeParams.delete(key);
    }
  }
  for (const key of clearQuery) {
    url.searchParams.delete(key);
  }
  const nextPrefix = routeParams.toString();
  url.hash =
    suffix !== null
      ? nextPrefix
        ? nextPrefix + '?' + suffix
        : '?' + suffix
      : nextPrefix;
  return url.href;
}

globalThis.jaqt = jaqt$1;

class WorkspaceBroker {
  constructor({
    snapshot = { version: 2, apps: [], launcher: {} },
    keys = {},
    onChange = () => {},
    onMessage = () => {},
    target = window,
    embeddedProviders = [],
    resolveProvider = () => undefined,
    checkpointTimeout = 10000,
    getContext = () => null,
    editPreferences = () => {
      throw capabilityError('No workspace editor.');
    },
    openAccountControls = () => {
      throw capabilityError('Account controls are not granted.', 'denied');
    },
    savePreferences = () => {
      throw capabilityError('No workspace settings.');
    }
  } = {}) {
    Object.assign(this, {
      onChange,
      onMessage,
      target,
      checkpointTimeout,
      embeddedProviders,
      resolveProvider,
      getContext,
      savePreferences,
      editPreferences,
      openAccountControls
    });
    this.focusTarget = 'solid-apps-launcher-' + crypto.randomUUID();
    target.name = this.focusTarget;
    this.instances = new Map();
    this.extra = structuredClone(snapshot);
    this.launcherState = structuredClone(snapshot.launcher || {});
    this.closing = false;
    for (const entry of snapshot.apps) {
      this.add(entry, keys[entry.id]);
    }
    this.listener = (event) => this.resume(event);
    target.addEventListener('message', this.listener);
    this.timer = setInterval(() => this.inspect(), 400);
  }
  add(entry, key = crypto.randomUUID() + crypto.randomUUID()) {
    const record = {
      entry: structuredClone(entry),
      key,
      win: null,
      peer: null,
      registered: false,
      ready: false,
      restoreError: '',
      capabilities: [],
      lastOffer: 0
    };
    this.instances.set(entry.id, record);
    return record;
  }
  snapshot() {
    return {
      ...this.extra,
      version: 2,
      launcher: serializable(this.launcherState),
      apps: jaqt.from([...this.instances.values()])
        .where((record) => !record.embedded)
        .select((record) => serializable(record.entry))
        .toArray()
    };
  }
  keys() {
    return Object.fromEntries(
      [...this.instances]
        .filter(([, record]) => !record.embedded)
        .map(([id, record]) => [id, record.key])
    );
  }
  changed() {
    return this.onChange(this.snapshot(), this.keys());
  }
  open(url, { label = '', id } = {}) {
    let record = id && this.instances.get(id);
    if (!record) {
      record = this.add({
        id: crypto.randomUUID(),
        url,
        label,
        state: null
      });
    }
    if (record.win && !record.win.closed) {
      record.win.focus();
      return record;
    }
    this.closing = false;
    record.win = this.target.open(
      record.entry.url,
      '_blank',
      this.presentation === 'window' ? 'popup' : ''
    );
    if (!record.win) {
      this.onMessage(
        'Browser blocked an app. Allow popups or restore it separately.'
      );
    }
    this.changed().catch((error) => this.onMessage(error.message));
    return record;
  }
  restore() {
    for (const record of this.instances.values()) {
      if (!record.embedded) {
        this.open(record.entry.url, { id: record.entry.id });
      }
    }
  }
  inspect() {
    for (const record of this.instances.values()) {
      if (!record.win) {
        continue;
      }
      if (record.win.closed) {
        this.detach(record);
        if (!this.closing) {
          this.instances.delete(record.entry.id);
        }
        this.changed().catch((error) => this.onMessage(error.message));
      }
      else if (!record.registered && Date.now() - record.lastOffer > 1500) {
        this.offer(record);
      }
    }
  }
  resume(event) {
    const data = event.data;
    if (data?.type === 'solid-apps:embed-port') {
      this.attachEmbedded(event);
      return;
    }
    const record = this.instances.get(data?.id);
    if (
      !record ||
      data.type !== 'solid-apps:resume' ||
      data.key !== record.key ||
      event.origin !== new URL(record.entry.url).origin ||
      (record.win && record.win !== event.source) ||
      !event.source
    ) {
      return;
    }
    if (
      record.registered &&
      record.generation === data.generation &&
      !data.reconnect &&
      !record.peer?.closed
    ) {
      return;
    }
    if (!record.registered && Date.now() - record.lastOffer < 1500) {
      return;
    }
    record.win = event.source;
    this.offer(record);
  }
  offer(record) {
    for (const child of this.instances.values()) {
      if (child.embedded && child.owner === record.entry.id) {
        this.endEmbedded(child.entry.id, record.entry.id);
      }
    }
    record.peer?.close('Application reconnected.');
    record.registered = false;
    record.ready = false;
    record.restoreError = '';
    const channel = new MessageChannel();
    record.lastOffer = Date.now();
    record.peer = new PortConnection(channel.port1, (method, input, options) =>
      this.handle(record, method, input, options)
    );
    record.win.postMessage(
      {
        type: 'solid-apps:offer',
        id: record.entry.id,
        key: record.key,
        state: record.entry.state,
        focusTarget: this.focusTarget
      },
      new URL(record.entry.url).origin,
      [channel.port2]
    );
  }
  async handle(record, method, input, options) {
    if (this.instances.get(record.entry.id) !== record || this.closing) {
      throw capabilityError('Workspace instance is no longer active.');
    }
    if (method === 'account-controls' && record.registered) {
      return this.openAccountControls(record);
    }
    if (method === 'embed-provider' && record.registered && !record.embedded) {
      return this.embeddedProvider(input.capability);
    }
    if (method === 'embed' && record.registered && !record.embedded) {
      return this.beginEmbedded(
        input.url, input.capability, record.entry.id, input.presentation
      );
    }
    if (method === 'embed-call' && record.registered && !record.embedded) {
      return this.requestEmbedded(input.id, input.input, {
        ...options,
        requester: record.entry.id
      });
    }
    if (method === 'embed-view' && record.registered && !record.embedded) {
      return this.updateEmbeddedView(input.id, input.input, record.entry.id);
    }
    if (method === 'embed-close' && record.registered && !record.embedded) {
      return this.endEmbedded(input.id, record.entry.id);
    }
    if (method === 'embed-can-close' && record.registered && !record.embedded) {
      return this.canCloseEmbedded(input.id, record.entry.id);
    }
    if (method === 'preferences-workspace' && record.registered) {
      return this.editPreferences(record, input);
    }
    if (method === 'workspace-preferences' && record.registered) {
      return this.savePreferences(record, input);
    }
    if (method === 'register') {
      if (
        !Array.isArray(input.capabilities) ||
        input.capabilities.length > 16 ||
        input.capabilities.some((value) => typeof value !== 'string')
      ) {
        throw capabilityError('Invalid capability declaration.');
      }
      record.capabilities = [...new Set(input.capabilities)];
      record.generation = input.generation;
      record.registered = true;
      record.managed = true;
      record.canResume = input.restoring === true;
      record.ready = input.restoring !== true;
      if (!record.embedded) {
        await this.changed();
      }
      return { id: record.entry.id, context: this.getContext(record) };
    }
    if (method === 'ready' && record.registered) {
      record.ready = true;
      record.restoreError = '';
      if (!record.embedded) {
        await this.changed();
      }
      return { ready: true };
    }
    if (method === 'restore-error' && record.registered) {
      record.ready = false;
      record.restoreError = String(input.message).slice(0, 1000);
      if (!record.embedded) {
        await this.changed();
      }
      return { ready: false };
    }
    if (method === 'state') {
      if (record.embedded) {
        return { saved: false };
      }
      const previous = record.entry.state;
      record.entry.state = restorationState(input);
      try {
        await this.changed();
      }
      catch (error) {
        record.entry.state = previous;
        throw error;
      }
      return { saved: true };
    }
    throw capabilityError('Unsupported workspace operation.', 'denied');
  }
  embeddedProvider(capability) {
    const selected = this.resolveProvider(capability);
    if (selected) {
      return selected;
    }
    const providers = jaqt.from(this.embeddedProviders)
      .where({ capability })
      .toArray();
    if (providers.length !== 1) {
      throw capabilityError(
        'This embedded provider is not configured for this capability.',
        'denied'
      );
    }
    return providers[0].url;
  }
  beginEmbedded(
    url, capability, requester = 'launcher', presentation = 'task'
  ) {
    if (!['task', 'view'].includes(presentation)) {
      throw capabilityError('Unknown embedded presentation.', 'denied');
    }
    if (
      requester !== 'launcher' &&
      !this.instances.get(requester)?.registered
    ) {
      throw capabilityError(
        'Requesting application is not registered.',
        'denied'
      );
    }
    const target = new URL(url);
    // Recheck the provider before issuing a ticket.
    const expected = new URL(launchUrl(this.embeddedProvider(capability)));
    const candidate = new URL(launchUrl(target.href));
    expected.searchParams.delete('solid-apps-task');
    candidate.searchParams.delete('solid-apps-task');
    const allowed = candidate.href === expected.href;
    if (
      !allowed ||
      !['http:', 'https:'].includes(target.protocol) ||
      target.username ||
      target.password
    ) {
      throw capabilityError(
        'This embedded provider is not configured.',
        'denied'
      );
    }
    if (
      [...this.instances.values()].some(
        (record) => record.embedded && record.owner === requester &&
          record.presentation !== 'view' && presentation !== 'view'
      )
    ) {
      throw capabilityError(
        'Close the current capability dialog first.',
        'busy'
      );
    }
    const record = this.add({
      id: crypto.randomUUID(),
      url: target.href,
      label: 'Capability dialog',
      state: null
    });
    record.embedded = true;
    record.presentation = presentation;
    record.owner = requester;
    record.capability = capability;
    record.invocationStarted = false;
    record.invocationPrepared = false;
    return { id: record.entry.id, key: record.key };
  }
  embeddedRecord(id, requester) {
    const record = this.instances.get(id);
    if (!record?.embedded || record.owner !== requester) {
      throw capabilityError(
        'This capability dialog belongs to another caller.',
        'denied'
      );
    }
    return record;
  }
  attachEmbedded(event) {
    const ticket = event.data;
    const record = this.instances.get(ticket.id);
    if (
      !record?.embedded ||
      record.peer ||
      ticket.key !== record.key ||
      !event.ports[0]
    ) {
      return;
    }
    const owner =
      record.owner === 'launcher'
        ? this.target
        : this.instances.get(record.owner)?.win;
    const origin =
      record.owner === 'launcher'
        ? this.target.location.origin
        : new URL(this.instances.get(record.owner).entry.url).origin;
    if (event.source !== owner || event.origin !== origin) {
      return;
    }
    record.peer = new PortConnection(event.ports[0], (method, input, options) =>
      this.handle(record, method, input, options)
    );
  }
  async requestEmbedded(id, input, { requester = 'launcher', signal } = {}) {
    const record = this.embeddedRecord(id, requester);
    if (record.invocationPrepared) {
      throw capabilityError('View was prepared for closure.', 'cancelled');
    }
    if (record.invoked) {
      throw capabilityError('This capability task is already running.', 'busy');
    }
    record.invoked = true;
    try {
      await this.whenReady(id, { signal, timeout: 20000 });
      if (!record.capabilities.includes(record.capability)) {
        throw capabilityError(
          'Provider does not implement this capability.',
          'denied'
        );
      }
      const origin =
        requester === 'launcher'
          ? this.target.location.origin
          : new URL(this.instances.get(requester).entry.url).origin;
      const content = serializable(input);
      if (record.invocationPrepared) {
        throw capabilityError('View was prepared for closure.', 'cancelled');
      }
      // From this point, a provider may own edits even if readiness fails.
      record.invocationStarted = true;
      const response = await record.peer.call(
        'capability',
        {
          capability: record.capability,
          input: content,
          requester: { application: requester, origin }
        },
        { signal, timeout: null }
      );
      if (response.error) {
        throw capabilityError(response.error.message, response.error.code);
      }
      return response.result;
    }
    catch (error) {
      if (error.code === 'disconnected' && this.instances.get(id) === record) {
        this.endEmbedded(id, requester);
      }
      throw error;
    }
  }

  async updateEmbeddedView(id, input, requester = 'launcher') {
    const record = this.embeddedRecord(id, requester);
    if (record.presentation === 'view' && input?.operation === 'prepare' &&
        record.invocationStarted === false) {
      // Freeze delivery as well as the empty view: startup may finish later.
      record.invocationPrepared = true;
      return { allowed: true, frozen: true };
    }
    if (record.presentation !== 'view' || !record.ready || !record.peer ||
        record.peer.closed || !record.invoked) {
      throw capabilityError('View connection is unavailable.', 'disconnected');
    }
    if (!['update', 'refresh', 'prepare', 'read', 'acknowledge'].includes(input?.operation)) {
      throw capabilityError('Unsupported view operation.', 'denied');
    }
    return record.peer.call('view', serializable(input), { timeout: 10000 });
  }

  async canCloseEmbedded(id, requester = 'launcher') {
    const record = this.embeddedRecord(id, requester);
    if (!record.ready || !record.peer || record.peer.closed) {
      return { allowed: true };
    }
    return record.peer.call('can-close', null, { timeout: 2000 });
  }
  endEmbedded(id, requester = 'launcher') {
    const record = this.embeddedRecord(id, requester);
    record.peer?.close();
    this.instances.delete(id);
    return { closed: true };
  }
  whenReady(id, { signal, timeout = 30000 } = {}) {
    const deadline = Date.now() + timeout;
    return new Promise((resolve, reject) => {
      const finish = (error, record) => {
        clearInterval(timer);
        signal?.removeEventListener('abort', cancel);
        if (error) {
          reject(error);
        }
        else {
          resolve(record);
        }
      };
      const cancel = () =>
        finish(capabilityError('Selection cancelled.', 'cancelled'));
      const check = () => {
        const record = this.instances.get(id);
        const label = record?.entry.label || 'Application';
        if (signal?.aborted) {
          cancel();
        }
        else if (
          !record ||
          record.peer?.closed ||
          (!record.embedded && (!record.win || record.win.closed))
        ) {
          finish(
            capabilityError(
              label +
                ' did not open or was closed. Allow ' +
                'popups or open it through Launcher, then retry.',
              'disconnected'
            )
          );
        }
        else if (record.restoreError) {
          finish(capabilityError(record.restoreError, 'restoring'));
        }
        else if (
          record.registered &&
          record.ready &&
          record.peer &&
          !record.peer.closed
        ) {
          finish(null, record);
        }
        else if (Date.now() >= deadline) {
          finish(
            capabilityError(
              label +
                ' did not become ready. Check its tab ' +
                'and connection, then retry.',
              'timeout'
            )
          );
        }
      };
      const timer = setInterval(check, 100);
      signal?.addEventListener('abort', cancel, { once: true });
      check();
    });
  }
  async checkpoint() {
    for (const record of this.instances.values()) {
      if (record.embedded) {
        const status = await this.canCloseEmbedded(
          record.entry.id,
          record.owner
        );
        if (!status.allowed || status.saving) {
          throw capabilityError(
            'Finish or discard the edits in the capability dialog before closing the workspace.',
            'busy'
          );
        }
      }
    }
    const previous = new Map(
      [...this.instances.values()].map((record) => [record, record.entry.state])
    );
    const results = await Promise.allSettled(
      [...this.instances.values()]
        .filter((record) => !record.embedded)
        .map(async (record) => {
          const label = record.entry.label
            ? record.entry.label + ' (' + record.entry.url + ')'
            : record.entry.url;
          if (record.registered && !record.ready) {
            const reason =
              record.restoreError ||
              'App is still restoring. Finish connecting or reload it, then retry.';
            throw new Error(
              'workspace-broker: ' + label + ' is not ready. ' + reason
            );
          }
          if (record.registered && record.peer && !record.peer.closed) {
            try {
              record.entry.state = restorationState(
                await record.peer.call('checkpoint', null, {
                  timeout: this.checkpointTimeout
                })
              );
            }
            catch (error) {
              if (['timeout', 'disconnected'].includes(error.code)) {
                record.peer.close();
                record.registered = !record.canResume;
                record.ready = false;
                if (!record.canResume) {
                  record.restoreError = 'Reload this app to reconnect safely.';
                }
              }
              throw new Error(
                'workspace-broker: Could not collect state from ' +
                  label +
                  '. ' +
                  error.message +
                  ' Open that app, then retry.'
              );
            }
          }
          else if (
            record.win &&
            !record.win.closed &&
            (record.managed || record.entry.state !== null)
          ) {
            throw new Error(
              'workspace-broker: ' +
                label +
                ' is reconnecting. Open that app, then retry.'
            );
          }
        })
    );
    try {
      await this.changed();
    }
    catch (error) {
      for (const [record, state] of previous) {
        record.entry.state = state;
      }
      throw error;
    }
    const failures = jaqt.from(results).where({ status: 'rejected' }).toArray();
    if (failures.length) {
      throw new Error(
        failures.map((result) => result.reason.message).join('\n')
      );
    }
  }
  detach(record) {
    for (const child of this.instances.values()) {
      if (child.embedded && child.owner === record.entry.id) {
        this.endEmbedded(child.entry.id, record.entry.id);
      }
    }
    record.peer?.close();
    record.peer = null;
    record.win = null;
    record.registered = false;
    record.ready = false;
    record.capabilities = [];
  }
  async remove(id) {
    const record = this.instances.get(id);
    if (!record) {
      return;
    }
    await this.prepareRemoval(record);
    record.win?.close();
    this.detach(record);
    this.instances.delete(id);
    await this.changed();
  }
  async prepareRemoval(record) {
    const hasViews = [...this.instances.values()].some((child) =>
      child.embedded && child.presentation === 'view' &&
      child.owner === record.entry.id);
    if (!hasViews) {
      return;
    }
    if (!record.peer || record.peer.closed) {
      throw capabilityError(
        'Reconnect the app and close its view before removing it.',
        'disconnected'
      );
    }
    // Files coordinates its children, freezes approved transitions and disposes
    // them immediately. Ordinary apps retain their existing checkpoint policy.
    const status = await record.peer.call('can-close', null);
    if (status?.allowed !== true) {
      throw capabilityError(
        'Finish the open view before closing this app.', 'busy'
      );
    }
  }
  async prepareViewsForClose() {
    for (const record of this.instances.values()) {
      await this.prepareRemoval(record);
    }
  }
  async closeApps() {
    await this.prepareViewsForClose();
    this.closing = true;
    for (const record of this.instances.values()) {
      record.win?.close();
      this.detach(record);
    }
  }
  dispose() {
    clearInterval(this.timer);
    this.target.removeEventListener('message', this.listener);
    for (const record of this.instances.values()) {
      this.detach(record);
    }
  }
}

function parentContainer(resourceUrl) {
  const url = new URL(httpUrl(resourceUrl));
  url.hash = '';
  url.search = '';
  url.pathname = url.pathname.replace(/\/$/, '').replace(/[^/]*$/, '');
  return url.href;
}
function descriptionLink(header, base, { strict = false } = {}) {
  const targets = new Set();
  // Link relation tokens are case-insensitive; relative targets resolve at the response URL.
  for (const match of (header || '').matchAll(/<([^>]+)>\s*((?:;[^,]*)?)/g)) {
    const rel = match[2].match(/;\s*rel\s*=\s*(?:"([^"]*)"|([^;\s]+))/i);
    if (
      rel &&
      (rel[1] || rel[2])
        .split(/\s+/)
        .some((v) => ['describedby', 'describes'].includes(v.toLowerCase()))
    ) {
      const target = httpUrl(match[1], base);
      if (!strict) {
        return target;
      }
      targets.add(target);
    }
  }
  if (strict && targets.size > 1) {
    throw new Error('link-metadata: Ambiguous folder description links.');
  }
  return [...targets][0] || null;
}
async function loadContainerMetadata(client, container, options = {}) {
  const response = requireOk(
    options.response ?? await client.head(container, {
      ...(options.redirect ? { redirect: options.redirect } : {}),
      ...(options.cache ? { cache: options.cache } : {})
    })
  );
  const url = descriptionLink(
    response.headers.get('Link'),
    response.url || container,
    options
  );
  return url
    ? loadDocument(client, url, {
        ...options,
        allowMissing: true
      })
    : null;
}
function linkState(document, uri) {
  const node = document?.graph.get(uri);
  return {
    deleted: valueAt(node, prefixes.lm + 'deleted') !== undefined,
    destination: valueAt(node, prefixes.lm + 'redirectPermanent')
  };
}
function linkMetadataUnsupported(message, cause) {
  const error = new Error('link-metadata: ' + message, { cause });
  error.code = 'link_metadata_unsupported';
  return error;
}
function acceptsN3Patch(acceptPatch) {
  return (acceptPatch || '')
    .toLowerCase()
    .split(',')
    .some((format) => format.split(';')[0].trim() === 'text/n3');
}
// Saves a changed copy (copyDocument) of a folder description. Where the
// description accepts Solid N3 Patch (Solid Protocol 0.11 §5.3.1), only the
// changed statements are sent. The Pod applies them in one step, so other
// statements are kept and no version tag (ETag) or If-Match precondition is
// sent (Community Solid Server rejects If-Match: * with 412 on ETag-less
// .meta auxiliary resources). Otherwise the whole description is replaced
// with a conditional PUT, which needs a strong ETag. A Pod that refuses both
// cannot keep link metadata here: the error then has code
// 'link_metadata_unsupported'. Access denial and conflicts keep their own
// errors. unconditional: the user allowed unsafe writes (see saveDocument).
async function saveLinkMetadata(
  client,
  draft,
  { redirect, unconditional = false } = {}
) {
  try {
    if (acceptsN3Patch(draft.acceptPatch)) {
      requireOk(await client.patch(draft.url, {
        ...(redirect ? { redirect } : {}),
        body: await draft.graph.patch(),
        headers: { 'Content-Type': 'text/n3' }
      }));
      return;
    }
    await saveDocument(client, draft, {
      ...(redirect ? { redirect } : {}),
      unconditional
    });
  }
  catch (error) {
    // 405 method not allowed, 415 media type, 422 patch refused (for example
    // statements a server keeps for itself), 501 not implemented.
    const refused = [405, 415, 422, 501].includes(error.status);
    if (refused || error.code === 'validator_missing') {
      throw linkMetadataUnsupported(
        'This Pod does not keep link metadata for this folder.', error
      );
    }
    throw error;
  }
}
async function markResourceDeleted(client, url) {
  url = documentUrl(url);
  const metadata = await loadContainerMetadata(client, parentContainer(url), {
    cache: 'no-cache'
  });
  if (!metadata) {
    throw linkMetadataUnsupported(
      'The parent folder does not advertise a description resource. ' +
        'Deletion was not performed.'
    );
  }
  const draft = await copyDocument(metadata);
  draft.graph.set(url, prefixes.lm + 'deleted', 'Deleted by the user');
  await saveLinkMetadata(client, draft);
  // Basic deletion is a durable tombstone, not physical removal. Do not follow
  // a redirected DELETE or remove the only remaining forwarding metadata.
  return { url, status: 'marked-deleted', contentRemoved: false };
}
// Restores a marked delete by removing its lm:deleted statement. Other
// statements about the resource, such as a forwarding address, are kept.
async function unmarkResourceDeleted(client, url) {
  url = documentUrl(url);
  const metadata = await loadContainerMetadata(client, parentContainer(url), {
    cache: 'no-cache'
  });
  if (!metadata || !linkState(metadata, url).deleted) {
    return { url, status: 'not-marked' };
  }
  const draft = await copyDocument(metadata);
  draft.graph.delete(url, prefixes.lm + 'deleted');
  await saveLinkMetadata(client, draft);
  return { url, status: 'restored' };
}

const predicates = [
  'redirectPermanent',
  'redirectTemporary',
  'deleted',
  'forget'
];
function metadataState(document, subject) {
  if (!document || document.missing) {
    return null;
  }
  const graph = new StateGraph(document.source, document.url);
  const markers = predicates.flatMap((kind) =>
    graph
      .values(named(subject), prefixes.lm + kind)
      .map((value) => ({ kind, value }))
  );
  if (markers.length > 1) {
    throw new Error(
      'resource-resolution: Conflicting link metadata; no action was taken.'
    );
  }
  const marker = markers[0];
  if (marker?.kind.startsWith('redirect')) {
    if (marker.value.termType !== 'NamedNode') {
      throw new Error(
        'resource-resolution: A forwarding target must be a named HTTP resource.'
      );
    }
    marker.target = httpUrl(marker.value.id);
  }
  return marker || null;
}

const cobalt = 'https://vocab.muze.nl/cobalt#';

function validateFragment(value) {
  if (
    !value ||
    typeof value.text !== 'string' ||
    !Array.isArray(value.annotations)
  ) {
    throw new Error('cobalt-fragment: Expected text and annotations.');
  }
  for (const item of value.annotations) {
    if (
      !Array.isArray(item.range) ||
      item.range.length !== 2 ||
      !item.range.every(Number.isSafeInteger) ||
      item.range[0] < 0 ||
      item.range[1] < item.range[0] ||
      item.range[1] > value.text.length ||
      !Number.isSafeInteger(item.order) ||
      typeof item.tag !== 'string'
    ) {
      throw new Error('cobalt-fragment: Invalid formatting range.');
    }
    // Cobalt 0.1.0 emits stored attributes. Only interpret the formatting this
    // integration can safely render; never flatten unsupported stored content.
    if (/^<\/?(?:strong|em|u|a)>$/.test(item.tag)) {
      continue;
    }
    const link = /^<a href="([^"<>]*)">$/.exec(item.tag);
    if (!link) {
      throw new Error('cobalt-fragment: Unsupported formatting is retained.');
    }
    const href = link[1]
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
    if (!['http:', 'https:', 'mailto:'].includes(new URL(href).protocol)) {
      throw new Error('cobalt-fragment: Unsupported link address.');
    }
  }
  return {
    text: value.text,
    annotations: value.annotations.map((item) => ({
      range: [...item.range],
      tag: item.tag,
      order: item.order
    }))
  };
}

function members(graph, root) {
  let node = graph.one(root, cobalt + 'annotations', 'node');
  const result = [];
  const seen = new Set();
  while (node && node.id !== rdf + 'nil') {
    if (seen.has(node.id)) {
      throw new Error('cobalt-fragment: Cyclic annotation list.');
    }
    seen.add(node.id);
    const item = graph.one(node, rdf + 'first', 'node', true);
    result.push({ node, item });
    node = graph.one(node, rdf + 'rest', 'node', true);
  }
  return result;
}

function readFragment(graph, id, fallback = '') {
  const root = named(id);
  const text = graph.one(root, rdf + 'value', 'string')?.value ?? fallback;
  return validateFragment({
    text,
    annotations: members(graph, root).map(({ item }) => ({
      range: ['start', 'end'].map((key) =>
        Number(graph.one(item, cobalt + key, 'integer', true).value)
      ),
      tag: graph.one(item, cobalt + 'tag', 'string', true).value,
      order: Number(graph.one(item, cobalt + 'order', 'integer', true).value)
    }))
  });
}

function writeFragment(graph, id, value) {
  const fragment = validateFragment(value);
  const root = named(id);
  readFragment(graph, id);
  const old = members(graph, root);
  const entries = fragment.annotations.map((item, index) => ({
    item,
    node: old[index]?.node || named('urn:uuid:' + crypto.randomUUID()),
    subject: old[index]?.item || named('urn:uuid:' + crypto.randomUUID())
  }));
  graph.add(root, rdf + 'type', named(cobalt + 'Fragment'));
  graph.set(root, rdf + 'value', literal(fragment.text));
  graph.set(
    root,
    cobalt + 'annotations',
    entries[0]?.node || named(rdf + 'nil')
  );
  entries.forEach(({ item, node, subject }, index) => {
    graph.set(node, rdf + 'first', subject);
    graph.set(
      node,
      rdf + 'rest',
      entries[index + 1]?.node || named(rdf + 'nil')
    );
    graph.set(
      subject,
      cobalt + 'start',
      literal(item.range[0], xsd + 'integer')
    );
    graph.set(subject, cobalt + 'end', literal(item.range[1], xsd + 'integer'));
    graph.set(subject, cobalt + 'tag', literal(item.tag));
    graph.set(subject, cobalt + 'order', literal(item.order, xsd + 'integer'));
  });
  // Detached list members remain in the graph, including unknown statements.
}

const viewResourceCapability =
  'https://vocab.muze.nl/capabilities/view-resource';

// Experimental v1: semantic hints, not CSS or host design-system variables.
function viewAppearance(value = {}) {
  const result = {};
  for (const key of Object.keys(value)) {
    const hint = value[key];
    if (key === 'background' && hint === 'transparent') {
      result[key] = hint;
      continue;
    }
    if (
      ['foreground', 'background', 'accent'].includes(key) &&
      typeof hint === 'string' &&
      /^#[0-9a-f]{6}$/i.test(hint)
    ) {
      result[key] = hint;
    }
    else if (
      key === 'font' &&
      ['system-ui', 'serif', 'sans-serif', 'monospace'].includes(hint)
    ) {
      result[key] = hint;
    }
    else if (
      key === 'fontSize' &&
      Number.isFinite(hint) &&
      hint >= 12 &&
      hint <= 40
    ) {
      result[key] = hint;
    }
    else if (
      key === 'lineHeight' &&
      Number.isFinite(hint) &&
      hint >= 1 &&
      hint <= 2.5
    ) {
      result[key] = hint;
    }
    else {
      throw capabilityError('Unsupported appearance hint: ' + key, 'denied');
    }
  }
  return result;
}

function viewPresentation(value) {
  const scrolling =
    value?.interaction === 'interactive' && value.geometry === 'scroll';
  const bounded =
    ['passive', 'interactive'].includes(value?.interaction) &&
    value.geometry === 'bounded' &&
    ['contain', 'cover'].includes(value.fit);
  if (
    !value ||
    !(scrolling || bounded) ||
    typeof value.visible !== 'boolean' ||
    !Number.isFinite(value.width) ||
    value.width < 0 ||
    !Number.isFinite(value.height) ||
    value.height < 0
  ) {
    throw capabilityError('Unsupported view presentation.', 'denied');
  }
  return {
    interaction: value.interaction,
    geometry: value.geometry,
    ...(bounded ? { fit: value.fit } : {}),
    visible: value.visible,
    width: value.width,
    height: value.height
  };
}

// One region, one scoped connection. The caller renders all chrome with its own
// component system and supplies native window/load events; no renderer lives here.
class EmbeddedView {
  // connectTimeout: how long the provider may take to connect. Once it is
  // connected, it reports itself whether the view opened, however long a
  // large file takes to load.
  constructor({
    broker,
    frame,
    capability = viewResourceCapability,
    change = () => {},
    connectTimeout = 20000
  }) {
    Object.assign(this, { broker, frame, capability, change, connectTimeout });
    this.revision = 0;
    this.generation = crypto.randomUUID();
    this.controller = new AbortController();
  }
  async open(url, input) {
    const presentation = viewPresentation(input.presentation);
    this.url = new URL(url);
    // Distinguish consecutive views of the same URL. SimplyFlow may combine
    // the close/open attribute updates before the browser sees about:blank.
    this.url.searchParams.set('solid-apps-task', this.generation);
    this.ticket = this.broker.target
      ? await this.broker.beginEmbedded(
          this.url.href,
          this.capability,
          'launcher',
          'view'
        )
      : await this.broker.beginEmbedded(this.url.href, this.capability, 'view');
    if (this.retired) {
      await this.broker.endEmbedded(this.ticket.id);
      return;
    }
    this.change({ status: 'Loading view…', src: this.url.href });
    this.connectTimer = setTimeout(() => {
      this.timedOut = true;
      this.controller.abort();
    }, this.connectTimeout);
    try {
      const result = await this.broker.requestEmbedded(
        this.ticket.id,
        {
          ...input,
          version: 1,
          generation: this.generation,
          access: input.access || 'direct',
          appearance: viewAppearance(input.appearance),
          presentation
        },
        { signal: this.controller.signal }
      );
      if (this.retired) {
        return;
      }
      if (
        result?.version !== 1 ||
        result.generation !== this.generation ||
        result.ready !== true ||
        result.presentation !==
          presentation.interaction + '-' + presentation.geometry
      ) {
        throw capabilityError('Provider did not confirm a usable view.');
      }
      this.support = result;
      this.change({ status: 'Ready', ready: true, support: result });
      return result;
    }
    catch (caught) {
      // Stopping the wait cancels the request; say what really happened.
      const error = this.timedOut
        ? capabilityError(
          'The preview did not start in time. Try again, or open the file ' +
            'in its app.',
          'timeout'
        )
        : caught;
      if (!this.retired) {
        this.change({ status: error.message, failed: true, code: error.code });
      }
      throw error;
    }
    finally {
      clearTimeout(this.connectTimer);
    }
  }
  receive(event) {
    if (
      this.retired ||
      !this.ticket ||
      event.source !== this.frame.contentWindow ||
      event.origin !== this.url.origin
    ) {
      return;
    }
    if (event.data?.type !== 'solid-apps:embedded-ready') {
      return;
    }
    if (this.attached) {
      if (event.data.generation !== this.providerGeneration) {
        this.change({
          status: 'The viewer restarted. Retry to reconnect.',
          failed: true
        });
      }
      return;
    }
    this.providerGeneration = event.data.generation;
    this.attached = true;
    clearTimeout(this.connectTimer);
    const channel = new MessageChannel();
    const parent = this.broker.target || this.broker.parent;
    const origin = this.broker.target
      ? location.origin
      : this.broker.resume.origin;
    parent.postMessage(
      { type: 'solid-apps:embed-port', ...this.ticket },
      origin,
      [channel.port1]
    );
    this.frame.contentWindow.postMessage(
      { type: 'solid-apps:offer', ...this.ticket, state: null },
      this.url.origin,
      [channel.port2]
    );
  }
  async update(appearance, presentation) {
    return this.operation('update', {
      revision: ++this.revision,
      appearance: viewAppearance(appearance),
      presentation: viewPresentation(presentation)
    });
  }
  operation(operation, values = {}) {
    if (this.retired || !this.ticket) {
      throw capabilityError('View is no longer active.', 'disconnected');
    }
    return this.broker.updateEmbeddedView(this.ticket.id, {
      operation,
      generation: this.generation,
      ...values
    });
  }
  async close({ discard = false } = {}) {
    if (this.retired) {
      return true;
    }
    // No provider has received a connection before attachment, hence no draft.
    if (this.attached && !discard) {
      const result = await this.operation('prepare');
      if (result?.allowed !== true || result.frozen !== true) {
        this.change({
          status:
            result?.message ||
            'The viewer kept this view open. Finish or cancel its work first.'
        });
        return false;
      }
    }
    if (this.ticket) {
      try {
        await this.broker.endEmbedded(this.ticket.id);
      }
      catch (error) {
        if (!discard) {
          throw error;
        }
        // Explicit discard also removes an unreachable/revoked instance.
      }
    }
    this.retired = true;
    this.controller.abort();
    this.change({ status: '', src: 'about:blank', closed: true });
    return true;
  }
}

const valuePredicates = [
  prefixes.vcard + 'hasEmail', prefixes.vcard + 'hasTelephone',
  prefixes.vcard + 'url'
];
const personTypes = [prefixes.vcard + 'Individual', prefixes.foaf + 'Person',
  prefixes.schema + 'Person', 'http://schema.org/Person'];
function descriptionSubjects(node) {
  const subjects = { [node.id]: node };
  for (const predicate of valuePredicates) {
    for (const value of [].concat(valueAt(node, predicate) || [])) {
      if (value instanceof oldm.NamedNode &&
          (predicate !== prefixes.vcard + 'url' ||
           [].concat(value.a || []).includes(prefixes.vcard + 'WebID')) &&
          (valueAt(value, prefixes.vcard + 'value') !== undefined ||
            valueAt(value, prefixes.vcard + 'hasValue') !== undefined) &&
          ![].concat(value.a || []).some((type) => personTypes.includes(type))) {
        subjects[value.id] = value;
      }
    }
  }
  return subjects;
}

// OLDM's writer accepts a graph, but has no selected-subject option. Supply
// its read-only interface over the selected contact and its value nodes,
// retaining native literals without walking into other named contacts.
async function describeRecipient(node, document) {
  const graph = node.graph;
  const anonymous = new Set();
  function inspect(value, depth = 0) {
    if (depth > 24) {
      throw new Error('recipient: Contact structure is too deeply nested.');
    }
    if (value instanceof oldm.NamedNode) {
      return;
    }
    if (value instanceof oldm.BlankNode || value instanceof oldm.Collection) {
      if (anonymous.has(value)) {
        throw new Error('recipient: Shared or cyclic anonymous values cannot be exported safely.');
      }
      anonymous.add(value);
      for (const item of Object.values(value)) {
        inspect(item, depth + 1);
      }
    }
    else if (Array.isArray(value)) {
      for (const item of value) {
        inspect(item, depth + 1);
      }
    }
  }
  const subjects = descriptionSubjects(node);
  for (const subject of Object.values(subjects)) {
    for (const value of Object.values(subject)) {
      inspect(value);
    }
  }
  const turtle = await oldm.turtleWriter({
    subjects,
    baseURI: graph.baseURI,
    prefixEntries: (preference) => graph.prefixEntries(preference),
    fullURI: (value) => graph.fullURI(value),
    relativeURI: (value) => graph.relativeURI(value),
    getType: (value) => graph.getType(value)
  });
  const result = { '@id': recipientId({ '@id': node.id }),
    description: { turtle } };
  if (document && /^https?:/.test(document)) {
    result.document = documentUrl(document);
  }
  return result;
}

async function readRecipient(result, session) {
  serializable(result);
  const id = recipientId(result);
  const document = result.document ? documentUrl(result.document) : '';
  let graph;
  let source;
  if (result.description) {
    if (typeof result.description.turtle !== 'string') {
      throw new Error('recipient: Unsupported contact description.');
    }
    const native = new StateGraph(result.description.turtle, document || id);
    graph = oldm.context({ prefixes }).parse(
      result.description.turtle, document || id, 'text/turtle'
    );
    const selected = graph.get(id);
    if (!selected) {
      throw new Error('recipient: Description has no selected contact.');
    }
    const allowed = new Set(Object.keys(descriptionSubjects(selected)));
    if (native.quads.some((quad) => quad.subject.termType === 'NamedNode' &&
        !allowed.has(quad.subject.id))) {
      throw new Error('recipient: Description contains another named entity.');
    }
    const included = new Set();
    for (const subject of allowed) {
      for (const quad of ownedQuads(native, subject)) {
        included.add(quad);
      }
    }
    if (included.size !== native.quads.length) {
      throw new Error('recipient: Description contains unattached information.');
    }
    source = 'Selected contact data';
  }
  else if (document && session) {
    const read = () => loadDocument(session.client, document);
    graph = (await session.perform(read, { interactive: false })).graph;
    source = 'Address-book document';
  }
  else {
    throw new Error('recipient: The selected contact needs a document or RDF description.');
  }
  const node = graph.get(id);
  if (!node || Object.keys(node).length <= 1) {
    throw new Error('recipient: The document does not describe the selected contact.');
  }
  return { id, document, node, source };
}

// WAC §6.1. Missing or malformed information leaves the decision to the Pod.
function reportedWriteAccess(header, operation) {
  const modes = new Set();
  let hasUser = false;
  for (const part of (header || '').split(',')) {
    const value = part.trim();
    if (!value) {
      continue;
    }
    const parameter = /^([a-z]+)[ \t]*=[ \t]*"([a-z0-9 \t-]*)"$/i.exec(value);
    if (!parameter) {
      return null;
    }
    const group = parameter[1].toLowerCase();
    hasUser ||= group === 'user';
    if (group === 'user' || group === 'public') {
      for (const mode of parameter[2].trim().toLowerCase().split(/[ \t]+/)) {
        modes.add(mode);
      }
    }
  }
  if (modes.has('write') || (operation === 'add-member' && modes.has('append'))) {
    return true;
  }
  return hasUser ? false : null;
}

function validateAppState(state) {
  if (state === null) {
    return state;
  }
  if (
    !state ||
    typeof state.turtle !== 'string' ||
    Object.keys(state).some((key) => !['turtle', 'opaque'].includes(key)) ||
    (state.opaque !== undefined && typeof state.opaque !== 'string')
  ) {
    throw rdfError(
      'App state must contain Turtle and an optional opaque string.'
    );
  }
  const graph = new StateGraph(state.turtle);
  graph.assertWritable();
  for (const quad of graph.quads) {
    if (
      quad.subject.termType === 'NamedNode' &&
      !quad.subject.id.startsWith(stateScope)
    ) {
      throw rdfError('App state subjects must stay in ' + stateScope);
    }
  }
  if (ownedQuads(graph, stateScope).size !== graph.quads.length) {
    throw rdfError('App state contains unattached blank-node statements.');
  }
  if (!graph.quads.some((quad) => sameTerm(quad.subject, named(stateRoot)))) {
    throw rdfError('App state must describe its root.');
  }
  return state;
}

// App-local native graph owner. Views read projections; updates touch only
// explicitly owned predicates and retain all unknown native statements.
class AppState {
  constructor() {
    this.graph = new StateGraph();
  }
  restore(state) {
    validateAppState(state);
    this.graph = new StateGraph(state?.turtle || '');
    this.opaque = state?.opaque;
  }
  read(predicate, kind = 'string', subject = named(stateRoot)) {
    const term = this.graph.one(subject, predicate, kind);
    if (term) {
      return kind === 'iri' ? term.id : term.value;
    }
    return '';
  }
  set(predicate, value, kind = 'string', subject = named(stateRoot)) {
    let term;
    if (value !== undefined && value !== null && value !== '') {
      term = kind === 'iri' ? named(value) : literal(value, xsd + kind);
    }
    this.graph.set(subject, predicate, term);
  }
  snapshot() {
    this.graph.set(
      named(stateRoot),
      apps + 'stateVersion',
      literal(1, xsd + 'integer')
    );
    const result = { turtle: this.graph.write() };
    if (this.opaque !== undefined) {
      result.opaque = this.opaque;
    }
    return validateAppState(result);
  }
}

// Reading a whole file and writing it at another address, shared by the
// resource lifecycle (Presenter, Notebook) and the Files trash.

async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
// Reads a whole file with its strong ETag; null when it does not exist.
async function readFile(client, url) {
  const response = await client.get(url, {
    redirect: 'error',
    headers: { Accept: '*/*' }
  });
  if (response.status === 404) {
    return null;
  }
  requireOk(response);
  const etag = response.headers.get('ETag');
  if (!strongETag(etag)) {
    throw new Error(
      'resource-lifecycle: This server supplies no strong file validator. No content was removed.'
    );
  }
  const type =
    response.headers.get('Content-Type') || 'application/octet-stream';
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { bytes, etag, type, digest: await digest(bytes) };
}
// The bytes to write when a file read from operation.source is stored at
// operation.target. Turtle is re-based so its addresses keep their meaning;
// other RDF formats that may hold relative addresses are refused.
function copyBytes(content, operation) {
  const type = content.type.split(';')[0].trim().toLowerCase();
  if (type === 'text/turtle') {
    const graph = new StateGraph(
      new TextDecoder('utf-8', { fatal: true }).decode(content.bytes),
      operation.source
    );
    graph.base = operation.target;
    return new TextEncoder().encode(graph.write());
  }
  if (
    [
      'text/n3',
      'application/trig',
      'application/n-quads',
      'application/rdf+xml',
      'application/ld+json'
    ].includes(type)
  ) {
    throw new Error(
      'resource-lifecycle: This RDF format cannot be relocated safely here. The source is retained.'
    );
  }
  return content.bytes;
}

const editPreferenceSectionCapability =
  'https://vocab.muze.nl/capabilities/edit-preference-section';

// Metadata only. No component source or credentials cross this boundary.
function preferenceSections(value = [], origin) {
  if (!Array.isArray(value) || value.length > 16) {
    throw capabilityError('Invalid preference sections.', 'denied');
  }
  const ids = new Set();
  return value.map((section) => {
    if (
      !section ||
      typeof section.id !== 'string' ||
      !/^[a-z][a-z0-9-]{0,79}$/.test(section.id) ||
      ['appearance', 'language', 'opening', 'providers'].includes(section.id) ||
      ids.has(section.id) ||
      typeof section.label !== 'string' ||
      !section.label.trim() ||
      section.label.length > 120
    ) {
      throw capabilityError('Invalid preference section identity.', 'denied');
    }
    let url;
    try {
      url = new URL(section.url);
    }
    catch {
      throw capabilityError('Invalid preference section URL.', 'denied');
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.origin !== origin
    ) {
      throw capabilityError(
        'Preference section must belong to its caller.',
        'denied'
      );
    }
    const workspaceKeys = section.workspaceKeys || [];
    if (
      !Array.isArray(workspaceKeys) ||
      workspaceKeys.some(
        (key) =>
          !['filesRoot', 'contactsResource', 'launcherResource'].includes(key)
      )
    ) {
      throw capabilityError('Unsupported workspace setting grant.', 'denied');
    }
    ids.add(section.id);
    return {
      id: section.id,
      label: section.label,
      url: url.href,
      workspaceKeys: [...new Set(workspaceKeys)]
    };
  });
}

// Explicit host-owned text contracts. No resource read/write authority is implied.
const viewTextCapability =
  'https://vocab.muze.nl/capabilities/view-text';
const createTextCapability =
  'https://vocab.muze.nl/capabilities/create-text';
const editTextCapability =
  'https://vocab.muze.nl/capabilities/edit-text';
function textDraft(value) {
  if (
    !value ||
    value.version !== 1 ||
    value.access !== 'host-draft' ||
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.text !== 'string'
  ) {
    throw new Error(
      'text-capabilities: Expected an identified host-owned text draft.'
    );
  }
  return { version: 1, access: 'host-draft', id: value.id, text: value.text };
}

export { selectRecipientCapability as $, resource as A, solid as B, collection as C, createSolidMetroClient as D, requireOk as E, sameGraph as F, validateFragment as G, rdf as H, writeFragment as I, documentUrl as J, parentContainer as K, LocalAccountIndex as L, ManagedApp as M, loadContainerMetadata as N, metadataState as O, PortConnection as P, xsd as Q, graph as R, StateGraph as S, strongETag as T, readFile as U, copyBytes as V, WorkspaceBroker as W, digest as X, copyDocument as Y, saveLinkMetadata as Z, selectionUrl as _, apps as a, browseCapability as a0, stateRoot as a1, rdfError as a2, stateScope as a3, readFragment as a4, cobalt as a5, SolidAdapter as a6, reportedWriteAccess as a7, unmarkResourceDeleted as a8, storageRoot as a9, handleRedirect as aA, markResourceDeleted as aa, linkTargets as ab, linkState as ac, readFragmentRoute as ad, readRecipient as ae, browseRequest as af, AppState as ag, viewResourceCapability as ah, EmbeddedView as ai, editPreferenceSectionCapability as aj, readLaunchContext as ak, validateAppState as al, ownedQuads as am, workspaceSettingKeys as an, describeRecipient as ao, acceptsN3Patch as ap, recipientId as aq, preferenceSections as ar, textDraft as as, editTextCapability as at, createTextCapability as au, viewTextCapability as av, termText as aw, profileSubject as ax, viewPresentation as ay, viewAppearance as az, literal as b, loadDocument as c, saveDocument as d, parseLaunchUrl as e, launchUrl as f, prepareDefinition as g, httpUrl as h, idOf as i, logoutAccount as j, authorizeProvider as k, local as l, many as m, named as n, oldm$1 as o, prefixes as p, accountAddress as q, connectSession as r, sameTerm as s, capabilityError as t, editPreferencesCapability as u, valueAt as v, writeFragmentRoute as w, editProfileCapability as x, exposeDefinition as y, workspace as z };
//# sourceMappingURL=data.js.map
