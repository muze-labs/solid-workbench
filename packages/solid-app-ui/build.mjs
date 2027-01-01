import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function packageFile(name) {
  return fileURLToPath(import.meta.resolve(name));
}

export function applicationTitle(appName) {
  if (appName === 'launcher') {
    return 'Solid Workbench';
  }
  if (appName === 'people') {
    return 'People';
  }
  if (appName === 'hnpwa') {
    return 'Hacker News';
  }
  return appName[0].toUpperCase() + appName.slice(1);
}

// Both View Source and the editable runtime entries use these authored files.
export async function composeTemplate(filename, options = {}) {
  const { appName = '' } = options;
  let source = await readFile(filename, 'utf8');
  const includes = [...source.matchAll(/\{\{include:([^}]+)\}\}/g)];
  for (const [token, relative] of includes) {
    source = source.replace(
      token,
      await composeTemplate(
        path.resolve(path.dirname(filename), relative), options
      )
    );
  }
  const views = [...source.matchAll(/\{\{view:([^:}]+):([^}]+)\}\}/g)];
  for (const [token, name, relative] of views) {
    const content = await composeTemplate(
      relative.startsWith('@')
        ? packageFile(relative)
        : path.resolve(path.dirname(filename), relative),
      options
    );
    source = source.replace(
      token,
      '<div style="display:contents" data-feature="' +
        name +
        '" data-simply-field="layout"><template id="' +
        name +
        '">' +
        content +
        '</template></div>'
    );
  }
  if (appName) {
    source = source.replaceAll('{{title}}', applicationTitle(appName));
    source = source.replaceAll('{{appName}}', appName);
    const fillsContent = ['people', 'profile', 'preferences'].includes(
      appName
    );
    source = source.replaceAll(
      '{{appLayout}}',
      fillsContent ? 'swb-fill-content' : ''
    );
  }
  if (source.includes('{{profile}}')) {
    source = source.replace(
      '{{profile}}',
      await composeTemplate(
        packageFile('@muze-labs/solid-profile/profile.html'),
        options
      )
    );
  }
  if (source.includes('{{appMenu}}')) {
    const menu = options.menuFile
      ? await composeTemplate(options.menuFile, options)
      : '';
    source = source.replace('{{appMenu}}', menu);
  }
  if (source.includes('{{appContext}}')) {
    const context = options.contextFile ||
      fileURLToPath(new URL('./src/account-context.html', import.meta.url));
    source = source.replace(
      '{{appContext}}',
      await composeTemplate(context, options)
    );
  }
  return source;
}

// Template compilation is explicit; ordinary text imports always return bytes
// decoded as UTF-8 without composition or markup changes.
export async function templateText(filename, options = {}) {
  const appName = /\/apps\/([^/]+)\//.exec(filename)?.[1] || '';
  return (
    '<div style="display:contents">' +
    (await composeTemplate(filename, { appName, ...options })) +
    '</div>'
  );
}

const textPrefix = '\0solid-apps-text:';

