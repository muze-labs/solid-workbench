import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { startChrome } from './support/chrome.mjs';

let origin;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, origin || 'http://127.0.0.1').pathname;
  if (path === '/fixture/profile') {
    res.setHeader('Content-Type', 'text/turtle');
    res.setHeader('ETag', '"p1"');
    res.end(`<${origin}/fixture/profile#me>
      <http://www.w3.org/2006/vcard/ns#fn> "Sam Jansen";
      <http://www.w3.org/2006/vcard/ns#role> "Designer";
      <http://www.w3.org/2006/vcard/ns#organization-name> "Studio Noord";
      <http://www.w3.org/ns/solid/terms#preferredSubjectPronoun> "they";
      <http://www.w3.org/ns/solid/terms#preferredObjectPronoun> "them";
      <http://www.w3.org/2006/vcard/ns#hasEmail> <mailto:sam@example.org>;
      <http://www.w3.org/2006/vcard/ns#hasTelephone> <tel:+31612345678>;
      <http://www.w3.org/ns/solid/terms#profileBackgroundColor> "#00aba9";
      <http://www.w3.org/ns/solid/terms#profileHighlightColor> "#ffffff";
      <http://www.w3.org/ns/pim/space#preferencesFile> <${origin}/fixture/prefs>;
      <http://www.w3.org/ns/pim/space#storage> <${origin}/fixture/storage/>.`);
    return;
  }
  if (path === '/fixture/prefs') {
    res.setHeader('Content-Type', 'text/turtle');
    res.setHeader('ETag', '"1"');
    res.end(`<${origin}/fixture/prefs#solid-apps> <https://vocab.muze.nl/solid-apps#theme> "system".`);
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
  for (let i = 0; i < 150; i += 1) {
    if (await evalJs('return Boolean(' + expr + ');')) {
      return;
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('Timeout waiting for: ' + expr);
}

try {
  // Account on a phone: drive its views with the host's plain snapshot.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await page.send('Page.navigate', { url: origin + '/account/' });
  await page.ready();
  await waitFor('window.swbAccountApp');
  const owner = origin + '/fixture/profile#me';
  const visibleView = 'return [...document.querySelectorAll("[data-swb-account-view]")]' +
    '.filter((view) => !view.hidden).map((view) => view.dataset.swbAccountView);';
  const baseState = {
    owner, webId: owner, status: 'Connected', connection: 'connected',
    name: 'Sam Jansen', backgroundColor: '#00aba9', highlightColor: '#ffffff',
    hasSession: true, controls: { hidden: null },
    settings: { theme: 'light', textScale: '100', density: 'comfortable',
      language: 'en' }
  };
  const show = (state) => evalJs('swbAccountApp.actions.swb_accountState(' +
    JSON.stringify(state) + ');');
  const waitForView = (view) => waitFor(
    '!document.querySelector("[data-swb-account-view=' + view + ']")?.hidden'
  );
  const stepTitle = () => evalJs(
    'return document.querySelector(".solid-title").textContent.trim();'
  );

  // The standalone page sends people to the app that owns their connection.
  await waitForView('standalone');
  assert.deepEqual(await evalJs(visibleView), ['standalone']);

  // Signed out: one step that accepts a WebID or a provider address.
  await show({ ...baseState, owner: '', webId: '', status: 'Sign in',
    connection: 'signed-out', hasSession: false, name: '', controls: { hidden: '' } });
  await waitForView('signin');
  assert.deepEqual(await evalJs(visibleView), ['signin']);
  assert.equal(await stepTitle(), 'sign in');
  assert.equal(await evalJs('return document.querySelector(' +
    '"[data-swb-account-view=signin] [data-simply-command=swb_accountBack]").textContent.trim();'), 'Cancel');

  await evalJs('await swbAccountApp.actions.swb_focusAccountView();');
  assert.equal(await evalJs('return document.activeElement.name;'), 'webId');

  // Signed in: record head in the profile colours and the action rows.
  await show(baseState);
  await waitForView('connection');
  const connection = await evalJs(`
    const view = document.querySelector('[data-swb-account-view=connection]');
    const picture = view.querySelector('.solid-record-picture');
    return {
      name: view.querySelector('.solid-section-title').textContent.trim(),
      webId: view.querySelector('.solid-record-subtitle').textContent.trim(),
      initials: getComputedStyle(picture, '::before').content,
      style: picture.getAttribute('style') || '',
      rows: [...view.querySelectorAll('.solid-action-rows > li:not([hidden]) .solid-row')]
        .map((row) => row.firstChild.textContent.trim()),
      design: Boolean(document.querySelector('link[href$="account-design.css"]')),
      overflowX: document.documentElement.scrollWidth > innerWidth
    };
  `);
  assert.equal(await stepTitle(), 'account');
  assert.equal(connection.name, 'Sam Jansen');
  assert.equal(connection.webId, owner.replace(/^https?:\/\//, ''));
  assert.equal(connection.initials, '"SJ"');
  assert.match(connection.style, /--solid-picture-background: #00aba9/);
  assert.deepEqual(connection.rows, ['view your public profile',
    'disconnect', 'switch account', 'log out']);
  assert.equal(connection.design, true);
  assert.equal(connection.overflowX, false, 'Account fits a 390px phone.');

  // Disconnected: connect replaces disconnect.
  await show({ ...baseState, status: 'Disconnected',
    connection: 'disconnected' });
  await waitFor('document.querySelector("[data-simply-field=swb_accountDisconnectRow]").hidden');
  assert.deepEqual(await evalJs(`return [...document.querySelectorAll(
    '[data-swb-account-view=connection] .solid-action-rows > li:not([hidden]) .solid-row')]
    .map((row) => row.firstChild.textContent.trim());`),
  ['view your public profile', 'connect', 'switch account', 'log out']);

  // Log out reviews what stays on this device; Cancel keeps the session.
  await evalJs('document.querySelector("[data-simply-value=logout]").click();');
  await waitForView('logout');
  assert.match(await evalJs('return document.querySelector(' +
    '"[data-swb-account-view=logout]").textContent;'), /stay on this device/);
  await waitFor('document.activeElement === document.querySelector(".solid-title")');
  await evalJs('document.querySelector("[data-swb-account-view=logout] [data-simply-command=swb_accountBack]").click();');
  await waitForView('connection');

  // A state update keeps the step the reader chose.
  await evalJs('document.querySelector("[data-swb-account-view=connection] [data-simply-value=signin]").click();');
  await waitForView('signin');
  assert.equal(await evalJs('return document.querySelector("[name=webId]").value;'), '');
  await show(baseState);
  assert.deepEqual(await evalJs(visibleView), ['signin']);
  await waitFor('document.activeElement === document.querySelector("[name=webId]")');
  await evalJs('document.querySelector("[data-swb-account-view=signin] [data-simply-command=swb_accountBack]").click();');
  await waitForView('connection');
  assert.equal(await evalJs('return document.querySelector("[name=webId]").value;'), owner);

  // The account corner: profile, account and preferences.
  await page.send('Page.navigate', { url: origin + '/people/' });
  await page.ready();
  await waitFor('window.solidPeople?.host?.view');
  const corner = await evalJs(`
    const menu = document.querySelector('#muze-solid-ui-account-menu');
    return {
      items: [...menu.querySelectorAll('li:not([hidden]) .solid-menu-item')]
        .map((item) => item.textContent.trim()),
      dialog: document.querySelector('.connect-dialog').getAttribute('aria-label')
    };
  `);
  assert.deepEqual(corner.items.slice(0, 2), ['account', 'preferences'],
    'Signed out, the menu has no profile item.');
  assert.equal(corner.dialog, 'Account');
  await evalJs('solidPeople.host.view.data.logoutVisibility = { hidden: null };');
  await waitFor('document.querySelector("#muze-solid-ui-account-menu li:not([hidden]) .solid-menu-item")?.textContent.trim() === "profile"');

  console.log('PASS: Account views, log-out review, switch account, phone fit and account corner menu.');
}
finally {
  await browser.close();
  server.close();
}
