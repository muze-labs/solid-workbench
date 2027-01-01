import { p as pictureColorStyle, d as defaultProfileActions, a as profileInitials, c as colourTiles, n as normalizeHex, f as fields, o as otherSavedNames, b as profileLabel, r as readAddresses, e as readProfile, g as addressFields } from './ui.js';
import { h as httpUrl, E as createSolidMetroClient, F as requireOk, j as prepareDefinition, z as exposeDefinition, $ as selectionUrl, a0 as selectRecipientCapability, a1 as browseCapability, f as launchUrl, n as named, a2 as stateRoot, a as apps, a3 as rdfError, a4 as stateScope } from './data.js';

const PHOTO_MEDIA_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif'
]);

const ALLOWED_IMAGE_TYPES = new Set(PHOTO_MEDIA_TYPES);

async function loadPhotoUrl(value, onPhoto, session = null) {
  const url = httpUrl(value);
  const headers = { Accept: 'image/*' };
  const read = async (client) => requireOk(await client.get(url, { headers }));
  let response;
  if (session?.client && !session.disconnected) {
    try {
      response = await (session.perform
        ? session.perform(() => read(session.client))
        : read(session.client));
    }
    catch (error) {
      // Fall back to an anonymous read for public third-party hosts that
      // reject authenticated requests.
      try {
        response = await read(
          createSolidMetroClient(url, { oidc: false, oldm: false })
        );
      }
      catch {
        throw error;
      }
    }
  }
  else {
    response = await read(
      createSolidMetroClient(url, { oidc: false, oldm: false })
    );
  }
  const blob = await response.blob();
  const mediaType = (blob.type || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mediaType)) {
    throw new Error(
      'solid-profile: Choose a PNG, JPEG, GIF, WebP or AVIF photo.'
    );
  }
  onPhoto?.(blob);
  return URL.createObjectURL(blob);
}

var styles$1 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .swb-profile-card {\n    --swb-profile-details-space-small: var(--ds-space-d2);\n    --swb-profile-details-space: var(--ds-space);\n    --swb-profile-details-space-tiny: var(--ds-space-d4);\n  }\n}\n\n@layer component {\n  .solid-people-card-head {\n    display: contents;\n  }\n  .swb-profile-fields:not(:has(.swb-profile-field)),\n  .solid-people-card-actions,\n  .solid-people-card-picture:empty {\n    display: none;\n  }\n  .swb-profile-card {\n    padding: 0;\n    height: 100%;\n    min-height: 0;\n  }\n  .swb-profile-photos {\n    display: flex;\n    flex-wrap: wrap;\n    overflow: auto;\n    max-block-size: 10rem;\n    gap: 0.5rem;\n  }\n  .swb-profile-photos img {\n    max-inline-size: 100%;\n    block-size: 6rem;\n    object-fit: contain;\n  }\n  .swb-profile-title {\n    margin-block-start: 0;\n    overflow-wrap: anywhere;\n  }\n  .swb-profile-fields {\n    display: grid;\n    grid-template-columns: minmax(6rem, max-content) minmax(0, 1fr);\n    gap: var(--swb-profile-details-space-small, 0.5rem)\n      var(--swb-profile-details-space, 1rem);\n\n    flex: 1;\n    min-height: 0;\n    overflow: auto;\n    align-content: start;\n  }\n  .swb-profile-field {\n    display: contents;\n  }\n  .swb-profile-label {\n    font-weight: 700;\n  }\n  .swb-profile-value {\n    margin: 0;\n    overflow-wrap: anywhere;\n    white-space: pre-wrap;\n  }\n  @media (max-width: 720px) {\n    .swb-profile-fields {\n      grid-template-columns: minmax(0, 1fr);\n      gap: var(--swb-profile-details-space-tiny, 0.25rem);\n    }\n    .swb-profile-value {\n      margin-bottom: var(--swb-profile-details-space-small, 0.5rem);\n    }\n  }\n  .swb-profile-details {\n    display: flex;\n    flex-direction: column;\n    height: 100%;\n    min-height: 0;\n  }\n\n  .muze-solid-profile-edit {\n    align-self: start;\n  }\n  .muze-solid-profile-source {\n    margin-block: var(--swb-profile-details-space-small, 0.5rem);\n  }\n\n  .swb-resource-url {\n    overflow-wrap: anywhere;\n    font-size: 0.75em;\n  }\n}\n\n@layer component {\n  .solid-people-editor-head,\n  .contact-names > p:empty { display: none; }\n}\n\n@layer component {\n  .solid-people-property-section > .contact-heading { display: none; }\n}\n\n@layer component {\n  .solid-people-affiliations:empty { display: none; }\n}\n";

