import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { startChrome } from './support/chrome.mjs';

let origin;
let authoringRequests = 0;
let ontologyReads = 0;
let portraitReads = 0;
let ontologyAvailable = true;
let ontologyDeclaresBase = true;
const folders = new Set();
const server = createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  if (url.pathname.startsWith('/assets/authoring/')) {
    authoringRequests += 1;
    response.writeHead(404).end('Optional authoring sources unavailable');
    return;
  }

  response.setHeader('Cache-Control', 'no-store');
  if (url.pathname === '/portrait.png') {
    portraitReads += 1;
    response.setHeader('Content-Type', 'image/png');
    response.end(Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a62kAAAAASUVORK5CYII=', 'base64'
    ));
    return;
  }
  if (url.pathname === '/vocab/craft') {
    response.writeHead(303, { Location: '/pod/vocab/craft.ttl' }).end();
    return;
  }
  if (url.pathname === '/pod/vocab/craft.ttl') {
    assert.equal(request.method, 'GET');
    ontologyReads += 1;
    if (!ontologyAvailable) {
      response.writeHead(503).end();
      return;
    }
    assert.match(request.headers.accept, /text\/turtle/);
    response.setHeader('Content-Type', 'text/turtle');
    const base = ontologyDeclaresBase ? '@base <' + origin + '/pod/vocab/craft.ttl> . ' : '';
    response.end(base + '<#craft> a <http://www.w3.org/2002/07/owl#DatatypeProperty>; <http://www.w3.org/2000/01/rdf-schema#label> "Craft"; <http://www.w3.org/2000/01/rdf-schema#range> <http://www.w3.org/2001/XMLSchema#string>.');
    return;
  }
  if (url.pathname === '/profile') {
    response.setHeader('Content-Type', 'text/turtle');
    response.end(`<${origin}/profile#me> <http://xmlns.com/foaf/0.1/name> "Demo user";
      <http://www.w3.org/ns/pim/space#storage> <${origin}/storage/>.`);
    return;
  }
  if (request.method === 'PUT' && url.pathname.startsWith('/storage/')) {
    assert.equal(request.headers['if-none-match'], '*');
    assert.match(request.headers.link, /BasicContainer/);
    assert.equal(request.headers['content-type'], 'text/turtle');
    const chunks = [];
    for await (const chunk of request) {
      chunks.push(chunk);
    }
    assert.equal(
      Buffer.concat(chunks).byteLength,
      0,
      'Metro replays the normal empty container body without a dummy comment'
    );
    if (url.pathname.includes('/Unavailable/')) {
      response.writeHead(503).end('Unavailable');
      return;
    }
    folders.add(url.pathname);
    response.writeHead(201, { ETag: '"demo"' }).end();
    return;
  }
  if (url.pathname.startsWith('/storage/')) {
    response.setHeader('Content-Type', 'text/turtle');
    response.end(`<${url.href}> a <http://www.w3.org/ns/ldp#BasicContainer>.
      ${[...folders].map((path) => `<${origin}/storage/> <http://www.w3.org/ns/ldp#contains> <${origin}${path}>.`).join('\n')}`);
    return;
  }
  try {
    const path =
      url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '');
    const data = await readFile(new URL('../www' + path, import.meta.url));
    response.setHeader(
      'Content-Type',
      {
        js: 'text/javascript',
        css: 'text/css',
        svg: 'image/svg+xml',
        ttl: 'text/turtle',
        ico: 'image/x-icon',
        png: 'image/png'
      }[path.split('.').pop()] || 'text/html'
    );
    response.end(data);
  }
  catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + server.address().port;
