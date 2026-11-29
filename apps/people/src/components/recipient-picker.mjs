import template from '../recipient-picker.html?template' with { type: 'text' };
import styles from './recipient-picker.css' with { type: 'text' };

export const swbRecipientPicker = {
  templates: { 'swb-people-recipient-picker': template },
  styles: { 'swb-people-recipient-picker': styles },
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
    async solidPeopleFocusReview() {
      await this.binding?.whenIdle();
      const heading = this.container?.querySelector(
        '.solid-people-review-title'
      );
      heading?.focus();
    },
    async solidPeopleRecipient(id, registered) {
      let entries, missing;
      if (registered) {
        entries = [{ node: registered, document: id, label: 'Linked contact' }];
        missing = [];
      }
      else {
        ({ entries, missing } = await this.actions.solidPeopleReadCards(id));
      }
      const node = entries[0].node;
      const sources = entries.map((entry) => entry.label);
      if (this.runtime.recipientRequest?.input.mode === 'webid') {
        const identities = new Set(
          entries.flatMap((entry) => this.api.contactWebIds(entry.node))
        );
        const pendingIds = new Set(
          entries.flatMap(
            (entry) => entry.book?.pendingCards.get(entry.node.id)?.webIds || []
          )
        );
        return {
          node,
          identities: [...identities],
          pendingIds,
          missing,
          sources
        };
      }
      const multiple =
        !registered && this.runtime.solidPeopleSources.get(id)?.length > 1;
      const contact = multiple
        ? await this.api.mergedPerson(id, entries)
        : {
            node,
            result: await this.api.describeRecipient(node, entries[0].document)
          };
      return { ...contact, missing, sources };
    },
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
      this.data.solidPeopleRecipientReview = [];
      this.data.swb_recipientWebIds = [];
      this.runtime.solidRegisteredRecipient = registered;
      const preparation = (this.runtime.recipientPreparation || 0) + 1;
      this.runtime.recipientPreparation = preparation;
      const { node, result, missing, sources, identities, pendingIds } =
        await this.actions.solidPeopleRecipient(id, registered);
      if (
        this.runtime.recipientRequest !== request ||
        this.runtime.recipientPreparation !== preparation ||
        !this.api.isPerson(node)
      ) {
        return;
      }
      this.runtime.recipientId = id;
      for (const row of this.data.peopleModel?.state.data || []) {
        row.recipientSelection = { 'aria-pressed': String(row.id === id) };
      }
      this.data.swb_recipientSelected = this.api.profileLabel(node);
      const partial = missing.length
        ? ' Partial card. Unavailable offline: ' + missing.join(', ') + '.'
        : '';
      if (request.input.mode === 'webid') {
        this.data.swb_recipientWebIds = identities.map((webId) => ({
          webId,
          pending: pendingIds.has(webId),
          label: pendingIds.has(webId)
            ? webId + ' · Pending group review'
            : webId
        }));
        this.data.swb_recipientStatus =
          (identities.length
            ? 'Choose the WebID to send.'
            : 'This contact has no saved WebID.') + partial;
        await this.actions.solidPeopleFocusReview?.();
        return;
      }
      this.runtime.preparedRecipient = result;
      this.runtime.solidPeopleReviewedSources = JSON.stringify([
        sources,
        missing
      ]);
      this.data.swb_recipientDescription = result.description.turtle;
      this.data.solidPeopleRecipientReview =
        this.api.recipientReview?.(result) || [];
      this.data.swb_recipientStatus =
        'Includes ' + sources.join(', ') + '.' + partial;
      this.data.swb_recipientUse = { disabled: null };
      await this.actions.solidPeopleFocusReview?.();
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
      this.data.solidPeopleRecipientReview = [];
      this.runtime.preparedRecipient = null;
      this.runtime.recipientId = null;
    },
    swb_receiveRecipient(event) {
      let error;
      if (this.runtime.recipientRequest || this.runtime.returningRecipient) {
        error = { code: 'busy', message: 'People is selecting a recipient.' };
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
      this.data.solidPeoplePickerSearch = {
        hidden: '',
        'aria-expanded': 'false'
      };
      options.recipientSearch = '';
      options.pickingRecipient = true;
      this.actions.swb_renderRecipientPicker();
      this.data.swb_recipientSource =
        this.data.swb_bookName || this.runtime.contactsResource;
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
      const preparation = this.runtime.recipientPreparation;
      if (!request || !id) {
        throw new Error('people: Choose a recipient from the visible books.');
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
      const { identities, pendingIds, result, sources, missing } =
        await this.actions.solidPeopleRecipient(
          id,
          this.runtime.solidRegisteredRecipient
        );
      if (
        this.runtime.recipientRequest !== request ||
        preparation !== this.runtime.recipientPreparation ||
        this.runtime.recipientBook !== this.runtime.collectionKey ||
        this.runtime.recipientOwner !== (this.runtime.host.selectedWebId || '')
      ) {
        return;
      }
      if (request.input.mode === 'webid') {
        if (
          !identities.includes(webId) ||
          !this.data.swb_recipientWebIds.some(
            (entry) =>
              entry.webId === webId && entry.pending === pendingIds.has(webId)
          )
        ) {
          throw new Error('people: Select a current WebID for this contact.');
        }
        return this.actions.swb_finishRecipient({ result: { '@id': webId } });
      }
      if (
        JSON.stringify([sources, missing]) !==
          this.runtime.solidPeopleReviewedSources ||
        result.description.turtle !==
          this.runtime.preparedRecipient?.description.turtle
      ) {
        throw new Error(
          'people: Contact details changed. Select it again to review.'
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
