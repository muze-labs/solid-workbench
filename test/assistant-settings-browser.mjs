import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { startAssistantPreview } from '../scripts/assistant-preview.mjs';
import { formatBrowserException, startChrome } from './support/chrome.mjs';

async function waitFor(check, message) {
  for (let attempt = 0; attempt < 160; attempt += 1) {
    const value = await check();
    if (value) {
      return value;
    }
    await delay(50);
  }
  throw new Error('assistant settings browser: ' + message);
}

async function run(page, fn, argument) {
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', {
    expression: `(${fn})(${JSON.stringify(argument)})`,
    awaitPromise: true,
    returnByValue: true
  });
  if (exceptionDetails) {
    throw new Error(formatBrowserException(exceptionDetails));
  }
  return result.value;
}

function field(page, name) {
  return run(
    page,
    (fieldName) =>
      document.querySelector('[data-simply-field="' + fieldName + '"]')
        ?.textContent,
    name
  );
}

function click(page, command) {
  return run(
    page,
    (name) => {
      document.querySelector('[data-simply-command="' + name + '"]').click();
    },
    command
  );
}

async function press(page, key, code, windowsVirtualKeyCode) {
  for (const type of ['keyDown', 'keyUp']) {
    await page.send('Input.dispatchKeyEvent', {
      type,
      key,
      code,
      windowsVirtualKeyCode
    });
  }
}

