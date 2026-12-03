import { e as readProfile, f as fields, J as applyProfileEdits, y as componentSources4, t as shell, L as scalarPredicates, G as openCollection, s as solidListDetails, w as solidDialog, v as solidToolbar } from '../../shared/ui.js';
import { w as writeDraft, r as readDraft, p as profileDefaults, b as profileComponents, a as profileView, c as profileSources } from '../../shared/profile.js';
import { l as local, J as documentUrl, c as loadDocument, ag as AppState, S as StateGraph, p as prefixes, T as strongETag, d as saveDocument, F as sameGraph, E as requireOk, Y as copyDocument, aw as termText, g as prepareDefinition, ax as profileSubject, h as httpUrl, D as createSolidMetroClient, a as apps, ad as readFragmentRoute, x as editProfileCapability, y as exposeDefinition } from '../../shared/data.js';

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <p\n  class=\"solid-app-context solid-context\"\n  data-simply-field=\"muzeSolidUiContext\"\n  data-simply-transform=\"escape_html\"\n></p>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    Profile\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

function profileCopies(owner, resource, cache = local.indexedDB) {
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

const contactLinks = new Set(['hasEmail', 'hasTelephone', 'hasAddress', 'url']
  .map(name => prefixes.vcard + name));

function fieldSource(source, webId, predicates, url) {
  const graph = new StateGraph(source, url);
  const selected = graph.quads.filter(q =>
    q.subject.termType === 'NamedNode' && q.subject.id === webId &&
    predicates.has(q.predicate.id));
  // Include the native descriptions of structured contact values. A change
  // to an email's value or type matters even if its link is still the same.
  const seen = new Set([termText({ termType: 'NamedNode', id: webId })]);
  for (const quad of selected) {
    const object = quad.object;
    if (object.termType !== 'BlankNode' &&
        !(object.termType === 'NamedNode' && contactLinks.has(quad.predicate.id))) {
      continue;
    }
    const key = termText(object);
    if (!seen.has(key)) {
      seen.add(key);
      selected.push(...graph.quads.filter(q => termText(q.subject) === key));
    }
  }
  graph.quads = selected;
  return graph.write();
}

function anonymousSource(source, url) {
  const graph = new StateGraph(source, url);
  graph.quads = graph.quads.filter(q =>
    q.subject.termType === 'BlankNode' || q.object.termType === 'BlankNode');
  return graph.write();
}

function editConflict() {
  return new Error('profile: These fields changed on the Pod. ' +
    'Your edits are still here. Review the current profile before retrying.');
}

async function editedCopy(document, webId, changes) {
  if (!sameGraph(document.source, await document.graph.write(), document.url)) {
    throw new Error('profile: This document contains RDF the editor cannot preserve.');
  }
  const draft = await copyDocument(document);
  applyProfileEdits(draft.graph.get(webId), changes);
  return draft;
}

async function savePublicProfile(client, document, webId, edits) {
  if (strongETag(document.etag)) {
    return saveDocument(client, await editedCopy(document, webId, edits));
  }
  const url = document.url;
  const before = readProfile(document.graph.get(webId));
  const changes = {};
  const predicates = new Set();
  for (const field of fields) {
    if (edits[field.name] !== undefined && edits[field.name] !== before[field.name]) {
      changes[field.name] = edits[field.name];
      for (const predicate of field.predicates) {
        predicates.add(predicate);
      }
      if (field.name === 'webId') {
        predicates.add(prefixes.vcard + 'url');
      }
    }
  }
  if (edits.addresses) {
    changes.addresses = edits.addresses;
    predicates.add(prefixes.vcard + 'hasAddress');
  }
  if (!predicates.size) {
    return;
  }
  const draft = await editedCopy(document, webId, changes);

  // Recheck just the edited fields against the author's baseline. A retry
  // after an interrupted response may already have reached the desired state.
  const editedFields = source => fieldSource(source, webId, predicates, url);
  const desired = editedFields(await draft.graph.write());
  const freshRead = () => loadDocument(client, url, { cache: 'no-store' });
  const remote = await freshRead();
  const current = editedFields(remote.source);
  if (sameGraph(desired, current, url)) {
    return;
  }
  if (!sameGraph(editedFields(document.source), current, url) ||
      !remote.graph.get(webId)) {
    throw editConflict();
  }
  const rebased = await editedCopy(remote, webId, changes);
  if (strongETag(remote.etag)) {
    return saveDocument(client, rebased);
  }
  const formats = (remote.acceptPatch || '').toLowerCase().split(',');
  if (!formats.some(format => format.split(';')[0].trim() === 'text/n3')) {
    throw new Error('Profile not saved. Your Pod provides neither a strong ' +
      'ETag nor Solid N3 Patch for this document. Your edits are still here.');
  }
  const updated = await rebased.graph.write();
  // The installed OLDM writer replaces changed anonymous values by inserting
  // blank nodes. Solid 0.11 does not allow blank nodes in insert formulae.
  if (!sameGraph(anonymousSource(remote.source, url), anonymousSource(updated, url), url)) {
    throw new Error('profile: This structured edit needs a strong ETag. ' +
      'Your Pod cannot safely save it with this patch writer.');
  }
  const body = await rebased.graph.patch();
  const response = await client.patch(url, {
    body,
    headers: { 'Content-Type': 'text/n3', 'If-Match': '*' }
  });
  if ([409, 412].includes(response.status)) {
    throw editConflict();
  }
  requireOk(response);
  // A patch preserves concurrent additions. Check for competing values,
  // especially on fields that had no old value to guard with a deletion.
  const saved = await freshRead();
  if (!sameGraph(desired, editedFields(saved.source), url)) {
    throw editConflict();
  }
}

var styles = "@layer page {\n  .swb-profile .swb-suite-main {\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n    padding: 0;\n  }\n  .swb-profile-layout {\n    flex: 1;\n    min-height: 0;\n    display: flex;\n    flex-direction: column;\n    overflow: hidden;\n  }\n  .swb-profile:has(.muze-solid-ui-embedded:not([hidden])) {\n    --swb-profile-controls-display: none;\n  }\n  .swb-profile-controls {\n    flex: none;\n    display: var(--swb-profile-controls-display, flex);\n    padding: 0.75rem var(--solid-inset, 1.5rem) 0.5rem;\n    margin: 0;\n    border-block-end: 1px solid var(--solid-divider);\n  }\n  .swb-profile-toolbar {\n    inline-size: 100%;\n    max-inline-size: 44rem;\n    align-items: end;\n  }\n  .swb-profile-shell:not(.solid-app),\n  .swb-profile-shell:not(.solid-app) > .swb-profile-scroll {\n    display: contents;\n  }\n  .swb-profile-shell.solid-app {\n    --solid-title-size: clamp(2rem, 6vw, 2.75rem);\n    flex: 1;\n    min-block-size: 0;\n    block-size: auto;\n  }\n  .swb-profile-shell.solid-app > .swb-profile-scroll {\n    display: flex;\n    flex-direction: column;\n  }\n  .swb-profile-task-header {\n    flex: none;\n  }\n  .swb-profile-shell.solid-app .swb-profile-content {\n    overflow: visible;\n  }\n  .swb-profile-shell.solid-app\n    .swb-profile-content:not(:has(.swb-profile-form:not([hidden]))) {\n    flex: none;\n  }\n  .swb-profile-content {\n    flex: 1;\n    min-height: 0;\n    overflow: auto;\n    padding: 1rem var(--solid-inset, 1.5rem) 0.5rem;\n    max-inline-size: none;\n  }\n  .swb-profile-content > .swb-profile-card {\n    max-inline-size: 44rem;\n    height: 100%;\n    min-height: 0;\n  }\n  .swb-profile:has(.muze-solid-ui-embedded:not([hidden])) .swb-profile-content {\n    padding: 0.75rem var(--solid-inset, 1rem) 0;\n  }\n  .swb-profile .muze-solid-profile-edit,\n  .swb-profile .solid-people-affiliations,\n  .swb-profile .muze-solid-profile-source:not([open]) {\n    display: none;\n  }\n  .swb-profile:has(.muze-solid-ui-embedded:not([hidden])) .swb-profile-own-command,\n  .swb-profile .muze-solid-ui-embedded:not([hidden]) ~ .swb-account {\n    display: none;\n  }\n  /* Show solid-design record head, action rows and headings in Profile. */\n  .swb-profile .solid-people-card-head {\n    display: grid;\n  }\n  .swb-profile .solid-people-card-picture {\n    position: relative;\n    overflow: hidden;\n  }\n  .swb-profile .solid-people-card-picture > img {\n    position: absolute;\n    inset: 0;\n    inline-size: 100%;\n    block-size: 100%;\n    object-fit: cover;\n  }\n  .swb-profile .solid-people-card-actions:has(li) {\n    display: block;\n    margin-block-end: 1rem;\n  }\n  .swb-profile .solid-people-property-section:has(.swb-profile-field)\n    > .solid-record-heading {\n    display: block;\n  }\n  .swb-profile .swb-profile-fields {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr);\n    gap: 0.875rem;\n    overflow: visible;\n  }\n  .swb-profile .swb-profile-field {\n    display: block;\n  }\n  .swb-profile .swb-profile-label {\n    font-weight: 400;\n    color: var(--solid-muted);\n    font-size: 0.9375rem;\n    text-transform: lowercase;\n  }\n  .swb-profile .swb-profile-value {\n    font-size: 1.0625rem;\n  }\n  .swb-profile .swb-profile-group {\n    border: 0;\n    padding: 0;\n    margin: 0 0 1.5rem;\n  }\n  .swb-profile .swb-profile-group > legend {\n    padding: 0;\n    margin-block-end: 0.5rem;\n    font-weight: 400;\n    color: var(--solid-muted);\n    text-transform: lowercase;\n  }\n  .swb-profile .swb-profile-form {\n    max-inline-size: 44rem;\n    height: 100%;\n    min-height: 0;\n  }\n  .swb-profile .swb-profile-details {\n    height: auto;\n    padding-block-end: 1.5rem;\n  }\n  .swb-profile .solid-people-editor-head {\n    display: block;\n  }\n  .swb-profile .swb-profile-form-title {\n    display: none;\n  }\n  .swb-profile .swb-profile-bar {\n    flex: none;\n\n  }\n  .swb-profile .swb-suite-header:not(\n    [data-muze-solid-ui-content-view],\n    :has(> .muze-solid-ui-embedded:not([hidden]))\n  ) {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr) auto;\n    background: var(--swb-header-background, var(--solid-surface));\n    padding: 3.5rem var(--solid-inset)\n      calc(var(--solid-title-size) * 0.11 + 2px);\n  }\n  .swb-profile .swb-suite-header:not(\n    [data-muze-solid-ui-content-view],\n    :has(> .muze-solid-ui-embedded:not([hidden]))\n  ):has(.solid-app-context:not(:empty)) {\n    padding-block-start: 1.25rem;\n  }\n  .swb-profile .solid-app-context {\n    grid-column: 1;\n    padding-inline-end: min(35vw, 12rem);\n  }\n  .swb-profile .swb-header-title {\n    grid-column: 1 / -1;\n    padding: 0;\n    text-transform: lowercase;\n  }\n  .swb-profile .swb-suite-status {\n    grid-column: 1 / -1;\n  }\n  .swb-profile .swb-account-button {\n    block-size: 100%;\n    min-block-size: 100%;\n  }\n  .swb-profile .swb-account-button::before {\n    content: none;\n  }\n  .swb-profile .swb-account-link {\n    justify-content: start;\n  }\n  .swb-profile .solid-toast {\n    transform: none;\n  }\n  @media (max-width: 40rem) {\n    .swb-profile\n      .swb-suite-header:has(.swb-account-name span:not(:empty))\n      .solid-app-context {\n      padding-inline-end: min(58vw, 18rem);\n    }\n    .swb-profile\n      .swb-suite-header:has(.swb-account-name span:not(:empty))\n      .swb-header-title {\n      margin-block-start: 1rem;\n    }\n  }\n  @media (max-width: 720px) {\n    .swb-profile-controls {\n      padding: 0.5rem 1rem;\n    }\n    .swb-profile-content {\n      padding: 0.75rem 1rem 1.5rem;\n    }\n  }\n  @media (max-height: 420px) {\n    .swb-profile .swb-suite-main {\n      overflow: auto;\n    }\n    .swb-profile-layout:not(:has(.swb-profile-shell.solid-app)),\n    .swb-profile-shell:not(.solid-app) .swb-profile-content {\n      overflow: visible;\n      flex: none;\n    }\n  }\n}\n";

var sourceProfileResource = "<div style=\"display: contents\">\n  <section\n    class=\"swb-profile-controls swb-app-toolbar\"\n    aria-label=\"Profile actions\"\n  >\n    <form class=\"swb-toolbar swb-profile-toolbar\" data-simply-command=\"load\">\n      <label class=\"solid-label swb-toolbar-label\"\n        >Profile URL<input\n          class=\"solid-control swb-control swb-labeled-control\"\n          name=\"url\"\n          type=\"url\"\n          required\n          data-simply-field=\"url\"\n          placeholder=\"https://example.org/profile/card#me\" /></label\n      ><button\n        class=\"solid-button ds-button ds-button-primary solid-button-primary swb-toolbar-button\"\n      >\n        View profile\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button swb-toolbar-button\"\n        data-simply-command=\"mine\"\n      >\n        My Solid profile\n      </button>\n    </form>\n  </section>\n</div>\n";

const profileResource = {
  styles: { 'swb-profile-resource': styles },
  templates: { 'profile-resource': sourceProfileResource },
  events: {
    swbProfileFrameResize: {
      target() {
        return window.frameElement?.ownerDocument.defaultView || window;
      },
      type: 'resize', action: 'swb_syncProfileTitleSize'
    }
  },
  commands: {
    load(form) {
      const url = form.elements.url.value;
      return this.runtime.host.run(() => this.actions.viewResource(url), {
        network: false
      });
    },
    mine() {
      return this.runtime.host.run(
        () =>
          this.actions.viewResource(
            this.runtime.host.selectedWebId ||
              this.runtime.host.requireSession().webId
          ),
        { network: false }
      );
    },
    swb_toggleProfileEdit() {
      if (this.data.profile.formVisibility?.hidden === null) {
        this.actions.profileCancelEdit();
      }
      else {
        this.commands.call('editProfile');
      }
      this.actions.swb_updateProfileBar();
    },
    swb_openProfileShare() {
      const dialog = this.container.querySelector('.swb-profile-share-dialog');
      if (dialog && this.data.profile.id) {
        this.actions.solidOpenDialog(dialog);
      }
    },
    swb_showProfileSource() {
      this.container.querySelector('#swb-profile-more')?.hidePopover();
      const source = this.container.querySelector('.muze-solid-profile-source');
      if (source) {
        source.open = true;
        source.querySelector('summary').focus();
      }
    },
    async swb_copyProfileWebId() {
      const id = this.data.profile.id;
      if (!id) {
        return;
      }
      try {
        await navigator.clipboard.writeText(id);
        this.runtime.host.notify('WebID copied to clipboard.');
      }
      catch {
        this.runtime.host.notify(id);
      }
    }
  },
  actions: {
    swb_syncProfileTitleSize() {
      const frame = window.frameElement;
      if (this.runtime.host.embedded && frame?.matches('.muze-solid-ui-capability-frame')) {
        const { fontSize } = frame.ownerDocument.defaultView.getComputedStyle(frame);
        this.data.swb_profileShell.style = '--solid-title-size: ' + fontSize;
      }
    },
    swb_updateProfileBar() {
      const hasProfile = Boolean(this.runtime.profile?.subject);
      const editable = Boolean(this.runtime.profile?.options?.editable);
      const editing = this.data.profile.formVisibility?.hidden === null;
      this.data.profileBarEdit = {
        disabled: hasProfile && editable ? null : '',
        'aria-pressed': String(editing)
      };
      this.data.profileBarShare = {
        disabled: hasProfile && this.data.profile.id ? null : ''
      };
    },
    showRemote: async function (url, { cache } = {}) {
      url = this.api.httpUrl(url);
      this.data.url = url;
      const client =
        this.runtime.host.session?.client ||
        this.api.createSolidMetroClient(url, { oidc: false, oldm: false });
      const owner = this.runtime.host.selectedWebId;
      // Opening the owner's document or WebID must reopen the same draft.
      const copyKey = owner?.split('#')[0] === url ? owner : url;
      const copies = this.api.profileCopies(owner, copyKey);
      const attempt = (this.runtime.openProfileAttempt || 0) + 1;
      this.runtime.openProfileAttempt = attempt;
      await this.runtime.profileDraftWrite;
      const { document, draft, offline } = await copies.open(
        client,
        !this.runtime.host.task,
        { cache }
      );
      if (
        this.runtime.openProfileAttempt !== attempt ||
        owner !== this.runtime.host.selectedWebId
      ) {
        return;
      }
      const node = this.api.profileSubject(document, url);
      if (!node) {
        throw new Error(
          'profile: That subject is not present in the profile document.'
        );
      }

      this.runtime.publicProfileCopies = copies;
      const webId = node.id;
      this.data.url = webId;
      if (!this.runtime.host.task && webId === owner) {
        localStorage.setItem('solid-profile.last-own-profile', webId);
      }
      const isOwn = webId === owner;
      const syncState = offline
        ? {
            kind: 'offline',
            icon: 'cloud-off',
            text: draft ? 'offline · waiting to sync' : 'offline · saved copy',
            discardable: Boolean(draft && isOwn)
          }
        : draft && isOwn
          ? {
              kind: 'pending',
              icon: 'upload-cloud',
              text: 'draft kept on this device',
              discardable: true
            }
          : {
              kind: 'synced',
              icon: 'check',
              text: 'saved to your pod',
              discardable: false
            };
      const bareUrl = webId.replace(/^https?:\/\//, '');
      this.runtime.widget.show(node, {
        editable: Boolean(
          isOwn && (offline || webId === this.runtime.host.session?.webId)
        ),
        kind: isOwn ? 'your public profile' : 'public profile',
        publicNotice:
          'Public: anyone with your WebID can read this, at ' + bareUrl + '.',
        syncState,
        onDiscard: async () => {
          this.actions.profileCancelEdit();
          if (this.runtime.publicProfileCopies) {
            await this.runtime.publicProfileCopies.remember(null);
          }
          this.data.profile.discardVisibility = { hidden: '' };
          this.data.profile.syncAttributes = {
            class: 'solid-sync solid-sync-synced'
          };
          this.data.profile.syncIcon = {
            href: '../assets/feather-icons.svg#check'
          };
          this.data.profile.syncText = 'saved to your pod';
          this.actions.swb_updateProfileBar();
          this.runtime.host.notify('Draft changes discarded.');
        },
        sourceLabel:
          (offline
            ? 'Device copy of public profile · '
            : 'Public profile document · ') + document.url,
        onSave: async (edits) => {
          const host = this.runtime.host;
          const session = host.session;
          if (!session || !navigator.onLine) {
            throw new Error(
              'profile: Your draft is saved on this device. Connect as the profile owner to publish it.'
            );
          }
          if (webId !== session.webId) {
            throw new Error(
              'profile: Reconnect the profile owner before saving.'
            );
          }
          await session.perform(() =>
            this.api.savePublicProfile(client, document, webId, edits)
          );
          host.view.actions.muzeSolidUiProfileSaved(webId);
          await this.runtime.profileDraftWrite;
          if (!host.task) {
            await copies.remember(null);
          }
          if (host.session !== session) {
            return;
          }
          const saved = await this.actions.showRemote(webId, { cache: 'reload' });
          host.view.actions.muzeSolidUiRefreshAccountProfile(session, saved);
          host.notify('Profile saved to Solid.');
          await this.actions.muzeSolidProfileComplete(webId);
        }
      });
      if (draft && webId === owner) {
        this.runtime.widget.restoreDraft(draft);
      }
      this.actions.swb_updateProfileBar();
      if (url === owner && webId !== owner) {
        this.runtime.host.message('To edit this profile, connect with ' + webId);
      }
      globalThis.document.title =
        (this.data.profile.title || 'Profile') +
        (this.data.profile.title ? ' · Profile' : '');
      this.runtime.host.managed
        ?.publish()
        .catch((error) => this.runtime.host.message(error));
      return offline ? null : node;
    },
    openLaunch: async function () {
      if (!this.runtime.launchPending || this.runtime.host.launchError) {
        return;
      }
      this.runtime.launchAttempted = true;
      this.data.url = this.runtime.host.launch.resource;
      if (
        this.runtime.host.launch.webId &&
        this.runtime.host.session?.webId !== this.runtime.host.launch.webId
      ) {
        throw new Error(
          'profile: Open account to connect as the WebID in this link.'
        );
      }
      await this.actions.showRemote(this.runtime.host.launch.resource);
      this.runtime.launchPending = false;
    },
    viewResource(url) {
      this.runtime.launchPending = false;
      return this.actions.showRemote(url);
    },
    showLocalContact() {
      this.runtime.publicProfileCopies = null;
      const node = this.runtime.store.collection.get(this.runtime.contactId);
      if (!node) {
        throw new Error(
          'profile: Contact not found on this device. Open People and synchronize your address book.'
        );
      }
      this.runtime.widget.show(node, {
        editable: true,
        kind: 'address book contact',
        publicNotice: 'Private contact in your address book.',
        syncState: {
          kind: 'local',
          icon: 'hard-drive',
          text: 'saved on this device',
          discardable: false
        },
        sourceLabel: 'Your private address book',
        onSave: (...args) => this.actions.saveLocalContact(...args)
      });
      this.actions.swb_updateProfileBar();
      document.title =
        (this.data.profile.title || 'Profile') +
        (this.data.profile.title ? ' · Profile' : '');
    },
    async saveLocalContact(edits) {
      const node = this.runtime.store.collection.get(this.runtime.contactId);
      this.api.applyProfileEdits(node, edits);
      await this.runtime.store.collection.save(node);
      this.actions.showLocalContact();
      this.runtime.host.notify('Contact profile saved on this device.');
    }
  }
};

const lifecycle = {
  actions: {
    async initialize() {
      if (this.runtime.host.embedded) {
        this.eventBindings.start();
        this.actions.swb_syncProfileTitleSize();
      }
      this.runtime.container = this.runtime.host.main.querySelector(
        '.swb-profile-content'
      );
      this.runtime.widget = this.api.profileView(this.runtime.container, {
        app: this,
        linkTarget: this.runtime.host.embedded ? '_top' : null,
        emptyText: 'Enter a profile URL or connect to view your own profile.',
        onChange: () => {
          const copies = this.runtime.publicProfileCopies;
          if (
            copies &&
            !this.runtime.host.task &&
            !this.runtime.profile.saving
          ) {
            const draft = this.runtime.widget.draft();
            if (draft) {
              this.data.profile.syncVisibility = { hidden: null };
              this.data.profile.syncAttributes = {
                class:
                  'solid-sync solid-sync-' +
                  (navigator.onLine ? 'pending' : 'offline')
              };
              this.data.profile.syncIcon = {
                href:
                  '../assets/feather-icons.svg#' +
                  (navigator.onLine ? 'upload-cloud' : 'cloud-off')
              };
              this.data.profile.syncText = navigator.onLine
                ? 'draft kept on this device'
                : 'offline · waiting to sync';
              this.data.profile.discardVisibility = { hidden: null };
            }
            this.actions.swb_updateProfileBar?.();
            this.runtime.profileDraftWrite = Promise.resolve(
              this.runtime.profileDraftWrite
            )
              .then(() => copies.remember(draft))
              .catch((error) => this.runtime.host.message(error));
          }
          return this.runtime.host.managed
            ?.publish()
            .catch((error) => this.runtime.host.message(error));
        }
      });
      this.runtime.launchPending =
        Boolean(this.runtime.host.launch.resource) && !this.runtime.host.task;
      this.runtime.launchAttempted = false;
      const contactRoute = this.api.readFragmentRoute(location.href, [
        'contact'
      ]);
      if (contactRoute.migrated && contactRoute.url !== location.href) {
        history.replaceState(history.state, '', contactRoute.url);
      }
      this.runtime.contactId = contactRoute.values.contact || null;
      if (this.runtime.contactId && this.runtime.launchPending) {
        this.runtime.launchPending = false;
        this.runtime.host.message(
          'profile: This link mixes a local contact with a Pod resource.'
        );
      }
      else if (this.runtime.contactId && !this.runtime.host.launchError) {
        await this.runtime.host.ready;
        await this.runtime.host.run(async () => {
          const owner = this.runtime.host.selectedWebId || 'anonymous';
          const resource = this.runtime.host.session
            ? this.runtime.host.resource('contacts')
            : 'contacts';
          this.runtime.store = await this.api.openCollection('contacts', {
            scalarPredicates: this.api.scalarPredicates,
            localKey: owner + ':' + resource
          });
          this.actions.showLocalContact();
        });
      }
      this.runtime.host.onContext = async () => {
        if (!this.runtime.contactId && this.runtime.publicProfileCopies) {
          this.runtime.publicProfileCopies = null;
          this.runtime.openProfileAttempt++;
          this.runtime.widget.show(null);
        }
        if (this.runtime.contactId) {
          const owner = this.runtime.host.selectedWebId || 'anonymous';
          this.runtime.store = await this.api.openCollection('contacts', {
            scalarPredicates: this.api.scalarPredicates,
            localKey: owner + ':' + this.runtime.host.resource('contacts')
          });
          this.actions.showLocalContact();
        }
      };
      this.runtime.host.onConnect = async () => {
        await this.actions.openLaunch();
        await this.actions.muzeSolidProfileOpen();
      };
      await this.runtime.host.ready;
      if (!this.runtime.launchAttempted) {
        await this.runtime.host.run(this.actions.openLaunch, { network: true });
      }
      const owner = this.runtime.host.selectedWebId;
      if (
        owner &&
        !this.runtime.launchAttempted &&
        !this.runtime.contactId &&
        !this.runtime.host.task &&
        localStorage.getItem('solid-profile.last-own-profile') === owner
      ) {
        await this.runtime.host.run(() => this.actions.showRemote(owner));
      }
      this.runtime.appState = new this.api.AppState();
      this.runtime.host.manage({
        capabilities: [this.api.editProfileCapability],
        waitForPresentation: true,
        onRequest: (...args) => this.actions.muzeSolidProfileReceive(...args),
        onCancel: (...args) => this.actions.muzeSolidProfileCancel(...args),
        canClose: (...args) => this.actions.muzeSolidProfileCanClose(...args),
        getState: (...args) => this.actions.captureState(...args),
        restoreState: (...args) => this.actions.restoreState(...args)
      });
    },
    cleanup() {
      this.runtime.widget.destroy();
    },
    captureState() {
      this.runtime.appState.set(this.api.apps + 'resourceInput', this.data.url);
      let resource;
      try {
        resource = this.api.httpUrl(this.data.url);
      }
      catch {}
      this.runtime.appState.set(this.api.apps + 'resource', resource, 'iri');
      this.runtime.appState.set(
        this.api.apps + 'contact',
        this.runtime.contactId,
        'iri'
      );
      this.api.writeDraft(this.runtime.appState, this.runtime.widget.draft());
      return this.runtime.appState.snapshot();
    },
    async restoreState(state) {
      this.runtime.appState.restore(state);
      const url = this.runtime.appState.read(this.api.apps + 'resourceInput');
      if (url && !this.runtime.contactId) {
        this.runtime.launchPending = false;
        await this.actions.showRemote(url);
      }
      this.runtime.widget.restoreDraft(
        this.api.readDraft(this.runtime.appState)
      );
    }
  }
};

const muzeSolidProfileCapability = {
  actions: {
    async muzeSolidProfileReceive(event) {
      if (this.runtime.muzeSolidProfileRequest) {
        return this.runtime.host.managed.respond(event.id, {
          error: {
            code: 'busy',
            message: 'Profile is handling another request.'
          }
        });
      }
      const subject = event.input?.['@id'];
      if (
        event.capability !== this.api.editProfileCapability ||
        typeof subject !== 'string' ||
        Object.keys(event.input).some((name) => name !== '@id')
      ) {
        return this.runtime.host.managed.respond(event.id, {
          error: { code: 'invalid', message: 'Unsupported profile request.' }
        });
      }
      this.runtime.muzeSolidProfileRequest = event;
      await this.actions.muzeSolidProfileOpen();
    },
    async muzeSolidProfileOpen() {
      const request = this.runtime.muzeSolidProfileRequest;
      if (!request) {
        return;
      }
      const session = this.runtime.host.session;
      if (!session) {
        this.runtime.host.message('Connect to Solid to edit your profile.');
      }
      else if (request.input['@id'] !== session.webId) {
        await this.runtime.host.managed.respond(request.id, {
          error: {
            code: 'denied',
            message: 'Connect as the requested profile owner.'
          }
        });
        this.runtime.muzeSolidProfileRequest = null;
        return;
      }
      else {
        await this.runtime.host.run(
          () => this.actions.showRemote(session.webId),
          { network: true }
        );
      }
      await this.binding.whenIdle();
      this.runtime.host.managed.presentationReady({
        ownHeader: this.runtime.host.embedded
      });
    },
    async muzeSolidProfileComplete(url) {
      const request = this.runtime.muzeSolidProfileRequest;
      if (!request) {
        return;
      }
      await this.runtime.host.managed.respond(request.id, {
        result: { '@id': url }
      });
      this.runtime.muzeSolidProfileRequest = null;
    },
    muzeSolidProfileCancel(event) {
      if (this.runtime.muzeSolidProfileRequest?.id === event.id) {
        this.runtime.muzeSolidProfileRequest = null;
      }
    },
    muzeSolidProfileCanClose() {
      if (this.runtime.profile.saving) {
        return { allowed: false, saving: true };
      }
      return { allowed: !this.runtime.widget.draft(), saving: false };
    }
  }
};

var componentSources0 = { "profileResource": { url: new URL('../../authoring/profile-resource-profileResource.entries-BOkw17vr.js', import.meta.url).href } };

var componentSources1 = { "lifecycle": { url: new URL('../../authoring/lifecycle-lifecycle.entries-kbc4_UY4.js', import.meta.url).href } };

var componentSources2 = { "muzeSolidProfileCapability": { url: new URL('../../authoring/profile-capability-muzeSolidProfileCapability.entries-D_XNbVOI.js', import.meta.url).href } };

var sources = { "profileResource": componentSources0["profileResource"], "lifecycle": componentSources1["lifecycle"], "muzeSolidProfileCapability": componentSources2["muzeSolidProfileCapability"], "solidDialog": componentSources4["solidDialog"], "solidDropdown": componentSources4["solidDropdown"], "solidListDetails": componentSources4["solidListDetails"], "solidToolbar": componentSources4["solidToolbar"] };

const host = shell({
  acceptLaunch: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main,
  components: {
    solidToolbar,
    solidDialog,
    solidListDetails,
    ...profileComponents,
    profileResource,
    lifecycle,
    muzeSolidProfileCapability
  },
  data: {
    profile: profileDefaults(),
    url: '',
    swb_profileShell: {
      class: host.embedded ? 'solid-app swb-profile-shell' : 'swb-profile-shell'
    },
    swb_profileTaskHeader: { hidden: host.embedded ? null : '' },
    profileBarEdit: { disabled: '', 'aria-pressed': 'false' },
    profileBarShare: { disabled: '' }
  },
  api: {
    editProfileCapability,
    readFragmentRoute,
    writeDraft,
    readDraft,
    AppState,
    apps,
    shell,
    openCollection,
    createSolidMetroClient,
    httpUrl,
    profileCopies,
    profileSubject,
    savePublicProfile,
    profileView,
    scalarPredicates,
    applyProfileEdits
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, { ...profileSources, ...sources });
simply.installEvents(ui);
host.inspectApp = ui;
// The account corner asks this: showing your own profile, its name opens
// Account rather than a second copy of the same profile.
host.showsOwnProfile = () =>
  Boolean(host.selectedWebId) &&
  ui.runtime.profile?.subject?.id === host.selectedWebId;
await ui.actions.initialize();
ui.definition.instances = {
  account: host.view
};
window.solidProfile = { host, ui };
globalThis.muzeSolidProfileApp = ui;
//# sourceMappingURL=index.js.map
