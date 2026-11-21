import { app } from '@muze-labs/simplyflow/app';
import { capabilityError } from '../../packages/solid-app-data/src/capabilities.mjs';
import {
  literal,
  named,
  StateGraph,
  xsd
} from '../../packages/solid-app-data/src/state-rdf.mjs';
import {
  mockModels,
  modelInput,
  offerPort,
  settingsState,
  suggestTopics
} from './protocol.mjs';

const storageKey = 'solid-assistant-preview-settings';
const preferences = named('urn:muze:assistant:settings');
const vocab = 'https://vocab.muze.nl/assistant#';
const modelPredicate = vocab + 'model';
const grantPredicate = vocab + 'suggestTopicsAllowed';
const siteEntries = [
  [
    'Social Bookmarks A',
    document.querySelector('[name="solid-assistant-first-site"]').content
  ],
  [
    'Social Bookmarks B',
    document.querySelector('[name="solid-assistant-second-site"]').content
  ]
];
const sites = new Map(
  siteEntries.map(([label, id]) => [
    id,
    {
      id,
      label,
      activity: '',
      dispatchCount: 0
    }
  ])
);
const sessions = new Map();
let graph;
let model;
let relinquish;

const view = app({
  container: document.querySelector('main'),
  components: {
    solidAssistantSettings: {
      data: {
        model: mockModels[0],
        sites: [],
        status: '',
        controls: { hidden: '' }
      },
      commands: {
        solidAssistantChooseModel(_input, value) {
          if (relinquish && mockModels.includes(value)) {
            save((settings) =>
              settings.set(preferences, modelPredicate, literal(value))
            );
          }
        },
        solidAssistantToggleGrant(_button, id) {
          const site = sites.get(id);
          if (!relinquish || !site) {
            return;
          }
          const allowed = !hasGrant(id);
          const saved = save((settings) =>
            settings.set(
              named(id),
              grantPredicate,
              literal(String(allowed), xsd + 'boolean')
            )
          );
          if (saved && !allowed) {
            site.session?.job?.abort(revoked());
          }
        },
        solidAssistantOpenFixture(_button, id) {
          const site = sites.get(id);
          if (!relinquish || !site) {
            return;
          }
          if (site.session?.window && !site.session.window.closed) {
            site.session.window.focus();
            return;
          }
          const key = crypto.randomUUID();
          const address = new URL('/', id);
          address.hash = new URLSearchParams({ session: key });
          const target = window.open(address.href, '_blank');
          if (!target) {
            this.data.status =
              'Allow this tab to open Bookmarks, then try again.';
            return;
          }
          const session = { key, site, window: target };
          site.session = session;
          sessions.set(key, session);
          this.data.status = '';
          renderSites();
        }
      }
    }
  }
});

function hasGrant(id) {
  return graph.one(named(id), grantPredicate, 'boolean')?.value === 'true';
}

function readModel() {
  const selected = graph.one(preferences, modelPredicate, 'string')?.value;
  return mockModels.includes(selected) ? selected : mockModels[0];
}

function summary(site) {
  return { model, allowed: hasGrant(site.id) };
}

function renderSites() {
  for (const row of view.data.sites) {
    const site = sites.get(row.id);
    const allowed = hasGrant(site.id);
    row.connection =
      site.session?.peer && !site.session.peer.closed
        ? 'Connected'
        : 'Disconnected';
    row.grant = allowed ? 'Allowed' : 'Not granted';
    row.grantAction = allowed
      ? 'Revoke Suggest topics'
      : 'Allow Suggest topics';
    row.activity = site.activity;
    row.dispatchCount = String(site.dispatchCount);
  }
}

function save(change) {
  const update = graph.clone();
  try {
    change(update);
    localStorage.setItem(storageKey, update.write());
    graph = update;
    model = readModel();
    view.data.model = model;
    view.data.status = '';
    renderSites();
    for (const session of sessions.values()) {
      if (session.peer && !session.peer.closed) {
        session.peer.call(settingsState, summary(session.site)).catch(() => {});
      }
    }
    return true;
  } catch (error) {
    view.data.model = model;
    view.data.status = 'Could not save settings. ' + error.message;
    return false;
  }
}

