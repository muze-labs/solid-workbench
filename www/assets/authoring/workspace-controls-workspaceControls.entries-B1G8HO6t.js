export default {
  "styles": {
    "swb-workspace": {
      "origin": "apps/launcher/src/components/workspace-controls.css"
    }
  },
  "templates": {
    "launcher-workspace": {
      "origin": "apps/launcher/src/workspace.html"
    }
  },
  "commands": {
    "workspaceChanged": {
      "source": "function workspaceChanged(element) {\n      return this.actions.setResource(element.value);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 9
    },
    "restoreWorkspace": {
      "source": "function restoreWorkspace(...values) {\n      return this.actions.handleRestoreWorkspace(...values);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 12
    },
    "restoreInstance": {
      "source": "function restoreInstance(_element, id) {\n      return this.actions.handleRestoreInstance(id);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 15
    },
    "closeInstance": {
      "source": "function closeInstance(_element, id) {\n      return this.actions.handleCloseInstance(id);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 18
    },
    "saveWorkspace": {
      "source": "function saveWorkspace(...values) {\n      return this.actions.handleSaveWorkspace(...values);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 21
    },
    "closeWorkspace": {
      "source": "function closeWorkspace(...values) {\n      return this.actions.handleCloseWorkspace(...values);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 24
    },
    "reviewConflict": {
      "source": "function reviewConflict(...values) {\n      return this.actions.handleReviewConflict(...values);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 27
    },
    "keepLocalWorkspace": {
      "source": "function keepLocalWorkspace(...values) {\n      return this.actions.handleKeepLocalWorkspace(...values);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 30
    },
    "usePodWorkspace": {
      "source": "function usePodWorkspace(...values) {\n      return this.actions.handleUsePodWorkspace(...values);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 33
    },
    "closeLocally": {
      "source": "function closeLocally(...values) {\n      return this.actions.handleCloseLocally(...values);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 36
    }
  },
  "actions": {
    "swb_preferredProvider": {
      "source": "function swb_preferredProvider(capability) {\n      if (!this.runtime.host.selectedWebId) {\n        return;\n      }\n      const key = Object.keys(this.api.providerCapabilities).find(\n        (key) => this.api.providerCapabilities[key] === capability\n      );\n      return key ? this.runtime.host.preferences[key]?.url : undefined;\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 41
    },
    "workspaceMessage": {
      "source": "function (message, remember = false) {\n      this.runtime.workspaceError = null;\n      this.data.workspaceMessage = message;\n      this.data.conflictAction = {\n        hidden: this.runtime.persistence?.conflict ? null : ''\n      };\n      if (remember) {\n        try {\n          sessionStorage.setItem(\n            'solid-apps.workspace-message',\n            JSON.stringify({\n              owner: this.runtime.host.session?.webId || '',\n              message\n            })\n          );\n        }\n        catch {}\n      }\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 50
    },
    "workspaceFailure": {
      "source": "function (error) {\n      if (!this.runtime.persistence?.reviewedDocument) {\n        this.data.conflictReview = { hidden: '' };\n      }\n      this.actions.workspaceMessage(error.message || String(error), true);\n      this.runtime.workspaceError = error;\n      this.runtime.host.message(error);\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 69
    },
    "workspaceOperation": {
      "source": "async function (\n      operation,\n      {\n        network = false,\n        allowConflict = false,\n        message = 'Preparing workspace…'\n      } = {}\n    ) {\n      if (this.runtime.workspaceBusy) {\n        return;\n      }\n      this.runtime.workspaceBusy = true;\n      this.data.workspaceButtons = { disabled: '' };\n      try {\n        if (!this.runtime.workspace || !this.runtime.persistence) {\n          throw new Error('launcher: Workspace is still loading.');\n        }\n        if (network && this.runtime.persistence.conflict && !allowConflict) {\n          throw new Error(\n            'launcher: Pod conflict. Choose Review Pod conflict below.'\n          );\n        }\n        this.actions.workspaceMessage(message);\n        await (network\n          ? this.runtime.host.requireSession().perform(operation)\n          : operation());\n      }\n      catch (error) {\n        this.actions.workspaceFailure(error);\n      }\n      finally {\n        this.runtime.workspaceBusy = false;\n        this.data.workspaceButtons = { disabled: null };\n      }\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 77
    },
    "renderWorkspace": {
      "source": "function () {\n      this.data.swb_restoreApps = {\n        hidden: this.runtime.workspace.instances.size ? null : ''\n      };\n      this.data.workspaceEntries = jaqt.from([...this.runtime.workspace.instances.values()])\n        .where((record) => !record.embedded)\n        .select((record) => ({\n          id: record.entry.id,\n          label: record.entry.label || record.entry.url,\n          status: record.restoreError\n            ? 'Needs attention: ' + record.restoreError\n            : record.registered\n              ? record.ready\n                ? 'Connected'\n                : 'Restoring'\n              : record.win && !record.win.closed\n                ? 'Opening'\n                : 'Saved'\n        }))\n        .toArray();\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 112
    },
    "createWorkspace": {
      "source": "function () {\n      this.runtime.workspace?.dispose();\n      this.runtime.workspace = new this.api.WorkspaceBroker({\n        openAccountControls: (record) => {\n          const app = new URL(record.entry.url);\n          const suiteApps = [\n            'people',\n            'files',\n            'profile',\n            'preferences',\n            'presenter',\n            'viewer',\n            'documents'\n          ];\n          const allowed = suiteApps.some((name) => {\n            const trusted = new URL('../' + name + '/', location.href);\n            return (\n              app.origin === trusted.origin && app.pathname === trusted.pathname\n            );\n          });\n          if (!allowed) {\n            throw new Error('launcher: Account controls are not granted.');\n          }\n          window.focus();\n          return this.runtime.host.view.commands.call('connectDialog');\n        },\n        getContext: (record) => this.actions.swb_contextFor(record),\n        editPreferences: (record, input) =>\n          this.actions.swb_editPreferences(record, input),\n        savePreferences: (record, input) =>\n          this.actions.swb_saveAppPreferences(record, input),\n        resolveProvider: (capability) =>\n          this.actions.swb_preferredProvider(capability),\n        embeddedProviders: [\n          ...['noteBodyProvider', 'pdfViewProvider'].map((key) => ({\n            url: new URL('../documents/', location.href).href,\n            capability: this.api.providerCapabilities[key]\n          })),\n          ...['textViewProvider', 'textCreateProvider', 'textEditProvider'].map(\n            (key) => ({\n              url: new URL('../viewer/', location.href).href,\n              capability: this.api.providerCapabilities[key]\n            })\n          ),\n          {\n            url: new URL('../profile/', location.href).href,\n            capability: this.api.editProfileCapability\n          },\n          {\n            url: new URL('../files/', location.href).href,\n            capability: this.api.browseCapability\n          },\n          {\n            url: new URL('../preferences/', location.href).href,\n            capability: this.api.editPreferencesCapability\n          },\n          {\n            url: new URL('../people/', location.href).href,\n            capability: this.api.selectRecipientCapability\n          },\n          {\n            url: new URL('../viewer/', location.href).href,\n            capability: this.api.viewResourceCapability\n          }\n        ],\n        snapshot: this.runtime.persistence.snapshot,\n        keys: this.runtime.persistence.keys,\n        onMessage: (...args) => this.actions.workspaceNotice(...args),\n        onChange: (...args) => this.actions.stageWorkspace(...args)\n      });\n      this.runtime.host.capabilityBroker = this.runtime.workspace;\n      this.runtime.workspace.presentation =\n        this.runtime.host.preferences.launchTarget;\n      this.data.resource =\n        this.runtime.persistence.snapshot.launcher?.resource || '';\n      this.actions.renderWorkspace();\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 133
    },
    "preparePod": {
      "source": "async function ({ forWrite = false } = {}) {\n      const session = this.runtime.host.requireSession();\n      const url = this.runtime.host.resource('workspace');\n      if (\n        this.runtime.persistence.session !== session ||\n        this.runtime.persistence.url !== url ||\n        !this.runtime.persistence.document ||\n        (!this.runtime.persistence.prepared &&\n          !this.runtime.persistence.conflict)\n      ) {\n        await this.runtime.persistence.bind(session, url, { forWrite });\n        if (\n          ![...this.runtime.workspace.instances.values()].some(\n            (record) => record.win\n          )\n        ) {\n          this.actions.createWorkspace();\n        }\n      }\n      return { session, url };\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 210
    },
    "saveWorkspace": {
      "source": "async function (close = false) {\n      this.actions.workspaceMessage('Collecting the latest app state…');\n      await this.runtime.workspace.checkpoint();\n      const { session, url } = await this.actions.preparePod({\n        forWrite: true\n      });\n      this.actions.workspaceMessage(\n        'Saving workspace to your Pod… Complete sign-in if requested.'\n      );\n      await this.actions.swb_syncBackgrounds(session, url);\n      for (const entry of this.runtime.persistence.snapshot.directory\n        ?.entries || []) {\n        const store =\n          entry.id === this.runtime.persistence.snapshot.directory.active\n            ? this.runtime.store\n            : await this.actions.swb_openShortcuts(entry);\n        if (store.resourceUrl) {\n          await store.connect(session, store.resourceUrl);\n        }\n      }\n      this.actions.render();\n      if (!(await this.runtime.persistence.save(session, url))) {\n        throw new Error(\n          'launcher: State changed during saving. Save again before closing.'\n        );\n      }\n      this.actions.workspaceMessage('Workspace saved to your Solid Pod.', true);\n      if (close) {\n        this.runtime.persistence.skipExit = true;\n        await this.runtime.workspace.closeApps();\n        this.actions.renderWorkspace();\n        this.runtime.host.message('Workspace saved and managed apps closed.');\n        this.actions.workspaceMessage(\n          'Workspace saved and managed apps closed. You can close this tab.',\n          true\n        );\n        window.close();\n      }\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 231
    },
    "attemptExit": {
      "source": "function () {\n      if (\n        this.runtime.exitAttempted ||\n        !this.runtime.persistence ||\n        !this.runtime.host.session\n      ) {\n        return;\n      }\n      this.runtime.exitAttempted = true;\n      this.runtime.persistence.attemptExit(\n        this.runtime.host.session,\n        this.runtime.host.resource('workspace')\n      );\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 270
    },
    "handleRestoreWorkspace": {
      "source": "function handleRestoreWorkspace() {\n      this.runtime.workspace?.restore();\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 284
    },
    "handleRestoreInstance": {
      "source": "function handleRestoreInstance(id) {\n      const record = this.runtime.workspace.instances.get(id);\n      this.runtime.workspace.open(record.entry.url, { id });\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 287
    },
    "handleCloseInstance": {
      "source": "function handleCloseInstance(id) {\n      this.runtime.host.run(() => this.runtime.workspace.remove(id));\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 291
    },
    "handleSaveWorkspace": {
      "source": "function handleSaveWorkspace() {\n      this.actions.workspaceOperation(() => this.actions.saveWorkspace(), {\n        network: true\n      });\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 294
    },
    "handleCloseWorkspace": {
      "source": "function handleCloseWorkspace() {\n      this.actions.workspaceOperation(() => this.actions.saveWorkspace(true), {\n        network: true\n      });\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 299
    },
    "handleReviewConflict": {
      "source": "function handleReviewConflict() {\n      this.actions.workspaceOperation(\n        async () => {\n          const { local, remote } =\n            await this.runtime.persistence.reviewConflict(\n              this.runtime.host.requireSession(),\n              this.runtime.host.resource('workspace')\n            );\n          if (!this.runtime.persistence.conflict) {\n            this.data.conflictReview = { hidden: '' };\n            this.actions.workspaceMessage(\n              'Latest Pod version loaded. You can retry Save & close.',\n              true\n            );\n            return;\n          }\n          this.data.localVersion = JSON.stringify(local, null, 2);\n          this.data.podVersion = JSON.stringify(remote, null, 2);\n          this.data.conflictReview = { hidden: null };\n          this.actions.workspaceMessage(\n            'Review both versions, then choose which workspace to keep.'\n          );\n        },\n        {\n          network: true,\n          allowConflict: true,\n          message: 'Reading the latest Pod version…'\n        }\n      );\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 304
    },
    "handleKeepLocalWorkspace": {
      "source": "function handleKeepLocalWorkspace() {\n      this.actions.workspaceOperation(\n        async () => {\n          await this.runtime.persistence.resolveConflict(\n            this.runtime.host.requireSession(),\n            this.runtime.host.resource('workspace'),\n            'local'\n          );\n          this.data.conflictReview = { hidden: '' };\n          await this.actions.saveWorkspace();\n        },\n        { network: true, allowConflict: true }\n      );\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 334
    },
    "handleUsePodWorkspace": {
      "source": "function handleUsePodWorkspace() {\n      this.actions.workspaceOperation(async () => {\n        await this.runtime.workspace.prepareViewsForClose();\n        this.runtime.workspace.closing = true;\n        try {\n          await this.runtime.persistence.resolveConflict(\n            this.runtime.host.requireSession(),\n            this.runtime.host.resource('workspace'),\n            'pod'\n          );\n        }\n        catch (error) {\n          this.runtime.workspace.closing = false;\n          throw error;\n        }\n        await this.runtime.workspace.closeApps();\n        this.actions.createWorkspace();\n        this.data.conflictReview = { hidden: '' };\n        this.runtime.workspace.restore();\n        this.actions.workspaceMessage(\n          'Using the Pod workspace. Restore apps if popups were blocked.',\n          true\n        );\n      });\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 348
    },
    "handleCloseLocally": {
      "source": "function handleCloseLocally() {\n      this.actions.workspaceOperation(async () => {\n        await this.runtime.workspace.checkpoint();\n        await this.runtime.persistence.work.catch(() => {});\n        await this.runtime.persistence.persist();\n        this.runtime.persistence.skipExit = true;\n        await this.runtime.workspace.closeApps();\n        this.actions.renderWorkspace();\n        this.runtime.host.message(\n          'Locally saved workspace retained; managed apps closed.'\n        );\n        this.actions.workspaceMessage(\n          'Locally saved workspace retained; managed apps closed. ' +\n            'You can close this tab.',\n          true\n        );\n        window.close();\n      });\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 373
    },
    "setResource": {
      "source": "function setResource(value) {\n      if (this.runtime.workspace) {\n        this.runtime.workspace.launcherState.resource = value;\n        return this.runtime.host.run(() => this.runtime.workspace.changed());\n      }\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 392
    },
    "workspaceNotice": {
      "source": "function workspaceNotice(message) {\n      return this.actions.workspaceFailure(new Error(message));\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 398
    },
    "stageWorkspace": {
      "source": "async function stageWorkspace(snapshot, keys) {\n      if (this.runtime.workspace?.closing) {\n        return;\n      }\n      await this.runtime.persistence.stage(\n        {\n          ...snapshot,\n          directory: this.runtime.persistence.snapshot.directory\n        },\n        keys\n      );\n      this.actions.renderWorkspace();\n    }",
      "origin": "apps/launcher/src/components/workspace-controls.mjs",
      "line": 401
    }
  }
};
export const definition = {"source":"export const workspaceControls = {\n  styles: { 'swb-workspace': styles },\n  templates: { 'launcher-workspace': sourceLauncherWorkspace },\n  commands: {\n    workspaceChanged(element) {\n      return this.actions.setResource(element.value);\n    },\n    restoreWorkspace(...values) {\n      return this.actions.handleRestoreWorkspace(...values);\n    },\n    restoreInstance(_element, id) {\n      return this.actions.handleRestoreInstance(id);\n    },\n    closeInstance(_element, id) {\n      return this.actions.handleCloseInstance(id);\n    },\n    saveWorkspace(...values) {\n      return this.actions.handleSaveWorkspace(...values);\n    },\n    closeWorkspace(...values) {\n      return this.actions.handleCloseWorkspace(...values);\n    },\n    reviewConflict(...values) {\n      return this.actions.handleReviewConflict(...values);\n    },\n    keepLocalWorkspace(...values) {\n      return this.actions.handleKeepLocalWorkspace(...values);\n    },\n    usePodWorkspace(...values) {\n      return this.actions.handleUsePodWorkspace(...values);\n    },\n    closeLocally(...values) {\n      return this.actions.handleCloseLocally(...values);\n    }\n  },\n  actions: {\n    swb_preferredProvider(capability) {\n      if (!this.runtime.host.selectedWebId) {\n        return;\n      }\n      const key = Object.keys(this.api.providerCapabilities).find(\n        (key) => this.api.providerCapabilities[key] === capability\n      );\n      return key ? this.runtime.host.preferences[key]?.url : undefined;\n    },\n    workspaceMessage: function (message, remember = false) {\n      this.runtime.workspaceError = null;\n      this.data.workspaceMessage = message;\n      this.data.conflictAction = {\n        hidden: this.runtime.persistence?.conflict ? null : ''\n      };\n      if (remember) {\n        try {\n          sessionStorage.setItem(\n            'solid-apps.workspace-message',\n            JSON.stringify({\n              owner: this.runtime.host.session?.webId || '',\n              message\n            })\n          );\n        }\n        catch {}\n      }\n    },\n    workspaceFailure: function (error) {\n      if (!this.runtime.persistence?.reviewedDocument) {\n        this.data.conflictReview = { hidden: '' };\n      }\n      this.actions.workspaceMessage(error.message || String(error), true);\n      this.runtime.workspaceError = error;\n      this.runtime.host.message(error);\n    },\n    workspaceOperation: async function (\n      operation,\n      {\n        network = false,\n        allowConflict = false,\n        message = 'Preparing workspace…'\n      } = {}\n    ) {\n      if (this.runtime.workspaceBusy) {\n        return;\n      }\n      this.runtime.workspaceBusy = true;\n      this.data.workspaceButtons = { disabled: '' };\n      try {\n        if (!this.runtime.workspace || !this.runtime.persistence) {\n          throw new Error('launcher: Workspace is still loading.');\n        }\n        if (network && this.runtime.persistence.conflict && !allowConflict) {\n          throw new Error(\n            'launcher: Pod conflict. Choose Review Pod conflict below.'\n          );\n        }\n        this.actions.workspaceMessage(message);\n        await (network\n          ? this.runtime.host.requireSession().perform(operation)\n          : operation());\n      }\n      catch (error) {\n        this.actions.workspaceFailure(error);\n      }\n      finally {\n        this.runtime.workspaceBusy = false;\n        this.data.workspaceButtons = { disabled: null };\n      }\n    },\n    renderWorkspace: function () {\n      this.data.swb_restoreApps = {\n        hidden: this.runtime.workspace.instances.size ? null : ''\n      };\n      this.data.workspaceEntries = jaqt.from([...this.runtime.workspace.instances.values()])\n        .where((record) => !record.embedded)\n        .select((record) => ({\n          id: record.entry.id,\n          label: record.entry.label || record.entry.url,\n          status: record.restoreError\n            ? 'Needs attention: ' + record.restoreError\n            : record.registered\n              ? record.ready\n                ? 'Connected'\n                : 'Restoring'\n              : record.win && !record.win.closed\n                ? 'Opening'\n                : 'Saved'\n        }))\n        .toArray();\n    },\n    createWorkspace: function () {\n      this.runtime.workspace?.dispose();\n      this.runtime.workspace = new this.api.WorkspaceBroker({\n        openAccountControls: (record) => {\n          const app = new URL(record.entry.url);\n          const suiteApps = [\n            'people',\n            'files',\n            'profile',\n            'preferences',\n            'presenter',\n            'viewer',\n            'documents'\n          ];\n          const allowed = suiteApps.some((name) => {\n            const trusted = new URL('../' + name + '/', location.href);\n            return (\n              app.origin === trusted.origin && app.pathname === trusted.pathname\n            );\n          });\n          if (!allowed) {\n            throw new Error('launcher: Account controls are not granted.');\n          }\n          window.focus();\n          return this.runtime.host.view.commands.call('connectDialog');\n        },\n        getContext: (record) => this.actions.swb_contextFor(record),\n        editPreferences: (record, input) =>\n          this.actions.swb_editPreferences(record, input),\n        savePreferences: (record, input) =>\n          this.actions.swb_saveAppPreferences(record, input),\n        resolveProvider: (capability) =>\n          this.actions.swb_preferredProvider(capability),\n        embeddedProviders: [\n          ...['noteBodyProvider', 'pdfViewProvider'].map((key) => ({\n            url: new URL('../documents/', location.href).href,\n            capability: this.api.providerCapabilities[key]\n          })),\n          ...['textViewProvider', 'textCreateProvider', 'textEditProvider'].map(\n            (key) => ({\n              url: new URL('../viewer/', location.href).href,\n              capability: this.api.providerCapabilities[key]\n            })\n          ),\n          {\n            url: new URL('../profile/', location.href).href,\n            capability: this.api.editProfileCapability\n          },\n          {\n            url: new URL('../files/', location.href).href,\n            capability: this.api.browseCapability\n          },\n          {\n            url: new URL('../preferences/', location.href).href,\n            capability: this.api.editPreferencesCapability\n          },\n          {\n            url: new URL('../people/', location.href).href,\n            capability: this.api.selectRecipientCapability\n          },\n          {\n            url: new URL('../viewer/', location.href).href,\n            capability: this.api.viewResourceCapability\n          }\n        ],\n        snapshot: this.runtime.persistence.snapshot,\n        keys: this.runtime.persistence.keys,\n        onMessage: (...args) => this.actions.workspaceNotice(...args),\n        onChange: (...args) => this.actions.stageWorkspace(...args)\n      });\n      this.runtime.host.capabilityBroker = this.runtime.workspace;\n      this.runtime.workspace.presentation =\n        this.runtime.host.preferences.launchTarget;\n      this.data.resource =\n        this.runtime.persistence.snapshot.launcher?.resource || '';\n      this.actions.renderWorkspace();\n    },\n    preparePod: async function ({ forWrite = false } = {}) {\n      const session = this.runtime.host.requireSession();\n      const url = this.runtime.host.resource('workspace');\n      if (\n        this.runtime.persistence.session !== session ||\n        this.runtime.persistence.url !== url ||\n        !this.runtime.persistence.document ||\n        (!this.runtime.persistence.prepared &&\n          !this.runtime.persistence.conflict)\n      ) {\n        await this.runtime.persistence.bind(session, url, { forWrite });\n        if (\n          ![...this.runtime.workspace.instances.values()].some(\n            (record) => record.win\n          )\n        ) {\n          this.actions.createWorkspace();\n        }\n      }\n      return { session, url };\n    },\n    saveWorkspace: async function (close = false) {\n      this.actions.workspaceMessage('Collecting the latest app state…');\n      await this.runtime.workspace.checkpoint();\n      const { session, url } = await this.actions.preparePod({\n        forWrite: true\n      });\n      this.actions.workspaceMessage(\n        'Saving workspace to your Pod… Complete sign-in if requested.'\n      );\n      await this.actions.swb_syncBackgrounds(session, url);\n      for (const entry of this.runtime.persistence.snapshot.directory\n        ?.entries || []) {\n        const store =\n          entry.id === this.runtime.persistence.snapshot.directory.active\n            ? this.runtime.store\n            : await this.actions.swb_openShortcuts(entry);\n        if (store.resourceUrl) {\n          await store.connect(session, store.resourceUrl);\n        }\n      }\n      this.actions.render();\n      if (!(await this.runtime.persistence.save(session, url))) {\n        throw new Error(\n          'launcher: State changed during saving. Save again before closing.'\n        );\n      }\n      this.actions.workspaceMessage('Workspace saved to your Solid Pod.', true);\n      if (close) {\n        this.runtime.persistence.skipExit = true;\n        await this.runtime.workspace.closeApps();\n        this.actions.renderWorkspace();\n        this.runtime.host.message('Workspace saved and managed apps closed.');\n        this.actions.workspaceMessage(\n          'Workspace saved and managed apps closed. You can close this tab.',\n          true\n        );\n        window.close();\n      }\n    },\n    attemptExit: function () {\n      if (\n        this.runtime.exitAttempted ||\n        !this.runtime.persistence ||\n        !this.runtime.host.session\n      ) {\n        return;\n      }\n      this.runtime.exitAttempted = true;\n      this.runtime.persistence.attemptExit(\n        this.runtime.host.session,\n        this.runtime.host.resource('workspace')\n      );\n    },\n    handleRestoreWorkspace() {\n      this.runtime.workspace?.restore();\n    },\n    handleRestoreInstance(id) {\n      const record = this.runtime.workspace.instances.get(id);\n      this.runtime.workspace.open(record.entry.url, { id });\n    },\n    handleCloseInstance(id) {\n      this.runtime.host.run(() => this.runtime.workspace.remove(id));\n    },\n    handleSaveWorkspace() {\n      this.actions.workspaceOperation(() => this.actions.saveWorkspace(), {\n        network: true\n      });\n    },\n    handleCloseWorkspace() {\n      this.actions.workspaceOperation(() => this.actions.saveWorkspace(true), {\n        network: true\n      });\n    },\n    handleReviewConflict() {\n      this.actions.workspaceOperation(\n        async () => {\n          const { local, remote } =\n            await this.runtime.persistence.reviewConflict(\n              this.runtime.host.requireSession(),\n              this.runtime.host.resource('workspace')\n            );\n          if (!this.runtime.persistence.conflict) {\n            this.data.conflictReview = { hidden: '' };\n            this.actions.workspaceMessage(\n              'Latest Pod version loaded. You can retry Save & close.',\n              true\n            );\n            return;\n          }\n          this.data.localVersion = JSON.stringify(local, null, 2);\n          this.data.podVersion = JSON.stringify(remote, null, 2);\n          this.data.conflictReview = { hidden: null };\n          this.actions.workspaceMessage(\n            'Review both versions, then choose which workspace to keep.'\n          );\n        },\n        {\n          network: true,\n          allowConflict: true,\n          message: 'Reading the latest Pod version…'\n        }\n      );\n    },\n    handleKeepLocalWorkspace() {\n      this.actions.workspaceOperation(\n        async () => {\n          await this.runtime.persistence.resolveConflict(\n            this.runtime.host.requireSession(),\n            this.runtime.host.resource('workspace'),\n            'local'\n          );\n          this.data.conflictReview = { hidden: '' };\n          await this.actions.saveWorkspace();\n        },\n        { network: true, allowConflict: true }\n      );\n    },\n    handleUsePodWorkspace() {\n      this.actions.workspaceOperation(async () => {\n        await this.runtime.workspace.prepareViewsForClose();\n        this.runtime.workspace.closing = true;\n        try {\n          await this.runtime.persistence.resolveConflict(\n            this.runtime.host.requireSession(),\n            this.runtime.host.resource('workspace'),\n            'pod'\n          );\n        }\n        catch (error) {\n          this.runtime.workspace.closing = false;\n          throw error;\n        }\n        await this.runtime.workspace.closeApps();\n        this.actions.createWorkspace();\n        this.data.conflictReview = { hidden: '' };\n        this.runtime.workspace.restore();\n        this.actions.workspaceMessage(\n          'Using the Pod workspace. Restore apps if popups were blocked.',\n          true\n        );\n      });\n    },\n    handleCloseLocally() {\n      this.actions.workspaceOperation(async () => {\n        await this.runtime.workspace.checkpoint();\n        await this.runtime.persistence.work.catch(() => {});\n        await this.runtime.persistence.persist();\n        this.runtime.persistence.skipExit = true;\n        await this.runtime.workspace.closeApps();\n        this.actions.renderWorkspace();\n        this.runtime.host.message(\n          'Locally saved workspace retained; managed apps closed.'\n        );\n        this.actions.workspaceMessage(\n          'Locally saved workspace retained; managed apps closed. ' +\n            'You can close this tab.',\n          true\n        );\n        window.close();\n      });\n    },\n    setResource(value) {\n      if (this.runtime.workspace) {\n        this.runtime.workspace.launcherState.resource = value;\n        return this.runtime.host.run(() => this.runtime.workspace.changed());\n      }\n    },\n    workspaceNotice(message) {\n      return this.actions.workspaceFailure(new Error(message));\n    },\n    async stageWorkspace(snapshot, keys) {\n      if (this.runtime.workspace?.closing) {\n        return;\n      }\n      await this.runtime.persistence.stage(\n        {\n          ...snapshot,\n          directory: this.runtime.persistence.snapshot.directory\n        },\n        keys\n      );\n      this.actions.renderWorkspace();\n    }\n  }\n}","origin":"apps/launcher/src/components/workspace-controls.mjs"};
