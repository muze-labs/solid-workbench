function markDefinitionMaps(definition) {
  if (definition.api) {
    simply.mergeable(definition.api);
  }
  for (const component of Object.values(definition.components || {})) {
    if (component) {
      markDefinitionMaps(component);
    }
  }
}

function destroyWorkbenchApp() {
  if (Object.hasOwn(this.actions || {}, 'cleanup')) {
    this.actions.cleanup();
  }
}

export function prepareDefinition(definition) {
  markDefinitionMaps(definition);
  return { autoStartEvents: false, destroy: destroyWorkbenchApp, ...definition };
}

// SimplyFlow owns composition, bindings and runtime feature definitions.
// Sources contain optional same-build authoring URLs, never startup payloads.
export function exposeDefinition(view, sources) {
  const options = view.components.app;
  const sections = [
    'templates',
    'styles',
    'commands',
    'actions',
    'shortcuts',
    'behaviors',
    'routes',
    'transformers',
    'events'
  ];
  view.definition = {
    components: options.components,
    overrides: Object.fromEntries(
      sections.map((name) => [name, options[name] || {}])
    ),
    sources,
    get dependencies() {
      return Object.keys(view.api || {});
    },
    context: 'this.data, this.actions, this.api, this.runtime, this.container'
  };
  return view;
}
