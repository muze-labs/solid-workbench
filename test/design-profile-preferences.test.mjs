import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaults,
  validatePreferences,
  applyPreferences
} from '../packages/solid-preferences/src/index.mjs';
import { PreferenceState } from '../packages/solid-preferences/src/state.mjs';
import {
  pictureColorStyle,
  colourTiles,
  defaultProfileActions,
  profileInitials
} from '../packages/solid-profile/src/colours.mjs';

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add(...names) {
      for (const name of names) {
        set.add(name);
      }
    },
    remove(...names) {
      for (const name of names) {
        set.delete(name);
      }
    },
    toggle(name, force) {
      if (force === undefined) {
        if (set.has(name)) {
          set.delete(name);
        }
        else {
          set.add(name);
        }
      }
      else if (force) {
        set.add(name);
      }
      else {
        set.delete(name);
      }
    },
    contains(name) {
      return set.has(name);
    },
    [Symbol.iterator]() {
      return set[Symbol.iterator]();
    }
  };
}

function makeStyle() {
  const map = new Map();
  return {
    fontSize: '',
    setProperty(name, value) {
      map.set(name, value);
    },
    getPropertyValue(name) {
      return map.get(name) || '';
    },
    removeProperty(name) {
      map.delete(name);
    }
  };
}

test('preferences validate and apply named accents, custom hex accents and compact density', () => {
  assert.equal(defaults.accent, 'blue');
  assert.doesNotThrow(() =>
    validatePreferences({ ...defaults, accent: 'teal' })
  );
  assert.doesNotThrow(() =>
    validatePreferences({ ...defaults, accent: '#22aa88' })
  );
  assert.throws(
    () => validatePreferences({ ...defaults, accent: 'not-a-color' }),
    /accent colour/
  );
  const root = {
    lang: '',
    style: makeStyle(),
    dataset: {},
    classList: makeClassList(['solid-accent-orange']),
    ownerDocument: {
      body: { classList: makeClassList(['ds-darkmode-auto']) }
    }
  };
  applyPreferences(
    { ...defaults, theme: 'dark', density: 'compact', accent: 'magenta' },
    root
  );
  assert.equal(root.classList.contains('solid-accent-orange'), false);
  assert.equal(root.classList.contains('solid-accent-magenta'), true);
  assert.equal(root.classList.contains('solid-density-compact'), true);
  assert.equal(root.ownerDocument.body.classList.contains('ds-darkmode'), true);

  applyPreferences(
    { ...defaults, theme: 'light', density: 'comfortable', accent: '#123456' },
    root
  );
  assert.equal(root.classList.contains('solid-accent-magenta'), false);
  assert.equal(root.classList.contains('solid-accent-custom'), true);
  assert.equal(root.style.getPropertyValue('--solid-custom-accent'), '#123456');
  assert.equal(root.classList.contains('solid-density-compact'), false);
  assert.equal(root.ownerDocument.body.classList.contains('ds-lightmode'), true);
});

test('PreferenceState persists accent as native RDF literal', async () => {
  let saved = '';
  const source = {
    async load() {
      return saved;
    },
    async save(text) {
      saved = text;
    }
  };
  const state = new PreferenceState({
    owner: 'https://example.org/profile#me',
    source
  });
  await state.open();
  await state.change('accent', '#336699');
  assert.equal(state.settings().accent, '#336699');
  assert.match(saved, /apps:accent\s+"#336699"/);
  const reopened = new PreferenceState({
    owner: 'https://example.org/profile#me',
    source
  });
  await reopened.open();
  assert.equal(reopened.settings().accent, '#336699');
});

test('profile colour helpers ensure contrast, preserve custom tiles and build action rows', () => {
  assert.equal(profileInitials('Sam Jansen'), 'SJ');
  assert.equal(profileInitials('Ada'), 'AD');
  assert.equal(
    pictureColorStyle('#ffffff', '#eeeeee'),
    '--solid-picture-background: #ffffff; --solid-picture-text: #000000'
  );
  assert.equal(
    pictureColorStyle('#101010', '#202020'),
    '--solid-picture-background: #101010; --solid-picture-text: #ffffff'
  );
  assert.equal(
    pictureColorStyle('#0050ef', '#ffffff'),
    '--solid-picture-background: #0050ef; --solid-picture-text: #ffffff'
  );
  const tiles = colourTiles('highlightColor', '#112233');
  assert.equal(tiles.length, 21);
  assert.equal(tiles.at(-1).hex, '#112233');
  assert.match(tiles.at(-1).tileAttributes.class, /solid-colour-added/);
  assert.equal(tiles.at(-1).inputAttributes.checked, '');

  const actions = defaultProfileActions(
    {
      phone: '+31 6 12345678',
      email: 'sam@example.org',
      website: 'https://sam.example/',
      webId: 'https://sam.example/profile#me'
    },
    [{ label: 'Utrecht, NL' }],
    { id: 'https://sam.example/profile#me' }
  );
  assert.deepEqual(
    actions.map((row) => [row.label, row.link.href]),
    [
      ['call', 'tel:+31612345678'],
      ['email', 'mailto:sam@example.org'],
      ['visit website', 'https://sam.example/'],
      [
        'map',
        'https://www.openstreetmap.org/search?query=Utrecht%2C%20NL'
      ]
    ]
  );
});