const preview = await startAssistantPreview();
let browser;
try {
  browser = await startChrome('about:blank', { allowPopups: true });
  const settings = await browser.page();
  await settings.ready();
  await settings.send('Page.navigate', { url: preview.settingsUrl });
  await waitFor(
    () =>
      settings.evaluate(() =>
        document.querySelector('li button')?.checkVisibility()
      ),
    'Settings did not become available.'
  );
  await settings.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    mobile: true,
    deviceScaleFactor: 1
  });
  assert.equal(
    await settings.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    ),
    true
  );
  await settings.evaluate(() => {
    localStorage.setItem('solid-assistant-test-partition', 'settings');
  });
  const { targetId: settingsId } = (await settings.send('Target.getTargetInfo'))
    .targetInfo;
  const sync = (fn, arg) => run(settings, fn, arg);

  function siteClick(page, index, command) {
    return run(
      page,
      ({ index, command }) => {
        document
          .querySelectorAll('li')
          [index].querySelector('[data-simply-command="' + command + '"]')
          .click();
      },
      { index, command }
    );
  }

  function row(index, fieldName) {
    return sync(
      ({ index, fieldName }) =>
        document
          .querySelectorAll('[data-simply-list="sites"] > li')
          [index]?.querySelector('[data-simply-field$="' + fieldName + '"]')
          ?.textContent,
      { index, fieldName }
    );
  }

  async function expectRow(index, fieldName, value) {
    await waitFor(
      async () => (await row(index, fieldName)) === value,
      'Settings did not show ' + fieldName + ' as ' + value + '.'
    ).catch(async (error) => {
      const status = await settings.evaluate(() =>
        [...document.querySelectorAll('li')]
          .map((row) => row.outerHTML)
          .join('\n')
      );
      throw new Error(error.message + '\n' + status, { cause: error });
    });
  }

  async function targetOn(page, predicate, message) {
    return waitFor(async () => {
      const { targetInfos } = await page.send('Target.getTargets');
      return targetInfos.find(predicate);
    }, message);
  }

  async function openFixture(settingsTab, index, origin) {
    const { targetId: settingsTabId } = (
      await settingsTab.send('Target.getTargetInfo')
    ).targetInfo;
    await settingsTab.send('Page.bringToFront');
    await siteClick(settingsTab, index, 'solidAssistantOpenFixture');
    const target = await targetOn(
      settingsTab,
      ({ type, url, openerId }) =>
        type === 'page' &&
        url.startsWith(origin + '/#session=') &&
        openerId === settingsTabId,
      'Fixture did not open.'
    );
    const page = await browser.page(target.targetId);
    await page.ready();
    await page.send('Page.bringToFront');
    await waitFor(
      () =>
        page.evaluate(() =>
          document
            .querySelector('iframe')
            ?.contentDocument?.querySelector('li input')
            ?.checkVisibility()
        ),
      'Bookmark selection did not become available.'
    );
    const selected = await run(page, () => {
      const checkbox = document
        .querySelector('iframe')
        .contentDocument.querySelector('li input');
      checkbox.focus();
      return checkbox.checked;
    });
    if (!selected) {
      await press(page, ' ', 'Space', 32);
    }
    await waitFor(
      () =>
        page.evaluate(
          () =>
            document
              .querySelector('iframe')
              .contentDocument.querySelector('li input').checked
        ),
      'Keyboard did not select the bookmark.'
    );
    return page;
  }

  async function startRequest(page, panelPath) {
    await page.send('Page.bringToFront');
    await run(page, () => {
      document
        .querySelector('iframe')
        .contentDocument.querySelector(
          '[data-simply-command="solidAssistantSuggest"]'
        )
        .click();
    });
    const prefix = preview.assistantOrigin + panelPath + '#';
    const address = await waitFor(
      async () => {
        const source = await page.evaluate(
          () =>
            document
              .querySelector('iframe')
              .contentDocument.querySelector('.solid-assistant-dock iframe').src
        );
        return source.startsWith(prefix) && source;
      },
      'Bookmarks did not request the assistant at ' + panelPath + '.'
    ).catch(async (error) => {
      const status = await page.evaluate(
        () => document.querySelector('iframe').contentDocument.body.innerText
      );
      throw new Error(error.message + '\n' + status, { cause: error });
    });
    const target = await targetOn(
      page,
      ({ type, url }) => type === 'iframe' && url === address,
      'Assistant frame did not open at ' + panelPath + '.'
    ).catch(async (error) => {
      const status = await page.evaluate(
        () => document.querySelector('iframe').contentDocument.body.innerText
      );
      throw new Error(error.message + '\n' + status, { cause: error });
    });
    const panel = await browser.page(target.targetId);
    await waitFor(
      () =>
        panel.evaluate(
          () =>
            document
              .querySelector('[data-simply-command="solidAssistantApprove"]')
              ?.checkVisibility() &&
            document
              .querySelector('[data-simply-field="settingsStatus"]')
              ?.textContent.startsWith('Connected')
        ),
      'Assistant frame did not link to the settings tab.'
    );
    return panel;
  }

  function approve(panel) {
    return click(panel, 'solidAssistantApprove');
  }

  async function proposedBy(panel, model) {
    await waitFor(
      async () =>
        (await field(panel, 'status'))?.includes('ready from ' + model),
      'Model that generated the result did not match ' + model
    );
  }

  async function finish(page, panel) {
    await click(panel, 'solidAssistantReturnSuggestions');
    panel.close();
    await waitFor(
      () =>
        page.evaluate(
          () =>
            !document
              .querySelector('iframe')
              .contentDocument.querySelector('.solid-assistant-dock').open
        ),
      'Bookmarks did not receive the suggestions.'
    );
  }

  await siteClick(settings, 0, 'solidAssistantToggleGrant');
  await siteClick(settings, 1, 'solidAssistantToggleGrant');
  const first = await openFixture(settings, 0, preview.callerOrigin);
  const second = await openFixture(settings, 1, preview.secondCallerOrigin);
  assert.notEqual(
    new URL(preview.callerOrigin).hostname,
    new URL(preview.secondCallerOrigin).hostname
  );
  let firstPanel = await startRequest(first, '/panel');
  let secondPanel = await startRequest(second, '/panel-second');
  await settings.send('Page.bringToFront');
  await expectRow(0, 'dispatchCount', '0');
  await expectRow(1, 'dispatchCount', '0');
  assert.equal(await field(firstPanel, 'effectiveModel'), 'mock-topic-labels');
  assert.equal(await field(secondPanel, 'effectiveModel'), 'mock-topic-labels');
  for (const panel of [firstPanel, secondPanel]) {
    assert.equal(
      await panel.evaluate(() =>
        localStorage.getItem('solid-assistant-test-partition')
      ),
      null
    );
  }
  await firstPanel.evaluate(() => {
    localStorage.setItem('solid-assistant-test-partition', 'first frame');
  });
  assert.equal(
    await secondPanel.evaluate(() =>
      localStorage.getItem('solid-assistant-test-partition')
    ),
    null
  );

  await approve(firstPanel);
  await waitFor(
    async () => (await row(0, 'activity'))?.startsWith('Queued'),
    'The original model request did not queue.'
  );
  await settings.evaluate(() => {
    const field = document.querySelector('select');
    field.focus();
  });
  await press(settings, 'ArrowDown', 'ArrowDown', 40);
  for (const panel of [firstPanel, secondPanel]) {
    await waitFor(
      async () =>
        (await field(panel, 'effectiveModel')) === 'mock-title-labels',
      'The new model did not reach both frames.'
    );
  }
  await proposedBy(firstPanel, 'mock-topic-labels');
  await finish(first, firstPanel);
  firstPanel = await startRequest(first, '/panel');
  await approve(firstPanel);
  await approve(secondPanel);
  await proposedBy(firstPanel, 'mock-title-labels');
  await proposedBy(secondPanel, 'mock-title-labels');
  await finish(first, firstPanel);
  await finish(second, secondPanel);
  for (const page of [first, second]) {
    assert.match(
      await page.evaluate(
        () => document.querySelector('iframe').contentDocument.body.innerText
      ),
      /Digital identity — title: digital identity/
    );
  }

  firstPanel = await startRequest(first, '/panel');
  const dispatchedBeforeRevocation = await row(0, 'dispatchCount');
  await approve(firstPanel);
  await waitFor(
    async () => (await row(0, 'activity'))?.startsWith('Queued'),
    'The request to revoke did not queue.'
  );
  await siteClick(settings, 0, 'solidAssistantToggleGrant');
  await waitFor(
    async () => (await row(0, 'activity')) === 'Blocked by revocation',
    'Revocation did not settle the queued request.'
  );
  assert.equal(await row(0, 'dispatchCount'), dispatchedBeforeRevocation);
  await waitFor(
    async () =>
      (await field(firstPanel, 'status'))?.includes(
        'permission is unavailable'
      ),
    'The revoked frame did not report its denied request.'
  );
  assert.equal(await row(1, 'grant'), 'Allowed');

  secondPanel = await startRequest(second, '/panel-second');
  await approve(secondPanel);
  await proposedBy(secondPanel, 'mock-title-labels');
  assert.equal(await row(1, 'dispatchCount'), '2');
  assert.equal(await row(0, 'dispatchCount'), dispatchedBeforeRevocation);

  await first.send('Target.closeTarget', { targetId: settingsId });
  for (const panel of [firstPanel, secondPanel]) {
    await waitFor(
      async () => (await field(panel, 'settingsStatus'))?.includes('Reconnect'),
      'Closing the settings tab did not disconnect an assistant frame.'
    );
    panel.close();
  }

  await run(first, () =>
    document
      .querySelector('iframe')
      .contentDocument.querySelector('.solid-assistant-dock a')
      .click()
  );
  const reopened = await targetOn(
    first,
    ({ type, url }) => type === 'page' && url === preview.settingsUrl,
    'The settings link did not reopen the tab.'
  );
  const reopenedSettings = await browser.page(reopened.targetId);
  await waitFor(
    () =>
      reopenedSettings.evaluate(() =>
        document.querySelector('li button')?.checkVisibility()
      ),
    'Reopened settings were unavailable.'
  );
  assert.equal(
    await reopenedSettings.evaluate(
      () => document.querySelector('select').value
    ),
    'mock-title-labels'
  );
  assert.deepEqual(
    await reopenedSettings.evaluate(() =>
      [...document.querySelectorAll('[data-simply-field$="grant"]')].map(
        (field) => field.textContent
      )
    ),
    ['Not granted', 'Allowed']
  );
  const reconnected = await openFixture(
    reopenedSettings,
    1,
    preview.secondCallerOrigin
  );
  secondPanel = await startRequest(reconnected, '/panel-second');
  await approve(secondPanel);
  await proposedBy(secondPanel, 'mock-title-labels');
  await finish(reconnected, secondPanel);
  reconnected.close();
  reopenedSettings.close();
  first.close();
  second.close();
  console.log('Assistant settings passed across two embedding sites.');
} finally {
  await browser?.close();
  preview.close();
}
