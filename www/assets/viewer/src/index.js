import { x as breadcrumbs, v as solidToolbar, t as shell, z as readableErrorMessage } from '../../shared/ui.js';
import { r as render, b as readFragmentFromClipboard, c as createLinkAnnotationTag, e as edit } from '../../shared/cobalt.js';
import { G as validateFragment, g as prepareDefinition, ay as viewPresentation, az as viewAppearance, ah as viewResourceCapability, K as parentContainer, f as launchUrl, h as httpUrl, E as requireOk, D as createSolidMetroClient, as as textDraft, at as editTextCapability, au as createTextCapability, av as viewTextCapability, a as apps, ag as AppState, l as local, a4 as readFragment, S as StateGraph, y as exposeDefinition } from '../../shared/data.js';
import { c as cobaltBody, w as writeCobaltFragment } from '../../shared/cobalt-html.js';

var accountTemplate = "<div style=\"display:contents\"><header\n  class=\"swb-suite-header solid-app-header ds-panels-heading\"\n  data-simply-field=\"muzeSolidUiHeader\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-muze-solid-ui-content-view data-muze-solid-ui-header-layout\"\n>\n  <span\n    class=\"muze-solid-ui-embedded\"\n    hidden\n    data-simply-field=\"muzeSolidUiEmbedded\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  ></span>\n  <nav\n  class=\"solid-app-context solid-breadcrumbs muze-solid-viewer-location\"\n  aria-label=\"File location\"\n>\n  <span\n    class=\"solid-crumb muze-solid-viewer-pod\"\n    data-simply-field=\"muzeSolidViewerPod\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"aria-current\"\n  ><span\n    data-simply-field=\"muzeSolidViewerPodName\"\n    data-simply-transform=\"escape_html\"\n  ></span></span>\n  <div\n    class=\"solid-breadcrumbs solid-scrollable-breadcrumbs solid-chevron-breadcrumbs solid-crumbs-after-pod muze-solid-viewer-trail\"\n  >\n    <ol data-simply-list=\"muzeSolidViewerBreadcrumbs\">\n      <template>\n        <li>\n          <a\n            class=\"solid-crumb\"\n            data-simply-field=\"link\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href aria-current\"\n          ><span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></a>\n        </li>\n      </template>\n    </ol>\n  </div>\n</nav>\n\n  <h1\n    class=\"ds-panels-title swb-header-title solid-title\"\n    tabindex=\"-1\"\n    data-simply-field=\"muzeSolidUiTitle\"\n    data-simply-transform=\"escape_html\"\n  >\n    Viewer\n  </h1>\n  <nav\n    class=\"solid-toolbar muze-solid-ui-app-toolbar\"\n    aria-label=\"Application actions\"\n    data-simply-field=\"muzeSolidUiAppToolbar\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <div style=\"display: contents\" data-simply-list=\"muzeSolidUiAppTools\">\n      <template\n        ><button\n          type=\"button\"\n          class=\"solid-tool\"\n          data-simply-command=\"muzeSolidUiAppAction\"\n          data-simply-value=\":value.command\"\n          data-simply-field=\"attributes\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled hidden title aria-label aria-pressed data-muze-solid-action popovertarget\"\n        >\n          <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n            <use\n              data-simply-field=\"icon\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n            ></use>\n          </svg>\n          <span\n            data-simply-field=\"label\"\n            data-simply-transform=\"escape_html\"\n          ></span></button\n      ></template>\n    </div>\n  </nav>\n    <div\n    class=\"swb-account solid-app-corner solid-menu-scope ds-dropdown solid-dropdown\"\n    data-simply-shortcuts=\"solidDropdown\"\n    hidden\n    data-simply-field=\"muzeSolidUiMenuVisibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <button\n      type=\"button\"\n      data-simply-command=\"muzeSolidUiOwnProfile\"\n      class=\"swb-account-name solid-corner-name\"\n      title=\"View and edit your profile\"\n      aria-haspopup=\"dialog\"\n      data-simply-field=\"muzeSolidUiProfileButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label\"\n    >\n      <span\n        data-simply-field=\"accountName\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </button>\n    <button\n      type=\"button\"\n      class=\"solid-button-quiet solid-button ds-button ds-button-naked muze-solid-ui-account-status solid-corner-button\"\n      data-simply-command=\"connectDialog\"\n      data-simply-field=\"muzeSolidUiStatusButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden aria-label title class\"\n      aria-haspopup=\"dialog\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidUiStatusIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n    </button>\n    <button type=\"button\" class=\"swb-account-name solid-corner-name\"\n      data-simply-command=\"connectDialog\" aria-haspopup=\"dialog\"\n      title=\"Sign in, or get a pod\"\n      data-simply-field=\"muzeSolidUiSignInButton\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      sign in\n    </button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked solid-marker-button swb-account-button solid-corner-button solid-corner-marker solid-menu-trigger\"\n      popovertarget=\"muze-solid-ui-account-menu\"\n      aria-label=\"Account and preferences\"\n      title=\"Account and preferences\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#user\"></use>\n      </svg>\n    </button>\n    <nav\n      id=\"muze-solid-ui-account-menu\"\n      class=\"solid-popup ds-dropdown-nav ds-dropdown-right swb-account-menu solid-menu swb-dropdown-menu\"\n      popover=\"auto\"\n      aria-label=\"Account\"\n    >\n      <ul class=\"ds-dropdown-list swb-dropdown-list\">\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"logoutVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"muzeSolidUiOwnProfile\"\n          >\n            profile\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"connectDialog\"\n          >\n            account\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"preferences\"\n          >\n            preferences\n          </button>\n        </li>\n        <li class=\"ds-dropdown-item swb-dropdown-item\" hidden\n          data-simply-field=\"swbInspectVisibility\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n          <button\n            type=\"button\"\n            class=\"solid-button-quiet solid-button ds-button ds-button-naked ds-dropdown-link swb-account-link solid-menu-item swb-dropdown-link\"\n            data-simply-command=\"swbInspectApp\"\n          >\n            inspect\n          </button>\n        </li>\n        \n      </ul>\n    </nav>\n  </div>\n  <p\n    class=\"swb-suite-status\"\n    role=\"status\"\n    data-simply-field=\"headerMessage\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <dialog\n    class=\"solid-theme solid-form-dialog solid-frame-dialog muze-solid-ui-recovery-dialog\"\n    data-simply-behavior=\"muzeSolidUiRecoveryDialog\"\n    aria-labelledby=\"muze-solid-ui-recovery-title\"\n    aria-describedby=\"muze-solid-ui-recovery-description\"\n  >\n    <div class=\"solid-app solid-app-fit\">\n      <div class=\"solid-app-corner\">\n        <button\n          type=\"button\"\n          class=\"solid-corner-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n          aria-label=\"Close sign-in dialog\"\n        >\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </div>\n      <div class=\"solid-app-scroll\">\n        <header class=\"solid-app-header\">\n          <p class=\"solid-context\">account</p>\n          <h2 id=\"muze-solid-ui-recovery-title\" class=\"solid-title\">\n            sign in again\n          </h2>\n        </header>\n        <div class=\"solid-app-content swb-recovery-content\">\n          <p id=\"muze-solid-ui-recovery-description\">\n            Your Solid session needs a new sign-in. Your edits are retained.\n            Sign in to continue the pending request, or cancel and try later.\n          </p>\n          <p\n            role=\"status\"\n            data-simply-field=\"muzeSolidUiRecoveryError\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n      </div>\n      <footer class=\"muze-solid-ui-recovery-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-primary\"\n          data-simply-command=\"muzeSolidUiSignInAgain\"\n          data-simply-field=\"muzeSolidUiRecoveryButton\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"disabled\"\n        >\n          Sign in again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidUiCancelSignIn\"\n        >\n          Cancel\n        </button>\n      </footer>\n    </div>\n  </dialog>\n\n</header>\n\n</div>";

