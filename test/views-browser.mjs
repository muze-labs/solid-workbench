import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { recordVisualStyles } from './support/visual-styles.mjs';
import { startChrome } from './support/chrome.mjs';
import { independentViewPeer } from './support/independent-view-peer.mjs';
let origin, other;
let authoringRequests = 0;
let textReads = 0;
const appRequests = [];
const turtleAccepts = [];
const longFolder = 'Folder-with-a-name-long-enough-to-be-truncated-in-Viewer';
const longName =
  'A long filename that should remain readable through its tooltip while the list and the complete available details heading width stay inside the viewport '.repeat(
    3
  ) + '.txt';
let textContent =
  '<script>this is plain text</script>\nHello from the resource.';
textContent += Array.from(
  { length: 120 },
  (_, index) => String.fromCharCode(10) + 'A longer document line ' + index
).join('');
let unavailable = false;
let blocked = false;
let conversionReads = 0;
let readOnly = false;
// Like a Community Solid Server with SolidOS: when a request accepts HTML at
// full preference through text/html or text/*, it answers with its own HTML
// interface instead of the file. */* alone gets the file.
function wantsHtmlView(accept = '') {
  let textWeight = 0;
  for (const part of accept.split(',')) {
    const [range, ...parameters] = part.split(';').map((value) => value.trim());
    const quality = parameters.find((parameter) => parameter.startsWith('q='));
    const weight = quality ? Number(quality.slice(2)) : 1;
    if (range === 'text/html') {
      return weight === 1;
    }
    if (range === 'text/*') {
      textWeight = weight;
    }
  }
  return textWeight === 1;
}
const writes = [];
// The deletion folder and the trash: an in-memory part of the Pod that
// behaves like Solid for deleting (writes with If-None-Match: * never
// overwrite, a non-empty folder refuses DELETE, If-Match protects deletes).
// Its folder description accepts N3 Patch, like Community Solid Server.
const deletionFolder = '/storage/delete-check/';
const deletionFile = deletionFolder + 'record.txt';
const trashFolder = '/storage/.trash/';
const inPodStore = (path) =>
  path.startsWith(deletionFolder) || path.startsWith(trashFolder);
const podStore = new Map();
let podVersion = 0;
let deletionMetadata = null;
const deletionWrites = [];
function storeResource(path, body, type = 'text/plain') {
  // Like a Pod, writing into a folder creates the folders above it.
  const parent = path.replace(/[^/]+\/?$/, '');
  if (inPodStore(parent) && !podStore.has(parent)) {
    storeResource(parent);
  }
  podStore.set(path, path.endsWith('/')
    ? { folder: true }
    : { body, type, etag: '"v' + (++podVersion) + '"' });
}
function resetDeletionPod(files = { [deletionFile]: 'Fixture file' }) {
  podStore.clear();
  storeResource(deletionFolder);
  for (const [path, body] of Object.entries(files)) {
    storeResource(path, body);
  }
}
resetDeletionPod();
const podChildren = (folder) => [...podStore.keys()].filter((path) =>
  path !== folder && path.startsWith(folder) &&
  !path.slice(folder.length).replace(/\/$/, '').includes('/'));
