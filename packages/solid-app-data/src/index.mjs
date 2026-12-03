import './metro-runtime.mjs';
import { httpUrl, documentUrl } from './url.mjs';
export { httpUrl, documentUrl } from './url.mjs';
import { sameGraph } from './state-rdf.mjs';
import {
  authorizationTransport,
  refreshAuthorizationUrl
} from './authorization.mjs';
import { createSolidMetroClient, authorizePopup } from '@muze-labs/jsfs-solid';
import { folderOf, storageHolding, storageRoot } from './storage.mjs';
export { default as oldm } from './oldm.mjs';
export { SolidAdapter, createSolidMetroClient } from '@muze-labs/jsfs-solid';
export const prefixes = {
  vcard: 'http://www.w3.org/2006/vcard/ns#',
  foaf: 'http://xmlns.com/foaf/0.1/',
  schema: 'https://schema.org/',
  dcterms: 'http://purl.org/dc/terms/',
  pim: 'http://www.w3.org/ns/pim/space#',
  lm: 'https://purl.org/pdsinterop/link-metadata#',
  apps: 'https://vocab.muze.nl/solid-apps#'
};
export const many = (value) =>
  value == null ? [] : Array.isArray(value) ? value : [value];
export const valueAt = (subject, iri) =>
  subject?.[subject.graph?.propertyName(iri) ?? iri];
export const idOf = (value) => value?.id ?? String(value ?? '');
export function profileSubject(document, resource) {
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

export function requireOk(response) {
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
export async function loadDocument(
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
export async function copyDocument(document) {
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
export function strongETag(value) {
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
export async function saveDocument(client, document, options = {}) {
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
export function logoutAccount(webId, issuer) {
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

export async function connectSession(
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