var template$2 = "<div style=\"display: contents\">\n  <form\n    class=\"muze-solid-viewer-open\"\n    data-simply-command=\"muzeSolidViewerOpen\"\n    data-simply-field=\"muzeSolidViewerStandalone\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <label class=\"solid-field\">\n      <span class=\"solid-label\">Resource URL</span>\n      <input\n        class=\"solid-control\"\n        type=\"url\"\n        name=\"resource\"\n        required\n        data-simply-field=\"muzeSolidViewerResource\"\n        data-simply-transform=\"escape_html\"\n      />\n    </label>\n    <button class=\"solid-button solid-button-primary\" type=\"submit\">\n      View resource\n    </button>\n    <button\n      class=\"solid-button\"\n      type=\"button\"\n      data-simply-command=\"muzeSolidTextNew\"\n    >\n      Write text\n    </button>\n  </form>\n  <div\n    class=\"solid-actions solid-actions-start muze-solid-viewer-actions\"\n    hidden\n    data-simply-field=\"muzeSolidViewerActions\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden\"\n  >\n    <a\n      class=\"solid-button solid-button-primary\"\n      target=\"_blank\"\n      rel=\"noopener\"\n      hidden\n      data-simply-field=\"muzeSolidViewerOpenLink\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"href hidden\"\n    >\n      <span\n        data-simply-field=\"muzeSolidViewerOpenLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span>\n    </a>\n    <button\n      class=\"solid-button\"\n      type=\"button\"\n      data-simply-command=\"muzeSolidViewerDownload\"\n      data-simply-field=\"muzeSolidViewerDownloadButton\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"class\"\n    >\n      Download\n    </button>\n    <div class=\"solid-menu-scope\">\n      <button\n        class=\"solid-button solid-menu-trigger\"\n        type=\"button\"\n        popovertarget=\"muze-solid-viewer-more\"\n      >\n        More\n      </button>\n      <div class=\"solid-menu\" id=\"muze-solid-viewer-more\" popover>\n        <ul role=\"list\">\n          <li>\n            <a\n              class=\"solid-menu-item\"\n              data-simply-field=\"muzeSolidViewerFolder\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"href\"\n              >Show folder</a\n            >\n          </li>\n          <li>\n            <button\n              class=\"solid-menu-item\"\n              type=\"button\"\n              data-simply-command=\"muzeSolidViewerCopy\"\n            >\n              Copy address\n            </button>\n          </li>\n          <li>\n            <button\n              class=\"solid-menu-item\"\n              type=\"button\"\n              data-simply-command=\"muzeSolidViewerOpenAnother\"\n            >\n              Open another file\n            </button>\n          </li>\n          <li>\n            <button\n              class=\"solid-menu-item\"\n              type=\"button\"\n              data-simply-command=\"muzeSolidTextNew\"\n            >\n              Write text\n            </button>\n          </li>\n        </ul>\n      </div>\n    </div>\n  </div>\n  <div\n    class=\"muze-solid-viewer-message\"\n    data-simply-field=\"muzeSolidViewerStatusStyle\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"data-muze-solid-viewer-state\"\n  >\n    <div class=\"solid-progress muze-solid-viewer-progress\" aria-hidden=\"true\">\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n    <p\n      class=\"solid-status muze-solid-viewer-status\"\n      data-simply-field=\"muzeSolidViewerLoadingStatus\"\n      data-simply-transform=\"escape_html\"\n      role=\"status\"\n    ></p>\n    <div\n      hidden\n      data-simply-field=\"muzeSolidViewerAlert\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden class\"\n    >\n      <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n        <use\n          data-simply-field=\"muzeSolidViewerAlertIcon\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"href\"\n        ></use>\n      </svg>\n      <div class=\"solid-alert-body\" role=\"status\">\n        <p\n          class=\"solid-alert-title\"\n          data-simply-field=\"muzeSolidViewerAlertTitle\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <p\n          class=\"solid-alert-text\"\n          data-simply-field=\"muzeSolidViewerStatus\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n      </div>\n      <div class=\"solid-alert-actions\">\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidViewerSignIn\"\n          data-simply-field=\"muzeSolidViewerSignIn\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n          hidden\n        >\n          Sign in\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button\"\n          data-simply-command=\"muzeSolidViewerTryAgain\"\n          data-simply-field=\"muzeSolidViewerRetry\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n          hidden\n        >\n          Try again\n        </button>\n        <button\n          type=\"button\"\n          class=\"solid-button solid-button-quiet\"\n          data-simply-command=\"muzeSolidViewerCopy\"\n          data-simply-field=\"muzeSolidViewerCopyAction\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n          hidden\n        >\n          Copy address\n        </button>\n      </div>\n    </div>\n    <div\n      class=\"solid-empty\"\n      hidden\n      data-simply-field=\"muzeSolidViewerMissing\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <p class=\"solid-empty-title\">nothing here</p>\n      <p\n        class=\"solid-empty-text\"\n        role=\"status\"\n        data-simply-field=\"muzeSolidViewerStatus\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <a\n        class=\"solid-button\"\n        data-simply-field=\"muzeSolidViewerFolder\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"href hidden\"\n        >Show folder</a\n      >\n    </div>\n  </div>\n  <div\n    class=\"muze-solid-viewer-surface\"\n    data-simply-field=\"muzeSolidViewerAppearance\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"style data-muze-solid-viewer-bounded data-muze-solid-viewer-fit\"\n  >\n    <pre\n      class=\"muze-solid-viewer-text\"\n      data-simply-field=\"muzeSolidViewerText\"\n      data-simply-transform=\"escape_html\"\n    ></pre>\n    <img\n      class=\"muze-solid-viewer-image\"\n      data-simply-field=\"muzeSolidViewerImage\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"src alt hidden\"\n      hidden\n    />\n    <nav\n      class=\"solid-command-bar solid-app-bar muze-solid-viewer-text-bar\"\n      aria-label=\"Text\"\n      data-simply-field=\"muzeSolidViewerTextBar\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    >\n      <button\n        type=\"button\"\n        class=\"solid-command\"\n        data-simply-command=\"muzeSolidViewerToggleWrap\"\n        data-simply-field=\"muzeSolidViewerWrapButton\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-pressed\"\n        aria-pressed=\"false\"\n      >\n        <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#corner-down-left\"></use>\n        </svg>\n        wrap\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-command\"\n        data-simply-command=\"muzeSolidViewerCopyText\"\n      >\n        <svg class=\"ds-icon ds-icon-feather solid-command-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#copy\"></use>\n        </svg>\n        copy\n      </button>\n    </nav>\n  </div>\n</div>\n";

var styles$1 = "@layer theme {\n  .muze-solid-viewer {\n    --muze-viewer-foreground: var(--ds-color);\n  }\n  .muze-solid-viewer-surface {\n    --muze-viewer-background: var(--ds-color-background);\n  }\n}\n@layer component {\n  .muze-solid-viewer {\n    color: var(--muze-viewer-foreground, CanvasText);\n    min-width: 0;\n  }\n  .muze-solid-viewer-text {\n    font-family: var(--muze-viewer-font, monospace);\n    font-size: var(--muze-viewer-font-size, 1rem);\n    line-height: var(--muze-viewer-line-height, 1.5);\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-viewer-image {\n    max-width: 100%;\n    height: auto;\n  }\n  /* The text scrolls inside the reader. Its app bar stays at the bottom. */\n  .muze-solid-viewer-surface:has(> .muze-solid-viewer-text-bar:not([hidden])) {\n    display: flex;\n    flex-direction: column;\n  }\n  .muze-solid-viewer-surface:has(> .muze-solid-viewer-text-bar:not([hidden]))\n    > .muze-solid-viewer-text {\n    flex: 1;\n    min-block-size: 0;\n    overflow: auto;\n  }\n  .muze-solid-viewer-surface:has(\n    .muze-solid-viewer-text-bar:not([hidden]) [aria-pressed=\"false\"]\n  ) > .muze-solid-viewer-text {\n    white-space: pre;\n  }\n  .muze-solid-viewer-open {\n    display: flex;\n    flex-wrap: wrap;\n    gap: 0.5rem;\n    align-items: end;\n    margin-block-end: 1rem;\n  }\n  .muze-solid-viewer-status {\n    margin: 0;\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-viewer-message[data-muze-solid-viewer-state='loading'] {\n    margin-block: 0.75rem;\n  }\n\n}\n\n@layer component {\n  .muze-solid-viewer,\n  .muze-solid-viewer-display {\n    height: 100%;\n  }\n  .muze-solid-viewer-surface {\n    color: var(--muze-viewer-hint-foreground, inherit);\n    background: var(--muze-viewer-hint-background, var(--muze-viewer-background));\n  }\n  .muze-solid-viewer-surface[data-muze-solid-viewer-bounded] {\n    height: 100%;\n    overflow: hidden;\n    display: flex;\n    flex-direction: column;\n  }\n  .muze-solid-viewer-surface[data-muze-solid-viewer-bounded]\n    > .muze-solid-viewer-text {\n    margin: 0;\n    flex: 0 0 auto;\n  }\n  .muze-solid-viewer-text:empty,\n  .muze-solid-viewer-status:empty {\n    display: none;\n  }\n  .muze-solid-viewer-surface[data-muze-solid-viewer-bounded]\n    > .muze-solid-viewer-image {\n    flex: 1;\n    min-height: 0;\n    width: 100%;\n    height: 100%;\n    object-fit: contain;\n  }\n  .muze-solid-text-input {\n    width: 100%;\n    min-height: 12rem;\n  }\n  .muze-solid-text-editor {\n    padding: 1rem;\n  }\n  @media (forced-colors: active) {\n    .muze-solid-viewer-surface {\n      color: CanvasText;\n      background: Canvas;\n    }\n  }\n}\n\n@layer component {\n  .muze-solid-viewer-surface[data-muze-solid-viewer-fit=\"cover\"] > .muze-solid-viewer-image { object-fit: cover; }\n}\n\n@layer page {\n  .swb-viewer {\n    --swb-main-display: flex;\n    --swb-main-bottom: 0px;\n    --swb-content-flex: 1;\n    --swb-content-min-height: 0;\n  }\n  .swb-viewer .swb-suite-main {\n    flex-direction: column;\n  }\n  .swb-viewer .swb-suite-header {\n    background: var(--swb-header-background, var(--solid-surface));\n  }\n  .swb-viewer:not(:has(.muze-solid-ui-embedded:not([hidden])))\n    .muze-solid-viewer,\n  .swb-viewer:not(:has(.muze-solid-ui-embedded:not([hidden])))\n    .muze-solid-viewer-display {\n    height: 100%;\n    min-block-size: 0;\n  }\n  .muze-solid-viewer-display {\n    display: flex;\n    flex-direction: column;\n  }\n  .muze-solid-viewer-surface {\n    flex: 1 1 auto;\n    min-block-size: 0;\n  }\n  .swb-viewer:not(:has(.muze-solid-ui-embedded:not([hidden])))\n    .muze-solid-viewer-surface {\n    margin-inline: calc(-1 * var(--swb-ui-space, 1rem));\n  }\n  @media (max-width: 720px) {\n    .swb-viewer:not(:has(.muze-solid-ui-embedded:not([hidden])))\n      .muze-solid-viewer-surface {\n      margin-inline: calc(-1 * var(--swb-ui-space-small, 0.5rem));\n    }\n  }\n  .muze-solid-viewer-location {\n    display: flex;\n    align-items: center;\n    flex-basis: 100%;\n    min-inline-size: 0;\n  }\n  .muze-solid-viewer-location:has(.muze-solid-viewer-pod > :empty),\n  .muze-solid-viewer-trail:not(:has(li)) {\n    display: none;\n  }\n  .muze-solid-viewer-pod {\n    flex: none;\n    max-inline-size: min(20ch, 40vw);\n    white-space: nowrap;\n  }\n  .muze-solid-viewer-trail {\n    display: flex;\n    flex: 1;\n    align-items: center;\n  }\n  .muze-solid-viewer-trail > ol {\n    flex: 1;\n    min-inline-size: 0;\n  }\n  .muze-solid-viewer-actions {\n    margin-block-end: var(--solid-gap);\n  }\n  .swb-viewer .swb-header-title {\n    overflow-wrap: anywhere;\n    padding-inline: 0;\n  }\n  @media (max-width: 720px) {\n    .swb-viewer .swb-suite-header {\n      padding-block-start: 3.5rem;\n      padding-inline-end: var(--solid-inset);\n    }\n  }\n  .muze-solid-viewer-message:not([data-muze-solid-viewer-state='loading'])\n    > .muze-solid-viewer-progress {\n    display: none;\n  }\n  .muze-solid-viewer-surface:not([data-muze-solid-viewer-bounded])\n    > .muze-solid-viewer-text {\n    margin: 0;\n    padding: 1rem var(--solid-inset, 1rem);\n  }\n}\n";

