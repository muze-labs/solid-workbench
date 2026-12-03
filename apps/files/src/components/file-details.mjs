import resourceTemplate from '../resource.html' with { type: 'text' };
import template from '../details.html?template' with { type: 'text' };
import styles from './file-details.css' with { type: 'text' };

export const muzeSolidFileDetails = {
  templates: {
    'muze-solid-file-details': template,
    'muze-solid-files-resource': resourceTemplate
  },
  styles: { 'muze-solid-file-details': styles },
  events: {
    muzeSolidFilesDetailsFocus: {
      subscribe(notify) {
        const observer = new MutationObserver(notify);
        observer.observe(this.container, {
          subtree: true,
          attributes: true,
          attributeFilter: ['data-solid-current', 'data-muze-solid-files-detail']
        });
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesFocusDetails'
    },
    muzeSolidFilesViewMessage: {
      target: 'window',
      type: 'message',
      action: 'muzeSolidFilesViewMessage'
    },
    muzeSolidFilesViewIntersection: {
      subscribe(notify) {
        const owner = this;
        const observer = new IntersectionObserver((entries) => {
          owner.runtime.viewInViewport = entries.some(
            (entry) => entry.isIntersecting
          );
          notify();
        });
        observer.observe(
          this.container.querySelector('.muze-solid-files-frame')
        );
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesViewUpdate'
    },
    muzeSolidFilesViewResize: {
      subscribe(notify) {
        const observer = new ResizeObserver(notify);
        observer.observe(
          this.container.querySelector('.muze-solid-files-frame')
        );
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesViewUpdate'
    },
    muzeSolidFilesHeadResize: {
      subscribe(notify) {
        const head = this.container.querySelector('.muze-solid-files-resource');
        if (!head || typeof ResizeObserver === 'undefined') {
          return () => {};
        }
        const observer = new ResizeObserver(notify);
        observer.observe(head);
        return () => observer.disconnect();
      },
      action: 'muzeSolidFilesFoldHead'
    },
    muzeSolidFilesViewVisible: {
      target() {
        return this.container.ownerDocument;
      },
      type: 'visibilitychange',
      action: 'muzeSolidFilesViewUpdate'
    }
  },
  commands: {
    muzeSolidFilesRetryView() {
      return this.runtime.host.run(this.actions.muzeSolidFilesOpenView);
    },
    muzeSolidFilesDiscardView() {
      return this.runtime.host.run(async () => {
        await this.actions.muzeSolidFilesReleaseView(true);
        this.commands.call('muzeSolidFilesBack');
      });
    },
    muzeSolidFilesBack(button) {
      button?.closest?.('[popover]')?.hidePopover();
      const { file } = this.api.readFragmentRoute(location.href, [
        'file'
      ]).values;
      if (file) {
        if (history.state?.muzeSolidFilesFromList) {
          history.back();
          return;
        }
        history.replaceState(
          null,
          '',
          this.actions.muzeSolidFilesRouteUrl(this.runtime.current)
        );
        this.runtime.lastHistoryUrl = location.href;
      }
      this.actions.muzeSolidFilesReturnToList();
    }
  },
  actions: {
    muzeSolidFilesInitializeDetails() {
      this.runtime.viewSelection = 0;
      this.runtime.host.beforeAccountLeave = async () => {
        this.runtime.viewSelection += 1;
        if (!(await this.actions.muzeSolidFilesReleaseView())) {
          throw new Error(
            'files: Finish the resource view before changing account.'
          );
        }
        this.data.muzeSolidFilesWriteTools = { disabled: '' };
      };
      this.eventBindings.start();
    },
    muzeSolidFilesViewMessage(event) {
      const view = this.runtime.resourceView;
      if (
        event.data?.type === 'solid-apps:presentation-close' &&
        view?.ticket &&
        event.source === view.frame.contentWindow &&
        event.origin === view.url.origin &&
        event.data.id === view.ticket.id &&
        event.data.key === view.ticket.key
      ) {
        this.runtime.host.run(async () => {
          if (await this.actions.muzeSolidFilesReleaseView()) {
            this.commands.call('muzeSolidFilesBack');
          }
        });
        return;
      }
      view?.receive(event);
    },
    muzeSolidFilesPresentation() {
      const frame = this.container.querySelector('.muze-solid-files-frame');
      const size = frame.getBoundingClientRect();
      return {
        interaction: 'interactive',
        geometry: 'scroll',
        width: size.width,
        height: size.height,
        visible:
          !document.hidden &&
          !frame.hidden &&
          this.runtime.viewInViewport === true
      };
    },
    async muzeSolidFilesViewUpdate() {
      const view = this.runtime.resourceView;
      if (!view?.support || view.retired) {
        return;
      }
      try {
        await view.update({}, this.actions.muzeSolidFilesPresentation());
      }
      catch (error) {
        if (this.runtime.resourceView === view) {
          this.actions.muzeSolidFilesViewFailure(error.message, error.code);
        }
      }
    },
    muzeSolidFilesViewFailure(message, code) {
      const blocked = code === 'denied';
      // Messages start with their module name for developers; people only
      // need the sentence.
      this.data.muzeSolidFilesViewStatus =
        this.api.readableErrorMessage({ message });
      this.data.muzeSolidFilesViewTitle = blocked
        ? 'Preview access denied' : 'The preview could not open';
      this.data.muzeSolidFilesViewIcon = {
        href: '../assets/feather-icons.svg#' + (blocked ? 'lock' : 'alert-circle')
      };
      this.data.muzeSolidFilesViewNotice = '';
      const variant = blocked ? 'blocked' : 'failed';
      this.data.muzeSolidFilesViewState = { 'data-solid-view': variant };
      this.data.muzeSolidFilesRecovery = {
        hidden: null,
        class:
          'solid-alert solid-view-' +
          variant +
          (blocked ? ' solid-alert-warning' : ' solid-alert-error')
      };
      this.data.muzeSolidFilesRetry = { hidden: blocked ? '' : null };
      this.data.muzeSolidFilesBlocked = { hidden: blocked ? null : '' };
      this.data.muzeSolidFilesLoading = { hidden: '' };
      this.data.muzeSolidFilesFrame = {
        ...this.data.muzeSolidFilesFrame,
        inert: '',
        'aria-hidden': 'true',
        'aria-busy': 'false'
      };
    },
    muzeSolidFilesFoldHead() {
      const head = this.container.querySelector('.muze-solid-files-resource');
      const actions = head?.querySelector(':scope > .solid-actions');
      const beside = actions?.previousElementSibling;
      if (!head || !beside || !head.checkVisibility()) {
        return;
      }
      head.removeAttribute('data-solid-folded');
      const line = beside.getBoundingClientRect();
      const wrapped =
        actions.getBoundingClientRect().top > line.top + line.height / 2;
      const cut = beside.scrollWidth > beside.clientWidth + 1;
      head.toggleAttribute('data-solid-folded', wrapped || cut);
    },
    muzeSolidFilesFocusDetails() {
      // SimplyFlow applies panel visibility asynchronously. Focus only after
      // the destination is visible, without scrolling the surrounding chrome.
      if (this.runtime.focusList) {
        const selected = this.container.querySelector(
          '.swb-file-name[aria-current="true"]'
        );
        if (selected?.checkVisibility()) {
          this.runtime.focusList = false;
          selected.focus({ preventScroll: true });
        }
        return;
      }
      if (!this.runtime.focusDetails) {
        return;
      }
      const control = this.container.querySelector('.muze-solid-files-title');
      if (control?.getClientRects().length && !control.closest('[hidden]')) {
        this.runtime.focusDetails = false;
        control.focus({ preventScroll: true });
      }
    },
    muzeSolidFilesReturnToList() {
      document.title = this.actions.decodeName(this.runtime.current) || 'Files';
      this.data.muzeSolidFilesLocation = {
        'data-muze-solid-files-detail': null
      };
      this.runtime.focusDetails = false;
      this.runtime.focusList = true;
      this.actions.muzeSolidFilesFocusDetails();
    },
    async muzeSolidFilesSelectDetails(url, { record = false } = {}) {
      const resource = this.actions.inside(url);
      const selection = ++this.runtime.viewSelection;
      // Keep the old resource label and selection until its provider permits
      // removal. Concurrent selection requests share the same close decision.
      if (
        !(await this.actions.muzeSolidFilesReleaseView()) ||
        selection !== this.runtime.viewSelection
      ) {
        return false;
      }
      this.runtime.detailsResource = resource;
      this.runtime.files.state.options.selected = resource;
      const name = this.actions.decodeName(resource);
      this.data.muzeSolidFilesDetailName = name;
      this.data.muzeSolidFilesTitle = { title: name };
      this.data.muzeSolidFilesLoadingText = 'Loading ' + name + '…';
      const context = this.runtime.folderReadOnly ? 'read only' : '';
      this.data.muzeSolidFilesDetailContext = context;
      this.data.muzeSolidFilesDetailContextState = {
        'aria-hidden': context ? null : 'true'
      };
      document.title = this.data.muzeSolidFilesDetailName || 'Files';
      this.data.muzeSolidFilesDetailResource = resource;
      this.data.muzeSolidFilesDetails = { 'data-solid-current': '' };
      const host = this.runtime.host;
      const pdf = new URL(resource).pathname.toLowerCase().endsWith('.pdf');
      const provider =
        (pdf ? host.preferences.pdfViewProvider : host.preferences.viewProvider)
          ?.url ||
        new URL(pdf ? '../documents/' : '../viewer/', location.href).href;
      const builtIn = new URL('../viewer/', location.href);
      const expected = new URL(pdf ? '../documents/' : '../viewer/', location.href);
      this.data.muzeSolidFilesOpenLabel = provider === expected.href
        ? 'Open in ' + (pdf ? 'Documents' : 'Viewer') : 'Open in app';
      this.data.muzeSolidFilesViewerLink = {
        href: this.api.launchUrl(builtIn.href, {
          webId: host.selectedWebId, resource
        })
      };
      // The Viewer shows text and images, so it is no alternative for a PDF.
      const viewerIsChosen = new URL(provider).href === builtIn.href;
      this.data.muzeSolidFilesViewerAlternative = {
        hidden: viewerIsChosen || pdf ? '' : null
      };
      this.data.muzeSolidFilesProvider = provider;
      this.data.muzeSolidFilesStandalone = {
        href: this.api.launchUrl(provider, {
          webId: host.selectedWebId,
          resource
        })
      };
      this.data.muzeSolidFilesViewStatus = '';
      this.data.muzeSolidFilesRecovery = { hidden: '' };
      this.actions.muzeSolidFilesShowDetails();
      await this.binding.whenIdle();
      this.actions.muzeSolidFilesFoldHead();
      await this.actions.muzeSolidFilesOpenView();
      // Record the outer route after the frame has navigated. Both adjacent
      // history entries then refer to the current provider document.
      if (
        record && selection === this.runtime.viewSelection &&
        this.data.muzeSolidFilesLocation['data-muze-solid-files-detail'] === ''
      ) {
        this.actions.muzeSolidFilesRecordRoute(this.runtime.current, resource);
      }
      return true;
    },
    muzeSolidFilesShowDetails() {
      this.data.muzeSolidFilesLocation = { 'data-muze-solid-files-detail': '' };
      this.runtime.focusList = false;
      this.runtime.focusDetails = true;
      this.actions.muzeSolidFilesFocusDetails();
      this.binding.whenIdle().then(() => this.actions.muzeSolidFilesFoldHead());
    },
    async muzeSolidFilesOpenView() {
      const resource = this.runtime.detailsResource;
      const selection = this.runtime.viewSelection;
      if (!resource || this.runtime.openingView === selection) {
        return;
      }
      this.runtime.openingView = selection;
      try {
        if (
          !(await this.actions.muzeSolidFilesReleaseView()) ||
          selection !== this.runtime.viewSelection
        ) {
          return;
        }
        const host = this.runtime.host;
        const pdfCapability = 'https://vocab.muze.nl/capabilities/view-pdf';
        const capability = new URL(resource).pathname
          .toLowerCase()
          .endsWith('.pdf')
          ? pdfCapability
          : this.api.viewResourceCapability;
        let broker = host.managed?.ready ? host.managed : null;
        if (!broker) {
          this.runtime.viewBroker ||= new this.api.WorkspaceBroker({
            resolveProvider: (requested) =>
              requested === pdfCapability
                ? host.preferences.pdfViewProvider?.url ||
                  new URL('../documents/', location.href).href
                : requested === this.api.viewResourceCapability
                  ? host.preferences.viewProvider?.url ||
                    new URL('../viewer/', location.href).href
                  : undefined
          });
          broker = this.runtime.viewBroker;
        }
        const provider = await broker.embeddedProvider(capability);
        if (selection !== this.runtime.viewSelection) {
          return;
        }
        const url = this.api.launchUrl(provider, {
          webId: host.selectedWebId,
          resource
        });
        this.data.muzeSolidFilesProvider = provider;
        this.data.muzeSolidFilesStandalone = {
          href: url
        };
        this.data.muzeSolidFilesViewStatus = '';
        this.data.muzeSolidFilesViewNotice = '';
        this.data.muzeSolidFilesRecovery = { hidden: '' };
        const view = new this.api.EmbeddedView({
          broker,
          capability,
          frame: this.container.querySelector('.muze-solid-files-frame'),
          change: (state) => {
            if (this.runtime.resourceView !== view) {
              return;
            }
            if (state.src) {
              // Provider navigation must not insert an extra browser Back step.
              view.frame.contentWindow.location.replace(state.src);
              this.data.muzeSolidFilesFrame = {
                hidden: state.closed ? '' : null,
                inert: state.closed ? null : '',
                'aria-hidden': state.closed ? null : 'true',
                'aria-busy': state.closed ? 'false' : 'true'
              };
              this.data.muzeSolidFilesLoading = {
                hidden: state.closed ? '' : null
              };
              this.data.muzeSolidFilesViewState = {
                'data-solid-view': state.closed ? null : 'loading'
              };
            }
            if (state.ready || state.closed) {
              this.data.muzeSolidFilesViewStatus = '';
              this.data.muzeSolidFilesLoading = { hidden: '' };
              this.data.muzeSolidFilesViewState = {
                'data-solid-view': state.closed ? null : 'ready'
              };
              this.data.muzeSolidFilesFrame = {
                ...this.data.muzeSolidFilesFrame,
                inert: null,
                'aria-hidden': null,
                'aria-busy': 'false'
              };
            }
            else if (state.failed) {
              this.actions.muzeSolidFilesViewFailure(state.status, state.code);
            }
            else if (!state.src && state.status) {
              // A live provider can refuse closure while it owns an edit.
              this.data.muzeSolidFilesViewStatus = state.status;
              this.data.muzeSolidFilesViewNotice = state.status;
            }
            this.data.muzeSolidFilesDiscard = {
              hidden: state.failed && state.code !== 'denied' ? null : ''
            };
          }
        });
        this.runtime.resourceView = view;
        await view.open(url, {
          resource,
          appearance: {},
          presentation: this.actions.muzeSolidFilesPresentation()
        });
        await this.actions.muzeSolidFilesViewUpdate();
      }
      catch (error) {
        if (selection === this.runtime.viewSelection) {
          this.actions.muzeSolidFilesViewFailure(error.message, error.code);
          if (this.runtime.resourceView?.ticket && error.code !== 'denied') {
            this.data.muzeSolidFilesDiscard = { hidden: null };
          }
        }
      }
      finally {
        if (this.runtime.openingView === selection) {
          this.runtime.openingView = null;
        }
      }
    },
    async muzeSolidFilesReleaseView(discard = false) {
      const view = this.runtime.resourceView;
      if (!view) {
        return true;
      }
      if (!discard && this.runtime.closingView) {
        return this.runtime.closingView;
      }
      const close = async () => {
        try {
          const allowed = await view.close({ discard });
          if (allowed && this.runtime.resourceView === view) {
            this.runtime.resourceView = null;
          }
          return allowed;
        }
        catch (error) {
          this.actions.muzeSolidFilesViewFailure(
            'Could not confirm safe closure. ' + error.message
          );
          this.data.muzeSolidFilesDiscard = { hidden: null };
          return false;
        }
        finally {
          this.runtime.closingView = null;
        }
      };
      this.runtime.closingView = close();
      return this.runtime.closingView;
    }
  }
};
