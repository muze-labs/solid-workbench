import styles from './profile-resource.css' with { type: 'text' };
import sourceProfileResource from '../resource.html' with { type: 'text' };

export const profileResource = {
  styles: { 'swb-profile-resource': styles },
  templates: { 'profile-resource': sourceProfileResource },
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
    }
  },
  actions: {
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
      this.runtime.widget.show(node, {
        editable: Boolean(
          webId === owner &&
            (offline || webId === this.runtime.host.session?.webId)
        ),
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
          'profile: Use WebID / connection to connect as the WebID in this link.'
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
          'profile: Contact not found on this device. Open Contacts and synchronize your address book.'
        );
      }
      this.runtime.widget.show(node, {
        editable: true,
        sourceLabel: 'Your private address book',
        onSave: (...args) => this.actions.saveLocalContact(...args)
      });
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
