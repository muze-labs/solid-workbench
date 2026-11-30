# Solid Workbench UI overhaul

## Files detail vertical space, 30 November 2026

[CYC360](../.spiral/cycles/CYC-20261130-QG24H-360.md) refreshes `app.css`,
`list-detail.css`, `files-example.css`, and `viewer-example.css` to
`solid-design` `4d9d4d7` (`3801b2c`). Files now heads the list pane with its
folder header (sticky on list scroll, aligned with People), giving details and
previews the full viewport height beside the account corner. `.solid-detail-head`
reserves the context band for future sharing info, uses a plain-text ellipsis
filename sharing one line with actions, folds tight actions into `⋮` More,
hides Back on wide screens until focus, and fills previews edge-to-edge in
Files and standalone Viewer. Accepted on 30 November 2026
([ACC364](../.spiral/acceptance/ACC-20261130-QG24H-364.md)). Text-viewer
Wrap/Copy controls, Files sharing, and Notebook/Documents/Presenter remain
future cycles.

## Account and the account corner, 29 November 2026

[CYC350](../.spiral/cycles/CYC-20261129-QG24H-350.md) refreshes the upstream
CSS to `solid-design` `81d4968`. It moves **Account** onto the solid-design
Account pattern: a connection step with a record head and action rows, a
log-out step that says what stays on the device, sign in, switch account and
a waiting step while the provider's window is open. The account corner menu
now lists **profile**, **account** and **preferences**. In Profile itself, the
name opens Account while viewing your own profile. The merged cycle deferred
device-data removal, the welcome and **get a pod** steps, provider-address
sign-in, and Profile and Preferences frame dialogs.

The local follow-up adds shared frames across the app shell and direct
provider-address sign-in. Files and Viewer interiors follow this work, then
Notebook, Documents and Presenter.

## Solid-design refresh, Profile and Preferences, 29 November 2026

[CYC345](../.spiral/cycles/CYC-20261129-QG24H-345.md) refreshed
`packages/solid-design/upstream/` to `solid-design` `53ec15b` (retaining
`people-example.css` at `3f99575`), switched the build to one shared
`solid-design.css` plus small per-app example sheets, added suite-wide
`apps:accent` highlight colour persistence, and migrated **Profile** and
**Preferences** while leaving `apps/account/` untouched. Accepted on 29
November 2026 ([ACC349](../.spiral/acceptance/ACC-20261129-QG24H-349.md)).
Next step requested by the maintainer: inspect the updated `solid-design`
repository to align Preferences, Account, and Profile dialogs before continuing
with Files & Viewer and Notebook/Documents/Presenter.

## Current People cycle, 29 November 2026

[CYC340](../.spiral/cycles/CYC-20261129-QG24H-340.md) continues the People
browsing/picker and collection/editing stages after CYC325, using the
[independent conformance assessment](../.spiral/people-design-conformance.md)
and subsequent maintainer decisions. It selects a clean `/people/` route/code
rename without Contacts aliases, closer example interactions, multi-book
editing and organisation links. The contacts picker is included. Opening a
book through the existing file picker is included; changing that picker's
implementation or design is not.

The latest scope supersedes the earlier route-compatibility and People
vocabulary-management direction below. Embeds, custom-predicate/vocabulary
editing and multi-book deletion/undo are deferred. Historical descriptions of
the accepted pilot remain evidence of that version, not requirements to retain
its extra controls. Necessary additions require a concrete WP8/solid-design
design. CYC340 was accepted on 29 November 2026; ACC344 records human acceptance.

## Original rollout plan

Proposed implementation plan, 28 November 2026. The reference is the
solid-design exploration at `3f99575`. Its guide, HTML examples and
settled interaction choices describe the experience to build. Its
JavaScript illustrates interactions. Workbench owns their implementation
in its existing SimplyFlow features, native HTML, The DS and Solid stack.
This plan covers the ten apps currently under `apps/`. Each implementation
cycle begins with a confirmed goal and ends with maintainer review.

## Starting point

| Current Workbench behavior | Change the user should experience |
| --- | --- |
| The shared header renders the app toolbar beside the title and account controls. Contacts also has commands beneath its list. | Keep the title and account corner at the top. Put primary list commands at the bottom and detail actions at the top of the pane they affect. Embedded pickers and editors get one set of task controls. |
| Contacts already groups by initial, has a phone Back button, and binds its visible search field to a SimplyFlow model. Its rows are command buttons. | Reveal search from the app bar, jump by letter, follow a record link, and use browser Back or the visible Back control to return to the same row. Keep the search, scroll position and focus. |
| Contacts and its picker discover named books and linked items. Today the chooser opens one book. | Show selected collections together, remember the workspace selection and distinguish the origin of each editable value. Combined records remain attributable to their individual source graphs. |
| Files already provides an upload-and-select picker. Launcher already opens saved shortcuts. Notebook, Presenter and Documents have their own editing and reading workflows. | Apply the new language to real workflows, including their empty, disconnected and failed states. Keep their distinctive controls and use the existing providers. |

