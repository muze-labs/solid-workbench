import { prefixes } from '@muze-labs/solid-app-data';
import {
  discoverRegisteredResources
} from '@muze-labs/solid-app-data/registered-resources.mjs';

const addressBook = prefixes.vcard + 'AddressBook';
const types = new Map([
  [addressBook, { kind: 'collection', label: 'Address book' }],
  [prefixes.vcard + 'Individual', { kind: 'item', label: 'Person' }],
  [prefixes.vcard + 'Organization', { kind: 'item', label: 'Organization' }],
  [prefixes.foaf + 'Person', { kind: 'item', label: 'Person' }],
  [prefixes.schema + 'Person', { kind: 'item', label: 'Person' }]
]);

export async function discoverContactCollections({
  owner, session, cache, includeContacts = true
}) {
  const discovery = await discoverRegisteredResources({
    owner, session, cache,
    types: includeContacts ? types : new Map([[addressBook, types.get(addressBook)]])
  });
  return {
    books: discovery.resources.filter((entry) => entry.kind === 'collection')
      .map(({ id, label }) => ({ id, label })),
    contacts: discovery.resources.filter((entry) => entry.kind === 'item'),
    incomplete: discovery.incomplete
  };
}

export async function discoverAddressBooks(session) {
  const { books, incomplete } = await discoverContactCollections({
    owner: session.webId, session, includeContacts: false
  });
  return { books, incomplete };
}
