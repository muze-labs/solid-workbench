import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { startChrome } from './support/chrome.mjs';
import { independentViewPeer } from './support/independent-view-peer.mjs';

const objects = [
  '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 6 0 R /MarkInfo << /Marked true >> /Outlines 9 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 500] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R /StructParents 0 >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Length 69 >>\nstream\n/P << /MCID 0 >> BDC BT /F1 18 Tf 30 450 Td (A document for annotations) Tj 0 -30 Td (Second line) Tj ET EMC\nendstream',
  '<< /Type /StructTreeRoot /K [7 0 R] /ParentTree 8 0 R >>',
  '<< /Type /StructElem /S /P /P 6 0 R /Pg 3 0 R /K 0 >>',
  '<< /Nums [0 [7 0 R]] >>',
  '<< /Type /Outlines /First 10 0 R /Last 10 0 R /Count 1 >>',
  '<< /Title (First section) /Parent 9 0 R /Dest [3 0 R /Fit] >>'
];
objects[4] = objects[4].replace(
  '/Length 69',
  '/Length ' + objects[4].split('stream\n')[1].split('\nendstream')[0].length
);
function buildPdf(entries) {
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < entries.length; i += 1) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${entries[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${entries.length + 1}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => String(n).padStart(10, '0') + ' 00000 n ')
    .join(
      '\n'
    )}\ntrailer\n<< /Size ${entries.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}
const pdf = buildPdf(objects);
let origin;
let sharedAnnotationFile = '';
const requests = [];
const groupWrites = [];
let transferBytes = 0;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  requests.push(url.pathname);
  if (url.pathname === '/seed') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><title>Seed</title>');
    return;
  }
  if (url.pathname === '/nickname') {
    res.writeHead(200, { 'Content-Type': 'text/turtle' });
    res.end(
      `<${origin}/nickname#me> <http://xmlns.com/foaf/0.1/givenName> "Robin".`
    );
    return;
  }
  if (url.pathname === '/shared/notes.ttl') {
    res.writeHead(200, { 'Content-Type': 'text/turtle', ETag: '"shared-v1"' });
    res.end(sharedAnnotationFile);
    return;
  }
  if (url.pathname === '/note-editor/') {
    const source = independentViewPeer(origin)
      .replaceAll('capabilities/view-resource', 'capabilities/edit-note-body')
      .replace(
        /generation=data.input.input.generation;[\s\S]*?constraints:\{minWidth:160\}\}\};/,
        `result={result:{version:1,id:data.input.input.id,
          html:'<p>Independent editor body</p><img src="/leak" onerror="window.injected=true">'}};`
      );
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(source);
    return;
  }
  if (url.pathname.startsWith('/annotations/') && req.method === 'PUT') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
    }
    groupWrites.push({ url: url.href, headers: req.headers, body });
    res.writeHead(201, { ETag: '"saved-group"' }).end();
    return;
  }
  if (url.pathname === '/profile') {
    res.writeHead(200, { 'Content-Type': 'text/turtle' });
    res.end(
      `<${origin}/profile#me> <http://www.w3.org/ns/pim/space#storage> <${origin}/storage/>.`
    );
    return;
  }
  if (url.pathname === '/storage/') {
    res.writeHead(200, { 'Content-Type': 'text/turtle' });
    res.end(`<${origin}/storage/> a <http://www.w3.org/ns/ldp#BasicContainer>;
      <http://www.w3.org/ns/ldp#contains> <${origin}/storage/report.pdf>.`);
    return;
  }
  if (['/many-pages.pdf', '/odd-pages.pdf'].includes(url.pathname)) {
    const count = url.pathname === '/odd-pages.pdf' ? 25 : 24;
    const pages = [...objects];
    const references = ['3 0 R'];
    for (let number = 2; number <= count; number += 1) {
      references.push(pages.length + 1 + ' 0 R');
      let entry = objects[2].replace('/StructParents 0', '');
      if (number === 12) {
        entry = entry.replace('[0 0 400 500]', '[0 0 600 300]');
      }
      pages.push(entry);
    }
    pages[1] =
      '<< /Type /Pages /Kids [' +
      references.join(' ') +
      '] /Count ' +
      count +
      ' >>';
    res
      .writeHead(200, { 'Content-Type': 'application/pdf' })
      .end(buildPdf(pages));
    return;
  }
  if (url.pathname === '/outlined.pdf') {
    const outlined = [...objects];
    outlined[1] = '<< /Type /Pages /Kids [3 0 R 11 0 R] /Count 2 >>';
    outlined[8] = '<< /Type /Outlines /First 10 0 R /Last 12 0 R /Count 2 >>';
    outlined[9] =
      '<< /Title (First section) /Parent 9 0 R /Next 12 0 R /Dest [3 0 R /Fit] >>';
    outlined.push(objects[2].replace('/StructParents 0', ''));
    outlined.push(
      '<< /Title (Second section) /Parent 9 0 R /Prev 10 0 R /Dest [11 0 R /Fit] >>'
    );
    res
      .writeHead(200, { 'Content-Type': 'application/pdf' })
      .end(buildPdf(outlined));
    return;
  }
  if (url.pathname === '/rotated.pdf') {
    const rotated = objects.map((entry, index) =>
      index === 2 ? entry.replace('/MediaBox', '/Rotate 90 /MediaBox') : entry
    );
    res
      .writeHead(200, { 'Content-Type': 'application/pdf' })
      .end(buildPdf(rotated));
    return;
  }
  if (url.pathname === '/broken.pdf') {
    res.writeHead(200, { 'Content-Type': 'application/pdf' }).end('Not a PDF');
    return;
  }
  if (url.pathname === '/slow.pdf') {
    res.writeHead(200, { 'Content-Type': 'application/pdf' });
    res.write(pdf.slice(0, 20));
    const timer = setTimeout(() => res.end(pdf.slice(20)), 1000);
    req.on('close', () => clearTimeout(timer));
    return;
  }
  if (url.pathname === '/no-text.pdf') {
    const withoutText = pdf
      .replace(
        /stream\n([\s\S]*?)\nendstream/,
        (_match, content) =>
          'stream\n' +
          'q 0.8 g 20 20 200 300 re f Q'.padEnd(content.length, ' ') +
          '\nendstream'
      )
      .replace(
        '/StructTreeRoot 6 0 R /MarkInfo << /Marked true >> /Outlines 9 0 R',
        (value) => ' '.repeat(value.length)
      );
    res.writeHead(200, { 'Content-Type': 'application/pdf' }).end(withoutText);
    return;
  }
  if (['/report.pdf', '/storage/report.pdf'].includes(url.pathname)) {
    transferBytes += Buffer.byteLength(pdf);
    res.writeHead(200, { 'Content-Type': 'application/pdf' });
    res.end(pdf);
    return;
  }
  try {
    const filename = path.resolve(
      'www',
      '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '')
    );
    if (!filename.startsWith(path.resolve('www') + path.sep)) {
      throw new Error('outside');
    }
    const content = await readFile(filename);
    transferBytes += content.byteLength;
    const types = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      // Deliberately match an already-running pre-PDF dev server: no .mjs MIME.
      '.wasm': 'application/wasm',
      '.css': 'text/css',
      '.svg': 'image/svg+xml',
      '.ttl': 'text/turtle'
    };
    res.writeHead(200, {
      'Content-Type':
        types[path.extname(filename)] || 'application/octet-stream'
    });
    res.end(content);
  }
  catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + server.address().port;
