export default {
  "commands": {
    "swb_switchWorkspace": {
      "source": "function swb_switchWorkspace(button, id) {\n      button.closest('[popover]').hidePopover();\n      const workbench = this.runtime.workbench;\n      return workbench.actions.workspaceOperation(() =>\n        workbench.actions.swb_switchWorkspace(id)\n      );\n    }",
      "origin": "apps/launcher/src/components/workspace-home.mjs",
      "line": 331
    }
  }
};
export const definition = {"source":"export const workspaceMenu = {\n  commands: {\n    swb_switchWorkspace(button, id) {\n      button.closest('[popover]').hidePopover();\n      const workbench = this.runtime.workbench;\n      return workbench.actions.workspaceOperation(() =>\n        workbench.actions.swb_switchWorkspace(id)\n      );\n    }\n  }\n}","origin":"apps/launcher/src/components/workspace-home.mjs"};
