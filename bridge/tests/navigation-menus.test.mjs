import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateFlutterProject } from '../generator.mjs';
import { generateSiteFiles, NAV_JS } from '../engines/site/index.mjs';
import { checkDartStructure, checkPrivateCallScope } from './dart-structure.mjs';

const w = (o) => ({ x: 0, y: 0, width: 300, height: 44, text: '', visible: true, style: {}, ...o });
const project = () => ({
  schemaVersion: '1.3', name: 'Navigation', mode: 'standalone', targets: ['windows'], mainInterfaceId: 'home', activeInterfaceId: 'home', widgets: [],
  interfaces: [
    { id: 'home', name: 'Accueil', kind: 'page', canvas: { width: 1000, height: 800, background: '#ffffff' }, widgets: [
      w({ id: 'tabs', type: 'panel', name: 'tabs', componentId: 'navigation.tabbar', text: 'Onglets', y: 0, options: ['Home|@home', 'Contact|@contact'] }),
      w({ id: 'crumb', type: 'panel', name: 'crumb', componentId: 'navigation.breadcrumb.trail', y: 60 }),
      w({ id: 'side', type: 'panel', name: 'side', componentId: 'layout.sidebar.navigation', text: 'Menu', y: 120, height: 200 }),
      w({ id: 'ctx', type: 'panel', name: 'ctx', componentId: 'navigation.contextmenu', text: 'Actions', y: 340, options: ['Contact|@contact', 'Doc|https://exemple.com', 'Rien'] }),
      w({ id: 'tbl', type: 'table', name: 'tbl', y: 400, height: 100, tablePagination: true, tableColumns: ['A'], tableRowsText: Array.from({ length: 25 }, (_, i) => `r${i}`).join('\n') }),
      w({ id: 'pg', type: 'panel', name: 'pg', componentId: 'navigation.pagination', y: 520, pageCount: 3, pageCurrent: 2, pageTargetId: 'tbl' }),
      w({ id: 'back', type: 'button', name: 'back', componentId: 'navigation.back', text: 'Retour', y: 600, buttonAction: { type: 'none' } }),
      w({ id: 'fwd', type: 'button', name: 'fwd', componentId: 'navigation.forward', text: 'Suivant', y: 650, buttonAction: { type: 'none' } }),
    ] },
    { id: 'contact', name: 'Contact', kind: 'page', canvas: { width: 1000, height: 800, background: '#ffffff' }, widgets: [
      w({ id: 'crumb2', type: 'panel', name: 'crumb2', componentId: 'navigation.breadcrumb.trail' }),
    ] },
  ],
});

