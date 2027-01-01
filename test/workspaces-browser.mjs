import { checkAppIcons } from './support/app-icons.mjs';
import assert from 'node:assert/strict';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
import { startChrome, formatBrowserException } from './support/chrome.mjs';

const records = new Map();
let holdWorkspace;
let writingWorkspace = false;
const writes = [];
const binaryTypes = new Map();
const testImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQDZ0GAAHLARkOVeqpAAAAAElFTkSuQmCC',
  'base64'
);
await writeFile('/tmp/cycle100-background.png', testImage);
records.set('/fixture/custom-background.png', testImage);
binaryTypes.set('/fixture/custom-background.png', 'image/png');
let origin;
let version = 1;
let profileStatus = 200;
const server = http.createServer(async (request, response) => {
  try {
    const path = new URL(request.url, origin).pathname;
    if (request.method === 'PUT') {
      const chunks = [];
      for await (const chunk of request) {
        chunks.push(chunk);
      }
      const contentType = request.headers['content-type'] || '';
      const body = contentType.startsWith('image/')
        ? Buffer.concat(chunks)
        : Buffer.concat(chunks).toString();
      if (contentType.startsWith('image/')) {
        binaryTypes.set(path, contentType);
      }
      writes.push({
        path,
        body,
        condition:
          request.headers['if-match'] || request.headers['if-none-match']
      });
      if (holdWorkspace && path.endsWith('/workspace.ttl')) {
        writingWorkspace = true;
        await holdWorkspace.promise;
      }
      records.set(path, body);
      response.writeHead(201, { ETag: '"' + ++version + '"' }).end();
      return;
    }
    if (path === '/fixture/profile') {
      if (profileStatus !== 200) {
        response.writeHead(profileStatus).end();
        return;
      }
      response.setHeader('Content-Type', 'text/turtle');
      response.end(`<${origin}/fixture/profile#me>
        <http://xmlns.com/foaf/0.1/name> "Workspace fixture";
        <http://www.w3.org/ns/pim/space#preferencesFile> <${origin}/fixture/prefs>;
        <http://www.w3.org/ns/pim/space#storage> <${origin}/fixture/storage/>, <${origin}/fixture/second/>.`);
      return;
    }
    if (path === '/fixture/prefs') {
      response.writeHead(200, {
        'Content-Type': 'text/turtle',
        ETag: '"prefs"'
      });
      response.end(`<#solid-apps>
        <https://vocab.muze.nl/solid-apps#workspaceResource> <${origin}/fixture/workspace.ttl>;
        <https://vocab.muze.nl/solid-apps#launcherResource> <${origin}/fixture/shortcuts.ttl>;
        <https://vocab.muze.nl/solid-apps#contactsResource> <${origin}/fixture/contacts.ttl>.
        <#other> <https://example.test/unknown> "keep global preferences".`);
      return;
    }
    if (path === '/fixture/contacts.ttl') {
      response.writeHead(200, {
        'Content-Type': 'text/turtle',
        ETag: '"book"'
      });
      response.end(
        '<#person> a <http://www.w3.org/2006/vcard/ns#Individual>; <http://www.w3.org/2006/vcard/ns#fn> "Existing default book".'
      );
      return;
    }
    if (path.startsWith('/fixture/')) {
      const body = path.endsWith('/')
        ? `<${origin}${path}> a <http://www.w3.org/ns/ldp#BasicContainer>.`
        : records.get(path);
      if (body === undefined) {
        response.writeHead(404).end();
        return;
      }
      response
        .writeHead(200, {
          'Content-Type': binaryTypes.get(path) || 'text/turtle',
          ETag: '"' + version + '"'
        })
        .end(body);
      return;
    }
    if (path === '/seed') {
      response.end('<!doctype html><title>Seed</title>');
      return;
    }
    const file = new URL(
      '../www' + path + (path.endsWith('/') ? 'index.html' : ''),
      import.meta.url
    );
    const content = await readFile(file);
    const type = path.endsWith('.js')
      ? 'text/javascript'
      : path.endsWith('.css')
        ? 'text/css'
        : path.endsWith('.svg')
          ? 'image/svg+xml'
          : path.endsWith('.ico')
            ? 'image/vnd.microsoft.icon'
            : path.endsWith('.png')
              ? 'image/png'
              : path.endsWith('.jpg')
            ? 'image/jpeg'
            : path.endsWith('.ttl')
              ? 'text/turtle'
              : 'text/html';
    response
      .writeHead(200, {
        'Content-Type': type,
        'Content-Encoding': 'gzip'
      })
      .end(gzipSync(content));
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + server.address().port;
const browser = await startChrome(origin + '/seed', { allowPopups: true });
const page = await browser.page();
let appPage;
async function run(code, embedded = false) {
  const expression = embedded
    ? 'document.querySelector("iframe").contentWindow.eval(' +
      JSON.stringify('(async()=>{' + code + '})()') +
      ')'
    : '(async()=>{' + code + '})()';
  const result = await page.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(formatBrowserException(result.exceptionDetails));
  }
  return result.result.value;
}
async function wait(code, embedded = false) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (await run('return Boolean(' + code + ');', embedded)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(
    'workspace Preferences timeout: ' +
      code +
      '\n' +
      (await run('return document.body.innerText;', embedded))
  );
}
async function click(selector, embedded = false) {
  await run(
    'for(const dialog of document.querySelectorAll("dialog[open]")){await Promise.all(dialog.getAnimations().map(a=>a.finished.catch(()=>{})));}'
  );
  const point = await run(
    'const d=' +
      (embedded
        ? 'document.querySelector("iframe").contentDocument'
        : 'document') +
      ';const e=d.querySelector(' +
      JSON.stringify(selector) +
      ');e.scrollIntoView({block:"center", inline:"nearest", behavior:"instant"});' +
      'const r=e.getBoundingClientRect();' +
      (embedded
        ? 'const f=document.querySelector("iframe").getBoundingClientRect();return {x:f.x+r.x+r.width/2,y:f.y+r.y+r.height/2};'
        : 'return {x:r.x+r.width/2,y:r.y+r.height/2};')
  );
  for (const type of ['mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', {
      type,
      button: 'left',
      clickCount: 1,
      ...point
    });
  }
}
async function section(id) {
  const application = id === 'background';
  const pane = application ? 'applications' : 'system';
  await click('#swb-preferences-' + pane + '-tab', true);
  await wait('!document.querySelector("#swb-preferences-' + pane + '-panel").hidden', true);
  await click(application
    ? '[data-swb-app-id=workbench]' : '[data-solid-section="' + id + '"]', true);
  await wait(
    '!document.querySelector(' +
      JSON.stringify('[data-simply-field="swb_panels.' + id + '"]') +
      ').hidden',
    true
  );
}
async function change(selector, value) {
  await wait(
    '[...document.querySelectorAll(' + JSON.stringify(selector) +
      ')].some(element=>element.getClientRects().length && !element.disabled)',
    true
  );
  await run(
    'const e=[...document.querySelectorAll(' +
      JSON.stringify(selector) +
      ')].find(e=>e.getClientRects().length);e.value=' +
      JSON.stringify(value) +
      ';e.dispatchEvent(new Event("change",{bubbles:true}));',
    true
  );
}
async function waitForHome() {
  await wait(
    `getComputedStyle(document.querySelector('#app')).visibility === 'visible'`
  );
}
async function openPreferences() {
  await waitForHome();
  await click('.swb-account-button');
  await click('[data-simply-command=preferences]');
  await wait(
    'document.querySelector("iframe").contentWindow.swbPreferencesApp?.runtime.directory'
  );
  await wait('swbPreferencesApp.runtime.request', true);
  await wait(
    'document.querySelector("iframe").getAttribute("aria-busy")==="false"'
  );
}
async function closePreferences() {
  await wait('!swbPreferencesApp.runtime.localWrites', true);
  await click('[aria-label="Close preferences"]');
  await wait(
    '!document.querySelector(".muze-solid-ui-capability-dialog").open'
  );
}
try {
  await page.ready();
  await page.send('Network.enable');
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 25 * 1024
  });
  await run(
    'localStorage.setItem("solid-apps.webId",location.origin+"/fixture/profile#me");location.href="/workbench/";'
  );
  await wait(
    'window.solidLauncher?.ui.runtime.persistence?.snapshot.directory?.entries[0].seeded'
  );
  await wait('document.querySelectorAll(".swb-shortcut-list>li").length>=2');
  await waitForHome();
  assert.equal(await run(`
    const image = document.querySelector('.swb-launcher-background');
    return !image.hidden && image.complete && image.naturalWidth > 0;
  `), true, 'Workbench reveals the selected photo with its shortcuts');
  console.log(
    'Cold usable phone/home:',
    await run(
      'return {milliseconds:Math.round(performance.now()),requests:performance.getEntriesByType("resource").length+1,bytes:performance.getEntriesByType("navigation")[0].transferSize+performance.getEntriesByType("resource").reduce((n,r)=>n+r.transferSize,0)};'
    )
  );
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  await checkAppIcons(page, origin);
  const initial = await run(
    'return solidLauncher.ui.runtime.persistence.snapshot.directory.active;'
  );
  // Screen groups and shortcuts share the same collection.
  await run('await solidLauncher.ui.actions.muzeSolidLauncherCreateScreen();');
  await openPreferences();
  await wait('document.querySelector("[name=swb_backgroundChoice]:checked:enabled")', true);
  await run('document.querySelector("[data-simply-command=swb_refreshWorkspace]").focus();', true);
  async function press(key, code) {
    for (const type of ['keyDown', 'keyUp']) {
      await page.send('Input.dispatchKeyEvent', {
        type, key, code: key, windowsVirtualKeyCode: code
      });
    }
  }
  await press('Tab', 9);
  await wait('document.activeElement.name === "swb_backgroundChoice"', true);
  holdWorkspace = Promise.withResolvers();
  try {
    await press('ArrowLeft', 37);
    await wait('solidLauncher.ui.runtime.backgroundSelection.endsWith(":bg5")');
    for (let i = 0; i < 200 && !writingWorkspace; i++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert(writingWorkspace, 'The previous wallpaper is still uploading');
    await click('.prefs-bg-option:has([value=bg2]) .prefs-bg-thumb', true);
    await wait('solidLauncher.ui.runtime.backgroundSelection.endsWith(":bg2")');
    await wait('!swbPreferencesApp.runtime.localWrites', true);
    assert.equal(await run(
      'return document.querySelector("[name=swb_backgroundChoice]:checked").value;',
      true
    ), 'bg2');
  }
  finally {
    holdWorkspace.resolve();
    holdWorkspace = null;
  }
  await wait('!solidLauncher.persistence.dirty && !solidLauncher.ui.runtime.settingsSyncing');
  assert.match(records.get('/fixture/workspace.ttl'), /background:bg2/);
  assert.equal(
    await run('return !!document.querySelector(".preferences-dialog");'),
    false
  );
  await section('workspaces');
  await change('[name=swb_newWorkspace]', 'Private');
  await click('[data-simply-command=swb_createWorkspace]', true);
  await wait('swbPreferencesApp.runtime.directory.entries.length===2', true);
  const privateId = await run(
    'return swbPreferencesApp.runtime.directory.entries.find(e=>e.title==="Private").id;',
    true
  );
  await change('[data-simply-command=swb_chooseWorkspace]', privateId);
  await wait(
    'swbPreferencesApp.data.swb_workspaceId===' + JSON.stringify(privateId),
    true
  );
  assert.equal(
    await run(
      'return solidLauncher.ui.runtime.persistence.snapshot.directory.active;'
    ),
    initial
  );
  await change('[name=title]', 'Preferences');
  await wait(
    'solidLauncher.ui.runtime.persistence.snapshot.directory.entries.some(e=>e.title==="Preferences")'
  );
  await section('storage');
  await change('[name=filesRoot]', origin + '/fixture/private/');
  await wait(
    'solidLauncher.ui.runtime.persistence.snapshot.directory.entries.find(e=>e.id===' +
      JSON.stringify(privateId) +
      ').settings.filesRoot.endsWith("/private/")'
  );
  const originalBackground = await run('return solidLauncher.ui.data.swb_background.src;');
  await section('background');
  await click('.prefs-bg-option:has([value=bg3])', true);
  await wait(
    `(() => {
      const selected = [...document.querySelectorAll('[name=swb_backgroundChoice]:checked')];
      if (selected.length !== 1 || selected[0].value !== 'bg3') {
        return false;
      }
      const tile = selected[0].closest('.prefs-bg-option');
      const other = document.querySelector('[name=swb_backgroundChoice][value=none]')
        .closest('.prefs-bg-option');
      return getComputedStyle(tile).borderColor !== getComputedStyle(other).borderColor &&
        !document.querySelector('.solid-list-preview');
    })()`,
    true
  );
  assert.equal(
    await run(
      'return solidLauncher.ui.runtime.persistence.snapshot.directory.active;'
    ),
    initial
  );
  assert.equal(
    await run('return solidLauncher.ui.data.swb_background.src;'),
    originalBackground,
    'Inactive background does not change the current home'
  );
  await closePreferences();
  await click('.swb-account-button');
  assert.equal(await run(`
    const button = document.querySelector('[aria-label="Switch to workspace: Preferences"]');
    return button.closest('ul').getAttribute('aria-labelledby') === 'solid-launcher-workspaces' &&
      getComputedStyle(button).justifyContent === 'start' &&
      button.textContent.trim() === 'Preferences';
  `), true);
  await click('[aria-label="Switch to workspace: Preferences"]');
  await wait(
    'window.solidLauncher?.ui.runtime.persistence.snapshot.directory.active===' +
      JSON.stringify(privateId)
  );
  await wait('!document.querySelector(".swb-launcher-background").hidden');
  await openPreferences();
  await section('workspaces');
  assert.equal(
    await run(
      'return document.querySelector("[data-simply-command=swb_deleteWorkspace]").disabled;',
      true
    ),
    true
  );
  await change('[data-simply-command=swb_chooseWorkspace]', 'default');
  assert.equal(
    await run(
      'return document.querySelector("[data-simply-command=swb_deleteWorkspace]").disabled;',
      true
    ),
    true
  );
  await change('[data-simply-command=swb_chooseWorkspace]', privateId);
  await section('background');
  const file = await page.send('DOM.getDocument', { depth: -1, pierce: true });
  const setFile = await page.send('Runtime.evaluate', {
    expression:
      'document.querySelector("iframe").contentDocument.querySelector("[name=swb_backgroundFile]")'
  });
  await page.send('DOM.setFileInputFiles', {
    objectId: setFile.result.objectId,
    files: ['/tmp/cycle100-background.png']
  });
  await wait(
    'solidLauncher.ui.runtime.persistence.snapshot.directory.entries.find(e=>e.id===' +
      JSON.stringify(privateId) +
      ').background.startsWith("urn:uuid:") || solidLauncher.ui.runtime.persistence.snapshot.directory.entries.find(e=>e.id===' +
      JSON.stringify(privateId) +
      ').background.includes(".png")'
  );
  await closePreferences();
  await wait('!solidLauncher.ui.runtime.persistence.dirty');
  assert(
    writes.some(
      (w) => String(w.path).includes('background') || w.condition === '*'
    )
  );
  await openPreferences();
  await section('appearance');
  assert.equal(await run(
    "return document.querySelector('.prefs-bg-grid').getClientRects().length;", true
  ), 0, 'The background editor is only visible in Launcher.');
  await click('[data-simply-command=swb_selectAppRow][data-simply-value=workbench]', true);
  await wait('document.querySelector("[name=swb_backgroundChoice]:checked")?.getClientRects().length', true);
  await section('appearance');
  await click('.prefs-theme-card:has([value=light])', true);
  await wait('document.body.classList.contains("ds-lightmode")');
  assert.equal(await run(`
    const title = getComputedStyle(document.querySelector('h1'));
    return title.color === 'rgb(255, 255, 255)' && title.textShadow !== 'none';
  `), true, 'An image background keeps its high-contrast title in light mode');
  await click('.prefs-theme-card:has([value=dark])', true);
  await wait('document.body.classList.contains("ds-darkmode")');
  assert.notEqual(
    await run(
      'return getComputedStyle(document.querySelector("h1")).textShadow;'
    ),
    'none'
  );
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await writeFile(
    '/tmp/cycle106-workspace-preferences-phone.png',
    Buffer.from(
      (await page.send('Page.captureScreenshot', { format: 'png' })).data,
      'base64'
    )
  );
  await closePreferences();
  const loaded = page.once('Page.loadEventFired');
  await page.send('Page.reload');
  await loaded;
  await page.ready();
  await wait(
    'window.solidLauncher?.ui.runtime.persistence.snapshot.directory.active===' +
      JSON.stringify(privateId)
  );
  await wait('!document.querySelector(".swb-launcher-background").hidden');
  await openPreferences();
  await section('advanced');
  await click('[data-simply-command=swb_openDiagnostics]', true);
  await wait('document.querySelector(".swb-diagnostics").open');
  assert(
    writes.some(
      (w) => typeof w.body === 'string' && w.body.includes('directory')
    )
  );
  console.log(
    'PASS: contributed Workbench sections, inactive workspace/title/storage/background edits, protected deletion, labelled workspace menu, switching, image upload/sync/reload, theme contrast, phone and diagnostics handoff.'
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