const muzeSolidViewer = {
  templates: { 'muze-solid-viewer': template$2 },
  styles: {
    'muze-solid-viewer': styles$1,
    'solid-scrollable-breadcrumbs': breadcrumbs
  },
  events: {
    muzeSolidViewerLeave: {
      target: 'window',
      type: 'pagehide',
      action: 'muzeSolidViewerRelease'
    }
  },
  commands: {
    muzeSolidViewerToggleWrap() {
      const wasPressed = this.data.muzeSolidViewerWrapButton['aria-pressed'];
      const wrap = wasPressed !== 'true';
      this.data.muzeSolidViewerWrapButton = { 'aria-pressed': String(wrap) };
      try {
        localStorage.setItem('solid-viewer.text-wrap', wrap ? 'on' : 'off');
      }
      catch {
        // With storage disabled the button still works for this view.
      }
    },
    async muzeSolidViewerCopyText() {
      const host = this.runtime.host;
      try {
        await navigator.clipboard.writeText(this.data.muzeSolidViewerText);
        host.notify('Text copied.');
      }
      catch {
        host.notify('Select the text and copy it instead.', {
          title: 'Could not copy text'
        });
      }
    },
    muzeSolidViewerOpen(form) {
      return this.runtime.host.run(() =>
        this.actions.muzeSolidViewerLoad(form.elements.resource.value, {
          recoverInPage: true
        })
      );
    },
    async muzeSolidViewerOpenAnother(button) {
      button.closest('[popover]')?.hidePopover();
      this.data.muzeSolidViewerStandalone = { hidden: null };
      await this.binding.whenIdle();
      this.container.querySelector('[name="resource"]').focus();
    },
    muzeSolidViewerSignIn() {
      return this.runtime.host.view.commands.call('connectDialog');
    },
    async muzeSolidViewerCopy(button) {
      button.closest('[popover]')?.hidePopover();
      const address = this.runtime.requestedResource;
      try {
        await navigator.clipboard.writeText(address);
        this.runtime.host.notify(address, { title: 'Address copied' });
      }
      catch {
        window.prompt('Copy this address', address);
      }
    },
    muzeSolidViewerDownload() {
      return this.runtime.host.run(async () => {
        const url = this.runtime.requestedResource;
        const session = this.runtime.host.session;
        const client = session?.client ||
          this.api.createSolidMetroClient(url, { oidc: false, oldm: false });
        const read = async () => this.api.requireOk(
          await client.get(url, { headers: { Accept: '*/*' } })
        );
        const response = session ? await session.perform(read) : await read();
        const objectUrl = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = this.runtime.requestedName;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      });
    },
    muzeSolidViewerTryAgain() {
      return this.runtime.host.run(() =>
        this.actions.muzeSolidViewerLoad(this.runtime.requestedResource, {
          recoverInPage: true
        })
      );
    }
  },
  actions: {
    async muzeSolidViewerInitialize() {
      try {
        const wrap = localStorage.getItem('solid-viewer.text-wrap') === 'on';
        this.data.muzeSolidViewerWrapButton = { 'aria-pressed': String(wrap) };
      }
      catch {
        // An embedded viewer may have no access to device storage.
      }
      this.runtime.loadGeneration = 0;
      this.eventBindings.start();
      const host = this.runtime.host;
      host.manage({
        capabilities: [
          this.api.viewResourceCapability,
          this.api.viewTextCapability,
          this.api.createTextCapability,
          this.api.editTextCapability
        ],
        canClose: () => ({
          allowed:
            !this.runtime.textDirty &&
            (!this.runtime.cobaltActive ||
              (!this.runtime.cobaltEditor?.isComposing() &&
                this.runtime.cobaltRevision ===
                  this.runtime.cobaltAcknowledged))
        }),
        onRequest: (request) => this.actions.muzeSolidViewerRequest(request),
        onCancel: () => {
          this.runtime.loadGeneration += 1;
        },
        onView: (input) => this.actions.muzeSolidViewerOperation(input)
      });
      host.onConnect = async () => {
        const resource =
          this.runtime.requestedResource || this.data.muzeSolidViewerResource;
        if (!host.task && resource) {
          await this.actions.muzeSolidViewerLoad(resource, {
            recoverInPage: true
          });
        }
      };
      await host.ready;
      if (!host.task && host.launch?.resource) {
        await host.run(() =>
          this.actions.muzeSolidViewerLoad(host.launch.resource, {
            recoverInPage: true
          })
        );
      }
    },
    async muzeSolidViewerRequest({ id, input, capability, requester }) {
      try {
        if (
          input?.surface === 'slide-text' &&
          [this.api.editTextCapability, this.api.viewTextCapability].includes(
            capability
          )
        ) {
          this.api.viewPresentation(input.presentation);
          const result = await this.actions.muzeSolidCobaltOpen(
            input,
            requester
          );
          await this.runtime.host.managed.respond(id, { result });
          return;
        }
        if (
          [this.api.createTextCapability, this.api.editTextCapability].includes(
            capability
          )
        ) {
          await this.actions.muzeSolidTextOpen({ id, input, requester });
          return;
        }
        if (
          input.version !== 1 ||
          !['direct', 'host-draft'].includes(input.access) ||
          typeof input.generation !== 'string'
        ) {
          throw new Error('viewer: Unsupported embedded view contract.');
        }
        this.runtime.viewGeneration = input.generation;
        this.runtime.appearanceRevision = -1;
        this.actions.muzeSolidViewerContext({ ...input, revision: 0 });
        if (capability === this.api.viewTextCapability) {
          const draft = this.api.textDraft(input);
          this.data.muzeSolidViewerText = draft.text;
          this.runtime.hasTextPreview = true;
          this.actions.muzeSolidViewerUpdateTextBar();
          this.data.muzeSolidViewerStatus = '';
          this.data.muzeSolidViewerImage = { hidden: '' };
          await this.actions.muzeSolidViewerContentReady(draft.text, '');
        }
        else {
          if (input.access !== 'direct') {
            throw new Error('viewer: Resource viewing requires direct access.');
          }
          this.runtime.expectedKind = input.contentKind;
          await this.actions.muzeSolidViewerLoad(input.resource);
        }
        await this.runtime.host.managed.respond(id, {
          result: {
            version: 1,
            generation: input.generation,
            ready: true,
            presentation:
              this.runtime.presentation.interaction +
              '-' +
              this.runtime.presentation.geometry,
            appearance: [
              'font',
              'fontSize',
              'lineHeight',
              'foreground',
              'background'
            ],
            limitations: [
              'Forced colours follow accessibility preferences.',
              'Image pixels retain their original appearance.'
            ],
            constraints: {
              minWidth: 0,
              minHeight: 0,
              overflow:
                this.runtime.presentation.geometry === 'bounded'
                  ? 'reject'
                  : 'scroll'
            }
          }
        });
      }
      catch (error) {
        this.data.muzeSolidViewerStatus = error.message;
        if (this.runtime.host.managed.incoming.has(id)) {
          await this.runtime.host.managed.respond(id, {
            error: {
              code: error.status === 403 ? 'denied' : 'unsupported',
              message: error.status === 403
                ? this.data.muzeSolidViewerStatus
                : error.message
            }
          });
        }
      }
    },
    muzeSolidViewerUpdateTextBar() {
      const presentation = this.runtime.presentation;
      const reading = !this.runtime.host.task ||
        (presentation?.interaction === 'interactive' &&
          presentation.geometry === 'scroll');
      this.data.muzeSolidViewerTextBar = {
        hidden: reading && this.runtime.hasTextPreview ? null : ''
      };
    },
    muzeSolidViewerContext(input) {
      const appearance = this.api.viewAppearance(input.appearance);
      const presentation = this.api.viewPresentation(input.presentation);
      if (!Number.isSafeInteger(input.revision) || input.revision < 0) {
        throw new Error('viewer: Invalid appearance revision.');
      }
      if (input.revision <= this.runtime.appearanceRevision) {
        return;
      }
      this.runtime.appearanceRevision = input.revision;
      this.runtime.presentation = presentation;
      this.actions.muzeSolidViewerUpdateTextBar();
      // Complete hint sets: omission restores local defaults. Keep user scaling
      // and accessible minimums; forced colours remain controlled by the user.
      this.data.muzeSolidViewerAppearance = {
        'data-muze-solid-viewer-fit': presentation.fit || null,
        'data-muze-solid-viewer-bounded':
          presentation.geometry === 'bounded' ? '' : null,
        style:
          '--muze-viewer-font:' +
          (appearance.font || 'monospace') +
          ';' +
          '--muze-viewer-font-size:' +
          Math.max(16, appearance.fontSize || 16) / 16 +
          'rem;' +
          '--muze-viewer-line-height:' +
          Math.max(1.5, appearance.lineHeight || 1.5) +
          ';' +
          '--muze-viewer-hint-foreground:' +
          (appearance.foreground || 'inherit') +
          ';' +
          '--muze-viewer-hint-background:' +
          (appearance.background || 'var(--muze-viewer-background)') +
          ';'
      };
    },
    async muzeSolidViewerOperation(input) {
      if (this.runtime.cobaltActive) {
        return this.actions.muzeSolidCobaltOperation(input);
      }
      if (input?.generation !== this.runtime.viewGeneration) {
        throw new Error('viewer: Retired view generation.');
      }
      if (input.operation === 'prepare') {
        this.runtime.frozen = true;
        this.runtime.loadGeneration += 1;
        return { allowed: true, frozen: true };
      }
      if (this.runtime.frozen) {
        throw new Error('viewer: This view is prepared for removal.');
      }
      if (input.operation === 'update') {
        this.actions.muzeSolidViewerContext(input);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await this.actions.muzeSolidViewerContentReady(
          this.data.muzeSolidViewerText,
          this.runtime.imageUrl || ''
        );
        return { revision: this.runtime.appearanceRevision };
      }
      if (input.operation === 'refresh') {
        if (!this.data.muzeSolidViewerResource) {
          return { ready: true };
        }
        await this.actions.muzeSolidViewerLoad(
          this.data.muzeSolidViewerResource
        );
        return { ready: true };
      }
      throw new Error('viewer: Unsupported lifecycle operation.');
    },
    async muzeSolidViewerLoad(resource, { recoverInPage = false } = {}) {
      if (this.runtime.frozen) {
        throw new Error('viewer: This view is prepared for removal.');
      }
      const url = this.api.httpUrl(resource);
      const resourceUrl = new URL(url);
      let name = resourceUrl.pathname.replace(/\/$/, '').split('/').pop();
      try {
        name = decodeURIComponent(name);
      }
      catch {
        // A malformed escape should not prevent opening the resource.
      }
      document.title = name || resourceUrl.host || 'Resource Viewer';
      const generation = ++this.runtime.loadGeneration;
      this.runtime.requestedResource = url;
      const host = this.runtime.host;
      this.runtime.requestedName = name || resourceUrl.hostname;
      if (!host.task) {
        await this.actions.muzeSolidViewerResourceActions(
          url,
          this.runtime.requestedName
        );
      }
      const client =
        host.session?.client ||
        this.api.createSolidMetroClient(url, { oidc: false, oldm: false });
      this.actions.muzeSolidViewerSetStatus(
        'loading', 'Loading ' + this.runtime.requestedName + '…'
      );
      let reading = true;
      try {
        // The Viewer shows text and images. Asking for a PDF in those
        // formats makes a Pod try to convert it (Community Solid Server
        // answers 501), so offer the PDF app and Download without reading.
        if (new URL(url).pathname.toLowerCase().endsWith('.pdf')) {
          const error = new Error(
            'viewer: The Viewer cannot show PDF files. ' +
              'Open it in another app or download it.'
          );
          error.code = 'unsupported_format';
          throw error;
        }
        const read = async () =>
          this.api.requireOk(
            await client.get(url, {
              headers: {
                // Rank HTML below other text: a Pod with its own HTML
                // interface (such as SolidOS) sends that interface instead of
                // the file when HTML is as welcome as the file's own type.
                // An HTML file still arrives, as its only representation.
                Accept: new URL(url).pathname.toLowerCase().endsWith('.ttl')
                  ? 'text/turtle'
                  : 'text/*,text/html;q=0.1,' +
                    'image/png,image/jpeg,image/gif,image/webp'
              }
            })
          );
        const response = host.session
          ? await host.session.perform(read)
          : await read();
        reading = false;
        const type = response.headers
          .get('content-type')
          ?.split(';')[0]
          .trim()
          .toLowerCase();
        if (
          this.runtime.expectedKind === 'image' &&
          !type?.startsWith('image/')
        ) {
          throw new Error('viewer: Select an image resource for this region.');
        }
        let text = '';
        let image = '';
        if (type?.startsWith('text/')) {
          text = await response.text();
        }
        else if (
          ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(type)
        ) {
          const blob = await response.blob();
          const decoded = await createImageBitmap(blob);
          decoded.close();
          image = URL.createObjectURL(blob);
        }
        else {
          const error = new Error(
            'viewer: This resource format is unsupported. ' +
              'Use another viewer or download it.'
          );
          error.code = 'unsupported_format';
          throw error;
        }
        if (generation !== this.runtime.loadGeneration) {
          if (image) {
            URL.revokeObjectURL(image);
          }
          throw new Error('viewer: Loading was superseded.');
        }
        this.actions.muzeSolidViewerRelease();
        this.runtime.imageUrl = image;
        this.data.muzeSolidViewerResource = url;
        this.data.muzeSolidViewerText = text;
        this.runtime.hasTextPreview = type.startsWith('text/');
        this.actions.muzeSolidViewerUpdateTextBar();
        this.data.muzeSolidViewerImage = {
          src: image || null,
          alt: 'Image from ' + url,
          hidden: image ? null : ''
        };
        await this.actions.muzeSolidViewerContentReady(text, image);
        if (generation === this.runtime.loadGeneration) {
          this.runtime.loadedResource = url;
          this.actions.muzeSolidViewerSetStatus('ready', '');
        }
      }
      catch (error) {
        if (generation === this.runtime.loadGeneration) {
          let state = 'failed';
          let message = error.message;
          let unsupported = error.code === 'unsupported_format';
          if (unsupported) {
            message = this.api.readableErrorMessage(error);
          }
          else if ([406, 501].includes(error.status)) {
            // RFC 9110 §15.5.7: 406 means the Pod has no version of this
            // file in a format the Viewer accepts. Community Solid Server
            // answers 501 when it cannot convert the file.
            unsupported = true;
            message = 'The Viewer cannot show this kind of file. ' +
              'Open it in another app or download it.';
          }
          else if (error.status === 403) {
            state = 'blocked';
            message = 'You do not have access to view this file.';
          }
          else if (error.status === 404) {
            state = 'missing';
            message = 'This file could not be found at that address.';
          }
          else if (error.status === 401 || error.code === 'sign_in_required') {
            state = 'sign-in';
            message = 'Sign in to view this file, then try again.';
          }
          else if ([502, 503, 504].includes(error.status) ||
            error.code === 'network' || !navigator.onLine ||
            (reading && error instanceof TypeError)) {
            state = 'unavailable';
            message = 'Try again when the storage becomes available.';
          }
          const hasRecovery = state !== 'failed' || unsupported;
          if (recoverInPage && !hasRecovery) {
            this.actions.muzeSolidViewerSetStatus('empty', '');
          }
          else {
            if (this.runtime.loadedResource) {
              message += ' Previously loaded content is retained.';
            }
            this.actions.muzeSolidViewerSetStatus(state, message);
            if (recoverInPage) {
              return;
            }
          }
        }
        throw error;
      }
    },
    async muzeSolidViewerResourceActions(url, name) {
      const host = this.runtime.host;
      const webId = host.selectedWebId;
      const folder = new URL(this.api.parentContainer(url));
      host.view.data.muzeSolidUiTitle = name;
      const filesUrl = new URL('../files/', location.href).href;
      host.view.data.muzeSolidViewerPodName = folder.host;
      host.view.data.muzeSolidViewerPod = {
        'aria-current': folder.pathname === '/' ? 'location' : null
      };
      const crumbs = [];
      const place = new URL(folder.origin);
      const segments = folder.pathname === '/'
        ? [] : folder.pathname.slice(1, -1).split('/');
      for (const segment of segments) {
        place.pathname += segment + '/';
        if (!segment && place.href !== folder.href) {
          continue;
        }
        let label = segment || folder.host;
        try {
          label = decodeURIComponent(label);
        }
        catch {
          // Keep the original label when an address has an invalid escape.
        }
        crumbs.push({
          label,
          link: {
            href: this.api.launchUrl(filesUrl, { webId, resource: place.href }),
            'aria-current': place.href === folder.href ? 'location' : null
          }
        });
      }
      host.view.data.muzeSolidViewerBreadcrumbs = crumbs;
      this.data.muzeSolidViewerResource = url;
      this.data.muzeSolidViewerStandalone = { hidden: '' };
      this.data.muzeSolidViewerFolder = {
        href: this.api.launchUrl(filesUrl, {
          webId, resource: folder.href
        }),
        hidden: null
      };
      const pdf = new URL(url).pathname.toLowerCase().endsWith('.pdf');
      const app = pdf
        ? host.preferences.pdfViewProvider?.url || new URL('../documents/', location.href).href
        : host.preferences.viewProvider?.url;
      const destination = app && new URL(app);
      const canOpen = destination && (destination.origin !== location.origin ||
        destination.pathname !== location.pathname);
      this.data.muzeSolidViewerOpenLabel = canOpen
        ? (pdf && !host.preferences.pdfViewProvider ? 'Open in Documents' : 'Open in app')
        : '';
      this.data.muzeSolidViewerOpenLink = {
        href: canOpen ? this.api.launchUrl(app, { webId, resource: url }) : null,
        hidden: canOpen ? null : ''
      };
      this.data.muzeSolidViewerDownloadButton = {
        class: canOpen ? 'solid-button' : 'solid-button solid-button-primary'
      };
      await host.view.binding.whenIdle();
      host.view.container.querySelector(
        '.muze-solid-viewer-trail [aria-current="location"]'
      )?.scrollIntoView({ block: 'nearest', inline: 'end' });
    },
    muzeSolidViewerSetStatus(state, message) {
      const standalone = !this.runtime.host.task;
      this.data.muzeSolidViewerStatusStyle = {
        'data-muze-solid-viewer-state': state
      };
      this.data.muzeSolidViewerStatus = message;
      this.data.muzeSolidViewerLoadingStatus = state === 'loading' ? message : '';
      this.data.muzeSolidViewerActions = {
        hidden: standalone && ['ready', 'failed'].includes(state) ? null : ''
      };
      this.data.muzeSolidViewerMissing = { hidden: state === 'missing' ? null : '' };
      this.data.muzeSolidViewerStandalone = {
        hidden: standalone && !['ready', 'loading'].includes(state) ? null : ''
      };
      const resource = this.runtime.requestedResource;
      const alerts = {
        blocked: ['lock', 'You do not have access to this file', 'warning'],
        unavailable: ['cloud-off', new URL(resource).host + ' does not answer', 'warning'],
        'sign-in': ['user', 'Sign in required', 'warning'],
        failed: ['alert-circle', 'The file could not open', 'error']
      };
      const alert = alerts[state];
      if (alert) {
        const [icon, title, variant] = alert;
        this.data.muzeSolidViewerAlertTitle = title;
        this.data.muzeSolidViewerAlertIcon = { href: '../assets/feather-icons.svg#' + icon };
        this.data.muzeSolidViewerAlert = { hidden: null, class: 'solid-alert solid-alert-' + variant };
      }
      else {
        this.data.muzeSolidViewerAlert = { hidden: '' };
      }
      this.data.muzeSolidViewerRetry = {
        hidden: standalone && ['failed', 'unavailable'].includes(state) ? null : ''
      };
      this.data.muzeSolidViewerSignIn = {
        hidden: standalone && state === 'sign-in' ? null : ''
      };
      this.data.muzeSolidViewerCopyAction = { hidden: standalone && alert ? null : '' };
    },
    muzeSolidViewerContentReady(text, image) {
      // Ready means the bound content is usable, including decoded images.
      // Observe SimplyFlow's output; do not render content ourselves.
      return new Promise((resolve, reject) => {
        let checking = false;
        const finish = (error) => {
          clearTimeout(timer);
          observer.disconnect();
          if (error) {
            reject(error);
          }
          else {
            resolve();
          }
        };
        const check = async () => {
          const picture = this.container.querySelector(
            '.muze-solid-viewer-image'
          );
          const content = this.container.querySelector(
            '.muze-solid-viewer-text'
          );
          if (
            checking ||
            content.textContent !== text ||
            (image && picture.getAttribute('src') !== image)
          ) {
            return;
          }
          checking = true;
          try {
            if (image) {
              await picture.decode();
            }
            if (this.runtime.presentation?.geometry === 'bounded' && !image) {
              const surface = this.container.querySelector(
                '.muze-solid-viewer-surface'
              );
              if (
                content.scrollHeight > surface.clientHeight + 1 ||
                content.scrollWidth > surface.clientWidth + 1
              ) {
                throw new Error(
                  'viewer: This text does not fit the region. Shorten it or use a larger region.'
                );
              }
            }
            finish();
          }
          catch (error) {
            finish(error);
          }
        };
        const observer = new MutationObserver(check);
        observer.observe(this.container, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['src']
        });
        const timer = setTimeout(
          () =>
            finish(
              new Error('viewer: Content did not become usable. Retry loading.')
            ),
          8000
        );
        check();
      });
    },
    muzeSolidViewerRelease() {
      if (this.runtime.imageUrl) {
        URL.revokeObjectURL(this.runtime.imageUrl);
        this.runtime.imageUrl = '';
      }
    }
  }
};

