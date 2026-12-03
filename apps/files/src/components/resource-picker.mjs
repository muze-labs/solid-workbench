import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import styles from './resource-picker.css' with { type: 'text' };
import sourceFilesPicker from '../picker.html?template' with { type: 'text' };
import sourcePickerActions from '../picker-actions.html' with { type: 'text' };

export const resourcePicker = {
  styles: { 'swb-resource-picker': styles },
  templates: {
    'files-picker': sourceFilesPicker,
    'files-picker-actions': sourcePickerActions
  },
  commands: {
    swb_pickUpload() {
      const request = this.runtime.pending;
      if (
        this.data.muzeSolidFilesWriteTools.disabled !== null ||
        !request ||
        request.selection.mode === 'save' ||
        this.runtime.uploadingSelection
      ) {
        return;
      }
      this.runtime.fileChoice = {
        request,
        folder: this.runtime.current,
        owner: this.runtime.host.selectedWebId
      };
      this.container.querySelector('.swb-picker-file-input').click();
    },
    async swb_uploadSelection(input) {
      const file = input.files[0];
      input.value = '';
      const choice = this.runtime.fileChoice;
      this.runtime.fileChoice = null;
      if (!file || !this.actions.swb_currentUpload(choice)) {
        return;
      }
      const accept = choice.request.selection.accept || [];
      if (accept.length && !this.api.matchesAccept(file, accept)) {
        this.runtime.host.notify(this.api.acceptHint(accept), {
          persistent: true
        });
        return;
      }
      this.runtime.uploadingSelection = true;
      try {
        const session = this.runtime.host.requireSession();
        const url = this.actions.child(file.name);
        this.runtime.host.notify('Uploading ' + file.name + '…');
        await session.perform(() =>
          this.api.uploadFiles(session, [file], () => url)
        );
        if (this.actions.swb_currentUpload(choice)) {
          await this.actions.finishSelection({ result: { '@id': url } });
        }
      }
      catch (error) {
        if (this.actions.swb_currentUpload(choice)) {
          this.runtime.host.notify(error.message, { persistent: true });
        }
      }
      finally {
        this.runtime.uploadingSelection = false;
      }
    },
    muzeSolidFilesChooseNewFile(form) {
      let url;
      try {
        if (this.data.muzeSolidFilesWriteTools.disabled !== null) {
          throw new Error('files: This folder is unavailable for saving.');
        }
        if (this.runtime.pending?.selection?.mode !== 'save') {
          throw new Error('files: A save destination was not requested.');
        }
        url = this.actions.inside(
          this.actions.child(form.elements.name.value.trim())
        );
        if (this.data.entries.some((entry) => entry.url === url)) {
          throw new Error(
            'files: That name already exists. Choose a new filename.'
          );
        }
      }
      catch (error) {
        this.runtime.host.notify(error.message);
        return;
      }
      return this.runtime.host.run(() =>
        this.actions.finishSelection({
          result: { '@id': url }
        })
      );
    },
    selectResource(_element, url) {
      if (this.actions.resourceKind(url) === 'folder') {
        return this.actions.muzeSolidFilesNavigateFolder(url);
      }
      return this.runtime.host.run(() => this.actions.selectFile(url));
    },
    selectFolder() {
      if (!this.runtime.current ||
        this.runtime.pending?.selection?.mode !== 'resource') {
        return;
      }
      this.runtime.host.run(() =>
        this.actions.finishSelection({
          result: { '@id': this.actions.inside(this.runtime.current) }
        })
      );
    },
    cancelSelection() {
      this.runtime.host.run(() =>
        this.actions.finishSelection({
          error: {
            code: 'cancelled',
            message: 'Selection cancelled in Files.'
          }
        })
      );
    }
  },
  actions: {
    swb_currentUpload(choice) {
      return Boolean(
        choice &&
          this.runtime.pending === choice.request &&
          this.runtime.current === choice.folder &&
          this.runtime.host.selectedWebId === choice.owner
      );
    },
    renderPicker() {
      const pending = this.runtime.pending;
      this.data.picker = { hidden: pending ? null : '' };
      this.data.editing = {
        hidden: pending || this.runtime.host?.task ? '' : null
      };
      this.data.swb_shareVisible = {
        hidden:
          !pending && !this.runtime.host?.task && this.runtime.shareSelection
            ? null
            : ''
      };
      this.data.requester = pending
        ? pending.requester.application + ' (' + pending.requester.origin + ')'
        : '';
      const mode = pending?.selection?.mode || 'resource';
      const accept = pending?.selection?.accept || [];
      const imagesOnly =
        accept.length > 0 &&
        accept.every((pattern) => pattern.startsWith('image/'));
      this.data.muzeSolidFilesPickerTitle =
        mode === 'save'
          ? 'Save a new file'
          : mode === 'open'
            ? imagesOnly
              ? 'Choose an image'
              : 'Open a file'
            : 'Select a resource';
      this.data.muzeSolidFilesPickerDescription =
        mode === 'save'
          ? 'Choose a folder and enter a new filename.'
          : mode === 'open'
            ? imagesOnly
              ? 'Choose an image file, or upload one.'
              : 'Choose a file to open.'
            : 'Choose a file, or select the current folder.';
      this.data.muzeSolidFilesPickerSave = {
        hidden: pending && mode === 'save' ? null : ''
      };
      this.data.muzeSolidFilesPickerFolder = {
        hidden: pending && mode === 'resource' ? null : ''
      };
      this.data.swb_pickerUpload = {
        hidden: pending && mode !== 'save' ? null : ''
      };
      this.data.swb_pickerFileInput = {
        accept: accept.length ? accept.join(',') : null
      };
      this.runtime.files.state.options.picker = Boolean(
        pending || this.runtime.host?.task
      );
      this.runtime.files.state.options.pickerMode = mode;
      this.runtime.files.state.options.pickerAccept = accept;
    },
    async muzeSolidFilesOpenPickerFolder() {
      const pending = this.runtime.pending;
      const session = this.runtime.host.session;
      if (!pending || !session || this.runtime.pickerLocated === pending.id) {
        return false;
      }
      const root = this.actions.locationValue();
      if (!root) {
        return false;
      }
      this.runtime.root = root;
      const { folder, defaultFolder } = pending.selection;
      if (!folder && !defaultFolder) {
        return false;
      }
      this.runtime.pickerLocated = pending.id;
      if (folder && folder.startsWith(root)) {
        try {
          if (await this.actions.browse(folder)) {
            return true;
          }
        }
        catch {}
      }
      if (defaultFolder) {
        try {
          const listing = await this.api.listFolder(session, root, root);
          const wanted = defaultFolder.toLowerCase();
          const match = listing.entries.find(
            (entry) =>
              entry.type === 'folder' &&
              entry.name.toLowerCase() === wanted
          );
          if (match && (await this.actions.browse(match.url))) {
            return true;
          }
          if (
            !match &&
            !listing.readOnly &&
            this.runtime.host.connection.permitsPodRequests
          ) {
            const target = new URL(
              encodeURIComponent(defaultFolder) + '/',
              root
            ).href;
            await session.solid.createContainer(target, {
              headers: { 'Content-Type': 'text/turtle' }
            });
            if (await this.actions.browse(target, { fresh: true })) {
              return true;
            }
          }
        }
        catch {}
      }
      if (!this.runtime.current) {
        return Boolean(await this.actions.browse(root));
      }
      return true;
    },
    finishSelection: async function (response) {
      if (!this.runtime.pending || this.runtime.selecting) {
        return;
      }
      const id = this.runtime.pending.id;
      this.runtime.selecting = true;
      try {
        await this.runtime.host.managed.respond(id, response);
        if (response.error?.code === 'cancelled') {
          this.runtime.host.message('');
        }
        else {
          this.runtime.host.message(
            response.error?.message ||
              'Resource URL returned. Return to Launcher if your browser did not switch tabs.'
          );
        }
      }
      finally {
        this.runtime.selecting = false;
        if (this.runtime.pending?.id === id) {
          this.runtime.pending = null;
          this.actions.renderPicker();
        }
      }
    },
    receiveBrowseRequest(event) {
      let error;
      let selection;
      if (
        this.runtime.pending ||
        this.runtime.selecting ||
        this.runtime.sharing
      ) {
        error = {
          code: 'busy',
          message: 'Files is handling another selection.'
        };
      }
      else if (event.capability !== this.api.browseCapability) {
        error = {
          code: 'invalid',
          message: 'Unsupported selection request.'
        };
      }
      else {
        try {
          selection = this.api.browseRequest(event.input);
        }
        catch (failure) {
          error = { code: 'invalid', message: failure.message };
        }
      }
      if (error) {
        this.runtime.host.notify(error.message, { persistent: true });
        this.runtime.host.run(() =>
          this.runtime.host.managed.respond(event.id, { error })
        );
        return;
      }
      this.runtime.pending = { ...event, selection };
      this.runtime.pickerLocated = '';
      this.data.muzeSolidFilesPickerName = { value: selection.suggestedName };
      this.actions.renderPicker();
      if (
        this.runtime.host.session &&
        (selection.folder || selection.defaultFolder)
      ) {
        this.actions.operation(() =>
          this.actions.muzeSolidFilesOpenPickerFolder()
        );
      }
      this.runtime.host.message(
        this.runtime.host.task
          ? ''
          : 'A resource selection is waiting in Files.'
      );
      this.runtime.host.managed.presentationReady();
    },
    cancelBrowseRequest(event) {
      if (this.runtime.pending?.id === event.id) {
        this.runtime.pending = null;
        this.actions.renderPicker();
        this.runtime.host.message(
          event.error && event.error.code !== 'cancelled'
            ? event.error.message
            : ''
        );
      }
    },
    selectFile(url) {
      const selected = jaqt.from(this.data.entries).where({ url }).toArray()[0];
      if (!selected) {
        throw new Error('files: Select a resource from the current folder.');
      }
      if (this.runtime.pending?.selection?.mode === 'save') {
        throw new Error('files: Choose a folder to save a new file.');
      }
      if (
        selected.type === 'folder' &&
        this.runtime.pending?.selection?.mode !== 'resource'
      ) {
        throw new Error('files: Open a folder to select a file inside it.');
      }
      const accept = this.runtime.pending?.selection?.accept || [];
      const raw = this.runtime.files.state.data.find(
        (entry) => entry.url === url
      );
      if (
        selected.type !== 'folder' &&
        accept.length &&
        !this.api.matchesAccept(raw || selected, accept)
      ) {
        throw new Error('files: ' + this.api.acceptHint(accept));
      }
      return this.actions.finishSelection({
        result: { '@id': this.actions.inside(url) }
      });
    }
  }
};
