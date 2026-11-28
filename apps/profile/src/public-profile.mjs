import { local } from '@muze-labs/solid-workspace';
import {
  loadDocument, documentUrl, prefixes
} from '@muze-labs/solid-app-data';
import { AppState } from '@muze-labs/solid-app-data/app-state.mjs';
import { StateGraph } from '@muze-labs/solid-app-data/state-rdf.mjs';
import { writeDraft, readDraft } from '@muze-labs/solid-profile/state.mjs';

export function profileCopies(owner, resource, cache = local.indexedDB) {
  const url = documentUrl(resource);
  const key = [owner || 'anonymous', resource].join('\n');
  const copy = (kind) =>
    cache('solid-profile-documents', { key: key + '\n' + kind });
  const latest = copy('source');
  const baseline = copy('edited-source');
  const input = copy('draft');
  const locked = (fn) => navigator.locks.request('solid-profile:' + key, fn);
  let opened, expected;
  return {
    async open(client, restoreDraft = true, { cache } = {}) {
      let remote;
      try {
        remote = await loadDocument(client, url, { cache });
      }
      catch (error) {
        if (
          error.status ||
          (!(error instanceof TypeError) && navigator.onLine !== false)
        ) {
          throw error;
        }
      }
      return locked(async () => {
        expected = (await input.load()) || '';
        const state = new AppState();
        if (expected) {
          state.restore({ turtle: expected });
        }
        const draft = restoreDraft && expected && readDraft(state);
        if (remote) {
          new StateGraph(remote.source, url).assertWritable();
          await latest.save(remote.source);
        }
        // Each draft belongs to the graph on which editing began. A later
        // online read can refresh the device copy without rebasing that edit.
        opened = draft
          ? await baseline.load()
          : remote?.source || (await latest.load());
        if (!opened) {
          throw new Error(
            'profile: This profile has not been opened on this device.'
          );
        }
        return {
          draft,
          offline: !remote,
          document: {
            url,
            source: opened,
            missing: false,
            etag: remote?.source === opened ? remote.etag : null,
            graph: oldm.context({ prefixes }).parse(opened, url, 'text/turtle')
          }
        };
      });
    },
    async remember(draft) {
      await locked(async () => {
        if (((await input.load()) || '') !== expected) {
          throw new Error(
            'profile: Another tab changed the saved draft. Reopen the profile to review it.'
          );
        }
        let next = '';
        if (draft) {
          const state = new AppState();
          writeDraft(state, draft);
          next = state.snapshot().turtle;
          if (!expected) {
            await baseline.save(opened);
          }
        }
        await input.save(next);
        expected = next;
      });
    }
  };
}