const browser = await startChrome(origin + '/seed');
try {
  const page = await browser.page();
  await page.ready();
  let exception;
  page.once('Runtime.exceptionThrown').then((value) => {
    exception = value;
  });
  const slow = process.env.DOCUMENTS_SLOW === '1';
  if (slow) {
    await page.send('Network.enable');
    await page.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 125 * 1024,
      uploadThroughput: 50 * 1024
    });
  }
  requests.length = 0;
  transferBytes = 0;
  const started = Date.now();
  await page.send('Page.navigate', { url: origin + '/documents/' });
  if (!slow) {
    await page.ready();
  }
  for (let i = 0; i < 1200; i += 1) {
    if (await page.evaluate(() => Boolean(window.muzeSolidDocumentsApp))) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert(
    await page.evaluate(() => Boolean(window.muzeSolidDocumentsApp)),
    await page.evaluate(() => document.body.innerText)
  );
  await page.evaluate(async () => {
    try {
      await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
        location.origin + '/report.pdf'
      );
    }
    catch (error) {
      throw new Error(error.message + ' ' + error.details);
    }
  });
  assert.match(
    await page.evaluate(() => document.body.innerText),
    /page 1 of 1/
  );
  assert.equal(
    await page.evaluate(
      () => muzeSolidDocumentsApp.runtime.pdf.paragraphs.length
    ),
    1
  );
  assert.equal(
    await page.evaluate(
      () => muzeSolidDocumentsApp.data.muzeDocumentsOutline[0].title
    ),
    'First section'
  );
  if (!slow) {
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      // find: the bar above the app bar takes focus and marks matches.
      app.container
        .querySelector('[data-simply-command="muzeDocumentsFindToggle"]')
        .click();
      await new Promise((resolve) => setTimeout(resolve, 100));
      const input = app.container.querySelector('[data-find-input]');
      if (!input.checkVisibility() || document.activeElement !== input) {
        throw new Error('find must open its bar and move focus into it.');
      }
      await app.actions.muzeDocumentsSearch('line');
      if (
        app.runtime.findMatches.length !== 1 ||
        !/^1 of 1, on page 1$/.test(app.data.muzeDocumentsFindStatus) ||
        CSS.highlights.get('muze-document-search-current')?.size !== 1
      ) {
        throw new Error(
          'find must count matches, say where they are and mark the ' +
            'current one: ' +
            app.data.muzeDocumentsFindStatus
        );
      }
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (
        app.data.muzeDocumentsFindBar.hidden !== '' ||
        CSS.highlights.has('muze-document-search-current') ||
        document.activeElement !==
          app.container.querySelector(
            '[data-simply-command="muzeDocumentsFindToggle"]'
          )
      ) {
        throw new Error(
          'Escape must close find, clear its marks and return focus.'
        );
      }
      await app.actions.muzeDocumentsShowSide('contents', true);
      app.commands.muzeDocumentsContentsTab.call(app, null, 'bookmarks');
      const bookmark = app.container.querySelector(
        '[data-simply-command="muzeDocumentsBookmark"]'
      );
      bookmark.elements.label.value = 'Resume fixture';
      await app.commands.muzeDocumentsBookmark.call(app, bookmark);
      await new Promise((resolve) => setTimeout(resolve, 80));
      const saved = app.data.muzeDocumentsBookmarks.find(
        (item) => item.label === 'Resume fixture'
      );
      if (!saved) {
        throw new Error('Bookmark must be listed after creation.');
      }
      await app.commands.muzeDocumentsOpenBookmark.call(app, null, saved.id);
      await app.commands.muzeDocumentsRemoveBookmark.call(app, null, saved.id);
      for (
        let i = 0;
        i < 50 &&
        app.data.muzeDocumentsBookmarks.some((item) => item.id === saved.id);
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      if (
        app.data.muzeDocumentsBookmarks.some((item) => item.id === saved.id)
      ) {
        throw new Error('Removed bookmark must leave the list.');
      }
      app.actions.muzeDocumentsHideSidebars();
    });
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true
    });
    await page.evaluate(async () => {
      for (
        let i = 0;
        i < 100 && !muzeSolidDocumentsApp.runtime.narrowReader;
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    });
    for (const mode of ['find', 'bookmarks']) {
      await page.evaluate(
        '() => (' +
          (async (mode) => {
            const app = muzeSolidDocumentsApp;
            let panel;
            if (mode === 'find') {
              app.commands.muzeDocumentsFindToggle.call(app);
              await new Promise((resolve) => setTimeout(resolve, 100));
              panel = app.container.querySelector('.muze-documents-find');
            }
            else {
              await app.actions.muzeDocumentsShowSide('contents', true);
              app.commands.muzeDocumentsContentsTab.call(app, null, mode);
              await new Promise((resolve) => setTimeout(resolve, 100));
              panel = app.container.querySelector('.muze-documents-contents');
              const form = app.container.querySelector(
                '[data-simply-command="muzeDocumentsBookmark"]'
              );
              form.elements.label.value = '';
              await app.commands.muzeDocumentsBookmark.call(app, form);
              form.elements.label.value = 'Reading place';
              await app.commands.muzeDocumentsBookmark.call(app, form);
              await new Promise((resolve) => setTimeout(resolve, 100));
              window.compactBookmarkIds = app.runtime.bookmarks.state.data.map(
                (item) => item.id
              );
              let open;
              for (let i = 0; i < 50; i += 1) {
                open = [
                  ...app.container.querySelectorAll(
                    '.muze-documents-bookmark-open'
                  )
                ].find((button) => button.innerText.trim() === 'page 1');
                if (open) {
                  break;
                }
                await new Promise((resolve) => setTimeout(resolve, 10));
              }
              if (!open) {
                throw new Error('Unnamed bookmark must display only its page.');
              }
              const row = open.closest('.muze-documents-bookmark-row');
              const remove = row.querySelector(
                '.muze-documents-bookmark-remove'
              );
              if (
                row.offsetHeight > 52 ||
                !remove.checkVisibility() ||
                remove.getAttribute('aria-label') !== 'Remove bookmark' ||
                remove.getBoundingClientRect().width < 32
              ) {
                throw new Error(
                  'Unnamed bookmark layout: ' +
                    JSON.stringify({
                      text: open.innerText,
                      height: row.offsetHeight,
                      html: row.outerHTML
                    })
                );
              }
              const list = row.closest('.muze-documents-bookmark-list');
              const side = row.closest('.muze-documents-contents');
              if (
                Math.abs(
                  row.getBoundingClientRect().left -
                    side.getBoundingClientRect().left
                ) > 1 ||
                !list
              ) {
                throw new Error(
                  'Bookmark rows must span the panel like side links.'
                );
              }
            }
            const bounds = panel.getBoundingClientRect();
            if (
              !panel.checkVisibility() ||
              bounds.left < 0 ||
              bounds.right > innerWidth + 1
            ) {
              throw new Error(
                'Reader navigation must fit the phone viewport: ' +
                  JSON.stringify({
                    bounds: bounds.toJSON(),
                    hidden: panel.hidden,
                    width: innerWidth
                  })
              );
            }
            if (mode === 'find') {
              app.commands.muzeDocumentsFindToggle.call(app);
            }
          }).toString() +
          ')(' +
          JSON.stringify(mode) +
          ')'
      );
      const navigationShot = await page.send('Page.captureScreenshot', {
        format: 'png'
      });
      await writeFile(
        '/tmp/cyc378-' + mode + '.png',
        Buffer.from(navigationShot.data, 'base64')
      );
    }
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      for (const id of window.compactBookmarkIds || []) {
        await app.commands.muzeDocumentsRemoveBookmark.call(app, null, id);
      }
      app.actions.muzeDocumentsHideSidebars();
    });
    for (const width of [390, 1440]) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: width === 390
      });
      await page.evaluate(async () => {
        const app = muzeSolidDocumentsApp;
        await app.commands.muzeDocumentsDialog.call(app, null, 'groups');
        const dialog = app.container.querySelector(
          '[data-document-dialog="groups"]'
        );
        const bounds = dialog.getBoundingClientRect();
        const content = dialog.querySelector(
          '.solid-panel-content'
        );
        if (
          bounds.left < 0 ||
          bounds.right > innerWidth + 1 ||
          bounds.top < 0 ||
          bounds.bottom > innerHeight + 1 ||
          content.scrollWidth > content.clientWidth + 1
        ) {
          throw new Error('Annotation dialog exceeds the available viewport.');
        }
      });
      const dialogShot = await page.send('Page.captureScreenshot', {
        format: 'png'
      });
      await writeFile(
        '/tmp/cyc260-groups-' + width + '.png',
        Buffer.from(dialogShot.data, 'base64')
      );
      await page.evaluate(async () => {
        const app = muzeSolidDocumentsApp;
        await app.actions.solidCloseDialog(
          app.container.querySelector('[data-document-dialog="groups"]')
        );
      });
    }
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await app.actions.muzeDocumentsLoad(location.origin + '/outlined.pdf');
      app.commands.muzeDocumentsContentsTab.call(app, null, 'outline');
    });
    for (const width of [390, 1440]) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: width === 390
      });
      for (const targetPage of [2, 1]) {
        await page.send('Runtime.evaluate', {
          expression:
            'document.documentElement.dataset.outlineTarget = ' + targetPage
        });
        await page.evaluate(async () => {
          const target = Number(document.documentElement.dataset.outlineTarget);
          const app = muzeSolidDocumentsApp;
          await new Promise((resolve) => setTimeout(resolve, 50));
          if (app.data.muzeDocumentsContentsPanel.hidden !== null) {
            app.container
              .querySelector(
                '.muze-documents-tools [aria-controls="muze-documents-contents"]'
              )
              .click();
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          const entry = app.container.querySelectorAll(
            '.muze-documents-outline-list .muze-documents-side-link'
          )[target - 1];
          entry.focus();
          entry.click();
          for (let i = 0; i < 100; i += 1) {
            if (app.data.muzeDocumentsLocation === 'page ' + target + ' of 2') {
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
          await new Promise((resolve) => setTimeout(resolve, 50));
          const narrow = app.actions.muzeDocumentsNarrow();
          const contents = app.container.querySelector(
            '.muze-documents-contents'
          );
          const paper = app.container.querySelector(
            '.muze-documents-paper-scroll'
          );
          if (
            app.runtime.pdf.page !== target ||
            (narrow ? contents.checkVisibility() : !contents.checkVisibility()) ||
            (!narrow &&
              contents.getBoundingClientRect().right >
                paper.getBoundingClientRect().left + 1) ||
            paper.clientWidth < 100 ||
            app.container.querySelector('dialog[open]')
          ) {
            throw new Error(
              'The outline must stay beside desktop pages and close its ' +
                'phone drawer.'
            );
          }
        });
      }
      const shot = await page.send('Page.captureScreenshot', { format: 'png' });
      await writeFile(
        '/tmp/cyc378-outline-' + width + '.png',
        Buffer.from(shot.data, 'base64')
      );
    }
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await app.actions.muzeDocumentsShowSide('contents', false);
      await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
    });
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true
    });
    await page.evaluate(async () => {
      await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
        location.origin + '/many-pages.pdf'
      );
    });
    const scrollPoint = await page.evaluate(() => {
      const bounds = document
        .querySelector('.muze-documents-paper-scroll')
        .getBoundingClientRect();
      // The middle of the pages: a toast can cover the top of the window.
      return {
        x: bounds.left + 50,
        y: bounds.top + bounds.height / 2,
        delta: bounds.height * 1.4
      };
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: scrollPoint.x,
      y: scrollPoint.y,
      deltaX: 0,
      deltaY: scrollPoint.delta
    });
    await page.evaluate(async () => {
      for (
        let i = 0;
        i < 100 && muzeSolidDocumentsApp.runtime.page === 1;
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (muzeSolidDocumentsApp.runtime.page === 1) {
        const paper = document.querySelector('.muze-documents-paper-scroll');
        const bounds = paper.getBoundingClientRect();
        throw new Error(
          'Native scrolling did not advance to another page: ' +
            JSON.stringify({
              scrollTop: paper.scrollTop,
              scrollHeight: paper.scrollHeight,
              clientHeight: paper.clientHeight,
              hit: document.elementFromPoint(
                bounds.left + 50,
                bounds.top + bounds.height / 2
              )?.className
            })
        );
      }
      document.querySelector('.muze-documents-paper-scroll').focus();
    });
    for (const [key, code, target] of [
      ['End', 35, 24],
      ['Home', 36, 1]
    ]) {
      await page.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key,
        code: key,
        windowsVirtualKeyCode: code
      });
      await page.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key,
        code: key,
        windowsVirtualKeyCode: code
      });
      await page.send('Runtime.evaluate', {
        expression: 'document.documentElement.dataset.scrollTarget = ' + target
      });
      await page.evaluate(async () => {
        const target = Number(document.documentElement.dataset.scrollTarget);
        const app = muzeSolidDocumentsApp;
        for (let i = 0; i < 200; i += 1) {
          if (
            app.runtime.pdf.page === target &&
            app.runtime.pdf.layer?.textContent &&
            !app.runtime.pdf.views.has(target === 24 ? 1 : 24)
          ) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        const pdf = app.runtime.pdf;
        if (
          pdf.page !== target ||
          !pdf.layer?.textContent ||
          pdf.views.size > 8 ||
          pdf.views.has(target === 24 ? 1 : 24)
        ) {
          throw new Error(
            'Scrolling must render the destination and release distant canvases: ' +
              pdf.page +
              '/' +
              pdf.views.size
          );
        }
        const text = document
          .createTreeWalker(pdf.layer, NodeFilter.SHOW_TEXT)
          .nextNode();
        const range = document.createRange();
        range.setStart(text, 0);
        range.setEnd(text, Math.min(10, text.length));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        if (pdf.selection()?.page !== target) {
          throw new Error(
            'Text selection was anchored to the wrong scrolled page.'
          );
        }
        getSelection().removeAllRanges();
        document.querySelector('.muze-documents-paper-scroll').focus();
      });
    }
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await app.actions.muzeDocumentsShow(12);
      const surface = app.container.querySelector(
        '[data-pdf-page="12"] [data-pdf-surface]'
      );
      if (surface.clientWidth <= surface.clientHeight) {
        throw new Error(
          'Mixed page dimensions were not learned on navigation.'
        );
      }
      await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
    });
  }
  if (!slow) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await app.actions.muzeDocumentsLoad(location.origin + '/many-pages.pdf');
      // "whole page": one or two at a time show their pages entirely.
      // (With "fit the width" they fill the room and may scroll; see
      // documents-landscape-browser.)
      await app.commands.muzeDocumentsSize.call(app, null, 'page');
      await app.actions.muzeDocumentsShow(13, 0.25);
      const mode = app.container.querySelector('#muze-documents-reading-mode');
      for (const value of ['single', 'spread', 'continuous']) {
        mode.value = value;
        await app.commands.muzeDocumentsReadingMode.call(app, mode);
        const visible = [
          ...app.container.querySelectorAll('[data-pdf-page]')
        ].filter((node) => !node.hidden);
        const expected = value === 'single' ? 1 : value === 'spread' ? 2 : 24;
        if (visible.length !== expected || app.runtime.page !== 13) {
          throw new Error(
            'Reading mode must preserve page identity and visible page count: ' +
              value
          );
        }
        if (value !== 'continuous') {
          const paper = app.container.querySelector(
            '.muze-documents-paper-scroll'
          );
          if (
            paper.scrollHeight > paper.clientHeight ||
            paper.scrollWidth > paper.clientWidth
          ) {
            throw new Error(
              'Whole pages must fit at default zoom: ' +
                JSON.stringify({
                  mode: value,
                  client: [paper.clientWidth, paper.clientHeight],
                  scroll: [paper.scrollWidth, paper.scrollHeight]
                })
            );
          }
        }
        if (value === 'spread') {
          const left = visible[0].getBoundingClientRect();
          const right = visible[1].getBoundingClientRect();
          if (Math.abs(left.top - right.top) > 1 || right.left < left.right) {
            throw new Error(
              'Spread pages must be side by side without overlap.'
            );
          }
          const text = document
            .createTreeWalker(
              visible[1].querySelector('.textLayer'),
              NodeFilter.SHOW_TEXT
            )
            .nextNode();
          const selection = document.createRange();
          selection.setStart(text, 0);
          selection.setEnd(text, Math.min(10, text.length));
          getSelection().removeAllRanges();
          getSelection().addRange(selection);
          if (app.runtime.pdf.selection()?.page !== 14) {
            throw new Error(
              'Text selections on the second spread page must retain that page identity.'
            );
          }
          getSelection().removeAllRanges();
          if (app.runtime.pdf.views.size > 2) {
            throw new Error(
              'Spread mode must retain only its visible page renderers.'
            );
          }
        }
      }
      mode.value = 'spread';
      await app.commands.muzeDocumentsReadingMode.call(app, mode);
      app.container.querySelector('.muze-documents-paper-scroll').focus();
      await app.commands.muzeDocumentsPage.call(app, null, 1);
      if (app.runtime.page !== 15) {
        throw new Error('Next spread must advance by two pages.');
      }
      await app.commands.muzeDocumentsPage.call(app, null, -1);
      if (app.runtime.page !== 13) {
        throw new Error('Previous spread must return to the prior pair.');
      }
      await app.actions.muzeDocumentsShow(24);
      if (
        app.runtime.page !== 24 ||
        [...app.container.querySelectorAll('[data-pdf-page]')]
          .filter((node) => !node.hidden)
          .map((node) => Number(node.dataset.pdfPage))
          .join(',') !== '23,24'
      ) {
        throw new Error(
          'Direct navigation must retain the exact target in its spread.'
        );
      }
      const previous = app.container.querySelector(
        '.muze-documents-turn-previous'
      );
      const next = app.container.querySelector('.muze-documents-turn-next');
      if (!next.hidden || previous.hidden) {
        throw new Error('Only Back should be offered on the final spread.');
      }
      await app.actions.muzeDocumentsShow(2);
      if (!previous.hidden || next.hidden) {
        throw new Error('Only Forward should be offered on the first spread.');
      }
      await app.actions.muzeDocumentsLoad(location.origin + '/odd-pages.pdf');
      if (app.runtime.readingMode !== 'spread') {
        throw new Error('Reading mode must carry to another document.');
      }
      await app.actions.muzeDocumentsShow(25);
      if (
        [...app.container.querySelectorAll('[data-pdf-page]')].filter(
          (node) => !node.hidden
        ).length !== 1
      ) {
        throw new Error(
          'The last odd spread must show its remaining page alone.'
        );
      }
      await app.actions.muzeDocumentsLoad(location.origin + '/many-pages.pdf');
      mode.value = 'continuous';
      await app.commands.muzeDocumentsReadingMode.call(app, mode);
      if (!previous.hidden || !next.hidden) {
        throw new Error('Continuous scrolling should hide both edge chevrons.');
      }
      await app.actions.muzeDocumentsSearch('line');
      // Landscape page 12 clips the fixture text outside its MediaBox.
      if (app.runtime.findMatches.length !== 23) {
        throw new Error(
          'find must retain matches from every text-bearing page: ' +
            app.runtime.findMatches.length
        );
      }
      app.runtime.findAt = app.runtime.findMatches.findIndex(
        (match) => match.page === 13
      );
      await app.actions.muzeDocumentsShowMatch(0);
      if (
        app.runtime.page !== 13 ||
        CSS.highlights.get('muze-document-search-current')?.size !== 1 ||
        !/^\d+ of 23, on pages 1, 2, 3/.test(app.data.muzeDocumentsFindStatus)
      ) {
        throw new Error(
          'A match on another page must go there and mark it: ' +
            app.data.muzeDocumentsFindStatus
        );
      }
      if (
        app.data.muzeDocumentsThumbnails.filter(
          (row) => row.attributes['data-hit'] === ''
        ).length !== 23
      ) {
        throw new Error('Pages with a match must be marked among thumbnails.');
      }
      app.actions.muzeDocumentsClearFind();
      await app.actions.muzeDocumentsShow(12, 0.25);
      // Both side panels open beside the pages, which fit between them and
      // keep the reading place.
      // The commands open them and remember that on this device; leave a
      // panel that is already open as it is.
      for (const [name, panel] of [
        ['contents', 'muzeDocumentsContentsPanel'],
        ['notes', 'muzeDocumentsNotesPanel']
      ]) {
        if (app.data[panel].hidden !== null) {
          await app.commands.muzeDocumentsSide.call(app, null, name);
        }
        else {
          await app.runtime.readerState.save({
            settings: {
              [name === 'notes' ? 'annotationsOpen' : 'contentsOpen']: true
            }
          });
        }
      }
      for (let i = 0; i < 50 && app.runtime.positioning; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
      const paperScroll = app.container.querySelector(
        '.muze-documents-paper-scroll'
      );
      const contentsPanel = app.container.querySelector(
        '.muze-documents-contents'
      );
      const notesPanel = app.container.querySelector('.muze-documents-notes');
      if (
        paperScroll.scrollWidth > paperScroll.clientWidth + 1 ||
        contentsPanel.getBoundingClientRect().right >
          paperScroll.getBoundingClientRect().left + 1 ||
        notesPanel.getBoundingClientRect().left <
          paperScroll.getBoundingClientRect().right - 1 ||
        app.runtime.page !== 12
      ) {
        throw new Error(
          'Pages must fit between the side panels and keep their place: ' +
            JSON.stringify({
              scroll: paperScroll.scrollWidth,
              client: paperScroll.clientWidth,
              page: app.runtime.page
            })
        );
      }
      const firstEntry = contentsPanel
        .querySelector('.muze-documents-side-link')
        .getBoundingClientRect();
      if (firstEntry.left - contentsPanel.getBoundingClientRect().left > 1) {
        throw new Error('Outline entries must span the panel as side links.');
      }
      await app.commands.muzeDocumentsZoom.call(app, null, 0.25);
      await app.actions.muzeDocumentsShow(12, 0.25);
      await app.commands.muzeDocumentsContentsTab.call(app, null, 'bookmarks');
      const bookmarkForm = app.container.querySelector(
        '[data-simply-command="muzeDocumentsBookmark"]'
      );
      bookmarkForm.elements.label.value = 'Global reading place';
      await app.commands.muzeDocumentsBookmark.call(app, bookmarkForm);
      await new Promise((resolve) => setTimeout(resolve, 80));
      window.resumeBookmark = app.data.muzeDocumentsBookmarks.find(
        (item) => item.label === 'Global reading place'
      ).id;
      for (const page of [15, 2, 1]) {
        await app.runtime.readerState.save({
          bookmark: {
            document: app.runtime.document,
            digest: app.runtime.digest,
            page,
            fraction: 0,
            readAt: Date.now(),
            id: 'urn:uuid:page-sort-' + page,
            label: ''
          }
        });
      }
      await app.actions.muzeDocumentsBookmarks();
      await new Promise((resolve) => setTimeout(resolve, 80));
      const pages = app.data.muzeDocumentsBookmarks
        .filter((item) => item.document === app.runtime.document)
        .map((item) => item.page);
      if (pages.some((page, index) => index && page < pages[index - 1])) {
        throw new Error(
          'Bookmarks must sort numerically by page, starting at page 1.'
        );
      }
      for (const page of [15, 2, 1]) {
        await app.runtime.readerState.save({
          removeBookmark: 'urn:uuid:page-sort-' + page
        });
      }
      await app.actions.muzeDocumentsBookmarks();

      app.actions.muzeDocumentsHideSidebars();
      await app.actions.muzeDocumentsFlushReader();
      await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
      if (
        app.runtime.zoom !== 1.25 ||
        app.data.muzeDocumentsContentsPanel.hidden !== null ||
        app.data.muzeDocumentsNotesPanel.hidden !== null ||
        app.runtime.contentsTab !== 'bookmarks'
      ) {
        throw new Error('Reader settings did not carry to another document.');
      }
      await app.commands.muzeDocumentsOpenBookmark.call(
        app,
        null,
        window.resumeBookmark
      );
      if (
        app.data.muzeDocumentsContentsPanel.hidden !== null ||
        app.data.muzeDocumentsBookmarksPanel.hidden !== null ||
        app.data.muzeDocumentsOutlinePanel.hidden === null ||
        app.data.muzeDocumentsThumbnailsPanel.hidden === null ||
        app.data.muzeDocumentsBookmarksTab['aria-pressed'] !== 'true'
      ) {
        throw new Error(
          'Following a bookmark to another document keeps its tab open.'
        );
      }
      for (const tab of ['outline', 'pages', 'bookmarks']) {
        await app.commands.muzeDocumentsContentsTab.call(app, null, tab);
        await new Promise((resolve) => setTimeout(resolve, 80));
        const panels = [
          '.muze-documents-outline',
          '.muze-documents-thumbnails',
          '.muze-documents-bookmarks'
        ].map((selector) => app.container.querySelector(selector));
        const pressed = [
          ...app.container.querySelectorAll(
            '.muze-documents-tabs [aria-pressed="true"]'
          )
        ];
        if (
          panels.filter((panel) => panel.checkVisibility()).length !== 1 ||
          pressed.length !== 1 ||
          pressed[0].textContent.trim() !== tab
        ) {
          throw new Error('Each contents tab shows alone: ' + tab);
        }
      }

      const position = app.actions.muzeDocumentsCapturePosition();
      if (position.page !== 12 || Math.abs(position.fraction - 0.25) > 0.03) {
        throw new Error(
          'Reopening lost the per-document reading position: ' +
            JSON.stringify(position)
        );
      }
      await app.actions.muzeDocumentsFlushReader();
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      const mode = app.container.querySelector('#muze-documents-reading-mode');
      mode.value = 'single';
      await app.commands.muzeDocumentsReadingMode.call(app, mode);
      app.container.querySelector('.muze-documents-paper-scroll').focus();
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'PageDown',
      code: 'PageDown',
      windowsVirtualKeyCode: 34
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'PageDown',
      code: 'PageDown',
      windowsVirtualKeyCode: 34
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      for (let i = 0; i < 100 && app.runtime.page !== 13; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (app.runtime.page !== 13) {
        throw new Error('Native PageDown must navigate in single-page mode.');
      }
      const mode = app.container.querySelector('#muze-documents-reading-mode');
      mode.value = 'spread';
      await app.commands.muzeDocumentsReadingMode.call(app, mode);
    });
    await page.evaluate(() => {
      const app = muzeSolidDocumentsApp;
      const trigger = app.container.querySelector(
        '#muze-documents-reading-mode'
      );
      const sibling = app.container.querySelector(
        '.muze-documents-tools > .solid-command:not([hidden])'
      );
      const box = trigger.getBoundingClientRect();
      const siblingBox = sibling.getBoundingClientRect();
      if (
        Math.abs(box.height - siblingBox.height) > 1 ||
        box.height < 44 ||
        trigger.textContent.trim() !== 'view' ||
        !trigger.querySelector('.solid-command-icon')
      ) {
        throw new Error(
          'view is a labelled command like the others in the app bar: ' +
            JSON.stringify({ box, siblingBox, text: trigger.textContent })
        );
      }
      trigger.focus();
    });
    // Give the same spread enough height to fill the width.
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 1300, deviceScaleFactor: 1, mobile: false
    });
    const pressReaderKey = async (key, code, keyCode) => {
      await page.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key,
        code,
        windowsVirtualKeyCode: keyCode,
        ...(key === 'Enter' ? { text: '\r' } : {})
      });
      await page.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key,
        code,
        windowsVirtualKeyCode: keyCode
      });
    };
    await pressReaderKey('Enter', 'Enter', 13);
    for (
      let i = 0;
      i < 3 &&
      (await page.evaluate(() => document.activeElement.textContent.trim())) !==
        'one at a time';
      i += 1
    ) {
      await pressReaderKey('ArrowDown', 'ArrowDown', 40);
    }
    await pressReaderKey('Enter', 'Enter', 13);
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      for (
        let i = 0;
        i < 100 &&
        (app.runtime.readingMode !== 'single' || app.runtime.positioning);
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      const trigger = app.container.querySelector(
        '#muze-documents-reading-mode'
      );
      if (
        app.runtime.readingMode !== 'single' ||
        document.activeElement !== trigger ||
        app.container
          .querySelector('#muze-documents-reading-menu')
          .matches(':popover-open')
      ) {
        throw new Error(
          'Keyboard mode selection: ' +
            JSON.stringify({
              mode: app.runtime.readingMode,
              positioning: app.runtime.positioning,
              open: app.container
                .querySelector('#muze-documents-reading-menu')
                .matches(':popover-open'),
              focus: document.activeElement?.outerHTML,
              status: app.data.muzeDocumentsStatus
            })
        );
      }
    });
    await pressReaderKey('ArrowUp', 'ArrowUp', 38);
    // ArrowUp from the trigger starts at the last item; the view menu also
    // holds the size and zoom items below the reading modes.
    const viewMenuItems = await page.evaluate(
      () =>
        document.querySelectorAll(
          '#muze-documents-reading-menu .solid-menu-item'
        ).length
    );
    for (
      let i = 0;
      i < viewMenuItems &&
      (await page.evaluate(() => document.activeElement.textContent.trim())) !==
        'two side by side';
      i += 1
    ) {
      await pressReaderKey('ArrowUp', 'ArrowUp', 38);
    }
    const modeMenuShot = await page.send('Page.captureScreenshot', {
      format: 'png'
    });
    await writeFile(
      '/tmp/cyc272-mode-menu.png',
      Buffer.from(modeMenuShot.data, 'base64')
    );
    await pressReaderKey('Enter', 'Enter', 13);
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      for (
        let i = 0;
        i < 100 &&
        (app.runtime.readingMode !== 'spread' ||
          app.runtime.positioning);
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (app.runtime.readingMode !== 'spread') {
        throw new Error(
          'Arrow navigation must permit selecting the two-page option.'
        );
      }
      await app.commands.muzeDocumentsZoom.call(app, null, -0.25);
      const viewport = app.container
        .querySelector('.muze-documents-paper-scroll')
        .getBoundingClientRect();
      const pages = [
        ...app.container.querySelectorAll('[data-pdf-page]')
      ].filter((node) => !node.hidden);
      window.spreadInitialWidth =
        pages[1].getBoundingClientRect().right -
        pages[0].getBoundingClientRect().left;
      const paper = app.container.querySelector('.muze-documents-paper-scroll');
      if (window.spreadInitialWidth < (paper.clientWidth - 24) * 0.95) {
        throw new Error(
          'The spread must use the available reading width by default.'
        );
      }
      if (pages[1].getBoundingClientRect().right > viewport.right + 1) {
        throw new Error(
          'Two pages must fit the paper viewport at normal zoom: ' +
            JSON.stringify({
              zoom: app.runtime.zoom,
              width: app.runtime.readerWidth,
              viewport: viewport.toJSON(),
              pages: pages.map((page) => page.getBoundingClientRect().toJSON())
            })
        );
      }
    });
    const spreadShot = await page.send('Page.captureScreenshot', {
      format: 'png'
    });
    await writeFile(
      '/tmp/cyc272-spread.png',
      Buffer.from(spreadShot.data, 'base64')
    );
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      // Closing the contents panel gives the spread its room.
      await app.commands.muzeDocumentsSide.call(app, null, 'contents');
      const paper = app.container.querySelector('.muze-documents-paper-scroll');
      for (let i = 0; i < 100; i += 1) {
        const pages = [
          ...app.container.querySelectorAll('[data-pdf-page]')
        ].filter((node) => !node.hidden);
        const width =
          pages[1].getBoundingClientRect().right -
          pages[0].getBoundingClientRect().left;
        if (
          !app.runtime.positioning &&
          width >= (paper.clientWidth - 24) * 0.95 &&
          width > window.spreadInitialWidth + 100
        ) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error(
        'Closing a sidebar must let the spread fill the newly available width.'
      );
    });
    for (const [width, height] of [
      [390, 844],
      [2200, 1300],
      [2200, 660],
      [1440, 844]
    ]) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: width === 390
      });
      await page.evaluate(async () => {
        const app = muzeSolidDocumentsApp;
        const expected = innerWidth < 720 ? 'single' : 'spread';
        for (
          let i = 0;
          i < 100 &&
          (app.runtime.effectiveReadingMode !== expected ||
            app.runtime.positioning);
          i += 1
        ) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        if (
          app.runtime.readingMode !== 'spread' ||
          app.runtime.effectiveReadingMode !== expected ||
          app.runtime.page !== 13
        ) {
          throw new Error(
            'Spread preference must survive a narrow-screen fallback and widening.'
          );
        }
      });
      // Whole pages fit the room they have now, as wide as its height
      // allows.
      await page.evaluate(async () => {
        const paper = document.querySelector('.muze-documents-paper-scroll');
        const spread = innerWidth >= 720;
        for (let frame = 0; frame < 120; frame += 1) {
          const pages = paper.querySelectorAll(
            '[data-pdf-page]:not([hidden]) canvas'
          );
          const expected = Math.min(
            // Whole pages fit below the document's header.
            ((paper.clientHeight -
              paper.querySelector('.muze-documents-head').offsetHeight) *
              400) /
              500,
            spread ? (paper.clientWidth - 4) / 2 : paper.clientWidth
          );
          if (
            pages.length === (spread ? 2 : 1) &&
            [...pages].every(
              (canvas) =>
                Math.abs(canvas.getBoundingClientRect().width - expected) <= 1
            ) &&
            paper.scrollHeight === paper.clientHeight &&
            paper.scrollWidth === paper.clientWidth
          ) {
            return;
          }
          await new Promise(requestAnimationFrame);
        }
        const pages = paper.querySelectorAll(
          '[data-pdf-page]:not([hidden]) canvas'
        );
        throw new Error(
          'The entire page or pair must fit the room: ' +
            JSON.stringify({
              viewport: [innerWidth, innerHeight],
              client: [paper.clientWidth, paper.clientHeight],
              scroll: [paper.scrollWidth, paper.scrollHeight],
              widths: [...pages].map(
                (canvas) => canvas.getBoundingClientRect().width
              )
            })
        );
      });
      // Exercise the actual hit targets, including the narrow single-page fallback.
      for (const direction of ['next', 'previous']) {
        const turns = await page.evaluate(() =>
          Object.fromEntries(
            [...document.querySelectorAll('.muze-documents-turn')].map(
              (button) => [
                button.dataset.simplyValue,
                button.getBoundingClientRect().toJSON()
              ]
            )
          )
        );
        const point = turns[direction === 'next' ? '1' : '-1'];
        const x = point.x + point.width / 2;
        const y = point.y + point.height / 2;
        assert.ok(
          point.width >= 44 && point.height >= 44,
          JSON.stringify({ width, direction, point })
        );
        if (width === 390) {
          await page.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x, y }]
          });
          await page.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: []
          });
        }
        else {
          for (const type of ['mousePressed', 'mouseReleased']) {
            await page.send('Input.dispatchMouseEvent', {
              type,
              x,
              y,
              button: 'left',
              clickCount: 1
            });
          }
        }
        const expected =
          direction === 'previous' ? 13 : width === 390 ? 14 : 15;
        let current;
        for (let attempt = 0; attempt < 100; attempt += 1) {
          current = await page.evaluate(
            () => muzeSolidDocumentsApp.runtime.page
          );
          if (current === expected) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        assert.equal(
          current,
          expected,
          'Edge chevron should turn the visible page or spread.'
        );
      }
      if (width === 1440) {
        await page.evaluate(async () => {
          const app = muzeSolidDocumentsApp;
          const paper = app.container.querySelector(
            '.muze-documents-paper-scroll'
          );
          await app.commands.muzeDocumentsZoom.call(app, null, 0.25);
          if (paper.scrollHeight <= paper.clientHeight) {
            throw new Error('Explicit zoom-in should allow a taller page.');
          }
          await app.commands.muzeDocumentsZoom.call(app, null, -0.5);
          // A whole page as fitted now (see above), shrunk by the zoom.
          const fittedWidth = Math.min(
            ((paper.clientHeight -
              paper.querySelector('.muze-documents-head').offsetHeight) *
              400) /
              500,
            (paper.clientWidth - 4) / 2
          );
          const shownWidth = paper
            .querySelector('[data-pdf-page]:not([hidden]) canvas')
            .getBoundingClientRect().width;
          if (
            Math.abs(shownWidth - fittedWidth * app.runtime.zoom) > 1 ||
            paper.scrollHeight !== paper.clientHeight
          ) {
            throw new Error(
              'Zoom-out should honor the target size when it fits: ' +
                JSON.stringify({
                  fittedWidth,
                  shownWidth,
                  zoom: app.runtime.zoom,
                  client: [paper.clientWidth, paper.clientHeight],
                  scroll: [paper.scrollWidth, paper.scrollHeight]
                })
            );
          }
          await app.commands.muzeDocumentsZoom.call(app, null, 0.25);
        });
      }
      const shot = await page.send('Page.captureScreenshot', { format: 'png' });
      await writeFile(
        '/tmp/cyc272-pages-' + width + '.png',
        Buffer.from(shot.data, 'base64')
      );
    }
    // Zoom while there is enough room, then narrow the reader while zoomed.
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 2200,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await app.commands.muzeDocumentsZoom.call(app, null, 0.25);
    });
    for (const width of [2200, 1200, 2200]) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: false
      });
      await page.evaluate(async () => {
        const app = muzeSolidDocumentsApp;
        const expected = innerWidth === 1200 ? 'single' : 'spread';
        const paper = app.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        for (let frame = 0; frame < 120; frame += 1) {
          const pages = paper.querySelectorAll(
            '[data-pdf-page]:not([hidden]) canvas'
          );
          if (
            !app.runtime.positioning &&
            app.runtime.effectiveReadingMode === expected &&
            pages.length === (expected === 'spread' ? 2 : 1) &&
            (expected === 'single' || paper.scrollWidth === paper.clientWidth) &&
            app.runtime.page === 13 &&
            app.runtime.zoom === 1.25 &&
            app.runtime.readingMode === 'spread'
          ) {
            return;
          }
          await new Promise(requestAnimationFrame);
        }
        throw new Error(
          'Zoomed spread must fall back before overflowing and return when it fits.'
        );
      });
    }
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await app.commands.muzeDocumentsZoom.call(app, null, -0.25);
    });
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      const mode = app.container.querySelector('#muze-documents-reading-mode');
      mode.value = 'continuous';
      await app.commands.muzeDocumentsReadingMode.call(app, mode);
      await app.commands.muzeDocumentsZoom.call(app, null, 0.25);
      await app.actions.muzeDocumentsShow(12, 0.25);
      mode.value = 'spread';
      await app.commands.muzeDocumentsReadingMode.call(app, mode);
      await app.actions.muzeDocumentsFlushReader();
    });
    await page.send('Page.reload');
    await page.ready();
    await page.evaluate(async () => {
      for (let i = 0; i < 100 && !window.muzeSolidDocumentsApp; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      const app = muzeSolidDocumentsApp;
      await app.actions.muzeDocumentsLoad(location.origin + '/many-pages.pdf');
      const position = app.actions.muzeDocumentsCapturePosition();
      if (
        app.runtime.zoom !== 1.25 ||
        app.runtime.readingMode !== 'spread' ||
        position.page !== 12 ||
        Math.abs(position.fraction - 0.25) > 0.03 ||
        app.data.muzeDocumentsNotesPanel.hidden !== null
      ) {
        throw new Error(
          'Reader preferences or page position did not survive reload: ' +
            JSON.stringify({
              position,
              zoom: app.runtime.zoom,
              mode: app.runtime.readingMode,
              notes: app.data.muzeDocumentsNotesPanel.hidden
            })
        );
      }
      await app.runtime.readerState.save({
        settings: {
          zoom: 1,
          mode: 'continuous',
          size: 'width',
          contentsOpen: false,
          annotationsOpen: false
        }
      });
      await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
    });
  }
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  if (slow) {
    console.log('Cold PDF page at 125 KiB/s, 150 ms (uncompressed fixture):', {
      milliseconds: Date.now() - started,
      bytes: transferBytes,
      requests: requests.length
    });
  }
  assert(
    !requests.some((url) => url.includes('cobalt')),
    'reading does not load Cobalt'
  );
  // note on this page is in more: open the menu and choose it by keyboard.
  await page.evaluate(async () => {
    document.querySelector('#muze-documents-more').click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    document
      .querySelector('[data-simply-command="muzeDocumentsPageNote"]')
      .focus();
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    text: '\r',
    code: 'Enter',
    windowsVirtualKeyCode: 13
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13
  });
  await page.evaluate(async () => {
    for (
      let i = 0;
      i < 100 && !muzeSolidDocumentsApp.runtime.noteEditor;
      i += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (!muzeSolidDocumentsApp.runtime.noteEditor) {
      throw new Error(
        'Keyboard page annotation did not open. ' +
          document.activeElement?.outerHTML +
          ' ' +
          document.body.innerText
      );
    }
  });
  if (slow) {
    console.log('Cold PDF plus first annotation editor:', {
      milliseconds: Date.now() - started,
      bytes: transferBytes,
      requests: requests.length
    });
    await page.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
  }
  await page.evaluate(() => {
    const editor = muzeSolidDocumentsApp.runtime.noteEditor.editor;
    editor.focus();
  });
  await page.send('Input.insertText', { text: 'My personal note' });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    const composer = app.container.querySelector('[data-note-composer]');
    if (
      !composer.checkVisibility() ||
      !app.container.querySelector('.muze-documents-notes').checkVisibility() ||
      composer.textContent.includes('Use note') ||
      composer.textContent.includes('Export draft') ||
      !composer.querySelector('[data-note-editor]').contains(
        document.activeElement
      )
    ) {
      throw new Error(
        'Writing a note happens in the composer in the notes panel.'
      );
    }
    app.runtime.noteEditor.editor.focus(0, 2);
    app.actions.muzeDocumentsNoteSelection();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    app.container
      .querySelector(
        '[data-simply-command="muzeDocumentsFormat"][data-simply-value="strong"]'
      )
      .click();
    await app.commands.muzeDocumentsLink.call(app);
    const link = app.container.querySelector(
      '[data-document-dialog="annotation-link"]'
    );
    if (!link.open || !composer.checkVisibility()) {
      throw new Error(
        'The link dialog must open above the composer, which stays.'
      );
    }
    link.querySelector('[name="href"]').value = 'https://example.org/reference';
    await app.commands.muzeDocumentsApplyLink.call(
      app,
      link.querySelector('form')
    );
    if (
      link.open ||
      !app.runtime.noteEditor.editor
        .getValue()
        .annotations.some((item) =>
          item.tag.includes('https://example.org/reference')
        )
    ) {
      throw new Error(
        'The hyperlink was not applied: ' +
          app.data.muzeDocumentsLinkStatus +
          ' ' +
          JSON.stringify(app.runtime.noteRange) +
          ' ' +
          JSON.stringify(app.runtime.noteEditor.editor.getValue())
      );
    }
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    app.actions.muzeDocumentsNotePosition();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const toolbar = app.container.querySelector('[data-note-formatting]');
    const save = app.container.querySelector(
      // The composer form saves; its submit button is Save.
      '[data-note-composer] button:not([type="button"])'
    );
    const a = toolbar.getBoundingClientRect();
    const b = save.getBoundingClientRect();
    if (
      a.left < b.right &&
      a.right > b.left &&
      a.top < b.bottom &&
      a.bottom > b.top
    ) {
      throw new Error(
        'The floating formatting toolbar obscures Save: ' +
          JSON.stringify({
            viewport: [innerWidth, innerHeight],
            toolbar: a.toJSON(),
            save: b.toJSON(),
            style: toolbar.getAttribute('style')
          })
      );
    }
  });
  const annotationScreenshot = await page.send('Page.captureScreenshot', {
    format: 'png'
  });
  await writeFile(
    '/tmp/cyc260-annotation-dialog.png',
    Buffer.from(annotationScreenshot.data, 'base64')
  );

  await page.evaluate(async () => {
    await muzeSolidDocumentsApp.runtime.editorPending;
    const editor = muzeSolidDocumentsApp.runtime.noteEditor.editor;
    editor.focus(editor.getText().length);
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    modifiers: 2,
    code: 'Enter',
    text: '\r',
    windowsVirtualKeyCode: 13
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    modifiers: 2,
    code: 'Enter',
    windowsVirtualKeyCode: 13
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    if (app.data.muzeDocumentsNotesPanel.hidden !== null) {
      document
        .querySelector(
          '.muze-documents-tools [aria-controls="muze-documents-annotations"]'
        )
        .click();
    }
    for (
      let i = 0;
      i < 100 &&
      (muzeSolidDocumentsApp.runtime.noteEditor ||
        !document.body.innerText.includes('My personal note'));
      i += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  });
  assert.match(
    await page.evaluate(() => document.body.innerText),
    /My personal note/
  );
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await page.evaluate(() => muzeSolidDocumentsApp.actions.muzeDocumentsShow(1));
  const screenshot = await page.send('Page.captureScreenshot', {
    format: 'png'
  });
  await writeFile(
    '/tmp/cyc260-documents-phone.png',
    Buffer.from(screenshot.data, 'base64')
  );
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    const note = app.runtime.group.annotations()[0];
    const native = app.runtime.group.fragment(note.id);
    if (
      !native?.annotations.some((item) =>
        item.tag.includes('https://example.org/reference')
      )
    ) {
      throw new Error('Saving the annotation lost its native Cobalt fragment.');
    }
    await app.actions.muzeDocumentsEdit(note.id);
    app.runtime.noteEditor.editor.focus();
  });
  await page.send('Input.insertText', { text: 'Unsent draft' });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    await app.runtime.editorPending;
    if (!(await app.runtime.editorSource.load()).includes('Unsent draft')) {
      throw new Error('Native typing was not preserved as a draft.');
    }
    let blocked = false;
    try {
      await app.runtime.host.beforeAccountLeave();
    }
    catch {
      blocked = true;
    }
    if (!blocked) {
      throw new Error('Account change did not protect the editor.');
    }
  });
  await page.send('Page.reload');
  await page.ready();
  await page.evaluate(async () => {
    for (let i = 0; i < 100 && !window.muzeSolidDocumentsApp; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    try {
      await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
        location.origin + '/report.pdf'
      );
    }
    catch (error) {
      throw new Error(error.message + ' ' + error.details);
    }
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    if (app.data.muzeDocumentsNotesPanel.hidden !== null) {
      document
        .querySelector(
          '.muze-documents-tools [aria-controls="muze-documents-annotations"]'
        )
        .click();
    }
    for (
      let i = 0;
      i < 100 &&
      (muzeSolidDocumentsApp.runtime.noteEditor ||
        !document.body.innerText.includes('My personal note'));
      i += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  });
  assert.match(
    await page.evaluate(() => document.body.innerText),
    /My personal note/
  );
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    const savedHtml = app.runtime.group.annotations()[0].html;
    await app.actions.muzeDocumentsEdit(app.runtime.group.annotations()[0].id);
    if (
      !app.runtime.noteEditor.editor.getValue().text.includes('Unsent draft')
    ) {
      throw new Error('Unsubmitted draft did not survive reload.');
    }
    await app.commands.muzeDocumentsCloseNote.call(app);
    if (app.runtime.group.annotations()[0].html !== savedHtml) {
      throw new Error('Closing recovered edits changed the saved note.');
    }
    if (!(await app.runtime.editorSource.load()).includes('Unsent draft')) {
      throw new Error('Closing the editor lost its local draft.');
    }
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    const group = app.runtime.group;
    app.runtime.host.preferences.noteBodyProvider = {
      url: location.origin + '/documents/'
    };
    window.pendingNoteEdit = app.actions.muzeDocumentsEdit(
      group.annotations()[0].id
    );
  });
  await page.evaluate(async () => {
    let editor;
    for (let i = 0; i < 200; i += 1) {
      editor = document.querySelector('.muze-solid-ui-capability-frame')
        ?.contentWindow.muzeSolidDocumentsApp;
      if (editor?.runtime.noteEditor) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (!editor?.runtime.noteEditor) {
      throw new Error('Default editor capability did not open.');
    }
    editor.runtime.noteEditor.editor.setValue({
      text: 'Edited through capability',
      annotations: []
    });
    // The caller can release the iframe before the child command returns.
    const finishing = editor.actions.muzeDocumentsFinishNote(true);
    await Promise.race([window.pendingNoteEdit, finishing]);
    await window.pendingNoteEdit;
    if (
      muzeSolidDocumentsApp.runtime.group.annotations()[0].html !==
      'Edited through capability'
    ) {
      throw new Error('Default editor did not return portable HTML.');
    }
    window.pendingNoteEdit = muzeSolidDocumentsApp.actions
      .muzeDocumentsEdit(
        muzeSolidDocumentsApp.runtime.group.annotations()[0].id
      )
      .catch(() => {});
  });
  await page.evaluate(async () => {
    let editor;
    for (let i = 0; i < 200; i += 1) {
      editor = document.querySelector('.muze-solid-ui-capability-frame')
        ?.contentWindow.muzeSolidDocumentsApp;
      if (editor?.runtime.noteEditor) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (!editor?.runtime.noteEditor || editor.runtime.editorConflict) {
      throw new Error(
        'An acknowledged provider result must reopen without a conflict.'
      );
    }
    const finishing = editor.actions.muzeDocumentsFinishNote(false);
    await Promise.race([window.pendingNoteEdit, finishing]);
    await window.pendingNoteEdit;
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    const group = app.runtime.group;
    app.runtime.host.preferences.noteBodyProvider = {
      url: location.origin + '/note-editor/'
    };
    await app.actions.muzeDocumentsEdit(group.annotations()[0].id);
    if (!group.annotations()[0].html.includes('Independent editor body')) {
      throw new Error('Replacement capability provider did not update HTML.');
    }
    const session = {
      webId: '',
      perform: (fn) => fn(),
      client: app.api.createSolidMetroClient(location.origin, {
        oidc: false,
        oldm: false
      })
    };
    await app.api.createGroupDestination(
      session,
      group,
      location.origin + '/annotations/'
    );
    await app.api.saveGroup(session, group);
    await app.actions.muzeDocumentsPersist();
    const requireSession = app.runtime.host.requireSession;
    app.runtime.host.requireSession = () => session;
    try {
      const saving = app.commands.call('muzeDocumentsSave');
      app.runtime.group = new app.api.AnnotationGroup();
      let blocked = false;
      try {
        await app.runtime.host.beforeAccountLeave();
      }
      catch {
        blocked = true;
      }
      if (!blocked) {
        throw new Error(
          'An in-flight group save did not protect account ownership.'
        );
      }
      await saving;
    }
    finally {
      app.runtime.group = group;
      app.runtime.host.requireSession = requireSession;
    }
  });
  assert.equal(groupWrites.length, 2);
  assert.equal(groupWrites[0].headers['if-none-match'], '*');
  assert.equal(groupWrites[1].headers['if-match'], '"saved-group"');
  assert.equal(
    groupWrites[1].url,
    groupWrites[0].url,
    'changing the selected group cannot redirect an in-flight save'
  );
  assert(!requests.includes('/leak'), 'HTML display strips remote media');
  assert.equal(await page.evaluate(() => Boolean(window.injected)), false);
  await page.send('Page.reload');
  await page.ready();
  await page.evaluate(async () => {
    for (let i = 0; i < 100 && !window.muzeSolidDocumentsApp; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const app = muzeSolidDocumentsApp;
    await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
    const group = app.runtime.group;
    if (group.remote?.etag !== '"saved-group"' || !group.remote.source) {
      throw new Error(
        'Remote validator and native baseline did not survive reload.'
      );
    }
    const store = app.actions.muzeDocumentsStore(group.root.id);
    const changed = new app.api.AnnotationGroup(await store.load());
    changed.setBody(changed.annotations()[0].id, '<p>Other tab note</p>');
    await store.save(changed.write());
    group.setBody(group.annotations()[0].id, '<p>My conflicting draft</p>');
    await app.actions.muzeDocumentsPersist();
    app.actions.muzeDocumentsRefresh();
  });
  await page.send('Page.reload');
  await page.ready();
  await page.evaluate(async () => {
    for (let i = 0; i < 100 && !window.muzeSolidDocumentsApp; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const groups = [...muzeSolidDocumentsApp.runtime.groups.values()];
    if (
      !groups.some(
        (group) => group.annotations()[0]?.html === '<p>Other tab note</p>'
      ) ||
      !groups.some(
        (group) =>
          group.localConflict &&
          group.annotations()[0]?.html === '<p>My conflicting draft</p>'
      )
    ) {
      throw new Error('Both conflicting versions must survive reload.');
    }
  });
  assert.equal(exception, undefined, JSON.stringify(exception));
  await page.evaluate(async () => {
    await muzeSolidDocumentsApp.actions.muzeDocumentsLoad(
      location.origin + '/report.pdf'
    );
    // Reader preferences now survive reload; close the phone notes overlay
    // before selecting text on the paper underneath it.
    if (muzeSolidDocumentsApp.data.muzeDocumentsNotesPanel.hidden === null) {
      await muzeSolidDocumentsApp.actions.muzeDocumentsShowSide(
        'notes',
        false
      );
    }
    muzeSolidDocumentsApp.runtime.pdf.layer.scrollIntoView({ block: 'center' });
  });
  const textBounds = await page.evaluate(() => {
    const span = muzeSolidDocumentsApp.runtime.pdf.layer.querySelector(
      'span:not(.markedContent)'
    );
    const box = span.getBoundingClientRect();
    return { x: box.left + 1, y: box.top + box.height / 2, end: box.right - 1 };
  });
  await page.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: textBounds.x,
    y: textBounds.y,
    button: 'left',
    clickCount: 1
  });
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: textBounds.end,
    y: textBounds.y,
    button: 'left',
    buttons: 1
  });
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: textBounds.end,
    y: textBounds.y,
    button: 'left',
    clickCount: 1
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    if (!app.runtime.pdf.selection()?.quote) {
      throw new Error('Native PDF text selection is unavailable.');
    }
    await app.commands.call('muzeDocumentsSelectionNote');
    app.runtime.noteEditor.editor.setValue({
      text: 'A highlighted note',
      annotations: []
    });
    await app.actions.muzeDocumentsFinishNote(true);
    if (!CSS.highlights.get('muze-document-notes')?.size) {
      throw new Error('Stored selected text did not become a highlight.');
    }
    const paragraph = app.runtime.pdf.paragraphs[0].id;
    await app.commands.call('muzeDocumentsParagraphNote', null, paragraph);
    app.runtime.noteEditor.editor.setValue({
      text: 'A paragraph note',
      annotations: []
    });
    await app.actions.muzeDocumentsFinishNote(true);
    if (
      CSS.highlights.get('muze-document-notes').size < 2 ||
      !app.runtime.group
        .annotations()
        .some((note) => note.paragraph === paragraph)
    ) {
      throw new Error(
        'Tagged paragraph annotation did not retain and highlight its marker.'
      );
    }
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
    const source = app.runtime.document;
    // Standalone, a file PDF.js cannot read gets its own state instead of
    // the pages, and does not replace the document that was open.
    await app.actions.muzeDocumentsLoad(location.origin + '/broken.pdf');
    await app.binding.whenIdle();
    const unsupported = app.container.querySelector(
      '.muze-documents-unsupported'
    );
    if (
      app.runtime.document !== source ||
      !unsupported.checkVisibility() ||
      !unsupported.textContent.includes('broken.pdf') ||
      app.container.querySelector('.muze-documents-reader').checkVisibility()
    ) {
      throw new Error('A malformed PDF must show the cannot-show state.');
    }
    // Inside Files the request fails instead, so Files says so in its pane.
    app.runtime.preview = true;
    let failed = false;
    try {
      await app.actions.muzeDocumentsLoad(location.origin + '/broken.pdf');
    }
    catch {
      failed = true;
    }
    finally {
      app.runtime.preview = false;
    }
    if (!failed || app.runtime.document !== source) {
      throw new Error('Malformed PDF replaced the current document.');
    }
    await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
    await app.binding.whenIdle();
    if (
      unsupported.checkVisibility() ||
      !app.container.querySelector('.muze-documents-reader').checkVisibility()
    ) {
      throw new Error('Opening a readable PDF must leave the cannot-show state.');
    }
    const pending = app.actions.muzeDocumentsLoad(
      location.origin + '/slow.pdf'
    );
    pending.catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 50));
    app.runtime.loading.abort();
    try {
      await pending;
    }
    catch {
      /* Expected transport cancellation. */
    }
    if (app.runtime.document !== source) {
      throw new Error('Cancelled load replaced the current document.');
    }
    await app.actions.muzeDocumentsLoad(location.origin + '/rotated.pdf');
    const rotated = app.container
      .querySelector('[data-pdf-surface]')
      .getBoundingClientRect();
    if (rotated.width <= rotated.height) {
      throw new Error('The PDF intrinsic page rotation was lost.');
    }
    await app.actions.muzeDocumentsLoad(location.origin + '/no-text.pdf');
    if (
      app.runtime.pdf.layer.textContent.trim() ||
      app.runtime.pdf.paragraphs.length
    ) {
      throw new Error(
        'A page without text must not invent text or paragraphs.'
      );
    }
    app.runtime.host.preferences.noteBodyProvider = null;
    await app.actions.muzeDocumentsAddNote({ page: 1 });
    await app.actions.muzeDocumentsFinishNote(false);
    if (app.runtime.group.annotations().length) {
      throw new Error('Closing a new note left an empty annotation.');
    }
    await app.actions.muzeDocumentsAddNote({ page: 1 });
    app.runtime.noteEditor.editor.setValue({
      text: 'Page note',
      annotations: []
    });
    await app.actions.muzeDocumentsFinishNote(true);
    if (app.runtime.group.annotations()[0].page !== 1) {
      throw new Error('A page marker is unavailable on a page without text.');
    }
  });
  await page.send('Network.enable');
  await page.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    app.runtime.host.preferences.noteBodyProvider = null;
    await app.actions.muzeDocumentsShow(1);
    await app.actions.muzeDocumentsEdit(app.runtime.group.annotations()[0].id);
    app.runtime.noteEditor.editor.setValue({
      text: 'Offline note',
      annotations: []
    });
    await app.actions.muzeDocumentsFinishNote(true);
    const saved = await app.actions
      .muzeDocumentsStore(
        app.runtime.group.cacheId || app.runtime.group.root.id
      )
      .load();
    if (!saved.includes('Offline note')) {
      throw new Error('Loaded-offline annotation was not preserved.');
    }
    const id = app.runtime.group.annotations()[0].id;
    await app.actions.muzeDocumentsEdit(id);
    app.runtime.noteEditor.editor.setValue({ text: '   ', annotations: [] });
    await app.actions.muzeDocumentsFinishNote(true);
    if (
      app.runtime.group.annotations().length ||
      app.runtime.group.graph.quads.some((quad) => quad.subject.id === id)
    ) {
      throw new Error('Saving an empty note did not remove the annotation.');
    }
  });
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });
  if (!slow) {
    const measurements = await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      app.runtime.host.preferences.noteBodyProvider = null;
      await app.actions.muzeDocumentsLoad(location.origin + '/many-pages.pdf');
      await app.actions.muzeDocumentsShow(1);
      const started = performance.now();
      await app.actions.muzeDocumentsShowSide('contents', true, {
        focus: false
      });
      app.actions.muzeDocumentsShowContentsTab('pages');
      await app.binding.whenIdle();
      await app.actions.muzeDocumentsRenderThumbnails();
      const count = app.runtime.pdf.thumbnails.size;
      const firstThumbnailMs = performance.now() - started;
      if (!count || count >= 24) {
        throw new Error(
          'Thumbnails must render only near the pane viewport: ' + count
        );
      }
      const pane = app.container.querySelector(
        '.muze-documents-contents-content'
      );
      pane.scrollTop = pane.scrollHeight;
      await app.actions.muzeDocumentsRenderThumbnails();
      if (app.runtime.pdf.thumbnails.size >= 24) {
        throw new Error('Distant thumbnails were not released.');
      }
      const last = pane.querySelector('[data-thumbnail-page="24"]');
      last.click();
      for (let i = 0; i < 100 && app.runtime.page !== 24; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (app.runtime.page !== 24) {
        throw new Error('Thumbnail did not navigate the reader.');
      }
      if (app.data.muzeDocumentsContentsPanel.hidden === null) {
        await app.actions.muzeDocumentsShowSide('contents', false);
      }
      if (app.runtime.pdf.thumbnails.size) {
        throw new Error('Closing thumbnails retained canvases.');
      }
      // The rest checks notes on the pages in view.
      await app.commands.muzeDocumentsAnnotationScope.call(app, {
        checked: true
      });
      await app.actions.muzeDocumentsShow(1);
      const group = new app.api.AnnotationGroup();
      group.rename('My review');
      group.add({
        document: app.runtime.document,
        digest: app.runtime.digest,
        page: 1,
        html: '<p>Visible first page</p>',
        creator: 'https://me.example/#me'
      });
      group.add({
        document: app.runtime.document,
        digest: app.runtime.digest,
        page: 24,
        html: '<p>Last page only</p>',
        creator: 'https://me.example/#me'
      });
      app.runtime.groups.set(group.root.id, group);
      app.runtime.group = group;
      await app.actions.muzeDocumentsPersist(group);
      const external = new app.api.AnnotationGroup();
      external.rename('Colleague review');
      external.add({
        document: app.runtime.document,
        digest: app.runtime.digest,
        page: 1,
        html: '<p>A colleague note</p>',
        creator: 'https://colleague.example/#me'
      });
      await app.actions.muzeDocumentsAttachGroup(external);
      if (
        app.actions.muzeDocumentsLayerColour(group).name ===
        app.actions.muzeDocumentsLayerColour(external).name
      ) {
        throw new Error('Layers need distinct colours.');
      }
      const externalColour = external.colour;
      if (app.runtime.group !== group || external.allowWriting) {
        throw new Error(
          'Adding another file changed the writing group or enabled writing.'
        );
      }
      app.actions.muzeDocumentsHighlights();
      // The notes list and author names settle through SimplyFlow effects.
      const projected = () => {
        const notes = app.data.muzeDocumentsNotes;
        return (
          notes.length === 2 &&
          !notes.some((note) => note.page === 24) &&
          notes.some(
            (note) =>
              note.authorDetails.title.includes('colleague.example') &&
              !note.author.includes('https:') &&
              note.edit.hidden === ''
          )
        );
      };
      for (let frame = 0; frame < 60 && !projected(); frame += 1) {
        await new Promise(requestAnimationFrame);
      }
      if (!projected()) {
        throw new Error(
          'Visible-anchor/source/author projection is incorrect: ' +
            JSON.stringify({
              visible: app.data.muzeDocumentsNotes,
              options: app.runtime.notes.state.options
            })
        );
      }
      let duplicateRefused = false;
      try {
        await app.actions.muzeDocumentsAttachGroup(external);
      }
      catch {
        duplicateRefused = true;
      }
      if (!duplicateRefused) {
        throw new Error('Duplicate source overwrote a loaded group.');
      }
      await app.commands.muzeDocumentsEnableWriting.call(
        app,
        null,
        external.root.id
      );
      app.runtime.group = group;
      app.actions.muzeDocumentsRefresh();
      await app.actions.muzeDocumentsAddNote({ page: 1 });
      const id = app.runtime.noteId;
      const select = app.container.querySelector('[data-note-destination]');
      select.value = external.root.id;
      if (select.value !== external.root.id) {
        throw new Error('Enabled resource missing from destinations.');
      }
      app.runtime.noteEditor.editor.setValue({
        text: 'Selected destination',
        annotations: []
      });
      await app.actions.muzeDocumentsFinishNote(true);
      if (
        group.annotations().some((note) => note.id === id) ||
        !external
          .annotations()
          .some(
            (note) => note.id === id && note.html === 'Selected destination'
          )
      ) {
        throw new Error('The note was not saved in the selected resource.');
      }
      await app.actions.muzeDocumentsAccount();
      const cached = [...app.runtime.groups.values()].find(
        (item) => item.root.id === external.root.id
      );
      if (
        !cached?.external ||
        cached.colour !== externalColour ||
        !cached.allowWriting ||
        !cached
          .annotations()
          .some((note) =>
            note.authors.some(
              (author) => author.id === 'https://colleague.example/#me'
            )
          )
      ) {
        throw new Error(
          'External source status or authors did not survive local reload.'
        );
      }
      app.runtime.group = [...app.runtime.groups.values()].find(
        (item) => item.root.id === group.root.id
      );
      app.actions.muzeDocumentsRefresh();
      await app.actions.muzeDocumentsShow(24);
      for (
        let i = 0;
        i < 50 &&
        !app.data.muzeDocumentsNotes.some((note) =>
          note.html.includes('Last page only')
        );
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      if (
        !app.data.muzeDocumentsNotes.some((note) =>
          note.html.includes('Last page only')
        ) ||
        app.data.muzeDocumentsNotes.some((note) => note.page === 1)
      ) {
        throw new Error('Sidebar did not follow the visible pages.');
      }
      return {
        firstThumbnailCount: count,
        milliseconds: Math.round(firstThumbnailMs)
      };
    });
    console.log(
      'Thumbnails, visible notes, authors and selected destinations:',
      measurements
    );
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      const other = new app.api.AnnotationGroup();
      other.rename('Search review');
      other.add({
        document: app.runtime.document,
        digest: app.runtime.digest,
        page: 12,
        html: '<p>Unique <strong>review</strong> &amp; approval</p>'
      });
      app.runtime.groups.set(other.root.id, other);
      app.actions.muzeDocumentsRefresh();
      if (app.data.muzeDocumentsNotes.some((note) => note.page === 12)) {
        throw new Error('Visible mode must retain its viewport filter.');
      }
      if (app.data.muzeDocumentsNotesPanel.hidden !== null) {
        await app.actions.muzeDocumentsShowSide('notes', true);
      }
      app.container
        .querySelector('[data-simply-command="muzeDocumentsAnnotationScope"]')
        .focus();
    });
    // The scope is a native checkbox: Space switches it to all pages.
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: ' ',
      code: 'Space',
      text: ' ',
      windowsVirtualKeyCode: 32
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: ' ',
      code: 'Space',
      windowsVirtualKeyCode: 32
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await new Promise((resolve) => setTimeout(resolve, 80));
      const annotationPages = app.data.muzeDocumentsNotes.map(
        (note) => note.page
      );
      if (
        annotationPages.some(
          (page, index) => index && page < annotationPages[index - 1]
        )
      ) {
        throw new Error('Annotation list must sort numerically by page.');
      }
      if (
        !app.data.muzeDocumentsNotes.some((note) => note.page === 12) ||
        !app.data.muzeDocumentsNotes.some((note) => note.page === 1)
      ) {
        throw new Error(
          'All annotations must include offscreen pages and other loaded groups.'
        );
      }
      app.container
        .querySelector('[data-simply-command="muzeDocumentsSearchAnnotations"]')
        .focus();
    });
    await page.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
    await page.send('Input.insertText', { text: 'REVIEW & APPROVAL' });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await new Promise((resolve) => setTimeout(resolve, 80));
      const cards = app.container.querySelectorAll('.muze-documents-note-card');
      if (cards.length !== 1 || !cards[0].textContent.includes('Unique')) {
        throw new Error(
          'Search must match decoded formatted text without case sensitivity.'
        );
      }
      const card = cards[0];
      const location = card.querySelector(
        '.documents-note-head [data-simply-command="muzeDocumentsGoNote"]'
      );
      const meta = card.querySelector('.documents-note-meta');
      const scope = app.container.querySelector(
        '[data-simply-command="muzeDocumentsAnnotationScope"]'
      );
      const notesCommand = app.container.querySelector(
        '.muze-documents-tools [aria-controls="muze-documents-annotations"]'
      );
      if (notesCommand.getAttribute('aria-expanded') !== 'true') {
        throw new Error('The notes command must say its panel is open.');
      }
      if (
        location.textContent.trim() !== 'page 12' ||
        !location.title.includes('page 12') ||
        !meta.textContent.includes('Search review') ||
        !meta.querySelector('.solid-collection-text') ||
        scope.checked ||
        card.getAttribute('aria-label') !== 'Note on page 12'
      ) {
        throw new Error(
          'A note names its page first, its layer in its colour under it, ' +
            'and the scope shows all pages: ' +
            card.outerHTML.slice(0, 400)
        );
      }
      location.focus();
    });
    const searchShot = await page.send('Page.captureScreenshot', {
      format: 'png'
    });
    await writeFile(
      '/tmp/cyc260-annotation-search.png',
      Buffer.from(searchShot.data, 'base64')
    );

    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Enter',
      code: 'Enter',
      text: '\r',
      windowsVirtualKeyCode: 13
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      for (let i = 0; i < 100 && app.runtime.page !== 12; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (app.runtime.page !== 12) {
        throw new Error(
          'Keyboard annotation result must navigate to its PDF page: ' +
            JSON.stringify({
              page: app.runtime.page,
              status: app.data.muzeDocumentsStatus,
              focus: document.activeElement?.outerHTML,
              notes: app.data.muzeDocumentsNotes.map((note) => ({
                key: note.key,
                page: note.page,
                digest: note.digest
              })),
              digest: app.runtime.digest
            })
        );
      }
      await app.actions.muzeDocumentsShowSide('notes', true);
      const search = app.container.querySelector(
        '[data-simply-command="muzeDocumentsSearchAnnotations"]'
      );
      for (const value of ['no such annotation xyz', 'Search review', '']) {
        search.value = value;
        search.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (
          value.startsWith('no such') &&
          (app.data.muzeDocumentsNotes.length ||
            app.data.muzeDocumentsNotesEmpty !== 'No notes match this search.')
        ) {
          throw new Error('Search must report no matching annotations.');
        }
        if (
          value === 'Search review' &&
          app.data.muzeDocumentsNotes.length !== 1
        ) {
          throw new Error('Search must include group names.');
        }
        if (!value && app.data.muzeDocumentsNotes.length < 2) {
          throw new Error('Clearing search must restore the full list.');
        }
      }
      const scope = app.container.querySelector(
        '[data-simply-command="muzeDocumentsAnnotationScope"]'
      );
      scope.click();
      await app.actions.muzeDocumentsShow(24);
      if (app.data.muzeDocumentsNotes.some((note) => note.page === 12)) {
        throw new Error(
          'Returning to visible mode must restore viewport filtering.'
        );
      }
      await app.actions.muzeDocumentsShow(12);
      if (
        !app.data.muzeDocumentsNotes.some(
          (note) => note.page === 12 && note.html.includes('Unique')
        )
      ) {
        throw new Error(
          'Visible mode must include visible notes from other loaded writing groups.'
        );
      }
      await app.actions.muzeDocumentsShow(24);
    });
    const noteBodyPoint = await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      app.container
        .querySelector('[data-simply-command="muzeDocumentsAnnotationScope"]')
        .click();
      const search = app.container.querySelector(
        '[data-simply-command="muzeDocumentsSearchAnnotations"]'
      );
      search.value = 'Unique review';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 80));
      const body = app.container
        .querySelector('.muze-documents-note-body')
        .getBoundingClientRect();
      return { x: body.left + body.width / 2, y: body.top + body.height / 2 };
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      ...noteBodyPoint,
      button: 'left',
      clickCount: 1
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      ...noteBodyPoint,
      button: 'left',
      clickCount: 1
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      for (let i = 0; i < 100 && app.runtime.page !== 12; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (app.runtime.page !== 12) {
        throw new Error(
          'Clicking annotation text must navigate just like its page button.'
        );
      }
      await app.actions.muzeDocumentsShowSide('notes', true);
      const search = app.container.querySelector(
        '[data-simply-command="muzeDocumentsSearchAnnotations"]'
      );
      search.value = '';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      app.container
        .querySelector('[data-simply-command="muzeDocumentsAnnotationScope"]')
        .click();
      await app.actions.muzeDocumentsShow(24);
    });
    await page.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
    sharedAnnotationFile = await page.evaluate(() => {
      const app = muzeSolidDocumentsApp;
      const group = new app.api.AnnotationGroup();
      group.rename('Remote review');
      group.add({
        document: app.runtime.document,
        digest: app.runtime.digest,
        page: 24,
        html: '<p>Remote annotation</p>',
        creator: 'https://remote.example/#author'
      });
      return group.write();
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      const writing = app.runtime.group;
      const form = app.container.querySelector(
        '[data-simply-command="muzeDocumentsOpenGroup"]'
      );
      form.elements.url.value = location.origin + '/shared/notes.ttl';
      await app.commands.muzeDocumentsOpenGroup.call(app, form);
      const remote = [...app.runtime.groups.values()].find((group) =>
        group.remote?.url.endsWith('/shared/notes.ttl')
      );
      if (
        !remote?.external ||
        remote.allowWriting ||
        app.runtime.group !== writing
      ) {
        throw new Error(
          'Opening the external URL must add a view-only source alongside the writing group.'
        );
      }
      app.actions.muzeDocumentsHighlights();
      for (
        let i = 0;
        i < 50 &&
        !app.data.muzeDocumentsNotes.some(
          (note) =>
            note.authorDetails.title === 'https://remote.example/#author'
        );
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      if (
        !app.data.muzeDocumentsNotes.some(
          (note) =>
            note.authorDetails.title === 'https://remote.example/#author' &&
            !note.author.includes('https:')
        )
      ) {
        throw new Error('Remote author was not displayed.');
      }
      if (app.data.muzeDocumentsNotesPanel.hidden !== null) {
        app.container
          .querySelector(
            '.muze-documents-tools [aria-controls="muze-documents-annotations"]'
          )
          .click();
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (
        !app.container.querySelector('.muze-documents-notes').checkVisibility()
      ) {
        throw new Error(
          'The notes command did not open the phone drawer: ' +
            JSON.stringify({
              state: app.data.muzeDocumentsNotesPanel,
              html: app.container
                .querySelector('.muze-documents-notes')
                .outerHTML.slice(0, 500),
              display: getComputedStyle(
                app.container.querySelector('.muze-documents-notes')
              ).display,
              rect: app.container
                .querySelector('.muze-documents-notes')
                .getBoundingClientRect()
                .toJSON(),
              narrow: app.runtime.narrowReader
            })
        );
      }
    });
    const notesShot = await page.send('Page.captureScreenshot', {
      format: 'png'
    });
    await writeFile(
      '/tmp/cyc260-visible-note-cards.png',
      Buffer.from(notesShot.data, 'base64')
    );
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      const width = app.container.querySelector(
        '[data-pdf-page="24"]'
      ).offsetWidth;
      // On a phone the contents drawer replaces the notes drawer, lies over
      // the pages without resizing them, and lists pages one below another.
      app.container
        .querySelector(
          '.muze-documents-tools [aria-controls="muze-documents-contents"]'
        )
        .click();
      await new Promise((resolve) => setTimeout(resolve, 100));
      app.container
        .querySelector('.muze-documents-tabs [aria-controls="muze-documents-thumbnails"]')
        .click();
      await new Promise((resolve) => setTimeout(resolve, 100));
      const panel = app.container.querySelector('.muze-documents-contents');
      // The drawer slides in; measure where it comes to rest.
      await Promise.all(
        panel.getAnimations().map((animation) => animation.finished)
      );
      const buttons = panel.querySelectorAll('.muze-documents-thumbnail');
      const a = buttons[0].getBoundingClientRect();
      const b = buttons[1].getBoundingClientRect();
      const drawer = panel.getBoundingClientRect();
      if (
        b.top <= a.top ||
        drawer.left < 0 ||
        drawer.right > innerWidth + 1 ||
        app.container.querySelector('[data-pdf-page="24"]').offsetWidth !==
          width ||
        app.data.muzeDocumentsNotesPanel.hidden !== ''
      ) {
        throw new Error(
          'Phone thumbnails must list down a drawer without resizing paper: ' +
            JSON.stringify({
              a: a.toJSON(),
              b: b.toJSON(),
              panel: panel.getBoundingClientRect().toJSON(),
              width,
              current: app.container.querySelector('[data-pdf-page="24"]')
                .offsetWidth,
              notes: app.data.muzeDocumentsNotesPanel
            })
        );
      }
    });
    const thumbsShot = await page.send('Page.captureScreenshot', {
      format: 'png'
    });
    await writeFile(
      '/tmp/cyc260-phone-thumbnails.png',
      Buffer.from(thumbsShot.data, 'base64')
    );

    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
      await app.actions.muzeDocumentsShow(1);
      app.actions.muzeDocumentsHighlights();
      const button = app.container.querySelector(
        '.muze-documents-paragraph-add'
      );
      if (
        !button ||
        app.container.querySelector('[data-document-dialog="paragraphs"]')
      ) {
        throw new Error('Inline paragraph action did not replace the dialog.');
      }
      button.focus();
      if (getComputedStyle(button).opacity !== '1') {
        throw new Error('Keyboard focus did not reveal the paragraph action.');
      }
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Enter',
      code: 'Enter',
      text: '\r',
      windowsVirtualKeyCode: 13
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      for (let i = 0; i < 100 && !app.runtime.noteEditor; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (
        !app.runtime.noteEditor ||
        !app.runtime.noteGroup
          .annotations()
          .find((note) => note.id === app.runtime.noteId)?.paragraph
      ) {
        throw new Error(
          'Keyboard paragraph + did not open the targeted note dialog.'
        );
      }
      await app.actions.muzeDocumentsFinishNote(false);
    });
  }
  if (!slow) {
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false
    });
    await page.send('Page.reload');
    await page.ready();
    await page.evaluate(async () => {
      for (let i = 0; i < 100 && !window.muzeSolidDocumentsApp; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      const app = muzeSolidDocumentsApp;
      await app.actions.muzeDocumentsLoad(location.origin + '/report.pdf');
      await new Promise((resolve) => setTimeout(resolve, 150));
      await app.actions.muzeDocumentsShow(1);
      // Start wide, with neither panel taking room from the pages.
      await app.actions.muzeDocumentsShowSide('contents', false);
      await app.actions.muzeDocumentsShowSide('notes', false);
      await app.actions.muzeDocumentsShow(1);
      window.originalPaperWidth = app.container.querySelector(
        '[data-pdf-page="1"]'
      ).offsetWidth;
      await app.actions.muzeDocumentsShowSide('contents', true);
      await app.actions.muzeDocumentsShowSide('notes', true);
    });
    for (const width of [1800, 1000, 390, 1440, 1800]) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: width === 390
      });
      await page.evaluate(async () => {
        const app = muzeSolidDocumentsApp;
        await new Promise((resolve) => setTimeout(resolve, 200));
        for (let i = 0; i < 100 && app.runtime.positioning; i += 1) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        const actual = app.container.querySelector(
          '[data-pdf-page="1"]'
        ).offsetWidth;
        const paper = app.container.querySelector(
          '.muze-documents-paper-scroll'
        );
        const fits = paper.scrollWidth <= paper.clientWidth + 1;
        if (app.actions.muzeDocumentsNarrow()) {
          if (
            actual >= window.originalPaperWidth ||
            !fits ||
            app.data.muzeDocumentsContentsPanel.hidden === null ||
            app.data.muzeDocumentsNotesPanel.hidden === null
          ) {
            throw new Error(
              'Narrowing must shrink paper when needed and close the panels.'
            );
          }
        }
        else if (
          !fits ||
          actual > window.originalPaperWidth ||
          app.data.muzeDocumentsContentsPanel.hidden !== null ||
          app.data.muzeDocumentsNotesPanel.hidden !== null
        ) {
          throw new Error(
            'Widening must restore the panels, fit the pages between them ' +
              'and never grow past the original page size: ' +
              JSON.stringify({ actual, original: window.originalPaperWidth })
          );
        }
      });
    }
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 2,
      y: 2
    });
    const hitPoint = await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      // Isolate the single-hit scroll fixture from prior overlapping groups.
      await app.actions.muzeDocumentsLoad(
        location.origin + '/report.pdf?interaction=1'
      );
      await app.actions.muzeDocumentsShow(1);
      if (app.data.muzeDocumentsNotesPanel.hidden !== null) {
        await app.actions.muzeDocumentsShowSide('notes', true);
      }

      const group = new app.api.AnnotationGroup();
      group.rename('Interaction review');
      for (let index = 0; index < 16; index += 1) {
        group.add({
          document: app.runtime.document,
          digest: app.runtime.digest,
          page: 1,
          html: '<p>Other visible note ' + index + '</p>'
        });
      }
      const text = app.runtime.pdf.layer.textContent;
      const quote = 'Second line';
      const start = text.indexOf(quote);
      const id = group.add({
        document: app.runtime.document,
        digest: app.runtime.digest,
        page: 1,
        quote,
        start,
        end: start + quote.length,
        html: '<p>Find me from the highlight</p>',
        creator: location.origin + '/nickname#me'
      });
      app.runtime.groups.set(group.root.id, group);
      app.runtime.group = group;
      await app.actions.muzeDocumentsPersist(group);
      app.actions.muzeDocumentsRefresh();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const panel = app.container.querySelector('.muze-documents-notes-content');
      panel.scrollTop = 0;
      const target = app.runtime.highlightTargets.find((entry) =>
        entry.key.endsWith(id)
      );
      const rect = [...target.ranges[0].getClientRects()].find(
        (entry) => entry.width > 3 && entry.height > 0
      );
      window.hoverNoteKey = target.key;
      return { x: rect.left + 3, y: rect.top + rect.height / 2 };
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: hitPoint.x,
      y: hitPoint.y
    });
    await page.evaluate(async () => {
      const app = muzeSolidDocumentsApp;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const panel = app.container.querySelector('.muze-documents-notes-content');
      let card;
      for (let i = 0; i < 10; i += 1) {
        card = [...panel.querySelectorAll('[data-note-key]')].find(
          (item) => item.dataset.noteKey === window.hoverNoteKey
        );
        if (card?.hasAttribute('data-active') && panel.scrollTop > 0) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (
        !card?.hasAttribute('data-active') ||
        panel.scrollTop === 0 ||
        card.getBoundingClientRect().bottom >
          panel.getBoundingClientRect().bottom + 1
      ) {
        throw new Error(
          'Hovering a highlight did not emphasize and reveal its offscreen note: ' +
            JSON.stringify({
              active: app.runtime.activeNoteKeys,
              visible: app.data.muzeDocumentsNotes.length,
              activeAttribute: card?.hasAttribute('data-active'),
              modelAppearance: app.runtime.notes.state.data.find(
                (note) => note.key === window.hoverNoteKey
              )?.appearance,
              viewAppearance: app.data.muzeDocumentsNotes.find(
                (note) => note.key === window.hoverNoteKey
              )?.appearance,
              cards: [...panel.querySelectorAll('li')].map((item) => ({
                key: item.dataset.noteKey,
                html: item.outerHTML.slice(0, 260)
              })),
              key: window.hoverNoteKey,
              scroll: panel.scrollTop,
              card: card?.getBoundingClientRect().toJSON(),
              panel: panel.getBoundingClientRect().toJSON()
            })
        );
      }
      for (
        let i = 0;
        i < 300 &&
        !card
          .querySelector('.muze-documents-note-author')
          .textContent.includes('Robin');
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (
        !card
          .querySelector('.muze-documents-note-author')
          .textContent.includes('Robin') ||
        card.innerText.includes('/nickname#me') ||
        card.querySelector('.muze-documents-note-author').title !==
          location.origin + '/nickname#me'
      ) {
        throw new Error(
          'Available nickname/full-WebID tooltip was not used: ' +
            JSON.stringify({
              text: card.querySelector('.muze-documents-note-author')
                .textContent,
              title: card.querySelector('.muze-documents-note-author').title,
              labels: [...app.runtime.authorLabels],
              queue: app.runtime.authorQueue,
              busy: app.runtime.authorBusy,
              note: app.data.muzeDocumentsNotes.find(
                (note) => note.key === window.hoverNoteKey
              )?.author
            })
        );
      }
      window.activeNoteBackground = getComputedStyle(card).backgroundColor;
      if (
        getComputedStyle(card).outlineStyle !== 'none' ||
        getComputedStyle(card).boxShadow !== 'none'
      ) {
        throw new Error(
          'Active annotations must use background emphasis without an outline.'
        );
      }
      // A note's actions are in its own ⋮ menu, reachable by keyboard.
      const more = card.querySelector('.muze-documents-note-more');
      more.focus();
      more.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
      const menu = card.querySelector('.solid-menu');
      const items = [...menu.querySelectorAll('.solid-menu-item')]
        .filter((item) => item.checkVisibility())
        .map((item) => item.textContent.trim());
      if (
        document.activeElement !== more ||
        !menu.matches(':popover-open') ||
        !items.includes('edit') ||
        !items.includes('delete')
      ) {
        throw new Error(
          'The note menu must open from its labelled button: ' +
            JSON.stringify(items)
        );
      }
      menu.hidePopover();
      if (document.body.innerText.includes('Cannot read properties')) {
        throw new Error('A rendering error was shown in the reader.');
      }
    });
    const blankPoint = await page.evaluate(() => {
      const box = document
        .querySelector('.muze-documents-paper-scroll')
        .getBoundingClientRect();
      return { x: box.right - 20, y: box.bottom - 20 };
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      ...blankPoint
    });
    await page.evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const app = muzeSolidDocumentsApp;
      const card = [...app.container.querySelectorAll('[data-note-key]')].find(
        (item) => item.dataset.noteKey === window.hoverNoteKey
      );
      if (
        card.hasAttribute('data-active') ||
        app.runtime.activeNoteKeys.length ||
        getComputedStyle(card).backgroundColor === window.activeNoteBackground
      ) {
        throw new Error(
          'Moving to unannotated paper must clear note background emphasis.'
        );
      }
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      ...hitPoint
    });
    await page.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 2,
      y: 2
    });
    await page.evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (
        muzeSolidDocumentsApp.runtime.activeNoteKeys.length ||
        document.querySelector('.muze-documents-note-card[data-active]')
      ) {
        throw new Error('Leaving the reader must clear note emphasis.');
      }
    });
  }
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  assert(
    !requests.some((url) => url.includes('/authoring/')),
    'normal reading and editing do not fetch inspection sources'
  );
  await page.evaluate(() => {
    localStorage.setItem('solid-apps.webId', location.origin + '/profile#me');
  });
  await page.send('Page.navigate', { url: origin + '/files/' });
  await page.ready();
  await page.evaluate(async () => {
    for (
      let i = 0;
      i < 200 && !document.querySelector('.swb-file-name');
      i += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    document.querySelector('.swb-file-name').focus();
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    text: '\r',
    windowsVirtualKeyCode: 13
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13
  });
  await page.evaluate(async () => {
    for (let i = 0; i < 200; i += 1) {
      if (solidFiles.ui.runtime.resourceView?.support?.ready) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const app = document.querySelector('.muze-solid-files-frame').contentWindow
      .muzeSolidDocumentsApp;
    if (
      !app?.runtime.pdf ||
      !solidFiles.ui.runtime.resourceView.support?.ready
    ) {
      throw new Error('Files did not open the PDF provider.');
    }
    // Ready means the PDF is open; the pages are laid out and drawn once
    // Files shows the frame.
    for (
      let i = 0;
      i < 100 &&
      !(app.runtime.readerReady &&
        app.container.querySelector('[data-pdf-surface] canvas'));
      i += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const visibleInputs = [
      ...app.container.querySelectorAll('input, select')
    ].filter(
      (element) =>
        element.checkVisibility() &&
        element.id !== 'muze-documents-reading-mode'
    );
    if (
      visibleInputs.length ||
      app.container.querySelector('details, summary') ||
      !app.container.querySelector('[data-pdf-surface] canvas') ||
      app.container
        .querySelector('[data-simply-value="open"]')
        .checkVisibility()
    ) {
      throw new Error(
        'Embedded PDF exposes forms or does not display the page.'
      );
    }
    const paper = app.container
      .querySelector('[data-pdf-surface]')
      .getBoundingClientRect();
    if (paper.width < 200 || paper.top > 100) {
      throw new Error(
        'PDF is not the primary visible content: ' + JSON.stringify(paper)
      );
    }
    // Inside Files, Documents is the light viewer: pages, where you are and
    // find. Notes, contents and reading modes stay in Documents itself.
    const content = app.container.querySelector('.muze-documents-content');
    const bar = [
      ...app.container.querySelectorAll('.muze-documents-tools > *')
    ].filter((element) => element.checkVisibility());
    if (
      content.dataset.documentsView !== 'preview' ||
      bar.length !== 2 ||
      // The pager: previous, where you are and next.
      !/^page 1 of \d+$/.test(
        bar[0].querySelector('.muze-documents-location-full').textContent
      ) ||
      bar[0].querySelectorAll('button').length !== 2 ||
      bar[1].innerText.trim() !== 'find' ||
      app.container.querySelector('.muze-documents-notes').checkVisibility() ||
      app.container.querySelector('.muze-documents-contents').checkVisibility()
    ) {
      throw new Error(
        'The Files view shows pages with page status and find only: ' +
          JSON.stringify(bar.map((element) => element.innerText.trim()))
      );
    }
    const findToggle = bar[1];
    findToggle.click();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const findInput = app.container.querySelector('[data-find-input]');
    if (app.container.ownerDocument.activeElement !== findInput) {
      throw new Error('find in the Files view must take focus.');
    }
    findInput.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    for (let i = 0; i < 100; i += 1) {
      if (app.container.ownerDocument.activeElement === findToggle) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (app.container.ownerDocument.activeElement !== findToggle) {
      throw new Error(
        'Closing find did not return focus: ' +
          app.container.ownerDocument.activeElement?.outerHTML
      );
    }
    if (app.runtime.groups.size) {
      throw new Error('Anonymous notes leaked into the signed-in account.');
    }
  });
  await page.evaluate(async () => {
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished)
    );
  });
  const embeddedScreenshot = await page.send('Page.captureScreenshot', {
    format: 'png'
  });
  await writeFile(
    '/tmp/cyc378-files-pdf-phone.png',
    Buffer.from(embeddedScreenshot.data, 'base64')
  );
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await page.evaluate(async () => {
    const app = document.querySelector('.muze-solid-files-frame').contentWindow
      .muzeSolidDocumentsApp;
    await app.actions.muzeDocumentsShow(1);
  });
  const desktopScreenshot = await page.send('Page.captureScreenshot', {
    format: 'png'
  });
  await writeFile(
    '/tmp/cyc378-files-pdf-desktop.png',
    Buffer.from(desktopScreenshot.data, 'base64')
  );
  await page.evaluate(async () => {
    const app = document.querySelector('.muze-solid-files-frame').contentWindow
      .muzeSolidDocumentsApp;
    await app.actions.muzeDocumentsAddNote({ page: 1 });
    if (await solidFiles.ui.actions.muzeSolidFilesReleaseView()) {
      throw new Error('Files removed an active annotation editor.');
    }
    await app.actions.muzeDocumentsFinishNote(false);
    if (!(await solidFiles.ui.actions.muzeSolidFilesReleaseView())) {
      throw new Error('Finished PDF view did not release.');
    }
  });

  // Review of 1 December 2026: the title stays like People's, the bar
  // turns pages, and one or two pages at a time can be turned by keyboard
  // from where the view menu leaves focus, and by a swipe.
  await page.send('Page.navigate', { url: origin + '/documents/' });
  await page.ready();
  await page.evaluate(async () => {
    for (let i = 0; i < 200 && !window.muzeSolidDocumentsApp; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    // A temporary favicon: the catalog icon.
    const icon = document.querySelector('link[rel="icon"]');
    if (
      icon?.getAttribute('href') !== 'icon.svg' ||
      !(await fetch(icon.href)).ok
    ) {
      throw new Error('Documents needs its favicon.');
    }
    const app = muzeSolidDocumentsApp;
    await app.actions.muzeDocumentsLoad(location.origin + '/many-pages.pdf');
    await app.binding.whenIdle();
    const paper = app.container.querySelector('.muze-documents-paper-scroll');
    const head = app.container.querySelector('.muze-documents-head');
    const title = app.container.querySelector('.muze-documents-title');
    const shellTitle = document.querySelector('.swb-header-title');
    if (
      title.textContent !== 'many-pages.pdf' ||
      shellTitle.checkVisibility() ||
      parseFloat(getComputedStyle(title).fontSize) >= 40 ||
      paper.scrollTop !== 0
    ) {
      throw new Error('The document title belongs above its first page.');
    }
    // Next in the bar brings page 2 up to just below the stuck title.
    const [previous, next] = app.container.querySelectorAll(
      '.muze-documents-pager-step'
    );
    if (!previous.disabled || next.disabled) {
      throw new Error('At page 1 only the next page can be chosen.');
    }
    next.click();
    for (let i = 0; i < 100 && app.runtime.page !== 2; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    const titleBox = title.getBoundingClientRect();
    const headBox = head.getBoundingClientRect();
    const paperBox = paper.getBoundingClientRect();
    const pageBox = app.container
      .querySelector('[data-pdf-page="2"]')
      .getBoundingClientRect();
    const contextBox = app.container
      .querySelector('.muze-documents-context')
      .getBoundingClientRect();
    if (
      app.runtime.page !== 2 ||
      // As in People, the context line is gone and the title stays.
      contextBox.bottom > paperBox.top + 1 ||
      // At least as tall as the account corner, from the reading area's
      // edge, so no page shows beside the corner.
      headBox.bottom - paperBox.top < 56 - 1 ||
      Math.abs(headBox.left - paperBox.left) > 0.5 ||
      titleBox.top < paperBox.top - 1 ||
      titleBox.bottom > paperBox.top + titleBox.height + 16 ||
      Math.abs(pageBox.top - headBox.bottom) > 2
    ) {
      throw new Error(
        'The title must stay above the page brought to the top: ' +
          JSON.stringify({
            title: titleBox.toJSON(),
            head: headBox.toJSON(),
            paper: paperBox.toJSON(),
            page: pageBox.toJSON()
          })
      );
    }
    previous.click();
    for (let i = 0; i < 100 && app.runtime.page !== 1; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (paper.scrollTop !== 0) {
      throw new Error('Back at page 1 the whole header shows again.');
    }
    // Choose two whole pages; the view menu returns focus to its trigger.
    await app.commands.muzeDocumentsSize.call(app, null, 'page');
    const mode = app.container.querySelector('#muze-documents-reading-mode');
    mode.value = 'spread';
    await app.commands.muzeDocumentsReadingMode.call(app, mode);
    mode.focus();
    if (
      app.runtime.effectiveReadingMode !== 'spread' ||
      paper.scrollHeight > paper.clientHeight ||
      paper.scrollWidth > paper.clientWidth
    ) {
      throw new Error('Two pages must fit below the document header.');
    }
  });
  const pressKey = async (key, keyCode) => {
    for (const type of ['keyDown', 'keyUp']) {
      await page.send('Input.dispatchKeyEvent', {
        type,
        key,
        code: key,
        windowsVirtualKeyCode: keyCode
      });
    }
  };
  const turnedTo = (expected) =>
    page.evaluate(async (expected) => {
      const app = muzeSolidDocumentsApp;
      for (
        let i = 0;
        i < 100 && (app.runtime.page !== expected || app.runtime.positioning);
        i += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      return app.runtime.page;
    }, expected);
  await pressKey('PageDown', 34);
  assert.equal(await turnedTo(3), 3, 'PageDown turns from the view menu');
  await pressKey('ArrowRight', 39);
  assert.equal(await turnedTo(5), 5, 'ArrowRight turns two pages');
  await pressKey('ArrowLeft', 37);
  assert.equal(await turnedTo(3), 3, 'ArrowLeft turns back');
  // Typing in find keeps its keys.
  await page.evaluate(() => {
    const app = muzeSolidDocumentsApp;
    app.commands.muzeDocumentsFindToggle.call(app);
  });
  await page.evaluate(() =>
    muzeSolidDocumentsApp.container.querySelector('[data-find-input]').focus()
  );
  await pressKey('ArrowRight', 39);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(
    await page.evaluate(() => muzeSolidDocumentsApp.runtime.page),
    3,
    'arrow keys in the find field move its caret, not the pages'
  );
  // On a phone a sideways swipe turns the page and never leaves Documents.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await page.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 1
  });
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    app.commands.muzeDocumentsFindToggle.call(app);
    await app.actions.muzeDocumentsShow(3);
  });
  const swipe = async (from, to) => {
    const y = 420;
    await page.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: from, y }]
    });
    for (let step = 1; step <= 5; step += 1) {
      await page.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: from + ((to - from) * step) / 5, y }]
      });
    }
    await page.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: []
    });
  };
  const documentsUrl = await page.evaluate(() => location.href);
  await swipe(300, 90);
  assert.equal(await turnedTo(4), 4, 'a swipe to the left turns forward');
  await swipe(90, 300);
  assert.equal(await turnedTo(3), 3, 'a swipe to the right turns back');
  assert.equal(
    await page.evaluate(() => location.href),
    documentsUrl,
    'a swipe to the right must not go back in history'
  );
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  // The contents' tabs stay while a long page strip scrolls below them.
  await page.evaluate(async () => {
    const app = muzeSolidDocumentsApp;
    await app.actions.muzeDocumentsShowSide('contents', true, {
      focus: false
    });
    app.actions.muzeDocumentsShowContentsTab('pages');
    await app.binding.whenIdle();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const content = app.container.querySelector(
      '.muze-documents-contents .solid-side-content'
    );
    content.scrollTop = 600;
    await new Promise((resolve) => setTimeout(resolve, 100));
    const tabs = app.container
      .querySelector('.muze-documents-tabs')
      .getBoundingClientRect();
    if (
      content.scrollTop < 300 ||
      Math.abs(tabs.top - content.getBoundingClientRect().top) > 1
    ) {
      throw new Error('The contents tabs must stay above a scrolled list.');
    }
  });
  assert.equal(exception, undefined, JSON.stringify(exception));
  page.close();
  console.log(
    'Documents PDF rendering, editor, HTML display and reload recovery passed.'
  );
}
finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
