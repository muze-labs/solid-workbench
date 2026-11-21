import { app } from '@muze-labs/simplyflow/app';
import { capabilityError } from '../../packages/solid-app-data/src/capabilities.mjs';
import {
  acceptPort,
  mockModels,
  readBookmarkSelection,
  selectionFrom,
  settingsState,
  suggestTopics
} from './protocol.mjs';

const caller = document.querySelector(
  '[name="solid-assistant-caller"]'
).content;
const launch = new URLSearchParams(location.hash.slice(1));
const key = launch.get('dock');
const settingsSession = launch.get('session');
const authority = window.top.opener;
const hidden = { hidden: '' };
const visible = { hidden: null };
let connection;
let settingsConnection;
let request;

const view = app({
  container: document.querySelector('main'),
  components: {
    solidAssistantControl: {
      data: {
        caller,
        effectiveModel: '',
        settingsStatus: 'Reconnect in Assistant settings.',
        status: 'Select bookmarks and choose Suggest topics.',
        bookmarks: [],
        approve: hidden,
        revoke: hidden,
        selection: hidden,
        bookmarkCapability: hidden,
        returnSuggestions: hidden,
        readStatus: '',
        readBookmarks: []
      },
      commands: {
        async solidAssistantApprove() {
          if (request && !request.approved && !request.signal.aborted) {
            if (!settingsConnection || settingsConnection.closed) {
              this.data.settingsStatus = 'Reconnect in Assistant settings.';
              return;
            }
            request.approved = true;
            this.data.approve = hidden;
            this.data.selection = hidden;
            this.data.status = 'Generating suggestions…';
            // Correlation IDs stay in the assistant. The mock sees only
            // the fields listed in the approval screen.
            const input = request.bookmarks.map(({ title, url }) => ({
              title,
              url
            }));
            const current = request;
            try {
              const result = await settingsConnection.call(
                suggestTopics,
                input,
                { signal: current.signal }
              );
              current.signal.throwIfAborted();
              current.suggestions = current.bookmarks.map(({ id }, index) => ({
                id,
                tag: result.tags[index]
              }));
              this.data.status =
                'Topic suggestions are ready from ' + result.model + '.';
              this.data.bookmarkCapability = visible;
              this.data.returnSuggestions = visible;
            } catch (error) {
              if (!current.signal.aborted) {
                this.data.status =
                  error.code === 'denied'
                    ? 'Suggest topics permission is unavailable. Check Assistant settings.'
                    : 'The preview model request could not finish.';
                current.approved = false;
                this.data.approve = visible;
                this.data.selection = visible;
              }
            }
          }
        },
        solidAssistantReturnSuggestions() {
          if (request?.suggestions && !request.signal.aborted) {
            request.resolve(request.suggestions);
          }
        },
        async solidAssistantReadSelection() {
          const current = request;
          if (
            !current?.suggestions ||
            current.reading ||
            current.signal.aborted
          ) {
            return;
          }
          current.reading = true;
          this.data.readStatus = 'Waiting for permission in Social Bookmarks…';
          this.data.readBookmarks = [];
          try {
            await this.binding.whenIdle();
            current.signal.throwIfAborted();
            const records = await connection.call(readBookmarkSelection, null, {
              signal: current.signal
            });
            current.signal.throwIfAborted();
            this.data.readBookmarks = records;
            this.data.readStatus =
              'Selection received. The one-time grant was used.';
          } catch (error) {
            if (!current.signal.aborted) {
              this.data.readStatus =
                error.code === 'denied'
                  ? 'Social Bookmarks denied the selection read.'
                  : 'The selection could not be read.';
            }
          } finally {
            current.reading = false;
          }
        },
        solidAssistantRevoke() {
          request?.revocation.abort();
        }
      }
    }
  }
});

function handle(method, input, { signal }) {
  if (method !== suggestTopics || request) {
    throw capabilityError('Request is unavailable.', 'denied');
  }
  const bookmarks = selectionFrom(input);
  const revocation = new AbortController();
  const stop = AbortSignal.any([signal, revocation.signal]);
  view.data.bookmarks = bookmarks;
  view.data.status = 'Allow the preview model to suggest topics once.';
  view.data.selection = visible;
  view.data.approve = visible;
  view.data.revoke = visible;
  return new Promise((resolve, reject) => {
    request = { bookmarks, revocation, signal: stop, resolve, reject };
    stop.addEventListener(
      'abort',
      () =>
        reject(capabilityError('Request cancelled or revoked.', 'cancelled')),
      { once: true }
    );
  }).finally(() => {
    view.data.approve = hidden;
    view.data.revoke = hidden;
    view.data.selection = hidden;
    view.data.bookmarkCapability = hidden;
    view.data.returnSuggestions = hidden;
    view.data.bookmarks = [];
    view.data.readBookmarks = [];
  });
}

function showSettings(summary) {
  if (
    !mockModels.includes(summary?.model) ||
    typeof summary.allowed !== 'boolean'
  ) {
    throw capabilityError('Invalid settings.', 'invalid');
  }
  view.data.effectiveModel = summary.model;
  view.data.settingsStatus = summary.allowed
    ? 'Connected to Assistant settings.'
    : 'Allow Suggest topics for this app in Assistant settings.';
}

function receiveSettings(method, input) {
  if (method !== settingsState) {
    throw capabilityError('Unsupported settings message.', 'denied');
  }
  showSettings(input);
  return null;
}

window.addEventListener('message', (event) => {
  if (!connection && parent !== window) {
    connection = acceptPort(event, parent, caller, key, handle);
  }
  if (!settingsConnection && settingsSession && authority) {
    settingsConnection = acceptPort(
      event,
      authority,
      location.origin,
      key,
      receiveSettings
    );
    settingsConnection
      ?.call(settingsState, null)
      .then(showSettings)
      .catch(() => {});
  }
});
function requestPorts() {
  if (!connection && parent !== window && key) {
    parent.postMessage({ type: 'solid-assistant:ready', key }, caller);
  }
  if (
    !settingsConnection &&
    settingsSession &&
    authority &&
    !authority.closed
  ) {
    authority.postMessage(
      { type: 'solid-assistant:settings-ready', session: settingsSession, key },
      location.origin
    );
  }
}
requestPorts();
const watchSettings = setInterval(() => {
  if (settingsConnection && (settingsConnection.closed || authority.closed)) {
    settingsConnection.close();
    settingsConnection = undefined;
    view.data.effectiveModel = '';
    view.data.settingsStatus = 'Reconnect in Assistant settings.';
  }
  requestPorts();
}, 250);
window.addEventListener('pagehide', () => {
  clearInterval(watchSettings);
  settingsConnection?.close();
  connection?.close();
});
