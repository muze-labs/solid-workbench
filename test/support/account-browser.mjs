import assert from 'node:assert/strict';

export async function waitForAccount(page) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const ready = await page.evaluate(() => {
      const frame = document.querySelector('.muze-solid-ui-account-frame');
      return document.querySelector('.connect-dialog')?.open &&
        frame && !frame.hidden &&
        frame.contentWindow.swbAccountApp?.runtime.accountHome &&
        !frame.contentWindow.swbAccountApp.runtime.busy;
    });
    if (ready) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert.fail('Account did not become interactive: ' +
    await page.evaluate(() => document.body.innerText));
}

export async function clickAccount(page, selector) {
  await waitForAccount(page);
  if (selector === '[data-simply-command=swb_accountLogout]') {
    await clickAccount(page, '[data-simply-value=logout]');
  }
  // Chrome pauses dialog animations while the test page is in the background.
  await page.send('Page.bringToFront');
  await page.evaluate(async () => {
    const dialog = document.querySelector('.connect-dialog');
    await Promise.race([
      Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished)),
      new Promise((resolve) => setTimeout(resolve, 350))
    ]);
  });
  const point = await page.evaluate(`async () => {
    const selector = ${JSON.stringify(selector)};
    const frame = document.querySelector('.muze-solid-ui-account-frame');
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const doc = frame.contentDocument;
      const element = doc.querySelector(selector);
      if (element?.getClientRects().length) {
        element.scrollIntoView({ block: 'center', behavior: 'instant' });
        const bounds = element.getBoundingClientRect();
        const x = bounds.x + bounds.width / 2;
        const y = bounds.y + bounds.height / 2;
        const offset = frame.getBoundingClientRect();
        const topElement = document.elementFromPoint(offset.x + x, offset.y + y);
        if (topElement === frame && element.contains(doc.elementFromPoint(x, y))) {
          return { x: offset.x + x, y: offset.y + y };
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Account control is not clickable: ' + selector);
  }`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', {
      type, ...point, button: 'left', clickCount: 1
    });
  }
}

export async function submitAccount(page, values) {
  await waitForAccount(page);
  if (await page.evaluate(() => document.querySelector(
    '.muze-solid-ui-account-frame'
  ).contentWindow.swbAccountApp.runtime.accountView !== 'signin')) {
    await clickAccount(page, '[data-simply-value=signin]:not([hidden] *)');
  }
  await page.evaluate(`() => {
    const values = ${JSON.stringify(values)};
    const frame = document.querySelector('.muze-solid-ui-account-frame');
    const form = frame.contentDocument.querySelector('form');
    for (const [key, value] of Object.entries(values)) {
      const input = form.elements.namedItem(key);
      input.value = value;
      input.dispatchEvent(new frame.contentWindow.Event('input', {
        bubbles: true
      }));
    }
  }`);
  await clickAccount(page, 'button:not([type])');
}
