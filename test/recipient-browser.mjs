import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { startChrome } from './support/chrome.mjs';
import { StateGraph } from '../packages/solid-app-data/src/state-rdf.mjs';
import { readProvider } from '../packages/solid-preferences/src/providers.mjs';
import { independentPeer } from './support/independent-recipient-peer.mjs';

let origin, other;
let body = '', version = 1;
const storageWrites = [];
let referenceReads = 0;
const v = '@prefix v: <http://www.w3.org/2006/vcard/ns#>. ';
const bookDocs = new Map([
  ['/settings/private-types', v + '@prefix s: <http://www.w3.org/ns/solid/terms#>. ' +
    '[] a s:TypeRegistration; s:forClass v:AddressBook; s:instance </book/index#this>. ' +
    '[] a s:TypeRegistration; s:forClass v:Individual; s:instance </registered/contact#me>.'],
  ['/registered/contact', v + '<#me> a v:Individual; v:fn "Linked colleague".'],
  ['/shared/book', v + '<#this> a v:AddressBook.'],
  ['/book/index', v + '<#this> a v:AddressBook; <http://purl.org/dc/elements/1.1/title> "Team contacts"; v:nameEmailIndex <people>; v:includesGroup <team#this>.'],
  ['/book/people', v + '<ada#card> v:fn "Ada"; v:inAddressBook <index#this>.'],
  ['/book/ada', v + '<#card> a v:Individual; v:fn "Ada"; v:url [a v:WebID; v:value "https://ada.example/#me"].'],
  ['/book/description', '<urn:sibling> <urn:note> "keep".'],
  ['/book/team', v + '<#this> v:fn "Colleagues"; v:hasMember <ada#card>.']
]);
const bookWrites = [];
const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const url = new URL(request.url, origin);
  if (url.pathname === '/book/' && request.method === 'HEAD') {
    response.setHeader('Link', '<description>; rel="describedby"');
    response.end();
    return;
  }
  if (bookDocs.has(url.pathname)) {
    const tag = '"' + bookWrites.filter((url) => url === request.url).length + '"';
    if (request.method === 'PUT') {
      if (request.headers['if-match'] !== tag) {
        response.writeHead(412).end();
        return;
      }
      let data = '';
      for await (const chunk of request) { data += chunk; }
      bookDocs.set(url.pathname, data);
      bookWrites.push(url.pathname);
    }
    response.setHeader('Content-Type', 'text/turtle');
    response.setHeader('ETag', '"' + bookWrites.filter((url) => url === request.url).length + '"');
    response.end(bookDocs.get(url.pathname));
    return;
  }
  if (url.pathname === '/profile') {
    response.setHeader('Content-Type', 'text/turtle');
    response.end(`<${origin}/profile#me>
      <http://xmlns.com/foaf/0.1/name> "Recipient owner";
      <http://www.w3.org/ns/pim/space#preferencesFile> <${origin}/prefs>;
      <http://www.w3.org/ns/pim/space#storage> <${origin}/storage/>.`);
    return;
  }
  if (url.pathname === '/prefs') {
    if (request.method === 'PUT') {
      if (request.headers['if-match'] !== '"' + version + '"') {
        response.writeHead(412).end(); return;
      }
      body = '';
      for await (const chunk of request) { body += chunk; }
      version += 1;
    }
    response.setHeader('Content-Type', 'text/turtle');
    response.setHeader('ETag', '"' + version + '"');
    response.end(body); return;
  }
  if (url.pathname.startsWith('/storage/') &&
      url.pathname !== '/storage/apps/solid-apps/launcher.ttl' &&
      !['GET', 'HEAD'].includes(request.method)) {
    storageWrites.push({ method: request.method, url: url.href });
  }
  if (url.pathname === '/storage/') {
    response.setHeader('Content-Type', 'text/turtle');
    response.end(`<${origin}/storage/> a <http://www.w3.org/ns/ldp#BasicContainer>;
      <http://www.w3.org/ns/ldp#contains> <${origin}/storage/report.pdf>.`);
    return;
  }
  if (url.pathname === '/reference-contact') {
    referenceReads += 1;
    response.setHeader('Content-Type', 'text/turtle');
    response.end('<https://independent.example/person#me> <http://www.w3.org/2006/vcard/ns#fn> "Reference contact"; <http://www.w3.org/2006/vcard/ns#hasEmail> <mailto:reference@example.org>.');
    return;
  }
  if (url.pathname === '/seed') {
    response.end('<!doctype html><title>Seed</title>'); return;
  }
  try {
    const path = url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '');
    const content = await readFile(new URL('../www' + path, import.meta.url));
    response.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript'
      : path.endsWith('.css') ? 'text/css' : path.endsWith('.svg')
        ? 'image/svg+xml' : 'text/html');
    response.end(content);
  }
  catch { response.writeHead(404).end(); }
});
const external = createServer((request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end(independentPeer({ suiteOrigin: origin, callerOrigin: other,
    provider: request.url.startsWith('/provider') || request.url.startsWith('/reference-provider'),
    referenceDocument: request.url.startsWith('/reference-provider') ? origin+'/reference-contact' : null }));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + server.address().port;
await new Promise((resolve) => external.listen(0, '127.0.0.1', resolve));
other = 'http://127.0.0.1:' + external.address().port;
body = `<urn:unrelated> <urn:keep> "preserve" .
  <${origin}/profile#me> <http://www.w3.org/ns/solid/terms#privateTypeIndex> </settings/private-types>.`;
let chrome;
async function run(page, code) {
  const result = await page.send('Runtime.evaluate', {
    expression: '(async()=>{' + code + '})()', awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
  return result.result.value;
}
async function until(page, condition) {
  for (let attempt = 0; attempt < 350; attempt += 1) {
    if (await run(page, 'return Boolean(' + condition + ');')) { return; }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error('recipient-browser: Timed out: ' + condition + '\n' +
    await run(page, `const frame = [...document.querySelectorAll('iframe')].find(item => item.checkVisibility());
      const doc = frame?.contentDocument?.body?.innerText ? frame.contentDocument : document;
      const picker = doc.querySelector('.swb-recipient-picker');
      return JSON.stringify({text:doc.body.innerText.slice(-1800),
        focus:doc.activeElement?.outerHTML.slice(0,200),
        index:picker?.querySelector('.solid-zoom-open')?.ariaExpanded,
        tiles:[...doc.querySelectorAll('.swb-recipient-picker .solid-zoom-open:not(:disabled)')]
          .map(b => b.textContent.trim())});`));
}
async function key(page, value, code) {
  const physical = value === ' ' ? 'Space' : value;
  await page.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown', key: value, code: physical,
    windowsVirtualKeyCode: code, nativeVirtualKeyCode: code
  });
  if (value !== 'Escape') {
    await page.send('Input.dispatchKeyEvent', {
      type: 'char', key: value, code: physical,
      text: value === 'Enter' ? '\r' : value,
      unmodifiedText: value === 'Enter' ? '\r' : value
    });
  }
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp', key: value, code: physical,
    windowsVirtualKeyCode: code, nativeVirtualKeyCode: code
  });
}

try {
  chrome = await startChrome(origin + '/seed', { allowPopups: true });
  const page = await chrome.page();
  await page.ready();
  await run(page, 'localStorage.setItem("solid-apps.webId",location.origin+"/profile#me");location.href="/people/";');
  await until(page, 'window.solidPeople?.store');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await run(page, `document.querySelector('[data-simply-command=swb_openBookDialog]').click();`);
  const choice = '.swb-open-book [data-simply-command=swb_chooseBook]';
  await until(page, `document.querySelector('${choice}')?.innerText.includes('Team contacts')`);
  assert.equal(await run(page, "return document.querySelector('.swb-open-book details').open;"), false);
  assert.equal(await run(page, `const dialog=document.querySelector('.swb-open-book');
    return dialog.scrollWidth <= dialog.clientWidth;`), true);
  await run(page, `document.querySelector('[data-simply-command=swb_chooseRegisteredContact]').focus();`);
  await key(page, 'Enter', 13);
  await until(page, `muzeSolidPeopleApp.data.profile.title === 'Linked colleague' &&
    !muzeSolidPeopleApp.runtime.profile.options.editable`);
  assert.equal(bookWrites.length, 0);
  await run(page, `document.querySelector('[data-simply-command=swb_openBookDialog]').click();`);
  await until(page, `document.querySelector('${choice}')?.innerText.includes('Team contacts')`);
  await run(page, `document.querySelector('${choice}').focus();`);
  await key(page, 'Enter', 13);
  await until(page, "muzeSolidPeopleApp.runtime.linkedBook?.members.size === 1");
  await until(page, "document.querySelector('.swb-people-people .swb-contact-select')");
  await run(page, "document.querySelector('.swb-people-people .swb-contact-select').click();");
  await until(page, "muzeSolidPeopleApp.data.profile.title === 'Ada'");
  await run(page, `document.querySelector('.swb-contact-details [data-simply-command=editProfile]').click();
    const form = document.querySelector('.swb-profile-form');
    form.elements.webId.value = 'https://new.example/#ada';
    form.elements.webId.dispatchEvent(new Event('input',{bubbles:true}));
    form.requestSubmit();`);
  await until(page, "!document.querySelector('[data-simply-command=solidPeopleReviewPending]').hidden");
  await run(page, "document.querySelector('[data-simply-command=solidPeopleReviewPending]').click();");
  await until(page, "document.querySelector('.swb-group-review[open]')?.innerText.includes('Colleagues')");
  assert.equal(bookWrites.length, 0);
  await run(page, "document.querySelector('.swb-group-review [value=cancel]').click();");
  await until(page, "!document.querySelector('.swb-group-review').open && !muzeSolidPeopleApp.runtime.solidPeopleReviewing && !muzeSolidPeopleApp.runtime.profile.saving");
  assert.equal(bookWrites.length, 0);
  await run(page, "document.querySelector('[data-simply-command=solidPeopleReviewPending]').click();");
  await until(page, "document.querySelector('.swb-group-review[open]')?.innerText.includes('https://new.example/#ada')");
  await run(page, "document.querySelector('.swb-group-review [value=apply]').click();");
  await until(page, "muzeSolidPeopleApp.data.profile.webId === 'https://new.example/#ada' && !muzeSolidPeopleApp.runtime.linkedBook.pendingCards.size && !muzeSolidPeopleApp.runtime.solidPeopleReviewing && !muzeSolidPeopleApp.runtime.profile.saving");
  assert.deepEqual(bookWrites, ['/book/team', '/book/ada']);
  // Edit a structured address through the shared form at phone width.
  await run(page, "document.querySelector('.swb-contact-details [data-simply-command=editProfile]').click();");
  await run(page, "document.querySelector('[data-simply-command=swb_addAddress]').click();");
  await until(page, "document.querySelector('.swb-profile-form [name=city]')");
  await run(page, `const city = document.querySelector('.swb-profile-form [name=city]');
    city.value = 'Delft'; city.dispatchEvent(new Event('input',{bubbles:true}));`);
  await until(page, "muzeSolidPeopleApp.runtime.profile.draftAddresses[0]?.city === 'Delft'");
  await run(page, "document.querySelector('.swb-profile-form').requestSubmit();");
  await until(page, "document.querySelector('.swb-profile-details').innerText.includes('Delft')");
  await until(page, "!muzeSolidPeopleApp.runtime.linkedBook.pendingCards.size && !muzeSolidPeopleApp.runtime.profile.saving");
  const cardBeforeDelete = bookDocs.get('/book/ada');
  const writesBeforeDelete = bookWrites.length;
  await run(page, "document.querySelector('.swb-contact-details [data-simply-command=remove]').click();");
  await until(page, "document.querySelector('.solid-confirm-dialog[open]')?.innerText.includes('Colleagues')");
  assert.equal(
    await run(page, "return /tombstone|\\/book\\/description/i.test(document.querySelector('.solid-confirm-dialog').innerText);"),
    false,
    'Delete dialog must stay plain-language without technical tombstone details'
  );
  assert.equal(bookWrites.length, writesBeforeDelete);
  await run(page, `const dialog = document.querySelector('.solid-confirm-dialog');
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once: true}));
    dialog.querySelector('.solid-confirm-cancel').click();
    await closed;`);
  assert.equal(bookWrites.length, writesBeforeDelete);
  await run(page, "document.querySelector('.swb-contact-details [data-simply-command=remove]').click();");
  await until(page, "document.querySelector('.solid-confirm-dialog[open]')?.innerText.includes('Colleagues')");
  await run(page, "document.querySelector('.solid-confirm-dialog .solid-confirm-accept').click();");
  await until(page, "muzeSolidPeopleApp.runtime.linkedBook.members.size === 0");
  assert.deepEqual(bookWrites.slice(writesBeforeDelete), ['/book/team', '/book/description', '/book/people']);
  assert.equal(bookDocs.get('/book/ada'), cardBeforeDelete);
  assert.match(bookDocs.get('/book/description'), /deleted/);
  await run(page, "document.querySelector('[data-simply-command=swb_localBook]').click();");
  await until(page, "!muzeSolidPeopleApp.runtime.linkedBook");
  const phoneFile = ['BEGIN:VCARD', 'VERSION:3.0',
    'FN:Alpha long contact name for a narrow phone view', 'TEL;TYPE=CELL:+31111',
    'EMAIL;TYPE=HOME:alpha@example.org', 'X-PHONE-LABEL:Personal', 'END:VCARD'].join('\r\n');
  async function previewPhoneFile() {
    await run(page, `document.querySelector('[popovertarget=swb-address-book-menu]').click();
      document.querySelector('[data-simply-command=swb_openImport]').click();
      const input=document.querySelector('.swb-phone-import input[type=file]');
      const transfer=new DataTransfer();
      transfer.items.add(new File([${JSON.stringify(phoneFile)}],'contacts.vcf',{type:'text/vcard'}));
      input.files=transfer.files;
      input.dispatchEvent(new Event('change',{bubbles:true}));`);
    await until(page, "document.querySelector('.swb-phone-import [name=include]')");
  }
  await previewPhoneFile();
  assert(await run(page, "return document.querySelector('.swb-phone-import').innerText.includes('X-PHONE-LABEL');"));
  await run(page, "document.querySelector('.swb-phone-import form').requestSubmit();");
  await until(page, "solidPeople.store.collection.list().length === 1 && !document.querySelector('.swb-phone-import').open");
  await previewPhoneFile();
  assert.equal(await run(page, "return document.querySelector('.swb-phone-import [name=include]').checked;"), false);
  await run(page, "document.querySelector('.swb-phone-import [data-simply-command=solidCloseDialog]').click();");
  await until(page, "!document.querySelector('.swb-phone-import').open");
  const identity = await run(page, `const app=muzeSolidPeopleApp;
    await app.actions.addContact('Beta');
    await app.actions.saveContact(app.runtime.selected,{
      email:'beta@example.org',phone:'+3112345',
      webId:'https://beta.example/#me\\nhttps://work.example/#beta',
      notes:'Private note for the card'
    });
    return app.runtime.selected;`);
  // Edit only the explicitly chosen source of a combined person.
  bookDocs.set('/editable/book', v + '<#this> a v:AddressBook; ' +
    '<http://purl.org/dc/elements/1.1/title> "Project team"; v:nameEmailIndex <people>.');
  bookDocs.set('/editable/people', v + '<beta#card> v:fn "Beta"; v:inAddressBook <book#this>; ' +
    '<http://www.w3.org/2002/07/owl#sameAs> <https://beta.example/#me>.');
  bookDocs.set('/editable/beta', v + '<#card> a v:Individual; v:fn "Beta"; ' +
    '<http://www.w3.org/2002/07/owl#sameAs> <https://beta.example/#me>; v:note "Project note".');
  await run(page, `document.querySelector('[data-simply-command=swb_openBookDialog]').click();`);
  await until(page, "document.querySelector('.swb-open-book').open");
  await run(page, `const form=document.querySelector('.swb-open-book form');
    form.elements.book.value=location.origin+'/editable/book#this';
    form.elements.alongside.checked=true;
    form.requestSubmit();`);
  await until(page, "!document.querySelector('.swb-open-book').open");
  await run(page, `[...document.querySelectorAll('.swb-contact-select')].find(row =>
    row.textContent.includes('Beta')).click();`);
  await until(page, "muzeSolidPeopleApp.runtime.solidPeopleEditingSource && muzeSolidPeopleApp.data.solidPeopleWriteSource.some(row => row.option.label.includes('Project team'))");
  await run(page, `document.querySelector('[data-simply-command=editProfile]').click();`);
  await until(page, "document.querySelector('.swb-profile-form').checkVisibility()");
  await run(page, `document.querySelector('[popovertarget=solid-people-write-menu]').click();
    [...document.querySelectorAll('#solid-people-write-menu button')]
      .find(button => button.textContent.includes('Project team')).click();`);
  await until(page, "muzeSolidPeopleApp.runtime.solidPeopleEditingSource?.book?.label === 'Project team' && document.querySelector('.swb-profile-form').checkVisibility()");
  await run(page, `const notes=document.querySelector('.swb-profile-form').elements.notes;
    notes.value='Changed only in Project team';
    notes.dispatchEvent(new Event('input',{bubbles:true}));
    notes.form.requestSubmit();`);
  await until(page, "!document.querySelector('.swb-profile-form').checkVisibility() && !muzeSolidPeopleApp.runtime.solidPeopleExtraBooks.values().next().value.pendingCards.size");
  assert.match(bookDocs.get('/editable/beta'), /Changed only in Project team/);
  assert.equal(await run(page, `return muzeSolidPeopleApp.api.readProfile(solidPeople.store.collection.get(${JSON.stringify(identity)})).notes;`), 'Private note for the card');
  await run(page, `document.querySelector('[data-simply-command=swb_openBookDialog]').click();`);
  await until(page, "document.querySelector('.swb-open-book').open");
  assert.equal(await run(page, `const box = [...document.querySelectorAll(
    '[data-simply-command=solidPeopleHideBook]')].find(box => box.labels[0].textContent.includes('Project team'));
    box.focus();
    return box.checked && box.labels[0].textContent.includes('Project team');`), true);
  await key(page, ' ', 32);
  await until(page, 'muzeSolidPeopleApp.runtime.solidPeopleHiddenBooks.has(location.origin+"/editable/book#this")');
  await run(page, `document.querySelector('.swb-open-book [data-simply-command=solidCloseDialog]').click();`);
  await until(page, "!document.querySelector('.swb-open-book').open && muzeSolidPeopleApp.runtime.solidPeopleExtraBooks.size===1");
  console.log('PASS: editing a merged person updated only the selected source book.');
  // Reload proves the selected book is durable before invoking a transient picker.
  await page.send('Page.reload');
  await until(page, 'window.solidPeople?.store?.collection.list().length===2');
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await run(page, 'document.querySelector("[aria-controls=solid-people-search]").click();');
  await until(page, 'document.activeElement.matches("#solid-people-search input")');
  await page.send('Input.insertText', { text: 'beta' });
  await until(page, `document.querySelectorAll('.swb-people-people li').length === 1 &&
    document.querySelector('.swb-people-people').textContent.includes('Beta')`);
  await run(page, `const contacts = solidPeople.ui;
    window.savedContactSearch = contacts.actions.captureState();
    contacts.actions.setSearch('missing');`);
  await until(page, "document.querySelectorAll('.swb-people-people li').length === 0");
  await run(page, 'solidPeople.ui.actions.restoreState(window.savedContactSearch);');
  await until(page, `document.querySelector('.solid-search-input').value === 'beta' &&
    document.querySelector('.swb-people-people').textContent.includes('Beta')`);
  await page.send('Emulation.clearDeviceMetricsOverride');
  await run(page, 'location.href="/workbench/";');
  await until(page, 'window.solidLauncher?.workspace && solidLauncher.host.session');
  // The shipped presenter also hosts Contacts and delivers cancellation.
  await run(page, `window.cancelled=false;
    solidLauncher.host.muzeSolidUiInvoke(
      'https://vocab.muze.nl/capabilities/select-recipient',
      location.origin+'/people/',{},'Select a recipient')
      .catch(error=>window.cancelled=error.code==='cancelled');`);
  await until(page, 'document.querySelector("iframe")?.contentWindow.muzeSolidPeopleApp?.runtime.recipientRequest');
  await run(page, `const doc=document.querySelector('iframe').contentDocument;
    doc.querySelector('.swb-recipient-picker [data-simply-command=swb_openBookDialog]').click();`);
  await until(page, `document.querySelector('iframe').contentDocument.querySelector('${choice}')?.innerText.includes('Team contacts')`);
  await run(page, `const doc=document.querySelector('iframe').contentDocument;
    doc.querySelector('.swb-open-book form').closest('details').querySelector('summary').click();
    const form=doc.querySelector('.swb-open-book form');
    form.elements.book.value=location.origin+'/shared/book#this';
    form.requestSubmit();`);
  await until(page, `document.querySelector('iframe').contentWindow.muzeSolidPeopleApp.runtime.linkedBook?.id.endsWith('/shared/book#this')`);
  await run(page, `const doc=document.querySelector('iframe').contentDocument;
    doc.querySelector('.swb-recipient-picker [data-simply-command=swb_openBookDialog]').click();
    doc.querySelector('.swb-open-book [data-simply-command=swb_chooseDeviceBook]').click();
    doc.querySelector('[data-simply-command=swb_cancelRecipient]').click();`);
  await until(page, 'window.cancelled && !solidLauncher.host.view.runtime.muzeSolidUiCall');
  // Real Files UI is the consumer: Share starts selection, not ACL editing.
  await run(page, `solidLauncher.workspace.open(location.origin+'/files/');`);
  let files;
  for (let attempt=0; attempt<200; attempt+=1) {
    const targets=(await page.send('Target.getTargets')).targetInfos;
    const target=targets.find(row=>row.url===origin+'/files/');
    if(target){files=await chrome.page(target.targetId);break;}
    await new Promise(resolve=>setTimeout(resolve,40));
  }
  assert(files);
  await files.ready();
  await files.send('Emulation.setDeviceMetricsOverride', {
    width:390,height:844,deviceScaleFactor:1,mobile:true
  });
  await until(files,'window.solidFiles?.host.managed?.ready');
  await run(files, 'await solidFiles.ui.actions.browse(location.origin + "/storage/");');
  await until(files,'solidFiles.ui.data.entries.length===1');
  await files.send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await files.send('Page.bringToFront');
  await until(files,'!solidFiles.ui.runtime.busy');
  await until(files,'document.querySelector(".muze-solid-files-entry-more")?.checkVisibility()');
  await run(files,'document.querySelector(".muze-solid-files-entry-more").focus();');
  await key(files,'Enter',13);
  await until(files,'document.querySelector(".muze-solid-files-entry-menu").matches(":popover-open")');
  assert.equal(await run(files, `return document.querySelector(
    '.muze-solid-files-entry-menu [data-simply-command=swb_chooseWebId]'
  );`), null);
  await run(files, `document.querySelector(
    '.muze-solid-files-entry-menu [data-simply-command=swb_shareResource]'
  ).focus();`);
  await key(files, 'Enter', 13);
  await until(files, 'document.querySelector("iframe")?.contentWindow.muzeSolidPeopleApp?.runtime.recipientRequest');
  await until(files,'document.querySelector("iframe").getAttribute("aria-busy")==="false"');
  await until(files, `Array.from(document.querySelector('iframe').contentDocument
    .querySelectorAll('.swb-recipient-picker [data-zoom-key]')).length === 2`);
  await run(files, `const doc = document.querySelector('iframe').contentDocument;
    doc.querySelector('.swb-recipient-picker .solid-zoom-open').click();`);
  await until(files, `document.querySelector('iframe').contentDocument
    .querySelector('.swb-recipient-picker .solid-zoom-open').ariaExpanded === 'true'`);
  await until(files, `document.querySelector('iframe').contentDocument
    .querySelectorAll('.swb-recipient-picker .solid-zoom-choice:disabled').length === 25`);
  await run(files, `const doc = document.querySelector('iframe').contentDocument;
    Array.from(doc.querySelectorAll('.swb-recipient-picker .solid-zoom-choice'))
      .find(button => button.textContent.trim() === 'B').click();`);
  await until(files, `document.querySelector('iframe').contentDocument.activeElement
    ?.matches('.swb-recipient-picker .solid-zoom-open:not(:disabled)') &&
    document.querySelector('iframe').contentDocument
      .querySelector('.swb-recipient-picker .solid-zoom-open').ariaExpanded !== 'true'`);
  const pickerDoc = 'document.querySelector("iframe").contentDocument';
  for (const filter of ['missing person', 'beta']) {
    await run(files, pickerDoc + '.querySelector("[aria-controls=solid-people-picker-search]").focus();');
    await key(files, 'Enter', 13);
    await until(files, pickerDoc + '.activeElement.matches("#solid-people-picker-search input")');
    await files.send('Input.insertText', { text: filter });
    const count = filter === 'beta' ? 1 : 0;
    await until(files, pickerDoc +
      '.querySelectorAll("[data-simply-command=swb_chooseRecipient]").length===' + count);
    if (count === 0) {
      await key(files, 'Escape', 27);
      await until(files, pickerDoc + '.activeElement.matches("[aria-controls=solid-people-picker-search]")');
      await until(files, pickerDoc + '.querySelectorAll("[data-simply-command=swb_chooseRecipient]").length===2');
    }
  }
  await run(files, `const doc=document.querySelector('iframe').contentDocument;
    doc.querySelector('[data-simply-command=swb_chooseRecipient]').click();`);
  await until(files,'!document.querySelector("iframe").contentDocument.querySelector("[data-simply-command=swb_useRecipient]").disabled');
  await files.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 510, deviceScaleFactor: 1, mobile: true
  });
  assert.equal(await run(files, `
    const frame = document.querySelector('.muze-solid-ui-capability-frame');
    const dialog = frame.closest('dialog');
    const doc = frame.contentDocument;
    const bar = doc.querySelector('[aria-label="Recipient actions"]');
    const cancel = bar.querySelector('[data-simply-command=swb_cancelRecipient]');
    const list = doc.querySelector('.solid-people-picker-scroll');
    const fits = () => {
      const panel = dialog.getBoundingClientRect();
      const frameY = frame.getBoundingClientRect().top;
      const actions = bar.getBoundingClientRect();
      return frameY + actions.top >= panel.top &&
        frameY + actions.bottom <= Math.min(panel.bottom, innerHeight) + 1;
    };
    list.scrollTop = 0;
    const top = fits();
    list.scrollTop = list.scrollHeight;
    const bottom = fits() && list.scrollTop > 0;
    list.scrollTop = 0;
    return top && bottom && fits() && cancel.matches('.solid-command') &&
      Boolean(cancel.querySelector('.solid-command-icon'));
  `), true, 'Share actions and command-style Cancel stay visible across the scroll range');
  if (process.env.SWB_VISUAL_DIR) {
    const shot = await files.send('Page.captureScreenshot', { format: 'png' });
    await writeFile(
      process.env.SWB_VISUAL_DIR + '/share-footer-390.png',
      Buffer.from(shot.data, 'base64')
    );
  }
  await files.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  assert.equal(await run(files, `return document.querySelector('iframe').contentWindow.muzeSolidPeopleApp.data.swb_recipientDescription.includes('beta@example.org');`),true);
  assert.equal(await run(files, `return document.querySelector('iframe').contentWindow.muzeSolidPeopleApp.data.swb_recipientDescription.includes('Alpha long');`),false);
  await run(files, `document.querySelector('iframe').contentDocument.querySelector('[data-simply-command=swb_useRecipient]').focus();`);
  await key(files,'Enter',13);
  await until(files,'solidFiles.ui.data.swb_shareEmail==="beta@example.org" && !solidFiles.ui.runtime.sharing');
  assert.equal(await run(files,'return solidFiles.ui.data.swb_sharePerson;'),'Beta');
  assert.equal(await run(files,'return solidFiles.ui.data.swb_shareId;'),identity);
  assert.equal(await run(files,'return solidFiles.ui.data.swb_shareResource;'),origin+'/storage/report.pdf');
  await until(files, `document.querySelector('.solid-toast:not([hidden])')
    ?.textContent.includes('Permissions unchanged')`);
  await run(files,'document.querySelector(".swb-files-sharing").scrollIntoView();');
  await writeFile('/tmp/contacts139-files-share-phone.png',Buffer.from(
    (await files.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await run(files,'document.querySelector("[data-simply-command=swb_changeShareRecipient]").click();');
  await until(files,'document.querySelector("iframe")?.contentWindow.muzeSolidPeopleApp?.runtime.recipientRequest');
  await run(files, `document.querySelector('iframe').contentDocument.querySelector('[data-simply-command=swb_cancelRecipient]').focus();`);
  await files.send('Page.bringToFront');
  await key(files, 'Escape', 27);
  await until(files,'!solidFiles.ui.runtime.sharing');
  assert.equal(await run(files,'return solidFiles.ui.data.swb_shareId;'),identity);
  // A reloaded Contacts task settles through the shared presenter/broker. The
  // real managed Files caller retains its existing recipient and native draft.
  await run(files, `document.querySelector(
    '[data-simply-command=swb_changeShareRecipient]').focus();`);
  await key(files, 'Enter', 13);
  await until(files, 'document.querySelector("iframe")?.contentWindow.muzeSolidPeopleApp?.runtime.recipientRequest');
  await until(files, 'solidFiles.host.view.runtime.muzeSolidUiCall?.frameLoaded');
  const interruptedTicket = await run(files,
    'return solidFiles.host.view.runtime.muzeSolidUiCall.ticket.id;');
  await run(files, 'document.querySelector("iframe").contentWindow.location.reload();');
  await until(files, '!solidFiles.ui.runtime.sharing && solidFiles.host.view.runtime.muzeSolidUiCall?.failed');
  assert.equal(await run(files, 'return solidFiles.ui.data.swb_shareId;'), identity);
  assert.equal(await run(files, 'return solidFiles.ui.data.swb_sharePerson;'), 'Beta');
  await until(page, '!solidLauncher.workspace.instances.has(' + JSON.stringify(interruptedTicket) + ')');
  assert.match(await run(files, 'return solidFiles.host.view.data.muzeSolidUiDialog.message;'), /not been restarted/);
  await writeFile('/tmp/cyc151-recipient-interrupted-phone.png', Buffer.from(
    (await files.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await run(files, `document.querySelector(
    '[data-simply-command=muzeSolidUiCloseCapability]').focus();`);
  await key(files, 'Enter', 13);
  await until(files, '!solidFiles.host.view.runtime.muzeSolidUiCall');
  await until(files, 'document.activeElement.dataset.simplyCommand==="swb_changeShareRecipient"');
  await key(files, 'Enter', 13);
  await until(files, 'document.querySelector("iframe")?.contentWindow.muzeSolidPeopleApp?.runtime.recipientRequest');
  await run(files, `document.querySelector('iframe').contentDocument.querySelector(
    '[data-simply-command=swb_cancelRecipient]').click();`);
  await until(files, '!solidFiles.ui.runtime.sharing && !solidFiles.host.view.runtime.muzeSolidUiCall');
  assert.equal(await run(files, 'return solidFiles.ui.data.swb_shareId;'), identity);
  console.log('PASS: shared Contacts reload recovery, owner-slot release, retained Files recipient, phone keyboard close/focus and explicit retry.');
  const restoredState=await run(files,'return solidFiles.ui.actions.captureState().turtle;');
  assert(!restoredState.includes('beta@example.org'),'Workspace state retains references rather than contact payloads');
  await files.send('Page.reload');
  await until(files,'window.solidFiles?.ui.data.swb_shareId');
  assert.equal(await run(files,'return solidFiles.ui.data.swb_shareId;'),identity);
  assert.equal(await run(files,'return solidFiles.ui.data.swb_sharePerson;'),'Beta');
  // Resource picking has its own selection list; normal management stays hidden.
  await run(page, `window.filePicked=null;
    solidLauncher.host.muzeSolidUiInvoke('https://vocab.muze.nl/capabilities/browse',
      location.origin+'/files/',{},'Choose a resource').then(value=>window.filePicked=value);`);
  await until(page,'document.querySelector("iframe")?.contentWindow.solidFiles?.ui.runtime.pending');
  await until(page,'document.querySelector("iframe").contentWindow.solidFiles.ui.data.entries.length===1');
  assert.equal(await run(page,'return document.querySelector("iframe").contentDocument.querySelector(".swb-file-list").checkVisibility();'),false);
  await until(page,'document.querySelector("iframe").getAttribute("aria-busy")==="false"');
  await until(page,'document.querySelector("iframe").contentDocument.querySelector(".swb-resource-choices").checkVisibility()');
  await run(page, `document.querySelector('iframe').contentDocument.querySelector('.swb-resource-choices [data-simply-command=selectResource]').click();`);
  await until(page,'window.filePicked && !solidLauncher.host.view.runtime.muzeSolidUiCall');
  assert.equal(await run(page,'return filePicked["@id"];'),origin+'/storage/report.pdf');
  assert.deepEqual(storageWrites,[]);
  await files.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  await run(page, `solidLauncher.workspace.open(${JSON.stringify(other + '/caller')});`);
  let caller;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const targets = (await page.send('Target.getTargets')).targetInfos;
    const target = targets.find((row) => row.url === other + '/caller');
    if (target) { caller = await chrome.page(target.targetId); break; }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert(caller, 'Independent caller opens');
  await caller.ready();
  await until(caller, 'window.registered');
  await caller.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true
  });
  await caller.send('Network.enable');
  await caller.send('Network.emulateNetworkConditions', {
    offline: false, latency: 150,
    downloadThroughput: 50 * 1024, uploadThroughput: 25 * 1024
  });
  const started = await run(caller, 'return performance.now();');
  await run(caller, 'document.querySelector("#choose").click();');
  await until(caller, 'document.querySelector("iframe")');
  let frame;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const tree = await caller.send('Page.getFrameTree');
    frame = tree.frameTree.childFrames?.find((item) => item.frame.url.includes('/people/'));
    if (frame) { break; }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert(frame, 'Independent caller hosts the real Contacts picker');
  const world = await caller.send('Page.createIsolatedWorld', {
    frameId: frame.frame.id, worldName: 'recipient-test'
  });
  async function inside(code) {
    const value = await caller.send('Runtime.evaluate', {
      contextId: world.executionContextId,
      expression: code, returnByValue: true, awaitPromise: true
    });
    if (value.exceptionDetails) { throw new Error(JSON.stringify(value.exceptionDetails)); }
    return value.result.value;
  }
  let requestReady = false;
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    requestReady = await inside('Boolean(document.querySelector("[data-simply-field=swb_recipientRequester]")?.textContent.trim())');
    if (requestReady) { break; }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert(requestReady, 'The cold provider receives its request before interaction');
  assert.equal(await inside('document.querySelectorAll("[data-simply-command=swb_chooseRecipient]").length'), 2);
  console.log('Cold Contacts picker from warm independent caller with cached book, 50 KiB/s down, 25 KiB/s up, 150 ms latency:', {
    ...await inside(`(()=>{
      const navigation=performance.getEntriesByType('navigation')[0];
      const resources=performance.getEntriesByType('resource');
      return {bytes:navigation.transferSize+resources.reduce((sum,row)=>sum+row.transferSize,0),
        requests:resources.length+1};
    })()`),
    milliseconds: Math.round((await run(caller, 'return performance.now();')) - started)
  });
  assert.equal(await inside('document.documentElement.scrollWidth<=innerWidth'), true);
  assert.equal(await inside('document.querySelector("[data-simply-command=newContact]").checkVisibility()'), false);
  await writeFile('/tmp/contacts139-phone-normal.png', Buffer.from(
    (await caller.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  // The second book identifies Beta in its index. Its card has never been opened.
  bookDocs.set('/overlap/book', v + '<#this> a v:AddressBook; ' +
    '<http://purl.org/dc/elements/1.1/title> "Work directory"; v:nameEmailIndex <people>.');
  bookDocs.set('/overlap/people', v + '<beta#card> v:fn "Beta"; v:inAddressBook <book#this>; ' +
    '<http://www.w3.org/2002/07/owl#sameAs> <https://beta.example/#me>.');
  bookDocs.set('/overlap/beta', v + '<#card> a v:Individual; v:fn "Beta"; ' +
    'v:hasEmail <mailto:office@example.org>; ' +
    '<http://www.w3.org/2002/07/owl#sameAs> <https://beta.example/#me>.');
  await inside('document.querySelector(".swb-recipient-picker [data-simply-command=swb_openBookDialog]").click()');
  await inside(`(() => {
    const form = document.querySelector('.swb-open-book form');
    form.elements.book.value = location.origin + '/overlap/book#this';
    form.elements.alongside.checked = true;
    form.requestSubmit();
  })()`);
  for (let attempt = 0; attempt < 250; attempt += 1) {
    if (await inside('!document.querySelector(".swb-open-book").open')) { break; }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  assert.equal(await inside('document.querySelector(".swb-open-book").open'), false,
    await inside('document.querySelector(".swb-open-book").innerText'));
  // Loaded cached rows remain selectable with no network connection.
  await caller.send('Network.enable');
  await caller.send('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
  });
  // Activate this tab and wait for bound button readiness before native keys.
  await caller.send('Page.bringToFront');
  await until(caller, 'document.hasFocus()');
  await inside('document.querySelector("[aria-controls=solid-people-picker-search]").focus();');
  await key(caller, 'Enter', 13);
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await inside('document.activeElement.matches("#solid-people-picker-search input")')) { break; }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.equal(await inside('document.activeElement.matches("#solid-people-picker-search input")'), true);
  await caller.send('Input.insertText', { text: 'Beta' });
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await inside('document.querySelectorAll("[data-simply-command=swb_chooseRecipient]").length===1')) { break; }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(await inside('document.querySelectorAll("[data-simply-command=swb_chooseRecipient]").length'), 1);
  await inside('document.querySelector("[data-simply-command=swb_chooseRecipient]").focus();');
  await key(caller, 'Enter', 13);
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await inside('!document.querySelector("[data-simply-command=swb_useRecipient]").disabled')) { break; }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(await inside('document.querySelector("[data-simply-command=swb_useRecipient]").disabled'), false,
    await inside('JSON.stringify({focus:document.activeElement.outerHTML,status:document.body.innerText,values:[...document.querySelectorAll("[data-simply-command=swb_chooseRecipient]")].map(b=>b.dataset.simplyValue)})'));

  const reviewedPartial = await inside('document.querySelector("[data-simply-field=swb_recipientDescription]").textContent');
  assert.match(reviewedPartial, /beta@example.org/);
  assert.doesNotMatch(reviewedPartial, /office@example.org/);
  assert.match(await inside('document.querySelector("[data-simply-field=swb_recipientStatus]").textContent'),
    /Partial card.*Unavailable offline: Work directory/);
  await inside('document.documentElement.style.fontSize="200%";');
  assert.equal(await inside('document.documentElement.scrollWidth<=innerWidth'), true);
  await writeFile('/tmp/contacts139-phone.png', Buffer.from(
    (await caller.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.equal(await inside(`(() => {
    const field = document.querySelector('#solid-people-picker-search input');
    const icon = document.querySelector('#solid-people-picker-search svg');
    const textStart = field.getBoundingClientRect().left +
      parseFloat(getComputedStyle(field).paddingInlineStart);
    return icon.getBoundingClientRect().right < textStart;
  })()`), true, 'Search text clears its icon at 200% phone text');
  const ax = await caller.send('Accessibility.getFullAXTree', { frameId: frame.frame.id });
  assert(ax.nodes.some((node) => node.role?.value === 'button' &&
    node.name?.value === 'Use this contact'));
  await inside('document.querySelector("[data-simply-command=swb_useRecipient]").focus();');
  assert.equal(await inside(`(()=>{
    const button=document.querySelector('[data-simply-command=swb_useRecipient]');
    const bounds=button.getBoundingClientRect();
    return bounds.left>=0 && bounds.right<=innerWidth &&
      button.scrollWidth<=button.clientWidth;
  })()`), true, 'Confirmation remains fully readable at 200% phone text');
  await writeFile('/tmp/contacts139-phone-controls.png', Buffer.from(
    (await caller.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await key(caller, 'Enter', 13);
  await until(caller, 'window.outcome');
  assert.equal(await run(caller, 'return outcome["@id"];'), identity);
  await caller.send('Network.emulateNetworkConditions', {
    offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1
  });
  assert.equal(await run(caller, 'return outcome.description.turtle;'), reviewedPartial);
  await until(caller, '!document.querySelector("iframe")');
  await run(caller, 'document.querySelector("#choose").click();');
  await until(caller, 'document.querySelector("iframe")');
  let secondWorld;
  for (let attempt = 0; attempt < 250; attempt += 1) {
    const tree = await caller.send('Page.getFrameTree');
    const second = tree.frameTree.childFrames?.find(item => item.frame.url.includes('/people/'));
    if (second) {
      secondWorld = await caller.send('Page.createIsolatedWorld', {
        frameId: second.frame.id, worldName: 'recipient-test-online'
      });
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  assert(secondWorld);
  async function online(code) {
    const reply = await caller.send('Runtime.evaluate', {
      contextId: secondWorld.executionContextId, expression: code, returnByValue: true
    });
    if (reply.exceptionDetails) { throw new Error(JSON.stringify(reply.exceptionDetails)); }
    return reply.result.value;
  }
  const betaButton = `[...document.querySelectorAll('[data-simply-command=swb_chooseRecipient]')]
    .find(button => button.checkVisibility() && button.textContent.includes('Beta'))`;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (await online('Boolean(document.querySelector("[data-simply-field=swb_recipientRequester]")?.textContent.trim()) && ' + betaButton + ' !== undefined')) { break; }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  assert(await online('Boolean(' + betaButton + ')'), await online('document.body.innerText'));
  await online(betaButton + '.click()');
  for (let attempt = 0; attempt < 250; attempt += 1) {
    if (await online('!document.querySelector("[data-simply-command=swb_useRecipient]").disabled')) { break; }
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  const reviewedFull = await online('document.querySelector("[data-simply-field=swb_recipientDescription]").textContent');
  assert.match(reviewedFull, /office@example.org/, await online('document.body.innerText'));
  assert.match(reviewedFull, /beta@example.org/);
  await online('document.querySelector("[data-simply-command=swb_useRecipient]").click()');
  await until(caller, 'window.outcome');
  assert.equal(await run(caller, 'return outcome.description.turtle;'), reviewedFull);
  console.log('PASS: independent caller received exactly the reviewed offline partial and online merged RDF.');
  // Actual preferences presentation changes the next provider, without caller edits.
  await run(page, 'solidLauncher.host.view.commands.call("preferences");');
  await until(page, 'document.querySelector("iframe")?.contentWindow.swbPreferencesApp?.runtime.request && document.querySelector("iframe").contentWindow.swbPreferencesApp.runtime.settings && document.querySelector("iframe").getAttribute("aria-busy")=="false"');
  await run(page, `const app=document.querySelector('iframe').contentWindow.swbPreferencesApp;
    app.actions.swb_selectSection('providers');
    app.commands.call('swb_chooseProviderKind',{value:'recipientProvider'});`);
  await run(page, `const app=document.querySelector('iframe').contentWindow.swbPreferencesApp;
    await app.actions.swb_saveProvider({application:'urn:independent:recipient',url:${JSON.stringify(other + '/provider')}});`);
  await until(page, 'solidLauncher.host.preferences.recipientProvider?.application==="urn:independent:recipient"');
  await until(page, 'document.querySelector("iframe").contentWindow.swbPreferencesApp.runtime.settings.pending().length===0');
  assert.equal(readProvider(new StateGraph(body, origin+'/prefs'), origin+'/prefs',
    'https://vocab.muze.nl/capabilities/select-recipient').application,
    'urn:independent:recipient');
  await run(page, 'await solidLauncher.host.view.commands.call("muzeSolidUiCloseCapability");');
  await until(page, '!solidLauncher.host.view.runtime.muzeSolidUiCall');
  await run(caller, 'document.querySelector("#choose").click();');
  await until(caller, 'document.querySelector("iframe")');
  await until(caller, 'document.querySelector("iframe").contentWindow.pending !== undefined || document.querySelector("iframe").contentDocument?.body?.innerText?.includes("Selection requested")');
  await run(caller, 'document.querySelector("iframe").contentDocument.querySelector("#choose").click();');
  await until(caller, 'window.outcome');
  assert.equal(await run(caller, 'return outcome["@id"];'), 'https://independent.example/person#me');
  // Cancellation leaves the previous chosen contact intact in the caller view.
  await run(caller, 'document.querySelector("#choose").click();');
  await until(caller, 'document.querySelector("iframe")?.contentDocument?.body?.innerText.includes("Selection requested")');
  await run(caller, 'document.querySelector("iframe").contentDocument.querySelector("#cancel").click();');
  await until(caller, 'window.failure');
  assert.equal(await run(caller, 'return failure.code;'), 'cancelled');
  assert.equal(await run(caller, 'return window.selected;'), 'https://independent.example/person#me');
  // A second browse provider through the same independent caller and broker.
  await run(page, 'solidLauncher.host.view.commands.call("preferences");');
  await until(page, 'document.querySelector("iframe")?.contentWindow.swbPreferencesApp?.runtime.request && document.querySelector("iframe").contentWindow.swbPreferencesApp.runtime.settings && document.querySelector("iframe").getAttribute("aria-busy")=="false"');
  await run(page, `const app=document.querySelector('iframe').contentWindow.swbPreferencesApp;
    app.actions.swb_selectSection('providers');
    await app.actions.swb_saveProvider({application:'urn:independent:browse',url:${JSON.stringify(other + '/provider')}});`);
  await until(page, 'solidLauncher.host.preferences.browseProvider?.application==="urn:independent:browse"');
  await until(page, 'document.querySelector("iframe").contentWindow.swbPreferencesApp.runtime.settings.pending().length===0');
  const saved = new StateGraph(body, origin+'/prefs');
  assert.equal(readProvider(saved, origin+'/prefs').application, 'urn:independent:browse');
  assert.equal(readProvider(saved, origin+'/prefs',
    'https://vocab.muze.nl/capabilities/select-recipient').application,
    'urn:independent:recipient');
  await run(page, 'await solidLauncher.host.view.commands.call("muzeSolidUiCloseCapability");');
  await until(page, '!solidLauncher.host.view.runtime.muzeSolidUiCall');
  await run(caller, 'window.invoke("https://vocab.muze.nl/capabilities/browse");');
  await until(caller, 'document.querySelector("iframe")?.contentDocument?.body?.innerText.includes("Selection requested")');
  await run(caller, 'document.querySelector("iframe").contentDocument.querySelector("#choose").click();');
  await until(caller, 'window.outcome');
  assert.equal(await run(caller, 'return outcome["@id"];'), 'https://independent.example/person#me');
  await run(page, 'solidLauncher.host.view.commands.call("preferences");');
  await until(page, 'document.querySelector("iframe")?.contentWindow.swbPreferencesApp?.runtime.request && document.querySelector("iframe").contentWindow.swbPreferencesApp.runtime.settings && document.querySelector("iframe").getAttribute("aria-busy")=="false"');
  await run(page, `const app=document.querySelector('iframe').contentWindow.swbPreferencesApp;
    app.actions.swb_selectSection('providers');
    app.commands.call('swb_chooseProviderKind',{value:'recipientProvider'});
    await app.actions.swb_saveProvider({application:'urn:independent:reference',url:${JSON.stringify(other + '/reference-provider')}});`);
  await until(page, 'solidLauncher.host.preferences.recipientProvider?.application==="urn:independent:reference"');
  await run(page, 'await solidLauncher.host.view.commands.call("muzeSolidUiCloseCapability");');
  await until(page, '!solidLauncher.host.view.runtime.muzeSolidUiCall');
  await run(files, 'document.querySelector("[data-simply-command=swb_changeShareRecipient]").click();');
  await until(files, 'solidFiles.host.view.runtime.muzeSolidUiCall?.attached');
  const providerFrames=await files.send('Page.getFrameTree');
  const remoteFrame=providerFrames.frameTree.childFrames.find(row=>row.frame.url.startsWith(other));
  const remoteWorld=await files.send('Page.createIsolatedWorld',{frameId:remoteFrame.frame.id,worldName:'reference-provider'});
  for(let attempt=0;attempt<200;attempt+=1){
    const result=await files.send('Runtime.evaluate',{contextId:remoteWorld.executionContextId,
      expression:'document.body.innerText.includes("Selection requested")',returnByValue:true});
    if(result.result.value){break;}
    await new Promise(resolve=>setTimeout(resolve,40));
  }
  await files.send('Runtime.evaluate',{contextId:remoteWorld.executionContextId,
    expression:'document.querySelector("#choose").click();'});
  await until(files,'solidFiles.ui.data.swb_shareEmail==="reference@example.org"');
  assert(referenceReads>0,'The caller reads the provided document through its own session');
  assert.equal(await run(files,'return solidFiles.ui.data.swb_shareId;'),'https://independent.example/person#me');
  assert.deepEqual(storageWrites,[],'Selection makes no sharing-target, address-book or permission writes');
  assert(body.includes('preserve'));
  await writeFile('/tmp/contacts139-caller.png', Buffer.from(
    (await caller.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  console.log('PASS: real Files Share UI consumes local RDF and source-document references; cancellation/reload preservation, dedicated Files picker, independent Contacts caller/provider replacement, phone/keyboard/offline selection and no sharing-target or permission writes.');
}
finally {
  await chrome?.close();
  await new Promise((resolve) => server.close(resolve));
  await new Promise((resolve) => external.close(resolve));
}