The production starting points are the [shared header](../packages/solid-app-ui/src/account.html),
[design components](../packages/solid-design/README.md),
[Contacts list](../apps/contacts/src/list.html) and
[Files composition](../apps/files/src/index.html). The
[app roadmap](solid-apps-roadmap.md), [component roadmap](workbench-component-roadmap.md)
and [broker roadmap](solid-capability-broker-roadmap.md) govern the related work.

## Delivery order

These are reviewable outcomes. Where a row contains several apps or a new
data workflow, take one demonstrable task through review before expanding it.

| Order | Work | Demonstration for review |
| --- | --- | --- |
| 1. People browsing and the recipient picker | Start on a phone with a populated book. Implement the sticky title and account corner, persistent People app bar, search command, letter tiles and aligned pictures or initials, and a readable detail card with frequent actions first. Use normal links for record navigation and native controls for picking. Widen to two panes. Introduce only the shared theme and components used here, with opt-in layout while other apps migrate. | Find a person, open the card, use Back and Forward, reopen a deep link and return to the same search result. From Files, pick one of several WebIDs, review a full-card request separately, and cancel back to the caller. Repeat with a cached book offline and in a narrow provider frame. |
| 2. Collections, contact editing and Profile | Show a workspace’s selected books, with source labels, a remembered filter and a writable destination for a new contact. Combine matching identities for display. Then implement the in-place Edit/Done interaction in the shared contact/profile view. Use friendly property labels, keyboard-operable rows and native datalists where appropriate. Keep public Profile and private address-book edits visibly distinct. | Display one person from two books, one read-only. Edit a writable value, inspect the correct source document, and reopen both. Exercise repeated and structured fields, group review, vCard preview, a competing edit, and an offline draft after reload. Verify that edits survive reload locally, that typing stays responsive on a slow connection, and that sync reaches the correct Pod resource when available. |
| 3. Files and Resource Viewer | Apply list and detail navigation to folders, breadcrumbs, row actions, views and picker mode. Put the primary actions where they remain reachable on a phone. Show provider loading, blocked access, failure, retry and open-in-app in the host. Use compatible views available through the existing provider contract. | Browse from a Pod root, preview a file, return to its folder, upload and select from another app, and recover from a failed preview. Check embedded and standalone Viewer, keyboard cancellation and focus return. Verify conditional tombstones through the existing deletion flow. |
| 4. Launcher, Account and Preferences | Apply the tile grid and account corner to the workspace home. Preserve saved screens, links, placement, account recovery and Inspect. Apply the theme, accent choices and form patterns to the real preferences and connection flows. Verify standalone, managed and embedded layouts. | Reopen an existing workspace, launch a saved deep link, rearrange a tile by keyboard and touch, change appearance, and reconnect without losing a draft. Review live widgets separately against the broker roadmap when a real provider is available. |
| 5. Notebook, Documents and Presenter | Start with Notebook’s scrolling title and space for cells. Apply the shared actions to existing block editing, links and collections. For Documents preserve continuous, page and spread reading. For Presenter preserve the filmstrip, slide regions and embedded editor. Review each app in its own core task. | Reopen and edit a notebook, recover an offline edit, read the same document position after reflow, and switch slides while editing in a narrow pane. Return focus correctly when closing a toolbar or provider. |

The exploration’s Zett cards guide property/value display and editing. Zett
itself is a separate app intake on the suite roadmap. Executable notebook
cells, new file indexes, shape-based provider discovery and new widget
permissions each need their own product and data contract. Existing vCard
import and group review stay in the migration even where the example is
unfinished.

## Implementation and review in each cycle

- Capture the current core task on a phone before editing. Compare it with
  the corresponding exploration screen, including search, selected, empty,
  loading and error states. For apps without a matching screen, review the
  first task layout with the maintainer before extending it across the app.
- Extend the in-repo design package and shared app UI through named,
  editable features. Keep the DS adapter and layer order, square surfaces,
  light typography, accessible accent text, visible focus and reduced
  motion. Keep collection colour secondary to a readable source label.
  Bind lists, visibility and commands with SimplyFlow. Use model options
  for search and filtering. Use the reference CSS directly and keep its demonstration scripts in the exploration.
