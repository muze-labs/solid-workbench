# Local-first search for Solid Workbench

Design proposal · 24 November 2026

A teacher working in Notebook should be able to link a paragraph to an SLO curriculum objective, close the laptop, and find that link again offline. A colleague subscribing to the teacher’s public index should be able to discover the same objective through a description the teacher chose to share. The private paragraph and its backlink belong to the teacher’s account. Opening a PDF viewer or switching to another editor should preserve these rules.

## 1. The account owns the index

Each Workbench account gets a local search index. After the account has been established on a device, its offline workspace can search previously indexed content without contacting an identity provider, Pod, or search service. Opening a result offline also requires a local copy of the target document. The UI distinguishes these two kinds of availability.

The account can independently enable private sync, public publication, and external sources. An account can publish a small public collection while keeping the rest solely on its device.

| Where | What belongs there | Who uses it |
|---|---|---|
| Account’s local index | Personal records, outgoing links, saved public selections, subscribed records chosen for offline use, and derived lookup indexes | Editors granted access within that account |
| Private index on the user’s Pod, optional | Portable personal records and changes needed to restore or sync them, including deletions and publication choices | The owner’s authorized clients |
| Public index on the user’s Pod, optional | Only the descriptions, tags, targets, and relationships explicitly selected for publication | Anyone, including another Workbench or an independent client |
| External sources, optional | Other people’s public Pod indexes, downloadable datasets, and live search providers selected by the user | The account that subscribed or initiated a query |

Keep private and public Pod resources in separate access-controlled locations. A single file with a visibility flag would disclose every record to anyone who could download it. The account owns the publication choices and personal descriptions. Derived token indexes and ranking data can be rebuilt on each device. Provider credentials stay outside portable index records.

### Local retention by last use

Give each account a byte budget for its local search cache on each device. Keep the content the person most recently used. When an insertion would exceed the budget, evict recoverable contributions in least-recently-used order until there is room. A contribution is one source’s description or indexed content for a resource, including its derived text and backlink entries. Removing it preserves other sources’ descriptions of the same target. A provider that can cache only whole chunks applies the same rule to chunks.

**What counts as use.** Opening or editing an item, inserting it into a note, or following a backlink to its passage updates its last-use time. Showing an item among search suggestions, refreshing a subscription, and background indexing leave that time alone. Never-used material is evicted first. A bulk import fills spare capacity and yields to previously used content. Keep last-use times private to this account and device. Track source revision and last refresh separately so a newly published revision of an untouched dataset cannot displace yesterday’s lesson plan merely by being downloaded.

**What can be removed.** Evict downloaded or rebuildable search data. Locally authored descriptions, publication choices, pending edits, and unsynced deletions retain a durable copy even when private Pod sync is disabled. Eviction affects only this device’s search coverage. It never propagates as a deletion, withdraws a public record, or removes a document or copy embedded in Notebook. If a contribution is larger than the available budget after eviction, skip caching it and report the resulting coverage.

**What the user sees.** Offline, return the retained matches and mark a partially cached source as partial, including for backlink counts. Online, an explicitly opened item can re-enter the cache through its configured source. Refreshing a subscription updates retained entries and leaves evicted entries out unless there is spare capacity. Ordinary searches stay within the user’s chosen local or remote scope.

## 2. What editors and providers exchange

Expose two small read capabilities through the Workbench broker. Names below describe the proposed contract. Notebook, PDF annotations, bookmarks, and other editors may invoke these through a menu, picker, keyboard command, or their own UI.

| Operation | Input | Result |
|---|---|---|
| Find a target | Text, selected sources or collections, optional language or resource type, page size and cursor | A page of hits with a target IRI, label, contributing index, and optional type, language, and excerpt |
| Find references | Exact target IRI, selected sources, page size and cursor | Source document IRIs, editor-defined anchors where available, optional relationship IRIs and excerpts, and the contributing index |

The broker binds both operations to the active account and grants. A source declares which operations it supports. Each response reports coverage and freshness per source, including an unavailable source or unsupported operation. A cached result can still be opened by IRI after its search provider has been replaced.

On save, an editor or format adapter supplies the source document IRI, revision, searchable fields, and outgoing references anchored to that document. Indexing atomically replaces the previous contribution for that source. Deletion removes its contribution. An editor that saves a PDF annotation supplies the annotation’s own IRI and audience. The PDF’s audience says nothing about who may read the annotation. An ordinary mention needs only a target. An explicit assertion can separately identify its subject, predicate, and object, preserving the passage where the assertion occurred.

Group hits with the same target IRI while preserving each source’s description, attribution, and language. Two editors can share a picker without agreeing on how to serialize a selection. Two publishers can describe the same resource without one overwriting the other.

### Solid Notebook use case — bring existing content into a note

