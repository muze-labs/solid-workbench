import '../shared/ui.js';
import { d as dockSelector, c as connectInspector } from './host.js';
import '../shared/data.js';

var styles = "@layer component {\n  #inspector {\n    box-sizing: border-box;\n    min-block-size: 100dvb;\n    padding: 1rem;\n    background: color-mix(in srgb, var(--solid-surface) 55%, var(--solid-chrome));\n  }\n\n  #inspector li button:not(.solid-tool) {\n    margin: 0 0.4rem 0.5rem 0;\n    font-size: 0.85rem;\n    text-transform: none;\n  }\n\n  .swb-inspector-header {\n    margin: -1rem -1rem 0;\n    justify-content: flex-start;\n    gap: 0.25rem;\n  }\n\n  .swb-inspector-header .solid-toolbar {\n    gap: 0;\n    padding: 0;\n  }\n\n  #inspector h2 {\n    font-size: 1rem;\n  }\n\n  #inspector [role=\"status\"] {\n    margin-block: 0.5rem 1rem;\n    font-size: 0.9rem;\n  }\n\n  #inspector [role=\"status\"]:empty {\n    display: none;\n  }\n\n  #inspector ul {\n    list-style: none;\n    padding-inline-start: 0;\n  }\n\n  #inspector ol {\n    padding-inline-start: 1.5rem;\n  }\n\n  #inspector .swb-inspector-trail ol {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: 0 0.25rem;\n    padding: 0;\n    list-style: none;\n    font-size: 0.875rem;\n  }\n\n  .swb-inspector-trail li {\n    display: flex;\n    align-items: center;\n    gap: 0.25rem;\n    max-inline-size: 100%;\n    margin: 0;\n  }\n\n  .swb-inspector-trail-divider {\n    flex: none;\n    inline-size: 0.875rem;\n    block-size: 0.875rem;\n  }\n\n  .swb-inspector-trail li:first-of-type .swb-inspector-trail-divider {\n    display: none;\n  }\n\n  .swb-inspector-trail button {\n    padding-inline: 0.25rem;\n    text-decoration: underline;\n  }\n\n  .swb-inspector-trail-current {\n    min-inline-size: 0;\n    padding-inline: 0.25rem;\n  }\n\n  .swb-inspector-trail-label {\n    display: block;\n    max-inline-size: 22ch;\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n  }\n\n  #inspector li button {\n    text-align: start;\n    white-space: normal;\n  }\n\n  #inspector button[hidden] {\n    display: none;\n  }\n\n  #inspector .swb-inspector-relationship:not([hidden]) {\n    display: grid;\n    grid-template-columns: 4.5rem minmax(0, 1fr);\n    align-items: center;\n    gap: 0.5rem;\n    inline-size: 100%;\n    margin: 0;\n    padding: 0.4rem;\n    line-height: 1.35;\n  }\n\n  #inspector li code {\n    overflow-wrap: anywhere;\n    font-size: 0.8rem;\n  }\n\n  .swb-inspector-preview {\n    position: relative;\n    margin-block: 0.25rem 0.75rem;\n    padding: 0.5rem;\n    border: 1px solid var(--solid-border, currentColor);\n  }\n\n  .swb-inspector-preview-close {\n    position: absolute;\n    inset-block-start: 0;\n    inset-inline-end: 0;\n    z-index: 1;\n  }\n\n  .swb-inspector-preview h3,\n  .swb-inspector-preview-origin {\n    margin-block: 0 0.25rem;\n    overflow-wrap: anywhere;\n    font-size: 0.8rem;\n  }\n\n  .swb-inspector-preview-origin:empty {\n    display: none;\n  }\n\n  .swb-inspector-preview-content {\n    max-block-size: min(14rem, 35dvb);\n    padding-inline-end: 44px;\n    overflow: auto;\n  }\n\n  .swb-inspector-preview pre {\n    margin-block: 0 0.5rem;\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n    font-size: 0.8rem;\n  }\n}\n";

let connection;
let themeObserver;
const view = simply.app({
  container: document.querySelector('#inspector'),
  styles: { 'swb-inspector': styles },
  data: {
    status: 'This inspector is disconnected.',
    presentationAttributes: {
      'aria-label': 'Open in new window', title: 'Open in new window'
    },
    presentationIcon: { href: '../assets/feather-icons.svg#external-link' },
    trail: [],
    links: [],
    parents: [],
    trailVisibility: { hidden: '' },
    linksVisibility: { hidden: '' },
    parentsVisibility: { hidden: '' }
  },
  commands: {
    swbInspectPick() {
      connection?.pick();
    },
    swbInspectTogglePresentation() {
      connection?.togglePresentation();
    },
    swbInspectClose() {
      connection?.close();
    },
    swbInspectParent(_button, index) {
      connection?.navigate(index);
      return this.actions.swbInspectFocusBreadcrumb();
    },
    swbInspectBreadcrumb(_button, index) {
      connection?.revisit(index);
      return this.actions.swbInspectFocusBreadcrumb();
    },
    swbInspectSource(button, id) {
      return this.actions.swbInspectToggleSource(button, id);
    },
    swbInspectParentSource(button, index) {
      return this.actions.swbInspectToggleSource(button, index, true);
    },
    swbInspectCloseSource(button) {
      connection?.closeSource();
      button.closest('li').querySelector(
        '[data-simply-command="swbInspectSource"], ' +
        '[data-simply-command="swbInspectParentSource"]'
      ).focus();
    }
  },
  actions: {
    async swbInspectFocusBreadcrumb() {
      await this.binding.whenIdle();
      this.container.querySelector('[aria-current="location"]:not([hidden])')?.focus();
    },
    async swbInspectToggleSource(button, id, parent) {
      connection?.toggleSource(id, parent);
      await this.binding.whenIdle();
      button.closest('li')?.querySelector('.swb-inspector-preview:not([hidden])')?.focus();
    }
  }
});

try {
  const host = window.parent === window ? window.opener : window.parent;
  const connect = host?.document.querySelector(dockSelector)?.[connectInspector];
  connection = connect?.(window, (details) => {
    Object.assign(view.data, details);
  });
  if (connection) {
    const themeClasses = ['ds-darkmode-auto', 'ds-lightmode', 'ds-darkmode'];
    const applyTheme = () => {
      for (const name of themeClasses) {
        document.body.classList.toggle(name, host.document.body.classList.contains(name));
      }
    };
    applyTheme();
    themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(host.document.body, { attributeFilter: ['class'] });
  }
}
catch {
  // A standalone or cross-origin visit has no app inspection to connect to.
}

window.addEventListener('pagehide', () => {
  themeObserver?.disconnect();
  connection?.disconnect();
  view.destroy();
}, { once: true });
//# sourceMappingURL=panel.js.map