var editorTemplate = "<div style=\"display:contents\"><div style=\"display: contents\">\n  <p\n    class=\"swb-empty solid-empty-text\"\n    data-simply-field=\"profile.empty\"\n    data-simply-transform=\"escape_html\"\n  >\n    No profile selected.\n  </p>\n  <article\n    class=\"swb-profile-card contact-card\"\n    hidden\n    data-simply-field=\"profile.visibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <section\n  class=\"swb-profile-details\"\n  data-simply-field=\"profile.detailsVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <div class=\"solid-people-card-head contact-head solid-record-head\">\n    <span\n    class=\"solid-people-card-picture contact-picture solid-record-picture\"\n    aria-hidden=\"true\"\n    data-simply-field=\"profile.pictureAttributes\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"class style\"\n  >\n    <span\n      data-simply-field=\"profile.initials\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n    <img\n      alt=\"\"\n      hidden\n      data-simply-field=\"profile.portrait\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"src hidden\"\n    />\n  </span>\n\n  <div class=\"contact-names solid-record-titles\">\n    <p\n      class=\"solid-context\"\n      data-simply-field=\"profile.contactKind\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <h2\n      class=\"swb-profile-title solid-section-title\"\n      data-simply-field=\"profile.title\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <p\n      class=\"contact-role solid-record-subtitle\"\n      data-simply-field=\"profile.contactByline\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <ul\n      class=\"solid-people-affiliations\"\n      data-simply-list=\"solidPeopleOrganizations\"\n    >\n      <template\n        ><li>\n          <a\n            class=\"swb-contact-select\"\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-person-id\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n    <p\n      class=\"contact-pronouns solid-record-aside\"\n      data-simply-field=\"profile.pronouns\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"solid-record-aside profile-sync\"\n      hidden\n      data-simply-field=\"profile.syncVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span\n        class=\"solid-sync solid-sync-synced\"\n        role=\"status\"\n        data-simply-field=\"profile.syncAttributes\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"class\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-sync-icon\"\n          aria-hidden=\"true\"\n        >\n          <use\n            data-simply-field=\"profile.syncIcon\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href\"\n          ></use>\n        </svg>\n        <span\n          class=\"solid-sync-text\"\n          data-simply-field=\"profile.syncText\"\n          data-simply-transform=\"escape_html\"\n        ></span>\n      </span>\n      <button\n        type=\"button\"\n        class=\"solid-button solid-button-quiet profile-discard\"\n        hidden\n        data-simply-command=\"swb_discardProfileDraft\"\n        data-simply-field=\"profile.discardVisibility\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        discard changes\n      </button>\n    </p>\n  </div>\n</div>\n\n  <p\n    class=\"profile-public\"\n    hidden\n    data-simply-field=\"profile.publicVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#globe\"></use>\n    </svg>\n    <span\n      data-simply-field=\"profile.publicNotice\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n  </p>\n  <ul\n    class=\"solid-people-card-actions contact-actions solid-action-rows solid-list\"\n    data-simply-list=\"profile.contactActions\"\n  >\n    <template\n      ><li>\n        <a\n          class=\"solid-row\"\n          data-simply-field=\"link\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href target\"\n          ><span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span\n          ><small\n            class=\"solid-row-note\"\n            data-simply-field=\"value\"\n            data-simply-transform=\"escape_html\"\n          ></small\n          ><small\n            class=\"solid-row-note\"\n            data-simply-field=\"source\"\n            data-simply-transform=\"escape_html\"\n          ></small\n        ></a></li\n    ></template>\n  </ul>\n  <button\n    type=\"button\"\n    class=\"solid-tool solid-button\"\n    data-simply-command=\"swb_viewPhotos\"\n    data-simply-field=\"profile.photoAction\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n    hidden\n  >\n    View profile photos\n  </button>\n  <div class=\"swb-profile-photos\" data-simply-list=\"profile.photoViews\">\n    <template\n      ><img\n        data-simply-field=\"image\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"src alt\"\n        alt=\"\"\n    /></template>\n  </div>\n  <p\n    role=\"status\"\n    data-simply-field=\"profile.photoStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <section class=\"contact-section solid-record-group solid-people-property-section\">\n    <h3 class=\"contact-heading solid-record-heading\">about</h3>\n    <dl\n      class=\"swb-profile-fields solid-properties\"\n      data-simply-list=\"profile.details\"\n    >\n      <template\n        ><div class=\"swb-profile-field solid-property\">\n          <dt\n            class=\"swb-profile-label\"\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></dt>\n          <dd\n            class=\"swb-profile-value\"\n            data-simply-field=\"value\"\n            data-simply-transform=\"escape_html\"\n          ></dd></div\n      ></template>\n    </dl>\n  </section>\n  <section class=\"contact-section solid-record-group solid-people-property-section\">\n    <h3 class=\"contact-heading solid-record-heading\">more</h3>\n    <dl\n      class=\"swb-profile-fields solid-properties\"\n      data-simply-list=\"solidPeoplePropertyDetails\"\n    >\n      <template\n        ><div class=\"swb-profile-field solid-property\">\n          <dt\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></dt>\n          <dd\n            class=\"swb-profile-value\"\n            data-simply-field=\"value\"\n            data-simply-transform=\"escape_html\"\n          ></dd></div\n      ></template>\n    </dl>\n  </section>\n  <p\n    class=\"swb-empty solid-empty-text\"\n    data-simply-field=\"profile.noDetails\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <details class=\"muze-solid-profile-source\">\n    <summary>Profile source</summary>\n    <p\n      class=\"swb-resource-url\"\n      data-simply-field=\"profile.id\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"swb-muted\"\n      data-simply-field=\"profile.sourceLabel\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n  </details>\n  <button\n    class=\"solid-tool solid-button muze-solid-profile-edit\"\n    data-simply-command=\"editProfile\"\n    hidden\n    data-simply-field=\"profile.editVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#edit\"></use>\n    </svg>\n    Edit profile\n  </button>\n</section>\n\n    <form\n      class=\"swb-profile-form contact-edit\"\n      hidden\n      data-simply-field=\"profile.formVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      data-simply-command=\"saveProfile\"\n    >\n      <div class=\"solid-people-editor-head\">\n        <div class=\"solid-people-card-head contact-head solid-record-head\">\n    <span\n    class=\"solid-people-card-picture contact-picture solid-record-picture\"\n    aria-hidden=\"true\"\n    data-simply-field=\"profile.pictureAttributes\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"class style\"\n  >\n    <span\n      data-simply-field=\"profile.initials\"\n      data-simply-transform=\"escape_html\"\n    ></span>\n    <img\n      alt=\"\"\n      hidden\n      data-simply-field=\"profile.portrait\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"src hidden\"\n    />\n  </span>\n\n  <div class=\"contact-names solid-record-titles\">\n    <p\n      class=\"solid-context\"\n      data-simply-field=\"profile.contactKind\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <h2\n      class=\"swb-profile-title solid-section-title\"\n      data-simply-field=\"profile.title\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <p\n      class=\"contact-role solid-record-subtitle\"\n      data-simply-field=\"profile.contactByline\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <ul\n      class=\"solid-people-affiliations\"\n      data-simply-list=\"solidPeopleOrganizations\"\n    >\n      <template\n        ><li>\n          <a\n            class=\"swb-contact-select\"\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href data-person-id\"\n          >\n            <span\n              data-simply-field=\"label\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n    <p\n      class=\"contact-pronouns solid-record-aside\"\n      data-simply-field=\"profile.pronouns\"\n      data-simply-transform=\"escape_html\"\n    ></p>\n    <p\n      class=\"solid-record-aside profile-sync\"\n      hidden\n      data-simply-field=\"profile.syncVisibility\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span\n        class=\"solid-sync solid-sync-synced\"\n        role=\"status\"\n        data-simply-field=\"profile.syncAttributes\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"class\"\n      >\n        <svg\n          class=\"ds-icon ds-icon-feather solid-sync-icon\"\n          aria-hidden=\"true\"\n        >\n          <use\n            data-simply-field=\"profile.syncIcon\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href\"\n          ></use>\n        </svg>\n        <span\n          class=\"solid-sync-text\"\n          data-simply-field=\"profile.syncText\"\n          data-simply-transform=\"escape_html\"\n        ></span>\n      </span>\n      <button\n        type=\"button\"\n        class=\"solid-button solid-button-quiet profile-discard\"\n        hidden\n        data-simply-command=\"swb_discardProfileDraft\"\n        data-simply-field=\"profile.discardVisibility\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"hidden\"\n      >\n        discard changes\n      </button>\n    </p>\n  </div>\n</div>\n\n      </div>\n      <h2 class=\"swb-profile-title solid-section-title swb-profile-form-title\">\n        Edit profile\n      </h2>\n      <div class=\"muze-solid-profile-body\">\n        <p\n          data-simply-field=\"profile.sourceLabel\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <p>Enter one email address, phone number or link per line.</p>\n        <fieldset class=\"swb-profile-group solid-form-group contact-edit-group\">\n          <legend class=\"contact-heading\">Identity</legend>\n          <label class=\"contact-edit-line solid-label\"\n            ><span class=\"contact-edit-prop\">given name</span>\n            <input\n              class=\"contact-edit-value solid-control\"\n              name=\"givenName\"\n              data-simply-field=\"profile.givenName\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n            <small\n              class=\"contact-edit-from\"\n              data-simply-field=\"profile.otherNames.givenName\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"contact-edit-line solid-label\"\n            ><span class=\"contact-edit-prop\">family name</span>\n            <input\n              class=\"contact-edit-value solid-control\"\n              name=\"familyName\"\n              data-simply-field=\"profile.familyName\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n            <small\n              class=\"contact-edit-from\"\n              data-simply-field=\"profile.otherNames.familyName\"\n              data-simply-transform=\"escape_html\"\n            ></small>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Name</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"name\"\n              data-simply-field=\"profile.name\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Nickname</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"nickname\"\n              data-simply-field=\"profile.nickname\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Birthday</span>\n            <input\n              class=\"solid-control contact-edit-value\"\n              name=\"birthday\"\n              data-simply-field=\"profile.birthday\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Subject pronoun</span>\n            <input\n              class=\"solid-control contact-edit-value\"\n              name=\"subjectPronoun\"\n              data-simply-field=\"profile.subjectPronoun\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Object pronoun</span>\n            <input\n              class=\"solid-control contact-edit-value\"\n              name=\"objectPronoun\"\n              data-simply-field=\"profile.objectPronoun\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Relative pronoun</span>\n            <input\n              class=\"solid-control contact-edit-value\"\n              name=\"relativePronoun\"\n              data-simply-field=\"profile.relativePronoun\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Organization</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"organization\"\n              data-simply-field=\"profile.organization\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Role</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"role\"\n              data-simply-field=\"profile.role\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">About</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-notes\"\n              name=\"notes\"\n              data-simply-field=\"profile.notes\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"4\"\n            ></textarea>\n          </label>\n        </fieldset>\n        <fieldset class=\"swb-profile-group solid-form-group contact-edit-group\">\n          <legend class=\"contact-heading\">Contact information</legend>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Email addresses</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"email\"\n              data-simply-field=\"profile.email\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Phone numbers</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"phone\"\n              data-simply-field=\"profile.phone\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Websites</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"website\"\n              data-simply-field=\"profile.website\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n        </fieldset>\n        <fieldset class=\"swb-profile-group solid-form-group contact-edit-group\">\n          <legend class=\"contact-heading\">Postal addresses</legend>\n          <div data-simply-list=\"profile.addresses\">\n            <template\n              ><fieldset\n                class=\"swb-profile-group solid-form-group contact-edit-group\"\n              >\n                <legend\n                  data-simply-field=\"label\"\n                  data-simply-transform=\"escape_html\"\n                ></legend>\n                <label class=\"solid-label contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Street address</span>\n                  <input\n                    class=\"solid-control contact-edit-value\"\n                    name=\"street\"\n                    data-simply-field=\"street\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"solid-label contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">City or town</span>\n                  <input\n                    class=\"solid-control contact-edit-value\"\n                    name=\"city\"\n                    data-simply-field=\"city\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"solid-label contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Region</span>\n                  <input\n                    class=\"solid-control contact-edit-value\"\n                    name=\"region\"\n                    data-simply-field=\"region\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"solid-label contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Postal code</span>\n                  <input\n                    class=\"solid-control contact-edit-value\"\n                    name=\"postalCode\"\n                    data-simply-field=\"postalCode\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <label class=\"solid-label contact-edit-line\"\n                  ><span class=\"contact-edit-prop\">Country</span>\n                  <input\n                    class=\"solid-control contact-edit-value\"\n                    name=\"country\"\n                    data-simply-field=\"country\"\n                    data-simply-command=\"swb_addressChanged\"\n                    data-simply-value=\":value.key\"\n                    data-simply-immediate=\"true\"\n                  />\n                </label>\n                <button\n                  type=\"button\"\n                  class=\"solid-tool solid-button\"\n                  data-simply-command=\"swb_removeAddress\"\n                  data-simply-value=\":value.key\"\n                >\n                  Remove address\n                </button>\n              </fieldset></template\n            >\n          </div>\n          <button\n            type=\"button\"\n            class=\"solid-tool solid-button\"\n            data-simply-command=\"swb_addAddress\"\n          >\n            Add address\n          </button>\n        </fieldset>\n        <fieldset class=\"swb-profile-group solid-form-group contact-edit-group\">\n          <legend class=\"contact-heading\">Profile links</legend>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">WebID / public profile URL</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"webId\"\n              data-simply-field=\"profile.webId\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Photo URLs</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"photos\"\n              data-simply-field=\"profile.photos\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <button\n            type=\"button\"\n            class=\"solid-tool solid-button\"\n            data-simply-command=\"swb_chooseProfileLink\"\n            data-simply-value=\"photos\"\n            data-simply-field=\"profile.linkActions\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n            hidden\n          >\n            Choose photo from Files…\n          </button>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Public contact WebIDs</span>\n            <textarea\n              class=\"solid-control swb-control swb-labeled-control swb-profile-line contact-edit-value\"\n              name=\"publicContacts\"\n              data-simply-field=\"profile.publicContacts\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n              rows=\"1\"\n            ></textarea>\n          </label>\n          <button\n            type=\"button\"\n            class=\"solid-tool solid-button\"\n            data-simply-command=\"swb_chooseProfileLink\"\n            data-simply-value=\"publicContacts\"\n            data-simply-field=\"profile.linkActions\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n            hidden\n          >\n            Choose from Contacts…\n          </button>\n        </fieldset>\n        <fieldset\n          hidden\n          class=\"swb-profile-group solid-form-group contact-edit-group\"\n          data-simply-field=\"profile.additionalProperties\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        >\n          <legend class=\"contact-heading\">More properties</legend>\n          <div\n            class=\"solid-people-property-inputs\"\n            data-simply-list=\"solidPeoplePropertyInputs\"\n          >\n            <template\n              ><label class=\"solid-label contact-edit-line\">\n                <span\n                  class=\"contact-edit-prop\"\n                  data-simply-field=\"label\"\n                  data-simply-transform=\"escape_html\"\n                ></span>\n                <textarea\n                  rows=\"1\"\n                  class=\"solid-control contact-edit-value\"\n                  data-simply-field=\"value\"\n                  data-simply-command=\"solidPeoplePropertyChanged\"\n                  data-simply-immediate=\"true\"\n                  data-simply-value=\":value.key\"\n                ></textarea></label\n            ></template>\n          </div>\n          <details>\n            <summary>Add property</summary>\n            <ul data-simply-list=\"solidPeoplePropertyChoices\">\n              <template\n                ><li>\n                  <button\n                    type=\"button\"\n                    class=\"solid-tool solid-button\"\n                    data-simply-command=\"solidPeopleAddProperty\"\n                    data-simply-value=\":value.key\"\n                  >\n                    <span\n                      data-simply-field=\"label\"\n                      data-simply-transform=\"escape_html\"\n                    ></span>\n                  </button></li\n              ></template>\n            </ul>\n          </details>\n        </fieldset>\n        <fieldset class=\"swb-profile-group solid-form-group contact-edit-group\">\n          <legend class=\"contact-heading solid-record-heading\">Public profile colors</legend>\n          <fieldset class=\"solid-colour-picker profile-colours\">\n            <legend class=\"solid-record-prop\">background</legend>\n            <div class=\"solid-colours\">\n              <div\n                style=\"display: contents\"\n                data-simply-list=\"profile.backgroundTiles\"\n              >\n                <template\n                  ><label\n                    class=\"solid-colour\"\n                    data-simply-field=\"tileAttributes\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"class style title\"\n                    ><input\n                      type=\"radio\"\n                      data-simply-field=\"inputAttributes\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"name value aria-label checked\"\n                      data-simply-command=\"swb_pickProfileColour\"\n                      data-simply-value=\"backgroundColor\"\n                  /></label\n                ></template>\n              </div>\n              <label\n                class=\"solid-colour solid-colour-other\"\n                title=\"Other background colour…\"\n                ><input\n                  type=\"color\"\n                  aria-label=\"Other background colour…\"\n                  data-simply-field=\"profile.backgroundColorPicker\"\n                  data-simply-command=\"swb_pickProfileColour\"\n                  data-simply-value=\"backgroundColor\"\n                /><svg\n                  class=\"ds-icon ds-icon-feather\"\n                  aria-hidden=\"true\"\n                >\n                  <use href=\"../assets/feather-icons.svg#plus\"></use></svg\n              ></label>\n            </div>\n          </fieldset>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Background color</span>\n            <input\n              class=\"solid-control contact-edit-value\"\n              name=\"backgroundColor\"\n              placeholder=\"#ffffff\"\n              data-simply-field=\"profile.backgroundColor\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n          </label>\n          <fieldset class=\"solid-colour-picker profile-colours\">\n            <legend class=\"solid-record-prop\">highlight</legend>\n            <div class=\"solid-colours\">\n              <div\n                style=\"display: contents\"\n                data-simply-list=\"profile.highlightTiles\"\n              >\n                <template\n                  ><label\n                    class=\"solid-colour\"\n                    data-simply-field=\"tileAttributes\"\n                    data-simply-transform=\"attributes\"\n                    data-simply-attributes=\"class style title\"\n                    ><input\n                      type=\"radio\"\n                      data-simply-field=\"inputAttributes\"\n                      data-simply-transform=\"attributes\"\n                      data-simply-attributes=\"name value aria-label checked\"\n                      data-simply-command=\"swb_pickProfileColour\"\n                      data-simply-value=\"highlightColor\"\n                  /></label\n                ></template>\n              </div>\n              <label\n                class=\"solid-colour solid-colour-other\"\n                title=\"Other highlight colour…\"\n                ><input\n                  type=\"color\"\n                  aria-label=\"Other highlight colour…\"\n                  data-simply-field=\"profile.highlightColorPicker\"\n                  data-simply-command=\"swb_pickProfileColour\"\n                  data-simply-value=\"highlightColor\"\n                /><svg\n                  class=\"ds-icon ds-icon-feather\"\n                  aria-hidden=\"true\"\n                >\n                  <use href=\"../assets/feather-icons.svg#plus\"></use></svg\n              ></label>\n            </div>\n          </fieldset>\n          <label class=\"solid-label contact-edit-line\"\n            ><span class=\"contact-edit-prop\">Highlight color</span>\n            <input\n              class=\"solid-control contact-edit-value\"\n              name=\"highlightColor\"\n              placeholder=\"#000000\"\n              data-simply-field=\"profile.highlightColor\"\n              data-simply-command=\"profileChanged\"\n              data-simply-immediate=\"true\"\n            />\n          </label>\n        </fieldset>\n      </div>\n      <p\n        class=\"solid-error\"\n        role=\"alert\"\n        data-simply-field=\"profile.error\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <div\n        class=\"solid-toolbar solid-dialog-footer swb-profile-actions swb-dialog-footer-standalone\"\n      >\n        <button\n          class=\"solid-button solid-button-primary\"\n          data-simply-field=\"profile.buttons\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Save profile</button\n        ><button\n          type=\"button\"\n          class=\"solid-tool solid-button\"\n          data-simply-command=\"cancelProfile\"\n          data-simply-field=\"profile.buttons\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Cancel\n        </button>\n      </div>\n    </form>\n  </article>\n</div>\n</div>";

