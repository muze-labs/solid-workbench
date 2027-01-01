# Solid Workbench and apps roadmap

The [open-web Launcher and reusable app components roadmap](workbench-component-roadmap.md) inventories existing app UI and proposes the next personal-app work on web shortcuts, author documentation, component extraction and large tables.

## High priority — keep app route state in URL fragments

Maintainer priority decision, 30 November 2026. Use hash parameters by
default for client-side navigation and launch context across all Solid
Workbench apps. Fragment values are kept out of HTTP request URLs and
the corresponding server access logs. Files is the first known migration
case. Its `folder` and `file` values currently use the query string,
while `webid` and `resource` already use hash parameters.

Audit links, launch helpers and route readers across the suite. Migrate
app-owned route values to fragments, keep old deep links readable during
the transition, and update the browser URL after reading a legacy route.
Keep the query and fragment of an actual Pod resource URL intact when
carrying it as a route value. Preserve protocol-required query parameters,
including authorization callbacks.

Verify deep links, reload, Back and Forward, managed restoration and
cross-app launches. Check the HTTP requests for generated and migrated
routes so filenames, folder names, WebIDs and resource identifiers are
absent from app-page request URLs.

## Navigate and rearrange Launcher shortcuts with the keyboard

On 1 January 2027 the maintainer requested arrow-key navigation and
Delete for Launcher icons. Apply these keys only when a shortcut has
focus. Leave menus, dialogs and text fields in control of their own keys.

- **Arrow keys** move focus to the next icon in that direction. Reveal
  the adjacent screen when crossing a screen boundary.
- **Delete** uses the existing Delete shortcut action. Keep the app and
  its data intact. Focus the nearest remaining shortcut or Add apps when
  the Launcher is empty. Ignore repeated Delete events from a held key.
- **Shift + Arrow** is the proposed way to move the focused icon itself.
  Reuse the existing ordering and screen membership rules. Keep focus
  on the moved icon and announce its new screen and position. Keep
  **Move to…** available for choosing a distant or new screen.

Check short final rows, screens of different heights and enlarged text.
Verify that navigation alone never changes the layout and that moves
survive an offline reload and reconnection.

## Core apps release, 25 November 2026

One four-phase cycle covers Contacts and contact selection, Files and shared
dialogs, public Profile, and phone vCard import. The first Profile release
prioritizes public identity and contact information. Track résumé and
education, skills, languages, projects, and social accounts for subsequent
SolidOS parity work. [Cycle scope and evidence](../.spiral/cycles/CYC-20261125-QG24H-320.md)

### CYC320 follow-up after acceptance, 28 November 2026

