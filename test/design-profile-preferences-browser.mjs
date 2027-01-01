import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { startChrome } from './support/chrome.mjs';

let origin;
let pearlDelay;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, origin || 'http://127.0.0.1').pathname;
  if (pearlDelay && path.endsWith('/solid-design.pearl.css')) {
    await pearlDelay;
  }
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
  // 1. Verify Preferences solid-design UI on phone (390x844) and desktop (1280x900)
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await page.send('Page.navigate', { url: origin + '/preferences/' });
  await page.ready();
  await waitFor('window.swbPreferencesApp?.data.swb_accentTiles?.length >= 21');

  const prefsInitial = await evalJs(`
    return {
      hasSolidDesignCss: Boolean(document.querySelector('link[href$="solid-design.css"]')),
      hasPrefsDesignCss: Boolean(document.querySelector('link[href$="preferences-design.css"]')),
      themeCards: document.querySelectorAll('.prefs-theme-card').length,
      accentTiles: document.querySelectorAll('.solid-colour-picker input[name="swb_accentChoice"]').length,
      pivotTabs: [...document.querySelectorAll('.solid-pivot-header')].map(b => b.textContent.trim()),
      overflowX: document.documentElement.scrollWidth > innerWidth
    };
  `);
  assert.equal(prefsInitial.hasSolidDesignCss, true);
  assert.equal(prefsInitial.hasPrefsDesignCss, true);
  assert.equal(prefsInitial.themeCards, 3);
  assert.equal(prefsInitial.accentTiles, 21);
  assert.deepEqual(prefsInitial.pivotTabs, ['system', 'applications']);
  assert.equal(prefsInitial.overflowX, false, 'Preferences fits 390px phone without horizontal overflow');

  // Switch pivot to applications and pick People
  await evalJs(`document.querySelector('[data-simply-command="swb_choosePivot"][data-simply-value="applications"]').click();`);
  await waitFor('document.querySelectorAll("[data-simply-command=swb_selectAppRow]").length >= 4');
  await evalJs(`[...document.querySelectorAll('[data-simply-command="swb_selectAppRow"]')].find(b => b.textContent.includes('People')).click();`);
  await waitFor('swbPreferencesApp.runtime.section === "contacts-storage" && swbPreferencesApp.data.swb_pivot === "applications"');

  // Test bottom search bar + filter + Escape
  await evalJs(`document.querySelector('[data-simply-command="swb_togglePrefsSearch"]').click();`);
  await waitFor('!document.querySelector(".swb-prefs-search-bar").hidden');
  await evalJs(`
    const input = document.querySelector('.swb-prefs-search-bar input');
    input.value = 'lang';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  `);
  await waitFor('document.querySelectorAll("#swb-preferences-search-results li").length === 1');
  await evalJs(`
    const input = document.querySelector('.swb-prefs-search-bar input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  `);
  await waitFor('document.querySelector(".swb-prefs-search-bar").hidden');

  await evalJs('swbPreferencesApp.actions.swb_selectSection("appearance");');
  await waitFor('swbPreferencesApp.runtime.section === "appearance"');
  // Pick a named accent (teal), then a custom hex colour (#22aa88) and visual dark theme card
  await evalJs(`
    const tile = document.querySelector('input[name="swb_accentChoice"][value="teal"]');
    tile.click();
  `);
  await waitFor('document.documentElement.classList.contains("solid-accent-teal")');
  await evalJs(`
    const custom = document.querySelector('.solid-colour-other input[type="color"]');
    custom.value = '#22aa88';
    custom.dispatchEvent(new Event('change', { bubbles: true }));
  `);
  await waitFor('document.documentElement.classList.contains("solid-accent-custom") && document.documentElement.style.getPropertyValue("--solid-custom-accent") === "#22aa88"');
  await evalJs(`document.querySelector('input[name="swb_themeCard"][value="dark"]').click();`);
  await waitFor('document.body.classList.contains("ds-darkmode")');

  const designPicker = '[name=swb_designLanguage]';
  const chooseDesign = async (value) => {
    await evalJs(`
      const picker = document.querySelector('${designPicker}');
      picker.focus();
      picker.value = '${value}';
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    `);
  };
  assert.equal(await evalJs(`
    return performance.getEntriesByType('resource').some(({name}) =>
      /solid-design[.](pearl|tokamak|fluent|material)[.]css/.test(name)
    );
  `), false, 'Initial Metro does not fetch alternative styles');
  await page.send('Network.enable');
  await page.send('Network.setBlockedURLs', { urls: ['*solid-design.pearl.css'] });
  await chooseDesign('pearl');
  await waitFor('document.querySelector(".solid-toast").textContent.includes("Could not load")');
  assert.equal(await evalJs('return document.documentElement.dataset.solidDesign'), 'metro');
  await waitFor('document.querySelector("[name=swb_designLanguage]").value === "metro"');
  await page.send('Network.setBlockedURLs', { urls: [] });
  for (const design of ['tokamak', 'material', 'fluent', 'metro', 'pearl']) {
    await chooseDesign(design);
    await waitFor(`document.documentElement.dataset.solidDesign === '${design}' &&
      swbPreferencesApp.runtime.settings.settings().designLanguage === '${design}'`);
    assert.equal(await evalJs(`
      const picker = document.querySelector('${designPicker}');
      return document.activeElement === picker &&
        document.documentElement.scrollWidth <= innerWidth &&
        document.body.classList.contains('ds-darkmode') &&
        document.documentElement.style.getPropertyValue('--solid-custom-accent') === '#22aa88';
    `), true, design + ' keeps focus, mode, accent and phone layout');
  }

  // Hold Pearl back on a cold phone launch. No Metro controls should
  // become visible or receive keyboard focus before the chosen sheets.
  await page.send('Network.setCacheDisabled', { cacheDisabled: true });
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }]
  });
  let releasePearl;
  pearlDelay = new Promise(resolve => { releasePearl = resolve; });
  try {
    await page.send('Page.navigate', { url: origin + '/files/' });
    await waitFor(`location.pathname === '/files/' &&
      document.querySelector('link[data-solid-sheet=pearl][href]')`);
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Tab', windowsVirtualKeyCode: 9
    });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab' });
    assert.equal(await evalJs(`
      const app = document.querySelector('#app');
      return document.body.innerText.trim() === 'Opening Files…' &&
        !app.contains(document.activeElement) &&
        getComputedStyle(app).visibility === 'hidden';
    `), true);
  }
  finally {
    releasePearl();
    pearlDelay = null;
  }
  await waitFor(`document.documentElement.dataset.solidDesign === 'pearl' &&
    getComputedStyle(document.querySelector('#app')).visibility === 'visible'`);
  await waitFor(`(() => {
    const opening = getComputedStyle(document.querySelector('.swb-opening'));
    return opening.visibility === 'visible' && opening.opacity > 0 &&
      opening.opacity < 1 && opening.pointerEvents === 'none';
  })()`);
  await waitFor(`getComputedStyle(document.querySelector('.swb-opening'))
    .visibility === 'hidden'`);

  // An unavailable stylesheet must leave the app usable without overwriting
  // the saved choice. The next launch can use Pearl again.
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  });
  await page.send('Network.setBlockedURLs', { urls: ['*solid-design.pearl.css'] });
  await page.send('Page.navigate', { url: origin + '/profile/' });
  await waitFor(`window.solidProfile?.ui &&
    getComputedStyle(document.querySelector('#app')).visibility === 'visible'`);
  assert.equal(await evalJs('return document.documentElement.dataset.solidDesign'), 'metro');
  assert.equal(await evalJs(`
    const opening = document.querySelector('.swb-opening');
    return !opening.getAnimations().length &&
      getComputedStyle(opening).visibility === 'hidden';
  `), true);
  await page.send('Emulation.setEmulatedMedia', { features: [] });
  await page.send('Network.setBlockedURLs', { urls: [] });
  await page.send('Network.setCacheDisabled', { cacheDisabled: false });
  await page.send('Page.navigate', { url: origin + '/preferences/' });
  await page.ready();
  await waitFor('window.swbPreferencesApp?.runtime.settings');
  await waitFor('document.documentElement.classList.contains("solid-accent-custom") && document.body.classList.contains("ds-darkmode")');

  await waitFor('document.documentElement.dataset.solidDesign === "pearl"');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await waitFor('document.querySelector(".prefs-master").offsetWidth <= 384');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await chooseDesign('metro');
  await waitFor('swbPreferencesApp.runtime.settings.settings().designLanguage === "metro"');
  // 2. Verify Profile solid-design UI on phone (390x844) and desktop (1280x900)
  await page.send('Page.navigate', { url: origin + '/profile/' });
  await page.ready();
  await waitFor('window.solidProfile?.ui');
  await evalJs(`
    localStorage.setItem('solid-apps.webId', ${JSON.stringify(origin + '/fixture/profile#me')});
    await solidProfile.ui.actions.viewResource(${JSON.stringify(origin + '/fixture/profile#me')});
  `);
  await waitFor('document.querySelector(".swb-profile-card h2")?.textContent === "Sam Jansen"');

  const profilePhone = await evalJs(`
    const pic = document.querySelector('.solid-record-picture');
    return {
      hasSolidDesignCss: Boolean(document.querySelector('link[href$="solid-design.css"]')),
      hasProfileDesignCss: Boolean(document.querySelector('link[href$="profile-design.css"]')),
      initials: pic?.textContent.trim(),
      picStyle: pic?.getAttribute('style') || '',
      publicNotice: document.querySelector('.profile-public')?.textContent.trim() || '',
      syncText: document.querySelector('.solid-sync-text')?.textContent.trim() || '',
      actionCount: document.querySelectorAll('.solid-action-rows a').length,
      overflowX: document.documentElement.scrollWidth > innerWidth
    };
  `);
  assert.equal(profilePhone.hasSolidDesignCss, true);
  assert.equal(profilePhone.hasProfileDesignCss, true);
  assert.equal(profilePhone.initials, 'SJ');
  assert.match(profilePhone.picStyle, /--solid-picture-background:\s*#00aba9/);
  assert.match(profilePhone.publicNotice, /Public: anyone with your WebID/);
  assert.ok(profilePhone.syncText.length > 0, 'Profile shows sync state');
  assert.equal(profilePhone.actionCount, 2, 'Profile shows call and email action rows');
  assert.equal(profilePhone.overflowX, false, 'Profile fits 390px phone without horizontal overflow');

  // Open Share dialog from bottom command bar
  await evalJs(`document.querySelector('[data-simply-command="swb_openProfileShare"]').click();`);
  await waitFor('document.querySelector(".swb-profile-share-dialog").open');
  await evalJs(`document.querySelector('.swb-profile-share-dialog .solid-dialog-close').click();`);
  await waitFor('!document.querySelector(".swb-profile-share-dialog").open');

  // Switch to desktop and verify edit colour picker tiles live update picture preview
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await evalJs(`
    solidProfile.ui.runtime.profile.options.editable = true;
    solidProfile.ui.actions.profileBeginEdit();
  `);
  await waitFor('!document.querySelector(".swb-profile-form").hidden');
  const editColors = await evalJs(`
    const bgTile = document.querySelector('input[name="swb_palette_backgroundColor"][value="#d80073"]');
    bgTile.click();
    return {
      inputVal: document.querySelector('input[name="backgroundColor"]').value,
      picStyle: document.querySelector('.swb-profile-form .solid-record-picture')?.getAttribute('style') || ''
    };
  `);
  assert.equal(editColors.inputVal, '#d80073');
  assert.match(editColors.picStyle, /--solid-picture-background:\s*#d80073/);

  console.log('PASS: Profile & Preferences solid-design layout, pivot, search, colour pickers, custom accent persistence, share dialog and phone/desktop fit.');
}
finally {
  await browser.close();
  server.close();
}
