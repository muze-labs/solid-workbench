import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import '@muze-labs/solid-app-data/simply-runtime.mjs';
import { acceptHint, compareEntries, matchesAccept, sortOrders } from '../data.mjs';
import styles from './file-navigation.css' with { type: 'text' };
import breadcrumbs from '../../../../packages/solid-design/src/scrollable-breadcrumbs.css'
  with { type: 'text' };
import sourceFolderBar from '../folder-bar.html' with { type: 'text' };
import sourceFilesNavigation from '../navigation.html' with { type: 'text' };

export const fileNavigation = {
  styles: {
    'swb-file-list': styles,
    'solid-scrollable-breadcrumbs': breadcrumbs
  },
  templates: {
    'files-navigation': sourceFilesNavigation,
    'files-folder-bar': sourceFolderBar
  },
  events: {
    muzeSolidFilesRowClick: {
      target() {
        return this.container;
      },
      type: 'click',
      action: 'muzeSolidFilesFollowRow'
    },
    muzeSolidFilesHistory: {
      target: 'window',
      type: 'popstate',
      action: 'muzeSolidFilesReadHistory'
    },
    muzeSolidFilesHash: {
      target: 'window',
      type: 'hashchange',
      action: 'muzeSolidFilesReadHistory'
    }
  },
  commands: {
    muzeSolidFilesSearch(input) {
      this.actions.muzeSolidFilesSetSearch(input.value);
    },
    muzeSolidFilesSetSort(button, order) {
      const orders = this.api?.sortOrders || sortOrders;
      const choice = orders[order];
      if (!choice) {
        return;
      }
      if (choice.sortBy === 'modified' && !this.runtime.folderHasModified) {
        return;
      }
      button?.closest?.('[popover]')?.hidePopover();
      this.runtime.sortPreference = order;
      try {
        localStorage.setItem('solid-apps.files.sort', order);
      }
      catch {}
      this.actions.muzeSolidFilesApplySort();
      this.container
        .querySelector('[popovertarget="muze-solid-files-sort-menu"]')
        ?.focus();
    },
    async muzeSolidFilesToggleSearch(button) {
      const open = this.data.muzeSolidFilesSearchPanel.hidden !== null;
      this.data.muzeSolidFilesSearchPanel = { hidden: open ? null : '' };
      this.data.muzeSolidFilesSearchButton = {
        'aria-expanded': String(open)
      };
      if (open) {
        await this.binding.whenIdle();
        this.container.querySelector('.solid-search-input').focus();
      }
      else {
        this.actions.muzeSolidFilesSetSearch('');
        button.focus();
      }
    },
    muzeSolidFilesCopyAddress(button, url) {
      button.closest('[popover]')?.hidePopover();
      return this.actions.muzeSolidFilesCopy(url);
    },
    muzeSolidFilesDismissFolderNotice() {
      this.data.muzeSolidFilesFolderState = { hidden: '' };
    },
    open(_element, url) {
      const kind = this.actions.resourceKind(url);
      if (kind === 'folder') {
        return this.actions.operation(() => this.actions.browse(url));
      }
      if (kind === 'selection') {
        return this.runtime.host.run(() => this.actions.selectFile(url));
      }
      return this.runtime.host.run(() =>
        this.actions.muzeSolidFilesSelectDetails(url)
      );
    },
    up() {
      return this.actions.muzeSolidFilesNavigateFolder(
        this.api.parentContainer(this.runtime.current)
      );
    },
    downloadResource(button, url) {
      button?.closest?.('[popover]')?.hidePopover();
      return this.actions.operation(async () => {
        const blob = await this.api.readDownload(
          this.runtime.host.requireSession(),
          this.actions.inside(url)
        );
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = this.actions.decodeName(url);
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      });
    }
  },
  actions: {
    muzeSolidFilesSetSearch(query) {
      this.data.muzeSolidFilesSearchQuery = query;
      this.runtime.files.state.options.query = query.trim().toLowerCase();
    },
    muzeSolidFilesRouteUrl(folder, file) {
      return new URL(
        this.api.writeFragmentRoute(location.href, {
          folder: folder || '',
          file: file || ''
        })
      );
    },
    muzeSolidFilesRecordRoute(folder, file) {
      if (this.runtime.host.task || this.runtime.pending) {
        return;
      }
      const previous = location.href;
      const previousFile = this.api.readFragmentRoute(previous, ['file']).values
        .file;
      const next = this.actions.muzeSolidFilesRouteUrl(folder, file);
      if (next.href !== previous) {
        history.pushState(
          {
            muzeSolidFilesFromList: Boolean(file && !previousFile)
          },
          '',
          next
        );
      }
      this.runtime.lastHistoryUrl = location.href;
    },
    muzeSolidFilesFollowRow(event) {
      const link = event.target.closest('a[data-muze-solid-files-row]');
      if (
        !link ||
        !link.href ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      link.closest('[popover]')?.hidePopover();
      const { folder, file } = this.api.readFragmentRoute(link.href, [
        'folder',
        'file'
      ]).values;
      if (file) {
        return this.runtime.host.run(() =>
          this.actions.muzeSolidFilesSelectDetails(file, { record: true })
        );
      }
      return this.actions.muzeSolidFilesNavigateFolder(folder);
    },
    muzeSolidFilesNavigateFolder(url) {
      return this.actions.operation(async () => {
        if (await this.actions.browse(url)) {
          this.actions.muzeSolidFilesRecordRoute(this.runtime.current);
          const current = [
            ...this.container.querySelectorAll(
              '.muze-solid-files-location [aria-current="location"]'
            )
          ].find((link) => link.checkVisibility());
          current?.focus({ preventScroll: true });
        }
      });
    },
    async muzeSolidFilesOpenRouteFile() {
      if (this.runtime.host.task || this.runtime.pending) {
        return;
      }
      const { file } = this.api.readFragmentRoute(location.href, [
        'file'
      ]).values;
      if (
        file &&
        this.runtime.files.state.data.some(
          (entry) =>
            entry.url === file && entry.type !== 'folder' && !entry.deleted
        )
      ) {
        if (file === this.runtime.detailsResource &&
          this.data.muzeSolidFilesViewState['data-solid-view'] === 'ready') {
          this.actions.muzeSolidFilesShowDetails();
          return true;
        }
        return this.actions.muzeSolidFilesSelectDetails(file);
      }
      else if (file) {
        this.runtime.host.message('This file is unavailable in this folder.');
        return false;
      }
      return true;
    },
    muzeSolidFilesReadHistory() {
      if (
        !this.runtime.host.session ||
        this.runtime.host.task ||
        this.runtime.pending ||
        location.href === this.runtime.lastHistoryUrl
      ) {
        return;
      }
      this.runtime.lastHistoryUrl = location.href;
      return this.actions.operation(async () => {
        let navigated = false;
        try {
          const route = this.api.readFragmentRoute(location.href, [
            'folder',
            'file'
          ]);
          if (route.migrated && route.url !== location.href) {
            history.replaceState(history.state, '', route.url);
            this.runtime.lastHistoryUrl = location.href;
          }
          const folder = route.values.folder || this.actions.locationValue();
          const folderReady =
            folder === this.runtime.current ||
            (await this.actions.browse(folder));
          if (folderReady) {
            navigated = await this.actions.muzeSolidFilesOpenRouteFile();
            if (!route.values.file) {
              this.actions.muzeSolidFilesReturnToList();
            }
          }
        }
        finally {
          if (!navigated) {
            const detail =
              this.data.muzeSolidFilesLocation[
                'data-muze-solid-files-detail'
              ] === '';
            const restored = this.actions.muzeSolidFilesRouteUrl(
              this.runtime.current,
              detail ? this.runtime.detailsResource : ''
            );
            history.replaceState(null, '', restored);
            this.runtime.lastHistoryUrl = location.href;
          }
        }
      });
    },
    async muzeSolidFilesCopy(url) {
      if (!url) {
        return;
      }
      try {
        await navigator.clipboard.writeText(url);
        this.runtime.host.notify(url, { title: 'Address copied' });
      }
      catch {
        window.prompt('Copy this address', url);
      }
    },
    muzeSolidFilesUpdateWriteTools() {
      // Writes need a displayed, writable folder. If the Pod has not
      // advertised access, the write response decides.
      const writable = Boolean(this.runtime.current) &&
        !this.runtime.folderReadOnly && !this.runtime.folderReadFailed;
      const connected = this.runtime.host.connection.permitsPodRequests;
      this.data.muzeSolidFilesWriteTools = {
        disabled: writable && connected ? null : ''
      };
      // Moving to the trash can wait for a connection; see pending deletes.
      this.data.muzeSolidFilesDeleteTools = {
        disabled: writable && this.runtime.host.session ? null : ''
      };
    },
    muzeSolidFilesRenderLocation(url) {
      const folder = new URL(url);
      const root = new URL(this.runtime.root);
      const segments = folder.pathname.slice(root.pathname.length)
        .split('/').filter(Boolean);
      this.data.muzeSolidFilesPodName = root.host;
      this.data.muzeSolidFilesPodLink = {
        href: this.actions.muzeSolidFilesRouteUrl(root.href).href,
        'aria-current': root.href === url ? 'location' : null
      };
      this.data.muzeSolidFilesTrail = { hidden: segments.length ? null : '' };
      const folders = [];
      let current = root.href;
      for (const segment of segments) {
        current = new URL(segment + '/', current).href;
        folders.push({ label: this.actions.decodeName(current), url: current });
      }
      this.data.muzeSolidFilesFolders = folders.map((item) => ({
        label: item.label,
        link: {
          href: this.actions.muzeSolidFilesRouteUrl(item.url).href,
          'aria-current': item.url === url ? 'location' : null
        }
      }));
      const name = this.actions.decodeName(url) || folder.host;
      this.data.muzeSolidFilesFolderName = name;
      this.runtime.host.view.data.muzeSolidUiTitle = name;
      this.data.muzeSolidFilesHeaderLocation = { hidden: null };
      this.data.muzeSolidFilesParent = {
        href: url === root.href
          ? null
          : this.actions.muzeSolidFilesRouteUrl(this.api.parentContainer(url)).href,
        'aria-disabled': url === root.href ? 'true' : null,
        disabled: url === root.href ? '' : null
      };
    },
    locationValue: function () {
      return (
        this.runtime.host.launch?.resource ||
        this.runtime.host.preferences.filesRoot ||
        this.runtime.host.session?.storage[0] ||
        ''
      );
    },
    inside: function (url) {
      const normalized = this.api.httpUrl(url);
      if (!this.runtime.root || !normalized.startsWith(this.runtime.root)) {
        throw new Error(
          'files: Choose a folder within the configured files root.'
        );
      }
      return normalized;
    },
    browse: async function (url, { fresh = false } = {}) {
      const session = this.runtime.host.requireSession();
      this.runtime.root = this.actions.locationValue();
      if (!this.runtime.root) {
        throw new Error('files: Set the files root in Preferences.');
      }
      url = this.actions.inside(url);
      if (!new URL(url).pathname.endsWith('/')) {
        throw new Error('files: Folder URLs must end with /.');
      }
      let listing;
      try {
        listing = await this.api.listFolder(session, this.runtime.root, url, {
          fresh
        });
      }
      catch (error) {
        if (!this.runtime.current || url === this.runtime.current) {
          this.runtime.folderReadFailed = true;
        }
        this.actions.muzeSolidFilesUpdateWriteTools();
        const status = error.status ?? error.cause?.status;
        if (status !== 403) {
          throw error;
        }
        this.data.muzeSolidFilesBlockedFolder = url;
        this.data.muzeSolidFilesFolderState = { hidden: null };
        const name = this.actions.decodeName(url) || new URL(url).host;
        this.data.muzeSolidFilesFolderNoticeTitle = name + ' is not shared with you';
        this.data.muzeSolidFilesFolderNotice =
          'Ask the owner for access. You can send them the folder address.';
        return false;
      }
      const { entries, metadata, readOnly } = listing;
      if (this.runtime.current !== url) {
        if (!(await this.actions.muzeSolidFilesReleaseView())) {
          return false;
        }
        this.runtime.detailsResource = '';
        this.runtime.files.state.options.selected = '';
        this.data.muzeSolidFilesDetails = { 'data-solid-current': null };
        this.data.muzeSolidFilesLocation = {
          'data-muze-solid-files-detail': null
        };
        this.actions.muzeSolidFilesSetSearch('');
      }
      this.runtime.current = url;
      document.title =
        this.actions.decodeName(this.runtime.detailsResource || url) ||
        new URL(url).host;
      this.runtime.folderReadFailed = false;
      this.runtime.folderReadOnly = readOnly;
      // Kept to notice when a new item takes a deleted item's address.
      this.runtime.folderMetadata = metadata;
      this.data.muzeSolidFilesFolderState = { hidden: '' };
      this.actions.muzeSolidFilesUpdateWriteTools();
      this.actions.muzeSolidFilesRenderLocation(url);
      this.runtime.files.state.data = jaqt.from(entries)
        .select((entry) => {
          const name = this.actions.decodeName(entry.url);
          return {
            url: entry.url,
            name,
            type: entry.type,
            ...this.api.describeEntry(entry, name),
            deleted: this.api.linkState(metadata, entry.url).deleted
          };
        })
        .toArray();
      this.actions.renderPicker();
      await this.binding.whenIdle();
      for (const crumb of this.container.querySelectorAll(
        '.muze-solid-files-breadcrumbs [aria-current="location"]'
      )) {
        if (crumb.checkVisibility()) {
          crumb.scrollIntoView({ block: 'nearest', inline: 'end' });
        }
      }
      this.runtime.host.managed
        ?.publish()
        .catch((error) => this.runtime.host.message(error));
      this.actions.showPendingDeletes();
      // The folder loaded, so the Pod is reachable: finish waiting deletes.
      this.actions.processPendingDeletes?.()
        .catch((error) => this.runtime.host.message(error));
      return true;
    },
    decodeName: function (url) {
      try {
        return decodeURIComponent(
          new URL(url).pathname.replace(/\/$/, '').split('/').pop()
        );
      }
      catch {
        return url;
      }
    },
    child: function (name) {
      if (!this.runtime.current) {
        throw new Error('files: Open a folder first.');
      }
      if (!name.trim() || /[\/\\]/.test(name) || ['.', '..'].includes(name)) {
        throw new Error('files: Use a filename without path separators.');
      }
      return new URL(encodeURIComponent(name), this.runtime.current).href;
    },
    operation: function (fn) {
      if (this.runtime.busy) {
        return;
      }
      this.runtime.busy = true;
      return this.runtime.host
        .run(
          async () => {
            try {
              return await fn();
            }
            catch (error) {
              if (this.runtime.pending) {
                await this.actions
                  .finishSelection({
                    error: {
                      code: 'failed',
                      message:
                        'Files could not complete selection. ' + error.message
                    }
                  })
                  .catch(() => {});
              }
              throw error;
            }
          },
          { network: true }
        )
        .finally(() => (this.runtime.busy = false));
    },

    muzeSolidFilesReadSort() {
      const orders = this.api?.sortOrders || sortOrders;
      try {
        const stored = localStorage.getItem('solid-apps.files.sort') || '';
        if (Object.hasOwn(orders, stored)) {
          return stored;
        }
      }
      catch {}
      return 'name-asc';
    },
    muzeSolidFilesApplySort() {
      const orders = this.api?.sortOrders || sortOrders;
      const hasModified = Boolean(this.runtime.folderHasModified);
      const preferred = this.runtime.sortPreference || 'name-asc';
      const preferredOrder = orders[preferred] || orders['name-asc'];
      const activeKey =
        preferredOrder.sortBy === 'modified' && !hasModified
          ? 'name-asc'
          : preferred;
      const active = orders[activeKey];
      const sort = this.runtime.files?.state.options.sort;
      if (sort) {
        if (sort.sortBy !== active.sortBy) {
          sort.sortBy = active.sortBy;
        }
        if (sort.direction !== active.direction) {
          sort.direction = active.direction;
        }
      }
      const label = 'Sort folder: ' + active.label;
      this.data.muzeSolidFilesSortButton = {
        'aria-label': label,
        title: label
      };
      this.data.muzeSolidFilesSortNameAsc = {
        'aria-current': activeKey === 'name-asc' ? 'true' : null
      };
      this.data.muzeSolidFilesSortNameDesc = {
        'aria-current': activeKey === 'name-desc' ? 'true' : null
      };
      this.data.muzeSolidFilesSortModifiedDesc = {
        'aria-current': activeKey === 'modified-desc' ? 'true' : null,
        disabled: hasModified ? null : ''
      };
      this.data.muzeSolidFilesSortModifiedAsc = {
        'aria-current': activeKey === 'modified-asc' ? 'true' : null,
        disabled: hasModified ? null : ''
      };
    },
    initializeFiles() {
      const owner = this;
      const orders = this.api?.sortOrders || sortOrders;
      const compare = this.api?.compareEntries || compareEntries;
      this.runtime.sortPreference = this.actions.muzeSolidFilesReadSort();
      this.runtime.folderHasModified = false;
      const initialSort = orders['name-asc'];
      const list = simply.model({
        data: [],
        options: {
          picker: false,
          pickerMode: 'resource',
          pickerAccept: [],
          query: '',
          pendingDeletes: [],
          sort: {
            sortBy: initialSort.sortBy,
            direction: initialSort.direction
          }
        }
      });
      list.addEffect(function (input) {
        return simply.effect(() => {
          const picking = this.state.options.picker;
          const mode = this.state.options.pickerMode;
          const accept = this.state.options.pickerAccept;
          const selected = this.state.options.selected;
          const query = picking ? '' : this.state.options.query;
          const sort = {
            sortBy: this.state.options.sort.sortBy,
            direction: this.state.options.sort.direction
          };
          // Items waiting to be moved to the trash are already gone for
          // the user.
          const pending = this.state.options.pendingDeletes;
          return jaqt
            .from(input.current)
            .where(owner.actions.visibleFile)
            .where((entry) => !pending.includes(entry.url))
            .where((entry) => entry.name.toLowerCase().includes(query))
            .orderBy({
              entry: (left, right) => compare(left, right, sort)
            })
            .select((entry) =>
              owner.actions.fileRow(entry, picking, selected, mode, accept)
            )
            .toArray();
        });
      });
      this.runtime.files = list;
      this.runtime.filesSortEffect = simply.effect(() => {
        const pending = list.state.options.pendingDeletes;
        const hasModified = list.state.data.some(
          (entry) =>
            owner.actions.visibleFile(entry) &&
            !pending.includes(entry.url) &&
            Number.isFinite(entry.modified)
        );
        this.runtime.folderHasModified = hasModified;
        this.actions.muzeSolidFilesApplySort();
      });
      this.runtime.filesWriteEffect = simply.effect(() =>
        this.actions.muzeSolidFilesUpdateWriteTools()
      );
      this.runtime.listEffect = simply.effect(() => {
        const rows = list.view.current;
        this.data.entries = rows;
        this.data.pickerEntries = rows;
        this.data.muzeSolidFilesGroups = [
          { title: 'folders', rows: rows.filter((entry) => entry.type === 'folder') },
          { title: 'files', rows: rows.filter((entry) => entry.type === 'file') }
        ].filter((group) => group.rows.length);
        const count = rows.length;
        const query = list.state.options.picker ? '' : list.state.options.query;
        this.data.empty =
          count || !this.runtime.current
            ? ''
            : query
              ? 'No files or folders match your search.'
              : 'This folder is empty.';
        this.data.muzeSolidFilesEmpty = { hidden: this.data.empty ? null : '' };
        this.data.muzeSolidFilesEmptyTitle = query
          ? 'nothing found' : 'this folder is empty';
        this.data.muzeSolidFilesEmptyText = query
          ? 'Check the spelling, or search for part of a name.'
          : this.runtime.folderReadOnly
            ? 'This folder is read only.'
            : 'Upload files here, or make a folder.';
        this.data.muzeSolidFilesSearchResults = query
          ? count + (count === 1 ? ' matching item' : ' matching items')
          : '';
      });
    },
    // Hides items that wait to be moved to the trash.
    showPendingDeletes() {
      const session = this.runtime.host.session;
      const pending = session ? this.api.loadPendingDeletes(session.webId) : [];
      this.runtime.files.state.options.pendingDeletes =
        pending.map((item) => item.url);
    },
    visibleFile(entry) {
      // The trash folder is opened with the Trash command, not browsed.
      const isTrash = entry.type === 'folder' && entry.name === '.trash';
      return !entry.deleted && !isTrash;
    },
    fileRow(entry, picking, selected, mode = 'resource', accept = []) {
      const menuId =
        'muze-solid-files-entry-menu-' + encodeURIComponent(entry.url);
      const matches =
        !picking ||
        mode === 'save' ||
        entry.type === 'folder' ||
        !accept?.length ||
        (this.api?.matchesAccept || matchesAccept)(entry, accept);
      const disabled = (entry.type === 'file' && mode === 'save') || !matches;
      const hint = (this.api?.acceptHint || acceptHint)(accept);
      return {
        pickerChoice: {
          disabled: disabled ? '' : null
        },
        note: entry.type === 'file' && picking && mode === 'save'
          ? 'Choose a folder to save a new file.'
          : picking && !matches
            ? hint
            : entry.note || entry.type,
        // Deleting needs the same access as adding to the folder.
        deleteTool: this.data.muzeSolidFilesDeleteTools,
        permanentTool: this.data.muzeSolidFilesWriteTools,
        icon: {
          href:
            '../assets/feather-icons.svg#' +
            (entry.icon || (entry.type === 'folder' ? 'folder' : 'file'))
        },
        menu: { id: menuId },
        menuButton: {
          popovertarget: menuId,
          'aria-label': 'Actions for ' + entry.name
        },
        selected: {
          'aria-current': selected === entry.url ? 'true' : null,
          title: entry.name,
          href:
            entry.type === 'folder'
              ? this.actions.muzeSolidFilesRouteUrl(entry.url).href
              : this.actions.muzeSolidFilesRouteUrl(
                  this.runtime.current,
                  entry.url
                ).href
        },
        url: entry.url,
        name: entry.name,
        type: entry.type,
        pick: { hidden: picking ? null : '' },
        edit: { hidden: picking ? '' : null }
      };
    },
    resourceKind(url) {
      const entry = jaqt.from(this.data.entries).where({ url }).toArray()[0];
      return entry?.type === 'folder'
        ? 'folder'
        : this.runtime.pending
          ? 'selection'
          : 'download';
    }
  }
};
