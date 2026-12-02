export default {
  "templates": {
    "solid-confirm": {
      "origin": "packages/solid-design/src/confirm.html"
    }
  },
  "styles": {
    "solid-confirm": {
      "origin": "packages/solid-design/src/confirm.css"
    }
  },
  "behaviors": {
    "solidConfirm": {
      "source": "function solidConfirm(dialog) {\n      this.runtime.solidConfirmDialog = dialog;\n      const cancel = (event) => {\n        if (event.defaultPrevented) {\n          return;\n        }\n        event.preventDefault();\n        this.actions.solidResolveConfirm(false);\n      };\n      const close = () => {\n        const finish = this.runtime.solidConfirmResolve;\n        if (finish) {\n          this.runtime.solidConfirmResolve = null;\n          finish(false);\n        }\n      };\n      dialog.addEventListener('cancel', cancel);\n      dialog.addEventListener('close', close);\n      return () => {\n        dialog.removeEventListener('cancel', cancel);\n        dialog.removeEventListener('close', close);\n        for (const animation of dialog.getAnimations()) {\n          animation.cancel();\n        }\n        close();\n      };\n    }",
      "origin": "packages/solid-design/src/components/confirm.mjs",
      "line": 8
    }
  },
  "commands": {
    "solidAcceptConfirm": {
      "source": "function solidAcceptConfirm() {\n      return this.actions.solidResolveConfirm(true);\n    }",
      "origin": "packages/solid-design/src/components/confirm.mjs",
      "line": 37
    },
    "solidCancelConfirm": {
      "source": "function solidCancelConfirm() {\n      return this.actions.solidResolveConfirm(false);\n    }",
      "origin": "packages/solid-design/src/components/confirm.mjs",
      "line": 40
    }
  },
  "actions": {
    "solidConfirm": {
      "source": "async function solidConfirm({\n      context = '',\n      title = 'confirm',\n      message = '',\n      detail = '',\n      confirmLabel = 'Confirm',\n      cancelLabel = 'Cancel',\n      danger = false,\n      focus = danger ? 'cancel' : 'accept'\n    } = {}) {\n      const dialog = this.runtime.solidConfirmDialog ??\n        this.container?.querySelector?.('.solid-confirm-dialog');\n      if (!dialog) {\n        throw new Error('solid-design: Confirmation dialog is not available.');\n      }\n      if (this.runtime.solidConfirmResolve) {\n        const previous = this.runtime.solidConfirmResolve;\n        this.runtime.solidConfirmResolve = null;\n        previous(false);\n      }\n      this.data.solidConfirm = {\n        context,\n        title,\n        message,\n        detail,\n        detailState: { hidden: detail ? null : '' },\n        confirmLabel,\n        cancelLabel,\n        accept: {\n          class: danger\n            ? 'solid-button solid-confirm-accept solid-confirm-danger'\n            : 'solid-button solid-button-primary solid-confirm-accept'\n        }\n      };\n      if (this.binding?.whenIdle) {\n        await this.binding.whenIdle();\n      }\n      const decision = new Promise((resolve) => {\n        this.runtime.solidConfirmResolve = resolve;\n      });\n      const opening = this.actions.solidOpenDialog(dialog);\n      const target = dialog.querySelector(\n        focus === 'cancel' ? '.solid-confirm-cancel' : '.solid-confirm-accept'\n      );\n      target?.focus({ preventScroll: true });\n      await opening;\n      return decision;\n    }",
      "origin": "packages/solid-design/src/components/confirm.mjs",
      "line": 45
    },
    "solidResolveConfirm": {
      "source": "async function solidResolveConfirm(accepted) {\n      const finish = this.runtime.solidConfirmResolve;\n      this.runtime.solidConfirmResolve = null;\n      const dialog = this.runtime.solidConfirmDialog ??\n        this.container?.querySelector?.('.solid-confirm-dialog');\n      if (dialog?.open) {\n        await this.actions.solidCloseDialog(dialog);\n      }\n      finish?.(Boolean(accepted));\n    }",
      "origin": "packages/solid-design/src/components/confirm.mjs",
      "line": 93
    }
  }
};
export const definition = {"source":"export const solidConfirm = {\n  templates: { 'solid-confirm': template },\n  styles: { 'solid-confirm': styles },\n  behaviors: {\n    solidConfirm(dialog) {\n      this.runtime.solidConfirmDialog = dialog;\n      const cancel = (event) => {\n        if (event.defaultPrevented) {\n          return;\n        }\n        event.preventDefault();\n        this.actions.solidResolveConfirm(false);\n      };\n      const close = () => {\n        const finish = this.runtime.solidConfirmResolve;\n        if (finish) {\n          this.runtime.solidConfirmResolve = null;\n          finish(false);\n        }\n      };\n      dialog.addEventListener('cancel', cancel);\n      dialog.addEventListener('close', close);\n      return () => {\n        dialog.removeEventListener('cancel', cancel);\n        dialog.removeEventListener('close', close);\n        for (const animation of dialog.getAnimations()) {\n          animation.cancel();\n        }\n        close();\n      };\n    }\n  },\n  commands: {\n    solidAcceptConfirm() {\n      return this.actions.solidResolveConfirm(true);\n    },\n    solidCancelConfirm() {\n      return this.actions.solidResolveConfirm(false);\n    }\n  },\n  actions: {\n    async solidConfirm({\n      context = '',\n      title = 'confirm',\n      message = '',\n      detail = '',\n      confirmLabel = 'Confirm',\n      cancelLabel = 'Cancel',\n      danger = false,\n      focus = danger ? 'cancel' : 'accept'\n    } = {}) {\n      const dialog = this.runtime.solidConfirmDialog ??\n        this.container?.querySelector?.('.solid-confirm-dialog');\n      if (!dialog) {\n        throw new Error('solid-design: Confirmation dialog is not available.');\n      }\n      if (this.runtime.solidConfirmResolve) {\n        const previous = this.runtime.solidConfirmResolve;\n        this.runtime.solidConfirmResolve = null;\n        previous(false);\n      }\n      this.data.solidConfirm = {\n        context,\n        title,\n        message,\n        detail,\n        detailState: { hidden: detail ? null : '' },\n        confirmLabel,\n        cancelLabel,\n        accept: {\n          class: danger\n            ? 'solid-button solid-confirm-accept solid-confirm-danger'\n            : 'solid-button solid-button-primary solid-confirm-accept'\n        }\n      };\n      if (this.binding?.whenIdle) {\n        await this.binding.whenIdle();\n      }\n      const decision = new Promise((resolve) => {\n        this.runtime.solidConfirmResolve = resolve;\n      });\n      const opening = this.actions.solidOpenDialog(dialog);\n      const target = dialog.querySelector(\n        focus === 'cancel' ? '.solid-confirm-cancel' : '.solid-confirm-accept'\n      );\n      target?.focus({ preventScroll: true });\n      await opening;\n      return decision;\n    },\n    async solidResolveConfirm(accepted) {\n      const finish = this.runtime.solidConfirmResolve;\n      this.runtime.solidConfirmResolve = null;\n      const dialog = this.runtime.solidConfirmDialog ??\n        this.container?.querySelector?.('.solid-confirm-dialog');\n      if (dialog?.open) {\n        await this.actions.solidCloseDialog(dialog);\n      }\n      finish?.(Boolean(accepted));\n    }\n  }\n}","origin":"packages/solid-design/src/components/confirm.mjs"};
