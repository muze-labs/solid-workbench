# Solid Apps data composition

Experimental application integration package. This is the suite's composition
of published Solid libraries, not a new persistence framework.

`capabilities.mjs` exposes renderer-independent `ManagedApp`, `PortConnection`
and the browse capability contract. `ManagedApp` connects to its Launcher opener,
registers capabilities, publishes `getState()` native Turtle with an optional app-owned opaque string and calls `restoreState(state)`.
Providers receive `onRequest(event)`, answer with `respond(event.id, { result })`
or `{ error: { code, message } }`, and clear selection UI through `onCancel`.
Validate returned URLs with `selectionUrl`. Calls have cancellation, timeout and
disconnect handling; invocations are not replayed on reconnect. A new client
registers with `restoring: true`, then publishes state and sends `ready` after
restoration. `restore-error` reports setup failure. Closed-port resumes explicitly
request reconnection; same-instance reconnection reuses live state/restoration
rather than resetting UI drafts. Stale channel tasks cannot publish into a new
channel. Launcher checkpoints ready apps with a ten-second deadline, reports
failures per app and never closes apps using a silently substituted cached state.

`workspace-broker.mjs` owns browser windows, instance identity, private ports and
explicit route policy. `whenReady(id, { signal, timeout })` waits for a verified
ready instance and reports cancellation, blocked/closed windows and setup errors.
Configured capabilities use `beginEmbedded`, `requestEmbedded` and `endEmbedded`
with owner-scoped tickets; ordinary managed windows are not a live picker pool.
The obsolete `request`, `allow` and Launcher `chooseFiles` APIs are removed.
`PortConnection.close()` sends a disconnect frame before local settlement.
Malformed envelopes close the connection; structured-clone payloads retain
capability-specific validation. The presenter detects iframe navigation and
changed provider generations and offers explicit recovery without replay.
Native state and selected descriptions have no inherited 64 KiB cap. Unknown
RDF, including retired instance grants, remains preserved and uninterpreted.
`workspace-state.mjs` uses the published Solid Workspace
IndexedDB source for local state and native RDF for conditional Pod checkpoints.
A successful workspace PUT can omit its ETag. That checkpoint stays
acknowledged. The next explicit write refreshes its validator. A local
digest covers the full target graph so a change to an unknown term can
trigger review even after a reload. Blank node renaming alone may also
trigger a conservative review across reloads.

After a 412, a fresh read matching the proposed graph acknowledges the
save. If the original graph is unchanged and the Pod supplies a different
strong validator, an ordinary checkpoint can retry once. Retired snapshot
cleanup always requires an explicit save. Changes in flight remain local.
Closing skips duplicate writes during an active save.

`reviewConflict(session, url)` loads the current native Pod document.
`resolveConflict(session, url, 'local' | 'pod')` requires that review.
Keeping local prepares a conditional save against the reviewed ETag.
Using Pod changes the local snapshot without a PUT. An unresolved
412 revokes review. Credentials and reconnect keys are excluded
from public snapshots. See the [workspace guide](../../broker/README.md) and
[design](../../design/solid-managed-workspace.md). These are experimental suite
interfaces; capability routing grants no Solid authorization.

- Root export: native `oldm` context with the Turtle backend, shared vocabulary
  prefixes, URI helpers, conditional `loadDocument`/`copyDocument`/`saveDocument`,
  and `connectSession` for WebID discovery and the Metro authentication lifecycle.
- `collection.mjs`: `openCollection(name, options)` opens an IndexedDB-backed
  SimplySolid resource. `connect(session, url)` connects and synchronizes it.
  The returned `collection` is the published library API, not a second model.
- `link-metadata.mjs`: discovers the parent container description from HTTP Link
  headers and writes conditional `lm:deleted` metadata. It never physically
  deletes resource bytes. Missing descriptions and conflicts are failures.
