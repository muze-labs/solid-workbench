# People design conformance review

Assessment and retained discussion, 29 November 2026. The maintainer selected
[CYC340](cycles/CYC-20261129-QG24H-340.md) after the decisions below. The cycle
is Active; no implementation or human acceptance is claimed at opening.

People already uses the solid-design visual vocabulary, but its shell,
collection model and editing workflow do not yet reproduce the example.
The largest difference is that opening an editor prevents navigation to
another record until Done or Discard. The example keeps editing active
across records and saves changes as the user works.

The maintainer requests the People name in the route and code as well as
the interface. They subsequently clarified that compatibility with the old
Contacts naming is unnecessary because nothing has reached production.
The proposed rename is therefore clean, without old-route or code aliases.
Preserving records and drafts is a separate concern from retaining old names.

## Agreed scope for the next planning discussion

The maintainer wants to skip embeds and custom-predicate editing for now,
so effort goes into the core People workflows. These differences from the
example are deliberate deferrals, not requirements for the next scope.

- Defer embedded linked-content previews, compatible-view selection and
  provider integration for those views. Ordinary links and navigation between
  people and organisations remain in scope.
- Defer generic property creation/editing, custom vocabulary management and
  arbitrary RDF editing. Plan to leave the existing custom-property and
  vocabulary controls out of the normal People workflow. Keep the editor
  focused on supported contact fields and explicit organisation relationships.
  This does not exclude adding a supported optional field through a compact
  property/value row; the maintainer specifically requests that interaction
  under More, without arbitrary predicates.
- Continue to preserve unknown predicates and structured values in the native
  RDF when editing supported fields. Simplifying the UI must not remove data.

These scope decisions were made during discussion and now govern CYC340.

### Picker scope clarification

The maintainer requests an independent assessment beyond the reported issues.
The contacts/recipient picker is explicitly in scope, including its caller
integration, WebID and contact-card modes, filtering, review, cancellation and
offline behaviour. The maintainer clarifies that adding the existing file
picker to People's address-book opening flow is in scope; redesigning or
changing the file picker itself is not. Reuse its existing capability contract.
Existing file/photo-picker integrations remain, without changing their picker
UI. Files can also be a caller used to verify the contacts picker.
This corrects the earlier overly broad interpretation of the exclusion.

### Independent assessment, 29 November 2026

The reported defects are symptoms of a broader mismatch: Workbench uses the
reference's styles over a different scrolling composition, a primary-book
editor and a separate technical recipient-selection screen. Isolated styling
patches will not establish the agreed interaction. Recompose those workflows
around the example while retaining the existing native data, ownership and
selection safeguards. A replacement transport, parser or capability protocol
is not indicated by this assessment.

Priority within the already agreed work order:

1. **Shell and navigation:** correct the scroll owner, title, separate search
   bar, responsive panes and empty states together. Apply the same composition
   to the contacts picker, using the guide's actual contact-picker example.
2. **Book and editing ownership:** remove the primary-book restriction, make
   the chosen write destination explicit, and retain per-value sources in
   the combined editor. Hiding a book must not forget it; the default write
   book must not force it to remain visible.
3. **Valid local saves:** implement the agreed separation of incomplete local
   input from valid native changes. A disposable probe found that the current
   linked-book staging path accepts `email: "unfinished"` and
   `phone: "not-a-phone"` as pending native card changes. Existing drafts alone
   do not enforce the newly agreed validation policy. Navigation must also
   stop treating an unchanged open editor as a reason to block another record.
4. **Usable contacts picker:** replace raw-card review with an understandable
   selection/review flow, match the guide's index/search/filter/cancel controls,
   and preserve distinct WebID versus full-card disclosure. Its current safety
   checks are valuable; its presentation needs work.
5. **Organisation and contact rows:** implement actual organisation navigation
   in both directions, organisation-specific fields, supported property/value
   rows, typed contact-point labels and the example's row keyboard behaviour.
   Remove repeated fields and source-debugging UI from the normal card.
6. **Robust combined display:** separate display projection from export
   restrictions. A second disposable probe found that a native card with a
   shared anonymous value on unrelated predicates makes `mergedPerson` reject
   the whole combined view through `describeRecipient`. Deferring arbitrary
   property editing must not make unfamiliar RDF break ordinary viewing.

The last two functional findings are independent of the maintainer's reported
scrolling, property styling, organisation links and secondary-book editing
issues. Sections 15–17 record their evidence and the picker comparison.

Evidence: current Workbench HEAD remains `f4fb03d`; code and templates were
traced through shared helpers and actual caller/selection paths. Four existing
test files passed: `recipient-picker.test.mjs`, `recipient-data.test.mjs`,
`linked-address-book.test.mjs` and `profile-patch.test.mjs`. Disposable in-memory
probes reproduced the validation and combined-display gaps without Pod writes.
Passing tests support the existing data contracts, not visual conformance.
No new browser, phone, screen-reader or live-Pod verification was performed.
The previous browser connection attempt found no available browser.

## Maintainer decisions from the discussion

1. **Order:** clean rename, then layout, address-book selection and editing,
   followed by the remaining supported field and card interactions.
2. **Combined records:** use the example's combined card/editor with source
   ownership on values. Do not retain a separate source-inspection view;
   the maintainer regards it as debugging information.
3. **Organisations:** when a typed name has no matching record, offer to create
   an organisation; never create it automatically. The maintainer subsequently
   chose a named organisation entity for SolidOS compatibility, rather than
   the proposed name-only fallback. On acceptance, create an identified
   `vcard:Organization` with `vcard:fn` and index it in the selected address
   book using the SolidOS structure. Retain the person's
   `vcard:organization-name` alongside the explicit relationship for clients
   that display the literal affiliation. Selecting an existing organisation
   reuses its identity; matching names alone must not merge entities.
