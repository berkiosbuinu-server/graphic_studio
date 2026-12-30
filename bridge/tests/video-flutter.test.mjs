// Lecteur vidéo v0.7.290 : extension native « media.video », commande « video » dans l'application Flutter générée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateFlutterProject } from '../generator.mjs';
import { EXTENSION_IMPORT_RE, loadExtensionRegistry } from '../extensions.mjs';

const example = async () => JSON.parse(await readFile(new URL('../../examples/application/media/lecteur-video.berkios.json', import.meta.url), 'utf8'));

test("l'extension media.video est découverte et son manifeste est valide", async () => {
  const registry = await loadExtensionRegistry();
  const ext = registry.find((e) => e.id === 'media.video');
  assert.ok(ext, 'extension media.video introuvable');
  assert.deepEqual(ext.targets.flutter.widgetTypes, ['video']);
  assert.equal(ext.targets.flutter.renderers[0].constructor, 'BerkiosVideoPlayer');
  assert.equal(ext.targets.flutter.renderers[0].host, true);
});

test("imports d'extension : « show », « hide » et « as » acceptés, injection refusée", () => {
  for (const ok of ['package:a/a.dart', 'package:a/a.dart as a', 'package:a/a.dart show A', 'package:a/a.dart show A, B ,C', 'package:a/a.dart hide X']) assert.ok(EXTENSION_IMPORT_RE.test(ok), ok);
  for (const bad of ["package:a/a.dart'; evil(); //", 'package:a/a.dart show A; B', 'package:a/a.dart show', 'package:a/a.dart as 1x', 'package:a/a.dart deferred as x']) assert.ok(!EXTENSION_IMPORT_RE.test(bad), bad);
});

test("l'application Flutter générée embarque le lecteur vidéo, la commande video et les dépendances", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-video-'));
  try {
    const result = await generateFlutterProject(await example(), dir);
    assert.equal(result.analysis.ok, true, JSON.stringify(result.analysis));
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    const script = await readFile(path.join(dir, 'lib', 'berkios_script.dart'), 'utf8');
    const pubspec = await readFile(path.join(dir, 'pubspec.yaml'), 'utf8');
    assert.deepEqual(result.analysis.warnings, [], 'le composant video ne doit plus être signalé comme rendu en texte');
    assert.match(main, /^import ['"]package:media_kit\/media_kit\.dart['"] show MediaKit, Player, Media, PlaylistMode;$/m);
    assert.match(main, /^import ['"]package:media_kit_video\/media_kit_video\.dart['"] show Video, VideoController, NoVideoControls, AdaptiveVideoControls, enterFullscreen, exitFullscreen, isFullscreen;$/m);
    assert.match(main, /case ['"]video['"]:\s+content = BerkiosVideoPlayer\(key: ValueKey\(key\), config: Map<String, dynamic>\.from\(w\), host: _berkiosHost\(context, iface, w\)\)/);
    assert.match(main, /class _BerkiosVideoPlayerState extends State<BerkiosVideoPlayer> implements BerkiosVideoController/);
    assert.match(main, /@override void video\(String action, String value\)/);
    assert.match(main, /BerkiosVideoHub\.instance\.isRef\(ref\)/);
    assert.match(main, /isPlayableVideoSource\(src, fromWidget: w != null && !isPlayer\)/);
    assert.match(script, /'video': 'video',/);
    assert.match(script, /void video\(String action, String value\);/);
    assert.match(script, /class BerkiosVideoHub/);
    assert.match(script, /case 'video':\s+_legacyNeed\(st, 1, 'video jouer/);
    for (const dep of ['media_kit: ^1.1.11', 'media_kit_video: ^1.2.5', 'media_kit_libs_video: ^1.0.5']) assert.ok(pubspec.includes(dep), dep);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("un projet sans lecteur vidéo n'embarque ni media_kit ni l'adaptateur", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'berkios-novideo-'));
  try {
    const project = await example();
    project.widgets = project.widgets.filter((w) => w.type !== 'video');
    for (const i of project.interfaces) i.widgets = i.widgets.filter((w) => w.type !== 'video');
    await generateFlutterProject(project, dir);
    const main = await readFile(path.join(dir, 'lib', 'main.dart'), 'utf8');
    const pubspec = await readFile(path.join(dir, 'pubspec.yaml'), 'utf8');
    assert.ok(!main.includes('media_kit'));
    assert.ok(!main.includes('class BerkiosVideoPlayer'));
    assert.ok(!pubspec.includes('media_kit'));
    assert.match(main, /@override void video\(String action, String value\)/); // la commande reste reconnue : message d'erreur clair sans lecteur
  } finally { await rm(dir, { recursive: true, force: true }); }
});