var template$1 = "<section\n  class=\"muze-solid-text-editor\"\n  hidden\n  data-simply-field=\"muzeSolidTextVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden\"\n>\n  <h2\n    data-simply-field=\"muzeSolidTextTitle\"\n    data-simply-transform=\"escape_html\"\n  ></h2>\n  <label class=\"solid-label\"\n    >Text\n    <textarea\n      class=\"solid-control solid-textarea muze-solid-text-input\"\n      rows=\"10\"\n      data-simply-field=\"muzeSolidTextDraft\"\n      data-simply-transform=\"escape_html\"\n    ></textarea>\n  </label>\n  <p\n    role=\"status\"\n    data-simply-field=\"muzeSolidTextStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n  <button\n    type=\"button\"\n    class=\"solid-button ds-button\"\n    data-simply-command=\"muzeSolidTextApply\"\n  >\n    Use text\n  </button>\n  <button\n    type=\"button\"\n    class=\"solid-button ds-button\"\n    data-simply-command=\"muzeSolidTextCancel\"\n  >\n    Cancel\n  </button>\n</section>\n";

const muzeSolidTextEditor = {
  templates: { 'muze-solid-text-editor': template$1 },
  events: {
    muzeSolidTextInput: {
      target() {
        return this.container;
      },
      type: 'input',
      action: 'muzeSolidTextChanged'
    }
  },
  commands: {
    muzeSolidTextNew() {
      return this.runtime.host.run(() =>
        this.actions.muzeSolidTextOpen({
          input: {
            version: 1,
            access: 'host-draft',
            id: 'standalone',
            text: ''
          }
        })
      );
    },
    muzeSolidTextApply() {
      return this.runtime.host.run(this.actions.muzeSolidTextApply);
    },
    muzeSolidTextCancel() {
      return this.runtime.host.run(this.actions.muzeSolidTextCancel);
    }
  },
  actions: {
    async muzeSolidTextOpen({ id, input, requester }) {
      const draft = this.api.textDraft(input);
      this.runtime.textRequest = id || null;
      this.runtime.textInput = draft;
      this.runtime.textSource = this.api.local.indexedDB(
        'solid-viewer-text-drafts',
        {
          key: [
            this.runtime.host.selectedWebId || 'anonymous',
            requester?.origin || location.origin,
            draft.id
          ].join('\n')
        }
      );
      const state = new this.api.AppState();
      state.restore({
        turtle:
          (await this.runtime.textSource.load()) ||
          new this.api.AppState().snapshot().turtle
      });
      const recovered = state.read(this.api.apps + 'textDraft');
      const hasDraft = state.read(this.api.apps + 'hasTextDraft') === 'true';
      const base = state.read(this.api.apps + 'textBase');
      this.runtime.textState = state;
      this.data.muzeSolidTextDraft = hasDraft ? recovered : draft.text;
      this.runtime.textDirty = hasDraft && recovered !== draft.text;
      this.data.muzeSolidTextTitle = id ? 'Edit text' : 'Write text';
      this.data.muzeSolidTextStatus = hasDraft
        ? base === draft.text
          ? 'Recovered your local draft.'
          : 'Recovered an older draft. Review it before using it with the current deck.'
        : 'Text stays in this editor until you choose Use text.';
      this.data.muzeSolidTextVisibility = { hidden: null };
      this.data.muzeSolidViewerDisplay = { hidden: '' };
      this.runtime.textPending = Promise.resolve();
    },
    muzeSolidTextChanged(event) {
      if (!event.target.classList.contains('muze-solid-text-input')) {
        return;
      }
      this.data.muzeSolidTextDraft = event.target.value;
      this.runtime.textDirty =
        event.target.value !== this.runtime.textInput.text;
      this.runtime.textState.set(this.api.apps + 'hasTextDraft', 'true');
      this.runtime.textState.set(
        this.api.apps + 'textDraft',
        event.target.value
      );
      this.runtime.textState.set(
        this.api.apps + 'textBase',
        this.runtime.textInput.text
      );
      const turtle = this.runtime.textState.snapshot().turtle;
      this.runtime.textPending = this.runtime.textPending
        .catch(() => {})
        .then(() => this.runtime.textSource.save(turtle));
      this.runtime.textPending
        .then(() => {
          this.data.muzeSolidTextStatus =
            'Draft saved on this device. Choose Use text to update the deck.';
        })
        .catch((error) => {
          this.data.muzeSolidTextStatus = error.message;
        });
    },
    async muzeSolidTextApply() {
      await this.runtime.textPending;
      const text = this.data.muzeSolidTextDraft;
      const wasDirty = this.runtime.textDirty;
      this.runtime.textDirty = false;
      if (this.runtime.textRequest) {
        try {
          await this.runtime.host.managed.respond(this.runtime.textRequest, {
            result: { version: 1, id: this.runtime.textInput.id, text }
          });
        }
        catch (error) {
          this.runtime.textDirty = wasDirty;
          throw error;
        }
      }
      else {
        this.data.muzeSolidViewerText = text;
        this.data.muzeSolidViewerImage = { hidden: '' };
        this.data.muzeSolidViewerStatus = '';
        this.data.muzeSolidViewerDisplay = { hidden: null };
      }
      this.runtime.textDirty = false;
      this.runtime.textRequest = null;
      this.data.muzeSolidTextVisibility = { hidden: '' };
      // Keep the provider's recoverable draft until the next explicit session;
      // a reply alone does not prove the caller durably saved it.
    },
    async muzeSolidTextCancel() {
      await this.runtime.textPending;
      this.runtime.textDirty = false;
      await this.runtime.textSource.save(
        new this.api.AppState().snapshot().turtle
      );
      if (this.runtime.textRequest) {
        await this.runtime.host.managed.respond(this.runtime.textRequest, {
          error: { code: 'cancelled', message: 'Text editing cancelled.' }
        });
      }
      this.runtime.textRequest = null;
      this.data.muzeSolidTextVisibility = { hidden: '' };
      this.data.muzeSolidViewerDisplay = { hidden: null };
    }
  }
};

