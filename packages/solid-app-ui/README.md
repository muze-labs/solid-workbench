# Solid Apps shell

Experimental suite UI using SimplyFlow and `@muze-nl/theds`.

Compose `src/shell.html` with app content and the shared preferences dialog at
build time. `shell()` binds its header and preferences scopes and returns the app
content container, session/settings access, status reporting, and operation runner.
The application mounts its own SimplyFlow scope inside `host.main`.

Apps call `host.manage({ getState, restoreState, ... })` to participate in a
Launcher-managed workspace. It creates the renderer-independent `ManagedApp`
client after shell startup. Apps own their state and capability UI; the shell
reports connection errors through the shared status area. Standalone apps still
work without an opener. No server connection panel or provisioned keys are used.

`shell({ acceptLaunch: true })` opts a receiving app into validated launch
context, available as `host.launch`; `host.launchError` describes invalid
input. `host.ready` settles after background session restoration and the
initial `onConnect` callback. Profile uses this to open its launch resource
after session setup. Other apps retain their ordinary startup until their
resource semantics are implemented. Background setup never opens a login popup
or silently replaces a different remembered account. Changing recognized
launch context reloads the opted-in app to repeat those checks.
For `#app-fragment?launch-parameters`, startup consumes only the suffix and
uses `history.replaceState` to retain `#app-fragment`, the current entry and
its existing state. The decoded launch remains in memory; ordinary anchor
changes after consumption do not trigger a reload.

`host.onConnect` attaches app-specific behavior to a connected session;
`host.onPreferences` receives changed settings. `host.run(operation, {network})`
reports operation failures to the shared status area. `host.resource(name)`
resolves a Contacts/Launcher/workspace location; `host.requireSession()` explains missing
connections. These are suite choices, not intended as general framework APIs.

Runtime content is rendered only through SimplyFlow. Native dialog/popover lifecycle,
focus, browser downloads and document appearance remain browser operations.

The original Contacts app supplies the visual reference. The compact account
popover contains WebID/connection and Preferences. Top-level apps also offer
Inspect opens a read-only inspector and remembers its last window or sidebar
mode. Use the toolbar to change modes. Drag the sidebar’s left edge or focus
it and use the arrow keys to resize it on larger screens. Picking an element
shows its binding path, template, component, command and navigable parents.
Breadcrumbs return to earlier selections. Open a relationship to see its
source directly below it. Embedded frames are dimmed while picking,
which is scoped to the app’s own document.
App titles and toolbars identify each app. Cross-app navigation belongs
exclusively to Launcher. Native popovers
provide keyboard focus, Escape and outside-click dismissal.

The connected profile's name appears to the left of the account button. The
shared profile reader handles FOAF, vCard and schema.org names. Profiles without
a name show “Connected”.

The connected account's WebID dialog includes Log out. Logging out clears session
credentials and the remembered WebID, then reloads to discard connected handles.
A storage event disconnects other suite tabs on the same origin. Local data stays
in IndexedDB; the logout control is hidden before a connection is established.

## Building outside Workbench

Install `@muze-labs/solid-app-ui` and any packages you import directly,
such as `@muze-labs/solid-app-data` and `@muze-labs/solid-design`.
Use Rollup 4 and @rollup/plugin-node-resolve 16 in your build.

```js
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { editableSources, solidRdf } from '@muze-labs/solid-app-ui/build';

export default {
  input: 'app.mjs',
  plugins: [editableSources(), solidRdf(), nodeResolve({ browser: true })],
  output: { dir: 'dist', format: 'es' }
};
```

The plugins compose text and template imports, emit optional inspection
assets and select oldm-turtle for the application graph. Plain esbuild
text loaders alone do not handle these imports. Serve the emitted files
together. To prepare the shell HTML at build time, use Node 22.13 or later.

```js
import { fileURLToPath } from 'node:url';
import { composeTemplate } from '@muze-labs/solid-app-ui/build';

const file = import.meta.resolve('@muze-labs/solid-app-ui/shell.html');
const shell = await composeTemplate(fileURLToPath(file), { appName: 'notebook' });
const body = shell.replace('{{content}}', () => appMarkup);
```

Use trusted, authored app markup. Supply the host styles, icons, app
mount point and deployment routes. This package does not install a server
or the Notebook application. The public API is experimental.
