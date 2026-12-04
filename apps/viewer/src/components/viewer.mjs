import template from '../viewer.html' with { type: 'text' };
import styles from './viewer.css' with { type: 'text' };
import breadcrumbs from '../../../../packages/solid-design/src/scrollable-breadcrumbs.css'
  with { type: 'text' };

export const muzeSolidViewer = {
  templates: { 'muze-solid-viewer': template },
  styles: {
    'muze-solid-viewer': styles,
    'solid-scrollable-breadcrumbs': breadcrumbs
  },
  events: {
    muzeSolidViewerLeave: {
      target: 'window',
      type: 'pagehide',
      action: 'muzeSolidViewerRelease'
    }
  },
  commands: {
    muzeSolidViewerToggleWrap() {
      const wasPressed = this.data.muzeSolidViewerWrapButton['aria-pressed'];
      const wrap = wasPressed !== 'true';
      this.data.muzeSolidViewerWrapButton = { 'aria-pressed': String(wrap) };
      try {
        localStorage.setItem('solid-viewer.text-wrap', wrap ? 'on' : 'off');
      }
      catch {
        // With storage disabled the button still works for this view.
      }
    },
    async muzeSolidViewerCopyText() {
      const host = this.runtime.host;
      try {
        await navigator.clipboard.writeText(this.data.muzeSolidViewerText);
        host.notify('Text copied.');
      }
      catch {
        host.notify('Select the text and copy it instead.', {
          title: 'Could not copy text'
        });
      }
    },
    muzeSolidViewerOpen(form) {
      return this.runtime.host.run(() =>
        this.actions.muzeSolidViewerLoad(form.elements.resource.value, {
          recoverInPage: true
        })
      );
    },
    async muzeSolidViewerOpenAnother(button) {
      button.closest('[popover]')?.hidePopover();
      this.data.muzeSolidViewerStandalone = { hidden: null };
      await this.binding.whenIdle();
      this.container.querySelector('[name="resource"]').focus();
    },
    muzeSolidViewerSignIn() {
      return this.runtime.host.view.commands.call('connectDialog');
    },
    async muzeSolidViewerCopy(button) {
      button.closest('[popover]')?.hidePopover();
      const address = this.runtime.requestedResource;
      try {
        await navigator.clipboard.writeText(address);
        this.runtime.host.notify(address, { title: 'Address copied' });
      }
      catch {
        window.prompt('Copy this address', address);
      }
    },
    muzeSolidViewerDownload() {
      return this.runtime.host.run(async () => {
        const url = this.runtime.requestedResource;
        const session = this.runtime.host.session;
        const client = session?.client ||
          this.api.createSolidMetroClient(url, { oidc: false, oldm: false });
        const read = async () => this.api.requireOk(
          await client.get(url, { headers: { Accept: '*/*' } })
        );
        const response = session ? await session.perform(read) : await read();
        const objectUrl = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = this.runtime.requestedName;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      });
    },
    muzeSolidViewerTryAgain() {
      return this.runtime.host.run(() =>
        this.actions.muzeSolidViewerLoad(this.runtime.requestedResource, {
          recoverInPage: true
        })
      );
    }
  },
  actions: {
    async muzeSolidViewerInitialize() {
      try {
        const wrap = localStorage.getItem('solid-viewer.text-wrap') === 'on';
        this.data.muzeSolidViewerWrapButton = { 'aria-pressed': String(wrap) };
      }
      catch {
        // An embedded viewer may have no access to device storage.
      }
      this.runtime.loadGeneration = 0;
      this.eventBindings.start();
      const host = this.runtime.host;
      host.manage({
        capabilities: [
          this.api.viewResourceCapability,
          this.api.viewTextCapability,
          this.api.createTextCapability,
          this.api.editTextCapability
        ],
        canClose: () => ({
          allowed:
            !this.runtime.textDirty &&
            (!this.runtime.cobaltActive ||
              (!this.runtime.cobaltEditor?.isComposing() &&
                this.runtime.cobaltRevision ===
                  this.runtime.cobaltAcknowledged))
        }),
        onRequest: (request) => this.actions.muzeSolidViewerRequest(request),
        onCancel: () => {
          this.runtime.loadGeneration += 1;
        },
        onView: (input) => this.actions.muzeSolidViewerOperation(input)
      });
      host.onConnect = async () => {
        const resource =
          this.runtime.requestedResource || this.data.muzeSolidViewerResource;
        if (!host.task && resource) {
          await this.actions.muzeSolidViewerLoad(resource, {
            recoverInPage: true
          });
        }
      };
      await host.ready;
      if (!host.task && host.launch?.resource) {
        await host.run(() =>
          this.actions.muzeSolidViewerLoad(host.launch.resource, {
            recoverInPage: true
          })
        );
      }
    },
    async muzeSolidViewerRequest({ id, input, capability, requester }) {
      try {
        if (
          input?.surface === 'slide-text' &&
          [this.api.editTextCapability, this.api.viewTextCapability].includes(
            capability
          )
        ) {
          this.api.viewPresentation(input.presentation);
          const result = await this.actions.muzeSolidCobaltOpen(
            input,
            requester
          );
          await this.runtime.host.managed.respond(id, { result });
          return;
        }
        if (
          [this.api.createTextCapability, this.api.editTextCapability].includes(
            capability
          )
        ) {
          await this.actions.muzeSolidTextOpen({ id, input, requester });
          return;
        }
        if (
          input.version !== 1 ||
          !['direct', 'host-draft'].includes(input.access) ||
          typeof input.generation !== 'string'
        ) {
          throw new Error('viewer: Unsupported embedded view contract.');
        }
        this.runtime.viewGeneration = input.generation;
        this.runtime.appearanceRevision = -1;
        this.actions.muzeSolidViewerContext({ ...input, revision: 0 });
        if (capability === this.api.viewTextCapability) {
          const draft = this.api.textDraft(input);
          this.data.muzeSolidViewerText = draft.text;
          this.runtime.hasTextPreview = true;
          this.actions.muzeSolidViewerUpdateTextBar();
          this.data.muzeSolidViewerStatus = '';
          this.data.muzeSolidViewerImage = { hidden: '' };
          await this.actions.muzeSolidViewerContentReady(draft.text, '');
        }
        else {
          if (input.access !== 'direct') {
            throw new Error('viewer: Resource viewing requires direct access.');
          }
          this.runtime.expectedKind = input.contentKind;
          await this.actions.muzeSolidViewerLoad(input.resource);
        }
        await this.runtime.host.managed.respond(id, {
          result: {
            version: 1,
            generation: input.generation,
            ready: true,
            presentation:
              this.runtime.presentation.interaction +
              '-' +
              this.runtime.presentation.geometry,
            appearance: [
              'font',
              'fontSize',
              'lineHeight',
              'foreground',
              'background'
            ],
            limitations: [
              'Forced colours follow accessibility preferences.',
              'Image pixels retain their original appearance.'
            ],
            constraints: {
              minWidth: 0,
              minHeight: 0,
              overflow:
                this.runtime.presentation.geometry === 'bounded'
                  ? 'reject'
                  : 'scroll'
            }
          }
        });
      }
      catch (error) {
        this.data.muzeSolidViewerStatus = error.message;
        if (this.runtime.host.managed.incoming.has(id)) {
          await this.runtime.host.managed.respond(id, {
            error: {
              code: error.status === 403 ? 'denied' : 'unsupported',
              message: error.status === 403
                ? this.data.muzeSolidViewerStatus
                : error.message
            }
          });
        }
      }
    },
    muzeSolidViewerUpdateTextBar() {
      const presentation = this.runtime.presentation;
      const reading = !this.runtime.host.task ||
        (presentation?.interaction === 'interactive' &&
          presentation.geometry === 'scroll');
      this.data.muzeSolidViewerTextBar = {
        hidden: reading && this.runtime.hasTextPreview ? null : ''
      };
    },
    muzeSolidViewerContext(input) {
      const appearance = this.api.viewAppearance(input.appearance);
      const presentation = this.api.viewPresentation(input.presentation);
      if (!Number.isSafeInteger(input.revision) || input.revision < 0) {
        throw new Error('viewer: Invalid appearance revision.');
      }
      if (input.revision <= this.runtime.appearanceRevision) {
        return;
      }
      this.runtime.appearanceRevision = input.revision;
      this.runtime.presentation = presentation;
      this.actions.muzeSolidViewerUpdateTextBar();
      // Complete hint sets: omission restores local defaults. Keep user scaling
      // and accessible minimums; forced colours remain controlled by the user.
      this.data.muzeSolidViewerAppearance = {
        'data-muze-solid-viewer-fit': presentation.fit || null,
        'data-muze-solid-viewer-bounded':
          presentation.geometry === 'bounded' ? '' : null,
        style:
          '--muze-viewer-font:' +
          (appearance.font || 'monospace') +
          ';' +
          '--muze-viewer-font-size:' +
          Math.max(16, appearance.fontSize || 16) / 16 +
          'rem;' +
          '--muze-viewer-line-height:' +
          Math.max(1.5, appearance.lineHeight || 1.5) +
          ';' +
          '--muze-viewer-hint-foreground:' +
          (appearance.foreground || 'inherit') +
          ';' +
          '--muze-viewer-hint-background:' +
          (appearance.background || 'var(--muze-viewer-background)') +
          ';'
      };
    },
    async muzeSolidViewerOperation(input) {
      if (this.runtime.cobaltActive) {
        return this.actions.muzeSolidCobaltOperation(input);
      }
      if (input?.generation !== this.runtime.viewGeneration) {
        throw new Error('viewer: Retired view generation.');
      }
      if (input.operation === 'prepare') {
        this.runtime.frozen = true;
        this.runtime.loadGeneration += 1;
        return { allowed: true, frozen: true };
      }
      if (this.runtime.frozen) {
        throw new Error('viewer: This view is prepared for removal.');
      }
      if (input.operation === 'update') {
        this.actions.muzeSolidViewerContext(input);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await this.actions.muzeSolidViewerContentReady(
          this.data.muzeSolidViewerText,
          this.runtime.imageUrl || ''
        );
        return { revision: this.runtime.appearanceRevision };
      }
      if (input.operation === 'refresh') {
        if (!this.data.muzeSolidViewerResource) {
          return { ready: true };
        }
        await this.actions.muzeSolidViewerLoad(
          this.data.muzeSolidViewerResource
        );
        return { ready: true };
      }
      throw new Error('viewer: Unsupported lifecycle operation.');
    },
    async muzeSolidViewerLoad(resource, { recoverInPage = false } = {}) {
      if (this.runtime.frozen) {
        throw new Error('viewer: This view is prepared for removal.');
      }
      const url = this.api.httpUrl(resource);
      const resourceUrl = new URL(url);
      let name = resourceUrl.pathname.replace(/\/$/, '').split('/').pop();
      try {
        name = decodeURIComponent(name);
      }
      catch {
        // A malformed escape should not prevent opening the resource.
      }
      document.title = name || resourceUrl.host || 'Resource Viewer';
      const generation = ++this.runtime.loadGeneration;
      this.runtime.requestedResource = url;
      const host = this.runtime.host;
      this.runtime.requestedName = name || resourceUrl.hostname;
      if (!host.task) {
        await this.actions.muzeSolidViewerResourceActions(
          url,
          this.runtime.requestedName
        );
      }
      const client =
        host.session?.client ||
        this.api.createSolidMetroClient(url, { oidc: false, oldm: false });
      this.actions.muzeSolidViewerSetStatus(
        'loading', 'Loading ' + this.runtime.requestedName + '…'
      );
      let reading = true;
      try {
        // The Viewer shows text and images. Asking for a PDF in those
        // formats makes a Pod try to convert it (Community Solid Server
        // answers 501), so offer the PDF app and Download without reading.
        if (new URL(url).pathname.toLowerCase().endsWith('.pdf')) {
          const error = new Error(
            'viewer: The Viewer cannot show PDF files. ' +
              'Open it in another app or download it.'
          );
          error.code = 'unsupported_format';
          throw error;
        }
        const read = async () =>
          this.api.requireOk(
            await client.get(url, {
              headers: {
                // Rank HTML below other text: a Pod with its own HTML
                // interface (such as SolidOS) sends that interface instead of
                // the file when HTML is as welcome as the file's own type.
                // An HTML file still arrives, as its only representation.
                Accept: new URL(url).pathname.toLowerCase().endsWith('.ttl')
                  ? 'text/turtle'
                  : 'text/*,text/html;q=0.1,' +
                    'image/png,image/jpeg,image/gif,image/webp'
              }
            })
          );
        const response = host.session
          ? await host.session.perform(read)
          : await read();
        reading = false;
        const type = response.headers
          .get('content-type')
          ?.split(';')[0]
          .trim()
          .toLowerCase();
        if (
          this.runtime.expectedKind === 'image' &&
          !type?.startsWith('image/')
        ) {
          throw new Error('viewer: Select an image resource for this region.');
        }
        let text = '';
        let image = '';
        if (type?.startsWith('text/')) {
          text = await response.text();
        }
        else if (
          ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(type)
        ) {
          const blob = await response.blob();
          const decoded = await createImageBitmap(blob);
          decoded.close();
          image = URL.createObjectURL(blob);
        }
        else {
          const error = new Error(
            'viewer: This resource format is unsupported. ' +
              'Use another viewer or download it.'
          );
          error.code = 'unsupported_format';
          throw error;
        }
        if (generation !== this.runtime.loadGeneration) {
          if (image) {
            URL.revokeObjectURL(image);
          }
          throw new Error('viewer: Loading was superseded.');
        }
        this.actions.muzeSolidViewerRelease();
        this.runtime.imageUrl = image;
        this.data.muzeSolidViewerResource = url;
        this.data.muzeSolidViewerText = text;
        this.runtime.hasTextPreview = type.startsWith('text/');
        this.actions.muzeSolidViewerUpdateTextBar();
        this.data.muzeSolidViewerImage = {
          src: image || null,
          alt: 'Image from ' + url,
          hidden: image ? null : ''
        };
        await this.actions.muzeSolidViewerContentReady(text, image);
        if (generation === this.runtime.loadGeneration) {
          this.runtime.loadedResource = url;
          this.actions.muzeSolidViewerSetStatus('ready', '');
        }
      }
      catch (error) {
        if (generation === this.runtime.loadGeneration) {
          let state = 'failed';
          let message = error.message;
          let unsupported = error.code === 'unsupported_format';
          if (unsupported) {
            message = this.api.readableErrorMessage(error);
          }
          else if ([406, 501].includes(error.status)) {
            // RFC 9110 §15.5.7: 406 means the Pod has no version of this
            // file in a format the Viewer accepts. Community Solid Server
            // answers 501 when it cannot convert the file.
            unsupported = true;
            message = 'The Viewer cannot show this kind of file. ' +
              'Open it in another app or download it.';
          }
          else if (error.status === 403) {
            state = 'blocked';
            message = 'You do not have access to view this file.';
          }
          else if (error.status === 404) {
            state = 'missing';
            message = 'This file could not be found at that address.';
          }
          else if (error.status === 401 || error.code === 'sign_in_required') {
            state = 'sign-in';
            message = 'Sign in to view this file, then try again.';
          }
          else if ([502, 503, 504].includes(error.status) ||
            error.code === 'network' || !navigator.onLine ||
            (reading && error instanceof TypeError)) {
            state = 'unavailable';
            message = 'Try again when the storage becomes available.';
          }
          const hasRecovery = state !== 'failed' || unsupported;
          if (recoverInPage && !hasRecovery) {
            this.actions.muzeSolidViewerSetStatus('empty', '');
          }
          else {
            if (this.runtime.loadedResource) {
              message += ' Previously loaded content is retained.';
            }
            this.actions.muzeSolidViewerSetStatus(state, message);
            if (recoverInPage) {
              return;
            }
          }
        }
        throw error;
      }
    },
    async muzeSolidViewerResourceActions(url, name) {
      const host = this.runtime.host;
      const webId = host.selectedWebId;
      const folder = new URL(this.api.parentContainer(url));
      host.view.data.muzeSolidUiTitle = name;
      const filesUrl = new URL('../files/', location.href).href;
      host.view.data.muzeSolidViewerPodName = folder.host;
      host.view.data.muzeSolidViewerPod = {
        'aria-current': folder.pathname === '/' ? 'location' : null
      };
      const crumbs = [];
      const place = new URL(folder.origin);
      const segments = folder.pathname === '/'
        ? [] : folder.pathname.slice(1, -1).split('/');
      for (const segment of segments) {
        place.pathname += segment + '/';
        if (!segment && place.href !== folder.href) {
          continue;
        }
        let label = segment || folder.host;
        try {
          label = decodeURIComponent(label);
        }
        catch {
          // Keep the original label when an address has an invalid escape.
        }
        crumbs.push({
          label,
          link: {
            href: this.api.launchUrl(filesUrl, { webId, resource: place.href }),
            'aria-current': place.href === folder.href ? 'location' : null
          }
        });
      }
      host.view.data.muzeSolidViewerBreadcrumbs = crumbs;
      this.data.muzeSolidViewerResource = url;
      this.data.muzeSolidViewerStandalone = { hidden: '' };
      this.data.muzeSolidViewerFolder = {
        href: this.api.launchUrl(filesUrl, {
          webId, resource: folder.href
        }),
        hidden: null
      };
      const pdf = new URL(url).pathname.toLowerCase().endsWith('.pdf');
      const app = pdf
        ? host.preferences.pdfViewProvider?.url || new URL('../documents/', location.href).href
        : host.preferences.viewProvider?.url;
      const destination = app && new URL(app);
      const canOpen = destination && (destination.origin !== location.origin ||
        destination.pathname !== location.pathname);
      this.data.muzeSolidViewerOpenLabel = canOpen
        ? (pdf && !host.preferences.pdfViewProvider ? 'Open in Documents' : 'Open in app')
        : '';
      this.data.muzeSolidViewerOpenLink = {
        href: canOpen ? this.api.launchUrl(app, { webId, resource: url }) : null,
        hidden: canOpen ? null : ''
      };
      this.data.muzeSolidViewerDownloadButton = {
        class: canOpen ? 'solid-button' : 'solid-button solid-button-primary'
      };
      await host.view.binding.whenIdle();
      host.view.container.querySelector(
        '.muze-solid-viewer-trail [aria-current="location"]'
      )?.scrollIntoView({ block: 'nearest', inline: 'end' });
    },
    muzeSolidViewerSetStatus(state, message) {
      const standalone = !this.runtime.host.task;
      this.data.muzeSolidViewerStatusStyle = {
        'data-muze-solid-viewer-state': state
      };
      this.data.muzeSolidViewerStatus = message;
      this.data.muzeSolidViewerLoadingStatus = state === 'loading' ? message : '';
      this.data.muzeSolidViewerActions = {
        hidden: standalone && ['ready', 'failed'].includes(state) ? null : ''
      };
      this.data.muzeSolidViewerMissing = { hidden: state === 'missing' ? null : '' };
      this.data.muzeSolidViewerStandalone = {
        hidden: standalone && !['ready', 'loading'].includes(state) ? null : ''
      };
      const resource = this.runtime.requestedResource;
      const alerts = {
        blocked: ['lock', 'You do not have access to this file', 'warning'],
        unavailable: ['cloud-off', new URL(resource).host + ' does not answer', 'warning'],
        'sign-in': ['user', 'Sign in required', 'warning'],
        failed: ['alert-circle', 'The file could not open', 'error']
      };
      const alert = alerts[state];
      if (alert) {
        const [icon, title, variant] = alert;
        this.data.muzeSolidViewerAlertTitle = title;
        this.data.muzeSolidViewerAlertIcon = { href: '../assets/feather-icons.svg#' + icon };
        this.data.muzeSolidViewerAlert = { hidden: null, class: 'solid-alert solid-alert-' + variant };
      }
      else {
        this.data.muzeSolidViewerAlert = { hidden: '' };
      }
      this.data.muzeSolidViewerRetry = {
        hidden: standalone && ['failed', 'unavailable'].includes(state) ? null : ''
      };
      this.data.muzeSolidViewerSignIn = {
        hidden: standalone && state === 'sign-in' ? null : ''
      };
      this.data.muzeSolidViewerCopyAction = { hidden: standalone && alert ? null : '' };
    },
    muzeSolidViewerContentReady(text, image) {
      // Ready means the bound content is usable, including decoded images.
      // Observe SimplyFlow's output; do not render content ourselves.
      return new Promise((resolve, reject) => {
        let checking = false;
        const finish = (error) => {
          clearTimeout(timer);
          observer.disconnect();
          if (error) {
            reject(error);
          }
          else {
            resolve();
          }
        };
        const check = async () => {
          const picture = this.container.querySelector(
            '.muze-solid-viewer-image'
          );
          const content = this.container.querySelector(
            '.muze-solid-viewer-text'
          );
          if (
            checking ||
            content.textContent !== text ||
            (image && picture.getAttribute('src') !== image)
          ) {
            return;
          }
          checking = true;
          try {
            if (image) {
              await picture.decode();
            }
            if (this.runtime.presentation?.geometry === 'bounded' && !image) {
              const surface = this.container.querySelector(
                '.muze-solid-viewer-surface'
              );
              if (
                content.scrollHeight > surface.clientHeight + 1 ||
                content.scrollWidth > surface.clientWidth + 1
              ) {
                throw new Error(
                  'viewer: This text does not fit the region. Shorten it or use a larger region.'
                );
              }
            }
            finish();
          }
          catch (error) {
            finish(error);
          }
        };
        const observer = new MutationObserver(check);
        observer.observe(this.container, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['src']
        });
        const timer = setTimeout(
          () =>
            finish(
              new Error('viewer: Content did not become usable. Retry loading.')
            ),
          8000
        );
        check();
      });
    },
    muzeSolidViewerRelease() {
      if (this.runtime.imageUrl) {
        URL.revokeObjectURL(this.runtime.imageUrl);
        this.runtime.imageUrl = '';
      }
    }
  }
};
