import styles from './profile-editing.css' with { type: 'text' };
import {
  colourTiles,
  normalizeHex,
  pictureColorStyle
} from '../colours.mjs';
export const profileEditing = {
  styles: { 'swb-profile-editing': styles },
  commands: {
    async swb_chooseProfileLink(_button, field) {
      const host = this.runtime.host;
      const subject = this.runtime.profile.subject;
      const owner = host.selectedWebId;
      const photo = field === 'photos';
      const api = this.api.profile;
      try {
        const provider = api.launchUrl(
          new URL(photo ? '../files/' : '../people/', location.href).href,
          { webId: owner }
        );
        const request = photo
          ? {
              mode: 'open',
              accept: [...api.photoMediaTypes],
              defaultFolder: 'pictures'
            }
          : { mode: 'webid' };
        const result = await host.muzeSolidUiInvoke(
          photo ? api.browseCapability : api.selectRecipientCapability,
          provider,
          request,
          photo ? 'Choose a profile photo' : 'Choose a public contact'
        );
        if (
          subject !== this.runtime.profile.subject ||
          owner !== host.selectedWebId ||
          this.data.profile.formVisibility.hidden !== null
        ) {
          return;
        }
        api.selectionUrl(result);
        const values = this.runtime.profile.draftValues[field]
          .split('\n')
          .filter(Boolean);
        if (!values.includes(result['@id'])) {
          this.actions.profileUpdateDraft(
            field,
            [...values, result['@id']].join('\n')
          );
        }
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          this.data.profile.error = error.message;
        }
      }
    },
    swb_addressChanged(element, key) {
      const profile = this.runtime.profile;
      const row = profile.draftAddresses.find((entry) => entry.key === key);
      if (row) {
        row[element.name] = element.value;
        profile.addressesChanged = true;
        this.api.profile.onChange();
      }
    },
    swb_addAddress() {
      const profile = this.runtime.profile;
      profile.draftAddresses.push({
        key: 'new:' + crypto.randomUUID(),
        label: 'New address',
        street: '',
        city: '',
        region: '',
        postalCode: '',
        country: ''
      });
      this.data.profile.addresses = [...profile.draftAddresses];
      profile.addressesChanged = true;
      this.api.profile.onChange();
      requestAnimationFrame(() =>
        this.container
          .querySelector(
            '.swb-profile-form [data-simply-list="profile.addresses"] fieldset:last-of-type input'
          )
          ?.focus()
      );
    },
    swb_removeAddress(element, key) {
      const profile = this.runtime.profile;
      profile.draftAddresses = profile.draftAddresses.filter(
        (row) => row.key !== key
      );
      this.data.profile.addresses = [...profile.draftAddresses];
      profile.addressesChanged = true;
      this.api.profile.onChange();
      this.container
        .querySelector('[data-simply-command="swb_addAddress"]')
        ?.focus();
    },
    profileChanged(element) {
      this.actions.profileUpdateDraft(element.name, element.value);
    },
    swb_pickProfileColour(input, field) {
      if (!['backgroundColor', 'highlightColor'].includes(field)) {
        return;
      }
      const hex = normalizeHex(input.value);
      if (hex) {
        this.actions.profileUpdateDraft(field, hex);
      }
    },
    swb_discardProfileDraft() {
      const options = this.runtime.profile.options;
      if (options.onDiscard) {
        return options.onDiscard();
      }
      this.actions.profileCancelEdit();
    },
    editProfile() {
      if (this.actions.profileBeginEdit()) {
        requestAnimationFrame(() =>
          this.container
            .querySelector('.swb-profile-card form')
            .elements.name.focus({ preventScroll: true })
        );
      }
    },
    cancelProfile() {
      this.actions.profileCancelEdit();
    },
    saveProfile(form) {
      const edits = Object.fromEntries(
        this.api.profile.fields.map((field) => [
          field.name,
          form.elements.namedItem(field.name)?.value ??
            this.runtime.profile.draftValues[field.name]
        ])
      );
      Object.assign(edits, this.actions.solidPeoplePropertyValues?.());
      if (this.runtime.profile.addressesChanged) {
        edits.addresses = this.runtime.profile.draftAddresses;
      }
      return this.actions.profileSaveEdits(edits);
    }
  },
  actions: {
    profileRefreshColours(values) {
      this.data.profile.backgroundTiles = colourTiles(
        'backgroundColor',
        values.backgroundColor
      );
      this.data.profile.highlightTiles = colourTiles(
        'highlightColor',
        values.highlightColor
      );
      this.data.profile.backgroundColorPicker =
        normalizeHex(values.backgroundColor) || '#0050ef';
      this.data.profile.highlightColorPicker =
        normalizeHex(values.highlightColor) || '#0050ef';
      this.data.profile.pictureAttributes = {
        ...this.data.profile.pictureAttributes,
        style: pictureColorStyle(
          values.backgroundColor,
          values.highlightColor
        )
      };
    },
    profileUpdateDraft(name, value) {
      if (this.api.profile.fields.some((field) => field.name === name)) {
        this.runtime.profile.draftValues[name] = value;
        this.data.profile[name] = value;
        if (name === 'backgroundColor' || name === 'highlightColor') {
          this.actions.profileRefreshColours(this.runtime.profile.draftValues);
        }
      }
      this.api.profile.onChange();
    },
    profileBeginEdit() {
      if (
        !this.runtime.profile.subject ||
        !this.runtime.profile.options.editable ||
        this.runtime.profile.saving
      ) {
        return false;
      }
      this.actions.solidPeopleShowProperties?.(this.runtime.profile.subject);
      this.actions.solidPeopleEditRows?.(this.runtime.profile.draftValues);
      this.data.profile.formVisibility = { hidden: null };
      this.data.profile.detailsVisibility = { hidden: '' };
      this.api.profile.onChange();
      return true;
    },
    profileCancelEdit() {
      if (this.runtime.profile.saving) {
        return;
      }
      this.actions.solidPeopleSetEditMode?.(false);
      this.runtime.profile.draftValues = { ...this.runtime.profile.values };
      this.runtime.profile.draftAddresses =
        this.runtime.profile.originalAddresses.map((row) => ({ ...row }));
      this.runtime.profile.addressesChanged = false;
      Object.assign(this.data.profile, this.runtime.profile.values, {
        addresses: this.runtime.profile.draftAddresses,
        error: '',
        formVisibility: { hidden: '' },
        detailsVisibility: { hidden: null }
      });
      this.actions.profileRefreshColours(this.runtime.profile.values);
      this.api.profile.onChange();
    },
    async profileSaveEdits(edits) {
      const options = this.runtime.profile.options;
      if (!options.editable || !options.onSave || this.runtime.profile.saving) {
        return;
      }
      this.runtime.profile.saving = true;
      this.data.profile.error = '';
      this.data.profile.buttons = { disabled: '' };
      try {
        await options.onSave(edits);
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          this.data.profile.error = error.message || String(error);
        }
      }
      finally {
        this.runtime.profile.saving = false;
        this.data.profile.buttons = { disabled: null };
      }
    },
    profileDraft() {
      if (this.runtime.profile.saving) {
        throw new Error('profile-view: Wait for the profile save to finish.');
      }
      if (
        !this.runtime.profile.subject ||
        this.data.profile.formVisibility.hidden !== null
      ) {
        return null;
      }
      return {
        subject: this.runtime.profile.subject.id,
        ...(this.runtime.profile.addressesChanged
          ? {
              addresses: this.runtime.profile.draftAddresses.map((row) => ({
                ...row
              }))
            }
          : {}),
        values: { ...this.runtime.profile.draftValues }
      };
    },
    profileRestoreDraft(draft) {
      if (!draft) {
        return;
      }
      if (
        draft.subject !== this.runtime.profile.subject?.id ||
        !this.runtime.profile.options.editable ||
        !draft.values ||
        Object.values(draft.values).some((value) => typeof value !== 'string')
      ) {
        throw new Error('profile-view: Cannot restore this profile draft.');
      }
      const restored = Object.fromEntries(
        this.api.profile.fields.map((field) => [
          field.name,
          draft.values[field.name] ?? this.runtime.profile.values[field.name]
        ])
      );
      if (draft.addresses) {
        this.runtime.profile.draftAddresses = draft.addresses.map((row) => ({
          ...row
        }));
        this.data.profile.addresses = this.runtime.profile.draftAddresses;
        this.runtime.profile.addressesChanged = true;
      }
      this.runtime.profile.draftValues = { ...restored };
      this.actions.solidPeopleEditRows?.(restored);
      Object.assign(this.data.profile, restored, {
        formVisibility: { hidden: null },
        detailsVisibility: { hidden: '' }
      });
      this.actions.profileRefreshColours(restored);
    }
  }
};
