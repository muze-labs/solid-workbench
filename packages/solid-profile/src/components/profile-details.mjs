import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import styles from './profile-details.css' with { type: 'text' };
import editorTemplate from '../editor.html' with { type: 'text' };

export const profileDetails = {
  styles: { 'swb-profile-details': styles },
  templates: { 'profile-editor': editorTemplate },
  commands: {
    async swb_viewPhotos() {
      const profile = this.runtime.profile;
      const subject = profile.subject;
      this.data.profile.photoAction = { hidden: '' };
      for (const url of profile.values.photos.split('\n').filter(Boolean)) {
        try {
          const src = await this.api.profile.photoUrl(url);
          if (profile.subject !== subject) {
            URL.revokeObjectURL(src);
            return;
          }
          profile.photoUrls.push(src);
          this.data.profile.photoViews = profile.photoUrls.map((src) => ({
            image: { src, alt: 'Photo of ' + this.data.profile.title }
          }));
        }
        catch (error) {
          if (profile.subject === subject) {
            this.data.profile.photoStatus =
              error.message || 'Could not load the photo.';
          }
        }
      }
    }
  },
  actions: {
    initializeProfileDetails() {
      const owner = this;
      const list = simply.model({
        data: [
          ...this.api.profile.fields,
          { name: 'postal', label: 'Postal addresses' }
        ],
        options: { values: {} }
      });
      list.addEffect(function (input) {
        return simply.effect(() => {
          const values = this.state.options.values;
          return jaqt
            .from(input.current)
            .where((field) => owner.actions.hasProfileDetail(field, values))
            .select((field) => owner.actions.profileDetail(field, values))
            .toArray();
        });
      });
      this.runtime.profile.details = list;
      this.runtime.profile.detailEffect = simply.effect(() => {
        this.data.profile.details = list.view.current;
      });
    },
    showProfile(subject, settings = {}) {
      for (const url of this.runtime.profile.photoUrls || []) {
        URL.revokeObjectURL(url);
      }
      this.runtime.profile.photoUrls = [];
      this.runtime.profile.subject = subject;
      this.runtime.profile.options = settings;
      const values = subject
        ? this.api.profile.readProfile(subject)
        : Object.fromEntries(
            this.api.profile.fields.map((field) => [field.name, ''])
          );
      this.runtime.profile.values = values;
      this.runtime.profile.draftValues = { ...values };
      const addresses = subject
        ? this.api.profile.readAddresses?.(subject) || []
        : [];
      this.runtime.profile.originalAddresses = addresses;
      this.runtime.profile.draftAddresses = addresses.map((row) => ({
        ...row
      }));
      this.runtime.profile.addressesChanged = false;
      this.data.profile.addresses = this.runtime.profile.draftAddresses;
      this.runtime.profile.details.state.options.values = {
        ...values,
        postal: addresses.map((row) => row.label).join('\n')
      };
      Object.assign(this.data.profile, values, {
        visibility: { hidden: subject ? null : '' },
        photoViews: [],
        photoStatus: '',
        photoAction: { hidden: values.photos ? null : '' },
        linkActions: {
          hidden:
            this.runtime.host?.managed?.ready && !this.runtime.host.task
              ? null
              : ''
        },
        empty: subject ? '' : this.runtime.profile.emptyText,
        detailsVisibility: { hidden: null },
        formVisibility: { hidden: '' },
        // A host may place its edit action beside other app-owned actions.
        editVisibility: {
          hidden:
            subject && settings.editable && settings.showEditButton !== false
              ? null
              : ''
        },
        title: subject ? this.api.profile.profileLabel(subject) : '',
        id: subject?.id || '',
        sourceLabel: settings.sourceLabel || '',
        noDetails:
          addresses.length || Object.values(values).some(Boolean)
            ? ''
            : 'No profile details yet.',
        error: ''
      });
    },
    cleanupProfile() {
      for (const url of this.runtime.profile.photoUrls || []) {
        URL.revokeObjectURL(url);
      }
      simply.destroy(this.runtime.profile.detailEffect);
      this.runtime.profile.details.destroy();
    },
    hasProfileDetail(field, values) {
      return Boolean(values[field.name]);
    },
    profileDetail(field, values) {
      return { label: field.label, value: values[field.name] };
    }
  }
};