const profileDetails = {
  styles: { 'swb-profile-details': styles$1 },
  templates: { 'profile-editor': editorTemplate },
  commands: {
    async swb_viewPhotos() {
      const profile = this.runtime.profile;
      const subject = profile.subject;
      const photos = this.runtime.solidPeoplePhotos;
      const current = () =>
        profile.subject === subject &&
        this.runtime.solidPeoplePhotos === photos;
      this.data.profile.photoAction = { hidden: '' };
      const photoList = profile.values.photos.split('\n').filter(Boolean);
      const firstPhoto = photoList[0];
      for (const url of photoList) {
        try {
          const src = await this.api.profile.photoUrl(
            url,
            (blob) => {
              if (current() && url === firstPhoto) {
                this.actions.solidPeopleRememberPhoto?.(url, blob);
              }
            },
            this.runtime.host?.session
          );
          if (!current()) {
            URL.revokeObjectURL(src);
            return;
          }
          profile.photoUrls.push(src);
          if (url === firstPhoto && !this.actions.solidPeopleRememberPhoto) {
            this.data.profile.portrait = { src, hidden: null };
          }
          const extra = profile.photoUrls.slice(1);
          this.data.profile.photoViews = extra.map((item) => ({
            image: { src: item, alt: 'Photo of ' + this.data.profile.title }
          }));
        }
        catch (error) {
          if (current()) {
            this.data.profile.photoStatus =
              error.message || 'Could not load the photo.';
          }
        }
      }
    }
  },
  actions: {
    initializeProfileDetails() {
      const owner = this;
      const list = simply.model({
        data: [
          ...this.api.profile.fields,
          { name: 'postal', label: 'Postal addresses' }
        ],
        options: { values: {} }
      });
      list.addEffect(function (input) {
        return simply.effect(() => {
          const values = this.state.options.values;
          return jaqt
            .from(input.current)
            .where((field) => owner.actions.hasProfileDetail(field, values))
            .select((field) => owner.actions.profileDetail(field, values))
            .toArray();
        });
      });
      this.runtime.profile.details = list;
      this.runtime.profile.detailEffect = simply.effect(() => {
        this.data.profile.details = list.view.current;
      });
    },
    showProfile(subject, settings = {}) {
      for (const url of this.runtime.profile.photoUrls || []) {
        URL.revokeObjectURL(url);
      }
      this.runtime.profile.photoUrls = [];
      this.runtime.profile.subject = subject;
      this.runtime.profile.options = settings;
      const values = subject
        ? this.api.profile.readProfile(subject)
        : Object.fromEntries(
            this.api.profile.fields.map((field) => [field.name, ''])
          );
      this.actions.solidPeopleShowProperties?.(subject);
      this.runtime.profile.values = values;
      this.runtime.profile.draftValues = { ...values };
      // A second saved name is shown under its field, because changing the
      // given or family name replaces it.
      const otherNames = subject
        ? this.api.profile.otherSavedNames(subject)
        : { givenName: '', familyName: '' };
      const alsoSaved = (value) =>
        value
          ? 'also saved: ' +
            value.split('\n').join(', ') +
            ' · changing this name replaces it'
          : '';
      this.data.profile.otherNames = {
        givenName: alsoSaved(otherNames.givenName),
        familyName: alsoSaved(otherNames.familyName)
      };
      const addresses = subject
        ? this.api.profile.readAddresses?.(subject) || []
        : [];
      const colorStyle = pictureColorStyle(
        values.backgroundColor,
        values.highlightColor
      );
      if (this.api.contactActions) {
        this.data.profile.contactActions = subject
          ? this.api.contactActions(
              values,
              addresses,
              subject,
              this.runtime.solidPeopleSources?.get(this.runtime.selected) || []
            )
          : [];
        const row = subject ? this.actions.contactRow(subject) : null;
        this.data.profile.initials = row?.initials || '';
        this.data.profile.contactKind = row?.kind || '';
        this.data.profile.pictureAttributes = {
          class:
            'solid-people-card-picture contact-picture solid-record-picture' +
            (row?.kind === 'organisation'
              ? ' contact-picture-plain solid-record-picture-plain'
              : ''),
          style: colorStyle
        };
        this.data.profile.portrait = row?.portrait || { src: null, hidden: '' };
      }
      else {
        const label = subject ? this.api.profile.profileLabel(subject) : '';
        this.data.profile.contactActions = subject
          ? defaultProfileActions(values, addresses, subject).map((action) => ({
              ...action,
              link: { ...action.link, target: this.runtime.profile.linkTarget }
            }))
          : [];
        this.data.profile.initials = subject ? profileInitials(label) : '';
        this.data.profile.contactKind = settings.kind || '';
        this.data.profile.pictureAttributes = {
          class:
            'solid-people-card-picture contact-picture solid-record-picture',
          style: colorStyle
        };
        this.data.profile.portrait = { src: null, hidden: '' };
      }
      this.data.profile.pronouns = [
        values.subjectPronoun,
        values.objectPronoun
      ]
        .filter(Boolean)
        .join('/');
      // Several organisation names, one per line, read as a list. An
      // identifier saved as a name is not shown.
      const organizations = (values.organization || '')
        .split('\n')
        .filter((name) => name && !/^(urn:|https?:\/\/)/iu.test(name))
        .join(', ');
      this.data.profile.contactByline = [values.role, organizations]
        .filter(Boolean)
        .join(' · ');
      this.data.profile.backgroundTiles = colourTiles(
        'backgroundColor',
        values.backgroundColor
      );
      this.data.profile.highlightTiles = colourTiles(
        'highlightColor',
        values.highlightColor
      );
      this.data.profile.backgroundColorPicker =
        normalizeHex(values.backgroundColor) || '#0050ef';
      this.data.profile.highlightColorPicker =
        normalizeHex(values.highlightColor) || '#0050ef';
      const syncState = settings.syncState || null;
      this.data.profile.syncVisibility = {
        hidden: subject && syncState ? null : ''
      };
      if (syncState) {
        this.data.profile.syncAttributes = {
          class: 'solid-sync solid-sync-' + syncState.kind
        };
        this.data.profile.syncIcon = {
          href: '../assets/feather-icons.svg#' + syncState.icon
        };
        this.data.profile.syncText = syncState.text;
        this.data.profile.discardVisibility = {
          hidden: syncState.discardable ? null : ''
        };
      }
      else {
        this.data.profile.syncText = '';
        this.data.profile.discardVisibility = { hidden: '' };
      }
      this.data.profile.publicNotice = settings.publicNotice || '';
      this.data.profile.publicVisibility = {
        hidden: subject && settings.publicNotice ? null : ''
      };
      this.runtime.profile.originalAddresses = addresses;
      this.runtime.profile.draftAddresses = addresses.map((row) => ({
        ...row
      }));
      this.runtime.profile.addressesChanged = false;
      this.data.profile.addresses = this.runtime.profile.draftAddresses;
      this.runtime.profile.details.state.options.values = {
        ...values,
        postal: addresses.map((row) => row.label).join('\n')
      };
      const photoList = values.photos.split('\n').filter(Boolean);
      const hasCachedPortrait = Boolean(this.data.profile.portrait?.src);
      Object.assign(this.data.profile, values, {
        visibility: { hidden: subject ? null : '' },
        photoViews: [],
        photoStatus: '',
        photoAction: {
          hidden:
            photoList.length > 1 || (photoList.length === 1 && !hasCachedPortrait)
              ? null
              : ''
        },
        linkActions: {
          hidden:
            this.runtime.host?.managed?.ready && !this.runtime.host.task
              ? null
              : ''
        },
        empty: subject ? '' : this.runtime.profile.emptyText,
        detailsVisibility: { hidden: null },
        formVisibility: { hidden: '' },
        // A host may place its edit action beside other app-owned actions.
        editVisibility: {
          hidden:
            subject && settings.editable && settings.showEditButton !== false
              ? null
              : ''
        },
        title: subject ? this.api.profile.profileLabel(subject) : '',
        id: subject?.id || '',
        sourceLabel: settings.sourceLabel || '',
        noDetails:
          addresses.length || Object.values(values).some(Boolean)
            ? ''
            : 'No profile details yet.',
        error: ''
      });
    },
    cleanupProfile() {
      for (const url of this.runtime.profile.photoUrls || []) {
        URL.revokeObjectURL(url);
      }
      simply.destroy(this.runtime.profile.detailEffect);
      this.runtime.profile.details.destroy();
    },
    hasProfileDetail(field, values) {
      return (
        field.name !== 'photos' &&
        Boolean(this.actions.profileDetailValue(field, values))
      );
    },
    profileDetail(field, values) {
      return {
        label: field.label,
        value: this.actions.profileDetailValue(field, values)
      };
    },
    // An organisation is shown by name. An identifier saved as its name by
    // an earlier People build is left out.
    profileDetailValue(field, values) {
      const value = values[field.name] || '';
      if (field.name !== 'organization') {
        return value;
      }
      return value
        .split('\n')
        .filter((name) => !/^(urn:|https?:\/\/)/iu.test(name.trim()))
        .join('\n');
    }
  }
};

