import { composeTemplate, applicationTitle } from './templates.mjs';
import { bundleApplications } from './bundle.mjs';
import { readdir, mkdir, copyFile, readFile, writeFile, rm, cp } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import theds from '@muze-nl/theds';
const root = fileURLToPath(new URL('../', import.meta.url));
const readable = process.argv.includes('--readable');
let scriptSuffix = '.min';
if (readable) {
  scriptSuffix = '';
}
const bundles = await bundleApplications(root);
// Everything in assets is generated. Drop retired hashed chunks as well as
// current outputs so deployment contains only this build's import graph.
await rm(path.join(root, 'www/assets'), { recursive: true, force: true });
await mkdir(path.join(root, 'www/assets'), { recursive: true });
// The maintainer explicitly retires the old entry; no compatibility page.
await rm(path.join(root, 'www/launcher'), { recursive: true, force: true });
await rm(path.join(root, 'www/contacts'), { recursive: true, force: true });
// Use the DS's stylesheet composition API without its optional remote fonts.
// The installed distribution's unterminated import also consumes layer order;
// composing its named local sheets preserves the rules and explicit layers.
const localDesignStyles = { ...theds.css };
delete localDesignStyles.import;
await writeFile(
  path.join(root, 'www/assets/theds.css'),
  await theds.actions.dsBuildSheet.call({ css: localDesignStyles })
);
// The published example asset flattens the package's CSS entry. Workbench apps
// use the same named source sheets through their editable feature datasets.
const designDirectory = path.join(root, 'packages/solid-design/src');
const extension = await readFile(path.join(designDirectory, 'styles.css'), 'utf8');
const sheets = [...extension.matchAll(/^@import "\.\/([^"]+\.css)";$/gm)];
await writeFile(
  path.join(root, 'www/assets/workbench-design.css'),
  await theds.actions.dsBuildSheet.call({
    css: {
      layers: extension.split('\n', 1)[0],
      ...Object.fromEntries(await Promise.all(sheets.map(async ([, file]) => [
        path.parse(file).name,
        await readFile(path.join(designDirectory, file), 'utf8')
      ])))
    }
  })
);
// Use the upstream components directly in migrated apps. Legacy apps apply
// the same source inside their shared shell.
const designSources = path.join(root, 'packages/solid-design/upstream');
const sharedDesignComponents = [
  'theme', 'accents', 'heading', 'prose', 'title-edit', 'breadcrumbs',
  'button', 'command-bar', 'menu', 'toolbar', 'field', 'choices',
  'record-head', 'action-rows', 'record', 'colour-picker', 'form',
  'grouped-list', 'comments', 'pivot', 'collections', 'row-actions', 'cards', 'strip',
  'reorder', 'semantic-zoom', 'list-detail', 'side-panel', 'app', 'view',
  'embed', 'progress', 'toast', 'sync', 'alert', 'empty', 'panel'
];
const designAppExamples = {
  people: 'people-example',
  launcher: 'launcher-example',
  profile: 'profile-example',
  preferences: 'preferences-example',
  account: 'account-example',
  files: 'files-example',
  viewer: 'viewer-example',
  hnpwa: 'bookmarks-example',
  documents: 'documents-example'
};
const migratedDesignApps = Object.keys(designAppExamples);
const designLicense = await readFile(path.join(designSources, 'LICENSE'), 'utf8');
function hoistAtProperty(source) {
  const properties = [];
  const stripped = source.replace(
    /@property\s+--[a-zA-Z0-9_-]+\s*\{[^}]*\}/g,
    (match) => {
      properties.push(match);
      return '';
    }
  );
  return { properties, stripped };
}
const themes = path.join(designSources, 'themes');
const alternatives = ['tokamak', 'material', 'pearl', 'fluent'];
const assetsDirectory = path.join(root, 'www/assets');
await cp(path.join(designSources, 'sprites'), assetsDirectory, {
  recursive: true
});

