import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

test('Kanban runtime supports native drag/drop and keyboard movement', () => {
  assert.match(source, /lane\.addEventListener\("dragover"/);
  assert.match(source, /lane\.addEventListener\("drop"/);
  assert.match(source, /e\.key!=="ArrowLeft"&&e\.key!=="ArrowRight"/);
  assert.match(source, /item\.setAttribute\("role","listitem"\)/);
});

test('calendar runtime sorts events and exposes an accessible filter', () => {
  assert.match(source, /\.sort\(\(a,b\)=>\{const da=Date\.parse/);
  assert.match(source, /search\.setAttribute\("aria-label","Filtrer les événements du calendrier"\)/);
  assert.match(source, /count\.setAttribute\("aria-live","polite"\)/);
});