let chrome, page;
async function evaluate(expression) {
  const result = await page.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
  return result.result.value;
}
async function wait(expression) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (await evaluate('Boolean(' + expression + ')')) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Timed out: ' + expression);
}
async function reload() {
  const loaded = page.once('Page.loadEventFired');
  await page.send('Page.reload');
  await loaded;
}
async function click(selector) {
  const point = await evaluate(`(async () => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find(item => item.checkVisibility());
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = element.getBoundingClientRect();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    const target = document.elementFromPoint(x, y);
    if (!element.contains(target)) {
      throw new Error('Control covered: ' + element.outerHTML.slice(0, 220) +
        ' at ' + [x, y] + ' by ' + target?.outerHTML.slice(0, 260));
    }
    return { x, y };
  })()`);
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
async function key(key, code, virtual, text) {
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key,
    code,
    windowsVirtualKeyCode: virtual,
    ...(text ? { text } : {})
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: virtual
  });
}
async function visit(route) {
  await page.send('Page.navigate', { url: origin + '/' + route + '/' });
  await page.ready();
}
async function checkPeopleMenus() {
  for (const id of [
    'muze-solid-ui-account-menu', 'swb-address-book-menu', 'solid-people-record-menu'
  ]) {
    await click('button[popovertarget="' + id + '"]:not([popovertargetaction=hide])');
    await wait(`document.getElementById('${id}').matches(':popover-open')`);
    const positions = await evaluate(`(() => {
      const menu = document.getElementById('${id}');
      return [...menu.querySelectorAll('.solid-menu-item')]
        .filter(item => item.checkVisibility()).map(item => {
          const range = document.createRange();
          range.selectNodeContents(item);
          const inset = range.getBoundingClientRect().left - item.getBoundingClientRect().left;
          return { label: item.textContent.trim(), inset };
        });
    })()`);
    assert.ok(positions.length > 0, 'Opened ' + id);
    const rem = await evaluate('parseFloat(getComputedStyle(document.documentElement).fontSize)');
    for (const { label, inset } of positions) {
      assert.ok(Math.abs(inset - rem) < 1,
        id + ': ' + label + ' starts at ' + inset + 'px, expected a 1rem inset');
    }
    await key('Escape', 'Escape', 27);
    await wait(`!document.getElementById('${id}').matches(':popover-open')`);
  }
}
async function capture(name) {
  await wait('!document.getAnimations().some(a => a.playState === "running")');
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    name + ' fits viewport'
  );
  await writeFile(
    '/tmp/demo-' + name + '.png',
    Buffer.from(
      (await page.send('Page.captureScreenshot', { format: 'png' })).data,
      'base64'
    )
  );
}
try {
  chrome = await startChrome(origin + '/people/');
  page = await chrome.page();
  await page.ready();
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await wait('window.solidPeople?.store');
  await click('[data-simply-command=newContact]');
  await capture('contacts-new-phone');
  await click('.new-contact-dialog [name=name]');
  await page.send('Input.insertText', { text: 'Demo colleague' });
  await key('Enter', 'Enter', 13, '\r');
  await wait(
    'document.querySelector(".swb-person-list").textContent.includes("Demo colleague")'
  );
  await wait('!document.querySelector(".new-contact-dialog").open');
  await wait('!document.getAnimations().some(a => a.playState === "running")');
  await click('[data-simply-command=solidPeopleBack]');
  const searchPosition = await evaluate(`(() => {
    const toolbar = document.querySelector('.swb-people-toolbar').getBoundingClientRect();
    const list = document.querySelector('.solid-people-browser').getBoundingClientRect();
    return { bottom: toolbar.bottom, listBottom: list.bottom, top: toolbar.top };
  })()`);
  assert.ok(Math.abs(searchPosition.bottom - searchPosition.listBottom) < 12);
  assert.ok(
    searchPosition.top > 600,
    'Contacts search stays within phone thumb reach'
  );
  await evaluate(`(() => {
    globalThis.muzeSolidContactsTestRows = solidPeople.ui.data.peopleModel.state.data;
    const example = muzeSolidContactsTestRows[0];
    solidPeople.ui.data.peopleModel.state.data = Array.from({ length: 50 }, (_, index) => ({
      ...example, id: 'urn:contacts-scroll-fixture:' + index,
      letter: ['A', 'E', 'V', 'W', 'Z'][Math.floor(index / 10)],
      label: ['A', 'E', 'V', 'W', 'Z'][Math.floor(index / 10)] + ' example ' + index
    }));
  })()`);
  await wait('document.querySelectorAll(".swb-contact-select").length === 50');
  const listPoint = await evaluate(`(() => {
    const box = document.querySelector('.swb-people-scroll').getBoundingClientRect();
    return { x: box.x + box.width / 2, y: Math.min(innerHeight - 100, box.y + 200) };
  })()`);
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseWheel',
    ...listPoint,
    deltaX: 0,
    deltaY: 500
  });
  await wait('document.querySelector(".solid-people-page-scroll").scrollTop > 0');
  assert.ok(Math.abs(await evaluate(
    'document.querySelector(".swb-people-toolbar").getBoundingClientRect().top'
  ) - searchPosition.top) < 1, 'The command bar stays in place within fractional rounding');
  await click('[data-simply-command=solidPeopleIndex]');
  await wait('document.activeElement.matches(".solid-people-jump")');
  await wait('!muzeSolidPeopleApp.runtime.solidPeopleLetterTransition');
  await click('.swb-people-list .solid-people-jump[aria-label="Jump to V"]');
  await wait('document.activeElement.matches(".swb-letter") && document.activeElement.textContent.trim() === "V"');
  await wait('!muzeSolidPeopleApp.runtime.solidPeopleLetterTransition');
  const letterPosition = await evaluate(`(() => {
    const item = document.activeElement.getBoundingClientRect();
    const top = document.querySelector('.swb-suite-header').getBoundingClientRect().bottom;
    const bottom = document.querySelector('.solid-pane-end').getBoundingClientRect().top;
    return { top, bottom, letterTop: item.top, letterBottom: item.bottom };
  })()`);
  assert.ok(letterPosition.letterTop > letterPosition.top &&
    letterPosition.letterBottom < letterPosition.bottom &&
    Math.abs(letterPosition.letterTop + letterPosition.letterBottom -
      letterPosition.top - letterPosition.bottom) < 80,
  'The V heading lands near the center of the unobscured list: ' + JSON.stringify(letterPosition));
  await evaluate(
    'solidPeople.ui.data.peopleModel.state.data = muzeSolidContactsTestRows'
  );
  await wait('document.querySelectorAll(".swb-contact-select").length === 1');
  assert.equal(await evaluate('document.querySelector("#solid-people-search").hidden'), true);
  assert.equal(await evaluate('document.querySelector(".solid-people-initials").textContent.trim()'), 'DC');
  await click('[aria-controls=solid-people-search]');
  await wait('document.activeElement?.matches("#solid-people-search input")');
  await page.send('Input.insertText', { text: 'missing contact' });
  await wait('!document.querySelector(".swb-contact-select")');
  await key('Escape', 'Escape', 27);
  await wait('document.querySelector("#solid-people-search").hidden');
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-controls")'), 'solid-people-search');
  await wait('document.querySelector(".swb-contact-select")');
  await capture('contacts-phone');
  await evaluate(`solidPeople.host.run(() => { throw new Error('Address book access denied.'); })`);
  await wait("document.querySelector('.solid-toast:not([hidden])').textContent.includes('Address book access denied.')");
  assert.equal(await evaluate("document.querySelector('.swb-suite-status').textContent.trim()"), '');
  await evaluate("solidPeople.host.notify('Background operation finished.')");
  assert.equal(await evaluate("document.querySelector('.swb-toast-text').textContent"), 'Address book access denied.');
  await capture('contacts-error-toast-phone');
  await evaluate("document.querySelector('.swb-people-list .swb-letter').focus()");
  await evaluate("document.querySelector('.swb-toast-dismiss').focus()");
  await key('Enter', 'Enter', 13, '\r');
  await wait("document.querySelector('.solid-toast').hidden && document.activeElement.matches('.swb-letter')");

  for (const [selector, direction] of [
    ['.swb-people-list .swb-letter', 'index'],
    ['.swb-people-list .solid-people-jump:not(:disabled)', 'list']
  ]) {
    const transition = await evaluate(`(async () => {
      document.querySelector('${selector}').click();
      const moving = muzeSolidPeopleApp.runtime.solidPeopleLetterTransition;
      await moving.ready;
      const root = document.documentElement;
      const name = type => getComputedStyle(root,
        '::view-transition-' + type + '(solid-letter-list)').animationName;
      const result = [root.dataset.solidLetters, name('old'), name('new')];
      await moving.finished;
      return result;
    })()`);
    const back = 'solid-letters-back', front = 'solid-letters-front';
    assert.deepEqual(transition, direction === 'index'
      ? ['index', back, front] : ['list', front, back]);
    assert.equal(await evaluate('document.activeElement.textContent.trim()'), 'D');
  }
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  });
  await click('.swb-people-list .swb-letter');
  await wait("document.activeElement.matches('.solid-people-jump')");
  assert.equal(await evaluate('Boolean(muzeSolidPeopleApp.runtime.solidPeopleLetterTransition)'), false);
  await click('.swb-people-list .solid-people-jump:not(:disabled)');
  await wait("document.activeElement.matches('.swb-letter')");
  await page.send('Emulation.setEmulatedMedia', { features: [] });

  await click('[aria-controls=solid-people-search]');
  await wait('document.activeElement?.matches("#solid-people-search input")');
  await page.send('Input.insertText', { text: 'Demo' });
  await click('.swb-contact-select');
  await wait('location.hash.startsWith("#solid-person/") && document.activeElement?.matches(".swb-contact-details")');
  await evaluate('history.back()');
  await wait('document.activeElement?.matches(".swb-contact-select")');
  assert.equal(await evaluate('document.querySelector("#solid-people-search input").value'), 'Demo');
  await evaluate('history.forward()');
  await wait('document.activeElement?.matches(".swb-contact-details")');
  await reload();
  await wait('document.activeElement?.matches(".swb-contact-details") && document.title.includes("Demo")');
  await wait(
    '[...document.querySelectorAll("[data-simply-command=editProfile]")].some(button => button.checkVisibility())'
  );
  await checkPeopleMenus();
  await evaluate(`document.querySelector('[data-simply-command=swb_openBookDialog]').click()`);
  await wait(`document.querySelector('.swb-open-book').open`);
  await capture('contacts-books-phone');
  assert.equal(await evaluate("document.querySelector('[data-simply-command=solidPeopleAddVocabulary]') === null"), true);
  assert.equal(ontologyReads, 0, 'deferred vocabularies are never fetched');

  await evaluate(`document.querySelector('.swb-open-book [data-simply-command=solidCloseDialog]').click()`);
  await wait(`!document.querySelector('.swb-open-book').open`);
  await click('[data-simply-command=editProfile]');
  await wait('document.querySelector(".swb-profile-form").checkVisibility()');
  await capture('contacts-edit-phone');
  assert.equal(await evaluate("document.querySelector('[data-simply-command=solidPeopleToggleEditing]').getAttribute('aria-pressed')"), 'true');
  assert.equal(await evaluate(`(() => {
    const toolbar = document.querySelector('.solid-people-detail-bar');
    return [...toolbar.querySelectorAll('button')].filter(button => button.checkVisibility()).every(button => {
      const rect = button.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight;
    });
  })()`), true, 'People commands remain on screen while editing a card');
  const editLayout = await evaluate(`(() => {
    const form = document.querySelector('.solid-people-editor');
    const row = form.querySelector('.contact-edit-line');
    return [getComputedStyle(row).gridTemplateColumns.split(' ')[0],
      getComputedStyle(form.querySelector('.contact-picture')).width,
      getComputedStyle(form.elements.name).borderTopWidth,
      getComputedStyle(form.elements.name).height];
  })()`);
  assert.deepEqual(editLayout, ['104px', '104px', '0px', '36px']);
  await click('[data-simply-command=solidPeopleAddValue]');
  await wait('document.activeElement.matches("input.contact-edit-value")');
  await page.send('Input.insertText', { text: '+31 123' });
  await wait('document.querySelector(".solid-people-editor").elements.phone.value === "+31 123"');
  await click('[data-simply-command=solidPeopleRemoveValue]');
  await wait('!document.querySelector(".solid-people-editor").elements.phone.value');
  await wait('document.activeElement.matches("[data-simply-command=solidPeopleAddValue]")');

  await click('[data-simply-command=solidPeopleAddProperty]');
  await wait('document.activeElement?.matches(".solid-people-property-inputs select")');
  await key('Enter', 'Enter', 13, '\r');
  await wait('document.activeElement?.matches(".solid-people-property-inputs input")');
  await page.send('Input.insertText', { text: 'Bookbinding' });
  await evaluate(`(async () => {
    const app = muzeSolidPeopleApp;
    app.actions.solidPeopleRememberDraft();
    app.actions.solidPeopleFlushDrafts();
    await app.actions.solidPeopleFlushSaves();
  })()`);
  await reload();
  await wait(`document.querySelector('[data-simply-list=solidPeoplePropertyDetails]')?.textContent.includes('Bookbinding')`);
  assert.equal(ontologyReads, 0, 'supported property edits need no ontology request');
  await wait('document.activeElement?.matches(".swb-contact-details")');
  await wait('document.querySelector(".swb-contact-details").getBoundingClientRect().right <= innerWidth + 1');
  await click('[data-simply-command=editProfile]');
  await wait('document.querySelector(".swb-profile-form").checkVisibility()');
  await wait('document.activeElement === document.querySelector(".swb-profile-form").elements.name');
  assert.equal(await evaluate(`document.querySelector('.solid-people-property-inputs input').value`), 'Bookbinding');
  await click('[data-simply-command=cancelProfile]');
  await wait('!document.querySelector(".swb-profile-form").checkVisibility()');
  await click('[data-simply-command=solidPeopleIndex]');
  await wait('document.activeElement.matches(".solid-people-jump")');
  await wait('!muzeSolidPeopleApp.runtime.solidPeopleLetterTransition');
  await click('.swb-people-list .solid-people-jump:not(:disabled)');
  await wait('document.activeElement.matches(".swb-letter")');
  await wait('!muzeSolidPeopleApp.runtime.solidPeopleLetterTransition');
  await click('.swb-contact-select');
  await wait('document.activeElement.matches(".swb-contact-details")');
  await click('[aria-controls=solid-people-search]');
  await wait('document.activeElement.matches("#solid-people-search input")');
  await key('Escape', 'Escape', 27);
  await wait('document.querySelector("#solid-people-search").hidden');
  await click('.swb-contact-select');
  await wait('document.activeElement.matches(".swb-contact-details")');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await capture('contacts-desktop');
  await checkPeopleMenus();
  await evaluate(`(async () => {
    const app = muzeSolidPeopleApp;
    await app.actions.saveContact(app.runtime.selected, {
      photos: location.origin + '/portrait.png'
    });
  })()`);
  await wait('document.querySelector(".solid-people-card-picture img")?.naturalWidth === 1');
  await wait(`['.solid-people-initials img', '.solid-people-card-picture img']
    .every(selector => document.querySelector(selector)?.naturalWidth === 1)`);
  assert.equal(portraitReads, 1, 'the row and contact card share the requested photo');
  await visit('preferences');
  await wait('window.swbPreferencesApp?.runtime');
  await wait(`document.querySelector('[name=swb_themeCard][value=light]').getClientRects().length > 0`);
  await click('.prefs-theme-card:has([value=light])');
  await wait('document.body.classList.contains("ds-lightmode")');
  await capture('preferences-desktop');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await capture('preferences-phone');
  await evaluate(
    `localStorage.setItem('solid-apps.webId', '${origin}/profile#me')`
  );
  await visit('files');
  await wait(
    'window.solidFiles?.host.session && solidFiles.ui.runtime.current'
  );
  await click('[data-simply-command="muzeSolidFilesNewFolder"]');
  assert.equal(await evaluate(`(() => {
    const dialog = document.querySelector('.muze-solid-files-create-dialog');
    const bar = dialog.querySelector('.solid-command-bar.solid-app-bar');
    const buttons = [...bar.querySelectorAll('.solid-command')];
    const box = bar.getBoundingClientRect();
    return buttons.length === 2 &&
      buttons.every(button => button.querySelector('.solid-command-icon')) &&
      buttons[0].form === dialog.querySelector('form') &&
      box.top >= 0 && box.bottom <= innerHeight + 1;
  })()`), true, 'New folder uses a reachable Create and Cancel command bar');
  await click('.muze-solid-files-create-form [name=name]');
  assert.equal(
    await evaluate('document.activeElement.name'),
    'name',
    'folder input can be reached by a real click in an empty folder'
  );
  await page.send('Input.insertText', { text: 'Unavailable' });
  await key('Enter', 'Enter', 13, String.fromCharCode(13));
  await wait(
    `document.querySelector('.muze-solid-files-create-dialog .solid-toast:not([hidden])')
      ?.textContent.includes('503') && solidFiles.ui.runtime.solidToastPersistent`
  );
  await wait(`(() => {
    const dismiss = document.querySelector('.muze-solid-files-create-dialog .solid-toast-dismiss');
    const box = dismiss.getBoundingClientRect();
    return dismiss.contains(document.elementFromPoint(
      box.x + box.width / 2, box.y + box.height / 2
    ));
  })()`);
  assert.equal(await evaluate('document.querySelector(".swb-suite-status").textContent'), '');
  assert.equal(
    await evaluate(
      'document.querySelector(".muze-solid-files-create-form [name=name]").value'
    ),
    'Unavailable'
  );
  assert.equal(
    await evaluate(
      'document.querySelector(".muze-solid-files-create-dialog").open'
    ),
    true
  );
  await click('.muze-solid-files-create-form [name=name]');
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
    modifiers: 2
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
    modifiers: 2
  });
  await page.send('Input.insertText', { text: 'Demo folder' });
  await capture('files-create-phone');
  await key('Enter', 'Enter', 13, '\r');
  await wait(
    'solidFiles.ui.data.entries.some(entry => entry.name === "Demo folder")'
  );
  await wait('!document.querySelector(".muze-solid-files-create-dialog").open');
  assert.equal(
    await evaluate(
      'document.querySelector(".muze-solid-files-create-dialog").open'
    ),
    false
  );
  assert.equal(await evaluate('solidFiles.ui.data.muzeSolidFilesFolders.length'), 0);
  await evaluate(
    `solidFiles.ui.actions.browse(location.origin + '/storage/Parent/Child/')`
  );
  await wait('solidFiles.ui.data.muzeSolidFilesFolderName === "Child"');
  const crumbs = await evaluate(`Array.from(
    document.querySelectorAll('.muze-solid-files-header .muze-solid-files-location a'), link => ({
      label: link.textContent.trim(), href: link.href, current: link.getAttribute('aria-current')
    }))`);
  assert.deepEqual(crumbs.slice(1).map((item) => item.label), ['Parent', 'Child']);
  assert.ok(
    crumbs.every((item) => {
      const parsed = new URL(item.href);
      return (
        parsed.search === '' &&
        new URLSearchParams(parsed.hash.slice(1)).has('folder')
      );
    })
  );
  assert.equal(crumbs.at(-1).current, 'location');
  assert.equal(await evaluate(`(() => {
    const header = document.querySelector('.swb-suite-header');
    const trail = header.querySelector('.muze-solid-files-location');
    const title = header.querySelector('h1');
    return trail.getBoundingClientRect().bottom <= title.getBoundingClientRect().top;
  })()`), true, 'Files breadcrumbs sit above the folder title in the header');
  await capture('files-phone-nested-location');
  await click('.muze-solid-files-breadcrumbs a:not([aria-current])');
  await wait(`document.activeElement.matches('.muze-solid-files-breadcrumbs a[aria-current]') &&
    document.activeElement.textContent.trim() === 'Parent' &&
    location.search === '' &&
    new URLSearchParams(location.hash.slice(1)).get('folder').endsWith('/Parent/')`);
  const longFolder = 'Current-folder-with-a-name-long-enough-to-be-truncated';
  await evaluate(`solidFiles.ui.actions.muzeSolidFilesNavigateFolder(
    location.origin + '/storage/Grandparent-folder/Another-ancestor/Parent-directory/${longFolder}/'
  )`);
  await wait(`document.activeElement.textContent.trim() === "${longFolder}"`);
  assert.equal(
    await evaluate('document.activeElement.getBoundingClientRect().right <= innerWidth'),
    true,
    'A long trail initially reveals the current location'
  );
  assert.equal(await evaluate(`(() => {
    const crumb = document.activeElement;
    const separator = getComputedStyle(crumb.parentElement, '::before');
    const firstSeparator = getComputedStyle(crumb.closest('nav'), '::before');
    return crumb.scrollWidth > crumb.clientWidth &&
      getComputedStyle(crumb).textOverflow === 'ellipsis' &&
      separator.content.includes('/') && firstSeparator.content.includes('/');
  })()`), true, 'Long names use ellipses and slashes separate Files breadcrumbs');
  await evaluate('document.querySelector(".solid-breadcrumbs a").focus()');
  await wait(`(() => {
    const trail = document.querySelector('.solid-breadcrumbs > ol').getBoundingClientRect();
    const crumb = document.activeElement.getBoundingClientRect();
    return crumb.right > trail.left && crumb.left < trail.right;
  })()`);
  await evaluate(`solidFiles.ui.actions.browse(location.origin + '/storage/')`);
  await wait('solidFiles.ui.data.muzeSolidFilesFolders.length === 0');
  await capture('files-phone');
  assert.deepEqual(await evaluate(`Array.from(
    document.querySelectorAll('[aria-label="Folder actions"] .solid-command'),
    command => command.textContent.trim()
  )`), ['Up', 'New folder', 'Upload', 'Search']);
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 480,
    deviceScaleFactor: 1,
    mobile: true
  });
  const newFolder = '[aria-label="Folder actions"] [data-simply-command="muzeSolidFilesNewFolder"]';
  await click(newFolder);
  await wait(`(() => {
    const dialog = document.querySelector('.muze-solid-files-create-dialog');
    const bar = dialog.querySelector('.solid-command-bar').getBoundingClientRect();
    return dialog.open && document.activeElement.name === 'name' &&
      bar.left >= 0 && bar.right <= innerWidth + 1 && bar.bottom <= innerHeight + 1;
  })()`);
  await key('Escape', 'Escape', 27);
  await wait('!document.querySelector(".muze-solid-files-create-dialog").open');
  await wait(`document.activeElement.matches(${JSON.stringify(newFolder)})`);
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await wait('!document.getAnimations().some(a => a.playState === "running")');
  await click('.muze-solid-files-entry-more');
  await wait(
    'document.querySelector(".muze-solid-files-entry-menu").matches(":popover-open")'
  );
  await key('Escape', 'Escape', 27);

  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await capture('files-desktop');
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }]
  });
  await capture('files-dark');
  assert.equal(authoringRequests, 0, 'Normal workflows never request authoring sources');
  console.log(
    'PASS: real Contacts create/edit/cancel, Preferences controls and Files folder create in empty phone list; phone/desktop layouts and theme captures.'
  );
}
catch (error) {
  await capture('contacts-failure');
  console.error(await evaluate('document.body.innerText'));
  throw error;
}
finally {
  page?.close();
  await chrome?.close();
  await new Promise((resolve) => server.close(resolve));
}
