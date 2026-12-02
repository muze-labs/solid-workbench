export default {
  "styles": {
    "muze-solid-ui-compact-header": {
      "origin": "packages/solid-app-ui/src/components/compact-header.css"
    }
  },
  "commands": {
    "muzeSolidUiAppAction": {
      "source": "function muzeSolidUiAppAction(element, command) {\n      // Native disclosure buttons keep their default toggle and focus behavior.\n      if (element?.hasAttribute('popovertarget')) {\n        return true;\n      }\n      return this.runtime.host.onAppAction?.(command);\n    }",
      "origin": "packages/solid-app-ui/src/components/app-toolbar.mjs",
      "line": 8
    }
  }
};
export const definition = {"source":"export const muzeSolidUiAppToolbar = {\n  styles: { 'muze-solid-ui-compact-header': styles },\n  components: { solidToolbar },\n  commands: {\n    muzeSolidUiAppAction(element, command) {\n      // Native disclosure buttons keep their default toggle and focus behavior.\n      if (element?.hasAttribute('popovertarget')) {\n        return true;\n      }\n      return this.runtime.host.onAppAction?.(command);\n    }\n  }\n}","origin":"packages/solid-app-ui/src/components/app-toolbar.mjs"};
