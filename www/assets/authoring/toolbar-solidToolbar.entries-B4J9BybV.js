export default {
  "styles": {
    "solid-toolbar": {
      "origin": "packages/solid-design/src/toolbar.css"
    }
  },
  "actions": {
    "solidToolbarPlacement": {
      "source": "function solidToolbarPlacement(toolbar, anchor) {\n      const viewport = window.visualViewport;\n      const left = viewport?.offsetLeft || 0;\n      const top = viewport?.offsetTop || 0;\n      const width = viewport?.width || innerWidth;\n      const height = viewport?.height || innerHeight;\n      const size = toolbar.getBoundingClientRect();\n      const x = Math.max(\n        left + 8,\n        Math.min(anchor.left, left + width - size.width - 8)\n      );\n      const below = anchor.bottom + 8;\n      const y = Math.max(\n        top + 8,\n        Math.min(\n          below + size.height <= top + height - 8\n            ? below\n            : anchor.top - size.height - 8,\n          top + height - size.height - 8\n        )\n      );\n      return 'left:' + x + 'px;top:' + y + 'px;';\n    }",
      "origin": "packages/solid-design/src/components/toolbar.mjs",
      "line": 8
    }
  }
};
export const definition = {"source":"export const solidToolbar = {\n  styles: { 'solid-toolbar': styles },\n  actions: {\n    // Geometry only: the owning feature binds these attributes with SimplyFlow.\n    // Stay within this document's visual viewport, including phone keyboards.\n    solidToolbarPlacement(toolbar, anchor) {\n      const viewport = window.visualViewport;\n      const left = viewport?.offsetLeft || 0;\n      const top = viewport?.offsetTop || 0;\n      const width = viewport?.width || innerWidth;\n      const height = viewport?.height || innerHeight;\n      const size = toolbar.getBoundingClientRect();\n      const x = Math.max(\n        left + 8,\n        Math.min(anchor.left, left + width - size.width - 8)\n      );\n      const below = anchor.bottom + 8;\n      const y = Math.max(\n        top + 8,\n        Math.min(\n          below + size.height <= top + height - 8\n            ? below\n            : anchor.top - size.height - 8,\n          top + height - size.height - 8\n        )\n      );\n      return 'left:' + x + 'px;top:' + y + 'px;';\n    }\n  }\n}","origin":"packages/solid-design/src/components/toolbar.mjs"};
