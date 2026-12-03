import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { startChrome } from './support/chrome.mjs';

const API_ORIGIN = 'https://api.hackerwebapp.com';

let origin;
let apiOffline = false;
let authoringRequests = 0;
const apiRequests = [];

function makeFeed(section, page, count = 30) {
  return Array.from({ length: count }, (_, index) => {
    const id =
      (section === 'show' ? 2000 : section === 'ask' ? 3000 : 1000) +
      (page - 1) * 30 +
      index +
      1;
    const isAsk = section === 'ask';
    return {
      id,
      title:
        section === 'news' && page === 1 && index === 0
          ? 'Local-first Solid Workbench with Hacker News Reader'
          : `${section.toUpperCase()} story ${id} about web standards`,
      points: section === 'jobs' ? null : 120 - index,
      user: section === 'jobs' ? '' : 'author' + (index + 1),
      time: 1700000000 - index * 600,
      time_ago: `${index + 1} hours ago`,
      comments_count: section === 'jobs' ? 0 : 12 + index,
      type: isAsk ? 'ask' : section === 'jobs' ? 'job' : 'link',
      url: isAsk ? `item?id=${id}` : `https://example.org/${section}/${id}`,
      domain: isAsk ? '' : 'example.org'
    };
  });
}

function makeDeepThread(baseId) {
  return [
    {
      id: baseId + 1,
      user: 'depth0',
      time_ago: '1 hour ago',
      content: '<p>Depth 0 root comment.</p>',
      comments: [
        {
          id: baseId + 2,
          user: 'depth1',
          time_ago: '50 minutes ago',
          content: '<p>Depth 1 reply.</p>',
          comments: [
            {
              id: baseId + 3,
              user: 'depth2',
              time_ago: '40 minutes ago',
              content: '<p>Depth 2 reply.</p>',
              comments: [
                {
                  id: baseId + 4,
                  user: 'depth3',
                  time_ago: '30 minutes ago',
                  content: '<p>Depth 3 reply (phone cap).</p>',
                  comments: [
                    {
                      id: baseId + 5,
                      user: 'depth4',
                      time_ago: '20 minutes ago',
                      content: '<p>Depth 4 reply.</p>',
                      comments: [
                        {
                          id: baseId + 6,
                          user: 'depth5',
                          time_ago: '15 minutes ago',
                          content: '<p>Depth 5 reply (desktop cap).</p>',
                          comments: [
                            {
                              id: baseId + 7,
                              user: 'depth6',
                              time_ago: '10 minutes ago',
                              content: '<p>Depth 6 reply aligned cleanly at desktop cap.</p>',
                              comments: [
                                {
                                  id: baseId + 8,
                                  user: 'depth7',
                                  time_ago: '5 minutes ago',
                                  content: '<p>Depth 7 reply still at exact cap column.</p>',
                                  comments: []
                                }
                              ]
                            }
                          ]
                        },
                        {
                          id: baseId + 9,
                          user: 'depth5b',
                          time_ago: '2 minutes ago',
                          content: '<p>Sibling at depth 5 replying back to depth4.</p>',
                          comments: []
                        }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  ];
}

function makeItem(id) {
  const num = Number(id);
  const isAsk = num >= 3000 && num < 4000;
  const isDeep = num === 1002;
  return {
    id: num,
    title:
      num === 1001
        ? 'Local-first Solid Workbench with Hacker News Reader'
        : `Discussion for story ${id}`,
    points: 120,
    user: 'author1',
    time: 1700000000,
    time_ago: '1 hour ago',
    comments_count: isDeep ? 9 : 3,
    type: isAsk ? 'ask' : 'link',
    url: isAsk ? `item?id=${id}` : `https://example.org/story/${id}`,
    domain: isAsk ? '' : 'example.org',
    content: isAsk
      ? '<p>How do you design <em>local-first</em> apps?</p><script>window.__xss=1</script>'
      : '',
    comments: isDeep ? makeDeepThread(num * 10) : [
      {
        id: num * 10 + 1,
        user: 'alice',
        time_ago: '45 minutes ago',
        content:
          '<p>Great architecture! See <a href="https://solidproject.org">Solid</a> and <a href="javascript:window.__xss=2">blocked</a>.</p><img src=x onerror="window.__xss=3">',
        comments: [
          {
            id: num * 10 + 2,
            user: 'bob',
            time_ago: '20 minutes ago',
            content:
              '<p>Nested reply with <code>solid-design</code> tokens.</p><pre><code>const ok = true;</code></pre>',
            comments: []
          }
        ]
      },
      {
        id: num * 10 + 3,
        user: 'carol',
        time_ago: '10 minutes ago',
        content: '<p>Second top-level comment.</p>',
        comments: []
      }
    ]
  };
}

function apiPayload(requestUrl) {
  const parsed = new URL(requestUrl);
  apiRequests.push(parsed.pathname + parsed.search);
  if (apiOffline) {
    return null;
  }
  const itemMatch = /^\/item\/(\d+)$/.exec(parsed.pathname);
  if (itemMatch) {
    return makeItem(itemMatch[1]);
  }
  const section = parsed.pathname.slice(1) || 'news';
  const page = Number(parsed.searchParams.get('page') || '1');
  if (section === 'jobs') {
    return makeFeed('jobs', 1, 10);
  }
  if (section === 'show' && page === 2) {
    return makeFeed('show', 2, 12);
  }
  return makeFeed(section, page, 30);
}

const server = createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  const url = new URL(request.url, origin);
  if (url.pathname.startsWith('/assets/authoring/')) {
    authoringRequests += 1;
    response.writeHead(404).end('Authoring source not requested on startup');
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  try {
    const filePath =
      url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '');
    const data = await readFile(new URL('../www' + filePath, import.meta.url));
    const extension = filePath.split('.').pop();
    response.setHeader(
      'Content-Type',
      {
        js: 'text/javascript',
        css: 'text/css',
        svg: 'image/svg+xml',
        ttl: 'text/turtle',
        png: 'image/png',
        ico: 'image/x-icon'
      }[extension] || 'text/html'
    );
    if (
      String(request.headers['accept-encoding'] || '').includes('gzip') &&
      ['js', 'css', 'svg', 'ttl', 'html'].includes(extension || 'html')
    ) {
      response.setHeader('Content-Encoding', 'gzip');
      response.end(gzipSync(data));
      return;
    }
    response.end(data);
  }
  catch {
    response.writeHead(404).end();
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
origin = 'http://127.0.0.1:' + server.address().port;

let chrome;
let page;
let intercepting = true;

async function evaluate(code) {
  const result = await page.send('Runtime.evaluate', {
    expression: code,
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
  return result.result.value;
}

async function wait(condition, label = condition) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (await evaluate(`Boolean(${condition})`)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error('Timed out waiting for: ' + label);
}

async function click(selector) {
  await wait(`document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`, selector);
  await evaluate(
    `document.querySelector(${JSON.stringify(selector)}).click()`
  );
}

async function screenshot(name) {
  if (!process.env.SWB_CAPTURE_DIR) {
    return;
  }
  const { data } = await page.send('Page.captureScreenshot', {
    format: 'png'
  });
  await writeFile(
    `${process.env.SWB_CAPTURE_DIR}/${name}.png`,
    Buffer.from(data, 'base64')
  );
}

try {
  chrome = await startChrome('about:blank', { hoverPointer: true });
  page = await chrome.page();
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Network.enable');
  await page.send('Network.setCacheDisabled', { cacheDisabled: true });
  await page.send('Fetch.enable', {
    patterns: [{ urlPattern: API_ORIGIN + '/*' }]
  });

  const interceptor = (async () => {
    while (intercepting) {
      let paused;
      try {
        paused = await page.once('Fetch.requestPaused');
      }
      catch {
        break;
      }
      if (!intercepting) {
        break;
      }
      const payload = apiPayload(paused.request.url);
      if (payload === null) {
        await page
          .send('Fetch.failRequest', {
            requestId: paused.requestId,
            errorReason: 'InternetDisconnected'
          })
          .catch(() => {});
      }
      else {
        const body = Buffer.from(JSON.stringify(payload)).toString('base64');
        await page
          .send('Fetch.fulfillRequest', {
            requestId: paused.requestId,
            responseCode: 200,
            responseHeaders: [
              { name: 'Content-Type', value: 'application/json' },
              { name: 'Access-Control-Allow-Origin', value: '*' }
            ],
            body
          })
          .catch(() => {});
      }
    }
  })();

  // Phone-first cold load under slow network throttling (50 KiB/s, 150 ms).
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 50 * 1024,
    uploadThroughput: 50 * 1024
  });

  await page.send('Page.navigate', { url: origin + '/hnpwa/' });
  await page.ready();
  await wait(
    'window.muzeSolidHnpwaApp && document.querySelectorAll(".muze-solid-hnpwa-row").length === 30',
    'initial 30 stories'
  );

  const cold = await evaluate(`({
    elapsedMs: Math.round(performance.now()),
    bytes: performance.getEntriesByType('navigation')
      .concat(performance.getEntriesByType('resource'))
      .reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
    requests: performance.getEntriesByType('resource').length + 1
  })`);
  console.log('Cold phone startup:', cold);
  assert.equal(authoringRequests, 0, 'no authoring sources fetched at startup');

  await page.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  });

  // Account menu items must be start-aligned (not centered by .solid-button).
  await click('.swb-account-button');
  await wait(
    'document.querySelector("#muze-solid-ui-account-menu [data-simply-command=\\"preferences\\"]")?.checkVisibility()'
  );
  const menuAlign = await evaluate(
    'getComputedStyle(document.querySelector("#muze-solid-ui-account-menu [data-simply-command=\\"preferences\\"]")).justifyContent'
  );
  assert.equal(menuAlign, 'start', 'account menu items are left-aligned');
  await click('.swb-account-button');

  // Verify phone layout fits with zero horizontal overflow and header stacks title below context.
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'phone list fits viewport'
  );
  const phoneHeader = await evaluate(`(() => {
    const context = document.querySelector('.muze-solid-hnpwa-context').getBoundingClientRect();
    const title = document.querySelector('.muze-solid-hnpwa-header h1').getBoundingClientRect();
    return { contextBottom: Math.round(context.bottom), titleTop: Math.round(title.top) };
  })()`);
  assert.ok(
    phoneHeader.titleTop >= phoneHeader.contextBottom - 1,
    'phone title sits below context line: ' + JSON.stringify(phoneHeader)
  );

  // Verify sticky list title when scrolling the list pane (People/Files pattern).
  const stickyCheck = await evaluate(`(() => {
    const pane = document.querySelector('.muze-solid-hnpwa-list-pane');
    const title = pane.querySelector('h1');
    const beforeTop = title.getBoundingClientRect().top;
    pane.scrollTop = 260;
    const afterTop = title.getBoundingClientRect().top;
    pane.scrollTop = 0;
    return { beforeTop, afterTop };
  })()`);
  assert.ok(
    stickyCheck.afterTop >= -2 && stickyCheck.afterTop < stickyCheck.beforeTop,
    'list title sticks near top on scroll: ' + JSON.stringify(stickyCheck)
  );
  await screenshot('hnpwa-phone-list');

  // Search filtering on the current page via SimplyFlow model + jaqt.
  await click('[data-simply-command="muzeSolidHnpwaToggleSearch"]');
  await wait('!document.querySelector("#muze-solid-hnpwa-search").hidden');
  await page.send('Input.insertText', { text: 'Workbench' });
  await wait('document.querySelectorAll(".muze-solid-hnpwa-row").length === 1');
  assert.equal(
    await evaluate('document.querySelector("#muze-solid-hnpwa-search .solid-status").textContent.trim()'),
    '1 matching story'
  );
  await click('[data-simply-command="muzeSolidHnpwaToggleSearch"]');
  await wait('document.querySelectorAll(".muze-solid-hnpwa-row").length === 30');

  // Scroll down the phone list, open a lower story, and verify Back restores exact scrollTop.
  const phoneScrollBefore = await evaluate(`(() => {
    const pane = document.querySelector('.muze-solid-hnpwa-list-pane');
    pane.scrollTop = 600;
    return Math.round(pane.scrollTop);
  })()`);
  await click('.muze-solid-hnpwa-row[href*="item=1012"]');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-detail")?.checkVisibility() && location.hash === "#section=news&page=1&item=1012"',
    'lower story opened on phone'
  );
  await click('.muze-solid-hnpwa-back');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-list-pane")?.checkVisibility() && location.hash === ""',
    'returned to phone list after scrolling'
  );
  const phoneScrollAfter = await evaluate(
    'Math.round(document.querySelector(".muze-solid-hnpwa-list-pane").scrollTop)'
  );
  assert.equal(
    phoneScrollAfter,
    phoneScrollBefore,
    'phone Back preserves exact list scroll position'
  );
  await evaluate(
    'document.querySelector(".muze-solid-hnpwa-list-pane").scrollTop = 0'
  );

  // Open first story on phone: detail pane takes over, focus moves to heading, XSS blocked.
  await click('.muze-solid-hnpwa-row');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-detail")?.checkVisibility() && document.querySelectorAll("details.solid-comment").length === 3',
    'story discussion rendered'
  );
  assert.equal(
    await evaluate('location.hash'),
    '#section=news&page=1&item=1001'
  );
  assert.equal(
    await evaluate('Boolean(window.__xss)'),
    false,
    'XSS payloads in comments must never execute'
  );
  assert.equal(
    await evaluate(
      'document.querySelectorAll(".solid-comment-body script, .solid-comment-body img").length'
    ),
    0,
    'unsafe elements stripped from comment HTML'
  );
  assert.equal(
    await evaluate('document.documentElement.scrollWidth <= innerWidth'),
    true,
    'phone detail fits viewport'
  );
  await screenshot('hnpwa-phone-detail');

  // Native <details>/<summary> collapse hides nested reply without re-rendering DOM nodes.
  await evaluate(`(() => {
    const details = document.querySelectorAll('details.solid-comment');
    window.__firstCommentNode = details[0];
    window.__childCommentNode = details[1];
  })()`);
  await click('details.solid-comment > summary.solid-comment-summary');
  await wait('!document.querySelector("details.solid-comment").open');
  const collapsedCheck = await evaluate(`(() => {
    const details = document.querySelectorAll('details.solid-comment');
    const summary = details[0].querySelector(':scope > summary');
    const hint = summary.querySelector('.solid-comment-collapsed');
    return {
      sameParent: details[0] === window.__firstCommentNode,
      sameChild: details[1] === window.__childCommentNode,
      childVisible: details[1].checkVisibility(),
      hintVisible: hint.checkVisibility(),
      hintText: hint.textContent.trim()
    };
  })()`);
  assert.equal(collapsedCheck.sameParent, true, 'parent <details> is not re-rendered');
  assert.equal(collapsedCheck.sameChild, true, 'child <details> is not re-rendered');
  assert.equal(collapsedCheck.childVisible, false, 'nested reply is hidden when parent closes');
  assert.equal(collapsedCheck.hintVisible, true, 'collapsed reply hint becomes visible via CSS');
  assert.match(collapsedCheck.hintText, /1 reply hidden/);

  // Keyboard Enter on summary expands back cleanly.
  await evaluate(
    'document.querySelector("details.solid-comment > summary.solid-comment-summary").focus()'
  );
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
    text: '\r'
  });
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13
  });
  await wait('document.querySelector("details.solid-comment").open && document.querySelectorAll("details.solid-comment")[1].checkVisibility()');

  // Collapse all / Expand all toggles top-level <details> in place and syncs label.
  await click('.muze-solid-hnpwa-collapse-all');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-collapse-all").textContent.trim() === "Expand all"'
  );
  assert.equal(
    await evaluate(
      'Array.from(document.querySelectorAll(".muze-solid-hnpwa-comments > li > details.solid-comment")).every((d) => !d.open)'
    ),
    true,
    'Collapse all closes all top-level threads'
  );
  await click('.muze-solid-hnpwa-collapse-all');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-collapse-all").textContent.trim() === "Collapse all"'
  );
  assert.equal(
    await evaluate(
      'document.querySelector("details.solid-comment") === window.__firstCommentNode'
    ),
    true,
    'Collapse all / Expand all preserves <details> DOM nodes'
  );

  // Back button returns to list via history and restores focus.
  await click('.muze-solid-hnpwa-back');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-list-pane")?.checkVisibility() && location.hash === ""',
    'returned to phone list'
  );
  assert.equal(
    await evaluate(
      'document.activeElement?.classList.contains("muze-solid-hnpwa-row")'
    ),
    true,
    'focus returns to story row after Back'
  );

  // Switch pivot section to Ask HN and verify self-post content without external article button.
  await click('a.solid-pivot-header[href="#section=ask&page=1"]');
  await wait(
    'location.hash === "#section=ask&page=1" && document.querySelector(".muze-solid-hnpwa-story-title")?.textContent.includes("ASK story 3001")'
  );
  await click('.muze-solid-hnpwa-row');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-story-body")?.checkVisibility()'
  );
  assert.equal(
    await evaluate(
      'document.querySelector(".muze-solid-hnpwa-open-article").hidden'
    ),
    true,
    'Ask HN hides Open article command when there is no external URL'
  );
  assert.equal(await evaluate('Boolean(window.__xss)'), false);

  // Paging: return to Top, go to page 2.
  await click('.muze-solid-hnpwa-back');
  await wait('document.querySelector(".muze-solid-hnpwa-list-pane")?.checkVisibility()');
  await click('a.solid-pivot-header[href="#section=news&page=1"]');
  await wait('document.querySelector(".muze-solid-hnpwa-rank")?.textContent.trim() === "1"');
  await click('a[href="#section=news&page=2"]');
  await wait(
    'location.hash === "#section=news&page=2" && document.querySelector(".muze-solid-hnpwa-rank")?.textContent.trim() === "31"'
  );

  // Offline resilience: cached top page 1 + item 1001 still work offline; uncached Show shows error & recovers on Retry.
  apiOffline = true;
  await click('a.solid-pivot-header[href="#section=news&page=1"]');
  await wait(
    '!document.querySelector(".muze-solid-hnpwa-banner.solid-alert-warning").hidden && document.querySelectorAll(".muze-solid-hnpwa-row").length === 30',
    'offline cached feed banner'
  );
  await click('.muze-solid-hnpwa-row');
  await wait(
    '!document.querySelector(".muze-solid-hnpwa-detail .solid-alert-warning").hidden && document.querySelectorAll(".muze-solid-hnpwa-comment").length === 3',
    'offline cached discussion banner'
  );

  await click('.muze-solid-hnpwa-back');
  await wait('document.querySelector(".muze-solid-hnpwa-list-pane")?.checkVisibility()');
  await click('a.solid-pivot-header[href="#section=show&page=1"]');
  await wait(
    '!document.querySelector(".muze-solid-hnpwa-banner.solid-alert-error").hidden',
    'uncached offline feed error'
  );

  // Go back online and click Try again -> recovers cleanly.
  apiOffline = false;
  await click('.muze-solid-hnpwa-banner.solid-alert-error button');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-banner.solid-alert-error").hidden && document.querySelectorAll(".muze-solid-hnpwa-row").length === 30',
    'recovered feed after Retry'
  );

  // Medium 768px window stays in single-column mode with stacked header and visible Back button.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 768,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await wait(
    'document.querySelector(".muze-solid-hnpwa-list-pane")?.checkVisibility()'
  );
  const mediumList = await evaluate(`(() => {
    const context = document.querySelector('.muze-solid-hnpwa-context').getBoundingClientRect();
    const title = document.querySelector('.muze-solid-hnpwa-header h1').getBoundingClientRect();
    const list = document.querySelector('.muze-solid-hnpwa-list-pane').getBoundingClientRect();
    return {
      contextBottom: Math.round(context.bottom),
      titleTop: Math.round(title.top),
      listWidth: Math.round(list.width),
      detailVisible: document.querySelector('.muze-solid-hnpwa-detail').checkVisibility(),
      fits: document.documentElement.scrollWidth <= innerWidth
    };
  })()`);
  console.log('Medium 768px list metrics:', mediumList);
  assert.equal(mediumList.fits, true, '768px list fits viewport');
  assert.equal(mediumList.detailVisible, false, '768px stays single-column');
  assert.ok(mediumList.listWidth > 700, '768px list takes full width');
  assert.ok(
    mediumList.titleTop >= mediumList.contextBottom - 1,
    '768px title sits below context line: ' + JSON.stringify(mediumList)
  );
  await screenshot('hnpwa-medium-768');

  // Desktop 1280px split pane + deep-link reload + Files detail-top layout check.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await page.send('Page.navigate', {
    url: origin + '/hnpwa/#section=news&page=1&item=1001'
  });
  await page.ready();
  await wait(
    'document.querySelectorAll(".muze-solid-hnpwa-row").length === 30 && document.querySelectorAll(".muze-solid-hnpwa-comment").length === 3 && !document.getAnimations().some((a) => a.playState === "running")',
    'desktop deep-link reload'
  );
  const desktop = await evaluate(`(() => {
    const context = document.querySelector('.muze-solid-hnpwa-context').getBoundingClientRect();
    const title = document.querySelector('.muze-solid-hnpwa-header h1').getBoundingClientRect();
    const list = document.querySelector('.muze-solid-hnpwa-list-pane').getBoundingClientRect();
    const detail = document.querySelector('.muze-solid-hnpwa-detail');
    const detailRect = detail.getBoundingClientRect();
    const head = document.querySelector('.muze-solid-hnpwa-detail-head').getBoundingClientRect();
    const commentsHead = document.querySelector('.muze-solid-hnpwa-comments-head').getBoundingClientRect();
    const commentBody = document.querySelector('.muze-solid-hnpwa-comment-body');
    const detailBar = document.querySelector('.muze-solid-hnpwa-detail-bar').getBoundingClientRect();
    return {
      contextBottom: Math.round(context.bottom),
      titleTop: Math.round(title.top),
      listWidth: Math.round(list.width),
      detailWidth: Math.round(detailRect.width),
      detailTop: Math.round(detailRect.top),
      headTop: Math.round(head.top),
      commentsHeadWidth: Math.round(commentsHead.width),
      commentBodyMax: getComputedStyle(commentBody).maxInlineSize,
      detailBarBottom: Math.round(detailBar.bottom),
      fits: document.documentElement.scrollWidth <= innerWidth
    };
  })()`);
  console.log('Desktop split metrics:', desktop);
  assert.equal(desktop.fits, true, 'desktop fits viewport');
  assert.ok(
    desktop.titleTop >= desktop.contextBottom - 1,
    'desktop title sits below context line: ' + JSON.stringify(desktop)
  );
  assert.ok(desktop.detailWidth > desktop.listWidth, 'detail pane uses 3:2 split');
  assert.ok(desktop.detailTop <= 2, 'detail pane starts at top of viewport');
  assert.ok(
    desktop.commentsHeadWidth > 680,
    'comments header spans full detail width: ' + JSON.stringify(desktop)
  );
  assert.equal(desktop.commentBodyMax, '672px', 'comment body keeps 42rem measure');
  assert.ok(
    Math.abs(desktop.detailBarBottom - 900) <= 2,
    'detail action bar sits at bottom of viewport'
  );

  // Detail title stays sticky below the 56px account corner while URL/comments scroll away.
  const detailSticky = await evaluate(`(() => {
    const pane = document.querySelector('.muze-solid-hnpwa-detail');
    const title = pane.querySelector('.muze-solid-hnpwa-detail-title');
    const url = pane.querySelector('.muze-solid-hnpwa-source-link');
    const filler = document.createElement('div');
    filler.style.height = '1200px';
    pane.querySelector('.muze-solid-hnpwa-discussion').appendChild(filler);
    const beforeTitleTop = Math.round(title.getBoundingClientRect().top);
    const beforeUrlTop = Math.round(url.getBoundingClientRect().top);
    pane.scrollTop = 320;
    const afterTitleTop = Math.round(title.getBoundingClientRect().top);
    const afterUrlTop = Math.round(url.getBoundingClientRect().top);
    pane.scrollTop = 0;
    filler.remove();
    return { beforeTitleTop, afterTitleTop, beforeUrlTop, afterUrlTop };
  })()`);
  assert.ok(
    detailSticky.afterTitleTop >= 54 &&
      Math.abs(detailSticky.afterTitleTop - detailSticky.beforeTitleTop) <= 2,
    'detail title sticks below account corner: ' + JSON.stringify(detailSticky)
  );
  assert.ok(
    detailSticky.afterUrlTop < detailSticky.beforeUrlTop - 200,
    'URL scrolls out of view under sticky title: ' + JSON.stringify(detailSticky)
  );

  await screenshot('hnpwa-desktop');

  // Desktop split pane: clicking a story far down the list must not scroll the list away.
  const desktopClickPrep = await evaluate(`(async () => {
    const pane = document.querySelector('.muze-solid-hnpwa-list-pane');
    pane.scrollTop = 900;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const rows = Array.from(document.querySelectorAll('.muze-solid-hnpwa-row'));
    const target = rows.find((row) => {
      const box = row.getBoundingClientRect();
      return box.top > 300 && box.top < 520;
    });
    window.__clickedRowNode = target;
    const rect = target.getBoundingClientRect();
    return {
      href: target.getAttribute('href'),
      scrollBefore: Math.round(pane.scrollTop),
      x: Math.round(rect.left + 40),
      y: Math.round(rect.top + 15)
    };
  })()`);
  await page.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: desktopClickPrep.x,
    y: desktopClickPrep.y,
    button: 'left',
    clickCount: 1
  });
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: desktopClickPrep.x,
    y: desktopClickPrep.y,
    button: 'left',
    clickCount: 1
  });
  await wait(
    `location.hash === ${JSON.stringify(desktopClickPrep.href)} && document.querySelectorAll("details.solid-comment").length === 3`,
    'desktop clicked story loaded'
  );
  const desktopClickAfter = await evaluate(`(() => {
    const pane = document.querySelector('.muze-solid-hnpwa-list-pane');
    const row = document.querySelector('.muze-solid-hnpwa-row[href=' + JSON.stringify(location.hash) + ']');
    return {
      scrollAfter: Math.round(pane.scrollTop),
      sameRowNode: row === window.__clickedRowNode
    };
  })()`);
  assert.equal(
    desktopClickAfter.scrollAfter,
    desktopClickPrep.scrollBefore,
    'desktop list stays at exact scroll position after clicking a story'
  );
  assert.equal(
    desktopClickAfter.sameRowNode,
    true,
    'list row DOM node is reused in place without teardown'
  );
  await evaluate(
    'document.querySelector(".muze-solid-hnpwa-list-pane").scrollTop = 0'
  );

  // Switching stories in desktop mode then resizing to single-column: Back must return to the list, not reload previous story.
  // Also verify deep 7-level thread on item 1002: desktop caps indent at depth 5, shows reply-to from depth 5+, and hover/focus lights up one guide line.
  await click('.muze-solid-hnpwa-row[href*="item=1002"]');
  await wait(
    'location.hash === "#section=news&page=1&item=1002" && document.querySelectorAll("details.solid-comment").length === 9 && document.querySelector(".muze-solid-hnpwa-reader")?.checkVisibility()',
    'deep thread item 1002 loaded'
  );
  const deepDesktop = await evaluate(`(() => {
    const byAuthor = Object.fromEntries(
      Array.from(document.querySelectorAll('details.solid-comment')).map((el) => {
        const author = el.querySelector(':scope > summary .solid-comment-author').textContent.trim();
        const replyTo = el.querySelector(':scope > summary .solid-comment-reply-to');
        const childList = el.querySelector(':scope > ol.solid-comments');
        return [author, {
          left: Math.round(el.getBoundingClientRect().left),
          replyToVisible: replyTo.checkVisibility(),
          replyToText: replyTo.textContent.trim(),
          borderRest: childList ? getComputedStyle(childList).borderInlineStartColor : null
        }];
      })
    );
    const summaryRect = document.querySelector('details.solid-comment > summary.solid-comment-summary').getBoundingClientRect();
    const bodyRect = document.querySelector('details.solid-comment > .solid-comment-body').getBoundingClientRect();
    return {
      byAuthor,
      hoverX: Math.round(summaryRect.left + 20),
      hoverY: Math.round(summaryRect.top + 16),
      bodyHoverX: Math.round(bodyRect.left + 20),
      bodyHoverY: Math.round(bodyRect.top + 10),
      fits: document.documentElement.scrollWidth <= innerWidth
    };
  })()`);
  assert.equal(deepDesktop.fits, true, 'deep desktop thread fits viewport');
  assert.equal(deepDesktop.byAuthor.depth0.borderRest, 'rgba(0, 0, 0, 0)', 'no vertical rail at rest');
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: deepDesktop.hoverX,
    y: deepDesktop.hoverY
  });
  await wait(
    'getComputedStyle(document.querySelector("details.solid-comment > ol.solid-comments")).borderInlineStartColor !== "rgba(0, 0, 0, 0)"',
    'hovering summary illuminates single guide line'
  );
  await screenshot('hnpwa-desktop-deep-hover');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  await wait(
    'getComputedStyle(document.querySelector("details.solid-comment > ol.solid-comments")).borderInlineStartColor === "rgba(0, 0, 0, 0)"',
    'guide line clears on mouse leave'
  );
  await page.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: deepDesktop.bodyHoverX,
    y: deepDesktop.bodyHoverY
  });
  await wait(
    'getComputedStyle(document.querySelector("details.solid-comment > ol.solid-comments")).borderInlineStartColor !== "rgba(0, 0, 0, 0)"',
    'hovering comment body text also illuminates guide line'
  );
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  assert.equal(deepDesktop.byAuthor.depth4.replyToVisible, false, 'depth 4 hides reply-to on desktop');
  assert.equal(deepDesktop.byAuthor.depth5.replyToVisible, true, 'depth 5 shows reply-to on desktop');
  assert.equal(deepDesktop.byAuthor.depth5.replyToText, 'depth4');
  assert.equal(deepDesktop.byAuthor.depth6.replyToVisible, true, 'depth 6 shows reply-to on desktop');
  assert.equal(deepDesktop.byAuthor.depth6.replyToText, 'depth5');
  assert.equal(deepDesktop.byAuthor.depth5b.replyToText, 'depth4', 'pop-back sibling keeps parent clear');
  assert.equal(
    deepDesktop.byAuthor.depth6.left,
    deepDesktop.byAuthor.depth5.left,
    'depth 6 aligns to exact pixel of depth 5 cap on desktop'
  );
  assert.equal(
    deepDesktop.byAuthor.depth7.left,
    deepDesktop.byAuthor.depth5.left,
    'depth 7 aligns to exact pixel of depth 5 cap on desktop'
  );
  await screenshot('hnpwa-desktop-deep');

  // Verify phone (390px) caps indent at depth 3 and shows reply-to from depth 3+.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await wait('document.documentElement.scrollWidth <= 390', 'deep phone thread fits 390px');
  const deepPhone = await evaluate(`(() => {
    const byAuthor = Object.fromEntries(
      Array.from(document.querySelectorAll('details.solid-comment')).map((el) => {
        const author = el.querySelector(':scope > summary .solid-comment-author').textContent.trim();
        const replyTo = el.querySelector(':scope > summary .solid-comment-reply-to');
        return [author, {
          left: Math.round(el.getBoundingClientRect().left),
          replyToVisible: replyTo.checkVisibility()
        }];
      })
    );
    return { byAuthor, fits: document.documentElement.scrollWidth <= innerWidth };
  })()`);
  assert.equal(deepPhone.fits, true, 'deep phone thread fits 390px');
  assert.equal(deepPhone.byAuthor.depth2.replyToVisible, false, 'depth 2 hides reply-to on phone');
  assert.equal(deepPhone.byAuthor.depth3.replyToVisible, true, 'depth 3 shows reply-to on phone');
  assert.equal(deepPhone.byAuthor.depth4.left, deepPhone.byAuthor.depth3.left, 'depth 4 aligns to depth 3 cap on phone');
  assert.equal(deepPhone.byAuthor.depth7.left, deepPhone.byAuthor.depth3.left, 'depth 7 aligns to depth 3 cap on phone');
  await screenshot('hnpwa-phone-deep');

  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 768,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await click('.muze-solid-hnpwa-back');
  await wait(
    'document.querySelector(".muze-solid-hnpwa-list-pane")?.checkVisibility() && location.hash === "#section=news&page=1"',
    'single-column Back after switching stories returns to list'
  );

  // Return to desktop 1280px for light & dark mode screenshots.
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false
  });
  await click('.muze-solid-hnpwa-row[href*="item=1001"]');
  await wait(
    'location.hash === "#section=news&page=1&item=1001" && document.querySelector(".muze-solid-hnpwa-reader")?.checkVisibility() && document.querySelectorAll("details.solid-comment").length === 3 && !document.getAnimations().some((a) => a.playState === "running")',
    'desktop light/dark story ready'
  );
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'light' }]
  });
  await screenshot('hnpwa-desktop-light');

  // Dark mode screenshot check.
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }]
  });
  await screenshot('hnpwa-desktop-dark');

  // Narrow 320px zoom/reflow check.
  await page.send('Emulation.setEmulatedMedia', { features: [] });
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 568,
    deviceScaleFactor: 1,
    mobile: true
  });
  await wait('document.documentElement.scrollWidth <= 320', '320px reflow');

  intercepting = false;
  await page.send('Fetch.disable').catch(() => {});
  await Promise.race([
    interceptor,
    new Promise((resolve) => setTimeout(resolve, 200))
  ]);
  console.log('PASS hnpwa-browser');
}
finally {
  intercepting = false;
  page?.close();
  await chrome?.close();
  server.close();
}
