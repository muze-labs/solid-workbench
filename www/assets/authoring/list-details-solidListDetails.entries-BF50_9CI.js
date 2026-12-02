export default {
  "styles": {
    "solid-list-details": {
      "origin": "packages/solid-design/src/list-details.css"
    },
    "solid-search": {
      "origin": "packages/solid-design/src/search.css"
    }
  },
  "shortcuts": {
    "solidSections.arrowdown": {
      "source": "function (event) {\n      return this.actions.solidMoveSection(event, 1);\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 10
    },
    "solidSections.arrowup": {
      "source": "function (event) {\n      return this.actions.solidMoveSection(event, -1);\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 13
    },
    "solidSections.home": {
      "source": "function (event) {\n      return this.actions.solidMoveSection(event, 'first');\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 16
    },
    "solidSections.end": {
      "source": "function (event) {\n      return this.actions.solidMoveSection(event, 'last');\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 19
    },
    "solidSections.tab": {
      "source": "function (event) {\n      return this.actions.solidSectionControls(event);\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 22
    },
    "solidSections.Shift+tab": {
      "source": "function (event) {\n      return this.actions.solidReturnSection(event);\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 25
    }
  },
  "actions": {
    "solidMoveSection": {
      "source": "function solidMoveSection(event, direction) {\n      if (!this.container.contains(event.target)) {\n        return true;\n      }\n      const list = event.target.closest('[data-solid-sections]');\n      const current = event.target.closest('button');\n      if (!list || !current) {\n        return true;\n      }\n      const buttons = [];\n      for (const button of list.querySelectorAll('button')) {\n        if (!button.matches(':disabled') && button.getClientRects().length) {\n          buttons.push(button);\n        }\n      }\n      const index = buttons.indexOf(current);\n      if (index === -1 || !buttons.length) {\n        return true;\n      }\n      if (direction === 'first' || direction === 'last') {\n        const button = direction === 'first' ? buttons[0] : buttons.at(-1);\n        button.focus();\n        return;\n      }\n      let next = index + direction;\n      if (next < 0) {\n        next = buttons.length - 1;\n      }\n      else if (next === buttons.length) {\n        next = 0;\n      }\n      buttons[next].focus();\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 30
    },
    "solidFirstSectionControl": {
      "source": "function solidFirstSectionControl(layout) {\n      const details = layout.querySelector('.solid-detail, .ds-panels-details');\n      const controls =\n        details?.querySelectorAll(\n          'input, select, textarea, button, a[href], [tabindex]'\n        ) || [];\n      for (const control of controls) {\n        if (\n          control.tabIndex >= 0 &&\n          !control.matches(':disabled') &&\n          !control.classList.contains('solid-list-back') &&\n          !control.closest('[inert]') &&\n          control.getClientRects().length\n        ) {\n          return control;\n        }\n      }\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 63
    },
    "solidSectionControls": {
      "source": "function solidSectionControls(event) {\n      if (\n        !this.container.contains(event.target) ||\n        !event.target.closest('[data-solid-sections] button')\n      ) {\n        return true;\n      }\n      const layout = event.target.closest('.solid-list-detail, .solid-list-details');\n      const control = this.actions.solidFirstSectionControl(layout);\n      if (!control) {\n        return true;\n      }\n      control.closest('.solid-detail')?.scrollIntoView({\n        block: 'nearest', inline: 'start', behavior: 'instant'\n      });\n      control.focus();\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 81
    },
    "solidReturnSection": {
      "source": "function solidReturnSection(event) {\n      if (!this.container.contains(event.target)) {\n        return true;\n      }\n      const layout = event.target.closest('.solid-list-detail, .solid-list-details');\n      if (!layout) {\n        return true;\n      }\n      const detail = event.target.closest('.solid-detail, .ds-panels-details');\n      const back = detail?.querySelector('.solid-list-back');\n      const fromHeading = event.target.matches('h2[tabindex=\"-1\"]') &&\n        detail && !back?.getClientRects().length;\n      if (!fromHeading &&\n          event.target !== this.actions.solidFirstSectionControl(layout)) {\n        return true;\n      }\n      const selected = [...layout.querySelectorAll(\n        '[data-solid-sections] [aria-current=\"page\"], [data-solid-sections] [aria-current=\"true\"]'\n      )].find((item) => item.getClientRects().length);\n      if (!selected) {\n        return true;\n      }\n      (selected.closest('.solid-master') || selected).scrollIntoView({\n        block: 'nearest', inline: 'start', behavior: 'instant'\n      });\n      selected.focus({ preventScroll: true });\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 98
    }
  },
  "commands": {
    "solidShowList": {
      "source": "function solidShowList(button) {\n      const layout = button.closest('.solid-list-detail, .solid-list-details');\n      const master = layout.querySelector('.solid-master, .ds-panels-list');\n      master.scrollIntoView({ block: 'nearest', inline: 'start' });\n      const selected = [...master.querySelectorAll('[aria-current=\"page\"], [aria-current=\"true\"]')]\n        .find((item) => item.getClientRects().length);\n      const fallback = master.querySelector('[role=\"tab\"][aria-selected=\"true\"]') ||\n        master.querySelector('input, button, a');\n      (selected || fallback)?.focus({\n        preventScroll: true\n      });\n    }",
      "origin": "packages/solid-design/src/components/list-details.mjs",
      "line": 127
    }
  }
};
export const definition = {"source":"export const solidListDetails = {\n  styles: {\n    'solid-list-details': styles,\n    'solid-search': search\n  },\n  shortcuts: {\n    'solidSections.arrowdown': function (event) {\n      return this.actions.solidMoveSection(event, 1);\n    },\n    'solidSections.arrowup': function (event) {\n      return this.actions.solidMoveSection(event, -1);\n    },\n    'solidSections.home': function (event) {\n      return this.actions.solidMoveSection(event, 'first');\n    },\n    'solidSections.end': function (event) {\n      return this.actions.solidMoveSection(event, 'last');\n    },\n    'solidSections.tab': function (event) {\n      return this.actions.solidSectionControls(event);\n    },\n    'solidSections.Shift+tab': function (event) {\n      return this.actions.solidReturnSection(event);\n    }\n  },\n  actions: {\n    solidMoveSection(event, direction) {\n      if (!this.container.contains(event.target)) {\n        return true;\n      }\n      const list = event.target.closest('[data-solid-sections]');\n      const current = event.target.closest('button');\n      if (!list || !current) {\n        return true;\n      }\n      const buttons = [];\n      for (const button of list.querySelectorAll('button')) {\n        if (!button.matches(':disabled') && button.getClientRects().length) {\n          buttons.push(button);\n        }\n      }\n      const index = buttons.indexOf(current);\n      if (index === -1 || !buttons.length) {\n        return true;\n      }\n      if (direction === 'first' || direction === 'last') {\n        const button = direction === 'first' ? buttons[0] : buttons.at(-1);\n        button.focus();\n        return;\n      }\n      let next = index + direction;\n      if (next < 0) {\n        next = buttons.length - 1;\n      }\n      else if (next === buttons.length) {\n        next = 0;\n      }\n      buttons[next].focus();\n    },\n    solidFirstSectionControl(layout) {\n      const details = layout.querySelector('.solid-detail, .ds-panels-details');\n      const controls =\n        details?.querySelectorAll(\n          'input, select, textarea, button, a[href], [tabindex]'\n        ) || [];\n      for (const control of controls) {\n        if (\n          control.tabIndex >= 0 &&\n          !control.matches(':disabled') &&\n          !control.classList.contains('solid-list-back') &&\n          !control.closest('[inert]') &&\n          control.getClientRects().length\n        ) {\n          return control;\n        }\n      }\n    },\n    solidSectionControls(event) {\n      if (\n        !this.container.contains(event.target) ||\n        !event.target.closest('[data-solid-sections] button')\n      ) {\n        return true;\n      }\n      const layout = event.target.closest('.solid-list-detail, .solid-list-details');\n      const control = this.actions.solidFirstSectionControl(layout);\n      if (!control) {\n        return true;\n      }\n      control.closest('.solid-detail')?.scrollIntoView({\n        block: 'nearest', inline: 'start', behavior: 'instant'\n      });\n      control.focus();\n    },\n    solidReturnSection(event) {\n      if (!this.container.contains(event.target)) {\n        return true;\n      }\n      const layout = event.target.closest('.solid-list-detail, .solid-list-details');\n      if (!layout) {\n        return true;\n      }\n      const detail = event.target.closest('.solid-detail, .ds-panels-details');\n      const back = detail?.querySelector('.solid-list-back');\n      const fromHeading = event.target.matches('h2[tabindex=\"-1\"]') &&\n        detail && !back?.getClientRects().length;\n      if (!fromHeading &&\n          event.target !== this.actions.solidFirstSectionControl(layout)) {\n        return true;\n      }\n      const selected = [...layout.querySelectorAll(\n        '[data-solid-sections] [aria-current=\"page\"], [data-solid-sections] [aria-current=\"true\"]'\n      )].find((item) => item.getClientRects().length);\n      if (!selected) {\n        return true;\n      }\n      (selected.closest('.solid-master') || selected).scrollIntoView({\n        block: 'nearest', inline: 'start', behavior: 'instant'\n      });\n      selected.focus({ preventScroll: true });\n    }\n  },\n  commands: {\n    solidShowList(button) {\n      const layout = button.closest('.solid-list-detail, .solid-list-details');\n      const master = layout.querySelector('.solid-master, .ds-panels-list');\n      master.scrollIntoView({ block: 'nearest', inline: 'start' });\n      const selected = [...master.querySelectorAll('[aria-current=\"page\"], [aria-current=\"true\"]')]\n        .find((item) => item.getClientRects().length);\n      const fallback = master.querySelector('[role=\"tab\"][aria-selected=\"true\"]') ||\n        master.querySelector('input, button, a');\n      (selected || fallback)?.focus({\n        preventScroll: true\n      });\n    }\n  }\n}","origin":"packages/solid-design/src/components/list-details.mjs"};
