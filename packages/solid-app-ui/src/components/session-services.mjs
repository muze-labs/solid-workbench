// Thrown errors start with their module name for developers, such as
// "solid-profile: ". People only need the sentence after it.
export function readableErrorMessage(error) {
  return String(error?.message ?? '').replace(/^[a-z][a-z0-9-]*: /, '');
}

export const sessionServices = {
  actions: {
    notify(text, options) {
      this.actions.solidNotify(text, options);
    },
    clearProgress() {
      this.actions.solidClearProgress();
    },
    message(text) {
      // Account state is already exposed by the toolbar. Keep unrelated errors.
      if (text?.code === 'sign_in_required' ||
          (text?.code === 'disconnected' &&
            this.runtime.session?.disconnected)) {
        return;
      }
      const review = text?.preferenceConflicts;
      if (review && this.runtime.host.onOpenPreferences) {
        // Preferences already presents both choices inline.
        return;
      }
      this.runtime.messageError = text instanceof Error ? text : null;
      this.data.message = this.runtime.messageError
        ? readableErrorMessage(text)
        : text;
      if (
        review || this.runtime.toastMessages ||
        (this.runtime.errorToasts && this.runtime.messageError)
      ) {
        this.data.headerMessage = '';
        if (this.data.message) {
          this.actions.solidNotify(this.data.message, {
            persistent: Boolean(this.runtime.messageError),
            action: review ? {
              label: 'Review',
              run: () => this.commands.call('preferences')
            } : null
          });
        }
      }
      else {
        this.data.headerMessage = this.data.message;
      }
      this.actions.muzeSolidUiPublishAccount?.();
    },
    async run(operation, { network = false } = {}) {
      try {
        const session = this.runtime.session;
        return await (network && session
          ? session.perform(operation)
          : operation());
      }
      catch (error) {
        if (['cancelled', 'sign_in_required'].includes(error.code)) {
          return undefined;
        }
        this.actions.message(error);
        return undefined;
      }
    },
    resource(name) {
      const key = name + 'Resource';
      const explicit =
        this.runtime.workspaceContext?.settings[key] ??
        this.runtime.settings[key];
      if (explicit) {
        return this.api.httpUrl(explicit);
      }
      const root = this.runtime.session?.storage[0];
      if (!root) {
        throw new Error(
          'solid-app-ui: No storage root found in your profile. Set an app storage location in Preferences.'
        );
      }
      return new URL('apps/solid-apps/' + name + '.ttl', root).href;
    },
    requireSession() {
      if (!this.runtime.session) {
        throw new Error('solid-app-ui: Connect to Solid first.');
      }
      return this.runtime.session;
    },
    manage(options) {
      const host = this.runtime.host;
      host.managed = new this.api.ManagedApp({
        name: document.title,
        ...options,
        beforeCheckpoint: async () => {
          await options.beforeCheckpoint?.();
        },
        onContext: async (context) => {
          await host.ready;
          if (!context) {
            return;
          }
          if (context.owner !== host.selectedWebId) {
            this.runtime.pendingWorkspaceOwner = context.owner;
            throw new Error(
              'solid-app-ui: Connect to the workspace WebID, then retry restoring this app.'
            );
          }
          const previous = this.runtime.workspaceContext;
          if (previous) {
            if (
              previous.id !== context.id ||
              previous.owner !== context.owner
            ) {
              throw new Error(
                'solid-app-ui: Reopen this app in the selected workspace.'
              );
            }
            return;
          }
          const settings = { ...context.settings };
          this.runtime.workspaceContext = {
            ...context,
            settings,
            save: async (values) => {
              const result = await host.managed.peer.call(
                'workspace-preferences',
                { id: context.id, values }
              );
              Object.assign(settings, result);
            }
          };
          Object.assign(this.runtime.settings, settings);

          await host.onContext?.(context);
        },
        getState: async () => {
          await host.ready;
          return options.getState?.() ?? null;
        },
        restoreState: async (state) => {
          await host.ready;
          if (state !== null) {
            return options.restoreState?.(state);
          }
        },
        onState: (message, error) => this.actions.message(error ?? message)
      });
      return host.managed;
    }
  }
};