function revoked() {
  return capabilityError(
    'The app’s Suggest topics grant was revoked.',
    'denied'
  );
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) {
      cancel();
    }
  });
}

async function handle(session, method, input, { signal }) {
  const { site } = session;
  if (method === settingsState && input === null) {
    return summary(site);
  }
  if (method !== suggestTopics || !hasGrant(site.id)) {
    throw capabilityError(
      'Allow Suggest topics for this app in settings.',
      'denied'
    );
  }
  if (session.job) {
    throw capabilityError('This app already has a pending request.', 'busy');
  }
  const bookmarks = modelInput(input);
  const selected = model;
  const job = new AbortController();
  session.job = job;
  const stop = AbortSignal.any([signal, job.signal]);
  try {
    site.activity = 'Queued for ' + selected;
    renderSites();
    await pause(1600, stop);
    if (!hasGrant(site.id)) {
      throw revoked();
    }

    site.dispatchCount += 1;
    site.activity = 'Running ' + selected;
    renderSites();
    await pause(300, stop);
    const tags = bookmarks.map(({ title }) => {
      const words = title.toLowerCase().trim().split(/\s+/);
      if (selected === 'mock-title-labels') {
        return ('title: ' + words.join(' ')).slice(0, 60);
      }
      return words.slice(0, 2).join(' ').slice(0, 60) || 'bookmark';
    });
    site.activity = 'Completed with ' + selected;
    return { model: selected, tags };
  } catch (error) {
    site.activity =
      error.code === 'denied' ? 'Blocked by revocation' : 'Cancelled';
    throw capabilityError(
      error.message,
      error.code === 'denied' ? 'denied' : 'cancelled'
    );
  } finally {
    session.job = undefined;
    renderSites();
  }
}

window.addEventListener('message', (event) => {
  if (
    !relinquish ||
    event.origin !== location.origin ||
    event.data?.type !== 'solid-assistant:settings-ready'
  ) {
    return;
  }
  const session = sessions.get(event.data.session);
  const { key } = event.data;
  // Bind the port to the assistant frame inside the exact app window we opened.
  const expectedFrame = session?.window.frames[0]?.frames[0];
  if (
    !session ||
    !expectedFrame ||
    event.source !== expectedFrame ||
    typeof key !== 'string' ||
    !key ||
    key === session.dockKey ||
    (session.peer && !session.peer.closed)
  ) {
    return;
  }

  session.dockKey = key;
  session.peer = offerPort(
    expectedFrame,
    location.origin,
    key,
    (method, input, options) => handle(session, method, input, options)
  );
  renderSites();
});

function removeClosedSessions() {
  let changed = false;
  for (const session of sessions.values()) {
    if (session.window.closed) {
      session.peer?.close();
      session.site.session = undefined;
      sessions.delete(session.key);
      changed = true;
    } else if (session.peer?.closed) {
      session.peer = undefined;
      changed = true;
    }
  }
  if (changed) {
    renderSites();
  }
}

const watch = setInterval(removeClosedSessions, 250);
window.addEventListener('pagehide', () => {
  clearInterval(watch);
  for (const session of sessions.values()) {
    session.peer?.close();
  }
  relinquish?.();
});

if (window.top === window) {
  navigator.locks
    .request(storageKey, { ifAvailable: true }, async (lock) => {
      if (!lock) {
        view.data.status = 'Assistant settings are open in another tab.';
        return;
      }
      graph = new StateGraph(localStorage.getItem(storageKey) || '');
      model = readModel();
      await new Promise((resolve) => {
        relinquish = resolve;
        view.data.model = model;
        view.data.sites = [...sites.values()].map(({ id, label }) => ({
          id,
          label
        }));
        view.data.controls = { hidden: null };
        renderSites();
      });
    })
    .catch((error) => {
      view.data.status = 'Could not load settings. ' + error.message;
    });
}
