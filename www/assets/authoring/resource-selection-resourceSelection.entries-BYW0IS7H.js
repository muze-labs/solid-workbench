export default {
  "styles": {
    "swb-resource-selection": {
      "origin": "apps/launcher/src/components/resource-selection.css"
    }
  },
  "templates": {
    "launcher-resource-selection": {
      "origin": "apps/launcher/src/resource-selection.html"
    }
  },
  "commands": {
    "pickResource": {
      "source": "function pickResource(...values) {\n      return this.actions.handlePickResource(...values);\n    }",
      "origin": "apps/launcher/src/components/resource-selection.mjs",
      "line": 8
    },
    "cancelPick": {
      "source": "function cancelPick(...values) {\n      return this.actions.handleCancelPick(...values);\n    }",
      "origin": "apps/launcher/src/components/resource-selection.mjs",
      "line": 11
    },
    "launchProfile": {
      "source": "function launchProfile(form) {\n      const resource = form.elements.resource.value;\n      const anonymous = form.elements.anonymous.checked;\n      return this.runtime.host.run(() =>\n        this.actions.openProfile(resource, anonymous)\n      );\n    }",
      "origin": "apps/launcher/src/components/resource-selection.mjs",
      "line": 14
    }
  },
  "actions": {
    "handlePickResource": {
      "source": "function handlePickResource() {\n      if (this.runtime.selection) {\n        return;\n      }\n      this.runtime.host.run(async () => {\n        this.runtime.selection = new AbortController();\n        // Keep the invoking control focusable for native dialog focus return.\n        // The selection guard above prevents duplicate invocations.\n        this.data.pickState = { 'aria-disabled': 'true' };\n        this.data.cancelState = { hidden: null };\n        this.data.pickerMessage = 'Opening resource picker…';\n        const workspace = this.runtime.workspace;\n        try {\n          const target = new URL('../files/', location.href).href;\n          const filesUrl = this.runtime.host.session\n            ? this.api.launchUrl(target, {\n                webId: this.runtime.host.session.webId\n              })\n            : target;\n          const result = await this.runtime.host.muzeSolidUiInvoke(\n            this.api.browseCapability,\n            filesUrl,\n            {},\n            'Select a resource'\n          );\n          if (workspace !== this.runtime.workspace) {\n            return;\n          }\n          this.data.resource = this.api.selectionUrl(result);\n          workspace.launcherState.resource = this.data.resource;\n          await workspace.changed();\n          this.data.pickerMessage =\n            'Resource selected. Review the URL before opening.';\n        }\n        catch (error) {\n          this.data.pickerMessage = '';\n          throw error;\n        }\n        finally {\n          this.runtime.selection = null;\n          this.data.pickState = { 'aria-disabled': 'false' };\n          this.data.cancelState = { hidden: '' };\n        }\n      });\n    }",
      "origin": "apps/launcher/src/components/resource-selection.mjs",
      "line": 23
    },
    "handleCancelPick": {
      "source": "function handleCancelPick() {\n      this.runtime.selection?.abort();\n      this.runtime.host.view.commands.call('muzeSolidUiCloseCapability');\n    }",
      "origin": "apps/launcher/src/components/resource-selection.mjs",
      "line": 68
    },
    "openProfile": {
      "source": "function openProfile(resource, anonymous) {\n      const webId = anonymous ? '' : this.runtime.host.requireSession().webId;\n      const target = new URL('../profile/', location.href).href;\n      return this.actions.openApplication(\n        this.api.launchUrl(target, { webId, resource })\n      );\n    }",
      "origin": "apps/launcher/src/components/resource-selection.mjs",
      "line": 72
    }
  }
};
export const definition = {"source":"export const resourceSelection = {\n  styles: { 'swb-resource-selection': styles },\n  templates: { 'launcher-resource-selection': sourceLauncherResourceSelection },\n  commands: {\n    pickResource(...values) {\n      return this.actions.handlePickResource(...values);\n    },\n    cancelPick(...values) {\n      return this.actions.handleCancelPick(...values);\n    },\n    launchProfile(form) {\n      const resource = form.elements.resource.value;\n      const anonymous = form.elements.anonymous.checked;\n      return this.runtime.host.run(() =>\n        this.actions.openProfile(resource, anonymous)\n      );\n    }\n  },\n  actions: {\n    handlePickResource() {\n      if (this.runtime.selection) {\n        return;\n      }\n      this.runtime.host.run(async () => {\n        this.runtime.selection = new AbortController();\n        // Keep the invoking control focusable for native dialog focus return.\n        // The selection guard above prevents duplicate invocations.\n        this.data.pickState = { 'aria-disabled': 'true' };\n        this.data.cancelState = { hidden: null };\n        this.data.pickerMessage = 'Opening resource picker…';\n        const workspace = this.runtime.workspace;\n        try {\n          const target = new URL('../files/', location.href).href;\n          const filesUrl = this.runtime.host.session\n            ? this.api.launchUrl(target, {\n                webId: this.runtime.host.session.webId\n              })\n            : target;\n          const result = await this.runtime.host.muzeSolidUiInvoke(\n            this.api.browseCapability,\n            filesUrl,\n            {},\n            'Select a resource'\n          );\n          if (workspace !== this.runtime.workspace) {\n            return;\n          }\n          this.data.resource = this.api.selectionUrl(result);\n          workspace.launcherState.resource = this.data.resource;\n          await workspace.changed();\n          this.data.pickerMessage =\n            'Resource selected. Review the URL before opening.';\n        }\n        catch (error) {\n          this.data.pickerMessage = '';\n          throw error;\n        }\n        finally {\n          this.runtime.selection = null;\n          this.data.pickState = { 'aria-disabled': 'false' };\n          this.data.cancelState = { hidden: '' };\n        }\n      });\n    },\n    handleCancelPick() {\n      this.runtime.selection?.abort();\n      this.runtime.host.view.commands.call('muzeSolidUiCloseCapability');\n    },\n    openProfile(resource, anonymous) {\n      const webId = anonymous ? '' : this.runtime.host.requireSession().webId;\n      const target = new URL('../profile/', location.href).href;\n      return this.actions.openApplication(\n        this.api.launchUrl(target, { webId, resource })\n      );\n    }\n  }\n}","origin":"apps/launcher/src/components/resource-selection.mjs"};
