import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { startChrome } from './support/chrome.mjs';
import { checkZoomLayout } from './support/style-contracts.mjs';

let origin;
let authoringRequests = 0;
const folders = new Set();
const server = createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  if (url.pathname.startsWith('/assets/authoring/')) {
    authoringRequests += 1;
    response.writeHead(404).end('Optional authoring sources unavailable');
    return;
  }

  response.setHeader('Cache-Control', 'no-store');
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
        jpg: 'image/jpeg',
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
async function click(selector) {
  const point = await evaluate(`(() => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})].find(item => item.checkVisibility());
    element.scrollIntoView({ block: 'center' });
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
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
async function waitForReveal() {
  // Measure the settled layout after local appearance, wallpaper and fade.
  await wait(`(() => {
    const opening = document.querySelector('.swb-opening');
    return !opening || getComputedStyle(opening).visibility === 'hidden';
  })()`);
}
async function visit(route) {
  await page.send('Page.navigate', { url: origin + '/' + route + '/' });
  await page.ready();
  await waitForReveal();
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

async function checkMarker(selector, pseudo = '::before', focusChangesFill = true) {
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: 1,
    y: 800
  });
  await evaluate('document.activeElement?.blur()');
  const normal = await evaluate(`getComputedStyle(
    document.querySelector(${JSON.stringify(selector)}), ${JSON.stringify(pseudo)}).backgroundColor`);
  const point = await evaluate(`(() => {
    const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  const hover = await evaluate(`(() => {
    const button=document.querySelector(${JSON.stringify(selector)});
    return {color:getComputedStyle(button,${JSON.stringify(pseudo)}).backgroundColor,
      shadow:getComputedStyle(button).boxShadow};
  })()`);
  assert.notEqual(hover.color, normal, selector + ' hover changes marker');
  assert.equal(hover.shadow, 'none');
  await key('Tab', 'Tab', 9);
  const focus = await evaluate(`(() => {
    const button=document.querySelector(${JSON.stringify(selector)});button.focus();
    const style=getComputedStyle(button);
    return {color:getComputedStyle(button,${JSON.stringify(pseudo)}).backgroundColor,
      shadow:style.boxShadow,outline:style.outlineStyle};
  })()`);
  if (focusChangesFill) {
    assert.equal(focus.color, hover.color);
  }
  assert.equal(focus.shadow, 'none');
  assert.equal(focus.outline, 'solid');
}

try {
  chrome = await startChrome(origin + '/workbench/', { hoverPointer: true });
  page = await chrome.page();
  await page.ready();
  await wait('window.solidLauncher?.store');
  await waitForReveal();
  await evaluate(`(async () => {
    localStorage.setItem('solid-apps.onboarding', 'local');
    if (document.querySelector('.connect-dialog')?.open) {
      await solidLauncher.host.view.commands.call('closeConnect');
    }
  })()`);
  await evaluate(`(async () => {
    const app = solidLauncher.ui;
    for (const name of ['Alpha', 'Beta', 'Gamma',
      'An application with a deliberately long name that exceeds two lines']) {
      await app.actions.addShortcut({ name, url: location.origin + '/files/?test=' + name,
        mode: '', anonymous: false });
    }
  })()`);
  await wait(`[...document.querySelectorAll('.launcher-shortcut-label')]
    .some(label => label.textContent.includes('deliberately long'))`);
  for (const width of [390, 1280]) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width, height: 900, deviceScaleFactor: 1, mobile: width < 720
    });
    for (const scale of [100, 120]) {
      const label = await evaluate(`(() => {
        document.documentElement.style.fontSize = '${scale}%';
        const label = [...document.querySelectorAll('.launcher-shortcut-label')]
          .find(element => element.textContent.includes('deliberately long'));
        const style=getComputedStyle(label);
        return {headerSize:parseFloat(getComputedStyle(document.querySelector('.swb-header-title')).fontSize),
          width:label.clientWidth, fullWidth:label.scrollWidth,
          ellipsis:style.textOverflow, wrap:style.whiteSpace,
          tileWidth:label.closest('a').offsetWidth,
          tileHeight:label.closest('a').offsetHeight,
          title:label.closest('a').title,text:label.textContent.trim(),
          gap:getComputedStyle(document.querySelector('.swb-launcher-grid')).rowGap};
      })()`);
      const expectedTitle = (width === 390 ? 44 : 80) * scale / 100;
      assert.ok(Math.abs(label.headerSize - expectedTitle) < 0.01);
      assert.equal(label.ellipsis, 'ellipsis');
      assert.equal(label.wrap, 'nowrap');
      assert.ok(label.fullWidth > label.width);
      assert.equal(label.tileWidth, label.tileHeight);
      assert.equal(label.title, label.text);
      assert.equal(parseFloat(label.gap), 8 * scale / 100);
      await capture('ui-launcher-' + width + '-text-' + scale);
    }
  }
  await evaluate("document.documentElement.style.fontSize = '100%'");
  const order = () =>
    evaluate('solidLauncher.ui.data.shortcuts.map(row => row.label)');
  const original = await order();
  const label = original.at(-1);
  const selector = '[data-swb-shortcut]:last-child .swb-shortcut-link';
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'F10',
    code: 'F10',
    windowsVirtualKeyCode: 121,
    modifiers: 8
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'F10',
    code: 'F10',
    windowsVirtualKeyCode: 121,
    modifiers: 8
  });
  await wait('document.querySelector(".swb-shortcut-menu:popover-open")');
  assert.equal(
    await evaluate('document.activeElement.textContent.trim()'),
    'Settings'
  );
  await key('ArrowDown', 'ArrowDown', 40);
  await key('Enter', 'Enter', 13, '\r');
  await wait(
    `solidLauncher.ui.data.shortcuts.at(-2).label === ${JSON.stringify(label)}`
  );
  await wait(`document.activeElement.matches('.swb-shortcut-link') && document.activeElement.textContent.trim() === ${JSON.stringify(label)}`);
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'F10',
    code: 'F10',
    windowsVirtualKeyCode: 121,
    modifiers: 8
  });
  await wait('document.querySelector(".swb-shortcut-menu:popover-open")');
  await key('Tab', 'Tab', 9);
  await wait('!document.querySelector(".swb-shortcut-menu:popover-open")');
  assert.equal(
    await evaluate('!!document.activeElement.closest("[role=menu]")'),
    false
  );
  const moved = await order();
  await page.send('Network.enable');
  await page.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0
  });
  // This app is already loaded: movement still writes locally while offline.
  await evaluate(`(async () => {
    const app = solidLauncher.ui;
    await app.actions.swbMoveShortcut(app.data.shortcuts.at(-1).id,
      app.data.shortcuts[0].id);
  })()`);
  const offlineOrder = await order();
  assert.notDeepEqual(offlineOrder, moved);
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  await page.send('Page.reload');
  await page.ready();
  await wait('window.solidLauncher?.store');
  await waitForReveal();
  await evaluate(`(async () => {
    localStorage.setItem('solid-apps.onboarding', 'local');
    if (document.querySelector('.connect-dialog')?.open) {
      await solidLauncher.host.view.commands.call('closeConnect');
    }
  })()`);
  assert.deepEqual(await order(), offlineOrder);
  console.log(
    'PASS keyboard menu, local reorder, loaded-offline move and reload preservation'
  );

  for (const width of [390, 1280]) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: width === 390
    });
    const point = await evaluate(`(() => {
      const link = document.querySelector('.swb-shortcut-link');
      link.scrollIntoView({block:'center'});
      const rect = link.getBoundingClientRect();
      return {x: rect.x + rect.width/2, y: rect.y + rect.height/2};
    })()`);
    if (width === 390) {
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await page.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [point]
      });
      await new Promise((resolve) => setTimeout(resolve, 650));
      await page.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: []
      });
    }
    else {
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      await page.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        ...point,
        button: 'right',
        clickCount: 1
      });
      await page.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        ...point,
        button: 'right',
        clickCount: 1
      });
    }
    await wait('document.querySelector(".swb-shortcut-menu:popover-open")');
    const popupThemes = {};
    for (const mode of ['light', 'dark']) {
      popupThemes[mode] = await evaluate(`(() => {
        document.body.classList.remove('ds-lightmode','ds-darkmode','ds-darkmode-auto');
        document.body.classList.add('ds-${mode}mode');
        const style = getComputedStyle(document.querySelector('.swb-shortcut-menu:popover-open'));
        return {
          border:style.borderTopWidth, shadow:style.boxShadow,
          background:style.backgroundColor,
          titleShadow:getComputedStyle(document.querySelector('.swb-header-title')).textShadow,
          labelShadow:getComputedStyle(document.querySelector('.swb-shortcut-link')).textShadow
        };
      })()`);
      assert.equal(popupThemes[mode].border, '0px');
      assert.equal(popupThemes[mode].shadow, 'none');
      assert.notEqual(popupThemes[mode].titleShadow, 'none');
      assert.notEqual(popupThemes[mode].labelShadow, 'none');
    }
    assert.notEqual(popupThemes.light.background, popupThemes.dark.background);

    assert.equal(
      await evaluate(`(() => {
      const rect = document.querySelector('.swb-shortcut-menu:popover-open').getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
    })()`),
      true
    );
    await capture('ui-menu-' + width);
    await key('Escape', 'Escape', 27);
    await wait('!document.querySelector(".swb-shortcut-menu:popover-open")');
    assert.equal(
      await evaluate('document.activeElement.matches(".swb-shortcut-link")'),
      true
    );
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    assert.equal(
      await evaluate(`(() => {
      const link = document.querySelector('.swb-shortcut-link');
      const icon = link.querySelector('img:not([hidden]),svg:not([hidden])');
      return getComputedStyle(link).backgroundColor === 'rgba(0, 0, 0, 0)' &&
        getComputedStyle(link).borderWidth === '0px' &&
        getComputedStyle(icon).backgroundColor === 'rgba(0, 0, 0, 0)' &&
        getComputedStyle(link).display === 'grid';
    })()`),
      true
    );
  }
  console.log(
    'PASS phone long touch, desktop context menu, focus return and transparent shortcuts'
  );
  // Initiate a genuine mouse drag, then use Chrome's intercepted native drag
  // data for delivery. No application command substitutes for the gesture.
  for (const dropAtEnd of [false, true]) {
    await page.send('Input.setInterceptDrags', { enabled: true });
    const dragPoints = await evaluate(`(() => {
      const links = [...document.querySelectorAll('.swb-shortcut-link')];
      return ${dropAtEnd ? "[links[0], links[0]]" : '[links.at(-1), links[0]]'}.map(link => {
        const r = link.getBoundingClientRect();
        return {x:r.x+r.width/2, y:r.y+r.height/2};
      });
    })()`);
    const beforeDrag = await order();
    const intercepted = page.once('Input.dragIntercepted');
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      ...dragPoints[0]
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      ...dragPoints[0],
      button: 'left',
      clickCount: 1
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: dragPoints[0].x + 20,
      y: dragPoints[0].y + 10,
      button: 'left',
      buttons: 1
    });
    const drag = await Promise.race([
      intercepted,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Native drag did not start')), 5000)
      )
    ]);
    if (dropAtEnd) {
      await wait("getComputedStyle(document.querySelector('.muze-solid-launcher-screen-end')).display !== 'none'");
      dragPoints[1] = await evaluate(`(() => {
        const r=document.querySelector('.muze-solid-launcher-screen-end').getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2};
      })()`);
    }
    for (const type of ['dragEnter', 'dragOver']) {
      await page.send('Input.dispatchDragEvent', {
        type,
        ...dragPoints[1],
        data: drag.data
      });
    }
    await wait('document.querySelector(".solid-insert-before")');
    assert.deepEqual(await order(), beforeDrag, 'Preview does not reorder data');
    assert.equal(
      await evaluate(`(() => {
      const target=document.querySelector('.solid-insert-before');
      return target===document.querySelector(${JSON.stringify(dropAtEnd ? '.muze-solid-launcher-screen-end' : '[data-swb-shortcut]')}) &&
        getComputedStyle(target,'::before').width==='4px';
    })()`),
      true,
      'Marker shows insertion before the actual drop target'
    );
    await capture(dropAtEnd ? 'ui-drag-end-marker' : 'ui-drag-marker');
    await page.send('Input.dispatchDragEvent', {
      type: 'drop',
      ...dragPoints[1],
      data: drag.data
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      ...dragPoints[1],
      button: 'left',
      clickCount: 1
    });
    await wait(
      `solidLauncher.ui.data.shortcuts${dropAtEnd ? '.at(-1)' : '[0]'}.label === ${JSON.stringify(dropAtEnd ? beforeDrag[0] : beforeDrag.at(-1))}`
    );
    await wait(`document.activeElement.matches('.swb-shortcut-link') && document.activeElement.textContent.trim() === ${JSON.stringify(dropAtEnd ? beforeDrag[0] : beforeDrag.at(-1))}`);
    await page.send('Input.setInterceptDrags', { enabled: false });
    await wait('!document.querySelector(".solid-insert-before")');
    console.log('PASS native mouse drag reorders the responsive grid');
  }
  const beforeMovePreview = await order();
  await evaluate('document.querySelector(".swb-shortcut-link").focus()');
  await key('ContextMenu', 'ContextMenu', 93);
  await wait('document.querySelector(".swb-shortcut-menu:popover-open")');
  for (let index = 0; index < 3; index += 1) {
    await key('ArrowDown', 'ArrowDown', 40);
  }
  await key('Enter', 'Enter', 13, '\r');
  await key('Tab', 'Tab', 9);
  await wait('document.querySelector(".solid-insert-before")');
  await key('Escape', 'Escape', 27);
  await wait('!document.querySelector(".solid-insert-before")');
  assert.deepEqual(await order(), beforeMovePreview);
  console.log('PASS keyboard move preview cancels without changing order');

  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 25 * 1024
  });
  const coldLoaded = page.once('Page.loadEventFired');
  await page.send('Page.reload');
  await coldLoaded;
  await wait('window.solidLauncher?.ui.data.shortcuts.length');
  await waitForReveal();
  await evaluate(`document.querySelector('.swb-shortcut-link').focus()`);
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'F10',
    code: 'F10',
    windowsVirtualKeyCode: 121,
    modifiers: 8
  });
  await wait('document.querySelector(".swb-shortcut-menu:popover-open")');
  console.log(
    'Cold usable Launcher menu, no-store, 50 KiB/s',
    await evaluate(`({
    bytes:performance.getEntriesByType('resource').reduce((n,e)=>n+e.transferSize,0)+performance.getEntriesByType('navigation')[0].transferSize,
    requests:performance.getEntriesByType('resource').length+1,
    milliseconds:Math.round(performance.now())
  })`)
  );
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  await key('Escape', 'Escape', 27);

  // Compare state appearance in actual app compositions, while forcing only
  // presentation attributes so resource selection has no unrelated effects.
  const states = [];
  for (const route of ['preferences', 'people', 'notebook', 'files']) {
    if (route === 'files') {
      folders.add('/storage/Examples/');
      await evaluate(
        `localStorage.setItem('solid-apps.webId', '${origin}/profile#me')`
      );
    }
    console.log('Checking list composition', route);
    await visit(route);
    if (route === 'people') {
      await wait('window.solidPeople?.store');
      await click('[aria-controls=solid-people-search]');
      await wait('document.activeElement.matches("#solid-people-search input")');
      const search = await evaluate(`(() => {
        const input = document.querySelector('.solid-search-input');
        const icon = document.querySelector('.solid-search-icon');
        const field = input.getBoundingClientRect();
        const glyph = icon.getBoundingClientRect();
        return {inside: glyph.left >= field.left && glyph.right <= field.right
          && glyph.top >= field.top && glyph.bottom <= field.bottom,
          textClear: field.left + parseFloat(getComputedStyle(input).paddingLeft)
            > glyph.right,
          backgrounds: [input, document.querySelector('.swb-people-toolbar')]
            .map(element => getComputedStyle(element).backgroundColor)};
      })()`);
      assert.equal(search.inside, true, 'Search icon stays inside the field');
      assert.equal(search.textClear, true, 'Search text clears the icon');
      assert.equal(search.backgrounds[0], 'rgb(255, 255, 255)');
      assert.notEqual(search.backgrounds[1], 'rgba(0, 0, 0, 0)');
      await click('[data-simply-command=newContact]');
      await evaluate(`Promise.all(document.querySelector('.new-contact-dialog')
        .getAnimations({subtree:true}).map(animation => animation.finished))`);
      const dialogChrome = await evaluate(`(() => {
        const dialog = document.querySelector('.new-contact-dialog');
        const title = dialog.querySelector('.solid-title');
        const close = dialog.querySelector('.solid-corner-button');
        const save = dialog.querySelector('[type=submit]');
        return {font:parseFloat(getComputedStyle(title).fontSize),
          close:close.getBoundingClientRect().height,
          slant:getComputedStyle(close).clipPath,
          actionsBelowFields:save.getBoundingClientRect().top >=
            dialog.querySelector('[name=name]').getBoundingClientRect().bottom};
      })()`);
      assert.ok(dialogChrome.font >= 32);
      assert.equal(dialogChrome.close, 56);
      assert.match(dialogChrome.slant, /polygon/);
      assert.ok(dialogChrome.actionsBelowFields);
      await checkMarker('.new-contact-dialog .solid-corner-button', null, false);
      await click('.new-contact-dialog [name=name]');
      await page.send('Input.insertText', { text: 'UI review' });
      await key('Enter', 'Enter', 13, '\r');
      await wait('!document.querySelector(".new-contact-dialog").open');
    }
    const solidDesignRoute = ['people', 'preferences', 'files'].includes(route);
    const row = route === 'files' ? '.swb-file-name'
      : solidDesignRoute ? '.solid-master .solid-row' : '.solid-list-row';
    const current = solidDesignRoute ? 'true' : 'page';
    await wait(`document.querySelector('${row}')`);
    await evaluate(
      `document.body.classList.remove('ds-darkmode','ds-darkmode-auto'); document.body.classList.add('ds-lightmode')`
    );
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 0,
      y: 0
    });
    const normal = await evaluate(`(() => {
      const row = document.querySelector('${row}'); row.removeAttribute('aria-current');
      const s = getComputedStyle(row);
      return {background:s.backgroundColor,color:s.color,font:s.fontSize,
        border:s.borderTopWidth,decoration:s.textDecorationLine};
    })()`);
    const point = await evaluate(`(() => {
      const r=document.querySelector('${row}').getBoundingClientRect();
      return {x:r.x+r.width/2,y:r.y+r.height/2};
    })()`);
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      ...point
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const hover = await evaluate(
      `getComputedStyle(document.querySelector('${row}')).backgroundColor`
    );
    const selected = await evaluate(`(() => {
      const row=document.querySelector('${row}');row.setAttribute('aria-current','${current}');
      const style = getComputedStyle(row);
      return { background:style.backgroundColor, marker:style.boxShadow };
    })()`);
    await key('Tab', 'Tab', 9);
    const focus = await evaluate(`(() => {
      const row = document.querySelector('${row}'); row.focus();
      const style = getComputedStyle(row);
      return {width:style.outlineWidth, style:style.outlineStyle,
        color:style.outlineColor,offset:style.outlineOffset};
    })()`);
    if (route === 'preferences') {
      assert.equal(
        await evaluate('document.title'),
        'Appearance · Preferences'
      );
    }
    if (route === 'people') {
      await click('.swb-contact-select');
      await wait('document.title === "UI review · People"');
      const actions = await evaluate(`(() => {
        const edit = document.querySelector('[data-simply-command=editProfile]');
        const more = document.querySelector('[popovertarget=solid-people-record-menu]');
        const profile = document.querySelector('.swb-contact-profile');
        return {sameToolbar: edit.parentElement === more.parentElement,
          sameRow: edit.getBoundingClientRect().top === more.getBoundingClientRect().top,
          aboveProfile: edit.getBoundingClientRect().bottom <= profile.getBoundingClientRect().top};
      })()`);
      assert.deepEqual(actions, {
        sameToolbar: true,
        sameRow: true,
        aboveProfile: true
      });
    }
    if (route === 'files') {
      assert.equal(await evaluate('document.title'), 'storage');
      await click('.swb-file-name');
      await wait('document.title === "Examples"');
    }
    const chromeStyle = await evaluate(`(() => {
      const header=document.querySelector('.swb-suite-header');
      const title=header.querySelector('.swb-header-title');
      const button=document.querySelector('.swb-account-button');
      const toolbar=header.querySelector('.muze-solid-ui-app-toolbar');
      const directSlant=${solidDesignRoute};
      return {background:getComputedStyle(header).backgroundColor,
        font:getComputedStyle(title).fontSize,
        title:title.getBoundingClientRect().height,
        button:button.getBoundingClientRect().height,
        toolbar:toolbar?.checkVisibility()?toolbar.getBoundingClientRect().height:null,
        slant:getComputedStyle(button,directSlant ? null : '::before').clipPath,
        marker:getComputedStyle(button,directSlant ? null : '::before').backgroundColor};
    })()`);
    assert.equal(chromeStyle.background, solidDesignRoute ? 'rgb(255, 255, 255)' : 'rgba(0, 0, 0, 0)');
    if (solidDesignRoute) {
      assert.ok(parseFloat(chromeStyle.font) >= 44, route + ' has a large display title');
      assert.ok(chromeStyle.title >= parseFloat(chromeStyle.font));
    }
    else {
      assert.equal(chromeStyle.title, 44, route + ' title row');
      assert.equal(chromeStyle.font, '20px', route + ' title hierarchy');
    }
    const cornerHeight = solidDesignRoute ? 56 : 44;
    assert.equal(chromeStyle.button, cornerHeight, route + ' dropdown height');
    if (chromeStyle.toolbar !== null) {
      assert.equal(chromeStyle.toolbar, 44, route + ' main actions height');
    }
    assert.match(chromeStyle.slant, /polygon/);
    assert.notEqual(chromeStyle.marker, 'rgba(0, 0, 0, 0)');
    await checkMarker('.swb-account-button', solidDesignRoute ? null : '::before', !solidDesignRoute);
    const divider = await evaluate(`(() => {
      const pane = document.querySelector('.solid-master, .swb-list-pane.ds-panels-list');
      const style = getComputedStyle(pane);
      return {paneWidth:pane.getBoundingClientRect().width,width:style.borderInlineEndWidth, color:style.borderInlineEndColor,
        style:style.borderInlineEndStyle};
    })()`);
    states.push({
      route,
      normal,
      hover,
      selected,
      chromeStyle,
      divider,
      focus
    });
    assert.equal(
      await evaluate(
        `[...document.querySelectorAll('.swb-suite-header input,.swb-suite-header select,.swb-suite-header textarea')].filter(el=>!el.closest('dialog,[popover]')).length`
      ),
      0
    );
    await capture('ui-' + route + '-desktop');
  }
  console.log('Row styles', JSON.stringify(states));
  for (const state of states) {
    if (state.route === 'people') {
      assert.equal(state.normal.font, '22px');
      assert.notEqual(state.normal.background, state.hover, 'People row hover is visible');
      assert.notEqual(state.normal.background, state.selected.background, 'People selection is visible');
      assert.ok(parseFloat(state.focus.width) >= 2 && state.focus.style !== 'none');
      assert.equal(state.divider.width, '0px', 'People panes have no divider');
      continue;
    }
    if (state.route === 'preferences') {
      assert.equal(state.divider.width, '0px', 'Preferences panes have no divider');
      assert.notEqual(state.normal.background, state.hover, 'Preferences row hover is visible');
      assert.notEqual(state.normal.background, state.selected.background, 'Preferences selection is visible');
      assert.ok(parseFloat(state.focus.width) >= 2 && state.focus.style !== 'none');
      continue;
    }
    assert.notEqual(state.normal.background, state.hover, state.route + ' hover state');
    if (state.route === 'files') {
      assert.notEqual(state.selected.marker, 'none', 'Files uses the Solid Design selection marker');
      assert.equal(state.divider.width, '0px', 'Files panes have no divider');
    }
    else {
      assert.notEqual(state.normal.background, state.selected.background, state.route + ' selected state');
    }
    assert.ok(parseFloat(state.focus.width) >= 2 && state.focus.style !== 'none');
  }
  console.log('PASS People list hierarchy, shared list states and header controls');
  for (const mode of ['light', 'dark']) {
    const surfaces = await evaluate(`(() => {
      document.body.classList.remove('ds-lightmode','ds-darkmode','ds-darkmode-auto');
      document.body.classList.add('ds-${mode}mode');
      return ['.swb-suite-status', '.swb-file-controls'].map(selector =>
        getComputedStyle(document.querySelector(selector)).backgroundColor);
    })()`);
    assert.equal(surfaces[0], surfaces[1], mode + ' Files status surface');
    assert.equal(surfaces[0], 'rgba(0, 0, 0, 0)');
  }
  for (const width of [390, 680, 1920]) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width < 640
    });
    const widths = await evaluate(`[
      '.swb-app-content',
      '.solid-list-detail'
    ].map(selector => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return {selector, left:rect.left, width:rect.width};
    })`);
    for (const box of widths) {
      assert.equal(box.left, 0, box.selector + ' starts at viewport edge');
      assert.equal(box.width, width, box.selector + ' fills viewport');
    }
    const panes = await evaluate(`(() => {
      const header = document.querySelector('.swb-suite-header').getBoundingClientRect();
      const master = document.querySelector('.solid-master');
      const other = document.querySelector('.solid-detail-empty');
      const bar = master.querySelector('.solid-command-bar');
      const commands = [...bar.querySelectorAll('.solid-command')];
      const inner = (el) => {
        const style = getComputedStyle(el);
        return el.getBoundingClientRect().width -
          parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      };
      return {
        headerLeft: header.left,
        headerWidth: header.width,
        otherTop: other.getBoundingClientRect().top,
        master: master.getBoundingClientRect().width,
        other: other.getBoundingClientRect().width,
        masterInner: inner(master),
        otherInner: inner(other),
        oneRow: new Set(commands.map(command =>
          command.getBoundingClientRect().top)).size === 1
      };
    })()`);
    assert.equal(panes.headerLeft, 0, 'Files header starts at list edge');
    assert.ok(
      Math.abs(panes.headerWidth - panes.master) < 1,
      'Files header spans the list pane at ' + width
    );
    if (width === 390) {
      assert.equal(panes.master, width);
      assert.equal(panes.other, 0);
    }
    else {
      assert.equal(panes.otherTop, 0, 'Detail pane starts at top at ' + width);
      assert.ok(Math.abs(panes.masterInner / panes.otherInner - 2 / 3) < 0.01);
    }
    assert.equal(panes.oneRow, true, 'Folder actions fit on one line at ' + width);
    await capture('ui-files-width-' + width);
  }
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 320, height: 844, deviceScaleFactor: 1, mobile: true
  });
  const barFits = (fontSize) => evaluate(`(() => {
    const root = document.documentElement;
    const original = root.style.fontSize;
    try {
      root.style.fontSize = ${JSON.stringify(fontSize)};
      const commands = document.querySelectorAll(
        '.muze-solid-files-folder-bar .solid-command'
      );
      const bounds = [...commands].map(command => command.getBoundingClientRect());
      return {
        fits: bounds.length === 6 && bounds.every(box =>
          box.width > 0 && box.left >= 0 && box.right <= innerWidth + 1 &&
          box.top >= 0 && box.bottom <= innerHeight + 1),
        oneRow: new Set(bounds.map(box => box.top)).size === 1
      };
    }
    finally {
      root.style.fontSize = original;
    }
  })()`);
  assert.deepEqual(await barFits('100%'), { fits: true, oneRow: true });
  assert.equal((await barFits('200%')).fits, true);
  console.log('PASS Files fills phone and wide desktop viewport');
  await page.send('Page.navigate', {
    url:
      origin +
      '/viewer/#resource=' +
      encodeURIComponent(origin + '/storage/report%20one.txt?version=2')
  });
  await page.ready();
  await wait('document.title === "report one.txt"');
  console.log(
    'PASS resource/section/person tab titles describe current content'
  );
  await visit('notebook');
  await wait('document.querySelector(".solid-toolbar-floating")');
  const shadows = {};
  for (const mode of ['light', 'dark']) {
    shadows[mode] = await evaluate(`(() => {
      document.body.classList.remove('ds-lightmode','ds-darkmode','ds-darkmode-auto');
      document.body.classList.add('ds-${mode}mode');
      return getComputedStyle(document.querySelector('.solid-toolbar-floating')).boxShadow;
    })()`);
  }
  assert.notEqual(shadows.light, shadows.dark);
  assert.match(
    shadows.dark,
    /0px 0px/,
    'dark floating toolbar uses nondirectional glow'
  );
  console.log('PASS dark floating toolbar glow', shadows);

  for (const route of [
    'workbench',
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
    console.log('Checking app widths', route);
    await visit(route);
    await wait(
      'document.querySelector(".swb-suite-main,.swb-account-controls")'
    );
    if (route === 'files' || route === 'viewer' || route === 'hnpwa') {
      await checkZoomLayout(page, route);
    }
    const dock = 'document.querySelector("[data-swb-inspector-dock]")';
    const inspect = '[data-simply-command="swbInspectApp"]';
    assert.equal(await evaluate(dock + '.open'), false, route);
    if (route !== 'account') {
      await click('.swb-account-button');
      await wait(`document.querySelector('.swb-account-menu:popover-open')
        ?.getAnimations().every(animation => animation.playState !== 'running')`);
    }
    await click(inspect);
    const inspectorDocument = dock + '.querySelector("iframe").contentDocument';
    const close = '[data-simply-command="swbInspectClose"]';
    await wait(`${dock}.open && ${inspectorDocument}?.readyState === 'complete'
      && ${inspectorDocument}.querySelector(
      ${JSON.stringify(close)})`);
    if (route !== 'account') {
      assert.equal(await evaluate(`innerWidth < 1200 ||
        document.querySelector('.solid-people-page, .swb-suite-main').getBoundingClientRect().right
          <= ${dock}.getBoundingClientRect().left`), true, route);
    }
    if (route === 'presenter') {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width: 390, height: 844, deviceScaleFactor: 1, mobile: true
      });
      assert.equal(await evaluate(`(() => {
        const sidebar = ${dock};
        const bounds = sidebar.getBoundingClientRect();
        return sidebar.contains(document.elementFromPoint(
          bounds.left + 60, bounds.top + 30));
      })()`), true, 'The phone inspector appears above the app toolbar');
    }
    await evaluate(`${inspectorDocument}.querySelector(
      ${JSON.stringify(close)}).click()`);
    await wait('!' + dock + '.open');
    for (const width of [390, 1920]) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 720
      });
      if (route === 'account') {
        // Account is an embedded form and deliberately has no suite shell.
        assert.equal(
          await evaluate('document.querySelector(".swb-app-content") === null'),
          true
        );
        await capture('ui-width-' + route + '-' + width);
        continue;
      }
      const layout = await evaluate(`(() => {
        const main = document.querySelector('.solid-people-page-scroll, .swb-suite-main');
        const content = document.querySelector('.solid-people-browser, .swb-app-content:not(.swb-people-layout)');
        const style = getComputedStyle(main);
        return {
          available: main.clientWidth - parseFloat(style.paddingLeft)
            - parseFloat(style.paddingRight),
          content: content.getBoundingClientRect().width,
          maximum: getComputedStyle(content).maxWidth,
          fits: document.documentElement.scrollWidth <= innerWidth
        };
      })()`);
      assert.equal(layout.maximum, 'none', route + ' has no shell width cap');
      assert.ok(
        Math.abs(layout.content - layout.available) < 1,
        route + ' fills main within fractional pixel rounding'
      );
      assert.equal(layout.fits, true, route + ' fits viewport');
      if (['workbench', 'people', 'files', 'profile', 'preferences', 'viewer', 'hnpwa'].includes(route)) {
        const height = await evaluate(
          'document.querySelector(".swb-account-button").getBoundingClientRect().height'
        );
        assert.equal(height, 56, route + ' uses the shared account corner');
      }
      if (route === 'notebook') {
        const collection = await evaluate(`(() => {
          const overview = document.querySelector('.muze-solid-notebook-collections-overview');
          return {visible:overview.checkVisibility(),
            width:overview.getBoundingClientRect().width,
            documentMax:getComputedStyle(document.querySelector('.muze-solid-notebook-editor-container')).maxWidth};
        })()`);
        assert.equal(collection.visible, true);
        assert.ok(Math.abs(collection.width - layout.available) < 1);
        assert.equal(collection.documentMax, '928px');
      }
      await capture('ui-width-' + route + '-' + width);
      if (width === 390) {
        await evaluate(`
          document.querySelector('#muze-solid-ui-account-menu ' +
            '[data-simply-command=connectDialog]').click();
        `);
        await wait(`(() => {
          const dialog = document.querySelector('.connect-dialog');
          const frame = dialog.querySelector('iframe');
          return dialog.matches('.solid-frame-dialog:modal') && !frame.hidden &&
            Boolean(frame.contentWindow.swbAccountApp?.runtime.accountHome);
        })()`);
        await wait(`(() => {
          const dialog = document.querySelector('.connect-dialog');
          const bounds = dialog.getBoundingClientRect();
          return bounds.left >= -1 && bounds.right <= innerWidth + 1 &&
            bounds.bottom <= innerHeight + 1;
        })()`);
        await click('.connect-dialog .solid-app-corner button');
        await wait('!document.querySelector(".connect-dialog").open');
      }
    }
  }
  console.log('PASS inspector, phone Account frames and phone/desktop layout across the suite');
  // An opaque-origin frame verifies dismissal without reading frame contents.
  for (const route of ['people', 'files']) {
    await visit(route);
    await wait(
      'document.querySelector(".swb-account-button")?.checkVisibility()'
    );
    await evaluate(`(() => {
      const frame = document.createElement('iframe');
      frame.title = 'Cross-origin focus fixture';
      frame.id = 'test-focus-frame';
      frame.src = 'data:text/html,<button style="width:100vw;height:100vh">Focus</button>';
      frame.style = 'position:fixed;left:16px;bottom:16px;width:100px;height:100px;z-index:1000';
      document.querySelector('.swb-root').append(frame);
    })()`);
    await click('.swb-account-button');
    await wait('document.querySelector(".swb-account-menu:popover-open")');
    await click('#test-focus-frame');
    await wait('document.activeElement?.id === "test-focus-frame"');
    await wait('!document.querySelector(".swb-account-menu:popover-open")');
  }
  console.log('PASS shared popup dismissal on opaque-origin iframe focus');
  assert.equal(authoringRequests, 0);
}
finally {
  await chrome?.close();
  await new Promise((resolve) => server.close(resolve));
}