// Follow Solid Design's inheritance for the components Workbench uses.
// A full sheet replaces the parent component. An extra sheet extends it.
async function componentSheets(directory, parent = {}) {
  const files = await readdir(directory);
  const sheets = {};
  for (const name of sharedDesignComponents) {
    const file = name + '.css';
    const extra = name + '.extra.css';
    sheets[name] = files.includes(file)
      ? await readFile(path.join(directory, file), 'utf8')
      : parent[name];
    if (files.includes(extra)) {
      sheets[name] += '\n' + await readFile(path.join(directory, extra), 'utf8');
    }
  }
  return sheets;
}

async function writeDesign(sheets, suffix) {
  const properties = [];
  const components = {};
  for (const [name, sheet] of Object.entries(sheets)) {
    const result = hoistAtProperty(sheet);
    properties.push(...result.properties);
    components[name] = result.stripped;
  }
  const header = '/*! ' + designLicense + ' */\n' +
    properties.join('\n') + '\n@layer solid-design {\n';
  const shared = Object.values(components).join('\n');
  const frames = ['app', 'panel', 'view'].map((name) =>
    components[name]
  ).join('\n').replace(/^(\s*)(\.solid-(?:form-dialog|frame-dialog|dialog-wide))/gm,
    '$1:scope$2');
  await writeFile(path.join(assetsDirectory, 'solid-design' + suffix + '.css'),
    header + shared + '\n}\n');
  await writeFile(
    path.join(assetsDirectory, 'solid-design-legacy' + suffix + '.css'),
    header + '@scope ([data-swb-legacy-design] .swb-suite-account-owner) {\n' +
    shared + '\n}\n}\n' +
    '@layer solid-design-frame {\n' +
    '@scope ([data-swb-legacy-design] dialog.solid-frame-dialog) {\n' +
    frames + '\n}\n}\n'
  );
}

const metro = await componentSheets(designSources);
await writeDesign(metro, '');
const tokamak = await componentSheets(path.join(themes, 'tokamak'), metro);
await writeDesign(tokamak, '.tokamak');
for (const name of ['material', 'pearl', 'fluent']) {
  await writeDesign(await componentSheets(path.join(themes, name), tokamak),
    '.' + name);
}

async function writeExample(name, source) {
  const sheet = await readFile(source, 'utf8');
  await writeFile(
    path.join(assetsDirectory, name + '.css'),
    '/*! ' + designLicense + ' */\n@layer solid-design {\n' +
      sheet.replaceAll('url(images/backgrounds/', 'url(backgrounds/') + '\n}\n'
  );
}
for (const [app, example] of Object.entries(designAppExamples)) {
  await writeExample(app + '-design', path.join(designSources, example + '.css'));
}
const appVariants = {
  launcher: 'launcher',
  hnpwa: 'bookmarks',
  preferences: 'preferences-app',
  documents: 'documents',
  files: 'files'
};
for (const [app, example] of Object.entries(appVariants)) {
  await writeExample(app + '-design.tokamak',
    path.join(themes, example + '.tokamak.css'));
}
await writeExample('preferences-design.pearl',
  path.join(themes, 'preferences-app.pearl.css'));

const openingStyles = await readFile(
  path.join(root, 'packages/solid-app-ui/src/opening.css'), 'utf8'
);