A teacher is reading a curriculum objective in the SLO browser and wants to include it in a lesson plan. From the objective they choose *Add to Notebook*, pick the lesson plan and an insertion point. Starting inside Notebook, they could reach the same choice by pasting a URL, dropping an item, using the resource picker, or searching a subscribed SLO index. A PDF viewer could offer a selected passage through the same interaction. The source supplies the resource IRI, an optional selection anchor, and its preferred compatible viewer or editor when known. A plain URL is sufficient for a link.

At insertion, Notebook offers three distinct outcomes:

| Insert as | What the reader sees | What happens when someone edits |
|---|---|---|
| **Link** | An ordinary clickable label or URL, optionally pointing to a passage. It can be inserted and displayed offline without fetching the target or loading a viewer. | Editing the label changes the note. Following the link opens the target with an appropriate viewer or editor. |
| **Live embed** | The source resource or selected passage displayed in a Notebook block using its preferred compatible viewer. The block stores a reference and can offer *Open original*. | Changes to the source appear when refreshed. If the reader chooses to edit and has write access, the editor saves to the source. Sharing the notebook grants no additional access to the source. |
| **Copy** | An independent copy of the resource or selection in the notebook or its chosen storage. Where the format supports it, the copy retains its structure and preferred viewer or editor. | The editor saves to the copy. Later edits on either side are independent. The copy can record its origin and source revision when known. Its contents are shared with the destination’s audience. |

Notebook hosts the chosen view in a Workbench slot. The user can select another compatible provider. If the preferred provider is unavailable, a live embed still offers its source link and a copy can open with another provider. A source that offers only a URL can still be linked. Copy becomes available when the source or another authorized provider can supply the requested content. A search snippet alone is insufficient. Offline, use a cached live representation with its last refresh time, or offer the link when no representation is available. A locally saved copy remains usable with an available editor.

Search helps the user select the item. Its job ends once Notebook has the target. The same insertion choices work when the user arrives directly from another app, with no search provider configured. The index can later distinguish an ordinary reference, a live embed, and a copy’s provenance when showing where the original was used.

## 3. Private sync and deliberate publication

**Private sync.** Index locally as soon as a save succeeds. When connected, sync portable records to the chosen private Pod location. A first implementation can use a snapshot with conditional writes. On a version conflict, fetch the newer snapshot, merge independent changes by record ID, and retry. Record deletions explicitly so a stale device cannot resurrect them. Overlapping edits to a personal description need reconciliation. Derived records can be regenerated from the current source revision. For a conflict over public visibility, keep the item withdrawn pending an explicit decision. Move to chunks or a change log when measurements justify it.

**Public publication.** The user selects an entry or collection and sees the exact fields and links to be exposed. A public entry about someone else’s article can contain its URL, the user’s own public description, and selected tags. Build the public distribution from those approved records alone, including its autocomplete, counts, and backlinks. Never derive a public excerpt from an adjacent private passage. Imported descriptions retain their source and are offered for republication only where reuse is permitted.

**Withdrawal.** Remove the entry and derived references from the next public revision and retire any obsolete public files under the publisher’s control. Subscribers can discover the withdrawal on refresh. Copies that people already downloaded can persist. Removing a public entry leaves its private counterpart available to its owner.

**Account switching.** Close the account’s query and sync handles, clear visible hits and suggestions, and discard late responses. The incoming account opens its own index and subscriptions. For shared material, offline copies reflect the access at the last successful check. A collection that requires current authorization can be configured for online-only search. On a confirmed loss of access, remove the affected local contributions.

## 4. A public Solid index an ordinary Pod can serve

Propose a small, documented publication format that works with static files. A subscriber can paste its manifest URL or follow an advertised index link from a profile or collection. A proposed profile link points to the public manifest only. The account keeps its private sync location in private preferences. Discovery offers *Add to my search*. The account decides whether to subscribe. Users can publish and subscribe without operating a query service.

| Part | First implementation |
|---|---|
| Manifest | A small Turtle document identifying the index, publisher, languages, revision, and the URL and format of a downloadable distribution. Reuse DCAT dataset and distribution terms. Document a Workbench profile for the few search-specific details. |
| Distribution | Portable records with stable record IDs, target IRIs, publisher-selected fields, and optional outgoing links. Start with one Turtle file. Support independently refreshable chunks when size warrants it. |
| Updates | Publish a complete new distribution before switching the manifest. A subscriber switches each retained distribution or chunk only after it has fetched and indexed the replacement successfully. It reports which portions are available offline. Withdrawal also requires retiring the previous public distribution. |
| Optional online service | Advertise supported operations and endpoint separately. Subscribing to a download keeps query text on the device. Sending queries to an endpoint is a separate choice. |