// Applies a simple N3 Patch: its statements are added or removed exactly as
// written. The description declares the same lm: prefix as the patch.
function applyPatch(turtle, patch) {
  const statements = (name) => (patch.match(
    new RegExp('solid:' + name + '\\s*\\{([^}]*)\\}')
  )?.[1] ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  let result = turtle;
  for (const statement of statements('deletes')) {
    result = result.replace(statement, '');
  }
  return [result, ...statements('inserts')].join('\n');
}
const server = createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  if (
    /^\/(files|viewer|documents|workbench|preferences|profile)\/$/.test(
      url.pathname
    )
  ) {
    appRequests.push(request.url);
  }
  if (url.pathname.startsWith('/assets/authoring/')) {
    authoringRequests += 1;
    response.writeHead(404).end('Optional authoring sources unavailable');
    return;
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    writes.push(url.pathname);
  }
  response.setHeader('Cache-Control', 'no-store');
  if (url.pathname === '/profile') {
    response.setHeader('Content-Type', 'text/turtle');
    response.end(`<${origin}/profile#me> <http://xmlns.com/foaf/0.1/name> "View owner";
      <http://www.w3.org/ns/pim/space#storage> <${origin}/storage/>.`);
    return;
  }
  if (url.pathname === deletionFolder + '.meta') {
    response.setHeader('Content-Type', 'text/turtle');
    response.setHeader('Accept-Patch', 'text/n3');
    if (request.method === 'PATCH') {
      // Community Solid Server has no ETag on .meta and rejects If-Match with 412.
      if (request.headers['if-match']) {
        response.writeHead(412).end();
        return;
      }
      let patch = '';
      for await (const chunk of request) {
        patch += chunk;
      }
      deletionMetadata = applyPatch(deletionMetadata, patch);
      deletionWrites.push('PATCH .meta');
      response.writeHead(205).end();
      return;
    }
    response.end(deletionMetadata);
    return;
  }
  if (inPodStore(url.pathname)) {
    const path = url.pathname;
    const item = podStore.get(path);
    if (request.method === 'PUT') {
      const chunks = [];
      for await (const chunk of request) {
        chunks.push(chunk);
      }
      if (request.headers['if-none-match'] === '*' && item) {
        response.writeHead(412).end();
        return;
      }
      storeResource(path, Buffer.concat(chunks).toString(),
        request.headers['content-type']);
      deletionWrites.push('PUT ' + path);
      response.writeHead(201).end();
      return;
    }
    if (request.method === 'DELETE') {
      if (!item) {
        response.writeHead(404).end();
        return;
      }
      if (item.folder && podChildren(path).length) {
        response.writeHead(409).end();
        return;
      }
      if (request.headers['if-match'] &&
          request.headers['if-match'] !== item.etag) {
        response.writeHead(412).end();
        return;
      }
      podStore.delete(path);
      deletionWrites.push('DELETE ' + path);
      response.writeHead(204).end();
      return;
    }
    if (!item) {
      response.writeHead(404).end();
      return;
    }
    if (item.folder) {
      response.setHeader('Content-Type', 'text/turtle');
      if (path === deletionFolder && deletionMetadata !== null) {
        response.setHeader('Link', '<.meta>; rel="describedby"');
      }
      const contained = podChildren(path).map((child) =>
        `<${url.href}> <http://www.w3.org/ns/ldp#contains> <${origin}${child}>.`
      ).join('\n');
      response.end(`<${url.href}> a <http://www.w3.org/ns/ldp#BasicContainer>.
        ${contained}`);
      return;
    }
    response.setHeader('Content-Type', item.type);
    response.setHeader('ETag', item.etag);
    response.end(item.body);
    return;
  }
  if (url.pathname === '/storage/') {
    response.setHeader('Content-Type', 'text/turtle');
    if (readOnly) {
      response.setHeader('WAC-Allow', 'user="read", public="read"');
    }
    response.end(`<${origin}/storage/> a <http://www.w3.org/ns/ldp#BasicContainer>;
      <http://www.w3.org/ns/ldp#contains> <${origin}/storage/note.txt>,
      <${origin}/storage/image.png>, <${origin}/storage/unsupported.bin>,
      <${origin}/storage/${encodeURIComponent(longName)}>.`);
    return;
  }
  if (url.pathname === '/storage/private/') {
    response.writeHead(403).end('Forbidden');
    return;
  }
  if (url.pathname === '/storage/sign-in.txt') {
    response.writeHead(401).end('Sign in required');
    return;
  }
  if (
    url.pathname === '/storage/note.txt' ||
    url.pathname === '/storage/' + longFolder + '/note.txt' ||
    url.pathname === '/storage/' + encodeURIComponent(longName)
  ) {
    textReads += 1;
    if (blocked) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    if (unavailable) {
      response.writeHead(503).end('Unavailable');
      return;
    }
    if (wantsHtmlView(request.headers.accept)) {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><title>SolidOS</title>');
      return;
    }
    response.setHeader('Content-Type', 'text/plain');
    response.end(textContent);
    return;
  }
  if (url.pathname === '/storage/source.ttl') {
    const accept = request.headers.accept;
    turtleAccepts.push(accept);
    const turtle = accept === 'text/turtle';
    response.setHeader('Content-Type', turtle ? 'text/turtle' : 'text/html');
    response.end(turtle ? '<#me> <urn:label> "Native Turtle".' : '<html>HTML view</html>');
    return;
  }
  if (url.pathname === '/storage/image.png') {
    response.setHeader('Content-Type', 'image/jpeg');
    response.end(
      await readFile(
        new URL('../apps/launcher/src/backgrounds/bg1.jpg', import.meta.url)
      )
    );
    return;
  }
  // Like Community Solid Server: a request whose Accept leaves out the
  // stored type asks for a conversion the Pod cannot make (501).
  if (['/storage/report.pdf', '/storage/drawing.dat'].includes(url.pathname)) {
    conversionReads += 1;
    response.writeHead(501, { 'Content-Type': 'text/plain' });
    response.end('No conversion path could be made.');
    return;
  }
  if (url.pathname === '/storage/unsupported.bin') {
    response.setHeader('Content-Type', 'application/octet-stream');
    response.end('unsupported binary');
    return;
  }
  if (url.pathname === '/storage/source') {
    response.setHeader('Content-Type', url.searchParams.get('type'));
    response.end('<script>parent.unsafeExecuted=true</script>');
    return;
  }
  if (url.pathname === '/seed') {
    response.end('<!doctype html><title>Seed</title>');
    return;
  }
  try {
    const path =
      url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '');
    const data = await readFile(new URL('../www' + path, import.meta.url));
    response.setHeader(
      'Content-Type',
      path.endsWith('.js')
        ? 'text/javascript'
        : path.endsWith('.css')
          ? 'text/css'
          : path.endsWith('.svg')
            ? 'image/svg+xml'
            : 'text/html'
    );
    response.end(data);
  }
  catch {
    response.writeHead(404).end();
  }
});
const external = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end(independentViewPeer(origin));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + server.address().port;
await new Promise((resolve) => external.listen(0, '127.0.0.1', resolve));
other = 'http://127.0.0.1:' + external.address().port;
let chrome, page;
async function run(page, source) {
  return page.evaluate('async()=>{' + source + '}');
}
async function navigate(page, url) {
  const loaded = page.once('Page.loadEventFired');
  const navigation = await page.send('Page.navigate', { url });
  assert.equal(navigation.errorText, undefined, url);
  if (navigation.loaderId) {
    await loaded;
  }
}
async function until(page, expression) {
  for (let attempt = 0; attempt < 800; attempt++) {
    if (await run(page, 'return Boolean(' + expression + ')')) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(
    'views-browser: Timed out: ' +
      expression +
      '\n' +
      (await run(page, 'return document.body.innerText'))
  );
}
async function click(page, command) {
  await until(
    page,
    'document.querySelector(' +
      JSON.stringify('[data-simply-command="' + command + '"]') +
      ')'
  );
  await run(
    page,
    'document.querySelector(' +
      JSON.stringify('[data-simply-command="' + command + '"]') +
      ').click()'
  );
}
async function nativeClick(page, selector) {
  const point = await run(
    page,
    `const element=document.querySelector(${JSON.stringify(selector)});
    const box=element.getBoundingClientRect();
    return {x:box.x+box.width/2,y:box.y+box.height/2};`
  );
  await page.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    ...point,
    button: 'left',
    clickCount: 1
  });
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    ...point,
    button: 'left',
    clickCount: 1
  });
}
async function verifyCopyToast(page, selector, address) {
  await run(page, `Object.defineProperty(navigator.clipboard, 'writeText', {
    configurable: true,
    value: async value => { window.copiedAddress = value; }
  });`);
  await nativeClick(page, selector);
  await until(page, `document.querySelector(
    '.solid-toast:not([hidden]) .solid-toast-title'
  )?.textContent === 'Address copied'`);
  const result = await run(page, `return {
    copied: window.copiedAddress,
    shown: document.querySelector('.solid-toast-text').textContent,
    fits: document.querySelector('.solid-toast-text').scrollWidth <=
      document.querySelector('.solid-toast-text').clientWidth
  };`);
  assert.deepEqual(result, { copied: address, shown: address, fits: true });
  await until(page, `(() => {
    const dismiss = document.querySelector('.solid-toast-dismiss');
    const box = dismiss.getBoundingClientRect();
    return dismiss.contains(document.elementFromPoint(
      box.x + box.width / 2, box.y + box.height / 2
    ));
  })()`);
  await nativeClick(page, '.solid-toast-dismiss');
  await until(page, 'document.querySelector(".solid-toast").hidden');
}
async function reviewLineWrapping(page) {
  const path = deletionFolder + 'long-lines.txt';
  const text = ('Long log entry '.repeat(60) + '\n').repeat(45) + 'Last line';
  storeResource(path, text);
  const resource = encodeURIComponent(origin + path);
  const standalone = origin + '/viewer/#resource=' + resource;
  const files = origin + '/files/#folder=' + encodeURIComponent(
    origin + deletionFolder
  ) + '&file=' + resource;
  const press = async (key, code, windowsVirtualKeyCode) => {
    for (const type of ['keyDown', 'keyUp']) {
      await page.send('Input.dispatchKeyEvent', {
        type, key, code, windowsVirtualKeyCode
      });
    }
  };
  await page.send('Browser.grantPermissions', {
    origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite']
  });
  for (const width of [390, 1280]) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width, height: 844, deviceScaleFactor: 1, mobile: width === 390
    });
    for (const url of [standalone, files]) {
      await navigate(page, url);
      const doc = url === files
        ? "document.querySelector('.muze-solid-files-frame')?.contentDocument"
        : 'document';
      const bar = doc + "?.querySelector('nav[aria-label=Text]')";
      const wrap = bar + "?.querySelector('[aria-pressed]')";
      const copy = bar + "?.querySelector('[data-simply-command=muzeSolidViewerCopyText]')";
      const preview = doc + "?.querySelector('.muze-solid-viewer-text')";
      await until(page, wrap + '?.checkVisibility()');
      const fits = preview + '.scrollWidth === ' + preview + '.clientWidth';
      const pressed = wrap + '.getAttribute("aria-pressed") === "true"';
      // Standalone starts unwrapped. Files inherits the standalone choice.
      const initiallyWrapped = url === files;
      assert.equal(await run(page, 'return ' + pressed), initiallyWrapped);
      assert.equal(await run(page, 'return ' + fits), initiallyWrapped);
      const layout = await run(page, `
        const bar = ${bar}.getBoundingClientRect();
        const pre = ${preview};
        pre.scrollTop = pre.scrollHeight;
        return {
          atBottom: Math.abs(bar.bottom - ${doc}.documentElement.clientHeight) <= 2,
          belowText: Math.abs(bar.top - pre.getBoundingClientRect().bottom) <= 1,
          textScrolled: pre.scrollTop > 0,
          barStayed: ${bar}.getBoundingClientRect().top === bar.top,
          pageFits: ${doc}.documentElement.scrollWidth <= ${doc}.documentElement.clientWidth
        };
      `);
      assert.deepEqual(layout, {
        atBottom: true, belowText: true, textScrolled: true,
        barStayed: true, pageFits: true
      }, 'Text scrolls above the bottom toolbar in ' + url + ' at ' + width);
      await run(page, wrap + '.focus()');
      await press(' ', 'Space', 32);
      await until(page, '(' + pressed + ') === ' + !initiallyWrapped +
        ' && (' + fits + ') === ' + !initiallyWrapped);
      if (initiallyWrapped) {
        await run(page, preview + '.focus()');
        await press('ArrowRight', 'ArrowRight', 39);
        await until(page, preview + '.scrollLeft > 0');
      }
      await run(page, copy + '.focus()');
      await press(' ', 'Space', 32);
      await until(page, doc + '.querySelector(".solid-toast:not([hidden])")');
      assert.equal(await run(page, 'return await navigator.clipboard.readText()'), text);
    }
  }
  podStore.delete(path);
  console.log('PASS: standalone and Files text toolbar, keyboard, copy and remembered wrapping at 390 and 1280 px.');
}
async function reviewStandaloneViewer(page) {
  await reviewLineWrapping(page);
  for (const width of [390, 1280]) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width, height: 844, deviceScaleFactor: 1, mobile: width === 390
    });
    for (const [state, resource, selector] of [
      ['ready', longFolder + '/note.txt', '[data-simply-command=muzeSolidViewerDownload].solid-button-primary'],
      ['blocked', longFolder + '/note.txt', '.solid-alert-warning [data-simply-command=muzeSolidViewerCopy]'],
      ['missing', 'missing.txt', '.solid-empty a'],
      ['sign-in', 'sign-in.txt', '[data-simply-command=muzeSolidViewerSignIn]'],
      ['unavailable', 'note.txt', '[data-simply-command=muzeSolidViewerTryAgain]']
    ]) {
      blocked = state === 'blocked';
      unavailable = state === 'unavailable';
      const viewerUrl = new URL('/viewer/', origin);
      viewerUrl.searchParams.set('review', state);
      viewerUrl.hash = 'resource=' + encodeURIComponent(origin + '/storage/' + resource);
      await navigate(page, viewerUrl.href);
      await until(page, `document.querySelector('.muze-solid-viewer-message')
        ?.dataset.muzeSolidViewerState === ${JSON.stringify(state)} &&
        document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`);
      assert.equal(await run(page, `
        return document.querySelector('.swb-suite-status').textContent.trim() === '' &&
          document.querySelector('.solid-toast').hidden;
      `), true, 'Expected Viewer states use their own recovery surface');
      if (state === 'ready') {
        for (const theme of ['light', 'dark']) {
          const layout = await run(page, `
            const root = document.body;
            root.classList.remove('ds-lightmode','ds-darkmode','ds-darkmode-auto');
            root.classList.add('ds-${theme}mode');
            const location = document.querySelector('.muze-solid-viewer-location');
            const title = document.querySelector('.swb-header-title');
            const actions = document.querySelector('.muze-solid-viewer-actions');
            const surface = document.querySelector('.muze-solid-viewer-surface');
            const crumb = location.querySelector('[aria-current="location"]');
            const pod = location.querySelector('.muze-solid-viewer-pod');
            const background = element => getComputedStyle(element).backgroundColor;
            let painted = actions;
            while (painted && background(painted) === 'rgba(0, 0, 0, 0)') {
              painted = painted.parentElement;
            }
            return location.getBoundingClientRect().bottom <= title.getBoundingClientRect().top &&
              painted && background(painted) === background(document.querySelector('.swb-suite-header')) &&
              !surface.contains(actions) &&
              surface.getBoundingClientRect().top > actions.getBoundingClientRect().bottom &&
              pod.getBoundingClientRect().left >= location.getBoundingClientRect().left &&
              ('${theme}' !== 'dark' || background(surface) !== background(painted)) &&
              crumb.scrollWidth > crumb.clientWidth &&
              getComputedStyle(crumb).textOverflow === 'ellipsis' &&
              !getComputedStyle(crumb.parentElement, '::before').content.includes('/');
          `);
          assert.equal(layout, true, 'Viewer stacks its header and keeps actions on the page surface');
        }
      }
      if (process.env.SWB_VISUAL_DIR) {
        const screenshot = await page.send('Page.captureScreenshot', { format: 'png' });
        await recordVisualStyles(page, `viewer-${state}-${width}`, screenshot.data);
      }
      if (state === 'blocked') {
        await verifyCopyToast(page, selector, origin + '/storage/' + resource);
      }
    }
  }
  console.log('PASS: standalone Viewer ready, blocked, missing, sign-in and unavailable at 390px and 1280px.');
  // The Viewer does not ask a Pod to convert a PDF. A file the Pod cannot
  // convert gets the same way forward instead of a 501 error.
  for (const [resource, text, reads] of [
    ['report.pdf', 'The Viewer cannot show PDF files.', 0],
    ['drawing.dat', 'The Viewer cannot show this kind of file.', 1]
  ]) {
    conversionReads = 0;
    await navigate(page, origin + '/viewer/#resource=' +
      encodeURIComponent(origin + '/storage/' + resource));
    await until(page, `document.querySelector('.muze-solid-viewer-message')
      ?.dataset.muzeSolidViewerState === 'failed' &&
      document.querySelector('.muze-solid-viewer-message').textContent
        .includes(${JSON.stringify(text)}) &&
      document.querySelector('[data-simply-command=muzeSolidViewerDownload]')
        ?.checkVisibility()`);
    // A PDF is never requested; another file is read before it is refused.
    assert.equal(conversionReads > 0, reads > 0, resource + ' read requests');
    const shown = await run(page, `
      const message = document.querySelector('.muze-solid-viewer-message');
      const open = document.querySelector(
        '[data-simply-field=muzeSolidViewerOpenLink]');
      return {
        noPrefix: !/viewer:/.test(message.textContent),
        noStatusCode: !/501/.test(document.body.textContent),
        open: open?.checkVisibility() ? open.textContent.trim() : ''
      };
    `);
    assert.deepEqual(shown, {
      noPrefix: true,
      noStatusCode: true,
      open: resource.endsWith('.pdf') ? 'Open in Documents' : ''
    }, resource + ' offers a way forward');
  }
  console.log('PASS: Viewer offers Documents or Download for PDFs and files the Pod cannot convert, without a conversion request for PDFs.');
  blocked = false;
  unavailable = false;
}
const viewer =
  'document.querySelector(".muze-solid-files-frame").contentWindow.muzeSolidViewerApp';
