import { s as solidListDetails } from './ui.js';

var template = "<div style=\"display:contents\"><div\n  class=\"solid-list-details muze-solid-collection-browser-layout\"\n  data-simply-field=\"muzeSolidCollectionAppearance\"\n  data-simply-transform=\"attributes\"\n  data-simply-attributes=\"data-layout\"\n>\n  <nav\n    class=\"ds-panels-pane ds-panels-list swb-list-pane muze-solid-collection-browser-categories\"\n    aria-label=\"Categories\"\n  >\n    <ul\n      class=\"muze-solid-collection-browser-entries\"\n      data-simply-list=\"muzeSolidCollectionCategories\"\n    >\n      <template\n        ><li>\n          <a\n            class=\"solid-list-row solid-list-state\"\n            data-simply-command=\"muzeSolidCollectionCategory\"\n            data-simply-value=\":value.id\"\n            data-simply-field=\"attributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href,aria-current,data-muze-solid-collection-category\"\n          >\n            <span\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a></li\n      ></template>\n    </ul>\n  </nav>\n  <section\n    class=\"ds-panels-pane ds-panels-details swb-list-pane muze-solid-collection-browser-details\"\n    aria-labelledby=\"muze-solid-collection-browser-heading\"\n  >\n    <h2\n      id=\"muze-solid-collection-browser-heading\"\n      class=\"muze-solid-collection-browser-heading\"\n      data-simply-field=\"muzeSolidCollectionCategoryTitle\"\n      data-simply-transform=\"escape_html\"\n    ></h2>\n    <ul\n      class=\"muze-solid-collection-browser-entries\"\n      data-simply-list=\"muzeSolidCollectionEntries\"\n    >\n      <template\n        ><li class=\"muze-solid-collection-browser-item\">\n          <a\n            class=\"solid-tool muze-solid-collection-browser-link\"\n            data-simply-command=\"muzeSolidCollectionChoose\"\n            data-simply-value=\":value.id\"\n            data-simply-field=\"linkAttributes\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"href,data-muze-solid-collection-entry,aria-label\"\n          >\n            <svg\n              class=\"ds-icon ds-icon-feather muze-solid-collection-browser-new-icon\"\n              aria-hidden=\"true\"\n              data-simply-field=\"iconAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <use href=\"../assets/feather-icons.svg#plus\"></use>\n            </svg>\n            <span\n              class=\"muze-solid-collection-browser-preview\"\n              aria-hidden=\"true\"\n              data-simply-field=\"previewVisibility\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden\"\n            >\n              <img\n                class=\"muze-solid-collection-browser-preview-image\"\n                alt=\"\"\n                data-simply-field=\"previewImage\"\n                data-simply-transform=\"attributes\"\n                data-simply-attributes=\"src hidden\"\n              />\n              <span\n                class=\"muze-solid-collection-browser-preview-title\"\n                data-simply-field=\"previewTitle\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n              <span\n                class=\"muze-solid-collection-browser-preview-body\"\n                data-simply-field=\"previewBody\"\n                data-simply-transform=\"escape_html\"\n              ></span>\n            </span>\n            <span\n              class=\"muze-solid-collection-browser-local-status\"\n              role=\"img\"\n              hidden\n              data-simply-field=\"localStatusAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"hidden title aria-label\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use\n                  data-simply-field=\"localStatusIcon\"\n                  data-simply-transform=\"attributes\"\n                  data-simply-attributes=\"href\"\n                ></use>\n              </svg>\n            </span>\n            <span\n              class=\"muze-solid-collection-browser-title\"\n              data-simply-field=\"title\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n            <span\n              class=\"muze-solid-collection-browser-detail\"\n              data-simply-field=\"detail\"\n              data-simply-transform=\"escape_html\"\n            ></span>\n          </a>\n          <div\n            class=\"muze-solid-collection-browser-overlay\"\n            hidden\n            data-simply-field=\"entryActionVisibility\"\n            data-simply-transform=\"attributes\"\n            data-simply-attributes=\"hidden\"\n          >\n            <button\n              type=\"button\"\n              class=\"solid-tool muze-solid-collection-browser-delete\"\n              data-simply-command=\"muzeSolidCollectionEntryAction\"\n              data-simply-value=\":value.id\"\n              data-simply-field=\"entryActionAttributes\"\n              data-simply-transform=\"attributes\"\n              data-simply-attributes=\"aria-label title disabled\"\n            >\n              <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n                <use href=\"../assets/feather-icons.svg#trash-2\"></use>\n              </svg>\n            </button>\n          </div></li\n      ></template>\n    </ul>\n  </section>\n</div>\n</div>";

