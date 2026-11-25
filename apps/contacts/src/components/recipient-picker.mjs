import template from '../recipient-picker.html' with { type: 'text' };
import styles from './recipient-picker.css' with { type: 'text' };

export const swbRecipientPicker = {
  templates: { 'swb-contacts-recipient-picker': template },
  styles: { 'swb-contacts-recipient-picker': styles },
  commands: {
    swb_searchRecipients(input) {
      this.data.peopleModel.state.options.recipientSearch = input.value;
    },
    swb_chooseRecipient(_button, id) {
      return this.runtime.host.run(() => this.actions.swb_prepareRecipient(id));
    },
    swb_useRecipient() {
      return this.runtime.host.run(() => this.actions.swb_returnRecipient());
    },
    swb_useWebId(_button, webId) {
      return this.runtime.host.run(() =>
        this.actions.swb_returnRecipient(webId)
      );
    },
    swb_cancelRecipient() {
      return this.runtime.host.run(() =>
        this.actions.swb_finishRecipient({
          error: {
            code: 'cancelled',
            message: 'Recipient selection cancelled.'
          }
        })
      );
    }
  },
  actions: {
    async swb_prepareRecipient(id, registered) {
      const request = this.runtime.recipientRequest;
      if (!request) {
        return;
      }
      this.data.swb_recipientUse = { disabled: '' };
      this.runtime.recipientId = null;
      this.runtime.preparedRecipient = null;
      this.data.swb_recipientSelected = '';
      this.data.swb_recipientDescription = '';
      this.data.swb_recipientWebIds = [];
      const preparation = (this.runtime.recipientPreparation || 0) + 1;
      this.runtime.recipientPreparation = preparation;
      const book = this.runtime.linkedBook;
      const node = registered || (book
        ? await book.card(id, this.runtime.host.session)
        : this.runtime.store.collection.get(id));
      if (
        this.runtime.recipientRequest !== request ||
        this.runtime.recipientPreparation !== preparation ||
        !node ||
        !this.api.isPerson(node)
      ) {
        return;
      }
      if (request.input.mode === 'webid') {
        this.runtime.recipientId = id;
        const identities = this.api.contactWebIds(node);
        this.data.swb_recipientWebIds = identities.map((webId) => ({ webId }));
        this.data.swb_recipientSelected = this.api.profileLabel(node);
        this.data.swb_recipientStatus = identities.length
          ? 'Choose the WebID to send.'
          : 'This contact has no saved WebID.';
        return;
      }
      const prepared = await this.api.describeRecipient(
        node,
        registered || book ? id : this.runtime.contactsResource
      );
      if (
        this.runtime.recipientRequest !== request ||
        this.runtime.recipientPreparation !== preparation
      ) {
        return;
      }
      this.runtime.recipientId = id;
      this.runtime.preparedRecipient = prepared;
      this.data.swb_recipientSelected =
        this.api.profileLabel(node) + ' — ' + id;
      this.data.swb_recipientDescription = prepared.description.turtle;
      this.data.swb_recipientUse = { disabled: null };
    },
    swb_renderRecipientPicker() {
      const pending = this.runtime.recipientRequest;
      const webIdOnly = pending?.input.mode === 'webid';
      this.data.swb_recipientHeading = webIdOnly
        ? 'Choose a WebID'
        : 'Select a recipient';
      this.data.swb_recipientDisclosure = webIdOnly
        ? 'Only the WebID you choose will be sent.'
        : 'Review the selected contact card before sending it.';
      this.data.swb_recipientCard = { hidden: webIdOnly ? '' : null };
      this.data.swb_recipientWebIds = [];
      this.data.swb_recipientPicker = {
        hidden: pending || this.runtime.host.task ? null : ''
      };
      this.data.swb_contactEditor = {
        hidden: pending || this.runtime.host.task ? '' : null
      };
      this.data.swb_recipientUse = { disabled: '' };
      this.data.swb_recipientSelected = '';
      this.data.swb_recipientDescription = '';
      this.runtime.preparedRecipient = null;
      this.runtime.recipientId = null;
    },
    swb_receiveRecipient(event) {
      let error;
      if (this.runtime.recipientRequest || this.runtime.returningRecipient) {
        error = { code: 'busy', message: 'Contacts is selecting a recipient.' };
      }
      else if (
        event.capability !== this.api.selectRecipientCapability ||
        !event.input ||
        typeof event.input !== 'object' ||
        Array.isArray(event.input) ||
        Object.keys(event.input).some(
          (key) => !['@context', 'mode'].includes(key)
        ) ||
        ![undefined, 'webid', 'card'].includes(event.input.mode)
      ) {
        error = { code: 'invalid', message: 'Unsupported recipient request.' };
      }
      if (error) {
        return this.runtime.host.managed.respond(event.id, { error });
      }
      this.runtime.recipientOwner = this.runtime.host.selectedWebId || '';
      this.runtime.recipientBook = this.runtime.collectionKey;
      this.runtime.recipientRequest = event;
      const options = this.data.peopleModel.state.options;
      options.recipientSearch = '';
      options.pickingRecipient = true;
      this.actions.swb_renderRecipientPicker();
      this.data.swb_recipientSource =
        this.runtime.linkedBook?.url || this.runtime.contactsResource;
      this.data.swb_recipientRequester = event.requester?.origin || '';
      this.data.swb_recipientStatus =
        'Showing contacts saved on this device. Uncached contacts are unavailable here.';
      this.runtime.host.managed.presentationReady();
    },
    swb_cancelRecipientRequest(event) {
      if (this.runtime.recipientRequest?.id !== event.id) {
        return;
      }
      this.runtime.recipientRequest = null;
      this.data.peopleModel.state.options.pickingRecipient = false;
      this.actions.swb_renderRecipientPicker();
    },
    async swb_returnRecipient(webId) {
      const request = this.runtime.recipientRequest;
      const id = this.runtime.recipientId;
      const book = this.runtime.linkedBook;
      const node =
        id &&
        (book ? book.cards.get(id) : this.runtime.store.collection.get(id));
      if (!request || !node || !this.api.isPerson(node)) {
        throw new Error('contacts: Choose a recipient from the current book.');
      }
      if (
        this.runtime.recipientOwner !==
          (this.runtime.host.selectedWebId || '') ||
        this.runtime.recipientBook !== this.runtime.collectionKey
      ) {
        await this.actions.swb_finishRecipient({
          error: {
            code: 'cancelled',
            message: 'The account or address book changed.'
          }
        });
        return;
      }
      if (request.input.mode === 'webid') {
        if (
          !this.api.contactWebIds(node).includes(webId) ||
          !this.data.swb_recipientWebIds.some((entry) => entry.webId === webId)
        ) {
          throw new Error('contacts: Select a current WebID for this contact.');
        }
        return this.actions.swb_finishRecipient({ result: { '@id': webId } });
      }
      const result = await this.api.describeRecipient(
        node,
        book ? id : this.runtime.contactsResource
      );
      if (this.runtime.recipientRequest !== request) {
        return;
      }
      if (
        this.runtime.recipientOwner !==
          (this.runtime.host.selectedWebId || '') ||
        this.runtime.recipientBook !== this.runtime.collectionKey
      ) {
        await this.actions.swb_finishRecipient({
          error: {
            code: 'cancelled',
            message: 'The account or address book changed.'
          }
        });
        return;
      }
      if (
        result.description.turtle !==
        this.runtime.preparedRecipient?.description.turtle
      ) {
        throw new Error(
          'contacts: Contact details changed. Select it again to review.'
        );
      }
      await this.actions.swb_finishRecipient({ result });
    },
    async swb_finishRecipient(response) {
      const pending = this.runtime.recipientRequest;
      if (!pending || this.runtime.returningRecipient) {
        return;
      }
      this.runtime.returningRecipient = true;
      try {
        await this.runtime.host.managed.respond(pending.id, response);
      }
      finally {
        this.runtime.returningRecipient = false;
        this.actions.swb_cancelRecipientRequest(pending);
      }
    }
  }
};
