import '@muze-labs/solid-app-data/simply-runtime.mjs';

export const lifecycle = {
  actions: {
    async initialize() {
      this.runtime.apiBase = this.api.HNPWA_API_BASE;
      this.runtime.client = null;
      this.runtime.cache = this.api.createHnpwaCache();
      this.runtime.section = 'news';
      this.runtime.page = 1;
      this.runtime.hasNext = false;
      this.runtime.feedLoaded = false;
      this.runtime.feedLoading = false;
      this.runtime.feedError = '';
      this.runtime.feedRequest = 0;
      this.runtime.itemRequest = 0;
      this.runtime.selectedItemId = '';
      this.runtime.lastSelectedItemId = '';
      this.runtime.currentItem = null;
      this.runtime.collapsedComments = new Set();
      this.runtime.focusDetail = false;
      this.runtime.focusList = false;

      this.actions.muzeSolidHnpwaInitializeList();
      this.actions.muzeSolidHnpwaRenderSections();
      this.actions.muzeSolidHnpwaRenderPaging();
      this.runtime.host.manage({});
      this.eventBindings.start();

      const initial = this.api.parseHnpwaRoute(location.hash);
      this.runtime.initialLoad = this.actions.muzeSolidHnpwaApplyRoute(
        initial,
        { focusDetail: false }
      );
    },
    cleanup() {
      simply.destroy(this.runtime.storiesEffect);
      this.runtime.storiesModel?.destroy();
    }
  }
};