var styles = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .swb-profile-card {\n    --swb-profile-editor-space-small: var(--ds-space-d2);\n  }\n}\n\n@layer component {\n  .swb-profile-notes {\n    min-height: 7rem;\n  }\n  .swb-profile-form {\n    max-width: 48rem;\n    display: flex;\n    flex-direction: column;\n    height: 100%;\n    min-height: 0;\n  }\n  .swb-profile-group {\n    min-inline-size: 0;\n    margin: 0 0 1rem;\n    padding: 0.75rem;\n  }\n  .swb-profile-group legend {\n    padding-inline: 0.25rem;\n    font-weight: 700;\n  }\n  .swb-profile-group .solid-label + .solid-label {\n    margin-block-start: 0.5rem;\n  }\n  .swb-profile-form-title {\n    margin-block: 0 var(--swb-profile-editor-space-small, 0.5rem);\n  }\n  .swb-profile-actions {\n    flex: none;\n    margin-block: 0;\n  }\n  .swb-profile-line {\n    /* Rows supplies the initial size; native scrolling/resizing stays usable. */\n    block-size: auto;\n    min-block-size: 2.75rem;\n  }\n  .muze-solid-profile-body {\n    flex: 1;\n    min-height: 0;\n    overflow: auto;\n  }\n  .muze-solid-profile-edit {\n    display: inline-flex;\n    align-items: center;\n    gap: var(--swb-profile-editor-space-small, 0.5rem);\n  }\n}\n";

