import sourceFilesEditing from '../editing.html?template' with { type: 'text' };
import styles from './file-editing.css' with { type: 'text' };

export const fileEditing = {
  styles: { 'muze-solid-files-editing': styles },
  templates: { 'files-editing': sourceFilesEditing },
  behaviors: {
    // Esc or closing the question in any other way skips the file, so an
    // upload never overwrites anything without an explicit choice.
    muzeSolidFilesExistingDialog(dialog) {
      const cancel = (event) => {
        if (event.defaultPrevented) {
          return;
        }
        event.preventDefault();
        this.actions.muzeSolidFilesResolveExisting('skip');
      };
      const close = () => {
        const finish = this.runtime.muzeSolidFilesExistingResolve;
        if (finish) {
          this.runtime.muzeSolidFilesExistingResolve = null;
          finish({ choice: 'skip', forAll: false });
        }
      };
      dialog.addEventListener('cancel', cancel);
      dialog.addEventListener('close', close);
      return () => {
        dialog.removeEventListener('cancel', cancel);
        dialog.removeEventListener('close', close);
        close();
      };
    }
  },
  commands: {
    muzeSolidFilesExistingChoice(_button, choice) {
      return this.actions.muzeSolidFilesResolveExisting(choice);
    },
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
    remove(element, url) {
      element?.closest('[popover]')?.hidePopover();
      return this.actions.operation(() => this.actions.moveToTrash(url));
    },
    removePermanently(element, url) {
      element?.closest('[popover]')?.hidePopover();
      return this.actions.operation(() => this.actions.deletePermanently(url));
    },
    muzeSolidFilesOpenTrash() {
      return this.actions.operation(async () => {
        this.actions.clearTrashNotices();
        this.data.muzeSolidFilesTrashStatus = '';
        this.actions.setProgress('trash', 'Loading trash…');
        const dialog = this.container.querySelector(
          '.muze-solid-files-trash-dialog'
        );
        await this.actions.solidOpenDialog(dialog);
        try {
          await this.actions.showTrash();
        }
        catch (error) {
          if (['sign_in_required', 'cancelled'].includes(error.code)) {
            await this.actions.solidCloseDialog(dialog);
            return;
          }
          this.actions.showTrashError(error.message);
        }
        finally {
          this.actions.setProgress('trash', '');
        }
      });
    },
    muzeSolidFilesRestoreSelected(element) {
      const records = this.actions.chosenTrashEntries(element);
      return this.actions.operation(() =>
        this.actions.restoreTrashEntries(records, this.runtime.trashRoot, {
          fromTrash: true
        })
      );
    },
    muzeSolidFilesDeleteSelected(element) {
      const records = this.actions.chosenTrashEntries(element);
      return this.actions.operation(() =>
        this.actions.deleteTrashEntries(records)
      );
    },
    muzeSolidFilesOpenRestored() {
      const destination = this.runtime.lastRestored;
      if (!destination) {
        return;
      }
      return this.actions.operation(() =>
        this.actions.openRestoredDestination(destination)
      );
    }
  },
  actions: {
    setProgress(scope, text, { done, total } = {}) {
      if (!text) {
        if (scope === 'trash') {
          this.actions.solidClearProgress?.();
        }
        else {
          this.runtime.host.clearProgress?.();
        }
        return;
      }
      const progress = Number.isFinite(total) && total > 0
        ? { value: done ?? 0, max: total }
        : true;
      if (scope === 'trash') {
        this.actions.solidNotify(text, { progress });
      }
      else {
        this.runtime.host.notify(text, { progress });
      }
    },
    clearTrashNotices() {
      this.runtime.lastRestored = null;
      this.data.muzeSolidFilesTrashError = { hidden: '' };
      this.data.muzeSolidFilesTrashErrorText = '';
      this.data.muzeSolidFilesTrashRestored = { hidden: '' };
      this.data.muzeSolidFilesTrashRestoredText = '';
      this.data.muzeSolidFilesTrashRestoredAction = { hidden: '' };
      this.data.muzeSolidFilesTrashRestoredActionLabel = '';
    },
    showTrashError(message) {
      this.data.muzeSolidFilesTrashError = { hidden: null };
      this.data.muzeSolidFilesTrashErrorText = message;
    },
    // Human-readable folder path within the storage, e.g. "/" or "/notes/".
    trashFolderPath(root, originalUrl) {
      const folder = this.api.parentContainer(originalUrl);
      if (root && folder.startsWith(root)) {
        const parts = folder.slice(root.length)
          .split('/')
          .filter(Boolean)
          .map((segment) => {
            try {
              return decodeURIComponent(segment);
            }
            catch {
              return segment;
            }
          });
        return parts.length ? '/' + parts.join('/') + '/' : '/';
      }
      try {
        return decodeURIComponent(new URL(folder).pathname);
      }
      catch {
        return folder;
      }
    },
    async makeFolder(name) {
      const session = this.runtime.host.requireSession();
      const url = this.actions.child(name) + '/';
      await session.solid.createContainer(url, {
        headers: { 'Content-Type': 'text/turtle' }
      });
      await this.actions.clearDeletedMark(url);
      await this.actions.browse(this.runtime.current, { fresh: true });
    },
    async uploadFiles(files) {
      if (!files.length) {
        return;
      }
      const total = files.length;
      const onProgress = ({ phase, done, file }) => {
        if (total === 1) {
          if (phase === 'start') {
            this.actions.setProgress('list', 'Uploading “' + file.name + '”…');
          }
          return;
        }
        const label = phase === 'done'
          ? 'Uploaded ' + done + ' of ' + total + ' files…'
          : 'Uploading ' + (done + 1) + ' of ' + total + ': “' + file.name + '”…';
        this.actions.setProgress('list', label, { done, total });
      };
      // A name that is already taken: ask, unless the user chose to do the
      // same for every other such file.
      let choiceForAll = null;
      const onExisting = async (file) => {
        if (choiceForAll) {
          return choiceForAll;
        }
        const more = files.indexOf(file) < files.length - 1;
        const { choice, forAll } =
          await this.actions.muzeSolidFilesAskExisting(file, { more });
        if (forAll) {
          choiceForAll = choice;
        }
        return choice;
      };
      let result = { saved: 0, uploaded: [], skipped: [] };
      let failed = null;
      try {
        result = await this.api.uploadFiles(
          this.runtime.host.requireSession(),
          files,
          (...args) => this.actions.child(...args),
          { onProgress, onExisting }
        );
      }
      catch (error) {
        result = { saved: error.saved ?? 0, uploaded: error.uploaded ?? [] };
        failed = error;
      }
      finally {
        this.actions.setProgress('list', '');
      }
      if (result.uploaded.length > 0) {
        for (const url of result.uploaded) {
          await this.actions.clearDeletedMark(url);
        }
        await this.actions.browse(this.runtime.current, { fresh: true });
      }
      if (failed) {
        throw failed;
      }
      this.runtime.host.notify(
        this.actions.muzeSolidFilesUploadSummary(result)
      );
    },
    muzeSolidFilesUploadSummary({ saved, skipped = [] }) {
      const uploaded = saved === 1
        ? '1 file uploaded.'
        : saved + ' files uploaded.';
      if (!skipped.length) {
        return uploaded;
      }
      const left = skipped.length === 1
        ? '1 file skipped.'
        : skipped.length + ' files skipped.';
      return uploaded + ' ' + left;
    },
    // Asks what to do with an upload whose name is already taken. Resolves
    // to { choice: 'replace' | 'keep' | 'skip', forAll }. "more" offers to
    // use the same choice for the remaining files.
    async muzeSolidFilesAskExisting(file, { more = false } = {}) {
      const dialog = this.container.querySelector(
        '.muze-solid-files-existing-dialog'
      );
      const previous = this.runtime.muzeSolidFilesExistingResolve;
      if (previous) {
        this.runtime.muzeSolidFilesExistingResolve = null;
        previous({ choice: 'skip', forAll: false });
      }
      this.data.muzeSolidFilesExisting = {
        message: '“' + file.name + '” already exists in this folder.',
        allState: { hidden: more ? null : '' }
      };
      // Each question starts with "do the same" unticked (form reset).
      dialog.querySelector('.muze-solid-files-existing-all').checked = false;
      if (this.binding?.whenIdle) {
        await this.binding.whenIdle();
      }
      const decision = new Promise((resolve) => {
        this.runtime.muzeSolidFilesExistingResolve = resolve;
      });
      const opening = this.actions.solidOpenDialog(dialog);
      // Keep both is the choice that loses nothing, so it has the focus.
      dialog.querySelector('.muze-solid-files-existing-keep')
        .focus({ preventScroll: true });
      await opening;
      return decision;
    },
    async muzeSolidFilesResolveExisting(choice) {
      const finish = this.runtime.muzeSolidFilesExistingResolve;
      this.runtime.muzeSolidFilesExistingResolve = null;
      const dialog = this.container.querySelector(
        '.muze-solid-files-existing-dialog'
      );
      const all = dialog.querySelector('.muze-solid-files-existing-all');
      const forAll = all.checked && !all.closest('label').hidden;
      if (dialog.open) {
        await this.actions.solidCloseDialog(dialog);
      }
      finish?.({ choice, forAll });
    },
    // A new item may take the address of a deleted one. Remove the old
    // deletion mark, or Files and other apps would keep hiding it.
    async clearDeletedMark(url) {
      if (!this.api.linkState(this.runtime.folderMetadata, url).deleted) {
        return;
      }
      const session = this.runtime.host.requireSession();
      await this.api.unmarkResourceDeleted(session.client, url);
    },
    // The listed item a delete command refers to.
    deletableEntry(url) {
      const resource = this.actions.inside(url);
      const entry = this.runtime.files.state.data.find(
        (item) => item.url === resource && !item.deleted
      );
      if (
        !entry || this.runtime.folderReadFailed ||
        this.api.parentContainer(resource) !== this.runtime.current
      ) {
        throw new Error('files: This item cannot be deleted here.');
      }
      return entry;
    },
    // Closes the item's details if they are open. False when the user keeps
    // unsaved changes there instead.
    async leaveItem(url) {
      if (this.runtime.detailsResource !== url) {
        return true;
      }
      if (!(await this.actions.muzeSolidFilesReleaseView())) {
        return false;
      }
      this.runtime.detailsResource = '';
      this.runtime.files.state.options.selected = '';
      this.data.muzeSolidFilesDetails = { 'data-solid-current': null };
      this.actions.muzeSolidFilesReturnToList();
      this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
      return true;
    },
    // "3 folders and 12 files", for a folder's contents.
    contentsText(summary) {
      const count = (number, one, many) =>
        number + ' ' + (number === 1 ? one : many);
      return count(summary.folders, 'folder', 'folders') + ' and ' +
        count(summary.files, 'file', 'files');
    },
    async moveToTrash(url) {
      const entry = this.actions.deletableEntry(url);
      const session = this.runtime.host.requireSession();
      let summary;
      if (entry.type === 'folder') {
        this.actions.setProgress('list', 'Checking “' + entry.name + '”…');
      }
      try {
        summary = await this.api.deletionSummary(session, entry.url);
      }
      finally {
        this.actions.setProgress('list', '');
      }
      // An empty folder has nothing worth keeping: it is simply deleted.
      if (entry.type === 'folder' && summary.items.length === 1) {
        return this.actions.deletePermanently(url, summary);
      }
      const what = entry.type === 'folder'
        ? '“' + entry.name + '” and everything in it (' +
          this.actions.contentsText(summary) + ')'
        : '“' + entry.name + '”';
      const accepted = await this.actions.solidConfirm({
        context: 'Files',
        title: 'move to trash',
        message: 'Move ' + what + ' to the trash?',
        detail: 'You can restore it for ' + this.api.daysKept + ' days.',
        confirmLabel: 'Move to trash',
        cancelLabel: 'Cancel'
      });
      if (!accepted) {
        return;
      }
      if (!(await this.actions.leaveItem(entry.url))) {
        return;
      }
      const id = this.api.newEntryId();
      if (!this.runtime.host.connection.permitsPodRequests) {
        return this.actions.waitForConnection(entry, id, what);
      }
      let isPrivate;
      let moved;
      let root;
      let mutated = false;
      this.actions.setProgress(
        'list',
        'Moving “' + entry.name + '” to the trash…'
      );
      try {
        root = await this.api.storageRoot(session, entry.url);
        isPrivate = await this.api.prepareTrash(session, root);
        mutated = true;
        moved = await this.api.moveToTrash(session, entry.url, {
          id,
          items: summary.items,
          onProgress: ({ done, total }) => {
            this.actions.setProgress(
              'list',
              'Moving “' + entry.name + '” to the trash…',
              { done, total }
            );
          }
        });
      }
      catch (error) {
        // The connection dropped before removal: finish the same move later.
        if (error instanceof TypeError && !error.afterMove) {
          mutated = false;
          return this.actions.waitForConnection(entry, id, what);
        }
        // Someone else's storage may not let this user use its trash.
        if (
          (error.status ?? error.cause?.status) === 403 &&
          !error.remaining && !error.afterMove
        ) {
          mutated = false;
          this.actions.setProgress('list', '');
          const permanent = await this.actions.solidConfirm({
            context: 'Files',
            title: 'delete permanently',
            message: 'The trash in this storage cannot be used. Delete ' +
              what + ' permanently instead?',
            detail: 'This cannot be undone.',
            confirmLabel: 'Delete permanently',
            cancelLabel: 'Cancel',
            danger: true
          });
          if (permanent) {
            await this.actions.removeForGood(entry, summary);
          }
          return;
        }
        throw error;
      }
      finally {
        try {
          if (mutated) {
            await this.actions.browse(this.runtime.current, { fresh: true });
          }
        }
        finally {
          this.actions.setProgress('list', '');
        }
      }
      const warning = isPrivate === false
        ? ' The trash in this storage can be read by others.' : '';
      // The warning stays until dismissed the first time for a storage.
      this.runtime.trashWarnings ??= new Set();
      const firstWarning = Boolean(warning) &&
        !this.runtime.trashWarnings.has(root);
      if (firstWarning) {
        this.runtime.trashWarnings.add(root);
      }
      this.runtime.host.notify('Moved ' + what + ' to the trash.' + warning, {
        persistent: firstWarning,
        action: {
          label: 'Undo',
          run: () => this.actions.operation(() =>
            this.actions.restoreTrashEntries([moved.record], moved.root)
          )
        }
      });
    },
    // Remembers a move to the trash until Files is connected again.
    waitForConnection(entry, id, what) {
      const webId = this.runtime.host.requireSession().webId;
      const pending = this.api.loadPendingDeletes(webId);
      pending.push({ url: entry.url, id, requestedAt: new Date() });
      this.api.savePendingDeletes(webId, pending);
      this.actions.showPendingDeletes();
      this.runtime.host.notify('Will move ' + what +
        ' to the trash when you are connected.');
    },
    // Carries out the moves that waited for a connection, oldest first.
    async processPendingDeletes() {
      const session = this.runtime.host.session;
      if (
        !session || this.runtime.processingDeletes ||
        !this.runtime.host.connection.permitsPodRequests
      ) {
        return;
      }
      const pending = this.api.loadPendingDeletes(session.webId);
      if (!pending.length) {
        return;
      }
      this.runtime.processingDeletes = true;
      try {
        for (const item of pending) {
          try {
            const root = await this.api.storageRoot(session, item.url);
            await this.api.prepareTrash(session, root);
            await this.api.moveToTrash(session, item.url, { id: item.id });
          }
          catch (error) {
            if (error instanceof TypeError) {
              // Still not connected: keep this and the later moves.
              break;
            }
            // The item shows up again, so the user can decide anew.
            this.runtime.host.notify('Could not move “' +
              this.actions.decodeName(item.url) + '” to the trash. ' +
              error.message, { persistent: true });
          }
          const rest = this.api.loadPendingDeletes(session.webId)
            .filter((other) => other.url !== item.url);
          this.api.savePendingDeletes(session.webId, rest);
        }
      }
      finally {
        this.runtime.processingDeletes = false;
        this.actions.showPendingDeletes();
      }
      if (this.runtime.current) {
        await this.actions.browse(this.runtime.current, { fresh: true });
      }
    },
    async deletePermanently(url, summary) {
      const entry = this.actions.deletableEntry(url);
      const session = this.runtime.host.requireSession();
      if (!summary) {
        if (entry.type === 'folder') {
          this.actions.setProgress('list', 'Checking “' + entry.name + '”…');
        }
        try {
          summary = await this.api.deletionSummary(session, entry.url);
        }
        finally {
          this.actions.setProgress('list', '');
        }
      }
      const emptyFolder = entry.type === 'folder' && summary.items.length === 1;
      const accepted = await this.actions.solidConfirm({
        context: 'Files',
        title: emptyFolder ? 'delete folder' : 'delete permanently',
        message: entry.type === 'file'
          ? 'Permanently delete “' + entry.name + '”?'
          : emptyFolder
            ? 'Delete the empty folder “' + entry.name + '”?'
            : 'Permanently delete “' + entry.name + '” and everything in it (' +
              this.actions.contentsText(summary) + ')?',
        detail: emptyFolder ? '' : 'This cannot be undone.',
        confirmLabel: emptyFolder ? 'Delete' : 'Delete permanently',
        cancelLabel: 'Cancel',
        danger: true
      });
      if (!accepted || !(await this.actions.leaveItem(entry.url))) {
        return;
      }
      await this.actions.removeForGood(entry, summary);
    },
    async removeForGood(entry, summary) {
      const session = this.runtime.host.requireSession();
      this.actions.setProgress('list', 'Deleting “' + entry.name + '”…');
      try {
        await this.api.deletePermanently(session, summary, {
          onProgress: ({ done, total }) => {
            this.actions.setProgress('list', 'Deleting “' + entry.name + '”…', {
              done, total
            });
          }
        });
      }
      finally {
        try {
          await this.actions.browse(this.runtime.current, { fresh: true });
        }
        finally {
          this.actions.setProgress('list', '');
        }
      }
      this.runtime.host.notify('Deleted “' + entry.name + '”.');
    },
    // Loads the trash of the storage the current folder belongs to. Entries
    // past the retention period are removed while loading.
    async showTrash({ keepNotices = false } = {}) {
      if (!keepNotices) {
        this.actions.clearTrashNotices();
      }
      const session = this.runtime.host.requireSession();
      const root = await this.api.storageRoot(session, this.runtime.current);
      const entries = await this.api.trashEntries(session, root);
      const date = new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium', timeStyle: 'short'
      });
      this.runtime.trashRoot = root;
      this.data.muzeSolidFilesTrashEntries = entries.map((entry) => ({
        choice: { value: entry.record },
        name: this.actions.decodeName(entry.item),
        note: 'Restores to ' +
          this.actions.trashFolderPath(root, entry.original) +
          ' · ' + date.format(entry.deletedAt)
      }));
      this.data.muzeSolidFilesTrashStatus = entries.length
        ? '' : 'The trash is empty.';
      this.runtime.trashEntries = entries;
    },
    chosenTrashEntries(element) {
      return [...element.closest('dialog').querySelectorAll(
        'input[name="trash-entry"]:checked'
      )].map((input) => input.value);
    },
    restoredDestination(entries, root) {
      if (!entries.length) {
        return null;
      }
      if (entries.length === 1) {
        const [entry] = entries;
        const name = this.actions.decodeName(entry.item);
        const folder = this.api.parentContainer(entry.original);
        const path = this.actions.trashFolderPath(root, entry.original);
        const isFolder = entry.original.endsWith('/');
        return {
          folder,
          file: isFolder ? '' : entry.original,
          openFolder: isFolder ? entry.original : '',
          path,
          label: isFolder ? 'Open folder' : 'Open file',
          message: 'Restored “' + name + '” to ' + path + '.'
        };
      }
      const folders = [
        ...new Set(entries.map((entry) => this.api.parentContainer(entry.original)))
      ];
      const folder = folders[0];
      const path = this.actions.trashFolderPath(root, entries[0].original);
      return {
        folder,
        file: '',
        openFolder: '',
        path,
        label: folders.length === 1 ? 'Go to folder' : 'Go to ' + path,
        message: folders.length === 1
          ? 'Restored ' + entries.length + ' items to ' + path + '.'
          : 'Restored ' + entries.length + ' items.'
      };
    },
    async openRestoredDestination(destination) {
      const dialog = this.container.querySelector(
        '.muze-solid-files-trash-dialog'
      );
      if (dialog?.open) {
        await this.actions.solidCloseDialog(dialog);
      }
      if (destination.openFolder) {
        if (await this.actions.browse(destination.openFolder, { fresh: true })) {
          this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
        }
        return;
      }
      if (!(await this.actions.browse(destination.folder, { fresh: true }))) {
        return;
      }
      this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
      if (destination.file) {
        await this.actions.muzeSolidFilesSelectDetails(destination.file, {
          record: true
        });
      }
    },
    async restoreTrashEntries(
      records,
      root = this.runtime.trashRoot,
      { fromTrash = false } = {}
    ) {
      const dialog = this.container.querySelector(
        '.muze-solid-files-trash-dialog'
      );
      const inDialog = fromTrash || Boolean(dialog?.open);
      if (!records.length) {
        this.data.muzeSolidFilesTrashStatus = 'Choose what to restore.';
        return;
      }
      if (inDialog) {
        this.actions.clearTrashNotices();
        this.data.muzeSolidFilesTrashStatus = '';
      }
      const scope = inDialog ? 'trash' : 'list';
      const session = this.runtime.host.requireSession();
      const restored = [];
      this.actions.setProgress(scope, 'Restoring…');
      try {
        const entries = await this.api.trashEntries(session, root);
        for (const [index, record] of records.entries()) {
          const entry = entries.find((item) => item.record === record);
          if (!entry) {
            continue;
          }
          const name = this.actions.decodeName(entry.item);
          const label = records.length > 1
            ? 'Restoring “' + name + '” (' + (index + 1) + ' of ' +
              records.length + ')…'
            : 'Restoring “' + name + '”…';
          this.actions.setProgress(scope, label);
          await this.api.restoreEntry(session, entry, {
            onProgress: ({ done, total }) => {
              this.actions.setProgress(scope, label, { done, total });
            }
          });
          restored.push(entry);
        }
      }
      catch (error) {
        if (inDialog) {
          this.actions.showTrashError(error.message);
          if (restored.length && this.runtime.trashRoot === root) {
            await this.actions.showTrash({ keepNotices: true });
          }
          return;
        }
        throw error;
      }
      finally {
        try {
          if (restored.length) {
            await this.actions.browse(this.runtime.current, { fresh: true });
          }
        }
        finally {
          this.actions.setProgress(scope, '');
        }
      }
      if (!restored.length) {
        return;
      }
      const destination = this.actions.restoredDestination(restored, root);
      const target = destination.openFolder || destination.folder;
      const canOpen = Boolean(
        this.runtime.root && target.startsWith(this.runtime.root)
      );
      if (inDialog) {
        if (this.runtime.trashRoot === root) {
          await this.actions.showTrash({ keepNotices: true });
        }
        this.runtime.lastRestored = canOpen ? destination : null;
        this.data.muzeSolidFilesTrashRestored = { hidden: null };
        this.data.muzeSolidFilesTrashRestoredText = destination.message;
        this.data.muzeSolidFilesTrashRestoredAction = {
          hidden: canOpen ? null : ''
        };
        this.data.muzeSolidFilesTrashRestoredActionLabel = destination.label;
      }
      else {
        this.runtime.host.notify(
          destination.message,
          canOpen
            ? {
                action: {
                  label: destination.label,
                  run: () => this.actions.operation(() =>
                    this.actions.openRestoredDestination(destination)
                  )
                }
              }
            : {}
        );
      }
    },
    async deleteTrashEntries(records) {
      if (!records.length) {
        this.data.muzeSolidFilesTrashStatus = 'Choose what to delete.';
        return;
      }
      this.actions.clearTrashNotices();
      const accepted = await this.actions.solidConfirm({
        context: 'Trash',
        title: 'delete permanently',
        message: 'Permanently delete ' + (records.length === 1
          ? 'this item' : records.length + ' items') + ' from the trash?',
        detail: 'This cannot be undone.',
        confirmLabel: 'Delete permanently',
        cancelLabel: 'Cancel',
        danger: true
      });
      if (!accepted) {
        return;
      }
      const session = this.runtime.host.requireSession();
      this.actions.setProgress('trash', 'Deleting from the trash…');
      try {
        for (const [index, record] of records.entries()) {
          const entry = this.runtime.trashEntries.find(
            (item) => item.record === record
          );
          if (!entry) {
            continue;
          }
          const name = this.actions.decodeName(entry.item);
          const label = records.length > 1
            ? 'Deleting “' + name + '” (' + (index + 1) + ' of ' +
              records.length + ')…'
            : 'Deleting “' + name + '”…';
          this.actions.setProgress('trash', label);
          await this.api.removeEntry(session, entry, {
            onProgress: ({ done, total }) => {
              this.actions.setProgress('trash', label, { done, total });
            }
          });
        }
        await this.actions.showTrash();
      }
      catch (error) {
        this.actions.showTrashError(error.message);
        await this.actions.showTrash({ keepNotices: true }).catch(() => {});
      }
      finally {
        this.actions.setProgress('trash', '');
      }
    }
  }
};
