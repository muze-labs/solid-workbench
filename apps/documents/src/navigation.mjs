import '@muze-labs/solid-app-data/simply-runtime.mjs';

// Finding text and bookmarks: the ways back to a place in a document.
export const muzeDocumentsNavigation = {
  commands: {
    // A bookmark named in the bookmarks tab.
    muzeDocumentsBookmark(form) {
      return this.runtime.host.run(async () => {
        await this.actions.muzeDocumentsAddBookmark(
          form.elements.label.value.trim()
        );
        form.reset();
      });
    },
    // "bookmark this page" in more.
    muzeDocumentsBookmarkPage() {
      this.actions.muzeDocumentsCloseMenus('#muze-documents-more');
      return this.runtime.host.run(() =>
        this.actions.muzeDocumentsAddBookmark('')
      );
    },
    muzeDocumentsBookmarkScope(input) {
      this.runtime.bookmarks.state.options.document = input.checked
        ? ''
        : this.runtime.document || '__none__';
    },
    muzeDocumentsOpenBookmark(_button, id) {
      return this.runtime.host.run(async () => {
        const bookmark = this.runtime.bookmarks.state.data.find(
          (item) => item.id === id
        );
        if (!bookmark) {
          return;
        }
        if (bookmark.document !== this.runtime.document) {
          if (!/^https?:/.test(bookmark.document)) {
            throw new Error(
              'documents/navigation: Reopen the local PDF before using this bookmark.'
            );
          }
          await this.actions.muzeDocumentsLoad(bookmark.document);
        }
        if (bookmark.digest !== this.runtime.digest) {
          this.data.muzeDocumentsStatus =
            'This document has changed. The original bookmark is retained.';
          return;
        }
        await this.actions.muzeDocumentsShow(bookmark.page, bookmark.fraction);
        this.runtime.activeBookmark = bookmark.id;
        for (const item of this.runtime.bookmarks.state.data) {
          item.selection = {
            'aria-current': item.id === bookmark.id ? 'true' : null,
            title: item.document
          };
        }

        if (this.actions.muzeDocumentsNarrow()) {
          this.actions.muzeDocumentsHideSidebars();
        }
        this.container.querySelector('.muze-documents-paper-scroll').focus();
      });
    },
    muzeDocumentsRemoveBookmark(_button, id) {
      return this.runtime.host.run(async () => {
        await this.runtime.readerState.save({ removeBookmark: id });
        await this.actions.muzeDocumentsBookmarks();
      });
    }
  },
  actions: {
    // An unnamed bookmark keeps an empty name; the list shows its page.
    async muzeDocumentsAddBookmark(label) {
      const position = this.actions.muzeDocumentsCapturePosition();
      if (!position) {
        throw new Error(
          'documents/navigation: Open a document before bookmarking.'
        );
      }
      await this.runtime.readerState.save({
        bookmark: {
          ...position,
          id: 'urn:uuid:' + crypto.randomUUID(),
          label
        }
      });
      await this.actions.muzeDocumentsBookmarks();
      this.runtime.host.notify(
        'Page ' + position.page + (label ? ', ' + label : '') + '.',
        { title: 'Bookmarked' }
      );
    },
    async muzeDocumentsBookmarks() {
      if (!this.runtime.bookmarks) {
        const model = simply.model({ data: [], options: { document: '' } });
        model.addEffect(function (input) {
          return simply.effect(() =>
            input.current.filter(
              (item) =>
                !this.state.options.document ||
                item.document === this.state.options.document
            )
          );
        });
        model.addEffect(
          simply.model.sort({
            sortBy: 'page',
            direction: 'asc',
            sortFn(left, right) {
              return (
                left.document.localeCompare(right.document) ||
                left.page - right.page
              );
            }
          })
        );
        this.runtime.bookmarks = model;
        this.runtime.bookmarkEffect = simply.effect(() => {
          this.data.muzeDocumentsBookmarks = model.view.current;
          this.data.muzeDocumentsBookmarksEmpty = model.view.current.length
            ? ''
            : 'No bookmarks yet. Bookmark a page with bookmark this page ' +
              'under more.';
        });
      }
      const reader = this.runtime.readerState;
      const entries = await reader.bookmarks();
      if (reader !== this.runtime.readerState) {
        return;
      }
      this.runtime.bookmarks.state.data = entries.map((item) => ({
        ...item,
        location: 'page ' + item.page,
        selection: {
          'aria-current':
            item.id === this.runtime.activeBookmark ? 'true' : null,
          title: item.document
        },
        source: item.document.startsWith('urn:')
          ? 'Local document'
          : item.document
      }));
    },
    // Search every page's text. Matches are marked on the pages as they are
    // drawn, the current one in the accent; pages with a match are marked
    // among the thumbnails.
    async muzeDocumentsSearch(query) {
      const pdf = this.runtime.pdf;
      const generation = (this.runtime.searchGeneration || 0) + 1;
      this.runtime.searchGeneration = generation;
      this.runtime.findMatches = [];
      this.runtime.findAt = 0;
      if (!pdf || query.length < 2) {
        this.actions.muzeDocumentsClearFind();
        return;
      }
      this.data.muzeDocumentsFindStatus = 'searching…';
      const matches = [];
      await pdf.search(
        query,
        () =>
          pdf === this.runtime.pdf &&
          generation === this.runtime.searchGeneration,
        (match) => matches.push(match)
      );
      if (
        generation !== this.runtime.searchGeneration ||
        pdf !== this.runtime.pdf
      ) {
        return;
      }
      this.runtime.findMatches = matches;
      // Start at the first match on or after the page being read.
      const next = matches.findIndex((match) => match.page >= this.runtime.page);
      this.runtime.findAt = next < 0 ? 0 : next;
      this.data.muzeDocumentsFindStepping = {
        disabled: matches.length < 2 ? '' : null
      };
      this.actions.muzeDocumentsThumbnailRows();
      if (!matches.length) {
        this.data.muzeDocumentsFindStatus =
          'not found. Scanned pages may have no text.';
        this.actions.muzeDocumentsHighlights();
        return;
      }
      await this.actions.muzeDocumentsShowMatch(0);
    },
    async muzeDocumentsShowMatch(step) {
      const matches = this.runtime.findMatches || [];
      if (!matches.length) {
        return;
      }
      this.runtime.findAt =
        (this.runtime.findAt + step + matches.length) % matches.length;
      const match = matches[this.runtime.findAt];
      const pages = [...new Set(matches.map((each) => each.page))];
      const listed =
        pages.length > 8
          ? pages.slice(0, 8).join(', ') + '…'
          : pages.join(', ');
      this.data.muzeDocumentsFindStatus =
        this.runtime.findAt +
        1 +
        ' of ' +
        matches.length +
        ', on ' +
        (pages.length === 1 ? 'page ' : 'pages ') +
        listed;
      if (
        match.page !== this.runtime.page ||
        this.runtime.effectiveReadingMode === 'continuous'
      ) {
        await this.actions.muzeDocumentsShow(match.page);
      }
      this.actions.muzeDocumentsHighlights();
      const current = this.runtime.findRange;
      current?.startContainer.parentElement?.scrollIntoView({
        block: 'center',
        inline: 'nearest'
      });
    },
    muzeDocumentsClearFind() {
      clearTimeout(this.runtime.findTimer);
      this.runtime.searchGeneration = (this.runtime.searchGeneration || 0) + 1;
      this.runtime.findMatches = [];
      this.runtime.findAt = 0;
      this.data.muzeDocumentsFindStatus = '';
      this.data.muzeDocumentsFindStepping = { disabled: '' };
      CSS.highlights?.delete('muze-document-search');
      CSS.highlights?.delete('muze-document-search-current');
      this.actions.muzeDocumentsThumbnailRows();
    },
    muzeDocumentsFindKeys(event) {
      if (event.isComposing) {
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        return this.runtime.host.run(() =>
          this.actions.muzeDocumentsShowMatch(event.shiftKey ? -1 : 1)
        );
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.commands.muzeDocumentsFindToggle.call(this);
      }
    },
    // The text range of a match on a drawn page, or null.
    muzeDocumentsMatchRange(match) {
      const layer = this.runtime.pdf?.views.get(match.page)?.layer;
      if (layer?.textContent.slice(match.start, match.end) !== match.quote) {
        return null;
      }
      const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let offset = 0;
      let began = false;
      let node;
      while ((node = walker.nextNode())) {
        if (!began && match.start <= offset + node.length) {
          range.setStart(node, match.start - offset);
          began = true;
        }
        if (began && match.end <= offset + node.length) {
          range.setEnd(node, match.end - offset);
          return range;
        }
        offset += node.length;
      }
      return null;
    }
  }
};
