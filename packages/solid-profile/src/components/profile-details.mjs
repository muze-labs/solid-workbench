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
      const photoList = profile.values.photos.split('\n').filter(Boolean);
      const firstPhoto = photoList[0];
      for (const url of photoList) {
        try {
          const src = await this.api.profile.photoUrl(
            url,
            (blob) => {
              if (current() && url === firstPhoto) {
                this.actions.solidPeopleRememberPhoto?.(url, blob);
              }
            },
            this.runtime.host?.session
          );
          if (!current()) {
            URL.revokeObjectURL(src);
            return;
          }
          profile.photoUrls.push(src);
          if (url === firstPhoto && !this.actions.solidPeopleRememberPhoto) {
            this.data.profile.portrait = { src, hidden: null };
          }
          const extra = profile.photoUrls.slice(1);
          this.data.profile.photoViews = extra.map((item) => ({
            image: { src: item, alt: 'Photo of ' + this.data.profile.title }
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
      // A second saved name is shown under its field, because changing the
      // given or family name replaces it.
      const otherNames = subject
        ? this.api.profile.otherSavedNames(subject)
        : { givenName: '', familyName: '' };
      const alsoSaved = (value) =>
        value
          ? 'also saved: ' +
            value.split('\n').join(', ') +
            ' · changing this name replaces it'
          : '';
      this.data.profile.otherNames = {
        givenName: alsoSaved(otherNames.givenName),
        familyName: alsoSaved(otherNames.familyName)
      };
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
      // Several organisation names, one per line, read as a list. An
      // identifier saved as a name is not shown.
      const organizations = (values.organization || '')
        .split('\n')
        .filter((name) => name && !/^(urn:|https?:\/\/)/iu.test(name))
        .join(', ');
      this.data.profile.contactByline = [values.role, organizations]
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
      const photoList = values.photos.split('\n').filter(Boolean);
      const hasCachedPortrait = Boolean(this.data.profile.portrait?.src);
      Object.assign(this.data.profile, values, {
        visibility: { hidden: subject ? null : '' },
        photoViews: [],
        photoStatus: '',
        photoAction: {
          hidden:
            photoList.length > 1 || (photoList.length === 1 && !hasCachedPortrait)
              ? null
              : ''
        },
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
      return (
        field.name !== 'photos' &&
        Boolean(this.actions.profileDetailValue(field, values))
      );
    },
    profileDetail(field, values) {
      return {
        label: field.label,
        value: this.actions.profileDetailValue(field, values)
      };
    },
    // An organisation is shown by name. An identifier saved as its name by
    // an earlier People build is left out.
    profileDetailValue(field, values) {
      const value = values[field.name] || '';
      if (field.name !== 'organization') {
        return value;
      }
      return value
        .split('\n')
        .filter((name) => !/^(urn:|https?:\/\/)/iu.test(name.trim()))
        .join('\n');
    }
  }
};