function designLinks(app) {
  const base = migratedDesignApps.includes(app)
    ? 'solid-design' : 'solid-design-legacy';
  const links = [];
  function add(file, designs = '') {
    const marker = designs ? ' data-solid-sheet="' + designs + '"' : '';
    const href = designs && designs !== 'metro' ? 'data-solid-href' : 'href';
    links.push('<link rel="stylesheet"' + marker + ' ' + href +
      '="../assets/' + file + '.css">');
  }
  add(base, 'metro');
  for (const design of alternatives) {
    add(base + '.' + design, design);
  }
  if (designAppExamples[app]) {
    const replace = ['preferences', 'documents', 'files'].includes(app);
    add(app + '-design', replace ? 'metro' : '');
  }
  if (appVariants[app]) {
    add(app + '-design.tokamak', alternatives.join(' '));
  }
  if (app === 'preferences') {
    add('preferences-design.pearl', 'pearl');
  }
  return links.join('');
}
const designExamples = path.join(root, 'www/design-examples');
await mkdir(designExamples, { recursive: true });
for (const filename of ['index.html', 'simplyflow.html']) {
  const source = path.join(root, 'packages/solid-design/examples', filename);
  await writeFile(path.join(designExamples, filename), await composeTemplate(source));
}
await copyFile(
  path.join(root, 'packages/solid-app-ui/src/feather-icons.svg'),
  path.join(root, 'www/assets/feather-icons.svg')
);
await copyFile(
  path.join(root, 'packages/solid-app-ui/src/feather-icons.LICENSE.txt'),
  path.join(root, 'www/assets/feather-icons.LICENSE.txt')
);
await mkdir(path.join(root, 'www/assets/backgrounds'), { recursive: true });
for (let number = 1; number <= 6; number += 1) {
  await copyFile(
    path.join(root, 'apps/launcher/src/backgrounds/bg' + number + '.jpg'),
    path.join(root, 'www/assets/backgrounds/bg' + number + '.jpg')
  );
}
for (const output of bundles) {
  const destination = path.join(root, 'www/assets', output.fileName);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(
    destination,
    output.type === 'chunk' ? output.code : output.source
  );
}
for (const name of [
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
]) {
  const route = name === 'launcher' ? 'workbench' : name;
  const title = applicationTitle(name);
  const pageTitle = title;
  const content = await composeTemplate(
    path.join(root, `apps/${name}/src/index.html`),
    { appName: name }
  );
  const shell = await composeTemplate(
    path.join(
      root,
      name === 'people'
        ? 'apps/people/src/shell.html'
        : name === 'files'
          ? 'apps/files/src/shell.html'
          : name === 'hnpwa'
            ? 'apps/hnpwa/src/shell.html'
            : 'packages/solid-app-ui/src/shell.html'
    ),
    { appName: name }
  );
  const body =
    name === 'account' ? content : shell.replace('{{content}}', content);
  await mkdir(path.join(root, `www/${route}`), { recursive: true });
  const assets =
    name === 'account' ? ['manifest.ttl'] : ['manifest.ttl', 'icon.svg'];
  const hasAppIcon = [
    'launcher',
    'people',
    'files',
    'profile',
    'presenter',
    'notebook'
  ].includes(name);
  if (hasAppIcon) {
    assets.push('favicon.ico', 'favicon-32.png');
  }
  const faviconLinks = hasAppIcon
    ? '<link rel="icon" href="favicon.ico?v=maya2" sizes="16x16 24x24 32x32 48x48">' +
      '<link rel="icon" href="favicon-32.png?v=maya2" type="image/png" sizes="32x32">' +
      '<link rel="icon" href="icon.svg" type="image/svg+xml" sizes="any">'
    : name === 'notebook'
      ? '<link rel="icon" href="icon.svg" type="image/svg+xml">'
      : name === 'documents'
        ? // Temporary: the catalog icon, until Documents joins the icon
          // family with its own favicon.ico and favicon-32.png.
          '<link rel="icon" href="icon.svg" type="image/svg+xml">'
        : '';
  for (const asset of assets) {
    await copyFile(
      path.join(root, `apps/${name}/src/${asset}`),
      path.join(root, `www/${route}/${asset}`)
    );
  }
  const migrated = migratedDesignApps.includes(name);
  // Account is presented by its parent in a dialog with its own loading view.
  const opening = name !== 'account';
  const icon = opening
    ? await readFile(path.join(root, `apps/${name}/src/icon.svg`), 'utf8')
    : '';
  const openingView = opening
    ? `<div class="swb-opening" role="status"><span aria-hidden="true">${icon}</span>Opening ${pageTitle}…</div>`
    : '';
  const designOrder = migrated
    ? 'component, solid-design'
    : 'solid-design, component, solid-design-frame';
  await writeFile(
    path.join(root, `www/${route}/index.html`),
    `<!doctype html><html lang="en"${opening ? ' data-solid-opening' : ''}>` +
      '<head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      `<title>${pageTitle}</title>${faviconLinks}` +
      '<link rel="describedby" type="text/turtle" href="manifest.ttl">' +
      `<style>@layer reset, setup, theme, base, ${designOrder}, page, utility;` +
      (opening ? openingStyles : '') + '</style>' +
      '<link rel="stylesheet" href="../assets/theds.css">' +
      designLinks(name) + '</head>' +
      `<body class="ds-darkmode-auto swb-${name}" data-swb-app="${name}">` +
      openingView +
      '<div id="app" class="swb-root solid-theme"' +
      (migrated ? '' : ' data-swb-legacy-design') + '>' + body + '</div>' +
      `<script type="module" src="../assets/${name}/src/index${scriptSuffix}.js">` +
      '</script></body></html>'
  );
}
const settingsContent = await composeTemplate(
  path.join(root, 'apps/files/src/settings-view.html'),
  { appName: 'files' }
);
const settingsShell = await composeTemplate(
  path.join(root, 'packages/solid-app-ui/src/shell.html'),
  { appName: 'files' }
);
await writeFile(
  path.join(root, 'www/files/settings.html'),
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Files settings</title><style>@layer reset, setup, theme, base, ' +
    'solid-design, component, solid-design-frame, page, utility;</style>' +
    '<link rel="stylesheet" href="../assets/theds.css">' +
    designLinks('files-settings') +
    '</head><body class="ds-darkmode-auto" data-swb-app="files"><div id="app" class="swb-root solid-theme" data-swb-legacy-design>' +
    settingsShell.replace('{{content}}', settingsContent) +
    '</div><script type="module" src="../assets/files/src/settings-entry' +
    scriptSuffix +
    '.js"></script></body></html>'
);
await writeFile(
  path.join(root, 'www/redirect.html'),
  '<!doctype html><meta charset="utf-8"><title>Solid connection</title><p>Completing sign-in…</p><script type="module" src="assets/redirect' +
    scriptSuffix +
    '.js"></script>'
);
await mkdir(path.join(root, 'www/inspector'), { recursive: true });
const inspector = await composeTemplate(
  path.join(root, 'packages/solid-app-ui/src/inspector/index.html')
);
await writeFile(
  path.join(root, 'www/inspector/index.html'),
  '<!doctype html><html lang="en"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>App inspector</title><link rel="stylesheet" href="../assets/theds.css">' +
    '<link rel="stylesheet" href="../assets/workbench-design.css">' +
    '<style>@layer reset, setup, theme, base, component, page, utility;</style>' +
    '<body class="ds-darkmode-auto">' + inspector +
    '<script type="module" src="../assets/inspector/panel' + scriptSuffix +
    '.js"></script></body></html>'
);
await writeFile(
  path.join(root, 'www/index.html'),
  '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=workbench/"><a href="workbench/">Open Solid Workbench</a>'
);
await cp(path.join(root, 'catalog'), path.join(root, 'www/catalog'), {
  recursive: true
});
console.log('Built all eleven apps and static catalog in www/');
const outputs = Object.fromEntries(
  bundles
    .filter((item) => item.type === 'chunk')
    .map((item) => ['www/assets/' + item.fileName, item])
);
const gzipSizes = new Map();
const pdfWorkerSizes = {};
for (const suffix of ['', '.min']) {
  const worker = await readFile(
    path.join(
      root,
      'node_modules/pdfjs-dist/legacy/build/pdf.worker' + suffix + '.mjs'
    )
  );
  pdfWorkerSizes[suffix] = gzipSync(worker, { level: 6 }).byteLength;
}
for (const [name, output] of Object.entries(outputs)) {
  gzipSizes.set(name, gzipSync(output.code, { level: 6 }).byteLength);
}
function importGraph(name, seen = new Set()) {
  if (seen.has(name)) {
    return seen;
  }
  seen.add(name);
  for (const dependency of [
    ...outputs[name].imports,
    ...outputs[name].dynamicImports
  ]) {
    importGraph('www/assets/' + dependency, seen);
  }
  return seen;
}
function appSizes(suffix) {
  const sizes = {};
  for (const name of [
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
  ]) {
    const files = importGraph(`www/assets/${name}/src/index${suffix}.js`);
    importGraph('www/assets/redirect' + suffix + '.js', files);
    const total = [...files].reduce(
      (sum, file) => sum + gzipSizes.get(file),
      name === 'documents' ? pdfWorkerSizes[suffix] : 0
    );
    sizes[name] = {
      gzipBytes: total,
      scripts: [...files],
      ...(name === 'documents'
        ? {
            worker: {
              path: 'www/assets/pdf/pdf.worker.js',
              gzipBytes: pdfWorkerSizes[suffix]
            }
          }
        : {})
    };
    // Only minified graphs have a target; readable sizes are informational.
    // Budgets are advisory: size must never prevent a build or dev startup.
    const budget = 200000;
    if (suffix === '.min' && total >= budget) {
      console.warn(
        'build: warning: ' +
          name +
          suffix +
          ' exceeds its ' +
          budget +
          ' byte gzip JavaScript budget: measured ' +
          total +
          ' bytes.'
      );
    }
  }
  return sizes;
}
// Optional data-only authoring modules are emitted for both executable variants.
// Count each file once; they are not required imports of the normal app graph.
const authoringFiles = new Map(
  bundles
    .filter(
      (item) => item.type === 'asset' && item.fileName.startsWith('authoring/')
    )
    .map((item) => [item.fileName, item])
);
const authoring = {
  automaticRequests: false,
  files: [...authoringFiles].map(([fileName, item]) => ({
    fileName: 'www/assets/' + fileName,
    bytes: Buffer.byteLength(item.source),
    gzipBytes: gzipSync(item.source, { level: 6 }).byteLength
  }))
};
const sizes = appSizes('.min');
const readableSizes = appSizes('');
await writeFile(
  path.join(root, 'www/size-report.json'),
  JSON.stringify(
    {
      gzipLevel: 6,
      node: process.versions.node,
      apps: sizes,
      readableApps: readableSizes,
      authoring,
      servedVariant: readable ? 'readable' : 'minified'
    },
    null,
    2
  )
);
await writeFile(
  path.join(root, 'www/bundle-report.json'),
  JSON.stringify(
    Object.fromEntries(
      Object.entries(outputs).map(([name, output]) => [
        name,
        {
          gzipBytes: gzipSizes.get(name),
          imports: output.imports,
          modules: Object.keys(output.modules).map((id) =>
            path.relative(root, id)
          )
        }
      ])
    ),
    null,
    2
  )
);
for (const [variant, report] of [
  ['minified', sizes],
  ['readable', readableSizes]
]) {
  console.log(
    'Gzip JS including auth callback (' +
      variant +
      '): ' +
      Object.entries(report)
        .map(([name, size]) => `${name} ${size.gzipBytes} B`)
        .join(', ')
  );
}

console.log(
  'Optional authoring sources: ' +
    authoring.files.length +
    ' files, ' +
    authoring.files.reduce((sum, file) => sum + file.gzipBytes, 0) +
    ' B gzip in total; none are automatic startup requests.'
);

await mkdir(path.join(root, 'www/assets/pdf'), { recursive: true });
for (const name of ['cmaps', 'standard_fonts', 'wasm']) {
  await cp(
    path.join(root, 'node_modules/pdfjs-dist', name),
    path.join(root, 'www/assets/pdf', name),
    { recursive: true }
  );
}
await copyFile(
  path.join(root, 'node_modules/pdfjs-dist/LICENSE'),
  path.join(root, 'www/assets/pdf/LICENSE')
);
await copyFile(
  path.join(
    root,
    'node_modules/pdfjs-dist/legacy/build/pdf.worker' + scriptSuffix + '.mjs'
  ),
  path.join(root, 'www/assets/pdf/pdf.worker.js')
);
