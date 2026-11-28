import template from '../collection-discovery.html?template' with { type: 'text' };
import { discoverRegisteredResources }
  from '@muze-labs/solid-app-data/registered-resources.mjs';
import { launchUrl } from '@muze-labs/solid-app-data/launch.mjs';

export const muzeSolidCollectionDiscovery = {
  templates: { 'muze-solid-collection-discovery': template },
  api: { discoverRegisteredResources, launchUrl },
  actions: {
    async muzeSolidDiscoverCollections() {
      const { host } = this.runtime;
      const owner = host.selectedWebId;
      const session = host.session;
      const attempt = (this.runtime.muzeSolidDiscoveryAttempt || 0) + 1;
      this.runtime.muzeSolidDiscoveryAttempt = attempt;
      this.data.muzeSolidRegisteredCollections = [];
      this.data.muzeSolidRegisteredItems = [];
      this.data.muzeSolidRegisteredCollectionSection = { hidden: '' };
      this.data.muzeSolidRegisteredItemSection = { hidden: '' };
      this.data.muzeSolidCollectionDiscoveryStatus = owner
        ? 'Looking for registered resources…'
        : 'Connect to find registered resources.';
      if (!owner) {
        return;
      }
      const current = () => this.runtime.muzeSolidDiscoveryAttempt === attempt &&
        host.selectedWebId === owner && host.session === session;
      try {
        const { collectionType, type, label, title } =
          this.api.muzeSolidRegisteredDocument;
        const result = await this.api.discoverRegisteredResources({
          owner, session,
          types: new Map([
            [collectionType, {
              kind: 'collection', label: 'Collection', useDocument: true
            }],
            [type, { kind: 'item', label, title, useDocument: true }]
          ])
        });
        if (!current()) {
          return;
        }
        const page = new URL(location.href);
        page.hash = '';
        page.searchParams.delete('webid');
        page.searchParams.delete('resource');
        const rows = result.resources.map((entry) => ({
          ...entry,
          link: {
            href: this.api.launchUrl(page.href, {
              webId: owner, resource: entry.id
            }),
            'data-muze-solid-registered-resource': entry.id
          }
        }));
        this.data.muzeSolidRegisteredCollections = rows.filter((row) =>
          row.kind === 'collection');
        this.data.muzeSolidRegisteredItems = rows.filter((row) =>
          row.kind === 'item');
        this.data.muzeSolidRegisteredCollectionSection = {
          hidden: this.data.muzeSolidRegisteredCollections.length ? null : ''
        };
        this.data.muzeSolidRegisteredItemSection = {
          hidden: this.data.muzeSolidRegisteredItems.length ? null : ''
        };
        this.data.muzeSolidCollectionDiscoveryStatus = result.incomplete
          ? 'Some registered resources are unavailable. Showing what could be opened.'
          : rows.length ? '' : 'No compatible registered resources found.';
      }
      catch {
        if (current()) {
          this.data.muzeSolidCollectionDiscoveryStatus =
            'Registered resources could not be read.';
        }
      }
    }
  }
};
