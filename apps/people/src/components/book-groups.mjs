import template from '../book-groups.html' with { type: 'text' };

export const swbBookGroups = {
  templates: { 'swb-book-groups': template },
  commands: {
    swb_newGroup() {
      const dialog = this.container.querySelector('.swb-new-group');
      this.runtime.groupKey = crypto.randomUUID();
      this.data.swb_groupError = '';
      dialog.querySelector('form').reset();
      return this.actions.solidOpenDialog(dialog);
    },
    async swb_createGroup(form) {
      const book = this.runtime.linkedBook;
      const dialog = form.closest('dialog');
      try {
        await this.api.createBookGroup(
          book,
          form.elements.name.value.trim(),
          this.runtime.groupKey,
          this.runtime.host.requireSession()
        );
        if (book === this.runtime.linkedBook) {
          this.runtime.host.notify('Group created.');
          await this.actions.solidCloseDialog(dialog);
        }
      }
      catch (error) {
        this.data.swb_groupError = error.message;
      }
    },
    swb_editMemberships() {
      return this.runtime.host.run(async () => {
        const book = this.runtime.linkedBook;
        const id = this.runtime.selected;
        const sources = this.runtime.solidPeopleSources.get(id) || [];
        if (!book || !sources.some((entry) => entry.book === book)) {
          return;
        }
        const session = this.runtime.host.requireSession();
        const plan = await this.api.prepareBookChange(book, id, {}, session, {
          listGroups: true
        });
        if (
          book !== this.runtime.linkedBook ||
          id !== this.runtime.selected ||
          session !== this.runtime.host.session
        ) {
          return;
        }
        this.runtime.membershipEdit = {
          id,
          book,
          original: plan.choices,
          session
        };
        this.data.swb_memberships = plan.choices.map((item) => ({ ...item }));
        this.data.swb_groupError = plan.choices.length
          ? ''
          : 'This book has no groups. Use New group to create one.';
        this.actions.solidOpenDialog(
          this.container.querySelector('.swb-memberships')
        );
      });
    },
    async swb_reviewMemberships(form) {
      const { book, id, session, original } = this.runtime.membershipEdit;
      const current = () =>
        book === this.runtime.linkedBook &&
        id === this.runtime.selected &&
        session === this.runtime.host.session;
      if (!current()) {
        return;
      }
      try {
        const memberships = new Map();
        Array.from(form.elements)
          .filter((input) => input.name === 'member')
          .forEach((input, i) => {
            if (input.checked !== original[i].included) {
              memberships.set(original[i].id, input.checked);
            }
          });
        const plan = await this.api.prepareBookChange(book, id, {}, session, {
          memberships
        });
        if (!current()) {
          return;
        }
        if (plan.groups.length) {
          this.data.swb_affectedGroups = plan.groups;
          const dialog = this.container.querySelector('.swb-group-review');
          dialog.returnValue = '';
          const closed = new Promise((resolve) =>
            dialog.addEventListener('close', resolve, { once: true })
          );
          this.actions.solidOpenDialog(dialog);
          await closed;
          if (!current() || dialog.returnValue !== 'apply') {
            return;
          }
          const unsafeWrites = this.api.unsafeDocuments(plan).length > 0;
          if (
            unsafeWrites &&
            !(await this.actions.solidPeopleAllowUnsafeWrites())
          ) {
            return;
          }
          await this.api.confirmBookChange(book, plan, session, {
            unsafeWrites
          });
          await this.actions.selectContact(id);
          this.runtime.host.notify('Group memberships updated.');
        }
        await this.actions.solidCloseDialog(form.closest('dialog'));
      }
      catch (error) {
        this.data.swb_groupError = error.message;
      }
    }
  }
};
