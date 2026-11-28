import '@muze-labs/solid-app-data/simply-runtime.mjs';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import {
  createSolidMetroClient,
  httpUrl,
  requireOk
} from '@muze-labs/solid-app-data';
import { launchUrl } from '@muze-labs/solid-app-data/launch.mjs';
import {
  browseCapability,
  selectRecipientCapability,
  selectionUrl
} from '@muze-labs/solid-app-data/capabilities.mjs';
import { fields, readProfile, readAddresses, profileLabel } from './index.mjs';
import { profileDetails, profileEditing } from './features.mjs';
import sources from './features.mjs?entries';

export const profileComponents = { profileDetails, profileEditing };
export const profileSources = sources;
export const profileApi = {
  fields,
  launchUrl,
  browseCapability,
  selectRecipientCapability,
  selectionUrl,
  async photoUrl(value, onPhoto) {
    const url = httpUrl(value);
    const client = createSolidMetroClient(url, { oidc: false, oldm: false });
    const response = requireOk(
      await client.get(url, { headers: { Accept: 'image/*' } })
    );
    const blob = await response.blob();
    if (
      ![
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp',
        'image/avif'
      ].includes(blob.type)
    ) {
      throw new Error(
        'solid-profile: Choose a PNG, JPEG, GIF, WebP or AVIF photo.'
      );
    }
    onPhoto?.(blob);
    return URL.createObjectURL(blob);
  },
  readProfile,
  readAddresses,
  profileLabel
};
export function profileDefaults(emptyText = 'No profile selected.') {
  return {
    empty: emptyText,
    visibility: { hidden: '' },
    detailsVisibility: { hidden: null },
    formVisibility: { hidden: '' },
    editVisibility: { hidden: '' },
    buttons: { disabled: null },
    title: '',
    id: '',
    sourceLabel: '',
    details: [],
    photoAction: { hidden: '' },
    linkActions: { hidden: '' },
    additionalProperties: { hidden: '' },
    portrait: { src: null, hidden: '' },
    photoViews: [],
    photoStatus: '',
    addresses: [],
    noDetails: '',
    error: '',
    ...Object.fromEntries(fields.map((field) => [field.name, '']))
  };
}

// The app supplies persistence policy; both Contacts and Profile register the
// same editable datasets in their own SimplyFlow instance.
export function profileView(
  container,
  {
    app: owner,
    emptyText = 'No profile selected.',
    onChange = () => {},
    overrides = {}
  } = {}
) {
  let view = owner;
  if (!view) {
    const definition = {
      container,
      components: profileComponents,
      data: { profile: profileDefaults(emptyText) },
      api: {},
      runtime: {},
      ...overrides
    };
    view = simply.app(prepareDefinition(definition));
    exposeDefinition(view, sources);
  }
  view.api.profile = { ...profileApi, onChange };
  view.runtime.profile = {
    emptyText,
    subject: null,
    options: {},
    values: {},
    draftValues: {},
    saving: false
  };
  Object.assign(view.data.profile, profileDefaults(emptyText));
  view.actions.initializeProfileDetails();
  return {
    app: view,
    draft: (...args) => view.actions.profileDraft(...args),
    restoreDraft: (...args) => view.actions.profileRestoreDraft(...args),
    show: (...args) => view.actions.showProfile(...args),
    destroy: (...args) => view.actions.cleanupProfile(...args)
  };
}