var template = "<section\n  class=\"muze-solid-cobalt\"\n  hidden\n  data-simply-field=\"muzeSolidCobaltVisibility\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"hidden data-readonly\"\n>\n  <div\n    class=\"muze-solid-cobalt-edit\"\n    role=\"textbox\"\n    aria-label=\"Slide text\"\n    aria-multiline=\"true\"\n    spellcheck=\"true\"\n  ></div>\n  <div\n    class=\"muze-solid-cobalt-read\"\n    data-simply-field=\"muzeSolidCobaltFragment\"\n    data-simply-transform=\"muzeSolidCobaltRender\"\n  ></div>\n  <div\n    class=\"muze-solid-cobalt-tools\"\n    data-simply-field=\"muzeSolidCobaltTools\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden style data-docked\"\n  >\n    <div\n      class=\"solid-toolbar\"\n      role=\"group\"\n      aria-label=\"Text formatting\"\n    >\n      <button\n        type=\"button\"\n        class=\"solid-tool solid-tool-stacked\"\n        data-simply-command=\"muzeSolidCobaltFormat\"\n        data-simply-value=\"strong\"\n        data-simply-field=\"muzeSolidCobaltBold\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-pressed\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#bold\"></use></svg\n        >Bold\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-tool solid-tool-stacked\"\n        data-simply-command=\"muzeSolidCobaltFormat\"\n        data-simply-value=\"em\"\n        data-simply-field=\"muzeSolidCobaltItalic\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"aria-pressed\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#italic\"></use></svg\n        >Italic\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-tool solid-tool-stacked\"\n        data-simply-command=\"muzeSolidCobaltLink\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#link\"></use></svg\n        >Link\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-tool solid-tool-stacked\"\n        data-simply-command=\"muzeSolidCobaltDock\"\n      >\n        <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#layout\"></use>\n        </svg>\n        <span\n          data-simply-field=\"muzeSolidCobaltDockLabel\"\n          data-simply-transform=\"escape_html\"\n          >Dock</span\n        >\n      </button>\n    </div>\n    <form\n      class=\"muze-solid-cobalt-link\"\n      data-simply-command=\"muzeSolidCobaltApplyLink\"\n      hidden\n      data-simply-field=\"muzeSolidCobaltLinkPanel\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <label class=\"solid-label\"\n        >Link address<input\n          class=\"solid-control\"\n          type=\"url\"\n          name=\"href\"\n          required\n          placeholder=\"https://…\"\n      /></label>\n      <button class=\"solid-tool\" type=\"submit\">Apply</button>\n      <button\n        class=\"solid-tool\"\n        type=\"button\"\n        data-simply-command=\"muzeSolidCobaltUnlink\"\n      >\n        Remove link\n      </button>\n    </form>\n  </div>\n  <button\n    class=\"solid-tool muze-solid-cobalt-open-tools\"\n    data-simply-command=\"muzeSolidCobaltTools\"\n    aria-label=\"Text tools (Ctrl+Space)\"\n    title=\"Text tools (Ctrl+Space)\"\n  >\n    <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n      <use href=\"../assets/feather-icons.svg#type\"></use>\n    </svg>\n  </button>\n  <p\n    class=\"muze-solid-cobalt-status\"\n    role=\"status\"\n    data-simply-field=\"muzeSolidCobaltStatus\"\n    data-simply-transform=\"escape_html\"\n  ></p>\n</section>\n";

