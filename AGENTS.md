# Solid Apps engineering rules

## Required development workflow

Use the Spiral Developer workflow for implementation in this repository. Read
[Spiral operating instructions](.spiral-core/AGENTS.md) and the project's
[context and integration policy](.spiral/project-context.md) before starting or
continuing implementation. Follow the governing roadmaps and record cycle
scope, evidence, evaluation and human acceptance under `.spiral/`.

Implementation changes, including product code, build configuration,
dependencies and tests, belong on a dedicated `spiral/<CYC-id>-<short-goal>`
branch with a matching cycle record. Confirm the cycle goal and verify the
actual branch before implementation. Existing planning does not waive cycle
isolation. Do not implement on `main`, merge an Active cycle, or treat passing
tests as human acceptance. Preserve existing work when correcting missing
cycle bookkeeping, and record the correction without inventing past approvals.

Documentation-only changes may be made outside a cycle; Git history is
sufficient for those changes. This exception does not cover implementation
mixed into a documentation update.

Standing maintainer authorization: when the maintainer marks a cycle accepted,
treat that acceptance as a request to commit the cycle, normally merge it into
`main`, and push `main` after the required verification and prospective integration
checks. Once the normal merge is successfully pushed, delete merged cycle
branches locally and on the remote; retain their commits through merge history.
Keep unmerged cycle branches. A merged cycle branch need not be newly published
just to delete it. No separate delivery confirmation is needed.
This includes CYC254, accepted immediately before this rule was established.
Package publication and separate deployment still require explicit instructions.
Outside this acceptance rule, do not commit, merge or publish unless asked.

## Feature guardrails

Apply these maintainer-confirmed constraints to every new feature:

- Keep each app focused on a coherent user purpose. When a feature introduces a
  separate task, consider a separate app connected through capabilities. Choose
  boundaries around useful workflows rather than an arbitrary feature count.
- Design local-first and mobile-first from the start. Define locally available
  data, offline behavior and preservation of edits through reload, reconnection,
  authentication failure and conflicts. Design and verify the core phone workflow
  before expanding it to desktop; do not assume uncached data is available offline.
- Accessibility is a delivery condition. The core task must work with keyboard
  and assistive technology. Prefer native controls and design labels, focus,
  feedback and equivalent gesture alternatives with the feature. Redesign or
  defer a feature whose core interaction cannot be made accessible.
- Keep useful interaction affordable on slow connections. Retain the existing
  advisory target of less than 200000 bytes of gzipped JavaScript per complete
  app graph, including required shared dependencies and the auth callback. This is
  a download goal, not a build gate. Size excesses may emit warnings but must
  never fail builds or prevent `npm run dev` from starting. Also assess cold
  first-load HTML, CSS, fonts, images and required requests, and time to a real
  core task. A loading shell is not
  meaningful interaction. Optional features may load later; do not hide the core
  task's cost behind a small entry bundle or an assumed warm cache.

