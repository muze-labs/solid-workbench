import {
  copyDocument,
  documentUrl,
  httpUrl,
  loadDocument,
  saveDocument,
  strongETag,
  prefixes
} from '@muze-labs/solid-app-data';
import {
  StateGraph,
  named,
  literal,
  rdf,
  sameGraph,
  sameTerm
} from '@muze-labs/solid-app-data/state-rdf.mjs';
import { applyProfileEdits, readProfile } from '@muze-labs/solid-profile';

import {
  acceptsN3Patch,
  loadContainerMetadata,
  parentContainer,
  metadataState,
  saveLinkMetadata
} from '@muze-labs/solid-app-data/link-metadata.mjs';

const v = prefixes.vcard;
const sameAs = 'http://www.w3.org/2002/07/owl#sameAs';
function remove(graph, subject, predicate, object) {
  graph.quads = graph.quads.filter(
    (q) =>
      !(
        sameTerm(q.subject, subject) &&
        q.predicate.id === predicate &&
        sameTerm(q.object, object)
      )
  );
}
function has(graph, subject, predicate, object) {
  return graph
    .values(subject, predicate)
    .some((term) => sameTerm(term, object));
}
export function changeIdentities(graph, person, desired) {
  const found = new Set();
  for (const entry of graph.values(person, v + 'url')) {
    if (!has(graph, entry, rdf + 'type', named(v + 'WebID'))) {
      continue;
    }
    const values = graph.values(entry, v + 'value');
    if (values.length !== 1) {
      throw new Error(
        'people: Review this compound WebID value in its source editor.'
      );
    }
    const identity = values[0].id || values[0].value;
    if (desired.includes(identity)) {
      found.add(identity);
    }
    else {
      remove(graph, person, v + 'url', entry);
      // Keep shared nodes and unknown annotations. Only remove the two known
      // statements on an exclusively owned, ordinary value node.
      if (
        entry.termType === 'BlankNode' &&
        !graph.quads.some((q) => sameTerm(q.object, entry)) &&
        graph.quads.filter((q) => sameTerm(q.subject, entry)).length === 2
      ) {
        remove(graph, entry, rdf + 'type', named(v + 'WebID'));
        remove(graph, entry, v + 'value', values[0]);
      }
    }
  }
  for (const entry of graph.values(person, prefixes.schema + 'sameAs')) {
    if (entry.termType === 'NamedNode' && desired.includes(entry.id)) {
      found.add(entry.id);
    }
    else if (
      entry.termType === 'NamedNode' &&
      /^https?:\/\//i.test(entry.id)
    ) {
      remove(graph, person, prefixes.schema + 'sameAs', entry);
    }
  }
  for (const value of desired) {
    if (!found.has(value)) {
      const node = {
        termType: 'BlankNode',
        id: 'webid' + crypto.randomUUID().replaceAll('-', '')
      };
      graph.add(person, v + 'url', node);
      graph.add(node, rdf + 'type', named(v + 'WebID'));
      graph.add(node, v + 'value', named(value));
    }
  }
}

