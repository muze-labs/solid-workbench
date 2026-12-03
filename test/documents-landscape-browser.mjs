// Landscape PDF pages stay inside the reading area: in Documents in every
// reading mode and size, at phone and desktop widths, for pages that are
// landscape by their media box or by /Rotate, for a very large page, and in
// the Files preview, where a scroll bar appears after the pages are fitted.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { startChrome } from './support/chrome.mjs';

function buildPdf(entries) {
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  entries.forEach((entry, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${entry}\nendobj\n`;
  });
  const xref = pdf.length;
  const table = offsets
    .slice(1)
    .map((offset) => String(offset).padStart(10, '0') + ' 00000 n ')
    .join('\n');
  pdf += `xref\n0 ${entries.length + 1}\n0000000000 65535 f \n${table}\n` +
    `trailer\n<< /Size ${entries.length + 1} /Root 1 0 R >>\n` +
    `startxref\n${xref}\n%%EOF`;
  return pdf;
}

// Three pages with the given page dictionary entry for their size.
function landscapePdf(pageSize) {
  const content = 'BT /F1 24 Tf 40 500 Td (A landscape page) Tj ET';
  const page = '<< /Type /Page /Parent 2 0 R ' + pageSize +
    ' /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>';
  return buildPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 6 0 R 7 0 R] /Count 3 >>',
    page,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    page,
    page
  ]);
}

// A portrait first page followed by landscape, square, tall and banner
// pages, each filled grey so a drawn preview is easy to tell from a blank one.
function mixedPdf() {
  const sizes = ['0 0 595 842', '0 0 842 595', '0 0 500 500',
    '0 0 300 900', '0 0 1200 200'];
  const fill = '0.2 g 0 0 2000 2000 re f';
  const pageOf = (box) => '<< /Type /Page /Parent 2 0 R /MediaBox [' + box +
    '] /Contents 4 0 R >>';
  const kids = sizes.map((_, index) => (index === 0 ? 3 : 4 + index) + ' 0 R');
  return buildPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${sizes.length} >>`,
    pageOf(sizes[0]),
    `<< /Length ${fill.length} >>\nstream\n${fill}\nendstream`,
    ...sizes.slice(1).map(pageOf)
  ]);
}

const pdfs = {
  '/mixed.pdf': mixedPdf(),
  '/a4-landscape.pdf': landscapePdf('/MediaBox [0 0 842 595]'),
  '/a4-rotated.pdf': landscapePdf('/Rotate 90 /MediaBox [0 0 595 842]'),
  '/a1-landscape.pdf': landscapePdf('/MediaBox [0 0 2384 1684]'),
  '/portrait.pdf': landscapePdf('/MediaBox [0 0 595 842]')
};

let origin;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  const name = url.pathname.replace(/^\/storage/, '');
  if (pdfs[name]) {
    res.writeHead(200, { 'Content-Type': 'application/pdf' });
    res.end(pdfs[name]);
    return;
  }
  if (url.pathname === '/profile') {
    res.writeHead(200, { 'Content-Type': 'text/turtle' });
    res.end(`<${origin}/profile#me> ` +
      `<http://www.w3.org/ns/pim/space#storage> <${origin}/storage/>.`);
    return;
  }
  if (url.pathname === '/storage/') {
    res.writeHead(200, { 'Content-Type': 'text/turtle' });
    res.end(`<${origin}/storage/> a <http://www.w3.org/ns/ldp#BasicContainer>;
      <http://www.w3.org/ns/ldp#contains> <${origin}/storage/a4-landscape.pdf>.`);
    return;
  }
  if (url.pathname === '/seed') {
    res.end('<!doctype html><title>Seed</title>');
    return;
  }
  try {
    const file = path.resolve(
      'www',
      '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '')
    );
    if (!file.startsWith(path.resolve('www') + path.sep)) {
      throw new Error('outside');
    }
    const body = await readFile(file);
    const types = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.svg': 'image/svg+xml',
      '.wasm': 'application/wasm',
      '.ttl': 'text/turtle'
    };
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream'
    });
    res.end(body);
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

