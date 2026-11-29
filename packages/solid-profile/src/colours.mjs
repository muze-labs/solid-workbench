export const profilePalette = [
  ['lime', '#a4c400'],
  ['green', '#60a917'],
  ['emerald', '#008a00'],
  ['teal', '#00aba9'],
  ['cyan', '#1ba1e2'],
  ['cobalt', '#0050ef'],
  ['indigo', '#6a00ff'],
  ['violet', '#aa00ff'],
  ['pink', '#f472d0'],
  ['magenta', '#d80073'],
  ['crimson', '#a20025'],
  ['red', '#e51400'],
  ['orange', '#fa6800'],
  ['amber', '#f0a30a'],
  ['yellow', '#e3c800'],
  ['brown', '#825a2c'],
  ['olive', '#6d8764'],
  ['steel', '#647687'],
  ['mauve', '#76608a'],
  ['taupe', '#87794e']
];

const hexPattern = /^#[0-9a-f]{6}$/i;

export function normalizeHex(value) {
  const text = String(value || '').trim().toLowerCase();
  return hexPattern.test(text) ? text : '';
}

function channelLuminance(hex, offset) {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  if (value <= 0.03928) {
    return value / 12.92;
  }
  return ((value + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex) {
  return (
    0.2126 * channelLuminance(hex, 1) +
    0.7152 * channelLuminance(hex, 3) +
    0.0722 * channelLuminance(hex, 5)
  );
}

function contrastRatio(first, second) {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pictureColorStyle(backgroundColor, highlightColor) {
  const background = normalizeHex(backgroundColor);
  const highlight = normalizeHex(highlightColor);
  if (!background && !highlight) {
    return null;
  }
  const fill = background || highlight;
  let text = highlight && highlight !== fill ? highlight : '';
  if (!text || contrastRatio(fill, text) < 4.5) {
    text =
      contrastRatio(fill, '#ffffff') >= contrastRatio(fill, '#000000')
        ? '#ffffff'
        : '#000000';
  }
  return (
    '--solid-picture-background: ' +
    fill +
    '; --solid-picture-text: ' +
    text
  );
}

export function profileInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function colourTiles(fieldName, currentValue) {
  const selected = normalizeHex(currentValue);
  const tiles = profilePalette.map(([label, hex]) => ({
    label,
    hex,
    tileAttributes: {
      class: 'solid-colour',
      style: '--solid-colour: ' + hex,
      title: label
    },
    inputAttributes: {
      name: 'swb_palette_' + fieldName,
      value: hex,
      'aria-label': label,
      checked: selected === hex ? '' : null
    }
  }));
  if (selected && !profilePalette.some(([, hex]) => hex === selected)) {
    tiles.push({
      label: selected,
      hex: selected,
      tileAttributes: {
        class: 'solid-colour solid-colour-added',
        style: '--solid-colour: ' + selected,
        title: selected
      },
      inputAttributes: {
        name: 'swb_palette_' + fieldName,
        value: selected,
        'aria-label': selected,
        checked: ''
      }
    });
  }
  return tiles;
}

export function defaultProfileActions(values, addresses, subject) {
  const rows = [];
  const split = (value) =>
    String(value || '')
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
  for (const phone of split(values.phone)) {
    rows.push({
      label: 'call',
      value: phone,
      source: '',
      link: { href: 'tel:' + phone.replace(/\s+/g, '') }
    });
  }
  for (const email of split(values.email)) {
    rows.push({
      label: 'email',
      value: email,
      source: '',
      link: { href: 'mailto:' + email }
    });
  }
  for (const site of split(values.website)) {
    const bare = site.replace(/^https?:\/\//, '').replace(/\/$/, '');
    rows.push({
      label: 'visit website',
      value: bare,
      source: '',
      link: { href: site }
    });
  }
  const firstAddress = addresses?.[0];
  if (firstAddress?.label) {
    rows.push({
      label: 'map',
      value: firstAddress.label,
      source: '',
      link: {
        href:
          'https://www.openstreetmap.org/search?query=' +
          encodeURIComponent(firstAddress.label)
      }
    });
  }
  const webId = split(values.webId)[0];
  if (webId && webId !== subject?.id) {
    rows.push({
      label: 'view public profile',
      value: webId.replace(/^https?:\/\//, ''),
      source: '',
      link: { href: webId }
    });
  }
  return rows;
}