function updateMembership(
  graph,
  original,
  group,
  person,
  desired,
  knownGroups,
  deleting,
  adding
) {
  const member = v + 'hasMember';
  const previous = original.values(group, member);
  const owns = (term) =>
    sameTerm(term, person) || has(original, term, sameAs, person);
  if (!adding && !previous.some(owns)) {
    return null;
  }
  const added = [],
    removed = [];
  const next = deleting ? [] : desired.length ? desired : [person.id];
  for (const term of previous.filter(owns)) {
    if (next.includes(term.id)) {
      continue;
    }
    if (!sameTerm(term, person)) {
      // Aliases live in the group document and can serve other groups there.
      if (
        original.quads.some(
          (q) =>
            q.predicate.id === member &&
            sameTerm(q.object, term) &&
            !knownGroups.has(q.subject.id)
        )
      ) {
        throw new Error(
          'people: A group outside this book shares this membership document. Review it in SolidOS.'
        );
      }
      remove(graph, term, sameAs, person);
      if (graph.values(term, sameAs).length) {
        removed.push(term.id);
        continue;
      }
    }
    remove(graph, group, member, term);
    removed.push(term.id);
  }
  for (const id of next) {
    const term = named(id);
    if (!has(graph, group, member, term)) {
      graph.add(group, member, term);
      added.push(id);
    }
    if (id !== person.id && !has(original, term, sameAs, person)) {
      if (
        original.quads.some(
          (q) =>
            q.predicate.id === member &&
            sameTerm(q.object, term) &&
            !knownGroups.has(q.subject.id)
        )
      ) {
        throw new Error(
          'people: An unlisted group uses this WebID. Review it in SolidOS.'
        );
      }
      graph.add(term, sameAs, person);
      if (!added.includes(id)) {
        added.push(id);
      }
    }
  }
  if (!added.length && !removed.length) {
    return null;
  }
  return {
    name: graph.values(group, v + 'fn')[0]?.value || group.id,
    url: group.id,
    added: added.join(', '),
    removed: removed.join(', ')
  };
}

async function prepareTombstone(book, card, id, profile, session, documents) {
  const sharedCard = card.graph.quads.some(
    (quad) =>
      quad.subject.termType === 'NamedNode' &&
      quad.subject.id !== id &&
      [v + 'fn', prefixes.foaf + 'name', v + 'inAddressBook'].includes(
        quad.predicate.id
      )
  );
  if (
    sharedCard ||
    profile.webId
      .split('\n')
      .filter(Boolean)
      .some((webId) => documentUrl(webId) === card.url) ||
    card.url === documentUrl(book.owner) ||
    card.url === documentUrl(book.id) ||
    [...book.members.keys()].some(
      (member) => member !== id && documentUrl(member) === card.url
    ) ||
    new URL(card.url).origin !== new URL(book.id).origin ||
    card.graph.quads.some(
      (quad) =>
        quad.subject.id !== id &&
        quad.predicate.id === rdf + 'type' &&
        [
          v + 'Individual',
          v + 'Organization',
          v + 'Group',
          v + 'AddressBook',
          prefixes.foaf + 'Person'
        ].includes(quad.object.id)
    )
  ) {
    throw new Error(
      'people: Tombstoning requires a dedicated contact document on the address-book Pod.'
    );
  }
  const metadata = await session.perform(() =>
    loadContainerMetadata(session.client, parentContainer(card.url), {
      strict: true,
      redirect: 'error'
    })
  );
  if (!metadata || metadata.url === card.url || documents.has(metadata.url)) {
    throw new Error(
      'people: The parent folder must advertise a separate description for the card tombstone.'
    );
  }
  const marker = metadataState(metadata, card.url);
  if (marker && marker.kind !== 'deleted') {
    throw new Error(
      'people: Existing link metadata redirects or retires this card. Review its source.'
    );
  }
  const tombstone = {
    ...metadata,
    graph: new StateGraph(metadata.source || '', metadata.url)
  };
  if (!marker) {
    tombstone.graph.set(
      named(card.url),
      prefixes.lm + 'deleted',
      literal('Deleted by the user')
    );
  }
  documents.set(metadata.url, tombstone);
  return tombstone;
}

