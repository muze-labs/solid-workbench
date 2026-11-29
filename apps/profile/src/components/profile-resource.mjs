import styles from './profile-resource.css' with { type: 'text' };
import sourceProfileResource from '../resource.html' with { type: 'text' };

export const profileResource = {
  styles: { 'swb-profile-resource': styles },
  templates: { 'profile-resource': sourceProfileResource },
  events: {
    swbProfileFrameResize: {
      target() {
        return window.frameElement?.ownerDocument.defaultView || window;
      },
      type: 'resize', action: 'swb_syncProfileTitleSize'
    }
  },
  commands: {
    load(form) {
      const url = form.elements.url.value;
      return this.runtime.host.run(() => this.actions.viewResource(url), {
        network: false
      });
    },
    mine() {
      return this.runtime.host.run(
        () =>
          this.actions.viewResource(
            this.runtime.host.selectedWebId ||
              this.runtime.host.requireSession().webId
          ),
        { network: false }
      );
    },
    swb_toggleProfileEdit() {
      if (this.data.profile.formVisibility?.hidden === null) {
        this.actions.profileCancelEdit();
      }
      else {
        this.commands.call('editProfile');
      }
      this.actions.swb_updateProfileBar();
    },
    swb_openProfileShare() {
      const dialog = this.container.querySelector('.swb-profile-share-dialog');
      if (dialog && this.data.profile.id) {
        this.actions.solidOpenDialog(dialog);
      }
    },
    swb_showProfileSource() {
      this.container.querySelector('#swb-profile-more')?.hidePopover();
      const source = this.container.querySelector('.muze-solid-profile-source');
      if (source) {
        source.open = true;
        source.querySelector('summary').focus();
      }
    },
    async swb_copyProfileWebId() {
      const id = this.data.profile.id;
      if (!id) {
        return;
      }
      try {
        await navigator.clipboard.writeText(id);
        this.runtime.host.notify('WebID copied to clipboard.');
      }
      catch {
        this.runtime.host.notify(id);
      }
    }
  },
  actions: {
    swb_syncProfileTitleSize() {
      const frame = window.frameElement;
      if (this.runtime.host.embedded && frame?.matches('.muze-solid-ui-capability-frame')) {
        const { fontSize } = frame.ownerDocument.defaultView.getComputedStyle(frame);
        this.data.swb_profileShell.style = '--solid-title-size: ' + fontSize;
      }
    },
    swb_updateProfileBar() {
      const hasProfile = Boolean(this.runtime.profile?.subject);
      const editable = Boolean(this.runtime.profile?.options?.editable);
      const editing = this.data.profile.formVisibility?.hidden === null;
      this.data.profileBarEdit = {
        disabled: hasProfile && editable ? null : '',
        'aria-pressed': String(editing)
      };
      this.data.profileBarShare = {
        disabled: hasProfile && this.data.profile.id ? null : ''
      };
    },
    showRemote: async function (url, { cache } = {}) {
      url = this.api.httpUrl(url);
      this.data.url = url;
      const client =
        this.runtime.host.session?.client ||
        this.api.createSolidMetroClient(url, { oidc: false, oldm: false });
      const owner = this.runtime.host.selectedWebId;
      // Opening the owner's document or WebID must reopen the same draft.
      const copyKey = owner?.split('#')[0] === url ? owner : url;
      const copies = this.api.profileCopies(owner, copyKey);
      const attempt = (this.runtime.openProfileAttempt || 0) + 1;
      this.runtime.openProfileAttempt = attempt;
      await this.runtime.profileDraftWrite;
      const { document, draft, offline } = await copies.open(
        client,
        !this.runtime.host.task,
        { cache }
      );
      if (
        this.runtime.openProfileAttempt !== attempt ||
        owner !== this.runtime.host.selectedWebId
      ) {
        return;
      }
      const node = this.api.profileSubject(document, url);
      if (!node) {
        throw new Error(
          'profile: That subject is not present in the profile document.'
        );
      }

      this.runtime.publicProfileCopies = copies;
      const webId = node.id;
      this.data.url = webId;
      if (!this.runtime.host.task && webId === owner) {
        localStorage.setItem('solid-profile.last-own-profile', webId);
      }
      const isOwn = webId === owner;
      const syncState = offline
        ? {
            kind: 'offline',
            icon: 'cloud-off',
            text: draft ? 'offline · waiting to sync' : 'offline · saved copy',
            discardable: Boolean(draft && isOwn)
          }
        : draft && isOwn
          ? {
              kind: 'pending',
              icon: 'upload-cloud',
              text: 'draft kept on this device',
              discardable: true
            }
          : {
              kind: 'synced',
              icon: 'check',
              text: 'saved to your pod',
              discardable: false
            };
      const bareUrl = webId.replace(/^https?:\/\//, '');
      this.runtime.widget.show(node, {
        editable: Boolean(
          isOwn && (offline || webId === this.runtime.host.session?.webId)
        ),
        kind: isOwn ? 'your public profile' : 'public profile',
        publicNotice:
          'Public: anyone with your WebID can read this, at ' + bareUrl + '.',
        syncState,
        onDiscard: async () => {
          this.actions.profileCancelEdit();
          if (this.runtime.publicProfileCopies) {
            await this.runtime.publicProfileCopies.remember(null);
          }
          this.data.profile.discardVisibility = { hidden: '' };
          this.data.profile.syncAttributes = {
            class: 'solid-sync solid-sync-synced'
          };
          this.data.profile.syncIcon = {
            href: '../assets/feather-icons.svg#check'
          };
          this.data.profile.syncText = 'saved to your pod';
          this.actions.swb_updateProfileBar();
          this.runtime.host.notify('Draft changes discarded.');
        },
        sourceLabel:
          (offline
            ? 'Device copy of public profile · '
            : 'Public profile document · ') + document.url,
        onSave: async (edits) => {
          const host = this.runtime.host;
          const session = host.session;
          if (!session || !navigator.onLine) {
            throw new Error(
              'profile: Your draft is saved on this device. Connect as the profile owner to publish it.'
            );
          }
          if (webId !== session.webId) {
            throw new Error(
              'profile: Reconnect the profile owner before saving.'
            );
          }
          await session.perform(() =>
            this.api.savePublicProfile(client, document, webId, edits)
          );
          host.view.actions.muzeSolidUiProfileSaved(webId);
          await this.runtime.profileDraftWrite;
          if (!host.task) {
            await copies.remember(null);
          }
          if (host.session !== session) {
            return;
          }
          const saved = await this.actions.showRemote(webId, { cache: 'reload' });
          host.view.actions.muzeSolidUiRefreshAccountProfile(session, saved);
          host.notify('Profile saved to Solid.');
          await this.actions.muzeSolidProfileComplete(webId);
        }
      });
      if (draft && webId === owner) {
        this.runtime.widget.restoreDraft(draft);
      }
      this.actions.swb_updateProfileBar();
      if (url === owner && webId !== owner) {
        this.runtime.host.message('To edit this profile, connect with ' + webId);
      }
      globalThis.document.title =
        (this.data.profile.title || 'Profile') +
        (this.data.profile.title ? ' · Profile' : '');
      this.runtime.host.managed
        ?.publish()
        .catch((error) => this.runtime.host.message(error));
      return offline ? null : node;
    },
    openLaunch: async function () {
      if (!this.runtime.launchPending || this.runtime.host.launchError) {
        return;
      }
      this.runtime.launchAttempted = true;
      this.data.url = this.runtime.host.launch.resource;
      if (
        this.runtime.host.launch.webId &&
        this.runtime.host.session?.webId !== this.runtime.host.launch.webId
      ) {
        throw new Error(
          'profile: Open account to connect as the WebID in this link.'
        );
      }
      await this.actions.showRemote(this.runtime.host.launch.resource);
      this.runtime.launchPending = false;
    },
    viewResource(url) {
      this.runtime.launchPending = false;
      return this.actions.showRemote(url);
    },
    showLocalContact() {
      this.runtime.publicProfileCopies = null;
      const node = this.runtime.store.collection.get(this.runtime.contactId);
      if (!node) {
        throw new Error(
          'profile: Contact not found on this device. Open People and synchronize your address book.'
        );
      }
      this.runtime.widget.show(node, {
        editable: true,
        kind: 'address book contact',
        publicNotice: 'Private contact in your address book.',
        syncState: {
          kind: 'local',
          icon: 'hard-drive',
          text: 'saved on this device',
          discardable: false
        },
        sourceLabel: 'Your private address book',
        onSave: (...args) => this.actions.saveLocalContact(...args)
      });
      this.actions.swb_updateProfileBar();
      document.title =
        (this.data.profile.title || 'Profile') +
        (this.data.profile.title ? ' · Profile' : '');
    },
    async saveLocalContact(edits) {
      const node = this.runtime.store.collection.get(this.runtime.contactId);
      this.api.applyProfileEdits(node, edits);
      await this.runtime.store.collection.save(node);
      this.actions.showLocalContact();
      this.runtime.host.notify('Contact profile saved on this device.');
    }
  }
};