async function run(source) {
  const result = await page.send('Runtime.evaluate', {
    expression: '(async () => {' + source + '})()',
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ||
      result.exceptionDetails.text);
  }
  return result.result.value;
}
async function until(expression) {
  for (let i = 0; i < 300; i++) {
    if (await run('return Boolean(' + expression + ');')) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('documents-landscape: Timed out: ' + expression);
}
async function phoneOrDesktop(width) {
  await page.send('Emulation.setDeviceMetricsOverride', {
    width, height: 844, deviceScaleFactor: 1, mobile: width < 500
  });
}
// How far the pages in view reach beyond the room of their scroll area,
// and how much of that room's width is left beside them.
const overflow = (scope) => `
  const scroller = ${scope}.querySelector('.muze-documents-paper-scroll');
  const start = scroller.getBoundingClientRect().left;
  const room = start + scroller.clientWidth;
  const papers = [...${scope}.querySelectorAll('.muze-documents-paper')]
    .filter((paper) => paper.checkVisibility());
  const boxes = papers.map((paper) => paper.getBoundingClientRect());
  // One below the other, the pages keep the scroller's padding.
  const padding = parseFloat(getComputedStyle(scroller).paddingInlineStart) +
    parseFloat(getComputedStyle(scroller).paddingInlineEnd);
  return {
    pages: papers.length,
    beyond: Math.max(0, ...boxes.map((box) => Math.round(box.right - room))),
    // The room left beside the widest page or pair in view.
    unused: Math.round(scroller.clientWidth - padding - Math.max(
      ...boxes.map((box) => box.width),
      boxes.length === 2 ? boxes[1].right - boxes[0].left : 0)),
    scrolls: scroller.scrollWidth > scroller.clientWidth
  };`;

try {
  for (const width of [390, 1280]) {
    await phoneOrDesktop(width);
    for (const file of Object.keys(pdfs)) {
      await page.send('Page.navigate', { url: origin + '/documents/' });
      await page.ready();
      await until('window.muzeSolidDocumentsApp');
      await run(`await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
        location.origin + ${JSON.stringify(file)});`);
      for (const mode of ['continuous', 'single', 'spread']) {
        for (const size of ['width', 'page']) {
          const layout = await run(`
            const app = muzeSolidDocumentsApp;
            app.runtime.size = ${JSON.stringify(size)};
            app.runtime.readingMode = ${JSON.stringify(mode)};
            await app.actions.muzeDocumentsShow(1, 0);
            await new Promise((resolve) => setTimeout(resolve, 300));
            ${overflow('app.container')}`);
          assert.ok(layout.pages > 0, 'Pages are shown');
          assert.deepEqual(
            { beyond: layout.beyond, scrolls: layout.scrolls },
            { beyond: 0, scrolls: false },
            `${file} at ${width}px, ${mode}, ${size}: inside the reading area`
          );
          if (size === 'width') {
            // Fit the width: the page or pair uses the whole width.
            assert.ok(layout.unused <= 1,
              `${file} at ${width}px, ${mode}: fills the width (` +
              layout.unused + 'px left)');
          }
        }
      }
    }
  }
  console.log('PASS: landscape and large PDF pages stay inside Documents ' +
    'in every reading mode and size at 390px and 1280px; fitting the ' +
    'width fills it.');

  // Two portrait pages side by side on a wide screen fill its width, and
  // so do the pages one at a time and one below the other; the page-turn
  // chevrons keep a halo for white pages and stay clear of the scroll bar.
  await phoneOrDesktop(1920);
  await page.send('Page.navigate', { url: origin + '/documents/' });
  await page.ready();
  await until('window.muzeSolidDocumentsApp');
  await run(`await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
    location.origin + '/portrait.pdf');`);
  for (const mode of ['spread', 'single', 'continuous']) {
    const layout = await run(`
      const app = muzeSolidDocumentsApp;
      app.runtime.size = 'width';
      app.runtime.readingMode = ${JSON.stringify(mode)};
      await app.actions.muzeDocumentsShow(1, 0);
      await new Promise((resolve) => setTimeout(resolve, 300));
      ${overflow('app.container')}`);
    assert.deepEqual(
      { beyond: layout.beyond, scrolls: layout.scrolls },
      { beyond: 0, scrolls: false },
      `portrait.pdf at 1920px, ${mode}: inside the reading area`
    );
    assert.ok(layout.unused <= 1,
      `portrait.pdf at 1920px, ${mode}: fills the width (` +
      layout.unused + 'px left)');
  }
  const turn = await run(`
    const app = muzeSolidDocumentsApp;
    app.runtime.readingMode = 'single';
    await app.actions.muzeDocumentsShow(1, 0);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const scroller = app.container.querySelector('.muze-documents-paper-scroll');
    const next = app.container.querySelector('.muze-documents-turn-next');
    return {
      scrolls: scroller.scrollHeight > scroller.clientHeight,
      clear: next.getBoundingClientRect().right <=
        scroller.getBoundingClientRect().left + scroller.clientWidth + 0.5,
      halo: /drop-shadow/.test(getComputedStyle(
        next.querySelector('.ds-icon')).filter)
    };`);
  assert.deepEqual(turn, { scrolls: true, clear: true, halo: true },
    'A page fitted to the width scrolls; Forward has a halo and leaves ' +
    'the scroll bar free');
  // PageDown scrolls through a page taller than the reading area before
  // it turns; PageUp at a page's start turns back.
  async function press(key, keyCode) {
    for (const type of ['keyDown', 'keyUp']) {
      await page.send('Input.dispatchKeyEvent', {
        type, key, code: key, windowsVirtualKeyCode: keyCode
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
    return run(`const app = muzeSolidDocumentsApp;
      return { page: app.runtime.page, top: Math.round(app.container
        .querySelector('.muze-documents-paper-scroll').scrollTop) };`);
  }
  await run(`muzeSolidDocumentsApp.container
    .querySelector('.muze-documents-paper-scroll').focus();`);
  const firstPress = await press('PageDown', 34);
  assert.equal(firstPress.page, 1, 'PageDown first scrolls the tall page');
  assert.ok(firstPress.top > 0, 'PageDown scrolled the page');
  let reached = firstPress;
  for (let i = 0; i < 10 && reached.page === 1; i += 1) {
    reached = await press('PageDown', 34);
  }
  assert.equal(reached.page, 2, 'PageDown turns at the end of the page');
  assert.equal((await press('PageUp', 33)).page, 1,
    'PageUp at the start of a page turns back');

  // Rotate keeps the more menu open, so turning a page round twice
  // takes two clicks.
  const rotated = await run(`
    const app = muzeSolidDocumentsApp;
    app.container.querySelector('[popovertarget="muze-documents-more-menu"]')
      .click();
    const menu = app.container.querySelector('#muze-documents-more-menu');
    const rotate = menu.querySelector(
      '[data-simply-command="muzeDocumentsRotate"]');
    for (const turn of [1, 2]) {
      rotate.click();
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return { open: menu.matches(':popover-open'),
      rotation: app.runtime.rotation };`);
  assert.deepEqual(rotated, { open: true, rotation: 180 },
    'Rotating twice from the more menu keeps it open');
  console.log('PASS: on a wide screen, pages fill the width in every ' +
    'reading mode; the chevrons show over white pages and leave the ' +
    'scroll bar free; PageDown scrolls a tall page before turning; ' +
    'rotate keeps the more menu open.');

  // A portrait first page: the landscape pages after it still fit, page by
  // page and one below the other. Choosing a size ends a remembered zoom.
  await phoneOrDesktop(1280);
  await page.send('Page.navigate', { url: origin + '/documents/' });
  await page.ready();
  await until('window.muzeSolidDocumentsApp');
  await run(`await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
    location.origin + '/mixed.pdf');`);
  for (const mode of ['continuous', 'single']) {
    for (const number of [2, 5]) {
      const layout = await run(`
        const app = muzeSolidDocumentsApp;
        app.runtime.zoom = 1;
        app.runtime.readingMode = ${JSON.stringify(mode)};
        await app.actions.muzeDocumentsShow(${number}, 0);
        await new Promise((resolve) => setTimeout(resolve, 300));
        ${overflow('app.container')}`);
      assert.equal(layout.beyond, 0,
        `mixed.pdf page ${number}, ${mode}: inside the reading area`);
    }
  }
  const zoomReset = await run(`
    const app = muzeSolidDocumentsApp;
    app.runtime.zoom = 1.5;
    // The size list: "fit the width", then "whole page".
    const [, wholePage] = app.container.querySelectorAll(
      '[data-simply-list="muzeDocumentsSizes"] button');
    wholePage.click();
    await new Promise((resolve) => setTimeout(resolve, 500));
    return app.runtime.zoom;`);
  assert.equal(zoomReset, 1, 'Choosing a size fits the page again');

  // Page previews take their page's shape and are drawn to fill it, sharp
  // on a high-density screen.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 844, deviceScaleFactor: 2, mobile: false
  });
  await page.send('Page.navigate', { url: origin + '/documents/' });
  await page.ready();
  await until('window.muzeSolidDocumentsApp');
  await run(`await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
    location.origin + '/mixed.pdf');`);
  const previews = await run(`
    const app = muzeSolidDocumentsApp;
    app.actions.muzeDocumentsShowContentsTab('pages');
    await app.actions.muzeDocumentsShowSide('contents', true, { focus: false });
    const panel = app.container.querySelector('.muze-documents-contents-content');
    for (let i = 0; i < 20; i++) {
      panel.scrollTop = panel.scrollHeight;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return [...app.container.querySelectorAll('.muze-documents-thumb')]
      .map((box) => {
        const canvas = box.querySelector('canvas');
        const shown = canvas.getBoundingClientRect();
        const middle = canvas.width
          ? canvas.getContext('2d').getImageData(
            canvas.width >> 1, canvas.height >> 1, 1, 1).data
          : [];
        return {
          // The pages are filled dark grey.
          drawn: middle[3] === 255 && middle[0] < 100,
          fills: Math.abs(shown.width - box.clientWidth) <= 1 &&
            Math.abs(shown.height - box.clientHeight) <= 1,
          sharp: canvas.width >= shown.width * 1.8,
          shaped: Math.abs(box.clientWidth / box.clientHeight -
            Number(getComputedStyle(box).aspectRatio.split('/')[0])) < 0.5
        };
      });`);
  assert.equal(previews.length, 5);
  previews.forEach((preview, index) => {
    assert.deepEqual(preview,
      { drawn: true, fills: true, sharp: true, shaped: true },
      'Preview of page ' + (index + 1));
  });
  // Opening a document with the pages panel already open (as saved)
  // draws the previews in view, without scrolling the panel first.
  await run(`await muzeSolidDocumentsApp.runtime.readerState.save({
    settings: { contentsOpen: true, contentsTab: 'pages' } });`);
  await page.send('Page.navigate', { url: origin + '/documents/' });
  await page.ready();
  await until('window.muzeSolidDocumentsApp');
  await run(`await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
    location.origin + '/mixed.pdf');`);
  // The first preview's middle turns the pages' dark grey (until fails
  // after 15 seconds otherwise).
  await until(`(() => {
    const canvas = muzeSolidDocumentsApp.container.querySelector(
      '.muze-documents-thumb canvas');
    const middle = canvas?.getContext('2d').getImageData(
      canvas.width >> 1, canvas.height >> 1, 1, 1).data;
    return middle?.[3] === 255 && middle[0] < 100;
  })()`);
  await run(`await muzeSolidDocumentsApp.runtime.readerState.save({
    settings: { contentsOpen: false, contentsTab: 'outline' } });`);
  console.log('PASS: a portrait-first PDF keeps later landscape pages ' +
    'inside the window; choosing a size ends a zoom; page previews of any ' +
    'shape are drawn to fill their box at screen density, also when the ' +
    'document opens with the panel open.');

  // The Files preview fits the pages before its scroll bar appears.
  for (const width of [390, 1280]) {
    await phoneOrDesktop(width);
    await run('localStorage.setItem("solid-apps.webId", ' +
      'location.origin + "/profile#me");');
    await page.send('Page.navigate', { url: origin + '/files/' });
    await page.ready();
    await until('document.querySelector(".swb-file-name")');
    await run(`await solidFiles.ui.actions.muzeSolidFilesSelectDetails(
      location.origin + '/storage/a4-landscape.pdf');`);
    await until('solidFiles.ui.runtime.resourceView?.support?.ready');
    await new Promise((resolve) => setTimeout(resolve, 800));
    const layout = await run(`
      const preview = document.querySelector('.muze-solid-files-frame')
        .contentDocument;
      ${overflow('preview')}`);
    assert.ok(layout.pages > 0, 'The preview shows pages');
    assert.deepEqual(
      { beyond: layout.beyond, scrolls: layout.scrolls },
      { beyond: 0, scrolls: false },
      `Files preview at ${width}px: pages clear the scroll bar`
    );
  }
  // The preview answers once the PDF is open, not after laying out pages
  // in a frame nobody sees: Files hides the frame while it loads, and a
  // hidden frame gets few animation frames (Firefox: one a second; here,
  // with display: none, none at all).
  const hiddenStart = await run(`
    const style = document.createElement('style');
    style.id = 'no-frames';
    style.textContent = '.muze-solid-files-frame { display: none !important; }';
    document.head.append(style);
    const ui = solidFiles.ui;
    await ui.actions.muzeSolidFilesSelectDetails(
      location.origin + '/storage/a4-landscape.pdf');
    const started = performance.now();
    for (let i = 0; i < 100 && !ui.runtime.resourceView?.support?.ready; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const ready = Boolean(ui.runtime.resourceView?.support?.ready);
    style.remove();
    return { ready, ms: Math.round(performance.now() - started) };`);
  assert.equal(hiddenStart.ready, true,
    'The preview is ready without animation frames: ' +
      JSON.stringify(hiddenStart));
  await new Promise((resolve) => setTimeout(resolve, 800));
  const shown = await run(`
    const preview = document.querySelector('.muze-solid-files-frame')
      .contentDocument;
    ${overflow('preview')}`);
  assert.ok(shown.pages > 0, 'Once shown, the preview lays out its pages');
  console.log('PASS: the Files PDF preview keeps landscape pages clear of ' +
    'its scroll bar, and is ready without animation frames.');
}
finally {
  await browser.close();
  server.close();
}