var styles = "@layer component {\n  .muze-solid-cobalt {\n    position: absolute;\n    inset: 0;\n    display: grid;\n    align-items: center;\n    padding: 8%;\n    box-sizing: border-box;\n    background: transparent;\n    color: white;\n  }\n  .muze-solid-cobalt-edit,\n  .muze-solid-cobalt-read {\n    font-family: system-ui;\n    font-weight: 500;\n    line-height: 1.25;\n    font-size: 5vw;\n    text-align: center;\n    padding-block: 0.125em;\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n    text-shadow: 0 2px 8px #0009;\n    min-width: 0;\n    max-height: calc(100vh - 16vw);\n    box-sizing: border-box;\n    overflow: auto;\n    outline-offset: 8px;\n  }\n  .muze-solid-cobalt-edit:empty::before {\n    content: 'Click to add text';\n    opacity: 0.65;\n  }\n  .muze-solid-cobalt-edit:focus-visible {\n    outline: 1px dashed currentColor;\n  }\n  .muze-solid-cobalt-read {\n    display: none;\n  }\n  .muze-solid-cobalt[data-readonly] > .muze-solid-cobalt-edit,\n  .muze-solid-cobalt[data-readonly] > .muze-solid-cobalt-tools,\n  .muze-solid-cobalt[data-readonly] > .muze-solid-cobalt-open-tools,\n  .muze-solid-cobalt[data-readonly] > .muze-solid-cobalt-status {\n    display: none;\n  }\n  .muze-solid-cobalt[data-readonly] > .muze-solid-cobalt-read {\n    display: block;\n  }\n  .muze-solid-cobalt-tools {\n    position: fixed;\n    z-index: 5;\n    max-width: calc(100% - 16px);\n    max-height: calc(100dvh - 16px);\n    overflow: auto;\n    box-shadow: var(--solid-elevation, 0 3px 12px #0005);\n    color: CanvasText;\n    background: Canvas;\n    font-size: 1rem;\n  }\n  .muze-solid-cobalt-tools[data-docked] {\n    inset: 0 0 auto;\n    max-width: 100%;\n    box-shadow: none;\n  }\n  .muze-solid-cobalt-link {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: end;\n    padding: 8px;\n    gap: 4px;\n  }\n  .muze-solid-cobalt-link input {\n    width: 12em;\n    max-width: 100%;\n    font: inherit;\n  }\n  .muze-solid-cobalt-link label {\n    min-width: 0;\n    margin: 0;\n  }\n  .muze-solid-cobalt-open-tools {\n    position: absolute;\n    top: 4px;\n    left: 4px;\n  }\n  .muze-solid-cobalt-status {\n    position: absolute;\n    bottom: 0;\n    left: 0;\n    right: 0;\n    margin: 0;\n    background: Canvas;\n    color: CanvasText;\n    font-size: 0.875rem;\n  }\n  .muze-solid-cobalt-status:empty {\n    display: none;\n  }\n  @media (forced-colors: active) {\n    .muze-solid-cobalt {\n      background: Canvas;\n      color: CanvasText;\n    }\n    .muze-solid-cobalt-edit,\n    .muze-solid-cobalt-read {\n      text-shadow: none;\n    }\n  }\n}\n@layer page {\n  html:has(.muze-solid-cobalt:not([hidden])),\n  body:has(.muze-solid-cobalt:not([hidden])) {\n    background: transparent;\n  }\n  .muze-solid-viewer:has(.muze-solid-cobalt:not([hidden])) {\n    background: transparent;\n  }\n}\n";