test('Flutter : les 7 composants Navigation & menus sont générés dans le runtime', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-nav-'));
  try {
    const result = await generateFlutterProject(project(), dir);
    assert.equal(result.analysis.ok, true, JSON.stringify(result.analysis.errors));
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    const structure = checkDartStructure(main);
    assert.equal(structure.ok, true, structure.message);
    const scope = checkPrivateCallScope(main);
    assert.equal(scope.ok, true, JSON.stringify(scope));
    for (const re of [
      /bool _isNavWidget\(/, /void _visitInterface\(String id\)/, /void _historyGo\(int delta\)/,
      /_buildNavigation\(context, iface, w, text, fg, fontSize\)/,
      /navigationComponent == 'navigation\.back'\) \{ _historyGo\(-1\)/, /navigationComponent == 'navigation\.forward'\) \{ _historyGo\(1\)/,
      /navigation\.pagination/, /Page précédente/, /Page suivante/, /tablePageIndexes\[_key\(iface\['id'\]\.toString\(\), tableId\)\] = target - 1/,
      /onSecondaryTapDown/, /onLongPressStart/, /showMenu<int>/, /Fil d’Ariane/,
      /\\"pageCount\\":3/, /\\"pageTargetId\\":\\"tbl\\"/,
    ]) assert.match(main, re);
    // toutes les navigations passent par l'historique
    assert.doesNotMatch(main, /setState\(\(\) => currentInterfaceId = (targetInterface|target|found\['id'\]\.toString\(\)|homeInterfaceId)\)/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Site : les composants de navigation sont publiés (liens, pagination, historique)', () => {
  const gen = generateSiteFiles({ project: project() });
  assert.equal(gen.ok, true);
  const home = gen.files.get('index.html');
  const contact = gen.files.get('contact/index.html');
  assert.match(home, /<nav class="nav-tabs" aria-label="Onglets"[^>]*><ul><li><a href="\.\/" aria-current="page">Home<\/a><\/li><li><a href="contact\/">Contact<\/a><\/li>/);
  assert.match(home, /<nav class="nav-side"/);
  assert.match(home, /<nav class="nav-crumb" aria-label="Fil d’Ariane"[^>]*><ol><li><span aria-current="page">Accueil<\/span><\/li><\/ol><\/nav>/);
  assert.match(contact, /<nav class="nav-crumb"[^>]*><ol><li><a href="\.\.\/">Accueil<\/a><\/li><li><span aria-current="page">Contact<\/span><\/li><\/ol><\/nav>/);
  assert.match(home, /<details class="nav-context" data-contextmenu/);
  assert.match(home, /href="https:\/\/exemple\.com" target="_blank" rel="noopener noreferrer"/);
  assert.match(home, /data-pagination data-count="3" data-page="2" data-target="tbl"/);
  assert.match(home, /data-widget="tbl"/);
  assert.match(home, /data-nav-history="-1" hidden/);
  assert.match(home, /data-nav-history="1" hidden/);
  assert.match(home, /<script src="nav\.js" data-page="home" defer>/);
  assert.match(contact, /<script src="\.\.\/nav\.js" data-page="contact" defer>/); // le fil d'Ariane réel enregistre chaque page visitée
  assert.ok(gen.files.has('nav.js'));
  assert.ok(String(gen.files.get('site.css')).includes('.nav-page-btn.is-active'));
  assert.ok(gen.warnings.some((m) => /menu contextuel/.test(m)));
  new Function(NAV_JS); // le script se compile
});

test('Site : sans composant de navigation, aucun nav.js n’est ajouté', () => {
  const gen = generateSiteFiles({ project: { name: 'Simple', interfaces: [{ id: 'a', name: 'A', kind: 'page', canvas: { width: 800, height: 600 }, widgets: [w({ id: 'l', type: 'label', text: 'Bonjour' })] }] } });
  assert.equal(gen.ok, true);
  assert.ok(!gen.files.has('nav.js'));
});

test('Site : le script pagine réellement un tableau (DOM simulé)', async () => {
  const gen = generateSiteFiles({ project: project() });
  const script = gen.files.get('nav.js');
  // Mini DOM : suffisant pour exécuter la pagination sur 25 lignes (8 par page).
  const rows = Array.from({ length: 25 }, () => ({ hidden: false }));
  const listeners = {};
  const nav = {
    _a: { 'data-count': '3', 'data-page': '2', 'data-size': '8', 'data-target': 'tbl' }, children: [],
    getAttribute(k) { return this._a[k] ?? null; }, addEventListener(t, f) { listeners[t] = f; },
    set textContent(v) { this.children = []; }, appendChild(c) { this.children.push(c); },
    querySelector() { return null; }, dispatchEvent() {},
  };
  const el = (tag) => ({ tag, _a: {}, setAttribute(k, v) { this._a[k] = v; }, getAttribute(k) { return this._a[k] ?? null; }, set textContent(v) { this.text = v; }, className: '' });
  const document = {
    querySelectorAll: (sel) => (sel === '[data-pagination]' ? [nav] : []),
    querySelector: (sel) => (sel.includes('data-widget="tbl"') ? { rows } : null),
    createElement: el, addEventListener() {},
  };
  new Function('document', 'history', 'CustomEvent', script)(document, {}, class {});
  // 25 lignes / 8 par page = 4 pages ; page initiale 2 → lignes 8..15 visibles
  assert.deepEqual(rows.map((r, i) => !r.hidden ? i : -1).filter((i) => i >= 0), [8, 9, 10, 11, 12, 13, 14, 15]);
  assert.ok(nav.children.some((c) => c.getAttribute?.('aria-label') === 'Page suivante'));
});

// ── Application d'exemple : examples/berkios-code/1.3/navigation ──
import { readFileSync } from 'node:fs';
const example = () => JSON.parse(readFileSync(new URL('../../examples/berkios-code/1.3/navigation/atelier-navigation.berkios.json', import.meta.url), 'utf8'));

test('Exemple « Atelier de navigation » : génération Flutter valide avec les 7 composants', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-nav-example-'));
  try {
    const project = example();
    project.targets = project.targets?.length ? project.targets : ['windows'];
    const result = await generateFlutterProject(project, dir);
    assert.equal(result.analysis.ok, true, JSON.stringify(result.analysis.errors));
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    assert.equal(checkDartStructure(main).ok, true);
    assert.equal(checkPrivateCallScope(main).ok, true);
    for (const id of ['navigation.tabbar', 'layout.sidebar.navigation', 'navigation.breadcrumb.trail', 'navigation.contextmenu', 'navigation.pagination', 'navigation.back', 'navigation.forward']) {
      assert.ok(main.includes(id), `composant ${id} absent du projet généré`);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Exemple « Atelier de navigation » : export site web, 5 pages reliées, pagination liée au tableau', () => {
  const gen = generateSiteFiles({ project: example() });
  assert.equal(gen.ok, true);
  for (const file of ['index.html', 'catalogue/index.html', 'produit/index.html', 'panier/index.html', 'aide/index.html']) assert.ok(gen.files.has(file), file);
  const catalogue = gen.files.get('catalogue/index.html');
  assert.match(catalogue, /<nav class="nav-tabs"/);
  assert.match(catalogue, /<nav class="nav-side"/);
  assert.match(catalogue, /data-pagination data-count="4" data-page="1" data-target="cat_tableau"/);
  assert.match(catalogue, /data-widget="cat_tableau"/);
  assert.match(catalogue, /href="\.\.\/panier\/"/);
  assert.match(catalogue, /<a href="\.\/?" ?>|<a href="\.\.\/"/);
  assert.match(gen.files.get('panier/index.html'), /<nav class="nav-crumb"[^>]*><ol><li><a href="\.\.\/">Accueil<\/a><\/li><li><span aria-current="page">Panier<\/span>/);
  assert.match(gen.files.get('produit/index.html'), /<details class="nav-context" data-contextmenu/);
  assert.ok(gen.files.has('nav.js'));
});

// ── Limites levées : fil d'Ariane réel, actions de boutons / menus, liens externes mobiles ──
const actionsProject = () => ({
  name: 'Actions', mainInterfaceId: 'a',
  interfaces: [{ id: 'a', name: 'Accueil', kind: 'page', canvas: { width: 900, height: 600 }, widgets: [
    w({ id: 'msg', type: 'label', name: 'msg', text: '', y: 0 }),
    w({ id: 'aide', type: 'label', name: 'aide', text: 'Texte caché au départ', y: 50, visible: false }),
    w({ id: 'ok', type: 'button', name: 'ok', text: 'Valider', y: 100, script: { language: 'fr', source: 'quand clic\n  set "msg" "Commande validée"\n  show "aide"' } }),
    w({ id: 'bas', type: 'button', name: 'bas', text: 'Basculer', y: 150, buttonAction: { type: 'toggle-widget', targetWidgetId: 'aide' } }),
    w({ id: 'calc', type: 'button', name: 'calc', text: 'Calcul', y: 200, script: { language: 'fr', source: 'quand clic\n  set "msg" "{$x}"' } }),
    w({ id: 'ctx', type: 'panel', componentId: 'navigation.contextmenu', text: 'Menu', y: 250, options: ['Masquer le message|#msg'] }),
  ] }],
});

test('Site : boutons à script et menus « masquer/afficher » sont exportés', () => {
  const gen = generateSiteFiles({ project: actionsProject() });
  assert.equal(gen.ok, true);
  const html = gen.files.get('index.html');
  assert.match(html, /<p class="live" aria-live="polite"><\/p>/); // label vide ciblé par set
  assert.match(html, /data-wid="aide"[^>]* hidden>/); // composant masqué au départ mais révélable
  assert.match(html, /data-actions="\[\{&quot;t&quot;:&quot;set&quot;,&quot;id&quot;:&quot;msg&quot;,&quot;v&quot;:&quot;Commande validée&quot;\},\{&quot;t&quot;:&quot;show&quot;,&quot;id&quot;:&quot;aide&quot;\}\]"/);
  assert.match(html, /data-actions="\[\{&quot;t&quot;:&quot;toggle&quot;,&quot;id&quot;:&quot;aide&quot;\}\]"/); // buttonAction toggle-widget
  assert.match(html, /<button type="button" role="menuitem" data-actions="\[\{&quot;t&quot;:&quot;toggle&quot;,&quot;id&quot;:&quot;msg&quot;\}\]">Masquer le message/);
  assert.ok(gen.warnings.some((m) => /lignes de script/.test(m)), 'la ligne avec une variable est signalée, pas exportée');
  assert.ok(gen.warnings.some((m) => /boutons sans navigation.*\(1\)/.test(m)), 'seul le bouton « Calcul » (variable) reste ignoré, et il est signalé');
  assert.ok(String(gen.files.get('nav.js')).includes('function runActions'));
});

test('Site : le fil d\u2019Ariane reflète les pages réellement visitées (DOM simulé)', () => {
  const gen = generateSiteFiles({ project: project() });
  const home = gen.files.get('index.html');
  assert.match(home, /data-crumb data-pages="\[\{&quot;id&quot;:&quot;home&quot;/);
  const script = gen.files.get('nav.js');
  const run = (stored, me) => {
    const store = { 'berkios-trail': stored };
    const crumb = { _a: { 'data-pages': JSON.stringify([{ id: 'home', name: 'Accueil', href: './' }, { id: 'contact', name: 'Contact', href: 'contact/' }]) }, getAttribute(k) { return this._a[k] ?? null; }, children: [], set textContent(v) {}, appendChild(c) { this.node = c; } };
    const el = (tag) => ({ tag, children: [], setAttribute() {}, appendChild(c) { this.children.push(c); }, set textContent(v) { this.text = v; }, get length() { return 0; } });
    const document = { currentScript: { getAttribute: () => me }, querySelectorAll: (sel) => (sel === '[data-crumb]' ? [crumb] : []), createElement: (t) => { const e = el(t); if (t === 'ol') Object.defineProperty(e, 'children', { value: [], writable: true }); return e; }, addEventListener() {}, querySelector: () => null };
    const sessionStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
    new Function('document', 'sessionStorage', 'history', 'CustomEvent', 'location', script)(document, sessionStorage, {}, class {}, {});
    return JSON.parse(store['berkios-trail']);
  };
  assert.deepEqual(run(null, 'home'), ['home']);
  assert.deepEqual(run('["home"]', 'contact'), ['home', 'contact']);
  assert.deepEqual(run('["home","contact"]', 'home'), ['home']); // retour à une page déjà visitée : le chemin est tronqué
});

test('Flutter : liens externes du menu sur mobile via url_launcher', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-nav-launch-'));
  try {
    const result = await generateFlutterProject(project(), dir);
    assert.equal(result.analysis.ok, true, JSON.stringify(result.analysis.errors));
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    const pubspec = await readFile(path.join(dir, 'pubspec.yaml'), 'utf8');
    assert.match(pubspec, /^ {2}url_launcher: \^6\.3\.1$/m);
    assert.match(main, /import 'package:url_launcher\/url_launcher\.dart';/);
    assert.match(main, /Platform\.isAndroid \|\| Platform\.isIOS/);
    assert.match(main, /launchUrl\(uri, mode: LaunchMode\.externalApplication\)/);
    assert.match(main, /'http', 'https', 'mailto', 'tel'/);
    assert.equal(checkDartStructure(main).ok, true);
    assert.equal(checkPrivateCallScope(main).ok, true);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
