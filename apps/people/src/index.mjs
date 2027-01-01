import {
  contactKind,
  applyContactKinds,
  applyContactEdits
} from './contact-kinds.mjs';
import '@muze-labs/solid-app-data/simply-runtime.mjs';
import '@muze-labs/solid-app-data/jaqt-runtime.mjs';
import { describeRecipient } from '@muze-labs/solid-app-data/recipient.mjs';
import {
  newBookCard,
  parsePhoneContacts,
  importLinkedCard,
  importDeviceCard
} from './phone-import.mjs';
import { discoverContactCollections } from './discover-address-books.mjs';
import { loadRegisteredResource } from '@muze-labs/solid-app-data/registered-resources.mjs';
import { createBookGroup } from './book-groups.mjs';
import {
  configuredAddressBook,
  LinkedAddressBook
} from './linked-address-book.mjs';
import {
  prepareBookChange,
  confirmBookChange,
  unsafeDocuments
} from './address-book-changes.mjs';
import {
  selectRecipientCapability,
  recipientId
} from '@muze-labs/solid-app-data/capabilities.mjs';
import {
  solidConfirm,
  solidDialog,
  solidListDetails,
  solidToolbar
} from '@muze-labs/solid-design';
import accountTemplate from './account-view.html?template' with { type: 'text' };
import { shell } from '@muze-labs/solid-app-ui';
import {
  openCollection,
  recoverCollection,
  isPerson
} from '@muze-labs/solid-app-data/collection.mjs';
import { prefixes, httpUrl } from '@muze-labs/solid-app-data';
import { AppState } from '@muze-labs/solid-app-data/app-state.mjs';
import { peoplePropertyDefinitions } from './people-vocabulary.mjs';
import {
  groupPeople,
  mergedPerson,
  contactActions,
  organizationLinks,
  organizationLinkPredicates,
  organizationMembers,
  applyOrganizationLinks,
  applyPersonIdentity,
  recipientReview
} from './people-records.mjs';
import {
  apps,
  named,
  stateRoot
} from '@muze-labs/solid-app-data/state-rdf.mjs';
import {
  exposeDefinition,
  prepareDefinition
} from '@muze-labs/solid-app-data/definition.mjs';
import {
  profileLabel,
  contactWebIds,
  contactListLabel,
  contactSortKey,
  readProfile,
  applyProfileEdits,
  validProfileInput,
  scalarPredicates
} from '@muze-labs/solid-profile';
import {
  profileView,
  profileComponents,
  profileDefaults,
  profileSources
} from '@muze-labs/solid-profile/view.mjs';
import { writeDraft, readDraft } from '@muze-labs/solid-profile/state.mjs';
import {
  solidPeopleList,
  swbPeopleZoom,
  solidPeopleEditor,
  solidPeopleProperties,
  solidPeopleNavigation,
  solidPeopleBooks,
  solidPeopleOrganizations,
  swbBookGroups,
  swbPhoneImport,
  solidPeopleEditing,
  solidPeopleSession,
  swbRecipientPicker
} from './features.mjs';
import sources from './features.mjs?entries';
import collectionSource from '@muze-labs/solid-app-data/collection.mjs?source';