try {
  chrome = await startChrome(origin + '/seed', { allowPopups: true });
  page = await chrome.page();
  await page.ready();
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await run(
    page,
    'localStorage.setItem("solid-apps.webId",location.origin+"/profile#me")'
  );
  await navigate(page, origin + '/files/');
  await until(page, 'window.solidFiles?.ui.data.entries.length===4');
  await until(page, 'document.querySelector(".swb-file-name")');
  await page.send('Network.enable');
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 25 * 1024
  });
  const locationBefore = await run(
    page,
    `return document.querySelector('.muze-solid-files-location').getBoundingClientRect().top;`
  );
  await run(page, `document.querySelector('.swb-file-name').focus();`);
  assert.equal(
    await run(
      page,
      `return document.activeElement.classList.contains('swb-file-name');`
    ),
    true
  );
  const started = Date.now();
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    text: '\r'
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13
  });
  await until(
    page,
    'document.querySelector(".muze-solid-files-details .solid-view-loading").checkVisibility()'
  );
  assert.equal(
    await run(
      page,
      `const frame=document.querySelector('.muze-solid-files-frame');
    return frame.inert && frame.getAttribute('aria-busy')==='true' &&
      getComputedStyle(frame).visibility==='hidden';`
    ),
    true
  );
  await writeFile(
    '/tmp/cyc168-files-loading-phone.png',
    Buffer.from(
      (await page.send('Page.captureScreenshot', { format: 'png' })).data,
      'base64'
    )
  );
  await until(page, 'solidFiles.ui.runtime.resourceView?.support?.ready');
  const readyMilliseconds = Date.now() - started;
  const actionsMenu = '[popovertarget="muze-solid-files-detail-menu"]';
  await nativeClick(page, actionsMenu);
  assert.equal(await run(page, `
    const head = document.querySelector('.muze-solid-files-resource');
    const menu = document.querySelector('#muze-solid-files-detail-menu');
    const folded = head.hasAttribute('data-solid-folded');
    const open = document.querySelector(
      '.muze-solid-files-detail-actions .solid-button-primary'
    );
    const visibleLinks = [...menu.querySelectorAll('a')].filter(link => link.checkVisibility());
    return open.textContent.trim() === 'Open in Viewer' &&
      !open.hasAttribute('aria-label') &&
      visibleLinks.length === (folded ? 1 : 0) &&
      (!folded || visibleLinks[0].textContent.trim() === 'Open in Viewer') &&
      !menu.querySelector('[data-simply-command=remove]').disabled;
  `), true, 'More offers deletion and has no duplicate Viewer link');
  await nativeClick(page, actionsMenu);
  await until(page, '!document.querySelector("#muze-solid-files-detail-menu").checkVisibility()');
  const phoneLayout = await run(
    page,
    `const list = document.querySelector('.muze-solid-files-list-pane');
    const details = document.querySelector('.muze-solid-files-details').getBoundingClientRect();
    const corner = document.querySelector('.solid-app-corner').getBoundingClientRect();
    const title = document.querySelector('.muze-solid-files-title').getBoundingClientRect();
    return { listVisible: list.checkVisibility(), detailsTop: details.top,
      titleClearsCorner: title.top >= corner.bottom - 1,
      mainScroll: document.querySelector('.swb-suite-main').scrollTop };`
  );
  assert.equal(
    phoneLayout.listVisible,
    false,
    'Folder header and list hide on phone while viewing a file'
  );
  assert.equal(
    phoneLayout.detailsTop,
    0,
    'Open file details start at the top of the phone viewport'
  );
  assert.equal(
    phoneLayout.titleClearsCorner,
    true,
    'Phone file title clears the account corner'
  );
  assert.equal(
    phoneLayout.mainScroll,
    0,
    'Only file/view content owns scrolling'
  );
  await writeFile(
    '/tmp/files-location-after.json',
    JSON.stringify(phoneLayout)
  );

  await until(
    page,
    'document.querySelector(".muze-solid-files-frame").getAttribute("aria-busy")==="false"'
  );
  assert.equal(await run(page, `
    return ${viewer}.container.querySelector('.muze-solid-viewer-progress')
      .checkVisibility();
  `), false, 'Loading dots disappear when Viewer confirms readiness');
  assert.equal(
    await run(page, 'return solidFiles.ui.data.muzeSolidFilesViewStatus'),
    ''
  );
  const scrollPoint = await run(
    page,
    `const box=document.querySelector('.muze-solid-files-frame').getBoundingClientRect();
    return { x:box.x+box.width/2, y:box.y+box.height/2 };`
  );
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseWheel',
    ...scrollPoint,
    deltaX: 0,
    deltaY: 1200
  });
  await until(
    page,
    `[...document.querySelector('.muze-solid-files-frame').contentDocument.querySelectorAll('*')].some(element=>element.scrollTop>0)`
  );
  assert.equal(
    await run(
      page,
      `return document.querySelector('.muze-solid-files-details').getBoundingClientRect().top;`
    ),
    0,
    'Scrolling the viewed file leaves the detail pane pinned at the top'
  );
  assert.equal(
    await run(
      page,
      `return document.querySelector('.swb-suite-main').scrollTop;`
    ),
    0
  );
  assert.equal(
    await run(
      page,
      'return getComputedStyle(document.querySelector(".muze-solid-files-frame")).borderTopWidth'
    ),
    '0px'
  );
  assert.equal(await run(page, `
    const head = document.querySelector('.muze-solid-files-resource');
    const title = head.querySelector('.muze-solid-files-title');
    const actions = head.querySelector('.muze-solid-files-detail-actions');
    const buttons = [...actions.querySelectorAll('.solid-button')]
      .filter(button => button.checkVisibility());
    const trigger = head.querySelector('.solid-fold-trigger');
    return title.tagName === 'H2' && !title.querySelector('a') &&
      title.title === 'note.txt' &&
      head.hasAttribute('data-solid-folded') &&
      buttons.length === 1 && buttons[0] === trigger &&
      Math.abs(trigger.getBoundingClientRect().top - title.getBoundingClientRect().top) <
        title.getBoundingClientRect().height;
  `), true, 'Phone detail head shows plain-text filename with folded More action on one line');

  assert.equal(
    await run(page, 'return ' + viewer + '.runtime.host.selectedWebId'),
    origin + '/profile#me'
  );
  assert.equal(
    await run(page, 'return ' + viewer + '.runtime.host.session?.webId'),
    origin + '/profile#me'
  );
  assert.deepEqual(
    await run(
      page,
      `const app=${viewer};
    const doc=app.container.ownerDocument;
    return [...doc.querySelectorAll('button, input, select, a[href]')]
      .filter(control=>control.checkVisibility()).map(control=>control.textContent.trim());`
    ),
    [],
    'Embedded content has no duplicate account, preferences or resource controls'
  );
  assert.equal(
    await run(
      page,
      `const doc=${viewer}.container.ownerDocument;
    return doc.querySelector('.swb-suite-header').getClientRects().length;`
    ),
    0,
    'No empty toolbar space remains above the content'
  );
  await run(
    page,
    `const account=${viewer}.runtime.host.view;
    account.actions.message('Fixture: this resource needs attention.');`
  );
  await until(
    page,
    viewer +
      `.runtime.host.view.container.querySelector('.solid-toast:not([hidden])')
        ?.textContent.includes('Fixture: this resource needs attention.')`
  );
  await run(
    page,
    `const account=${viewer}.runtime.host.view;
    account.actions.solidHideToast();
    const dialog=account.container.querySelector('.muze-solid-ui-recovery-dialog');
    await account.actions.solidOpenDialog(dialog);`
  );
  await until(
    page,
    viewer +
      `.runtime.host.view.container.querySelector('.muze-solid-ui-recovery-dialog').open`
  );
  assert.equal(
    await run(
      page,
      `return ${viewer}.runtime.host.view.container.querySelector(
    '[data-simply-command=muzeSolidUiSignInAgain]').checkVisibility();`
    ),
    true,
    'Request-specific recovery remains usable in a content-only view'
  );
  await run(
    page,
    `const account=${viewer}.runtime.host.view;
    await account.actions.solidCloseDialog(
      account.container.querySelector('.muze-solid-ui-recovery-dialog'));`
  );
  const cold = await run(
    page,
    `const view=document.querySelector('.muze-solid-files-frame').contentWindow;
    const entries=[...view.performance.getEntriesByType('navigation'),
      ...view.performance.getEntriesByType('resource')];
    return {bytes:entries.reduce((sum,entry)=>sum+entry.transferSize,0),requests:entries.length};`
  );
  console.log('Cold usable viewer from Files at 50 KiB/s, 150ms:', {
    ...cold,
    milliseconds: readyMilliseconds
  });
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  await run(page, `await ${viewer}.actions.muzeSolidViewerLoad(
    location.origin + '/storage/source.ttl?revision=1#me');`);
  assert.equal(await run(page, `return ${viewer}.data.muzeSolidViewerText;`),
    '<#me> <urn:label> "Native Turtle".');
  assert.equal(turtleAccepts.at(-1), 'text/turtle');
  await run(page, `await ${viewer}.actions.muzeSolidViewerLoad(
    location.origin + '/storage/note.txt');`);
  await nativeClick(page, actionsMenu);
  await until(page, 'document.querySelector("#muze-solid-files-detail-menu").checkVisibility()');
  await nativeClick(page, '#muze-solid-files-detail-menu [data-simply-command="muzeSolidFilesBack"]');
  await until(
    page,
    `document.activeElement.matches('.swb-file-name[aria-current="true"]')`
  );
  assert.equal(
    await run(
      page,
      `return document.querySelector('.muze-solid-files-location').getBoundingClientRect().top;`
    ),
    locationBefore
  );
  const previousGeneration = await run(page, 'return solidFiles.ui.runtime.resourceView.generation');
  await nativeClick(page, '.swb-file-name[aria-current="true"]');
  await until(page, `solidFiles.ui.runtime.resourceView?.generation !== ${JSON.stringify(previousGeneration)} && solidFiles.ui.runtime.resourceView?.support?.ready && ${viewer}`);
  await until(
    page,
    `document.querySelector('.muze-solid-files-details').getAnimations().length === 0`
  );
  assert.equal(
    await run(
      page,
      `return Math.round(document.querySelector('.muze-solid-files-details').getBoundingClientRect().top);`
    ),
    0,
    'A native file click opens the full-height detail pane'
  );
  await writeFile(
    '/tmp/files-design-phone-view.png',
    Buffer.from((await page.send('Page.captureScreenshot')).data, 'base64')
  );
  assert.match(
    await run(page, 'return ' + viewer + '.data.muzeSolidViewerText'),
    /<script>/
  );
  assert.equal(await run(page, 'return Boolean(window.unsafeExecuted)'), false);
  assert.equal(
    await run(page, 'return ' + viewer + '.runtime.host.managed.incoming.size'),
    0
  );
  assert.equal(
    await run(
      page,
      'return [...solidFiles.ui.runtime.viewBroker.instances.values()][0].peer.pending.size'
    ),
    0
  );
  await run(
    page,
    `window.fixtureEvents=[];addEventListener('message',event=>{
    if(event.data?.type==='fixture-report')fixtureEvents.push(event.data);
  });
  await solidFiles.ui.runtime.resourceView.update({font:'serif',fontSize:20},
    solidFiles.ui.actions.muzeSolidFilesPresentation());`
  );
  assert.equal(
    await run(
      page,
      'return ' +
        viewer +
        '.data.muzeSolidViewerAppearance.style.includes("serif")'
    ),
    true
  );
  await run(
    page,
    'await solidFiles.ui.runtime.resourceView.update({},solidFiles.ui.actions.muzeSolidFilesPresentation())'
  );
  assert.equal(
    await run(
      page,
      'return ' +
        viewer +
        '.data.muzeSolidViewerAppearance.style.includes("monospace")'
    ),
    true
  );
  await writeFile(
    '/tmp/cyc168-files-phone.png',
    Buffer.from(
      (await page.send('Page.captureScreenshot', { format: 'png' })).data,
      'base64'
    )
  );
  for (const theme of ['light', 'dark']) {
    await run(
      page,
      `const app=${viewer};
      app.runtime.host.view.api.applyPreferences({theme:${JSON.stringify(theme)},textScale:'100'});
      const win=app.container.ownerDocument.defaultView;
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
      const paint=canvas.getContext('2d');
      const rgba=value=>{paint.clearRect(0,0,1,1);paint.fillStyle=value;
        paint.fillRect(0,0,1,1);return [...paint.getImageData(0,0,1,1).data].join(',');};
      window.viewColours={text:rgba(win.getComputedStyle(app.container.querySelector('pre')).color),
        expected:rgba(win.getComputedStyle(app.container.ownerDocument.body).color)};`
    );
    const colours = await run(page, 'return window.viewColours');
    assert.equal(
      colours.text,
      colours.expected,
      'Viewer uses the theme foreground'
    );
  }
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await until(
    page,
    `!document.querySelector(".muze-solid-files-resource").hasAttribute("data-solid-folded") &&
      document.querySelector(".muze-solid-files-resource .solid-detail-context").getBoundingClientRect().height >= 55.5`
  );
  const desktopDetail = await run(
    page,
    `const listEl=document.querySelector('.solid-master');
    const detailsEl=document.querySelector('.muze-solid-files-details');
    const list=listEl.getBoundingClientRect();
    const details=detailsEl.getBoundingClientRect();
    const inner = (el, rect) => {
      const style = getComputedStyle(el);
      return rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    };
    const empty=document.querySelector('.solid-detail-empty');
    const head=document.querySelector('.muze-solid-files-resource');
    const locationBox=document.querySelector('.muze-solid-files-header .muze-solid-files-location').getBoundingClientRect();
    const cornerBox=document.querySelector('.solid-app-corner').getBoundingClientRect();
    const folderTitle=document.querySelector('.muze-solid-files-header h1');
    const context=head.querySelector('.solid-detail-context').getBoundingClientRect();
    const title=head.querySelector('.muze-solid-files-title').getBoundingClientRect();
    const open=head.querySelector('.solid-button-primary').getBoundingClientRect();
    const back=head.querySelector('.solid-detail-back').getBoundingClientRect();
    const stage=document.querySelector('.muze-solid-files-fill').getBoundingClientRect();
    const previousScroll = listEl.scrollTop;
    const previousHeight = listEl.style.maxBlockSize;
    listEl.style.maxBlockSize = '420px';
    listEl.scrollTop = 120;
    const scrolled = listEl.scrollTop >= 80;
    const stuckTitleTop = Math.round(folderTitle.getBoundingClientRect().top);
    const scrolledLocationBottom = Math.round(
      document.querySelector('.muze-solid-files-header .muze-solid-files-location')
        .getBoundingClientRect().bottom
    );
    listEl.scrollTop = previousScroll;
    listEl.style.maxBlockSize = previousHeight;
    return {
      detailsTop: Math.round(details.top),
      beside: details.left >= list.right,
      emptyHidden: !empty.checkVisibility(),
      listWidth: Math.round(list.width),
      detailsWidth: Math.round(details.width),
      ratio: Math.abs(inner(listEl, list) / inner(detailsEl, details) - 2 / 3) < 0.01,
      unfolded: !head.hasAttribute('data-solid-folded'),
      contextHeight: Math.round(context.height),
      locationAligned:
        Math.round(locationBox.top) === 20 &&
        Math.abs((locationBox.top + locationBox.bottom) - (cornerBox.top + cornerBox.bottom)) <= 6,
      stickyTitleSticks: scrolled && stuckTitleTop === 0 && scrolledLocationBottom <= 0,
      sameLine: Math.abs(open.top - title.top) < title.height,
      backHidden: back.width <= 2,
      fullBleedLeft: Math.abs(stage.left - details.left) < 1,
      fullBleedRight: Math.abs(stage.right - details.right) < 1,
      fullBleedBottom: Math.abs(stage.bottom - details.bottom) < 2
    };`
  );
  assert.deepEqual(
    { ...desktopDetail, listWidth: undefined, detailsWidth: undefined },
    {
      detailsTop: 0,
      beside: true,
      emptyHidden: true,
      listWidth: undefined,
      detailsWidth: undefined,
      ratio: true,
      unfolded: true,
      contextHeight: 56,
      locationAligned: true,
      stickyTitleSticks: true,
      sameLine: true,
      backHidden: true,
      fullBleedLeft: true,
      fullBleedRight: true,
      fullBleedBottom: true
    },
    'Desktop detail layout: ' + JSON.stringify(desktopDetail)
  );
  assert.equal(
    await run(
      page,
      `return document.querySelector('[aria-label="Folder actions"]').checkVisibility()`
    ),
    true
  );
  await writeFile(
    '/tmp/cyc168-files-desktop.png',
    Buffer.from(
      (await page.send('Page.captureScreenshot', { format: 'png' })).data,
      'base64'
    )
  );
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await page.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0
  });
  await run(
    page,
    'try {await solidFiles.ui.runtime.resourceView.operation("refresh");} catch {}'
  );
  assert.match(
    await run(page, 'return ' + viewer + '.data.muzeSolidViewerText'),
    /Hello/
  );
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await until(
    page,
    `document.querySelector(".muze-solid-files-detail-actions a.solid-button-primary").checkVisibility() &&
      document.querySelector(".muze-solid-files-resource .solid-detail-context").getBoundingClientRect().height >= 55.5`
  );
  const link = await run(
    page,
    `const link=document.querySelector('.muze-solid-files-detail-actions a.solid-button-primary');
    link.scrollIntoView({block:'center'});
    const rect=link.getBoundingClientRect();return {href:link.href,x:rect.x+10,y:rect.y+10};`
  );
  await page.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: link.x,
    y: link.y,
    button: 'left',
    clickCount: 1,
    modifiers: 2
  });
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: link.x,
    y: link.y,
    button: 'left',
    clickCount: 1,
    modifiers: 2
  });
  let linkedTarget;
  for (let attempt = 0; attempt < 200; attempt++) {
    linkedTarget = (await page.send('Target.getTargets')).targetInfos.find(
      (target) =>
        target.type === 'page' && target.url.startsWith(origin + '/viewer/')
    );
    if (linkedTarget) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert(
    linkedTarget,
    'Ctrl-clicking the filename opens its viewer in a new tab'
  );
  const linkedPage = await chrome.page(linkedTarget.targetId);
  await until(
    linkedPage,
    'window.muzeSolidViewerApp?.data.muzeSolidViewerText.includes("Hello")'
  );
  assert.equal(await run(linkedPage, `
    const managed = muzeSolidViewerApp.runtime.host.managed;
    await managed.restoreState({ turtle: '<> a <urn:test:Viewer>.' });
    return await managed.getState();
  `), null, 'A stateless Viewer can join and checkpoint in a workspace');
  await run(linkedPage, `
    const managed = muzeSolidViewerApp.runtime.host.managed;
    managed.onState('Unexpected Viewer failure', new Error('Unexpected Viewer failure'));
  `);
  await until(linkedPage, `document.querySelector('.solid-toast:not([hidden])')
    ?.textContent.includes('Unexpected Viewer failure')`);
  assert.equal(await run(linkedPage, `
    return document.querySelector('.swb-suite-status').textContent.trim();
  `), '', 'Unexpected Viewer failures use a toast');
  await page.send('Target.closeTarget', { targetId: linkedTarget.targetId });
  await page.send('Page.bringToFront');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  unavailable = true;
  await run(
    page,
    'try {await solidFiles.ui.runtime.resourceView.operation("refresh");} catch {}'
  );
  await until(page, '!solidFiles.host.view.runtime.busy');
  assert.match(
    await run(page, 'return ' + viewer + '.data.muzeSolidViewerText'),
    /Hello/
  );
  unavailable = false;
  textContent = 'Updated through explicit refresh.';
  await run(
    page,
    'try {await solidFiles.ui.runtime.resourceView.operation("refresh");} catch {}'
  );
  await until(page, viewer + '.data.muzeSolidViewerText.includes("Updated")');
  await click(page, 'muzeSolidFilesBack');
  await until(
    page,
    'document.activeElement.getAttribute("aria-current")==="true"'
  );
  await run(
    page,
    'await solidFiles.ui.actions.muzeSolidFilesSelectDetails(location.origin+"/storage/image.png")'
  );
  await until(page, 'solidFiles.ui.runtime.resourceView?.support?.ready');
  assert(
    (await run(
      page,
      'return ' + viewer + '.container.querySelector("img").naturalWidth'
    )) > 0
  );
  for (const type of [
    'Text/HTML; charset=utf-8',
    'text/turtle',
    'text/javascript',
    'text/css',
    'text/x-custom-format'
  ]) {
    const resource =
      origin + '/storage/source?type=' + encodeURIComponent(type);
    await run(
      page,
      'await solidFiles.ui.actions.muzeSolidFilesSelectDetails(' +
        JSON.stringify(resource) +
        ')'
    );
    await until(page, 'solidFiles.ui.runtime.resourceView?.support?.ready');
    assert.equal(
      await run(
        page,
        'return ' + viewer + '.container.querySelector("pre").textContent'
      ),
      '<script>parent.unsafeExecuted=true</script>'
    );
    assert.equal(
      await run(
        page,
        'return ' + viewer + '.container.querySelector("pre").children.length'
      ),
      0
    );
    assert.equal(
      await run(page, 'return Boolean(window.unsafeExecuted)'),
      false
    );
  }
  await run(
    page,
    'await solidFiles.ui.actions.muzeSolidFilesSelectDetails(location.origin+"/storage/unsupported.bin")'
  );
  await until(
    page,
    'solidFiles.ui.data.muzeSolidFilesViewStatus.includes("unsupported")'
  );
  assert.equal(await run(page, 'return Boolean(window.unsafeExecuted)'), false);
  console.log(
    'PASS: built-in text/image rendering, refresh preservation and unsupported formats'
  );
  await run(
    page,
    'await solidFiles.ui.actions.muzeSolidFilesSelectDetails(' +
      JSON.stringify(origin + '/storage/' + encodeURIComponent(longName)) +
      ')'
  );
  await until(page, 'solidFiles.ui.runtime.resourceView?.support?.ready');
  for (const width of [390, 1280]) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width === 390
    });
    const names = await run(
      page,
      `const head=document.querySelector('.muze-solid-files-resource');
      const title=head.querySelector('.muze-solid-files-title');
      const row=[...document.querySelectorAll('.swb-file-name')].find(button=>button.title===${JSON.stringify(longName)});
      const pane=head.getBoundingClientRect();
      const rowText=row.querySelector('.muze-solid-files-entry-name');
      const bounds=title.getBoundingClientRect();
      const titleStyle=getComputedStyle(title);
      return {title:title.title,row:row.title,titleText:title.textContent.trim(),
        folded:head.hasAttribute('data-solid-folded'),
        titleEllipsis:titleStyle.whiteSpace === 'nowrap' &&
          titleStyle.textOverflow === 'ellipsis' &&
          title.scrollWidth > title.clientWidth,
        rowWraps:!row.checkVisibility() ||
          (getComputedStyle(rowText).whiteSpace === 'normal' &&
            rowText.scrollWidth <= rowText.clientWidth + 1),
        inside:bounds.width<=pane.width && bounds.right<=innerWidth+1};`
    );
    assert.equal(names.title, longName);
    assert.equal(names.row, longName);
    assert.equal(names.titleText, longName);
    assert(
      names.folded && names.titleEllipsis && names.rowWraps && names.inside,
      JSON.stringify({ width, ...names })
    );
  }
  await until(
    page,
    'getComputedStyle(document.querySelector(".muze-solid-files-frame")).opacity==="1"'
  );
  await writeFile(
    '/tmp/cyc168-long-filenames.png',
    Buffer.from(
      (await page.send('Page.captureScreenshot', { format: 'png' })).data,
      'base64'
    )
  );
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  console.log(
    'PASS: automatic viewing, native Ctrl-click title link, pane-local actions, shared loading UI and wrapping filenames'
  );
  // An independent origin owns its draft and refuses transition without host DOM access.
  await run(
    page,
    'solidFiles.host.preferences.viewProvider={application:' +
      JSON.stringify(other) +
      ',url:' +
      JSON.stringify(other + '/') +
      '};await solidFiles.ui.actions.muzeSolidFilesSelectDetails(location.origin+"/storage/note.txt")'
  );
  await until(page, 'solidFiles.ui.runtime.resourceView?.support?.ready');
  await until(page, 'fixtureEvents.some(value=>value.delegation==="denied")');
  await until(page, `document.querySelector('.muze-solid-files-frame')
    .checkVisibility({ visibilityProperty: true })`);
  await run(
    page,
    'await solidFiles.ui.actions.muzeSolidFilesSelectDetails(location.origin+"/storage/image.png")'
  );
  assert.equal(
    await run(page, 'return solidFiles.ui.runtime.detailsResource'),
    origin + '/storage/note.txt'
  );
  assert.match(
    await run(page, 'return solidFiles.ui.data.muzeSolidFilesViewStatus'),
    /Finish the draft/
  );
  const guardedFrame = await run(page, `
    const frame = document.querySelector('.muze-solid-files-frame');
    return {
      showing: frame.checkVisibility({ visibilityProperty: true }),
      inert: frame.inert,
      stage: frame.parentElement.dataset.solidView,
      hidden: frame.hidden
    };
  `);
  assert.ok(guardedFrame.showing && !guardedFrame.inert,
    'A provider that keeps a draft open remains usable ' + JSON.stringify(guardedFrame));
  await run(
    page,
    'await solidFiles.ui.runtime.resourceView.update({font:"serif"},solidFiles.ui.actions.muzeSolidFilesPresentation())'
  );
  await until(
    page,
    'fixtureEvents.some(value=>value.draft==="keep this draft" && value.appearance?.font==="serif")'
  );
  await run(
    page,
    'document.querySelector(".muze-solid-files-frame").contentWindow.postMessage({type:"fixture-control",allowed:true},' +
      JSON.stringify(other) +
      ')'
  );
  await run(
    page,
    'await Promise.all([solidFiles.ui.actions.muzeSolidFilesSelectDetails(location.origin+"/storage/image.png"),solidFiles.ui.actions.muzeSolidFilesSelectDetails(location.origin+"/storage/note.txt")])'
  );
  assert.equal(
    await run(page, 'return solidFiles.ui.runtime.detailsResource'),
    origin + '/storage/note.txt'
  );
  await until(page, 'solidFiles.ui.runtime.resourceView?.support?.ready');
  await run(
    page,
    'document.querySelector(".muze-solid-files-frame").contentWindow.postMessage({type:"fixture-control",disconnect:true},' +
      JSON.stringify(other) +
      ')'
  );
  await new Promise((resolve) => setTimeout(resolve, 100));
  await run(
    page,
    'await solidFiles.ui.actions.muzeSolidFilesSelectDetails(location.origin+"/storage/image.png")'
  );
  await until(
    page,
    'document.querySelector("[data-simply-command=muzeSolidFilesDiscardView]").checkVisibility()'
  );
  assert.equal(
    await run(page, 'return Boolean(solidFiles.ui.runtime.resourceView)'),
    true
  );
  await click(page, 'muzeSolidFilesDiscardView');
  await until(page, '!solidFiles.ui.runtime.resourceView');
  // The provider URL is also a useful app without a Workbench or parent.
  await navigate(page, origin + '/viewer/#resource=' +
    encodeURIComponent(origin + '/storage/note.txt'));
  await until(
    page,
    'window.muzeSolidViewerApp?.data.muzeSolidViewerText.includes("Updated")'
  );
  await until(
    page,
    'document.querySelector(".swb-account-button").checkVisibility()'
  );
  assert.equal(
    await run(
      page,
      'return document.querySelector(".muze-solid-viewer-open").checkVisibility()'
    ),
    false
  );
  await run(page, 'document.querySelector(".swb-account-button").click()');
  await until(
    page,
    'document.querySelector("[data-simply-command=preferences]").checkVisibility()'
  );
  await run(page, `await muzeSolidViewerApp.actions.muzeSolidViewerLoad(
    location.origin + '/storage/source.ttl');`);
  assert.equal(await run(page, 'return muzeSolidViewerApp.data.muzeSolidViewerText;'),
    '<#me> <urn:label> "Native Turtle".');
  assert.equal(turtleAccepts.at(-1), 'text/turtle');
  console.log(
    'PASS: embedded viewer has only view-specific content; standalone account/preferences and request recovery remain available'
  );
  await reviewStandaloneViewer(page);
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await navigate(page, origin + '/files/');
  await until(page, 'window.solidFiles?.ui.data.entries.length === 4');
  await nativeClick(page, '[data-simply-command=muzeSolidFilesToggleSearch]');
  await until(page, 'document.activeElement.matches(".solid-search-input")');
  await page.send('Input.insertText', { text: 'note' });
  await until(page, 'document.querySelectorAll(".swb-file-name").length === 1');
  const rowLink = await run(
    page, 'return document.querySelector(".swb-file-name").href;'
  );
  const rowUrl = new URL(rowLink);
  assert.equal(rowUrl.search, '', 'Files row links keep route state out of query string');
  assert.equal(
    new URLSearchParams(rowUrl.hash.slice(1)).get('file'),
    origin + '/storage/note.txt'
  );
  await nativeClick(page, '.swb-file-name');
  await until(page, `solidFiles.ui.runtime.resourceView?.support?.ready &&
    location.search === '' &&
    new URLSearchParams(location.hash.slice(1)).get('file') === location.origin + '/storage/note.txt'`);
  await run(page, 'history.back();');
  await until(page, 'document.activeElement.matches(".swb-file-name")');
  assert.equal(
    await run(page, 'return document.querySelector(".solid-search-input").value;'),
    'note'
  );
  await run(page, 'history.forward();');
  await until(page, 'document.querySelector(".muze-solid-files-title") === document.activeElement');
  await until(page, 'solidFiles.ui.runtime.resourceView?.support?.ready');
  blocked = true;
  await page.send('Page.reload');
  await until(page, 'document.querySelector(".muze-solid-files-view-stage")?.dataset.solidView === "blocked"');
  assert.equal(await run(page, `
    return document.querySelector('[data-simply-command=muzeSolidFilesRetryView]').hidden &&
      document.querySelector('.muze-solid-files-detail-actions .solid-fold-trigger').checkVisibility() &&
      document.querySelector('.muze-solid-files-frame').inert;
  `), true);
  blocked = false;
  console.log(
    'PASS: folder search, native file links, browser history and focus return, deep-link reload and a distinct blocked preview.'
  );
  readOnly = true;
  await navigate(page, origin + '/files/');
  await until(page, 'document.querySelector(".swb-file-name")?.href');
  const writeControls = '[aria-label="Folder actions"] [data-simply-command=muzeSolidFilesUpload]';
  assert.equal(await run(page,
    'return document.querySelector(' + JSON.stringify(writeControls) + ').disabled'
  ), true);
  readOnly = false;
  await run(page, 'await solidFiles.ui.actions.browse(location.origin + "/storage/")');
  await until(page, '!(document.querySelector(' + JSON.stringify(writeControls) + ').disabled)');
  await run(page, 'await solidFiles.ui.actions.browse(location.origin + "/storage/private/")');
  await until(page, 'document.querySelector(".muze-solid-files-folder-status").checkVisibility()');
  assert.match(await run(page,
    'return document.querySelector(".muze-solid-files-folder-status").innerText'
  ), /private is not shared with you/i);
  assert.equal(await run(page, 'return solidFiles.ui.runtime.current'), origin + '/storage/');
  assert.equal(await run(page, 'return document.querySelector(".swb-file-list").textContent.includes("note.txt")'), true);
  await verifyCopyToast(page, '.muze-solid-files-folder-status button',
    origin + '/storage/private/');
  await run(page, `
    window.prompt = (_message, value) => { window.fallbackAddress = value; };
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: () => Promise.reject(new Error('Clipboard denied'))
    });
    document.querySelector('.muze-solid-files-folder-status button').click();
  `);
  await until(page, 'window.fallbackAddress');
  assert.equal(await run(page, 'return window.fallbackAddress'), origin + '/storage/private/');
  await click(page, 'muzeSolidFilesDismissFolderNotice');
  assert.equal(await run(page,
    'return document.querySelector(' + JSON.stringify(writeControls) + ').disabled'
  ), false);
  console.log('PASS: a read-only folder disables writes and denial retains the last usable folder.');
  await navigate(page, origin + '/workbench/');
  await until(
    page,
    'window.solidLauncher?.workspace && solidLauncher.host.session'
  );
  await run(page, 'solidLauncher.workspace.open(location.origin+"/files/")');
  let managedFiles;
  for (let attempt = 0; attempt < 200; attempt++) {
    const targets = (await page.send('Target.getTargets')).targetInfos;
    const target = targets.find((item) => item.url === origin + '/files/');
    if (target) {
      managedFiles = await chrome.page(target.targetId);
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert(managedFiles);
  await managedFiles.ready();
  await until(
    managedFiles,
    'window.solidFiles?.host.managed?.ready && solidFiles.ui.data.entries.length===4'
  );
  await run(managedFiles, 'document.querySelector(".swb-file-name").click()');
  await until(managedFiles, 'solidFiles.ui.runtime.detailsResource');
  await until(
    managedFiles,
    'solidFiles.ui.runtime.resourceView?.support?.ready'
  );
  const ticket = await run(
    managedFiles,
    'return solidFiles.ui.runtime.resourceView.ticket.id'
  );
  assert.equal(
    await run(
      page,
      'return solidLauncher.workspace.instances.has(' +
        JSON.stringify(ticket) +
        ')'
    ),
    true
  );
  await run(
    page,
    `const owner=solidLauncher.workspace.instances.get(${JSON.stringify(ticket)}).owner;
    await solidLauncher.workspace.remove(owner);`
  );
  assert.equal(
    await run(
      page,
      'return solidLauncher.workspace.instances.has(' +
        JSON.stringify(ticket) +
        ')'
    ),
    false
  );
  console.log(
    'PASS: managed Files routes views through Workbench and safely closes owned views'
  );
  assert.deepEqual(writes, [], 'Viewing does not write Pod resources');
  const leakedRequests = appRequests.filter((entry) =>
    /[?&](folder|file|webid|resource|app|contact)=|note\.txt|image\.png/i.test(
      entry
    )
  );
  assert.deepEqual(
    leakedRequests,
    [],
    'App-page HTTP requests must not carry route state, WebIDs, or filenames'
  );
  const folderUrl = origin + deletionFolder;
  await navigate(page, origin + '/files/?folder=' + encodeURIComponent(folderUrl));
  const rowDelete = '.muze-solid-files-entry-menu [data-simply-command=remove]';
  await until(page, `document.querySelector(${JSON.stringify(rowDelete)})?.disabled === false`);
  assert.equal(
    await run(page, 'return location.search;'),
    '',
    'legacy ?folder= deep link is rewritten out of query string'
  );
  assert.equal(
    await run(page, 'return new URLSearchParams(location.hash.slice(1)).get("folder");'),
    folderUrl,
    'legacy ?folder= deep link migrates to fragment'
  );
  const beforeMigratedReload = appRequests.length;
  await page.send('Page.reload');
  await until(page, `document.querySelector(${JSON.stringify(rowDelete)})?.disabled === false`);
  assert.equal(
    appRequests.slice(beforeMigratedReload).every((entry) => entry === '/files/'),
    true,
    'reloading a migrated Files URL sends no route query parameters'
  );
  // Opens an item's menu, chooses a command and answers the custom confirmation dialog.
  await run(page, `
    window.__nativeConfirmCalls = 0;
    window.confirm = () => { window.__nativeConfirmCalls += 1; return false; };
  `);
  async function answerConfirm(expected, accept, { danger = false, capture = '' } = {}) {
    await until(page, 'document.querySelector(".solid-confirm-dialog")?.open');
    const dialog = await run(page, `
      const el = document.querySelector('.solid-confirm-dialog');
      const acceptButton = el.querySelector('.solid-confirm-accept');
      const cancelButton = el.querySelector('.solid-confirm-cancel');
      const box = el.getBoundingClientRect();
      return {
        text: el.textContent,
        danger: acceptButton.classList.contains('solid-confirm-danger'),
        focused: document.activeElement === cancelButton ? 'cancel'
          : document.activeElement === acceptButton ? 'accept' : 'other',
        fits: box.right <= innerWidth + 1 && box.left >= -1 && box.height <= innerHeight + 1
      };
    `);
    assert.match(dialog.text, expected);
    assert.equal(dialog.danger, danger);
    assert.equal(dialog.focused, danger ? 'cancel' : 'accept');
    assert.equal(dialog.fits, true, 'Confirm dialog fits viewport');
    if (capture) {
      await until(page, `getComputedStyle(
        document.querySelector('.solid-confirm-dialog')
      ).opacity === '1'`);
      await screenshot(capture);
    }
    await run(page, `document.querySelector(${JSON.stringify(
      accept ? '.solid-confirm-accept' : '.solid-confirm-cancel'
    )}).click();`);
    await until(page, '!document.querySelector(".solid-confirm-dialog").open');
  }
  async function screenshot(name) {
    if (process.env.FILES_SCREENSHOTS) {
      await writeFile(process.env.FILES_SCREENSHOTS + '/' + name + '.png',
        Buffer.from((await page.send('Page.captureScreenshot',
          { format: 'png' })).data, 'base64'));
    }
  }
  async function answerItem(item, command, expected, accept, options = {}) {
    const menu = 'muze-solid-files-entry-menu-' +
      encodeURIComponent(origin + item);
    await until(page, `document.querySelector('[popovertarget="${menu}"]')`)
      .catch(() => assert.fail('No menu for ' + item));
    await run(page, `
      document.querySelector('[popovertarget="${menu}"]').click();
      document.getElementById(${JSON.stringify(menu)})
        .querySelector('[data-simply-command=${command}]').click();`);
    await answerConfirm(expected, accept, options);
    await until(page, '!solidFiles.ui.runtime.busy');
  }
  const trashed = () => [...podStore.keys()].filter((path) =>
    path.startsWith(trashFolder) && path !== trashFolder);
  await answerItem(deletionFile, 'remove',
    /Move “record\.txt” to the trash\?[\s\S]*You can restore it for 30 days/, false,
    { capture: 'files-phone-confirm-move' });
  assert.deepEqual(deletionWrites, [], 'Cancelling writes nothing.');

  // Pressing Escape also cancels the custom confirm dialog cleanly.
  const recordMenu = 'muze-solid-files-entry-menu-' +
    encodeURIComponent(origin + deletionFile);
  await run(page, `
    document.querySelector('[popovertarget="${recordMenu}"]').click();
    document.getElementById(${JSON.stringify(recordMenu)})
      .querySelector('[data-simply-command=remove]').click();
  `);
  await until(page, 'document.querySelector(".solid-confirm-dialog")?.open');
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27
  });
  await until(page, '!document.querySelector(".solid-confirm-dialog").open && !solidFiles.ui.runtime.busy');
  assert.deepEqual(deletionWrites, [], 'Escape cancels confirmation without writing.');

  // Delete moves the file into .trash/ and marks the original deleted.
  deletionMetadata = '@prefix lm: <https://purl.org/pdsinterop/link-metadata#> .\n' +
    '<urn:sibling> <urn:value> "preserve" .';
  await run(page, `await solidFiles.ui.actions.browse(${JSON.stringify(folderUrl)});`);
  await answerItem(deletionFile, 'remove', /Move “record\.txt” to the trash/, true);
  await until(page, '!document.querySelector(".swb-file-name")');
  assert(!podStore.has(deletionFile), 'The original is gone.');
  const [trashedFile] = trashed().filter((path) => path.endsWith('/record.txt'));
  assert.equal(podStore.get(trashedFile).body, 'Fixture file');
  assert(trashed().some((path) => path.endsWith('.ttl')), 'A restore record is kept.');
  assert.match(deletionMetadata, /preserve/);
  assert.match(deletionMetadata, /record\.txt> lm:deleted/);
  assert(deletionWrites.includes('PATCH .meta'), 'The mark is an N3 Patch.');
  const undoToast = await run(page, `
    const toast = [...document.querySelectorAll('.solid-toast:not([hidden])')]
      .find((el) => el.checkVisibility());
    return toast ? toast.textContent : '';
  `);
  assert.match(undoToast,
    /Moved “record\.txt” to the trash\.\s*The trash in this storage can be read by others/);

  // Undo puts it back and removes the mark.
  await run(page, `
    const toast = [...document.querySelectorAll('.solid-toast:not([hidden])')]
      .find((el) => el.checkVisibility());
    toast.querySelector('.solid-toast-action').click();
  `);
  await until(page, '!solidFiles.ui.runtime.busy && ' +
    'document.querySelector(".swb-file-name")?.textContent.includes("record.txt")');
  assert.equal(podStore.get(deletionFile).body, 'Fixture file');
  assert.deepEqual(trashed(), [], 'The trash entry is gone.');
  assert.doesNotMatch(deletionMetadata, /lm:deleted/);
  assert.match(deletionMetadata, /preserve/);

  // The trash view keeps a fixed height, shows full restore paths, restores
  // and offers to go to the restored file (opening it).
  async function openTrash() {
    await run(page, `document.querySelector(
      '[data-simply-command=muzeSolidFilesOpenTrash]').click();`);
    await until(page, '!solidFiles.ui.runtime.busy && ' +
      'document.querySelector(".muze-solid-files-trash-dialog").open');
  }
  async function chooseInTrash(command, confirmation, options = {}) {
    await run(page, `
      const dialog = document.querySelector('.muze-solid-files-trash-dialog');
      dialog.querySelector('input[name="trash-entry"]').click();
      dialog.querySelector('[data-simply-command=${command}]').click();`);
    if (confirmation) {
      await answerConfirm(confirmation, true, options);
    }
    await until(page, '!solidFiles.ui.runtime.busy');
  }
  await answerItem(deletionFile, 'remove', /to the trash/, true);
  // Move to the storage root first so restoring can prove cross-folder navigation.
  await run(page, `await solidFiles.ui.actions.browse(${JSON.stringify(origin + '/storage/')});`);
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await openTrash();
  const trashBoxBefore = await run(page, `
    const box = document.querySelector('.muze-solid-files-trash-dialog').getBoundingClientRect();
    return { width: Math.round(box.width), height: Math.round(box.height) };
  `);
  assert.match(await run(page, `return document.querySelector(
    '.muze-solid-files-trash-list').textContent;`), /record\.txt[\s\S]*Restores to \/delete-check\//);
  // Clicking Restore with nothing selected adds a status message without resizing the dialog.
  await run(page, `document.querySelector(
    '.muze-solid-files-trash-dialog [data-simply-command=muzeSolidFilesRestoreSelected]'
  ).click();`);
  await until(page, `document.querySelector(
    '.muze-solid-files-trash-dialog .solid-status'
  )?.textContent.includes('Choose what to restore')`);
  const trashBoxAfterStatus = await run(page, `
    const box = document.querySelector('.muze-solid-files-trash-dialog').getBoundingClientRect();
    return { width: Math.round(box.width), height: Math.round(box.height) };
  `);
  assert.deepEqual(trashBoxAfterStatus, trashBoxBefore,
    'Trash dialog keeps a fixed size when a message appears');
  await screenshot('files-desktop-trash');
  await chooseInTrash('muzeSolidFilesRestoreSelected');
  await until(page, `!solidFiles.ui.runtime.busy &&
    document.querySelector('.muze-solid-files-trash-restored')?.checkVisibility()`);
  assert.equal(podStore.get(deletionFile).body, 'Fixture file');
  const restoredBanner = await run(page, `return document.querySelector(
    '.muze-solid-files-trash-restored').textContent;`);
  assert.match(restoredBanner, /Restored “record\.txt” to \/delete-check\//);
  assert.match(restoredBanner, /Open file/);
  const trashBoxAfterRestore = await run(page, `
    const box = document.querySelector('.muze-solid-files-trash-dialog').getBoundingClientRect();
    return { width: Math.round(box.width), height: Math.round(box.height) };
  `);
  assert.deepEqual(trashBoxAfterRestore, trashBoxBefore,
    'Trash dialog keeps its fixed size after restoring');
  await screenshot('files-desktop-trash-restored');
  // Clicking Open file closes Trash, navigates to /delete-check/ and opens record.txt.
  await run(page, `document.querySelector(
    '[data-simply-command=muzeSolidFilesOpenRestored]').click();`);
  await until(page, `!document.querySelector('.muze-solid-files-trash-dialog').open &&
    solidFiles.ui.runtime.current === ${JSON.stringify(folderUrl)} &&
    solidFiles.ui.runtime.detailsResource === ${JSON.stringify(origin + deletionFile)} &&
    solidFiles.ui.runtime.resourceView?.support?.ready`);
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await run(page, `await solidFiles.ui.actions.browse(${JSON.stringify(folderUrl)});`);
  await answerItem(deletionFile, 'remove', /to the trash/, true);
  await openTrash();
  await chooseInTrash('muzeSolidFilesDeleteSelected',
    /Permanently delete this item from the trash\?[\s\S]*This cannot be undone/,
    { danger: true, capture: 'files-phone-confirm-trash-delete' });
  assert.deepEqual(trashed(), [], 'Deleting from the trash removes it for good.');
  assert(!podStore.has(deletionFile));
  await run(page, `document.querySelector('.muze-solid-files-trash-dialog')
    .querySelector('[data-simply-command=solidCloseDialog]').click();`);
  await until(page, '!document.querySelector(".muze-solid-files-trash-dialog").open');

  // Delete permanently: a file, a folder with contents, an empty folder.
  // Recreated directly on the Pod, so the old deletion mark goes too.
  deletionMetadata = null;
  resetDeletionPod({
    [deletionFile]: 'Fixture file',
    [deletionFolder + 'full/a.txt']: 'A',
    [deletionFolder + 'empty/']: ''
  });
  await run(page, `await solidFiles.ui.actions.browse(${JSON.stringify(folderUrl)});`);
  deletionWrites.length = 0;
  await answerItem(deletionFile, 'removePermanently',
    /Permanently delete “record\.txt”\?[\s\S]*This cannot be undone/, true,
    { danger: true });
  assert.deepEqual(deletionWrites, ['DELETE ' + deletionFile]);
  await answerItem(deletionFolder + 'full/', 'removePermanently',
    /Permanently delete “full” and everything in it \(0 folders and 1 file\)\?[\s\S]*This cannot be undone/, true,
    { danger: true });
  assert.deepEqual(deletionWrites.slice(1), [
    'DELETE ' + deletionFolder + 'full/a.txt',
    'DELETE ' + deletionFolder + 'full/'
  ], 'Contents are deleted first.');
  await answerItem(deletionFolder + 'empty/', 'remove',
    /Delete the empty folder “empty”\?/, true, { danger: true });
  assert.equal(deletionWrites.at(-1), 'DELETE ' + deletionFolder + 'empty/');
  assert.deepEqual(trashed(), [], 'An empty folder is not moved to the trash.');

  // Progress toast renders in the top-right slot on the main page and inside dialogs.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await run(page, `
    solidFiles.ui.actions.setProgress('list', 'Moving “later.txt” to the trash…', { done: 1, total: 2 });
  `);
  await until(page, `(() => {
    const toast = [...document.querySelectorAll('.solid-toast:not([hidden])')]
      .find((el) => el.checkVisibility());
    const bar = toast?.querySelector('.solid-toast-progress.solid-progress-bar');
    return Boolean(bar && !bar.hidden && bar.value === 1 && bar.max === 2);
  })()`);
  const listToastPos = await run(page, `
    const toast = [...document.querySelectorAll('.solid-toast:not([hidden])')]
      .find((el) => el.checkVisibility());
    const box = toast.getBoundingClientRect();
    return { rightAligned: box.left > innerWidth / 2, topSlot: box.top >= 48 && box.top <= 96 };
  `);
  assert.deepEqual(listToastPos, { rightAligned: true, topSlot: true },
    'Main progress toast appears in the top-right slot');
  await screenshot('files-desktop-progress-toast');
  await run(page, `solidFiles.ui.actions.setProgress('list', '');`);
  await until(page, '[...document.querySelectorAll(".solid-toast")].every((el) => el.hidden)');

  // Inside the Trash dialog, progress uses the same top-right slot without resizing the dialog.
  await openTrash();
  await run(page, `
    solidFiles.ui.actions.setProgress('trash', 'Restoring “later.txt”…', { done: 1, total: 2 });
  `);
  await until(page, `(() => {
    const dialog = document.querySelector('.muze-solid-files-trash-dialog');
    const toast = dialog.querySelector('.solid-toast:not([hidden])');
    const bar = toast?.querySelector('.solid-toast-progress.solid-progress-bar');
    return Boolean(toast?.checkVisibility() && bar && !bar.hidden && bar.value === 1);
  })()`);
  const dialogToastPos = await run(page, `
    const dialog = document.querySelector('.muze-solid-files-trash-dialog');
    const dbox = dialog.getBoundingClientRect();
    const tbox = dialog.querySelector('.solid-toast:not([hidden])').getBoundingClientRect();
    return {
      inside: tbox.left >= dbox.left && tbox.right <= dbox.right + 1 &&
        tbox.top >= dbox.top && tbox.bottom <= dbox.bottom + 1,
      rightAligned: tbox.right >= dbox.right - 24
    };
  `);
  assert.deepEqual(dialogToastPos, { inside: true, rightAligned: true },
    'Trash dialog progress toast appears in the dialog top-right slot');
  await screenshot('files-desktop-trash-progress-toast');
  await run(page, `solidFiles.ui.actions.setProgress('trash', '');`);
  await until(page, '[...document.querySelectorAll(".solid-toast")].every((el) => el.hidden)');
  await run(page, `document.querySelector('.muze-solid-files-trash-dialog')
    .querySelector('[data-simply-command=solidCloseDialog]').click();`);
  await until(page, '!document.querySelector(".muze-solid-files-trash-dialog").open');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });

  // Not connected: the move waits on this device and runs once connected.
  const later = deletionFolder + 'later.txt';
  storeResource(later, 'Later');
  await run(page, `await solidFiles.ui.actions.browse(${JSON.stringify(folderUrl)});`);
  await page.send('Network.enable');
  async function setOffline(offline) {
    await page.send('Network.emulateNetworkConditions', {
      offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1
    });
    await until(page, 'solidFiles.host.connection.permitsPodRequests === ' +
      String(!offline));
  }
  await setOffline(true);
  await answerItem(later, 'remove', /Move “later\.txt” to the trash/, true);
  await until(page, '!document.querySelector(".swb-file-name")');
  assert.equal(podStore.get(later)?.body, 'Later', 'Nothing changed on the Pod yet.');
  assert.match(await run(page,
    'return [...document.querySelectorAll(".solid-toast:not([hidden])")].find((el) => el.checkVisibility())?.textContent || "";'),
  /Will move “later\.txt” to the trash when you are connected/);
  assert.equal(await run(page, `return document.querySelector(
    '[data-simply-command=muzeSolidFilesUpload]').disabled;`), true,
  'Upload still needs a connection.');
  await setOffline(false);
  await until(page, '!solidFiles.ui.runtime.processingDeletes && ' +
    '!Object.keys(localStorage).some((key) => ' +
    'key.startsWith("solid-files.pending-deletes:"))');
  assert(!podStore.has(later), 'The move ran after reconnecting.');
  assert(trashed().some((path) => path.endsWith('/later.txt')));

  // On a phone the folder commands, now with Trash, still fit.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  const commandBar = await run(page, `const bar = document.querySelector(
    '.muze-solid-files-command-bar');
    return { scroll: bar.scrollWidth, width: bar.clientWidth,
      page: document.documentElement.scrollWidth, viewport: innerWidth };`);
  assert(commandBar.scroll <= commandBar.width + 1 &&
    commandBar.page <= commandBar.viewport,
  'Folder commands fit on a phone: ' + JSON.stringify(commandBar));
  await screenshot('files-phone-list');
  await openTrash();
  await run(page, 'solidFiles.host.view.actions.solidHideToast();');
  await until(page, '[...document.querySelectorAll(".solid-toast")]' +
    '.every((toast) => toast.hidden)');
  await screenshot('files-phone-trash');
  await run(page, `document.querySelector('.muze-solid-files-trash-dialog')
    .querySelector('[data-simply-command=solidCloseDialog]').click();`);
  await until(page, '!document.querySelector(".muze-solid-files-trash-dialog").open');
  assert.equal(await run(page, 'return window.__nativeConfirmCalls'), 0,
    'Files uses custom WP8 confirm dialogs instead of window.confirm');
  console.log('PASS: Delete moves to the trash with visible Undo, progress bar, custom WP8 confirm dialogs, fixed-size Trash with restore paths and Open file.');
  assert.equal(authoringRequests, 0, 'Normal workflows never request authoring sources');
  console.log(
    'PASS: Files phone view, finite ready, text/image rendering, unsupported refusal, refresh preservation, appearance reset, independent guarded transition, rapid selection, scoped denial, disconnect/discard and standalone viewing.'
  );
}
finally {
  await chrome?.close();
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => external.close(resolve));
}
