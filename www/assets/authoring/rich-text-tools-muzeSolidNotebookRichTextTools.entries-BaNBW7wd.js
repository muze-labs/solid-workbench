export default {
  "commands": {
    "muzeSolidNotebookBlockFormat": {
      "source": "function muzeSolidNotebookBlockFormat(_button, command) {\n      return this.actions.muzeSolidNotebookFormat(command);\n    }",
      "origin": "apps/notebook/src/rich-text-tools.mjs",
      "line": 40
    }
  },
  "actions": {
    "muzeSolidNotebookRichTextToolState": {
      "source": "function muzeSolidNotebookRichTextToolState(tool, editor, range) {\n      const controller = this.runtime.controller;\n      const selected = controller.hasSelection() || range?.end > range?.start;\n      if (tool.id === 'EditLink') {\n        return { disabled: null };\n      }\n      const state = controller.hasSelection()\n        ? controller.getSelectionCommandState(tool.value)\n        : range && editor.getCommandState(tool.value, range.start);\n      return {\n        disabled: selected ? null : '',\n        'aria-pressed': String(Boolean(state))\n      };\n    }",
      "origin": "apps/notebook/src/rich-text-tools.mjs",
      "line": 45
    }
  }
};
export const definition = {"source":"export const muzeSolidNotebookRichTextTools = {\n  api: {\n    muzeSolidNotebookToolbars: {\n      'cobalt.rich-text': {\n        label: 'Rich text tools',\n        state: 'muzeSolidNotebookRichTextToolState',\n        tools: [\n          {\n            id: 'strong',\n            label: 'Bold',\n            icon: 'bold',\n            command: 'muzeSolidNotebookBlockFormat',\n            value: 'strong'\n          },\n          {\n            id: 'em',\n            label: 'Italic',\n            icon: 'italic',\n            command: 'muzeSolidNotebookBlockFormat',\n            value: 'em'\n          },\n          {\n            id: 'underline',\n            label: 'Underline',\n            icon: 'underline',\n            command: 'muzeSolidNotebookBlockFormat',\n            value: 'underline'\n          },\n          {\n            id: 'EditLink',\n            label: 'Link',\n            icon: 'link',\n            command: 'muzeSolidNotebookEditLink'\n          }\n        ]\n      }\n    }\n  },\n  commands: {\n    muzeSolidNotebookBlockFormat(_button, command) {\n      return this.actions.muzeSolidNotebookFormat(command);\n    }\n  },\n  actions: {\n    muzeSolidNotebookRichTextToolState(tool, editor, range) {\n      const controller = this.runtime.controller;\n      const selected = controller.hasSelection() || range?.end > range?.start;\n      if (tool.id === 'EditLink') {\n        return { disabled: null };\n      }\n      const state = controller.hasSelection()\n        ? controller.getSelectionCommandState(tool.value)\n        : range && editor.getCommandState(tool.value, range.start);\n      return {\n        disabled: selected ? null : '',\n        'aria-pressed': String(Boolean(state))\n      };\n    }\n  }\n}","origin":"apps/notebook/src/rich-text-tools.mjs"};
