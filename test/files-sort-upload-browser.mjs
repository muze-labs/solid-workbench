import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { startChrome } from './support/chrome.mjs';

const screenshotDir = process.env.SWB_SHOTS_DIR || '';
let origin;
const uploaded = new Map();
let releaseUpload = null;
let uploadVersion = 0;

function rootContainerTurtle() {
  const extra = [...uploaded.keys()]
    .map((name) => `<${origin}/storage/${encodeURIComponent(name)}>`)
    .join(', ');
  const contains = [
    `<${origin}/storage/zeta/>`,
    `<${origin}/storage/Alpha/>`,
    `<${origin}/storage/undated/>`,
    `<${origin}/storage/file10.txt>`,
    `<${origin}/storage/file2.txt>`,
    `<${origin}/storage/beta.txt>`,
    ...(extra ? [extra] : [])
  ].join(', ');
  const extraDetails = [...uploaded.entries()]
    .map(([name, meta]) => `
<${origin}/storage/${encodeURIComponent(name)}>
  a <http://www.w3.org/ns/ldp#Resource> ;
  <http://purl.org/dc/terms/modified> "${meta.modified}"^^<http://www.w3.org/2001/XMLSchema#dateTime> ;
  <http://www.w3.org/ns/posix/stat#size> ${meta.size} .`)
    .join('\n');
  return `@prefix ldp: <http://www.w3.org/ns/ldp#> .
@prefix dct: <http://purl.org/dc/terms/> .
@prefix stat: <http://www.w3.org/ns/posix/stat#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

<${origin}/storage/>
  a ldp:BasicContainer, ldp:Container ;
  ldp:contains ${contains} .

<${origin}/storage/zeta/>
  a ldp:BasicContainer, ldp:Container ;
  dct:modified "2026-11-01T10:00:00Z"^^xsd:dateTime .

<${origin}/storage/Alpha/>
  a ldp:BasicContainer, ldp:Container ;
  stat:mtime 1796000000 .

<${origin}/storage/undated/>
  a ldp:BasicContainer, ldp:Container .

<${origin}/storage/file10.txt>
  a ldp:Resource ;
  dct:modified "2026-12-02T12:00:00Z"^^xsd:dateTime ;
  stat:size 120 .

<${origin}/storage/file2.txt>
  a ldp:Resource ;
  stat:size 42 .

<${origin}/storage/beta.txt>
  a ldp:Resource ;
  stat:mtime 1795000000 ;
  stat:size 84 .
${extraDetails}`;
}

function undatedContainerTurtle() {
  return `@prefix ldp: <http://www.w3.org/ns/ldp#> .

<${origin}/storage/undated/>
  a ldp:BasicContainer, ldp:Container ;
  ldp:contains <${origin}/storage/undated/z-note.txt>, <${origin}/storage/undated/a-note.txt> .

<${origin}/storage/undated/z-note.txt> a ldp:Resource .
<${origin}/storage/undated/a-note.txt> a ldp:Resource .`;
}