const profileEditing = {
  styles: { 'swb-profile-editing': styles },
  commands: {
    async swb_chooseProfileLink(_button, field) {
      const host = this.runtime.host;
      const subject = this.runtime.profile.subject;
      const owner = host.selectedWebId;
      const photo = field === 'photos';
      const api = this.api.profile;
      try {
        const provider = api.launchUrl(
          new URL(photo ? '../files/' : '../people/', location.href).href,
          { webId: owner }
        );
        const request = photo
          ? {
              mode: 'open',
              accept: [...api.photoMediaTypes],
              defaultFolder: 'pictures'
            }
          : { mode: 'webid' };
        const result = await host.muzeSolidUiInvoke(
          photo ? api.browseCapability : api.selectRecipientCapability,
          provider,
          request,
          photo ? 'Choose a profile photo' : 'Choose a public contact'
        );
        if (
          subject !== this.runtime.profile.subject ||
          owner !== host.selectedWebId ||
          this.data.profile.formVisibility.hidden !== null
        ) {
          return;
        }
        api.selectionUrl(result);
        const values = this.runtime.profile.draftValues[field]
          .split('\n')
          .filter(Boolean);
        if (!values.includes(result['@id'])) {
          this.actions.profileUpdateDraft(
            field,
            [...values, result['@id']].join('\n')
          );
        }
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          this.data.profile.error = error.message;
        }
      }
    },
    swb_addressChanged(element, key) {
      const profile = this.runtime.profile;
      const row = profile.draftAddresses.find((entry) => entry.key === key);
      if (row) {
        row[element.name] = element.value;
        profile.addressesChanged = true;
        this.api.profile.onChange();
      }
    },
    swb_addAddress() {
      const profile = this.runtime.profile;
      profile.draftAddresses.push({
        key: 'new:' + crypto.randomUUID(),
        label: 'New address',
        street: '',
        city: '',
        region: '',
        postalCode: '',
        country: ''
      });
      this.data.profile.addresses = [...profile.draftAddresses];
      profile.addressesChanged = true;
      this.api.profile.onChange();
      requestAnimationFrame(() =>
        this.container
          .querySelector(
            '.swb-profile-form [data-simply-list="profile.addresses"] fieldset:last-of-type input'
          )
          ?.focus()
      );
    },
    swb_removeAddress(element, key) {
      const profile = this.runtime.profile;
      profile.draftAddresses = profile.draftAddresses.filter(
        (row) => row.key !== key
      );
      this.data.profile.addresses = [...profile.draftAddresses];
      profile.addressesChanged = true;
      this.api.profile.onChange();
      this.container
        .querySelector('[data-simply-command="swb_addAddress"]')
        ?.focus();
    },
    profileChanged(element) {
      this.actions.profileUpdateDraft(element.name, element.value);
    },
    swb_pickProfileColour(input, field) {
      if (!['backgroundColor', 'highlightColor'].includes(field)) {
        return;
      }
      const hex = normalizeHex(input.value);
      if (hex) {
        this.actions.profileUpdateDraft(field, hex);
      }
    },
    swb_discardProfileDraft() {
      const options = this.runtime.profile.options;
      if (options.onDiscard) {
        return options.onDiscard();
      }
      this.actions.profileCancelEdit();
    },
    editProfile() {
      if (this.actions.profileBeginEdit()) {
        requestAnimationFrame(() =>
          this.container
            .querySelector('.swb-profile-card form')
            .elements.name.focus({ preventScroll: true })
        );
      }
    },
    cancelProfile() {
      this.actions.profileCancelEdit();
    },
    saveProfile(form) {
      const edits = Object.fromEntries(
        this.api.profile.fields.map((field) => [
          field.name,
          form.elements.namedItem(field.name)?.value ??
            this.runtime.profile.draftValues[field.name]
        ])
      );
      Object.assign(edits, this.actions.solidPeoplePropertyValues?.());
      if (this.runtime.profile.addressesChanged) {
        edits.addresses = this.runtime.profile.draftAddresses;
      }
      return this.actions.profileSaveEdits(edits);
    }
  },
  actions: {
    profileRefreshColours(values) {
      this.data.profile.backgroundTiles = colourTiles(
        'backgroundColor',
        values.backgroundColor
      );
      this.data.profile.highlightTiles = colourTiles(
        'highlightColor',
        values.highlightColor
      );
      this.data.profile.backgroundColorPicker =
        normalizeHex(values.backgroundColor) || '#0050ef';
      this.data.profile.highlightColorPicker =
        normalizeHex(values.highlightColor) || '#0050ef';
      this.data.profile.pictureAttributes = {
        ...this.data.profile.pictureAttributes,
        style: pictureColorStyle(
          values.backgroundColor,
          values.highlightColor
        )
      };
    },
    profileUpdateDraft(name, value) {
      if (this.api.profile.fields.some((field) => field.name === name)) {
        this.runtime.profile.draftValues[name] = value;
        this.data.profile[name] = value;
        if (name === 'backgroundColor' || name === 'highlightColor') {
          this.actions.profileRefreshColours(this.runtime.profile.draftValues);
        }
      }
      this.api.profile.onChange();
    },
    profileBeginEdit() {
      if (
        !this.runtime.profile.subject ||
        !this.runtime.profile.options.editable ||
        this.runtime.profile.saving
      ) {
        return false;
      }
      this.actions.solidPeopleShowProperties?.(this.runtime.profile.subject);
      this.actions.solidPeopleEditRows?.(this.runtime.profile.draftValues);
      this.data.profile.formVisibility = { hidden: null };
      this.data.profile.detailsVisibility = { hidden: '' };
      this.api.profile.onChange();
      return true;
    },
    profileCancelEdit() {
      if (this.runtime.profile.saving) {
        return;
      }
      this.actions.solidPeopleSetEditMode?.(false);
      this.runtime.profile.draftValues = { ...this.runtime.profile.values };
      this.runtime.profile.draftAddresses =
        this.runtime.profile.originalAddresses.map((row) => ({ ...row }));
      this.runtime.profile.addressesChanged = false;
      Object.assign(this.data.profile, this.runtime.profile.values, {
        addresses: this.runtime.profile.draftAddresses,
        error: '',
        formVisibility: { hidden: '' },
        detailsVisibility: { hidden: null }
      });
      this.actions.profileRefreshColours(this.runtime.profile.values);
      this.api.profile.onChange();
    },
    async profileSaveEdits(edits) {
      const options = this.runtime.profile.options;
      if (!options.editable || !options.onSave || this.runtime.profile.saving) {
        return;
      }
      this.runtime.profile.saving = true;
      this.data.profile.error = '';
      this.data.profile.buttons = { disabled: '' };
      try {
        await options.onSave(edits);
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          this.data.profile.error = error.message || String(error);
        }
      }
      finally {
        this.runtime.profile.saving = false;
        this.data.profile.buttons = { disabled: null };
      }
    },
    profileDraft() {
      if (this.runtime.profile.saving) {
        throw new Error('profile-view: Wait for the profile save to finish.');
      }
      if (
        !this.runtime.profile.subject ||
        this.data.profile.formVisibility.hidden !== null
      ) {
        return null;
      }
      return {
        subject: this.runtime.profile.subject.id,
        ...(this.runtime.profile.addressesChanged
          ? {
              addresses: this.runtime.profile.draftAddresses.map((row) => ({
                ...row
              }))
            }
          : {}),
        values: { ...this.runtime.profile.draftValues }
      };
    },
    profileRestoreDraft(draft) {
      if (!draft) {
        return;
      }
      if (
        draft.subject !== this.runtime.profile.subject?.id ||
        !this.runtime.profile.options.editable ||
        !draft.values ||
        Object.values(draft.values).some((value) => typeof value !== 'string')
      ) {
        throw new Error('profile-view: Cannot restore this profile draft.');
      }
      const restored = Object.fromEntries(
        this.api.profile.fields.map((field) => [
          field.name,
          draft.values[field.name] ?? this.runtime.profile.values[field.name]
        ])
      );
      if (draft.addresses) {
        this.runtime.profile.draftAddresses = draft.addresses.map((row) => ({
          ...row
        }));
        this.data.profile.addresses = this.runtime.profile.draftAddresses;
        this.runtime.profile.addressesChanged = true;
      }
      this.runtime.profile.draftValues = { ...restored };
      this.actions.solidPeopleEditRows?.(restored);
      Object.assign(this.data.profile, restored, {
        formVisibility: { hidden: null },
        detailsVisibility: { hidden: '' }
      });
      this.actions.profileRefreshColours(restored);
    }
  }
};

