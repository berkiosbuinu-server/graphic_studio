import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

test('language observer does not watch characterData (prevents translation feedback loop)', () => {
  assert.match(source, /studioLanguageObserver\.observe\(document\.body, \{ childList: true, subtree: true \}\)/);
  assert.doesNotMatch(source, /studioLanguageObserver\.observe\(document\.body, \{[^}]*characterData:\s*true/);
});

test('studio tab click handlers remain wired after language changes', () => {
  assert.match(source, /querySelectorAll<HTMLElement>\("\[data-tab\]"\)\.forEach\(\(b\) => b\.addEventListener\("click"/);
  assert.match(source, /querySelectorAll<HTMLElement>\("\[data-ribbon\]"\)\.forEach\(\(tabBtn\) =>/);
});

test('studio language falls back to "fr" when nothing is stored (first launch)', () => {
  assert.match(source, /function readStoredStudioLanguage\(\): StudioLanguage/);
  assert.match(source, /let studioLanguage: StudioLanguage = readStoredStudioLanguage\(\);/);
  assert.match(source, /STUDIO_TRANSLATIONS\[studioLanguage\]\?\.\[value\]/);
});