Before implementation, briefly record the app boundary, offline/recovery behavior,
phone interaction, accessible core interaction and download impact in the cycle.
Evaluate those same claims with appropriate evidence, distinguishing automated
checks from keyboard/assistive-technology and usability review. Keep code readable
for people altering their apps; do not trade clarity for clever size tricks.
See the [standing guardrails](design/solid-apps-roadmap.md#standing-feature-guardrails).

## Engineering requirements

This is the Muze-owned Solid Apps monorepo. It explicitly adopts:

- [Muze architecture philosophy](ARCHITECTURE-PHILOSOPHY.md).
- [Muze engineering culture](https://github.com/muze-labs/spiral-developer/blob/main/cultures/muze-engineering.md).
- [Muze library stewardship](https://github.com/muze-labs/spiral-developer/blob/main/cultures/muze-library-stewardship.md)
  for our shared packages and developer tooling.
- [Maturity policy](https://github.com/muze-nl/.github/blob/main/maturity-policy.md).

Whenever changing code that implements a published specification, double-check
the relevant specification sections before making the change. Verify the
applicable version, required versus optional behavior, and conditions for each
supported workflow. Do not generalize a requirement from one profile or extension
to the whole protocol. Record the specification references and check that tests
cover the affected supported workflows; passing existing tests does not replace
checking the specification.

Required reading before designing or changing an app:
[Moldable Solid Apps](design/Moldable-Solid-Apps.md). Apply its rules for apps
today so each app exposes editable feature datasets for the future in-app IDE.
Authored readable inspection sources are optional, version-matched build assets;
normal startup and use must not fetch them. Keep the operational feature datasets
in the runtime. The IDE itself remains future roadmap work.

Required reading before starting any work that needs CSS:
[Browser Styling Guide for AI](design/Browser-Styling-Guide-for-AI.md).
Apply its styling, component-boundary and browser-verification rules when
creating or modifying HTML and CSS.

Reuse SimplyFlow and the other Muze libraries wherever their public APIs
reasonably meet the requirement. Inspect the installed APIs, documentation and
existing suite composition before adding infrastructure. Prefer direct library
calls or thin app-specific bridges over parallel implementations or wrappers
which merely rename a call. If an API cannot meet a required contract, record
the concrete gap and keep the extra code limited to it.

Use SimplyFlow exclusively for runtime content rendering. Keep markup in HTML
and bind dynamic text, lists, attributes, visibility and commands through
SimplyFlow. Escape plain text with `escape_html`; list command values use
`:value.id` (or another item property). Do not add a second renderer or manually
build content DOM. Templates are composed at build time so View Source stays useful.
Use SimplyFlow's state, effects and bindings where they fit. Functions which
derive view data and update SimplyFlow data are allowed; they must leave content
rendering to SimplyFlow rather than assign HTML or rebuild DOM themselves.

Use SimplyFlow's model feature for UI lists that need filtering, sorting,
paging or other supported list transformations. Reuse its model effects and
options instead of maintaining equivalent array-processing pipelines in
commands or render/update helpers. App-specific predicates and comparators
belong in the model configuration and editable feature entries. Commands and
actions update model options; SimplyFlow binds the resulting view. Keep the
source data and native RDF authoritative; a list model is only a UI projection.

Use jaqt for app-owned selection, sorting and filtering of arrays of objects
where it simplifies the code. Combine jaqt queries with SimplyFlow model effects
when useful: the model owns reactive options and the bound view, and jaqt
expresses the query within that pipeline. Do not maintain a second equivalent
pipeline beside the model. Use the installed public APIs and preserve source
objects, native RDF identity and unrelated data.

Native operations which are not content rendering remain direct: dialog/popover lifecycle,
focus, form reset/file selection, download activation, and document-wide language,
theme and text-size settings. Add exceptions only for a concrete browser need.

Route application HTTP, including public/anonymous reads, through the configured
Metro clients and existing data APIs. Reuse `session.client`,
`createSolidMetroClient`, `session.perform` and the suite's document helpers as
appropriate. Do not add app-owned `fetch`/`XMLHttpRequest` paths or duplicate
HTTP, authentication, token, retry or discovery mechanisms already provided by
the Muze stack. Use oldm with oldm-turtle for RDF parsing/writing, SimplySolid
for supported collection workflows, and Solid Workspace for supported storage
and synchronization workflows. App-specific policy and missing integration
belong in narrow bridges, preserving the libraries' contracts.

Keep native RDF authoritative. UI projections and edit drafts must not replace
shared graphs. Preserve unknown terms, multiple values, identity, and other
subjects. Ignore unknown predicates when reading/projecting; preserve them on
write. Validate the fields we interpret rather than imposing a datatype
allowlist on the whole resource. Refuse unsupported structured edits rather than
flattening them.
Profile editing is shared by Contacts and Profile; storage policy stays outside
the profile view. Preferences use the profile's `pim:preferencesFile` link.

Turtle is the native persistence format for Solid Apps. Model the main state as
native RDF statements with appropriate terms and typed scalar values. Do not
write JSON inside Turtle string literals, including `rdf:JSON`, escaped JSON,
serialized snapshots or baseline blobs in Pod resources, local Turtle caches,
fixtures or migrations, except for the explicitly authorized experiment below.
If a native RDF representation cannot be found in any other case, explain the
concrete issue to the maintainer and resolve it together before writing; do not
invent an exception.

For the unreleased workspace format, the maintainer explicitly authorizes
discarding the retired `apps:snapshot` predicate only on the current workspace
root during an explicit conditional native save. Ignore its value on read;
do not decode/import it or discard other unknown RDF. Background close cannot
perform this one-time cleanup. Other JSON-in-Turtle writes remain forbidden.

The sole authorized exception is a separate, optional app-owned opaque state
string, which may experimentally contain JSON. The app interprets it itself;
the workspace/broker only preserves and returns it. The main state must remain
linked data; do not hide it in that field or use the exception for whole-workspace
snapshots or persistence baselines. This is an explicit interoperability test,
not a preferred persistence pattern: the maintainer considers JSON embedded in
Turtle undesirable and expects objections to it.

Deleting in Files moves the file or folder into `.trash/` at the root of the
storage it lives in, with a Turtle record of its original location so it can
be restored there; restoring never overwrites. In the user's own storage,
`.trash/` gets an owner-only access rule; Files warns when it cannot verify the
trash is private. Where the Pod keeps PDS Interop link metadata, the original
location also gets `lm:deleted`. Link metadata is written with N3 Patch where
the description accepts it, otherwise with a conditional PUT. While not
connected, a move to the trash is remembered on the device and carried out
once connected. Permanent deletion (HTTP DELETE, deepest first for folders)
happens only when the user explicitly chooses it and confirms what it removes;
an empty folder gets a plain confirmed delete. Never delete in response to a
failure. Other moves are not implemented.

Keep app-specific assumptions in this monorepo until independent reuse justifies
a lower library. External dependencies must be npm versions, not sibling links.
New shared packages stay experimental under `@muze-labs`; publication readiness
requires its own review. Do not change the shared OLDM parser default: this app
composition selects oldm-turtle and the build checks that N3 is absent.

Write app code for people who will inspect and alter it through the moldable
IDE, including people without a professional programming background. Prefer
self-explanatory names, straightforward control flow and clearly named steps
over clever tricks or dense expressions. Make inputs, state changes and effects
easy to follow. Use direct library APIs where they clarify the work; avoid
unnecessary indirection and abstractions that require learning a private coding
style. Explain non-obvious reasons in comments, and simplify code before adding
comments that merely translate it. Readability is a product requirement for
moldability, not just a contributor preference.

Prefix globally exposed app handles and reusable design-component names so
loading a component into another app cannot cause accidental collisions. Shared
design exports, commands, actions, template/style entries, CSS classes/properties
and HTML IDs use a library/component prefix, such as `solid` in JavaScript or
`solid-` in CSS and markup. Keep the existing `ds-` namespace for The DS
primitives.
App-instance state and local variables remain scoped and should use clear names.
Scope component DOM queries to their owning container rather than assuming a
single global instance.

Use braces around control-flow bodies, readable intermediate values, and roughly
80-column source. Put else/catch/finally on their own lines. Prefix thrown errors
with their module. Test observable contracts, including failure and preservation
of data; avoid tests which simply repeat implementation structure.

Run `npm run check`; for UI changes also run `npm run test:browser` (Chrome needed).
Follow the accepted-cycle delivery authorization above; otherwise do not commit
or publish unless asked. Existing user work in other repositories
is outside this change.

Use the original `poef/solid-apps` Contacts visual language: blue accent, square
controls, panel layouts and compact account dropdown. App navigation belongs only
to the Launcher. Each app owns its toolbar; the shared account menu contains
WebID/connection and Preferences. Contacts renders profiles inline.

Avoid jumping content in every app: do not insert transient or background status
messages (such as saving, syncing, pending-device notices or completion
confirmations) into document flow above active content. Use the shared toast
notification (`host.notify`) for transient status, progress and completion
messages, and keep inline messaging only for persistent validation errors or
empty states.

Signal work in progress in every app: whenever a button press or link click
starts an operation that may take noticeable time (such as Pod reads, writes,
deletes, or sync), immediately give the user a loading signal so the interface
never feels unresponsive. Default to the shared progress toast
(`host.notify(message, { progress: true })` / `host.clearProgress()`), matching
file upload feedback.

Pass app route and launch parameters as fragment parameters (`#key=value&...`,
standard query-string syntax using `#` instead of `?`) through the shared
`readFragmentRoute` and `writeFragmentRoute` helpers. Avoid inventing custom
path-like fragment formats or mixing `#` routes with `?` suffixes.