- Verify navigation through existing [launch context](solid-app-launch-context.md),
  including resource URLs with their own fragment, standalone links,
  managed restore and embedded cancellation. Retain app navigation in
  Launcher. Use native browser history where the user is navigating.
- Keep native RDF identity, unknown statements, multiple values and source
  ownership through edits. Reuse Metro, the existing storage, conflict
  checks and capability disclosures. Compare writes on a disposable Pod.
  Test offline with and without cached data, reload, expired sign-in,
  reconnection and conflicts. Surface what is saved locally and what
  reached the Pod.
- Run `npm run check` and `npm run test:browser`. Exercise small and wide
  layouts, constrained frames, zoom, touch, real keyboard and screen-reader
  use. Record automated, manual and maintainer findings separately. Check
  browser history, native dialogs and focus in Chrome and Firefox. Record
  Safari coverage explicitly when assessing the phone workflow.
- Compare cold bytes, requests and elapsed time to the first usable task
  on the same connection profile before and after. Include CSS, images and
  fonts, and the complete app JavaScript graph with auth callback. The
  200,000-byte gzipped JavaScript target is advisory. Inspect one migrated
  feature through Workbench’s inspector and smoke-test existing consumers
  whenever a shared component changes.

## Maintainer decisions, 28 November 2026

- Finish CYC320 on its agreed scope first. Verify collection discovery and
  picker contracts in their current forms. Layout, navigation and multi-book
  presentation belong to the subsequent People pilot and collection work.
- Use **People** as the user-facing app name across the suite. The pilot
  can keep the existing Contacts route and capability identifiers so saved
  links and callers continue to work.
- A full-card recipient request returns the reviewed merged person from the
  visible books. Offline, the user can send a reviewed partial card after
  seeing which contributing book is unavailable. A WebID-only request
  returns the chosen WebID. Offer a locally edited WebID pending group
  review with a clear label. Sending that identity does not approve a group change.
- If a cached source's write access is unknown, allow a local draft, label
  it pending and show the result of synchronization.
- All edits are local-first, including public Profile edits. Persist an edit
  on the device and sync opportunistically. Typing, navigation and local
  persistence must stay responsive when a Pod is slow or unavailable. Test
  reload with sync pending, reconnection, a conflicting edit and progress
  through sustained typing. Keep the destination and sync state visible.
  Existing consent for an action that affects groups still applies.
- Switching workspace from inside a managed app changes only that app’s
  workspace. Launcher alone opens or closes other apps. Test with two open
  apps and a pending edit. The switching app should show its new workspace,
  the other app should retain its workspace and open state, and any pending
  edit must sync to its original destination.

## Cycle handoff

