import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import '@muze-labs/solid-app-data/simply-runtime.mjs';
import styles from './hnpwa-navigation.css' with { type: 'text' };
import listTemplate from '../list.html' with { type: 'text' };
import barTemplate from '../list-bar.html' with { type: 'text' };

export const muzeSolidHnpwaNavigation = {
  styles: {
    'muze-solid-hnpwa-navigation': styles
  },
  templates: {
    'muze-solid-hnpwa-list': listTemplate,
    'muze-solid-hnpwa-bar': barTemplate
  },
  events: {
    muzeSolidHnpwaRouteClick: {
      target() {
        return this.container;
      },
      type: 'click',
      action: 'muzeSolidHnpwaFollowLink'
    },
    muzeSolidHnpwaHashChange: {
      target: 'window',
      type: 'hashchange',
      action: 'muzeSolidHnpwaReadRoute'
    },
    muzeSolidHnpwaPopState: {
      target: 'window',
      type: 'popstate',
      action: 'muzeSolidHnpwaReadRoute'
    }
  },
  commands: {
    muzeSolidHnpwaSearch(input) {
      if (this.data.muzeSolidHnpwaSearchPanel.hidden !== null) {
        return;
      }
      this.actions.muzeSolidHnpwaSetSearch(input.value);
    },
    async muzeSolidHnpwaToggleSearch(button) {
      const open = this.data.muzeSolidHnpwaSearchPanel.hidden !== null;
      this.data.muzeSolidHnpwaSearchPanel = { hidden: open ? null : '' };
      this.data.muzeSolidHnpwaSearchButton = {
        'aria-expanded': String(open)
      };
      if (open) {
        await this.binding.whenIdle();
        this.container.querySelector('.solid-search-input')?.focus();
      }
      else {
        const input = this.container.querySelector('.solid-search-input');
        if (input) {
          input.value = '';
        }
        this.actions.muzeSolidHnpwaSetSearch('');
        await this.binding.whenIdle();
        button?.focus();
      }
    },
    muzeSolidHnpwaRefreshFeed() {
      return this.actions.muzeSolidHnpwaLoadFeed(
        this.runtime.section,
        this.runtime.page,
        { force: true }
      );
    }
  },
  actions: {
    muzeSolidHnpwaInitializeList() {
      const owner = this;
      const model = simply.model({
        data: [],
        options: {
          query: '',
          selected: '',
          section: 'news',
          page: 1
        }
      });
      model.addEffect(function (input) {
        return simply.effect(() => {
          const query = this.state.options.query;
          const selected = this.state.options.selected;
          const section = this.state.options.section;
          const page = this.state.options.page;
          let rows = jaqt.from(input.current);
          if (query) {
            rows = rows.where((story) => story.searchText.includes(query));
          }
          return rows
            .select((story) =>
              owner.actions.muzeSolidHnpwaStoryRow(
                story,
                section,
                page,
                selected
              )
            )
            .toArray();
        });
      });
      this.runtime.storiesModel = model;
      this.runtime.storiesEffect = simply.effect(() => {
        const rows = model.view.current;
        const query = model.state.options.query;
        this.data.muzeSolidHnpwaStories = rows;
        const total = model.state.data.length;
        const count = rows.length;
        this.data.muzeSolidHnpwaSearchResults = query
          ? count + (count === 1 ? ' matching story' : ' matching stories')
          : '';
        const showEmpty =
          !this.runtime.feedLoading && !this.runtime.feedError && count === 0;
        this.data.muzeSolidHnpwaEmptyState = { hidden: showEmpty ? null : '' };
        if (showEmpty) {
          if (query && total > 0) {
            this.data.muzeSolidHnpwaEmptyTitle = 'no matching stories';
            this.data.muzeSolidHnpwaEmptyText =
              'Filter looks in titles, domains and authors on this page. Clear the search box to see all stories.';
          }
          else {
            this.data.muzeSolidHnpwaEmptyTitle = 'no stories on this page';
            this.data.muzeSolidHnpwaEmptyText =
              'Switch feeds or go back to page 1.';
          }
        }
      });
    },
    muzeSolidHnpwaStoryRow(story, section, page, selected) {
      return {
        id: story.id,
        rank: String(story.rank),
        title: story.title,
        note: story.note,
        link: {
          href: this.api.formatHnpwaRoute({ section, page, item: story.id }),
          'aria-current': selected === story.id ? 'true' : null,
          title: story.title
        }
      };
    },
    muzeSolidHnpwaRenderSections() {
      const current = this.runtime.section;
      this.data.muzeSolidHnpwaSections = this.api.HNPWA_SECTIONS.map(
        (section) => ({
          id: section.id,
          label: section.label,
          link: {
            href: this.api.formatHnpwaRoute({ section: section.id, page: 1 }),
            'aria-selected': section.id === current ? 'true' : 'false',
            'aria-current': section.id === current ? 'page' : null
          }
        })
      );
    },
    muzeSolidHnpwaRenderPaging() {
      const section = this.runtime.section;
      const page = this.runtime.page;
      const hasPrev = page > 1;
      const hasNext = Boolean(this.runtime.hasNext);
      this.data.muzeSolidHnpwaPrevPage = {
        href: hasPrev
          ? this.api.formatHnpwaRoute({ section, page: page - 1 })
          : null,
        'aria-disabled': hasPrev ? null : 'true'
      };
      this.data.muzeSolidHnpwaNextPage = {
        href: hasNext
          ? this.api.formatHnpwaRoute({ section, page: page + 1 })
          : null,
        'aria-disabled': hasNext ? null : 'true'
      };
    },
    muzeSolidHnpwaSetSearch(query) {
      this.data.muzeSolidHnpwaSearchQuery = query;
      this.runtime.storiesModel.state.options.query = query
        .trim()
        .toLowerCase();
    },
    muzeSolidHnpwaFollowLink(event) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link = event.target?.closest?.('a[data-muze-solid-hnpwa-route]');
      if (!link || link.getAttribute('aria-disabled') === 'true') {
        if (link?.getAttribute('aria-disabled') === 'true') {
          event.preventDefault();
        }
        return;
      }
      const href = link.getAttribute('href') || '';
      if (!href.startsWith('#')) {
        return;
      }
      event.preventDefault();
      const target = this.api.parseHnpwaRoute(href);
      const previousWasList = Boolean(
        link.closest('.muze-solid-hnpwa-stories') &&
          !this.runtime.selectedItemId
      );
      this.actions.muzeSolidHnpwaNavigate(target, { previousWasList });
    },
    muzeSolidHnpwaNavigate(
      route,
      { previousWasList = false, replace = false, focusList = false } = {}
    ) {
      const hash = this.api.formatHnpwaRoute(route);
      if (location.hash !== hash) {
        const nextUrl = new URL(location.href);
        nextUrl.hash = hash;
        const state = previousWasList
          ? { muzeSolidHnpwaPreviousWasList: true }
          : null;
        if (replace) {
          history.replaceState(state, '', nextUrl);
        }
        else {
          history.pushState(state, '', nextUrl);
        }
      }
      return this.actions.muzeSolidHnpwaApplyRoute(route, {
        focusDetail: Boolean(route.item),
        focusList
      });
    },
    muzeSolidHnpwaReadRoute() {
      const route = this.api.parseHnpwaRoute(location.hash);
      const key = `${route.section}|${route.page}|${route.item}`;
      if (key === this.runtime.routeKey) {
        return;
      }
      return this.actions.muzeSolidHnpwaApplyRoute(route, {
        focusDetail: Boolean(route.item),
        focusList: !route.item
      });
    },
    async muzeSolidHnpwaApplyRoute(
      route,
      { focusDetail = false, focusList = false } = {}
    ) {
      this.runtime.routeKey = `${route.section}|${route.page}|${route.item}`;
      const sectionOrPageChanged =
        route.section !== this.runtime.section ||
        route.page !== this.runtime.page;
      const feedChanged =
        sectionOrPageChanged ||
        (!this.runtime.feedLoaded && !this.runtime.feedLoading);
      this.runtime.section = route.section;
      this.runtime.page = route.page;
      this.runtime.storiesModel.state.options.section = route.section;
      this.runtime.storiesModel.state.options.page = route.page;
      if (route.item || feedChanged) {
        this.runtime.storiesModel.state.options.selected = route.item;
      }
      this.actions.muzeSolidHnpwaRenderSections();
      if (sectionOrPageChanged) {
        this.runtime.listScrollTop = 0;
      }
      if (feedChanged) {
        this.actions.muzeSolidHnpwaSetSearch('');
      }
      const tasks = [];
      if (feedChanged) {
        tasks.push(
          this.actions.muzeSolidHnpwaLoadFeed(route.section, route.page, {
            resetScroll: sectionOrPageChanged
          })
        );
      }
      if (route.item) {
        tasks.push(
          this.actions.muzeSolidHnpwaOpenItem(route.item, { focusDetail })
        );
      }
      else {
        this.actions.muzeSolidHnpwaCloseDetail({ focusList });
      }
      await Promise.all(tasks);
    },
    async muzeSolidHnpwaLoadFeed(
      section,
      page,
      { force = false, resetScroll = false } = {}
    ) {
      const request = ++this.runtime.feedRequest;
      const info = this.api.sectionInfo(section);
      this.runtime.feedLoading = true;
      this.runtime.feedError = '';
      this.data.muzeSolidHnpwaContext = info.label + ' · page ' + page;
      this.data.muzeSolidHnpwaFeedErrorState = { hidden: '' };
      this.data.muzeSolidHnpwaFeedNoticeState = { hidden: '' };
      this.data.muzeSolidHnpwaFeedLoadingText =
        'Loading ' + info.title.toLowerCase() + '…';
      const cached = !force ? this.runtime.cache?.getFeed(section, page) : null;
      if (cached && Array.isArray(cached.data)) {
        this.runtime.storiesModel.state.data = cached.data;
        this.runtime.hasNext =
          page < info.maxPages && cached.data.length >= 25;
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: '' };
      }
      else {
        this.runtime.storiesModel.state.data = [];
        this.runtime.hasNext = false;
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: null };
      }
      this.actions.muzeSolidHnpwaRenderPaging();
      try {
        const result = await this.api.fetchFeed(section, page, {
          apiBase: this.runtime.apiBase,
          client: this.runtime.client,
          cache: this.runtime.cache
        });
        if (request !== this.runtime.feedRequest) {
          return;
        }
        this.runtime.feedLoaded = true;
        this.runtime.feedLoading = false;
        this.runtime.hasNext = result.hasNext;
        this.runtime.storiesModel.state.data = result.stories;
        this.actions.muzeSolidHnpwaRenderPaging();
        await this.binding.whenIdle();
        if (request !== this.runtime.feedRequest) {
          return;
        }
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: '' };
        if (result.source === 'cache') {
          this.data.muzeSolidHnpwaContext =
            info.label + ' · page ' + page + ' · cached';
          this.data.muzeSolidHnpwaFeedNotice =
            'Offline — showing cached ' +
            info.title.toLowerCase() +
            ' saved at ' +
            this.api.formatCachedTime(result.savedAt) +
            '.';
          this.data.muzeSolidHnpwaFeedNoticeState = { hidden: null };
        }
        else {
          this.data.muzeSolidHnpwaContext = info.label + ' · page ' + page;
        }
        if (resetScroll) {
          const listPane = this.container.querySelector(
            '.muze-solid-hnpwa-list-pane'
          );
          if (listPane) {
            listPane.scrollTop = 0;
          }
        }
      }
      catch (error) {
        if (request !== this.runtime.feedRequest) {
          return;
        }
        this.runtime.feedLoaded = false;
        this.runtime.feedLoading = false;
        this.runtime.feedError = error.message;
        this.runtime.storiesModel.state.data = [];
        this.data.muzeSolidHnpwaFeedLoadingState = { hidden: '' };
        this.data.muzeSolidHnpwaFeedError = error.message;
        this.data.muzeSolidHnpwaFeedErrorState = { hidden: null };
        this.actions.muzeSolidHnpwaRenderPaging();
      }
    }
  }
};
