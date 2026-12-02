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
let deletionMetadata = null;
let deletionValidator = false;
let deletionFileExists = true;
const deletionFolder = '/storage/delete-check/';
const deletionFile = deletionFolder + 'record.txt';
const deletionWrites = [];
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
  if (url.pathname === deletionFolder) {
    response.setHeader('Content-Type', 'text/turtle');
    if (deletionMetadata !== null) {
      response.setHeader('Link', '<.meta>; rel="describes"');
    }
    const contained = deletionFileExists
      ? `<${url.href}> <http://www.w3.org/ns/ldp#contains> <${origin}${deletionFile}>.`
      : '';
    response.end(`<${url.href}> a <http://www.w3.org/ns/ldp#BasicContainer>.
      ${contained}`);
    return;
  }
  if (url.pathname === deletionFolder + '.meta') {
    response.setHeader('Content-Type', 'text/turtle');
    if (deletionValidator) {
      response.setHeader('ETag', '"meta"');
    }
    if (request.method === 'PUT') {
      assert.equal(request.headers['if-match'], '"meta"');
      let data = '';
      for await (const chunk of request) {
        data += chunk;
      }
      deletionMetadata = data;
      deletionWrites.push(request.method);
    }
    response.end(deletionMetadata);
    return;
  }
  if (url.pathname === deletionFile && deletionFileExists) {
    if (request.method === 'DELETE') {
      assert.equal(request.headers['if-match'], '"record"');
      deletionWrites.push(request.method);
      deletionFileExists = false;
      response.writeHead(204).end();
      return;
    }
    response.setHeader('ETag', '"record"');
    response.end('Fixture file');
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
async function reviewStandaloneViewer(page) {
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
  async function answerDelete(expected, accept) {
    const prompt = page.once('Page.javascriptDialogOpening');
    const click = run(page, `document.querySelector('.muze-solid-files-entry-more').click();
      document.querySelector(${JSON.stringify(rowDelete)}).click();`);
    assert.match((await prompt).message, expected);
    await page.send('Page.handleJavaScriptDialog', { accept });
    await click;
    await until(page, '!solidFiles.ui.runtime.busy');
  }
  await answerDelete(/Permanently delete.*record\.txt/, false);
  assert.deepEqual(deletionWrites, []);
  deletionMetadata = '<urn:sibling> <urn:value> "preserve".';
  await answerDelete(/Permanently delete/, true);
  await until(page, `document.querySelector('.solid-toast:not([hidden])')
    ?.textContent.includes('Link metadata is now advertised')`);
  assert.deepEqual(deletionWrites, []);
  await run(page, `await solidFiles.ui.actions.browse(${JSON.stringify(folderUrl)});`);
  await answerDelete(/contents will be retained/, true);
  await until(page, `document.querySelector('.solid-toast:not([hidden])')
    ?.textContent.includes('version information needed for a safe save')`);
  assert.equal(await run(page, `return solidFiles.host.view.runtime.solidToastPersistent &&
    document.querySelector('.swb-suite-status').textContent === '';`), true);
  assert.deepEqual(deletionWrites, []);
  await run(page, "document.querySelector('.solid-toast-dismiss').click();");
  await until(page, 'document.querySelector(".solid-toast").hidden');
  deletionValidator = true;
  await answerDelete(/contents will be retained/, true);
  await until(page, '!document.querySelector(".swb-file-name")');
  assert.deepEqual(deletionWrites, ['PUT']);
  assert.match(deletionMetadata, /preserve/);
  assert.match(deletionMetadata, /deleted/);
  assert.equal(deletionFileExists, true);
  deletionMetadata = null;
  await run(page, `await solidFiles.ui.actions.browse(${JSON.stringify(folderUrl)});`);
  await answerDelete(/Permanently delete/, true);
  await until(page, '!document.querySelector(".swb-file-name")');
  assert.deepEqual(deletionWrites, ['PUT', 'DELETE']);
  assert.equal(deletionFileExists, false);
  console.log('PASS: confirmed permanent file deletion, conditional tombstones and persistent failure feedback.');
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