4. **Write address book:** remember the current default. Let users select from
   available destinations when adding either a person or an organisation.
   Existing edits follow their source book when writable. If it is read-only,
   use another writable book in which that person is already listed; otherwise
   ask the user to choose a book. Show a selectable write-address-book option
   in edit mode for each record/entity, so the destination is visible and
   changeable. An explicit choice takes precedence over automatic selection.
5. **Incomplete input:** retain unfinished or invalid input only in local
   recovery storage. Only fully qualified, valid input becomes saved contact
   data eligible for Pod synchronization. Navigation and reload must preserve
   local drafts; invalid input must not replace the last valid saved value.
6. **Deletion:** defer multi-book deletion and undo.
7. **Failures and multiple values:** show access failures in a toast with a
   dismiss button. Different sources may assert different values for the same
   subject/predicate: list all distinct values with their source ownership,
   rather than treating disagreement as a conflict or forcing one winner.

Writing to an alternative book cannot change or remove assertions in the
read-only source. Both values remain visible. Changing the selected write book
must not silently move a record or copy the entire combined graph. Preserve
native identity and keep edits scoped to the chosen destination and intended
statements. Several eligible fallback books can be resolved using the current
default when applicable; keep the selected destination visible to the user.
The exact tie-break and default scope are implementation design details to
document before coding, not reasons to add another settings interface.

The explicit UI additions to design are the per-record write-book selector
and the dismissible access-error toast. Reuse the example's Save to selection
pattern and solid-design notification styling. The later feedback on More
also proposes a bounded adaptation: a native property select in the example's
property/value row, limited to supported fields. Draft their placement, wording
and phone/keyboard behaviour before implementation. Dismissing a toast dismisses
the message, not a pending edit. Announce the failure accessibly without moving
focus away from the user's current task.

### Organisation format findings

Checked against W3C's vCard RDF Note of 22 May 2014, the Solid address-book
extension note, and SolidOS contacts-pane revision
`ebb2f076913de0c03eccd96bfd16bcffb9c02ceb`.

- An organisation **name on a person's card** can be a string:
  `vcard:organization-name "Northlight Design Studio"`. The vCard mapping
  permits this without a separate organisation resource. SolidOS uses this
  predicate in a single-line text field. A name alone is therefore valid
  contact information, not necessarily an incomplete organisation link.
- An organisation **listed as its own address-book entry** is represented by
  a resource with `rdf:type vcard:Organization` and `vcard:fn`. SolidOS's
  creation code generates an IRI and writes those statements to the card,
  with its name and `vcard:inAddressBook` membership in the name/email index.
  The user can supply just its name; the app supplies the identifier and type.
  No external website, public WebID or pre-existing organisation IRI is needed.
- The inspected SolidOS creation workflow also insists on a selected group.
  This is a requirement of that workflow, not evidence that the base vCard
  vocabulary or every Solid address-book client requires group membership.
  Do not introduce group UI solely to copy that implementation detail.
- A string label cannot itself be followed as an organisation record. Creating
  a linked organisation after the user accepts the offer supplies that identity.
  Preserve existing name-only affiliations on read and unrelated edits, but
  use a named entity for new organisation affiliations. The maintainer chose
  this over the earlier proposal to save only the typed name if creation is
  declined. Declining creation does not authorize minting an entity: leave the
  unfinished new affiliation in the local draft until the user selects or
  creates an organisation, or clears that input.