The discoverable search-index profile is proposed work. DCAT already supplies vocabulary for describing datasets, distributions, and data services. Solid supplies the resource and access model. An independent client should be able to build a local index from a public manifest without importing Workbench code. [W3C DCAT 3](https://www.w3.org/TR/vocab-dcat-3/) · [Solid Protocol](https://solidproject.org/TR/protocol)

## 5. External sources, starting with SLO

An adapter can ingest a published dataset or translate an opted-in query into a provider’s native API. A source can offer both paths. Local search is the default. A user can choose *Search Wikipedia* or add an online dataset to a specific search scope. Only the chosen provider receives the query and necessary filters. Opening a private note or viewing its backlinks does not send its IRI to subscribed services.

| Source | Integration | Identity and offline behavior |
|---|---|---|
| Another person’s public Solid index | Subscribe by manifest URL and periodically refresh the distribution | Preserve target and publisher IRIs. Search the downloaded revision offline, including backlinks the publisher explicitly shared. |
| SLO curriculum | First build a compact downloadable index of objectives and labels from the documented API, scoped to a chosen curriculum release or subset. A SimplyStore-backed online full-text provider could later cover a larger corpus. | Preserve SLO’s published identifiers and any successor links. Record the dataset release independently from the API version. A saved link keeps referring to the objective the author actually selected. |
| Wikipedia | A language-specific live adapter uses the MediaWiki Action API search generator and page-info URLs. Return the article title, canonical page URL, language, and Wikipedia edition. Allow the user to save the result to their personal index. | The article URL identifies the article. A Wikidata entity, if offered later, is a distinct target. Offline lookup covers saved descriptions. Downloading the article itself is a separate action. |
| General web search | An optional adapter can use a user-selected SearXNG instance with JSON enabled. Expose this as an explicit web search action. | Return page URLs with provider attribution. The instance and its configured upstream engines may receive the query. A result becomes part of the personal index when the user saves or links it. |

SLO documents registered API access with HTTP Basic authentication and distinguishes a versioned API from dated curriculum datasets. The adapter should obtain data through authorized access and retain the entity IRI from the dataset. Carry the dataset’s attribution and reuse terms with the downloadable index. The prepared index and the optional full-text endpoint are proposed deliverables. [SLO Curriculum API](https://opendata.slo.nl/curriculum/api/)

For Wikipedia, a browser adapter can request public results anonymously with the documented cross-origin parameter. The provider can return canonical article URLs in the same query. SearXNG supports JSON when enabled by the instance operator. If the selected service lacks a usable API, a small fallback is an explicitly invoked *Open search on this site* action. It opens the provider’s results page and makes no claim to integrate the hits. [MediaWiki search](https://www.mediawiki.org/wiki/API:Search) · [Page information](https://www.mediawiki.org/wiki/API:Info) · [Cross-origin requests](https://www.mediawiki.org/wiki/API:Cross-site_requests) · [SearXNG search API](https://docs.searxng.org/dev/search_api.html)

## 6. Performance and delivery

Keep the interactive path small. Use an account-specific browser database with indexes for normalized labels and exact target IRIs. Serve the first page locally. Fetch only the selected online sources concurrently and append their results as they arrive. Preserve provenance when grouping results and keep the current selection stable. Update only the changed document’s records on save. A central publisher can extract and package a large dataset once while every subscriber searches its local copy privately.

| Milestone | Demonstration that earns the next step |
|---|---|
| 1. Local, across editors | Notebook and PDF annotations both refer to one SLO objective. In offline mode the picker finds the objective and each backlink reopens the right selection. Switch between two accounts during a search and verify that each sees its own excerpts and counts. |
| 1a. Bring content into Notebook | From another editor, insert the same editable item as a link, live embed, and copy. Repeat from the search picker. Change the source and refresh. The link still opens it, the embed shows the change, and the copy keeps its own content. Edit the copy and verify the source is untouched. |
| 1b. Bounded offline index | Set a budget for two equal-sized entries, A and B. Open A, refresh B in the background, then open C. Offline search finds A and C and reports partial coverage. B remains at its source. Verify that eviction emits no sync deletion and that an unsynced personal description survives with Pod sync disabled. |
| 2. Private sync and public exchange | Edit offline on two devices, reconnect, and recover both edits. Test a deletion against a stale device. A second user subscribes anonymously to the public manifest and finds the objective by its public description. Inspect every public file for a deliberately planted private phrase, IRI, and backlink. Unpublish and refresh. |
| 3. Non-Solid linked data | Import a representative SLO dataset, measure download and indexing cost, then update it. Both an old objective and its successor reopen correctly. Repeating a local search sends zero search requests. |
| 4. Broader discovery | Explicitly search Dutch Wikipedia, save one result, and retrieve it offline. Try a selected general web provider, remove it during a query, and verify that local search remains usable. |

Aim to return the first 20 warm local title hits or the first 20 backlinks within 100 ms on a representative phone. Measure both at 10,000 and 100,000 records, including a target with many backlinks. Record cold build time, bytes downloaded, storage used, incremental update time, and age of offline data separately. These are proposed acceptance criteria. Prototype measurements should determine the chunk size and whether local full-text indexing pays for itself.
