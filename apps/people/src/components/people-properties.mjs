export const solidPeopleProperties = {
  actions: {
    solidPeopleKnownProperties() {
      return this.api.peoplePropertyDefinitions;
    },
    solidPeopleShowProperties(node) {
      const fields = this.actions.solidPeopleKnownProperties();
      const values = node ? this.api.readProfile(node, fields) : {};
      this.data.solidPeoplePropertyDetails = fields
        .filter((field) => values[field.name])
        .map((field) => ({ label: field.label, value: values[field.name] }));
      this.data.solidPeoplePropertyInputs = fields
        .filter((field) => values[field.name])
        .map((field) => ({
          key: field.name,
          label: field.label,
          value: values[field.name]
        }));
      this.actions.solidPeoplePropertyChoices();
      this.data.profile.additionalProperties = { hidden: null };
    },
    solidPeoplePropertyChoices() {
      for (const row of this.data.solidPeoplePropertyInputs || []) {
        row.choice = {
          selected: row.key,
          options: this.actions
            .solidPeopleKnownProperties()
            .filter(
              (field) =>
                field.name === row.key ||
                !this.data.solidPeoplePropertyInputs.some(
                  (other) => other.key === field.name
                )
            )
            .map((field) => ({ text: field.label, value: field.name }))
        };
      }
      const used = new Set(
        (this.data.solidPeoplePropertyInputs || []).map((row) => row.key)
      );
      this.data.solidPeoplePropertyChoices = this.actions
        .solidPeopleKnownProperties()
        .filter((field) => !field.existingOnly && !used.has(field.name))
        .map((field) => ({ key: field.name, label: field.label }));
    },
    solidPeopleWritePropertyDraft(
      state,
      draft,
      rows = this.data.solidPeoplePropertyInputs
    ) {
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
      for (const item of state.graph.values(
        root,
        this.api.apps + 'propertyInput'
      )) {
        const name = state.read(this.api.apps + 'property', 'iri', item);
        const field = fields.find((entry) => entry.name === name);
        if (field) {
          const value = state.read(
            this.api.apps + 'inputValue',
            'string',
            item
          );
          const row = this.data.solidPeoplePropertyInputs.find(
            (entry) => entry.key === name
          );
          if (row) {
            row.value = value;
          }
          else {
            this.data.solidPeoplePropertyInputs.push({
              key: name,
              label: field.label,
              value
            });
          }
        }
      }
      this.actions.solidPeoplePropertyChoices();
    },
    solidPeoplePropertyValues() {
      return Object.fromEntries(
        this.data.solidPeoplePropertyInputs.map((row) => [row.key, row.value])
      );
    }
  },
  commands: {
    async solidPeopleAddProperty() {
      const field = this.actions
        .solidPeopleKnownProperties()
        .find(
          (item) =>
            !this.data.solidPeoplePropertyInputs.some(
              (row) => row.key === item.name
            )
        );
      if (!field) {
        return;
      }
      this.data.solidPeoplePropertyInputs.push({
        key: field.name,
        label: field.label,
        value: ''
      });
      this.actions.solidPeoplePropertyChoices();
      await this.binding.whenIdle();
      const inputs = this.container.querySelectorAll(
        '.solid-people-property-inputs select'
      );
      inputs[inputs.length - 1]?.focus();
      this.api.profile.onChange();
    },
    solidPeoplePropertySelected(input, key) {
      const row = this.data.solidPeoplePropertyInputs.find(
        (item) => item.key === key
      );
      const field = this.actions
        .solidPeopleKnownProperties()
        .find((item) => item.name === input.value);
      if (
        row &&
        field &&
        !this.data.solidPeoplePropertyInputs.some(
          (item) => item !== row && item.key === field.name
        )
      ) {
        row.key = field.name;
        row.label = field.label;
        this.actions.solidPeoplePropertyChoices();
        this.api.profile.onChange();
      }
    },
    solidPeopleRemoveProperty(_button, key) {
      const row = this.data.solidPeoplePropertyInputs.find(
        (item) => item.key === key
      );
      if (row) {
        row.value = '';
        this.api.profile.onChange();
        this.data.solidPeoplePropertyInputs =
          this.data.solidPeoplePropertyInputs.filter((item) => item !== row);
        this.actions.solidPeoplePropertyChoices();
      }
    },
    solidPeoplePropertyChanged(input, key) {
      const row = this.data.solidPeoplePropertyInputs.find(
        (item) => item.key === key
      );
      if (row) {
        row.value = input.value;
        this.api.profile.onChange();
      }
    }
  }
};