The maintainer accepted the four core workflows with the following work
outstanding. The [closeout evidence](../.spiral/evidence/EVD-20261125-QG24H-323.md#closeout-review-28-november-2026)
records the fixtures, measurements and limits.

| Follow-up | Completion check |
| --- | --- |
| Live sign-in | After the maintainer's issuer repair, retry interactive sign-in on solid-01 and check access to a private test resource. Recheck the reported iGrant login. Workbench keeps the request nonce. |
| SolidOS and physical phone interoperability | Export contacts on a real phone, preview duplicates and unsupported values, import into a disposable book, then edit and reopen from an independently deployed SolidOS UI and Workbench. Check repeated values, identity, groups and unrelated RDF. |
| Accessibility and usability | Review the core workflows on a phone and with a human keyboard and screen-reader user. Record focus return, announcements and recovery after cancel or failed save. |
| Reviewed contact deletion | Investigate the intermittent timeout after confirmation. Verify cancellation writes nothing and confirmation updates only the reviewed group, tombstone metadata and people index while retaining the card bytes. |
| Notebook cold startup | Recheck the first usable collection on the same throttled connection. The cycle measured 16.62 s and 22 requests against 16.20 s and 21 requests on accepted main. Investigate the extra request and the browser test deadline. |
| Documents and Assistant | Fix the default single-page fit that produced 788 px of content in a 748 px viewport. Trace the standalone Assistant fixture through reopening its dock and reconnecting the panel to Settings. Retest each scenario independently and in the full browser suite. |
| Contacts and import parity | Review group renaming and deletion, book creation and registration, maintenance tools and organization-specific editing. Track vCard 2.1, unsupported encodings, binary photos and platform-specific labels against real exports. |

The [People rollout](solid-design-rollout.md) owns the collection and picker
presentation changes. Use the current workflows' data preservation,
disclosure and recovery contracts when evaluating that redesign.

Naming update, 2026-11-07: the repository is now
[muze-labs/solid-workbench](https://github.com/muze-labs/solid-workbench), and
the Launcher is named **Solid Workbench**. Earlier references to Launcher
describe that app's role. Its canonical app route is /workbench/; the maintainer
explicitly declines a /launcher/ compatibility entry or old-workspace migration.
Other app routes, package names, RDF identifiers and historical document/artifact
names are retained.

Status: maintainer-requested direction, recorded 2026-11-01, with subsequent
refinements below. Work is selected through future implementation cycles; this
update selects no next cycle. The maintainer places a second, virtual-company
stage after the current suite work. Items within each stage remain grouped by
subject; explicit priority decisions are called out separately below. All
conversation and project documentation should use
English. Earlier refinements come from
[SRC31](../.spiral/sources/SRC-20261101-QG24H-31.md). The moldable-app additions
follow the maintainer's 2026-11-07 request and the linked design; no new
implementation cycle or delivery order within either stage is selected.

Design additions, 2026-11-08: the second stage now includes the linked
documents/versioning, provenance/attestation and user-selected signing
proposals. Their implementation slices and dependencies are recorded below;
the designs' internal phases do not replace the suite's two stages or the
governing broker phases.

Design intake, 2026-11-12: add the
[document viewer and annotation proposal](solid-document-viewer-design.md) and
[invitation-provider sharing proposal](solid-sharing-design.md) to the second-stage
options below. Incorporate the revised personal-override/IDE direction from
[Moldable Solid Apps](Moldable-Solid-Apps.md). The icon-family item already covers
the supplied archive. These additions select no implementation cycle or new
priority; the broker roadmap remains governing.

Further design intake, 2026-11-12: retain the
[AI-composable Workbench proposal](solid-workbench-ai-composition-design.md) in
the deferred optional-AI and interface-composition work below. Its stages are
proposed decision gates, not approval to implement or a change in priority.

Embedded-view design intake, 2026-11-12: retain the
[shared embedded app views proposal](solid-workbench-embedded-app-views-design.md)
for Files details, a future Solid Presenter app and later Launcher widgets.
The staged proof below selects no next cycle or priority and does not establish
final capability names or a complete Weblets protocol.

Collection design intake, 2026-11-14: incorporate the
[collection-based document-management design](solid-workbench-collections-design.md)
as cross-app work supporting the personal-use foundation. The section below
retains its launch, lifecycle and recovery requirements, distinguishes current
behavior from future work, and keeps proposed decisions open. This addition
selects no implementation cycle, first app or new delivery priority.

This records suite-wide direction alongside the
[capability-broker roadmap](solid-capability-broker-roadmap.md), which continues
to govern broker implementation. The broker phases do not schedule every app
or product improvement below. The launch-context cycle was merged as `c906322`
and the managed-workspace/resource-picker cycle as `798d59b` (PR #3). The merged
baseline includes one native-RDF workspace, conditional checkpoints and the
Files picker. Items below describe future work or refinements, not implemented
claims unless explicitly identified as existing behavior.

## Standing feature guardrails

Temporary CYC100 exception, 2026-11-08: after readable Workbench reached 205233
gzip bytes, the maintainer authorizes expanding the budget for now and revisiting
it later. This cycle uses a temporary 220000-byte ceiling for readable Workbench;
the final readable graph is 217367 bytes. Production and other app graphs retain the original 200000-byte ceiling. Retain
actual full-graph/cold-task costs and revisit the allowance; the standing target
below remains the long-term direction.

Confirmed by the maintainer on 2026-11-07 after discussing focused apps,
local-first/mobile-first design, accessibility and slow-connection usability.
These are standing planning and delivery constraints for both roadmap stages,
not optional polish or proof that current apps already meet them.

- **Focused apps:** keep each app centered on a clear user purpose. Consider a
  separate capability-connected app when a feature introduces a separate task.
  Split around coherent workflows, not an arbitrary feature count; users should
  not have to assemble fragments of one ordinary task across many tiny apps.
- **Local-first and mobile-first:** define what works offline, what data must
  already be available, and how edits survive reload, reconnection, expired
  authorization and conflicts. Start with the phone workflow and verify it
  there before expanding to desktop. Network-dependent parts must be explicit;
  uncached resources cannot be assumed to work offline.
- **Accessible core tasks:** ship only an interaction that can be completed with
  keyboard and assistive technology. Prefer native controls; design labels,
  focus, feedback and alternatives to gestures alongside the feature. Redesign
  or defer an inaccessible core interaction rather than postponing accessibility.
  Use appropriate automated checks and manual review; passing tests or a good
  screenshot alone does not establish accessible task completion.
- **Small meaningful first use:** keep the existing complete-app JavaScript
  advisory target below 200000 gzip bytes, including shared dependencies and
  the auth callback. Size excesses may warn but must never fail builds or dev
  startup (maintainer instruction, 2026-11-09). Also measure the cold-cache
  transfer and required requests across HTML, CSS, JavaScript, fonts, images
  and data needed for the core task, plus time until that task is usable on a
  representative slow connection. Define the task for each app/feature; a
  loading shell is not success. Optional functionality may load later, while
  the complete graph remains measured. Do not rely on a warm
  cache to disguise first-use cost. No additional numeric transfer/time limit
  or specific network profile is selected by this agreement.

Retain the existing readability requirement: small apps should be easy for
people to understand and alter, without compressed or clever source code.
Before implementing each cycle, briefly state the feature's app boundary,
offline/recovery behavior, phone interaction, accessible interaction and download
impact. Evaluate the same claims with relevant evidence. If the proposed feature
cannot meet these constraints, redesign, split or defer it rather than silently
waive them. This agreement does not start a cycle, implement offline/sync/PWA
support or certify the accessibility/performance of existing apps.

## Semantic HTML and ARIA review

Maintainer direction, 2026-11-17: analyze semantic HTML and ARIA use across the
apps and shared components. Prefer meaningful HTML structures over layers of
generic `div` elements. Use native semantics first; do not add ARIA where HTML
already communicates the same meaning.

- Review landmarks, navigation, lists, headings, forms, labels, dialogs and
  controls. Choose elements for their meaning and built-in behavior; keep
  generic containers where no semantic element is appropriate.
- Identify redundant or conflicting roles, labels and states. Prefer native
  elements and label associations. Retain ARIA where it supplies necessary
  information that HTML does not express, such as an icon button's accessible
  name or an expandable control's current state.
- Check the resulting accessibility tree, keyboard behavior and core tasks with
  assistive technology. Removing attributes or reducing wrapper counts alone
  does not establish an improvement.

This is a roadmap review item, not a completed audit or a new implementation
cycle. It does not change the existing priority decisions below.

## High priority: library boundaries and simplification

Maintainer priority decision, 2026-11-15: add the
[library boundaries and simplification review](reviews/Solid-Workbench-Library-Boundaries-Review.md)
as a **high-priority follow-up** in the personal-use foundation. Consider this
work early when selecting the next cycle. This is an explicit priority change;
the review's individual extraction proposals and APIs remain subject to design
and evidence. It does not accept or merge the active Notebook collections cycle.

The review applies *Programming for Wizards* to the current working tree and
installed Muze libraries. Prioritize reducing assumptions and coordination in
callers, preserving native data and keeping apps independently useful. Package
count and moving code between files are not measures of success.

The recommended starting points are preservation-safe RDF contracts in OLDM /
oldm-shape and a document-session boundary proved with Notebook and Presenter.
Reuse and extend Solid Workspace's existing responsibilities before introducing
another library. Remaining candidates are resumable resource operations, a
capability participation SDK, shared collection browsing, app-provided
Preferences sections and selection-toolbar components.

The separate [SimplyFlow lifecycle and composition design](simplyflow-lifecycle-composition-design.md)
develops the runtime part of this high-priority review. Its proposed starting
points are app-owned subscription/cleanup and supported inspection/replacement
of effective definitions. Other candidates are scoped template lookup, optional
include/drag-drop services, reuse of SimplyEdit's editor interfaces, and an
evidence-gated investigation of stable array keys. These are design candidates,
not additional APIs already available in Workbench or an approved feature bundle.

For each selected slice:

- Confirm its concrete behavioral gap, owner and contract before implementation.
- Demonstrate reuse with meaningful consumers and remove the displaced caller
  coordination only after preservation and recovery checks pass.
- Retain distinct membership removal, tombstone and physical deletion semantics;
  preserve account isolation, conditional saves and native unknown RDF.
- Keep app-owned behavior in editable SimplyFlow components and measure the
  complete download graph, cold core task and applicable phone/accessibility
  workflows.

The review records two bounded RDF preservation probes and proposed verification;
it is not evidence that any extraction is implemented. Follow the governing
[capability-broker roadmap](solid-capability-broker-roadmap.md), the
[collection design](solid-workbench-collections-design.md), and the existing
[app-provided Preferences direction](#any-app-context-and-app-provided-sections).
New packages stay experimental until separately reviewed for publication. This
documentation update selects no implementation cycle or library release.

### Confirmed library issues and release follow-ups

Maintainer request, 2026-11-15: track the following issues alongside the
[library review](reviews/Solid-Workbench-Library-Boundaries-Review.md).

- **oldm-shape: preserve additional RDF types.** `toOldm()` currently replaces
  an existing resource's types with the shape's declared type. Ensure that type
  is present without deleting other types during ordinary field updates; make
  replacement explicit. Verify extra types, unrelated predicates and repeated
  updates. Prioritize this data-preservation gap when selecting library work.
- **Solid Workspace: classify HTTP errors consistently.** Status extraction
  currently reads `error.cause.status` but misses direct `error.status`, causing
  401/403/412/503 errors to appear offline. Cover both forms, distinguish
  authentication, conflicts and other HTTP failures, and retain the original
  error for recovery. Do not change retry or overwrite policy implicitly.
- **Metro: release and adopt the empty-body replay fix.** The fix and regression
  checks are prepared on `fix/empty-body-replay`, including request/response
  composition, explicit overrides and bodyless statuses. After publication,
  update Workbench and remove its dummy folder-description body only after the
  real Chrome folder workflow passes with that release.
- **OLDM: preserve incoming unattached anonymous data.** The current writer still
  omits anonymous components unreachable from named subjects. Avoid this pattern
  in new app data: name standalone records or link anonymous structures from a
  named owner. Preserve existing foreign statements or explicitly refuse an
  unsupported edit; do not silently drop them. Retain the raw-graph bridge until
  the public library contract covers that preservation requirement.

The existing SimplyFlow lifecycle/composition work remains a separate design
and simplification proposal, not a newly confirmed rendering bug. These entries
do not authorize additional library implementations or publication.

## Cross-app CSS consistency and vertical rhythm

Maintainer request, 2026-11-15: review CSS and class names across the apps,
identify common use cases, and extract shared component classes where they
remove duplication. Apply the same styling rules and visual language throughout
the suite, using the existing Files list–details and Notebook focus treatments
as concrete comparison points.

- Inventory repeated controls, list–details rows, toolbars, dialogs, selection
  and focus states; distinguish shared component responsibilities from app layout.
- Reuse the existing design primitives and prefixed component classes. Consolidate
  equivalent rules rather than adding wrappers or another styling system.
- Check vertical rhythm: text line height, heading and paragraph margins,
  row spacing, panel gaps and control alignment. Fix inconsistent spacing where
  a shared rule or removal of an override suffices, without extra complexity.
- Follow the [browser styling guide](Browser-Styling-Guide-for-AI.md): predictable
  layers, flat selectors, component-owned tokens and explicit theme adapters.
- Verify representative phone and desktop views, long content, themes and
  keyboard focus. Preserve accessible targets and app-specific interactions;
  record reduced duplication and any intentionally different treatment.

This is planned review and simplification work, not approval for a suite-wide
restyle in the active Notebook collections cycle.

## Fast and full test runs

Maintainer request, 2026-12-01 (during CYC378): the complete browser run
(`npm run test:browser`, 24 Chrome suites run one after another, stopping at
the first failure) takes well over half an hour, which is too slow for normal
work. Split the tests into:

- a **fast set** for everyday changes: unit tests and the build (today's
  `npm run check`), plus the browser suites of the apps a change touches;
- a **full set** that runs every suite across the whole Workbench, started
  explicitly on demand, which reports every suite's result rather than
  stopping at the first failure.

Make choosing the touched apps' suites a plain, readable mapping from app to
suites (including suites that check an app inside another, such as Documents
inside Files, and suite-wide layout checks), runnable by name. Update the
engineering rules in `AGENTS.md`, which currently ask for the whole browser
run after every UI change. In CYC378 the touched-app set (Documents, Files'
views, UI design, preference sections, plus Firefox) took about six minutes.

Known failures that the full set should report clearly rather than hide,
as of 2026-12-01 (they also fail on `main`): `recipient-browser`,
`presenter-browser`, `launcher-groups-browser`; intermittent:
`ui-design-browser` (inspector dock), `notebook-browser` (covered control),
`views-browser` (copied-address toast).

### Next: launcher-groups toast focus failure (diagnosed 2026-12-01)

`test/launcher-groups-browser.mjs` fails every time at its home-toast step
(around line 350–361): it focuses a shortcut, moves focus to the toast's
dismiss button, presses Enter and waits for the toast to close with focus back
on the shortcut. The toast closes, but focus falls to `<body>`.

Cause: the test harness, not the product. At that step the Launcher page has
no window focus (`document.hasFocus()` is `false`). Chrome then moves
`document.activeElement` on `.focus()` but fires no focus events, so the shared
toast (`packages/solid-design/src/components/toast.mjs`), which records where
focus came from on `focusin`, never learns about the shortcut and has nowhere
to return focus. With `await page.send('Page.bringToFront')` before the focus
step, the page has focus, the toast returns focus to the shortcut and the whole
suite passes (verified locally, then reverted). `views-browser` already brings
its page to the front before its Escape check.

To do: add that line (a test change, so in a cycle), and find which earlier
step leaves the page without focus, in case other steps depend on focus
events too.

## Next: Files deletion choices and undo

Maintainer direction, 2 December 2026, while reviewing
[CYC383](../.spiral/cycles/CYC-20261202-QG24H-383.md) on a Community Solid
Server Pod. Folder deletion failed there: the root advertises a `.meta`
description resource, but writing the `lm:deleted` marker to it is refused
("Your Pod is not providing the version information needed for a safe save").
The maintainer chose a separate cycle for this, after CYC383.

> If a folder is empty, just delete it. If a server doesn't support
> link-metadata, note that once and ask the user permission to do a normal
> delete. If a folder has contents, ask for permission to remove all contents.

> destructive deletes only after confirmation, and only if link metadata is
> not supplied. Destructive deletes should always be an option, even if link
> metadata is available

> I think for delete, we could store a copy locally, so the user does have an
> undo option, even after destructive delete.

Decisions confirmed by the maintainer:

- **Default delete** writes the link-metadata deletion marker when the
  folder's description resource accepts it. Write the marker as an N3 Patch
  insert where `Accept-Patch` lists `text/n3` (Solid Protocol 0.11 §5.3.1),
  so no strong ETag is needed; fall back to the conditional PUT.
- **Link metadata unsupported** means no description resource is advertised,
  or the marker write is refused or impossible. Remember this per storage,
  tell the user once, and offer a normal delete after confirmation. Never
  delete automatically after a failure.
- **Permanent delete is always available**, also where link metadata works,
  and always confirmed.
- **An empty folder** gets a plain delete with a normal confirmation, also
  where link metadata works.
- **A folder with contents** is removed only after the user permits removing
  everything inside. Servers refuse DELETE on a non-empty container with 409
  (Solid Protocol 0.11 §5.4), so Files deletes deepest first and stops at the
  first failure, reporting what remains. The storage root cannot be deleted
  (405).
- **Undo:** keep a local copy of what a destructive delete removes, so it can
  be restored. To design: browser storage limits for large or recursive
  deletes, how long copies are kept and where the user finds them, and what a
  restore can bring back (contents and type, not access rules or
  server-managed metadata; never overwrite a resource created since).

This revises the deletion rules in `AGENTS.md` (Files physically deleting only
regular files, and never sending DELETE after a failed metadata write); update
that text in the cycle.

## Next Files list cycle: sorting and upload progress

Reported by the maintainer on 2 December 2026 during the CYC383 review, to
follow the deletion cycle or be grouped with it as the maintainer chooses:

- **Sorting.** *"the order of files and folders is rather random. I think
  sorting by alphabet by default, and option to sort by mtime if available
  would be nice"*. Today the list keeps the order of the parsed
  `ldp:contains` triples; the Files list model filters but never sorts.
  Confirmed: folders first, then files, each group in the chosen order.
  Default alphabetical (proposed: case-insensitive and number-aware, so
  "file2" precedes "file10"); optional sort by modified time
  (`dcterms:modified` or `stat:mtime`, which Files already reads), proposed
  newest first with entries lacking a time last. Add the order as a model
  option with a jaqt ordering in the existing model effect; a labelled native
  control; proposed to remember the choice on the device.
- **Upload progress.** *"upload does work, but doesn't show a progress bar
  during upload, or any indication."*

## Consistent cross-app draft and save-location notifications

Maintainer direction, 3 December 2026 (recorded outside CYC408 for a future
cycle): messages such as *"Draft saves on this device."* are a suite-wide
persistence concern rather than an app-specific screen element, and are not
important enough to occupy permanent inline placement in an app's edit header
or toolbar (for example, People's current inline `.contact-edit-status` line).

- **Notify only on change via a shared toast:** Remove permanent per-screen
  inline "draft saves on this device" banners from individual apps and surface
  local-draft / save-destination transitions consistently through the shared
  toast component only when the state changes.
- **Details in a shared dialog:** Offer fuller status, explanation, and
  recovery/sync actions in a shared dialog (following the same pattern as the
  shared Account/Connection dialog) rather than crowding editing views with
  persistent prose.
- **Suite-wide consistency:** Define one shared presentation and trigger
  contract across People, Profile, Notebook, Presenter, Files, and future
  editing apps so users see the same placement and wording everywhere.

## Plain-language pronoun editing in People and Profile

Maintainer direction, 3 December 2026 (recorded outside CYC408 for a future
cycle): the separate **"subject pronoun"**, **"object pronoun"**, and
**"relative pronoun"** fields mirror the underlying `solid:preferred*Pronoun`
RDF predicates too literally and are confusing to most users.

- **Human-friendly entry:** Replace or rethink the three grammatical labels
  with a clearer single-field or plain-language UX (for example, a combined
  **Pronouns** input with familiar examples such as `she/her`, `he/him`,
  `they/them`, or contextual sentence/example prompts) across both People and
  Profile.
- **Preserve native RDF:** Keep reading and writing the standard
  `solid:preferredSubjectPronoun`, `solid:preferredObjectPronoun`, and
  `solid:preferredRelativePronoun` predicates cleanly without flattening or
  dropping custom/multilingual values.

## WebID profile lookup and contact profile sync in People

Maintainer direction, 3 December 2026 (recorded outside CYC408 for a future
cycle): when a user enters a WebID on a contact in People, the app should fetch
that WebID's Solid profile and help keep the contact up to date without
silently overwriting user edits.

- **Offer to fill from WebID on entry:** When a valid WebID is entered on a
  contact, read its public/accessible profile document through the configured
  Metro client and offer to fill matching profile fields (such as name, photo,
  organisation, role, email, phone, website, and pronouns) into the contact,
  letting the user review or choose what to apply.
- **Sync all contacts with their WebID profiles:** Provide an explicit action
  to refresh and reconcile all contacts that have WebIDs against their live
  Solid profiles, surfacing changes or conflicts clearly while preserving local
  notes and unrelated RDF.
- **Optional scheduled sync:** Support scheduling periodic profile refreshes
  for contacts with WebIDs so address books stay fresh automatically when the
  user opts in.

## Standard fragment parameters (`#key=value&...`) in People

Maintainer direction, 3 December 2026 (recorded outside CYC408 for a future
cycle): People currently encodes selected contacts as
`#solid-person/<book>/<id>?webid=...` instead of standard query-string-style
fragment parameters (`#book=...&person=...&webid=...`).

- **Adopt `readFragmentRoute` / `writeFragmentRoute`:** Migrate People to
  standard `#key=value&...` fragment parameters matching Files and the suite
  launch contract, while retaining read-only fallback for existing
  `#solid-person/...` links during transition.

## Stacked toast notifications

Maintainer direction, 3 December 2026 (recorded outside CYC408 for a future
cycle): currently a single persistent toast blocks later toasts from appearing
until the user dismisses it.

- **Stack instead of suppressing:** Render new toasts stacked below currently
  visible toasts so persistent warnings or errors never hide subsequent
  confirmations, progress notices, or new errors.
- **Reflow on dismiss/expiry:** Automatically move remaining toasts up when an
  earlier toast expires or is dismissed, preserving focus and reduced-motion
  support.

## Next cycle (selected by the maintainer, 3 December 2026)

### Browser caching on the static Apache site

The deployed site is static and served by an older Apache. JavaScript and
the other files downloaded again on every load. App files keep their names
between releases, so long-lived caching could mix versions after a deploy.
Browsers should instead keep a copy and revalidate it (`Cache-Control:
no-cache`, answered with 304). Older Apache with `mod_deflate` appends
`-gzip` to ETags and then fails to match them on revalidation, so ETags
are turned off and `Last-Modified` is used. The maintainer verified this
`.htaccess` on the server:

```apache
<IfModule mod_headers.c>
  Header set Cache-Control "no-cache"
</IfModule>
FileETag None
<IfModule mod_headers.c>
  Header unset ETag
</IfModule>
```

The content-hashed files in `assets/authoring/` may be cached for good
(`Cache-Control: public, max-age=31536000, immutable`).

- Add both to `www/`. `scripts/build.mjs` removes `www/assets` on every
  build, so the build must write `www/assets/authoring/.htaccess`. The
  root `www/.htaccess` can be an ordinary file, or be written by the build
  too.
- Document what the server needs: `mod_headers`, and `AllowOverride
  FileInfo` for the `Header` directives.
- Verify that a second load answers 304 for unchanged files.

### HNPWA: sticky comment summaries

Maintainer request: while scrolling through nested comments, keep the
summary of each current ancestor visible, stacked below the sticky story
title. Only the existing summaries stick; add no previews of comment text.
Each summary keeps its native expand/collapse control and its keyboard
access.

- Start from `apps/hnpwa/src/detail.html`,
  `apps/hnpwa/src/components/hnpwa-detail.css` and `hnpwa-detail.mjs`,
  `packages/solid-design/upstream/comments.css` and
  `test/hnpwa-browser.mjs`. Each comment and its replies already sit inside
  `<details class="solid-comment">`, with a `<summary>` as first child.
- Use `position: sticky` on those summaries. Stack each below the title and
  its ancestors' summaries, and bound it by its own thread so it leaves the
  stack when the thread ends. Keep summary wrapping. One `ResizeObserver`
  may measure the title and the summaries, and provide CSS custom
  properties for their heights and cumulative offsets. Let CSS do the
  scrolling, without scroll listeners if possible.
- Use opaque backgrounds and a stacking order in which neither scrolled
  content nor descendant summaries cover an ancestor's control. Keep
  native details/summary keyboard interaction and visible focus.
- Scope observers to the component and clean them up through the existing
  SimplyFlow lifecycle; handle newly rendered comments. Stack all
  ancestors in this first iteration: no three-parent limit and no tracking
  of the active branch. Keep it small, readable and app-local.
- Verify in a real browser, Chromium and Firefox:
  - nested summaries stack without overlap at desktop and phone widths;
  - wrapped titles and summaries, resizing and larger text work;
  - moving between siblings and between top-level threads releases old
    summaries;
  - clicks and keyboard activation work while summaries are stuck;
  - collapsing a stuck ancestor leaves the reader oriented and its
    control reachable, and reopening and Collapse all still work;
  - another discussion starts without stale offsets or observers.
- Report the browser verification and remaining limits, including very
  deep threads. The proposed approach has been checked against the code
  but not yet in a browser, so its assumptions need validating.

## Done in CYC413: issues found while evaluating CYC408

The maintainer reported four issues on 3 December 2026; CYC413 resolved all
of them, together with the workspace conflict toast and several PDF reading
fixes found during its evaluation. See
[CYC413](../.spiral/cycles/CYC-20261203-QG24H-413.md):
- the repeated Files upload now asks keep both, replace or skip;
- the Sign in again dialog uses the frame dialog;
- the Viewer no longer requests a conversion for PDFs;
- signed-in reads within a storage carry the login.

## Documents: PDF follow-ups after CYC413

- **First page before the whole file.** Opening a PDF downloads the whole
  file, computes its SHA-256 for annotation identity, and parses it before
  the first page shows. The maintainer would like the first page as soon as
  possible. That needs ranged reads (HTTP Range) through the Metro client,
  used as a pdf.js range transport. The document identity would then be
  computed after the first render, keeping annotations tied to the same
  revision. Check how Community Solid Server and other Pods answer range
  requests, offline reading from a cached file, and the Files preview
  ([SRC414](../.spiral/sources/SRC-20261203-QG24H-414.md) item 11).
- **Cover page in two side by side (needs a maintainer decision).** The
  maintainer suggested starting two side by side with the first page alone
  on the right, since it is usually the cover. Slides and reports without a
  cover read better as 1–2, so this could be a remembered choice in the
  view menu ("cover page alone"), or the default. It changes the pairing,
  page turning and the first and last spread (SRC414 item 19).
- **Loading indicator in the Files preview.** The preview now shows as soon
  as the PDF is open, so a white page shows briefly before the first page
  is drawn. Documents could keep its own loading indicator until then.

## People download size

Maintainer direction, 3 December 2026: future roadmap work, not part of the
next cycle. CYC408 grew People's complete app graph from 219,492 to 227,600
bytes of gzipped JavaScript, against the advisory 200000-byte target. The
largest addition is organisation editing, which went from 1.8 to 4.5 KB
minified and gzipped.

- **Load edit-only features on demand.** Organisation editing (autocomplete,
  rows, picker and the Done commit) and the unsafe-write confirmation are
  needed only in edit mode. Load them when editing starts, so viewing a
  person does not download them. Viewing and editing a person must stay
  usable offline from cached files.
- **Remove the transitional organisation cleanup.** CYC408 drops urn/URL
  organisation names and unlinks organisations named by an identifier. This
  repairs data written by one intermediate build. Remove it once that data
  is no longer expected (a few hundred bytes).
- The vCard parser (`ical.js`, about 23 KB gzipped) already loads only for a
  phone contacts import. It counts toward the complete app graph, not toward
  the startup download.

## Applications

### Calendar

Add a Calendar app for personal appointments and events, with a path to
shared and business use. The [agreed application priorities](solid-workbench-app-priorities.md#recorded-decisions)
record this direction. The first workflow and implementation cycle are
open for planning.

### Zett

Bring the maintainer's unfinished Zett application into the suite's roadmap.
The source references supplied by the maintainer are
[muze-labs/zett](https://github.com/muze-labs/zett) and
[poef/zett](https://github.com/poef/zett).

The locally available `poef/zett` source presents Zett as a Solid editor, with
worksheets containing resources and views of RDF entities and properties.
Treat it as an existing application to assess and continue, rather than
inferring requirements from the name. Before an implementation cycle, compare
the two repositories with the maintainer, settle which is the source to carry
forward, and select a useful first workflow. Integration must follow this
suite's native-RDF preservation and rendering rules.

### Notebook

Add a notebook application based on the notebook package in
[muze-labs/cobalt-note](https://github.com/muze-labs/cobalt-note/tree/main/packages/notebook),
currently named `@muze-labs/cobalt-notebook`.

That package coordinates note selection and navigation through note adapters;
the application owns its note list, toolbar and persistence. Plan the Solid app
around that boundary. Choose the initial note types, persistence representation
and editor integration during a future cycle. Follow the published-npm
dependency policy; this roadmap does not add sibling repository links.

Accepted baseline, 2026-11-14: CYC199 delivers separate Notebook documents,
account-scoped local recovery, Cobalt rich-text/H1 editing and conditional Pod
open/save through the preferred file picker. Portable collection files, default
collection launch and shared document lifecycle are follow-up work under
[collection-based document management](#collection-based-document-management).

### Files picker

Maintainer follow-up, 2026-11-19. The Files picker is missing an upload
action. Add a way to upload a local file into the chosen folder and
select the uploaded resource without leaving the picker.

### Solid Presenter

Retain a separate presentation app owning decks, slide order, templates and
named regions. Content viewing, creation and editing belong to compatible
providers through the [shared embedded-view work](#shared-embedded-app-views-files-and-presenter).
The proposed first MVP includes text authoring and existing-image selection,
local presentation, and no SimplyEdit dependency or remote presenting.

Maintainer follow-up, 2026-11-12: opening Presenter without a resource URI
should start a new presentation with blank slides. Define this entry flow
alongside explicit resource opening and local draft recovery, preserving
recoverable edits rather than overwriting them when starting a new deck.
A subsequent version should offer a template picker with a default set of
templates. Keep the initial blank-slide flow usable without that picker;
choose the initial template set and its offline availability during design.

Maintainer follow-up, 2026-11-19. Adding a background to a slide shows
it in the thumbnail, but the slide canvas does not display it. Check
how both views render the same slide background and correct the canvas.

Investigate linking parts of a presentation (individual slides, groups of slides
or slide content) or a whole presentation from another location, including a
different storage Pod. Explore composing decks through native RDF references
while preserving source identity. Decide whether links follow live changes,
refer to a fixed version or allow an explicit local copy; clarify where edits
are saved and how source attribution is shown. Assess authenticated and public
reads through the existing Metro clients, permissions, relative resource links,
unavailable sources, offline caching and cyclic references. Linking must not
imply write access or lose local edits when a remote source changes or becomes
unreachable. This is an investigation item; inclusion semantics and UI remain
to be designed, not a commitment to a particular implementation.

### Web office integration trial

Trial requested on 2026-11-21. Use Webdesq Office to test whether an
independently hosted office suite can edit files in a user-owned Solid Pod
and use Workbench's existing capability broker. Start with Write and one
target Pod implementation. Use a native Write file with an embedded image
to verify that content and attachments survive the round trip.

1. Add a Solid storage provider at Office's shared open/save boundary. Use an
   Office-owned Solid session and the existing native file formats. Retain
   IndexedDB as the working copy and bind the Office document ID to the full
   Pod URL, account and revision validator. Create with `If-None-Match: *`
   and update with `If-Match` when the Pod exposes a strong ETag. Preserve
   the local draft when a write conflicts or sign-in expires, and check the
   behavior when the browser cannot read a usable validator.
2. Launch Office from Workbench as a managed cross-origin app. Use the
   existing private-port broker and preferred Files picker for Open and Save
   As. The picker returns a resource URL. Office reads and writes using its
   own Solid authorization. Verify that the managed tab keeps its connection
   during document navigation and that workspace restoration can reopen the
   resource and recover a local draft.
3. Demonstrate open, offline edit and reload, reconnect and explicit save,
   then reopen from a fresh browser. Exercise picker cancellation, a denied
   read or write, expired sign-in and a competing edit to the same resource.
   Record whether a user can recover the draft or save a separate copy, and
   check the workflow by keyboard and on a phone. Review results before
   expanding to Calc, Present or Plan. Assess Files-to-Office **Open With**,
   background sync and live co-editing as follow-up options.

Planning estimate from the Office and Workbench source review
(`fe033d6` and `3c4dfc1`): 2–4 engineer-days for the standalone Write storage
proof, and 8–14 engineer-days in total for a tested four-editor integration
with explicit saves and Workbench picker support. The complete browser-to-Pod
round trip is part of the trial. See the
[Webdesq Office source](https://git.webdesq.net/webdesq/office) and
[resource-picker contract](solid-resource-picker.md).

#### Compare web office suites

Run a documented comparison alongside the trial. Use the same representative
DOCX, XLSX and PPTX fixtures for each candidate, and include ODF equivalents
where supported. Record import/edit/export fidelity and the smallest viable
Workbench integration. These are candidate integration paths to evaluate.

| Candidate | Integration path to evaluate |
| --- | --- |
| Webdesq Office | Browser-side Solid provider and managed broker client. Measure native and office-format round trips, offline draft recovery and the cost of adding the shared provider interface. [Office source](https://git.webdesq.net/webdesq/office) |
| Collabora Online | A WOPI host backed by a Pod. Assess hosting, file access and locks, and compare ODF and OOXML fidelity on the same fixtures. [Collabora integration examples](https://github.com/CollaboraOnline/collabora-online-sdk-examples/tree/master/webapp) |
| ONLYOFFICE Docs | Compare its Docs API and WOPI integration for Pod-backed editing. Check callbacks or locks, document server access to protected bytes, and OOXML fidelity. [ONLYOFFICE integration comparison](https://api.onlyoffice.com/docs/docs-api/using-wopi/api-vs-wopi) |
| Euro-Office | Evaluate its Document Server with a Pod-backed storage host. Check which connector operations are available in the tested release and what can be shared with an ONLYOFFICE integration. [Euro-Office Document Server](https://github.com/Euro-Office/DocumentServer#install) |
| CryptPad | Compare encrypted collaboration and document portability through CryptDrive. Check where the authoritative editable document lives and whether a Pod can support direct write-back or serves as an import/export destination. [CryptPad](https://github.com/cryptpad/cryptpad) · [CryptDrive](https://docs.cryptpad.org/en/user_guide/drive.html) |

For each candidate, document where files and drafts live, which components
can read plaintext and write to the Pod, how access is scoped and revoked, and
whether an extra service is required. Compare offline and conflict recovery,
co-editing, keyboard and mobile access, deployment and maintenance effort,
and current license or edition constraints. Identify the supported level of
Workbench integration (launch link, managed capability participant or
hosted editor) and mark evidence as documented, demonstrated or unknown.
Use the comparison and trial results to decide whether to extend the Webdesq
integration, prototype another suite, or retain launch links.

## Collection-based document management

Added at the maintainer's request on 2026-11-14 from the
[collection-based document-management design](solid-workbench-collections-design.md).
Applications should normally open a user-owned collection of independent document
files, with creation, discovery and organisation available inside the app.
Users can create and switch between multiple collections. The collection is
itself a portable resource, usable by compatible standalone apps as well as
Workbench. This is cross-app foundation work alongside the existing personal-app
priorities; it does not change the governing broker phases or select a cycle.

### Launch, representation and everyday work

- Collection overviews contain only document cards or list entries and one New
  document link. Put all extra forms/actions in dialogs and global actions in the
  app toolbar. Create an empty default when none is defined. For categories/tags,
  use the shared list–details view: categories/tags in the list and matching
  documents in details. This maintainer-confirmed rule applies across apps.
  Dialogs use the shared top-right close button, omit dismissal-only Done buttons
  and apply metadata edits immediately.

- An explicit resource opens first; otherwise open the app's default collection
  from preferences. Initialise and record a default only when none is defined.
  An unreadable default needs an access/recovery state, retaining its reference.
  Ordinary collection switching updates `#resource`; Make default is explicit.
  Browser navigation restores context, and direct document links remain valid
  entry points without silent collection creation or import. Coordinate
  collection-specific settings with the
  [app-provided Preferences direction](#any-app-context-and-app-provided-sections).
- Define a versioned native RDF/Turtle collection shape with stable collection
  and membership identities, title, creation destination, member references,
  basic grouping/ordering and cached display summaries. Keep document content
  in its own files and authoritative document metadata with the document.
  Display a useful list from the collection without fetching every member body;
  preserve unknown properties, unsupported entries and original references.
- New creates a separately identified file at the active collection's creation
  destination and registers it. Open uses the existing preferred file-picker
  capability and edits the selected resource in place; Add existing records a
  reference. Keep opening, membership and adopting management as separate
  explicit choices. Renaming or logical grouping preserves file identity.
  Changes to the default collection or creation destination affect future work
  without silently moving existing documents.
- Refresh cached summaries after known edits, on opening and through explicit
  refresh. Failed reads retain membership and an identifiable retry state.
  Keep collection-specific labels and personal view state in their proper scope.
  Collection membership and collection permissions confer no authority over a
  member's content, access or lifecycle.

### Shared lifecycle and recovery prerequisites

The existing Files implementation writes a conditional tombstone to the
advertised parent-container description and retains file bytes; physical moves
are not implemented. The design's physical move/delete and resolution workflows
require additional implementation and verification before being offered.
Do not describe the current tombstone-only action as completed physical deletion.

Use the shared lifecycle implementation for physical operations initiated by
Files or any document app, following PDS Interop link metadata. Define supported
metadata placement, parent/ancestor discovery and authoritative trust on target
servers. Retain discoverable old-location metadata for moves/deletions. Resolve
supported HTTP responses and RDF metadata with bounded traversal, cycle and
multiple-destination handling, and distinct unavailable/deleted states. A failed
read or 404 alone does not establish intentional deletion. Permanent forwarding
may repair references; temporary forwarding retains the originating reference.
Destructive requests must keep their verified target through redirect handling.

Delete document in an app-managed collection deletes the underlying file and
removes its active entry once the file outcome is confirmed. Offer Remove from
collection for membership-only changes. Use clear confirmation of the file effect
and any permanent/recoverable deletion promise. Verify permissions, versions,
destination/recovery content and each physical outcome before reporting success.
Keep incomplete marker/content outcomes visible. Recovery requires retained
content and restores it before clearing final deletion state. Collection lifecycle
stays distinct from workspace/shortcut removal.

Document creation, collection registration, preferences and link metadata have
no assumed shared transaction. Retain minimal durable operation intent and
completed steps, excluding access tokens. Conditional writes and reconciliation
must preserve unrelated edits and avoid duplicate files, membership loss or
mutation of a newer replacement after a lost response. Reuse existing data,
storage and Metro APIs; inspect their actual contracts before adding narrow
collection, lifecycle or resolver integration. Broader transaction infrastructure
and automatic global reference repair remain outside the first slice.

### First slice and verification

Confirm the open decisions below, then deliver one app with collection launch,
creation/switching, default preferences, preferred picker integration, separate
files, cached listing, basic grouping, conditional saves and the shared compliant
move/delete/resolution path. Validate reuse with a second compatible app before
claiming general interoperability. Keep collection data, document adapters,
physical operations, resolution and preference/discovery responsibilities clear.
The first app and implementation cycle remain to be selected.

Apply the standing phone, accessibility, local-first and download guardrails.
Loaded collection data, cached documents and pending operations need explicit
offline/reload/reconnection behavior; uncached documents require access. Verify
keyboard and assistive-technology completion of collection navigation and
lifecycle feedback. Measure complete app/callback and collection transfer costs
and time to a useful task; avoid collection rewrites on content keystrokes.

Use the design's fourteen acceptance scenarios, including cross-device/second-app
preservation, no replacement after a failed default read, edit-in-place picker
opening, concurrent additions, unknown RDF, permission boundaries and failure
injection at every multi-resource step. Cover old-URI resolution after moving,
discoverable deletion metadata, untrusted/ambiguous redirects and recovery of
actual content. Recheck relevant specification sections and server behavior
before implementation; the linked design is a planning source, not proof of
current protocol coverage.

Open decisions remain the RDF vocabulary/shapes/versioning, the proposed
managed-versus-linked lifecycle exception and transfer rules, collection discovery,
preference predicates and selected-document URI parameter, server metadata
placement, recovery-record storage/resumption and recoverable versus permanent
deletion. Proposed collection/group deletion choices also need confirmation.
Collection controls offer compatible registered resources from public and
private Type Indexes. Whether to offer discovery before initial default
creation remains open.
Pod-wide full-text search, catalogue sharding, general migration tooling and a
universal trash service are deferred. Link-metadata compliance is part of the
initial physical lifecycle work.

## Local-first search across apps

The [local-first search design](solid-workbench-search-design.md) proposes an
account-scoped index for finding targets and their backlinks across editors.
Previously indexed records are searchable offline. Opening a result offline
also requires a local copy of the target. Bound the device cache by last use,
report partial coverage and retain personal descriptions and unsynced changes
when evicting recoverable data.

Start with a proposed proof in Notebook and PDF annotations using a shared SLO
curriculum objective. Verify offline lookup, backlink navigation to the original
passage and account isolation. In Notebook, demonstrate inserting a link, a live
embed or an independent copy, both from search and directly from another app.
Verify that these choices preserve source access rules and that the workflow
works by keyboard and on a phone. Measure local query latency and index size,
plus cold transfer and indexing costs.

Evaluate private Pod sync and deliberate public publication independently.
Private sync preserves concurrent edits and deletions. Public subscriptions
use a Turtle manifest and distributions containing only explicitly published
records and relationships. Later proofs cover downloadable SLO datasets and
optional live providers, with remote queries sent only to selected sources.
The proposed broker operations are recorded in the
[capability-broker roadmap](solid-capability-broker-roadmap.md#local-first-search).
The design's milestones are inputs to future cycle planning.

## Application icon family and favicons

Requested by the maintainer on 2026-11-09 and reaffirmed on 2026-11-12
after inspecting the revised archive. Adopt the supplied
[Solid Workbench icon family](solid-workbench-icons.zip) for application identity
across browser favicons, Launcher shortcuts and the eventual app store. Use a
consistent icon for the same app across these surfaces, with application
manifests/catalog entries supplying the default artwork and existing user icon
overrides remaining authoritative.

The archive inspected on 2026-11-12 contains twelve editable, transparent SVG
icons in cyan `#0AA6C2` and warm orange `#F39A3E`: Workbench, Contacts, Files,
Profile, Zett, Notebook,
Projects, CRM, Documents, Knowledge, Forms and Chat. It includes standalone SVGs,
a shared symbol sprite, PNG favicons at 16/24/32/48 pixels, four-size ICO files
and light/dark preview sheets. The standalone sources have a 32-by-32 viewBox;
their standalone source files are 290–858 bytes. This revision includes the
Forms checklist and regenerated PNG/ICO exports, superseding the earlier
cobalt/coral description. Icon availability records artwork for
future apps; it does not select those apps for implementation. Preferences is
used only in a dialog iframe and needs no application icon or favicon.

Presenter artwork remains missing: the maintainer reports its absent favicon
during the 2026-11-12 review, and Presenter is not among the archive's twelve
icons. Design a Presenter icon consistent with this family, review it at small
sizes, and use it for its favicon, app manifest and Launcher entry. Retain
Feather icons for interaction controls. This is future artwork/integration work,
not completion of the accepted icon cycle.

For favicons, use the app's standalone SVG with appropriate ICO/PNG fallbacks;
a sprite symbol reference is not the favicon asset. For Launcher and app-store
entries, reuse the same family through the existing manifest/icon paths, using
standalone SVGs or the same-origin sprite where supported. Preserve arbitrary
external app icons and user replacements. Keep application identity artwork
distinct from the existing shared Feather interaction glyphs and status controls.
Plan the asset/build composition in the implementation cycle; no runtime icon
framework or application feature is selected by this addition.

Retain these concrete implementation steps for a future cycle:

1. Publish the supplied artwork through the existing static-asset/build pipeline,
   retaining editable SVGs and the matching raster fallbacks. Use the revised
   archive as the source of truth; no runtime icon dependency is needed.
2. Add application-specific favicon links for Workbench, Files, Contacts and
   Profile, using their standalone SVG and matching ICO/PNG assets. The archive's
   sprite alone is not a browser favicon. Reserve other supplied icons for their
   corresponding future apps; resolve missing artwork separately when needed.
3. Update suite application manifests and Launcher default-icon selection to use
   the same artwork. Verify both newly added shortcuts and existing shortcuts
   using default icons, while retaining explicit user replacements and external
   application icons. Render the full-colour artwork without the white-glyph
   treatment used for Feather controls; keep those interaction glyphs separate.

The archive README documents inline `--sw-cyan` and `--sw-orange` hints with
explicit colour fallbacks. Do not rely on parent-page CSS recolouring standalone
images or favicon assets. Review the actual rendered result during implementation.

Future verification: check real browser tabs at favicon sizes, phone/desktop
Launcher tiles, manifest/catalog rendering, light/dark themes and photo
backgrounds. Review suitable icon backing and contrast for this full-colour
artwork rather than assuming the current white-glyph treatment fits it. Retain
visible app names, accessible labels and native keyboard/focus behavior. Verify
user overrides and cached icons through reload/offline recovery, account for
uncached images, and measure asset bytes/requests alongside existing app budgets.
Larger platform/PWA exports, if needed, require their own size/visual checks.
This is roadmap work; no assets or application code are installed by this update.

### Window and tab titles

Make a suite-wide decision about resource-oriented window/tab identity. The
maintainer's preferred direction is the correct app favicon followed by the
loaded resource's title, instead of the application title or an application-name
suffix. The favicon supplies application identity; do not duplicate it as a
text glyph in the title.

Resolve the title source (resource metadata versus filename), an understandable
fallback for untitled resources and new unsaved documents, and titles for apps
with no loaded resource. Update the title when the resource changes or is
renamed. Apply the agreed policy consistently to standalone tabs and
Workbench-opened windows; verify browser tabs/window switching and accessible
identification. Record these choices before implementation rather than treating
the proposed title convention as an already implemented suite policy.

## Moldable apps and the future in-app IDE

Added at the maintainer's request on 2026-11-07, following
[Moldable Solid Apps](Moldable-Solid-Apps.md), now required reading in
`AGENTS.md`. Apply the design's rules for apps today to Launcher, Contacts,
Files and Profile, and from the first integration of Zett and Notebook. Make
each app ready for the IDE as its features are developed; building the IDE is
separate future work. This addition selects no implementation cycle.

The maintainer further clarifies that the ultimate goal is easy alteration
through the moldable IDE by people without a professional programming background.
Readable, self-explanatory feature code is therefore a requirement for apps today:
prefer clear names and straightforward steps, and avoid clever tricks and
unnecessary indirection. Apply the current `AGENTS.md` readability requirements
and the [standing feature guardrails](#standing-feature-guardrails) to new and
changed features, including shared MVP UI components. The revised moldability
document no longer contains the earlier readability subsection; those standing
requirements remain in force.

### Moldability and readability review follow-up

The maintainer supplies the [moldability and readability review](reviews/Solid-Workbench-Moldability-Review.md)
for this roadmap. Retain it as review evidence, dated 2026-11-07 against commit
`71d2737d5e7203188f503b50d184d606556f2c8f`. It predates accepted Preferences
recovery (CYC77); its reported 107 tests and unavailable Chrome describe that
review environment, not the current suite's verification results. Before CYC82, spot checks
at then-current main `473dda5ee37811ec232db575009f55c3f5799819` still find captured
profile/host actions, direct lifecycle listener registration, separately copied
shared CSS and nested workspace status decisions. The review's action-proxy
probe was reported evidence; CYC82 subsequently adds the running-instance browser
verification for action dispatch described below.

CYC-20261107-QG24H-82 is **Accepted** (ACC86): relevant design clarification
and dependable action dispatch across existing callers are implemented and
verified (EVD85). The maintainer has requested commit, merge and push. CSS migration,
lifecycle listener ownership and the wider IDE remain future work; current-action
dispatch alone does not complete those separate recommendations.

CYC-20261107-QG24H-87 is **Accepted** (ACC91) for feature-owned CSS. The maintainer clarifies
that the future IDE can update SimplyFlow's installed named style elements by ID;
a new library style-update API is not a prerequisite. The suite migration exposes
feature CSS and preserves originals/ID linking, without implementing an IDE or
persistent override layer. EVD90 retains final preservation/visual checks and
known timing limits; the maintainer requests commit, merge and push.

CYC-20261108-QG24H-92 is **Accepted** (ACC99), with commit, normal direct main
merge and push requested. Its design
phase is part of the cycle. After discussion the maintainer selects a separate
experimental events package injected into Workbench's SimplyFlow composition,
with custom EventTarget/subscription sources; core integration remains deferred.
IMP97/EVD98 record the four Workbench/account event migrations and lifecycle,
source, preservation and download evidence. Element behaviors, protocol listeners
and live descriptor rebinding are not completed by this experiment. No package
publication or core promotion is requested.

Track these follow-ups in the review's recommended order:

1. **Reconcile the design documents.** The 2026-11-12 intake finds the supplied
   moldability revision now describes the personal layer, separate histories,
   template notifications and marketplace boundary. The detailed IDE follow-up
   below reflects that direction; persistence/runtime APIs and upstream-version
   handling still need design. Resolve the review's described personal
   override layer applied last, independent IDE/app undo histories, effective
   template-change notifications, marketplace separation and upstream-version
   concerns against the repository design. Preserve current readability/library
   rules, feature guardrails and the explicitly accepted build-time composition
   boundary. Distinguish settled requirements from open design questions before
   changing the governing document; this review does not silently replace it.
2. **Keep existing callers connected to current actions.** Inventory captured
   widget methods, host methods, broker callbacks and listeners. Define how an
   already-running caller reaches a replaced action and how removing the
   override restores the original. Inspect SimplyFlow's public API before
   choosing stable references or narrow invocation-time forwarding bridges.
3. **Expose app-owned CSS through named styles.** Move feature-specific rules
   into the corresponding component datasets and genuinely shared rules into
   a named shared component. Preserve stylesheet order, cascade and external
   design-library boundaries. Verify applying and removing a visual override.
4. **Resolve lifecycle event binding ownership.** Inventory app-owned event
   registration and justified bridges, identify concrete missing public APIs,
   and put reusable registration/cleanup support in SimplyFlow or the
   appropriate lower-level library. Components should declare the handling
   action; existing bindings must reach its current definition. Verify single
   delivery and cleanup without duplicate listeners. Scope upstream library
   work separately and consume published npm versions.
5. **Evaluate readability through meaningful user edits.** Begin with workspace
   status labels/conditions and feature configuration. Expose clear app-owned
   decisions through named entries and straightforward control flow while
   retaining infrastructure behind existing APIs. Check whether people without
   professional programming experience can find and make those changes;
   source inspection alone does not establish that usability.

For each implemented follow-up, exercise a small live edit in an existing
instance, remove it to restore the original, and preserve working data, drafts
and native RDF. Also verify model reevaluation when an editable list predicate
changes. Definition/source metadata and reconstruction in a new test host do
not alone establish replacement in a running instance. Keep the ordinary app
usable without the IDE and retain the complete-app download budget.

These are future roadmap items, not a selected cycle or instructions to perform
the review's proposed refactors now. The runtime IDE, override persistence,
marketplace and live template updates remain separately scoped future work.

### SimplyFlow lifecycle and composition follow-up

Maintainer-requested design intake, 2026-11-15: retain the separate
[SimplyFlow review and potential changes](simplyflow-lifecycle-composition-design.md)
under the high-priority library-boundaries work. It distinguishes Workbench's
installed SimplyFlow/app versions from the newer local library implementation
and keeps runtime/IDE responsibilities separate.

- Give app-level extensions a subscription/disposal contract so they need not
  wrap `destroy()`. Build on the accepted separate events experiment; core
  promotion or a new plugin framework is not presumed.
- Expose effective definitions and origins, define reversible live overrides,
  and offer an explicit current-action reference for long-lived callbacks.
  Verify existing instances, failure recovery and unaffected UI; keep IDE
  storage, authoring downloads and marketplace behavior outside the runtime.
- Resolve template references within an explicit owning scope. Verify multiple
  app instances rather than relying only on globally unique names.
- Allow omission of runtime includes and independently loadable drag/drop
  support while preserving the no-build convenience path. Measure downloaded
  code as well as active observers/listeners.
- Investigate SimplyEdit's existing toolbar/selection and engine interfaces
  before adding a new editor component package. Keep Cobalt/native-data and
  Notebook interaction contracts intact.
- Defer stable array keys until a comparison with existing keyed-object binding
  demonstrates a useful simplification and correct rebinding.

The separate [Bindary review](simplyflow-bindary-review.md) supplies related
text/HTML, typed-editing and scheduling proposals. Share evidence for overlapping
list-identity work without treating either review as approval of the other's
full scope. Scope upstream changes separately, preserve the accepted app
behavior, and consume published dependencies. This entry selects no cycle,
release, runtime IDE or change to the build-time composition decision below.

### Deferred: runtime template composition

On 2026-11-07 the maintainer accepts build-time composition as sufficient for
now and explicitly asks to revisit it later. Shared account and Preferences
includes, app titles and app-specific Preferences insertion are expanded during
the build. The running app retains the resulting templates, but cannot change
those composition relationships or re-expand their source placeholders without
a rebuild. This is a current moldability limitation.

Investigate composing these views at runtime through named SimplyFlow templates
and/or fields, so users can change their composition in the running app. These
are candidate mechanisms, not a selected implementation. Keep SimplyFlow as the
runtime renderer and assess how to retain useful View Source. Reconcile the
current build-time composition rule when that future design is selected. This
follow-up is deferred; it does not extend the current refactor or select a cycle.
FBK-20261107-QG24H-46 retains the maintainer's decision.

### Baseline before the accepted moldable refactor

The observations below describe the pre-CYC37 baseline. CYC37 was accepted and
merged as b9650ba: named feature datasets, explicit contexts/APIs, model-based
lists, per-component files and retained HTML/CSS/behavior sources are implemented.
Maintain those foundations during UI work. Live template reapplication, complete
override restoration and the in-app IDE remain future work; the accepted source
foundation does not establish every IDE-readiness criterion below.

The four current apps use SimplyFlow, but their entry points create separate
view instances with commands that close over module-local state and helpers.
The shared shell, Preferences and profile view use similar factories. Existing
`window.solidLauncher`, `solidContacts`, `solidFiles` and `solidProfile` handles
expose runtime objects, but do not provide complete editable feature datasets.
`scripts/build.mjs` composes HTML and copies shared CSS separately; those sources
are not exposed as named entries in the running app definition. Existing module
and browser tests are not associated with editable entries. The roadmap has not
previously covered these prerequisites or the IDE workflow.

### Foundations to maintain in every app

- Define app-owned features as named SimplyFlow component datasets containing
  their templates, styles, commands, actions and relevant bindings, routes or
  initialization behavior. Behavior-only components are valid. Register them in
  `app.components` and explicitly include their views in the owning templates.
  Choose boundaries around useful features, rather than splitting by file type.
- Expose the running app and its editable definitions through a documented
  public handle. Retain useful source for each named entry, component originals
  and app-level overrides, with enough origin information to find the active
  definition. A running dataset must be sufficient without a source checkout.
  Keep build-time HTML composition and useful View Source; generate runtime
  entries from the same HTML/CSS sources so there is no second maintained copy.
- Keep DOM reads, feedback and native UI operations in commands. Put reusable
  behavior and state changes in actions, and storage operations behind an
  explicit data API. Editable replacements must work with SimplyFlow's context
  and documented public dependencies, without recreating private module
  closures. Suite-owned feature wiring belongs inside the app's editing
  boundary.
- Make `metro`, `jaqt`, `oldm` and `simply` documented runtime globals.
  Workbench application and module code uses those libraries through the
  globals, with no library import statements in that code. User-supplied
  replacement functions use the same APIs and library instances, so a
  replacement can run without the original module's import bindings. Keep
  Metro tracing available through `metro.trace`. Measure the cost across
  complete app download graphs, including the auth callback.
- Use SimplyFlow models for list filtering, sorting, paging and other supported
  transformations in every app. Replace equivalent manual array pipelines in
  UI update helpers with model effects and options. Expose app-specific model
  setup, predicates and comparators as editable entries; commands/actions change
  options and SimplyFlow binds the resulting view. Keep native RDF authoritative.
- Preserve SimplyFlow's component/app override precedence. Personal edits live
  in a separate layer applied last, under the same entry names in corresponding
  sections, leaving component originals inspectable. A dedicated component or
  the app definition can hold that layer; its concrete form remains open.
  Removing the override must reveal the
  underlying definition. Verify this for every supported entry kind, including
  templates, styles, commands, actions and key bindings; do not add another
  renderer or a competing composition system.
- Associate optional sample data and tests with the named parts they describe.
  Provide fixtures and data API doubles for meaningful previews and action
  tests, while retaining existing end-to-end and RDF preservation coverage.

Check the published SimplyFlow API before migrating features. The installed
`@muze-labs/simplyflow-app` 0.10.3 uses `templates`, `styles` and `shortcuts` for
the design's HTML, CSS and key-binding concepts. It installs templates/styles
without retaining those app-level source sections on the runtime instance,
and its component merge skips component `start` hooks. Resolve source retention,
override restoration and component initialization against the supported API;
do not assume the design's examples are already executable here. If library
work is needed, keep it separately scoped and consume a published npm version.

### Coverage by application

- **Launcher:** expose shortcut listing/editing/launching, resource selection,
  and workspace controls as editable slices. Keep app behavior accessible while
  broker routing, session authority and conditional checkpoint mechanisms remain
  behind explicit APIs. Future catalog and named-workspace features must follow
  the same model. App navigation continues to belong to Launcher.
- **Contacts:** expose list/filter/selection, contact creation and deletion, and
  inline profile viewing/editing. Replace the list update helper's manual
  filtering/sorting pipeline with a SimplyFlow model. Expose its app-specific
  rules, selection and save behavior through named entries. Keep contact drafts
  and the authoritative RDF distinct; reuse the shared profile component.
- **Files:** expose folder navigation/listing, upload/download, folder creation,
  deletion and resource-picker interaction. Actions take values rather than DOM
  elements. Retain root checks, conditional writes and PDS Interop tombstones
  behind the data API; importing or editing a slice grants no new authority.
- **Profile:** expose resource loading, own-profile selection and the shared
  profile editor. Keep storage policy in the app's data API so Contacts and
  Profile can use the same editable view with different persistence policies.
  Preserve unsupported RDF and refuse edits that would flatten structure.
- **Zett:** assess the chosen source against these requirements during intake.
  Plan worksheet, resource, entity/property view and editing boundaries from its
  actual workflows; make the first integrated workflow moldable rather than
  wrapping the whole application in one opaque component.
- **Notebook:** expose note selection/list/navigation, toolbar and note-adapter
  integration as app-owned slices. Keep the published notebook package behind
  its API; expose the suite's adapter and persistence choices without requiring
  users to edit the dependency's internals. Select concrete slices with the
  initial note types and editor integration.

The shared account shell, Preferences and profile editor must also expose their
app-owned parts through registered datasets. Include app-specific preference
templates. Shared defaults remain inspectable and overridable per app without
forking the shared component. Preserve the existing visual language, inline
Contacts profiles and native-operation exceptions.

### Acceptance before calling an app ready for the IDE

For each app, verify that a user can locate a rendered control's named template
and command, inspect their originals, and replace a template, style and behavior
through app-level entries. Run a replacement reconstructed from the exposed
source with only documented context/dependencies to catch hidden closure or
bundler dependencies. Removing overrides must restore the original behavior.
For list features, verify that changing model options or source items updates
the bound filtered/sorted view without mutating the authoritative source.
Exercise an action without DOM access using a data API double. Register a slice
in a second app/test host and explicitly wire its view, demonstrating reuse
without the source app's private state. Check initialization and cleanup without
duplicate listeners or effects, and preserve drafts and RDF through the change.
These checks establish app readiness; they do not claim an IDE already exists.

### Library globals and replaceable functions

The maintainer selected this work on 2026-11-19.
[CYC290](../.spiral/cycles/CYC-20261119-QG24H-290.md) was accepted on 2026-11-19.

Use the four runtime globals throughout app and shared Workbench modules.
Inventory app-owned functions and what they close over. Give replaceable
functions stable names in the existing app definitions or data APIs, and make
long-lived callers resolve the current definition when invoked. Keep the
documented app context and the shared library globals sufficient to run
replacements. Expose readable originals through the existing version-matched
authoring assets, loaded on demand.

Start the verification with the Contacts search model and a shared data helper.
Reconstruct replacements from authored source, apply and remove them in a
running app, and verify that existing callers reach both definitions without
losing current state or drafts. Check the same contract in the production build.
Keep the callback lightweight, preserve the selected Turtle backend, and
compare complete app graphs and cold phone startup before and after migration.

Use existing SimplyFlow composition and Workbench action dispatch. If a
required replacement has no supported path, record the specific gap for the
separate SimplyFlow lifecycle and composition work. Live template updates,
persisted overrides, remaining model-view migrations and component adoption
remain separate roadmap work.

### Later IDE work

- Open the IDE beside the app in the same page. Navigate components and named
  entries, show origins and active overrides, and offer an inspect mode that
  jumps from a rendered control to its template and active command.
- Create or import component datasets, register them, and let the user wire
  them into views. Export either the original component or a copy with that
  component's app overrides applied, in the same editable import format.
- Preview drafts with sample data and run associated tests in isolated state
  without live write credentials or write-capable APIs. A test double alone in
  the live app's credential context does not establish this isolation.
- Apply valid edits on explicit save, live wherever possible; optionally update
  valid HTML/CSS while typing. Persist the user's personal override layer
  locally, with Pod storage as another possible destination. Choose the storage
  format and dependency loading during IDE design. SimplyFlow must notify its
  renderer when the effective named template changes, including override removal,
  and update affected live instances using their current bound state. Inspect
  and, where needed, extend its public API rather than adding an app renderer.
  This requirement does not itself reopen deferred build-time include composition.
  Native Turtle and RDF preservation
  rules still apply to Pod resources and Turtle caches. This does not expand
  the workspace's opaque-state exception or authorize JSON-in-Turtle snapshots.
- Keep definition undo/redo independent of app-data undo/redo: reverting a
  template or action must leave contact edits intact, and reverting app data
  must leave personal customizations intact. Verify both directions.
- Keep personal save/apply separate from optional marketplace publication and
  discovery. Retain component source origins for source-maintenance updates.
  Detect and explain when an upstream definition changes beneath an override;
  base-version identity and recovery/merge policy remain open design questions.
- Provide correction after runtime errors, reload/reset controls, and a safe
  reload that skips local changes even if both app and IDE fail. Retain skipped
  edits for separate recovery. Verify import/export round trips, isolation from
  live writes, failed-edit recovery and safe reload with broken overrides.

Keep the ordinary app usable without the IDE and retain the per-app JavaScript
budget. Plan IDE loading and measure its cost explicitly when implementing it.

## Profile and account experience

- Make the account name at the top right of every app open profile viewing and
  editing for the current WebID. On 2026-11-07 the maintainer revises the earlier
  separate-editor preference: request the Profile provider through a capability,
  normally hosted in an iframe dialog in the current app, with a tab fallback
  continuing the request when embedding is unavailable. Reuse the provider's
  editor and preserve unsaved work. CYC49 is accepted on 2026-11-07; the
  [capability contract](solid-profile-editing-capability.md) records the boundary.
  General app navigation remains in Launcher.
- After the user changes their name, update the displayed name immediately in
  all already-open suite apps, without requiring reload or reconnect. Native
  profile RDF remains authoritative. Propagating the same user's profile change
  between apps is part of account consistency, independent of the deferred
  collaborative-editing feature.

Immediate propagation of name changes to other already-open apps remains
future work; the capability caller refreshes its own account display.
A future verification should open several apps, change the name in Profile,
and observe each header update without rewriting unrelated profile data.

### Shared account-status control and connection dialog

CYC124 scope revised by the maintainer on 2026-11-11: present account controls
in a separate dialog-only Account app. The shell retains its live session,
status and recovery; Workbench retains managed switching and checkpoints.
Account has a dedicated presentation slot so opening it from Preferences does
not discard that editor. Only the shipped same-origin Account frame receives
its control port; this is not replaceable-provider account authority. No
Launcher tile, application icon or token service is introduced. Implementation
and evaluation are accepted in CYC124 under ACC131 on 2026-11-11.

Requested by the maintainer on 2026-11-09. Add a compact status icon or bare
button beside the user name in the shared top bar. It shows the current account/
connection status and opens a shared dialog for connecting, disconnecting,
logging out or switching accounts. Keep the existing name/profile interaction
and Launcher-only app navigation. Use an accessible button with a meaningful
status label; status must not depend on colour or an icon alone.

Design the displayed states and the distinctions between disconnect, logout and
account switching before implementation. Distinguish an expired authorization
from offline connectivity or denied access, and derive state from the existing
Metro/session APIs. Reuse the shared dialog and account machinery. Preserve
drafts, account ownership and the established workspace save/close rules when
leaving an account; switching must not adopt another identity's cached work.
Verify phone/desktop layout, keyboard operation, focus restoration and updates
after sign-in succeeds or fails, including recovery initiated in another app.

#### Next cycle: hide the account name on narrow screens

Requested by the maintainer on 2026-12-01 while reviewing Documents
(CYC378), for a later cycle: on narrow screens the account corner may hide the
account name, as long as the Account dialog stays reachable from the corner's
pulldown menu. The corner is shared and uniform across the suite, so this is a
suite-wide change to the shared corner, not a per-app variant. Its measured
width (`--solid-corner-inline-size`) then shrinks, which gives sticky titles
such as Documents' and People's more room beside it on phones. Verify the
menu's accessible name still identifies the account, and check sign-in and
recovery states that currently show text beside the marker.

## Authentication and avoidable 401 challenges

Reduce avoidable challenge-first requests while the user is signed in. Current
sessions force authorization for writes; reads can still encounter a 401 before
authorization is attempted. The maintainer reports many visible 401 responses.

Correction, 2 December 2026
([CYC383](../.spiral/cycles/CYC-20261202-QG24H-383.md)): writes were not
forced before CYC383. The session's `forceAuthorizationForWrites` option was
read by no installed library, so writes were also sent anonymously first.
CYC383 sends the login with every write (except inbox notifications) and with
access checks whose `WAC-Allow` decides what the user may do. Ordinary reads
still wait for a challenge; the proposal below remains open.

Evaluate Metro force authorization for requests to the current storage Pod. A
preferred candidate to investigate is remembering which origins return a 401
and proactively authorizing subsequent requests there. Keep that knowledge scoped
to the current account and the middleware's valid Pod/origin/token scope. Verify
redirect handling as part of that scope.
The exact learning, lifetime and Pod/path/origin boundaries need verification
in the implementation cycle. These are proposals, not a settled auth policy.
Genuine expired-session or denied-access failures must remain visible.

Future verification: compare network traces before/after for public and protected
resources, multiple storage locations and a different account. Avoid repeatedly
challenging a known protected origin without breaking anonymous/public access.

### Startup sign-in and decentralized sign-up

Requested by the maintainer on 2026-11-07. On loading Solid Workbench or any
suite app, present a shared sign-in/sign-up style dialog when the user is not
signed in. Attempt existing session restoration first so a signed-in user does
not receive an unnecessary prompt. Reuse the current Metro authentication and
shared dialog components; distinguish first-use onboarding from stale-session
recovery rather than creating another authentication mechanism.

Reaffirmed by the maintainer on 2026-11-12: provide a user-friendly **Create
account / Sign up** entry alongside **Sign in**. Guide a first-time user through
getting an identity and, where needed, storage without requiring them to know
a WebID, issuer URL or Solid terminology beforehand. Explain provider choices
and where their account and data will live in plain language. Hand off account
creation to the chosen provider, then guide the user back to Workbench and
their original task. Keep existing-account sign-in easy to find.

Acceptance should include a first-time user completing sign-up and returning
to a usable app on a phone, with keyboard and assistive technology. Cover
cancelled/failed registration, interrupted return and retry without losing
local work; explain when registration needs a connection. Provider selection
and the exact registration/return mechanism remain future design work.

**Design sign-up before implementation.** The experience must support Solid's
decentralized model rather than imply one central Workbench account service.
Explore choosing an identity and Pod provider, using an existing account or
self-hosting, and explaining where the account and data live. Provider choice,
discovery, account/storage relationships and any handoff back to the app need
explicit design; no default provider, signup service or flow is selected here.

Resolve dismissal/local-only use, deliberate anonymous launches and embedded
capability behavior in that design. Keep existing public content and drafts
safe, and do not assume that a missing signed-in session means the user must
create a new account. Evaluate first visits, restored sessions, cancellation,
provider choice and return from signup across apps and phone/desktop layouts.
This is roadmap work, not implementation of a startup dialog in the rename
cycle.

### Expired authorization and sign-in recovery

Accepted [CYC67](../.spiral/cycles/CYC-20261107-QG24H-67.md) implements
refresh-first renewal and explicit recovery. ACC72 records the maintainer's
acceptance and commit/merge/push instruction. Hidden-iframe sign-in is deferred.
[DES69](../.spiral/designs/DES-20261107-QG24H-69.md) records the Metro boundary;
[EVD71](../.spiral/evidence/EVD-20261107-QG24H-71.md) records verification and
live-provider limits. The later reported Preferences repeated-save ETag problem
below remains future work; cycle acceptance does not establish that it is fixed.

Added at the maintainer's request on 2026-11-07 after live Profile capability
feedback. Same-origin tabs and dialogs already share Metro's token/key stores.
The reported case had an expired access token, no refresh token and a cached
identity token in both contexts. Reconnecting resolved it. Public profile
content remained available while protected preferences left a sign-in warning.
[Investigation evidence](../.spiral/evidence/EVD-20261107-QG24H-57.md) records
this distinction and the Firefox reproduction.

Prioritize refresh-token authorization and understandable recovery UI. Request
refresh authorization through Metro with the required provider consent; verify
issuance rather than assuming a scope guarantees a refresh token. Existing
sessions without a refresh token need a fresh authorized sign-in. Reuse valid
credentials and silently refresh when possible across same-origin suite apps,
including embedded capability providers. Keep account/issuer/DPoP validation and
provider-owned data access; capability messages must not carry OAuth credentials.

If interaction is needed, show a nonblocking notice specific to the operation,
with a clear **Sign in again** action. Examples: "Sign in again to load your
preferences" or "Sign in again to save to your Pod. Your edits are still here."
Keep available content and editing usable, preserve drafts, and avoid a raw
library error or an automatic login modal. A requested save may offer **Sign in
and save**, then resume that conditional save after successful authentication.
Retain conflict handling and pending work if authentication fails or is cancelled.
Distinguish connectivity, server and denied-access failures from expired
credentials; a preferences failure must not imply that the public profile failed
to open. After recovery, update affected same-origin app/dialog status without
requiring a reload or overwriting drafts.

#### Cross-app recovery status after successful sign-in

Reported by the maintainer on 2026-11-09: when the session is no longer valid,
Launcher shows a sign-in-again message, and Preferences shows the same message
with a button. Signing in through Preferences correctly removes its own message
and button, but Launcher's message remains until Launcher is reloaded.

Investigate whether successful sign-in is announced to all open apps and whether
each recipient refreshes its session state and the notices it owns. A missing
message is a hypothesis, not an established cause: delivery, receipt and handling
may each need checking. Inspect existing Metro notifications, same-origin app
coordination and managed cross-origin channels before adding infrastructure.
Announcements must be scoped to the correct identity/session and must not carry
OAuth credentials or imply that every protected resource is now accessible.

After confirmed recovery, all affected apps and embedded dialogs should
re-evaluate their status and remove obsolete sign-in messages/actions without
reload. Retain unrelated errors, genuine access denials and pending drafts;
do not replay writes merely because a sign-in notification arrived. Preserve
the existing explicit resume and conditional-save/conflict contracts. This
should also update the proposed shared account-status control above.

Future verification: expire a session with Launcher, Preferences and another
app open; sign in through Preferences and check that every affected surface
updates. Repeat with another app initiating recovery, background tabs,
embedded dialogs, cancelled/failed sign-in and a different selected account.
This is future roadmap work, not an authentication fix or acceptance of CYC118.

As a later optional fallback, evaluate one bounded hidden-iframe authorization
attempt with OIDC `prompt=none`, after credential reuse/refresh and before asking
for interaction. Fall back on login/consent/interaction-required responses,
framing refusal or timeout; do not loop or display login UI in a hidden frame.
The identity-provider frame is cross-site even when suite apps share an origin.
Browser cookie partitioning and provider framing rules can prevent reuse of the
issuer's browser session. Verify supported browsers/providers and keep explicit
sign-in available. Implement missing lifecycle/parameter support in the Metro
stack rather than adding a parallel app-owned authentication mechanism.

References: [OIDC offline access and consent](https://openid.net/specs/openid-connect-core-1_0.html#OfflineAccess),
[OIDC silent authorization](https://openid.net/specs/openid-connect-core-1_0-errata2.html#AuthRequest)
and [Firefox cookie partitioning](https://support.mozilla.org/en-US/kb/total-cookie-protection-and-website-breakage-faq).

Future verification: valid shared access token; expired token with successful
silent refresh; expired token without refresh authorization; cancelled/failed
sign-in with a retained draft; sign-in followed by the original conditional save;
network failure, access denial and write conflict. Cover tabs and embedded
providers in Firefox and Chrome. For the optional iframe path, cover silent
success, interaction required, blocked cookies/framing and timeout. This is
future roadmap work, not implementation or acceptance of an auth change in CYC49.

## Common and app-specific preferences

Present a common section shared across all apps and a separate section containing
only options relevant to the current app. Storage settings belong in that app's
section. In Launcher, workspace creation and switching are app-specific options.
Use the existing profile-linked preferences file and preserve unknown RDF;
separating the UI does not itself require moving settings to new files.

Implemented in Preferences cycle `CYC-20261107-QG24H-33`: the common/app-specific
split and per-app storage filtering, with partial writes preserving omitted RDF
settings.
Named workspace creation and switching remain future work.

The common section includes Theme (System/Light/Dark), Text size, Density,
Preferred language and Open apps in (tabs/windows). Common values remain shared
instead of introducing separate copies for each application.

Verification covers common appearance across apps, per-app storage fields and
preservation of omitted settings and unrelated native RDF. Launcher workspace
creation/switching still needs its own implementation and verification.

### Separate Preferences application: CYC106

Selected by the maintainer after CYC100, with design discussion before
implementation. Preferences is a separate app, normally embedded through the
existing capability dialog, with Ubuntu-like section navigation. Reuse the
existing list-details component and extend it for evidenced gaps; do not create
another Preferences layout/CSS component. Common sections stay first and the
calling app contributes named SimplyFlow sections with its own templates and
behavior. Standalone use offers selecting the app context.

The maintainer explicitly chooses immediate application and editing any
workspace inside Preferences without activating it or closing its apps. Valid
edits persist locally before application and synchronize conditionally to the
Pod; retain incomplete drafts, offline changes and conflicts. Workbench keeps
workspace authority. Shared preference consumers remain in hosts, and changes
propagate without losing app data/drafts. Measure the actual host/editor graphs
and first useful interaction; savings are an evaluated outcome, not an assumed
consequence of moving files.

CYC106 is Accepted by explicit maintainer review, recorded in ACC111;
SRC107/DES108/IMP109/EVD110 retain scope, implementation and evaluation limits.
Broader CSS review, Contacts enhancements and Workbench budget follow-up remain
separate; no next cycle is selected.

Presentation clarification, 2026-11-09: the maintainer specifies that Preferences
is only used in the dialog iframe. It needs no standalone Launcher entry,
app-store listing or application icon. Earlier standalone-use descriptions above
record the CYC106 design history; this clarification sets the intended
presentation.

### Any app context and app-provided sections

Maintainer clarification, 2026-11-14, during Notebook review: Preferences must
work with any app, without a hardcoded app allowlist. App-specific sections
must be provided by the calling app rather than imported and maintained inside
Preferences. The maintainer explicitly permits deferring this work to the
roadmap instead of refactoring it in the current Notebook cycle.

Current gap: Preferences validates callers against a fixed list and bundles
section contributions from particular suite apps. Adding Notebook to that list
repairs its immediate theme-dialog failure, but does not meet this extensibility
requirement. The existing common/app-specific presentation is not evidence of
independent app contribution support.

In a future cycle, define the contribution contract through the existing
capability and SimplyFlow composition mechanisms. Preferences owns common
settings and the shared section-navigation shell; each app owns the definitions,
templates and behavior of its specific sections. Adding an independent app or
changing its sections must not require editing or rebuilding Preferences.
An app supplying no specific sections must still be able to edit common
preferences. Keep app identity separate from owner authorization; supporting
arbitrary apps must retain owner and capability checks.

Preserve profile-linked native RDF, unrelated settings, account/workspace scope,
local drafts and conditional-save/conflict recovery. Verify an independently
hosted app, an app with no contribution, rejected owner/capability contexts and
immediate shared-theme propagation. Include unavailable contributions and
offline/reconnection recovery, keyboard/phone section navigation and the
download impact of loading only the relevant app's sections. The contribution
transport and execution boundary remain design work; this entry selects no
implementation cycle and does not claim the generic behavior is implemented.

### Apply shared preference changes across open apps

Requested by the maintainer after CYC77 acceptance: when shared preferences
change, all open apps should update automatically, including apps in separate
tabs/windows and embedded capability dialogs. Users should not have to reload
or reopen an app to receive the updated theme, text size, density or other
applicable shared settings.

Keep the profile-linked native RDF preferences authoritative. Design change
notification and refresh using the existing stack, with reconnection recovery
and protection for unsaved settings edits. Verify propagation between open apps
and embedded providers, including an app that was temporarily offline. This is
future roadmap work; no synchronization mechanism is selected here.

### Preferences source display and recovery after saving

Reported by the maintainer on 2026-11-07 during CYC67 evaluation. Selected as
CYC-20261107-QG24H-77 after the guardrail discussion; now **Accepted** (ACC81).
The maintainer confirms repeated saves and toast behavior work. EVD80 records
bounded regression/browser evidence. The accepted repair reacquires validators
safely, preserves native RDF and open-form choices, adds explicit review/restore,
and removes the bare URL. Reload-persistent drafts/full offline startup and the
wider forms visual language remain future work. The following preserves the original gap;
it is not a claim that the live provider's response has been captured.

- Remove the unexplained `prefs.ttl` URL from the ordinary Preferences dialog.
  If source information serves a useful diagnostic task, give it a clear label
  in secondary details rather than presenting a bare URL above the settings.
- Investigate the reported sequence: save Theme as Light, then change it to
  Browser default and save again. The second save reports:
  "solid-app-data: This server supplied no ETag. Safe editing requires a
  conditional write." This leaves the user without an actionable recovery path.
  The cause and whether the preceding write was acknowledged remain unverified.
- Provide understandable save status and a safe recovery action, retaining the
  selected settings and any other unsaved form values. Distinguish a failed
  write from a successful write whose next-write validator is unavailable.
  Reuse the existing Metro/document and conditional-save contracts; investigate
  safe validator reacquisition without adopting conflicting remote changes or
  silently falling back to an unconditional write. An error rewording alone
  does not resolve the recovery problem.

Evaluate repeated saves in the same open dialog, missing ETags on write/read
responses, connection failures and concurrent Pod changes. Verify retained
edits, accurate acknowledgement and a usable retry/recovery path, while
preserving unknown RDF. This report does not establish a root cause or a fix.

## Workspaces, Launcher dashboard and logout

Support multiple named workspaces and offer workspace choice when more than one
is available. The 2026-11-08 discussion settles placement: create/delete
workspaces in Workbench-specific Preferences; switch among available workspaces
from the Launcher dropdown. Workspace identity,
discovery through linked preferences,
Pod/local persistence and switching recovery extend the existing
[Pod-synced workspace direction](solid-capability-broker-roadmap.md#retained-roadmap-item--pod-synced-workspaces).
Keep each workspace's shortcuts, resource contexts, pending edits and restoration
state distinct. The current implementation checkpoints only one default workspace.

Reaffirmed by the maintainer on 2026-11-07: support multiple workspaces and let
the user switch between them in Solid Workbench. Make the active workspace and
switching action clear, and protect unsaved changes during a switch. This
extends the existing named-workspace item rather than creating a duplicate
feature; creation, selection and switching remain future implementation work.

The maintainer explicitly clarifies the lifecycle:

- Closing Launcher still closes its managed apps.
- Logging out of Launcher also closes the active workspace and its managed apps.
- Logging out of another managed app does not close Launcher, sibling apps or
  the whole workspace.

Design checkpoint/save and logout ordering before implementing it, including
failure/offline behavior and retention of recoverable local changes. This does
not add collaborative editing or an independent broker service.

Treat the dashboard as Launcher's home screen. Make it sparse, like a phone home
screen: show the shortcuts the user added. Seed only Files links for **every
storage location advertised by the user's profile**, not just the first location.
Each default Files shortcut must open its corresponding root. Contacts, Profile
and other suite apps should not be permanent default tiles. The common account
controls and own-profile link remain available independently of shortcut tiles.
Preserve existing user shortcuts and their per-link launch settings.

A suggested (+) icon opens a dialog to add a shortcut, keeping the add form off
the main screen. Retain adding an arbitrary app URL; catalog selection can feed
that flow. Exact placement is a future UI decision, not a fixed icon/layout spec.

Future verification: create two workspaces with different shortcuts, switch and
reopen without mixing state, and check the specified Launcher/child logout
behavior. With multiple profile storage roots, the default home contains only
the corresponding Files links; adding a shortcut through the dialog adds that
item without introducing permanent built-in app tiles.

### Shortcut metadata cache and icon delivery

Have the [shortcut metadata service](solid-workbench-launcher-links-and-widgets.md#automatic-shortcut-metadata)
cache discovery results for an operator-configurable period. Key results by the
submitted URL without its fragment, preserving the path and query. Serve fresh
cache hits without contacting upstream servers. Coalesce concurrent lookups for
the same URL, and verify the number of page, manifest and icon requests on a
cold lookup, a repeat lookup within the cache lifetime and after expiry. Decide
how to handle misses and transient upstream failures during cycle planning.

Evaluate returning a direct remote icon URL versus serving a cached, normalized
copy from the metadata service. The current Launcher accepts discovered icon
URLs only from the selected service's origin. Compare upstream request volume
across repeated Launcher loads, browser caching, privacy of client requests to
third-party hosts, offline or broken-image fallback, and the service's storage
and image-processing cost. Check both approaches with the same sites before
choosing an icon policy.

### Workspace home-screen direction under discussion, 2026-11-08

The maintainer explicitly leaves cycle selection open to discuss the eventual
product. Use a desktop/phone start screen as the familiar Launcher model, with
recognizable application icons supplied by application manifests and editable
or replaceable by the user. Do not infer a finalized manifest vocabulary, icon
format, editing mechanism or layout from that direction. Keep arbitrary external
app links usable; how those without a manifest obtain an icon is still to design.

Each workspace has its own Launcher/shortcut collection and an editable title;
the default title may be Solid Workbench. Users can create and switch between
workspaces, for example Work, Private or a particular interest. The maintainer
initially suggests listing workspaces in a Launcher dropdown. They subsequently
clarify: limit workspace creation and deletion to the Workbench Preferences
dialog, and add only workspace-switching entries to the Launcher dropdown.
This refines the earlier Preferences-only direction; it does not put app
navigation into the shared account menu. The maintainer confirms that deleting
a workspace removes only its launcher, shortcuts and workspace-specific settings;
address books, files and other linked data remain intact, including data reused
by other workspaces. This does not authorize cascading deletion of linked data.
The maintainer additionally specifies a protected default workspace: our UI
must not allow deleting it. If someone deletes that workspace directly in
storage, use the initial-load behavior to create a new default workspace,
including the established default launcher/address-book setup. A title change
does not itself decide which workspace is protected; stable identification and
recovery details remain to design. Confirm actual absence rather than treating
an offline, permission, authentication or transient read failure as deletion.
The maintainer also prohibits deleting the currently active workspace through
our UI. Only inactive, non-default workspaces can be deleted; users must switch
away first, using the normal state-preserving switch flow. There is no automatic
switch as part of deletion. Verify eligibility when deletion is performed, not
only when the Preferences dialog opens. These are UI rules and recovery
behavior, not storage ACLs that prevent other clients from deleting resources.
Recovery of unsaved state belonging to an inactive workspace still needs design;
retaining linked datasets does not by itself preserve every draft.

For someone with no workspace, provide a default workspace and Launcher seeded
with File-manager shortcuts to the defined storage endpoints. Retain the earlier
per-advertised-storage-root direction and preserve existing user choices. This
does not assume that storage endpoints can be discovered while offline or that
workspace creation should copy data. The app-store app or menu entry comes later;
a catalog is not required merely to provide the initial launcher.

A workspace may have its own contacts, storage, preferences and apps. Treat it
as a context for useful tasks while keeping native RDF and existing linked
preferences authoritative. The following discussion settles shared versus
app-specific settings; detailed per-app context selection remains to design.
Do not infer duplicated contacts or an enforced access-security boundary from
a workspace name.

The maintainer settles identity and switching in the following clarification:
design for a user with **one WebID**. Multiple WebIDs must remain usable, but
only one is selected at a time. Work/Private/interest workspaces are contexts
under the selected identity; changing workspace does not itself change WebID or
require another account. Account selection is a separate operation. Local caches,
drafts and workspace records must retain their owner so later account selection
cannot silently reuse or write another identity's state. The precise existing
account/logout integration remains to design, rather than being claimed solved.

Switching workspace **closes the current workspace's apps and restores the new
workspace's apps**. Do not design simultaneous active app sets as the default.
Preserve each workspace's pending edits and restoration state; design checkpoint,
close, activation and restore ordering with cancellation, offline/authentication
failure and partial restoration recovery before implementing it. A failed remote
checkpoint must not silently discard recoverable local work. The exact recovery
interaction and local-versus-Pod acknowledgement policy are still to design.

#### Address books, private endpoints and settings scope

The maintainer confirms the following in the ongoing 2026-11-08 discussion:

- A workspace may select multiple address books, and books can be reused across
  workspaces. It has a default address book. For a new workspace, initially reuse
  an existing default address book; create one if none exists. Do not create a
  separate empty book for every workspace. The definition/discovery of an
  existing default, initial creation location, offline setup and recovery still
  need design. Current Contacts opens one local collection and attaches it on
  explicit sync to contactsResource or apps/solid-apps/contacts.ttl under the first
  profile storage root. It does not currently discover multiple books or create
  a workspace, so that broader setup behavior is a requirement, not a claim of
  existing support. A Share action should invoke a
  Contacts-provided contact-selection dialog, following the Files picker pattern.
  The dialog initially shows the current workspace's default book and lets the
  user choose another book. Recipient selection remains future capability work;
  this discussion does not implement a sharing/permission editor or change the
  broker phase order. Keep provider-owned selection distinct from the calling
  app's responsibility for the requested sharing operation.
- The maintainer subsequently confirms picker-local browsing of another
  workspace's address books. The active Workbench workspace stays unchanged;
  do not close the caller or abandon the pending sharing task. Clearly identify
  the workspace/address book being browsed. Returning a selected contact does
  not itself perform the calling app's sharing operation.
- The ordinary Contacts app initially shows only the workspace's default
  address book and allows switching books. The maintainer explicitly requests
  search across all address books and across all workspaces as additional
  options. Design three clear scopes: the current book, all books in the current
  workspace, and books across all workspaces under the selected WebID. Do not
  silently widen a normal book search. Result source labels, shared-book
  deduplication and incomplete/offline search behavior remain to design; an
  all-workspaces search does not switch the active workspace or identity.
- Profile-advertised storage endpoints provide the base set. A workspace can add
  further endpoints privately, without publishing them into the public profile.
  Workspace additions are not a new identity, an implicit access grant or a
  requirement to create/copy data. Discovery, endpoint management, automatic
  shortcut creation and behavior when an endpoint is unavailable remain to design.
- Keep shared preferences shared across workspaces. App-specific preferences can
  be linked to a workspace, including app data-source choices. This supersedes
  the proposed workspace-specific overrides of common theme/language/text-size
  settings: those remain common. Use the existing linked-preferences authority;
  the exact RDF links, fallback for apps with no workspace context and editing
  interaction have not yet been selected.

Active widgets are a stretch goal, outside the MVP: optional pieces run when the
Launcher starts and supply UI in a small area, inspired by Windows 8 Metro.
Their lifecycle, rendering/capability integration, data access, failure isolation,
permissions, offline behavior, accessibility and download costs need later design.
The later [shared embedded-view proposal](#shared-embedded-app-views-files-and-presenter)
identifies the intended common hosting foundation. Reuse it for both
resource-backed and resource-free operations, with explicit startup, visibility,
background and write policies. Widget implementation remains outside the MVP;
this does not authorize arbitrary third-party startup execution.

This discussion establishes direction and open choices, not a selected cycle,
implementation design, immediate workspace/onboarding/widget delivery or approval
to commit, merge or publish. Continue with ordinary user flows and target layouts
before choosing the implementation boundary.

### Everyday Launcher UI before diagnostic readability work

Clarified by the maintainer on 2026-11-08 after CYC92 integration. Establish a
clear design of the eventual everyday Launcher/Workbench UI before selecting
readability refactors around current workspace status and broker-facing controls.
These technical details should not dominate the ordinary home screen; a future
diagnostic panel may provide them. This reorders the proposed next work rather
than accepting the current interface as the target.

Design the ordinary shortcut/workspace/account tasks first, with phone and
keyboard interaction, and distinguish primary tasks, secondary operations and
technical diagnostics. Preserve reachable save/sync, permissions, unsaved-work
feedback and failure/conflict recovery; those are user needs even when their
underlying protocol details are diagnostic. Review the target and first delivery
slice before implementation. No debug-panel design, control-removal list or
implementation cycle is selected by this clarification.

## CSS review and refactor

Requested by the maintainer on 2026-11-08 after accepting CYC100: the CSS is
becoming awkward and overlong. Review the accumulated suite styles and propose
a simpler structure before implementing the refactor. This is a roadmap item;
it does not start another cycle or change the accepted interface.

Start with the Launcher changes, then inspect shared design/account/Preferences
styles and the other apps for the same causes. Build on CYC87's existing named,
feature-owned SimplyFlow styles and source origins. Keep those sources editable
for the future IDE; avoid replacing them with one opaque stylesheet.

- Map ownership and cascade order across the-ds defaults, shared components and
  app features. Identify unused legacy selectors, repeated declarations and
  overrides that exist only to undo another feature's rules. Establish which
  rules belong in each layer before moving or deleting them.
- Simplify selectors and specificity so a reader can find the rule responsible
  for an element without following a long override chain. For example, shortcut
  focus appears in both shortcuts.css and background.css; review one deliberate
  owner for the accepted focus treatment. Review background.css's header/account
  reach and legacy saved-apps rules alongside the current home grid. These are
  review targets, not a preapproved deletion list.
- Consolidate theme, spacing, icon and surface choices around existing the-ds
  tokens and public APIs. Keep exceptions explicit and component-scoped. Preserve
  light/dark/automatic behavior, transparent home title/labels, padded blue icon
  backgrounds, the filled menu marker and visible keyboard focus.
- Keep the result straightforward for people altering their apps: clear feature
  boundaries and readable names, with reusable rules extracted only where the
  same responsibility is actually shared. Reduced duplication and a predictable
  cascade matter more than an arbitrary line-count target.

Present the ownership map, concrete before/after examples, preservation criteria
and proposed implementation slice for discussion before starting product changes.
Verify phone and desktop layouts, all theme modes, preset/custom/no backgrounds,
long workspace/shortcut labels, menus, dialogs and keyboard focus. Include checks
across Contacts, Files and Profile when shared styles change; distinguish browser
assertions from manual keyboard and assistive-technology review. Preserve local/
offline behavior and existing SimplyFlow style editing. Measure CSS and complete
app downloads, including readable CSS embedded in JavaScript, without expanding
the temporary Workbench budget allowance. Keep restoring the original JavaScript
budget visible as its own follow-up.

Contacts multi-book/search/selection remains planned separately. The original
review request did not select a cycle or reorder the governing broker phases.

Next-cycle selection, 2026-11-08: after the source review against the
[Browser Styling Guide for AI](Browser-Styling-Guide-for-AI.md), the maintainer
requests a refactor plan for use in the next cycle. The
[CSS refactor plan](../.spiral/css-refactor-plan.md) records the selected outcome,
ownership/layer map, ordered implementation slices, preservation contract and
evaluation criteria. It continues this roadmap item after accepted/merged
CYC106; broker progression remains deferred. Product implementation has not
started. Keep named editable styles and the accepted interface; no budget
expansion, dependency publication or unrelated feature work is selected.

Execution starts on the maintainer's subsequent “Please start this cycle”
instruction: CYC112 is Active on its matching CSS-refactor branch. The plan's
pre-start notes are historical. Implementation/evaluation are recorded in
IMP115/EVD116; no human acceptance or integration is inferred.

## MVP UI and reusable design components

Added at the maintainer's request on 2026-11-07. Bring Launcher, Contacts,
Files and Profile closer to the UI in
[poef/solid-apps](https://github.com/poef/solid-apps), turning the current
prototype screens into an MVP UI for ordinary use. Review the reference UI
alongside the current suite when selecting this work. Retain its blue accent,
square controls, panel layouts and compact account dropdown, with app-owned
toolbars, Launcher-only app navigation and inline profiles in Contacts.

Inventory the visible controls and remove those present mainly for testing or
demonstrating implementation details from the ordinary app interface. Choose
what to remove from actual user workflows; keep necessary account, save/sync,
error and recovery interactions understandable and reachable. Developer checks
belong in tests or explicit developer tooling rather than permanent product
controls. This item does not predetermine a list of controls to delete.

Create and reuse common design components across the suite, including dialogs
and dropdown menus, wherever the interaction is shared. Inspect the installed
the-ds and SimplyFlow APIs and existing suite components first; extend that
composition rather than introduce a parallel design system. Shared components
must follow the moldable feature structure, expose app-specific content and
commands, and keep SimplyFlow responsible for runtime rendering. Retain direct
native dialog/popover lifecycle and focus operations where appropriate.

Required reading when designing or implementing this item:
[Jon Yablonski's Laws of UX](https://lawsofux.com/llms.txt), read during this
roadmap update on 2026-11-07. Use the relevant principles to assess concrete
choices: familiar interactions (Jakob's Law), fewer competing choices (Hick's
Law), lower cognitive load, clear visual grouping, and usable targets (Fitts's
Law). Treat these as design guidance and check the resulting workflows with
users; they do not supply a ready-made layout or an arbitrary numerical limit
on controls.

Future evaluation: review the core flows in all four apps on mobile and desktop
against the reference UI; verify that testing-oriented clutter is gone while
necessary feedback and recovery remain available. Check shared dialogs and menus
for consistent behavior, keyboard operation and focus return. Preserve the
JavaScript budget and existing data/RDF contracts. This is a roadmap item, not
a selected cycle, a new delivery order or an implementation change.

### Escape closes dialogs while focus is inside an iframe

Accepted [CYC157](../.spiral/cycles/CYC-20261112-QG24H-157.md)
after CYC151 delivery. Implemented and verified with native Chrome keyboard
checks, existing save/discard guards and scoped cross-origin cooperation; see
[EVD161](../.spiral/evidence/EVD-20261112-QG24H-161.md) and
[ACC162](../.spiral/acceptance/ACC-20261112-QG24H-162.md).

Requested by the maintainer on 2026-11-12 and explicitly retained for later,
without moving it ahead of Contacts. Fix modal dialogs that do not respond to
Escape when focus is inside their embedded app. Escape should request the same
close/cancel operation as the owning dialog's close button, including existing
saving, unsaved-draft and discard checks. It must not bypass those checks or
implicitly save/publish a task. Return focus to the invoking control on close.

Initial source inspection finds an Account-specific child Escape handler and
an existing nested-Account keyboard check. The capability host handles its own
dialog's native cancel event, while Preferences has no equivalent child Escape
forwarding in its component. Treat this as evidence of uneven coverage, not a
claim that every iframe dialog fails. Reproduce the affected real workflows
before choosing a shared implementation; inspect SimplyFlow event bindings,
existing private ports and managed lifecycle APIs first.

Cover Preferences, embedded Profile/Files tasks and Account, including nested
dialogs and genuinely cross-origin providers. An inner popup/dialog or control
that consumes Escape must retain its interaction; one key press must not close
multiple modal layers. A provider's request to close must be scoped to its active
invocation, with stale/unrelated frames unable to dismiss another task. Define
cooperation for cross-origin providers rather than assuming the host can read
their document or intercept child key events. Keep separate-tab fallback behavior
explicit rather than treating a provider tab as a parent-owned modal.

Acceptance: send native keyboard Escape with focus in an iframe input/control;
verify the intended modal closes or presents its existing save/discard guard,
the caller regains focus, and pending edits survive. Repeat for nested modal
precedence, a consumed Escape, cross-origin providers, repeated open/close and
iframe reload. Retain Account's existing regression check and test cancellation
results and active-task cleanup. These scenarios are covered by accepted CYC157
without changing provider authority.

### Short suite prefixes

Requested by the maintainer on 2026-11-07. Use **swb-** or **swb_** as the
default namespace for suite-owned MVP UI names where it avoids conflicts;
there is no need to include Muze or the full package name. Prefer swb- for
HTML IDs/classes/template names and data-swb-* attributes, --swb-* for custom
CSS properties, and swb_ for JavaScript names such as commands/actions that
need a shared namespace. Add a short feature/app qualifier only where an actual
collision requires it, keeping names readable and easy to alter.

Plan a coordinated refactor of existing long suite-owned prefixes across
component definitions, authored templates/styles, bindings, references and
verification. Keep third-party library names/public APIs intact and preserve
editable feature reconstruction and embedding behavior. This is UI naming,
not a rename of persisted RDF, capability identifiers or published packages.
It is recorded future work; CYC73 does not silently rewrite all existing names.

### Remaining UI work per app and in Preferences

Clarified by the maintainer on 2026-11-07 after accepting CYC49. The shared UI
foundation is accepted, but each application still needs its own UI improvements.
Review Launcher, Contacts, Files and Profile individually, including their task
flows, content layout, toolbars, forms and feedback. Apply the same expectation
to future apps as they join the suite.

The Preferences dialogs also need a dedicated UI review, covering both common
settings and each app's settings: grouping, labels, explanations, save/recovery
flows and usability on phones. Reusing the shared dialog component does not
complete the design of the settings inside it.

Carry forward the reference visual language, Laws of UX guidance, accessibility,
mobile/desktop checks and shared components above. Define concrete improvements
from each app's workflows when selecting future cycles; this addition selects no
implementation cycle or delivery order.

### Shared visual language for forms

Requested by the maintainer on 2026-11-07. Establish a coherent form design
across every app and dialog, including Preferences and profile editing. Define
consistent labels, help text, grouping, spacing, control appearance, required
and optional fields, validation/error feedback, and primary/secondary actions.
Include editing, saving, disabled and recovery states so shared appearance also
communicates the interaction consistently.

Build reusable form patterns/components on the existing the-ds/SimplyFlow
composition and blue-accent, square-control visual language. Keep app-specific
fields and behavior editable through named feature datasets. Evaluate keyboard
and screen-reader use, focus visibility, error association and phone layouts;
apply the Laws of UX guidance above. This is future design work, without a
selected implementation cycle, control library replacement or delivery date.

## Mobile first and JavaScript budget

Apply the [standing feature guardrails](#standing-feature-guardrails) to each
new feature. Design and validate core workflows on mobile first, preserving the
suite's existing visual language and supporting larger screens as well.

Target: **less than 200 KB of gzipped JavaScript per app**. Measure the app and
its required shared dependencies together, including the auth callback. The
maintainer's 2026-11-09 instruction supersedes earlier build enforcement:
budgets are advisory, with warnings allowed but no failing builds or blocked
dev startup. The readable Workbench warning threshold remains 220033 bytes;
all other graphs warn at 200000 bytes.
[EVD30](../.spiral/evidence/EVD-20261101-QG24H-30.md) retains historical
measurements and verification limits. Continue measuring the complete graph;
a small entry file alone does not establish affordability. JavaScript size
alone does not establish useful first-load
performance. Also evaluate the complete cold first-use path and the actual core
task, as specified in the standing guardrails.

## Local first and automatic sync

Apps must continue to work without a network connection. Keep locally available
data and pending edits usable, then sync automatically when connectivity
returns. Local edits must survive reloads and failed sync attempts. Show pending,
synced and failed/conflicting states clearly, and preserve changes when access
or authentication needs the user's attention.

This changes the intended direction from today's explicit manual sync.
The existing local replicas are a starting point, not proof of complete offline
operation. Define per-app offline workflows, data availability and conflict
handling in future cycles; resources not yet available locally cannot be
assumed to work offline. Apply the same automatic-sync direction to the planned
[Pod-synced workspaces](solid-capability-broker-roadmap.md#retained-roadmap-item--pod-synced-workspaces).

A future verification should make edits offline, reload without losing them,
restore connectivity, and observe automatic Pod synchronization. Cover an
expired session and a conflicting remote change without silently discarding
local work.

## Explicit PWA support in every app

Make PWA support an explicit requirement for Launcher, Contacts, Files, Profile,
and the planned Zett and Notebook apps. Plan install metadata, an appropriate
offline app shell, app-specific launch URLs and a clear update lifecycle.
Verify installed and ordinary browser use, including offline reopening and
updates that preserve pending local changes. Select the exact implementation
and supported-browser checks in the relevant cycle; PWA support is not claimed
to exist merely because the apps are browser applications.

## Shared embedded app views: Files and Presenter

Added at the maintainer's request on 2026-11-12 from the
[shared embedded app views design](solid-workbench-embedded-app-views-design.md).
Treat it as a staged proposal, alongside existing document-viewer, Semantic Open
With and composition work. It neither selects the next cycle nor requires AI.

Keep semantic operations, shared provider lifecycle and host layout distinct.
Files owns resource selection and a list/details interface; Presenter owns decks
and named regions; providers own their content UI. Reuse current registration,
provider preferences and scoped transport, extending only demonstrated gaps in
persistent/multiple-view hosting. Do not create a second broker, renderer,
authentication stack, widget format or AI-specific component system. Normal
iframe/loading/error/chrome rendering stays with SimplyFlow. Providers may use
other frameworks and must remain useful at their own URLs.

Retain the proposed delivery sequence for future cycle selection:

1. **Shared contract and Files proof.** Start with explicit registrations, simple
   format matching and direct-resource access. Implement a details pane with
   usable readiness, provider selection/replacement, resource changes, initial
   appearance hints, live hint updates, failure and disposal. Prove replacement
   with an independently hosted provider. On phones use sequential list/details
   screens when needed; retain metadata, standalone opening and download.
2. **Presenter proof using the same host.** Adapt a small set of SimplyPresent-
   inspired layouts into stable named regions. Demonstrate multiple simultaneous
   text/image views, a complete text-creation/editing path without SimplyEdit,
   and local presentation with passive bounded content. Creation is an explicit
   operation, not an assumed property of editing. Viewing and editing providers
   may differ; templates constrain capabilities rather than app identities.
3. **Resilience and usability.** Exercise rapid selection changes, provider
   replacement/reload, stale generations, failure isolation, draft recovery,
   cancellation, conflicts and account/workspace transitions. Verify phone use,
   keyboard focus/navigation and assistive technology, distinguishing manual
   review from automation. Measure the full usable task including nested apps,
   authentication, images, fonts and requests before expanding layouts.
4. **Later reuse.** Apply the same lifecycle to resource-backed and resource-free
   Launcher widgets and future document embeds. Defer widget startup/background
   policy, broader semantic recognition, nested-layout editing, AI composition,
   immutable snapshots/revision pinning, export and remote presenting.

Preserve drafts before changing resource, provider, mode, region or slide.
Transition approval must remain valid until disposal; cancellation leaves the
current content and label together, while late messages cannot replace a newer
selection. Failure/timeout never implies permission to discard. Distinguish
provider-owned direct-resource writes from an explicit host-owned draft contract;
read, edit, subscribe and delegate remain separate permissions. Resource URIs,
selected views, renderers and synchronization are separate concepts. Capability
advertisements and passive UI modes confer no data access or server permissions.

Initial instance-local appearance hints cover typography with font fallbacks,
legible colour pairs and surface preferences. Use typed semantic values, not
arbitrary CSS or automatic host-font URL fetches. Providers report support and
limitations; accessibility and meaningful content formatting take precedence.
Updates/removal must preserve selection, drafts and undo, restore defaults and
reject obsolete revisions without remounting the editor or restyling siblings.
Keep ownership visible, especially for editing/privileged interfaces.

Persist authored layouts, stable region identities, provider/resource bindings,
connection intent and typed configuration as native RDF. Never persist live
ports, grants, HTML snapshots or JSON-in-Turtle layouts. Revalidate origins,
capabilities and authority on restore; missing providers yield recoverable
placeholders. Offline use needs both available code and content. Removing a
region does not delete its resource; host and provider undo remain separate.

Before claiming full Weblets compatibility, additionally prove useful standalone
apps, an independent host without Launcher/WebID/RDF requirements, a three-level
composition with immediate-parent authority and no sibling/grandparent bypass,
constraint/allocation size negotiation without loops, and restoration with
revocation or origin/API changes. Partial-view transclusion and cross-boundary
overlays need their own evidence; overlays, if introduced, retain opaque
host-owned identity/close chrome and focus control. These are architectural
boundaries, not a requirement for a general composition editor in the first MVP.

The source's CYC151 baseline is already accepted; CYC157 now also supplies guarded
iframe Escape and focus-return evidence. Neither proves long-lived multi-region
hosting. Keep residual process-loss limits explicit and do not revive obsolete
live routes or arbitrary global payload caps. Final API URIs/versions, lifecycle
extensions, appearance tokens, draft acknowledgements and deck RDF terms remain
implementation decisions. Refresh cited library/standards claims when selecting
that work; this intake is a local design comparison, not conformance certification.

### Embedded iframe API improvements (MatFrame review, 3 December 2026)

Reviewed `bossartemii/matframe` (`0.1.3`) against our `PortConnection` /
`WorkspaceBroker` / `EmbeddedView` / `capability-dialog` stack. Decision: keep
our own iframe API (brokered private `MessagePort`s, tab/popup fallback,
generation-scoped interruption checks, two-phase `prepare` close guards,
SimplyFlow rendering and `solid-design` chrome), and add these targeted
capabilities to our roadmap:

- **Auto-height geometry for inline embeds:** add an opt-in auto-height mode on
  top of `PortConnection` (alongside existing `bounded` and `scroll` geometries)
  where the embedded app reports content height via `ResizeObserver` on
  `documentElement` / `body`, clamped by host `min-height` / `max-height` bounds
  and guarded against resize loops (tying into the constraint/allocation size
  negotiation goal above).
- **Two-phase load vs. handshake fast-fail:** split the current single load
  timeout in `EmbeddedView` and `capability-dialog` into a pre-`load` network
  timeout (`timeout`) and a short post-`load` handshake grace window (~2 s,
  `no-handshake`), so frames blocked by `X-Frame-Options` or CSP
  `frame-ancestors` fail fast with a clearer fallback ("blocked embedding or
  did not respond — open in a new tab") rather than waiting the full 20 s.
- **Deferred ergonomic notes (when relevant):** abort-aware pre-ready call
  queuing, and a dev warning if a future sandboxed third-party embed omits
  `allow-same-origin` while configuring an explicit origin allowlist.

## Deferred optional AI and composable interfaces

Added at the maintainer's request on 2026-11-12 from the
[AI-composable Workbench design](solid-workbench-ai-composition-design.md),
alongside the existing [optional AI boundaries](solid-optional-ai-capabilities.md).
Keep AI optional and replaceable. The shared assistant may later propose
connections between semantic capabilities, provider-owned interfaces and named
SimplyFlow components. The broker provides scoped connections. The assistant
receives only the data and operations covered by an explicit grant. Users
inspect and approve consequential operations through the owning app's trusted
workflow.

### Shared assistant before app-specific AI

The 2026-11-20 [design revision](solid-workbench-ai-composition-design.md#generic-assistant-first--20-november-2026)
places the shared assistant before app-specific AI and later interface
composition. Use Social Bookmarks' **Suggest topics** as the first consumer.
The assistant receives the approved bookmark selection and returns proposed
tags keyed by bookmark ID. Bookmarks owns validation, review, undo and saving.
Both directions of app-to-assistant invocation reuse the capability broker.

- **Assistant origin and chat.** Serve reviewed assistant assets from a
  dedicated origin outside Workbench inspection and personal overrides. Open
  credential setup in a top-level tab on that origin. Keep provider keys in
  assistant-owned storage bound to the exact provider and use them only for
  provider requests. An app opens its conversation in a lazy, keyboard-resizable
  shared dock with an assistant-origin frame. Opening the panel sends no app
  context. Keep the assistant tab open as the authority for its settings,
  grants and model dispatch. Each assistant iframe coordinates with that tab
  through a verified, session-bound channel. Use the tab's first-party model
  selection and grant list across browser storage partitions. Reconnect when
  the tab closes.
  Enforce the assistant's script, connection and framing policy in the browser.
- **Scoped grants.** Show each task's prompt in the frame of the app that
  owns the requested operation. The assistant frame asks to send selected
  data to the model. The source app asks before serving a capability request
  from the assistant. Show the verified requester and scope each grant by
  capability, direction and data. The complete grant view identifies the owner
  of each grant. Source apps continue to enforce grants for their capabilities.
  Support once-only and remembered grants, including approval of the displayed
  set.
  List active and remembered apps in **Connected apps**, with per-capability
  revocation and app-wide disconnect and forget. Enforce grants before
  dispatch, including queued calls. Treat same-origin apps as sharing an
  origin grant unless the broker can verify isolated app identities.
- **Provider settings and verification.** Manage the exact model ID and
  supported reasoning effort in the trusted tab and hold them fixed for the
  duration of a turn. Verify keyboard dock and focus behavior, separate app
  conversations, same-site and cross-site reconnection, credential isolation,
  and revocation during queued work with a mock provider. Verify that the
  manual bookmark workflow works without a connected assistant.

### App capability coverage

Use the [app capability review](solid-workbench-app-capability-review.md) during
feature design. Map meaningful UI reads and actions to app-owned semantic
operations with input and result shapes, authority, and disclosure scope. Reuse
the same query or command from the manual UI and authorized callers, including
direct callers with AI disabled. Preserve filters, ordering, draft status,
validation and recovery. Scope wider queries and report incomplete results.
Keep preview and approval in the existing trusted workflow for operations that
require a human decision. Verify that advertised capabilities resolve to a
handler with the expected result before offering them to callers.

Start with a Reader passage and page jump, permitted Contacts lookup and picker,
and Notebook selection, edit, undo and save. Follow with a Time Tracker total
and a PDF bookmark shared by Reader and Social Bookmarks. Compare the manual UI
and direct calls on the same data. Exercise narrow grants, revocation, account
and revision changes, drafts and the exact fields disclosed to a mock provider.

### Later interface composition

Retain the proposal's composition stages for future selection after the shared
assistant foundation:

1. **Inventory contracts.** Describe two real capabilities and two components,
   their public dependencies and missing metadata. Track hidden editable-state
   dependencies as moldability defects; reuse existing definitions.
2. **Discover capabilities.** Extend existing registry paths with inspectable
   descriptions and input/output contracts. Demonstrate zero, one and multiple
   providers, explicit user preferences and inactive-provider handling.
3. **Evaluate declarative UI composition.** Investigate a bounded A2UI adapter
   over SimplyFlow with an approved component catalog and one capability-bound
   interaction. SimplyFlow stays the sole renderer; reject executable generated
   code and unknown actions. No external protocol/version is adopted here.
4. **Extend the optional assistant to composition.** Use it to propose a small
   composition through a replaceable AI provider. Preserve the same usable
   manual workflow and show what information is disclosed.
5. **Combine component and application interfaces.** Reuse provider-owned pickers
   alongside composed controls, with scoped origins, focus, cancellation and
   lifecycle cleanup. Providers retain their own data and interaction ownership.
6. **Save user-owned compositions.** Persist native RDF references and explicit
   configuration, separate from source data and conversation state. Support
   manual editing, AI removal, provider replacement, missing resources and
   offline/reload recovery without copying protected graphs into saved layouts.
7. **Investigate federation.** Compare independently hosted discovery and
   Weblets-style cooperation, including optional MCP/A2A/MCP Apps/glottis
   adapters. Refresh specifications, public APIs and licences before choosing
   anything; demonstrate independent implementations and standalone use.

The proposed first composition experiment selects a Solid resource through the
existing Files provider and opens it in an explicitly chosen application, with
the same path available without AI. Evaluate component/provider replacement,
least-data disclosure, malformed output, cancellation and failure, phone and
keyboard/assistive-technology task completion, and complete cold-load/download
costs. Saved work must remain usable after all AI providers are removed.

The proposal's supplied-snapshot baseline predates accepted CYC118/CYC139
provider preferences and recipient selection. Reuse those existing paths;
general discovery, composition and the IDE are still future work. Broker
Phase 4 evaluation governs before expansion. Adapter location, vocabulary,
validation shapes and composition persistence need design. The assistant-first
sequence is internal to the AI work. Cycle selection remains open.

## Social Bookmarks, browser imports and feeds

Use one owner-controlled [bookmark collection](solid-social-bookmarks-design.md)
for web links, feed sources and intentional PDF bookmarks. Keep the original
target, save date, author note and optional summary. Default to private. Let
owners share with selected readers or publish, and apply the same audience
rules to tag views, feeds, search and counts. Let readers follow people and
collections, browse feed updates, and explicitly save items to their own log.
Start with manual tagging and one feed adapter. Keep refresh status visible.

Share the logical PDF bookmark with Reader. Import existing account-local
bookmarks idempotently, preserving IDs, labels and positions. Show unknown save
dates as unknown. Use the [Reader URI and anchor policy](#render-the-selected-pdf-page-first)
for remote targets. Preserve existing fingerprints and check them when
available without putting a full-file hash on the reading path.

- **Browser imports.** Start with Firefox and Chrome HTML exports. Parse locally
  as inert data and preview the private destination, counts, missing dates and
  duplicates. Preserve exact targets, source metadata and original save dates.
  Keep folder provenance private and import dates separate. Retry imports
  without duplication, preserve deliberate repeats and show ambiguous matches.
- **Topic suggestions.** Use the shared assistant for approved selections.
  Exclude source folders, imported tags and existing categories from inference.
  Offer a private preview of proposed tags and categories, with batch review,
  exceptions and undo. Preserve accepted tags and remember dismissed suggestions.
- **Link checks and dated summaries.** Run only on explicit request. Show the
  retrieval provider and, for summaries, the model provider. Allow pause,
  resume and cancel. Distinguish missing links from restricted, inconclusive
  and temporary failures. Preserve the original target, note, save date and
  accepted summary. Offer dated summaries of readable current content for
  review. Keep import, retrieval, model disclosure and publication separate.

Verify repeat imports, chronology and privacy with browser exports. Test
audience-correct feeds, tag counts and search before and after revocation. Prove
topic review and undo, and verify link checks against redirects, missing pages,
login screens and transient failures.

## Second stage: virtual company

Added at the maintainer's request on 2026-11-07. After the current suite work,
center a second stage on a "virtual company": a set of Solid apps that makes it
easy for people to come together, form a temporary collaboration and get work
done. The shared purpose is supporting people working together; the concrete
workflows and app boundaries will be developed when planning this stage.

The initial capability list includes:

- **Project management.**
- **CRM (customer relationship management).**
- **Document management, versioning and knowledge base.** See the
  [documents, annotations and versioned knowledge-base proposal](solid-documents-knowledge-base-versioning.md)
  as a second-stage option, detailed below. The
  [viewer refinement](solid-document-viewer-design.md) adds PDF reading, private
  and shared annotation layers, and replaceable note-body editing.
- **Sharing through invitation providers.** Share a resource with a known
  email/phone contact through a user-selected service, including identity
  onboarding and completion while the owner browser is closed.
- **Verifiable provenance, signed changes and timestamp attestation.**
  Trace published changes, sources and approvals through independently
  inspectable evidence.
- **User-selected signing capability.** Request signatures from a replaceable
  provider that owns key access and approval, without giving requesting apps
  private keys.
- **Forms.**
- **Chat.**
- **Live collaboration through data updates.** Changes to shared data made by
  one participant propagate to other participants' open apps, and the relevant
  views update without requiring a manual reload.

This list is open and explicitly not exhaustive. Detailed workflows and feature
sets remain to be defined; these capabilities do not prescribe separate apps
or particular products. Record further capabilities as the maintainer develops
the idea. This establishes stage order without selecting an implementation
cycle, delivery date or technical architecture.

Carry forward the suite's Solid interoperability, native RDF preservation and
moldable design requirements, including readable code that people without a
professional programming background can understand and alter.

### Documents, annotations and a versioned knowledge base

Added at the maintainer's request on 2026-11-08 as one of the second-stage
options. The
[design proposal](solid-documents-knowledge-base-versioning.md) covers document
viewing/editing and annotations, resource and root history, durable local drafts,
and linked knowledge-base pages with related changes published atomically.
Ordinary document saves and explicitly committed knowledge-base working copies
have distinct publication workflows; automatic sync must not publish unapproved
working-copy drafts.

Keep Files responsible for resource management, Documents for reading/editing
and annotations, and the knowledge base for linked content and changes review,
connected through capabilities and shared versioning integration. The viewer
proposal below narrows the first Documents workflow to reading and annotation;
source-document editing stays separate. Investigate SVN as the first backend
while keeping clients independent of it. The proposed
Solid extension, contracts, editor choices and implementation sequence remain
design work to evaluate, not implemented capabilities or an adopted standard.

When selecting this option, follow the proposal's contract, storage, document,
annotation and knowledge-base slices and their recovery/acceptance scenarios.
Reconcile its advanced-editor budget and specialist-rendering requirements with
the standing guardrails and current advisory build-budget policy before
implementation. CYC129 makes size excesses warnings, not build/dev failures;
measure the complete core workflow even when engine assets load lazily.
This records an option without selecting a cycle, priority among second-stage
options or delivery date.

### Document viewer, annotation layers and replaceable note editors

Added from the [viewer proposal](solid-document-viewer-design.md) on 2026-11-12.
Keep reading and annotation together in Documents, with Files owning browsing
and a knowledge-base caller owning its working copy. Start with standalone PDF
reading, highlights, rectangular regions, comments and independent replies.
Validate the format-plugin boundary with an image plugin using the same note
UI/storage. PDF content editing, OCR, ink/redaction, embedded-annotation round
trips and collaborative keystrokes remain separate work.

Start each document with a private writing destination. Preserve typing locally;
explicit Save publishes to the selected verified layer, with distinct local,
remote, permission, conflict and unknown-outcome states. Shared replies identify
their audience. Copy to shared creates a new reviewed annotation without exposing
the private original, history or other replies. Opening or reconnecting must not
publish drafts. Account/layer/document isolation, quota failures, multiple tabs,
revocation and interrupted writes need recovery evidence. Basic notes work on
ordinary Solid independently of a future version service; embedded knowledge
working copies retain their own explicit publication boundary.

Use native Web Annotation RDF, preserving unknown terms and original selectors.
Bind anchors to the representation/revision actually read; changed-document
matches remain explicit candidates until confirmed. Keep unsupported or missing
anchors readable. Retain the Solid Bench sample as a dated, digested fixture:
read legacy untyped bodies safely, navigate supported PDF fragments, and preserve
unsupported selectors without rewriting source data merely by opening it.
New body-bearing notes require current sanitised HTML; native editor formats
are optional additions, not substitutes for portable display.

Assess pinned PDF.js and Cobalt public APIs, licences and reuse before coding.
Reconcile the proposed specialist PDF/rich-text mount boundaries with the
SimplyFlow-only rendering rule before adopting them. Metro owns anonymous and
authenticated reads; validate range/stream support, cancellation and coherent
revision identity, with a bounded full-download fallback. A cached first page
is not an offline document: define explicit offline availability for shell,
plugin assets and complete selected bytes, preserving pending notes separately.
Measure the complete read-and-note graph, worker/assets, useful first page and
comment, memory and slow-connection phone behavior under advisory budgets.

Reuse the existing private provider preferences for a proposed
`edit-note-body` operation, with Cobalt as default and a second compatible
provider proving replacement without caller changes. The editor returns an edit
into the viewer's draft; only the viewer publishes. Require current safe HTML,
explicit conversion for unsupported native formats, and durable provider draft
recovery across iframe/tab reload, cancellation and broker loss. Keep credentials,
PDF bytes and unrelated notes out of editor requests; respect the complete
64 KB broker message limit. Define standalone invocation and scoped large-content
access rather than assuming either is already supplied by the broker.

Follow the proposal's contract, reading, private-note, shared-discussion,
revision/embedding, image-extension and replacement slices. Resolve selector/RDF
profiles, bounded layer discovery, launch/focus fields and verified server access
policy before implementation. Verify private-from-first-write and author-edit
permissions with another identity and direct server checks. Acceptance combines
phone/keyboard/assistive-technology reading and non-drag selection, draft recovery,
unknown-RDF round trips, provider replacement and the private-note/copy/reply/
changed-PDF scenario. This is a second-stage option, not a scheduled cycle.

#### Reader name and format support

Maintainer follow-up, 2026-11-19. Rename the Documents app to **Reader**
and extend it to open ODT, DOCX, EPUB and other common document and
e-book formats. Use the format-plugin boundary so each format shares
the Reader's navigation and reading UI. Choose additional formats and
implementation order during cycle planning.

#### Document bookmarks and paged reading

Maintainer-requested roadmap additions, 2026-11-17, following accepted CYC260:

- **Per-document bookmarks:** save deliberate reading positions and return to
  them from a document's bookmark list, alongside automatic last-position recall.
- **Global bookmarks:** provide a list across documents so a reader can reopen
  the right document directly at a saved place. Link to document URIs rather
  than copying the documents; keep unavailable or changed sources understandable.
- **EPUB-style reading mode:** offer previous/next-page navigation as an
  alternative to continuous scrolling, with an optional two-page side-by-side
  spread. Preserve the reading position when switching modes. This describes a
  reading layout. [Reader format support](#reader-name-and-format-support)
  tracks opening EPUB files.
- **Document search sidebar:** replace the search dialog with a sidebar like
  thumbnails and outline. Show multiple text matches with enough context to
  distinguish them; clicking a result scrolls to its position and highlights or
  selects the matched term where supported. Keep the results available for
  moving between matches. This searches document content, separately from the
  existing annotation search. Follow the same phone overlay and toolbar-toggle
  behavior as the other reader sidebars, with keyboard-accessible results.

Keep bookmark data personal and durable through reload, with locally available
bookmarks usable offline and no assumption that uncached documents are available.
Use native RDF and conditional updates when synchronizing. Design compact phone
controls and keyboard-accessible bookmark/page navigation; adapt two-page spreads
to the available width. Coordinate the global list with the proposed Documents
collections interface. These are future features, not additional CYC260 scope or
authorization to start implementation.

#### Render the selected PDF page first

Start the PDF.js engine and the document request together. For remote PDFs,
use PDF.js range loading through Metro for both public and authenticated reads.
Validate partial responses and use a strong HTTP validator to ensure that the
chunks belong to the same representation during the open session. Use the
bounded full-download path when the server or browser access policy prevents
validated range reads. Cancel outstanding work when the reader opens another
document or closes the view.

Render the explicitly requested page or bookmark first. On an ordinary open,
restore the saved position for the document URI, or begin at page one. Measure
the selected page first and use its dimensions to estimate other page slots.
Defer the outline, thumbnails and remaining layout until the selected page is
visible. In continuous mode, render nearby pages as the reader scrolls and
release distant canvases. Render thumbnails when their panel opens. Fetch the
complete file when the reader chooses Download. If the connection drops, keep
loaded pages usable and indicate when a page needs a connection.

Use explicit document URIs, including version-specific filenames, for remote
positions and bookmarks. The full-file SHA-256 hash is optional for opening and
reading remote PDFs. Preserve existing annotation hashes and selectors in RDF.
Keep legacy notes readable when their anchors cannot be verified, and require
explicit confirmation before reattaching them. A local file can still use its
content hash to recover saved state, computed after the first page appears.

On a throttled phone viewport, open a bookmark deep in a large remote PDF and
measure when the target page becomes visible and keyboard-readable, how many
bytes and requests that takes, and when the engine and worker are ready. Verify
that the page is usable before the full PDF arrives and that scrolling or page
navigation loads further pages. Cover an authenticated Pod, a server that
ignores ranges, a source that changes during reading, and a connection loss
with both loaded and unloaded pages.

### Sharing through user-selected invitation providers

Add the [sharing proposal](solid-sharing-design.md) as a reusable capability for
sharing an owner's resource with a known email address or phone number when the
recipient's WebID is unknown. Provider setup is separate; each share needs one
owner confirmation, and a trusted server-side provider completes acceptance
while the owner's browser is closed. Recipients can use an existing identity
or register and return to the invitation, without requiring their own storage.
Apps invoke the sharing interface without owning invitation delivery, identity
onboarding or ACL editing. Reuse capability routing and private provider
preferences; define the service identity, discovery/API and management scope.
This is distinct from choosing a contact, signing, or copying an annotation
between layers, and does not expand broker Phase 3 automatically.

Start with a read-only single-resource invitation, email delivery and a defined
verification policy, allowing an optional second channel. Bind explicit acceptance,
contact verification and the authenticated WebID to the immutable approved share.
A recorded invitation is pending, not granted access. Keep delivery status separate;
freeze the accepting identity, make retries idempotent, and reconcile lost write
responses, cancellation races and uncertain outcomes without a second ordinary
owner approval. Link previews must not consume invitations. Keep contact details,
invitation secrets and outcome records private; use native RDF where persisted
under the suite's contracts.

Investigate WAC first, with separate ACP support only after its own compatibility
work. Setup must demonstrate actual management authority on each target; inherited
folder permissions do not prove control of every child. Explain the provider's
broader access-control authority and verify its service authentication after the
owner session ends. Preserve owner control and unrelated permissions through
conditional updates. Accepted recipient access is ordinary Pod authorization and
survives provider outage. Revocation removes only this share's contribution;
disconnection removes effective provider authority as well as preference state.
Invitation expiry is separate from access expiry; guaranteed timed access,
folder sharing, onward delegation and ownership transfer stay outside the first
slice. Local/offline preparation must not be reported as a remotely created
invitation; define draft recovery and explicit submission for the core phone and
keyboard workflow when the cycle is designed.

Refresh SAI invitations/SAI-JS and LWS alignment before freezing the contract;
draft endpoints and existing provider compatibility are not assumed. Close the
private share inventory, default verification policy and replacement/disconnection
semantics. Acceptance must show owner-browser-closed completion, authenticated
onboarding return, expired/cancelled/claimed invitation rejection, interrupted
policy-write recovery without lost unrelated grants, accepted access during
provider outage, and effective cancellation/revocation/disconnection. Apply the
standing accessibility, local recovery and download guardrails. This records a
second-stage option without selecting a provider service or implementation cycle.

### Verifiable provenance and timestamp attestation

Add the [provenance, signatures and attestation proposal](solid-provenance-signatures-and-attestation.md)
to the second-stage document and knowledge-base direction. Keep three distinct
records: the actor's signed change statement, the Pod's signed receipt of the
accepted outcome, and a timestamp attestation binding the signed evidence.
Preserve source revisions, historical key bindings and explicit delegation or
human-approval evidence. A valid signature does not establish content truth or
personal review; a server receipt records the server's acknowledgement.

Start with explicit Turtle commits and payload digests, then add retrievable
receipts, Attest integration and portable historical verification. Direct
signed PUTs, bounded agent delegation and independent witnesses are later
slices. Reuse established provenance and proof standards through a tested
Turtle mapping; settle exact coverage, identity trust, key lifecycle and the
actual Attest contract before implementation.

Keep publication, receipt verification, content matching and timestamp status
separate and persistently visible. Lost responses require durable request
lookup and safe retries; a stale base requires reconciliation and a new
signature. Attestor failure leaves an accepted commit published with timestamp
evidence pending. Private drafts remain local, and evidence access must respect
document privacy. Retain evidence independently of deletable resource metadata.

Evaluate tampering, replay, permission failures, interrupted publication,
missing historical keys and provider outages. Verify an exported package with
an independent verifier or established independent test vectors; a same-code
round trip alone is insufficient. Later delegated work must distinguish agent
authorship, authority and a human's approval of an exact artifact, including
when used by the separately deferred optional AI capabilities.

### User-selected signing provider

Add the [sign-change capability proposal](solid-signing-capability.md) as the
signing boundary for these second-stage workflows. Reuse the general provider
registry and the profile's `pim:preferencesFile` discovery, with explicit
provider selection. The browse registry and preference mechanism exist through
accepted CYC118; signing still needs its own compatible contract, route policy
and isolated approval presentation. A registered browse provider is not a
signing provider. Keep provider selection, key enrolment, approval and Pod write
permission distinct.

The initial web signer uses a separate origin and a top-level approval window
or tab. It renders readable operations from the exact immutable manifest it
will sign, with verified caller context and honest content-review scope.
Existing embedded capability dialogs do not establish the signing security
boundary. Settle trusted-broker versus direct caller verification and supported
proof profiles; evaluate WebAuthn as a first provider option rather than a
mandatory backend. Requesting apps retain their own Solid transport and verify
returned proofs; the Pod independently verifies proof and authority.

Start with explicit approval per commit. Add interrupted-request recovery,
provider/key migration and historical verification before expanding to bounded
signing sessions or additional backends. Keep private keys, live grants and
invocation secrets outside portable workspace state. Preserve drafts through
cancellation, unavailable providers and offline use; signing availability may
still be required for publication. Plan standalone invocation without requiring
a running Workbench.

Evaluate two requesting app origins and a separate signer origin, using the
same selected provider without sharing keys or hardcoding its address. Include
forged caller context, provider navigation, changed manifests, unsupported
proofs, cancellation and key transitions, plus keyboard and phone review.

### Shared preparation and dependency order

Before these options enter implementation, follow the designs' dated
[research and reuse checklist](solid-provenance-signatures-and-attestation.md#161-standards-alignment-and-implementation-time-research-refresh).
Refresh specifications and implementations, record exact versions, licences
and adopt/adapt/defer decisions, and test interoperability before freezing the
proof profile. External coordination can follow a working slice; it is not a
prerequisite.

Versioned-root, working-copy, upload and retry contracts support atomic document
publication. Standalone viewing/annotation can precede that service; historical
and embedded working-copy workflows depend on its explicit revision/commit
contracts. The note editor and invitation service reuse provider selection but
have separate data, recovery and trust contracts; neither is a prerequisite for
basic browse or the retained recipient-picker phase. General provider selection
and the isolated approval contract support signing. The signed-change profile connects both to Pod verification,
receipts and timestamp evidence. Plan coherent slices across those boundaries
rather than treating these designs as unrelated implementations. Their
first integrated evidence should cover a knowledge-base page and staged binary
attachment, recoverable publication and independently verifiable export.

These dependencies guide future cycle planning without pulling the second
stage into the current suite scope or selecting a delivery date. Apply the
standing feature guardrails to each slice, including accessible approval and
verification states, offline draft recovery and measured download costs.

### Collaboration through live data and views

The maintainer explicitly defines collaboration here as live updates of shared
data and the views that display it. For example, when one participant changes
a project item, another participant viewing that shared data sees the change
in their open app. Collaborative text editing, such as simultaneous keystrokes
or shared cursors in an editor, is outside this requirement.

Plan the data-change delivery mechanism, access boundaries and handling of local
unsaved edits, concurrent changes and reconnection when selecting implementation
work. Keep native RDF authoritative and use SimplyFlow to update the views.
Future verification should use two participants with access to shared data,
change it in one app and observe the relevant view update in the other without
a manual reload, while preserving pending local edits.

This multi-user capability belongs to the second stage. Automatic synchronization
of one user's data, workspace portability and consistent account information
across their apps remain part of the current suite direction.

## Simple decentralized app store

Allow users to configure an app-catalog URL and to use **more than one catalog
source**. Sources are decentralized and independently hostable; no single Muze
service or mandatory central store should be needed. Keep adding a source and
choosing an app simple.

Start with a placeholder catalog implemented as a static **folder of `.ttl`
files**: one `index.ttl` and one manifest per available application. The index
must supply each app's **name, icon and link to its manifest**. The manifest
provides the application's actual launch description; reuse the existing launch
contract and capability descriptions where supported. Final vocabulary/shape
choices belong to the implementation cycle. No catalog or manifest files are
created by this roadmap update.

Seed it with the available suite applications and add a selection of existing
stable Solid apps, even when they do not participate in this ecosystem. Verify
the candidates' current availability and documented launching behavior when
curating the first catalog; no third-party shortlist or stability claim is
selected here. Ordinary external apps must be usable as launch links without
pretending that they implement broker, capability or state-restoration APIs.

A catalog folder can be published through Git/static hosting, but Git is not a
mandatory runtime dependency or the selected hosting service. Keep independent
catalog URLs and support for multiple sources. Define updates and duplicate
entries in a future cycle. Catalog discovery and a user's preferred capability-
provider registry have separate responsibilities; a listing does not grant Pod
access or make an external app a compatible capability provider.

Future verification: load the index and per-app manifests, display each name and
icon, and add launch links from both suite and third-party entries. Add two
independent catalog URLs and retain the other source when one is unavailable or
removed. Ordinary external apps launch without requiring ecosystem cooperation.

### Evaluate Solid App Gallery as a foundation

Maintainer follow-up, 2026-11-13: investigate
[Solid App Gallery](https://solid-app-gallery.mpeters.dev/) as a possible base
for the app store, including reuse as a catalog/data source rather than only
reuse of its interface. Inspect its maintained source, license, data model and
hosting requirements before choosing an approach.

Compare its existing support with the Workbench catalog workflows: independent,
multiple sources; portable/static native RDF indexes and linked app manifests;
names/icons, categories and More info text/screenshots; ordinary external launch
links and optional capability declarations; simple manual-link addition; CORS,
updates, duplicate handling and cached-source failure/reload. Assess phone and
keyboard/assistive-technology use, download cost and whether useful operation
would require a central service.

Report what already fits, what additional metadata/APIs or behavior it would
need, and whether direct reuse, an upstream extension or a small format bridge
would be appropriate. Keep gallery discovery separate from provider selection
and Pod permissions. This is a research item, not selection of a foundation or
authorization to replace the current implementation. The site could not be read
by the research tool during intake; no suitability or missing-feature claim is
made yet.

## Source inspection and planning boundary

The maintainer supplied the roadmap requirements directly. During the original
roadmap update, GitHub pages could not be retrieved and these local sources were
inspected read-only:

- `poef/zett` at `014a8887568482d185fadd48442372d0e7e2afaa`: committed
  `package.json`, `src/app.mjs` and `www/index.html`. At that inspection the
  checkout contained unrelated user changes; those were not used as the historical baseline or
  modified. The separate `muze-labs/zett` version remains uninspected.
- `muze-labs/cobalt-note` at `32c86bbfcc015390ad5479abde75e9e9695c57b6`:
  README, notebook package metadata, exports and note-type API documentation.

The original documentation update was on `docs/solid-apps-roadmap`. The latest
refinement is on `docs/launcher-workspace-roadmap`, outside a new implementation
cycle and after the maintainer's PR #3 merge. No dependencies, runtime behavior
or build configuration change. Before selecting the next cycle, reconcile this direction, the broker
phases and retained workspace work with the maintainer's priorities.

## Managed-workspace revision, 2026-11-01

The maintainer explicitly advanced one part of workspace persistence in the
active broker cycle: Launcher owns opened apps and checkpoints one default
workspace locally and to the Pod at explicit save/close. Browser-X uses a
best-effort prepared write. Subsequent roadmap additions above refine named-workspace selection, preferences, logout,
home-screen and catalog behavior. Named workspaces, continuous automatic app-data
sync, PWA rollout and collaboration still require future implementation cycles.
The [managed-workspace design](solid-managed-workspace.md) records the boundary.

## Workspace foundation accepted, 2026-11-08

CYC100 is Accepted (ACC105). The foundation includes named workspace launcher
homes, manifest/Feather icons, Preferences management, protected switching and
deletion, private storage/app settings and locally retained backgrounds. Shared
menu items stay first and workspace entries have distinguishing icons. The
final light theme uses dark home text without shadow; dark theme retains its
shadow. Contacts multi-book/search/selection, widgets and app store remain future
work. Earlier proposed/unimplemented wording records design history; the cycle's
source, design, implementation and evidence define the delivered boundary.


## CSS refactor accepted, 2026-11-08

CYC112 is Accepted (ACC117). The suite now has layered, feature-owned styling,
component-root DS adapters and explicit part/variant interfaces. It preserves
named editable styles and core workflows, with evidenced wrapping picker and
narrow/short-viewport corrections. IMP115/EVD116 retain implementation, passing
checks, source/download costs and review limits. The maintainer authorizes
commit, normal merge and push; exact-candidate validation precedes integration.
Contacts/broker work and the original Workbench budget target remain separate
follow-ups. Earlier CSS proposal/Active wording is historical; no next cycle or
package publication is selected here.


## Preferred resource-picker applications accepted, 2026-11-09

CYC118 is Accepted (ACC123). Preferences' shared Default apps section now offers
capable current-Launcher app selection, custom app URLs and reset to built-in
Files. One native provider choice applies across workspaces under the selected
WebID; conflicts and local drafts retain their existing preservation contracts.
The current broker/presenter resolves the choice and opens its transient task
with iframe/tab fallback. IMP121/EVD122 retain exact implementation and evidence,
including readable/minified provider checks and unresolved final complete-run
session/managed timing limits. Readable Workbench is 219996 gzip bytes; its
explicit allowed maximum is 220033, while other graphs remain below 200000.
Original budget restoration remains open.

This continues broker Phase 2. Contacts/Phase 3, cross-app recovery-status
propagation and the shared header status-control/dialog requested above remain
future work. No authentication fix, next cycle, deployment or publication is
selected by acceptance.


## App icon cycle ready for review, 2026-11-12

CYC-20261112-QG24H-163 implements supplied Workbench, Files, Contacts and Profile
favicons and Launcher artwork. IMP166/EVD167 record custom-icon/RDF preservation,
source checks, all eight Chrome suites, phone/theme review and measured download
costs. The cycle remains Active awaiting human acceptance; no commit/integration
is implied. Remaining future-app artwork stays in the supplied archive.


## Shared embedded views first proof ready for review, 2026-11-12

CYC-20261112-QG24H-168 implements the first Files list/details proof on its own
branch, independently of the Active icon cycle CYC163. Files automatically opens
the configured viewer; the separate Resource Viewer supports `text/*` and
raster images through its own Metro session. Existing native provider preferences
now include resource views. Shared tickets support finite readiness, persistent
updates and guarded teardown while preserving modal picker behavior.

IMP171/EVD172 record 216 source tests/both builds, all nine Chrome suites,
independent cross-origin draft guards, own-user data access, loaded-offline
preservation, phone/desktop and theme review, and a cold usable viewer at about
560 KB / 7 requests / 11.3 seconds on the uncompressed throttled fixture. Existing
advisory JS warnings remain non-blocking. The cycle remains Active awaiting human
acceptance; no integration, commit or publication is implied.

This completes an implementation proof for review, not the full proposal.
Presenter regions/text authoring, richer editors, bounded/passive presentation,
full layout negotiation, recursive independent-host verification, durable editor
crash recovery and widgets remain subsequent work. No third cycle is started.


Embedded-view follow-up from maintainer review: generic text viewing covers all
`text/*` MIME types as escaped source. When adding specific viewers, default
selection must prefer a matching exact MIME type (such as `text/html`) over the
`text/*` fallback while respecting deliberate user choice. Consider tabs for
switching between available views; no tab UI or multi-provider ranking is
implemented by the first proof. The reviewed Files UI opens automatically and
keeps a linked filename, bounded ellipsis/tooltips and shared loading feedback;
embedded content omits duplicate account controls and persistent viewer chrome.


## CYC168 accepted for integration, 2026-11-12

The maintainer confirms “This works, good enough for now. Accepted, commit,
merge and push plesae”. ACC173 accepts implementation 804f514d376218f040fc169422acf9bb74656179
and verification 6efb0ca57ba2f6a0e877f28debf6529f7094c15a. CYC168 is Accepted,
superseding its earlier Active/review notes. The reviewed automatic Files view,
text/* fallback and minimal embedded UI are authorized for normal merge into
latest main and push after exact integration validation. Existing evidence
limits and future MIME-ranking/tab work remain explicit. The separate Active
icon cycle, changed icon archive and priorities design document are preserved.
No next cycle, release or deployment is authorized by this acceptance.


## CYC163 accepted for integration, 2026-11-12

The maintainer confirms that the icon cycle was also accepted and requests
commit, merge and push. ACC174 records acceptance of implementation
047c67e49151063d0c408e9e8e51215d9362d3de and verification
155840f2e2698a174ed00b6a0d4fcdd29e2a18ac. CYC163 is Accepted, superseding earlier
pending-review notes. Current main (including CYC168 views) has been reconciled;
216 source tests, both builds and the complete nine-suite Chrome command pass.
Normal merge and push of main and the icon branch are authorized after exact
integration validation. The supplied archive is retained as artwork source;
the unrelated application-priorities document remains unchanged and uncommitted.
No next cycle, release or deployment is selected.

## Presenter proof in evaluation, 2026-11-12

CYC-20261112-QG24H-175 continues embedded app views phase 2 after accepted CYC168
and CYC163. The maintainer selects the proposed Presenter cycle and explicitly
chooses native RDF text stored with the deck. Presenter now supplies title/text
and title/image layouts, provider-owned text create/edit/view, Files image
selection, multiple bounded/passive regions, native local/conditional Pod saves,
and keyboard/phone local presentation. Workbench's Suite apps opens Presenter.
DES177/IMP178/EVD179 retain scope, implementation and verification. This is
Active work for human review, not an accepted completion or publication.

The next resilience/usability stage should retain the measured cold first-task
cost (about 1.84 MB / 37 s in the no-store uncompressed 50 KiB/s fixture), provider
installation/offline availability, multi-tab deck edit coordination, account and
workspace transitions, manual AT and production-provider checks. The MVP retains
one local deck per account; a local deck library, richer text and layout
negotiation remain future work. Explicit provider-draft recovery, guarded region
transitions and a cross-origin provider are bounded evidence, not full recursive
independent-host compatibility. No subsequent cycle is selected by this record.


Presenter review correction: the maintainer rejects the initial form-based UI.
CYC175 remains Active while its design is refined around one background-image /
centered transparent-text template, thumbnails, direct editing and full-screen
presentation. Use Margin Notes' Cobalt-to-native-RDF approach as precedent.

Retain a shared Solid Workbench toolbar design task alongside this refinement:
consider compact app-level actions and contextual controls, taking inspiration
from SimplyFlow simply.edit's floating toolbar. Resolve selection/caret opening,
keyboard focus and dismissal, phone/virtual-keyboard placement, overflow and
provider/host ownership before standardizing or rolling it out across apps.
The later toolbar-study confirmation supersedes the earlier styling deferral:
include Bold, Italic and Link in Presenter first, with reusable components;
apply the pattern to Files in a later cycle. This does not accept the implementation
or authorize a suite-wide rollout.

### Toolbar study applied first to Presenter

Source: [interactive toolbar study](solid-workbench-toolbar-design.zip), supplied
by the maintainer. Read its HTML, editable source and README alongside the
SimplyFlow floating-toolbar precedent. Retain Feather icons and existing theme
preferences. Reuse compact icon/label controls, neutral pressed states, floating
selection tools and optional docking. The prototype's Files actions and fixed
dark theme are examples, not new Files requirements.

CYC175 now implements the single background/centered-text template, thumbnail
list–details, inline Cobalt formatting and fullscreen navigation. DES177/IMP178/
EVD179 hold the revised design and evidence; the earlier form-based proof was
rejected. Shared controls and viewport placement live in solid-design; the shell
provides an optional app-owned action row. Files adoption remains future work.

Keep follow-ups explicit: richer text styling and undo/redo (absent in Cobalt
0.1.0), physical-phone keyboard/IME and screen-reader review, wider toolbar
composition, provider installation/offline resources, production cold-load cost,
and multi-tab deck coordination. Use the revised cold measurements in EVD179;
the earlier 37-second form workflow is historical evidence, not the current path.

Cobalt composition prerequisite: the revised Presenter probe found that published
Cobalt 0.1.0 displays committed IME text without updating its fragment. This is a
verified preservation gap (EVD179), not just a physical-phone testing item. The
maintainer authorizes the fix, then explicitly permits a local build while they
handle publication later. Workbench now consumes the tested local 0.1.1 tarball
with composition-aware save/closure guards. Native Chrome composition and RDF
reload tests accompany it; physical-device and manual AT review remain distinct.
Replace the temporary local dependency with the published version after release.
No publication or cycle acceptance is inferred.

## Demo experience implementation cycle, 2026-11-13

The maintainer confirms CYC181 for Presenter-style Files/Contacts controls,
a bounded Preferences review and a first static catalog inside Workbench.
The catalog uses independently hostable native Turtle indexes/manifests,
multiple sources, cached listings and the existing shortcut workflow. Suite
apps and ordinary external app links are included without claiming ecosystem
compatibility for external apps. DES183/IMP184/EVD185 retain design and evidence.
This prioritizes the demo over the previously proposed broad resilience cycle;
that stage remains retained. CYC181 is Accepted on 2026-11-13 under ACC186;
the documented managed Presenter native-click test limitation remains. Normal
integration is authorized after validation; no publication is requested.

## Lean runtime and optional authoring sources, 2026-11-13

After CYC181, the maintainer selects CYC187 to reduce ordinary JavaScript
downloads by removing duplicate readable inspection sources from runtime
bundles. Operational SimplyFlow feature datasets remain available. Authored
behavior and API-module text move to optional, version-matched static artifacts
for later explicit IDE loading; no IDE UI or automatic source loader is selected.
This supersedes always-embedded source retention. Measure complete normal app
graphs/callbacks and optional authoring costs separately, and verify normal
phone/keyboard/recovery workflows with those assets unavailable. The broader
embedded-view resilience phase and unclassified Presenter test issue remain
recorded; they are not silently reclassified as observed product defects.

CYC187 is Accepted on 2026-11-13 under ACC192 after review of size and behavior
evidence. The maintainer authorizes normal commit/merge/push after validation;
the known Presenter browser click-test limitation remains explicitly disclosed.

## Shared UI design cycle selected, 2026-11-16

After accepted CYC242 delivery, the maintainer confirms CYC248: integrate the
supplied `solid-workbench-theme.zip` and `solid-workbench-maya-icons.zip`, including
Presenter artwork, unify form and list-state appearance, review Preferences,
keep inputs outside the main viewport toolbar, and use dark-mode floating-toolbar
glow. Presenter retains its thumbnail layout. Launcher shortcuts lose their
background/border and persistent settings link, tighten icon-label spacing,
and gain right-click/long-press settings/delete menus plus responsive drag
reordering with keyboard/non-drag alternatives. The maintainer explicitly selects
responsive order rather than persistent cells with gaps.

CYC248/SRC249/DES250/IMP251/EVD252 record scope and evidence. This selects the
shared-form language, reusable design-component and concrete per-app UI work
above; it does not reopen accepted CSS-refactor cycles, add broker/editor
features, select a general toolbar abstraction or authorize delivery.

## Grouped Launcher screens: agreed starting design, 2026-11-16

The maintainer refines the earlier column exploration into a starting design
for future implementation: fixed-width groups ("screens"), approximately phone
width, with four icons per row. Phone layouts generally show one group; desktop
layouts show several groups side by side. Keep group width and column count
consistent across devices so the same app order produces familiar positions.
Exact width and accessible behavior at narrow viewports/enlarged text still
need verification; no pixel width is selected yet.

Each group contains an ordered list of icons. Dropping within a group reorders
that list; dropping into another group changes membership and inserts at the
drop position. There are no explicit grid slots, intentional gaps, fixed row
counts or fixed group capacities. Preserve the current reorder interaction
where it fits and provide keyboard/non-drag alternatives for moving between
groups. Group naming and creation controls remain to be designed.

Use horizontal swipe/scroll navigation and explicit left/right chevrons that
advance by almost a viewport width. Scroll focused icons into view as needed.
Retain one shared vertical scroll for the Launcher, rather than independent
vertical scrolling within each group.

The maintainer explicitly defers special scroll-position handling. Moving
horizontally after scrolling down may reveal an apparently empty shorter group;
start without automatic scroll-to-top resets or other special handling. Users
can redistribute icons into less-filled groups. Revisit this only if actual
use demonstrates a problem, rather than treating it as an implementation blocker.

Evaluate phone and desktop interaction, swipe versus drag/long press, keyboard
focus and non-drag movement, screen-reader feedback, text scaling, and preserving
group membership/order offline and across reload or reconnection. Keep native
RDF authoritative. Grouping should extend the Launcher's existing purpose and
avoid new runtime dependencies unless a concrete need justifies them.

This supersedes the earlier open layout proposal with an agreed direction for
a future cycle. It does not start implementation or alter accepted CYC248.

## Refine Launcher layout and Add apps cards, 2026-11-16

Maintainer-requested future design work: redesign the cards in Add apps and
refine the layout of the Launcher as a whole, including its catalog dialog.
Review card hierarchy, icon/name/description placement, actions, spacing and
how browsing and searching fit into the overall layout. Build on the shared
component styles and the simplified catalog heading and inline search field.

Evaluate the complete phone workflow before extending to desktop, including
keyboard navigation, visible focus, text scaling and accessible action labels.
Preserve existing add/launch behavior, cached catalog availability and recovery
feedback. Coordinate with the grouped-column exploration above without assuming
that a new grouping model is required for this visual refinement.

This is future roadmap scope, not additional implementation selected for CYC248.

## Grouped Launcher cycle selected, 2026-11-16

The maintainer confirms CYC254 after accepted CYC248: ordered groups with four
icons per row, near-phone fixed width, horizontal navigation and native RDF
preservation. Review refinements remove names and screen management controls;
use numbered accessible regions, a trailing empty drop screen, automatic trimming
of trailing empty groups, shared viewport scrolling, fixed conditional chevrons
and a bottom-left floating Add apps button. Preserve empty intermediate screens.
The published oldm-turtle0.4.5 fix is adopted and checked against the Files root
read. SRC255/DES256/IMP257/EVD258 record scope and evidence; cycle Active, human
acceptance pending. Add apps card redesign remains future work.

## Documents collections — discussion proposal

The maintainer asks whether standalone Documents should gain a collections
interface like Notebook and Presenter. The proposed next-cycle direction is
a library of PDF URI references with linked annotation resources, preserving
the existing embedded viewer capability and avoiding automatic PDF copies.
Discovery, organization, unavailable-source handling and locally available
reading belong in that cycle's scope discussion. No implementation or cycle
acceptance is implied by this proposal.