async function updatePeopleIndex({
  root,
  owner,
  person,
  read,
  deleting,
  singleFileBook,
  card,
  tombstone,
  name,
  indexUrls
}) {
  const indexes = root.values(owner, v + 'nameEmailIndex');
  for (const link of indexes.length ? indexes : [owner]) {
    const indexDoc = await read(link.id);
    const index = indexDoc.graph;
    if (
      deleting &&
      ((!singleFileBook && indexDoc === card) ||
        indexDoc === tombstone ||
        index
          .values(person, v + 'inAddressBook')
          .some((entry) => entry.id !== owner.id))
    ) {
      throw new Error(
        'people: This card or index is shared. Review it before deleting.'
      );
    }
    if (has(index, person, v + 'inAddressBook', owner)) {
      if (deleting) {
        indexUrls.add(indexDoc.url);
        remove(index, person, v + 'inAddressBook', owner);
        if (indexDoc.url !== card.url) {
          index.set(person, v + 'fn');
        }
        else if (singleFileBook) {
          index.set(
            person,
            prefixes.lm + 'deleted',
            literal('Deleted by the user')
          );
        }
        continue;
      }
      const names = index.values(person, v + 'fn');
      if (
        names.length > 1 ||
        names.some((name) => name.language || name.termType !== 'Literal')
      ) {
        throw new Error(
          'people: This index contains a structured or multilingual name.'
        );
      }
      index.set(person, v + 'fn', literal(name));
    }
  }
}

async function bookGroups(root, owner, read) {
  const ids = new Set();
  for (const link of [owner, ...root.values(owner, v + 'groupIndex')]) {
    const index = (await read(link.id)).graph;
    for (const group of index.values(owner, v + 'includesGroup')) {
      ids.add(group.id);
    }
  }
  return ids;
}