var styles = "@layer component {\n  .muze-solid-collection-browser-layout {\n    flex: 1;\n    min-block-size: 0;\n    min-inline-size: 0;\n  }\n  .muze-solid-collection-browser-link {\n    display: flex;\n    align-items: center;\n    justify-content: start;\n    gap: 6px;\n    padding: 10px;\n    font-size: 0.8125rem;\n    text-decoration: none;\n    white-space: normal;\n    color: inherit;\n    overflow-wrap: anywhere;\n  }\n  .muze-solid-collection-browser-entries {\n    padding: 0;\n    margin: 0;\n    list-style: none;\n  }\n}\n\n@layer component {\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    .muze-solid-collection-browser-details\n    > .muze-solid-collection-browser-entries {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr);\n    gap: 16px;\n    padding: 12px;\n  }\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    .muze-solid-collection-browser-details\n    > .muze-solid-collection-browser-entries\n    .muze-solid-collection-browser-link {\n    display: flex;\n    flex-direction: column;\n    align-items: stretch;\n    flex: 1;\n    box-sizing: border-box;\n    padding: 8px;\n    border: 0;\n  }\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    .muze-solid-collection-browser-details\n    > .muze-solid-collection-browser-entries\n    .muze-solid-collection-browser-new-icon {\n    display: none;\n  }\n  .muze-solid-collection-browser-preview {\n    display: flex;\n    flex-direction: column;\n    justify-content: center;\n    align-items: center;\n    position: relative;\n    aspect-ratio: 16 / 9;\n    container-type: inline-size;\n    overflow: hidden;\n    background: #243b53;\n    color: white;\n  }\n  .muze-solid-collection-browser-preview[hidden] {\n    display: none;\n  }\n  .muze-solid-collection-browser-preview-image {\n    position: absolute;\n    inset: 0;\n    inline-size: 100%;\n    block-size: 100%;\n    object-fit: cover;\n  }\n  .muze-solid-collection-browser-preview-title,\n  .muze-solid-collection-browser-preview-body {\n    z-index: 1;\n    max-inline-size: 84%;\n    white-space: pre-wrap;\n    overflow-wrap: anywhere;\n    text-align: center;\n    text-shadow: 0 1px 3px #0009;\n  }\n  .muze-solid-collection-browser-preview-title {\n    font: 500 5cqw / 1.25 system-ui;\n  }\n  .muze-solid-collection-browser-preview-body {\n    font: 400 3cqw / 1.25 system-ui;\n  }\n  @media (min-width: 720px) {\n    .muze-solid-collection-browser-layout[data-layout='cards']\n      .muze-solid-collection-browser-details\n      > .muze-solid-collection-browser-entries {\n      grid-template-columns: repeat(2, minmax(0, 1fr));\n    }\n  }\n}\n\n@layer component {\n  .muze-solid-collection-browser-detail:empty {\n    display: none;\n  }\n  .muze-solid-collection-browser-detail {\n    font-size: 0.75rem;\n  }\n}\n\n@layer component {\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    .muze-solid-collection-browser-item {\n    display: flex;\n    flex-direction: column;\n    position: relative;\n    min-inline-size: 0;\n    border: 1px solid currentColor;\n  }\n  .muze-solid-collection-browser-overlay {\n    position: absolute;\n    inset-block-start: 16px;\n    inset-inline-end: 16px;\n    z-index: 2;\n    opacity: 0;\n    pointer-events: none;\n  }\n  .muze-solid-collection-browser-item:hover\n    .muze-solid-collection-browser-overlay,\n  .muze-solid-collection-browser-item:focus-within\n    .muze-solid-collection-browser-overlay {\n    opacity: 1;\n    pointer-events: auto;\n  }\n  .muze-solid-collection-browser-delete,\n  .muze-solid-collection-browser-local-status {\n    background: var(--muze-solid-collection-overlay-surface, Canvas);\n    color: var(--muze-solid-collection-overlay-color, CanvasText);\n    border: 1px solid currentColor;\n    box-sizing: border-box;\n    display: grid;\n    place-items: center;\n  }\n  .muze-solid-collection-browser-delete {\n    inline-size: 44px;\n    block-size: 44px;\n    padding: 10px;\n  }\n  .muze-solid-collection-browser-local-status {\n    position: absolute;\n    inset-block-start: 16px;\n    inset-inline-start: 16px;\n    inline-size: 32px;\n    block-size: 32px;\n    z-index: 2;\n  }\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    .muze-solid-collection-browser-title {\n    overflow: hidden;\n    white-space: nowrap;\n    text-overflow: ellipsis;\n  }\n  .muze-solid-collection-browser-overlay[hidden],\n  .muze-solid-collection-browser-local-status[hidden] {\n    display: none;\n  }\n  @media (hover: none), (pointer: coarse) {\n    .muze-solid-collection-browser-overlay {\n      opacity: 1;\n      pointer-events: auto;\n    }\n  }\n}\n\n@layer component {\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    .muze-solid-collection-browser-item:has(\n      [data-muze-solid-collection-entry='new']\n    ) {\n    border-style: dotted;\n  }\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    [data-muze-solid-collection-entry='new'] {\n    justify-content: center;\n  }\n  [data-muze-solid-collection-entry='new']\n    .muze-solid-collection-browser-preview {\n    flex-direction: row;\n    gap: 12px;\n    background: transparent;\n    color: inherit;\n  }\n  [data-muze-solid-collection-entry='new']\n    .muze-solid-collection-browser-preview-title {\n    font: 400 2.5rem / 1 system-ui;\n    text-shadow: none;\n  }\n  [data-muze-solid-collection-entry='new']\n    .muze-solid-collection-browser-preview-body {\n    font: inherit;\n    text-shadow: none;\n  }\n  .muze-solid-collection-browser-layout[data-layout='cards']\n    [data-muze-solid-collection-entry='new']\n    .muze-solid-collection-browser-title {\n    display: none;\n  }\n}\n";