const muzeSolidCobaltEditor = {
  templates: { 'muze-solid-cobalt-editor': template },
  styles: { 'muze-solid-cobalt-editor': styles },
  components: { solidToolbar },
  transformers: {
    muzeSolidCobaltRender(context, next) {
      context.value = {
        innerHTML: render(
          validateFragment(context.value || { text: '', annotations: [] })
        )
      };
      return next(context);
    }
  },
  events: {
    muzeSolidCobaltSelection: {
      target() {
        return document;
      },
      type: 'selectionchange',
      action: 'muzeSolidCobaltSelection'
    },
    muzeSolidCobaltViewport: {
      subscribe(notify) {
        window.addEventListener('resize', notify);
        window.visualViewport?.addEventListener('resize', notify);
        window.visualViewport?.addEventListener('scroll', notify);
        return () => {
          window.removeEventListener('resize', notify);
          window.visualViewport?.removeEventListener('resize', notify);
          window.visualViewport?.removeEventListener('scroll', notify);
        };
      },
      action: 'muzeSolidCobaltPosition'
    },
    muzeSolidCobaltGuard: {
      subscribe(notify) {
        for (const type of ['keydown', 'paste', 'pointerdown', 'click']) {
          this.container.addEventListener(type, notify, true);
        }
        return () => {
          for (const type of ['keydown', 'paste', 'pointerdown', 'click']) {
            this.container.removeEventListener(type, notify, true);
          }
        };
      },
      action: 'muzeSolidCobaltGuard'
    }
  },
  commands: {
    muzeSolidCobaltTools() {
      this.runtime.cobaltToolsRequested = true;
      this.runtime.cobaltDismissedRange = '';
      this.actions.muzeSolidCobaltSelection();
    },
    muzeSolidCobaltFormat(_element, command) {
      const editor = this.runtime.cobaltEditor;
      const range = this.runtime.cobaltRange;
      if (!range || range.start === range.end) {
        this.data.muzeSolidCobaltStatus = 'Select text to format it.';
        return;
      }
      editor.focus(range.start, range.end);
      editor.applyCommand(
        command,
        range,
        !editor.getCommandState(command, range.start)
      );
      this.actions.muzeSolidCobaltSelection();
    },
    muzeSolidCobaltDock() {
      this.runtime.cobaltDocked = !this.runtime.cobaltDocked;
      this.runtime.cobaltToolsRequested = true;
      this.data.muzeSolidCobaltDockLabel = this.runtime.cobaltDocked
        ? 'Float'
        : 'Dock';
      this.actions.muzeSolidCobaltPosition();
    },
    muzeSolidCobaltLink() {
      this.actions.muzeSolidCobaltLink();
    },
    muzeSolidCobaltApplyLink(form) {
      try {
        const href = new URL(form.elements.href.value).href;
        const range = this.runtime.cobaltRange;
        const tag = this.api.createLinkAnnotationTag(href);
        this.api.validateFragment({
          text: this.runtime.cobaltEditor.getText(),
          annotations: [{ range: [range.start, range.end], tag, order: 0 }]
        });
        this.runtime.cobaltEditor.focus(range.start, range.end);
        this.runtime.cobaltEditor.applyCommand('link', range, href);
        this.data.muzeSolidCobaltLinkPanel = { hidden: '' };
        this.data.muzeSolidCobaltStatus = '';
      } catch (error) {
        this.data.muzeSolidCobaltStatus = error.message;
      }
    },
    muzeSolidCobaltUnlink() {
      const editor = this.runtime.cobaltEditor;
      const range = this.runtime.cobaltRange;
      if (range?.end > range?.start) {
        const fragment = editor.getValue();
        fragment.annotations.push({
          range: [range.start, range.end],
          tag: '</a>',
          order: Math.max(0, ...fragment.annotations.map((a) => a.order)) + 1
        });
        editor.setValue(fragment);
        editor.focus(range.start, range.end);
      }
      this.data.muzeSolidCobaltLinkPanel = { hidden: '' };
    }
  },
  actions: {
    async muzeSolidCobaltOpen(input, requester) {
      this.actions.muzeSolidCobaltPresentation(input.presentation);
      const fragment = this.api.validateFragment(input.fragment);
      this.runtime.cobaltActive = true;
      this.runtime.cobaltFrozen = false;
      this.runtime.viewGeneration = input.generation;
      this.runtime.cobaltInput = input;
      this.runtime.cobaltParentOrigin =
        requester?.origin || this.runtime.host.managed.resume.origin;
      this.runtime.cobaltRevision = 0;
      this.runtime.cobaltAcknowledged = 0;
      this.runtime.cobaltPending = Promise.resolve();
      this.runtime.cobaltReadOnly =
        input.presentation.interaction === 'passive';
      this.runtime.cobaltSource = this.api.local.indexedDB(
        'solid-viewer-cobalt-drafts',
        {
          key: [
            this.runtime.host.selectedWebId || '',
            requester?.origin || location.origin,
            input.id
          ].join('\n')
        }
      );
      const saved = this.runtime.cobaltReadOnly
        ? ''
        : await this.runtime.cobaltSource.load();
      const graph = new this.api.StateGraph(saved || '');
      const recovered = saved
        ? this.api.readFragment(graph, input.id)
        : fragment;
      this.runtime.cobaltGraph = graph;
      this.runtime.cobaltEditor?.destroy();
      if (this.runtime.cobaltEffect) {
        simply.destroy(this.runtime.cobaltEffect);
      }
      this.data.muzeSolidViewerDisplay = { hidden: '' };
      this.data.muzeSolidCobaltVisibility = {
        hidden: null,
        'data-readonly': this.runtime.cobaltReadOnly ? '' : null
      };
      this.data.muzeSolidCobaltFragment = recovered;
      const surface = this.container.querySelector('.muze-solid-cobalt-edit');
      const state = simply.signal(this.api.validateFragment(recovered));
      this.runtime.cobaltEditor = this.api.editCobalt(surface, state);
      surface.inert = this.runtime.cobaltReadOnly;
      this.runtime.cobaltLastValue = JSON.stringify(fragment);
      // The published Cobalt API edits this reactive fragment directly. Defer
      // observation until an operation has updated both text and all ranges.
      this.runtime.cobaltEffect = simply.effect(() => {
        JSON.stringify(state);
        if (!this.runtime.cobaltChangeQueued) {
          this.runtime.cobaltChangeQueued = true;
          queueMicrotask(() => {
            this.runtime.cobaltChangeQueued = false;
            this.actions.muzeSolidCobaltChanged();
          });
        }
      });
      await this.actions.muzeSolidCobaltFit();
      return {
        version: 1,
        generation: input.generation,
        ready: true,
        presentation: input.presentation.interaction + '-bounded',
        editable: true
      };
    },
    muzeSolidCobaltChanged() {
      if (!this.runtime.cobaltActive || this.runtime.cobaltReadOnly) {
        return;
      }
      try {
        const value = this.api.validateFragment(
          this.runtime.cobaltEditor.getValue()
        );
        const key = JSON.stringify(value);
        if (key === this.runtime.cobaltLastValue) {
          return;
        }
        this.runtime.cobaltLastValue = key;
        this.runtime.cobaltRevision += 1;
        this.data.muzeSolidCobaltFragment = value;
        this.api.writeCobaltFragment(
          this.runtime.cobaltGraph,
          this.runtime.cobaltInput.id,
          value
        );
        const turtle = this.runtime.cobaltGraph.write();
        this.runtime.cobaltPending = this.runtime.cobaltPending
          .catch(() => {})
          .then(() => this.runtime.cobaltSource.save(turtle));
        this.runtime.cobaltPending
          .then(() => {
            this.data.muzeSolidCobaltStatus = '';
            window.parent.postMessage(
              {
                type: 'solid-apps:text-changed',
                generation: this.runtime.viewGeneration
              },
              this.runtime.cobaltParentOrigin
            );
          })
          .catch((error) => {
            this.data.muzeSolidCobaltStatus = error.message;
          });
      } catch (error) {
        this.data.muzeSolidCobaltStatus = error.message;
      }
    },
    async muzeSolidCobaltOperation(input) {
      if (input.generation !== this.runtime.viewGeneration) {
        throw new Error('viewer: Retired text editor.');
      }
      const composing = this.runtime.cobaltEditor.isComposing();
      if (composing && ['read', 'update'].includes(input.operation)) {
        throw new Error(
          'viewer: Finish composing text before leaving this slide.'
        );
      }
      if (input.operation === 'prepare' && composing) {
        return {
          allowed: false,
          frozen: false,
          message: 'Finish composing text before leaving this slide.'
        };
      }
      if (input.operation === 'read') {
        this.actions.muzeSolidCobaltChanged();
        await this.runtime.cobaltPending.catch(async () => {
          this.runtime.cobaltPending = this.runtime.cobaltSource.save(
            this.runtime.cobaltGraph.write()
          );
          await this.runtime.cobaltPending;
        });
        if (this.runtime.cobaltEditor.isComposing()) {
          throw new Error(
            'viewer: Finish composing text before leaving this slide.'
          );
        }
        return {
          id: this.runtime.cobaltInput.id,
          revision: this.runtime.cobaltRevision,
          ...this.api.cobaltBody(this.runtime.cobaltEditor.getValue())
        };
      }
      if (input.operation === 'acknowledge') {
        if (
          !Number.isSafeInteger(input.revision) ||
          input.revision < 0 ||
          input.revision > this.runtime.cobaltRevision
        ) {
          throw new Error('viewer: Invalid saved text revision.');
        }
        if (input.revision === this.runtime.cobaltRevision) {
          // Presenter has durably stored this revision. Retiring its recovery
          // copy prevents an old provider draft replacing a later Pod edit.
          this.runtime.cobaltPending = this.runtime.cobaltPending
            .catch(() => {})
            .then(() => this.runtime.cobaltSource.save(''));
          await this.runtime.cobaltPending;
        }
        this.runtime.cobaltAcknowledged = Math.max(
          this.runtime.cobaltAcknowledged,
          Math.min(input.revision, this.runtime.cobaltRevision)
        );
        return { saved: true };
      }
      if (input.operation === 'prepare') {
        this.actions.muzeSolidCobaltChanged();
        await this.runtime.cobaltPending;
        const allowed =
          !this.runtime.cobaltEditor.isComposing() &&
          this.runtime.cobaltRevision === this.runtime.cobaltAcknowledged;
        if (allowed) {
          this.runtime.cobaltReadOnly = true;
          this.runtime.cobaltFrozen = true;
          this.runtime.cobaltEditor.element.inert = true;
          this.runtime.cobaltEditor.destroy();
        }
        return {
          allowed,
          frozen: allowed,
          message: 'Keep this editor open until its text is saved to the deck.'
        };
      }
      if (input.operation === 'update') {
        if (this.runtime.cobaltFrozen) {
          throw new Error('viewer: This editor is prepared for removal.');
        }
        this.actions.muzeSolidCobaltPresentation(input.presentation);
        this.runtime.cobaltReadOnly =
          input.presentation.interaction === 'passive';
        this.runtime.cobaltEditor.element.inert = this.runtime.cobaltReadOnly;
        if (this.runtime.cobaltReadOnly) {
          // Release the editable selection before the host takes focus for
          // read-only presentation.
          this.runtime.cobaltEditor.element.blur();
          window.getSelection()?.removeAllRanges();
        }
        this.data.muzeSolidCobaltVisibility = {
          hidden: null,
          'data-readonly': this.runtime.cobaltReadOnly ? '' : null
        };
        this.actions.muzeSolidCobaltPosition();
        await this.actions.muzeSolidCobaltFit();
        return { updated: true };
      }
      throw new Error('viewer: Unsupported text editor operation.');
    },
    muzeSolidCobaltPresentation(value) {
      const presentation = this.api.viewPresentation(value);
      if (
        presentation.geometry !== 'bounded' ||
        presentation.fit !== 'contain'
      ) {
        throw new Error(
          'viewer: Slide text requires bounded contain presentation.'
        );
      }
    },
    async muzeSolidCobaltFit() {
      if (!this.runtime.cobaltReadOnly) {
        return;
      }
      const surface = this.container.querySelector('.muze-solid-cobalt-read');
      // Binding the new text and revealing its read-only surface are deferred.
      // Measuring a still-hidden surface reports zero height and misses overflow.
      await new Promise((resolve, reject) => {
        const finish = (error) => {
          clearTimeout(timer);
          observer.disconnect();
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        };
        const check = () => {
          if (!this.runtime.cobaltReadOnly) {
            finish();
            return;
          }
          const sentinel = surface.querySelector('[data-cobalt-sentinel]');
          const expected =
            this.data.muzeSolidCobaltFragment.text +
            (sentinel?.textContent || '');
          if (!surface.checkVisibility() || surface.textContent !== expected) {
            return;
          }
          const overflows =
            surface.scrollHeight > surface.clientHeight + 1 ||
            surface.scrollWidth > surface.clientWidth + 1;
          finish(
            overflows
              ? new Error(
                  'viewer: This text does not fit the slide. Shorten it before presenting.'
                )
              : null
          );
        };
        const observer = new MutationObserver(check);
        observer.observe(this.container, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true
        });
        const timer = setTimeout(
          () =>
            finish(
              new Error('viewer: The slide text did not finish rendering.')
            ),
          3000
        );
        check();
      });
    },
    muzeSolidCobaltSelection() {
      const editor = this.runtime.cobaltEditor;
      if (!editor || this.runtime.cobaltReadOnly) {
        return;
      }
      const range = editor.getSelection();
      if (range) {
        this.runtime.cobaltRange = range;
      }
      const selected = this.runtime.cobaltRange;
      const rangeKey = range ? range.start + ':' + range.end : '';
      const dismissed =
        rangeKey && rangeKey === this.runtime.cobaltDismissedRange;
      const visible =
        !dismissed &&
        (this.runtime.cobaltDocked ||
          this.runtime.cobaltToolsRequested ||
          (range && range.end > range.start));
      this.data.muzeSolidCobaltTools = {
        ...this.data.muzeSolidCobaltTools,
        hidden: visible ? null : ''
      };
      this.data.muzeSolidCobaltBold = {
        'aria-pressed': String(
          Boolean(selected && editor.getCommandState('strong', selected.start))
        )
      };
      this.data.muzeSolidCobaltItalic = {
        'aria-pressed': String(
          Boolean(selected && editor.getCommandState('em', selected.start))
        )
      };
      this.actions.muzeSolidCobaltPosition();
    },
    muzeSolidCobaltPosition() {
      if (!this.runtime.cobaltEditor) {
        return;
      }
      const toolbar = this.container.querySelector('.muze-solid-cobalt-tools');
      const selection = window.getSelection();
      const range = this.runtime.cobaltEditor.getSelection();
      const anchor =
        range && selection.rangeCount
          ? selection.getRangeAt(0).getBoundingClientRect()
          : this.runtime.cobaltEditor.element.getBoundingClientRect();
      this.data.muzeSolidCobaltTools = {
        ...this.data.muzeSolidCobaltTools,
        'data-docked': this.runtime.cobaltDocked ? '' : null,
        style: this.runtime.cobaltDocked
          ? ''
          : this.actions.solidToolbarPlacement(toolbar, anchor)
      };
    },
    muzeSolidCobaltLink() {
      const range = this.runtime.cobaltRange;
      if (!range || range.start === range.end) {
        this.data.muzeSolidCobaltStatus = 'Select the text to link.';
        return;
      }
      this.runtime.cobaltToolsRequested = true;
      this.data.muzeSolidCobaltTools = {
        ...this.data.muzeSolidCobaltTools,
        hidden: null
      };
      this.data.muzeSolidCobaltLinkPanel = { hidden: null };
      const focusLink = () => {
        if (this.data.muzeSolidCobaltLinkPanel.hidden !== null) {
          return;
        }
        const input = this.container.querySelector(
          '.muze-solid-cobalt-link input'
        );
        if (!input.checkVisibility()) {
          requestAnimationFrame(focusLink);
          return;
        }
        this.actions.muzeSolidCobaltPosition();
        input.focus();
      };
      requestAnimationFrame(focusLink);
    },
    muzeSolidCobaltGuard(event) {
      if (!this.runtime.cobaltActive) {
        return;
      }
      const editing = event.target.closest('.muze-solid-cobalt-edit');
      if (event.type === 'click' && editing && event.target.closest('a')) {
        event.preventDefault();
      }
      if (
        event.type === 'pointerdown' &&
        event.target.closest('.muze-solid-cobalt-tools button')
      ) {
        event.preventDefault();
      }
      if (event.type === 'paste' && editing) {
        try {
          const fragment = this.api.validateFragment(
            this.api.readFragmentFromClipboard(event.clipboardData)
          );
          if (!fragment.text) {
            throw new Error('viewer: Clipboard contains no supported text.');
          }
        } catch (error) {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.data.muzeSolidCobaltStatus = error.message;
        }
      }
      if (
        event.type !== 'keydown' ||
        event.isComposing ||
        this.runtime.cobaltEditor.isComposing()
      ) {
        return;
      }
      if (
        event.key === 'Escape' &&
        this.data.muzeSolidCobaltTools.hidden === null
      ) {
        event.preventDefault();
        event.stopPropagation();
        this.runtime.cobaltToolsRequested = false;
        const selected = this.runtime.cobaltRange;
        this.runtime.cobaltDismissedRange = selected
          ? selected.start + ':' + selected.end
          : '';
        this.runtime.cobaltDocked = false;
        this.data.muzeSolidCobaltDockLabel = 'Dock';
        this.data.muzeSolidCobaltTools = { hidden: '' };
        this.data.muzeSolidCobaltLinkPanel = { hidden: '' };
        const range = this.runtime.cobaltRange;
        this.runtime.cobaltEditor.focus(range?.start || 0, range?.end || 0);
      } else if (
        editing &&
        event.ctrlKey &&
        [' ', 'k'].includes(event.key.toLowerCase())
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.runtime.cobaltToolsRequested = true;
        this.runtime.cobaltDismissedRange = '';
        if (event.key.toLowerCase() === 'k') {
          this.actions.muzeSolidCobaltLink();
        } else {
          this.actions.muzeSolidCobaltSelection();
        }
      }
    }
  }
};

