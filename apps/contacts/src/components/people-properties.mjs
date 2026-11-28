export const solidPeopleProperties = {
  actions: {
    solidPeopleKnownProperties() {
      const key = this.actions.solidPeopleFilterKey() + ':vocabulary';
      if (this.runtime.solidPeopleVocabularyKey !== key) {
        const sources = this.actions.solidPeopleVocabularySources(key);
        const fields = new Map(this.api.peoplePropertyDefinitions.map(field => [field.name, field]));
        for (const { url } of sources) {
          const cache = localStorage.getItem(key + ':source:' + url);
          for (const field of this.api.ontologyProperties(cache || '')) {
            if (!fields.has(field.name)) {
              fields.set(field.name, field);
            }
          }
        }
        // Older device drafts can refer to a file that had no publication URL.
        for (const field of this.api.ontologyProperties(localStorage.getItem(key) || '')) {
          if (!fields.has(field.name)) {
            fields.set(field.name, { ...field, existingOnly: true });
          }
        }
        this.runtime.solidPeopleVocabularyKey = key;
        const entries = [...fields.values()];
        const counts = new Map();
        for (const field of entries) {
          counts.set(field.label, (counts.get(field.label) || 0) + 1);
        }
        this.runtime.solidPeopleDefinitions = entries.map(field =>
          counts.get(field.label) > 1 ? { ...field, label: field.label + ' (' + field.name + ')' } : field);
      }
      return this.runtime.solidPeopleDefinitions;
    },
    solidPeopleVocabularySources(key) {
      const references = localStorage.getItem(key + ':references') || '';
      return this.api.vocabularyReferences(references).map(url => ({
        url, cached: Boolean(localStorage.getItem(key + ':source:' + url))
      }));
    },
    solidPeopleListVocabularies() {
      const key = this.actions.solidPeopleFilterKey() + ':vocabulary';
      const sources = this.actions.solidPeopleVocabularySources(key);
      this.data.solidPeopleVocabularySources = sources.map(({ url, cached }) => ({
        url,
        link: { href: url },
        refresh: { 'aria-label': 'Refresh ' + url },
        forget: { 'aria-label': 'Forget ' + url },
        status: cached ? 'Available offline' : 'Waiting for a copy'
      }));
      return sources;
    },
    solidPeopleUpdateVocabulary() {
      this.runtime.solidPeopleVocabularyKey = null;
      if (this.runtime.profile.saving || this.runtime.widget.draft()) {
        this.actions.solidPeoplePropertyChoices();
      }
      else {
        this.actions.solidPeopleShowProperties(this.runtime.profile.subject);
      }
    },
    async solidPeopleLoadVocabulary(key, url) {
      const sourceKey = key + ':source:' + url;
      const session = this.runtime.host.session;
      const current = () => key === this.actions.solidPeopleFilterKey() + ':vocabulary';
      try {
        if (!navigator.onLine) {
          if (current()) {
            this.data.solidPeopleOntologyStatus = 'Offline. The ontology URL is saved.';
          }
          return;
        }
        const turtle = await this.api.readPublishedVocabulary(url, session);
        await navigator.locks.request(key, () => {
          if (current() && this.actions.solidPeopleVocabularySources(key)
            .some(source => source.url === url)) {
            if (localStorage.getItem(sourceKey) &&
                (this.runtime.profile.saving || this.runtime.widget.draft())) {
              this.data.solidPeopleOntologyStatus =
                'Finish the open contact edit before refreshing its property definitions.';
              return;
            }
            localStorage.setItem(sourceKey, turtle);
            this.actions.solidPeopleUpdateVocabulary();
            this.data.solidPeopleOntologyStatus = 'Published properties available offline.';
          }
        });
      }
      catch (error) {
        if (current()) {
          this.data.solidPeopleOntologyStatus = url + ' — ' + error.message;
        }
      }
      finally {
        if (current()) {
          this.actions.solidPeopleListVocabularies();
        }
      }
    },
    solidPeopleShowProperties(node) {
      const fields = this.actions.solidPeopleKnownProperties();
      const values = node ? this.api.readProfile(node, fields) : {};
      this.data.solidPeoplePropertyDetails = fields.filter(field => values[field.name])
        .map(field => ({ label: field.label, value: values[field.name] }));
      this.data.solidPeoplePropertyInputs = fields.filter(field => values[field.name])
        .map(field => ({ key: field.name, label: field.label, value: values[field.name] }));
      this.actions.solidPeoplePropertyChoices();
      this.data.profile.additionalProperties = { hidden: null };
    },
    solidPeoplePropertyChoices() {
      const used = new Set((this.data.solidPeoplePropertyInputs || []).map(row => row.key));
      this.data.solidPeoplePropertyChoices = this.actions.solidPeopleKnownProperties()
        .filter(field => !field.existingOnly && !used.has(field.name)).map(field => ({ key: field.name, label: field.label }));
    },
    solidPeopleWritePropertyDraft(state, draft, rows = this.data.solidPeoplePropertyInputs) {
      const predicate = this.api.apps + 'propertyInput';
      const root = this.api.named(this.api.stateRoot);
      const graph = state.graph;
      for (const item of graph.values(root, predicate)) {
        graph.set(item, this.api.apps + 'property');
        graph.set(item, this.api.apps + 'inputValue');
      }
      graph.set(root, predicate);
      if (!draft) {
        return;
      }
      for (const [index, row] of rows.entries()) {
        const item = this.api.named(this.api.stateRoot + '-property-' + index);
        graph.add(root, predicate, item);
        state.set(this.api.apps + 'property', row.key, 'iri', item);
        state.set(this.api.apps + 'inputValue', row.value, 'string', item);
      }
    },
    solidPeopleRestorePropertyDraft(state) {
      const root = this.api.named(this.api.stateRoot);
      const fields = this.actions.solidPeopleKnownProperties();
      for (const item of state.graph.values(root, this.api.apps + 'propertyInput')) {
        const name = state.read(this.api.apps + 'property', 'iri', item);
        const field = fields.find(entry => entry.name === name);
        if (field) {
          const value = state.read(this.api.apps + 'inputValue', 'string', item);
          const row = this.data.solidPeoplePropertyInputs.find(entry => entry.key === name);
          if (row) {
            row.value = value;
          }
          else {
            this.data.solidPeoplePropertyInputs.push({ key: name, label: field.label, value });
          }
        }
      }
      this.actions.solidPeoplePropertyChoices();
    },
    solidPeoplePropertyValues() {
      return Object.fromEntries(this.data.solidPeoplePropertyInputs.map(row => [row.key, row.value]));
    }
  },
  commands: {
    async solidPeopleAddProperty(button, key) {
      const field = this.actions.solidPeopleKnownProperties().find(item => item.name === key);
      if (!field || field.existingOnly || this.data.solidPeoplePropertyInputs.some(row => row.key === key)) {
        return;
      }
      button.closest('details').open = false;
      this.data.solidPeoplePropertyInputs.push({ key, label: field.label, value: '' });
      this.actions.solidPeoplePropertyChoices();
      await this.binding.whenIdle();
      const inputs = this.container.querySelectorAll('.solid-people-property-inputs textarea');
      inputs[inputs.length - 1]?.focus();
    },
    solidPeoplePropertyChanged(input, key) {
      const row = this.data.solidPeoplePropertyInputs.find(item => item.key === key);
      if (row) {
        row.value = input.value;
        this.api.profile.onChange();
      }
    },
    async solidPeopleAddVocabulary(form) {
      const key = this.actions.solidPeopleFilterKey() + ':vocabulary';
      try {
        const url = this.api.httpUrl(form.elements.ontology.value);
        await navigator.locks.request(key, () => {
          const previous = localStorage.getItem(key + ':references') || '';
          const references = this.api.addVocabularyReference(previous, url);
          localStorage.setItem(key + ':references', references);
        });
        if (key !== this.actions.solidPeopleFilterKey() + ':vocabulary') {
          return;
        }
        this.actions.solidPeopleListVocabularies();
        this.data.solidPeopleOntologyStatus = navigator.onLine ?
          'Reading the published ontology…' : 'URL saved on this device.';
        form.reset();
        await this.actions.solidPeopleLoadVocabulary(key, url);
      }
      catch (error) {
        this.data.solidPeopleOntologyStatus = error.message;
      }
    },
    solidPeopleRefreshVocabulary(_button, url) {
      const key = this.actions.solidPeopleFilterKey() + ':vocabulary';
      return this.actions.solidPeopleLoadVocabulary(key, url);
    },
    async solidPeopleForgetVocabulary(_button, url) {
      const key = this.actions.solidPeopleFilterKey() + ':vocabulary';
      if (this.runtime.profile.saving || this.runtime.widget.draft()) {
        this.data.solidPeopleOntologyStatus =
          'Finish the open contact edit before removing its property definitions.';
        return;
      }
      await navigator.locks.request(key, () => {
        const previous = localStorage.getItem(key + ':references') || '';
        localStorage.setItem(key + ':references',
          this.api.removeVocabularyReference(previous, url));
        localStorage.removeItem(key + ':source:' + url);
      });
      this.actions.solidPeopleUpdateVocabulary();
      this.actions.solidPeopleListVocabularies();
      this.data.solidPeopleOntologyStatus = '';
    }
  }
};
