import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findProvider,
  podProviders,
  shuffledProviders
} from '../apps/account/src/providers.mjs';

test('podProviders lists the first six solidproject.org/get_a_pod providers', () => {
  assert.equal(podProviders.length, 6);
  assert.deepEqual(
    podProviders.map((provider) => provider.name),
    [
      'brolly.id',
      'Data Pod',
      'Inrupt Pod Spaces',
      'privatedatapod.com',
      'redpencil.io',
      'solid.openlinksw.com'
    ]
  );
  for (const provider of podProviders) {
    assert.match(provider.url, /^https:\/\//);
    assert.match(provider.issuer, /^https:\/\//);
    assert.equal(findProvider(provider.id), provider);
  }
  assert.equal(findProvider('unknown'), null);
});

test('shuffledProviders randomizes display order without mutating the source list', () => {
  const original = podProviders.map((provider) => provider.id);
  const sequence = [0.1, 0.9, 0.2, 0.8, 0.3];
  let step = 0;
  const shuffled = shuffledProviders(() => sequence[step++]);
  assert.deepEqual(
    podProviders.map((provider) => provider.id),
    original,
    'Source order is not mutated.'
  );
  assert.deepEqual(
    [...shuffled.map((provider) => provider.id)].sort(),
    [...original].sort(),
    'All six providers are present.'
  );
  assert.notDeepEqual(
    shuffled.map((provider) => provider.id),
    original,
    'Order changes according to the random generator.'
  );
});