const muzeSolidCollectionBrowser = {
  templates: { 'muze-solid-collection-browser': template },
  styles: { 'muze-solid-collection-browser': styles },
  components: { solidListDetails },
  commands: {
    muzeSolidCollectionChoose(element, id) {
      const host = this.api.muzeSolidCollectionBrowser;
      return this.commands.call(
        id === 'new' ? host.create : host.select,
        element,
        id
      );
    },
    muzeSolidCollectionEntryAction(element, id) {
      const action = this.api.muzeSolidCollectionBrowser.entryAction;
      if (action) {
        return this.commands.call(action, element, id);
      }
    },
    muzeSolidCollectionCategory(_element, id, event) {
      this.runtime.muzeSolidCollectionBrowser.entries.state.options.group = id;
      const host = this.api.muzeSolidCollectionBrowser;
      this.actions[host.project]();
      this.actions[host.route]();
      if (event?.detail > 0) {
        requestAnimationFrame(() =>
          this.container
            .querySelector('.muze-solid-collection-browser-details')
            .scrollIntoView({ block: 'nearest' })
        );
      }
    }
  },
  actions: {
    muzeSolidCollectionInitialize() {
      const browser = (this.runtime.muzeSolidCollectionBrowser ||= {});
      this.data.muzeSolidCollectionAppearance = {
        'data-layout': this.api.muzeSolidCollectionBrowser.cards
          ? 'cards'
          : 'list'
      };
      if (!browser.entries) {
        const projection = simply.model({
          data: [],
          options: { search: '', group: '' }
        });
        projection.addEffect(function (input) {
          return simply.effect(() => {
            const search = this.state.options.search.toLocaleLowerCase();
            const group = this.state.options.group;
            return input.current
              .filter(
                (entry) =>
                  !entry.deleted &&
                  (!group || entry.groups.includes(group)) &&
                  entry.title.toLocaleLowerCase().includes(search)
              )
              .sort((a, b) => a.title.localeCompare(b.title));
          });
        });
        browser.entries = projection;
        simply.effect(() => {
          this.data.muzeSolidCollectionManagementEntries =
            projection.view.current.filter(
              (entry) => entry.management !== false
            );
          const category = projection.state.options.group;
          const entries = projection.view.current.map((entry) => ({
            previewVisibility: { hidden: '' },
            previewImage: { hidden: '', src: null },
            previewTitle: '',
            previewBody: '',
            detail: '',
            localStatusAttributes: { hidden: '' },
            localStatusIcon: { href: null },
            entryActionVisibility: { hidden: '' },
            entryActionLabel: '',
            entryActionAttributes: {},
            ...entry,
            iconAttributes: { hidden: '' },
            linkAttributes: {
              href: this.actions[this.api.muzeSolidCollectionBrowser.link](
                entry.document,
                false,
                category
              ),
              'data-muze-solid-collection-entry': entry.id
            }
          }));
          const creationEntry = {
            id: 'new',
            title: this.api.muzeSolidCollectionBrowser.newLabel,
            previewVisibility: {
              hidden: this.api.muzeSolidCollectionBrowser.cards ? null : ''
            },
            previewImage: { hidden: '', src: null },
            previewTitle: this.api.muzeSolidCollectionBrowser.cards ? '+' : '',
            previewBody: this.api.muzeSolidCollectionBrowser.cards
              ? this.api.muzeSolidCollectionBrowser.newLabel
              : '',
            detail: '',
            localStatusAttributes: { hidden: '' },
            localStatusIcon: { href: null },
            entryActionVisibility: { hidden: '' },
            entryActionLabel: '',
            entryActionAttributes: {},
            iconAttributes: { hidden: null },
            linkAttributes: {
              href: this.actions[this.api.muzeSolidCollectionBrowser.link](
                '',
                true,
                category
              ),
              'data-muze-solid-collection-entry': 'new',
              'aria-label': this.api.muzeSolidCollectionBrowser.newLabel
            }
          };
          const rows = this.api.muzeSolidCollectionBrowser.cards
            ? [creationEntry, ...entries]
            : [...entries, creationEntry];
          simply.untracked(() => {
            const previous = browser.entryRows || new Map();
            const next = rows.map((row) => {
              const existing = previous.get(row.id);
              if (existing) {
                Object.assign(existing, row);
                return existing;
              }
              return row;
            });
            const keys = JSON.stringify(rows.map((row) => row.id));
            if (browser.entryKeys !== keys) {
              browser.entryKeys = keys;
              this.data.muzeSolidCollectionEntries = next;
            }
            browser.entryRows = new Map(
              this.data.muzeSolidCollectionEntries.map((row) => [row.id, row])
            );
          });
        });
      }
      if (!browser.groups) {
        const groups = simply.model({ data: [], options: {} });
        groups.addEffect(function (input) {
          return simply.effect(() =>
            input.current
              .filter((group) => !group.deleted)
              .sort((a, b) => a.title.localeCompare(b.title))
          );
        });
        browser.groups = groups;
        simply.effect(() => {
          const selected = browser.entries.state.options.group;
          const options = groups.view.current.map((group) => ({
            option: {
              value: group.id,
              label: group.title
            }
          }));
          this.data.muzeSolidCollectionGroups = [
            {
              option: {
                value: '',
                label: 'All groups',
                selected: selected ? null : ''
              }
            },
            ...options.map((group) => ({
              option: {
                ...group.option,
                selected: group.option.value === selected ? '' : null
              }
            }))
          ];
          this.data.muzeSolidCollectionEntryGroups = [
            { option: { value: '', label: 'Choose group' } },
            ...options
          ];
          const categories = [
            { id: '', title: this.api.muzeSolidCollectionBrowser.allLabel },
            ...groups.view.current
          ];
          const categoryKeys = JSON.stringify(
            categories.map((category) => [category.id, category.title])
          );
          // Keep the native category links when only selection changes. Replacing
          // the rows here would remove the focused link from the document.
          if (browser.categoryKeys !== categoryKeys) {
            browser.categoryKeys = categoryKeys;
            this.data.muzeSolidCollectionCategories = categories.map(
              (category) => ({ ...category, attributes: {} })
            );
          }
          for (let index = 0; index < categories.length; index += 1) {
            const category = categories[index];
            const attributes =
              this.data.muzeSolidCollectionCategories[index].attributes;
            attributes.href = this.actions[
              this.api.muzeSolidCollectionBrowser.link
            ]('', false, category.id);
            attributes['aria-current'] =
              category.id === selected ? 'page' : null;
            attributes['data-muze-solid-collection-category'] = category.id;
          }
          this.data.muzeSolidCollectionCategoryTitle =
            categories.find((category) => category.id === selected)?.title ||
            this.api.muzeSolidCollectionBrowser.allLabel;
        });
      }
      return browser;
    }
  }
};

var componentSources3 = { "muzeSolidCollectionBrowser": { url: new URL('../authoring/collection-browser-muzeSolidCollectionBrowser.entries-C8RqjngZ.js', import.meta.url).href } };

export { componentSources3 as c, muzeSolidCollectionBrowser as m };
//# sourceMappingURL=collection-browser.js.map
