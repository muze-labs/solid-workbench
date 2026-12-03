import detailTemplate from '../detail.html?template' with { type: 'text' };
import detailHeadTemplate from '../detail-head.html' with { type: 'text' };
import styles from './hnpwa-detail.css' with { type: 'text' };

export const muzeSolidHnpwaDetail = {
  templates: {
    'muze-solid-hnpwa-detail': detailTemplate,
    'muze-solid-hnpwa-detail-head': detailHeadTemplate
  },
  styles: {
    'muze-solid-hnpwa-detail': styles
  },
  events: {
    muzeSolidHnpwaDetailFocus: {
      subscribe(notify) {
        const observer = new MutationObserver(notify);
        observer.observe(this.container, {
          subtree: true,
          attributes: true,
          attributeFilter: [
            'data-solid-current',
            'data-muze-solid-hnpwa-detail'
          ]
        });
        return () => observer.disconnect();
      },
      action: 'muzeSolidHnpwaApplyFocus'
    },
    muzeSolidHnpwaCommentToggle: {
      subscribe(notify) {
        const container = this.container;
        const listener = (event) => {
          if (event.target?.matches?.('details.solid-comment')) {
            notify(event);
          }
        };
        container.addEventListener('toggle', listener, true);
        return () => container.removeEventListener('toggle', listener, true);
      },
      action: 'muzeSolidHnpwaSyncCollapseAllLabel'
    }
  },
  commands: {
    muzeSolidHnpwaBack(button) {
      button?.closest?.('[popover]')?.hidePopover();
      const route = this.api.parseHnpwaRoute(location.hash);
      if (route.item) {
        if (history.state?.muzeSolidHnpwaPreviousWasList) {
          history.back();
          return;
        }
        this.actions.muzeSolidHnpwaNavigate(
          { section: route.section, page: route.page, item: '' },
          { replace: true, focusList: true }
        );
        return;
      }
      this.actions.muzeSolidHnpwaCloseDetail({ focusList: true });
    },
    muzeSolidHnpwaRefreshItem(button) {
      button?.closest?.('[popover]')?.hidePopover();
      if (this.runtime.selectedItemId) {
        return this.actions.muzeSolidHnpwaOpenItem(
          this.runtime.selectedItemId,
          { focusDetail: false }
        );
      }
    },
    muzeSolidHnpwaCopyLink(button, url) {
      button?.closest?.('[popover]')?.hidePopover();
      return this.actions.muzeSolidHnpwaCopyAddress(url);
    },
    muzeSolidHnpwaToggleAllComments() {
      const topComments = this.actions.muzeSolidHnpwaTopCommentDetails();
      if (!topComments.length) {
        return;
      }
      const shouldOpen = topComments.every((detail) => !detail.open);
      for (const detail of topComments) {
        detail.open = shouldOpen;
      }
      this.actions.muzeSolidHnpwaSyncCollapseAllLabel();
    }
  },
  actions: {
    async muzeSolidHnpwaCopyAddress(url) {
      if (!url) {
        return;
      }
      try {
        await navigator.clipboard.writeText(url);
        this.runtime.host.notify(url, { title: 'Link copied' });
      }
      catch {
        window.prompt('Copy this link', url);
      }
    },
    muzeSolidHnpwaApplyFocus() {
      if (this.runtime.focusList) {
        const selected =
          this.container.querySelector(
            '.muze-solid-hnpwa-row[aria-current="true"]'
          ) ||
          this.container.querySelector(
            '.muze-solid-hnpwa-row[href*="item=' +
              this.runtime.lastSelectedItemId +
              '"]'
          ) ||
          this.container.querySelector('.muze-solid-hnpwa-row');
        if (selected?.checkVisibility()) {
          this.runtime.focusList = false;
          selected.focus({ preventScroll: true });
        }
        return;
      }
      if (!this.runtime.focusDetail) {
        return;
      }
      const heading = this.container.querySelector(
        '.muze-solid-hnpwa-detail-title'
      );
      if (heading?.getClientRects().length && !heading.closest('[hidden]')) {
        this.runtime.focusDetail = false;
        heading.focus({ preventScroll: true });
      }
    },
    async muzeSolidHnpwaCloseDetail({ focusList = false } = {}) {
      this.runtime.itemRequest += 1;
      if (this.runtime.selectedItemId) {
        this.runtime.lastSelectedItemId = this.runtime.selectedItemId;
      }
      const listPane = this.container.querySelector(
        '.muze-solid-hnpwa-list-pane'
      );
      const wasHidden = Boolean(listPane && !listPane.checkVisibility());
      this.runtime.selectedItemId = '';
      this.runtime.currentItem = null;
      this.data.muzeSolidHnpwaLocation = {
        'data-muze-solid-hnpwa-detail': null
      };
      this.data.muzeSolidHnpwaDetailState = {
        'data-solid-current': null
      };
      document.title = 'Hacker News';
      this.runtime.focusDetail = false;
      this.runtime.focusList = focusList;
      if (wasHidden || focusList) {
        await this.binding.whenIdle();
        if (wasHidden && listPane && listPane.checkVisibility()) {
          listPane.scrollTop = this.runtime.listScrollTop;
        }
        if (focusList) {
          this.actions.muzeSolidHnpwaApplyFocus();
        }
      }
    },
    muzeSolidHnpwaApplyStoryHeader(story) {
      const title = story?.title || 'Story #' + this.runtime.selectedItemId;
      const context =
        story?.domain ||
        this.api.sectionInfo(this.runtime.section).title;
      const externalUrl = story?.url || '';
      const hnUrl =
        story?.hnUrl ||
        this.api.HNPWA_SITE_BASE + '/item?id=' + this.runtime.selectedItemId;
      this.data.muzeSolidHnpwaDetailTitle = title;
      this.data.muzeSolidHnpwaDetailTitleAttr = { title };
      this.data.muzeSolidHnpwaDetailContext = context;
      this.data.muzeSolidHnpwaDetailContextState = {
        'aria-hidden': context ? null : 'true'
      };
      this.data.muzeSolidHnpwaDetailUrl = externalUrl;
      this.data.muzeSolidHnpwaDetailHnUrl = hnUrl;
      this.data.muzeSolidHnpwaArticleLink = {
        href: externalUrl || null,
        hidden: externalUrl ? null : ''
      };
      this.data.muzeSolidHnpwaArticleMenuItem = {
        hidden: externalUrl ? null : ''
      };
      this.data.muzeSolidHnpwaHnLink = { href: hnUrl };
      this.data.muzeSolidHnpwaStoryDomainState = {
        hidden: externalUrl ? null : ''
      };
      this.data.muzeSolidHnpwaDetailMeta = story?.meta || '';
      document.title = title + ' · Hacker News';
    },
    muzeSolidHnpwaTopCommentDetails() {
      const rootList = this.container.querySelector(
        '.muze-solid-hnpwa-comments'
      );
      if (!rootList) {
        return [];
      }
      return Array.from(rootList.children)
        .map((item) => item.querySelector(':scope > details.solid-comment'))
        .filter(Boolean);
    },
    muzeSolidHnpwaSyncCollapseAllLabel() {
      const topComments = this.actions.muzeSolidHnpwaTopCommentDetails();
      const allCollapsed =
        topComments.length > 0 &&
        topComments.every((detail) => !detail.open);
      this.data.muzeSolidHnpwaCollapseAllLabel = allCollapsed
        ? 'Expand all'
        : 'Collapse all';
    },
    muzeSolidHnpwaRenderComments() {
      const item = this.runtime.currentItem;
      const tree = this.api.buildCommentTree(item?.comments || []);
      this.data.muzeSolidHnpwaComments = tree;
      const total = item?.commentsCount ?? tree.length;
      this.data.muzeSolidHnpwaCommentsHeading =
        total === 1 ? '1 comment' : total + ' comments';
      this.data.muzeSolidHnpwaNoCommentsState = {
        hidden: tree.length ? '' : null
      };
      this.data.muzeSolidHnpwaCollapseAllButton = {
        hidden: tree.length ? null : ''
      };
      this.data.muzeSolidHnpwaCollapseAllLabel = 'Collapse all';
    },
    async muzeSolidHnpwaOpenItem(id, { focusDetail = false } = {}) {
      const request = ++this.runtime.itemRequest;
      const listPane = this.container.querySelector(
        '.muze-solid-hnpwa-list-pane'
      );
      if (listPane && listPane.checkVisibility()) {
        this.runtime.listScrollTop = listPane.scrollTop;
      }
      this.runtime.selectedItemId = id;
      this.runtime.lastSelectedItemId = id;
      this.runtime.storiesModel.state.options.selected = id;
      this.data.muzeSolidHnpwaLocation = {
        'data-muze-solid-hnpwa-detail': ''
      };
      this.data.muzeSolidHnpwaDetailState = {
        'data-solid-current': ''
      };
      const preview = this.runtime.storiesModel.state.data.find(
        (story) => story.id === id
      );
      this.actions.muzeSolidHnpwaApplyStoryHeader(preview || { id });
      this.data.muzeSolidHnpwaItemNoticeState = { hidden: '' };
      this.data.muzeSolidHnpwaItemErrorState = { hidden: '' };
      this.data.muzeSolidHnpwaReaderState = { hidden: '' };
      this.data.muzeSolidHnpwaItemLoadingText = 'Loading discussion…';
      this.data.muzeSolidHnpwaItemLoadingState = { hidden: null };
      this.data.muzeSolidHnpwaItemContentHtml = '';
      this.data.muzeSolidHnpwaItemContentState = { hidden: '' };
      this.data.muzeSolidHnpwaComments = [];
      const detailPane = this.container.querySelector(
        '.muze-solid-hnpwa-detail'
      );
      if (detailPane) {
        detailPane.scrollTop = 0;
      }
      this.runtime.focusList = false;
      this.runtime.focusDetail = focusDetail;
      if (focusDetail) {
        this.actions.muzeSolidHnpwaApplyFocus();
      }

      try {
        const result = await this.api.fetchItem(id, {
          apiBase: this.runtime.apiBase,
          client: this.runtime.client,
          cache: this.runtime.cache
        });
        if (request !== this.runtime.itemRequest) {
          return;
        }
        this.runtime.currentItem = result.item;
        this.actions.muzeSolidHnpwaApplyStoryHeader(result.item);
        this.data.muzeSolidHnpwaItemContentHtml = result.item.contentHtml;
        this.data.muzeSolidHnpwaItemContentState = {
          hidden: result.item.contentHtml ? null : ''
        };
        if (result.source === 'cache') {
          this.data.muzeSolidHnpwaItemNotice =
            'Offline — showing cached discussion saved at ' +
            this.api.formatCachedTime(result.savedAt) +
            '.';
          this.data.muzeSolidHnpwaItemNoticeState = { hidden: null };
        }
        this.actions.muzeSolidHnpwaRenderComments();
        await this.binding.whenIdle();
        if (request !== this.runtime.itemRequest) {
          return;
        }
        this.data.muzeSolidHnpwaReaderState = { hidden: null };
        this.data.muzeSolidHnpwaItemLoadingState = { hidden: '' };
      }
      catch (error) {
        if (request !== this.runtime.itemRequest) {
          return;
        }
        this.runtime.currentItem = null;
        this.data.muzeSolidHnpwaItemLoadingState = { hidden: '' };
        this.data.muzeSolidHnpwaItemError = error.message;
        this.data.muzeSolidHnpwaItemErrorState = { hidden: null };
      }
    }
  }
};
