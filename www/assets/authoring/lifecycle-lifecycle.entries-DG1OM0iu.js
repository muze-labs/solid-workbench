export default {
  "actions": {
    "initialize": {
      "source": "async function initialize() {\n      this.runtime.apiBase = this.api.HNPWA_API_BASE;\n      this.runtime.client = null;\n      this.runtime.cache = this.api.createHnpwaCache();\n      this.runtime.section = 'news';\n      this.runtime.page = 1;\n      this.runtime.hasNext = false;\n      this.runtime.feedLoaded = false;\n      this.runtime.feedLoading = false;\n      this.runtime.feedError = '';\n      this.runtime.feedRequest = 0;\n      this.runtime.itemRequest = 0;\n      this.runtime.selectedItemId = '';\n      this.runtime.lastSelectedItemId = '';\n      this.runtime.currentItem = null;\n      this.runtime.collapsedComments = new Set();\n      this.runtime.focusDetail = false;\n      this.runtime.focusList = false;\n\n      this.actions.muzeSolidHnpwaInitializeList();\n      this.actions.muzeSolidHnpwaRenderSections();\n      this.actions.muzeSolidHnpwaRenderPaging();\n      this.runtime.host.manage({});\n      this.eventBindings.start();\n\n      const initial = this.api.parseHnpwaRoute(location.hash);\n      this.runtime.initialLoad = this.actions.muzeSolidHnpwaApplyRoute(\n        initial,\n        { focusDetail: false }\n      );\n    }",
      "origin": "apps/hnpwa/src/components/lifecycle.mjs",
      "line": 5
    },
    "cleanup": {
      "source": "function cleanup() {\n      simply.destroy(this.runtime.storiesEffect);\n      this.runtime.storiesModel?.destroy();\n    }",
      "origin": "apps/hnpwa/src/components/lifecycle.mjs",
      "line": 36
    }
  }
};
export const definition = {"source":"export const lifecycle = {\n  actions: {\n    async initialize() {\n      this.runtime.apiBase = this.api.HNPWA_API_BASE;\n      this.runtime.client = null;\n      this.runtime.cache = this.api.createHnpwaCache();\n      this.runtime.section = 'news';\n      this.runtime.page = 1;\n      this.runtime.hasNext = false;\n      this.runtime.feedLoaded = false;\n      this.runtime.feedLoading = false;\n      this.runtime.feedError = '';\n      this.runtime.feedRequest = 0;\n      this.runtime.itemRequest = 0;\n      this.runtime.selectedItemId = '';\n      this.runtime.lastSelectedItemId = '';\n      this.runtime.currentItem = null;\n      this.runtime.collapsedComments = new Set();\n      this.runtime.focusDetail = false;\n      this.runtime.focusList = false;\n\n      this.actions.muzeSolidHnpwaInitializeList();\n      this.actions.muzeSolidHnpwaRenderSections();\n      this.actions.muzeSolidHnpwaRenderPaging();\n      this.runtime.host.manage({});\n      this.eventBindings.start();\n\n      const initial = this.api.parseHnpwaRoute(location.hash);\n      this.runtime.initialLoad = this.actions.muzeSolidHnpwaApplyRoute(\n        initial,\n        { focusDetail: false }\n      );\n    },\n    cleanup() {\n      simply.destroy(this.runtime.storiesEffect);\n      this.runtime.storiesModel?.destroy();\n    }\n  }\n}","origin":"apps/hnpwa/src/components/lifecycle.mjs"};
