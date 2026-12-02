export default {
  "templates": {
    "muze-solid-notebook-title": {
      "origin": "apps/notebook/src/title.html"
    }
  },
  "styles": {
    "muze-solid-notebook-title": {
      "origin": "apps/notebook/src/title.css"
    }
  },
  "actions": {
    "muzeSolidNotebookProjectTitle": {
      "source": "function muzeSolidNotebookProjectTitle() {\n      this.data.muzeSolidNotebookTitleAttributes = {\n        'data-block-id': this.runtime.documents.root.id\n      };\n      document.title =\n        this.runtime.documents.title.trim() || 'Untitled notebook';\n    }",
      "origin": "apps/notebook/src/title.mjs",
      "line": 8
    },
    "muzeSolidNotebookRows": {
      "source": "function muzeSolidNotebookRows() {\n      return [\n        { id: this.runtime.documents.root.id },\n        ...this.runtime.blocks.view.current\n      ];\n    }",
      "origin": "apps/notebook/src/title.mjs",
      "line": 15
    }
  }
};
export const definition = {"source":"export const muzeSolidNotebookTitle = {\n  templates: { 'muze-solid-notebook-title': template },\n  styles: { 'muze-solid-notebook-title': styles },\n  actions: {\n    muzeSolidNotebookProjectTitle() {\n      this.data.muzeSolidNotebookTitleAttributes = {\n        'data-block-id': this.runtime.documents.root.id\n      };\n      document.title =\n        this.runtime.documents.title.trim() || 'Untitled notebook';\n    },\n    muzeSolidNotebookRows() {\n      return [\n        { id: this.runtime.documents.root.id },\n        ...this.runtime.blocks.view.current\n      ];\n    }\n  }\n}","origin":"apps/notebook/src/title.mjs"};
