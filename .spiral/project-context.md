# Solid Workbench project context

## Files deletion, Pod trash, WP8 confirm dialogs and toast progress accepted, 2 December 2026

Executed the roadmap item
[Next: Files deletion choices and undo](../design/solid-apps-roadmap.md#next-files-deletion-choices-and-undo),
revised mid-cycle by the maintainer to use a private `.trash/` folder on the
Pod instead of a device-local bin. [CYC388](cycles/CYC-20261202-QG24H-388.md)
ran on verified `spiral/CYC-20261202-QG24H-388-files-deletion-and-undo` from
`main` `bc39b1d`. [SRC389](sources/SRC-20261202-QG24H-389.md) records the
Pod trash direction, live-Pod trial feedback, reusable dialog and toast
placement choices, and final acceptance.
[IMP390](implementations/IMP-20261202-QG24H-390.md) (`14ed6d1`) adds Pod
`.trash/<id>/<name>` moves with native Turtle restore records
(`.trash/<id>.ttl`), owner-only WAC rules and privacy checks, 30-day
retention, offline pending deletes, N3 Patch `lm:deleted` writes without
`If-Match` for ETag-less `.meta` descriptions, reusable `solidConfirm`
WP8-style dialogs and `solidToast` progress bars (top-right on pages and
inside frame dialogs), fixed-size scrollable Trash dialog with full restore
paths and **Open file** / **Open folder** post-restore navigation, and fresh
post-mutation folder reloads. [EVD391](evidence/EVD-20261202-QG24H-391.md)
(`432d125`) records `npm run check` (472/472 unit tests + 11-app build;
`files.min` 167,539 B gzip JS), passing affected Chrome suites
(`views-browser`, `ui-design-browser`, `design-extension-browser`,
`presenter-collections-browser`, `notebook-browser`), screenshot review, and
the maintainer's live-Pod verification. The maintainer accepted CYC388 on
2 December 2026 ([ACC392](acceptance/ACC-20261202-QG24H-392.md)), triggering
standing delivery authorization (commit, prospective integration validation,
normal merge into `main`, push, and merged branch cleanup). Follow-ups
retained on the roadmap: Files sorting and upload progress, launcher-groups
toast focus, fast and full test runs, hiding the account name on narrow
screens, and avoidable 401s on ordinary reads.

## Documents on solid-design accepted, 1 December 2026

The maintainer chose Documents as the prerequisite for the Files and Viewer
follow-up, then widened the scope to as much of solid-design's Documents
direction (`4d9d4d7`) as can be built now.
[CYC378](cycles/CYC-20261201-QG24H-378.md) ran on verified
`spiral/CYC-20261201-QG24H-378-documents-design` from `main` `ab79f85`.
[SRC379](sources/SRC-20261201-QG24H-379.md) records the revised scope and the
maintainer's review. [IMP380](implementations/IMP-20261201-QG24H-380.md)
gives Documents a bottom app bar with the page status between previous/next
chevrons, contents and notes side panels, notes in layers with an in-panel
composer, a find bar, a selection toolbar, view and more menus, loading/layer/
cannot-show states and the light viewer Files embeds; the single-page and
spread fit no longer overflows. After review, the document's context line and
title sit in a sticky `solid-app-header` above the first page (as in People,
at least the account corner's height), the filename uses a section-title size,
the contents tabs stay in place, page keys work from anywhere in the reader and
a sideways swipe turns pages; Documents links its catalog icon as a temporary
favicon. [EVD381](evidence/EVD-20261201-QG24H-381.md) records `npm run check`
(443/443), the Documents, views, UI design and preference-section suites in
Chrome, Firefox 157 on phone and desktop, and the suites that also fail on
`main`. The maintainer accepted CYC378 on 1 December 2026
([ACC382](acceptance/ACC-20261201-QG24H-382.md)), limiting the acceptance run
to the touched apps. Follow-ups: notes design (maintainer, in solid-design),
[fast and full test runs](../design/solid-apps-roadmap.md#fast-and-full-test-runs),
[hiding the account name on narrow screens](../design/solid-apps-roadmap.md#next-cycle-hide-the-account-name-on-narrow-screens),
Documents' own favicon set, Files sharing, and text-viewer Wrap/Copy controls.

## Keep app route state in URL fragments accepted, 1 December 2026

Executed the top-priority roadmap item
[Keep app route state in URL fragments](../design/solid-apps-roadmap.md#high-priority--keep-app-route-state-in-url-fragments)
so client-side navigation and launch context stay out of HTTP request URLs and
server access logs across the suite. [CYC371](cycles/CYC-20261201-QG24H-371.md)
ran on verified `spiral/CYC-20261201-QG24H-371-url-fragment-routes` from `main`
`f1130ad`. [SRC372](sources/SRC-20261201-QG24H-372.md) records the suite audit,
guardrails, and protocol query-parameter boundaries.
[IMP373](implementations/IMP-20261201-QG24H-373.md) adds `readFragmentRoute`
and `writeFragmentRoute` in `packages/solid-app-data/src/launch.mjs`, updates
`shell()` and `account.mjs` in `packages/solid-app-ui/` to migrate legacy
`?webid=`/`?resource=` deep links and launch Preferences with `#app=`, migrates
Files (`folder`, `file`), Preferences (`app`), Profile (`contact`), and
Launcher's Profile contact context lookup to URL fragments with automatic
legacy query rewrite via `history.replaceState`, and preserves Pod resource URL
queries/fragments, protocol query parameters, and explicit external-app
`apps:launchParameterLocation "query"` opt-in.
[EVD374](evidence/EVD-20261201-QG24H-374.md) records passing `npm run check`
(440/440 unit tests + 11-app build; ~+400–550 B gzip delta, 0 new runtime
dependencies), Chrome suites including server-side HTTP request-log audit and
managed Files reload, Firefox 157.0.1 headless phone verification, and an
unrelated toast-focus timeout observed in `test/launcher-groups-browser.mjs`.
The maintainer accepted CYC371 on 1 December 2026
([ACC377](acceptance/ACC-20261201-QG24H-377.md)). Follow-ups retained: Files
sharing workflow, text-viewer Wrap/Copy controls, optional HNPWA Pod
bookmarking, and investigating the unrelated Launcher home toast focus
timeout.

## Hacker News PWA (hnpwa) sidequest accepted, 1 December 2026

The maintainer ran a deliberate sidequest cycle to convert `SimplyEdit/hnpwa`
(`hnpwa.dev.muze.nl`) into a Solid Workbench app in `apps/hnpwa/`, combining
`solid-design` Bookmarks styling (`4d9d4d7`) with Files' list-pane header and
full-height detail layout. [CYC365](cycles/CYC-20261201-QG24H-365.md) ran on
verified `spiral/CYC-20261201-QG24H-365-hnpwa-app` from `main` `8ee9f0f`.
[SRC366](sources/SRC-20261201-QG24H-366.md) records the confirmed boundaries and
live-review refinements. [IMP367](implementations/IMP-20261201-QG24H-367.md)
syncs `bookmarks-example.css` (`4d9d4d7`), adds `apps/hnpwa/` and
`catalog/hnpwa.ttl` (under `"Reading"`), fetches feeds and item discussions via
`createSolidMetroClient` with local-first offline caching, URL fragment routing,
allowlist HTML sanitization, SimplyFlow `model` + `jaqt` in-page filtering,
single-column switching below `56rem` (896 px), sticky list and detail headers,
bottom detail command bar, ruler-free collapsible comment threads (`42rem` text
measure), `8px` `.solid-progress` hidden after `binding.whenIdle()`, and fixes
left-alignment for `.swb-account-link.solid-menu-item` across migrated apps.
[EVD368](evidence/EVD-20261201-QG24H-368.md) records passing `npm run check`
(438/438 unit tests + 11-app build; `hnpwa.min` 153,403 B gzip JS; cold phone
load 202,809 B / 9 requests / 4,443 ms), Chrome (`hnpwa`, `catalog`,
`ui-design`) and Firefox 157.0.1 verification, plus remaining limits. The
maintainer accepted CYC365 on 1 December 2026
([ACC370](acceptance/ACC-20261201-QG24H-370.md)). Optional Solid Pod bookmarking
remains deferred; the queued high-priority URL fragment migration, Files
sharing, and text-viewer Wrap/Copy controls remain next.

## Files detail space and Solid Design 4d9d4d7 accepted, 30 November 2026

The maintainer deliberately prioritized updating Files and Viewer with
`muze-labs/solid-design` `4d9d4d7` (`3801b2c`, *"Files: more room for a file's
contents"*) ahead of the URL fragment migration so it could be evaluated in a
real setting. [CYC360](cycles/CYC-20261130-QG24H-360.md) ran on verified
`spiral/CYC-20261130-QG24H-360-files-detail-space` from `main` `f109fa6`.
[SRC361](sources/SRC-20261130-QG24H-361.md) records the confirmed scope and
live-review refinements. [IMP362](implementations/IMP-20261130-QG24H-362.md)
syncs `app.css`, `list-detail.css`, `files-example.css` and `viewer-example.css`
to `4d9d4d7`, extracts `account-corner.html` with `--solid-corner-inline-size`
measurement, moves Files' folder header into `.solid-master` using People's
sticky header offset, adopts `.solid-detail-head` with a reserved sharing
context band, plain-text ellipsis title, focus-only wide Back and `⋮` More
action folding, and applies full-bleed preview sizing to Files and standalone
Viewer. [EVD363](evidence/EVD-20261130-QG24H-363.md) records passing
`npm run check` (433/433 tests + build; Files 157,108 B, Viewer 160,991 B),
final Chrome (`views`, `demo-styling`, `ui-design`) and Firefox 157.0.1 phone
and desktop verification, plus remaining limits. The maintainer accepted CYC360
on 30 November 2026 ([ACC364](acceptance/ACC-20261130-QG24H-364.md)). High-priority
[URL fragment routing](../design/solid-apps-roadmap.md#high-priority--keep-app-route-state-in-url-fragments),
Files sharing, and text-viewer Wrap/Copy controls remain follow-ups.

## Files, picker and Resource Viewer rollout, 30 November 2026

The maintainer confirms the Files design cycle after clarifying that a
future device upload queue can retry ordinary conditional PUT and byte-level
resume requires server support. [CYC355](cycles/CYC-20261130-QG24H-355.md)
ran on verified `spiral/CYC-20261130-QG24H-355-files-viewer-design`.
[SRC356](sources/SRC-20261130-QG24H-356.md) records the scope.
[IMP357](implementations/IMP-20261130-QG24H-357.md) uses the shared Solid
Design stylesheet, phone list commands, folder search, native file links,
pane-local preview controls and picker rows. Existing conditional upload,
tombstone and capability operations serve the new UI.
[EVD358](evidence/EVD-20261130-QG24H-358.md) records verification and limits.

The maintainer requested follow-up on the nineteen-point review. Files now
uses the folder title, native breadcrumbs, grouped rows, pane-local actions,
one-button picker rows and truthful write availability. Viewer uses the
file title, standalone actions and the reference recovery states. Firefox
phone history and dialog focus pass. EVD358 records baseline replays and
the scope of direct Chrome coverage.

The maintainer accepted CYC355 on 30 November 2026.
[ACC359](acceptance/ACC-20261130-QG24H-359.md) binds the implementation
and verification evidence. Files sharing remains a follow-up, and the
[suite-wide URL fragment migration](../design/solid-apps-roadmap.md#high-priority--keep-app-route-state-in-url-fragments)
has high priority.

## Shared dialogs and local account index, 29 November 2026

[CYC350](cycles/CYC-20261129-QG24H-350.md) continues the solid-design rollout
in the local follow-up to PR #7. It aligns Account, Profile and
Preferences, routes Preferences to the caller's section, and indexes local
data by WebID with signed-out data promotion. The cycle record contains the
browser results and remaining verification limits. PR #7 was merged before
the follow-up. The maintainer accepted the cycle on 29 November 2026.
[ACC354](acceptance/ACC-20261129-QG24H-354.md) binds the implementation and evidence.

## Solid-design refresh, Profile and Preferences accepted, 29 November 2026

The maintainer selected Option A ([SRC346](sources/SRC-20261129-QG24H-346.md))
to continue [solid-design-rollout.md](../design/solid-design-rollout.md) across
the remaining apps while leaving `apps/account/` untouched for separate
maintainer work. [CYC345](cycles/CYC-20261129-QG24H-345.md) ran on verified
`spiral/CYC-20261129-QG24H-345-design-profile-preferences` from `main`
`9a4a236`.

[IMP347](implementations/IMP-20261129-QG24H-347.md) refreshes
`packages/solid-design/upstream/` to `solid-design` `53ec15b` (retaining
`people-example.css` at `3f99575`), emits one shared `www/assets/solid-design.css`
with hoisted `@property` rules plus per-app example sheets, adds suite-wide
native RDF `apps:accent` highlight colour persistence and application, and
migrates Profile and Preferences to `solid-design`.
[EVD348](evidence/EVD-20261129-QG24H-348.md) records passing `npm run check`
(418/418 unit tests + build) and 8 passing focused Chrome browser suites,
bundle sizes (`profile` 151,140 B, `preferences` 149,520 B, `launcher`
170,637 B, `people` 211,526 B minified gzip), and remaining verification limits.

The maintainer accepted CYC345 on 29 November 2026
([ACC349](acceptance/ACC-20261129-QG24H-349.md)) and asked to inspect the
newly updated `solid-design` repository next so Preferences, Account, and
Profile dialogs can be brought into conformance.

## People conformance evaluation, 29 November 2026

The maintainer selects [CYC340](cycles/CYC-20261129-QG24H-340.md) after the
[independent assessment and design discussion](people-design-conformance.md).
[SRC341](sources/SRC-20261129-QG24H-341.md) retains the decisions and final
file-picker scope clarification. Status: Accepted on 29 November 2026, on verified
`spiral/CYC-20261129-QG24H-340-people-conformance` from main `f4fb03d`.

Complete the clean People route/code rename, reference layout and interactions,
multi-book local-first editing, organisation entities and bidirectional links,
supported field rows and contacts-picker review. Integrate the existing file
picker for opening address books; do not redesign the picker itself. The
contacts picker is in scope. Defer embeds, custom-predicate/vocabulary editing
and multi-book deletion/undo. These decisions supersede earlier plans to retain
Contacts aliases and expose vocabulary management in the People workflow.

Implementation and verification are recorded in
[IMP342](implementations/IMP-20261129-QG24H-342.md) and
[EVD343](evidence/EVD-20261129-QG24H-343.md). The renamed route is `/people/`.
Source/build and People/native/browser checks pass; EVD343 distinguishes broad
run failures, focused continuations and remaining verification limits. The
complete minified People graph is 208231 bytes gzip, an advisory size excess.
Unrelated roadmap and company-vision edits remain unchanged. The maintainer
says “accepted”; ACC344 records acceptance and standing authorization to commit,
merge normally, push main and remove the merged cycle branch. Publication and
separate deployment are not authorized.

## Production-only size target, 29 November 2026

The maintainer instructs that readable builds are excluded from size
constraints. The advisory 200000-byte complete-app JavaScript target applies
only to minified graphs. Readable measurements remain informational. This
supersedes earlier readable-build targets and the temporary Launcher allowance.
[CYC335](cycles/CYC-20261129-QG24H-335.md) records the build-policy correction.
The maintainer accepted it; [ACC339](acceptance/ACC-20261129-QG24H-339.md)
binds the implementation and verification. Standing delivery authorization
covers normal merge, push and merged-branch cleanup after integration checks.

## Launcher design accepted, 28 November 2026

The maintainer [accepted](acceptance/ACC-20261128-QG24H-334.md)
[CYC330](cycles/CYC-20261128-QG24H-330.md). Launcher uses the exploration's
home layout with Workbench's full-colour app artwork.
The [rollout](../design/solid-design-rollout.md#launcher-home) records the
Launcher-only controls and later widget review.

## People design pilot accepted, 28 November 2026

[CYC325](cycles/CYC-20261128-QG24H-325.md) starts the
[design rollout](../design/solid-design-rollout.md) with the People list
and recipient selection. The accepted cycle includes record navigation,
visible address books, reviewed merged and partial cards, source-specific
edits and pending WebIDs. Group-access changes require a separate review.
The property editor offers known RDF terms and can extend that list by
following a published ontology's durable URL. Ad hoc ontologies can live
on a personal Pod. The contact uses the property's IRI, and People keeps
a native local reference and cached definitions for offline editing.

[ACC329](acceptance/ACC-20261128-QG24H-329.md) records the maintainer's
acceptance of People. The [remaining design work](../design/solid-design-rollout.md#remaining-people-design-work)
is deferred for future cycle selection.

## Core apps release cycle, 2026-11-25

The maintainer selected one cycle covering Contacts and contact selection,
Files and shared dialogs, Profile parity, and phone contact import, in that
order. The [cycle record](cycles/CYC-20261125-QG24H-320.md) contains the
four workflows and the decision to prioritize public Profile and contact
information. The [evaluation](evidence/EVD-20261125-QG24H-323.md) records
published SolidOS interoperability, browser evidence and remaining parity
gaps. The maintainer accepted the cycle on 28 November 2026.
[Acceptance](acceptance/ACC-20261128-QG24H-324.md) ·
[Outstanding work](../design/solid-apps-roadmap.md#cyc320-follow-up-after-acceptance-28-november-2026)

On 28 November the maintainer selected closeout before the
[UI overhaul](../design/solid-design-rollout.md). Defer picker and
collection presentation changes to that rollout. People is the new
user-facing name. A managed app changes only its own workspace. Launcher
owns opening and closing other apps. Persist edits locally and sync
opportunistically. CYC320 retains the OIDC nonce with the locked Metro
release. The maintainer will handle the issuer repair.

## CYC315 shared Assistant settings accepted, 2026-11-21

The maintainer selects the trusted settings-tab proof after CYC310. The
cycle ran on `spiral/CYC-20261120-QG24H-315-assistant-settings`
from `3fdad9c`. SRC316 records the scope. IMP317 and EVD318 cover
two embedding sites, shared model selection, per-app assistant grants,
queued revocation and disconnection. The preview uses a mock model and
launches both fixtures from Settings. The maintainer accepted the cycle on
21 November 2026. ACC319 binds the implementation and evidence.

## CYC310 shared assistant proof accepted, 2026-11-20

The maintainer confirms a shared assistant first, with one **Suggest topics**
workflow in a Social Bookmarks fixture and a mock model. CYC310 ran on
the verified branch `spiral/CYC-20261120-QG24H-310-assistant-fixture` from
`d9f0827`. SRC311 records the approval of the scope. IMP312/EVD313 record
the isolated preview and evaluation. The maintainer adds a separate
assistant-to-Bookmarks grant, proved with a one-time selection read. Both
apps prompt in their own frames. The Bookmarks prompt opens in a separate
modal with the Assistant dock visible behind it. Approval resumes the
waiting call. The planned top-level assistant tab owns
model selection and the complete grant view. Live iframe sessions will
coordinate with it across browser storage partitions. The maintainer accepted
the cycle on 20 November 2026. ACC314 binds the implementation and evidence.
Preserve the unrelated metadata roadmap entry and company data sovereignty
draft.

## CYC305 dockable read-only app inspector, 2026-11-19

The maintainer selects a sidebar for every top-level app and a popup
with a Dock as sidebar control. The inspector starts closed and opens
from Inspect alongside Preferences. CYC305 ran on
`spiral/CYC-20261119-QG24H-305-dockable-inspector` from `94a3e9c`.
SRC306 records scope. IMP307 and EVD308 record the shared inspector,
SimplyFlow 0.10.7 adoption and verification. The maintainer accepted
the cycle on 19 November 2026. ACC309 binds the implementation and
verification. The Calendar, picker upload and Presenter background
items are separate roadmap follow-ups.
Preserve the unrelated vision document.

## CYC300 Presenter live-template edit and undo, 2026-11-19

The maintainer selects the single Presenter thumbnail proof after CYC295.
CYC300 ran on `spiral/CYC-20261119-QG24H-300-presenter-live-template` from
`c194fa6`. SRC301 records the choice. IMP302 exposes the named template and
EVD303 tracks the production-browser proof and its verification limits.
The maintainer accepted the cycle on 19 November 2026. ACC304 binds the
implementation and verification. Preserve the unrelated vision document.

## CYC295 SimplyFlow release adoption, 2026-11-19

The maintainer confirms adopting SimplyFlow 0.10.6 across Workbench after
publication. CYC295 ran on
`spiral/CYC-20261119-QG24H-295-simplyflow-adoption` from `d1a6c8e`.
SRC296 records scope and IMP297 describes the replacement of model and app
lifecycle workarounds, the Presenter transformer bridge and row cache, and
binding waits in Presenter and Launcher. EVD298 records verification and
download measurements. Runtime template editing is outside the cycle.
The maintainer accepted the cycle on 19 November 2026. ACC299 binds the
implementation and verification. Preserve the unrelated vision document.

## CYC290 runtime globals and replaceable functions, 2026-11-19

The maintainer confirms the four runtime globals for apps and shared modules
and asks to start the cycle after the roadmap review. CYC290 ran on
`spiral/CYC-20261119-QG24H-290-runtime-globals` from `30c246a`. SRC291 records
the direction. IMP292 and EVD293 record the global migration, the live
Contacts search and data-helper proof, and the remaining suite-wide function
replacement work. Preserve the unrelated untracked vision document.

The maintainer added two proofs. Launcher resolves its current group reader
when checking a move, and Presenter's thumbnail transformer receives the live
app API through a binding bridge. Both focused Chrome scenarios pass.
The maintainer approved separate scoping for SimplyFlow's app context and
live named-transformer lookup in the lifecycle and composition design.

The maintainer accepts CYC290 on 19 November 2026. ACC294 binds the
implementation and verification. Standing authorization covers normal
merge, push and merged-branch cleanup after prospective validation.

## CYC266 accepted for delivery, 2026-11-17

The maintainer says “accepted”. ACC271 accepts implementation
0d7b873f944752e8f18607a4e0e1c55bf0d2f4f8 and evidence 990b19f43ec9381084c2ca5de0e362008871419e.
Earlier Active/pending notes are superseded. Source/build, Documents browser and
layout pass; broad Notebook title-split failure remains disclosed. No product
changes follow acceptance. Standing authorization requests commit, normal merge,
push and merged-cycle branch cleanup after exact integration verification.
Preserve the unrelated vision file. No npm publication/deployment is requested.

## CYC260 accepted for delivery, 2026-11-17

The maintainer says “cycle accepted”. ACC265 binds acceptance to implementation
d359650da7ca97dd53c6f4d79689b5cda5cffaae and evidence
c88c4d4684339a6a580d392f2d0486496f88a221. Earlier Active/pending notes are superseded.
Source/build and layout pass; browser reliability limits remain disclosed in
EVD264. No product changes follow acceptance. Standing authorization requests
commit, normal merge into current main, push and merged-cycle branch cleanup
after verification. Keep the unrelated vision document untouched; no npm
publication or separate deployment is requested.

## PDF annotation cycle started, 2026-11-17

The maintainer confirms “ok, go ahead start the cycle” after agreeing PDF
reading with page/paragraph/text annotations, personal defaults, named groups
each in a separate Turtle resource, concurrency protection from the start,
and deferred permission management and conflict-resolution UI. The narrow
PDF.js document-surface exception to SimplyFlow-only rendering is approved.
CYC-20261117-QG24H-260 is Active on verified
spiral/CYC-20261117-QG24H-260-pdf-annotations from main d96c9b8.
SRC261 retains the instructions and interpretation. The cycle revises the
earlier per-note-resource proposal; implementation is now under evaluation, with no acceptance claimed.
Further clarification explicitly includes HTML annotation display independent
of Cobalt, with Cobalt the default editor replaceable through the capabilities
API. CYC260/SRC261 record that editor replacement is in scope, superseding its
initial deferral; the viewer retains draft and publication ownership.
HTML output is standard across the shared Cobalt editor integration. Further
storage clarification requires one resource per PDF-and-group pair in a
separate annotations folder, optionally discovered through a PDF-URI index;
source PDFs may live on other Pods or websites.
Preserve the unrelated company-data-sovereignty vision document. DES262/IMP263/EVD264 retain implementation and evaluation. Documents, shared
Cobalt HTML, separate-folder conditional storage and native recovery are under
verification. Final feature/check/build and ten-app layout checks pass; EVD264
retains the baseline-reproduced launcher paging failure, combined-run Notebook
pointer failure with isolated pass, download/offline limits and uncommitted
causal-reference limitations. The maintainer subsequently rejected the cluttered
PDF presentation and reported a worker import failure. CYC260 remains Active:
correcting the view to open directly on the PDF, with a toolbar, optional notes
panel and explicit-action dialogs. Worker is now published as .js for old
running development-server MIME compatibility. Review is still pending. Final correction check/build and focused PDF/layout
checks pass; the new full-browser run stopped at Presenter managed-disconnect
editor readiness (line 1059), not yet diagnosed; do not claim a clean full run.
The latest styling review also aligns PDF dialogs, labels/inputs, group select
and panel colors with the shared design components. Check/build and focused
PDF tests pass; shared dialog phone/desktop screenshots were inspected.
Latest PDF steering adds a persistent left outline and continuous lazy page
rendering (single full PDF download). Native scrolling/keyboard, renderer
eviction and annotation page identity pass focused browser verification.
Paged/facing-page modes remain later options. The roadmap also records the
maintainer's semantic-HTML-first and unnecessary-ARIA review request; no broad
audit is claimed.
Latest reader/editor corrections adopt published Cobalt 0.2.0 and pass focused
PDF, all-app phone/desktop layout and 42 source-test files. The required full
browser attempt again stops at Presenter managed-disconnect readiness (:1059);
EVD264 records the unresolved limit. Reader settings/positions are account-scoped
and device-local; Save/Close modal editing preserves native Cobalt fragments.
The current review correction also includes inline paragraph + controls,
viewport-filtered compact cards, additional view-only annotation resources with
explicit writing opt-in, per-resource colors, author nicknames/symbols, selectable
new-note destinations, empty-note removal, highlight/card interaction, lazy
thumbnails and phone overlays with desktop restoration/reference-width sizing.
Verification for this expanded scope is in progress; prior passes do not certify
these later changes. Standalone Documents collections are a discussion proposal
for a following cycle, not implemented scope.
No acceptance, commit, merge or publication is inferred.

## CYC254 accepted delivery versions, 2026-11-16

ACC259 records acceptance of implementation 407ae4b508e9f93e0f5d73c0bf19b4e17623d352
and verification 43f49158c9e9642d1841d452422eff5fb5348d86. Product/test hashes
match the reviewed state. Normal merge and push are authorized after exact
prospective integration validation, then cleanup of merged cycle branch refs.
Keep unmerged branches and other worktrees. Prior pending/uncommitted notes are
superseded; no package publication or separate deployment is inferred.

## Standing accepted-cycle delivery authorization, 2026-11-16

The maintainer instructs: “from now on in this project, if i mark a cycle
accepted, you may assume i want you to commit, merge and push it as well”.
This is standing authorization for repository delivery after explicit cycle
acceptance and required verification/integration checks. Apply it now to accepted
CYC254. Earlier delivery-pending notes are superseded. Preserve normal merge
history and push main plus the cycle branch. No separate confirmation is needed;
package publication and separate deployment remain outside this authorization.
The rule is retained in AGENTS.md for future sessions.

## CYC254 accepted, 2026-11-16

The maintainer says “agreed, and cycle accepted”. CYC254 is Accepted, covering
the reviewed uncommitted IMP257 implementation and EVD258 verification. Keep
real Launcher links; no Firefox-specific replacement with buttons is selected.
Earlier Active/pending-acceptance notes are superseded. Exact implementation
Git versions await authorized commits. Commit, merge, push and publication
remain pending; no delivery authorization is inferred from acceptance alone.

## CYC254 grouped Launcher ready for review, 2026-11-16

CYC254 is Active in Evaluate on verified
spiral/CYC-20261116-QG24H-254-launcher-groups. Four-column numbered screens,
trailing drop creation, automatic trailing-empty trimming, shared viewport
scrolling, fixed conditional chevrons, bottom-left floating Add, label ellipsis
and stable markers follow maintainer review. Connected membership/order loss
is fixed by advancing native edit revisions. Published parser0.4.5 is adopted
and the affected public Files root read succeeds.39 source-test files/build
and all17 browser suites have passing cumulative results; EVD258 retains failed
attempts, corrections, measurements and manual/Firefox/live-provider limits.
Final grouped native and all-app shared UI rechecks pass after marker/ellipsis
feedback, as does source/build. Awaiting human acceptance. No commit, merge,
push or publication performed.

## CYC254 Launcher groups selected, 2026-11-16

Maintainer agrees to grouped Launcher screens and parser release adoption.
CYC254/SRC255/DES256/IMP257/EVD258 retain scope and verification. Branch
spiral/CYC-20261116-QG24H-254-launcher-groups is verified from main01bc8fc.
Status Active; no delivery authorization. Existing roadmap edit is preserved.

## CYC248 accepted for integration, 2026-11-16

The maintainer explicitly accepts the reviewed UI and requests commit, merge
and push. ACC253 accepts implementation 843e97077185e94eb3d002f2fec22d6b7ba7deb9
and verification 9a477d88e520ab52b833739e27b6cc2d8b2a6061. CYC248 is Accepted;
earlier Active/pending and no-delivery-authority notes are superseded.
Source/build and all sixteen browser suites have passing results, with retries
and the test-only stale assertion corrections retained in EVD252. Final popup alignment correction is recorded with native browser evidence. Normal merge and push are authorized after exact
integration validation; no package publication or separate deployment.
Grouped Launcher columns and Add apps card/overall Launcher layout redesign
remain future roadmap work. Manual AT/physical-device/live-provider limits and
the documented stock-validator compatibility workaround remain explicit.

## Shared UI design selected, 2026-11-16

CYC248 is Active on verified spiral/CYC-20261116-QG24H-248-shared-ui-design
from accepted main ac51ccf. SRC249/DES250 retain the confirmed scope and supplied
theme/icon archives. Responsive Launcher reordering is explicitly selected.
Shared forms/list states, main-bar discipline, dark glow, icons and Launcher
menu/grid interaction are in scope. CYC242 delivery is complete. No new-cycle
commit/integration/publication authority is inferred from that prior delivery.


## CYC242 accepted for integration, 2026-11-16

The maintainer says “accepted, commit, merge and push please”. ACC247 accepts
implementation befe72ee450d4404b377bcf37c2bc89672bb1cbb and
verification 0ab80da215231fe7c273f0ea1fe0488366468201. CYC242 is Accepted,
superseding earlier Active/pending notes. Source/build and all fifteen Chrome
suites pass for the unchanged product. Direct normal merge and push are authorized
after exact integration validation. Preserve both design archives. UI-design work
remains future work; no new cycle, publication or deployment is authorized.

## Content-owned embedded header spacing verified, 2026-11-16

Following CYC242 review, the maintainer confirms removing the empty header strip
and specifies child-owned spacing. Embedded headers now have zero margin,
padding and minimum height; visible children determine their size. The obsolete
header-hiding rule is removed so recovery dialogs remain usable. Source/build
checks and all fifteen browser suites pass uninterrupted, including phone and
desktop geometry, visible status/compact toolbar and focused recovery modal.
EVD246 records evidence and manual-review limits. CYC242 remains Active in
Evaluate; no human acceptance, commit, integration or publication inferred.

## Account chrome correction verified, 2026-11-16

During CYC242 review the maintainer requests removal of the redundant task-only
WebID/connection button. The shared shell now hides account chrome only when
embedded; separate-window tasks retain the normal dropdown and header. The
obsolete button/state is removed. Preferences drafts survive leaving the dialog
to use the containing app's Account controls. Source/build and all fifteen Chrome
suites pass uninterrupted for the final product, including the separate-window
dropdown. EVD246 preserves earlier failures and final evidence. CYC242 remains
Active in Evaluate; no acceptance, commit, merge or publication is inferred.

## Independent Preferences cycle selected, 2026-11-16

The maintainer confirms the independent-app Preferences goal after rejecting the
selection-toolbar extraction's uncertain simplification, then explicitly chooses
app-hosted embedded settings views. CYC242 is Active on verified
spiral/CYC-20261116-QG24H-242-independent-preferences from main aaab098.
SRC243/DES244/IMP245/EVD246 retain the confirmed gap, boundary and implementation.
Preferences uses an existing local broker restricted to the caller's section URL
and capability; outer broker nesting restrictions stay intact. Files account-menu
settings and an independent provider exercise the new contract. Other built-in
panels and standalone app selection retain their legacy composition.

Source/build and scoped authority/durability contracts pass. Existing browser
suites have passing results with a retained full-command Presenter layout failure,
unchanged passing rerun and separately run later suites. The cold probe found and
fixed initially interactive HTML before provider readiness; the real three-page
Files-to-settings task costs 1742759 uncompressed/no-store transfer bytes / 26
entries / 33269 ms at 50 KiB/s and 150 ms. EVD246 retains detailed evidence,
preliminary independent fixture failures and stock validator limitations. The final
independent recovery run exits successfully, including native phone interaction,
empty contributions and unavailable-startup fallback. CYC242 is Active in Evaluate,
ready for human review; no acceptance is inferred.
RSK240 remains deferred. No commit, merge, push or publication is authorized;
preserve the unrelated icon archive.

## CYC235 accepted for integration, 2026-11-16

The maintainer requests deferred graph-format risk RSK240, then says “otherwise
accepted, commit, merge and push please”. ACC241 accepts
IMP238@a251d7bf17c437ea3d1afa034ba150112268df6a and
EVD239@77d5b7ca35ee37ea632532cb2ac6209efaaac94a. CYC235 is Accepted,
superseding earlier Active/pending notes. All four tested product/test/doc files
are unchanged. Direct normal merge into latest main and push of both branches
are authorized after prospective validation. Existing validator and manual/live-
provider limits remain disclosed. RSK240 stays Active/Deferred; no current format
change, successor format, next cycle, publication or deployment is selected.
Preserve the unrelated icon archive outside delivery.

## Capability participation selected, 2026-11-15

After CYC229 delivery the maintainer confirms the next library-simplification
cycle. CYC235 is Active on verified
spiral/CYC-20261115-QG24H-235-capability-participation from main 5b1561a.
Separate reusable port participation from Workbench browser launch/restoration
policy; prove suite and independent provider without replacing raw-wire peers.
SRC236/DES237/IMP238/EVD239 retain scope and evidence. Preserve current authority,
protocol, local edits and provider-owned close guards; no new UI/storage policy,
package publication or delivery authorization. Icon archive remains untouched.

CYC235 enters Evaluate ready for review. CapabilityParticipant accepts an explicit
port without browser launch/storage assumptions; ManagedApp retains those policies
and reuses it. An independent cross-origin picker consumes the direct API; raw-
wire peers remain separate. Source/build, 28 capability cases and all fourteen
Chrome suites pass. A refactor ordering regression around failed resume storage
was caught and corrected before final verification. Complete minified graphs grow
106 gzip B with no new startup request or dependency. EVD239 retains failure
history, cold-task measurements and validation/manual-review limits. Cycle stays
Active; no acceptance, commit or integration is inferred.

During CYC235 review the maintainer explicitly defers graph identity and
capability-format suitability to a future cycle, possibly changing formats.
RSK240 and the broker roadmap retain the concern; no format change is made now.
They then accept CYC235 and authorize commit, merge and push with this follow-up.
Exact acceptance/delivery references will supersede earlier pending notes.

## CYC229 accepted for integration, 2026-11-15

The maintainer says “accepted, commit, merge and push please”. ACC234 accepts
IMP232@9458add13400749de4a7295ee04ea670c005af28 and
EVD233@d37497339cc3d07ed28f24aa6738b4581e9b339d. CYC229 is Accepted,
superseding earlier Active/pending notes. The exact tested product is unchanged.
Direct normal merge into latest main and push of both branches are authorized
after prospective integration validation. Existing stock-validator and manual/
live-provider limits remain disclosed. No next cycle/publication/deployment is
selected. Preserve the unrelated icon archive outside delivery.

## Resource-operation boundary selected, 2026-11-15

After CYC223 delivery on main 8be2995, the maintainer confirms the proposed next
cycle with “yes”. CYC229 is Active on verified
spiral/CYC-20261115-QG24H-229-resource-operation-boundary. Continue the high-priority
library simplification after DocumentSession and shared browser: separate generic
physical operation intent from native collection association and common finish/
acknowledgement ordering. Prove Notebook and Presenter while preserving their
retained-draft versus purge policies, same-source journal recovery, conditional
operations and Files' tombstone-only contract. SRC230/DES231/IMP232/EVD233 retain
scope and evidence. No publication, drag/drop, new app, commit or delivery is
selected; preserve the unrelated icon archive.

CYC229 source/build, operation contracts and all fourteen Chrome suites pass.
During evaluation the maintainer reports that Collections does not leave the
selected deck and Present shows ordinary editing content fullscreen. The maintainer confirms a Firefox hard reload fixes both; the exact cache cause
is unverified and no speculative product correction is made. CYC229 is ready for
review in Evaluate, remaining Active. No acceptance or delivery is inferred.

## Presenter collections cycle selected, 2026-11-15

The maintainer agrees to the proposed Presenter collections scope including the
same managed/linked and confirmed permanent-deletion policy as Notebook. CYC223
is Active on verified spiral/CYC-20261115-QG24H-223-presenter-collections from
clean accepted main a3147bb. SRC224/DES225/IMP226/EVD227 retain scope, design,
implementation and evaluation. Continue the collection/personal-app foundation
and library simplification with real second-consumer browser reuse. Preserve
current deck drafts, dirty guards, direct resources and native data; uncached
bodies need access. No acceptance, commit, merge, push or publication authorized.

CYC223 now enters Evaluate with implementation and automated checks complete.
Presenter consumes the native collection/default/lifecycle APIs and a shared
category/entry browser also used by Notebook. The current deck stays recoverable
and dirty replacement is refused. npm run check (36 files and both builds) and
the uninterrupted fourteen-suite Chrome command pass. EVD227 retains transfer
costs, prior probe failures, the simplification review and manual/provider/stock
validator limits. Human acceptance is pending; changes remain uncommitted.

During review the maintainer requests explicit-only collection status, correct
category focus and first-slide deck cards (one phone/two desktop columns), and
confirms lazy existing-document reads with offline cached previews. This extends
the same unaccepted CYC223. Preview loading stays separate from document editing;
source/build checks (36 files and both builds) and the uninterrupted fourteen-suite
Chrome command pass. Category and entry rows retain identity for native focus;
status is explicit-only and cached first-slide previews do not open editors.
EVD227 supersedes the earlier completion statement with current costs and limits. No acceptance or delivery is authorized.

The maintainer subsequently reports New deck is blocked by an unsaved current
deck that is absent from the overview, and explicitly approves separate local
drafts with visible recovery cards. They waive backward compatibility and choose
manual Firefox Storage reset of solid-presenter / solid-presenter-drafts. New
native owner-scoped registry/copies preserve edits across New/select/reload;
local display does not import Pod membership. Migration code is removed. Source
checks (37 files and both builds) and the final uninterrupted fourteen-suite
Chrome run pass. EVD227 records the final native registry and recovery evidence. This remains Active CYC223 pending human review,
with no commit or delivery authorized.

The maintainer next agrees to visible per-card Delete/Remove link controls and
no retained local version after successful confirmed Presenter deletion. This
supersedes the earlier Presenter backup-retention policy; Notebook is unchanged.
Local copies/baselines/previews are purged, native markers and write fences
prevent late-write recovery, and Pod failures retain data plus an explicit Retry
delete footer. Source/build (37 files, both builds), full Notebook and Presenter
editor/collection phone/desktop/keyboard checks pass, with final reruns recorded.
The required full browser command was run but is not green: workspace save-close
passes on retry; Files recipient still fails a disconnection error assertion.
Presenter editor passes on rerun and the collection regression passes after two
CDP “Promise was collected” interruptions. No clean uninterrupted suite pass is
claimed for this final correction. Scoped SHACL/exact references and the disclosed
hierarchical-base adapter pass; stock validator limits remain. EVD227 retains
current evidence, captures, costs and limitations. CYC223 remains Active in
Evaluate awaiting human acceptance; no commit or delivery is authorized.

Further CYC223 review confirms compact preview overlays: trash on hover/focus,
always visible for touch, persistent Local only/Local changes badges and one
caption line. The maintainer then asks for first-position dotted New deck with
larger plus and adjacent label. After an explicit pause (browser command stopped),
they resume with context-aware toolbar corrections: overview New deck, hidden
Present; editor Add slide and Present. Existing separate-draft commands and
SimplyFlow bindings implement both creation entries, retaining native storage
and deletion behavior. SRC224/DES225/IMP226/EVD227 record scope and renewed
verification. Source/build, full Notebook and final native Presenter collection checks pass;
the full browser command remains non-green at managed Account/workspace recovery.
EVD227 retains those failures, passing targeted evidence, snapshots and reviewed
phone/desktop captures. All changes remain uncommitted in Active CYC223,
Evaluate, awaiting human acceptance; no delivery is authorized.

Slide review then confirms insertion after the current slide and reorder controls.
The maintainer pauses before implementation, then explicitly defers drag/drop
as too much scope. Only native anchored insertion and clearer existing move
buttons proceed. Missing anchors refuse before mutation; subsequent positions
shift without replacing IDs/content/unknown RDF. Visible Move earlier/later
labels and live position feedback reuse native commands and local persistence.
Source/build and expanded native Presenter editor checks pass, including keyboard
focus, identity, text/order preservation and reload. Subsequent Move/Add reveal corrections pass the expanded editor suite; Notebook
and collection tails also pass. All fourteen suites have coverage across runs,
without an uninterrupted final full-command pass. EVD227 retains exact scope,
snapshots and qualifications. The maintainer then reports flicker: native probe
confirms stable editor iframes but replaced thumbnail nodes and temporarily
dimmed/disabled controls. The maintainer confirms the correction: stable per-deck SimplyFlow projection
rows and quiet Move operations retaining concurrency/persistence guards. The
move-only focus workaround is removed after removing its disabling cause.
Source/build and expanded complete Presenter suite pass, including original
thumbnail/frame identity and no editor/toolbar disabling, focus, Add/Move scroll,
edits/reload and provider recovery. The maintainer says flicker is much better, then requests selection of the
predecessor on removal with first remaining slide as fallback. That policy now
uses the existing sorted model and RevealSlide; an empty deck clears selection.
Latest source/build and both expanded Presenter suites pass, including last,
first and only-slide cases. EVD227 retains renewed full-suite results when
complete. No drag infrastructure, human acceptance or delivery is inferred.

Final CYC223 review evaluation now passes npm run check (37 source files,
both variants) and an uninterrupted fourteen-suite npm run test:browser on the
unchanged final product. This supersedes earlier non-green/pending evaluations
for this product; EVD227 preserves prior failures and interrupted runs. Stable
thumbnail/frame identity and no disabling during moves, Add/Move visibility,
predecessor/first/empty removal selection, native focus and all prior collection/
local-recovery/deletion contracts pass. Snapshot hashes and scoped/adapted graph
validation pass; manual AT/Firefox/live-provider and stock-validator limits remain.
CYC223 remains Active in Evaluate, uncommitted, awaiting human acceptance.

## CYC223 accepted for integration, 2026-11-15

The maintainer says “accepted, commit, merge and push please”. ACC228 accepts
implementation 2aca5cd6da62dfbcf6c87f1128bebbbade63f79b and verification
35d9c48364f9b78bf7e8c1f0ddca571ad50ea10d. CYC223 is Accepted; earlier Active/
pending notes are superseded. Latest source/build and uninterrupted fourteen-
suite Chrome checks pass. The authorized direct normal merge and push of main/
cycle must follow exact prospective validation against latest main. Existing
manual/provider and stock-validator limitations remain. Preserve the unrelated
icon archive. No next cycle, package publication or deployment is selected.

## CYC217 accepted for integration, 2026-11-15

After reviewing the shared-owner changes and reuse, the maintainer says
“accepted, commit, merge and push”. ACC222 accepts implementation
238838aa7afe905c84d7d336ed45a2f246060150 and verification
2ec4a17ce75532fcc59e6ab92219caa54786899f. CYC217 is Accepted, superseding earlier
Active/pending statements below. Direct normal main merge and pushing both
branches are authorized after exact latest-target integration validation. Final
source/build and uninterrupted thirteen-suite Chrome checks pass; retain the
measured download/request cost, manual/provider and stock-validator limits.
No standalone package publication, deployment or next cycle is selected.

## Shared document-session cycle selected, 2026-11-15

The maintainer confirms the proposed shared save/recovery boundary with “yes”.
CYC217 is Active on verified spiral/CYC-20261115-QG24H-217-document-sessions,
from clean main 9f2ae84 after the requested Spiral core update. SRC218/DES219/
IMP220/EVD221 retain scope, contract comparison, implementation and evaluation.
Continue the high-priority library-simplification roadmap. Preserve app models,
switching policies, native RDF and existing storage/recovery contracts; share
conditional save and local-write ordering using published Workspace storage and
existing Metro/document helpers. No new cycle acceptance, commit, publication,
sibling work or UI redesign is authorized. Apply the proportional simplification
review during evaluation, including cases where keeping app-specific code wins.

CYC217 now enters Evaluate, remaining Active pending human acceptance. Shared
DocumentSession owns save/acknowledgement and native recovery-write ordering in
Notebook and Presenter; app models, storage schemas/keys and different creation/
loading/switching policies stay explicit. Fourteen cross-app preservation cases
also pass against the prior implementations. Final source checks (35 files),
both builds and the uninterrupted thirteen-suite Chrome run pass. EVD221 retains
cold-task/bundle costs (+783/+768 minified gzip bytes and one request for the two
document apps), the proportional simplification review and scoped-versus-stock
Spiral/manual/provider limits. No commit, integration or publication is performed.

## Spiral core updated before the next cycle, 2026-11-15

After accepting CYC211, the maintainer requests updating Spiral core before
starting the next cycle. CYC211 is delivered on main at 785902b, with its accepted
product and verification unchanged. The clean .spiral-core submodule advances
from 3c93481336d0e771110a9437c6039df6d7ce078b to upstream main
b3c1bceb3a5a9d93c08797d12bfb5ff7ba144fc3.

The inspected upstream delta adds a proportionate simplification review at
Evaluate, connected planning prompts and template fields, plus removes an
OS-specific .gitignore entry. No runtime, build, npm dependency, test or executable
validator implementation changes are included. Record this as documentation/
process maintenance under the documentation-only exception; Git history supplies
provenance. No new product cycle is selected. Apply the new review prospectively:
justify retained complexity, record no-change or a bounded simplification, and
retain broader candidates for explicit future cycle selection. State modelling
is optional. Do not invent a past review or reopen CYC211 acceptance.

Culture and warning profile texts and executable CLI/ontology files are unchanged;
existing pinned adoption and causal references remain valid. The known stock
validator parser-base limitation is unaffected. This update is included in the
maintainer's requested delivery, without deployment or upstream-core edits.

## CYC211 accepted for integration, 2026-11-15

The maintainer says “accepted, commit, merge and push”. ACC216 accepts
implementation 099ae37ff4487b2d4a68030d49a2cbe36cb80131 and verification
b93520e81f3cbd316404d97d99e3a4feca926d69. CYC211 is Accepted, superseding earlier
Active/pending statements below. Direct normal main merge and pushing both
branches are authorized after exact latest-target integration validation. Final
source/build and uninterrupted thirteen-suite Chrome checks pass; earlier timing,
manual/provider and stock-validator qualifications remain retained. No new cycle,
npm publication or deployment is selected.

## Published stack adoption selected, 2026-11-15

The maintainer confirms the concrete preflight scope with “yes”. CYC211 is
Active on verified spiral/CYC-20261115-QG24H-211-published-stack-fixes,
from clean accepted main 60b431a. SRC212/DES213/IMP214/EVD215 retain commitment,
release inspection, design and evaluation. Consume published fixes, remove only
proven redundant workarounds, preserve native RDF/recovery and run required
checks. This continues the library-simplification priority; broader extraction
remains future work. No commit, integration, publication or acceptance authorized.

CYC211 is now Active in Evaluate, ready for review. Final source checks (34 test
files), both builds and the complete thirteen-suite Chrome command pass. Files
uses a normal zero-byte Turtle body; retain its explicit content type and the
full-native-RDF preservation bridge for demonstrated remaining requirements.
EVD215 retains the first run's known Workspace timeout, unchanged passing rerun,
final uninterrupted pass, bundle/cold-task costs and scoped/adapted-versus-stock
Spiral validation limits. No human acceptance or integration is inferred.

## CYC205 accepted for integration, 2026-11-15

The maintainer accepts the current cycle and requests commit, merge and push.
ACC210 accepts implementation abd3b9a9a2cd0c5d9512ab9fff588320ce64afb2 and evidence
d4b4f149ccea76223717de213aae3b0e9d0d1182, including the requested roadmap follow-ups.
CYC205 is Accepted, superseding earlier Active/pending entries below. Direct
normal merge to latest main and push are authorized after exact integration
validation. Retain the documented browser continuation and remaining library/
manual-validation limitations. The sibling Metro fix remains uncommitted and
unpublished; no new cycle, deployment or npm publication is selected.

## Metro empty-body fix prepared separately, 2026-11-15

The maintainer authorizes the follow-up Metro fix. The clean sibling checkout
now holds request/response empty-body replay corrections, regressions and rebuilt
browser artifacts on `fix/empty-body-replay`. All 917 library checks, both builds,
Chrome before/after regression and actual configured Solid-client empty folder
creation pass. Nothing is committed or published; Workbench retains its npm
release and workaround until a released fix is adopted. EVD208 records evidence.

A bounded remaining-gap review reconfirms oldm-shape extra-type loss and Solid
Workspace direct HTTP-error misclassification. These remain separate from the
Metro fix. The maintainer identifies unattached anonymous nodes as a pattern
to avoid for newly authored data, separate from preserving foreign input.

## Published OLDM and Metro adopted, 2026-11-15

At the maintainer's request, CYC205 consumes npm oldm-turtle 0.4.4, Metro/core
0.9.3, OAuth2 0.9.5 and OIDC 0.9.6. Removed both ArrayBuffer conversions from
initial/resumed lifecycle copies. The raw RDF writer and collection preservation
bridge remain because unconnected anonymous components still disappear on an
OLDM object-graph write. The Files empty-folder comment body also remains:
removing it passed Node HTTP but failed Chrome with a locked request stream.

All 274 source tests and both builds pass. The first eleven full browser suites
pass; after restoring the folder workaround, demo-styling and the complete
Notebook scenario pass as a continuation. EVD208 contains logs and limitations;
no uninterrupted full-command pass is claimed. Notebook/callback is 152564 gzip
bytes minified. CYC205 remains Active on its matching branch, with all earlier
uncommitted work preserved. No Git commit or publication is performed.

## Notebook list and background-click refinements, 2026-11-15

CYC205 now uses non-underlined shared controls for collection rows, Files row
spacing/type, and Notebook's subtle selection/focus treatment. Clicking below
the final notebook block focuses it at its end; controls and selection drags
are excluded. Source/build and a complete Notebook Chrome run pass. The required
full run passes twelve suites then hits the recurring native Bold pointer
assertion; an unchanged rerun stops with DevTools “Promise was collected”.
EVD208 records the exact evidence without claiming an uninterrupted full pass.
Complete minified Notebook/callback is 152307 gzip bytes. The roadmap separately
records the requested cross-app CSS/class consolidation and vertical-rhythm
review. CYC205 remains Active; no acceptance, commit or publication is inferred.

## Notebook category overview correction, 2026-11-15

At the maintainer's request, CYC205 removes the redundant collection heading,
always offers All notebooks selected by default, and places the single New
notebook link with a plus icon in details. The shared list–details layout now
also applies to empty collections. Phone startup exposes creation in details;
Collections returns to categories. Native data and lifecycle semantics remain.

All 33 source test files and both builds pass; focused collection checks and
inspected phone/desktop captures confirm the change. The required full Chrome
command passes its first twelve scenarios then fails a Notebook cross-note Bold
pointer assertion; an unchanged complete Notebook rerun passes. EVD208 retains
that qualification, not an uninterrupted full-suite pass. Complete minified
Notebook/callback is 151939 gzip bytes. CYC205 remains Active in Evaluate,
awaiting acceptance, with no commit, merge, push or publication performed.

## Notebook collections ready for review, 2026-11-14

CYC205 is Active in Evaluate on the matching dedicated branch. Notebook opens its
native default collection overview; an undefined connected-account default is
created empty with conditional preference publication. Document links plus one
New link form the overview, categories use shared list–details, and global actions
live in the toolbar. Shared dialogs have top-right close buttons and immediate
local metadata saves. The collection design and roadmap retain these cross-app
rules. Independent documents, managed creations/linked additions, grouping,
conditional permanent operations and native owner-scoped recovery are implemented.
Files' tombstone-only delete still retains bytes.

Source/build and the complete affected Notebook Chrome suite pass. The required
full browser command and continuation encounter Workbench conflict-count and
diagnostics-opening assertions; each passes unchanged on rerun. EVD208 records
that qualification, previous passing evidence for byte-identical non-Notebook
assets, preservation regressions, independent RDF reading, viewport/keyboard
checks and deployment/AT limits. Notebook is 152072 gzip B including callback;
slow uncompressed default overview takes 14.957 s / 710010 B / 17 entries.
Five cycle companions pass SHACL; the draft evidence awaits actual committed
implementation identity before a VerificationEvidence binding can be added.
Ready for human review, with no acceptance, commit, merge, push or publication.

## Notebook collections cycle selected, 2026-11-14

The maintainer confirms Notebook as the first collection app after the design
is incorporated into the roadmap in c200cb7. CYC205 is Active on verified
spiral/CYC-20261114-QG24H-205-notebook-collections from that clean main baseline.
SRC206 retains the confirmed goal and explicit lifecycle decisions: created
files managed, additions linked; first release uses confirmed permanent deletion.
No recovery-copy/trash promise. Collection/default/URI/data-shape and server
lifecycle contracts are being established before product changes. Reuse existing
Muze APIs and native RDF, with lifecycle scope explicit rather than silently
changing Files' tombstone-only deletion. The cycle continues the personal-app
foundation; no commit/integration/publication authority is inferred. Preserve
accepted Cobalt title, in-place formatting and narrow header behavior.

## CYC199 accepted for integration, 2026-11-14

The maintainer says “accepted, commit, merge and push please” after reviewing the
Notebook and its H1, narrow account and in-place formatting corrections. ACC204
accepts implementation a2fd9d96f59a8fd8943ae58005c0fd33027a9697
and verification 750668cb84f2fe3b70b9169c0a47cff2c84dc5f6. CYC199 is Accepted,
superseding earlier Active/pending statements. Direct normal merge into current
main and pushing main/cycle are authorized after exact integration validation.
Source/build and all thirteen Chrome suites pass; documented manual/device and
stock-validator limits remain. Generic Preferences contributions and collection
management remain future roadmap/design work. No new cycle, deployment or npm
publication is requested. Preserve accepted behavior during delivery bookkeeping.

## Notebook formatting flash correction evaluated, 2026-11-14

The maintainer reports whole-app flashing on rich formatting. Native evidence in
/tmp/notebook-format-before.log confirms selected-text Bold destroys all three
editors and changes document/control locking through structural Project/Run.
The local correction calls Cobalt's in-place controller API directly and reuses
normal per-editor change/autosave, restoring the returned caret with operation/
composition guards. The after probe retains all three editors/elements, destroys
none and preserves text/focus. Source/build and all thirteen required Chrome
suites pass, including native stable-formatting, actual scrolling-panel/caret,
untouched DOM, enabled document controls and cache-failure/autosave/reload checks.
EVD201 records before/after probes and final logs. The complete minified Notebook/
callback graph is 137050 gzip B (+29 B), with no new dependency. CYC199 remains
Active in Evaluate awaiting human review. No acceptance or integration authority
is inferred; preserve all earlier cycle work.

## Confirmed Cobalt H1 and narrow account correction, 2026-11-14

The maintainer rejects the separate title field and confirms using the existing
Cobalt editor on an H1 in the same notebook controller sequence. Enter splits
the title at the caret into its prefix and a new first paragraph containing the
formatted remainder. Arrows, Shift selection, clipboard, formatting, joins and
IME reuse the actual Cobalt adapter; the textarea/mirror and custom cursor bridge
are removed. A linked native title fragment retains annotations and synchronizes
plain document metadata/browser-tab naming, with read-only fallback for older
plain-title documents and preservation of unknown RDF. First-body New/Open focus
remains, with title reachable by native cursor/Tab/touch. A split focus race is
corrected by waiting for the operation to unlock and confirming native focus.

The maintainer also reports the profile/connection status button disappearing at
the narrowest width. Remove the shared compact header's 500px hiding rule. Native
checks pass at 320/390/500/501px and desktop for visible 44px controls, keyboard
reachability, pinned account corner and no horizontal overflow. The H1 keeps its
native rich-editable heading semantics after a pinned ARIA-in-HTML review.
Source/build, the complete targeted Notebook scenario and all thirteen required
Chrome suites pass (exit 0). The complete Notebook/callback graph is 137021 gzip
B. EVD201 records exact evidence, captures, bundle/cold costs and limits. CYC199 remains Active in Evaluate; no acceptance, commit,
merge, push or publication is inferred.

## Confirmed Notebook title block and account corner, 2026-11-14

The maintainer confirms moving title editing into a dedicated content block above
the notes. Header text is now Notebook; the document name remains the browser tab
title. The wrapping native field autosaves existing title metadata locally, keeps
body editors intact and enters the first note with Enter. New/Open keep first-note
focus. The title's IME guards share document-transition protection; no new body
block type or persistence format is introduced. Plain title focus hides rich-text
tools, and returning to a note restores its content toolbar. A Notebook header grid
keeps account controls in the top-right as tools wrap. Saved document/Pod state now
uses check-circle, distinct from the account cloud. The Firefox explicit strong
weight and approved note focus highlight are retained. Native title/IME/long-name/
account/icon checks pass; EVD201 records final verification and manual limits.
Final npm run check passes all 31 test files/both variants, and the full required
Chrome run passes all thirteen suites uninterrupted (exit 0). EVD201 records
precise runs, captures, native Firefox appearance and tooling/manual-review limits.
The complete minified Notebook graph is 137369 gzip B, with no new dependency.
Current cycle companions parse as native Turtle; no fresh SHACL pass is claimed.
CYC199 remains Active in Evaluate, with nothing committed, merged or published.

## Firefox Notebook emphasis correction, 2026-11-14

The maintainer still sees strong markup without visual bold and identifies
Firefox. Firefox 157.0.1 reproduces weight 400 under the editor's inherited 300;
the earlier Chrome-only result at 700 did not cover this appearance gap. Notebook
now sets strong to 700 in its own component CSS. Native Firefox button/Ctrl+B,
text preservation and reload assertions pass, with visibly distinct before/after
captures. The existing Chrome fixture now models relative strong weight in its
reset layer so its visual regression covers this baseline. No new dependency,
font download, shared typography change or permanent Firefox driver framework
is added. EVD201 records the disposable Snap probe's cleanup limits separately
from application assertions. CYC199 remains Active, uncommitted and in Evaluate.

## Notebook contextual block tools, 2026-11-14

The maintainer replaces permanent rich-text header tools with floating-by-default
block tools. CYC199 now owns a separate contextual-toolbar feature and editable
per-content-type definitions, initially rich text. Selection reveals controls
without taking editor focus; Ctrl+Space enters them and Escape returns to editing.
Dock/Float uses the existing header location, with active block/type and current
formatting state determining its controls. File/document/status actions stay in
the header. Docking is transient UI state; the focus highlight, native RDF and
local recovery are retained. No new persisted block kind or dependency is added.

The next review requests first-block focus on opening/New and clarifies Bold fails
on selected existing text. Document transitions now focus the first editor after
locks/dialogs clear. A traced pointer misses Bold because the visible toolbar
moves before activation; hidden-box measurement now allows position and reveal
to bind together. Native Shift+Arrow/button/Ctrl+B checks verify rendered weight
and toggling, alongside opening/New/Recent focus. No font override is introduced.

Final verification passes npm run check (31 source test files and both variants)
and npm run test:browser (all thirteen suites, uninterrupted exit 0). EVD201
records final runs, the first-displayed-block correction, native Bold weight 700,
recovery/picker preservation and budgets. Notebook's complete minified graph is
136681 gzip B; Notebook/Files/callback together are 151007 B. Nothing is committed,
merged, pushed or published.

Evaluation includes native phone/desktop selection, keyboard access, formatting
in both placements, a fixture alternative type, preservation and reflow bounds.
Reset and dismissal transition gaps found by probes are corrected; EVD201 records
superseded failures and the final verification results. Physical mobile/manual
AT and whole-app zoom certification are not claimed. CYC199 remains Active in
Evaluate; no human acceptance or delivery authorization is inferred.

## Notebook preferred file browsing evaluated, 2026-11-14

The maintainer replaces Notebook Open/Save As URL entry with the preferred
file-picker capability and requires new-file creation. CYC199 now invokes the
existing browse capability through the shared presenter and user preferences.
The experimental resource-picker contract adds open/save modes and a suggested
filename; Files browses folders and selects a new destination without placeholder
writes. Notebook owns native RDF creation and conditional saving. Device-only
copies remain available through the clock tool. Save-mode controls derive from
SimplyFlow model options; generic file/container selection remains supported.

Final npm run check and all thirteen Chrome suites pass uninterrupted (exit 0),
including real preferred-picker routing, nested-folder creation, cancellation,
filename/path refusal, a concurrent destination collision, 320px/200% text reflow
and existing capability clients. EVD201 records exact runs, size/transfer data and
the superseded fixture failures. The approved focus highlight is unchanged.
This supersedes the URL-dialog direction and final-suite limitations below.
CYC199 remains Active in Evaluate awaiting human acceptance. Nothing is committed,
merged, pushed or published; broader Preferences extensibility remains deferred.

## Notebook review direction applied, 2026-11-14

CYC199 remains Active on spiral/CYC-20261114-QG24H-199-notebook. The maintainer
corrects the initial incomplete interaction integration, then explicitly directs
Files-style header document/format tools, document-name heading/tab title with
an edit button, no disclosures or structural/selection controls, Ctrl/Cmd+K link
dialog and clickable save-status icons without persistent editor-area messages.
They approve the current subtle focus highlight; preserve it. Open/Save As use
native dialogs and retain local recovery copies alongside explicit Pod URLs.
Shift+arrows/native touch selection and Enter/Delete/Backspace own block editing.

Source/build checks and the final complete Notebook Chrome scenario pass,
including real header activation, dialog focus/cancel, links, local documents,
save conflicts and reload recovery. Phone/desktop images are inspected. The
full browser command terminates with SIGTERM/143 before a suite result; do not
claim a clean final thirteen-suite pass. EVD201 records exact runs and independent
suite follow-up. Manual AT/physical-phone review and broader Preferences
extensibility remain distinct. No human acceptance, commit or delivery authority
is inferred from tests or the focus-highlight approval.

## Preferences extensibility clarification, 2026-11-14

During CYC199 Notebook review, the maintainer specifies that Preferences must
support any app without a hardcoded app list, and app-specific sections must
come from the app rather than Preferences itself. They permit deferring the
refactor to the roadmap. The common/app-specific layout and current narrow
Notebook admission repair do not establish generic app contribution support.
The suite roadmap's "Any app context and app-provided sections" entry retains
the requirement and evaluation criteria for a future cycle. No new cycle or
generic product change is selected; CYC199 remains Active pending review.

## Greenfield API policy, confirmed 2026-11-12

The maintainer confirms that no APIs have consumers outside this project.
Backward compatibility with legacy APIs is not required. Remove obsolete paths
and update in-project callers and tests together; do not retain compatibility
shims, deprecation periods or duplicate machinery for hypothetical consumers.
Choose contract changes for current needs. Standing native RDF/data-preservation
requirements still apply; this policy does not authorize discarding user data.


## Current build-budget policy, 2026-11-09

The maintainer explicitly requests that budget checks never fail builds or
prevent npm run dev startup; warnings are allowed. CYC129/SRC130 record this
prospective change, superseding mandatory build enforcement in earlier entries
and cycle-specific allowances. Complete app graphs including auth callback
remain measured and reported; numerical thresholds are advisory. The dedicated
branch is spiral/CYC-20261109-QG24H-129-budget-warnings. Existing uncommitted
CYC124 account-status work is preserved outside this change. No human acceptance,
commit, merge or publication is inferred.

Intake status: **Complete**

Started: 2026-11-01, at the maintainer's request to read `.spiral-core`
and begin its intake. Every required topic has an explicit disposition.
Human-confirmed complete on: **2026-11-01**, in the intake conversation.
The maintainer answered "yes" to confirmation of the complete frame after
culture, risk-discovery and warning-profile choices were included.

Process source: `.spiral-core/docs/brownfield-intake.md` and
`.spiral-core/prompts/brownfield-intake.md`, inspected at submodule commit
`3c93481336d0e771110a9437c6039df6d7ce078b`.

Repository baseline: `292f753` on local branch `main`. The existing staged
`.gitmodules` change belongs to the maintainer and is outside this intake.

## Required topic dispositions

| Topic | Disposition | Evidence / outstanding question |
| --- | --- | --- |
| Purpose, users/stakeholders, goals | Confirmed by maintainer, 2026-11-01 | Basic suite and ecosystem for productive Solid use; showcase for developers building their own Solid apps. |
| Current posture | Confirmed by maintainer, 2026-11-01 | Exploratory prototype. This does not establish whether any real data is in use. |
| Important outcomes / metrics | Qualitative outcomes confirmed by maintainer; later JavaScript target explicit | Productive Solid use and developers learning/building interoperable apps. Subsequent roadmap adds mobile-first workflows and less than 200 KB gzipped JavaScript per app. |
| Consequential prior decisions / reversibility | Undocumented decisions exist; individual details unknown | Maintainer subsequently identified Muze culture, Weblets work, and thoughts on AI and linked data as influences. Seek relevant rationale during consequential work; do not invent exit costs. |
| Invariants / commitments | Established from current instructions | AGENTS.md supplied by maintainer; constraints below. Additional commitments may emerge in intake. |
| Known / tolerated problems | Unknown; explicitly dispositioned by maintainer | No explicitly tolerated problems identified. Documented limitations below remain unprioritized, not accepted trade-offs. |
| Reliable feedback / reality sources | Confirmed by maintainer | Feedback expands from the maintainer's own use to Muze colleagues, then the Solid community; repository checks provide bounded technical evidence. |
| Knowledge gaps / affinity needs | Dispositioned by maintainer; source collection complete for now | Five Weblets documents retained. Maintainer confirmed these are the last sources to add before continuing intake. Undocumented reasons still require targeted guidance when relevant. |
| Relevant future direction | Governing direction confirmed; no deadlines yet | Broker roadmap governs. Initial post-confirmation assessment places work before Phase 0 exit; candidate findings await maintainer prioritization. |
| Risk-discovery / metric-profile disposition | Dispositioned by maintainer | Three risk lenses adopted. Measure UI/UX and developer experience; uptime is explicitly irrelevant. WPF-HUMAN-001 separately adopted during final frame review. |
| Integration target / pre-merge validation | Dispositioned by maintainer | main is authoritative; maintainer reviews each completed cycle through a PR. Manual validation of the candidate plus latest main is sufficient for now; repeat if main changes. |

Unknown, not relevant, and deliberately deferred are valid answers when
explicitly dispositioned. Pending entries are not treated as answers.

## Purpose, posture and governing direction

The maintainer confirmed on 2026-11-01 that Solid Apps aims to provide a basic
suite of apps and an app ecosystem for people to use Solid productively. It
also serves as a showcase for developers who want to build their own Solid
apps. Both everyday usefulness and developer learning therefore matter.
The maintainer defined user success as productive use of their Solid data
within the limited set of applications defined so far. This is a qualitative
outcome; no numeric threshold or single demonstration task was specified.
Developer success means being able to read the source, understand how the
different stack libraries and ecosystem capabilities are used, and write an
app of their own. Developers may choose different underlying libraries;
ecosystem capabilities must remain available for integration with this suite.

The maintainer confirmed the posture as **exploratory prototype** and selected
the capability-broker roadmap as the governing direction for upcoming work.
This establishes direction, not approval of every proposed protocol detail or
an implementation cycle.

Asked about deadlines, planned migrations or other commitments affecting the
roadmap, the maintainer answered that there are **no deadlines yet**. No other
future commitments have been identified; this does not assert that every
possible migration has been ruled out. Assess the roadmap's current position
from repository evidence after the complete intake frame is confirmed.

The README describes four small browser applications: Launcher, Contacts,
Profile and Files, with shared preferences, local persistence and explicit
Solid synchronization. These capability descriptions are documentation claims;
current user population, deployments and real-data reliance remain unconfirmed.

The designs propose independently useful applications operating on
user-controlled Solid data, with URI-identified capabilities and replaceable,
user-selected providers. The broker roadmap now governs direction; the other
designs retain their stated status. No design is proof that its assumptions
are implemented.

| Design | Document status / intent | Intake disposition |
| --- | --- | --- |
| [Solid Apps suite roadmap](../design/solid-apps-roadmap.md) | Maintainer additions after the launch-context merge: Zett, Notebook, profile/account consistency, mobile/size budget, local-first automatic sync, PWA, deferred collaboration and decentralized catalogs. | Future direction requested 2026-11-01; no new implementation cycle or delivery order selected. Supplements the broker roadmap. |
| [Capability broker](../design/solid-capability-broker-roadmap.md) | Proposal v0.1; cross-origin resource browser and recipient picker, self-hostable broker, persistent provider choice and cold launch. | Governing direction confirmed by maintainer, 2026-11-01. Initial reality assessment finds Phase 0 exit not yet established; characterize launch context and pilot contracts before relying on them. |
| [Semantic clipboard](../design/solid-semantic-clipboard-design.md) | Proposal v0.1; history of references, explicit selection, destination-owned relationships, initially ephemeral. | Future proposal; priority pending. Calendar/task examples are not evidence those apps exist here. |
| [Semantic Open With](../design/solid-semantic-open-with-design.md) | Proposal v0.1; immediate manual actions and bounded RDF inspection, shape recognition separate from validation. | Future proposal; priority pending. |
| [Optional AI](../design/solid-optional-ai-capabilities.md) | Optional providers return reviewable proposals; ordinary functionality survives their removal. Explicit implementation priority: none for now. | Preserve its stated deferral; do not infer authorization to implement. |

Re-read any human-confirmed governing roadmap before choosing later cycles.
Do not silently promote the latest discovery into a new governing direction.

## Established constraints and culture

Source: current maintainer-supplied [AGENTS.md](../AGENTS.md), corroborated by
the README. These are already instructions, not new approval questions.

- SimplyFlow alone renders runtime content; HTML is composed at build time.
  Escape plain text and use item properties for list command values. Native
  lifecycle, focus, file/download and document-setting operations stay direct.
- Native RDF remains authoritative. Preserve unknown terms, multiple values,
  identities and other subjects; refuse unsupported structured edits.
- Contacts and Profile share profile editing; storage policy stays outside
  that view. Preferences follow the profile's `pim:preferencesFile` link.
- File deletion uses a conditional tombstone in the advertised parent-container
  description and retains bytes. Do not substitute HTTP DELETE. Moves are not
  implemented.
- Keep app-specific assumptions here until independent reuse justifies a lower
  library. External dependencies use npm versions. Shared packages remain
  experimental under `@muze-labs`; publication needs a separate review.
- This composition selects oldm-turtle without changing the shared OLDM default;
  the build checks for absence of N3.
- Preserve the original Contacts visual language, app-owned toolbars, Launcher
  navigation and compact shared account/preferences menu.
- Run `npm run check`, plus browser tests for UI changes. Do not commit or
  publish without a request. Other repositories' user work stays outside scope.

AGENTS.md explicitly adopts the repository's Muze architecture philosophy, Muze
engineering culture and maturity policy; library stewardship applies to shared
packages and tooling. The bundled culture profiles were consulted at the
Spiral submodule commit above. This records the inspected copies, not a claim
that their remote main branches were checked.

The maintainer explicitly adopted **WPF-HUMAN-001: Human Impact and Epistemic**
after its separate purpose was explained during frame review. The unchanged
text is retained locally at
[warning-profiles/human-impact-and-epistemic.md](warning-profiles/human-impact-and-epistemic.md),
pinned to the same source repository and submodule commit above. Its
[adoption record](warning-profiles/README.md) states scope, significance gate
and the remaining mechanical Git-provenance step when commits are authorized.
Its seven signals prompt proportionate inspection, not automatic vetoes.

The existing adoption is now explicitly recorded in [culture.md](culture.md),
with the exact inspected source version, named profile identities and their
distinct scopes. This records authority already present in AGENTS.md rather
than requesting adoption again.

Initially asked about past decisions or commitments beyond AGENTS.md and the
broker roadmap, the maintainer answered **Unknown**. Later, while discussing
knowledge gaps, the maintainer clarified that many design decisions exist but
are undocumented. Some follow from Muze culture, some from the maintainer's
Weblets work, and some from thoughts on AI and linked data. This clarification
supersedes any reading of the earlier answer as absence of prior decisions.
Individual reasons and costs of reversing boundaries remain unknown;
investigate them when material to active work rather than reconstructing a
complete history.

## Outcomes and candidate discovery profiles

The three adopted risk-discovery lenses are now collected in the ordinary
Markdown [risk-profile.md](risk-profile.md), with source/version information.
This is distinct from Spiral's optional warning-profile layer. The maintainer
raised culture and risk profiles during final frame review; the separate
bundled warning profile was separately presented and explicitly adopted.

Confirmed user outcome: people can productively use their Solid data within
the scope of the limited set of applications defined so far. Do not expand the
application set merely to make this outcome easier to demonstrate.

Confirmed developer outcome: readable source demonstrates stack library usage
and ecosystem capabilities well enough to build an independent app. Integration
with the suite's capabilities must be possible with different underlying
libraries. Do not make adoption of this suite's implementation stack a
prerequisite for ecosystem interoperability.

The maintainer selected **UI/UX and developer experience** as the measurement
focus. **Uptime is explicitly irrelevant for these browser apps**, not a target
deferred until later. Apply measurement suggestions only where they help assess
the two selected outcomes; do not import a service operations scorecard.

Possible evidence within that focus includes:

- Users complete core tasks, including recoverable failure paths.
- Shared RDF survives edits without loss of unrelated information.
- Independent apps and providers remain usable and replaceable.
- Early interaction demonstrates whether cross-app capabilities are useful.
- Developers can understand the showcase and build an independent Solid app.

No numerical thresholds were specified. Use qualitative UI/UX and developer
experience evidence, initially from the maintainer's own use, with the feedback
progression recorded below. Supported environments remain unestablished; do not
invent a browser/Pod compatibility promise.

| Profile / lens | Disposition | Reason |
| --- | --- | --- |
| `.spiral-core/profiles/risk-discovery/brownfield-general.md` | Adopted, narrowed to existing behavior and dependency assumptions | Maintainer approved initial investigation of regression risks in these areas. |
| `.spiral-core/profiles/risk-discovery/user-facing-interaction.md` | Adopted, focused on usability and failure recovery | Maintainer approved these as initial assessment concerns. |
| Custom RDF preservation, privacy and cross-app authority lens | Adopted | Maintainer approved this lens for initial assessment; examine relevant data and capability boundaries. |
| `.spiral-core/profiles/metrics/exploratory-product.md` | Narrow to explicitly selected UI/UX and developer experience | Assess productive interaction, source readability, learning stack usage and building interoperable apps with independent library choices. |
| `.spiral-core/profiles/metrics/established-service.md` | Exclude as a general scorecard | Uptime is explicitly irrelevant. Relevant UI/UX observations are covered by the selected custom focus. |

## Documented limitations and feedback sources

Asked about problems or limitations deliberately tolerated during the prototype
stage, the maintainer answered **Unknown**. This dispositions the intake topic
without treating any particular limitation as accepted.

The README reports the following limitations. Documentation is not a human
decision to tolerate them; their priority remains unestablished.

- Live-provider sign-in still needs a manual test; browser integration uses a
  mock Pod.
- Local contacts/shortcuts share an origin across WebIDs; changing storage
  location does not migrate existing data.
- Structured vCard values are preserved but not editable; language preferences
  do not translate the English interface.
- File deletion retains bytes; other clients must honor link metadata for
  compatible visibility. Moves, physical cleanup, sharing editors and recursive
  operations are follow-up work.

Available repository feedback includes unit tests and a documented browser
harness. On 2026-11-01, `npm run check` passed: Node reported two passing test
files and the build produced all four apps. Browser tests were not run for this
documentation-only intake. This check is bounded baseline evidence, not the
post-intake reality assessment or proof of live-provider interoperability.

The maintainer established this sequence for usefulness feedback:

1. Initially, the maintainer's own use.
2. Then, colleagues at Muze.
3. Then, the Solid community.

This is a planned progression, not a claim that colleagues or community members
have already tested the suite. Deployed instances, supported Pod/browser
combinations, incidents, manual test results and operational observations have
not yet been established.

After intake confirmation, the maintainer reported successful manual
**connection and authentication with solidcommunity.net**. This is first-hand
human-reported evidence. Browser/version and a detailed test procedure were
not supplied; do not infer broader provider or operation coverage.

## Knowledge and integration gaps

The maintainer reports many undocumented design decisions influenced by Muze
culture, their work on Weblets, and thoughts on AI and linked data. Existing
code and design documents therefore do not contain all relevant intent. Use
the explicitly adopted culture as guidance; do not assume it explains every
project-specific choice. Seek targeted maintainer guidance before relying on
an interpretation that could materially change a consequential decision, and
retain clarified rationale when it will help later work. No complete account
of these decisions is required to finish intake. Supporting sources are being
received one at a time. After supplying five Weblets documents, the maintainer
confirmed that this collection is complete for now and asked to continue intake.
This dispositions the knowledge topic without claiming that all undocumented
design reasoning has been recovered.

### Weblets source: first overview

The maintainer supplied a document titled **Weblets** during intake, identifying
it as the first of several documents they have written on this subject. Its
original creation date and version were not supplied. The text is retained
unchanged at [legacy/weblets-overview.md](legacy/weblets-overview.md), copied
from the conversation attachment `Pasted text.txt` in attachment directory
`a56205a9-ae7e-4c92-97d3-0e2f9aac1d36`. This is background source evidence,
not a newly approved implementation specification.

The source explicitly describes:

- Non-programmers composing custom applications from cooperating web apps.
- Each Weblet remaining a standalone application with its own URL.
- Cross-origin cooperation through a common bus with URI-identified APIs;
  each API defines its own message contract.
- Layout Weblets embedding others, including URL-based drag and drop.
- A component requesting shared services such as file selection from a parent,
  with fallback when no parent or preference exists.
- Components either owning data access or receiving data from a parent and
  sending edits back; these are different persistence responsibilities.
- Discovery and selection by required APIs, with a personalizable catalogue.
- Open questions about iframe costs and linked data versus JSON for core bus
  formats; security considerations are acknowledged but not resolved here.

Intake interpretation: standalone usefulness, URI-identified contracts and
replaceable shared services help explain the direction of the capability
broker. This does not establish that every historical Weblets mechanism belongs
in the current suite. The governing broker roadmap keeps provider windows for
v1 and defers embedding, layout negotiation and an app store. Preserve the
distinction when discussing future designs. The source's historical open
questions and technical claims have not been independently verified or adopted
as present-day architecture decisions.

### Weblets source: Why Weblets?

The maintainer supplied **Why Weblets?** as the second document, directly in
the intake conversation. Its text is retained at
[legacy/why-weblets.md](legacy/why-weblets.md). The introduction refers to
software in 2025; an exact creation date and version were not supplied.

The source motivates Weblets through these concerns and proposed responses:

- Expert-only software development and composition limit who can adapt tools
  to their own needs.
- Applications and centralized data silos act as gatekeepers; Solid Pod
  storage is the proposed default for separating data from applications.
- Reusing libraries still demands costly glue between incompatible designs.
  Weblets propose reusing complete applications, including data access,
  rendering and interaction, through a common communication mechanism.
- APIs have unique URL identities and can be discovered through a fixed API.
  Application contracts still need implementation; shareable bridges could
  translate between otherwise incompatible APIs.
- End users should be able to inspect and alter running Weblet compositions,
  with Smalltalk reflection/introspection cited as an analogy.

Intake interpretation: ecosystem interoperability must address meaningful
contracts and integration effort, in addition to transporting messages.
Framework choice need not be shared by applications. The bridge idea allows
different contracts to coexist without assuming that transport alone makes
their semantics compatible. End-user composition and inspectability provide
longer-term context for the developer showcase and capability ecosystem.

These are the author's motivations and hypotheses, not verified claims that
Weblets eliminate silos or solve reuse. The current broker roadmap remains
the governing direction; this background does not independently authorize
general bridge infrastructure, live code alteration or a composition editor.

### Weblets source: for Solid technical people

The maintainer supplied **weblets for solid technical people** as a third
document directly in the conversation. The text is retained at
[legacy/weblets-for-solid-technical-people.md](legacy/weblets-for-solid-technical-people.md).
Its original creation date and version were not supplied.

This account explicitly adds or clarifies:

- Operational interoperability: independent apps ask one another to perform
  bounded work, above Solid's data, semantics and authorization substrate.
- Private parent-child channels rather than an ambient bus observable by all
  embedded components.
- Connection handshakes advertising provided and requested APIs and available
  services; the parent/root mediates capability discovery and connection.
- Grants scoped to a relationship and specific API, potentially constrained
  by resources, shapes, purpose, duration or user action. Origin alone is not
  sufficient authority; high-risk capabilities require mediation.
- Linked Data-compatible request/result contracts identified by API URIs,
  with inspectable assumptions and support for multiple shape representations.
- Reusable bridges declaring their supported translations, constraints and
  known lossiness.
- A distinction between components performing their own authorized Pod access
  and components receiving scoped data from an authority elsewhere.
- An inspectable runtime graph of components, origins, APIs, grants, data
  sources, vocabulary mappings, transformations and message flows.

Intake interpretation: the earlier term "common bus" must not be taken as
requiring broadcast visibility or ambient authority. This document explicitly
describes private, mediated cooperation. It supplies context for capability
boundaries and inspectability; it does not itself specify a production wire
protocol, prove a security property, or establish that the suite implements
these mechanisms. The governing broker roadmap still sets immediate scope,
including separate provider windows rather than required embedded composition.

### Weblets source: security considerations

The maintainer supplied **Weblet Security Considerations** directly in the
conversation as a fourth source, retained at
[legacy/weblet-security-considerations.md](legacy/weblet-security-considerations.md).
Its original creation date and version were not supplied.

The source identifies message eavesdropping and exfiltration, and inducing a
high-value component to perform unwanted actions. It explores root-mediated
network access, possibly restricted to approved domains; connection consent;
and the tension between containing embedded code and keeping each Weblet
independently usable at its own URL. It also explicitly recognizes the burden
of asking users to approve every connection.

The proposed enforcement mechanisms are exploratory. Claims about browser
support for iframe CSP, meta CSP and generated wrapper documents have not been
verified during intake. If an implementation depends on those claims, check
current authoritative documentation and test the intended confinement boundary.
Do not treat this document as proof that arbitrary embedded content can be
confined by a parent, or that a component declaring itself noncritical makes
its requests safe.

Intake interpretation: privacy and scoped authority concern both which messages
a component can receive and what it can transmit or cause another component to
do. The private-channel account in the preceding source addresses visibility;
this security note adds motivation for controlling network effects and actions.
These documents supply design context, not authorization to exclude Firefox,
change content rendering, add an installation system or impose a confirmation
on every connection. Current AGENTS.md rules and the governing broker roadmap
remain authoritative for the suite.

### Weblets source: security and trust model compared to Solid

The maintainer supplied **weblet security and trust model compared to solid**
as a fifth source through conversation attachment `Pasted text.txt`, attachment
directory `6eeed119-8b1e-476f-b659-7ed864f5f5c4`. Its text is retained unchanged
at [legacy/weblet-security-and-trust-model-compared-to-solid.md](legacy/weblet-security-and-trust-model-compared-to-solid.md).
Its original creation date and version were not supplied.

The central statement is: **Weblets make the relationship the security
object.** The source distinguishes stored-data authorization from operational
authority between live tools. It identifies authority transferred through
composition, semantic confusion and bridge misuse as concerns alongside
eavesdropping and data exfiltration.

The proposed layered model includes browser isolation and origin/source
validation, private channels, grants scoped by requester/provider/operation
and data constraints with duration and revocability, semantic validation and
declared bridge lossiness, user mediation expressed in human consequences,
and inspection of grants and data flows. The aim is narrower, visible,
revocable trust; arbitrary composition is not claimed to be risk-free.

The source also explicitly places AI inside the same authority boundaries:
AI may propose compositions and bridges, request grants and produce inspectable
artifacts, but must not become an ambient superuser. Generated code needs
constrained evaluation before trust. This provides context for the deferred
optional-AI design; it does not bring AI implementation into current scope.

Intake interpretation: a provider's existing Solid access must not silently
become a caller's right to induce any operation it can perform. Data-access
permission and permission to invoke a live capability need distinct reasoning.
These are design intentions, not verified enforcement properties of this suite
or a finalized grant protocol. Revisit concrete enforcement and revocation
semantics when a governed cycle depends on them.

The maintainer's guidance is needed on existing deployments, historical
trade-offs and concrete success criteria. The designs themselves leave
broker identity, launch handshakes, registry/launch metadata, shape contracts
and clipboard lifetime unresolved. Treat these as design questions rather than
established defects or selected implementation tasks.

The maintainer confirmed **`main` as the authoritative integration branch**.
The maintainer confirmed that **each completed cycle is reviewed by them
through a pull request before merging into `main`**. Manual pre-merge
validation is sufficient for now. Handle integration one PR at a time:

- Validate the actual proposed combined result of the candidate and latest
  authoritative `main` immediately before integration.
- Run `npm run check`, plus `npm run test:browser` for UI changes, and Spiral
  integration validation against the current target and candidate.
- Record the results in the PR. If `main` changes before integration, repeat
  validation against the new target rather than relying on stale evidence.
- Preserve causal commits through normal merge history. Human cycle acceptance
  and PR review remain required; validation alone does not authorize merge.

Automated checks and a merge queue were explained as alternatives; a manual
serialized boundary is the selected initial approach. No automated queue is
required by this intake decision.

No `.github` directory was present during initial inspection;
this does not establish remote branch protection or CI settings.

No branch, commit, hook, workflow or remote configuration was changed by intake.

## Open conversation

First answers received on 2026-11-01:

1. Purpose: a basic suite and ecosystem for productive Solid use, also a
   developer showcase for building independent Solid apps.
2. Posture: exploratory prototype.
3. Direction: use the broker roadmap as the governing direction.
4. User success: productive use of their Solid data within the limited set of
   applications defined so far; no more specific task or threshold supplied.
5. Developer success: learn stack usage and ecosystem capabilities by reading
   the source, then build an app; other library choices must still permit
   integration with the suite through its capabilities.
6. Past decisions or commitments beyond AGENTS.md and the broker roadmap:
   explicitly **Unknown**.
7. Problems or limitations deliberately tolerated during the prototype stage:
   explicitly **Unknown**.
8. Usefulness feedback: initially the maintainer's own use, then Muze
   colleagues, then the Solid community.
9. Knowledge gaps: many undocumented decisions draw on Muze culture, the
   maintainer's Weblets work, and thoughts on AI and linked data. Individual
   decisions require targeted guidance when relevant.
10. First Weblets overview supplied and retained as background evidence;
    maintainer offered additional documents to retrieve.
11. Second document, Why Weblets?, supplied and retained: motivations around
    user composition, data independence, complete-application reuse, shareable
    API bridges and inspection/alteration of running compositions.
12. Third document, weblets for solid technical people, supplied and retained:
    operational interoperability, private channels, relationship-scoped grants,
    explicit bridge constraints/lossiness and an inspectable runtime graph.
13. Fourth document, Weblet Security Considerations, supplied and retained:
    threats from snooping, exfiltration and unwanted actions; exploratory
    network confinement and consent approaches with unverified CSP assumptions.
14. Fifth document, weblet security and trust model compared to solid, supplied
    and retained: relationships as security objects, scoped/revocable live
    authority distinct from Pod access, layered enforcement and bounded AI.
15. Maintainer confirmed no more documents to add before continuing intake.
16. Future commitments: no deadlines yet. The broker roadmap remains governing.
17. Initial risk-discovery focus approved: existing behavior/dependency
    assumptions that could cause regressions; usability and failure recovery;
    RDF preservation, privacy and authority between apps. These are lenses for
    investigation, not assertions that defects exist or priorities for fixes.
18. Measurement focus: UI/UX and developer experience. Maintainer explicitly
    rejected uptime as irrelevant for browser apps. No numerical targets were
    supplied; do not treat an operations metric profile as the default.
19. Integration target: maintainer confirmed `main` as authoritative.
20. Review boundary: maintainer reviews each completed cycle through a pull
    request before it merges into `main`.
21. Pre-merge validation: manual validation is sufficient for now, following
    explanation of manual versus automated alternatives. Record checks on the
    proposed combined result with latest main; rerun if main changes. Project
    checks, UI browser tests when applicable, and Spiral integration validation
    form the manual boundary; serialize integration without a required queue.
22. During final frame review the maintainer raised culture and risk profiles.
    Existing culture adoption and approved risk-discovery lenses have been
    made explicit in culture.md and risk-profile.md.
23. Maintainer explicitly approved adding WPF-HUMAN-001, Human Impact and
    Epistemic. The unchanged profile is retained with its exact external source
    version and an adoption record; its existing Turtle descriptor remains in
    the pinned submodule. Exact local
    Git-linked adoption relations await authorized causal commits; no foreign
    Git ancestry or placeholder hashes were invented.
24. Maintainer confirmed the complete project frame, including culture,
    risk-discovery and warning-profile choices. Intake marked Complete.
25. Maintainer reported successful connection and authentication with
    solidcommunity.net and prioritized assessment candidate 1: establish the
    actual launch context. Concrete contract and implementation choices remain
    to be settled from evidence and targeted clarification.
26. Launch-resource clarification: a resource is a file inside a storage Pod;
    prefer its full URL, preserving the option of a fragment on that URL.
    Application-specific resource handling remains to be settled.
27. Launch-WebID clarification: the launcher should always supply its current
    WebID. The maintainer agreed to the Launcher-to-Profile first slice in
    launch-context-proposal.md; execution is tracked by cycle
    CYC-20261101-QG24H-1.
28. During implementation the maintainer clarified that launch opens a new app
    window, preserving Launcher and existing app windows. The broker remains
    the planned live communication mechanism; opener access is not required
    for this launch slice.
29. Cycle CYC-20261101-QG24H-1 implements the Launcher-to-Profile launch proof,
    with project checks, browser checks and Spiral snapshot validation passing.
    Integrated human evaluation was pending at that point; later acceptance
    is recorded below and in the cycle.
30. The maintainer requested optional fragment-query support: with a literal
    `?` inside the app fragment, parse only its suffix and consume it so the
    remaining address is `url#foo`. Preserve encoded question marks and full
    resource URLs. This extends the same active launch-context cycle.
31. The maintainer requested explicit HTTP-query launch mode for server-side
    apps, with user-selectable overrides. Clarified precedence: user override,
    application declaration, then fragment when unset. App declarations and
    user overrides are separate settings; returning to Follow application
    removes only the override. Implemented and verified within the same cycle;
    remote description discovery remains future registry work.
32. The maintainer requested anonymous launching: omit WebID and include
    resource only if specified. Clarified that this choice is saved per launch
    link, allowing different choices for multiple links to the same app. This
    explicitly extends the current-WebID rule. It controls the URL, not the
    receiving app's existing authentication/session state.
33. Local testing refined launch presentation: new tabs are the default, with
    a shared Pod-backed preference to select new windows instead.
34. The maintainer accepted both the Launcher changes and the deferred roadmap
    addition for Pod-synced, user-created workspaces on 2026-11-01. Cycle
    CYC-20261101-QG24H-1 is Accepted; workspace implementation remains deferred.
35. Repository operations: the maintainer explicitly authorized the agent to
    commit changes itself, but prohibited merging. This supersedes the earlier
    no-commit instruction for authorized work; publishing is not authorized.
36. The maintainer merged the accepted launch-context cycle; repository state
    confirmed `main` at `c906322`. They then requested roadmap additions before
    a new cycle: Zett, a cobalt-note-based Notebook, a Profile link on the
    top-right name, immediate name updates across apps, mobile-first design
    with JavaScript below 200 KB gzip, offline operation and automatic sync
    when connectivity returns, explicit PWA support in every app, collaboration
    later, and a simple decentralized app store with multiple catalog URLs.
    Git is a possibility for catalog publication, not a selected requirement.
    This direction is recorded in `design/solid-apps-roadmap.md`; implementation
    remains future work. The update uses a documentation branch without
    opening a new implementation cycle.
37. The maintainer requested that the Muze architecture philosophy be read and
    included in this repository as another engineering culture document. The
    complete parent-directory guide was read and copied unchanged to
    `ARCHITECTURE-PHILOSOPHY.md`; AGENTS.md and `.spiral/culture.md` now reference
    that copy, with source dates and a checksum recorded in the culture index.
    This makes the existing adoption self-contained.
38. The maintainer agreed to a new cross-origin resource-picker cycle: Launcher
    asks an already-open Files app to select a resource, and receives its URL.
    The roadmap/culture documentation was confirmed merged on remote main at
    `4c8b285`. Cycle CYC-20261101-QG24H-2 starts there on its own branch and
    continues the broker roadmap with explicit, manually provisioned scoped
    routing. The result is implemented and automated verification is recorded
    in the cycle; human acceptance is pending. No agent merge is authorized.

39. During evaluation the maintainer questioned the server bottleneck and
    proposed a service worker, then selected Launcher itself as browser-local
    broker and workspace owner. Ordinary opener access is explicitly accepted.
    SRC-20261101-QG24H-8 retains the revised commitment; REQ4 and DES9 replace
    the server architecture for this still-Active cycle. Managed apps close and
    restore with Launcher. State updates remain local; explicit Save & close
    acknowledges a conditional Pod checkpoint before closing. Browser-X saving
    is a bounded best-effort keepalive attempt, not confirmed success. Named
    workspaces and full offline/PWA/app-data sync remain future work.

Conversation/documentation language: **English**, explicitly requested by the
maintainer. Conversation preference: ask **one question at a time** until intake is
finished. Persist answers and continue through the remaining topics without
presenting a bundled questionnaire.

Required intake topics and the additional warning-profile decision have
explicit dispositions and the maintainer confirmed the complete frame.
Next determine the roadmap's actual implementation position and compare the
confirmed UI/UX, developer experience and risk frame with evidence. Present
candidate findings for human prioritization before selecting a development
cycle. Intake completion does not imply acceptance of those findings or
authorization of a product implementation cycle.

## Initial reality assessment

The [initial assessment](reality-assessment.md) compares the confirmed frame
with code, documentation, the passing browser suite and a disposable launch
probe. It places the governing roadmap before Phase 0 exit and presents three
unprioritized candidates: establish the actual launch context, obtain
live-provider connection evidence, and collect UI/UX and developer-experience
observations. The maintainer subsequently reported successful connection and
authentication with solidcommunity.net and selected the launch-context
candidate. UI/UX/developer observations remain unprioritized; the concrete
launch-contract cycle is being formed. Intake remains Complete.

## Intake boundary

This is intake setup, not a normal development cycle. Repository documentation
is evidence for a proposed frame, not proof of current runtime behavior or
human acceptance of future designs. After all topics are dispositioned and
the maintainer confirms the frame, assess reality and present candidate risks
for human prioritization before choosing a development cycle.

## Managed workspace evaluation correction

The maintainer recovered a Pod-conflict error after Save & close appeared inert.
FBK11 traces the missing recovery path; DES9 and IMP6 now provide retained status,
review of local/Pod versions and explicit conditional resolution. EVD12 verifies
reload recovery and newer-remote-version refusal. The original differing Pod
version's cause is unknown, and choosing the maintainer's version remains their
UI decision. The active cycle has not been accepted or merged.

The next maintainer evaluation reported an app checkpoint timeout (FBK13).
IMP6 now separates ready/restoring state, allows ten seconds, identifies failed
apps and reconnects current-client ports without replaying saved state over live
drafts. EVD14 verifies slow capture, stale-port recovery and failure preservation.
Existing open tabs may require reload to use the correction. Actual user-case
attribution and human acceptance remain pending in the same Active cycle.

FBK15 adds decisive provider response evidence: CSS PUT 205 omits ETag while
its corrected authorized GET 200 returns and exposes a strong ETag. IMP6 now
separates acknowledged saves from next-write validator acquisition and persists
a target-scoped baseline. EVD16 verifies the exact pattern throughout the browser
fixture, without accessing the user's Pod. Human acceptance remains pending.

## Mandatory native Turtle rule, 2026-11-01

The maintainer initially forbade writing JSON inside any Turtle string, then
explicitly authorized only the narrow experimental app-owned exception below.
Turtle remains the native persistence format for Solid Apps.
Use native RDF statements, terms and typed scalar values, including for workspace
state, local caches, baselines, fixtures and migrations. If an appropriate native
representation cannot be found, explain the concrete issue and resolve it with
the maintainer before writing. No general rdf:JSON exception is allowed. The source
is SRC-20261101-QG24H-17; AGENTS.md and culture.md now retain this hard rule.

At that instruction, workspace persistence violated the rule in both Pod
snapshots and the local cache/baseline. DEF18 retained that known noncompliance
as a condition of the earlier cycle acceptance. SRC24 subsequently authorizes
its correction without migration because nothing has been released. DES25 and
the current IMP6 now use native workspace/app state and baseline graphs. A new
native cache leaves development records untouched; old-format Pod targets are
refused rather than copied or silently overwritten. Fixtures now use native RDF
and the full application/browser checks are available again. Historical
acceptance does not pre-accept this new correction or authorize merging it.

The maintainer also explicitly permits a separate app-owned opaque state string
for app-specific state that is not linked data. The workspace/broker must preserve
that value without interpreting it; the main state remains native linked data.
SRC17 retains the instructions and explicit exception: this optional app-owned
field may experimentally contain JSON, solely to test interoperability. The
maintainer considers that ugly and expects others to object. This is not a
preferred persistence pattern and does not exempt main state, whole-workspace
snapshots or baselines. No runtime encoding change or migration is implemented
by the documentation update.


## Cycle acceptance with an open native RDF issue

On 2026-11-01 the maintainer explicitly accepted CYC-20261101-QG24H-2 provided
the native RDF correction is kept. DEF-20261101-QG24H-18 is retained as Open;
ACC-20261101-QG24H-19 records the acceptance and known gap. That snapshot was accepted,
with no claim that the format has been corrected or the native Turtle rule waived.
The starter page remains deferred. A subsequent request for file-selector test
instructions does not establish a manual picker result; automated coverage is
retained in EVD16. No merge, publication or next cycle is authorized here.


The maintainer's subsequent manual picker check found that routing works but
Files is not focused. They explicitly keep focus and built-in on-demand Files
startup in CYC2. FBK20 records the reproduction and scoped revision; current
cycle status is Active again, while ACC19 preserves the earlier acceptance.
Provider registry work remains later and DEF18 remains Open. Verification of
this routing/UI correction must avoid the known JSON-in-Turtle serializer.

IMP6 now provides the scoped one-click Files flow (implementation 2167765).
EVD21 verifies cold/warm provider activation and selection/cancel routing through
isolated fixtures that do not invoke the forbidden persistence encoder. Return
focus to Launcher is requested but browser-dependent; Chrome headless refused it,
so the UI includes manual-return guidance. Full persistence suites remain pending
native RDF fixture correction under DEF18. CYC2 stays Active for renewed human
evaluation; prior ACC19, the open RDF issue and deferred starter page are retained.


## Native RDF correction in the continued cycle

The maintainer subsequently verified the picker-return/auth-popup correction,
then requested implementing DEF18. SRC24 explicitly removes migration because
the prototype is unreleased. DES25/current IMP6 use native workspace/app state,
local cache and acknowledged-baseline graphs. Old development cache records are
left alone; old-format Pod targets are refused and require a fresh URL. Native
unknown statements, identities, state isolation and the optional opaque string
are preserved, including during conflict and save-timing failures. Full check
and browser suites now run on native fixtures. DEF18 is fixed on the branch;
CYC2 remains Active for renewed evaluation, without merge or publication.


## Unknown-predicate default and existing workspace recovery

SRC27 supersedes the fresh-URL workaround. The maintainer confirms ignoring
unknown predicates on read and preserving them on write as the linked-data
default. They explicitly authorize discarding the retired apps:snapshot at the
current workspace root on an explicit conditional native save. Readers ignore
its value without importing it, other unknown RDF stays intact, and background
close cannot perform this one-time discard. Reload Launcher and use Save to Pod
at the existing URL; no Preferences change is needed. The no-JSON-in-Turtle rule
remains in force, with only the existing opaque app-owned string experiment.


## Unordered product roadmap additions after PR #3

SRC31 records the maintainer's next-cycle input without selecting or starting a
cycle. The suite roadmap now includes fewer avoidable 401 challenges (Metro force
authorization/protected-origin learning to evaluate), account-name opening/reusing
the Profile editor, common versus current-app preferences, multiple workspace
creation/selection, a sparse shortcut dashboard, a suggested add-shortcut dialog,
and a static Turtle catalog index plus per-app manifests including stable external
Solid apps without requiring ecosystem APIs. Existing Theme/Text size controls
are retained as common preferences; storage belongs to the app-specific section.

The maintainer explicitly confirms that closing Launcher still closes managed
apps. Only Launcher logout additionally closes the whole workspace; child-app
logout does not. The dashboard is interpreted as Launcher home, seeded only with
Files links for every profile-advertised storage root. The list is unordered;
these refinements do not reorder broker phases or implement an app store now.
Third-party curation/availability and exact auth policy remain future-cycle work.

The maintainer also confirms that the account-name Profile action reuses an open
editor, or follows the existing tabs/windows preference when opening one. The
roadmap's presentation question is resolved; no special forced-window override
is planned for this action.


The maintainer's confirmed PR #3 merge is recorded in ACC32. CYC2 is now Accepted
in current metadata; this post-merge documentation reconciliation does not claim
that acceptance/integration validation was recorded before the merge. EVD30's
intermittent combined-browser readiness failures remain unresolved evidence.
The documentation branch does not itself start another cycle or perform a merge.


## Current refactor cycle, 2026-11-07

Preferences CYC33 and shared/minified bundles CYC34 are Accepted and merged;
main was 45cf58e at the start of this interaction. After roadmap/risk review,
the maintainer selects consistent stack usage and the moldable design as the
next suite-wide refactor. They explicitly direct applying poef/solid-apps' already
visible pattern across all apps/packages, without a separate proof/pilot gate.
CYC-20261107-QG24H-37 is Active on its matching branch. SRC38/DES39/IMP40/EVD41
retain scope, implementation and verification. The IDE and unrelated broker/
workspace/auth feature changes remain deferred. New policy clarifies using jaqt
with SimplyFlow models where it simplifies the code. Existing library contracts,
RDF preservation, tests and human acceptance requirements remain in force.
No acceptance, commit, merge or publication is inferred from implementation.


## Moldable suite cycle accepted, 2026-11-07

The maintainer explicitly accepts CYC-20261107-QG24H-37 and authorizes marking,
committing, merging to main and pushing it. ACC-20261107-QG24H-48 records this
closure, superseding the Active/pending state above. For this cycle, that direct
instruction replaces the usual PR route; pre-merge validation still applies.
The accepted implementation/evidence is 24e48e4d0adc33d3bc3a87b5a57fa5eee0b193fc.
Runtime template composition remains a recorded future investigation, with
build-time expansion sufficient for now. No next cycle or IDE implementation
is selected. No product changes follow the final passing EVD47 checks.


## MVP UI roadmap addition, 2026-11-07

After accepting and merging CYC37, the maintainer requests an MVP UI closer to
poef/solid-apps, removal of testing-oriented interface elements, and more shared
design components such as dialogs and dropdown menus. The suite roadmap records
this future work and requires reading https://lawsofux.com/llms.txt during its
design/implementation. That resource was retrieved and read for this update.
No cycle, control-removal list or delivery priority is selected. This change is
documentation only and does not extend the accepted refactor cycle.


## Readability for people altering their apps, 2026-11-07

The maintainer clarifies the ultimate goal: apps should be easy to alter using
the moldable IDE, including by people without a professional programming
background. They explicitly ask for self-explanatory code and avoidance of clever
programming tricks. AGENTS.md, the moldable design and suite roadmap now record
this as an app-authoring requirement today. Prefer descriptive names and clear
steps/effects; use existing library APIs without adding unnecessary indirection.
This documentation update does not start a refactor or new implementation cycle.


## Second-stage direction: virtual company, 2026-11-07

The maintainer requests a second roadmap stage after the current work, centered
on a "virtual company": Solid apps that help people come together and form a
temporary collaboration to get work done. The explicitly non-exhaustive
capability list includes project management, CRM, documentation / knowledge base,
forms, chat and collaboration. The maintainer clarifies collaboration as live
propagation of shared-data changes between participants, with the corresponding
views updating, rather than collaborative text editing. The suite roadmap
records this outcome and stage order without selecting a delivery mechanism,
app boundaries, architecture or dates. Multi-user collaboration belongs to the
second stage; current same-user sync/account consistency work remains in scope.
No implementation cycle is selected by this documentation-only update.


## Active UI/capability cycle, 2026-11-07

The maintainer confirms the MVP UI work, specifying common dropdown, dialog and
list/details design components, clear menu highlighting, visible dialog footer
actions and prefixed globally visible names. They then propose using capabilities
with a dialog/iframe host, making profile editing another capability, and confirm:
"Agreed, lets see if we can make it work." This supersedes the earlier own-profile
new-tab preference and scoped embedding deferral. CYC49/SRC50/DES51 retain that
commitment on spiral/CYC-20261107-QG24H-49-capability-dialog-ui, from main 7fabcc1.
The existing uncommitted assessment update is retained on this branch.

The cycle uses a shared private solid-design package based on the-ds, keeps
SimplyFlow rendering and provider-owned Metro/native RDF writes, and adds scoped
transient provider connections through Launcher. Profile editing and Files
selection use the dialog, with a tab continuation when framing fails. No general
registry, recipient capability, stage-two collaboration, auth-policy rewrite or
live IDE is included. Runtime composition remains separately deferred. IMP52/EVD53
will retain final implementation/evaluation; human acceptance remains pending.
No commit, merge or push is authorized by this implementation instruction.


## UI/capability cycle acceptance, 2026-11-07

The maintainer accepts the integrated CYC49 result: "Very happy with that. Mark
it accepted, commit and merge it to main! :)" ACC66 records this acceptance and
exact implementation/evidence references. CYC49 is now Accepted, superseding the
Active/pending state above. The request authorizes a direct local main merge for
this cycle instead of the normal PR route. No push or package publication is
requested. EVD65 retains the final checks and earlier failures/limits.

The accepted result includes provider-owned Profile/Files dialog tasks and tab
continuation, shared design components, accessible menus/toasts, stable loading,
provider readiness and 300ms content/dialog transitions with reduced motion.
Native RDF, conditional writes and guarded draft/save close behavior remain.
Session-renewal authorization and its recovery UI are retained future roadmap
work, as are named workspaces, registry/recipient work, automatic sync/PWA,
runtime composition/live IDE and stage-two collaboration.


## Session renewal/recovery cycle, 2026-11-07

After CYC49 acceptance, the maintainer explicitly selects session renewal and
recovery, then confirms "Yes, use refresh-first recovery" following the current
behavior/gap checkpoint. CYC-20261107-QG24H-67 is Active on its matching isolated
branch. SRC68/DES69/IMP70/EVD71 record the selection, confirmed boundary,
implementation and evidence. No commit, merge, push or publication is requested.

Keep Metro responsible for tokens, silent refresh, discovery, OIDC/DPoP and HTTP.
The suite requests supported offline authorization with consent, supplies shared
sign-in recovery, and retains drafts/conditional saves. Narrow bridges cover
structured refresh rejection, lazy authorization parameters and request-scoped
cancellation. Same-origin renewal updates waiting apps without replacing drafts.
Hidden-iframe authentication and broader account/logout ownership remain later.
Synthetic provider checks do not establish live refresh-token issuance, and
human acceptance remains pending. Previous cycle acceptance does not accept this
implementation. Original app/Preferences UI roadmap additions are preserved.


## Session recovery cycle accepted, 2026-11-07

The maintainer explicitly says: "You can mark this cycle as accepted, commit and
merge to main and push." ACC72 records acceptance of CYC67 implementation and
evidence at be9c1261a7e49177512e84bc9e6d5e019ee1fbb3. CYC67 is Accepted,
superseding the Active/pending statements above. This authorizes direct local
main integration instead of a PR, and pushing main; it does not request package
publication. Product code remains at the final passing check/browser snapshot.

The accepted work includes refresh-first recovery, preserved drafts/conditional
saves and cancellation, shared authorization updates and animated shared toasts.
Live recovery was confirmed by the maintainer; refresh-token issuance itself is
not proven. The reported Preferences ETag/repeated-save failure and unexplained
prefs.ttl URL, and a shared form visual language, are retained future roadmap
work. They are not fixed or waived by accepting this cycle. Hidden-iframe sign-in,
broader account ownership/logout and the remaining app UI work stay deferred.


## Solid Workbench naming and onboarding direction, 2026-11-07

After accepting/merging/pushing CYC67, the maintainer reports renaming the GitHub
repository to solid-workbench. They request "Solid Workbench" as the Launcher's
name and solid-workbench as the local directory name. CYC73 is Active on
spiral/CYC-20261107-QG24H-73-solid-workbench-name for this small display/checkout
rename, with direct maintainer intent as its confirmed goal. IMP74/EVD75 retain
execution and verification. Existing URLs, persisted/package IDs and historical
Spiral artifacts remain stable. No commit, merge or push is requested here.

The maintainer also reaffirms multiple workspace support and user switching,
already present in the suite roadmap. On app/Workbench startup, unsigned-in users
should receive a sign-in/sign-up style dialog. Sign-up must be designed first
around a decentralized system, including provider/account/data choices. These
are roadmap additions only; the rename does not implement them or silently
replace local-only/anonymous flows. Their concrete interaction design remains
future work.


The maintainer's CYC73 feedback revises the app URL to /workbench/ as well as
its display name. They explicitly decline backwards compatibility and can
remove their old workspace.ttl themselves. Generate no /launcher/ alias and
remove only the retired build output; do not touch Pod data. The roadmap also
records shorter swb-/swb_ suite-owned UI prefixes, with actual collision-based
qualifiers and a later coordinated refactor rather than a mass rename now.


## Solid Workbench naming accepted, 2026-11-07

The maintainer confirms "Works fine, commit, merge and push". ACC76 records
acceptance of CYC73 implementation/evidence at
7a3e660b58c64d51e9bc9d4c01467f397e6ad1b8. CYC73 is Accepted, superseding its
Active/pending state above. The request authorizes direct normal main integration
instead of a PR and pushing main; no package publication is requested.

The accepted name and canonical route are Solid Workbench and /workbench/.
The old generated /launcher/ entry is removed without compatibility or Pod-data
migration, as explicitly requested. Origin and local checkout use solid-workbench.
Workspace switching, startup sign-in/sign-up with decentralized signup design
first, and swb-/swb_ UI prefix refactoring are recorded future roadmap work.
No new implementation cycle or delivery order is selected by this acceptance.


## Standing feature guardrails confirmed, 2026-11-07

The maintainer proposes avoiding feature-heavy apps in favor of focused apps,
considering local-first/mobile-first for every feature, declining features whose
core task cannot be made accessible, and keeping the download for meaningful
interaction small enough for slow connections. After discussing concrete checks,
they explicitly answer "agreed".

AGENTS.md, the suite roadmap and moldable design now record those constraints,
including the existing readability requirement. Each cycle briefly states and
evaluates app boundaries, offline/recovery behavior, phone interaction, accessible
interaction and download impact. The existing complete-graph limit below 200000
bytes of gzipped JavaScript per app remains a ceiling, not a target; first-use
assessment also covers other assets, required requests and usable core tasks on
a cold cache. No new numeric total-transfer/time limit is invented.

This documentation-only agreement selects no implementation cycle and does not
claim existing apps already satisfy full offline, accessibility or first-use
performance requirements. No product code, tests, build configuration or budget
enforcement is changed. No commit, merge or push is requested.


## Preferences save recovery selected, 2026-11-07

The maintainer confirms the proposed reliable Preferences cycle: "Ok, lets do
that." CYC-20261107-QG24H-77 is Active on its matching dedicated branch from
accepted main 71d2737d5e7203188f503b50d184d606556f2c8f. DES78 records the confirmed
save/recovery intent and actual-API probes; IMP79/EVD80 retain implementation
and evaluation. This continues the Preferences reliability roadmap item.

The implementation distinguishes acknowledged writes from acquiring the next
ETag, reacquires a missing strong validator only after whole-RDF comparison,
keeps conditional writes, and preserves unknown native RDF in Preferences.
The dialog retains choices through failed requests and offers explicit Pod
review/restore of user edits. It removes the bare source URL. Existing session
renewal/recovery remains reused. No dependency, automatic sync, full offline
startup or reload-persistent Preferences draft cache is added. Those local-first
limitations remain explicit; wider forms styling is a separate roadmap item.
Human acceptance, commit, merge and push have not been requested for CYC77.


## Preferences saving and recovery accepted, 2026-11-07

The maintainer confirms saving twice in succession and working toasts, explicitly
accepts CYC77, and requests commit, merge and push. ACC81 records acceptance of
IMP79 at 6dcbb5ab117d29731aaedafa3aa4056b20ffd1e7 and EVD80 at
0fbe7861d62f76b636e9a883436945090e5aab7e. This supersedes earlier pending and
no-commit entries; normal direct main integration and push are authorized. No
package publication or new cycle is requested. The guardrail documentation is
included; the unrelated untracked Moldable-Solid-Apps(3).md is preserved outside
the commits. Reload-persistent Preferences drafts, full offline startup, automatic
sync and wider forms design remain future work; accepted fixtures do not establish
live-provider internals or a screen-reader user study.


## Dependable action replacement selected, 2026-11-07

After the roadmap/review analysis and a reproduced installed-action-proxy gap,
the maintainer answers "agreed" to the recommended current-action cycle. CYC82
is Active on spiral/CYC-20261107-QG24H-82-current-action-dispatch, mechanically
verified from accepted main 473dda5ee37811ec232db575009f55c3f5799819. DES83/IMP84/
EVD85 retain the confirmed goal, design, implementation and verification.

Reconcile relevant design expectations, make existing widget/host/callback/event
connections invoke current effective actions, and test restoration with data and
cleanup intact. Use the mutable public SimplyFlow action table and limited
invocation-time forwarders; source metadata remains separate from applying a
runtime definition. No library/dependency change or second runtime is needed.
The IDE personal-layer manager, persistent overrides, live templates, automatic
model recomputation, CSS ownership and lower-level lifecycle binding remain
future work. This continues stage-one moldability and defers broker progression
for this cycle. Pending roadmap/review documentation is preserved; the unrelated
untracked Moldable-Solid-Apps(3).md stays untouched. No acceptance, commit, merge,
push or publication is authorized by the cycle selection.


## Dependable action replacement accepted, 2026-11-07

The maintainer answers "accepted" after the CYC82 result, tests and manual review
steps are presented. ACC86 records acceptance of the current evaluated working
tree described by DES83/IMP84/EVD85; CYC82 is Accepted. Earlier Active/pending
statements are superseded. No claim is made that particular manual review steps
were performed, and no commit, merge, push, publication or next cycle is requested.
The recorded IDE/CSS/lifecycle ownership/model/template/persistence follow-ups and
shared Preferences propagation remain future work.


## Current-action cycle delivery authorized

After accepting CYC82, the maintainer explicitly requests commit, merge and push,
then a next-cycle suggestion. ACC86 links implementation
280632b2019b255acab46f0f0f06d605a479e7d8 and evidence
fdff81b5dd6aa19d11b8812c69dd89c9219327b9. Normal direct main integration and push
are now authorized, superseding acceptance-only restrictions. No publication,
history rewrite or new implementation cycle is selected. The proposed next step
is component-owned styles following the review, subject to style-update API and
bundle-cost investigation; shared Preferences propagation remains the immediate
user-facing alternative. See the next-cycle assessment for scope and limits.


## Style ownership cycle selected and API gap investigated, 2026-11-07

The maintainer answers "agreed" to moldable style ownership. CYC87 is Active on
spiral/CYC-20261107-QG24H-87-moldable-style-ownership from accepted main
a4422ec5de08c823cf6b2831aee9d383ae191733; the branch was mechanically checked.
The unrelated untracked design/Moldable-Solid-Apps(3).md is preserved.

DES88/EVD90 record current installed/published APIs, the real built-app style
mutation probe, a source ownership map and cascade/budget constraints. The full
CSS is already exposed as suiteAppearance and embedded in JS, as well as copied
to apps.css; source ownership needs splitting, not inventing metadata availability.
SimplyFlow app 0.10.3 (current npm version; facade 0.10.4) installs styles only at
construction. Mutating named source changes neither the installed style nor
computed appearance. Lower-library live support versus source-only migration
with explicit deferral is a pending scope choice. No app-owned renderer, external
repository edit, dependency change or release is inferred. Product code remains
unchanged while required clarification is pending; no acceptance/commit/merge/
push/publication is authorized by the cycle selection.


## Style element linking resolves the ownership cycle's API question

The maintainer clarifies: "SimplyFlow also add style elements with an id linked
to each named style. So the IDE can easily find the linked style element and
update that as well." This supersedes the earlier library-support-first framing:
CYC87 proceeds with existing SimplyFlow style installation and its named element
IDs. The future IDE coordinates source overrides and those elements; this cycle
adds no app-owned updater, new library API, dependency or publication.

Feature-owned CSS is split into named styles with authored source origins; shared
foundation/control/layout rules remain in shared components. The coarse CSS file
and duplicate apps.css link/copy are removed while the external the-ds sheet
remains. Browser checks simulate IDE source/element editing and in-place removal,
keep component originals and unsaved drafts, and compare loaded cascade/layout
against the pre-refactor workflows. Broader forms redesign, mass prefix renaming,
actual IDE UI/persistence and lifecycle ownership remain future work. Human
acceptance, commits and integration remain pending.


## Feature-owned styles accepted, 2026-11-07

The maintainer explicitly requests "accepted, commit, merge and push please".
ACC91 records acceptance of CYC87, implementation e26e6570b77df9dda2cba47d314bf124ffb1dd1d
and evidence c773d7e29ce9c2c8591c76474ef39cb4d87f701d. CYC87 is Accepted, superseding
earlier Active/pending statements. Normal direct main integration and push are
authorized; no package publication, rewritten history or next cycle is requested.
The existing style-ID mechanism, named feature ownership and checked layouts/data
are accepted. The documented workspace timing concern remains unresolved; the
final pass does not erase its evidence. The unrelated untracked design copy is
left untouched.


## Lifecycle ownership cycle: design first, 2026-11-08

The maintainer agrees to the lifecycle-ownership recommendation and explicitly
requests design and discussion before implementation, as part of the same cycle.
CYC-20261108-QG24H-92 is Active on its mechanically verified matching branch from
main fd7a6e6b943c1d862110107bb0353ba91bd3d3c6. SRC93 retains the instruction;
DES94 proposes the library-owned binding contract and first migration boundary.
Its API, activation semantics and lower-library scope remain for discussion.
No product/dependency change, external library edit/release, commit, merge or
push is authorized by this design phase. Preserve the pending assessment and
unrelated untracked design copy. This continues stage-one moldability; further
broker progression and stage-two documents/signing work remain later.


## CYC92 design clarification: separate event package, 2026-11-08

The maintainer selects an events section supported by a separate experimental
package injected into Workbench's SimplyFlow composition. Integrating it into
SimplyFlow core is deferred until it proves useful. SRC95 retains the decision;
DES94 now proposes a private workspace package with explicit installation and
package-owned activation/disposal. This supersedes the upstream-first design
option. API details remain in discussion; no implementation, publication or
external repository changes have started.


## CYC92 implemented and ready for evaluation, 2026-11-08

After choosing the package boundary and custom EventTarget/subscription support,
the maintainer confirms “Ok, lets try this design” (SRC96). This supersedes the
earlier design-only restriction. IMP97 implements the private experimental
simplyflow-events package and four Workbench/account event migrations; EVD98
records final passing checks, all five Chrome suites, custom-source/lifecycle
contracts and measured costs. No core SimplyFlow or external version change.
The actual branch matches CYC92. Human acceptance remains pending; no commit,
merge, push or publication is authorized. Previously retained workspace timing,
full offline/reload-draft, account ownership and IDE follow-ups remain future work.


## Lifecycle event extension accepted, 2026-11-08

The maintainer requests “accepted, commit, merge and push please”. ACC99 records
acceptance of CYC92, IMP97 at 08c7eaf78c109dadccb31a1f9d1364ae7a070003 and EVD98
at 8988e5f753461c23fb9bfdc8062d2dd672057a04. CYC92 is Accepted, superseding earlier
Active/pending/no-commit statements. Normal direct main integration instead of a
PR and pushing main are authorized; package publication, core integration and a
new implementation cycle are not requested. Existing limits/failures remain in
evidence, including narrow download headroom and the unresolved workspace timing
concern. No product change follows the final passing evaluation snapshot.


## Launcher target UI before readability refactor, 2026-11-08

After CYC92 integration, the maintainer corrects the proposed next-cycle example:
workspace status is diagnostic/debug information, and the actual eventual
Launcher UI needs a clear design before refactoring it. The readability-first
recommendation is superseded. The assessment/roadmap retain the sparse everyday
home direction and distinguish technical diagnostics from necessary user-facing
save/permissions/recovery flows. No new cycle or implementation is selected;
a debug panel is a design possibility, not an approved implementation.


## Workspace home-screen discussion; cycle choice open, 2026-11-08

The maintainer explicitly asks to leave the cycle decision open. Their direction
is a desktop/phone-like Launcher, manifest-provided recognizable icons that users
can change, named workspaces with their own launcher/icons and editable title,
and a default Solid Workbench workspace for new users with Files shortcuts to
defined storage endpoints. They suggest a workspace list in the Launcher's
dropdown, revisiting the earlier Preferences-only placement; placement is still
a proposal. An app-store entry comes later. Startup widgets inspired by Windows
8 Metro are a stretch goal outside the MVP.

Work, Private and interest-based workspaces may have their own contacts, storage,
preferences and apps. Whether these contexts share identity/default settings,
how app data contexts are selected and what happens to open apps on a switch
remain open. Do not silently choose separate WebIDs, copied datasets, simultaneous
workspace operation or a widget execution/authority model. The suite roadmap
retains this direction and distinguishes proposals from settled constraints.
No cycle, implementation, commit, merge or publication is requested here.


## One selected WebID and workspace switch lifecycle confirmed, 2026-11-08

The maintainer clarifies: “A user should have just one WebID, we need to design
around that assumption. If you have multiple WebID's the system should still
work, but you select just one at a time.” They also confirm that switching
workspace closes the current apps and restores the new workspace's apps.

This settles the two open questions in the preceding home-screen discussion.
Design for one selected identity across its workspace contexts; account selection
is separate from workspace switching. Do not default Work/Private contexts to
different WebIDs or simultaneous active app sets. Preserve owner identity and
recoverable state; checkpoint/close/restore failure ordering remains to design.
Shared settings versus workspace overrides, per-app data contexts, manifest/icon
handling and final menu layout remain open. Cycle selection is still explicitly
open; no implementation, commit, merge or publication is requested.


## Address books, workspace storage and preferences clarified, 2026-11-08

The maintainer confirms multiple selected address books per workspace, with a
default book and reuse across workspaces. Share should open a Contacts-owned
picker like Files selection, initially showing this workspace's default book
and allowing another book. Accessing a book from another workspace inside that
picker is tentative and needs careful design; do not infer an actual active
Workbench switch that closes the requesting app. Recipient selection/sharing
remain future work and no broker phases are reordered.

Profile-discovered endpoints supply the base storage set; workspaces may add
private endpoints without publishing them in the public profile. Shared
preferences stay shared, while app-specific preferences can be workspace-linked.
This rejects the earlier proposed per-workspace common-appearance overrides.
Native linked preferences remain authoritative; representation and standalone-app
fallback are still to design. The suite roadmap records settled direction and
open choices. Cycle selection remains open; no implementation/commit is requested.


## Contacts browsing and explicit search scope confirmed, 2026-11-08

The maintainer answers “yes” to picker-local browsing of another workspace's
address books while leaving the active Workbench workspace unchanged. This
supersedes the tentative status above. For ordinary Contacts they specify:
“show default only, allow switching, have an explicit search across all address
book option, and search across all workspaces as well”.

The normal initial view is the workspace's default book. Switching books and
broader searches are explicit choices. The roadmap distinguishes current-book,
all-books-in-workspace and all-workspaces scopes under the selected WebID;
source labelling, deduplication and incomplete/offline results remain to design.
These choices do not select a cycle or authorize implementation/commit.


## Workspace defaults and management placement clarified, 2026-11-08

The maintainer chooses reusing an existing default address book for a new
workspace, creating one only when none exists. They ask whether this is already
how it works. Read-only code inspection finds Contacts opens one local collection;
explicit Sync attaches it to configured contactsResource or the conventional
apps/solid-apps/contacts.ttl under the first profile storage root. Multiple-book
discovery and workspace initialization are not implemented; do not claim that
finding/creating a default across books already exists.

The maintainer specifies workspace creation and deletion in Workbench-specific
Preferences, with only available-workspace switching entries added to the
Launcher dropdown. This settles the prior menu-placement question. The shared
account menu keeps its existing role. Deletion data retention, active/last
workspace behavior and default-book discovery/creation details remain to design.
Cycle selection remains open; no product implementation or commit is requested.


## Workspace deletion retains linked data, 2026-11-08

The maintainer answers “Yes” to deleting only the workspace's launcher,
shortcuts and workspace-specific settings while retaining address books, files
and other linked data. Shared/referenced datasets must not be deleted as a
consequence of workspace deletion. Active/last-workspace handling and protection
of recoverable drafts remain to design. This is product-direction clarification,
not implementation or a selected cycle.


## Protected default workspace and missing-resource recovery, 2026-11-08

The maintainer specifies that the default workspace cannot be deleted through
our UI. If someone deletes it directly in storage, revert to initial-load
behavior and create a new default workspace. This settles last-workspace
availability through a protected default, without claiming storage-level
protection. Use established initial launcher/default-address-book behavior;
retain linked data. Stable default identity, positive missing-resource evidence,
offline/auth-failure recovery and deletion of an active non-default workspace
remain design details. Do not infer deletion from an unsuccessful read. No
cycle or implementation is selected by this clarification.


## Active workspace protected from UI deletion, 2026-11-08

The maintainer says: “Lets make it impossible to delete the current active
workspace as well, that avoids the whole problem.” Only inactive, non-default
workspaces may be deleted through our UI. Users first switch away using the
normal preservation/close/restore flow; deletion itself does not switch the
workspace. This settles the active-workspace deletion question above. Linked
data remains intact, the default remains protected, and confirmed external
default deletion still invokes initial setup. No cycle or implementation is
selected; details of recoverable inactive drafts remain for design.


## Workspace foundation selected and temporary budget allowance, 2026-11-08

The maintainer authorizes starting the cycle and selects workspace/Launcher
foundation first, deferring multi-book Contacts, cross-workspace search and
recipient capability work. CYC100 is Active on its matching verified branch;
SRC101/DES102 retain product decisions and implementation boundary. After the
readable Workbench graph measures 205233 gzip bytes, the maintainer explicitly
allows budget expansion for now, to revisit later. Use a temporary 215000-byte
ceiling for that variant; other graphs remain at 200000. Keep actual metrics and
retain the budget follow-up. No separate diagnostic app, commit, integration or
publication is selected. Prior cycle-selection-open notes are superseded.


## CYC100 foundation evaluation, 2026-11-08

IMP103 implements the named workspace directory, private workspace app context,
Preferences management, home icons/manifests and protected switching/deletion.
Default book references are reused; multiple-book discovery/provisioning/search
and contact selection remain the next scoped design discussion. EVD104 records
native RDF preservation/recovery, phone/keyboard checks and download evidence.
The matching cycle branch remains isolated and Active awaiting human acceptance;
no commit or integration is authorized. Keep readable Workbench budget reduction
visible despite the temporary allowance. Earlier discussion-only/open-cycle
statements in this document are historical and superseded by the cycle selection.

## CYC100 Launcher UI review correction, 2026-11-08

The maintainer rejects the duplicate title, home switch/save toolbar and expanding
home sections. Retain the original header as the sole active-workspace title;
workspace choices go in its existing dropdown only when there are multiple
workspaces. Add shortcut is an icon tile. Preferences now gives access to a
Launcher-owned Diagnostics dialog; shortcut options use dialogs. Tabs remain an
optional future preference-layout choice. This is a correction inside Active
CYC100, not human acceptance. SRC101/DES102/IMP103/EVD104 retain the design and
verification; no persistence contract, commit or integration is selected.

## Workspace-switch tab activation, 2026-11-08

The maintainer reports restored tabs taking focus. Chrome testing reproduces it;
self-focus and named-context attempts do not regain tab focus after native opens
consume transient activation. After the browser limitation is explained, the
maintainer selects “Keep tabs and accept browser-controlled focus”. Normal tab
restoration remains; ineffective workarounds are removed. This disposes of the
focus requirement without changing app presentation preferences or accepting the
whole cycle. EVD104 retains the failed probes and revised two-app scenario.

## Confirmed Launcher background review, 2026-11-08

The maintainer requests the shared Feather sprite from poef/solid-apps, matching
the-ds SVG/use classes, common menu items first, and distinguishing workspace
icons. They explicitly confirm the proposed workspace-specific backgrounds:
None, six reused preset photos, URL or upload; local image retention through
reload/offline use and upload with Save to Pod. Main state stays native RDF.
A narrow binary CacheStorage bridge fills the installed Turtle-only local-source
gap; Metro owns HTTP. Images use the configured workspace folder's existing Pod
permissions; no new ACL editor or claim of verified provider privacy is added.

The new readable Workbench graph measures 216803 bytes. The existing temporary
budget-expansion authorization is applied with a 220000 local ceiling for that
variant, superseding the prior 215000 cap for this revision. Other graphs retain
200000; budget reduction remains open. CYC100 remains Active, with no overall
acceptance, commit or integration requested. Other repositories are read-only
references; their existing user work is preserved.

## Background failure was a stale server process, 2026-11-08

The maintainer's Photo 6 failure is traced to the old port-4174 dev server still
returning application/octet-stream after JPEG MIME support had been added in
source. Restarting the verified checkout-owned process yields image/jpeg and
passes an isolated actual-server Photo 6 apply/reload check. Keep the image
validation and retained workspace choice. Rebuilding assets does not reload the
Node server's startup configuration; restart it after server changes. The cycle
remains Active and uncommitted.

## Launcher surface refinement, 2026-11-08

The maintainer confirms background loading works and requests transparent title/
icon surfaces with contrasting text shadows. Launcher-only styles now let the
photo extend behind the original header and home shortcuts. White home text and
icons have dark shadows, with a visible two-color keyboard focus outline. Menus,
dialogs and other apps keep their theme surfaces. This supersedes the earlier
opaque-home-panel design while retaining all state/recovery behavior. CYC100
remains Active and uncommitted pending overall acceptance.

## Icon-only backing refinement, 2026-11-08

The maintainer refines the transparent-home look: restore the dropdown marker's
background and make icons readable with fill or a padded background, not a text
panel. Keep shared Feather glyphs with small padded DS accent squares, including
Add shortcut/custom icon images; restore the shared angled marker. Title and
labels remain transparent with shadows. This supersedes the floating-icon/
transparent-marker part of the previous entry. The cycle is still Active and
uncommitted pending overall acceptance.

## Light-mode Launcher foreground, 2026-11-08

The maintainer requests dark home text without text shadow in light mode. The
Launcher now uses the public DS foreground token; only explicit dark mode or
automatic mode with dark OS preference adds the existing shadow. Explicit light
remains shadow-free even with dark OS preference. Padded blue icon boxes and the
filled marker retain their white glyph contrast. This is a CSS refinement within
Active CYC100; no new setting, theme engine or data format is introduced.

## Workspace foundation accepted, 2026-11-08

The maintainer explicitly accepts CYC100 and requests commit, merge and push.
ACC105 records implementation 6cf2824397c2a3e7740f1e309d99f377d3b048a3 and
EVD104 at debe7458518286766934539c3060f7d04d70086a. Earlier Active/pending
statements are historical and superseded. The matching cycle branch is ready
for exact latest-main integration validation and normal direct merge. No product
change follows the passing checks and six-suite browser snapshot. Readable
Workbench is 217367 gzip bytes under the temporary 220000 cap; budget reduction
and the retained timing limitation remain open. Contacts enhancements stay
future work. After integration, record the requested CSS review/refactor roadmap
item without starting its implementation or selecting another cycle.

## CYC100 integrated; CSS review requested, 2026-11-08

Accepted CYC100 is merged into main at
2ab6dbe287bd3a9e3df260a4c04567de54eae215 and pushed, preserving its causal
commits. Exact-candidate integration validation passed with the documented
pinned-Gitlink/manifest-base input adapters and 14 historical references checked.
The maintainer then requests a CSS review/refactor roadmap item. The suite
roadmap records a design-first review of style ownership, cascade, duplication,
theme/focus/background rules and shared/app boundaries, preserving the accepted
UI and existing named editable SimplyFlow styles. This documentation addition
starts no implementation cycle; Contacts enhancements and the temporary budget
follow-up remain open. Unrelated user files are preserved.

## Preferences cycle starts with design, 2026-11-08

The maintainer confirms separate Preferences app/dialog, Ubuntu-like sections
contributed by the calling app, reuse/extension of existing list-details rather
than another CSS component, immediate changes and editing any workspace without
activating it. CYC106 starts on its matching verified branch from main 0912f86;
SRC107 retains decisions and DES108 is the proposed design for discussion.
Current embedded editor/static composition and split save steps leave concrete
gaps. No product implementation begins before design review. This continues
stage-one Preferences UI/propagation while broader CSS review and Contacts
remain separate. No commit, merge, push, publication or external-repo edit is
requested; preserve unrelated user files. Earlier next-cycle-open notes are
superseded by this selection. Causal links to uncommitted new artifacts will be
added only after upstream Git versions exist, without inventing past commits.

## Preferences implementation authorized, 2026-11-08

Following DES108 review, the maintainer says “lets start”. This authorizes CYC106
implementation on its verified dedicated branch. IMP109/EVD110 retain independent
Preferences presentation, existing list-details reuse, app-owned section datasets,
immediate native local edits and conflict-safe synchronization, open-app updates
and inactive-workspace editing through Workbench's sole live writer. Existing
private-port/capability and Metro/document APIs remain in use; no external
library changes or new renderer. General app, managed, picker and session browser
checks have passed during iteration. Final integrated evaluation is pending;
no human acceptance, commit, merge, push or publication is requested. Broader CSS
refactoring, Contacts enhancements and the temporary Workbench budget review stay
future work. Preserve unrelated user files.

## CYC106 ready for evaluation, 2026-11-08

IMP109 implements the separate Preferences app with app-owned section datasets,
existing list-details navigation, immediate native local edits and conditional
synchronization, shared updates and inactive-workspace editing. Workbench keeps
its live writer and diagnostics; the existing capability machinery presents the
editor and hands diagnostics back after closing. No new Preferences CSS component.
Final check passes 157 tests/builds; all six Chrome suites pass, exit 0. EVD110
records screenshots, native keyboard/AX checks, 215215-byte readable Workbench and
187311-byte readable Preferences graphs including callback, network task costs,
uncached-asset limits and the retained intermittent managed-connection failure
with unchanged passing retry. This does not certify every provider/browser or a
manual screen-reader study. CYC106 remains Active awaiting human UI acceptance;
no commit/integration/publication or next cycle is requested. Broader CSS and
Contacts roadmap work and the temporary Workbench budget follow-up remain open.

## CYC106 section keyboard review, 2026-11-08

The maintainer requests the dropdown's Up/Down behavior in Preferences, Enter
activation and Tab into section controls. This is a correction in Active CYC106.
Extend existing list-details with an opt-in shortcut scope; roving focus/ARIA
remain SimplyFlow-bound and row identity is retained. Arrow focus does not
select, Enter keeps keyboard focus in the menu, Tab enters the displayed panel,
and Shift-Tab returns to its selected section. Pointer/phone Back and native
input/select keys remain intact. No CSS component or persistence change.
Source/build and targeted desktop/phone Chrome checks pass; full regression
evidence follows in EVD110. No acceptance, commit or integration is inferred.

The final keyboard correction passes npm run check (157 tests/builds) and all
six suites of npm run test:browser, exit 0. EVD110 records the native desktop/
phone cases and the editable-source shorthand defect caught by full regression;
explicit function notation matches the existing dropdown. Current readable
Workbench/Preferences costs are 216224/189084 bytes, under unchanged caps.
CYC106 remains Active awaiting renewed human review; no commit or integration.


## CYC106 initial-focus and icon correction, 2026-11-08

The maintainer reports non-working Preferences arrows and low workspace icons.
Live server assets match disk with no-store; the observed gap is initial focus
on outer Close while the provider is interactive. A guarded presentation focus
request now focuses the selected section after iframe bindings remove inert,
without moving focus after a user has already interacted. The shared suite
foundation overrides installed DS bottom alignment with svg.ds-icon middle.
Live initial Down and visual menu alignment pass, as do targeted Preferences
and workspace suites and npm run check. EVD110 retains two complete-run timing
failures and independent suite passes; no reliable complete regression pass is
claimed for this final snapshot. Active pending renewed human review; no
acceptance, commit, merge or publication. Refresh the loaded parent Workbench
once to load this presenter and style, then reopen Preferences.


## CYC106 accepted for integration, 2026-11-08

The maintainer retests the latest correction and reports “It works, accepted.
Commit, merge and push.” ACC111 accepts implementation 10f1535 and evaluation
67748e3; the cycle is Accepted, superseding earlier pending notes. Direct normal
merge into main and push of main/cycle branches are authorized. EVD110 retains
full-run timing failures and independent passes without claiming a reliable
complete run. Broader CSS, Contacts and Workbench budget follow-up remain open;
no next cycle or package publication is selected. Unrelated user files excluded.

## CSS refactor selected for next cycle, 2026-11-08

CYC106 is integrated on main at 0ecae17. Following the Browser Styling Guide for
AI source review, the maintainer requests a plan for use in the next cycle.
[css-refactor-plan.md](css-refactor-plan.md) records the selected maintenance
outcome: predictable layers, component-owned variables and DS adapters, flat
namespaced selectors and clear feature ownership, preserving the accepted UI
and named editable SimplyFlow styles. This continues the suite CSS roadmap item;
it does not advance broker phases. Planning is documentation-only; cycle/branch
allocation and implementation remain for the execution handoff. No product
changes, human acceptance of a result, commit, merge or publication are inferred.
Contacts enhancements and the existing Workbench budget follow-up remain separate.


## CSS refactor cycle started, 2026-11-08

The maintainer instructs “Please start this cycle”, confirming the retained CSS
plan. CYC112 is Active on verified spiral/CYC-20261108-QG24H-112-css-refactor
from accepted main 0ecae17. SRC113/DES114 record scope; IMP115 implements explicit
layers, component-root DS adapters, direct namespaced parts, header variants,
flow-sized picker actions and local-only DS stylesheet composition. EVD116
retains baseline, intermediate failures, UI/source/download evidence and final
verification as it completes. Preserve named editable styles, native RDF and
recovery contracts. No acceptance, commit, merge, push or publication is inferred;
unrelated user files and the earlier guide/AGENTS changes remain intact.


## CYC112 ready for review, 2026-11-08

IMP115 implements the selected CSS plan. EVD116 records passing source/build
checks, all six Chrome suites and five-app readable/minified source/style/zoom
contracts. It retains intermediate migration, fixture and Failed-to-fetch failures
without claiming earlier network/timing concerns resolved. All CSS is layered;
DS reads stay in adapters. Editable styles, native data and recovery owners stay
intact. Narrow header/pane and wrapping picker corrections have explicit evidence.
Readable Workbench is 218255 gzip bytes under the unchanged temporary 220000 cap;
all other graphs retain 200000. Source CSS grows with explicit interfaces, and
no speed improvement is claimed. The verified cycle branch remains Active,
uncommitted, awaiting human review/acceptance. No merge, push, publication or next
cycle is selected; manual AT/provider/real zoom limits remain documented.


## CYC112 accepted for integration, 2026-11-08

The maintainer says “accepted, commit, merge and push please”. ACC117 accepts
implementation a0bafd9f4340728f30553c47d6f7af1e53359eb4 and evaluation
bb299d739ccedcce1a0088a68f201f0f0e1fc7a3. CYC112 is Accepted, superseding
pending review/no-integration notes. Delivery commits record exact prior versions
without changing product files or inventing past approvals. Normal direct merge
into current main and push of both branches are authorized after exact-candidate
validation. Evidence/review limits and the temporary Workbench budget follow-up
remain; no next cycle or package publication is selected. Unrelated files excluded.

## Provider-preferences planning, 2026-11-09

CYC112 is integrated on main at 7e731a9. The maintainer agrees with continuing
broker Phase 2, but explicitly requests planning before implementation. They
confirm one picker-provider choice shared across workspaces under the selected
WebID, with both capable installed-app selection and custom app URL entry.
[provider-preferences-plan.md](provider-preferences-plan.md) records the source
inspection, proposed native registry, current presenter/broker reuse, recovery,
authority boundaries and evaluation. The exact meaning of installed apps and
registry representation remain proposals for review. No implementation cycle
or branch is allocated, and no product change, commit, integration or publication
is authorized. Contacts Phase 3 and original Workbench budget restoration remain
separate. Preserve unrelated user files.

## Provider-preferences cycle authorized, 2026-11-09

The maintainer says “Agreed, lets start” after the plan review. CYC118 is Active
on verified spiral/CYC-20261109-QG24H-118-provider-preferences from main 7e731a9.
SRC119/DES120 retain authorization and design; IMP121/EVD122 retain implementation
and evidence. Use the current-workspace known-app list and co-located registry
as agreed. The early download checkpoint may require replanning; no cap expansion
is inferred. No commit, merge, push or publication requested. Preserve user files.

## CYC118 early budget checkpoint, 2026-11-09

Native provider binding/cache/conflict support, current-broker resolution and
saved-app handoff are prototyped. Final 23 test files pass, but npm run check
fails at readable Workbench 220033 bytes against the unchanged 220000 cap.
The provider Preferences UI and manifest capability support are not implemented.
Per the agreed plan, return to a budget replan before feature expansion; do not
infer an increased allowance. EVD122 retains failed attempts and isolated picker
Chrome passes. CYC118 stays Active and uncommitted, without acceptance or
integration authorization. Preserve user files and existing public picker API.

## Explicit checkpoint allowance, 2026-11-09

The maintainer says “I'll allow the extra 33 bytes :)”. Readable Workbench may
now measure at most 220033 gzip bytes; the existing strict less-than-200000
limits for other graphs stay unchanged. This resolves the early checkpoint and
authorizes continuation of CYC118, not a general budget waiver or acceptance.

## CYC118 implementation ready for review, 2026-11-09

IMP121 implements shared Default apps preferences, capable current-Launcher app
selection/custom URL/reset, native provider bindings with whole-choice conflicts,
current-broker resolution and existing iframe/tab fallback. Fields/drafts survive
local recovery; unknown RDF and other capabilities remain intact. Files declares
browse support. A feature-local wrapping rule addresses 200% text cropping.

npm run check passes 23 test files/both builds. Final readable Workbench is
219996 bytes, Preferences 197545, within the explicit 220033/200000 limits.
EVD122 retains an earlier full seven-suite pass, final passing observations for
six suites, final full-run session/managed timing failures and a session attempt
terminated after more than three minutes. Reliable final full-run completion
remains unresolved; no authentication fix is claimed. The provider scenario has
readable/minified parity checks with native caller activation for browser-controlled
tab focus. CYC118 is Active awaiting human evaluation, not Accepted. No commit,
merge, push or publication requested. User files preserved; Contacts/Phase 3 and
broad budget restoration remain future work.

## Cross-app recovery and shared account status requested, 2026-11-09

The maintainer requests roadmap additions after observing sign-in recovery in
Preferences clear its own message/button while Launcher's sign-in message stays
until reload. Investigate successful-sign-in notification delivery and handling
across open apps; do not assume a missing message is the established cause.
They also request an icon or bare status button beside the shared header's
user name, opening a connection/account dialog for connect, disconnect, logout
and account switching. The suite roadmap retains both outcomes, state/ownership
and draft-preservation constraints, and verification scenarios. These are future
work, not CYC118 scope expansion, human acceptance, implementation or authority
to commit/integrate. Existing work and unrelated files remain intact.

## CYC118 accepted for integration, 2026-11-09

The maintainer says “accepted the cycle, commit, merge and push please”. ACC123
accepts implementation 11157eb577c6a6c93a88bc4e041ac4cc16b3d47f and evaluation
e642d3a25bf05b12febdddef6f408553bb268db8. CYC118 is Accepted, superseding pending
review/Active notes. Exact prior versions are recorded during delivery without
product changes or invented approvals. Direct normal merge into current main
and push of main/cycle branches are authorized after exact-candidate validation.
The recorded session/managed regression limits remain; no authentication fix or
new cycle is selected. The requested status/recovery roadmap additions remain
future work. Unrelated user files stay excluded; no publication is requested.

## Application icon family requested for adoption, 2026-11-09

The maintainer requests inspection of design/solid-workbench-icons.zip and a
roadmap item for its use as favicons, Launcher icons and eventual app-store
artwork. The archive's README, SVG sources, PNG/ICO sizes and rendered preview
were inspected: twelve cobalt/coral app icons, standalone SVGs and symbol sprite,
16/24/32/48-pixel PNGs and four-size ICOs. The suite roadmap records adoption
through existing manifest/icon paths, preservation of user/external icons and
phone/theme/background/accessibility/download checks. The maintainer clarifies
that Preferences is only used in the dialog iframe and needs no application
icon, favicon, standalone Launcher entry or app-store listing. Earlier
standalone-use descriptions are superseded as presentation direction. This is documentation-only
future direction; no new cycle, app implementation, asset installation, commit
or publication is selected. The archive and unrelated user files remain intact.

## Account-status cycle selected, 2026-11-09

The maintainer agrees to shared account status and sign-in recovery next. CYC124
is Active on verified spiral/CYC-20261109-QG24H-124-account-status from integrated
main 0b42eb7. This deliberately pauses broker Phase 3 for reported recovery and
shared account UI. SRC125/DES126/EVD127 retain intent, proposed design and source
inspection. Existing shared token/storage notifications already exist; a missing
broadcast is not established. Disconnect and managed switching semantics remain
under clarification, with investigation/design before product changes. Only
37 readable Workbench bytes remain under the current allowance; no expansion is
inferred. No product change, acceptance, commit or integration requested. Preserve
pending icon roadmap edits and unrelated user files.

## CYC124 scope answers and recovery reproduction, 2026-11-09

The maintainer chooses Disconnect for all apps of the selected account and
Workbench coordination for managed switching. DES126 retains these choices and
proposes the remaining distinction: Disconnect pauses connections while retaining
WebID/drafts/credentials; Logout also clears this browser's credentials and
remembered selection. That last distinction awaits confirmation.

EVD127 reproduces the stale Launcher message in unchanged built code with a
local issuer/Preferences iframe. One successful login yields a usable parent
token and 21 storage events; the dedicated recovery notice clears while general
and workspace messages remain stale. Existing notifications reach Launcher;
typed message ownership/reconciliation is the evidenced gap. Initial fixture
ordering failures are retained, not claimed as resolved production auth bugs.
CYC124 stays Active in investigation/design; no product code or new commits.

## CYC124 completion and CYC129 evaluation handoff, 2026-11-09

The maintainer requests finishing both open cycles in order. CYC124 product
implementation is completed on its verified branch: typed auth feedback,
shared account status/dialog, persistent account-scoped Disconnect/Connect,
credential Logout preserving open sibling/local owner data, and Workbench-
coordinated managed switching with checkpoints before and after candidate
sign-in. Late startup results are invalidated after logout. The connection form
scrolls as a whole so 200% phone text retains reachable identity fields/actions.
Existing SimplyFlow/Metro/native RDF contracts remain; no new dependency.

EVD127 retains the fixed actual Launcher/Preferences reproduction, focused
preservation/security tests, native keyboard/AX/phone screenshots, passing
source/build and a complete seven-suite run, plus intermediate layout failures
and one later session cancellation failure. The fixture now uses one shared
token-release barrier and waits for sign-in cleanup before retry. This is not a
claim that all prior provider/network timing failures share that cause. Final
combined regression follows during CYC129 evaluation. CYC124 remains Active
pending human acceptance; no commit, merge, push or publication is inferred.

CYC129's existing warning-only build policy remains in the working tree as an
explicit dependency for CYC124 checks, as authorized before this continuation.
The next work is its separate branch/evaluation: full check, synthetic excesses,
both reports and npm run dev startup. No Active cycle is merged. Preserve all
unrelated supplied design/icon files and pending roadmap documentation.


## Both selected cycles ready for acceptance, 2026-11-09

CYC124 implementation/evaluation is complete, followed by CYC129's final
verification on its matching branch. EVD127's final section and both cycle
records supersede earlier investigation/pending-verification notes. Final
npm run check passes all 24 test files/both builds; the sequential full seven-
suite Chrome command passes, exit 0. CYC124's 28 product/test file hashes remain
unchanged through CYC129 evaluation. The warning-only build returns both graph
reports even for excesses; dev startup and readable Workbench HTTP 200 are
verified and its disposable probe server is stopped. Current readable Workbench
is 224208 gzip bytes, Preferences 201159; warnings remain advisory.

CYC124 includes scoped account mode/credential controls, typed cross-app recovery
feedback, native status/dialog, Workbench-coordinated managed switching, native
Contacts cache identity on disconnected reload, request-owned sign-in completion
and provider-ready focus. EVD127 retains intermediate failures and corrections,
including development-server no-store cache equivalence, native control readiness
and bounded headless Preferences focus emulation. Native picker/tab activation
checks stay separate; real-provider/manual-AT review is not invented.

Both canonical cycle statuses remain Active pending explicit human acceptance.
No commit, merge, push, publication or next cycle is requested. CYC129's existing
build-policy edits and CYC124's uncommitted feature changes remain preserved in
the working tree without merging Active cycles. User design/icon files and
pending roadmap additions remain untouched. The governing broker/Contacts/icon
follow-ups remain future work until the maintainer selects the next direction.

## Account app scope revision, 2026-11-11

The maintainer requests the recommended separate Account dialog app and explicitly
keeps it in Active CYC124, correcting the proposed new-cycle handoff. The actual
branch is reverified as spiral/CYC-20261109-QG24H-124-account-status. This revises
the earlier no-new-app boundary; earlier verification remains historical.
Account owns its form/feedback while the host keeps live sessions/recovery and
Workbench keeps managed switching/checkpoints. A dedicated modal preserves an
active Preferences task; the shipped same-origin frame receives a scoped port,
not a general provider account grant. CYC124/DES126/IMP128/EVD127 record scope,
implementation and evaluation. CYC129 and unrelated user files stay preserved.
No new cycle, human acceptance, commit, integration or publication is inferred.

Account app revision is implemented and evaluated within CYC124. Final source/
build checks pass; Account issuer, offline, nested-editor preservation and native
phone/keyboard/AX checks pass. One earlier complete seven-suite pass precedes the
last reopen guard; the final full command passes six suites then hits retained
provider Tab-focus flakiness, and the provider follow-up passes independently.
EVD127 preserves this qualification and complete download costs rather than
claiming reliable final all-suite completion. CYC124 stays Active for renewed
human review. No commit, merge, push, publication or new cycle is inferred.

## Account review corrections, 2026-11-11

The maintainer reports the first Connect popup closing before authorization,
and then confirms a separate stale Launcher disconnected icon after actual
Contacts sign-in, with the same WebID selected in both. CYC124 remains the active
cycle on its verified branch. The shared account dataset now explicitly awaits
fresh sign-in, then sends a non-credential completed-Connect notice on the
existing storage mechanism. Sessionless peers restore only the selected owner,
noninteractively and with attempt/intent/coalescing guards. Raw token hints must
not start a parallel session during authorization. No other production module
changes in this correction; local workspace/draft ownership stays intact.

Both exact issuer regressions, focused failure/preservation contracts and full
source/build checks pass. The complete Chrome command passes six suites, then
hits a provider fixture focus/ARIA-readiness setup failure; the corrected setup
passes independently without removing keyboard assertions. EVD127 retains the
failure and bounded passing evidence. Readable files are rebuilt for the running
4174 development server; refresh callers once. CYC124 stays Active pending human
acceptance. No commit, integration, publication or new cycle is inferred.

## OAuth launch URL classification, 2026-11-11

The maintainer confirms cross-app Connect/Disconnect works, then requests the
minimal OAuth URL detection correction: #webid links without iss must not be
handled as authorization redirects. Metro 0.9.3 consumes any hash and produces
the reported missing-iss error. The local Metro source fix lives on
fix/oauth2-redirect-iss with focused tests; no app workaround or validation
suppression is added. App CYC124 remains Active. Its installed OAuth dependency
is locally patched for evaluation; npm latest is still 0.9.3, so a library release
and subsequent lockfile update remain required for reproducible fresh installs.
No commit or publication is authorized/inferred; other user work is preserved.

The minimal iss classification change passes Metro's OAuth2 210/210 and OIDC
89/89 checks, app source/build checks and a complete seven-suite Chrome run.
The issuer browser scenario uses #webid and verifies the prior account fixes.
Readable assets are restored on port 4174. This is a locally patched dependency
for evaluation, not a registry release; new installs still require a published
version/lockfile update. CYC124 remains Active; no commit/publication inferred.


## Compact connection feedback, 2026-11-11

The maintainer requests toolbar-only passive connection status, removing notices
that push dialog content down, with an optional toast for unexpected loss. This
local review correction stays in Active CYC124 on its verified branch. Shared
recovery banners, persistent signed-out text and passive Preferences connection
guidance are removed; newly required authorization uses the existing toast once.
Toolbar labels/native request sign-in dialogs remain accessible, and non-auth
errors/conflicts stay visible. Disconnected Preferences stay local and empty
status text collapses using the existing utility. No storage/schema/dependency
change, acceptance, commit, merge or publication is inferred. EVD127 retains
source/build and bounded Chrome regression results, including provider focus
flakiness. Existing user work/CYC129 changes and the local Metro release
limitation remain preserved.


## CYC124 accepted for integration, 2026-11-11

The maintainer says “accepted, commit, merge and push”, then confirms “Accept
both cycles”. ACC131 accepts account implementation 3dec2cd112cf83a86b338e8c60f2518f29384328
and evaluation 56fe3931852df674512a79b65ffebd1b5f1c4398. CYC124 is Accepted, superseding
pending review notes. Normal merge and push of main/cycle branches are
authorized after exact validation. EVD127 retains browser focus qualifications
and the local Metro patch/release limitation. CYC129 is accepted separately;
unrelated design/icon files remain excluded. No package publication is requested.


## CYC129 accepted for integration, 2026-11-11

The maintainer explicitly confirms “Accept both cycles” after requesting commit,
merge and push. ACC132 accepts budget snapshot 8fe2123bb30b013bf1e0cda4bb0def4a56649114.
CYC129 is Accepted, superseding earlier pending review notes. Normal merge and
push of main/cycle branches are authorized after exact validation. This adds no
app bytes/dependencies and preserves non-budget errors. CYC124 remains a separate
accepted cycle; no package publication or unrelated design-file commit is
requested.


## Metro release handoff selected, 2026-11-11

The maintainer agrees to close the published-dependency gap before returning
to broker Phase 3. CYC133 is Active on verified
spiral/CYC-20261111-QG24H-133-metro-release from accepted main a186795.
SRC134/DES135/IMP136/EVD137 retain scope and evidence. Metro's existing fix is
committed as b5d3b96 with OAuth2 0.9.4, OIDC 0.9.5 requiring OAuth2 ^0.9.4 and
required browser bundles. Full Metro tests pass 536 checks, both builds and the
existing release dry-run pass; exact archives are inspected. Actual publication
requires npm login (whoami returns 401); the maintainer has been asked to sign
in. Workbench dependency/lockfile changes and fresh npm ci verification remain
pending registry publication. No completed handoff, new cycle acceptance or
Workbench commit/integration is claimed. Preserve unrelated pending icon/context
and supplied design files; legacy Metro checkouts stay untouched.


## Metro preparation held for compatibility correction, 2026-11-11

The maintainer explicitly selects Prepare the release only, then requests an
iss compatibility audit. The prepared guard regresses supported page redirects
from servers without RFC 9207 iss support and skips strict missing-issuer
validation. A disposable two-page mock redirect probe confirms both cases, with
a matching-issuer HTTP-200 control. EVD137/DES135 supersede earlier readiness:
b5d3b96 and its archives are not publishable as prepared. No publication or
further product change/commit is performed. Proposed minimal correction keeps
code/error callback detection separate from existing conditional issuer checks;
confirmation is needed before changing that previously agreed policy. CYC133
remains Active, with Workbench dependency changes deferred.


## Metro correction prepared and verified, 2026-11-11

The maintainer confirms correcting the demonstrated compatibility regression.
Metro 47a33e8 supersedes the invalid strict-iss preparation: callback code/error
detection is independent of conditional issuer validation, and present empty
issuers reject. Corrective commits preserve history on fix/oauth2-redirect-iss.
Full release dry-run passes 721 checks, final app source/build passes, the full
Chrome suite passes the classifier change and final issuer Chrome verification
passes after the empty-issuer correction. EVD137 records exact qualifications,
archives and graph costs. Publication remains explicitly excluded by Prepare the
release only; CYC133 is Active for review, with registry dependency updates and
fresh npm ci still deferred. Unrelated design/icon/AGENTS work remains intact.


## Published Metro handoff evaluated, 2026-11-12

The maintainer reports publication and requests updating/testing. On verified
CYC133, Workbench now declares OAuth2 ^0.9.4/OIDC ^0.9.5 and locks their registry
releases. Fresh npm ci succeeds; all installed files equal the corrected release
archives. npm run check passes 24 test files/both builds, and the complete
seven-suite Chrome command passes, exit 0. Readable assets are restored. EVD137
retains detailed evidence and unchanged advisory size warnings. The reproducible
dependency gap is resolved; CYC133 remains Active awaiting human acceptance.
No commit, merge, push, new feature cycle or publication is inferred.


## CYC133 accepted, 2026-11-12

The maintainer reports “everything still works, so accepted” after running the
updated apps. ACC138 records human acceptance; CYC133 is Accepted, superseding
its pending review status. There are no remaining Active cycle records. The
accepted implementation/evaluation remain uncommitted; no commit, merge, push,
publication or next cycle is authorized by acceptance alone.


## Accepted CYC133 delivery authorized, 2026-11-12

The maintainer requests commit, merge and push. Immutable causal delivery commits
record the accepted Metro handoff and ACC138's exact implementation/evaluation
versions. Normal merge into current main and push of main/cycle branches are
authorized after exact candidate integration validation. Unrelated pending icon
roadmap/context and supplied design files remain outside delivery.


## New design intake and roadmap reconciliation, 2026-11-12

The maintainer asks to read new design-folder files and add missing roadmap
work. Read solid-document-viewer-design.md, solid-sharing-design.md and the
changed Moldable-Solid-Apps.md, compared with existing suite/broker roadmaps.
The supplied icon archive already has a detailed roadmap item; preserve it.
The existing documents/versioning, provenance and signing proposals already
have roadmap coverage; the viewer refines that document direction.

Suite additions retain PDF/image reading and annotation layers, Cobalt/default
and replaceable note-body editing, explicit private/shared save and recovery,
legacy Web Annotation compatibility and revision-aware anchors. Invitation
sharing is a separate second-stage option with user-selected providers,
owner-browser-closed completion and verified authorization/retry/disconnection.
The revised IDE direction is reflected in personal-layer precedence, separate
undo histories, SimplyFlow template notifications, marketplace separation and
open upstream-version handling. Standing AGENTS readability/feature constraints
and the accepted build-time composition boundary remain applicable.

The viewer's 2026-11-08 enforced-budget and not-yet-existing registry statements
are historical source observations. Current planning uses accepted CYC129's
advisory policy and CYC118's browse preferences/registry foundation; future
editor/sharing/signing contracts and routing still need implementation. Specialist
PDF/rich-text rendering requires reconciliation with SimplyFlow rules before
code changes. Refresh cited protocol/library research when selecting that work;
this documentation review does not newly verify external conformance claims.

The broker roadmap cross-references these later contracts while retaining
Phase 3/4 and current direction. This is documentation-only intake, with no
new cycle, product change, implementation priority, commit or publication.
Supplied documents and unrelated user changes remain intact.


## Iframe-dialog Escape repair retained, 2026-11-12

The maintainer requests a fix for Escape not closing dialogs when focus is in
an iframe, then explicitly chooses “Add it to the roadmap for later”. The suite
MVP UI roadmap retains the repair and native keyboard/focus/draft-preservation
acceptance scenarios. Initial inspection finds Account's existing child Escape
handler and nested regression check, while the generic capability host listens
for its own native dialog cancel and Preferences lacks the analogous forwarding.
Reproduce actual affected workflows before implementation; preserve existing
close guards, nested controls and scoped cross-origin authority. No new cycle,
product changes, reprioritization ahead of Contacts, commit or push is requested.


## Contacts Phase 3 cycle opened, 2026-11-12

The maintainer selects Contacts recipient selection and provider replaceability.
CYC139 is Active in Analyze/Plan on verified
spiral/CYC-20261112-QG24H-139-contacts-picker from main f1a36e0. SRC140/DES141/
EVD142 retain instruction, source/composition gap and proposed scope. Contacts
registers no selection capabilities/handler; Launcher/native preference choice
is browse-specific. The current-book first boundary is presented for confirmation
against broader multiple-book/cross-workspace roadmap requirements before product
changes. Existing cross-origin fixtures reuse ManagedApp; independent protocol
peers remain part of Phase 3 evidence. Preserve pending docs/user files; no
implementation, acceptance, commit, integration or publication is claimed.


## CYC139 implementation evaluated, 2026-11-12

The maintainer confirms “Current book first (recommended)”. On verified
spiral/CYC-20261112-QG24H-139-contacts-picker, IMP143 adds the Contacts picker,
explicit native contact identity selection, per-operation Default apps preference
and existing scoped broker integration. IMP121 retains lineage for its shared
preference extension. EVD142 records preserved state/RDF, native phone/keyboard/
200%/offline behavior and independently implemented caller/provider evidence.
Final npm run check passes 25 files/both builds; the complete eight-suite Chrome
command passes, exit 0. Readable assets are restored for the running dev server.
Contacts is 200101/134794 readable/minified gzip bytes with advisory warnings;
the cold uncompressed fixture costs 657460 bytes/9 requests/about 13 seconds at
50 KiB/s/150 ms. No manual AT or production-provider certification is claimed.
CYC139 stays Active for human review, with no commit, merge, push or publication.
Broader book browsing/search, sharing and iframe Escape remain later work.
All pending supplied design/icon/moldability edits remain preserved.


## CYC139 corrected after real integration review, 2026-11-12

The maintainer reports a UUID-only picker result is not usable externally, asks
for Files Share to initiate recipient selection within the same Workbench/user
context, explicitly chooses selected-data fallback for local/unsynced contacts,
and requires distinct picker UIs. The correction remains on verified CYC139.
Files now has the real Share → choose person → selection-summary path. Results
keep native identity, include a configured document locator and a bounded native
RDF description; document-only results are read through the caller's own Metro
session. Only selected data is exported, with payload preview and explicit
unsupported-structure/size refusal. Files has a focused resource-selection list
rather than its normal management table. No permissions/invitations are changed.

Cancel/reload, actor changes, existing browsing, native RDF and earlier provider
choices retain their contracts. Native workspace state holds references/label,
not contact-body snapshots. Source checks pass 27 files/both builds; two complete
eight-suite Chrome commands pass, including actual Files consuming data and
source references. A final reply-envelope size check passes focused contracts
and final source/build verification afterwards. EVD142 preserves qualifications,
phone screenshots, cold costs and all intermediate fixture failures. Readable
dev assets are restored. CYC139 remains Active for renewed human review; no
commit, integration, publication, full share flow or Escape repair is inferred.


## CYC139 accepted for integration, 2026-11-12

The maintainer says “accepted, commit merge and push please.” ACC144 accepts
implementation f1f56e61ae1700ff8670292420e22348dd510cd6 and evaluation
2402bd8bef8ad16a46da54483976797da4e97c98. CYC139 is now Accepted, superseding
the earlier Active/review notes. Useful recipient data/source references, the
real Files Share selection summary, separate picker UIs and independent provider
choices are included. Permissions/invitations, broader books and iframe Escape
remain later work. Broker Phase 4 evaluation remains the roadmap's next step;
no next implementation cycle is selected. Normal merge into latest main and
push of main/cycle branches are explicitly authorized after exact integration
validation. Existing advisory size and manual AT/production evidence limits
remain. Requested design intake and its source documents are preserved in Git;
the separate AI composition proposal stays uncommitted.

## User-friendly sign-up reaffirmed, 2026-11-12

The maintainer asks to add a user-friendly way to sign up alongside sign-in.
The existing startup/decentralized-sign-up roadmap item now explicitly includes
a Create account entry, plain-language provider guidance, provider registration
and return to the original task. Retain existing-account sign-in and local work;
evaluate phone, keyboard/AT, cancellation and interrupted registration recovery.
No provider or registration mechanism is selected. This is documentation-only
roadmap work, with no new implementation cycle or delivery authorization.

## AI-composition design intake and documentation delivery, 2026-11-12

The maintainer asks to add the new design documents to the roadmap and commit
and push the update. The new untracked source is the AI-composable Workbench
proposal; viewer/sharing, revised moldability and icons already have roadmap
coverage and committed sources. Read the full composition proposal and compare
the optional-AI note and governing suite/broker roadmaps. Retain contract
inventory, inspectable discovery, a bounded SimplyFlow UI adapter, an ordinary
optional Assistant, mixed provider interfaces, native saved compositions and
later independent federation as deferred stages. Existing provider preferences
and recipient selection supersede the source's supplied-snapshot baseline.

The source remains an initial proposal, not implementation approval. Broker
Phase 4, optional-AI deferral, native RDF, authorization, manual workflows and
standing guardrails remain governing. External protocol/version/API claims are
research candidates to refresh when a cycle is selected, not newly verified by
this local documentation intake. Include the pending user-friendly sign-up
roadmap update in the authorized documentation commit/push. No product changes,
new implementation cycle or deployment are requested.

Documentation verification: all 64 relative Markdown document targets resolve;
the seven proposed composition stages and sign-up entry are present. Tracked
edits pass git diff --check. Preserve the supplied proposal's Markdown hard
breaks. No runtime, dependencies or tests change, so application/browser suites
are not repeated for this documentation-only delivery.

## Broker Phase 4 evaluated for review, 2026-11-12

The maintainer agrees to the proposed Phase 4 keep/change/defer cycle. CYC145 is
Active on verified spiral/CYC-20261112-QG24H-145-capability-evaluation from clean
main eac0b1e72e84330f8c8238f05b660a04bec9d439. This continues the governing
roadmap after accepted CYC139. SRC146 records the instruction; EVD147 retains
the effective-source, complexity, setup, failure and download evidence; DES148
proposes decisions. No product, dependency, build or test files change.

Fresh npm run check passes 27 test files/both builds. The provider and recipient
Chrome suites pass unchanged, including the real Files caller, independent
peers, native selected RDF, source-document access, cancellation and phone/
keyboard/loaded-offline behavior. Existing complete eight-suite CYC139 evidence
is historical, not rerun here. Readable dev assets are restored. Manual AT,
production providers and cold-offline use remain unclaimed.

Node and Chrome raw-port probes reproduce 70000-character request/reply frames
crossing the helper's intended limit and a timeout:null call remaining pending
after remote port closure, until explicit local close. RSK149 records this
near-term concern and limits: parent/popup monitoring handles some full-app loss
paths, so reproduce actual surviving-caller/broker/provider combinations before
choosing a repair mechanism. Raw bounds and lifecycle hardening are the proposed
first follow-up. Keep current native preferences, scoped routing, provider-owned
UI and data ownership; defer general SHACL/manifests/ranking/URI wire renames and
AI/federation without demonstrated need. Documentation overclaims are corrected.

CYC145 remains Active in Evaluate awaiting human review, not accepted. The
recommended follow-up is not yet an authorized implementation cycle. No commit,
merge, push, publication or runtime correction is requested or performed.

## CYC145 second review, 2026-11-12

The maintainer requests a double-check of Phase 4. DES148/EVD147/RSK149 now
distinguish the exposed legacy helper from today's preferred-picker button and
the serializable helper's 64 KiB budget from a yet-to-be-agreed global frame
contract. Before enforcing any complete-frame cap, audit payload/envelope
compatibility. The architecture/defer conclusions remain scoped to demonstrated
selection workflows; no independent broker implementation was tested.

A new disposable Chrome probe uses the shipped Workbench presenter and Contacts:
reload during selection leaves one pending broker call after 1800 ms while the
new Contacts app has no request. The real Close action offers Discard after its
guard timeout; Discard releases the task. This strengthens a specific interrupted
picker recovery follow-up without selecting a heartbeat, arbitrary inactivity
timeout or broad lifecycle redesign. Runtime code remains unchanged. CYC145 is
still Active awaiting human review; no commit or next implementation cycle.

## CYC145 greenfield correction, 2026-11-12

The maintainer rejects the assessment's legacy-API preservation rationale:
there are no external consumers. DES148 now recommends retiring obsolete
chooseFiles/live-browse machinery after checking actual in-project dependencies.
Inspection finds API exposure, instance grant UI/policy, native workspace state
fields and fixtures, while the current picker button uses the transient path.
These must be changed coherently rather than preserved for compatibility.
This updates the evaluation and standing project context; no implementation,
acceptance, commit or integration is inferred.


## Size-limit rationale required, 2026-11-12

The maintainer agrees to add a decision gate before choosing capability size
limits: establish whether a limit is needed, what it protects, and which data
and boundary it applies to. No documented justification for the exact 64 KiB
serializable constant was found; it is not a universal transport requirement.
DES148 now requires evidence for need/scope and, if justified, a measured value
and recovery behavior. Shape/type validation is a separate question. No runtime
limit changes, acceptance or delivery action are implied.


## CYC145 assessment accepted, 2026-11-12

The maintainer says “this assesment is accepted”. ACC150 records acceptance of
the revised DES148 assessment and bounded EVD147 evidence. CYC145 is Accepted,
superseding its earlier Active/review notes; broker Phase 4 evaluation is complete.
The accepted direction includes removal of obsolete APIs without compatibility
shims, investigation of interrupted-picker reload recovery, and evidence for the
need, protective purpose and scope of any size limit before selecting a value.
The inherited 64 KiB constant is not a requirement. RSK149 remains open, and
broader schemas/discovery/ranking/AI/federation remain deferred. No runtime fixes,
new implementation cycle, commit, merge or push are authorized by acceptance.


## Accepted CYC145 delivery authorized, 2026-11-12

The maintainer requests “commit, merge and push. Then discuss the next cycle.”
ACC150 now references exact committed assessment/evidence versions. The accepted
cycle is delivered through immutable causal commits and a normal merge into
latest main after validation; main and the cycle branch are authorized for push.
No product changes accompany delivery, and no next implementation cycle is
selected. Reconcile both governing roadmaps before proposing the follow-up.


## Shared capability reliability cycle selected, 2026-11-12

After CYC145 delivery the maintainer asks whether the proposed work touches the
shared capabilities system or only a picker. The clarified shared invocation/
presentation, obsolete live-browse removal and size-policy scope is confirmed:
“Than lets do this”. CYC151 continues the accepted Phase 4 direction on verified
spiral/CYC-20261112-QG24H-151-capability-reliability from main 4b66720.
SRC152/DES153/IMP154/EVD155 retain intent, design, changes and evaluation.

Recovery uses private-port disconnect signaling and observed iframe navigation/
provider generation changes without automatic replay or an inactivity deadline.
Preserve still-visible disconnected editor drafts and discard guards. Obsolete
live routing/grants are removed; stored RDF remains unowned and preserved.
The unjustified state/contact byte caps are removed while shape/native-RDF and
count/depth validation remain. The separate HTTP keepalive background-save
safeguard is retained; large states remain locally recoverable and explicitly
saveable. No broader discovery, iframe Escape or new product capability is added.
The cycle is Active, awaiting final evaluation and human review. No commit,
merge or push is authorized. Preserve the unrelated changed icon archive.


## CYC151 evaluated for review, 2026-11-12

IMP154/EVD155 record the completed shared capability reliability/simplification
work. Final npm run check passes 26 files/both builds; the full eight-suite
Chrome command passes, including real Files/Contacts reload recovery, independent
provider navigation, explicit retry and retained still-visible Profile drafts.
Native state above the retired cap remains locally recoverable and explicitly
saveable; retired grant RDF remains preserved. Workbench graph shrinks by about
1.1 KB gzip; other graphs add about 0.4 KB. Warnings remain advisory and cold
Contacts selection remains approximately 13 seconds in the bounded fixture.
Readable assets are restored. CYC151 is Active in Evaluate awaiting human review;
no manual AT or arbitrary process-loss certification, commit or integration.


## CYC151 accepted for integration, 2026-11-12

The maintainer says “accepted, commit, merge and push please.” ACC156 accepts
implementation 935a765b474092c234c1e25f7cd115250df83b7d and evaluation
ee98778f4c2c89bb8d731dcef02ea0350766c468. CYC151 is Accepted, superseding earlier
Active/review notes. Shared recovery, draft/RDF preservation, obsolete route
removal and evidence-based payload policy are included. The maintainer authorizes
normal merge into latest main and push of main/cycle branches after exact
validation. Unrelated icon archive changes remain excluded and preserved.
No next cycle is selected; iframe Escape and other roadmap work remain deferred.


## Iframe Escape cycle selected, 2026-11-12

Following CYC151 delivery, the maintainer confirms the proposed iframe Escape
repair: “lets do that”. CYC157 is Active on verified
spiral/CYC-20261112-QG24H-157-iframe-escape from main 5a32643. SRC158/DES159/
IMP160/EVD161 retain intent, design, implementation and evidence. Before edits,
a disposable native Chrome probe reproduces Preferences remaining open on
iframe Escape while the close action succeeds. Extend the existing scoped
presentation protocol and SimplyFlow event component; preserve save/discard,
local modal/popover precedence, data and separate-tab behavior. No new broker
route or renderer. A related disabled-invoker focus gap is repaired using
aria-disabled and the existing selection guard. Evaluation is in progress;
no acceptance, commit, merge or push is inferred. Preserve the icon archive.


## CYC157 evaluated for review, 2026-11-12

The shared iframe Escape repair is complete on its dedicated branch. Final
npm run check passes 210 tests/both builds; all eight Chrome suites pass. EVD161
records nested Account/modals/popovers, consumed keys, actual Profile save/draft/
disconnection guards, Files/Contacts preservation, independent cross-origin
cooperation, stale-frame rejection, phone focus return and loaded-offline closure.
No dependencies added; complete app graphs add less than 1 KB gzip. Advisory
warnings remain, including Files' readable graph now at 200122 bytes. The bounded
cold Contacts fixture remains about 13 seconds. Readable dev assets restored;
no manual AT/cross-browser certification. CYC157 is Active in Evaluate awaiting
human acceptance, with no commit, merge or push. The icon archive is preserved.


## CYC157 accepted for integration, 2026-11-12

The maintainer says “accepted, commit, merge and push please”. ACC162 accepts
implementation dd75b038344b664ca9e5e9fef5fe03631dc33f6c and verification
0956b42be6cce154ac9c8775c3174b891f799651. CYC157 is Accepted, superseding its
earlier Active/review notes. Direct human review authorizes normal merge into
latest main and push after exact integration validation. Existing evidence
limits and advisory download warnings remain. Preserve the unrelated icon
archive. The later request to add the supplied embedded-view proposal to the
roadmap is documentation-only and does not authorize its implementation.


## Embedded app views design intake, 2026-11-12

During CYC157 delivery the maintainer asks to add the new design document to the
roadmap. Read the complete supplied shared-embedded-app-views proposal and retain
its Files proof → Presenter proof → resilience → later widgets/document embeds
sequence, appearance hints, native RDF, draft-safe transitions and Weblets
independence/recursive-authority gates in the suite roadmap. Cross-reference the
existing widget direction and broker proposals. A separate Presenter owns layout;
providers own viewing/editing. No SimplyEdit or remote presenting in its proposed
first MVP. Reuse accepted CYC151/CYC157 foundations without claiming persistent
multi-region support already exists. API names, tokens and concrete providers
remain open. This documentation-only intake selects no implementation cycle or
priority; external references are retained research leads, not freshly verified
standards/library claims. Include the source and roadmap updates in the ongoing
authorized delivery; preserve the unrelated icon archive.


## Revised icon archive intake, 2026-11-12

The maintainer asks to read the icon archive and put its implementation as
favicons and Launcher icons on the roadmap. Inspect its README, all twelve
standalone SVGs, sprite symbols, ICO sizes and rendered preview. Update the
existing icon-family item rather than create a duplicate: the current palette
is cyan #0AA6C2 and warm orange #F39A3E, with the Forms checklist and matching
16/24/32/48-pixel raster exports. Correct the earlier palette/file-size claims.
Record static-asset publication, per-app favicons and manifest/default-shortcut
integration, preserving explicit icon overrides and external app artwork.
Browser, theme, phone, offline/cache and download verification remain future
implementation evidence. This is documentation-only planning; no implementation
cycle, asset installation, commit or push is requested. Preserve the archive.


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


CYC168 maintainer review corrections: content-only embedded viewer; linked
filename, automatic opening, no persistent View/Refresh/Close/About/Ready chrome
or default border. Shared loading feedback and error-only recovery remain.
Names retain full text/tooltips with bounded ellipses; the details title uses all
available pane width. Generic text supports all `text/*` as escaped source.
Future exact MIME viewers should outrank the wildcard fallback by default while
preserving explicit choice; view-selection tabs remain a possible later UI.
Same-provider reopening uses the existing task parameter's generation value to
ensure a fresh frame navigation after guarded closure. Human acceptance remains
pending; no commit, merge or push is inferred.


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

## Presenter proof selected and implemented, 2026-11-12

After accepting and delivering CYC168 and CYC163, the maintainer selects the
proposed next cycle: “continue with the next cycle”. CYC175 is isolated on
`spiral/CYC-20261112-QG24H-175-presenter` from main 43e3bb3. SRC176 records the
confirmed outcome and the subsequent explicit answer to store text with the deck.
DES177/IMP178/EVD179 retain design, implementation and bounded verification.

Presenter owns native RDF decks, two named-region layouts, slide order and local
presentation. Resource Viewer supplies separate text view/create/edit providers;
Files supplies image selection. Shared EmbeddedView supports passive bounded
views with explicit fit failure, independent regions and guarded teardown.
Native local deck/provider drafts, conditional Pod saves, no-ETag baseline
recovery, saved provider preferences and managed/standalone tasks are included.
No new renderer, HTTP/auth implementation or external library version is added.

Source/build checks pass 227 tests and both variants. All ten Chrome suites have
passing results; EVD179 records an intermittent Workbench diagnostics timeout
and successful unchanged rerun, rather than a clean uninterrupted command. The current
uncompressed/no-store cold title-slide workflow costs about 1.84 MB / 19 entries /
37 seconds at 50 KiB/s and 150 ms; readable size warnings remain advisory.
One current local deck per account, no multi-tab editing coordination, no cold
provider/image cache, rich text or remote presentation are claimed. Human/manual
AT and production-provider review remain distinct from automated evidence.
CYC175 remains Active, with no human acceptance, commit, merge or push inferred.
Preserve the unrelated application-priorities design document unchanged.


## Presenter review reopens design

The maintainer rejects CYC175's initial UI and pauses product redesign for
further discussion. SRC176/DES177 record one background-image/centered transparent
text template, thumbnails, direct editing and full-screen presentation as the
revised direction. They identify Margin Notes' native Cobalt-fragment RDF bridge
and authorize a separate Cobalt change event (implemented and tested, uncommitted
and unpublished). They also request broader Workbench toolbar design, inspired
by SimplyFlow simply.edit's floating toolbar. This supersedes the earlier
ready-for-review usability characterization; CYC175 remains Active in design
refinement, with no resumed Presenter implementation or acceptance inferred.

## Presenter toolbar revision resumed

The maintainer supplies the HTML toolbar study archive and confirms Presenter
first with reusable components, Files later, and Bold/Italic/Link now. CYC175
resumes implementation on its existing dedicated branch; this supersedes the
previous design pause and styling deferral. One background/centered-text template,
thumbnail list–details, inline Cobalt editing and fullscreen presentation replace
the rejected form UI. Shared toolbar controls and placement remain narrow; no
suite-wide rollout is inferred. Published Cobalt 0.1.0 is consumed through its
public reactive input, without the separate unpublished notification dependency.
IMP178 and the revised section of EVD179 record current behavior, verification
and explicit limits. The cycle remains Active and requires human review; no
commit, merge or publication is authorized. Preserve both supplied design files.

The revised evaluation then finds an actual Cobalt 0.1.0 composition-input gap:
visible IME text does not reach the saved fragment. EVD179 records the probe.
The maintainer is asked whether to extend the Cobalt work before Presenter
readiness or restrict the current review to non-composition desktop/toolbars.
No answer or publication authority is inferred; CYC175 remains Active.

The maintainer confirms fixing composition in Cobalt before Presenter readiness.
Continue the separate Cobalt branch and verify the native fragment/change-event
contract and Presenter save path. Publication remains a distinct final action;
the current Workbench dependency must remain a published npm version.


The authorized Cobalt correction is now implemented on its existing feature
branch as a 0.1.1 candidate, with 75 Vitest/16 notebook tests and native Chrome
Presenter composition/save/reload verification. EVD179 records details and the
prepared integration patch. Release authorization is the remaining prerequisite:
actual Workbench and its review server still use published Cobalt 0.1.0. Do not
claim IME readiness until the published dependency and tested host guards are
integrated. CYC175 remains Active; no commit or publication is inferred.


The maintainer now says “I'll publish later, use a local build for now”. This
explicitly permits a temporary local Cobalt package for this cycle, superseding
the publication prerequisite above. Integrate the tested 0.1.1 tarball and
composition guards on the existing Presenter branch; verify the actual app and
serve it for review. Record the pinned artifact and replace it with the published
npm dependency after release. No publication, commit, merge or push is authorized.


Local Cobalt integration is complete for review: actual Workbench uses the
pinned 0.1.1 tarball and composition guards. 234 source tests, both builds,
embedded-view and full Presenter Chrome scenarios pass. Full browser verification
still reports the previously observed Contacts recovery-message assertion;
EVD179 records this unresolved failure and successful independent checks. The
readable dev build is served at http://127.0.0.1:4174/presenter/. Publication is
deferred to the maintainer. The cycle remains Active; no acceptance or commit.


Review correction: the styling direction is approved, but click-to-edit was
blocked by an accidentally unscoped pointer-events rule. It is now restricted to
presentation mode. Phone/desktop edit regressions use actual tap/click and native
input, not programmatic editor focus. Source/build and the full Presenter
scenario pass; EVD179 retains the reproduction and remaining suite evidence.
This is a correction within Active CYC175, not new cycle acceptance.


## Presenter accepted for integration, 2026-11-12

The maintainer accepts the reviewed Presenter and explicitly requests commit,
merge and push. ACC180 accepts implementation 123a3fdd7d6995c2ac4d48ec93824130da37cc57
and verification e13922742be51cfbc7e189ed2fd4986f3eb560eb. CYC175 is Accepted,
superseding earlier Active/pending-review entries. The current local Cobalt build
remains authorized while the maintainer handles its upstream work later. The
known Contacts browser assertion remains disclosed, and icon/favicon, window
titles and blank-start/template choices remain roadmap follow-ups. Direct human
review supplies acceptance and integration authority; no new cycle or npm
publication is requested. Preserve the unrelated priorities document unchanged.

## Demo experience cycle selected, 2026-11-13

The maintainer prioritizes an upcoming demo: apply Presenter's toolbar/style
language to Files and Contacts where useful, review Preferences and include a
first static app store. After a concrete understanding/gap/scope checkpoint,
they confirm “yes”. CYC181 is Active on verified
`spiral/CYC-20261113-QG24H-181-demo-experience`, from accepted main 83ba355.
SRC182/DES183/IMP184/EVD185 retain source, design, implementation and evaluation.
This deliberately revises the proposed resilience-first priority. Broader
resilience remains on the governing embedded-view roadmap. No commit, merge,
publication or human acceptance is authorized. Preserve existing planning edits.

CYC181 implementation is now evaluated for demo review: shared controls in Files,
Contacts/shared Profile actions and Preferences; Workbench's static multi-source
app catalog with native caches and ordinary shortcut addition. Check/build and
all browser scenarios have passing results, with one full-command Presenter
phone-click timeout and an unchanged successful isolated rerun explicitly kept
in EVD185. Native folder creation required a narrow supported Metro options
workaround for its reproduced empty-body request gap. No new transport/library
patch or package version. Manual AT and physical-phone review remain unclaimed.
CYC181 remains Active awaiting human review; no acceptance or delivery is inferred.

## Files design correction evaluated, 2026-11-13

The maintainer rejects the first-pass Files design mismatch and explicitly asks
for the supplied study to be followed closely, also reporting disappearing
location chrome when opening a view. The correction remains in CYC181 on its
verified dedicated branch. The location row stays fixed above independently
scrolling content; compact app actions, breadcrumbs and desktop/phone selected-
file rows follow the study. Existing file operations, native data and guarded
providers remain intact. Source/build and all twelve Chrome suites pass; EVD185
retains native selection/wheel/Back focus, error retention and design comparison.
No manual AT/physical-device certification or human acceptance is inferred.

## Additional Files review corrections, 2026-11-13

CYC181 corrects duplicate root projection, per-level location-menu indentation
and .ttl negotiation via the existing Viewer Metro client (text/turtle rather
than text/*). Phone visual/native checks and actual embedded/standalone HTTP
header assertions pass, along with source/build and affected Chrome suites.
EVD185 records a full-command limitation: managed-workspace transient timing
passes on retry, but Presenter second-slide click fails in full and independent
runs; no clean full-suite pass is claimed. Catalog/final styling pass separately.
Cycle remains Active awaiting review; no commit/integration or acceptance.

## Solid App Gallery roadmap lead, 2026-11-13

The maintainer asks to add investigation of https://solid-app-gallery.mpeters.dev/
as a suitable app-store base, or identify what it would additionally need. The
existing decentralized-app-store roadmap now retains the lead and comparison
criteria for current catalog, launch, mobile/accessibility, native data and
recovery workflows. Direct site retrieval failed and search returned no result;
no capability or suitability judgment is invented. This documentation-only
addition does not select the gallery, replace CYC181 implementation, or authorize
a new cycle, commit or publication. Current UI verification continues.

## Catalog and Contacts refinement ready for review, 2026-11-13

CYC181 now uses shared dialog styling for category list/details app discovery,
inline manual-link entry, More info with plain text/optional screenshots and
close-after-add; Contacts search/actions stay beneath its scrolling list. Final
source/build and targeted Chrome scenarios pass. Native checks cover category
keyboard navigation, More info focus, optional image requests, manual draft/error
retention, close/reopen, duplicates, source/cache recovery and long-list bottom
controls. The broad suite passes through Files views, then stops at the known
Presenter managed native-click assertion; no clean uninterrupted full-suite pass
is claimed. EVD185 retains evidence and limits; readable preview is restored.
Cycle remains Active, with no acceptance/commit/integration/publication. The
App Gallery roadmap lead is future research only. Preserve the unrelated
priorities document and pre-existing roadmap additions.

## CYC181 accepted for integration, 2026-11-13

The maintainer says “accepted the cycle, commit, merge and push please”. ACC186
accepts implementation 0bf0a7ae811a94fcfae9a564a94c0afef937658e and
evidence 2ac0ce5e0d79d8c129c926717693ef25660aade2. CYC181 is Accepted, superseding
earlier Active/pending notes. Current source/build and final catalog/styling
checks pass; the known managed Presenter native-click failure and validator
limitations remain explicitly accepted evidence qualifications. Direct normal
merge into latest main and push of main/cycle are authorized after exact
validation. Preserve unrelated presentation-link roadmap edits and the priorities
document. App Gallery remains future investigation; no new cycle or publication.

CYC181 delivery records exact accepted-product equivalence and prospective
integration validation in EVD185. A delivery audit found two culture references
in the first design commit using submodule instead of project coordinates; they
are corrected prospectively without rewriting history. Current references pass;
the two historical findings remain disclosed. Existing stock parser/base tooling
and Presenter native-pointer limits are retained, not claimed resolved. No
product behavior changed after acceptance.

## Lean-runtime cycle selected, 2026-11-13

After CYC181 delivery the maintainer selects smaller initial JavaScript in place
of the proposed Presenter reliability cycle. A measured source-copy probe and
concrete optional-authoring scope are presented; they confirm “lets do it”.
CYC187 is Active on verified spiral/CYC-20261113-QG24H-187-lean-runtime-sources
from main 0702a85. SRC188/DES189/IMP190/EVD191 retain scope/evidence. Runtime
feature datasets stay editable; readable inspection sources move to optional
matching static assets, without IDE UI/loader or normal automatic requests.
Update the earlier always-shipped source policy prospectively. Existing native
data/recovery, renderer, app boundaries and advisory budgets remain. Preserve
unrelated planning; no commit/integration/publication is authorized.

CYC187 now enters Evaluate, remaining Active pending maintainer acceptance.
Implementation separates optional authoring payloads; complete minified graphs
shrink 12–18% across the suite. Unit/build checks and native catalog/styling,
including readable mode and authoring-denied core tasks, pass. The full browser
command retains the unclassified Presenter click failure at :332; no clean
suite or defect resolution is claimed. EVD191 records cold-task and size data.
No commit/integration/publication was performed.

The maintainer subsequently accepts CYC187 and explicitly requests commit,
merge and push. ACC192 records exact implementation/evidence versions. CYC187
is Accepted; earlier pending notes are superseded. Normal integration against
latest main is authorized, with unrelated user planning excluded and preserved.


## Presenter recovery cycle evaluated, 2026-11-14

The maintainer confirms the proposed Presenter/embedded-view reliability cycle.
CYC-20261114-QG24H-193 is isolated from main fd45bc3 on verified
spiral/CYC-20261114-QG24H-193-presenter-reliability. SRC194/DES196/IMP197/EVD195
retain scope, diagnosis, confirmation and evidence. A fast native probe identifies
an initial-click test race: editor readiness precedes layout. The test now waits
for positive visible bounds while retaining native pointer/focus assertions.

A separate real editor reload -> Discard -> Retry restores saved text into an
invisible iframe. After the maintainer confirms “Yes, fix this recovery gap”,
Presenter clears inherited failure visibility only when the new provider confirms
readiness. The new phone/desktop recovery regression fails before the product
fix and passes afterward with preserved text and renewed native editing.

Source/build checks and all twelve Chrome suites pass uninterrupted. Captures
show restored focused editors; complete minified Presenter grows by two gzip
bytes to 132605. Native RDF, provider/draft ownership, transport and dependencies
are unchanged. Existing manual AT/physical-device, cold-offline and stock
Spiral-validator limitations remain explicit. CYC193 is Active in Evaluate,
ready for human review; no acceptance, commit, merge, push or publication inferred.


CYC193 review then reports a navigation trap on an unavailable slide with expired
credentials, persisting after login. A plain HTTP 401 image probe still permits
navigation, while a provider pre-invocation restore-error reproduces the trap:
leaving and Retry both fail prepare against an unready connection. EVD195 retains
the distinction; this is not yet a reproduction of real OIDC expiry. Exact user
message is requested. Product-gap confirmation for safe failed-startup release
and retry is pending; earlier input/visibility fixes remain intact. CYC193 stays
Active in review correction, superseding its previous readiness characterization.


The maintainer identifies “Proxy object could not be cloned”, reproducible by
Disconnect and switching slides, and confirms “Yes, fix failed-startup recovery”.
CYC193 now serializes managed embedded input through the existing wire helper
and freezes unstarted broker invocation during prepare, preventing delayed
content dispatch after safe release. Started views retain provider-owned edit
vetoes. Unit regressions cover real-channel proxy data, late readiness and
post-delivery vetoes. The final full twelve-suite browser command passes,
including an asserted disconnected managed session, slide switch/return/native
edits and independent failed-startup navigation/restored-access Retry. Source/
build and cycle SHACL pass. Complete minified Presenter is 132695 gzip B.
No automatic login retry or real OIDC expiry certification is claimed. Refresh
Workbench and Presenter to review both changed runtime boundaries. CYC193 is
Active in Evaluate again, awaiting human acceptance; no commit or integration.


## CYC193 accepted for integration, 2026-11-14

After confirming that the reported problem is gone and reviewing the remaining
cycle work, the maintainer says “accepted, commit, merge and push please”.
ACC198 records human acceptance of implementation
3901256556181e8d95b2227d47f8905471ec6d16 and verification
89487bf5685403bbf080b94d743f82771598f10b. CYC193 is Accepted, superseding
previous Active/pending entries. Normal merge against current main and pushing
main/cycle are authorized after exact integration validation. Existing manual
AT/physical-device, real OIDC and stock-validator limits remain disclosed.
No next cycle, npm publication or deployment is selected.


## Notebook documents cycle ready for review, 2026-11-14

The maintainer agrees to Notebook, confirms one document containing rich-text
blocks, clarifies loading/saving different documents, then resumes implementation.
CYC199 is isolated on spiral/CYC-20261114-QG24H-199-notebook from accepted main
db0de64. SRC200/DES202/IMP203/EVD201 retain the confirmed gap, design and evidence.

The app supports New/Open/Save/Save As, separate account-scoped native Turtle
recovery copies, conditional Pod saving, ordered rich-text blocks, formatting and
native/button split/join and boundary movement. It reuses published notebook
controller 0.1.0 and editor 0.1.1 plus existing SimplyFlow/Metro/local/RDF helpers.
The published editor runtime was compared with the accepted temporary build and
is identical; Presenter/Viewer now also resolve the published dependency from npm.
The controller stays outside other app graphs. Workbench and catalog expose
Notebook, using supplied artwork.

Source/build and a complete thirteen-suite browser run pass. A final Notebook-only
navigation-order correction then passes source/build and extended native checks;
EVD201 records the exact scope rather than claiming another uninterrupted full
run afterward. Phone/desktop images were inspected. Native document/cache failure,
unknown-RDF, conflict/no-ETag recovery and IME evidence remain distinguished from
manual AT, physical-device and real-provider certification. Full minified graph
is 130015 gzip B with auth callback; cold usable edit about 540 KB / 8 requests /
11.2 s in the uncompressed slow fixture. CYC199 stays Active in Evaluate awaiting
human acceptance; no commit, merge, push or publication authorized or performed.


CYC223 accepted-delivery audit preserves exact product equivalence to its passing
checks and verifies introduced historical references as strict ancestors. The
stock integration parser limitation remains disclosed; hierarchical-base plus
exact pinned-ontology adaptation passes prospective integration. Final target/
candidate are revalidated immediately before the authorized normal merge.
No product changes follow acceptance; the unrelated icon archive stays untracked.


## Merged cycle branch cleanup, 2026-11-16

The maintainer says “I don't think we need to keep cycle branches after they've
been merged”. Retain causal commits through normal merge history, then delete
merged spiral/CYC-* branches locally and remotely after main is pushed. Keep
unmerged branches. This supersedes earlier instructions to retain/push a cycle
branch after delivery. Apply to CYC254 and already-merged project cycle branches
whose ancestry is mechanically verified against main.

## CYC260 reader/editor review refinements

CYC260 remains Active on spiral/CYC-20261117-QG24H-260-pdf-annotations. Positive
feedback on scrolling/outline is not whole-cycle acceptance. Latest corrections
cover compact outline, stable paper scale with sidebars, local reading settings
and per-document positions, native Cobalt fragment preservation, and Save/Close
annotation dialogs with floating formatting and hyperlink entry. The authorized
upstream importer is now published by the maintainer as Cobalt 0.2.0 and is
adopted through npm. No Workbench commit, merge or publication is authorized.
Semantic HTML/ARIA review is recorded as future roadmap work.


Further CYC260 reader review adds inline paragraph controls, lazy thumbnails,
phone overlay handles, responsive restoration, multi-resource author/color and
writing-destination handling, empty-note removal, Ctrl/Cmd+Enter saving, and
compact annotation cards. The icon-only All annotations toggle and Contacts-style
search operate on loaded groups; visible mode uses the same groups with valid
visible anchors, independent of the selected writing destination. Whole-card
clicks navigate, metadata shares a row, and page numbers float bottom-right.
Hover uses background emphasis and clears on exit. The chat icon alone toggles
the sidebar. EVD264 retains final checks and broad-suite failures. CYC260 remains
Active and uncommitted, without inferred acceptance or integration authority.


CYC266 Find and resume reading is confirmed and Active on
spiral/CYC-20261117-QG24H-266-find-resume-reading from main 3a63f96.
Search sidebar, deliberate local bookmarks and reading-position recovery are
in scope; paged reading follows later. SRC267/DES268/IMP269/EVD270 retain scope
and evidence. No acceptance or commit/integration authority is inferred.


CYC266 is now ready for review: search sidebar with contextual multi-page matches
and exact highlight navigation, named local bookmarks with per-document/global
lists, and geometry-aware position restoration. Source/build, final Documents
Chrome and ten-app layout pass. Required broad suite stops on Files metadata
fetch in demo styling; EVD270 retains details, prior failed probes and limits.
Bookmarks are account/device-local; Pod synchronization is future work. CYC266
stays Active; no commit, acceptance or integration is inferred.


CYC266 latest review corrections are evaluated: mutually exclusive bookmarks/
search/outline/thumbnails during cross-document navigation and restoration;
compact bookmark rows with no inherited list indent, conditional delete overlay
and empty unnamed labels; numeric page sorting for bookmarks and annotations.
Final Documents Chrome, all-app layout and source/build checks pass. EVD270
retains the broad Notebook title-split failure and intermediate test evidence.
Cycle stays Active awaiting review; no delivery authorization is inferred.


CYC272 paged reading is confirmed and Active on
spiral/CYC-20261117-QG24H-272-paged-reading from accepted main 6e61f15.
Continuous/single/spread modes, remembered preference and position, narrow-screen
fallback, keyboard navigation and existing reader workflows are in scope.
SRC273/DES274/IMP275/EVD276 record scope/evidence. No acceptance or commit inferred.


CYC272 is ready for review: continuous/single/spread reading, compact toolbar
mode selection, native page keys, bounded lazy page rendering, exact page and
fraction preservation, remembered mode and narrow-screen single-page fallback
without losing the spread preference. Source/build, final Documents and all-app
layout pass; required broad browser command completes successfully. EVD276 keeps
probe failures and verification limits. No manual AT/physical-device certification,
acceptance, commit or integration is inferred; CYC272 stays Active.


CYC272 sizing/menu review is ready: spreads use current paper width, compensate
per-page padding and expand after sidebar closure, preserving zoom and position.
Reading mode is an icon-only native dropdown with a small down-chevron inside
the existing 44px height; shared styling and keyboard scope are reused. Final
source/build, Documents native interaction and all-app layout checks pass. Final
broad suite stops at Presenter phone-filmstrip visibility (:641), unclassified;
EVD276 retains the failure and prior successful runs. CYC272 stays Active, with
no acceptance or delivery authority inferred.

CYC272 review now confirms stable zoom with a first-wide unobstructed spread
reference, both axes fitted by default, and explicit zoom-in allowing overflow.
Document-local edge chevrons turn pages or spreads and omit unavailable
directions. The reference is account/device-local and survives reopening.
Final source/build and focused phone/desktop Chrome checks pass. EVD276 retains
the updated width/height, resize, navigation and reload evidence. The cycle
remains Active for maintainer review.
The final full browser run stops on a Launcher shortcut focus timeout. The
Launcher retry and focused Documents scenario pass on the same build.

CYC272 review after zooming and narrowing uses the paper frame for automatic
single-page fallback and accounts for the scrollbar when fitting a spread.
The saved mode, zoom and current page survive the fallback. Focused Chrome and
source/build pass. CYC272 remains Active.

## CYC272 accepted for integration, 2026-11-18

The maintainer says “perfect. accepted.” ACC-20261118-QG24H-277 accepts implementation
`eb6b541d2e95458795cedc0da0ed12e6fe5433dc` and verification
`e67b38081e39172fd89f30e658cee9492372c7c5`. The accepted reader includes continuous
reading, single pages and spreads, whole-page default fit, edge controls,
and automatic fallback when a zoomed spread would overflow. Standing
delivery authorization covers normal merge, push and merged-branch cleanup.

## CYC278 accepted for integration, 2026-11-18

The maintainer accepts dropping and pasting web shortcuts, optional anonymous
metadata discovery and the per-identity service preference. The Trello check
confirmed that a signed-in tab can show title details beyond the anonymous
response. ACC-20261118-QG24H-281 records acceptance and EVD-20261118-QG24H-280
records the broad-browser paging timeout and independent passes. Standing
authorization covers normal merge, push and merged-branch cleanup.

## CYC282 accepted for integration, 2026-11-18

The maintainer accepts the Workbench design extension with the `solid` prefix
and semantic HTML examples. ACC-20261118-QG24H-285 binds the implementation
and verification. Standing authorization covers normal merge, push and
merged-branch cleanup.

## CYC286 accepted for integration, 2026-11-18

The maintainer accepts direct model bindings in Contacts and the design
example. ACC-20261118-QG24H-289 binds the implementation and verification.
Standing authorization covers normal merge, push and merged-branch cleanup.

## CYC340 People review corrections, 29 November 2026

The maintainer clarifies that entering only an organisation name must create
and link a named entity without an extra confirmation. This supersedes the
offer-only interpretation. Field completion, Done and record/source changes
commit to the current source; native local creation keys retain retry identity.
Failures retain the draft and report through the existing toast.

The reported Firefox Save in failure was narrowed by their console output to
a choices object replaced by scalar "0", with correct dark colours. Editor
and destination controls now use SimplyFlow option lists, preserving the choices
independently of selection. Focused Chrome/Firefox and source/build checks pass;
EVD343 preserves the exact diagnostic, browser scope, broad-suite qualifications
and final graph size. Cycle remains Active on its dedicated branch; no human
acceptance or commit/integration is inferred.

CYC340 review now moves the existing-record Save in control to the action bar
and styles source/type/property selects like the text inputs, with no border,
pane-aware dark/light surfaces, retained chevrons and keyboard focus. The
first-writable-containing-source default was already present and is retained.
Chrome/Firefox phone/wide probes and source/build checks pass; EVD343 records
the broader command separately. The maintainer confirmed the previous empty
select bug fixed, not the entire cycle accepted. No commit or integration.

CYC340's latest review replaces the action-bar source select with a Save in
button opening the existing popover/menu design. Current writable addressbooks
are listed and the destination marked; first-writable-containing-source defaults
remain. Firefox phone placement reuses solidToolbarPlacement with SimplyFlow
events/style binding. Final source/build, focused Chrome/Firefox, general app
and source-specific recipient checks pass; EVD343 records the broader-suite
limitation and 208231-byte advisory graph size. Cycle remains Active/uncommitted.