- `launch.mjs`: validates and reads launch fragments, and builds application
  URLs carrying the current WebID and a full resource URL. Nested resource
  fragments survive. `parseLaunchUrl()` also returns the remaining URL for the
  optional `#app-fragment?parameters` form; `%3F` is not a separator. The codec
  is pure; receivers apply any address cleanup. URL context grants no authority.
  Pass `parameterLocation: 'query'` to the builder context or reader options
  for explicit server-side query support; the default remains `fragment`.
  Omit `webId` for anonymous generation. Reserved WebIDs are removed from both
  locations; `resource` is emitted only if supplied.
  See the suite's
  `design/solid-app-launch-context.md` contract for independent consumers.

`saveDocument` rejects existing documents without an ETag and uses If-Match;
new documents use If-None-Match. It returns the new ETag when supplied; callers
must reload before another edit when that response omits its validator. A failed write does not
imply rollback of a server-side change; reload before retrying an uncertain result.

`session.perform(operation, { interactive })` owns the authentication popup for
an operation, closing it afterward. Interactive operations must start from a
user gesture. Background operations pass `interactive:false` and never open one.
See the suite README for known scope and manual sign-in verification still needed.

`session.client` sends the login (Solid-OIDC access token) with every write
(PUT, POST, PATCH, DELETE), so each write and its body are sent once. Reads
add the login only after the server answers 401 or 403, so public reads do not
identify the user. Send notifications to a Linked Data Notifications inbox with
`session.inboxClient`, which adds the login only on such a challenge.

A `WAC-Allow` header describes the agent that sent the request (WAC §6.1), so
an anonymous response to a public resource does not show the signed-in user's
access. Make requests whose `WAC-Allow` decides what the user may do through
`session.sendAsUser((client) => client.head(url))`. It returns
`{ result, asUser }`: the request carries the login when one is stored and
usable without asking the user to sign in. Otherwise it is sent as usual and
`asUser` is `false`; treat the reported access as unknown and let the Pod
decide when the user writes.

`session.logout()` disables that session/client, closes its reserved popup and
clears the account's OAuth2/ID-token values through Metro's public stores. It
preserves issuer discovery/client registration, other accounts and user data.
This bridge uses the issuer + WebID scope of the published Metro-OIDC version.
It does not revoke tokens or end the provider's own login session. The owning UI
removes its remembered WebID and reloads to discard connected resource handles.


`ResourceLifecycle` owns confirmed physical file operations, validators/digests,
conditional copy/removal, advertised parent metadata and durable retry stages.
`begin({ kind, source, target, confirmed, context })` accepts an optional native
`StateGraph` context. Its statements are committed with the prepared operation
in the same local source, then preserved through all stages; they cannot replace
engine-owned state. `graph` exposes the native journal; `pending` projects only
physical operation fields. Acknowledge/cancel clears both intent and context
only after storage confirms the clear. Same-instance app command guards still
serialize operations; no cross-tab lock or new synchronization engine is added.

`CollectionFileOperation` owns the collection association and completion bridge.
It accepts the same constructor options, including the app/account's existing
journal source. `begin` additionally takes `collection` and `entry` (both or
neither), using existing native predicates so unfinished journals remain usable.
After `begin`/`retry`, call
`finish({ collection, openCollection, applyLocal })`. It acts only after physical
completion, opens the associated collection if needed, repairs/removes membership,
syncs it, awaits the app's local repair/disposal callback, then acknowledges.
Any failure leaves completed physical intent available for reconciliation retry.
A completed retry does not repeat the destructive request. The app keeps its
confirmation, dirty guards, editor/view lifecycle, dialogs and local retention
policy; Notebook retains drafts and Presenter purges deleted copies. Standalone
files omit membership while still requiring local reconciliation. Files'
tombstone-only deletion remains a separate contract. These are private suite
integration APIs, not a new published package or a changed protocol version.

`CapabilityParticipant` is the private protocol participant for an app that owns
its host integration. It has no framework, Solid client, browser-launch or
storage dependency. Import it from `@muze-labs/solid-app-data/capabilities.mjs`.
The existing module also exports `PortConnection` and the Workbench browser
adapter `ManagedApp`; the participant is not a new protocol version or package.

