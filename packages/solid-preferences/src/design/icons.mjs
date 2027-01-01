import { designLanguages } from './languages.mjs';
const sprites = Object.values(designLanguages);
// Keep <use href="/assets/feather-icons.svg#name"> portable. All
// sprites live together and implement the same symbol IDs.
// A host and its early preference script can each bundle this module.
// They must share the observer so switching back always disconnects it.
const watching = Symbol.for('solid-design.iconObserver');
const pattern = new RegExp('(^|/)(?:'+sprites.join('|')+')-icons[.]svg(#[-\\w]+)$');
export function getIconSet(doc = document) {
  const name = doc.documentElement.dataset.solidIcons;
  return sprites.includes(name) ? name : 'feather';
}
export function setIconSet(value, doc = document) {
  const name = sprites.includes(value) ? value : 'feather';
  const root = doc.documentElement;
  const previous = getIconSet(doc);
  root.dataset.solidIcons = name;
  const deferred = doc.querySelector?.('link[data-solid-sheet][data-solid-href]');
  const selector = deferred ? 'use[href], use[data-solid-href]' : 'use[href]';
  const update = use => {
    const href = use.dataset?.solidHref || use.getAttribute('href');
    if (!href) return;
    const next = href.replace(pattern, '$1'+name+'-icons.svg$2');
    if (use.dataset?.solidHref) delete use.dataset.solidHref;
    if (use.getAttribute('href') !== next) use.setAttribute('href',next);
  };
  doc[watching]?.disconnect();
  delete doc[watching];
  if (deferred || name!=='feather' || previous!==name) doc.querySelectorAll(selector).forEach(update);
  // App renderers continue to emit the standard Feather references.
  // Deferred references also need resolving on Metro.
  if (deferred || name!=='feather') {
    const observer = new MutationObserver(records=>{
      for (const change of records) {
        if (change.type==='attributes' && change.target.localName==='use') update(change.target);
        for (const node of change.addedNodes) {
          if (node.nodeType!==1) continue;
          if (node.localName==='use') update(node);
          else node.querySelectorAll(selector).forEach(update);
        }
      }
    });
    observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['href','data-solid-href']});
    doc[watching] = observer;
  }
  return name;
}
