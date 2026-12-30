import test from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEM_COMMANDS } from '../system-commands.mjs';
import { SYSTEM_COMMAND_REGISTRY, resolveSystemCommand } from '../system-command-registry.mjs';

test('le registre décrit chaque commande active une seule fois', () => {
  assert.equal(SYSTEM_COMMAND_REGISTRY.length, SYSTEM_COMMANDS.length);
  assert.deepEqual(new Set(SYSTEM_COMMAND_REGISTRY.map(x => x.id)), new Set(SYSTEM_COMMANDS));
  assert.equal(new Set(SYSTEM_COMMAND_REGISTRY.map(x => x.id)).size, SYSTEM_COMMANDS.length);
});
test('chaque commande a un contrat stable, quatre langues, plateformes et permission', () => {
  for (const command of SYSTEM_COMMAND_REGISTRY) {
    assert.match(command.id, /^[a-z][a-z0-9-]+$/);
    assert.equal(command.version, '1.0.0');
    for (const language of ['fr', 'en', 'es', 'sw']) assert.ok(command.labels[language]);
    assert.ok(command.platforms.length > 0);
    assert.ok(command.permission);
    assert.ok(Array.isArray(command.parameters));
  }
});
test('résout les identifiants stables et les libellés localisés', () => {
  assert.equal(resolveSystemCommand('systeme-nom').id, 'systeme-nom');
  assert.equal(resolveSystemCommand('Return operating system type', 'en').id, 'systeme-nom');
  assert.equal(resolveSystemCommand('nope'), null);
});


test('les commandes appareil et capteurs sont présentes avec permissions dédiées', () => {
  const ids = [
    'gps-position', 'gps-suivre', 'gps-distance', 'camera-ouvrir', 'photo-prendre',
    'video-enregistrer', 'scan-code-barres', 'scan-qr', 'nfc-lire', 'nfc-emettre',
    'bluetooth-connecter', 'bluetooth-lire', 'usb-lire', 'imprimante-connecter',
    'imprimante-imprimer', 'balance-lire', 'biometrie-verifier', 'vibrer',
    'luminosite', 'orientation-ecran', 'notifications-locales-planifier',
    'mode-avion-verifier',
  ];
  for (const id of ids) assert.ok(resolveSystemCommand(id), `commande absente : ${id}`);
});
