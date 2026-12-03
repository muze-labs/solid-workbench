// Keep a record's own URI fragment inside the People route. The suffix belongs
// to the suite launch context and must survive opening a record and going back.
export const solidPeopleNavigation = {
  behaviors: {
    solidPeopleLinks(list) {
      const rememberList = (event) => {
        const link = event.target.closest('a.swb-contact-select');
        if (
          !link ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          event.shiftKey
        ) {
          return;
        }
        if (
          this.runtime.profile?.saving &&
          this.runtime.selected !== link.dataset.personId
        ) {
          event.preventDefault();
          this.runtime.host.message(
            'Finish the open edit before changing contact.'
          );
          return;
        }
        if (!location.hash.startsWith('#solid-person/')) {
          history.replaceState(
            {
              ...history.state,
              solidPeopleList: {
                key: this.actions.solidPeopleFilterKey(),
                scroll: this.container.closest('.solid-people-page-scroll')
                  .scrollTop,
                person: link.dataset.personId,
                search: this.data.peopleModel.state.options.search
              }
            },
            ''
          );
          this.runtime.solidPeopleFromList = link.href;
        }
        if (link.href === location.href) {
          this.actions.solidPeopleRoute();
        }
      };
      const navigate = () => this.actions.solidPeopleRoute();
      this.container.addEventListener('click', rememberList);
      window.addEventListener('hashchange', navigate);
      return () => {
        this.container.removeEventListener('click', rememberList);
        window.removeEventListener('hashchange', navigate);
      };
    }
  },
  actions: {
    solidPeopleHref(id, book = this.runtime.linkedBook?.url || '') {
      const fragment = location.hash.slice(1);
      const separator = fragment.indexOf('?');
      let context = '';
      if (separator >= 0) {
        context = fragment.slice(separator + 1);
      }
      else if (
        !fragment.startsWith('solid-person/') &&
        fragment.includes('=')
      ) {
        context = fragment;
      }
      if (!id) {
        return '#' + context;
      }
      const route =
        '#solid-person/' +
        encodeURIComponent(book) +
        '/' +
        encodeURIComponent(id);
      return context ? route + '?' + context : route;
    },
    async solidPeopleRoute() {
      if (
        !this.runtime.store ||
        this.runtime.host.task ||
        this.runtime.recipientRequest
      ) {
        return;
      }
      const url = location.href;
      const route = location.hash.slice(1).split('?')[0];
      const list = this.container.querySelector('.swb-people-list');
      const pane = this.container.querySelector('.swb-contact-details');
      if (!route.startsWith('solid-person/')) {
        const saved = history.state?.solidPeopleList;
        if (saved?.key === this.actions.solidPeopleFilterKey()) {
          this.actions.solidPeopleSetSearchOpen(false, Boolean(saved.search));
          this.actions.setSearch(saved.search);
          await this.binding.whenIdle();
          if (url !== location.href) {
            return;
          }
          this.container.closest('.solid-people-page-scroll').scrollTop =
            saved.scroll;
          const link = [...list.querySelectorAll('.swb-contact-select')].find(
            (row) => row.dataset.personId === saved.person
          );
          link?.focus({ preventScroll: true });
        }
        list.scrollIntoView({ block: 'nearest', inline: 'start' });
        return;
      }
      if (this.runtime.solidPeopleFromList === url) {
        history.replaceState(
          { ...history.state, solidPeopleFromList: true },
          ''
        );
      }
      this.runtime.solidPeopleFromList = null;
      await this.runtime.host.run(async () => {
        const [, book, record] = route.split('/');
        const id = decodeURIComponent(record || '');
        const origin = decodeURIComponent(book);
        let sources = this.runtime.solidPeopleSources.get(id) || [];
        if (!sources.some((entry) => (entry.book?.url || '') === origin)) {
          const session = this.runtime.host.session;
          const ownStorage =
            origin &&
            session &&
            !session.disconnected &&
            navigator.onLine &&
            session.storage?.some((root) => origin.startsWith(root));
          if (ownStorage) {
            try {
              const owner = this.runtime.collectionOwner || session.webId;
              const opened = new this.api.LinkedAddressBook(owner, origin);
              await opened.open(session);
              await opened.loadCachedCards();
              if (
                location.href !== url ||
                session !== this.runtime.host.session
              ) {
                return;
              }
              if (opened.url !== this.runtime.linkedBook?.url) {
                this.runtime.solidPeopleExtraBooks.set(opened.url, opened);
                this.runtime.solidPeopleHiddenBooks?.delete(opened.url);
                this.actions.solidPeopleRememberBooks?.();
              }
              this.actions.refreshPeople();
              sources = this.runtime.solidPeopleSources.get(id) || [];
            }
            catch {}
          }
        }
        if (!sources.some((entry) => (entry.book?.url || '') === origin)) {
          if (!this.runtime.profile.saving) {
            await this.actions.selectContact(null);
          }
          const session = this.runtime.host.session;
          const externalUrl =
            origin &&
            /^https?:\/\//i.test(origin) &&
            session &&
            !session.disconnected;
          if (externalUrl) {
            this.runtime.host.notify(
              'Open the address book containing this contact to view it.',
              {
                action: {
                  label: 'Open address book',
                  run: () =>
                    this.runtime.host.run(async () => {
                      const owner =
                        this.runtime.collectionOwner || session.webId;
                      const opened = new this.api.LinkedAddressBook(
                        owner,
                        origin
                      );
                      await opened.open(session);
                      await opened.loadCachedCards();
                      if (opened.url !== this.runtime.linkedBook?.url) {
                        this.runtime.solidPeopleExtraBooks.set(
                          opened.url,
                          opened
                        );
                        this.runtime.solidPeopleHiddenBooks?.delete(opened.url);
                        this.actions.solidPeopleRememberBooks?.();
                      }
                      this.actions.refreshPeople();
                      await this.actions.solidPeopleRoute();
                    })
                }
              }
            );
          }
          else {
            this.runtime.host.message(
              'Open the address book containing this contact to view it.'
            );
          }
          list.scrollIntoView({ block: 'nearest', inline: 'start' });
          return;
        }
        if (
          this.runtime.selected !== id ||
          this.runtime.profile.subject?.id !== id
        ) {
          if (this.runtime.profile.saving) {
            this.runtime.host.message(
              'Finish the open edit before changing contact.'
            );
            history.replaceState(
              history.state,
              '',
              this.actions.solidPeopleHref(this.runtime.selected)
            );
            return;
          }
          await this.actions.selectContact(id);
        }
        if (location.href !== url || this.runtime.selected !== id) {
          return;
        }
        this.data.solidPeopleTarget = { id: decodeURIComponent(route) };
        await this.binding.whenIdle();
        if (location.href === url) {
          pane.scrollIntoView({ block: 'nearest', inline: 'start' });
          pane.focus({ preventScroll: true });
          if (
            this.runtime.solidPeopleEditing &&
            !this.runtime.profile.saving &&
            this.runtime.profile.options.editable &&
            !this.runtime.widget.draft()
          ) {
            this.commands.call('editProfile');
          }
        }
      });
    }
  },
  commands: {
    solidPeopleBack(button) {
      if (history.state?.solidPeopleFromList) {
        history.back();
      }
      else if (location.hash.startsWith('#solid-person/')) {
        location.replace(this.actions.solidPeopleHref(null));
      }
      else {
        this.commands.call('solidShowList', button);
      }
    }
  }
};
