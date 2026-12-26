import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// data/ holds the owner's own files (quotes, CV, clients). The packaged app is a public download.
test('the packaged app takes nothing from data/ except the empty example profile', () => {
  const { pkg } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
  assert.deepEqual(pkg.assets.filter(a => a.startsWith('data')), ['data/user-profile.example.json']);
});
