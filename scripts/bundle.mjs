import { editableSources } from './templates.mjs';
import path from 'node:path';
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';

const appNames = [
  'launcher',
  'people',
  'files',
  'profile',
  'preferences',
  'account',
  'viewer',
  'presenter',
  'notebook',
  'documents',
  'hnpwa'
];

function entryOwners(id, getModuleInfo) {
  const owners = new Set();
  const visited = new Set();
  const pending = [id];
  while (pending.length) {
    const current = pending.pop();
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    const info = getModuleInfo(current);
    if (info.isEntry) {
      owners.add(current);
    }
    pending.push(...info.importers, ...info.dynamicImporters);
  }
  return owners;
}

function sharedChunk(id, { getModuleInfo }) {
  if (
    /\/solid-app-ui\/src\/inspector\/(host|bridge|relationships|data-preview)\.mjs$/
      .test(id) ||
    id.endsWith('/solid-app-ui/src/sidebar-resize.mjs')
  ) {
    return 'inspector/host';
  }
  if (id.includes('/node_modules/ical.js/')) {
    return 'people/vcard-parser';
  }
  if (id.includes('/node_modules/pdfjs-dist/')) {
    return 'documents/pdf-engine';
  }
  if (id.includes('/node_modules/dompurify/')) {
    return 'documents/html';
  }
  // Portable HTML is produced only on the editing path. Ordinary graph
  // readers must not acquire the Cobalt runtime through the common data chunk.
  if (id.endsWith('/solid-app-data/src/cobalt-html.mjs')) {
    return 'shared/cobalt-html';
  }
  // Collection data and browsing belong to the document apps. Sharing their
  // implementation must not add them to every account/app download graph.
  if (
    id.includes('/packages/solid-app-data/src/') &&
    [
      'document-collection.mjs',
      'document-collection-rdf.mjs',
      'collection-preference.mjs',
      'resource-lifecycle.mjs',
      'collection-file-operation.mjs',
      'resource-resolution.mjs'
    ].includes(path.basename(id.replace(/\?source$/, '')))
  ) {
    return 'shared/document-collections';
  }
  if (
    id.includes('/packages/solid-app-ui/src/') &&
    id.includes('collection-browser')
  ) {
    return 'shared/collection-browser';
  }
  if (id.endsWith('/solid-app-data/src/registered-resources.mjs') ||
      (id.includes('/solid-app-ui/src/') && id.includes('collection-discovery'))) {
    return 'shared/collection-discovery';
  }
  // Only the two document apps need their shared save/recovery owner, including
  // its optional source descriptor. Keep that cost out of unrelated app graphs.
  if (
    id
      .replace(/\?source$/, '')
      .endsWith('/packages/solid-app-data/src/document-session.mjs')
  ) {
    return 'shared/document-session';
  }
  // Only Workbench and Preferences need workspace image storage. Sharing this
  // module must not pull it into every app's common UI chunk.
  if (
    !id.startsWith('\0') &&
    id.endsWith('/apps/launcher/src/backgrounds.mjs')
  ) {
    return 'shared/backgrounds';
  }
  // Profile editing is used by Contacts/Profile, not by the Launcher or Files.
  // Keep it out of the common UI download while retaining one shared copy.
  if (
    id.includes('/packages/solid-profile/') &&
    entryOwners(id, getModuleInfo).size === 2
  ) {
    return 'shared/profile';
  }
  if (/\/@muze-labs\/cobalt-(?:rich-text-note|note-core)\//.test(id)) {
    return 'shared/cobalt';
  }
  if (id.includes('/@muze-labs/cobalt-notebook/')) {
    return 'notebook/controller';
  }
  if (id.includes('/node_modules/')) {
    if (
      /\/@muze-labs\/(?:simplyflow(?:-[^/]+)?|simplysolid|oldm-shape)\//.test(
        id
      )
    ) {
      return 'shared/ui';
    }
    return 'shared/data';
  }
  if (entryOwners(id, getModuleInfo).size < 2) {
    return;
  }
  // Collection wiring belongs with SimplySolid; the lower data layer must
  // remain independent of rendering and the workspace-to-view bridge.
  if (
    id.includes('/packages/solid-app-data/') &&
    !/\/(?:collection|simply-runtime|simply-solid-runtime)\.mjs$/.test(id)
  ) {
    return 'shared/data';
  }
  return 'shared/ui';
}

export async function bundleApplications(root) {
  const composition = path.join(root, 'packages/solid-app-data/src/oldm.mjs');
  const input = Object.fromEntries(
    appNames.map((name) => [
      name + '/src/index',
      path.join(root, `apps/${name}/src/index.mjs`)
    ])
  );
  input['files/src/settings-entry'] = path.join(root,
    'apps/files/src/settings-entry.mjs');
  input['design-examples/simplyflow'] = path.join(
    root, 'packages/solid-design/examples/simplyflow.mjs'
  );
  input.redirect = path.join(root, 'packages/solid-app-data/src/redirect.mjs');
  input['inspector/panel'] = path.join(
    root, 'packages/solid-app-ui/src/inspector/panel.mjs'
  );
  const bundle = await rollup({
    input,
    preserveEntrySignatures: false,
    plugins: [
      editableSources(),
      {
        name: 'solid-apps-rdf',
        resolveId(source) {
          if (source === '@muze-nl/oldm') {
            return composition;
          }
        },
        load(id) {
          if (/\/node_modules\/(?:n3|@muze-nl\/oldm-n3)\//.test(id)) {
            throw new Error('bundle: N3 must not enter app or callback ' + id);
          }
        }
      },
      nodeResolve({ browser: true })
    ],
    onwarn(warning) {
      // SimplyFlow has internal module cycles. The emitted chunk graph is
      // checked separately so these do not become cycles between bundles.
      if (warning.code === 'CIRCULAR_DEPENDENCY') {
        return;
      }
      throw new Error('bundle: ' + warning.message);
    }
  });
  try {
    const output = [];
    for (const suffix of ['', '.min']) {
      const plugins = [];
      if (suffix) {
        plugins.push(
          terser({
            maxWorkers: 1,
            keep_fnames: true,
            keep_classnames: true
          })
        );
      }
      const result = await bundle.generate({
        dir: path.join(root, 'www/assets'),
        format: 'es',
        entryFileNames: '[name]' + suffix + '.js',
        chunkFileNames: '[name]' + suffix + '.js',
        sourcemap: true,
        assetFileNames: 'authoring/[name]-[hash][extname]',
        onlyExplicitManualChunks: true,
        manualChunks: sharedChunk,
        plugins
      });
      const chunks = new Map(
        result.output
          .filter((item) => item.type === 'chunk')
          .map((item) => [item.fileName, item])
      );
      const data = chunks.get('shared/data' + suffix + '.js');
      const ui = chunks.get('shared/ui' + suffix + '.js');
      if (
        !data ||
        !ui ||
        data.imports.length ||
        data.dynamicImports.length ||
        ui.imports.some((name) => name !== data.fileName) ||
        ui.dynamicImports.some((name) => name !== 'inspector/host' + suffix + '.js')
      ) {
        throw new Error('bundle: Unexpected dependency in shared data or UI.');
      }
      for (const chunk of chunks.values()) {
        for (const dependency of [...chunk.imports, ...chunk.dynamicImports]) {
          if (!chunks.has(dependency)) {
            throw new Error('bundle: Unresolved output import ' + dependency);
          }
        }
      }
      output.push(...result.output);
    }
    return output;
  }
  finally {
    await bundle.close();
  }
}
