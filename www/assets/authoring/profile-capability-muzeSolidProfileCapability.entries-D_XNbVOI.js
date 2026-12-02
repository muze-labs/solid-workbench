export default {
  "actions": {
    "muzeSolidProfileReceive": {
      "source": "async function muzeSolidProfileReceive(event) {\n      if (this.runtime.muzeSolidProfileRequest) {\n        return this.runtime.host.managed.respond(event.id, {\n          error: {\n            code: 'busy',\n            message: 'Profile is handling another request.'\n          }\n        });\n      }\n      const subject = event.input?.['@id'];\n      if (\n        event.capability !== this.api.editProfileCapability ||\n        typeof subject !== 'string' ||\n        Object.keys(event.input).some((name) => name !== '@id')\n      ) {\n        return this.runtime.host.managed.respond(event.id, {\n          error: { code: 'invalid', message: 'Unsupported profile request.' }\n        });\n      }\n      this.runtime.muzeSolidProfileRequest = event;\n      await this.actions.muzeSolidProfileOpen();\n    }",
      "origin": "apps/profile/src/components/profile-capability.mjs",
      "line": 3
    },
    "muzeSolidProfileOpen": {
      "source": "async function muzeSolidProfileOpen() {\n      const request = this.runtime.muzeSolidProfileRequest;\n      if (!request) {\n        return;\n      }\n      const session = this.runtime.host.session;\n      if (!session) {\n        this.runtime.host.message('Connect to Solid to edit your profile.');\n      }\n      else if (request.input['@id'] !== session.webId) {\n        await this.runtime.host.managed.respond(request.id, {\n          error: {\n            code: 'denied',\n            message: 'Connect as the requested profile owner.'\n          }\n        });\n        this.runtime.muzeSolidProfileRequest = null;\n        return;\n      }\n      else {\n        await this.runtime.host.run(\n          () => this.actions.showRemote(session.webId),\n          { network: true }\n        );\n      }\n      await this.binding.whenIdle();\n      this.runtime.host.managed.presentationReady({\n        ownHeader: this.runtime.host.embedded\n      });\n    }",
      "origin": "apps/profile/src/components/profile-capability.mjs",
      "line": 25
    },
    "muzeSolidProfileComplete": {
      "source": "async function muzeSolidProfileComplete(url) {\n      const request = this.runtime.muzeSolidProfileRequest;\n      if (!request) {\n        return;\n      }\n      await this.runtime.host.managed.respond(request.id, {\n        result: { '@id': url }\n      });\n      this.runtime.muzeSolidProfileRequest = null;\n    }",
      "origin": "apps/profile/src/components/profile-capability.mjs",
      "line": 55
    },
    "muzeSolidProfileCancel": {
      "source": "function muzeSolidProfileCancel(event) {\n      if (this.runtime.muzeSolidProfileRequest?.id === event.id) {\n        this.runtime.muzeSolidProfileRequest = null;\n      }\n    }",
      "origin": "apps/profile/src/components/profile-capability.mjs",
      "line": 65
    },
    "muzeSolidProfileCanClose": {
      "source": "function muzeSolidProfileCanClose() {\n      if (this.runtime.profile.saving) {\n        return { allowed: false, saving: true };\n      }\n      return { allowed: !this.runtime.widget.draft(), saving: false };\n    }",
      "origin": "apps/profile/src/components/profile-capability.mjs",
      "line": 70
    }
  }
};
export const definition = {"source":"export const muzeSolidProfileCapability = {\n  actions: {\n    async muzeSolidProfileReceive(event) {\n      if (this.runtime.muzeSolidProfileRequest) {\n        return this.runtime.host.managed.respond(event.id, {\n          error: {\n            code: 'busy',\n            message: 'Profile is handling another request.'\n          }\n        });\n      }\n      const subject = event.input?.['@id'];\n      if (\n        event.capability !== this.api.editProfileCapability ||\n        typeof subject !== 'string' ||\n        Object.keys(event.input).some((name) => name !== '@id')\n      ) {\n        return this.runtime.host.managed.respond(event.id, {\n          error: { code: 'invalid', message: 'Unsupported profile request.' }\n        });\n      }\n      this.runtime.muzeSolidProfileRequest = event;\n      await this.actions.muzeSolidProfileOpen();\n    },\n    async muzeSolidProfileOpen() {\n      const request = this.runtime.muzeSolidProfileRequest;\n      if (!request) {\n        return;\n      }\n      const session = this.runtime.host.session;\n      if (!session) {\n        this.runtime.host.message('Connect to Solid to edit your profile.');\n      }\n      else if (request.input['@id'] !== session.webId) {\n        await this.runtime.host.managed.respond(request.id, {\n          error: {\n            code: 'denied',\n            message: 'Connect as the requested profile owner.'\n          }\n        });\n        this.runtime.muzeSolidProfileRequest = null;\n        return;\n      }\n      else {\n        await this.runtime.host.run(\n          () => this.actions.showRemote(session.webId),\n          { network: true }\n        );\n      }\n      await this.binding.whenIdle();\n      this.runtime.host.managed.presentationReady({\n        ownHeader: this.runtime.host.embedded\n      });\n    },\n    async muzeSolidProfileComplete(url) {\n      const request = this.runtime.muzeSolidProfileRequest;\n      if (!request) {\n        return;\n      }\n      await this.runtime.host.managed.respond(request.id, {\n        result: { '@id': url }\n      });\n      this.runtime.muzeSolidProfileRequest = null;\n    },\n    muzeSolidProfileCancel(event) {\n      if (this.runtime.muzeSolidProfileRequest?.id === event.id) {\n        this.runtime.muzeSolidProfileRequest = null;\n      }\n    },\n    muzeSolidProfileCanClose() {\n      if (this.runtime.profile.saving) {\n        return { allowed: false, saving: true };\n      }\n      return { allowed: !this.runtime.widget.draft(), saving: false };\n    }\n  }\n}","origin":"apps/profile/src/components/profile-capability.mjs"};
