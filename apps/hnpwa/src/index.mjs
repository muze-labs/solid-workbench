import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import { solidDialog, solidToast } from '@muze-labs/solid-design';
import { shell } from '@muze-labs/solid-app-ui';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import accountTemplate from './account-view.html?template' with { type: 'text' };
import hnpwaDataSource from './data.mjs?source';
import {
  HNPWA_API_BASE,
  HNPWA_SECTIONS,
  HNPWA_SITE_BASE,
  buildCommentTree,
  createHnpwaCache,
  fetchFeed,
  fetchItem,
  formatCachedTime,
  formatHnpwaRoute,
  parseHnpwaRoute,
  sectionInfo
} from './data.mjs';
import {
  muzeSolidHnpwaNavigation,
  muzeSolidHnpwaDetail,
  lifecycle
} from './features.mjs';
import sources from './features.mjs?entries';

const host = shell({
  acceptLaunch: true,
  toastMessages: true,
  templates: { account: accountTemplate }
});

const definition = {
  container: host.main,
  components: {
    solidDialog,
    solidToast,
    muzeSolidHnpwaNavigation,
    muzeSolidHnpwaDetail,
    lifecycle
  },
  data: {
    solidNotice: { title: '', text: '', visibility: { hidden: '' } },
    muzeSolidHnpwaLocation: { 'data-muze-solid-hnpwa-detail': null },
    muzeSolidHnpwaContext: 'top · page 1',
    muzeSolidHnpwaSections: [],
    muzeSolidHnpwaStories: [],
    muzeSolidHnpwaFeedNoticeState: { hidden: '' },
    muzeSolidHnpwaFeedNotice: '',
    muzeSolidHnpwaFeedErrorState: { hidden: '' },
    muzeSolidHnpwaFeedError: '',
    muzeSolidHnpwaFeedLoadingState: { hidden: '' },
    muzeSolidHnpwaFeedLoadingText: 'Loading stories…',
    muzeSolidHnpwaEmptyState: { hidden: '' },
    muzeSolidHnpwaEmptyTitle: '',
    muzeSolidHnpwaEmptyText: '',
    muzeSolidHnpwaSearchPanel: { hidden: '' },
    muzeSolidHnpwaSearchButton: { 'aria-expanded': 'false' },
    muzeSolidHnpwaSearchQuery: '',
    muzeSolidHnpwaSearchResults: '',
    muzeSolidHnpwaPrevPage: { href: null, 'aria-disabled': 'true' },
    muzeSolidHnpwaNextPage: { href: null, 'aria-disabled': 'true' },
    muzeSolidHnpwaDetailState: {
      'data-solid-current': null
    },
    muzeSolidHnpwaDetailContext: '',
    muzeSolidHnpwaDetailContextState: { 'aria-hidden': 'true' },
    muzeSolidHnpwaDetailTitle: '',
    muzeSolidHnpwaDetailTitleAttr: {},
    muzeSolidHnpwaDetailUrl: '',
    muzeSolidHnpwaDetailHnUrl: '',
    muzeSolidHnpwaArticleLink: { href: null, hidden: '' },
    muzeSolidHnpwaArticleMenuItem: { hidden: '' },
    muzeSolidHnpwaHnLink: { href: HNPWA_SITE_BASE },
    muzeSolidHnpwaStoryDomainState: { hidden: '' },
    muzeSolidHnpwaDetailMeta: '',
    muzeSolidHnpwaItemNoticeState: { hidden: '' },
    muzeSolidHnpwaItemNotice: '',
    muzeSolidHnpwaItemLoadingState: { hidden: '' },
    muzeSolidHnpwaItemLoadingText: 'Loading discussion…',
    muzeSolidHnpwaItemErrorState: { hidden: '' },
    muzeSolidHnpwaItemError: '',
    muzeSolidHnpwaReaderState: { hidden: '' },
    muzeSolidHnpwaItemContentState: { hidden: '' },
    muzeSolidHnpwaItemContentHtml: '',
    muzeSolidHnpwaCommentsHeading: 'comments',
    muzeSolidHnpwaCollapseAllButton: { hidden: '' },
    muzeSolidHnpwaCollapseAllLabel: 'Collapse all',
    muzeSolidHnpwaComments: [],
    muzeSolidHnpwaNoCommentsState: { hidden: '' }
  },
  api: {
    HNPWA_API_BASE,
    HNPWA_SECTIONS,
    HNPWA_SITE_BASE,
    buildCommentTree,
    createHnpwaCache,
    fetchFeed,
    fetchItem,
    formatCachedTime,
    formatHnpwaRoute,
    parseHnpwaRoute,
    sectionInfo
  },
  runtime: { host }
};

const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, sources);
host.inspectApp = ui;
ui.definition.modules = {
  hnpwaData: {
    sourceUrl: hnpwaDataSource,
    origin: 'apps/hnpwa/src/data.mjs',
    dependencies: ['@muze-labs/solid-app-data']
  }
};
simply.installEvents(ui);
await ui.actions.initialize();
ui.definition.instances = {
  account: host.view
};
window.solidHnpwa = { host, ui };
globalThis.muzeSolidHnpwaApp = ui;