var componentSources0 = { "profileDetails": { url: new URL('../authoring/profile-details-profileDetails.entries-BnUBKK0n.js', import.meta.url).href } };

var componentSources1 = { "profileEditing": { url: new URL('../authoring/profile-editing-profileEditing.entries-DmQaKEwu.js', import.meta.url).href } };

var sources = { "profileDetails": componentSources0["profileDetails"], "profileEditing": componentSources1["profileEditing"] };

const profileComponents = { profileDetails, profileEditing };
const profileSources = sources;
const profileApi = {
  fields,
  launchUrl,
  browseCapability,
  selectRecipientCapability,
  selectionUrl,
  photoUrl: loadPhotoUrl,
  photoMediaTypes: PHOTO_MEDIA_TYPES,
  readProfile,
  readAddresses,
  profileLabel,
  otherSavedNames,
  pictureColorStyle,
  profileInitials,
  colourTiles,
  normalizeHex,
  defaultProfileActions
};
function profileDefaults(emptyText = 'No profile selected.') {
  return {
    empty: emptyText,
    visibility: { hidden: '' },
    detailsVisibility: { hidden: null },
    formVisibility: { hidden: '' },
    editVisibility: { hidden: '' },
    buttons: { disabled: null },
    title: '',
    id: '',
    otherNames: { givenName: '', familyName: '' },
    sourceLabel: '',
    contactKind: '',
    contactByline: '',
    pronouns: '',
    initials: '',
    pictureAttributes: {
      class: 'solid-people-card-picture contact-picture solid-record-picture',
      style: null
    },
    publicVisibility: { hidden: '' },
    publicNotice: '',
    syncVisibility: { hidden: '' },
    syncAttributes: { class: 'solid-sync solid-sync-synced' },
    syncIcon: { href: '../assets/feather-icons.svg#check' },
    syncText: '',
    discardVisibility: { hidden: '' },
    contactActions: [],
    backgroundTiles: colourTiles('backgroundColor', ''),
    highlightTiles: colourTiles('highlightColor', ''),
    backgroundColorPicker: '#0050ef',
    highlightColorPicker: '#0050ef',
    details: [],
    photoAction: { hidden: '' },
    linkActions: { hidden: '' },
    additionalProperties: { hidden: '' },
    portrait: { src: null, hidden: '' },
    photoViews: [],
    photoStatus: '',
    addresses: [],
    noDetails: '',
    error: '',
    ...Object.fromEntries(fields.map((field) => [field.name, '']))
  };
}

