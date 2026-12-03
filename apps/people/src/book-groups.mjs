import {
  prefixes,
  loadDocument,
  saveDocument,
  documentUrl
} from '@muze-labs/solid-app-data';
import {
  StateGraph,
  named,
  rdf,
  literal,
  sameGraph
} from '@muze-labs/solid-app-data/state-rdf.mjs';

export async function createBookGroup(book, name, key, session) {
  if (!name || session?.webId !== book.owner) {
    throw new Error(
      'people: Enter a group name and connect the address-book account.'
    );
  }
  const v = prefixes.vcard;
  await session.perform(async () => {
    const root = await loadDocument(session.client, book.id, {
      cache: 'no-cache'
    });
    const indexes = new StateGraph(root.source, root.url).values(
      named(book.id),
      v + 'groupIndex'
    );
    if (indexes.length > 1) {
      throw new Error(
        'people: This book has several group indexes. Choose the destination in SolidOS.'
      );
    }
    const indexUrl = documentUrl(indexes[0]?.id || book.id);
    const index = await loadDocument(session.client, indexUrl, {
      cache: 'reload'
    });
    const graph = new StateGraph(index.source, indexUrl);
    const url = new URL('group-' + key + '.ttl', root.url).href;
    const group = named(url + '#this');
    const data = new StateGraph('', url);
    for (const target of [graph, data]) {
      target.add(named(book.id), v + 'includesGroup', group);
      target.add(group, rdf + 'type', named(v + 'Group'));
      target.add(group, v + 'fn', literal(name));
    }
    const existing = await loadDocument(session.client, url, {
      allowMissing: true,
      cache: 'reload'
    });
    if (existing.missing) {
      await saveDocument(
        session.client,
        { ...existing, graph: data },
        { cache: 'reload' }
      );
    }
    else if (!sameGraph(existing.source, data.write(), url)) {
      throw new Error('people: Another group already uses this document.');
    }
    if (!sameGraph(graph.write(), index.source, index.url)) {
      const savedIndex = await saveDocument(
        session.client,
        { ...index, graph },
        { cache: 'reload' }
      );
      await book.cache(indexUrl).save(savedIndex.source);
    }
  });
}
