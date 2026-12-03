import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/oldm.mjs';
import DOMPurify from 'dompurify';
import template from './documents.html?template' with { type: 'text' };
import styles from './documents.css' with { type: 'text' };

const viewCapability = 'https://vocab.muze.nl/capabilities/view-resource';
const editCapability = 'https://vocab.muze.nl/capabilities/edit-note-body';

export const muzeDocuments = {
  templates: { 'muze-documents': template },
  styles: { 'muze-documents': styles },
  transformers: {
    muzeDocumentsHtml(context, next) {
      context.value = {
        innerHTML: DOMPurify.sanitize(context.value, {
          USE_PROFILES: { html: true },
          FORBID_TAGS: [
            'img',
            'video',
            'audio',
            'iframe',
            'form',
            'input',
            'style'
          ],
          FORBID_ATTR: ['style', 'src', 'srcset']
        })
      };
      return next(context);
    }
  },
  events: {
    muzeDocumentsPaperResize: {
      subscribe(notify) {
        const observer = new ResizeObserver(notify);
        observer.observe(
          this.container.querySelector('.muze-documents-paper-frame')
        );
        observer.observe(
          this.container.querySelector('.muze-documents-paper-scroll')
        );
        return () => observer.disconnect();
      },
      action: 'muzeDocumentsResizePaged'
    },
    muzeDocumentsSwipe: {
      subscribe(notify) {
        const scroller = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        const types = ['touchstart', 'touchend', 'touchcancel'];
        for (const type of types) {
          scroller.addEventListener(type, notify, { passive: true });
        }
        return () => {
          for (const type of types) {
            scroller.removeEventListener(type, notify, { passive: true });
          }
        };
      },
      action: 'muzeDocumentsSwipe'
    },
    muzeDocumentsPagedKeys: {
      // Page keys turn pages from anywhere in the reader, such as the
      // command that just switched to one or two pages at a time.
      target() {
        return document;
      },
      type: 'keydown',
      action: 'muzeDocumentsPagedKeys'
    },
    muzeDocumentsNoteCards: {
      subscribe(notify) {
        const list = this.container.querySelector('.muze-documents-note-list');
        const observer = new MutationObserver(notify);
        observer.observe(list, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-note-key', 'data-active']
        });
        return () => observer.disconnect();
      },
      action: 'muzeDocumentsRevealNotes'
    },
    muzeDocumentsCardClick: {
      target() {
        return this.container.querySelector('.muze-documents-notes');
      },
      type: 'click',
      action: 'muzeDocumentsCardClick'
    },
    muzeDocumentsThumbnailsScroll: {
      target() {
        return this.container.querySelector(
          '.muze-documents-contents-content'
        );
      },
      type: 'scroll',
      action: 'muzeDocumentsRenderThumbnails'
    },
    // On a phone the side panels lie over the pages: Escape or a tap on the
    // dimmed pages closes them, as solid-design's side panels do.
    muzeDocumentsSideKeys: {
      target() {
        return this.container;
      },
      type: 'keydown',
      action: 'muzeDocumentsSideKeys'
    },
    muzeDocumentsSideDim: {
      target() {
        return this.container.querySelector('.muze-documents-layout');
      },
      type: 'click',
      action: 'muzeDocumentsSideDim'
    },
    muzeDocumentsFindKeys: {
      target() {
        return this.container.querySelector('[data-find-input]');
      },
      type: 'keydown',
      action: 'muzeDocumentsFindKeys'
    },
    // Pressing a selection command must not clear the selected PDF text.
    muzeDocumentsSelectionBarPress: {
      target() {
        return this.container.querySelector('.muze-documents-selection-bar');
      },
      type: 'pointerdown',
      action: 'muzeDocumentsKeepSelection'
    },
    muzeDocumentsParagraphPointer: {
      subscribe(notify) {
        const surface = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        surface.addEventListener('pointermove', notify);
        surface.addEventListener('pointerup', notify);
        surface.addEventListener('pointerleave', notify);
        return () => {
          surface.removeEventListener('pointermove', notify);
          surface.removeEventListener('pointerup', notify);
          surface.removeEventListener('pointerleave', notify);
        };
      },
      action: 'muzeDocumentsParagraphPointer'
    },
    muzeDocumentsNoteSelection: {
      target() {
        return document;
      },
      type: 'selectionchange',
      action: 'muzeDocumentsNoteSelection'
    },
    muzeDocumentsNoteViewport: {
      subscribe(notify) {
        window.addEventListener('resize', notify);
        window.visualViewport?.addEventListener('resize', notify);
        this.container.addEventListener('scroll', notify, true);
        return () => {
          window.removeEventListener('resize', notify);
          window.visualViewport?.removeEventListener('resize', notify);
          this.container.removeEventListener('scroll', notify, true);
        };
      },
      action: 'muzeDocumentsNotePosition'
    },
    muzeDocumentsNoteGuard: {
      subscribe(notify) {
        for (const type of ['keydown', 'pointerdown', 'click']) {
          this.container.addEventListener(type, notify, true);
        }
        return () => {
          for (const type of ['keydown', 'pointerdown', 'click']) {
            this.container.removeEventListener(type, notify, true);
          }
        };
      },
      action: 'muzeDocumentsNoteGuard'
    },
    muzeDocumentsReaderPageHide: {
      target() {
        return window;
      },
      type: 'pagehide',
      action: 'muzeDocumentsFlushReader'
    },
    muzeDocumentsReaderScroll: {
      target() {
        return this.container.querySelector('.muze-documents-paper-scroll');
      },
      type: 'scroll',
      action: 'muzeDocumentsScroll'
    },
    muzeDocumentsFiles: {
      target() {
        return this.container;
      },
      type: 'change',
      action: 'muzeDocumentsChange'
    },
    muzeDocumentsEditorInput: {
      target() {
        return this.container;
      },
      type: 'cobalt:change',
      action: 'muzeDocumentsEditorChanged'
    }
  },
  commands: {
    muzeDocumentsDialog(_button, name) {
      this.actions.muzeDocumentsCloseMenus();
      const dialog = this.container.querySelector(
        '[data-document-dialog="' + name + '"]'
      );
      return this.actions.solidOpenDialog(dialog);
    },
    // The bar's contents and notes commands open and close a side panel.
    // On a phone only one panel shows at a time, over the pages.
    async muzeDocumentsSide(_button, name) {
      const panel =
        name === 'notes'
          ? this.data.muzeDocumentsNotesPanel
          : this.data.muzeDocumentsContentsPanel;
      const open = panel.hidden !== null;
      await this.actions.muzeDocumentsShowSide(name, open);
      const setting =
        name === 'notes' ? 'annotationsOpen' : 'contentsOpen';
      await this.runtime.host.run(() =>
        this.runtime.readerState.save({ settings: { [setting]: open } })
      );
    },
    muzeDocumentsContentsTab(_button, tab) {
      this.actions.muzeDocumentsShowContentsTab(tab);
      return this.runtime.host.run(() =>
        this.runtime.readerState.save({ settings: { contentsTab: tab } })
      );
    },
    muzeDocumentsOpen(form) {
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsLoad(form.elements.url.value)
      );
    },
    muzeDocumentsCancel() {
      this.runtime.loading?.abort();
    },
    muzeDocumentsReadingMode(button, value = button.value) {
      return this.runtime.host.run(async () => {
        const position = this.actions.muzeDocumentsCapturePosition();
        await this.runtime.readerState.save({ settings: { mode: value } });
        this.runtime.readingMode = value;
        this.data.muzeDocumentsReadingMode = value;
        this.actions.muzeDocumentsReadingChoices();
        const menu = this.container.querySelector(
          '#muze-documents-reading-menu'
        );
        if (menu.matches(':popover-open')) {
          menu.hidePopover();
          this.container.querySelector('#muze-documents-reading-mode').focus();
        }
        await this.actions.muzeDocumentsShow(
          position?.page || this.runtime.page || 1,
          position?.fraction || 0
        );
      });
    },
    muzeDocumentsPage(button, direction) {
      const amount = Number(direction);
      const page =
        this.runtime.effectiveReadingMode === 'spread'
          ? Math.floor((this.runtime.page - 1) / 2) * 2 + 1 + amount * 2
          : this.runtime.page + amount;
      const focused = Boolean(button) && document.activeElement === button;
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsShow(page);
        await this.binding.whenIdle();
        // At the first or last page the button goes away or is disabled;
        // keep the keyboard in the pages rather than losing it.
        if (
          focused &&
          (button.hidden || button.disabled) &&
          (document.activeElement === document.body ||
            document.activeElement === button)
        ) {
          this.container
            .querySelector('.muze-documents-paper-scroll')
            .focus({ preventScroll: true });
        }
      });
    },
    muzeDocumentsZoom(_button, amount) {
      const position = this.actions.muzeDocumentsCapturePosition();
      this.runtime.zoom = Math.min(
        3,
        Math.max(0.5, this.runtime.zoom + Number(amount))
      );
      return this.runtime.host.run(async () => {
        await this.runtime.readerState.save({
          settings: { zoom: this.runtime.zoom }
        });
        await this.actions.muzeDocumentsShow(
          this.runtime.page,
          position?.fraction || 0
        );
      });
    },
    muzeDocumentsSize(_button, size) {
      const position = this.actions.muzeDocumentsCapturePosition();
      this.runtime.size = size;
      // Choosing a size means fitting the page: it ends a zoom, which is
      // otherwise remembered for every document and would keep pages wider
      // than the window.
      this.runtime.zoom = 1;
      this.actions.muzeDocumentsReadingChoices();
      this.actions.muzeDocumentsCloseMenus('#muze-documents-reading-mode');
      return this.runtime.host.run(async () => {
        await this.runtime.readerState.save({ settings: { size, zoom: 1 } });
        await this.actions.muzeDocumentsShow(
          position?.page || this.runtime.page || 1,
          position?.fraction || 0
        );
      });
    },
    muzeDocumentsRotate() {
      // The menu stays open: turning a page round often takes more than
      // one quarter turn. Escape or a click elsewhere closes it.
      this.runtime.rotation = (this.runtime.rotation + 90) % 360;
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsShow(this.runtime.page);
        // The previews turn with the pages.
        await this.actions.muzeDocumentsRenderThumbnails();
      });
    },
    // Find: the bar above the app bar. Typing searches the whole document;
    // Enter and Shift+Enter (or the arrows) step through the matches.
    muzeDocumentsFindToggle() {
      const open = this.data.muzeDocumentsFindBar.hidden !== null;
      this.data.muzeDocumentsFindBar = { hidden: open ? null : '' };
      this.data.muzeDocumentsFindToggle = { 'aria-expanded': String(open) };
      if (open) {
        requestAnimationFrame(() =>
          this.container.querySelector('[data-find-input]').focus()
        );
        return;
      }
      const input = this.container.querySelector('[data-find-input]');
      input.value = '';
      this.actions.muzeDocumentsClearFind();
      this.container
        .querySelector('[data-simply-command="muzeDocumentsFindToggle"]')
        .focus();
    },
    muzeDocumentsFind(input) {
      clearTimeout(this.runtime.findTimer);
      // Wait for a pause in typing: a search reads every page's text.
      this.runtime.findTimer = setTimeout(
        () =>
          this.runtime.host.run(() =>
            this.actions.muzeDocumentsSearch(input.value.trim())
          ),
        250
      );
    },
    muzeDocumentsFindStep(_button, step) {
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsShowMatch(Number(step))
      );
    },
    muzeDocumentsDownload() {
      if (this.runtime.bytes) {
        this.actions.muzeDocumentsDownloadBlob(
          new Blob([this.runtime.bytes], { type: 'application/pdf' }),
          'document.pdf'
        );
      }
    },
    muzeDocumentsNewGroup(form) {
      return this.runtime.host.run(async () => {
        if (!this.runtime.document) {
          throw new Error('documents: Open a PDF before creating a group.');
        }
        const group = new this.api.AnnotationGroup();
        group.rename(form.elements.name.value);
        group.graph.set(
          group.root,
          this.api.doc + 'document',
          this.api.named(this.runtime.document)
        );
        this.runtime.groups.set(group.root.id, group);
        this.runtime.group = group;
        await this.actions.muzeDocumentsPersist();
        this.actions.muzeDocumentsRefresh();
        form.reset();
      });
    },
    muzeDocumentsPageNote() {
      this.actions.muzeDocumentsCloseMenus('#muze-documents-more');
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote({ page: this.runtime.page })
      );
    },
    async muzeDocumentsChooseDestination(form) {
      const group = this.runtime.groups.get(form.elements.destination.value);
      if (!group || (group.external && !group.allowWriting)) {
        return;
      }
      const anchor = this.runtime.pendingAnchor;
      this.runtime.pendingAnchor = null;
      this.runtime.group = group;
      await this.actions.solidCloseDialog(form.closest('dialog'));
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote(anchor, true)
      );
    },
    muzeDocumentsInlineParagraph(_button, key) {
      const marker = this.runtime.paragraphMarkers?.find(
        (item) => item.key === key
      );
      if (marker) {
        return this.runtime.host.run(() =>
          this.actions.muzeDocumentsAddNote({
            page: marker.page,
            paragraph: marker.paragraph
          })
        );
      }
    },
    muzeDocumentsEnableWriting(_button, id) {
      return this.runtime.host.run(async () => {
        const group = this.runtime.groups.get(id);
        group.allowWriting = !group.allowWriting;
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
      });
    },
    muzeDocumentsParagraphNote(_button, paragraph) {
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote({
          page: this.runtime.page,
          paragraph
        })
      );
    },
    muzeDocumentsOutline(_button, page) {
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsShow(Number(page));
        if (this.actions.muzeDocumentsNarrow()) {
          this.actions.muzeDocumentsHideSidebars();
        }
      });
    },
    muzeDocumentsSelectionNote() {
      const selection = this.runtime.pdf?.selection();
      this.actions.muzeDocumentsHideSelectionBar();
      if (!selection) {
        this.data.muzeDocumentsStatus =
          'Select text in the PDF first, or use note on this page.';
        return;
      }
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddNote(selection)
      );
    },
    // A highlight is a note without words: it goes straight into the layer
    // that takes new notes, and shows in the notes panel.
    muzeDocumentsHighlightSelection() {
      const selection = this.runtime.pdf?.selection();
      this.actions.muzeDocumentsHideSelectionBar();
      if (!selection) {
        return;
      }
      getSelection().removeAllRanges();
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddHighlight(selection)
      );
    },
    muzeDocumentsEditNote(_button, key) {
      this.actions.muzeDocumentsCloseMenus();
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === key
      );
      const group = item
        ? this.runtime.groups.get(item.groupId)
        : this.runtime.group;
      if (!group || (group.external && !group.allowWriting)) {
        return;
      }
      this.runtime.group = group;
      const id = item?.id || key;
      this.runtime.newNote = false;
      return this.runtime.host.run(() => this.actions.muzeDocumentsEdit(id));
    },
    muzeDocumentsAnnotationScope(input) {
      this.runtime.notes.state.options.scope = input.checked
        ? 'visible'
        : 'all';
      this.data.muzeDocumentsAnnotationScope = {
        checked: input.checked ? '' : null
      };
      this.actions.muzeDocumentsRefresh();
    },
    muzeDocumentsShowLayer(input, id) {
      const group = this.runtime.groups.get(id);
      if (!group) {
        return;
      }
      group.hidden = !input.checked;
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
      });
    },
    muzeDocumentsDeleteNote(_button, key) {
      this.actions.muzeDocumentsCloseMenus();
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === key
      );
      const group = item && this.runtime.groups.get(item.groupId);
      if (!group || (group.external && !group.allowWriting)) {
        return;
      }
      return this.runtime.host.run(async () => {
        if (this.runtime.editing && this.runtime.noteId === item.id) {
          throw new Error('documents: Finish editing this note first.');
        }
        group.remove(item.id);
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
        this.runtime.host.notify(
          group.remote
            ? 'Note deleted on this device. Save the layer to your pod to ' +
                'delete it there too.'
            : 'Note deleted.'
        );
      });
    },
    // Copying makes a new note in the other layer; this one stays as it is.
    muzeDocumentsCopyNoteAsk(_button, key) {
      this.actions.muzeDocumentsCloseMenus();
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === key
      );
      if (!item) {
        return;
      }
      const destinations = this.data.muzeDocumentsGroups.filter(
        (group) => group.id !== item.groupId
      );
      if (!destinations.length) {
        this.runtime.host.notify(
          'Make another layer first, under layers… in more.'
        );
        return;
      }
      this.runtime.copyKey = key;
      this.data.muzeDocumentsCopyQuote = { hidden: item.quote ? null : '' };
      this.data.muzeDocumentsCopyQuoteText = item.quote;
      this.data.muzeDocumentsCopyBody = item.html;
      this.data.muzeDocumentsCopyDestinations = destinations.map(
        (group, index) => ({
          attributes: {
            ...group.attributes,
            selected: index === 0 ? '' : null
          }
        })
      );
      return this.actions.solidOpenDialog(
        this.container.querySelector('[data-document-dialog="copy"]')
      );
    },
    muzeDocumentsCopyNote(form) {
      const item = this.runtime.notes.state.data.find(
        (note) => note.key === this.runtime.copyKey
      );
      const source = item && this.runtime.groups.get(item.groupId);
      const destination = this.runtime.groups.get(
        form.elements.destination.value
      );
      return this.runtime.host.run(async () => {
        if (!source || !destination) {
          throw new Error('documents: Choose a layer to copy the note to.');
        }
        if (destination.external && !destination.allowWriting) {
          throw new Error('documents: That layer is read only here.');
        }
        const id = destination.add({
          document: item.document,
          digest: item.digest,
          page: item.page,
          quote: item.quote,
          paragraph: item.paragraph,
          start: item.start === undefined ? undefined : Number(item.start),
          end: item.end === undefined ? undefined : Number(item.end),
          creator:
            this.runtime.owner || destination.root.id + '#anonymous-author'
        });
        if (item.html) {
          destination.setBody(id, item.html, source.fragment(item.id));
        }
        await this.actions.muzeDocumentsPersist(destination);
        await this.actions.solidCloseDialog(form.closest('dialog'));
        this.actions.muzeDocumentsRefresh();
        this.runtime.host.notify(
          'Copied to ' + destination.name + '. The original stays as it is.'
        );
      });
    },
    muzeDocumentsSearchAnnotations(input) {
      this.runtime.notes.state.options.search = input.value
        .trim()
        .toLowerCase();
    },
    muzeDocumentsGoNote(_button, id) {
      this.actions.muzeDocumentsCloseMenus();
      return this.runtime.host.run(async () => {
        const note = this.runtime.notes.state.data.find(
          (item) => item.key === id || item.id === id
        );
        if (!note) {
          return;
        }
        if (note.digest !== this.runtime.digest) {
          this.data.muzeDocumentsStatus =
            'This annotation belongs to a different PDF revision. Its original anchor is retained.';
          return;
        }
        await this.actions.muzeDocumentsShow(note.page);
        if (this.actions.muzeDocumentsNarrow()) {
          this.actions.muzeDocumentsHideSidebars();
        }
        this.container.querySelector('.muze-documents-paper-scroll')?.focus();
        this.actions.muzeDocumentsActivateNotes([note.key]);
        const paragraph = this.runtime.pdf.paragraphs.find(
          (entry) => entry.id === note.paragraph
        );
        if (paragraph) {
          this.runtime.pdf.layer
            .querySelector('#' + CSS.escape(paragraph.ids[0]))
            ?.scrollIntoView({ block: 'nearest' });
        }
      });
    },
    muzeDocumentsExport() {
      if (this.runtime.group) {
        this.actions.muzeDocumentsDownloadBlob(
          new Blob([this.runtime.group.write()], { type: 'text/turtle' }),
          'annotations.ttl'
        );
      }
    },
    muzeDocumentsOpenGroup(form) {
      return this.runtime.host.run(async () => {
        const address = form.elements.url.value;
        const session = this.runtime.host.session || {
          client: this.api.createSolidMetroClient(address, {
            oidc: false,
            oldm: false
          }),
          perform: (operation) => operation(),
          webId: ''
        };
        const group = await this.api.openGroup(session, address);
        const source = group.graph.one(
          group.root,
          this.api.doc + 'document',
          'iri',
          true
        );
        if (source.id !== this.runtime.document) {
          throw new Error('documents: This group belongs to another PDF URI.');
        }
        if (
          this.runtime.editing ||
          this.runtime.saving ||
          this.runtime.persistFailed
        ) {
          throw new Error(
            'documents: Finish or preserve the current edit first.'
          );
        }
        await this.actions.muzeDocumentsAttachGroup(group);
      });
    },
    muzeDocumentsSave() {
      const group = this.runtime.group;
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsSaveGroup(group)
      );
    },
    muzeDocumentsPublish(form) {
      const group = this.runtime.group;
      const folder = form.elements.folder.value;
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsSaveGroup(group, folder)
      );
    },
    muzeDocumentsFormat(_button, command) {
      const editor = this.runtime.noteEditor?.editor;
      const range = this.runtime.noteRange;
      if (editor && range && range.end > range.start) {
        editor.focus(range.start, range.end);
        editor.applyCommand(
          command,
          range,
          !editor.getCommandState(command, range.start)
        );
        this.actions.muzeDocumentsNoteSelection();
      }
    },
    async muzeDocumentsSaveNote() {
      if (this.runtime.finishingNote) {
        return;
      }
      this.runtime.finishingNote = true;
      try {
        await this.actions.muzeDocumentsFinishNote(true);
      }
      catch (error) {
        this.data.muzeDocumentsEditorStatus = error.message;
      }
      finally {
        this.runtime.finishingNote = false;
      }
    },
    async muzeDocumentsCloseNote() {
      if (this.runtime.finishingNote) {
        return;
      }
      try {
        await this.actions.muzeDocumentsFinishNote(false);
      }
      catch (error) {
        this.data.muzeDocumentsEditorStatus = error.message;
      }
    },
    async muzeDocumentsLink() {
      const range = this.runtime.noteRange;
      if (!range || range.end <= range.start) {
        this.data.muzeDocumentsEditorStatus = 'Select the text to link.';
        return;
      }
      const dialog = this.container.querySelector(
        '[data-document-dialog="annotation-link"]'
      );
      dialog.querySelector('form').reset();
      // The dialog moves focus away from Cobalt and changes its selection.
      this.runtime.noteLinkRange = { ...range };
      this.data.muzeDocumentsLinkStatus = '';
      await this.actions.solidOpenDialog(dialog);
      dialog.querySelector('input').focus();
    },
    async muzeDocumentsApplyLink(form) {
      try {
        const editor = this.runtime.noteEditor.editor;
        const range = this.runtime.noteLinkRange;
        const href = new URL(form.elements.href.value).href;
        this.api.validateFragment({
          text: editor.getText(),
          annotations: [
            {
              range: [range.start, range.end],
              order: 0,
              tag: this.runtime.noteEditor.createLinkAnnotationTag(href)
            }
          ]
        });
        await this.actions.solidCloseDialog(form.closest('dialog'));
        editor.focus(range.start, range.end);
        editor.applyCommand('link', range, href);
        this.actions.muzeDocumentsNoteSelection();
      }
      catch (error) {
        this.data.muzeDocumentsLinkStatus = error.message;
      }
    }
  },
  actions: {
    muzeDocumentsReadingChoices() {
      const mode = this.runtime.readingMode || 'continuous';
      const size = this.runtime.size || 'width';
      this.data.muzeDocumentsReadingModes = [
        { id: 'continuous', label: 'one below the other' },
        { id: 'single', label: 'one at a time' },
        { id: 'spread', label: 'two side by side' }
      ].map((entry) => ({
        ...entry,
        selection: { 'aria-current': entry.id === mode ? 'true' : null }
      }));
      this.data.muzeDocumentsSizes = [
        { id: 'width', label: 'fit the width' },
        { id: 'page', label: 'whole page' }
      ].map((entry) => ({
        ...entry,
        selection: { 'aria-current': entry.id === size ? 'true' : null }
      }));
    },
    // One below the other: fit the pages again when the scroller has lost
    // room since they were laid out (see scrollRoomObserver). A layout in
    // progress measures the room itself; whether it lost room afterwards
    // is checked once it has finished.
    muzeDocumentsCheckRoom() {
      if (this.runtime.positioning) {
        this.runtime.roomCheckPending = true;
        return;
      }
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const lostRoom = scroller.clientWidth < this.runtime.layoutRoom;
      if (
        lostRoom &&
        this.runtime.readerReady &&
        (this.runtime.readingMode || 'continuous') === 'continuous'
      ) {
        const position = this.actions.muzeDocumentsCapturePosition();
        this.runtime.host.run(() =>
          this.actions.muzeDocumentsShow(
            position?.page || this.runtime.page,
            position?.fraction || 0
          )
        );
      }
    },
    // The width the pages have in the scroller. Where the stylesheet keeps
    // room for its scroll bar, that room is not theirs. Where it keeps none,
    // whole pages fit without one, so a scroll bar still there from the
    // pages shown before does not count.
    muzeDocumentsPageRoom() {
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const reserved = getComputedStyle(scroller).scrollbarGutter !== 'auto';
      return reserved ? scroller.clientWidth : scroller.offsetWidth;
    },
    // One or two pages at a time. "fit the width" gives the pages all the
    // room there is, so a page taller than the room scrolls; "whole page"
    // also fits the pages below the document's header. A zoom magnifies
    // the fitted pages.
    muzeDocumentsPagedLayout(number) {
      const frame = this.container.querySelector('.muze-documents-paper-frame');
      // The header's own height is the same before and after the reading
      // mode changes.
      const head = this.container.querySelector('.muze-documents-head');
      const height = frame.clientHeight - head.offsetHeight;
      const room = this.actions.muzeDocumentsPageRoom();
      const wantsSpread = this.runtime.readingMode === 'spread';
      const spread = wantsSpread && room >= 720;
      const first = spread ? number - ((number - 1) % 2) : number;
      const pdf = this.runtime.pdf;
      const pages = [first];
      if (spread && first < pdf.document.numPages) {
        pages.push(first + 1);
      }
      const tallest = Math.max(
        ...pages.map((page) => {
          const size = pdf.pageDimensions(page, this.runtime.rotation);
          return size.height / size.width;
        })
      );
      const gap = parseFloat(
        getComputedStyle(frame.querySelector('.muze-documents-pages')).columnGap
      );
      const zoom = this.runtime.zoom;
      const wholePage = this.runtime.size === 'page';
      // The width of a page with this height-to-width ratio.
      const fitted = (pageRoom, ratio) =>
        wholePage
          ? Math.min(pageRoom, Math.floor((height / ratio) * 100) / 100)
          : pageRoom;
      if (spread) {
        const pageRoom = (room - gap) / 2;
        const width = fitted(pageRoom, tallest) * zoom;
        // Zoomed wider than half the room, one page shows at a time.
        if (zoom <= 1 || width <= pageRoom) {
          return { mode: 'spread', width: Math.max(1, width) };
        }
      }
      const page = pdf.pageDimensions(number, this.runtime.rotation);
      const width = fitted(room, page.height / page.width) * zoom;
      return { mode: 'single', width: Math.max(1, width) };
    },
    muzeDocumentsResizePaged() {
      if (
        !this.runtime.pdf ||
        !this.runtime.readerReady ||
        this.runtime.effectiveReadingMode === 'continuous'
      ) {
        return;
      }
      if (this.runtime.positioning) {
        this.runtime.pagedResizePending = true;
        return;
      }
      const layout = this.actions.muzeDocumentsPagedLayout(this.runtime.page);
      if (
        layout.mode === this.runtime.effectiveReadingMode &&
        Math.abs(layout.width - this.runtime.readerWidth) < 0.01
      ) {
        return;
      }
      const position = this.actions.muzeDocumentsCapturePosition();
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsShow(
          position?.page || this.runtime.page,
          position?.fraction || 0
        )
      );
    },
    // One or two pages at a time, a sideways swipe turns the page, as the
    // turn buttons and the page keys do.
    muzeDocumentsSwipe(event) {
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      if (event.type === 'touchstart') {
        const touch = event.touches.length === 1 ? event.touches[0] : null;
        this.runtime.swipe = touch
          ? { x: touch.clientX, y: touch.clientY, left: scroller.scrollLeft }
          : null;
        return;
      }
      const start = this.runtime.swipe;
      this.runtime.swipe = null;
      if (
        !start ||
        event.type !== 'touchend' ||
        this.runtime.effectiveReadingMode === 'continuous' ||
        !this.runtime.pdf
      ) {
        return;
      }
      const touch = event.changedTouches[0];
      const across = touch.clientX - start.x;
      const down = touch.clientY - start.y;
      if (Math.abs(across) < 48 || Math.abs(across) < 2 * Math.abs(down)) {
        return;
      }
      // Selecting text with a finger moves sideways too.
      if (String(getSelection() || '')) {
        return;
      }
      // A zoomed page wider than the screen pans first; at its edge the
      // next swipe turns the page.
      const widest = scroller.scrollWidth - scroller.clientWidth;
      if (
        (across < 0 && start.left < widest - 1) ||
        (across > 0 && start.left > 1)
      ) {
        return;
      }
      return this.commands.muzeDocumentsPage.call(
        this,
        null,
        across < 0 ? 1 : -1
      );
    },
    muzeDocumentsPagedKeys(event) {
      // Leave the keys to places that use them themselves: text fields,
      // menus, dialogs, the side panels and their tabs.
      const ownKeys = event.target.closest?.(
        'input, textarea, select, [contenteditable], dialog, [popover], ' +
          '.solid-side, .solid-pivot-headers'
      );
      if (
        this.runtime.effectiveReadingMode === 'continuous' ||
        event.defaultPrevented ||
        ownKeys ||
        !this.container.querySelector('.muze-documents-reader').checkVisibility() ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        !this.runtime.pdf
      ) {
        return;
      }
      const directions = {
        PageDown: 1,
        ArrowRight: 1,
        PageUp: -1,
        ArrowLeft: -1
      };
      if (event.key in directions) {
        event.preventDefault();
        const direction = directions[event.key];
        // A page taller than the reading area (fitted to the width, or
        // zoomed) scrolls first: PageDown turns once the end of the page
        // is in view, PageUp once its start is. The start is where the
        // page was shown, below the document's header.
        const scroller = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        const start = this.runtime.pagedAnchorScroll || 0;
        const end = scroller.scrollHeight - scroller.clientHeight;
        const step = scroller.clientHeight * 0.9;
        if (event.key === 'PageDown' && scroller.scrollTop < end - 1) {
          scroller.scrollTop = Math.min(end, scroller.scrollTop + step);
          return;
        }
        if (event.key === 'PageUp' && scroller.scrollTop > start + 1) {
          scroller.scrollTop = Math.max(start, scroller.scrollTop - step);
          return;
        }
        return this.commands.muzeDocumentsPage.call(this, null, direction);
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        return this.runtime.host.run(() =>
          this.actions.muzeDocumentsShow(
            event.key === 'Home' ? 1 : this.runtime.pdf.document.numPages
          )
        );
      }
    },
    muzeDocumentsNickname(value) {
      const name = String(value || '')
        .trim()
        .split(/\s+/)[0];
      return name && !/^(?:https?:|urn:)/i.test(name) ? name.slice(0, 40) : '';
    },
    muzeDocumentsAuthorLabel(author) {
      const nickname =
        this.runtime.authorLabels?.get(author.id) ||
        (author.label !== author.id
          ? this.actions.muzeDocumentsNickname(author.label)
          : '');
      if (nickname) {
        return nickname;
      }
      let hash = 2166136261;
      for (const character of author.id || 'unknown') {
        hash = Math.imul(hash ^ character.codePointAt(0), 16777619) >>> 0;
      }
      const symbols = [
        '🦊',
        '🦉',
        '🐬',
        '🦋',
        '🌿',
        '🌻',
        '🍀',
        '🌙',
        '⭐',
        '🐢',
        '🐙',
        '🦩',
        '🐼',
        '🐳',
        '🐝',
        '🪶'
      ];
      return (
        symbols[hash % symbols.length] + symbols[(hash >>> 8) % symbols.length]
      );
    },
    muzeDocumentsProfileNickname(subject) {
      for (const predicate of [
        'http://xmlns.com/foaf/0.1/nick',
        'http://xmlns.com/foaf/0.1/givenName',
        'http://xmlns.com/foaf/0.1/firstName',
        'http://www.w3.org/2006/vcard/ns#given-name',
        'https://schema.org/givenName',
        'http://schema.org/givenName'
      ]) {
        const value = this.api.many(this.api.valueAt(subject, predicate))[0];
        const nickname = this.actions.muzeDocumentsNickname(
          typeof value === 'string' || value instanceof String ? value : ''
        );
        if (nickname) {
          return nickname;
        }
      }
      return this.actions.muzeDocumentsNickname(
        this.api.readProfile(subject).name
      );
    },
    async muzeDocumentsResolveAuthors(notes) {
      this.runtime.authorLookups ||= new Set();
      this.runtime.authorLabels ||= new Map();
      this.runtime.authorQueue ||= [];
      for (const author of notes.flatMap((note) => note.authors)) {
        if (
          !/^https?:/.test(author.id) ||
          author.label !== author.id ||
          this.runtime.authorLookups.has(author.id)
        ) {
          continue;
        }
        this.runtime.authorLookups.add(author.id);
        this.runtime.authorQueue.push({
          id: author.id,
          owner: this.runtime.owner
        });
      }
      if (this.runtime.authorBusy) {
        return;
      }
      this.runtime.authorBusy = true;
      try {
        while (this.runtime.authorQueue.length) {
          const { id, owner } = this.runtime.authorQueue.shift();
          if (owner !== this.runtime.owner) {
            continue;
          }
          try {
            const store = this.actions.muzeDocumentsStore(
              'author:' + id,
              owner
            );
            const cached = await store.load();
            let subject;
            const currentSession = this.runtime.host.session;
            if (currentSession?.webId === id && currentSession.profile) {
              subject = currentSession.profile;
            }
            else if (cached) {
              subject = oldm
                .context({})
                .parse(cached, id, 'text/turtle')
                .get(id);
            }
            else {
              const session = this.runtime.host.session;
              const client =
                session?.client ||
                this.api.createSolidMetroClient(id, {
                  oidc: false,
                  oldm: false
                });
              const read = () =>
                this.api.loadDocument(client, id, { redirect: 'error' });
              const profile = session
                ? await session.perform(read)
                : await read();
              if (owner !== this.runtime.owner) {
                continue;
              }
              await store.save(profile.source);
              subject = profile.graph.get(id);
            }
            const nickname = this.actions.muzeDocumentsProfileNickname(subject);
            if (nickname && owner === this.runtime.owner) {
              this.runtime.authorLabels.set(id, nickname);
              for (const note of this.runtime.notes.state.data) {
                note.author = note.authors.length
                  ? note.authors
                      .map((author) =>
                        this.actions.muzeDocumentsAuthorLabel(author)
                      )
                      .join(', ')
                  : 'Unknown author';
              }
            }
          }
          catch {
            /* A cached/generated avatar remains usable without the profile. */
          }
        }
      }
      finally {
        this.runtime.authorBusy = false;
      }
    },
    muzeDocumentsEmptyBody(body) {
      if (
        body.fragment &&
        this.api.validateFragment(body.fragment).text.trim()
      ) {
        return false;
      }
      return !this.api.DOMPurify.sanitize(body.html, {
        ALLOWED_TAGS: [],
        ALLOWED_ATTR: []
      })
        .replace(/&(?:nbsp|#0*160|#x0*a0);/gi, ' ')
        .trim();
    },
    muzeDocumentsActivateNotes(keys) {
      this.runtime.activeNoteKeys = keys;
      for (const note of this.runtime.notes.state.data) {
        note.appearance = {
          ...note.appearance,
          'data-active': keys.includes(note.key) ? '' : null
        };
      }
      requestAnimationFrame(() => this.actions.muzeDocumentsRevealNotes());
    },
    muzeDocumentsRevealNotes() {
      const keys = this.runtime.activeNoteKeys || [];
      const panel = this.container.querySelector('.muze-documents-notes');
      if (!keys.length || !panel.checkVisibility()) {
        return;
      }
      // SimplyFlow batches bindings; measure the card after its key is rendered.
      const card = [
        ...panel.querySelectorAll('[data-note-key][data-active]')
      ].find((item) => keys.includes(item.dataset.noteKey));
      if (!card) {
        return;
      }
      // The panel's content scrolls below its fixed header.
      const scroller = panel.querySelector('.solid-side-content');
      const bounds = scroller.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      if (box.top < bounds.top) {
        scroller.scrollTop += box.top - bounds.top;
      }
      else if (box.bottom > bounds.bottom) {
        scroller.scrollTop += box.bottom - bounds.bottom;
      }
    },
    muzeDocumentsCardClick(event) {
      if (
        event.target.closest(
          'a, button, input, select, textarea, summary, [contenteditable]'
        )
      ) {
        return;
      }
      const card = event.target.closest('[data-note-key]');
      if (card) {
        return this.commands.muzeDocumentsGoNote.call(
          this,
          card,
          card.dataset.noteKey
        );
      }
    },
    muzeDocumentsHitNotes(event) {
      const targets =
        event.type === 'pointerleave'
          ? []
          : this.runtime.highlightTargets || [];
      const keys = targets
        .filter((entry) =>
          entry.ranges.some((range) =>
            [...range.getClientRects()].some(
              (rect) =>
                event.clientX >= rect.left &&
                event.clientX <= rect.right &&
                event.clientY >= rect.top &&
                event.clientY <= rect.bottom
            )
          )
        )
        .map((entry) => entry.key);
      const hit = keys.join('|');
      if (
        hit !== this.runtime.lastHitKeys ||
        (keys.length && event.type !== 'pointermove')
      ) {
        this.actions.muzeDocumentsActivateNotes(keys);
      }
      this.runtime.lastHitKeys = hit;
    },
    // Layers are coloured like collections: lines on a metro map, never in
    // the accent colour. A layer keeps the colour it was given on this
    // device. The values are solid-design's accent colours (accents.css).
    muzeDocumentsLayerColour(group) {
      const palette = {
        teal: '#00aba9',
        amber: '#f0a30a',
        magenta: '#d80073',
        emerald: '#008a00',
        orange: '#fa6800',
        violet: '#aa00ff',
        crimson: '#a20025',
        lime: '#a4c400',
        indigo: '#6a00ff',
        brown: '#825a2c',
        olive: '#6d8764'
      };
      if (!palette[group.colour]) {
        const used = new Set(
          [...this.runtime.groups.values()].map((entry) => entry.colour)
        );
        const names = Object.keys(palette);
        group.colour =
          names.find((name) => !used.has(name)) ||
          names[this.runtime.groups.size % names.length];
      }
      return { name: group.colour, value: palette[group.colour] };
    },
    // Below 40rem the side panels lie over the pages (solid-design's
    // container query on .solid-sides).
    muzeDocumentsNarrow() {
      const layout = this.container.querySelector('.muze-documents-layout');
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      // Before the reader shows, the window is the best measure.
      return (layout.clientWidth || innerWidth) <= 40 * rem;
    },
    async muzeDocumentsShowSide(name, open, { focus = true } = {}) {
      const isNotes = name === 'notes';
      const panelKey = isNotes
        ? 'muzeDocumentsNotesPanel'
        : 'muzeDocumentsContentsPanel';
      const toggleKey = isNotes
        ? 'muzeDocumentsNotesToggle'
        : 'muzeDocumentsContentsToggle';
      const narrow = this.actions.muzeDocumentsNarrow();
      if (open && narrow) {
        // One panel at a time over the pages.
        this.actions.muzeDocumentsShowSide(isNotes ? 'contents' : 'notes', false, {
          focus: false
        });
      }
      const panel = this.container.querySelector(
        isNotes ? '.muze-documents-notes' : '.muze-documents-contents'
      );
      const hadFocus = panel.contains(document.activeElement);
      this.data[panelKey] = { hidden: open ? null : '' };
      this.data[toggleKey] = { 'aria-expanded': String(open) };
      if (open && isNotes) {
        this.actions.muzeDocumentsActivateNotes(
          this.runtime.activeNoteKeys || []
        );
      }
      if (open && !isNotes && this.runtime.contentsTab === 'pages') {
        this.actions.muzeDocumentsThumbnailRows();
        requestAnimationFrame(() =>
          this.actions.muzeDocumentsRenderThumbnails()
        );
      }
      if (!open && !isNotes) {
        this.runtime.pdf?.retainThumbnails();
      }
      if (!focus) {
        return;
      }
      await this.binding.whenIdle();
      if (open && narrow) {
        // Over the pages, the panel takes focus.
        panel
          .querySelector(
            '.solid-side-content :is(a[href], button, input, select, textarea)'
          )
          ?.focus();
      }
      else if (!open && hadFocus) {
        this.container
          .querySelector(
            '.muze-documents-tools [aria-controls="' + panel.id + '"]'
          )
          ?.focus();
      }
    },
    muzeDocumentsShowContentsTab(tab) {
      this.runtime.contentsTab = tab;
      const panels = {
        outline: ['muzeDocumentsOutlinePanel', 'muzeDocumentsOutlineTab'],
        pages: ['muzeDocumentsThumbnailsPanel', 'muzeDocumentsThumbnailsTab'],
        bookmarks: ['muzeDocumentsBookmarksPanel', 'muzeDocumentsBookmarksTab']
      };
      for (const [name, [panel, header]] of Object.entries(panels)) {
        this.data[panel] = { hidden: name === tab ? null : '' };
        this.data[header] = { 'aria-pressed': String(name === tab) };
      }
      if (tab === 'pages') {
        this.actions.muzeDocumentsThumbnailRows();
        requestAnimationFrame(() =>
          this.actions.muzeDocumentsRenderThumbnails()
        );
      }
      else {
        this.runtime.pdf?.retainThumbnails();
      }
    },
    muzeDocumentsRememberDesktopPanes() {
      this.runtime.desktopPanes = {
        contents: this.data.muzeDocumentsContentsPanel.hidden === null,
        notes: this.data.muzeDocumentsNotesPanel.hidden === null
      };
    },
    muzeDocumentsRestoreDesktopPanes() {
      const saved = this.runtime.desktopPanes;
      if (!saved) {
        return;
      }
      this.actions.muzeDocumentsShowSide('contents', saved.contents, {
        focus: false
      });
      this.actions.muzeDocumentsShowSide('notes', saved.notes, {
        focus: false
      });
    },
    muzeDocumentsHideSidebars() {
      const panels = this.container.querySelectorAll(
        '.muze-documents-contents, .muze-documents-notes'
      );
      if ([...panels].some((panel) => panel.contains(document.activeElement))) {
        this.container.querySelector('.muze-documents-paper-scroll').focus();
      }
      this.actions.muzeDocumentsShowSide('contents', false, { focus: false });
      if (!this.runtime.editing) {
        this.actions.muzeDocumentsShowSide('notes', false, { focus: false });
      }
    },
    muzeDocumentsSideKeys(event) {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        !this.actions.muzeDocumentsNarrow() ||
        event.target.closest('dialog, [popover], [data-note-editor]')
      ) {
        return;
      }
      const panel = event.target.closest(
        '.muze-documents-contents, .muze-documents-notes'
      );
      if (panel) {
        event.preventDefault();
        this.actions.muzeDocumentsShowSide(
          panel.matches('.muze-documents-notes') ? 'notes' : 'contents',
          false
        );
      }
    },
    // A tap on the dimmed pages (the layout's ::before) closes the panel.
    muzeDocumentsSideDim(event) {
      if (
        event.target === event.currentTarget &&
        this.actions.muzeDocumentsNarrow()
      ) {
        this.actions.muzeDocumentsHideSidebars();
      }
    },
    // Native popover menus close themselves on outside clicks; a command in
    // a menu closes its menu and returns focus to the menu's button.
    muzeDocumentsCloseMenus(trigger = '') {
      for (const menu of this.container.querySelectorAll(
        '.solid-menu:popover-open'
      )) {
        menu.hidePopover();
      }
      if (trigger) {
        this.container.querySelector(trigger)?.focus();
      }
    },
    muzeDocumentsKeepSelection(event) {
      event.preventDefault();
    },
    muzeDocumentsShowSelectionBar(range) {
      const bar = this.container.querySelector('.muze-documents-selection-bar');
      if (!bar.matches(':popover-open')) {
        bar.showPopover();
      }
      this.data.muzeDocumentsSelectionBar = {
        style: this.actions.solidToolbarPlacement(
          bar,
          range.getBoundingClientRect()
        )
      };
    },
    muzeDocumentsHideSelectionBar() {
      const bar = this.container.querySelector('.muze-documents-selection-bar');
      if (bar?.matches(':popover-open')) {
        bar.hidePopover();
      }
    },

    muzeDocumentsThumbnailRows() {
      const count = this.runtime.pdf?.document.numPages || 0;
      // Pages with a match for find are marked at their edge.
      const hits = new Set(
        (this.runtime.findMatches || []).map((match) => match.page)
      );
      // Change existing rows in place, so drawn thumbnails stay.
      if (this.data.muzeDocumentsThumbnails.length === count && count) {
        for (const row of this.data.muzeDocumentsThumbnails) {
          row.attributes['aria-label'] =
            'Page ' + row.page + (hits.has(row.page) ? ', found' : '');
          row.attributes['aria-current'] =
            this.runtime.page === row.page ? 'true' : null;
          row.attributes['data-hit'] = hits.has(row.page) ? '' : null;
        }
        return;
      }
      this.data.muzeDocumentsThumbnails = Array.from(
        { length: count },
        (_, index) => ({
          page: index + 1,
          attributes: {
            'aria-label':
              'Page ' + (index + 1) + (hits.has(index + 1) ? ', found' : ''),
            'aria-current': this.runtime.page === index + 1 ? 'true' : null,
            'data-thumbnail-page': String(index + 1),
            'data-hit': hits.has(index + 1) ? '' : null
          }
        })
      );
    },
    // Draws the previews near the visible part of the pages panel. One
    // pass runs at a time; a request during a pass asks for one more pass,
    // and every caller waits until the passes are done.
    muzeDocumentsRenderThumbnails() {
      if (this.runtime.thumbnailRendering) {
        this.runtime.thumbnailAgain = true;
        return this.runtime.thumbnailRendering;
      }
      this.runtime.thumbnailRendering = (async () => {
        do {
          this.runtime.thumbnailAgain = false;
          await this.actions.muzeDocumentsDrawThumbnails();
        } while (this.runtime.thumbnailAgain);
      })().finally(() => {
        this.runtime.thumbnailRendering = null;
      });
      return this.runtime.thumbnailRendering;
    },
    async muzeDocumentsDrawThumbnails() {
      const pdf = this.runtime.pdf;
      if (
        !pdf ||
        this.data.muzeDocumentsThumbnailsPanel.hidden !== null ||
        this.data.muzeDocumentsContentsPanel.hidden !== null
      ) {
        return;
      }
      try {
        // Rows just set (a document that has loaded) are not in the panel
        // until SimplyFlow has rendered them.
        await this.binding.whenIdle();
        const panel = this.container.querySelector(
          '.muze-documents-contents-content'
        );
        const bounds = panel.getBoundingClientRect();
        const nearby = [
          ...panel.querySelectorAll('[data-thumbnail-page]')
        ].filter((button) => {
          const rect = button.getBoundingClientRect();
          return (
            rect.bottom > bounds.top - 180 && rect.top < bounds.bottom + 180
          );
        });
        pdf.retainThumbnails(
          new Set(nearby.map((button) => Number(button.dataset.thumbnailPage)))
        );
        // First give each preview box its page's shape (the design's card
        // ratio), so a landscape page gets a landscape box. Shapes change
        // the panel's layout, so draw only once they are all in place.
        let reshaped = false;
        for (const button of nearby) {
          const number = Number(button.dataset.thumbnailPage);
          await pdf.measure(number);
          const page = pdf.pageDimensions(number, this.runtime.rotation);
          const row = this.data.muzeDocumentsThumbnails[number - 1];
          const shape = '--solid-card-ratio: ' +
            (page.width / page.height).toFixed(4);
          if (row && row.attributes.style !== shape) {
            row.attributes.style = shape;
            reshaped = true;
          }
        }
        if (reshaped) {
          await this.binding.whenIdle();
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        for (const button of nearby) {
          if (
            pdf !== this.runtime.pdf ||
            this.data.muzeDocumentsThumbnailsPanel.hidden !== null ||
            this.data.muzeDocumentsContentsPanel.hidden !== null
          ) {
            break;
          }
          // The drawn page fills its box.
          const box = button.querySelector('.muze-documents-thumb');
          await pdf.thumbnail(
            button.querySelector('canvas'),
            Number(button.dataset.thumbnailPage),
            {
              width: box.clientWidth,
              height: box.clientHeight,
              rotation: this.runtime.rotation
            }
          );
        }
      }
      catch (error) {
        this.data.muzeDocumentsStatus = error.message;
      }
    },

    muzeDocumentsNoteSelection() {
      // Selected PDF text offers highlight and comment beside it.
      const selection = getSelection();
      const inPaper =
        selection?.rangeCount &&
        !selection.isCollapsed &&
        selection.anchorNode?.parentElement?.closest('.muze-documents-paper');
      if (inPaper && !this.runtime.preview && this.runtime.pdf?.selection()) {
        const range = selection.getRangeAt(0);
        const bounds = range.getBoundingClientRect();
        this.actions.muzeDocumentsHitNotes({
          clientX: bounds.left + 1,
          clientY: bounds.top + bounds.height / 2
        });
        this.actions.muzeDocumentsShowSelectionBar(range);
      }
      else if (
        !this.container
          .querySelector('.muze-documents-selection-bar')
          .contains(document.activeElement)
      ) {
        this.actions.muzeDocumentsHideSelectionBar();
      }
      const editor = this.runtime.noteEditor?.editor;
      if (!editor || !this.runtime.editing) {
        return;
      }
      const range = editor.getSelection();
      if (range) {
        this.runtime.noteRange = range;
      }
      const selected = this.runtime.noteRange;
      const rangeKey = selected ? selected.start + ':' + selected.end : '';
      const visible =
        selected?.end > selected?.start &&
        rangeKey !== this.runtime.noteDismissedRange;
      this.data.muzeDocumentsFormatting = {
        ...this.data.muzeDocumentsFormatting,
        hidden: visible ? null : ''
      };
      for (const [name, command] of [
        ['Bold', 'strong'],
        ['Italic', 'em']
      ]) {
        this.data['muzeDocuments' + name] = {
          'aria-pressed': String(
            Boolean(selected && editor.getCommandState(command, selected.start))
          )
        };
      }
      requestAnimationFrame(() => this.actions.muzeDocumentsNotePosition());
    },
    muzeDocumentsNotePosition() {
      if (
        !this.runtime.noteEditor ||
        !this.runtime.editing ||
        this.data.muzeDocumentsFormatting.hidden !== null
      ) {
        return;
      }
      const toolbar = this.container.querySelector('[data-note-formatting]');
      const editor = this.runtime.noteEditor.editor;
      const anchor = editor.getCaretClientRect(this.runtime.noteRange.start);
      if (!anchor) {
        return;
      }
      this.data.muzeDocumentsFormatting = {
        ...this.data.muzeDocumentsFormatting,
        style: this.actions.solidToolbarPlacement(toolbar, anchor)
      };
    },
    muzeDocumentsNoteGuard(event) {
      const editor = this.runtime.noteEditor?.editor;
      if (
        !editor ||
        !this.runtime.editing ||
        event.target.closest('[data-document-dialog="annotation-link"]')
      ) {
        return;
      }
      if (
        event.type === 'pointerdown' &&
        event.target.closest('[data-note-formatting] button')
      ) {
        event.preventDefault();
      }
      if (
        event.type === 'click' &&
        event.target.closest('[data-note-editor] a')
      ) {
        event.preventDefault();
      }
      if (
        event.type !== 'keydown' ||
        event.isComposing ||
        editor.isComposing()
      ) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) {
          this.commands.muzeDocumentsSaveNote.call(this);
        }
        return;
      }
      if (
        event.key === 'Escape' &&
        this.data.muzeDocumentsFormatting.hidden !== null &&
        event.target.closest('[data-note-composer]')
      ) {
        // Escape leaves the note, keeping unsaved words on this device.
        event.preventDefault();
        event.stopPropagation();
        this.commands.muzeDocumentsCloseNote.call(this);
      }
      else if (
        event.key === 'Escape' &&
        this.data.muzeDocumentsFormatting.hidden === null
      ) {
        event.preventDefault();
        event.stopPropagation();
        const range = this.runtime.noteRange;
        this.runtime.noteDismissedRange = range.start + ':' + range.end;
        this.data.muzeDocumentsFormatting = { hidden: '' };
        editor.focus(range.start, range.end);
      }
      else if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k' &&
        event.target.closest('[data-note-editor]')
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.actions.muzeDocumentsNoteSelection();
        this.commands.muzeDocumentsLink.call(this);
      }
    },
    async muzeDocumentsSaveGroup(group, folder = '') {
      if (!group) {
        throw new Error('documents: Select an annotation group first.');
      }
      if (this.runtime.saving) {
        throw new Error('documents: Wait for the current group save.');
      }
      const session = this.runtime.host.requireSession();
      this.runtime.saving = true;
      try {
        if (folder) {
          await this.api.createGroupDestination(session, group, folder);
        }
        await this.actions.muzeDocumentsPersist(group);
        await this.api.saveGroup(session, group);
        await this.actions.muzeDocumentsPersist(group);
        if (group === this.runtime.group) {
          this.data.muzeDocumentsGroupStatus =
            'Group saved to ' + group.remote.url;
        }
      }
      finally {
        this.runtime.saving = false;
      }
    },
    async muzeDocumentsInitialize() {
      const host = this.runtime.host;
      this.runtime.generation = 0;
      this.eventBindings.start();
      host.capabilityBroker = new this.api.WorkspaceBroker({
        resolveProvider: (capability) =>
          capability === editCapability
            ? host.preferences.noteBodyProvider?.url || location.href
            : undefined
      });
      const list = simply.model({
        data: [],
        options: {
          document: '',
          visible: [],
          hidden: [],
          scope: 'all',
          search: ''
        }
      });
      list.addEffect(simply.model.sort({ sortBy: 'page', direction: 'asc' }));
      list.addEffect(function (input) {
        return simply.effect(() =>
          input.current.filter(
            (note) =>
              note.document === this.state.options.document &&
              !this.state.options.hidden.includes(note.groupId) &&
              (this.state.options.scope === 'all' ||
                this.state.options.visible.includes(note.key)) &&
              (!this.state.options.search ||
                [note.searchText, note.author, note.groupName]
                  .join(' ')
                  .toLowerCase()
                  .includes(this.state.options.search))
          )
        );
      });
      this.runtime.notes = list;
      const groups = simply.model({ data: [], options: { document: '' } });
      groups.addEffect(function (input) {
        return simply.effect(() =>
          input.current.filter(
            (group) => group.document === this.state.options.document
          )
        );
      });
      this.runtime.groupList = groups;
      this.runtime.panelToggleEffect = simply.effect(() => {
        this.data.muzeDocumentsNotesToggle = {
          'aria-expanded': String(
            this.data.muzeDocumentsNotesPanel.hidden === null
          )
        };
      });
      this.runtime.notesEffect = simply.effect(() => {
        this.data.muzeDocumentsNotes = list.view.current;
        this.data.muzeDocumentsNotesEmpty = list.view.current.length
          ? ''
          : list.state.options.search
            ? 'No notes match this search.'
            : list.state.options.scope === 'all'
              ? 'No notes on this document yet. Select text to highlight ' +
                'or comment on it, or use note on this page under more.'
              : 'No notes on the pages in view.';
        this.actions.muzeDocumentsResolveAuthors(list.view.current);
      });
      let width = 0;
      this.runtime.resizeObserver = new ResizeObserver(([entry]) => {
        const nextWidth = Math.round(entry.contentRect.width);
        if (nextWidth > 0 && nextWidth !== width) {
          width = nextWidth;
          const narrow = this.actions.muzeDocumentsNarrow();
          if (narrow && !this.runtime.narrowReader) {
            this.actions.muzeDocumentsRememberDesktopPanes();
            this.actions.muzeDocumentsHideSidebars();
          }
          else if (!narrow && this.runtime.narrowReader) {
            this.actions.muzeDocumentsRestoreDesktopPanes();
          }
          this.runtime.narrowReader = narrow;
          // The pages follow the room, as the window or a side panel
          // changes it, and keep the reading position. (One or two at a
          // time follow it through muzeDocumentsResizePaged.)
          const room = this.container.querySelector(
            '.muze-documents-paper-scroll'
          ).clientWidth;
          const needsResize =
            this.runtime.readingMode === 'continuous' &&
            room !== this.runtime.layoutRoom;
          if (needsResize && this.runtime.readerReady) {
            const position = this.actions.muzeDocumentsCapturePosition();
            host.run(() =>
              this.actions.muzeDocumentsShow(
                position?.page || this.runtime.page,
                position?.fraction || 0
              )
            );
          }
        }
      });
      // The pages' room changes with the window and as side panels open.
      this.runtime.resizeObserver.observe(
        this.container.querySelector('.muze-documents-paper-frame')
      );
      // A scroll bar that appears once the pages are in takes room from
      // them without changing the frame's size, so a page fitted before
      // would run under the scroll bar. Fit the pages again when they lose
      // room. Only shrinking counts: narrower pages could otherwise lose the
      // scroll bar again and switch back and forth.
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      this.runtime.scrollRoomObserver = new ResizeObserver(() =>
        this.actions.muzeDocumentsCheckRoom()
      );
      this.runtime.scrollRoomObserver.observe(scroller);
      host.manage({
        capabilities: [
          viewCapability,
          editCapability,
          'https://vocab.muze.nl/capabilities/view-pdf'
        ],
        canClose: async () => {
          try {
            await this.actions.muzeDocumentsFlushReader();
            await this.runtime.pending;
          }
          catch {
            return { allowed: false };
          }
          return {
            allowed:
              !this.runtime.editing &&
              !this.runtime.saving &&
              !this.runtime.persistFailed
          };
        },
        onRequest: (request) => this.actions.muzeDocumentsRequest(request),
        onView: async (input) => {
          if (input.generation !== this.runtime.viewGeneration) {
            throw new Error('documents: Retired view generation.');
          }
          if (input.operation === 'prepare') {
            await this.actions.muzeDocumentsFlushReader();
            await this.runtime.pending;
            if (
              this.runtime.editing ||
              this.runtime.saving ||
              this.runtime.persistFailed
            ) {
              return { allowed: false };
            }
            this.runtime.frozen = true;
            this.runtime.generation += 1;
            this.runtime.loading?.abort();
            this.data.muzeDocumentsReader = { hidden: null, inert: '' };
            return { allowed: true, frozen: true };
          }
          if (this.runtime.frozen) {
            throw new Error('documents: This view is prepared for removal.');
          }
          if (input.operation === 'refresh') {
            await this.actions.muzeDocumentsLoad(this.runtime.document);
            return { ready: true };
          }
          if (input.operation === 'update') {
            return { revision: input.revision };
          }
          throw new Error('documents: Unsupported view operation.');
        },
        onCancel: () => this.runtime.loading?.abort()
      });
      host.beforeAccountLeave = async () => {
        await this.actions.muzeDocumentsFlushReader();
        await this.runtime.pending;
        if (
          this.runtime.editing ||
          this.runtime.saving ||
          this.runtime.persistFailed
        ) {
          throw new Error(
            'documents: Finish or preserve the annotation edit first.'
          );
        }
      };
      host.onConnect = () => this.actions.muzeDocumentsAccount();
      await host.ready;
      await this.actions.muzeDocumentsAccount();
      if (!host.task && host.launch?.resource) {
        await host.run(() =>
          this.actions.muzeDocumentsLoad(host.launch.resource)
        );
      }
      else if (!host.task) {
        this.data.muzeDocumentsEmpty = { hidden: null };
        this.data.muzeDocumentsReader = { hidden: '', inert: '' };
      }
    },
    async muzeDocumentsAccount() {
      this.runtime.loading?.abort();
      this.runtime.generation += 1;
      if (
        this.runtime.owner !== undefined &&
        this.runtime.owner !== (this.runtime.host.selectedWebId || '')
      ) {
        await this.runtime.pdf?.dispose();
        this.runtime.pdf = null;
        this.runtime.bytes = null;
        this.runtime.document = '';
        this.runtime.digest = '';
        this.runtime.readerReady = false;
        this.runtime.positioning = false;
        this.runtime.viewportToken = (this.runtime.viewportToken || 0) + 1;
        this.data.muzeDocumentsPreviousTurn.hidden = '';
        this.data.muzeDocumentsNextTurn.hidden = '';
        this.data.muzeDocumentsPages = [];
        this.data.muzeDocumentsOutline = [];
        this.data.muzeDocumentsOutlineEmpty = { hidden: null };
        this.data.muzeDocumentsLocation = '';
        this.data.muzeDocumentsLocationShort = '';
        this.actions.muzeDocumentsSetTitle('');
        CSS.highlights?.delete('muze-document-notes');
      }
      const owner = this.runtime.host.selectedWebId || '';
      if (!this.runtime.readerState || owner !== this.runtime.owner) {
        if (this.runtime.bookmarks) {
          this.runtime.bookmarks.state.data = [];
        }
        this.actions.muzeDocumentsClearFind();
        this.runtime.readerState = new this.api.ReaderState(
          this.api.local.indexedDB('solid-document-reader', {
            key: owner + '\nreader'
          }),
          owner
        );
        this.runtime.readerPosition = null;
        this.actions.muzeDocumentsApplySettings(
          await this.runtime.readerState.read()
        );
      }
      if (this.runtime.owner !== owner) {
        this.runtime.authorLabels = new Map();
        this.runtime.authorLookups = new Set();
        this.runtime.authorQueue = [];
      }
      await this.actions.muzeDocumentsBookmarks();
      this.runtime.owner = owner;
      this.runtime.notes.state.data = [];
      this.runtime.notes.state.options.visible = [];
      this.runtime.groups.clear();
      this.runtime.group = null;
      const source = this.api.local.indexedDB('solid-document-annotations', {
        key: this.runtime.owner + '\nindex'
      });
      this.runtime.indexSource = source;
      this.runtime.index = new this.api.StateGraph((await source.load()) || '');
      const root = this.api.named('urn:muze:documents:index');
      // Each layer loads on its own: one that cannot be read is listed with
      // its problem, and the others stay usable.
      this.runtime.layerProblems = [];
      this.data.muzeDocumentsNotesLoading = { hidden: null };
      try {
        for (const entry of this.runtime.index.values(
          root,
          this.api.doc + 'group'
        )) {
          try {
            const group = await this.actions.muzeDocumentsReadGroup(entry);
            if (group) {
              this.runtime.groups.set(group.cacheId, group);
            }
          }
          catch (error) {
            this.runtime.layerProblems.push({
              id: entry.id,
              document: this.runtime.index.one(
                entry,
                this.api.doc + 'document',
                'iri'
              )?.id,
              title: "A layer didn't load",
              text:
                error.message.replace(/^documents[^:]*: /, '') +
                ' Its notes are kept on this device as they were.'
            });
          }
        }
      }
      finally {
        this.data.muzeDocumentsNotesLoading = { hidden: '' };
      }
      this.actions.muzeDocumentsRefresh();
    },
    async muzeDocumentsReadGroup(entry) {
      const index = this.runtime.index;
      const doc = this.api.doc;
      const saved = await this.actions.muzeDocumentsStore(entry.id).load();
      if (!saved) {
        return null;
      }
      const group = new this.api.AnnotationGroup(saved);
      const flag = (name) =>
        index.one(entry, doc + name, 'boolean')?.value === 'true';
      group.external = flag('external');
      group.allowWriting = flag('allowWriting');
      group.hidden = flag('hidden');
      group.colour = index.one(entry, doc + 'colour', 'string')?.value;
      group.cacheId = entry.id;
      group.localBase = saved;
      group.localConflict = flag('conflictDraft');
      const remote = index.one(entry, doc + 'resource', 'iri');
      if (remote) {
        group.owner = this.runtime.owner;
        group.remote = {
          url: remote.id,
          missing: flag('pendingCreation'),
          etag: index.one(entry, doc + 'etag', 'string')?.value,
          source:
            (await this.actions
              .muzeDocumentsStore('baseline:' + entry.id)
              .load()) || undefined
        };
      }
      return group;
    },
    muzeDocumentsStore(id, owner = this.runtime.owner) {
      return this.api.local.indexedDB('solid-document-annotations', {
        key: owner + '\n' + id
      });
    },
    async muzeDocumentsPersist(group = this.runtime.group) {
      if (!group) {
        return;
      }
      const turtle = group.write();
      let cacheId = group.cacheId || group.root.id;
      let store = this.actions.muzeDocumentsStore(cacheId);
      const owner = this.runtime.owner;
      const indexSource = this.runtime.indexSource;
      const write = async () => {
        const current = await store.load();
        if (owner !== this.runtime.owner) {
          throw new Error('documents: Account changed before preservation.');
        }
        if (current && current !== group.localBase && current !== turtle) {
          // Preserve both versions durably; a recovery copy is not permission
          // to overwrite the other tab's version or publish a resolved merge.
          const otherVersion = new this.api.AnnotationGroup(current);
          otherVersion.cacheId = cacheId;
          otherVersion.localBase = current;
          this.runtime.groups.set(cacheId, otherVersion);
          cacheId = 'urn:uuid:' + crypto.randomUUID();
          store = this.actions.muzeDocumentsStore(cacheId, owner);
          group.cacheId = cacheId;
          group.localConflict = true;
          this.runtime.groups.set(cacheId, group);
        }
        await store.save(turtle);
        group.localBase = turtle;
        const root = this.api.named('urn:muze:documents:index');
        const entry = this.api.named(cacheId);
        const index = new this.api.StateGraph((await indexSource.load()) || '');
        index.add(root, this.api.doc + 'group', entry);
        index.set(
          entry,
          this.api.doc + 'colour',
          this.api.literal(this.actions.muzeDocumentsLayerColour(group).name)
        );
        index.set(
          entry,
          this.api.doc + 'hidden',
          this.api.literal(Boolean(group.hidden), this.api.xsd + 'boolean')
        );
        index.set(
          entry,
          this.api.doc + 'external',
          this.api.literal(Boolean(group.external), this.api.xsd + 'boolean')
        );
        index.set(
          entry,
          this.api.doc + 'allowWriting',
          this.api.literal(
            Boolean(group.allowWriting),
            this.api.xsd + 'boolean'
          )
        );
        index.set(
          entry,
          this.api.doc + 'conflictDraft',
          this.api.literal(
            Boolean(group.localConflict),
            this.api.xsd + 'boolean'
          )
        );
        index.set(
          entry,
          this.api.doc + 'document',
          group.graph.one(group.root, this.api.doc + 'document', 'iri', true)
        );
        if (group.remote) {
          index.set(
            entry,
            this.api.doc + 'resource',
            this.api.named(group.remote.url)
          );
          index.set(
            entry,
            this.api.doc + 'pendingCreation',
            this.api.literal(
              Boolean(group.remote.missing),
              this.api.xsd + 'boolean'
            )
          );
          index.set(
            entry,
            this.api.doc + 'etag',
            this.api.literal(group.remote.etag || '')
          );
          if (group.remote.source !== undefined) {
            await this.actions
              .muzeDocumentsStore('baseline:' + cacheId, owner)
              .save(group.remote.source);
          }
        }
        await indexSource.save(index.write());
      };
      this.runtime.pending = (this.runtime.pending || Promise.resolve())
        .catch(() => {})
        .then(async () => {
          if (owner !== this.runtime.owner) {
            throw new Error('documents: Account changed before preservation.');
          }
          if (!navigator.locks) {
            throw new Error(
              'documents: This browser cannot safely coordinate local edits. Export your group.'
            );
          }
          await navigator.locks.request('muze-documents:' + owner, write);
        });
      try {
        await this.runtime.pending;
        group.persistFailed = false;
        this.runtime.persistFailed = [...this.runtime.groups.values()].some(
          (entry) => entry.persistFailed
        );
        this.data.muzeDocumentsGroupStatus =
          'Saved on this device. Pod publication is separate.';
        if (group.localConflict) {
          this.data.muzeDocumentsGroupStatus =
            'Another tab changed this group. Your draft is saved separately on this device; export it to resolve later.';
        }
      }
      catch (error) {
        group.persistFailed = true;
        this.runtime.persistFailed = true;
        this.data.muzeDocumentsGroupStatus = error.message;
        throw error;
      }
    },
    async muzeDocumentsChange(event) {
      try {
        if (event.target.matches('[data-document-file]')) {
          const file = event.target.files[0];
          if (file) {
            if (file.size > 32 * 1024 * 1024) {
              throw new Error('documents: The PDF exceeds the 32 MiB limit.');
            }
            await this.actions.muzeDocumentsLoad(
              '',
              new Uint8Array(await file.arrayBuffer()),
              file.name
            );
          }
        }
        if (event.target.matches('[data-note-destination]')) {
          this.actions.muzeDocumentsComposerHint(
            this.runtime.groups.get(event.target.value)
          );
        }
        if (event.target.matches('[data-document-group]')) {
          this.runtime.group = this.runtime.groups.get(event.target.value);
          this.actions.muzeDocumentsRefresh();
        }
        if (event.target.matches('[data-group-file]')) {
          const file = event.target.files[0];
          if (file) {
            const group = new this.api.AnnotationGroup(await file.text());
            const source = group.graph.one(
              group.root,
              this.api.doc + 'document',
              'iri',
              true
            );
            if (source.id !== this.runtime.document) {
              throw new Error(
                'documents: This file belongs to a different PDF.'
              );
            }
            if (this.runtime.groups.has(group.root.id)) {
              throw new Error(
                'documents: This group is already present. Import will not overwrite it.'
              );
            }
            await this.actions.muzeDocumentsAttachGroup(group);
          }
        }
      }
      catch (error) {
        this.data.muzeDocumentsStatus = error.message;
      }
    },
    async muzeDocumentsAttachGroup(group) {
      if (
        [...this.runtime.groups.values()].some(
          (loaded) => loaded.root.id === group.root.id
        )
      ) {
        throw new Error(
          'documents: This group is already loaded; existing edits are retained.'
        );
      }
      group.external = true;
      group.allowWriting = false;
      this.runtime.groups.set(group.root.id, group);
      await this.actions.muzeDocumentsPersist(group);
      this.actions.muzeDocumentsRefresh();
    },
    // The header says where the document is and its name, as Viewer does;
    // "show in files" leads to it. Inside Files the host shows both.
    muzeDocumentsSetTitle(url, fallbackName = '') {
      const remote = /^https?:/.test(url || '');
      const folder = remote ? this.api.parentContainer(url) : '';
      this.data.muzeDocumentsShowInFiles = { hidden: remote ? null : '' };
      this.data.muzeDocumentsFilesLink = {
        href: remote
          ? this.api.writeFragmentRoute(
              new URL('../files/', location.href).href,
              { folder, file: url }
            )
          : null
      };
      if (this.runtime.host.task) {
        return;
      }
      const decode = (value) => {
        try {
          return decodeURIComponent(value);
        }
        catch {
          return value;
        }
      };
      let name = fallbackName;
      if (!name && url) {
        try {
          const segment = new URL(url, location.href).pathname
            .split('/')
            .filter(Boolean)
            .pop();
          name = segment ? decode(segment) : '';
        }
        catch {
          name = '';
        }
      }
      const place = remote
        ? [
            new URL(folder).host,
            ...new URL(folder).pathname.split('/').filter(Boolean).map(decode)
          ].join(' / ')
        : url || fallbackName
          ? 'on this device'
          : '';
      const title = name || 'Documents';
      document.title = name ? name + ' · Documents' : 'Documents';
      // The reader shows them above the pages; the suite header shows them
      // when there are no pages, such as for a file Documents cannot show.
      this.data.muzeDocumentsTitle = name;
      this.data.muzeDocumentsContext = place ? 'Documents · ' + place : '';
      if (this.runtime.host.view?.data) {
        this.runtime.host.view.data.muzeSolidUiTitle = title;
        this.runtime.host.view.data.muzeSolidUiContext = place
          ? 'Documents · ' + place
          : '';
      }
    },
    // opened: called once the PDF is open and its pages are known, before
    // they are laid out and drawn (see muzeDocumentsRequest).
    async muzeDocumentsLoad(url, localBytes, localName = '', { opened } = {}) {
      if (this.runtime.frozen) {
        throw new Error('documents: This view is prepared for removal.');
      }
      if (this.runtime.editing) {
        throw new Error('documents: Finish the annotation edit first.');
      }
      await this.actions.muzeDocumentsFlushReader();
      await this.runtime.pending;
      this.runtime.loading?.abort();
      const controller = new AbortController();
      this.runtime.loading = controller;
      const generation = ++this.runtime.generation;
      this.data.muzeDocumentsLoading = { hidden: null };
      this.data.muzeDocumentsEmpty = { hidden: '' };
      this.data.muzeDocumentsStatus = 'Loading PDF…';
      try {
        const engine = await import('./pdf.mjs');
        const host = this.runtime.host;
        const client =
          host.session?.client ||
          this.api.createSolidMetroClient(url || location.href, {
            oidc: false,
            oldm: false
          });
        const read = () =>
          engine.readPdfBytes(client, url, {
            signal: controller.signal,
            progress: (size) => {
              this.data.muzeDocumentsStatus =
                'Loaded ' + Math.round(size / 1024) + ' KiB…';
            }
          });
        const bytes =
          localBytes ||
          (host.session ? await host.session.perform(read) : await read());
        const digest = [
          ...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
        ]
          .map((value) => value.toString(16).padStart(2, '0'))
          .join('');
        let pdf;
        try {
          pdf = await engine.openPdf(bytes, { signal: controller.signal });
        }
        catch (error) {
          if (controller.signal.aborted || error.name === 'AbortError') {
            throw error;
          }
          // Inside Files, Files says it cannot preview the file; its own
          // pane already offers the other ways to open it.
          if (this.runtime.preview) {
            throw new Error('documents: This file is not a readable PDF.');
          }
          // The bytes arrived but are not a PDF this reader can show.
          this.actions.muzeDocumentsShowUnsupported(url, localName);
          return;
        }
        if (
          generation !== this.runtime.generation ||
          controller.signal.aborted
        ) {
          await pdf.dispose();
          return;
        }
        this.actions.muzeDocumentsClearFind();
        this.runtime.readerReady = false;
        this.runtime.viewportToken = (this.runtime.viewportToken || 0) + 1;
        await this.runtime.pdf?.dispose();
        this.runtime.pdf = pdf;
        this.runtime.layoutKey = '';
        this.data.muzeDocumentsPages = Array.from(
          { length: pdf.document.numPages },
          (_unused, index) => ({
            id: index + 1,
            attributes: {
              'data-pdf-page': String(index + 1),
              'aria-label': 'Page ' + (index + 1),
              style: ''
            },
            markers: []
          })
        );
        this.runtime.bytes = bytes;
        this.runtime.fileName = localName || '';
        this.data.muzeDocumentsUnsupported = { hidden: '' };
        this.data.muzeDocumentsReader = { hidden: null, inert: null };
        this.runtime.document = url || 'urn:sha256:' + digest;
        this.runtime.digest = digest;
        this.actions.muzeDocumentsSetTitle(url, localName);
        if (this.runtime.bookmarks?.state.options.document) {
          this.runtime.bookmarks.state.options.document = this.runtime.document;
        }
        this.runtime.group = null;
        const savedReader = await this.runtime.readerState.read(
          this.runtime.document,
          digest
        );
        this.actions.muzeDocumentsApplySettings(savedReader);
        this.runtime.readerPosition = null;
        this.runtime.rotation = 0;
        await this.actions.solidCloseDialog(
          this.container.querySelector('[data-document-dialog="open"]')
        );
        this.data.muzeDocumentsOutline = await pdf.outline();
        this.actions.muzeDocumentsThumbnailRows();
        if (
          this.data.muzeDocumentsContentsPanel.hidden === null &&
          this.runtime.contentsTab === 'pages'
        ) {
          requestAnimationFrame(() =>
            this.actions.muzeDocumentsRenderThumbnails()
          );
        }
        this.data.muzeDocumentsOutlineEmpty = {
          hidden: this.data.muzeDocumentsOutline.length ? '' : null
        };
        this.data.muzeDocumentsLoading = { hidden: '' };
        this.data.muzeDocumentsStatus = '';
        await opened?.();
        await this.binding.whenIdle();
        await this.actions.muzeDocumentsShow(
          savedReader.position?.page || 1,
          savedReader.position?.fraction || 0
        );
        this.actions.muzeDocumentsRefresh();
      }
      finally {
        if (generation === this.runtime.generation) {
          this.data.muzeDocumentsLoading = { hidden: '' };
          // A failed first load leaves the way to open another.
          if (
            !this.runtime.pdf &&
            !this.runtime.host.task &&
            this.data.muzeDocumentsUnsupported.hidden !== null
          ) {
            this.data.muzeDocumentsEmpty = { hidden: null };
          }
        }
      }
    },
    muzeDocumentsShowUnsupported(url, localName) {
      const name =
        localName ||
        decodeURIComponent(
          new URL(url || location.href).pathname.split('/').pop() || ''
        ) ||
        'This file';
      this.actions.muzeDocumentsSetTitle(url, localName);
      this.data.muzeDocumentsStatus = '';
      this.data.muzeDocumentsReader = { hidden: '', inert: '' };
      this.data.muzeDocumentsUnsupported = { hidden: null };
      this.data.muzeDocumentsUnsupportedText =
        name +
        ' is not a PDF that Documents can read. Another app may show it.';
      this.data.muzeDocumentsUnsupportedFiles = {
        href: this.data.muzeDocumentsFilesLink.href,
        hidden: this.data.muzeDocumentsFilesLink.href ? null : ''
      };
    },
    muzeDocumentsApplySettings(settings) {
      // Inside Files, Documents is a light viewer: pages one below the
      // other at the pane's width, without panels. Its settings stay as the
      // reader left them.
      const preview = this.runtime.preview;
      this.runtime.readingMode = preview
        ? 'continuous'
        : settings.mode || 'continuous';
      this.runtime.size = preview ? 'width' : settings.size || 'width';
      this.runtime.zoom = preview ? 1 : settings.zoom;
      this.data.muzeDocumentsReadingMode = this.runtime.readingMode;
      this.actions.muzeDocumentsReadingChoices();
      this.actions.muzeDocumentsShowContentsTab(settings.contentsTab || 'outline');
      const narrow = this.actions.muzeDocumentsNarrow();
      const contents = !preview && settings.contentsOpen;
      const notes = !preview && settings.annotationsOpen;
      this.runtime.desktopPanes = { contents, notes };
      this.actions.muzeDocumentsShowSide('contents', contents && !narrow, {
        focus: false
      });
      this.actions.muzeDocumentsShowSide('notes', notes && !narrow, {
        focus: false
      });
    },
    // The document's header sits above the pages inside the reader, so
    // the pages start this far down the scrolling area.
    muzeDocumentsHeadRoom() {
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const pages = scroller.querySelector('.muze-documents-pages');
      return (
        pages.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        parseFloat(getComputedStyle(scroller).paddingBlockStart)
      );
    },
    // The title stays stuck at the top while the pages scroll under it, so
    // a page brought to the top starts just below it.
    muzeDocumentsStuckTitle() {
      const head = this.container.querySelector('.muze-documents-head');
      if (!head.offsetHeight) {
        return 0;
      }
      // The negative sticky top is the part that scrolls away.
      return head.offsetHeight + parseFloat(getComputedStyle(head).top);
    },
    muzeDocumentsCapturePosition() {
      if (!this.runtime.readerReady || !this.runtime.pdf) {
        return null;
      }
      const page = this.runtime.page;
      const slot = this.container.querySelector(
        '[data-pdf-page="' + page + '"]'
      );
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      if (!slot?.offsetHeight) {
        return null;
      }
      // Removing the loading status can make the paper viewport taller after
      // restoration. The browser then clamps scrollTop to its new maximum.
      const anchor = Math.min(
        this.runtime.pagedAnchorScroll || 0,
        scroller.scrollHeight - scroller.clientHeight
      );
      return {
        document: this.runtime.document,
        digest: this.runtime.digest,
        page,
        fraction:
          this.runtime.effectiveReadingMode !== 'continuous' &&
          Math.abs(scroller.scrollTop - anchor) <= 1
            ? this.runtime.pagedFraction || 0
            : Math.max(
                0,
                Math.min(
                  0.999,
                  (scroller.scrollTop -
                    this.actions.muzeDocumentsHeadRoom() +
                    this.actions.muzeDocumentsStuckTitle() -
                    slot.offsetTop) /
                    slot.offsetHeight
                )
              ),
        readAt: Date.now()
      };
    },
    muzeDocumentsRememberPosition() {
      const position = this.actions.muzeDocumentsCapturePosition();
      if (!position) {
        return;
      }
      this.runtime.readerPosition = position;
      clearTimeout(this.runtime.readerTimer);
      const reader = this.runtime.readerState;
      this.runtime.readerTimer = setTimeout(() => {
        reader.save({ position }).catch((error) => {
          this.data.muzeDocumentsStatus = error.message;
        });
      }, 100);
    },
    async muzeDocumentsFlushReader() {
      clearTimeout(this.runtime.readerTimer);
      const reader = this.runtime.readerState;
      if (reader) {
        if (this.runtime.readerPosition) {
          await reader.save({ position: this.runtime.readerPosition });
        }
        await reader.pending;
      }
    },
    muzeDocumentsScroll() {
      if (
        this.runtime.scrollFrame ||
        !this.runtime.readerReady ||
        this.runtime.positioning
      ) {
        return;
      }
      this.runtime.scrollFrame = requestAnimationFrame(() => {
        this.runtime.scrollFrame = null;
        this.runtime.host.run(() => this.actions.muzeDocumentsRenderViewport());
      });
    },
    muzeDocumentsPageSize(number) {
      const row = this.data.muzeDocumentsPages[number - 1];
      const size = this.runtime.pdf.size(
        number,
        this.runtime.readerWidth,
        this.runtime.zoom,
        this.runtime.rotation
      );
      const style = 'width:' + size.width + 'px;height:' + size.height + 'px';
      const changed = row.attributes.style !== style;
      if (changed) {
        row.attributes.style = style;
      }
      return changed;
    },
    muzeDocumentsActivate(number) {
      const pdf = this.runtime.pdf;
      this.runtime.page = number;
      pdf.page = number;
      for (const row of this.data.muzeDocumentsThumbnails) {
        row.attributes['aria-current'] = row.page === number ? 'true' : null;
      }
      for (const entry of this.data.muzeDocumentsOutline) {
        entry.current = {
          'aria-current': entry.page === number ? 'page' : null
        };
      }
      const total = pdf.document.numPages;
      const spreadEnd =
        this.runtime.effectiveReadingMode === 'spread'
          ? Math.min(number - ((number - 1) % 2) + 1, total)
          : number;
      const first =
        this.runtime.effectiveReadingMode === 'spread'
          ? number - ((number - 1) % 2)
          : number;
      const numbers =
        (spreadEnd > first ? first + '–' + spreadEnd : number) + ' of ' + total;
      this.data.muzeDocumentsLocation =
        (spreadEnd > first ? 'pages ' : 'page ') + numbers;
      this.data.muzeDocumentsLocationShort = numbers;
      this.data.muzeDocumentsPreviousPage = { disabled: first > 1 ? null : '' };
      this.data.muzeDocumentsNextPage = {
        disabled: spreadEnd < total ? null : ''
      };
      this.actions.muzeDocumentsHighlights();
    },
    async muzeDocumentsRenderViewport() {
      const pdf = this.runtime.pdf;
      if (!pdf || !this.runtime.readerReady || this.runtime.positioning) {
        return;
      }
      const token = (this.runtime.viewportToken =
        (this.runtime.viewportToken || 0) + 1);
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const viewport = scroller.getBoundingClientRect();
      const nearby = [];
      let current = this.runtime.page;
      let largestVisiblePart = 0;
      let currentVisiblePart = 0;
      let currentHeight = 0;
      for (const slot of this.container.querySelectorAll('[data-pdf-page]')) {
        if (slot.hidden) {
          continue;
        }
        const bounds = slot.getBoundingClientRect();
        const visiblePart = Math.max(
          0,
          Math.min(bounds.bottom, viewport.bottom) -
            Math.max(bounds.top, viewport.top)
        );
        const number = Number(slot.dataset.pdfPage);
        if (number === this.runtime.page) {
          currentVisiblePart = visiblePart;
          currentHeight = bounds.height;
        }
        if (visiblePart > largestVisiblePart) {
          largestVisiblePart = visiblePart;
          current = number;
        }
        if (
          bounds.bottom >= viewport.top - viewport.height &&
          bounds.top <= viewport.bottom + viewport.height
        ) {
          nearby.push({ number, slot });
        }
      }
      // Keep a deliberately selected short page current while it remains
      // substantially visible alongside a neighbour.
      if (
        currentHeight > 0 &&
        currentVisiblePart >= Math.min(viewport.height, currentHeight) / 2
      ) {
        current = this.runtime.page;
      }
      if (
        this.runtime.effectiveReadingMode === 'continuous' &&
        scroller.scrollHeight > scroller.clientHeight + 1
      ) {
        if (scroller.scrollTop <= 1) {
          current = 1;
        }
        else if (
          scroller.scrollTop + scroller.clientHeight >=
          scroller.scrollHeight - 1
        ) {
          current = pdf.document.numPages;
        }
      }
      if (this.runtime.effectiveReadingMode !== 'continuous') {
        current = this.runtime.page;
      }
      this.actions.muzeDocumentsActivate(current);
      pdf.retain(new Set(nearby.map((entry) => entry.number)));
      // Render the page being read before its surrounding prefetch buffer.
      nearby.sort(
        (left, right) =>
          Math.abs(left.number - current) - Math.abs(right.number - current)
      );
      let resized = false;
      for (const { number, slot } of nearby) {
        await pdf.render(
          slot.querySelector('[data-pdf-surface]'),
          number,
          this.runtime.readerWidth,
          this.runtime.zoom,
          this.runtime.rotation
        );
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        resized = this.actions.muzeDocumentsPageSize(number) || resized;
      }
      this.actions.muzeDocumentsActivate(current);
      this.actions.muzeDocumentsRememberPosition();
      if (resized) {
        this.actions.muzeDocumentsScroll();
      }
    },
    async muzeDocumentsReaderLayout() {
      // SimplyFlow batches style/list bindings. Scroll restoration and paged
      // viewport checks need both the reading mode attribute and final page
      // geometry to settle before returning.
      const scroller = this.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      for (let frame = 0; frame < 120; frame += 1) {
        for (
          let index = 1;
          index <= this.data.muzeDocumentsPages.length;
          index += 1
        ) {
          this.actions.muzeDocumentsPageSize(index);
        }
        const slots = [...this.container.querySelectorAll('[data-pdf-page]')];
        const modeSettled =
          !this.runtime.effectiveReadingMode ||
          scroller?.dataset.readingMode === this.runtime.effectiveReadingMode;
        if (
          modeSettled &&
          slots.length === this.data.muzeDocumentsPages.length &&
          slots.every((slot, index) => {
            if (
              this.data.muzeDocumentsPages[index].attributes.hidden !== null
            ) {
              return slot.hidden;
            }
            if (slot.hidden) {
              return false;
            }
            const size = this.runtime.pdf.size(
              index + 1,
              this.runtime.readerWidth,
              this.runtime.zoom,
              this.runtime.rotation
            );
            return (
              Math.abs(slot.offsetHeight - size.height) <= 1 &&
              Math.abs(slot.offsetWidth - size.width) <= 1
            );
          })
        ) {
          return;
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      throw new Error('documents: Reader page layout did not settle.');
    },
    async muzeDocumentsShow(page, fraction = 0) {
      const pdf = this.runtime.pdf;
      if (!pdf) {
        return;
      }
      const number = Math.min(pdf.document.numPages, Math.max(1, page));
      const token = (this.runtime.viewportToken =
        (this.runtime.viewportToken || 0) + 1);
      this.runtime.positioning = true;
      try {
        const mode = this.runtime.readingMode || 'continuous';
        const paged = mode !== 'continuous';
        // The scroller's padding and scroll bar depend on the reading mode
        // and size: set them first, so the room measured is the pages'.
        // (A spread that had to show single pages keeps doing so until
        // the room is measured.)
        this.data.muzeDocumentsPageLayout = {
          'data-reading-mode':
            paged && this.runtime.effectiveReadingMode === 'single'
              ? 'single'
              : mode,
          'data-size': this.runtime.size || 'width',
          'data-zoomed': this.runtime.zoom > 1 ? '' : null
        };
        await this.binding.whenIdle();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        const scroller = this.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        // The room between the side panels, not the whole reader. Recorded
        // at once: the room observers compare the scroller with it.
        const availableWidth = this.actions.muzeDocumentsPageRoom();
        this.runtime.layoutRoom = availableWidth;
        let layout;
        if (paged) {
          if (mode === 'spread' && availableWidth >= 720) {
            const first = number - ((number - 1) % 2);
            await pdf.measure(first);
            if (first < pdf.document.numPages) {
              await pdf.measure(first + 1);
            }
          }
          else {
            await pdf.measure(number);
          }
          if (
            pdf !== this.runtime.pdf ||
            token !== this.runtime.viewportToken
          ) {
            return;
          }
          layout = this.actions.muzeDocumentsPagedLayout(number);
        }
        const effectiveMode = layout?.mode || 'continuous';
        this.runtime.effectiveReadingMode = effectiveMode;
        pdf.readingMode = effectiveMode;
        this.data.muzeDocumentsPageLayout = {
          'data-reading-mode': effectiveMode,
          'data-size': this.runtime.size || 'width',
          'data-zoomed': this.runtime.zoom > 1 ? '' : null
        };
        const first =
          effectiveMode === 'spread'
            ? Math.floor((number - 1) / 2) * 2 + 1
            : number;
        const last = effectiveMode === 'spread' ? first + 1 : first;
        this.data.muzeDocumentsPreviousTurn.hidden =
          paged && first > 1 ? null : '';
        this.data.muzeDocumentsNextTurn.hidden =
          paged && last < pdf.document.numPages ? null : '';
        // Forward sits beside the scroll bar, where there is one, so the
        // bar can still be dragged.
        const gutter =
          scroller.offsetWidth - this.actions.muzeDocumentsPageRoom();
        this.data.muzeDocumentsNextTurn.style =
          '--muze-documents-gutter: ' + gutter + 'px';
        for (const row of this.data.muzeDocumentsPages) {
          row.attributes.hidden =
            effectiveMode === 'continuous' ||
            row.id === first ||
            (effectiveMode === 'spread' && row.id === first + 1)
              ? null
              : '';
        }
        this.runtime.readerWidth = layout?.width ?? availableWidth;
        // "whole page": one page below the other, each as tall as the
        // reading area. One or two at a time always show whole pages.
        if (!paged && this.runtime.size === 'page') {
          await pdf.measure(number);
          if (
            pdf !== this.runtime.pdf ||
            token !== this.runtime.viewportToken
          ) {
            return;
          }
          const page = pdf.pageDimensions(number, this.runtime.rotation);
          const style = getComputedStyle(scroller);
          // A whole page fits below the title, which stays at the top.
          const room =
            scroller.clientHeight -
            parseFloat(style.paddingBlockStart) -
            parseFloat(style.paddingBlockEnd) -
            this.actions.muzeDocumentsStuckTitle();
          const fit = Math.floor(((room * page.width) / page.height) * 100) / 100;
          this.runtime.readerWidth = Math.max(
            1,
            Math.min(this.runtime.readerWidth, fit)
          );
        }
        const key = [
          effectiveMode,
          this.runtime.readerWidth,
          this.runtime.zoom,
          this.runtime.rotation
        ].join('/');
        if (key !== this.runtime.layoutKey) {
          pdf.clearViews();
          this.runtime.layoutKey = key;
          for (let index = 1; index <= pdf.document.numPages; index += 1) {
            this.actions.muzeDocumentsPageSize(index);
          }
        }
        await this.actions.muzeDocumentsReaderLayout();
        const slot = this.container.querySelector(
          '[data-pdf-page="' + number + '"]'
        );
        await pdf.render(
          slot.querySelector('[data-pdf-surface]'),
          number,
          this.runtime.readerWidth,
          this.runtime.zoom,
          this.runtime.rotation
        );
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        if (effectiveMode === 'spread') {
          const other = number === first ? first + 1 : first;
          if (other <= pdf.document.numPages) {
            const otherSlot = this.container.querySelector(
              '[data-pdf-page="' + other + '"]'
            );
            await pdf.render(
              otherSlot.querySelector('[data-pdf-surface]'),
              other,
              this.runtime.readerWidth,
              this.runtime.zoom,
              this.runtime.rotation
            );
            this.actions.muzeDocumentsPageSize(other);
          }
        }
        this.actions.muzeDocumentsPageSize(number);
        await this.actions.muzeDocumentsReaderLayout();
        if (pdf !== this.runtime.pdf || token !== this.runtime.viewportToken) {
          return;
        }
        if (effectiveMode !== 'continuous') {
          const retained =
            effectiveMode === 'spread' ? [first, first + 1] : [number];
          pdf.retain(new Set(retained));
        }
        // The start of the document shows its whole header; anywhere else,
        // the page or the place on it comes up to just below the title.
        const along = slot.offsetTop + slot.offsetHeight * fraction;
        scroller.scrollTop =
          along > 0
            ? along +
              this.actions.muzeDocumentsHeadRoom() -
              this.actions.muzeDocumentsStuckTitle()
            : 0;
        this.runtime.pagedFraction = fraction;
        this.runtime.pagedAnchorScroll = scroller.scrollTop;
        this.runtime.readerReady = true;
        this.actions.muzeDocumentsActivate(number);
        this.actions.muzeDocumentsRememberPosition();
      }
      finally {
        if (token === this.runtime.viewportToken) {
          this.runtime.positioning = false;
          this.actions.muzeDocumentsScroll();
          if (this.runtime.pagedResizePending) {
            this.runtime.pagedResizePending = false;
            requestAnimationFrame(() =>
              this.actions.muzeDocumentsResizePaged()
            );
          }
          if (this.runtime.roomCheckPending) {
            this.runtime.roomCheckPending = false;
            requestAnimationFrame(() => this.actions.muzeDocumentsCheckRoom());
          }
        }
      }
    },
    muzeDocumentsRefresh() {
      const list = this.runtime.groupList;
      list.state.options.document = this.runtime.document || '';
      list.state.data = [...this.runtime.groups].map(([id, group]) => ({
        id,
        document: group.graph.one(group.root, this.api.doc + 'document', 'iri')
          ?.id
      }));
      const sources = list.view.current.map((entry) =>
        this.runtime.groups.get(entry.id)
      );
      const idOf = (group) => group.cacheId || group.root.id;
      const writable = (group) => !group.external || group.allowWriting;
      const groups = sources.filter(writable);
      this.data.muzeDocumentsExternalSources = sources
        .filter((group) => group.external)
        .map((group) => ({
          id: idOf(group),
          name: group.name + (group.remote ? ' — ' + group.remote.url : ''),
          label: group.allowWriting ? 'Use for reading only' : 'Allow writing'
        }));
      if (!groups.includes(this.runtime.group)) {
        this.runtime.group = groups[0] || null;
      }
      this.data.muzeDocumentsGroups = groups.map((group) => ({
        id: idOf(group),
        name: group.name,
        attributes: {
          label:
            group.name +
            ' (' +
            this.actions.muzeDocumentsLayerPlace(group) +
            ')' +
            (group.localConflict ? ', conflict draft' : ''),
          value: idOf(group),
          selected: group === this.runtime.group ? '' : null
        }
      }));
      // The layers this document's notes come from, each shown or hidden.
      this.data.muzeDocumentsLayers = sources.map((group) => {
        const count = group.annotations().length;
        return {
          id: idOf(group),
          name: group.name,
          note:
            this.actions.muzeDocumentsLayerPlace(group) +
            (writable(group) ? '' : ', read only') +
            ' · ' +
            count,
          colour: {
            class:
              'solid-collection-text solid-accent-' +
              this.actions.muzeDocumentsLayerColour(group).name
          },
          toggle: { checked: group.hidden ? null : '', disabled: null }
        };
      });
      this.data.muzeDocumentsLayerProblems = (
        this.runtime.layerProblems || []
      ).filter(
        (problem) => !problem.document || problem.document === this.runtime.document
      );
      const hidden = sources.filter((group) => group.hidden).map(idOf);
      // Publish the source and its viewport filter as one model change.
      simply.batch(() => {
        this.runtime.notes.state.options.document = this.runtime.document || '';
        this.runtime.notes.state.options.hidden = hidden;
        this.runtime.notes.state.data = sources.flatMap((group) =>
          group.annotations().map((note) => {
            const key = idOf(group) + '\n' + note.id;
            const colour = this.actions.muzeDocumentsLayerColour(group);
            const sync = this.actions.muzeDocumentsLayerSync(group);
            const where = note.paragraph
              ? 'paragraph on page ' + note.page
              : 'page ' + note.page;
            return {
              ...note,
              groupName: group.name,
              searchText: new DOMParser().parseFromString(
                DOMPurify.sanitize(note.html, {
                  ALLOWED_TAGS: [],
                  ALLOWED_ATTR: []
                }),
                'text/html'
              ).body.textContent,
              locationLabel: where,
              location: { title: 'Go to ' + where },
              quoteBlock: { hidden: note.quote ? null : '' },
              groupId: idOf(group),
              key,
              author: note.authors.length
                ? note.authors
                    .map((author) =>
                      this.actions.muzeDocumentsAuthorLabel(author)
                    )
                    .join(', ')
                : 'Unknown author',
              authorDetails: {
                title: note.authors
                  .map((author) => author.id)
                  .filter(Boolean)
                  .join('\n')
              },
              dateLabel: this.actions.muzeDocumentsDateLabel(note.created),
              source: group.name,
              colour: {
                class: 'solid-collection-text solid-accent-' + colour.name
              },
              sync: sync.attributes,
              syncText: sync.text,
              menuTrigger: { popovertarget: 'muze-documents-note-menu-' + note.id },
              menu: { id: 'muze-documents-note-menu-' + note.id },
              appearance: {
                'data-external': group.external ? '' : null,
                'data-note-key': key,
                'data-active': this.runtime.activeNoteKeys?.includes(key)
                  ? ''
                  : null,
                'aria-label':
                  (note.html ? 'Note' : 'Highlight') + ' on ' + where,
                style: '--documents-layer:' + colour.value + ';'
              },
              edit: { hidden: writable(group) ? null : '' },
              copy: { hidden: groups.length > 1 || !writable(group) ? null : '' }
            };
          })
        );
        this.data.muzeDocumentsGroupStatus = this.runtime.group?.localConflict
          ? 'Another tab changed this layer. Your version is kept separately ' +
            'on this device; export it to merge later.'
          : this.runtime.group?.remote
            ? this.runtime.group.isSaved
              ? 'Saved to ' + this.runtime.group.remote.url + '.'
              : 'Changes are on this device. Save the layer to your pod to ' +
                'put them there.'
            : 'This layer is on this device only.';
        this.actions.muzeDocumentsHighlights();
      });
    },
    muzeDocumentsDateLabel(value) {
      const date = new Date(value);
      return value && !Number.isNaN(date.getTime())
        ? '· ' +
            date.toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short'
            })
        : '';
    },
    // Where a layer is kept, in the words the sync states use.
    muzeDocumentsLayerPlace(group) {
      if (!group.remote) {
        return 'on this device';
      }
      try {
        return 'in ' + new URL(group.remote.url).host;
      }
      catch {
        return 'in a pod';
      }
    },
    // A note shows its layer's sync state; saved notes show none.
    muzeDocumentsLayerSync(group) {
      if (group.persistFailed) {
        return {
          attributes: { class: 'solid-sync solid-sync-failed', hidden: null },
          text: 'not saved'
        };
      }
      if (!group.remote) {
        return {
          attributes: { class: 'solid-sync solid-sync-local', hidden: null },
          text: 'saved on this device'
        };
      }
      if (group.external && !group.allowWriting) {
        return { attributes: { class: 'solid-sync', hidden: '' }, text: '' };
      }
      return group.isSaved
        ? { attributes: { class: 'solid-sync', hidden: '' }, text: '' }
        : {
            attributes: { class: 'solid-sync solid-sync-local', hidden: null },
            text: 'saved on this device'
          };
    },
    muzeDocumentsHighlights() {
      if (!CSS.highlights || !this.runtime.pdf) {
        return;
      }
      this.actions.muzeDocumentsFindHighlights();
      // The light viewer inside Files shows the document only.
      if (this.runtime.preview) {
        return;
      }
      this.actions.muzeDocumentsParagraphControls();
      const sourceRanges = new Map();
      for (const note of this.runtime.notes?.state.data || []) {
        if (!sourceRanges.has(note.groupId)) {
          const group = this.runtime.groups.get(note.groupId);
          if (!group || group.hidden) {
            continue;
          }
          sourceRanges.set(note.groupId, {
            name:
              group === this.runtime.group
                ? 'muze-document-notes'
                : 'muze-document-source-' + sourceRanges.size,
            colour: this.actions.muzeDocumentsLayerColour(group).value,
            ranges: []
          });
        }
      }
      const visible = [];
      this.runtime.highlightTargets = [];
      const viewport = this.container
        .querySelector('.muze-documents-paper-scroll')
        .getBoundingClientRect();
      const intersects = (bounds) =>
        bounds.width > 0 &&
        bounds.height > 0 &&
        bounds.bottom > viewport.top &&
        bounds.top < viewport.bottom &&
        bounds.right > viewport.left &&
        bounds.left < viewport.right;
      for (const note of this.runtime.notes?.state.data || []) {
        if (!sourceRanges.has(note.groupId)) {
          continue;
        }
        const noteRanges = [];
        const view = this.runtime.pdf.views.get(note.page);
        const layer = view?.layer;
        if (note.digest !== this.runtime.digest || !layer) {
          continue;
        }
        if (note.paragraph) {
          const paragraph = view.paragraphs.find(
            (entry) => entry.id === note.paragraph
          );
          for (const id of paragraph?.ids || []) {
            const node = layer.querySelector('#' + CSS.escape(id));
            if (node) {
              const range = document.createRange();
              range.selectNodeContents(node);
              noteRanges.push(range);
            }
          }
        }
        else if (!note.quote) {
          if (intersects(layer.getBoundingClientRect())) {
            visible.push(note.key);
          }
          continue;
        }
        else {
          const text = layer.textContent;
          const start = Number(note.start);
          const end = Number(note.end);
          if (
            !Number.isSafeInteger(start) ||
            text.slice(start, end) !== note.quote
          ) {
            continue;
          }
          const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          let offset = 0;
          let began = false;
          let node;
          while ((node = walker.nextNode())) {
            if (!began && start <= offset + node.length) {
              range.setStart(node, start - offset);
              began = true;
            }
            if (began && end <= offset + node.length) {
              range.setEnd(node, end - offset);
              noteRanges.push(range);
              break;
            }
            offset += node.length;
          }
        }
        if (
          noteRanges.some((range) =>
            [...range.getClientRects()].some(intersects)
          )
        ) {
          visible.push(note.key);
        }
        sourceRanges.get(note.groupId).ranges.push(...noteRanges);
        this.runtime.highlightTargets.push({
          key: note.key,
          ranges: noteRanges
        });
      }
      if (
        visible.join('|') !== this.runtime.notes.state.options.visible.join('|')
      ) {
        this.runtime.notes.state.options.visible = visible;
      }
      for (const name of this.runtime.highlightNames || []) {
        CSS.highlights.delete(name);
      }
      this.runtime.highlightNames = [...sourceRanges.values()].map(
        (source) => source.name
      );
      // A mark is a tint with a line under it, in its layer's colour, so it
      // also shows to someone who cannot tell the colours apart.
      this.data.muzeDocumentsHighlightStyles = [...sourceRanges.values()]
        .map(
          (source) =>
            '.muze-documents-paper ::highlight(' +
            source.name +
            ') { background: color-mix(in srgb, ' +
            source.colour +
            ' 30%, transparent); text-decoration: underline 2px ' +
            source.colour +
            '; }'
        )
        .join('\n');
      for (const source of sourceRanges.values()) {
        CSS.highlights.set(source.name, new Highlight(...source.ranges));
      }
    },
    // Find: every match on a drawn page, and the current one apart.
    muzeDocumentsFindHighlights() {
      const matches = this.runtime.findMatches || [];
      const current = matches[this.runtime.findAt];
      const others = [];
      this.runtime.findRange = null;
      for (const match of matches) {
        const range = this.actions.muzeDocumentsMatchRange(match);
        if (!range) {
          continue;
        }
        if (match === current) {
          this.runtime.findRange = range;
        }
        else {
          others.push(range);
        }
      }
      if (!matches.length) {
        CSS.highlights.delete('muze-document-search');
        CSS.highlights.delete('muze-document-search-current');
        return;
      }
      CSS.highlights.set('muze-document-search', new Highlight(...others));
      CSS.highlights.set(
        'muze-document-search-current',
        new Highlight(...(this.runtime.findRange ? [this.runtime.findRange] : []))
      );
    },
    muzeDocumentsParagraphControls() {
      const markers = [];
      for (const row of this.data.muzeDocumentsPages) {
        const page = Number(row.attributes['data-pdf-page']);
        const view = this.runtime.pdf.views.get(page);
        const layer = view?.layer;
        const next = [];
        if (layer) {
          const paper = layer.getBoundingClientRect();
          for (const [index, paragraph] of view.paragraphs.entries()) {
            const rects = paragraph.ids.flatMap((id) => {
              const node = layer.querySelector('#' + CSS.escape(id));
              if (!node) {
                return [];
              }
              const range = document.createRange();
              range.selectNodeContents(node);
              return [...range.getClientRects()]
                .filter((rect) => rect.width && rect.height)
                .map(({ top, left, right, bottom, width, height }) => ({
                  top,
                  left,
                  right,
                  bottom,
                  width,
                  height
                }));
            });
            if (!rects.length) {
              continue;
            }
            const top = Math.min(...rects.map((rect) => rect.top));
            const right = Math.max(...rects.map((rect) => rect.right));
            const marker = {
              key: page + ':' + paragraph.id,
              page,
              paragraph: paragraph.id,
              rects,
              attributes: {
                style:
                  'top:' +
                  Math.max(0, top - paper.top - 12) +
                  'px;left:' +
                  Math.min(paper.width - 44, right - paper.left + 4) +
                  'px;',
                'aria-label':
                  'Add note to paragraph ' + (index + 1) + ' on page ' + page,
                'data-active': null
              }
            };
            next.push(marker);
          }
        }
        if (
          row.markers?.map((item) => item.key).join('|') ===
          next.map((item) => item.key).join('|')
        ) {
          for (let index = 0; index < next.length; index += 1) {
            row.markers[index].attributes.style = next[index].attributes.style;
            next[index].attributes = row.markers[index].attributes;
          }
        }
        else {
          row.markers = next;
        }
        markers.push(...next);
      }
      this.runtime.paragraphMarkers = markers;
    },
    muzeDocumentsParagraphPointer(event) {
      this.actions.muzeDocumentsHitNotes(event);
      for (const marker of this.runtime.paragraphMarkers || []) {
        const active =
          event.type !== 'pointerleave' &&
          marker.rects.some(
            (rect) =>
              event.clientX >= rect.left &&
              event.clientX <= rect.right + 48 &&
              event.clientY >= rect.top - 12 &&
              event.clientY <= rect.bottom + 12
          );
        marker.attributes['data-active'] = active ? '' : null;
      }
    },
    // The layer that takes new notes, made on this device if there is none.
    muzeDocumentsWritingGroup() {
      if (!this.runtime.group) {
        const group = new this.api.AnnotationGroup();
        this.runtime.groups.set(group.root.id, group);
        this.runtime.group = group;
      }
      return this.runtime.group;
    },
    async muzeDocumentsAddHighlight(anchor) {
      if (!this.runtime.document) {
        throw new Error('documents: Open a PDF first.');
      }
      const group = this.actions.muzeDocumentsWritingGroup();
      if (group.external && !group.allowWriting) {
        throw new Error('documents: This layer is read only here.');
      }
      group.hidden = false;
      group.add({
        ...anchor,
        document: this.runtime.document,
        digest: this.runtime.digest,
        creator: this.runtime.owner || group.root.id + '#anonymous-author'
      });
      await this.actions.muzeDocumentsPersist(group);
      this.actions.muzeDocumentsRefresh();
      if (this.actions.muzeDocumentsNarrow()) {
        this.runtime.host.notify('Highlighted in ' + group.name + '.');
      }
      else {
        await this.actions.muzeDocumentsShowSide('notes', true, {
          focus: false
        });
      }
    },
    async muzeDocumentsAddNote(anchor, destinationChosen = false) {
      if (this.runtime.editing) {
        throw new Error('documents: Finish the note you are writing first.');
      }
      if (
        !destinationChosen &&
        this.runtime.host.preferences.noteBodyProvider &&
        this.data.muzeDocumentsGroups.length > 1
      ) {
        this.runtime.pendingAnchor = anchor;
        this.data.muzeDocumentsDestinations = this.data.muzeDocumentsGroups;
        await this.actions.solidOpenDialog(
          this.container.querySelector('[data-document-dialog="destination"]')
        );
        return;
      }
      if (this.runtime.saving) {
        throw new Error(
          'documents: Wait for the group save before adding a note.'
        );
      }
      if (!this.runtime.document) {
        throw new Error('documents: Open a PDF first.');
      }
      this.actions.muzeDocumentsWritingGroup();
      const id = this.runtime.group.add({
        ...anchor,
        document: this.runtime.document,
        digest: this.runtime.digest,
        creator:
          this.runtime.owner || this.runtime.group.root.id + '#anonymous-author'
      });
      this.runtime.newNote = true;
      await this.actions.muzeDocumentsPersist();
      this.actions.muzeDocumentsRefresh();
      await this.actions.muzeDocumentsEdit(id);
    },
    async muzeDocumentsEdit(id) {
      for (const dialog of this.container.querySelectorAll('dialog[open]')) {
        await this.actions.solidCloseDialog(dialog);
      }
      if (this.runtime.saving) {
        throw new Error('documents: Wait for the group save before editing.');
      }
      const group = this.runtime.group;
      if (group.external && !group.allowWriting) {
        throw new Error(
          'documents: Enable writing for this annotation source first.'
        );
      }
      const note = group.annotations().find((item) => item.id === id);
      const fragment = group.fragment(id);
      this.runtime.noteId = id;
      this.runtime.noteGroup = group;
      const host = this.runtime.host;
      const provider = host.preferences.noteBodyProvider?.url;
      if (provider) {
        this.runtime.editing = true;
        let result;
        try {
          result = await host.muzeSolidUiInvoke(
            editCapability,
            provider,
            { version: 1, id, html: note.html, fragment },
            'Edit annotation'
          );
        }
        catch (error) {
          if (this.runtime.newNote) {
            group.remove(id);
            this.runtime.newNote = false;
            await this.actions.muzeDocumentsPersist(group);
            this.actions.muzeDocumentsRefresh();
          }
          throw error;
        }
        finally {
          this.runtime.editing = false;
        }
        if (
          result?.version !== 1 ||
          result.id !== id ||
          typeof result.html !== 'string'
        ) {
          throw new Error(
            'documents: The editor returned an invalid annotation body.'
          );
        }
        if (this.actions.muzeDocumentsEmptyBody(result)) {
          group.remove(id);
        }
        else {
          group.setBody(id, result.html, result.fragment);
        }
        this.runtime.newNote = false;
        await this.actions.muzeDocumentsPersist(group);
        this.actions.muzeDocumentsRefresh();
        return;
      }
      await this.actions.muzeDocumentsOpenEditor(
        note.html,
        id,
        'local',
        fragment
      );
    },
    async muzeDocumentsOpenEditor(html, id, scope = 'local', fragment) {
      await this.actions.muzeDocumentsFlushReader();
      this.runtime.editorReturnFocus = document.activeElement;
      this.data.muzeDocumentsDestinations = this.data.muzeDocumentsGroups;
      const note =
        scope === 'local'
          ? this.runtime.noteGroup
              ?.annotations()
              .find((item) => item.id === id)
          : null;
      const where = note
        ? note.paragraph
          ? 'paragraph on page ' + note.page
          : 'page ' + note.page
        : '';
      this.data.muzeDocumentsComposerTitle = where
        ? (this.runtime.newNote ? 'New note on ' : 'Note on ') + where
        : 'Note';
      this.data.muzeDocumentsComposerQuote = {
        hidden: note?.quote ? null : ''
      };
      this.data.muzeDocumentsComposerQuoteText = note?.quote || '';
      this.data.muzeDocumentsComposerSubmit = this.runtime.newNote
        ? 'Add'
        : 'Save';
      this.actions.muzeDocumentsComposerHint(
        scope === 'local' ? this.runtime.noteGroup : null
      );
      this.data.muzeDocumentsDestinationField = {
        hidden:
          this.runtime.newNote &&
          scope === 'local' &&
          this.data.muzeDocumentsGroups.length > 1
            ? null
            : ''
      };
      const module = await import('./note-editor.mjs');
      this.runtime.noteEditor?.editor.destroy();
      this.runtime.editorId = id;
      this.runtime.editorSource = this.actions.muzeDocumentsStore(
        'draft:' + scope + ':' + id
      );
      const saved = await this.runtime.editorSource.load();
      const draft = new this.api.StateGraph(saved || '');
      this.runtime.editorGraph = draft;
      const recovered = draft.one(
        this.api.named(id),
        this.api.doc + 'draftHtml',
        'string'
      )?.value;
      const initial = draft.one(
        this.api.named(id),
        this.api.doc + 'initialHtml',
        'string'
      )?.value;
      this.runtime.editorConflict =
        recovered !== undefined && initial !== html && recovered !== html;
      // A prior provider result may already be the caller's current value.
      // Keep recovery until acknowledged by content, without blocking reopening.
      this.runtime.editorInitial =
        recovered === html ? html : (initial ?? html);
      const nativeDraft = draft
        .values(
          this.api.named(id),
          'http://www.w3.org/1999/02/22-rdf-syntax-ns#type'
        )
        .some((type) => type.id === this.api.cobalt + 'Fragment');
      const recoveredFragment = nativeDraft
        ? this.api.readFragment(draft, id)
        : undefined;
      this.runtime.noteEditor = module.openNoteEditor(
        this.container.querySelector('[data-note-editor]'),
        recovered ?? html,
        recovered === undefined ? fragment : recoveredFragment
      );
      this.runtime.editing = true;
      this.runtime.noteRange = null;
      this.runtime.noteDismissedRange = '';
      this.data.muzeDocumentsFormatting = { hidden: '' };
      this.data.muzeDocumentsEditorStatus =
        recovered === undefined
          ? ''
          : 'Recovered annotation draft. Review before use.';
      if (this.runtime.editorConflict) {
        this.data.muzeDocumentsEditorStatus =
          'This recovered draft conflicts with a newer note. The draft is retained on this device; saving is blocked.';
      }
      // The composer sits at the top of the notes panel.
      const editor = this.runtime.noteEditor.editor;
      this.data.muzeDocumentsComposer = { hidden: null };
      await this.actions.muzeDocumentsShowSide('notes', true, { focus: false });
      await this.binding.whenIdle();
      // The note can be finished while the panel opens, for example by the
      // app that asked Documents to edit it.
      if (this.runtime.noteEditor?.editor !== editor) {
        return;
      }
      const composer = this.container.querySelector('[data-note-composer]');
      composer.scrollIntoView({ block: 'nearest' });
      requestAnimationFrame(() => {
        if (this.runtime.noteEditor?.editor === editor) {
          editor.focus();
        }
      });
    },
    // Say who will read the note: a layer on this device is yours alone; a
    // layer in a pod is read by whoever its file is shared with.
    muzeDocumentsComposerHint(group) {
      this.data.muzeDocumentsComposerHint = !group
        ? ''
        : !group.remote
          ? 'Only you can read it. It stays on this device until you put ' +
            'the layer in your pod.'
          : 'It goes in ' +
            group.remote.url +
            '. Whoever that file is shared with can read it.';
    },
    muzeDocumentsEditorChanged() {
      if (!this.runtime.noteEditor || !this.runtime.editing) {
        return;
      }
      const body = this.runtime.noteEditor.body();
      const graph = this.runtime.editorGraph.clone();
      this.api.writeFragment(graph, this.runtime.editorId, body.fragment);
      this.runtime.editorGraph = graph;
      graph.set(
        this.api.named(this.runtime.editorId),
        this.api.doc + 'draftHtml',
        this.api.literal(body.html)
      );
      graph.set(
        this.api.named(this.runtime.editorId),
        this.api.doc + 'initialHtml',
        this.api.literal(this.runtime.editorInitial)
      );
      const source = this.runtime.editorSource;
      this.runtime.editorPending = (
        this.runtime.editorPending || Promise.resolve()
      )
        .catch(() => {})
        .then(() => source.save(graph.write()));
      this.runtime.editorPending.catch((error) => {
        this.data.muzeDocumentsStatus = error.message;
      });
    },
    async muzeDocumentsFinishNote(apply) {
      if (!this.runtime.noteEditor) {
        return;
      }
      if (apply && this.runtime.editorConflict) {
        throw new Error(
          'documents: This draft belongs to an earlier note version. It is retained; saving is blocked.'
        );
      }
      if (this.runtime.noteEditor.editor.isComposing()) {
        throw new Error('documents: Finish composing text first.');
      }
      this.actions.muzeDocumentsEditorChanged();
      await this.runtime.editorPending;
      const body = this.runtime.noteEditor.body();
      const wasNew = this.runtime.newNote;
      const empty = apply && this.actions.muzeDocumentsEmptyBody(body);
      // Emptying a note on selected text leaves its highlight; other empty
      // notes have nothing left and go.
      const current = this.runtime.noteGroup
        ?.annotations()
        .find((item) => item.id === this.runtime.noteId);
      const keepHighlight =
        empty && !wasNew && Boolean(current?.quote || current?.paragraph);
      const remove = empty && !keepHighlight;
      if (this.runtime.noteRequest) {
        await this.runtime.host.managed.respond(
          this.runtime.noteRequest,
          apply
            ? { result: { version: 1, id: this.runtime.editorId, ...body } }
            : {
                error: {
                  code: 'cancelled',
                  message: 'Annotation editing cancelled.'
                }
              }
        );
      }
      else if (remove || (!apply && wasNew)) {
        this.runtime.noteGroup.remove(this.runtime.noteId);
        await this.actions.muzeDocumentsPersist(this.runtime.noteGroup);
      }
      else if (keepHighlight) {
        this.runtime.noteGroup.setBody(this.runtime.noteId, '');
        await this.actions.muzeDocumentsPersist(this.runtime.noteGroup);
      }
      else if (apply) {
        if (this.runtime.newNote) {
          const destinationId = this.container.querySelector(
            '[data-note-destination]'
          ).value;
          const destination = this.runtime.groups.get(destinationId);
          const source = this.runtime.noteGroup;
          if (
            !destination ||
            (destination.external && !destination.allowWriting)
          ) {
            throw new Error(
              'documents: Choose an enabled writing destination.'
            );
          }
          if (destination !== source) {
            source.copyEmptyNoteTo(this.runtime.noteId, destination);
            destination.setBody(this.runtime.noteId, body.html, body.fragment);
            await this.actions.muzeDocumentsPersist(destination);
            this.runtime.noteGroup = destination;
            this.runtime.group = destination;
            this.runtime.newNote = false;
            source.detachEmptyNote(this.runtime.noteId);
            await this.actions.muzeDocumentsPersist(source);
          }
        }
        this.runtime.noteGroup.setBody(
          this.runtime.noteId,
          body.html,
          body.fragment
        );
        await this.actions.muzeDocumentsPersist(this.runtime.noteGroup);
      }
      if ((apply || wasNew) && !this.runtime.noteRequest) {
        await this.runtime.editorSource.save('');
      }
      await this.actions.solidCloseDialog(
        this.container.querySelector('[data-document-dialog="annotation-link"]')
      );
      this.data.muzeDocumentsComposer = { hidden: '' };
      this.runtime.noteEditor.editor.destroy();
      this.runtime.noteEditor = null;
      this.runtime.newNote = false;
      this.runtime.noteRequest = null;
      this.runtime.editing = false;
      this.data.muzeDocumentsFormatting = { hidden: '' };
      this.actions.muzeDocumentsRefresh();
      if (!this.runtime.editorTask) {
        this.runtime.host.notify(
          remove
            ? 'Note removed.'
            : keepHighlight
              ? 'The words are gone; the highlight stays.'
              : apply
                ? 'Note saved on this device.'
                : wasNew
                  ? 'New note discarded.'
                  : 'Your unsaved words are kept on this device.'
        );
      }
      this.actions.muzeDocumentsScroll();
      const previousFocus = this.runtime.editorReturnFocus;
      const focusTarget =
        previousFocus?.isConnected && previousFocus.checkVisibility()
          ? previousFocus
          : this.container.querySelector('.muze-documents-paper-scroll');
      focusTarget?.focus();
    },
    async muzeDocumentsRequest({ id, capability, input, requester }) {
      this.data.muzeDocumentsSource = { hidden: '' };
      let answered = false;
      try {
        if (capability === editCapability) {
          // Another app asks Documents to edit a note's words: only the
          // composer shows.
          this.runtime.editorTask = true;
          this.data.muzeDocumentsView = {
            ...this.data.muzeDocumentsView,
            'data-documents-view': 'editor'
          };
          this.data.muzeDocumentsEmpty = { hidden: '' };
          if (
            input?.version !== 1 ||
            typeof input.html !== 'string' ||
            typeof input.id !== 'string'
          ) {
            throw new Error('documents: Invalid annotation editor input.');
          }
          this.runtime.noteRequest = id;
          await this.actions.muzeDocumentsOpenEditor(
            input.html,
            input.id,
            requester?.origin + '/' + requester?.application,
            input.fragment
          );
          return;
        }
        if (input?.access !== 'direct' || input.version !== 1) {
          throw new Error(
            'documents: PDF viewing requires direct resource access.'
          );
        }
        if (
          input.presentation?.interaction !== 'interactive' ||
          input.presentation.geometry !== 'scroll'
        ) {
          throw new Error(
            'documents: PDF reading needs an interactive scrolling view.'
          );
        }
        this.runtime.viewGeneration = input.generation;
        // Files shows a PDF in the light viewer: pages and find.
        this.runtime.preview = true;
        this.data.muzeDocumentsView = {
          ...this.data.muzeDocumentsView,
          'data-documents-view': 'preview'
        };
        // The view is ready once the PDF is open: Files then shows the
        // frame, and the pages are laid out and drawn in view. Files hides
        // the frame until then, and a hidden frame gets few animation
        // frames (Firefox: about one a second), which the layout waits for.
        const ready = () => {
          answered = true;
          return this.runtime.host.managed.respond(id, {
            result: {
              version: 1,
              generation: input.generation,
              ready: true,
              presentation:
                input.presentation.interaction +
                '-' +
                input.presentation.geometry,
              appearance: [],
              limitations: ['PDF page appearance is retained.'],
              constraints: { minWidth: 0, minHeight: 0, overflow: 'scroll' }
            }
          });
        };
        await this.actions.muzeDocumentsLoad(input.resource, undefined, '', {
          opened: ready
        });
        if (!answered) {
          await ready();
        }
      }
      catch (error) {
        this.data.muzeDocumentsStatus = error.message;
        // After the answer, the frame shows; the status explains there.
        if (!answered) {
          await this.runtime.host.managed.respond(id, {
            error: { code: 'unsupported', message: error.message }
          });
        }
      }
    },
    muzeDocumentsDownloadBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
};