export async function prepareBookChange(
  book,
  id,
  edits,
  session,
  options = {}
) {
  if (!session || session.webId !== book.owner || !book.members.has(id)) {
    throw new Error(
      'people: Connect to this address book to review changes to its indexes.'
    );
  }
  const { deleting, memberships, listGroups } = options;
  const choices = [];
  const documents = new Map();
  async function read(iri) {
    const url = documentUrl(iri);
    if (!documents.has(url)) {
      const doc = await session.perform(() =>
        loadDocument(session.client, url, { cache: 'reload' })
      );
      documents.set(url, { ...doc, graph: new StateGraph(doc.source, url) });
    }
    return documents.get(url);
  }
  const card = await read(id);
  const draft = options.draft;
  const baseline = draft
    ? await book.cache(card.url).load()
    : book.openedSources.get(id);
  if (
    !deleting &&
    (!baseline || !sameGraph(baseline, card.source, card.url))
  ) {
    throw new Error(
      'people: Reopen or synchronize the card before changing its indexed fields.'
    );
  }
  const person = named(id);
  const current = deleting
    ? oldm
        .context({ prefixes })
        .parse(card.source, card.url, 'text/turtle')
        .get(id)
    : draft
      ? oldm
          .context({ prefixes })
          .parse(baseline, card.url, 'text/turtle')
          .get(id)
      : book.cards.get(id);
  const profile = readProfile(current);
  const owner = named(book.id);
  const root = (await read(owner.id)).graph;
  const groups = [];
  const indexUrls = new Set();
  const singleFileBook = Boolean(
    deleting && card.url === documentUrl(book.id)
  );
  const tombstone =
    deleting && !singleFileBook
      ? await prepareTombstone(book, card, id, profile, session, documents)
      : null;
  const { webId, ...fields } = edits;
  const nameChanged = edits.name !== undefined && edits.name !== profile.name;
  const identityChanged = webId !== undefined && webId !== profile.webId;
  if (draft) {
    card.graph = new StateGraph(draft, card.url);
  }
  else if (
    Object.entries(fields).some(([key, value]) => profile[key] !== value)
  ) {
    const data = oldm
      .context({ prefixes })
      .parse(card.source, card.url, 'text/turtle');
    if (!sameGraph(await data.write(), card.source, card.url)) {
      throw new Error(
        'people: This card contains data the editor cannot preserve.'
      );
    }
    applyProfileEdits(data.get(id), fields);
    card.graph = new StateGraph(await data.write(), card.url);
  }
  if (deleting || nameChanged) {
    await updatePeopleIndex({
      root,
      owner,
      person,
      read,
      deleting,
      singleFileBook,
      card,
      tombstone,
      name: edits.name,
      indexUrls
    });
  }
  if (
    deleting &&
    (!indexUrls.size ||
      card.graph
        .values(person, v + 'inAddressBook')
        .some((entry) => entry.id !== owner.id))
  ) {
    throw new Error(
      'people: Reopen the book and review this shared or missing card.'
    );
  }
  if (listGroups || memberships || deleting || nameChanged || identityChanged) {
    const desired = [
      ...new Set(
        (webId ?? profile.webId)
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    ];
    desired.forEach((id) => httpUrl(id));
    if (identityChanged) {
      changeIdentities(card.graph, person, desired);
    }
    const ids = await bookGroups(root, owner, read);
    for (const group of ids) {
      const doc = await read(group);
      if (deleting && (doc === tombstone || doc === card)) {
        throw new Error(
          'people: This document also contains a group and cannot be tombstoned.'
        );
      }
      const original = new StateGraph(doc.source, doc.url);
      if (
        deleting &&
        original
          .values(named(group), v + 'hasMember')
          .some(
            (member) =>
              profile.webId.split('\n').includes(member.id) &&
              !has(original, member, sameAs, person)
          )
      ) {
        throw new Error(
          'people: A group uses this WebID without identifying its contact card. Review this membership in SolidOS.'
        );
      }
      const affected = new Set(
        [...ids].filter((id) =>
          original
            .values(named(id), v + 'hasMember')
            .some(
              (member) =>
                sameTerm(member, person) ||
                has(original, member, sameAs, person)
            )
        )
      );
      const included = affected.has(group);
      choices.push({
        id: group,
        name: original.values(named(group), v + 'fn')[0]?.value || group,
        included
      });
      if (listGroups || (memberships && !memberships.has(group))) {
        continue;
      }
      const adding = memberships?.get(group) === true;
      const removing = deleting || memberships?.get(group) === false;
      if (memberships && adding === included) {
        continue;
      }
      if (memberships) {
        // A document-wide sameAs link can also affect another group.
        affected.clear();
        affected.add(group);
      }
      const name = edits.name ?? profile.name;
      if ((included || adding) && name) {
        const labels = original.values(person, v + 'fn');
        if (
          removing &&
          doc !== card &&
          !original.values(person, v + 'inAddressBook').length
        ) {
          const shared = original.quads.some(
            (q) =>
              q.predicate.id === v + 'hasMember' &&
              q.subject.id !== group &&
              (sameTerm(q.object, person) ||
                has(original, q.object, sameAs, person))
          );
          if (!shared) {
            doc.graph.set(person, v + 'fn');
          }
        }
        else if (
          !labels.length ||
          (edits.name !== undefined &&
            name !== profile.name &&
            labels.length === 1 &&
            labels[0].value === profile.name &&
            !labels[0].language)
        ) {
          doc.graph.set(person, v + 'fn', literal(name));
        }
      }
      if (!deleting && !memberships && !identityChanged) {
        continue;
      }
      const change = updateMembership(
        doc.graph,
        original,
        named(group),
        person,
        desired,
        affected,
        removing,
        adding
      );
      if (change) {
        groups.push(change);
      }
    }
  }
  return {
    card,
    groups,
    documents,
    id,
    deleting: Boolean(deleting),
    tombstone,
    indexUrls,
    choices,
    draft
  };
}

// The documents a reviewed change would write without a version check: the
// Pod gave no strong ETag, and for the tombstone also no Solid N3 Patch. The
// user decides whether such unsafe writes may go ahead.
export function unsafeDocuments(plan) {
  return [...plan.documents.values()].filter((doc) => {
    if (doc.missing || strongETag(doc.etag)) {
      return false;
    }
    if (doc === plan.tombstone && acceptsN3Patch(doc.acceptPatch)) {
      return false;
    }
    return !sameGraph(doc.graph.write(), doc.source, doc.url);
  });
}

// unsafeWrites: the user allowed writes without a version check.
export async function confirmBookChange(
  book,
  plan,
  session,
  { unsafeWrites = false } = {}
) {
  if (!session || session.webId !== book.owner) {
    throw new Error(
      'people: Reconnect the address-book account before saving.'
    );
  }
  await navigator.locks.request(book.lockName(plan.card.url), async () => {
    const latest = new Map();
    const drafts = book.cache('draft:' + plan.card.url);
    if (
      !plan.deleting &&
      !plan.tombstone &&
      ((await drafts.load()) || '') !== (plan.draft || '')
    ) {
      throw new Error(
        'people: Synchronize the local card edit before updating its groups.'
      );
    }
    if (plan.tombstone) {
      const description = await session.perform(() =>
        loadContainerMetadata(session.client, parentContainer(plan.card.url), {
          strict: true,
          redirect: 'error'
        })
      );
      if (description?.url !== plan.tombstone.url) {
        throw new Error(
          'people: The advertised tombstone destination changed. Review deletion again.'
        );
      }
    }
    // Recheck the book and its indexes as well as the displayed groups.
    for (const doc of plan.documents.values()) {
      const remote = await session.perform(() =>
        loadDocument(session.client, doc.url, {
          allowMissing: doc.missing,
          cache: 'reload'
        })
      );
      if (
        remote.missing !== doc.missing ||
        !sameGraph(remote.source, doc.source, doc.url)
      ) {
        throw new Error(
          'people: The address book changed. Review the affected groups again.'
        );
      }
      latest.set(doc.url, remote);
    }
    let saved = 0;
    try {
      // Keep the original card until the index and confirmed group changes
      // are durable. A retry then reviews only the changes still required.
      const ordered = [...plan.documents.values()].filter(
        (doc) => doc !== plan.card
      );
      // Keep the contact discoverable until group updates and the tombstone
      // succeed, so a retry after a partial write can start from its book row.
      const writes = plan.tombstone
        ? [
            ...ordered.filter(
              (doc) => doc !== plan.tombstone && !plan.indexUrls.has(doc.url)
            ),
            plan.tombstone,
            ...ordered.filter((doc) => plan.indexUrls.has(doc.url))
          ]
        : [...ordered, plan.card];
      for (const doc of writes) {
        const body = doc.graph.write();
        if (sameGraph(body, doc.source, doc.url)) {
          continue;
        }
        if (doc === plan.tombstone) {
          await session.perform(() =>
            markCardDeleted(session.client, latest.get(doc.url), plan.card.url, {
              unconditional: unsafeWrites
            })
          );
        }
        else {
          await session.perform(() =>
            saveDocument(
              session.client,
              {
                ...latest.get(doc.url),
                graph: doc.graph
              },
              { cache: 'reload', unconditional: unsafeWrites }
            )
          );
        }
        saved++;
        await book.cache(doc.url).save(body);
      }
      if (plan.draft || plan.tombstone || plan.deleting) {
        await drafts.save('');
        book.pendingCards.delete(plan.id);
      }
      if (plan.tombstone || plan.deleting) {
        await book.forgetNewCard(plan.id);
      }
    }
    catch (error) {
      const reported = new Error(
        'people: ' +
          saved +
          ' document updates confirmed. Review again to finish. ' +
          error.message,
        { cause: error }
      );
      reported.code = error.code;
      throw reported;
    }
  });
  await book.open(session);
  if (!plan.tombstone && !plan.deleting) {
    await book.card(plan.id, session);
  }
}

// Folder descriptions (.meta) often have no ETag, so the deleted marker goes
// through the shared link-metadata save: Solid N3 Patch where the Pod accepts
// it, which sends only the new statement and needs no version check.
async function markCardDeleted(client, metadata, cardUrl, { unconditional }) {
  const draft = await copyDocument(metadata);
  draft.graph.set(cardUrl, prefixes.lm + 'deleted', 'Deleted by the user');
  await saveLinkMetadata(client, draft, { unconditional });
}
