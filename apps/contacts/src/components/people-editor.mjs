import card from '../person.html?template' with { type: 'text' };

export const solidPeopleEditor = {
  templates: { 'solid-people-card': card },
  actions: {
    solidPeopleEditRows(values) {
      this.actions.solidPeopleSetEditMode(true);
      this.data.solidPeoplePhotoLabel = values.photos
        ? 'change photo'
        : 'add photo';
      this.data.solidPeopleContactGroups = ['phone', 'email', 'website'].map(
        (id) => ({
          id,
          add: 'add ' + id,
          rows: values[id]
            .split('\n')
            .filter(Boolean)
            .map((value) => this.actions.solidPeopleValueRow(id, value))
        })
      );
    },
    solidPeopleValueRow(field, value) {
      return {
        id: crypto.randomUUID(),
        value,
        label: field,
        remove: { 'aria-label': 'Remove ' + field }
      };
    },
    solidPeopleSaveValues(group) {
      this.actions.profileUpdateDraft(
        group.id,
        group.rows.map((row) => row.value).join('\n')
      );
    }
  },
  commands: {
    solidPeopleEditPhoto(button) {
      if (this.data.profile.linkActions.hidden === null) {
        return this.commands.call('swb_chooseProfileLink', button, 'photos');
      }
      button.form.elements.photos.focus();
    },
    async solidPeopleAddValue(button, id) {
      const group = this.data.solidPeopleContactGroups.find(
        (item) => item.id === id
      );
      group.rows = [...group.rows, this.actions.solidPeopleValueRow(id, '')];
      await this.binding.whenIdle();
      const inputs = button.closest('section').querySelectorAll('input');
      inputs[inputs.length - 1]?.focus();
    },
    solidPeopleContactValue(input, id) {
      for (const group of this.data.solidPeopleContactGroups) {
        const row = group.rows.find((item) => item.id === id);
        if (row) {
          row.value = input.value;
          this.actions.solidPeopleSaveValues(group);
          return;
        }
      }
    },
    async solidPeopleRemoveValue(button, id) {
      const section = button.closest('section');
      for (const group of this.data.solidPeopleContactGroups) {
        const index = group.rows.findIndex((item) => item.id === id);
        if (index !== -1) {
          group.rows = group.rows.filter((item) => item.id !== id);
          this.actions.solidPeopleSaveValues(group);
          await this.binding.whenIdle();
          const next =
            section.querySelectorAll('input')[index] ||
            section.querySelector('.contact-edit-add');
          next?.focus();
          return;
        }
      }
    }
  }
};
