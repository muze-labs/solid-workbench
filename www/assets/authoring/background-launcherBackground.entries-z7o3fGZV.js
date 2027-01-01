export default {
  "templates": {
    "swb-background": {
      "origin": "apps/launcher/src/background.html"
    }
  },
  "styles": {
    "swb-background": {
      "origin": "apps/launcher/src/components/background.css"
    }
  },
  "events": {
    "swbBackgroundError": {
      "kind": "event",
      "source": "{\n      target() {\n        return this.container.querySelector('.swb-launcher-background');\n      },\n      type: 'error',\n      action: 'swb_backgroundFailed'\n    }",
      "origin": "apps/launcher/src/components/background.mjs",
      "line": 8
    }
  },
  "actions": {
    "swb_backgroundFailed": {
      "source": "function swb_backgroundFailed() {\n      this.data.swb_background = { hidden: '', src: null, class: 'launcher-frame' };\n    }",
      "origin": "apps/launcher/src/components/background.mjs",
      "line": 17
    },
    "swb_renderBackground": {
      "source": "function swb_renderBackground() {\n      const entry = this.api.activeWorkspace(this.runtime.persistence.snapshot);\n      const id = entry.background || '';\n      const owner = this.runtime.persistence.owner;\n      const selection = owner + '\\n' + id;\n      if (this.runtime.backgroundSelection === selection) {\n        return;\n      }\n      this.runtime.backgroundSelection = selection;\n      const loading = this.actions.swb_showBackground(id, owner);\n      this.runtime.backgroundReady = loading.catch((error) => {\n        if (this.runtime.backgroundSelection === selection) {\n          this.actions.swb_backgroundFailed();\n          this.runtime.host.message(new Error(\n            error.message + ' Your background choice is retained.', { cause: error }\n          ));\n        }\n      });\n    }",
      "origin": "apps/launcher/src/components/background.mjs",
      "line": 20
    },
    "swb_showBackground": {
      "source": "async function swb_showBackground(id, owner) {\n      const selection = owner + '\\n' + id;\n      this.data.swb_background = { hidden: '', src: null, class: 'launcher-frame' };\n      if (this.runtime.backgroundObjectUrl) {\n        URL.revokeObjectURL(this.runtime.backgroundObjectUrl);\n        this.runtime.backgroundObjectUrl = null;\n      }\n      if (!id) {\n        return;\n      }\n      const blob = await this.api.backgrounds.loadBackground(\n        id,\n        owner,\n        this.runtime.host.session\n      );\n      if (this.runtime.backgroundSelection !== selection) {\n        return;\n      }\n      const url = URL.createObjectURL(blob);\n      this.runtime.backgroundObjectUrl = url;\n      this.data.swb_background = {\n        hidden: null, src: url, class: 'launcher-frame launcher-image'\n      };\n      // Wait for SimplyFlow to bind the blob URL to the actual wallpaper.\n      await this.binding.whenIdle();\n      const image = this.container.querySelector('.swb-launcher-background');\n      if (image?.src === url) {\n        await image.decode();\n      }\n    }",
      "origin": "apps/launcher/src/components/background.mjs",
      "line": 39
    },
    "swb_stageBackground": {
      "source": "async function swb_stageBackground(id) {\n      this.actions.swb_requireOwner();\n      const persistence = this.runtime.persistence;\n      const previous = structuredClone(persistence.snapshot);\n      const next = structuredClone(previous);\n      this.api.activeWorkspace(next).background = id;\n      try {\n        await persistence.stage(next);\n      }\n      catch (error) {\n        persistence.snapshot = previous;\n        throw error;\n      }\n      this.runtime.workspace.extra.directory = next.directory;\n      this.runtime.backgroundSelection = null;\n    }",
      "origin": "apps/launcher/src/components/background.mjs",
      "line": 69
    },
    "swb_syncBackgrounds": {
      "source": "async function swb_syncBackgrounds(session, url) {\n      for (const entry of this.runtime.persistence.snapshot.directory.entries) {\n        if (this.api.backgrounds.isUpload(entry.background || '')) {\n          const uploaded = await this.api.backgrounds.uploadBackground(\n            entry.background,\n            this.runtime.persistence.owner,\n            session,\n            url\n          );\n          const previous = structuredClone(this.runtime.persistence.snapshot);\n          const next = structuredClone(previous);\n          const target = next.directory.entries.find(\n            (item) => item.id === entry.id\n          );\n          // Selecting another photo while uploading supersedes this one.\n          if (target?.background !== entry.background) {\n            continue;\n          }\n          target.background = uploaded;\n          try {\n            await this.runtime.persistence.stage(next);\n          }\n          catch (error) {\n            this.runtime.persistence.snapshot = previous;\n            throw error;\n          }\n          this.runtime.workspace.extra.directory = next.directory;\n        }\n      }\n      this.actions.swb_renderBackground();\n    }",
      "origin": "apps/launcher/src/components/background.mjs",
      "line": 85
    },
    "swb_releaseBackground": {
      "source": "function swb_releaseBackground() {\n      this.runtime.backgroundSelection = null;\n      if (this.runtime.backgroundObjectUrl) {\n        URL.revokeObjectURL(this.runtime.backgroundObjectUrl);\n      }\n    }",
      "origin": "apps/launcher/src/components/background.mjs",
      "line": 116
    }
  }
};
export const definition = {"source":"export const launcherBackground = {\n  templates: { 'swb-background': template },\n  styles: { 'swb-background': styles },\n  events: {\n    swbBackgroundError: {\n      target() {\n        return this.container.querySelector('.swb-launcher-background');\n      },\n      type: 'error',\n      action: 'swb_backgroundFailed'\n    }\n  },\n  actions: {\n    swb_backgroundFailed() {\n      this.data.swb_background = { hidden: '', src: null, class: 'launcher-frame' };\n    },\n    swb_renderBackground() {\n      const entry = this.api.activeWorkspace(this.runtime.persistence.snapshot);\n      const id = entry.background || '';\n      const owner = this.runtime.persistence.owner;\n      const selection = owner + '\\n' + id;\n      if (this.runtime.backgroundSelection === selection) {\n        return;\n      }\n      this.runtime.backgroundSelection = selection;\n      const loading = this.actions.swb_showBackground(id, owner);\n      this.runtime.backgroundReady = loading.catch((error) => {\n        if (this.runtime.backgroundSelection === selection) {\n          this.actions.swb_backgroundFailed();\n          this.runtime.host.message(new Error(\n            error.message + ' Your background choice is retained.', { cause: error }\n          ));\n        }\n      });\n    },\n    async swb_showBackground(id, owner) {\n      const selection = owner + '\\n' + id;\n      this.data.swb_background = { hidden: '', src: null, class: 'launcher-frame' };\n      if (this.runtime.backgroundObjectUrl) {\n        URL.revokeObjectURL(this.runtime.backgroundObjectUrl);\n        this.runtime.backgroundObjectUrl = null;\n      }\n      if (!id) {\n        return;\n      }\n      const blob = await this.api.backgrounds.loadBackground(\n        id,\n        owner,\n        this.runtime.host.session\n      );\n      if (this.runtime.backgroundSelection !== selection) {\n        return;\n      }\n      const url = URL.createObjectURL(blob);\n      this.runtime.backgroundObjectUrl = url;\n      this.data.swb_background = {\n        hidden: null, src: url, class: 'launcher-frame launcher-image'\n      };\n      // Wait for SimplyFlow to bind the blob URL to the actual wallpaper.\n      await this.binding.whenIdle();\n      const image = this.container.querySelector('.swb-launcher-background');\n      if (image?.src === url) {\n        await image.decode();\n      }\n    },\n    async swb_stageBackground(id) {\n      this.actions.swb_requireOwner();\n      const persistence = this.runtime.persistence;\n      const previous = structuredClone(persistence.snapshot);\n      const next = structuredClone(previous);\n      this.api.activeWorkspace(next).background = id;\n      try {\n        await persistence.stage(next);\n      }\n      catch (error) {\n        persistence.snapshot = previous;\n        throw error;\n      }\n      this.runtime.workspace.extra.directory = next.directory;\n      this.runtime.backgroundSelection = null;\n    },\n    async swb_syncBackgrounds(session, url) {\n      for (const entry of this.runtime.persistence.snapshot.directory.entries) {\n        if (this.api.backgrounds.isUpload(entry.background || '')) {\n          const uploaded = await this.api.backgrounds.uploadBackground(\n            entry.background,\n            this.runtime.persistence.owner,\n            session,\n            url\n          );\n          const previous = structuredClone(this.runtime.persistence.snapshot);\n          const next = structuredClone(previous);\n          const target = next.directory.entries.find(\n            (item) => item.id === entry.id\n          );\n          // Selecting another photo while uploading supersedes this one.\n          if (target?.background !== entry.background) {\n            continue;\n          }\n          target.background = uploaded;\n          try {\n            await this.runtime.persistence.stage(next);\n          }\n          catch (error) {\n            this.runtime.persistence.snapshot = previous;\n            throw error;\n          }\n          this.runtime.workspace.extra.directory = next.directory;\n        }\n      }\n      this.actions.swb_renderBackground();\n    },\n    swb_releaseBackground() {\n      this.runtime.backgroundSelection = null;\n      if (this.runtime.backgroundObjectUrl) {\n        URL.revokeObjectURL(this.runtime.backgroundObjectUrl);\n      }\n    }\n  }\n}","origin":"apps/launcher/src/components/background.mjs"};
