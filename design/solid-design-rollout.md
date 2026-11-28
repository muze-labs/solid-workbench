# Solid Workbench UI overhaul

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
| 1. People browsing and the recipient picker | Start on a phone with a populated book. Implement the sticky title and account corner, pane-owned app bar, search command, letter tiles and aligned pictures or initials, and a readable detail card with frequent actions first. Use normal links for record navigation and native controls for picking. Widen to two panes. Introduce only the shared theme and components used here, with opt-in layout while other apps migrate. | Find a person, open the card, use Back and Forward, reopen a deep link and return to the same search result. From Files, pick one of several WebIDs, review a full-card request separately, and cancel back to the caller. Repeat with a cached book offline and in a narrow provider frame. |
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
  for search and filtering. Keep the exploration out of the runtime graph.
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
Select the pilot’s goal with the maintainer before starting its branch.
