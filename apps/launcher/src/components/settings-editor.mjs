import template from '../settings.html?template' with { type: 'text' };

// This contribution is loaded by Preferences, not by Workbench's home screen.
export const swbWorkbenchSettings = {
  templates: { 'swb-workbench-settings': template },
  commands: {
    async swb_refreshWorkspace() {
      const host = this.runtime.host;
      host.notify('Loading workspace settings…', { progress: true });
      try {
        await this.actions.swb_loadWorkspace({ system: true });
      }
      finally {
        host.clearProgress();
      }
    },
    swb_chooseWorkspace(select) {
      this.data.swb_workspaceId = select.value;
      return this.actions.swb_showWorkspace();
    },
    swb_createWorkspace() {
      return this.actions.swb_workspaceOperation('create', {
        title: this.container.querySelector('[name=swb_newWorkspace]').value
      });
    },
    swb_renameWorkspace(input) {
      return this.actions.swb_workspaceOperation('rename', {
        title: input.value
      });
    },
    swb_deleteWorkspace() {
      return this.actions.swb_workspaceOperation('delete');
    },
    swb_workspaceSetting(input) {
      return this.actions.swb_workspaceOperation('settings', {
        values: { [input.name]: input.value.trim() }
      });
    },
    swb_workspaceStorage(input) {
      return this.actions.swb_workspaceOperation('settings', {
        storage: input.value.split(/\s+/).filter(Boolean)
      });
    },
    swb_changeBackground(input) {
      const value = input.value.trim();
      if (input.name === 'swb_backgroundUrl') {
        if (value && input.checkValidity()) {
          return this.actions.swb_applyBackground(value);
        }
        return;
      }
      if (value === 'none') {
        return this.actions.swb_applyBackground('');
      }
      if (/^bg[1-6]$/.test(value)) {
        return this.actions.swb_applyBackground(this.api.backgrounds.presetPrefix + value);
      }
    },
    async swb_uploadBackground(input) {
      try {
        const file = input.files[0];
        if (!file) {
          return;
        }
        const id = await this.api.backgrounds.storeUpload(
          file,
          this.runtime.host.selectedWebId || ''
        );
        await this.actions.swb_applyBackground(id);
        input.value = '';
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
    },
    swb_recoverShortcuts() {
      return this.actions.swb_workspaceOperation('recover-shortcuts');
    },
    async swb_openDiagnostics() {
      const result = await this.actions.swb_workspaceOperation('diagnostics');
      const request = this.runtime.request;
      if (request && result) {
        await this.runtime.host.managed.respond(request.id, {
          result: { diagnostics: true }
        });
      }
    }
  },
  actions: {
    async swb_workspaceStatus(snapshot) {
      if (snapshot?.owner !== (this.runtime.host.selectedWebId || '')) {
        return;
      }
      this.runtime.directory = snapshot;
      if (
        ['workspaces', 'background', 'storage', 'advanced'].includes(
          this.runtime.section
        )
      ) {
        this.data.swb_status =
          snapshot.message ||
          (snapshot.pending
            ? 'Saved on this device. Waiting to synchronize with your Pod.'
            : 'Workspace synchronized with your Pod.');
      }
    },
    async swb_loadWorkspace({ system = false } = {}) {
      this.data.swb_openWorkbench = { hidden: '' };
      if (!system && this.data.swb_app !== 'workbench' && !this.runtime.callerWorkspace) {
        return;
      }
      try {
        const result = await this.actions.swb_callWorkspace({
          operation: 'read'
        });
        this.runtime.directory = result;
        if (this.runtime.sectionStatus) {
          this.runtime.sectionStatus = '';
          this.data.swb_status = '';
        }
        this.data.swb_retryWorkspace = { hidden: '' };
        this.data.swb_workspaces = result.entries.map((entry) => ({
          ...entry,
          option: { value: entry.id, text: entry.title }
        }));
        this.data.swb_workspaceId ||= this.runtime.callerWorkspace || '';
        this.data.swb_workspaceId ||= result.active;
        this.data.swb_workspaceSelect = {
          options: result.entries.map((entry) => ({
            value: entry.id,
            text: entry.title
          })),
          selected: this.data.swb_workspaceId
        };
        await this.actions.swb_showWorkspace();
        if (['workspaces', 'storage', 'background', 'advanced'].includes(
          this.runtime.section
        )) {
          this.data.swb_workspaceVisibility = { hidden: null };
        }
        this.actions.swb_refreshSectionSummaries?.();
      }
      catch (error) {
        if (this.data.swb_app !== 'workbench') {
          return;
        }
        this.runtime.directory = null;
        const connected = Boolean(this.runtime.callerWorkspace);
        this.data.swb_openWorkbench = { hidden: connected ? '' : null };
        this.data.swb_retryWorkspace = { hidden: connected ? null : '' };
        this.data.swb_workspaceFields = { disabled: '' };
        this.runtime.workspaceReadError = error;
        this.runtime.sectionStatus = connected
          ? 'Could not load workspace settings. Try loading them again.'
          : 'Open Preferences from Workbench to edit this workspace.';
        this.data.swb_status = this.runtime.sectionStatus;
        this.data.swb_workspaceVisibility = { hidden: '' };
      }
    },
    swb_callWorkspace(input) {
      const peer = this.runtime.host.managed?.peer;
      if (!peer) {
        throw new Error('preferences: No connected Workbench host.');
      }
      return peer.call('preferences-workspace', {
        ...input,
        owner: this.runtime.host.selectedWebId || ''
      });
    },
    async swb_workspaceOperation(operation, values = {}) {
      this.actions.swb_localWriteStarted();
      try {
        const previousIds =
          this.runtime.directory?.entries.map((entry) => entry.id) || [];
        const previousTarget = this.data.swb_workspaceId;
        const result = await this.actions.swb_callWorkspace({
          operation,
          ...values,
          id: this.data.swb_workspaceId,
          revision: this.runtime.directory?.revision
        });
        this.runtime.directory = result;
        if (operation === 'delete') {
          this.data.swb_workspaceId = result.active;
        }
        if (operation === 'create') {
          await this.runtime.drafts.write(previousTarget, 'swb_newWorkspace');
          this.data.swb_newWorkspace = '';
          this.data.swb_workspaceId = result.entries.find(
            (entry) => !previousIds.includes(entry.id)
          ).id;
        }
        const keys =
          operation === 'rename'
            ? ['title']
            : operation === 'settings'
              ? [
                  ...Object.keys(values.values || {}),
                  ...(values.storage ? ['storage'] : [])
                ]
              : operation === 'background'
                ? ['swb_backgroundUrl']
                : [];
        for (const key of keys) {
          await this.runtime.drafts.write(previousTarget, key);
        }
        this.data.swb_status = result.pending
          ? 'Saved on this device. Workbench will synchronize with your Pod.'
          : 'Workspace synchronized with your Pod.';
        if (operation !== 'diagnostics') {
          await this.actions.swb_loadWorkspace();
        }
        return result;
      }
      catch (error) {
        this.data.swb_status = error.message;
      }
      finally {
        this.actions.swb_localWriteFinished();
      }
    },
    async swb_applyBackground(background) {
      const saved = await this.actions.swb_workspaceOperation('background', { background });
      if (!saved) {
        this.actions.swb_showWorkspace();
      }
    },
    swb_showWorkspace() {
      const entry = this.runtime.directory?.entries.find(
        (item) => item.id === this.data.swb_workspaceId
      );
      this.data.swb_workspaceFields = { disabled: entry ? null : '' };
      if (!entry) {
        this.data.swb_status =
          'This workspace no longer exists. Your drafts ' +
          'are retained. Choose another workspace.';
        return;
      }
      this.data.swb_newWorkspace =
        this.runtime.drafts.read(entry.id, 'swb_newWorkspace') || '';
      if (this.data.swb_app !== 'workbench') {
        Object.assign(this.data, entry.settings);
      }
      this.data.swb_workspace = {
        title: entry.title,
        ...entry.settings,
        storage: entry.storage.join('\n')
      };
      this.data.swb_deleteButton = {
        disabled:
          entry.id === 'default' || entry.id === this.runtime.directory.active
            ? ''
            : null
      };
      const id = entry.background || '';
      const prefix = this.api.backgrounds.presetPrefix;
      const preset = id.startsWith(prefix) ? id.slice(prefix.length) : '';
      this.data.swb_backgroundChoice = !id
        ? 'none'
        : /^bg[1-6]$/.test(preset) ? preset : 'custom';
      this.data.swb_backgroundCustom = {
        hidden: this.data.swb_backgroundChoice === 'custom' ? null : ''
      };
      this.data.swb_backgroundUrl =
        this.runtime.drafts.read(entry.id, 'swb_backgroundUrl') ??
        (id.startsWith('http') ? id : '');
      for (const key of ['title', 'storage', ...Object.keys(entry.settings)]) {
        const text = this.runtime.drafts.read(entry.id, key);
        if (text !== undefined) {
          this.data.swb_workspace[key] = text;
          if (
            this.data.swb_app !== 'workbench' &&
            Object.hasOwn(entry.settings, key)
          ) {
            this.data[key] = text;
          }
        }
      }
    }
  }
};
