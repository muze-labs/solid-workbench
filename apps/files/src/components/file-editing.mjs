import sourceFilesEditing from '../editing.html?template' with { type: 'text' };

export const fileEditing = {
  templates: { 'files-editing': sourceFilesEditing },
  commands: {
    muzeSolidFilesUpload() {
      this.actions.muzeSolidFilesUpdateWriteTools();
      if (this.data.muzeSolidFilesWriteTools.disabled !== null) {
        return;
      }
      this.container.querySelector('.swb-file-upload-input').click();
    },
    muzeSolidFilesNewFolder() {
      this.actions.muzeSolidFilesUpdateWriteTools();
      if (this.data.muzeSolidFilesWriteTools.disabled !== null) {
        return;
      }
      this.actions.solidHideToast();
      return this.actions.solidOpenDialog(
        this.container.querySelector('.muze-solid-files-create-dialog')
      );
    },
    mkdir(form) {
      const name = form.elements.name.value;
      return this.actions.operation(async () => {
        try {
          await this.actions.makeFolder(name);
          this.actions.solidHideToast();
          form.reset();
          await this.actions.solidCloseDialog(form.closest('dialog'));
        }
        catch (error) {
          if (['sign_in_required', 'cancelled'].includes(error.code)) {
            return;
          }
          this.actions.solidNotify(error.message, {
            title: 'Could not create folder', persistent: true
          });
        }
      });
    },
    upload(input) {
      const files = [...input.files];
      return this.actions.operation(async () => {
        try {
          await this.actions.uploadFiles(files);
        }
        finally {
          input.value = '';
        }
      });
    },
    remove(_element, url) {
      _element?.closest('[popover]')?.hidePopover();
      return this.actions.operation(() => this.actions.deleteResource(url));
    }
  },
  actions: {
    async makeFolder(name) {
      await this.runtime.host
        .requireSession()
        .solid.createContainer(this.actions.child(name) + '/', {
          headers: { 'Content-Type': 'text/turtle' }
        });
      await this.actions.browse(this.runtime.current);
    },
    async uploadFiles(files) {
      const saved = await this.api.uploadFiles(
        this.runtime.host.requireSession(),
        files,
        (...args) => this.actions.child(...args)
      );
      await this.actions.browse(this.runtime.current);
      this.runtime.host.notify(saved + ' files uploaded.');
    },
    async deleteResource(url) {
      const resource = this.actions.inside(url);
      const parent = this.runtime.current;
      const entry = this.runtime.files.state.data.find(
        (item) => item.url === resource && !item.deleted
      );
      const mode = this.data.muzeSolidFilesDeleteMode;
      if (
        !entry || !mode || this.runtime.folderReadFailed ||
        this.api.parentContainer(resource) !== parent ||
        (mode === 'permanent' && entry.type !== 'file')
      ) {
        throw new Error('files: This resource cannot be deleted here.');
      }
      const session = this.runtime.host.requireSession();
      const warning = mode === 'tombstone'
        ? 'Mark this resource deleted? Its contents will be retained; link-metadata-aware clients will hide it.'
        : 'Permanently delete “' + entry.name + '”? This cannot be undone.';
      if (!confirm(warning)) {
        return;
      }
      if (this.runtime.detailsResource === resource) {
        if (!(await this.actions.muzeSolidFilesReleaseView())) {
          return;
        }
        this.runtime.detailsResource = '';
        this.runtime.files.state.options.selected = '';
        this.data.muzeSolidFilesDetails = { 'data-solid-current': null };
        this.actions.muzeSolidFilesReturnToList();
        this.actions.muzeSolidFilesRecordRoute(parent);
      }
      let message = 'Marked deleted. Contents retained.';
      if (mode === 'tombstone') {
        await this.api.markResourceDeleted(session.client, resource);
      }
      else {
        const response = await this.api.permanentlyDeleteFile(
          session.client, parent, resource
        );
        message = response.status === 202 ? 'Deletion requested.' : 'File deleted.';
      }
      await this.actions.browse(parent);
      this.runtime.host.notify(message);
    }
  }
};
