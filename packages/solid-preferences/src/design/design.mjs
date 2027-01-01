import { designLanguages } from './languages.mjs';
import { setIconSet } from './icons.mjs';

// The early preference script and the application bundle share pending work.
const request = Symbol.for('solid-design.request');
const loading = Symbol.for('solid-design.loading');

export function getDesignLanguage(doc = document) {
  const value = doc.documentElement.dataset.solidDesign;
  return Object.hasOwn(designLanguages, value) ? value : 'metro';
}

function loadSheet(sheet, initial) {
  if (sheet[loading]) return sheet[loading];
  if (sheet.hasAttribute('href')) return;

  // Keep the current design visible during switches. On first paint the
  // selected sheets should block rendering just like ordinary head links.
  if (initial) sheet.setAttribute('blocking', 'render');
  sheet.media = initial ? 'all' : 'not all';
  sheet[loading] = new Promise((resolve, reject) => {
    function finish(event) {
      sheet.removeEventListener('load', finish);
      sheet.removeEventListener('error', finish);
      sheet.removeAttribute('blocking');
      delete sheet[loading];
      if (event.type === 'error') {
        sheet.removeAttribute('href');
        // Chromium can suppress the next load event on a failed link.
        sheet.replaceWith(sheet.cloneNode());
        reject(new Error('Cannot load ' + sheet.dataset.solidHref));
      } else {
        resolve();
      }
    }
    sheet.addEventListener('load', finish);
    sheet.addEventListener('error', finish);
    sheet.href = sheet.dataset.solidHref;
  });
  return sheet[loading];
}

export function setDesignLanguage(value, doc = document) {
  const language = typeof value === 'string' && Object.hasOwn(designLanguages, value) ? value : 'metro';
  const root = doc.documentElement;
  const sheets = [...doc.querySelectorAll('link[rel="stylesheet"][data-solid-sheet]')];
  if (sheets.length && !sheets.some(s => s.dataset.solidSheet === language)) {
    throw new Error('Missing stylesheet for ' + language);
  }
  const selected = sheets.filter(s => s.dataset.solidSheet.split(/\s+/).includes(language));
  const current = doc[request] = Symbol();
  function apply() {
    const previous = root.dataset.solidDesign;
    for (const sheet of sheets) {
      const media = selected.includes(sheet) ? 'all' : 'not all';
      // Changing link.media can cause a second HTTP request in Chromium.
      if (sheet.dataset.solidHref && sheet.sheet) {
        sheet.sheet.media.mediaText = media;
      } else if (sheet.media !== media) {
        sheet.media = media;
      }
    }
    root.dataset.solidDesign = language;
    setIconSet(designLanguages[language], doc);
    if (previous !== language) {
      doc.dispatchEvent(new CustomEvent('solid-design-change', { detail: {language, previous} }));
    }
    return language;
  }

  // Existing hosts with ordinary links retain the synchronous API.
  const lazy = selected.filter(sheet => sheet.dataset.solidHref);
  if (!lazy.length) return apply();
  const initial = !root.dataset.solidDesign;
  const ready = Promise.all(lazy.map(sheet => loadSheet(sheet, initial)));
  if (initial) apply();
  return ready.then(() => {
    if (doc[request] !== current) return;
    return initial ? language : apply();
  }, error => {
    if (doc[request] === current) throw error;
  });
}