const host = shell({
  toastMessages: true,
  errorToasts: true,
  templates: { account: accountTemplate }
});
const definition = {
  container: host.main,
  components: {
    solidConfirm,
    solidDialog,
    solidListDetails: { ...solidListDetails, styles: {} },
    solidToolbar,
    ...profileComponents,
    swbBookGroups,
    swbPhoneImport,
    solidPeopleList,
    swbPeopleZoom,
    solidPeopleEditor,
    solidPeopleProperties,
    solidPeopleNavigation,
    solidPeopleBooks,
    solidPeopleOrganizations,
    solidPeopleEditing,
    solidPeopleSession,
    swbRecipientPicker
  },
  data: {
    swb_recipientPicker: { hidden: '' },
    swb_contactEditor: { hidden: host.task ? '' : null },
    swb_recipientUse: { disabled: '' },
    swb_recipientSource: '',
    swb_recipientRequester: '',
    swb_recipientSelected: '',
    swb_recipientDescription: '',
    swb_recipientCard: { hidden: null },
    swb_recipientWebIds: [],
    swb_recipientHeading: 'Select a recipient',
    swb_recipientDisclosure: '',
    swb_letterGroups: [],
    swb_zoomVisibility: { hidden: '' },
    swb_zoomPanel: { hidden: '' },
    solidPeopleIndexTiles: [],
    swb_importRows: [],
    swb_importBusy: { disabled: null },
    swb_importStatus: '',
    swb_importLinkedLabel: '',
    swb_importLinkedOption: { disabled: '' },
    swb_bookName: 'Device address book',
    swb_bookError: '',
    swb_registeredBooks: [],
    swb_registeredContacts: [],
    swb_registeredContactVisibility: { hidden: '' },
    swb_discoveryStatus: '',
    swb_groupError: '',
    swb_memberships: [],
    swb_affectedGroups: [],
    swb_localBookActions: { hidden: null },
    swb_linkedBookActions: { hidden: '' },
    swb_recipientStatus: 'Waiting for a recipient request…',
    profile: profileDefaults(),
    solidConfirm: {
      context: '',
      title: '',
      message: '',
      detail: '',
      detailState: { hidden: '' },
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      accept: {
        class: 'solid-button solid-button-primary solid-confirm-accept'
      }
    },
    solidPeopleContactGroups: [],
    solidPeopleOrganizationSuggestions: [],
    solidPeopleOrgListVisibility: { hidden: '' },
    solidPeoplePhotoLabel: 'add photo',
    peopleModel: null,
    empty: '',
    visibility: { hidden: '' }
  },
  api: {
    httpUrl,
    peoplePropertyDefinitions,
    groupPeople,
    mergedPerson,
    contactActions,
    named,
    stateRoot,
    contactKind,
    applyContactEdits,
    applyContactKinds,
    organizationLinks,
    organizationMembers,
    applyOrganizationLinks,
    applyPersonIdentity,
    recipientReview,
    newBookCard,
    parsePhoneContacts,
    importLinkedCard,
    importDeviceCard,
    createBookGroup,
    discoverContactCollections,
    loadRegisteredResource,
    configuredAddressBook,
    LinkedAddressBook,
    prepareBookChange,
    confirmBookChange,
    unsafeDocuments,
    selectRecipientCapability,
    recipientId,
    describeRecipient,
    openCollection,
    recoverCollection,
    isPerson,
    prefixes,
    AppState,
    apps,
    profileLabel,
    contactWebIds,
    contactListLabel,
    contactSortKey,
    readProfile,
    applyProfileEdits,
    validProfileInput,
    // The profile fields and the organisation links are replaced as a
    // whole when a device sync finds a newer copy.
    scalarPredicates: [...scalarPredicates, ...organizationLinkPredicates],
    profileView,
    writeDraft,
    readDraft
  },
  runtime: { host, selected: null, solidPeopleExtraBooks: new Map() }
};
const ui = simply.app(prepareDefinition(definition));
exposeDefinition(ui, { ...profileSources, ...sources });
host.inspectApp = ui;
ui.definition.modules = {
  collection: {
    sourceUrl: collectionSource,
    origin: 'packages/solid-app-data/src/collection.mjs',
    dependencies: ['oldm', 'simply.solid', '@muze-labs/solid-workspace']
  }
};
await ui.actions.initialize();
ui.eventBindings.start();
ui.definition.instances = {
  account: host.view
};
window.solidPeople = {
  host,
  ui,
  get store() {
    return ui.runtime.store;
  }
};
globalThis.muzeSolidPeopleApp = ui;