var componentSources0 = { "muzeSolidViewer": { url: new URL('../../authoring/viewer-muzeSolidViewer.entries-BIy-VzmP.js', import.meta.url).href } };

var componentSources1 = { "muzeSolidTextEditor": { url: new URL('../../authoring/text-editor-muzeSolidTextEditor.entries-D69WiKSD.js', import.meta.url).href } };

var componentSources2 = { "muzeSolidCobaltEditor": { url: new URL('../../authoring/cobalt-editor-muzeSolidCobaltEditor.entries-D3574Rcc.js', import.meta.url).href } };

var sources = { "muzeSolidViewer": componentSources0["muzeSolidViewer"], "muzeSolidTextEditor": componentSources1["muzeSolidTextEditor"], "muzeSolidCobaltEditor": componentSources2["muzeSolidCobaltEditor"] };

const host = shell({
  acceptLaunch: true,
  embeddedContentOnly: true,
  toastMessages: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main.querySelector('.muze-solid-viewer'),
  components: { muzeSolidViewer, muzeSolidTextEditor, muzeSolidCobaltEditor },
  data: {
    muzeSolidCobaltVisibility: { hidden: '' },
    muzeSolidCobaltFragment: { text: '', annotations: [] },
    muzeSolidCobaltTools: { hidden: '' },
    muzeSolidCobaltLinkPanel: { hidden: '' },
    muzeSolidCobaltDockLabel: 'Dock',
    muzeSolidCobaltStatus: '',
    muzeSolidCobaltBold: {},
    muzeSolidCobaltItalic: {},
    muzeSolidViewerDisplay: { hidden: null },
    muzeSolidTextVisibility: { hidden: '' },
    muzeSolidTextTitle: '',
    muzeSolidTextDraft: '',
    muzeSolidTextStatus: '',
    muzeSolidViewerResource: host.launch?.resource || '',
    muzeSolidViewerStatus: '',
    muzeSolidViewerLoadingStatus: '',
    muzeSolidViewerAlert: { hidden: '' },
    muzeSolidViewerAlertTitle: '',
    muzeSolidViewerAlertIcon: {},
    muzeSolidViewerActions: { hidden: '' },
    muzeSolidViewerOpenLink: { hidden: '' },
    muzeSolidViewerDownloadButton: {},
    muzeSolidViewerOpenLabel: '',
    muzeSolidViewerFolder: { hidden: '' },
    muzeSolidViewerMissing: { hidden: '' },
    muzeSolidViewerSignIn: { hidden: '' },
    muzeSolidViewerCopyAction: { hidden: '' },
    muzeSolidViewerStatusStyle: { 'data-muze-solid-viewer-state': 'empty' },
    muzeSolidViewerRetry: { hidden: '' },
    muzeSolidViewerText: '',
    muzeSolidViewerTextBar: { hidden: '' },
    muzeSolidViewerWrapButton: { 'aria-pressed': 'false' },
    muzeSolidViewerAppearance: { style: '' },
    muzeSolidViewerImage: { hidden: '' },
    muzeSolidViewerStandalone: { hidden: host.task ? '' : null }
  },
  api: {
    editCobalt: edit,
    renderCobalt: render,
    createLinkAnnotationTag,
    readFragmentFromClipboard,
    StateGraph,
    readFragment,
    validateFragment,
    writeCobaltFragment,
    cobaltBody,
    local,
    AppState,
    apps,
    viewTextCapability,
    createTextCapability,
    editTextCapability,
    textDraft,
    createSolidMetroClient,
    readableErrorMessage,
    requireOk,
    httpUrl,
    launchUrl,
    parentContainer,
    viewResourceCapability,
    viewAppearance,
    viewPresentation
  },
  runtime: { host }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
simply.installEvents(ui);
await ui.actions.muzeSolidViewerInitialize();
globalThis.muzeSolidViewerApp = ui;
//# sourceMappingURL=index.js.map