Sources: [vCard RDF identification and organisational properties](https://www.w3.org/TR/2014/NOTE-vcard-rdf-20140522/),
[address-book extension note](https://github.com/solid/contacts/blob/main/vcard-extension-addressbook.md),
[SolidOS name field](https://github.com/SolidOS/contacts-pane/blob/ebb2f076913de0c03eccd96bfd16bcffb9c02ceb/src/ontology/individualAndOrganizationForm.ttl#L73-L77),
[SolidOS creation statements](https://github.com/SolidOS/contacts-pane/blob/ebb2f076913de0c03eccd96bfd16bcffb9c02ceb/src/contactLogic.ts#L33-L79),
and [organisation type selection](https://github.com/SolidOS/contacts-pane/blob/ebb2f076913de0c03eccd96bfd16bcffb9c02ceb/src/components/add-contact-modal/AddContactModal.ts#L128-L135).

### Multiple values and concurrent document changes

The maintainer's rule resolves differing source values: retain and display all
of them, without a conflict-resolution screen. It does not make concurrent
writes to the same document impossible. For example, a stale whole-document
save can overwrite a value that another client has just added. RDF's ability
to hold multiple values does not itself prevent that loss.

Keep conditional writes and native statement preservation behind the normal
editing interaction. Re-read and reconcile when safe; retain local edits if a
write cannot complete safely. The technical design must distinguish adding
another value from explicitly replacing or removing one, rather than blindly
unioning every old value and undoing intentional removals. No new conflict
management UI is selected. Verify concurrent writes as a data-preservation
case, separately from displaying differing values across books.

Reference: [Solid Protocol 0.11.0, conditional updates and patch processing](https://solidproject.org/TR/2024/protocol-20240512#writing-resources).

## Design authority and necessary exceptions

The maintainer requires People to follow the solid-design People example as
closely as possible within the agreed scope. Its layout, navigation, commands,
editing interactions and visual hierarchy are the default design, not just
styling inspiration. Embeds and custom-predicate editing remain deferred.

Do not introduce features or controls absent from the example merely because
they are useful, already implemented, or easy to add. Existing extra controls
also need review; their presence does not establish a design requirement.
Implement real persistence, recovery and access handling behind the example's
interactions wherever possible, without exposing infrastructure unnecessarily.

If a user-visible addition is genuinely needed, prepare a concrete design for
discussion before including it in implementation scope. Record:

1. The user task or failure that requires it, and why an existing example
   interaction cannot handle it.
2. The smallest sufficient addition, including where it appears, its wording,
   actions and relevant loading, empty, error and recovery states.
3. The solid-design components and example patterns it reuses, and the relevant
   Windows Phone 8 guidance. Explain any remaining departure explicitly.
4. A phone-first design with keyboard and assistive-technology behaviour, plus
   a comparison with the surrounding example screens for design review.

Use the [solid-design design rules](../../solid-design/AGENTS.md) and the
[Windows Phone 8 Design Library](https://learn.microsoft.com/en-us/previous-versions/windows/apps/hh202915(v=vs.105))
([archived copy](https://aresluna.org/ui-style-guides/Windows%20Mobile/Design%20library%20for%20Windows%20Phone%208%20(2015)/hh202915.html)),
as referenced by solid-design. Follow its accessible interpretation of WP8:
typography-led flat surfaces, square controls, restrained meaningful colour,
lowercase titles and commands, and the established pane and app-bar placement.
Reuse its components and tokens; retain its accessibility corrections rather
than copying inaccessible historical values.

## Comparison boundary

- Workbench: `f4fb03d04276ade0c52ba118ca40af94c7fff629`, with unrelated
  uncommitted roadmap and company-vision work excluded from this review.
- Reference: local `solid-design` at
  `3f99575fe707d081dda1e302e9dd9f60f16e8676`, also the revision pinned by
  Workbench. All 19 component sheets selected for People and its
  `people-example.css` match the reference sources byte for byte.
- Reference contracts: [agent design notes](../../solid-design/AGENTS.md),
  [component documentation](../../solid-design/README.md),
  [People HTML](../../solid-design/examples/contacts.html),
  [collection behaviour](../../solid-design/examples/contacts.js),
  [cards](../../solid-design/examples/contacts-cards.js), and
  [editing](../../solid-design/examples/contacts-edit.js).
- Contacts-picker reference: the [guide's panel example](../../solid-design/examples/parts/panel.html),
  especially `contact-picker` and `picker-books`. This is distinct from the
  Files picker and is included in the independent assessment.
- Implementation inspected: People templates, components, state and data
  helpers; shared profile reader/editor; shared shell, layout and account
  composition; build/catalog entries; and existing verification records.

This is a source-based conformance review. Browser discovery returned no
connected browser. No new rendered comparison, keyboard test, screen-reader
test or phone test is claimed. Structural and behavioural findings below
come from the effective composition, including shared helpers. Exact
appearance, focus and scrolling require the proposed browser checks.

The reference explicitly calls its storage, capability bus and saves
mockups. Its markup and interactions guide the target; production must keep
SimplyFlow rendering, native RDF, Metro transport, recovery and consent.
The [existing rollout](../design/solid-design-rollout.md) remains useful,
but its remaining-work list understates the editing difference documented here.

## What already conforms

The app title, manifest name, catalog label and record document titles use
People. It already has a lowercase title treatment, account corner, bottom
commands, search toggle, letter tiles, square photos or initials, responsive
list/detail panes, and Back/Edit/More controls belonging to the detail pane.
Native links identify records, and navigation retains list search, focus
and scroll context. These should be refined rather than replaced wholesale.

Multiple books can contribute to the list. `groupPeople` combines records
through explicit URI, WebID or `owl:sameAs` identity, not matching names.
The original graphs remain authoritative; combined disclosure is a separate
projection. Source-specific editing, read-only handling and partial offline
recipient review exist. They need a closer presentation, not a new merger.

Call, text for recognized mobile numbers, email, website, public-profile and
map actions already precede descriptive properties. Editing happens inline;
repeated phone/email/website rows have visible add and remove controls.
Local Turtle recovery drafts, staged linked-card changes, conflict handling
and explicit group review are valuable existing foundations.

## Confirmed differences

### 1 Page scrolling and pane proportions

The example puts its sticky header inside `solid-app-scroll`, uses
`solid-list-detail-page`, lets the context line scroll away, and allocates
wide list/detail space in a 2:3 ratio at the component's 40rem breakpoint.
Workbench puts the shared header outside `main`, then uses a fixed-height
list scroller and separate detail scroller. Its shared layout switches to
a viewport-based 720px grid with a configured list width.

The upstream CSS is present, but these structural selectors cannot produce
the reference page behaviour. Container width also matters inside a picker
or inspector-constrained app; a wide viewport is insufficient evidence of
a wide usable pane.

The maintainer subsequently observed this directly: scrolling the people list
does not move the People header upward as it does in the example. Treat this
as a reported interaction defect, not merely a possible structural difference.
The correction belongs to the agreed shell/layout work: put the header and
list in the reference's scrolling composition, allowing the context to scroll
away and the title to rise to its sticky position. Reuse the reference's CSS
behaviour rather than simulating header movement with JavaScript. Compare
initial, partially scrolled and long-list states, then returning to the list
from a record, on phone and wide layouts. This report does not constitute a
new agent-run browser verification.

Sources: [shell](../packages/solid-app-ui/src/shell.html),
[app layout](../apps/contacts/src/index.html),
[People overrides](../apps/contacts/src/components/contact-list.css),
[shared layout](../packages/solid-design/src/list-details.css),
[reference layout](../../solid-design/src/list-detail.css).

### 2 Search and short screens

The reference has a separate search bar immediately above the app commands,
with a result-count status and `aria-controls` on the input. Workbench embeds
the search label inside the command bar and makes it a full-width wrapping
item. It has an accessible label and search toggle, but no corresponding
result-count status or input-to-list relationship.

The reference moves the app commands to the side on a wide, low screen.
That rule requires `.solid-app > .solid-app-bar`; the main People view uses
`.solid-people-browser` instead. The command bar therefore lacks that exact
reference adaptation. This is a structural mismatch, not a measured overflow
claim.

Sources: [toolbar](../apps/contacts/src/toolbar.html),
[People CSS](../apps/contacts/src/components/contact-list.css),
[reference shell rules](../../solid-design/src/app.css).

### 3 Empty states and selection feedback

The current model distinguishes “No matching contacts” from “No contacts
yet”, so empty handling is not wholly absent. It lacks the example's
explanatory search guidance and the “no address books shown” state with
Choose address books. The latter is currently impossible because the
primary book is always included. The detail prompt exists as “Select a
contact to view their profile”, but uses the profile region rather than
the reference's separate `solid-detail-empty` treatment.

Selection also adds a border to the portrait and an inset stripe to the
row. The upstream portrait rule removes the whole-row stripe for pictured
rows, so this local override needs a direct visual comparison.

Sources: [list projection](../apps/contacts/src/components/contact-list.mjs),
[list markup](../apps/contacts/src/list.html),
[selection overrides](../apps/contacts/src/components/contact-list.css).

### 4 Workspace and book selection

The example groups books into this workspace, other books and opened just
now. It shows owner, access and person counts, remembers workspace defaults
and hidden books separately, and permits all books to be hidden.

Workbench shows a checked, disabled primary book, remembered extra books
and discoverable books. The same dialog also offers switching the primary
book, registered contacts, URL entry and vocabulary management. Extra books
are persisted immediately; there is no distinct temporary-open choice,
workspace membership editor or default writable-book preference. Existing
filter keys do include account/resource and workspace context; that useful
isolation must be retained.

Adding an extra book closes the dialog, whereas the reference supports
changing the filter repeatedly in place. Removing an extra book also removes
it from the remembered extra-book set, conflating hiding with forgetting.

Sources: [book dialog](../apps/contacts/src/index.html),
[book selection](../apps/contacts/src/components/people-books.mjs),
[book discovery and opening](../apps/contacts/src/components/contact-session.mjs),
[People settings](../apps/contacts/src/settings.html).

### 5 Book opening and the account menu

The reference offers Browse your files and an explicit “add to this
workspace” option. Workbench can discover or open a book by URL, including
alongside the current book, but the book-opening UI has no Files picker.
Do not confuse the existing photo/public-contact pickers with this missing
workflow. Add Browse your files through the existing file-picker capability,
alongside discovery and URL entry. People owns validating and opening the
selected address-book resource, and preserving its current state on cancellation
or failure. Changing the file picker's own UI or behaviour is outside scope.

The maintainer confirms the observed UI: they found only a URL-based option
to add an existing address book, with no file picker. Registered-book discovery
in the code is a separate mechanism and does not establish that discoverable
books were available in their session. Opening through the file picker remains
planned integration work, not a description of the current UI. The maintainer's
latest clarification explicitly includes that integration.

The example's account menu includes workspace selection. Shared shell
composition inserts workspace menu entries only for Launcher. People can
receive a changed workspace context, but does not expose the reference's
workspace chooser itself. The accepted rule remains: switching inside People
changes People only; Launcher owns opening and closing other apps.

Sources: [book dialog](../apps/contacts/src/index.html),
[template composition](../scripts/templates.mjs),
[context handler](../apps/contacts/src/components/contact-session.mjs).

### 6 Collection colour assignment

Workbench chooses colours by the current book's position in a fixed palette.
It avoids blue in that palette but never compares against the user's actual
accent. Choosing teal, amber or another palette colour can therefore make
collection colour coincide with interaction colour. Removing a preceding
book can change another book's colour. The reference retains a preferred
colour per book and moves colours that are close to the current accent.

Retain meaningful text labels as well as colour. A source can be identified
in the current source panels; the gap is stable, accent-aware assignment and
its application to the combined card.

Sources: `solidPeopleBookColour` in
[list projection](../apps/contacts/src/components/contact-list.mjs),
`assignColours` in [reference collections](../../solid-design/examples/contacts.js).

### 7 Combined card provenance and editing

The main card renders a merged projection without an origin on each action
or property. Below it, collapsible source sections repeat fields and offer
Edit book or Check access. The example places origin information on the
affected lines and keeps read-only lines visible and locked in the editor.

Workbench deliberately disables the main Edit control for a combined
record; the user edits one source through its section. It has no unified
editor with per-line write ownership or declared destination for new values.
The target keeps per-value source ownership, removes the separate source
inspection panels, and applies the agreed visible write-book selection and
read-only fallback. Never save the merged graph wholesale to that destination.

The maintainer reports that the uploaded demo book appears correctly alongside
the default book, but its contacts cannot be edited through the normal controls.
Source inspection confirms a broader restriction than combined identities:
`selectContact` enables the main editor only when the record has one source,
that source is the primary book, and access is not reported read-only. Thus a
contact found only in an added writable book also loses its normal Edit action.
An added book appearing in the merged list is not itself evidence that an
individual contact has multiple sources.

The current alternate route is the collapsible source section's Edit button,
whose command passes that source book to the save action. This is an existing
workaround, not the target interaction; source-inspection sections are already
excluded from the agreed design. No live Pod permission check was performed,
so the report does not establish whether this particular upload is writable.

Acceptance must cover editing a person found only in a secondary writable
book as well as a person combined across several books. Both use the normal
inline editor and visible write-book choice; writes go to the intended book
and leave the default and other source books unchanged. Verify actual access
failures separately, with local draft retention and the agreed dismissible
toast, rather than treating every non-primary book as read-only.

Sources: `selectContact` in
[list projection](../apps/contacts/src/components/contact-list.mjs),
[source sections](../apps/contacts/src/index.html),
`solidPeopleEditSource` in
[editing commands](../apps/contacts/src/components/contact-editing.mjs),
[identity and disclosure helpers](../apps/contacts/src/people-records.mjs).

### 8 Editing mode and saving

The reference saves on field change and keeps Edit mode active while
navigating to another contact. Workbench's `onChange` remembers a recovery
draft and publishes state. `saveContact` is reached through form submission
from Done or leaving edit mode. It then stages or saves the native record
and starts the appropriate synchronization/review path.

`profileDraft()` returns a draft whenever the editor is open, even before
a value differs. Both the click guard and the route handler reject another
record while that draft exists. Thus navigation is blocked even for an
unchanged open editor. Renaming Done would not fix this difference.

The remedy needs separate ownership for saved local values, incomplete
inputs and remote synchronization. Ordinary valid edits can be committed
locally during editing; incomplete fields must remain recoverable without
trapping navigation. Indexed identity/group effects still need review.

Sources: `initialize` in
[session component](../apps/contacts/src/components/contact-session.mjs),
[navigation guards](../apps/contacts/src/components/people-navigation.mjs),
[save and Done commands](../apps/contacts/src/components/contact-editing.mjs),
`profileDraft` and `profileSaveEdits` in
[shared editor](../packages/solid-profile/src/components/profile-editing.mjs).

### 9 Typed rows and keyboard interaction

The example exposes phone/email kind as an editable property: mobile, work,
home and others. Actions consequently say “call work” or “email home”.
Workbench projects values into newline-separated strings and shows a fixed
phone/email label on each row. Existing RDF structure is preserved or refused
by the data layer; the missing part is a typed editing projection, not
permission to flatten structured values.

The example also supplies Enter-to-add, property-to-value Enter, same-column
Up/Down, empty-row Backspace and Ctrl+Enter to follow a linked record.
People's row component only supplies add, change and remove commands. Shared
section shortcuts do not supply these editor behaviours. Ordinary text
inputs also lack the reference's explicit tel/email/url types, affecting
phone keyboards and native validation.

Sources: [row editing](../apps/contacts/src/components/people-editor.mjs),
[editor markup](../apps/contacts/src/person.html),
[action labels](../apps/contacts/src/people-records.mjs),
[shared profile data](../packages/solid-profile/src/index.mjs).

### 10 Suggestions and property selection

The example uses native datalists for kinds, roles, organisations, countries,
properties and property-specific values, ordered by usage before defaults.
The current People editor has none of those datalists. Add property expands
a list of buttons; selected property labels are fixed and values use
textareas. It lacks per-value add/remove lines for arbitrary properties.

The maintainer reports that the fixed property-button list under More is
incorrectly styled and requests an interaction closer to the example. The
preferred proposal is that **+ add property immediately inserts one inline
row**, with a native property select and an adjacent value input, plus the
example's remove control. Both controls appear together; there is no separate
property-button list or delayed reveal of the value field.

Limit the select to supported optional contact fields, with friendly labels
and their existing RDF mappings. Do not allow typed predicates, custom
vocabulary loading or arbitrary-property creation. The reference uses an input
with a datalist; the proposed select is an explicit scope-driven adaptation
that prevents unsupported choices while retaining its property/value columns,
spacing and square field treatment. Match its phone layout and keep labels,
focus order and removal accessible. A new incomplete row remains local until
its property and value are valid under the agreed save policy.

Suggestions for supported fields elsewhere remain relevant. Custom vocabulary
management and arbitrary-property editing stay deferred. Preserve underlying
RDF, and do not copy the example's invented `ex:` term generation. Existing
values outside the supported editing set must not be lost when supported rows
are changed.

Sources: [editor markup](../apps/contacts/src/person.html),
[property projection and choices](../apps/contacts/src/components/people-properties.mjs),
[vocabulary definitions](../apps/contacts/src/people-vocabulary.mjs).

### 11 New people and organisations

The reference's person form has first name, last name, role, organisation
and Save to; its organisation form has name, kind and Save to. Workbench
has the person/organisation choice and one optional name field. New records
go to the primary book or device collection; there is no destination choice.
Creating in a linked book also requires a session and the remote import
workflow, unlike an existing record's recoverable local edit.

Use actual structured name statements when present, and preserve a stored
display name. The example splits names on spaces; that mock shortcut must
not become the production mapping. Offline creation and unavailable write
access need an explicit recoverable creation contract.

Sources: [new-contact dialog](../apps/contacts/src/list.html),
`addContact` in [editing commands](../apps/contacts/src/components/contact-editing.mjs),
[reference new-contact flow](../../solid-design/examples/contacts.js).

### 12 Organisation records and linked identities

Workbench knows whether a record is an organisation and changes its initials
treatment. However, `organization` is currently the text field
`vcard:organization-name`. The byline joins role and organisation text.
It does not follow an organisation record, show its people and roles,
edit organisation kind, or identify the signed-in person's card as “you”.

The maintainer also reports that a person's organisation is shown by name but
is not linked. When the person's RDF identifies an organisation entity, render
that name as a navigable link to its organisation card, following the example.
Keep the role alongside it and preserve normal Back/Forward and return context.
The demo book already contains explicit organisation links: displaying only
its `vcard:organization-name` literal must not hide that navigation. Existing
name-only affiliations remain plain text until the user selects or creates an
organisation; never invent a target by matching labels alone.

The maintainer explicitly reports that organisations do not show their members.
Make this a visible acceptance case for organisation cards: show the people
linked to that organisation, their available roles, and links to their person
cards, following the example's people-at-an-organisation presentation. Use
explicit RDF relationships and native identity, not matching organisation-name
strings. This is the reverse view of person-to-organisation links, not a new
group-management feature. Keep it consistent with the books being shown and
the data available locally; missing offline data must not imply that an
organisation has no members. The supported relationship mapping must account
for the demo book's person-to-organisation and organisation-to-person links
without counting the same person twice.

`owl:sameAs` participates in grouping, but it is reserved from the generic
property editor and has no dedicated display/edit group. The WebID field
uses `schema:sameAs`; that is not a substitute for managing the distinct
identity links consumed by `groupPeople`.

Before implementation, choose and verify the relevant RDF relationships.
Names must be labels for record selection, not automatic evidence that two
organisations are identical. The maintainer chose to offer creation for an
unmatched name. The format findings above explain name-only affiliations and
the identity minted when an organisation card is created.

Sources: [profile fields](../packages/solid-profile/src/index.mjs),
[card heading](../packages/solid-profile/src/person-heading.html),
[identity grouping](../apps/contacts/src/people-records.mjs),
[reserved vocabulary terms](../apps/contacts/src/people-vocabulary.mjs).

### 13 Property cards and linked content

The example groups repeated values by property and source, follows known
people/organisations, and shows friendly links to files and other records.
Workbench renders both base details and additional properties as escaped
plain text. Its about section repeats fields already shown in the heading
and action rows. More contains only supported known or loaded vocabulary
fields; unknown statements survive in RDF but do not become generic cards.

There is no linked-value preview, compatible-view chooser or Open in Zett
action. Embedded previews and view selection are explicitly deferred.
Use meaningful ordinary links for supported values; preserve unknown terms
without adding generic property cards or editing to the current scope.
Open in Zett remains outside the core People work discussed here.

Sources: [detail markup](../packages/solid-profile/src/person-details.html),
[detail projection](../packages/solid-profile/src/components/profile-details.mjs),
[additional properties](../apps/contacts/src/components/people-properties.mjs),
[reference cards](../../solid-design/examples/contacts-cards.js).

### 14 Photos

The reference immediately displays known photos and offers add/change/remove.
Workbench initially displays initials unless the photo is already in its
in-memory blob cache. View profile photos fetches through the configured
client, then updates that cache and the portrait. Editing offers a picker
when managed, otherwise the URL field; choosing a photo appends a URL rather
than explicitly replacing the primary image, and there is no dedicated
remove-photo control.

Agree loading policy for a phone list, offline cached portraits, several
stored photos and image failure. A remove-primary-photo action must not
accidentally erase other photo statements or delete the image resource.

Sources: `contactRow` in
[list projection](../apps/contacts/src/components/contact-list.mjs),
[photo loading](../packages/solid-profile/src/components/profile-details.mjs),
[photo picking](../packages/solid-profile/src/components/profile-editing.mjs),
[photo controls](../apps/contacts/src/person.html).

### 15 Contacts picker: composition, selection and review

The guide's contact picker has a scrolling context/title, friendly person rows
with organisation notes, a separate search bar with result status, and bottom
index/search/filter/cancel commands. Workbench's picker instead has:

- An ordinary section heading followed by requester, book and disclosure
  paragraphs, plus Collections and Return to default book buttons above the
  list. The bottom bar has search, Use this contact and Cancel, but no index or
  filter command. Letter navigation exists inside the list, so it is inaccurate
  to call the letter index entirely missing.
- Record IRIs as the secondary text on every row, instead of the reference's
  readable organisation/context notes. Full identity URLs remain useful when
  explicitly choosing a WebID; they need not dominate every contact row.
- Search within the command bar, without the reference's result-count status
  or input-to-list `aria-controls` relationship. The shared book dialog also
  carries the inability to hide the primary book, closes after adding a book,
  and exposes vocabulary management outside the agreed scope.
- Selection feedback and WebID choices after the complete list. Rows have no
  bound selected state, and preparation updates data without moving focus or
  scrolling the review into view. In a long phone list, a user may have no
  visible confirmation near the row; this is a source-based usability concern
  requiring browser verification, not a measured failure.
- Full-card review as serialized Turtle inside a disclosure. The same payload
  can include unknown statements, so replacing it with a few familiar fields
  while silently sending everything would misrepresent disclosure. Design a
  readable review of what will actually be returned, with necessary handling
  of additional data, without turning the picker into a generic RDF editor.

The target should follow the guide for browsing/filtering, then use the normal
People card language for a full-card review and an explicit Use this contact
action. WebID mode must show which identity will be returned and send only
that identity. The guide's mock returns a row label immediately; it does not
model multi-source RDF disclosure, multiple WebIDs or an independent caller.
The minimal review/identity-choice adaptation is necessary for those existing
contracts and needs a WP8/solid-design design, not a duplicate management UI.
Do not add contact editing inside the picker merely because it is available
in the full app; selection is the core task.

Keep the existing protections verified by tests: explicit selection, busy
request rejection, cancellation, separate search state, account/book change
checks, current-WebID validation and selected-only RDF export. Return-time
checks also compare the prepared card and available sources, refusing a
changed card until it has been reviewed again. Partial offline data is labelled;
uncached data must not be represented as a complete contact.

Sources: [reference picker](../../solid-design/examples/parts/panel.html),
[picker markup](../apps/contacts/src/recipient-picker.html),
[picker actions](../apps/contacts/src/components/recipient-picker.mjs),
[book filtering](../apps/contacts/src/components/people-books.mjs),
[picker contract tests](../test/recipient-picker.test.mjs),
and [recipient data tests](../test/recipient-data.test.mjs).

### 16 Supported-field validation is not yet the agreed save boundary

Phone and email rows currently use inputs without a field-specific type.
The profile writer prefixes strings with `mailto:` or `tel:` without checking
that they form complete supported contact values. A probe opened an in-memory
`LinkedAddressBook`, loaded a member, then called `stageCard` with
`{ email: 'unfinished', phone: 'not-a-phone' }`. Both values were readable from
the staged card and the member appeared in `pendingCards`. This is stronger
evidence than the absence of native input validation alone: incomplete data
can reach the normal pending-save path.

Define field-specific validation before the save-as-you-go change. Retain
unfinished inputs in local recovery storage while valid fields can become
native changes; do not impose new requirements on optional missing fields or
unrelated RDF. Field-specific native input types improve phone keyboards but
do not replace data-layer validation. Existing safe refusal of unsupported
typed/structured edits must remain until an appropriate editor is provided.

Sources: [input rows](../apps/contacts/src/person.html),
[profile writer](../packages/solid-profile/src/index.mjs),
and [linked-card staging](../apps/contacts/src/linked-address-book.mjs).

### 17 Combined viewing is coupled to recipient export

`mergedPerson` serializes each source through `describeRecipient` before
building a display projection. That exporter deliberately refuses repeated
references to a shared anonymous node. A probe with two source cards for one
subject, one containing `<urn:a> _:shared; <urn:b> _:shared`, failed with
`recipient: Shared or cyclic anonymous values cannot be exported safely.`
The error happens even though the ordinary name is readable and the unfamiliar
statements need not be edited or displayed. The recipient data tests explicitly
cover the export refusal, but passing those tests does not establish that the
same refusal is appropriate for a combined card view.

Build ordinary combined viewing from supported source projections while keeping
native graphs and ownership authoritative. Keep disclosure/export validation at
the picker boundary; do not bypass it just to make the main card open. A future
export improvement would need its own preservation evidence. This correction
does not require a custom-predicate editor or embedded content.

Sources: [combined projection](../apps/contacts/src/people-records.mjs),
[selected-contact export](../packages/solid-app-data/src/recipient.mjs),
and [native transfer tests](../test/recipient-data.test.mjs).

## Differences to retain or resolve explicitly

Workbench has real recipient disclosure, reviewed partial offline cards,
group-impact review, tombstone deletion, native recovery, sync status and
vCard import. The example leaves several of these unfinished or simulates them.
Preserve required data and safety contracts, but do not automatically retain
their current UI. Review each additional control against the necessity rule
above. Prefer the example's interactions; where an extra interaction is
required, design it in the same WP8 and solid-design language before adopting
it. A picker selecting a recipient should remain a selection workflow rather
than navigating away on an ordinary record link.

Deletion in the example operates across shown writable books and offers an
undo placeholder. Current Workbench deletion is primary-book based with
reviewed group and tombstone updates; combined cards hide the ordinary
record action strip. Multi-source removal and undo need their own defined
effects and recovery. Do not copy the mock's delayed in-memory deletion.

Embeds and custom-predicate editing are deferred rather than conformance
targets for this scope. If embeds are revisited later, they must use the
existing broker and supported providers; the example's shape matching and
bus do not justify a parallel protocol. Zett remains a separate app intake.
Groups, sharing, Recent and pinning are unfinished in the
reference and should not be presented as completed designs to copy.

## Rename scope

The maintainer clarified: “no need to keep compatible with the old contacts
naming, nothing has reached production yet.” This supersedes the earlier
request to preserve old links and the proposed naming compatibility layer.
The proposed canonical names are `/people/`,
`apps/people`, `@muze-labs/solid-people-app`, `solidPeople` and
`muzeSolidPeopleApp`. “Contact” can remain a domain noun; avoid mechanical
replacement of every occurrence.

The rename must cover:

1. Build entries and reports, generated routes, source imports, templates,
   app CSS names, icon URLs, catalog entries, Preferences sections, tests
   and inspection documentation.
2. Use `/people/` for app links and retire the generated `/contacts/` route.
   No compatibility page or redirect is required. Verify queries, encoded
   record fragments, workspace/identity context and managed capability
   launches on the new route.
3. Update repository-owned launcher defaults, provider references and fixtures
   to People. Verify workspace restore and provider preferences using the new
   route; supporting previously saved Contacts URLs is not a requirement.
4. Launcher context mapping, which currently recognizes `/contacts/`
   explicitly, and Files/Profile callers that construct that URL.
5. Public inspection globals and editable feature names. Use People names
   without legacy aliases. Do not rewrite historical Spiral evidence.
6. Existing storage identities: `contactsResource`, the `contacts` collection,
   account/resource cache keys, workspace filters, pending edits and recovery
   copies. These names may change without a permanent compatibility layer.
   Assess existing development records and drafts before changing their lookup
   keys; dropping naming compatibility does not authorize deleting data.
   Do not move Pod resources or rename the user's Contacts folders as part
   of app branding.
7. The semantic `select-recipient` capability, native RDF terms and subject
   identifiers. These are not app branding and should remain stable.

Key locations: [build](../scripts/build.mjs), [bundler](../scripts/bundle.mjs),
[catalog](../catalog/contacts.ttl), [app entry](../apps/contacts/src/index.mjs),
[collection identity](../apps/contacts/src/components/contact-session.mjs),
[Launcher context](../apps/launcher/src/components/workspace-home.mjs),
[Files caller](../apps/files/src/components/file-sharing.mjs), and
[Profile caller](../packages/solid-profile/src/components/profile-editing.mjs).

## Agreed order for future work

These are internal work packages of CYC340, not separate cycle boundaries.
Every package follows the example by default. Any necessary user-visible
addition must have the exception design described above; the table does not
implicitly approve extra controls.

| Order | Outcome | Demonstration needed |
| --- | --- | --- |
| 1 | Complete the clean People rename. | Open People deep links, restore a managed workspace, and select a recipient from Files/Profile using the new route and names. Check records and draft recovery separately from naming compatibility. |
| 2 | Match the shell, search, empty states and adaptive layout in People and its contacts picker. | Compare populated, empty and searched views at phone, wide, narrow provider-frame and low-height sizes. Scroll away the context, retain the title, use Back/Forward and return to the correct row. Match the guide's contact-picker commands and review both WebID-only and full-card selection. |
| 3 | Make books and write destinations explicit. | Hide every book; reopen a temporary book; remember one for a workspace; open an address book through the existing file picker, alongside discovery and URL entry; handle cancellation and unsupported selections without losing context; remember the default write book and allow destination selection for a new person or organisation; switch only People's workspace. Include contacts-picker filtering, offline and unknown-access states. File-picker internals and redesign are excluded. |
| 4 | Establish editing across records with per-source ownership. | Use the per-record write-book selector; edit the writable source or a writable fallback, asking for a destination when none exists. Show all differing source values without a conflict dialog or source-inspection view. Navigate, reload offline and reconnect: incomplete input stays local and valid edits retain their destination. Verify concurrent document updates preserve data. Access failures use a dismissible toast. Required group-impact review remains subject to the minimal-design rule. |
| 5 | Finish supported contact fields and card interactions. | Typed phone/email lines, native suggestions for supported fields, row keys, structured names, explicit organisation links, organisation cards listing their linked people and roles with navigation to each person, same-as management, source labels, photo replacement/removal and ordinary linked-value navigation. Exclude custom-predicate editing and vocabulary controls from the normal workflow. |
| Later | Evaluate removal semantics separately. | Demonstrate exact multi-book deletion/undo effects before adopting the mock interaction. Embeds and custom-predicate editing remain deferred, with no implementation package selected. |

Packages 3 and 4 provide the data ownership needed by the later editor.
They should be designed together before implementation is divided into
cycles. The rename and shell can be reviewed independently. Reuse the
existing shared profile logic where appropriate, but verify Profile alongside
People whenever its common reader/editor changes.

## Review conditions and remaining design details

For each future implementation, use the same representative records in
reference and product: one person, an organisation, typed repeated contact
values, a merged person from writable and read-only books, multiple names
and photos, same-as links, unknown terms and a missing offline source.
Capture list, card, editor, search, filter and new-contact states in light
and dark modes. Add a non-blue accent, long labels, zoom and a low screen.
For each visible difference from the example, identify whether it is an agreed
deferral, an unresolved conformance gap or a necessary exception with a reviewed
design. Existing Workbench behaviour alone does not justify a difference.

Exercise the main workflow on a phone first, then keyboard and assistive
technology. Compare actual writes and cached drafts, not just screenshots.
Use SimplyFlow models for UI projections and preserve native RDF ownership.
Measure cold time to finding/editing a person and the complete minified graph;
People currently measures 200085 gzip bytes. Readable sizes are informational
under the newly accepted policy. This audit does not select a size reduction.

The seven discussion questions have maintainer decisions recorded above.
Remaining preparation is concrete design and implementation scope:

- Lay out the per-record write-book selector and the dismissible access-error
  toast in the existing WP8/solid-design language.
- Include the maintainer's reported header-scrolling defect in the layout
  comparison. For More, show the proposed supported-property select beside
  its value input immediately after Add property; compare it to the example's
  row and retain the exclusion of arbitrary predicates.
- Define the remembered default's scope and deterministic selection when more
  than one writable fallback already contains the entity. Keep account and
  workspace data isolated.
- Show how local-only incomplete input appears when returning to a record,
  and specify validation for the supported fields without rejecting unrelated
  native RDF. Optional missing fields do not make a minimal named card invalid.
- Verify the RDF predicate for a person-to-organisation link and the creation
  sequence. Named organisation creation is decided: use `vcard:Organization`,
  `vcard:fn` and SolidOS-compatible index membership, retaining the person's
  literal organisation name for interoperability. Verify the relationship
  separately; the inspected SolidOS literal name field does not establish a
  standard person-to-organisation link predicate.
- Define statement-level reconciliation for simultaneous document changes,
  preserving intentional edits and other clients' data without introducing a
  conflict-resolution workflow for differing source values.

Multi-book deletion/undo, embeds and custom-predicate editing are deferred.
Integrating the existing file picker into People is in scope; changing the
file picker itself is not. The contacts picker is in scope.
The maintainer's subsequent instruction to make this a cycle selects CYC340
with these boundaries. Implementation and acceptance evidence remain pending.

The original review changed no implementation files, commits or remote state.
Cycle records were subsequently added when the maintainer selected CYC340.
Unrelated uncommitted planning remains separate.