Construct with `name`, `capabilities`, `onRequest`, `onCancel`, `canClose`,
`getState`, `restoreState`, `beforeCheckpoint`, `onContext` and `onState` as needed.
`connect(port, { identity, state })` registers, applies host context, restores,
publishes state and reports readiness; failed restoration reports `restore-error`
and leaves `ready` false. `onState` receives that error for app-owned feedback.
Check `ready` after awaiting `connect`: a reported startup failure does not throw
through this handshake. The integrator must authenticate the window source,
origin and expected offer/ticket before passing its transferred port. This API
does not make an arbitrary message or a claimed WebID trustworthy.

Use a stable string `identity` for the same restored host slot. Reconnecting that
identity does not restore an older checkpoint over newer local edits. A different
identity restores the supplied state. Keep the existing native envelope
`{ turtle, opaque? }`; the optional app-owned opaque string is not a substitute
for native main state. Set `transient: true` for a task that must not automatically
publish persistent state. `embedded: true` enables app-supplied `onView` dispatch.

`onRequest` receives a local request `id` alongside the capability/input. Complete
it once with `respond(id, response)`; `onCancel({ id })` retires the matching UI.
The app decides what request/result means and when `canClose` allows departure.
`disconnect()` retires the port and pending requests; it does not grant permission
to discard drafts, delete local state or close a started editor. Keep app-owned
recovery durable independently. A failed startup is distinct from an active view
holding unsaved edits. Reconnection never replays an outstanding selection.

`ManagedApp` reuses that same participation implementation while retaining the
Workbench task URL, opener/parent binding, session resume, presentation/focus,
preferences authority and broker conventions. Independent apps can instead own
those decisions. The cross-origin picker in `test/provider-browser.mjs` exercises
this direct API; the separate raw-wire recipient/view peers intentionally keep
hand-written framing to test compatibility independently of the shared client.

### App-hosted Preferences sections (experimental)

An `edit-preferences` request may include `sections: []` or section metadata:

```js
{
  owner: selectedWebId,
  app: 'https://notes.example/app',
  sections: [{
    id: 'notes-settings',
    label: 'Notes',
    url: 'https://notes.example/settings'
  }]
}
```

The broker supplies the requester's origin. Each section URL must have that
origin, use HTTP(S), and contain no credentials. Labels are plain text. There
may be at most sixteen sections with distinct identifiers; the common section
identifiers are reserved. Supporting an app identifier does not bypass selected
owner or capability checks. An empty list exposes common settings only.

A suite shell app sets `host.preferenceSections` to advertise these descriptors
when its account menu opens Preferences. Other apps can send the same request
without importing the suite UI. Preferences never imports provider JavaScript.
The provider page must permit framing by the chosen Preferences host.

Preferences renders the chosen section in an app-hosted document through a local
broker restricted to that URL and
`https://vocab.muze.nl/capabilities/edit-preference-section`. This is the existing
embedded-view lifecycle: input includes `version: 1`, `generation`, `owner`,
`section`, optional workspace identity, appearance and interactive/scroll
presentation. Confirm `{version: 1, generation, ready: true,
presentation: 'interactive-scroll'}` only when the section is usable. Handle
`view` operations through the existing participant `onView` API. `prepare` must
refuse closure while edits are not durably retained, or return
`{allowed: true, frozen: true}` and stop accepting edits. Validate generation and
owner in the provider; settings persistence and recovery remain app-owned.

A failed provider is retained until safe close or explicit discard. Common
settings remain usable when a provider has not started. An already-started
provider may veto navigation to preserve edits. The host cannot make uncached
provider code available offline, nor can it guarantee recovery of a provider
that does not implement its own durable drafts.

For existing suite workspace settings only, metadata may declare `workspaceKeys`
from `filesRoot`, `contactsResource`, and `launcherResource`. The section may
call `preferences-workspace` through its scoped port with `owner` and either
`operation: 'read'` or `operation: 'settings'`, `revision`, `values`. Preferences
fixes the target to the calling workspace, filters reads to declared keys and
rejects other writes/operations or a changed owner. It forwards to the existing
Workbench writer; it does not create another writer. Independent app-specific
settings remain the app's own native data, not a generic extension of this bridge.

Files' account-menu settings use this provider path. The standalone Preferences
application selector and other existing built-in panels retain their legacy
composition in this slice; this is not a claim that every built-in panel has
been migrated. No public protocol/package release is implied.
