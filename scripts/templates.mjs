import * as design from '@muze-labs/solid-app-ui/build';
import { fileURLToPath } from 'node:url';

export { applicationTitle, solidRdf } from '@muze-labs/solid-app-ui/build';

// Use the same app-specific slots in HTML and editable templates.
function accountSlots(appName) {
  if (appName === 'launcher') {
    const menu = new URL('../apps/launcher/src/workspace-menu.html', import.meta.url);
    return { menuFile: fileURLToPath(menu) };
  }
  if (appName === 'viewer') {
    const context = new URL('../apps/viewer/src/location.html', import.meta.url);
    return { contextFile: fileURLToPath(context) };
  }
  return {};
}

export function composeTemplate(filename, options = {}) {
  return design.composeTemplate(filename, {
    ...accountSlots(options.appName),
    ...options
  });
}

export function templateText(filename) {
  const name = /\/apps\/([^/]+)\//.exec(filename)?.[1];
  return design.templateText(filename, accountSlots(name));
}

export function editableSources() {
  return design.editableSources(templateText);
}