export function editableSources(compile = templateText) {
  return {
    name: 'solid-apps-editable-sources',
    transform(code, id) {
      if (!code.includes('with') || !code.includes('text')) {
        return;
      }
      const ast = this.parse(code);
      let changed = false;
      for (const node of ast.body) {
        if (
          node.type === 'ImportDeclaration' &&
          node.attributes?.some(
            (attribute) =>
              attribute.key.name === 'type' && attribute.value.value === 'text'
          )
        ) {
          // Rollup keys imports by specifier before attribute-aware resolution.
          // Give text its own identity even when a file is also executable.
          // Inspection-only JavaScript uses the explicit ?source import.
          node.source.value =
            textPrefix + path.resolve(path.dirname(id), node.source.value);
          changed = true;
        }
      }
      if (changed) {
        return { code, ast, map: null };
      }
    },
    async load(id) {
      if (id.endsWith('?entries')) {
        const filename = id.slice(0, -8);
        const source = await readFile(filename, 'utf8');
        this.addWatchFile(filename);
        const tree = this.parse(source);
        const imports = new Map(
          tree.body
            .filter((node) => node.type === 'ImportDeclaration')
            .flatMap((node) =>
              node.specifiers.map((spec) => [
                spec.local.name,
                {
                  filename: node.source.value,
                  text: node.attributes?.some(
                    (attribute) =>
                      attribute.key.name === 'type' &&
                      attribute.value.value === 'text'
                  )
                }
              ])
            )
        );
        const metadataImports = [];
        const metadataExports = [];
        for (const statement of tree.body) {
          if (statement.type !== 'ExportNamedDeclaration') {
            continue;
          }
          if (statement.source) {
            const name = 'componentSources' + metadataImports.length;
            const specifier = statement.source.value;
            const moduleFile = specifier.startsWith('.')
              ? path.resolve(path.dirname(filename), specifier)
              : packageFile(specifier);
            const target = moduleFile + '?entries';
            metadataImports.push(
              'import ' + name + ' from ' + JSON.stringify(target) + ';'
            );
            for (const specifier of statement.specifiers) {
              metadataExports.push(
                JSON.stringify(specifier.exported.name) +
                  ': ' +
                  name +
                  '[' +
                  JSON.stringify(specifier.local.name) +
                  ']'
              );
            }
            continue;
          }
          for (const declaration of statement.declaration?.declarations || []) {
            if (declaration.init?.type !== 'ObjectExpression') {
              continue;
            }
            const sections = {};
            for (const section of declaration.init.properties) {
              if (section.value?.type !== 'ObjectExpression') {
                continue;
              }
              const functions = {};
              for (const entry of section.value.properties) {
                const imported = imports.get(entry.value?.name);
                if (imported?.text) {
                  functions[entry.key.name || entry.key.value] = {
                    origin: path.relative(
                      process.cwd(),
                      path.resolve(
                        path.dirname(filename),
                        imported.filename.replace(/\?template$/, '')
                      )
                    )
                  };
                  continue;
                }
                if (
                  section.key.name === 'events' &&
                  entry.value?.type === 'ObjectExpression'
                ) {
                  functions[entry.key.name || entry.key.value] = {
                    kind: 'event',
                    source: source.slice(entry.value.start, entry.value.end),
                    origin: path.relative(process.cwd(), filename),
                    line: source.slice(0, entry.start).split('\n').length
                  };
                  continue;
                }
                if (
                  !['FunctionExpression', 'ArrowFunctionExpression'].includes(
                    entry.value?.type
                  )
                ) {
                  continue;
                }
                let text = source.slice(entry.value.start, entry.value.end);
                if (entry.method) {
                  text = source
                    .slice(entry.start, entry.end)
                    .replace(
                      /^(async\s+)?([A-Za-z_$][\w$]*)\s*\(/,
                      '$1function $2('
                    );
                }
                functions[entry.key.name || entry.key.value] = {
                  source: text,
                  origin: path.relative(process.cwd(), filename),
                  line: source.slice(0, entry.start).split('\n').length
                };
              }
              if (Object.keys(functions).length) {
                sections[section.key.name || section.key.value] = functions;
              }
            }
            const reference = this.emitFile({
              type: 'asset',
              name:
                path.basename(filename, '.mjs') +
                '-' +
                declaration.id.name +
                '.entries.js',
              source:
                'export default ' + JSON.stringify(sections, null, 2) + ';\n' +
                'export const definition = ' + JSON.stringify({
                  source: 'export ' + statement.declaration.kind + ' ' +
                    source.slice(declaration.start, declaration.end),
                  origin: path.relative(process.cwd(), filename)
                }) + ';\n'
            });
            metadataExports.push(
              JSON.stringify(declaration.id.name) +
                ': { url: import.meta.ROLLUP_FILE_URL_' +
                reference +
                ' }'
            );
          }
        }
        return (
          metadataImports.join('\n') +
          '\nexport default { ' +
          metadataExports.join(', ') +
          ' };'
        );
      }
      if (id.endsWith('?source')) {
        const filename = id.slice(0, -7);
        this.addWatchFile(filename);
        const source = await readFile(filename, 'utf8');
        const reference = this.emitFile({
          type: 'asset',
          name: path.basename(filename, '.mjs') + '.module-source.js',
          source: 'export default ' + JSON.stringify(source) + ';\n'
        });
        return 'export default import.meta.ROLLUP_FILE_URL_' + reference + ';';
      }
      if (!id.startsWith(textPrefix)) {
        return;
      }
      const target = id.slice(textPrefix.length);
      const compiled = target.endsWith('?template');
      const filename = compiled ? target.slice(0, -9) : target;
      this.addWatchFile(filename);
      const source = compiled
        ? await compile(filename)
        : await readFile(filename, 'utf8');
      return 'export default ' + JSON.stringify(source) + ';';
    },
    resolveId(id, importer, options) {
      if (options.attributes.type === 'text') {
        const filename = id.startsWith(textPrefix)
          ? id.slice(textPrefix.length)
          : path.isAbsolute(id)
            ? id
            : path.resolve(path.dirname(importer), id);
        return { id: textPrefix + filename, attributes: {} };
      }
      if (id.endsWith('?entries') || id.endsWith('?source')) {
        if (path.isAbsolute(id)) {
          return id;
        }
        if (id.startsWith('.')) {
          return path.resolve(path.dirname(importer), id);
        }
      }
    }
  };
}

// Keep the app and its dependencies on the same Turtle parser.
export function solidRdf() {
  const composition = packageFile('@muze-labs/solid-app-data/oldm.mjs');
  return {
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
  };
}