// The app supplies persistence policy; both Contacts and Profile register the
// same editable datasets in their own SimplyFlow instance.
function profileView(
  container,
  {
    app: owner,
    linkTarget = null,
    emptyText = 'No profile selected.',
    onChange = () => {},
    overrides = {}
  } = {}
) {
  let view = owner;
  if (!view) {
    const definition = {
      container,
      components: profileComponents,
      data: { profile: profileDefaults(emptyText) },
      api: {},
      runtime: {},
      ...overrides
    };
    view = simply.app(prepareDefinition(definition));
    exposeDefinition(view, sources);
  }
  view.api.profile = { ...profileApi, onChange };
  view.runtime.profile = {
    emptyText,
    linkTarget,
    subject: null,
    options: {},
    values: {},
    draftValues: {},
    saving: false
  };
  Object.assign(view.data.profile, profileDefaults(emptyText));
  view.actions.initializeProfileDetails();
  return {
    app: view,
    draft: (...args) => view.actions.profileDraft(...args),
    restoreDraft: (...args) => view.actions.profileRestoreDraft(...args),
    show: (...args) => view.actions.showProfile(...args),
    destroy: (...args) => view.actions.cleanupProfile(...args)
  };
}

const draftNode = named(stateScope + 'draft');
const inputPredicate = (field) =>
  apps + 'input' + field.name[0].toUpperCase() + field.name.slice(1);

