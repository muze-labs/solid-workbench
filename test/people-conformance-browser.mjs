import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { startChrome } from './support/chrome.mjs';

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const filename =
      '../www' +
      url.pathname +
      (url.pathname.endsWith('/') ? 'index.html' : '');
    const body = await readFile(new URL(filename, import.meta.url));
    response.setHeader(
      'Content-Type',
      {
        js: 'text/javascript',
        css: 'text/css',
        svg: 'image/svg+xml',
        ttl: 'text/turtle'
      }[filename.split('.').at(-1)] || 'text/html'
    );
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let chrome;
try {
  chrome = await startChrome('about:blank');
  const page = await chrome.page();
  await page.ready();
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    window.peopleErrors = [];
    window.addEventListener('error', event => peopleErrors.push(event.message));
    window.addEventListener('unhandledrejection', event => peopleErrors.push(String(event.reason)));
  `
  });
  await page.send('Network.enable');
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 200000,
    uploadThroughput: 100000
  });
  await page.send('Page.navigate', { url: origin + '/people/' });
  await page.ready();
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false
  });
  for (let i = 0; i < 100; i++) {
    if (await page.evaluate(() => Boolean(window.solidPeople?.store))) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const result = await page.evaluate(async () => {
    const errors = [];
    window.addEventListener('error', (event) => errors.push(event.message));
    window.addEventListener('unhandledrejection', (event) =>
      errors.push(String(event.reason))
    );
    const ui = window.solidPeople.ui;
    const v = 'http://www.w3.org/2006/vcard/ns#';
    for (let i = 0; i < 25; i++) {
      await ui.runtime.store.collection.create({
        id: 'urn:test:person:' + i,
        a: v + 'Individual',
        vcard$fn: 'Person ' + String(i).padStart(2, '0')
      });
    }
    ui.actions.refreshPeople();
    await ui.binding.whenIdle();
    const scroll = ui.container.closest('.solid-people-page-scroll');
    const header = document.querySelector('.swb-suite-header');
    const top = header.getBoundingClientRect().top;
    scroll.scrollTo({ top: 180, behavior: 'instant' });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const moved = header.getBoundingClientRect().top < top;
    const edit = ui.container.querySelector('[data-simply-command=solidPeopleToggleEditing]');
    edit.click();
    await ui.binding.whenIdle();
    const editMode = [edit.textContent.trim(), edit.getAttribute('aria-pressed'),
      ui.container.querySelector('#solid-people-edit-hint').textContent.trim()];
    history.replaceState(
      {},
      '',
      ui.actions.solidPeopleHref('urn:test:person:0')
    );
    await ui.actions.solidPeopleRoute();
    await ui.binding.whenIdle();
    const editorFromList = ui.data.profile.formVisibility.hidden === null;
    await ui.commands.call('solidPeopleDone');
    await ui.binding.whenIdle();
    const recordMenu = ui.container.querySelector('#solid-people-record-menu');
    const more = ui.container.querySelector('.solid-menu-trigger[popovertarget="solid-people-record-menu"]');
    more.click();
    const recordActions = recordMenu.matches(':popover-open')
      ? [...recordMenu.querySelectorAll('button:not([hidden])')]
        .map((button) => button.textContent.trim())
      : [];
    recordMenu.hidePopover();
    edit.click();
    await ui.binding.whenIdle();
    const destinations = [
      ...document.querySelectorAll('#solid-people-write-menu button')
    ].map((button) => button.textContent.trim());
    await new Promise((resolve) => setTimeout(resolve, 40));
    ui.actions.profileUpdateDraft('email', 'unfinished');
    ui.actions.solidPeopleFlushDrafts();
    await ui.actions.solidPeopleFlushSaves();
    const saved = ui.api.readProfile(
      ui.runtime.store.collection.get('urn:test:person:0')
    );
    const draftKey =
      ui.actions.solidPeopleFilterKey() +
      ':draft:' +
      JSON.stringify(['', 'urn:test:person:0']);
    const retained = localStorage.getItem(draftKey).includes('unfinished');
    await ui.commands.call('solidPeopleDone');
    await ui.actions.selectContact('urn:test:person:1');
    await ui.actions.selectContact('urn:test:person:0');
    ui.commands.call('editProfile');
    const recovered = ui.runtime.profile.draftValues.email;
    ui.actions.profileUpdateDraft('email', 'valid@example.test');
    await ui.actions.solidPeopleFlushSaves();
    const validSaved = ui.api.readProfile(
      ui.runtime.store.collection.get('urn:test:person:0')
    ).email;
    history.replaceState(
      {},
      '',
      ui.actions.solidPeopleHref('urn:test:person:1')
    );
    await ui.actions.solidPeopleRoute();
    ui.commands.call('solidPeopleAddProperty');
    await ui.binding.whenIdle();
    const property = document.querySelector(
      '.solid-people-property-inputs select'
    );
    const field = document.querySelector('.solid-people-property-inputs input');
    return {
      moved,
      editMode,
      editorFromList,
      recordActions,
      errors: [...window.peopleErrors, ...errors],
      coreTimeMs: performance.now(),
      coldBytes:
        performance.getEntriesByType('navigation')[0].transferSize +
        performance
          .getEntriesByType('resource')
          .reduce((total, entry) => total + entry.transferSize, 0),
      requests: performance.getEntriesByType('resource').length + 1,
      layout: {
        top,
        headerTop: header.getBoundingClientRect().top,
        scroll: scroll.scrollTop,
        height: scroll.clientHeight,
        fullHeight: scroll.scrollHeight,
        headerStyle: getComputedStyle(header).top,
        listHeight: document.querySelector('.swb-people-scroll').clientHeight
      },
      saved: saved.email,
      retained,
      recovered,
      validSaved,
      destinations,
      property: Boolean(property && field),
      selected: ui.runtime.selected,
      editing: ui.data.profile.formVisibility.hidden === null
    };
  });
  console.log(JSON.stringify(result, null, 2));
  await page.evaluate(() => {
    document.querySelector('.swb-contact-details').scrollTop = 0;
  });
  const screenshot = await page.send('Page.captureScreenshot', {
    format: 'png'
  });
  await writeFile(
    '/tmp/people-phone.png',
    Buffer.from(screenshot.data, 'base64')
  );
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.editMode, ['done', 'true', 'Choose a person or organisation to edit.']);
  assert.equal(result.editorFromList, true);
  assert.deepEqual(result.recordActions, ['Delete contact']);
  assert.equal(
    result.moved,
    true,
    'list scrolling moves the header context upward'
  );
  assert.equal(result.saved, '', 'incomplete email stays out of native RDF');
  assert.equal(
    result.retained,
    true,
    'incomplete email survives in local recovery'
  );
  assert.equal(
    result.recovered,
    'unfinished',
    'Done and later navigation retain incomplete recovery'
  );
  assert.equal(result.validSaved, 'valid@example.test');
  assert.deepEqual(result.destinations, ['Device address book']);
  assert.equal(
    result.property,
    true,
    'add property immediately inserts select and value'
  );
  assert.equal(result.selected, 'urn:test:person:1');
  assert.equal(result.editing, true, 'edit mode follows record navigation');
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13
  });
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.matches('.solid-people-property-inputs input')
    ),
    true,
    'Enter on the property select focuses its value'
  );
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await page.evaluate(() => {
    document
      .querySelector('.solid-people-page-scroll')
      .scrollTo({ left: 0, top: 0, behavior: 'instant' });
    document.querySelector('.swb-contact-details').scrollTop = 0;
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const wide = await page.evaluate(() => {
    const list = document
      .querySelector('.swb-people-list')
      .getBoundingClientRect();
    const detail = document
      .querySelector('.swb-contact-details')
      .getBoundingClientRect();
    return {
      list: list.width,
      detail: detail.width,
      left: detail.left,
      right: detail.right,
      width: innerWidth
    };
  });
  assert(
    wide.detail > wide.list && wide.detail / wide.list < 1.6,
    'wide panes use the reference two-to-three proportions'
  );
  assert(wide.left >= wide.list && wide.right <= wide.width + 1);
  const wideImage = await page.send('Page.captureScreenshot', {
    format: 'png'
  });
  await writeFile(
    '/tmp/people-wide.png',
    Buffer.from(wideImage.data, 'base64')
  );
  const organizationCreation = await page.evaluate(async () => {
    const ui = solidPeople.ui;
    await ui.actions.selectContact('urn:test:person:0');
    ui.commands.call('editProfile');
    await ui.binding.whenIdle();
    const field = ui.container.querySelector('[name=organization]');
    field.focus();
    field.value = 'New organisation';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    const count = () =>
      ui.runtime.store.collection
        .list()
        .filter((node) => ui.api.profileLabel(node) === 'New organisation')
        .length;
    const beforeCommit = count();
    ui.container.querySelector('[name=role]').focus();
    await ui.runtime.solidPeopleSaveQueue;
    const afterField = count();
    await ui.commands.call('solidPeopleDone');
    const person = ui.runtime.store.collection.get('urn:test:person:0');
    const ids = ui.api.organizationLinks(person);
    const organization = ui.runtime.store.collection.get(ids[0]);
    ui.commands.call('editProfile');
    await ui.commands.call('solidPeopleDone');
    return {
      beforeCommit,
      afterField,
      count: count(),
      ids,
      name: ui.api.readProfile(organization).name,
      kind: ui.actions.contactRow(organization).kind,
      affiliation: ui.api.readProfile(person).organization
    };
  });
  assert.equal(organizationCreation.beforeCommit, 0);
  assert.equal(organizationCreation.afterField, 1);
  assert.equal(organizationCreation.count, 1);
  assert.equal(organizationCreation.ids.length, 1);
  assert.equal(organizationCreation.name, 'New organisation');
  assert.equal(organizationCreation.kind, 'organisation');
  assert.equal(organizationCreation.affiliation, 'New organisation');
  const secondary = await page.evaluate(async () => {
    const ui = window.solidPeople.ui;
    ui.actions.solidPeopleSetEditMode(false);
    const owner = 'https://owner.example/#me';
    const url = 'https://fixture.example/team/book#this';
    const id = 'https://fixture.example/team/person#this';
    const prefix = '@prefix v: <http://www.w3.org/2006/vcard/ns#>.';
    const bodies = new Map([
      [
        url.split('#')[0],
        prefix +
          '<#this> a v:AddressBook; v:fn "Project team"; v:nameEmailIndex <people>.'
      ],
      [
        'https://fixture.example/team/people',
        prefix +
          '<person#this> v:fn "Secondary person"; v:inAddressBook <book#this>. <org#this> v:fn "Team"; v:inAddressBook <book#this>.'
      ],
      [
        'https://fixture.example/team/org',
        prefix + '<#this> a v:Organization; v:fn \"Team\".'
      ],
      [
        id.split('#')[0],
        prefix +
          '<#this> a v:Individual; v:fn "Secondary person"; v:note "Original"; <https://schema.org/worksFor> <org#this>; v:role "Designer".'
      ]
    ]);
    const saved = new Map();
    const cache = (_name, { key }) => ({
      load: async () => saved.get(key),
      save: async (value) => saved.set(key, value)
    });
    const session = {
      webId: owner,
      perform: (operation) => operation(),
      // A session without an issuer: every request is the user's own.
      sendAsUser: async (send) => ({
        result: await send(session.client), asUser: true
      }),
      client: {
        get: async (target) =>
          new Response(bodies.get(target), {
            headers: {
              'Content-Type': 'text/turtle',
              'WAC-Allow': 'user="read write"'
            }
          })
      }
    };
    const OriginalBook = ui.api.LinkedAddressBook;
    const book = new OriginalBook(owner, url, cache);
    await book.open(session);
    await book.card(id, session);
    ui.runtime.solidPeopleExtraBooks.set(url, book);
    ui.actions.refreshPeople();
    history.replaceState({}, '', ui.actions.solidPeopleHref(id, url));
    const recordMenu = ui.container.querySelector('#solid-people-record-menu');
    const more = ui.container.querySelector('.solid-menu-trigger[popovertarget="solid-people-record-menu"]');
    more.click();
    const openedRecordMenu = recordMenu.matches(':popover-open');
    await ui.actions.solidPeopleRoute();
    await ui.binding.whenIdle();
    const secondaryRecordMenu = {
      hidden: !more.checkVisibility(),
      open: recordMenu.matches(':popover-open')
    };
    ui.commands.call('editProfile');
    await ui.binding.whenIdle();
    const editingSecondary = ui.runtime.solidPeopleEditingSource.book === book;
    const menu = ui.container.querySelector('#solid-people-write-menu');
    const choices = () =>
      [...menu.querySelectorAll('button')].map((button) =>
        button.textContent.trim()
      );
    const destinations = choices();
    const selectedDestination = menu
      .querySelector('[aria-current=true]')
      ?.textContent.trim();
    ui.container
      .querySelector('[popovertarget=solid-people-write-menu]')
      .click();
    const openedSourceMenu = menu.matches(':popover-open');
    menu.querySelector('[aria-current=true]').click();
    await new Promise((resolve) => setTimeout(resolve, 100));
    await ui.binding.whenIdle();
    const closedSourceMenu = !menu.matches(':popover-open');
    const preservedDestinations = choices();
    const choicesAreRows = Array.isArray(ui.data.solidPeopleWriteSource);
    ui.actions.profileUpdateDraft('notes', 'Edited in secondary book');
    await ui.actions.solidPeopleFlushSaves();
    const value = ui.api.readProfile(await book.card(id, null)).notes;
    const organizationId = 'https://fixture.example/team/org#this';
    await book.card(organizationId, session);
    book.cards.delete(id);
    const previousSession = ui.runtime.host.session;
    ui.runtime.host.session = session;
    ui.actions.refreshPeople();
    await ui.actions.selectContact(organizationId);
    await ui.actions.solidPeopleLoadMembers(organizationId);
    await ui.binding.whenIdle();
    const member = ui.data.solidPeopleMembers.find(
      (row) => row.label === 'Secondary person'
    );
    const memberLink = member?.link.href;
    const memberRole = member?.role;
    ui.runtime.host.session = previousSession;
    const deviceUnchanged = !ui.runtime.store.collection
      .list()
      .some((node) => ui.api.readProfile(node).notes === value);
    ui.runtime.collectionOwner = owner;
    const invoke = ui.runtime.host.muzeSolidUiInvoke;
    const dialog = ui.container.querySelector('.swb-open-book');
    let invoked;
    ui.api.LinkedAddressBook = class extends OriginalBook {
      constructor(account, address) {
        super(account, address, cache);
      }
    };
    ui.runtime.host.muzeSolidUiInvoke = async (capability, provider, input) => {
      invoked = { capability, provider, input };
      return { '@id': url };
    };
    await ui.actions.solidOpenDialog(dialog);
    await ui.commands.call(
      'solidPeopleBrowseBook',
      dialog.querySelector('[data-simply-command=solidPeopleBrowseBook]')
    );
    const opened = !dialog.open && ui.runtime.solidPeopleExtraBooks.has(url);
    ui.runtime.host.muzeSolidUiInvoke = invoke;
    ui.api.LinkedAddressBook = OriginalBook;
    ui.runtime.solidPeopleExtraBooks.delete(url);
    ui.actions.swb_showBook(book);
    await ui.actions.selectContact(id);
    await ui.binding.whenIdle();
    more.click();
    const primaryRecordActions = recordMenu.matches(':popover-open')
      ? [...recordMenu.querySelectorAll('button:not([hidden])')]
        .map((button) => button.textContent.trim())
      : [];
    recordMenu.hidePopover();
    return {
      editingSecondary,
      openedRecordMenu,
      secondaryRecordMenu,
      primaryRecordActions,
      openedSourceMenu,
      closedSourceMenu,
      destinations,
      selectedDestination,
      preservedDestinations,
      choicesAreRows,
      value,
      deviceUnchanged,
      opened,
      invoked,
      memberLink,
      memberRole
    };
  });
  assert.equal(secondary.editingSecondary, true);
  assert.equal(secondary.openedRecordMenu, true);
  assert.deepEqual(secondary.secondaryRecordMenu, { hidden: true, open: false });
  assert.deepEqual(secondary.primaryRecordActions, ['Contact groups…', 'Delete contact']);
  assert.equal(secondary.openedSourceMenu, true);
  assert.equal(secondary.closedSourceMenu, true);
  assert.equal(secondary.selectedDestination, 'Project team');
  assert(secondary.destinations.every((label) => label.trim()));
  assert.deepEqual(secondary.preservedDestinations, secondary.destinations);
  assert.equal(secondary.choicesAreRows, true);
  assert.equal(secondary.value, 'Edited in secondary book');
  assert.equal(secondary.deviceUnchanged, true);
  assert.equal(secondary.opened, true);
  assert.match(secondary.memberLink, /person/);
  assert.equal(secondary.memberRole, 'Designer');
  assert.equal(secondary.invoked.input.mode, 'open');
  assert.match(secondary.invoked.provider, /\/files\//);
  console.log(
    'Secondary-book editing and the Files capability integration passed.'
  );
  console.log(
    'People phone scrolling, recovery, native saving, source choice and property rows passed.'
  );
} finally {
  await chrome?.close();
  await new Promise((resolve) => server.close(resolve));
}
