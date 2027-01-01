export default {
  "events": {
    "muzeSolidUiOffline": {
      "kind": "event",
      "source": "{\n      target: 'window',\n      type: 'offline',\n      action: 'muzeSolidUiAccountStatus'\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 3
    },
    "swbAccountStorage": {
      "kind": "event",
      "source": "{\n      target: 'window',\n      type: 'storage',\n      action: 'accountRemoved'\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 8
    },
    "swbPreferencesOnline": {
      "kind": "event",
      "source": "{\n      target: 'window',\n      type: 'online',\n      action: 'swb_refreshPreferences'\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 13
    },
    "swbPreferencesVisible": {
      "kind": "event",
      "source": "{\n      target() {\n        return this.container.ownerDocument;\n      },\n      type: 'visibilitychange',\n      action: 'swb_refreshPreferences'\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 18
    },
    "swbAccountLaunchChange": {
      "kind": "event",
      "source": "{\n      target: 'window',\n      type: 'hashchange',\n      action: 'launchChanged',\n      when() {\n        return this.runtime.acceptLaunch;\n      }\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 25
    },
    "muzeSolidUiCornerResize": {
      "kind": "event",
      "source": "{\n      subscribe(notify) {\n        const corner = this.container?.querySelector?.('.solid-app-corner');\n        if (!corner || typeof ResizeObserver === 'undefined') {\n          return () => {};\n        }\n        const observer = new ResizeObserver(notify);\n        observer.observe(corner);\n        return () => observer.disconnect();\n      },\n      action: 'muzeSolidUiMeasureCorner'\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 33
    }
  },
  "actions": {
    "muzeSolidUiMeasureCorner": {
      "source": "function muzeSolidUiMeasureCorner() {\n      const corner = this.container?.querySelector?.('.solid-app-corner');\n      const root = this.runtime.root;\n      if (!corner || !root?.style) {\n        return;\n      }\n      const width = Math.ceil(corner.getBoundingClientRect().width);\n      root.style.setProperty('--solid-corner-inline-size', width + 'px');\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 47
    },
    "initialize": {
      "source": "function initialize() {\n      this.runtime.preferences = this.api.preferenceConsumer({\n        getSession: () => this.runtime.session,\n        getOwner: () => this.runtime.host.selectedWebId,\n        onChange: (values) => {\n          this.runtime.settings = {\n            ...values,\n            ...this.runtime.workspaceContext?.settings\n          };\n          const error = this.runtime.messageError;\n          if (error?.preferenceConflicts &&\n              !this.runtime.preferences.state?.pending().length) {\n            if (this.data.solidNotice?.text === this.data.message) {\n              this.actions.solidHideToast();\n            }\n            this.actions.message('');\n          }\n          this.runtime.host.onPreferences?.(this.runtime.settings);\n          this.actions.muzeSolidUiPublishAccount?.();\n        }\n      });\n      this.api.applyPreferences(this.runtime.settings);\n      this.actions.muzeSolidUiAccountStatus();\n      let remembered = '';\n      try {\n        remembered = localStorage.getItem('solid-apps.webId') || '';\n        if (remembered) {\n          remembered = this.api.httpUrl(remembered);\n        }\n      }\n      catch {}\n      const launch = this.runtime.host.launch;\n      const different =\n        launch.webId && remembered && launch.webId !== remembered;\n      const webId = launch.webId || remembered;\n      this.runtime.selectedWebId = remembered || launch.webId || '';\n      this.actions.muzeSolidUiAccountStatus();\n      this.runtime.preferences\n        .refresh()\n        .catch((error) => this.actions.message(error));\n\n      const localAccount = window.top !== window\n        ? Promise.resolve()\n        : (remembered\n          ? this.runtime.accountIndex.bindAccount(remembered, { promote: false })\n          : this.runtime.accountIndex.ensurePlaceholder()\n        ).catch((error) => this.actions.message(error));\n      this.runtime.host.ready = localAccount;\n      if (different) {\n        this.actions.message(\n          'This link names a different WebID. Open account to connect before opening it.'\n        );\n      }\n      else if (webId && !this.runtime.host.launchError) {\n        this.runtime.host.ready = new Promise((resolve) => {\n          setTimeout(\n            () =>\n              localAccount.then(() => this.actions.run(\n                () => this.actions.restoreAccount(webId)\n              )).finally(resolve),\n            0\n          );\n        });\n      }\n      this.eventBindings.start();\n      this.actions.muzeSolidUiMeasureCorner();\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 56
    },
    "swb_refreshPreferences": {
      "source": "async function swb_refreshPreferences() {\n      this.actions.muzeSolidUiAccountStatus();\n      this.actions.muzeSolidUiRefreshPendingProfile();\n      if (document.visibilityState !== 'hidden') {\n        try {\n          await this.runtime.preferences.refresh();\n          const session = this.runtime.session;\n          if (session && navigator.onLine) {\n            await session.perform(\n              () => this.runtime.preferences.load(session),\n              { interactive: false }\n            );\n          }\n        }\n        catch (error) {\n          this.actions.message(error);\n        }\n      }\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 123
    },
    "launchChanged": {
      "source": "function launchChanged() {\n      try {\n        const parsed = this.api.parseLaunchUrl(location.href);\n        const next = parsed.context;\n        const address = this.runtime.addressLaunch;\n        if (\n          !this.runtime.host.launchError &&\n          next.webId === address.webId &&\n          next.resource === address.resource\n        ) {\n          if (parsed.url !== location.href) {\n            history.replaceState(history.state, '', parsed.url);\n            this.runtime.addressLaunch = { webId: '', resource: '' };\n          }\n          return;\n        }\n      }\n      catch {}\n      window.location.reload();\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 142
    },
    "cleanup": {
      "source": "function cleanup() {\n      this.actions.muzeSolidUiCleanupAccount();\n      this.actions.muzeSolidUiCleanupCapability();\n      this.runtime.accountBroker?.dispose();\n    }",
      "origin": "packages/solid-app-ui/src/components/account-lifecycle.mjs",
      "line": 162
    }
  }
};
export const definition = {"source":"export const accountLifecycle = {\n  events: {\n    muzeSolidUiOffline: {\n      target: 'window',\n      type: 'offline',\n      action: 'muzeSolidUiAccountStatus'\n    },\n    swbAccountStorage: {\n      target: 'window',\n      type: 'storage',\n      action: 'accountRemoved'\n    },\n    swbPreferencesOnline: {\n      target: 'window',\n      type: 'online',\n      action: 'swb_refreshPreferences'\n    },\n    swbPreferencesVisible: {\n      target() {\n        return this.container.ownerDocument;\n      },\n      type: 'visibilitychange',\n      action: 'swb_refreshPreferences'\n    },\n    swbAccountLaunchChange: {\n      target: 'window',\n      type: 'hashchange',\n      action: 'launchChanged',\n      when() {\n        return this.runtime.acceptLaunch;\n      }\n    },\n    muzeSolidUiCornerResize: {\n      subscribe(notify) {\n        const corner = this.container?.querySelector?.('.solid-app-corner');\n        if (!corner || typeof ResizeObserver === 'undefined') {\n          return () => {};\n        }\n        const observer = new ResizeObserver(notify);\n        observer.observe(corner);\n        return () => observer.disconnect();\n      },\n      action: 'muzeSolidUiMeasureCorner'\n    }\n  },\n  actions: {\n    muzeSolidUiMeasureCorner() {\n      const corner = this.container?.querySelector?.('.solid-app-corner');\n      const root = this.runtime.root;\n      if (!corner || !root?.style) {\n        return;\n      }\n      const width = Math.ceil(corner.getBoundingClientRect().width);\n      root.style.setProperty('--solid-corner-inline-size', width + 'px');\n    },\n    initialize() {\n      this.runtime.preferences = this.api.preferenceConsumer({\n        getSession: () => this.runtime.session,\n        getOwner: () => this.runtime.host.selectedWebId,\n        onChange: (values) => {\n          this.runtime.settings = {\n            ...values,\n            ...this.runtime.workspaceContext?.settings\n          };\n          const error = this.runtime.messageError;\n          if (error?.preferenceConflicts &&\n              !this.runtime.preferences.state?.pending().length) {\n            if (this.data.solidNotice?.text === this.data.message) {\n              this.actions.solidHideToast();\n            }\n            this.actions.message('');\n          }\n          this.runtime.host.onPreferences?.(this.runtime.settings);\n          this.actions.muzeSolidUiPublishAccount?.();\n        }\n      });\n      this.api.applyPreferences(this.runtime.settings);\n      this.actions.muzeSolidUiAccountStatus();\n      let remembered = '';\n      try {\n        remembered = localStorage.getItem('solid-apps.webId') || '';\n        if (remembered) {\n          remembered = this.api.httpUrl(remembered);\n        }\n      }\n      catch {}\n      const launch = this.runtime.host.launch;\n      const different =\n        launch.webId && remembered && launch.webId !== remembered;\n      const webId = launch.webId || remembered;\n      this.runtime.selectedWebId = remembered || launch.webId || '';\n      this.actions.muzeSolidUiAccountStatus();\n      this.runtime.preferences\n        .refresh()\n        .catch((error) => this.actions.message(error));\n\n      const localAccount = window.top !== window\n        ? Promise.resolve()\n        : (remembered\n          ? this.runtime.accountIndex.bindAccount(remembered, { promote: false })\n          : this.runtime.accountIndex.ensurePlaceholder()\n        ).catch((error) => this.actions.message(error));\n      this.runtime.host.ready = localAccount;\n      if (different) {\n        this.actions.message(\n          'This link names a different WebID. Open account to connect before opening it.'\n        );\n      }\n      else if (webId && !this.runtime.host.launchError) {\n        this.runtime.host.ready = new Promise((resolve) => {\n          setTimeout(\n            () =>\n              localAccount.then(() => this.actions.run(\n                () => this.actions.restoreAccount(webId)\n              )).finally(resolve),\n            0\n          );\n        });\n      }\n      this.eventBindings.start();\n      this.actions.muzeSolidUiMeasureCorner();\n    },\n    async swb_refreshPreferences() {\n      this.actions.muzeSolidUiAccountStatus();\n      this.actions.muzeSolidUiRefreshPendingProfile();\n      if (document.visibilityState !== 'hidden') {\n        try {\n          await this.runtime.preferences.refresh();\n          const session = this.runtime.session;\n          if (session && navigator.onLine) {\n            await session.perform(\n              () => this.runtime.preferences.load(session),\n              { interactive: false }\n            );\n          }\n        }\n        catch (error) {\n          this.actions.message(error);\n        }\n      }\n    },\n    launchChanged() {\n      try {\n        const parsed = this.api.parseLaunchUrl(location.href);\n        const next = parsed.context;\n        const address = this.runtime.addressLaunch;\n        if (\n          !this.runtime.host.launchError &&\n          next.webId === address.webId &&\n          next.resource === address.resource\n        ) {\n          if (parsed.url !== location.href) {\n            history.replaceState(history.state, '', parsed.url);\n            this.runtime.addressLaunch = { webId: '', resource: '' };\n          }\n          return;\n        }\n      }\n      catch {}\n      window.location.reload();\n    },\n    cleanup() {\n      this.actions.muzeSolidUiCleanupAccount();\n      this.actions.muzeSolidUiCleanupCapability();\n      this.runtime.accountBroker?.dispose();\n    }\n  }\n}","origin":"packages/solid-app-ui/src/components/account-lifecycle.mjs"};