The maintainer accepted CYC320 on 28 November. Its four workflows supply
the starting point for the People pilot. Workbench keeps the OIDC nonce
for every issuer, and the maintainer owns the issuer repair. The
[suite roadmap](solid-apps-roadmap.md#cyc320-follow-up-after-acceptance-28-november-2026)
tracks the remaining verification, performance and interoperability work.

The maintainer accepted the [CYC325 People pilot](../.spiral/cycles/CYC-20261128-QG24H-325.md)
on 28 November 2026. Its [evaluation](../.spiral/evidence/EVD-20261128-QG24H-328.md)
covers browsing and editing, the shared command bar, keyboard focus and
reviewed recipient selection. The [remaining People design work](#remaining-people-design-work)
is deferred to future cycles.

## Launcher home

The maintainer [accepted Launcher](../.spiral/acceptance/ACC-20261128-QG24H-334.md)
after People. The workspace title, account corner, menus, shortcut
grid and screen navigation use the design reference. Keep the supplied
full-colour app artwork in the tiles, plus user and external icons.
The floating Add apps button and catalog, shortcut settings, accessible move
targets, diagnostics and recovery are production controls without an exact
home-screen counterpart. Account and Preferences retain their own app cycles.

Live widgets, their sizes and provider-specific content remain on the broker
roadmap for feature review. The example's fixture cards do not supply a data
source for a real workspace.

## People property vocabularies

Offer known properties under friendly labels. Refer to each published
ontology by its durable URL. An ad hoc ontology may live on its author's
personal Pod. Its property IRIs appear directly as predicates in a
contact's native Turtle. The URL identifying a vocabulary can differ
from the namespace of the terms it describes.

In **Collections → Property vocabularies**, People accepts a published
URL and requests Turtle. It remembers the URL as an RDF link on the
device and caches supported text and link definitions. The user can
inspect the URL, refresh it, or forget it. An offline addition waits for
connectivity. A failed refresh preserves the last usable copy.
A URL can be reused by anyone with access to the published document.

Track final response URL support in published Metro Core. Version 0.9.4
wraps a followed response and loses its retrieval URL. When a redirect
leads to Turtle with relative property IRIs and no absolute base, People
needs the final document URL to interpret them. A durable URL that serves
Turtle directly, or redirects to absolute definitions, works with the
existing client.

## People design comparison

People ships the component styles and the People example's card and editor
styles from solid-design revision `3f99575`. The build combines the
licensed copies into one local stylesheet for the app and its picker.
The source package is private. The input files, revision and update
instructions live in [the CSS directory](../packages/solid-design/upstream/README.md).

| Existing People surface | Design elements used |
| --- | --- |
| App header and account | Context line, display title, slanted account corner, menu and menu items |
| Browse and search | Letter tiles, alphabet index, square portraits or initials, row notes, bottom command bar and search field |
| Read a contact | Responsive list and detail panes, contact heading and byline, action rows, labelled properties, address-book colours |
| Edit a contact | Square portrait and photo action, inline property rows, repeatable phone, email and website rows, property picker and Done |
| Request failure | Design-system toast with an explicit dismiss button and keyboard focus return |
| Choose a recipient | Selectable contact rows, letter index, search, confirm and cancel actions |
| New contact and Address books | Short dialog frame, close corner, title, radio choices, book checklist and bottom command bar |
| Import and access reviews | Panel headers and footers, labelled fields, buttons and checklists |

### Existing workflows without a matching example

These workflows use design-system controls. Their content and sequence
remain specific to Workbench.

- **Group and deletion reviews.** Show the effect of a WebID change on
  SolidOS groups and the tombstone destination before a deletion.
- **vCard import.** Select a file and destination, then review duplicates,
  skipped fields and the records to include.
- **Sharing disclosure.** Identify the requesting app, choose a WebID and
  review the actual merged RDF, including pending identities or missing
  sources for a partial offline card.
- **Native profile fields and drafts.** Keep the stored full name, separate pronouns, public profile colors and Discard draft action in the inline editor.
- **Access, sync and recovery.** Review a pending write, check access to a
  source, retry sync or recover contacts from an earlier device store.
- **Inspection and provider recovery.** The account menu exposes the
  Workbench inspector when enabled. Embedded tasks retain the existing
  provider loading, retry and recovery controls.
- **Ontology management.** Add, refresh or forget a published Turtle
  vocabulary and show the status of its cached definitions.

### Remaining People design work

Compare these items with the People example at `3f99575` when selecting
a later cycle. The list, editor, picker and dropdown alignment above were
accepted in CYC325.

| Surface | What to review or add |
| --- | --- |
| Header and search bar | Let the context line scroll away while the title and account corner remain visible. Compare the separate search bar and its result count above the app commands at phone and desktop widths. |
| Browse, search and empty panes | Distinguish an empty book, a search with no matches, and all books hidden. Use the reference's title, guidance and **Choose address books** action where applicable. Show the choose-a-person prompt in the empty detail pane. |
| Address books and workspaces | Group books by this workspace, other workspaces and temporarily opened books. Show owner, read-only status and count. Offer the Files picker, a temporary or remembered opening, a preferred writable book and a destination on the new-contact form. The account corner's workspace switch affects only the current managed app. |
| Combined cards | Show the source beside each value and action, with readable book names as well as colour. Show which values are locked inline and where new values will go. Build on the existing source-specific editor and merged-card review. |
| Person and organisation cards | Follow a person's organisation link and show the people and roles on the organisation's card. Review organisation kind, the **you** label and suggestions for creating or linking an organisation. Preserve explicit RDF identity when names match. |
| Contact fields and photos | Review typed phone and email labels such as **call work**, structured name fields where present, suggestions, and keyboard navigation between editable rows. Compare photo change and removal with the example while preserving local drafts and multiple stored values. |
| Linked records | Show friendly labels and destinations for linked values and **same as** records. Review embedded previews, choice of a compatible viewer and **Open in Zett** with the provider roadmap. Keep ordinary links usable when a preview is unavailable. |

Retain physical-phone, Safari and human screen-reader review. Track cold
picker startup and the advisory JavaScript budget. The Notebook collection
reload timeout and the separate Assistant preview check remain open suite
verification items. See the [cycle evidence](../.spiral/evidence/EVD-20261128-QG24H-328.md).
