export default {
  "events": {
    "muzeSolidUiFrameFocus": {
      "kind": "event",
      "source": "{\n      target: 'window',\n      type: 'blur',\n      action: 'muzeSolidUiDismissPopoversForFrame'\n    }",
      "origin": "packages/solid-app-ui/src/components/popover-lifecycle.mjs",
      "line": 3
    }
  },
  "actions": {
    "muzeSolidUiDismissPopoversForFrame": {
      "source": "function muzeSolidUiDismissPopoversForFrame() {\n      // Iframe pointer events do not reach the parent's native light dismiss.\n      // Wait until the browser has moved focus to the frame element.\n      requestAnimationFrame(() => {\n        const root = this.runtime.root;\n        const focused = root.ownerDocument.activeElement;\n        if (focused?.tagName !== 'IFRAME' || !root.contains(focused)) {\n          return;\n        }\n        for (const popup of root.querySelectorAll('[popover]:popover-open')) {\n          if (popup.popover === 'auto' && !popup.contains(focused)) {\n            popup.hidePopover();\n          }\n        }\n      });\n    }",
      "origin": "packages/solid-app-ui/src/components/popover-lifecycle.mjs",
      "line": 10
    }
  }
};
export const definition = {"source":"export const muzeSolidUiPopoverLifecycle = {\n  events: {\n    muzeSolidUiFrameFocus: {\n      target: 'window',\n      type: 'blur',\n      action: 'muzeSolidUiDismissPopoversForFrame'\n    }\n  },\n  actions: {\n    muzeSolidUiDismissPopoversForFrame() {\n      // Iframe pointer events do not reach the parent's native light dismiss.\n      // Wait until the browser has moved focus to the frame element.\n      requestAnimationFrame(() => {\n        const root = this.runtime.root;\n        const focused = root.ownerDocument.activeElement;\n        if (focused?.tagName !== 'IFRAME' || !root.contains(focused)) {\n          return;\n        }\n        for (const popup of root.querySelectorAll('[popover]:popover-open')) {\n          if (popup.popover === 'auto' && !popup.contains(focused)) {\n            popup.hidePopover();\n          }\n        }\n      });\n    }\n  }\n}","origin":"packages/solid-app-ui/src/components/popover-lifecycle.mjs"};