function writeDraft(state, draft) {
  state.set(apps + 'draft', draft ? draftNode.id : null, 'iri');
  state.set(apps + 'forResource', draft?.subject, 'iri', draftNode);
  // Older snapshots contain only the six original scalar inputs.
  state.set(
    apps + 'extendedInputs',
    draft ? 'true' : null,
    'boolean',
    draftNode
  );
  const parts = ['key', 'label', ...Object.keys(addressFields)];
  const addressLink = apps + 'addressInput';
  for (const node of state.graph.values(draftNode, addressLink)) {
    if (
      node.termType !== 'NamedNode' ||
      !node.id.startsWith(stateScope + 'addressInput-')
    ) {
      throw rdfError('Unrecognized address draft identity.');
    }
    for (const part of parts) {
      state.set(apps + part, null, 'string', node);
    }
  }
  state.graph.set(draftNode, addressLink);
  state.set(
    apps + 'editedAddresses',
    draft?.addresses ? 'true' : null,
    'boolean',
    draftNode
  );
  for (const [index, row] of (draft?.addresses || []).entries()) {
    const node = named(stateScope + 'addressInput-' + index);
    state.graph.add(draftNode, addressLink, node);
    for (const part of parts) {
      state.set(apps + part, row[part], 'string', node);
    }
  }
  for (const field of fields) {
    state.set(
      inputPredicate(field),
      draft?.values[field.name],
      'string',
      draftNode
    );
  }
}
function readDraft(state) {
  const root = state.graph.one(named(stateRoot), apps + 'draft', 'iri');
  if (!root) {
    return null;
  }
  if (root.id !== draftNode.id) {
    throw rdfError('Unsupported profile draft identity.');
  }
  const extended = state.read(apps + 'extendedInputs', 'boolean', draftNode);
  const original = ['name', 'email', 'phone', 'webId', 'website', 'notes'];
  const edited = state.read(apps + 'editedAddresses', 'boolean', draftNode);
  const parts = ['key', 'label', ...Object.keys(addressFields)];
  const addresses = state.graph
    .values(draftNode, apps + 'addressInput')
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
    .map((node) =>
      Object.fromEntries(
        parts.map((part) => [part, state.read(apps + part, 'string', node)])
      )
    );
  return {
    ...(edited ? { addresses } : {}),
    subject: state.read(apps + 'forResource', 'iri', draftNode),
    values: Object.fromEntries(
      jaqt
        .from(fields)
        .where((field) => extended || original.includes(field.name))
        .select((field) => [
          field.name,
          state.read(inputPredicate(field), 'string', draftNode)
        ])
        .toArray()
    )
  };
}

export { profileView as a, profileComponents as b, profileSources as c, profileDefaults as p, readDraft as r, writeDraft as w };
//# sourceMappingURL=profile.js.map
