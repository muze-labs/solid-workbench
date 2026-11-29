import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import styles from './profile-details.css' with { type: 'text' };
import editorTemplate from '../editor.html?template' with { type: 'text' };
import {
  pictureColorStyle,
  profileInitials,
  colourTiles,
  normalizeHex,
  defaultProfileActions
} from '../colours.mjs';

export const profileDetails = {
  styles: { 'swb-profile-details': styles },
  templates: { 'profile-editor': editorTemplate },
  commands: {
    async swb_viewPhotos() {
      const profile = this.runtime.profile;
      const subject = profile.subject;
      const photos = this.runtime.solidPeoplePhotos;
      const current = () =>
        profile.subject === subject &&
        this.runtime.solidPeoplePhotos === photos;
      this.data.profile.photoAction = { hidden: '' };
      const firstPhoto = profile.values.photos.split('\n')[0];
      for (const url of profile.values.photos.split('\n').filter(Boolean)) {
        try {
          const src = await this.api.profile.photoUrl(url, (blob) => {
            if (current() && url === firstPhoto) {
              this.actions.solidPeopleRememberPhoto?.(url, blob);
            }
          });
          if (!current()) {
            URL.revokeObjectURL(src);
            return;
          }
          profile.photoUrls.push(src);
          this.data.profile.photoViews = profile.photoUrls.map((src) => ({
            image: { src, alt: 'Photo of ' + this.data.profile.title }
          }));
        }
        catch (error) {
          if (current()) {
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
      this.actions.solidPeopleShowProperties?.(subject);
      this.runtime.profile.values = values;
      this.runtime.profile.draftValues = { ...values };
      const addresses = subject
        ? this.api.profile.readAddresses?.(subject) || []
        : [];
      const colorStyle = pictureColorStyle(
        values.backgroundColor,
        values.highlightColor
      );
      if (this.api.contactActions) {
        this.data.profile.contactActions = subject
          ? this.api.contactActions(
              values,
              addresses,
              subject,
              this.runtime.solidPeopleSources?.get(this.runtime.selected) || []
            )
          : [];
        const row = subject ? this.actions.contactRow(subject) : null;
        this.data.profile.initials = row?.initials || '';
        this.data.profile.contactKind = row?.kind || '';
        this.data.profile.pictureAttributes = {
          class:
            'solid-people-card-picture contact-picture solid-record-picture' +
            (row?.kind === 'organisation'
              ? ' contact-picture-plain solid-record-picture-plain'
              : ''),
          style: colorStyle
        };
        this.data.profile.portrait = row?.portrait || { src: null, hidden: '' };
      }
      else {
        const label = subject ? this.api.profile.profileLabel(subject) : '';
        this.data.profile.contactActions = subject
          ? defaultProfileActions(values, addresses, subject).map((action) => ({
              ...action,
              link: { ...action.link, target: this.runtime.profile.linkTarget }
            }))
          : [];
        this.data.profile.initials = subject ? profileInitials(label) : '';
        this.data.profile.contactKind = settings.kind || '';
        this.data.profile.pictureAttributes = {
          class:
            'solid-people-card-picture contact-picture solid-record-picture',
          style: colorStyle
        };
        this.data.profile.portrait = { src: null, hidden: '' };
      }
      this.data.profile.pronouns = [
        values.subjectPronoun,
        values.objectPronoun
      ]
        .filter(Boolean)
        .join('/');
      this.data.profile.contactByline = [values.role, values.organization]
        .filter(Boolean)
        .join(' · ');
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
      const syncState = settings.syncState || null;
      this.data.profile.syncVisibility = {
        hidden: subject && syncState ? null : ''
      };
      if (syncState) {
        this.data.profile.syncAttributes = {
          class: 'solid-sync solid-sync-' + syncState.kind
        };
        this.data.profile.syncIcon = {
          href: '../assets/feather-icons.svg#' + syncState.icon
        };
        this.data.profile.syncText = syncState.text;
        this.data.profile.discardVisibility = {
          hidden: syncState.discardable ? null : ''
        };
      }
      else {
        this.data.profile.syncText = '';
        this.data.profile.discardVisibility = { hidden: '' };
      }
      this.data.profile.publicNotice = settings.publicNotice || '';
      this.data.profile.publicVisibility = {
        hidden: subject && settings.publicNotice ? null : ''
      };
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