const server = createServer(async (req, res) => {
  const path = new URL(req.url, origin || 'http://127.0.0.1').pathname;
  if (path === '/profile') {
    res.setHeader('Content-Type', 'text/turtle');
    res.end(`<${origin}/profile#me>
      <http://www.w3.org/2006/vcard/ns#fn> "Sam Jansen" ;
      <http://www.w3.org/ns/pim/space#storage> <${origin}/storage/> .`);
    return;
  }
  if (path === '/storage/') {
    res.setHeader('Content-Type', 'text/turtle');
    res.setHeader('WAC-Allow', 'user="read write append control"');
    res.end(req.method === 'HEAD' ? '' : rootContainerTurtle());
    return;
  }
  if (path === '/storage/undated/') {
    res.setHeader('Content-Type', 'text/turtle');
    res.setHeader('WAC-Allow', 'user="read write append control"');
    res.end(req.method === 'HEAD' ? '' : undatedContainerTurtle());
    return;
  }
  // Uploaded files answer HEAD with their version (ETag).
  const storedName = decodeURIComponent(path.slice('/storage/'.length));
  if (req.method === 'HEAD' && uploaded.has(storedName)) {
    res.setHeader('ETag', uploaded.get(storedName).etag);
    res.end();
    return;
  }
  if (req.method === 'PUT' && path.startsWith('/storage/')) {
    // RFC 9110 §13.1.1-2: If-None-Match: * refuses an existing name, If-Match
    // refuses a missing file or another version.
    const existing = uploaded.get(storedName);
    const match = req.headers['if-match'];
    if (
      (req.headers['if-none-match'] === '*' && existing) ||
      (match && (!existing || (match !== '*' && match !== existing.etag)))
    ) {
      for await (const _chunk of req) {}
      res.writeHead(412).end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const body = Buffer.concat(chunks);
    const name = decodeURIComponent(path.slice('/storage/'.length));
    if (releaseUpload) {
      await new Promise((resolve) => {
        const done = releaseUpload;
        releaseUpload = null;
        done(resolve);
      });
    }
    uploadVersion += 1;
    uploaded.set(name, {
      size: body.length,
      body: body.toString(),
      etag: '"v' + uploadVersion + '"',
      modified: '2026-12-02T17:00:00Z'
    });
    res.writeHead(existing ? 205 : 201).end();
    return;
  }
  if (path === '/seed') {
    res.end('<!doctype html><title>Seed</title>');
    return;
  }
  try {
    const file = new URL(
      '../www' + path + (path.endsWith('/') ? 'index.html' : ''),
      import.meta.url
    );
    const type = path.endsWith('.js')
      ? 'text/javascript'
      : path.endsWith('.css')
        ? 'text/css'
        : path.endsWith('.svg')
          ? 'image/svg+xml'
          : path.endsWith('.ttl')
            ? 'text/turtle'
            : 'text/html';
    res.setHeader('Content-Type', type);
    res.end(await readFile(file));
  }
  catch {
    res.writeHead(404).end();
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + server.address().port;

const browser = await startChrome(origin + '/seed');
const page = await browser.page();
await page.ready();

async function evalJs(code) {
  const result = await page.send('Runtime.evaluate', {
    expression: '(async()=>{' + code + '})()',
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
  return result.result.value;
}

async function waitFor(expr) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    if (await evalJs('return Boolean(' + expr + ');')) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error('Timeout waiting for: ' + expr);
}

async function shot(name) {
  if (!screenshotDir) {
    return;
  }
  await mkdir(screenshotDir, { recursive: true });
  await new Promise((resolve) => setTimeout(resolve, 250));
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  await writeFile(screenshotDir + '/' + name + '.png', Buffer.from(data, 'base64'));
}

const rowNames = () => evalJs(`
  return [...document.querySelectorAll('.muze-solid-files-entry-name')]
    .map((el) => el.textContent.trim());
`);

try {
  await evalJs(`
    localStorage.clear();
    localStorage.setItem('solid-apps.webId', ${JSON.stringify(origin + '/profile#me')});
  `);
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await page.send('Page.navigate', { url: origin + '/files/' });
  await page.ready();
  await waitFor('document.querySelectorAll(".muze-solid-files-entry-name").length === 6');

  // Default order: folders first, then files, alphabetical numeric-aware A-Z.
  assert.deepEqual(await rowNames(), [
    'Alpha', 'undated', 'zeta',
    'beta.txt', 'file2.txt', 'file10.txt'
  ]);

  // Open Sort menu: all 4 options enabled, Name (A-Z) current.
  await evalJs('document.querySelector("[popovertarget=muze-solid-files-sort-menu]").click();');
  await waitFor('document.querySelector("#muze-solid-files-sort-menu").matches(":popover-open")');
  await shot('phone-files-sort-menu');
  const menuState = await evalJs(`
    return [...document.querySelectorAll('#muze-solid-files-sort-menu .solid-menu-item')].map((item) => ({
      value: item.dataset.simplyValue,
      current: item.getAttribute('aria-current'),
      disabled: item.disabled
    }));
  `);
  assert.deepEqual(menuState, [
    { value: 'name-asc', current: 'true', disabled: false },
    { value: 'name-desc', current: null, disabled: false },
    { value: 'modified-desc', current: null, disabled: false },
    { value: 'modified-asc', current: null, disabled: false }
  ]);

  // Sort Name (Z-A).
  await evalJs('document.querySelector("[data-simply-value=name-desc]").click();');
  await waitFor('document.querySelector(".muze-solid-files-entry-name").textContent.trim() === "zeta"');
  assert.deepEqual(await rowNames(), [
    'zeta', 'undated', 'Alpha',
    'file10.txt', 'file2.txt', 'beta.txt'
  ]);
  assert.equal(await evalJs('return localStorage.getItem("solid-apps.files.sort");'), 'name-desc');

  // Sort Newest first (undated last within each group).
  await evalJs('document.querySelector("[popovertarget=muze-solid-files-sort-menu]").click();');
  await evalJs('document.querySelector("[data-simply-value=modified-desc]").click();');
  await waitFor('document.querySelector(".muze-solid-files-entry-name").textContent.trim() === "Alpha"');
  assert.deepEqual(await rowNames(), [
    'Alpha', 'zeta', 'undated',
    'file10.txt', 'beta.txt', 'file2.txt'
  ]);

  // Sort Oldest first (undated still last within each group).
  await evalJs('document.querySelector("[popovertarget=muze-solid-files-sort-menu]").click();');
  await evalJs('document.querySelector("[data-simply-value=modified-asc]").click();');
  await waitFor('document.querySelector(".muze-solid-files-entry-name").textContent.trim() === "zeta"');
  assert.deepEqual(await rowNames(), [
    'zeta', 'Alpha', 'undated',
    'beta.txt', 'file10.txt', 'file2.txt'
  ]);

  // Navigate to undated subfolder: modified-time options disabled, falls back to A-Z.
  await evalJs(`
    [...document.querySelectorAll('.swb-file-name')]
      .find((link) => link.textContent.includes('undated')).click();
  `);
  await waitFor('document.querySelectorAll(".muze-solid-files-entry-name").length === 2');
  assert.deepEqual(await rowNames(), ['a-note.txt', 'z-note.txt']);
  await evalJs('document.querySelector("[popovertarget=muze-solid-files-sort-menu]").click();');
  await waitFor('document.querySelector("#muze-solid-files-sort-menu").matches(":popover-open")');
  await shot('phone-files-sort-disabled');
  const undatedMenu = await evalJs(`
    return [...document.querySelectorAll('#muze-solid-files-sort-menu .solid-menu-item')].map((item) => ({
      value: item.dataset.simplyValue,
      current: item.getAttribute('aria-current'),
      disabled: item.disabled
    }));
  `);
  assert.deepEqual(undatedMenu, [
    { value: 'name-asc', current: 'true', disabled: false },
    { value: 'name-desc', current: null, disabled: false },
    { value: 'modified-desc', current: null, disabled: true },
    { value: 'modified-asc', current: null, disabled: true }
  ]);
  assert.equal(await evalJs('return localStorage.getItem("solid-apps.files.sort");'), 'modified-asc');

  // Navigate back Up: saved modified-asc preference resumes automatically.
  await evalJs('document.querySelector("#muze-solid-files-sort-menu").hidePopover();');
  await waitFor('!window.muzeSolidFilesApp.runtime.busy');
  await evalJs('document.querySelector("[data-simply-field=muzeSolidFilesParent]").click();');
  await waitFor('document.querySelectorAll(".muze-solid-files-entry-name").length === 6');
  assert.deepEqual(await rowNames(), [
    'zeta', 'Alpha', 'undated',
    'beta.txt', 'file10.txt', 'file2.txt'
  ]);

  // Upload 2 files and verify live determinate progress toast + refreshed list.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 800, deviceScaleFactor: 1, mobile: false
  });
  let continueFirstUpload = null;
  releaseUpload = (resolve) => {
    continueFirstUpload = resolve;
  };
  await evalJs(`
    const input = document.querySelector('.swb-file-upload-input');
    const transfer = new DataTransfer();
    transfer.items.add(new File(['first'], 'upload-1.txt', { type: 'text/plain' }));
    transfer.items.add(new File(['second'], 'upload-2.txt', { type: 'text/plain' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  `);
  await waitFor('document.querySelector(".solid-toast:not([hidden]) .solid-toast-progress:not([hidden])")');
  const progressDuring = await evalJs(`
    const toast = document.querySelector('.solid-toast:not([hidden])');
    const bar = toast.querySelector('.solid-toast-progress');
    return {
      text: toast.querySelector('.solid-toast-text').textContent.trim(),
      value: bar.getAttribute('value'),
      max: bar.getAttribute('max')
    };
  `);
  assert.equal(progressDuring.text, 'Uploading 1 of 2: “upload-1.txt”…');
  assert.equal(progressDuring.value, '0');
  assert.equal(progressDuring.max, '2');
  await shot('desktop-files-upload-progress');

  assert.ok(continueFirstUpload, 'First upload is paused waiting for server.');
  continueFirstUpload();
  await waitFor('document.querySelector(".solid-toast:not([hidden])")?.textContent.includes("2 files uploaded.")');
  await waitFor('document.querySelectorAll(".muze-solid-files-entry-name").length === 8');

  // Uploading names that already exist asks what to do (phone first).
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  const pickFiles = (files) => evalJs(`
    const input = document.querySelector('.swb-file-upload-input');
    const transfer = new DataTransfer();
    for (const [body, name] of ${JSON.stringify(files)}) {
      transfer.items.add(new File([body], name, { type: 'text/plain' }));
    }
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  `);
  const question = 'document.querySelector(".muze-solid-files-existing-dialog")';
  // Enter needs its text ('\r') for Chrome to activate the focused button.
  const pressKey = async (key, code, keyCode, text) => {
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode,
      ...(text ? { text } : {})
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode
    });
  };
  await pickFiles([['again 1', 'upload-1.txt'], ['third', 'upload-3.txt']]);
  await waitFor(question + '.open');
  await new Promise((resolve) => setTimeout(resolve, 350));
  const asked = await evalJs(`
    const dialog = ${question};
    const all = dialog.querySelector('.muze-solid-files-existing-all');
    const buttons = [...dialog.querySelectorAll(
      '.muze-solid-files-existing-actions button'
    )].map((button) => button.getBoundingClientRect());
    return {
      message: dialog.querySelector('#muze-solid-files-existing-message')
        .textContent.trim(),
      focused: document.activeElement.textContent.trim(),
      offerAll: !all.closest('label').hidden,
      title: dialog.querySelector('.solid-title').textContent.trim(),
      fits: dialog.getBoundingClientRect().right <= innerWidth,
      buttonHeights: buttons.map((rect) => Math.round(rect.height))
    };
  `);
  assert.deepEqual(asked, {
    message: '“upload-1.txt” already exists in this folder.',
    focused: 'Keep both',
    offerAll: true,
    title: 'file already exists',
    fits: true,
    buttonHeights: asked.buttonHeights.map(() => asked.buttonHeights[0])
  });
  assert.ok(asked.buttonHeights[0] >= 44, 'Touch-size buttons on a phone');
  await shot('phone-files-upload-exists');
  // Keyboard: Enter on the focused "Keep both".
  await pressKey('Enter', 'Enter', 13, '\r');
  await waitFor('document.querySelector(".solid-toast:not([hidden])")' +
    '?.textContent.includes("2 files uploaded.")');
  assert.equal(uploaded.get('upload-1.txt').body, 'first');
  assert.equal(uploaded.get('upload-1 (2).txt').body, 'again 1');
  assert.equal(uploaded.get('upload-3.txt').body, 'third');
  await waitFor('[...document.querySelectorAll(".muze-solid-files-entry-name")]' +
    '.some((name) => name.textContent.trim() === "upload-1 (2).txt")');

  // One file: no "do the same" offer; Esc skips and changes nothing.
  await waitFor('!window.muzeSolidFilesApp.runtime.busy');
  await pickFiles([['again 2', 'upload-2.txt']]);
  await waitFor(question + '.open');
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(
    await evalJs('return ' + question +
      '.querySelector(".muze-solid-files-existing-all").closest("label").hidden;'),
    true
  );
  await pressKey('Escape', 'Escape', 27);
  await waitFor('document.querySelector(".solid-toast:not([hidden])")' +
    '?.textContent.includes("0 files uploaded. 1 file skipped.")');
  assert.equal(uploaded.get('upload-2.txt').body, 'second');

  // Replace overwrites the version that is there.
  await waitFor('!window.muzeSolidFilesApp.runtime.busy');
  await pickFiles([['replaced', 'upload-2.txt']]);
  await waitFor(question + '.open');
  await evalJs(`
    [...${question}.querySelectorAll('button')]
      .find((button) => button.textContent.trim() === 'Replace').click();
  `);
  await waitFor('document.querySelector(".solid-toast:not([hidden])")' +
    '?.textContent.includes("1 file uploaded.")');
  assert.equal(uploaded.get('upload-2.txt').body, 'replaced');
  assert.equal(await evalJs('return ' + question + '.open;'), false);

  console.log('PASS: Files 4-way sorting, disabled undated options, preference recall, upload progress toast, and questions for existing names.');
}
finally {
  await browser.close();
  server.close();
}
