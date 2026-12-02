export default {
  "styles": {
    "solid-dropdown": {
      "origin": "packages/solid-design/src/dropdown.css"
    }
  },
  "shortcuts": {
    "solidDropdown.arrowdown": {
      "source": "function (event) {\n      return this.actions.solidMoveDropdown(event, 1);\n    }",
      "origin": "packages/solid-design/src/components/dropdown.mjs",
      "line": 6
    },
    "solidDropdown.arrowup": {
      "source": "function (event) {\n      return this.actions.solidMoveDropdown(event, -1);\n    }",
      "origin": "packages/solid-design/src/components/dropdown.mjs",
      "line": 9
    }
  },
  "actions": {
    "solidMoveDropdown": {
      "source": "function solidMoveDropdown(event, direction) {\n      if (!this.container.contains(event.target)) {\n        return true;\n      }\n      const dropdown = event.target.closest('.solid-dropdown');\n      const menu = dropdown?.querySelector('[popover]');\n      const trigger = dropdown?.querySelector('[popovertarget]');\n      if (!menu || !trigger ||\n          (event.target !== trigger && !menu.contains(event.target))) {\n        return true;\n      }\n      if (!menu.matches(':popover-open')) {\n        // The native invoker supplies the popover's implicit anchor and focus.\n        trigger.click();\n      }\n      if (!menu.matches(':popover-open')) {\n        return true;\n      }\n      const items = [];\n      for (const item of menu.querySelectorAll('.ds-dropdown-link')) {\n        if (!item.matches(':disabled') && item.getClientRects().length) {\n          items.push(item);\n        }\n      }\n      if (!items.length) {\n        return;\n      }\n      const current = items.indexOf(document.activeElement);\n      let next = current + direction;\n      if (current === -1) {\n        next = direction > 0 ? 0 : items.length - 1;\n      }\n      else if (next < 0) {\n        next = items.length - 1;\n      }\n      else if (next >= items.length) {\n        next = 0;\n      }\n      items[next].focus();\n    }",
      "origin": "packages/solid-design/src/components/dropdown.mjs",
      "line": 14
    }
  }
};
export const definition = {"source":"export const solidDropdown = {\n  styles: { 'solid-dropdown': styles },\n  shortcuts: {\n    'solidDropdown.arrowdown': function (event) {\n      return this.actions.solidMoveDropdown(event, 1);\n    },\n    'solidDropdown.arrowup': function (event) {\n      return this.actions.solidMoveDropdown(event, -1);\n    }\n  },\n  actions: {\n    solidMoveDropdown(event, direction) {\n      if (!this.container.contains(event.target)) {\n        return true;\n      }\n      const dropdown = event.target.closest('.solid-dropdown');\n      const menu = dropdown?.querySelector('[popover]');\n      const trigger = dropdown?.querySelector('[popovertarget]');\n      if (!menu || !trigger ||\n          (event.target !== trigger && !menu.contains(event.target))) {\n        return true;\n      }\n      if (!menu.matches(':popover-open')) {\n        // The native invoker supplies the popover's implicit anchor and focus.\n        trigger.click();\n      }\n      if (!menu.matches(':popover-open')) {\n        return true;\n      }\n      const items = [];\n      for (const item of menu.querySelectorAll('.ds-dropdown-link')) {\n        if (!item.matches(':disabled') && item.getClientRects().length) {\n          items.push(item);\n        }\n      }\n      if (!items.length) {\n        return;\n      }\n      const current = items.indexOf(document.activeElement);\n      let next = current + direction;\n      if (current === -1) {\n        next = direction > 0 ? 0 : items.length - 1;\n      }\n      else if (next < 0) {\n        next = items.length - 1;\n      }\n      else if (next >= items.length) {\n        next = 0;\n      }\n      items[next].focus();\n    }\n  }\n}","origin":"packages/solid-design/src/components/dropdown.mjs"};
