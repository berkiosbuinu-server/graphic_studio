// Rejoue les scénarios de test/app_host_vectors.json (résultats de RÉFÉRENCE produits par l'hôte JS, compiler/src/app-modules.mjs)
// sur l'hôte Dart. Chaque écart avec le JS est un échec.
// Lancer depuis bridge/runtime/dart_tests : dart pub get && dart test test/app_host_test.dart
// Régénérer les vecteurs : node tool/gen-app-host-vectors.mjs
// NB : écrit sans SDK Dart disponible dans l'environnement de rédaction — à exécuter avant de s'y fier.
import 'dart:convert';
import 'dart:io';

import 'package:test/test.dart';

import '../../berkios_app_host.dart';

dynamic _json(dynamic v) => jsonDecode(jsonEncode(v));

void main() {
  final data = jsonDecode(File('test/app_host_vectors.json').readAsStringSync()) as Map<String, dynamic>;
  for (final raw in data['vectors'] as List) {
    final v = raw as Map<String, dynamic>;
    test(v['name'] as String, () async {
      final table = Map<String, dynamic>.from(v['commands'] as Map);
      // Plateforme ASYNCHRONE : exerce le rejeu (le JS de référence l'a exécutée de façon synchrone).
      final host = BerkiosAppHost(
        Map<String, dynamic>.from(v['bundle'] as Map),
        commands: (String command, List<dynamic> args) async {
          await Future<void>.delayed(Duration.zero);
          if (!table.containsKey(command)) throw Exception('commande non prévue : $command');
          final r = table[command];
          if (r is Map && r['error'] != null) throw Exception(r['error'].toString());
          return r;
        },
      );
      await host.start();
      expect(host.order, equals(List<String>.from(v['order'] as List)));

      final expected = v['results'] as List;
      final calls = v['calls'] as List;
      for (var i = 0; i < calls.length; i++) {
        final call = calls[i] as List;
        final want = expected[i] as Map<String, dynamic>;
        if (want.containsKey('error')) {
          await expectLater(host.call(call[0] as String, call[1] as String, List<dynamic>.from(call[2] as List)), throwsA(predicate((Object e) => e.toString() == want['error'])), reason: 'appel #$i ${call[0]}.${call[1]}');
        } else {
          final got = await host.call(call[0] as String, call[1] as String, List<dynamic>.from(call[2] as List));
          expect(_json(got), equals(want['ok']), reason: 'appel #$i ${call[0]}.${call[1]}');
        }
      }

      final state = v['state'] as Map<String, dynamic>;
      for (final entry in state.entries) {
        expect(_json(host.getState(entry.key, null)), equals(entry.value), reason: 'état « ${entry.key} »');
      }
      final afterStop = v['afterStop'];
      if (afterStop != null) {
        expect(await host.stop(), isTrue);
        for (final entry in (afterStop as Map<String, dynamic>).entries) {
          expect(_json(host.getState(entry.key, null)), equals(entry.value), reason: 'état après arrêt « ${entry.key} »');
        }
      }
    });
  }

  test('tâche périodique : jamais deux exécutions simultanées, arrêt propre', () async {
    final bundle = jsonDecode(File('test/app_host_vectors.json').readAsStringSync())['vectors'][4]['bundle'] as Map<String, dynamic>;
    final cancelled = <Object>[];
    final ticks = <void Function()>[];
    final withTask = Map<String, dynamic>.from(bundle);
    final modules = (withTask['modules'] as List).map((m) => Map<String, dynamic>.from(m as Map)).toList();
    modules[0]['tasks'] = <Map<String, dynamic>>[
      <String, dynamic>{'function': 'demarrer', 'everyMs': 100}
    ];
    withTask['modules'] = modules;
    final host = BerkiosAppHost(withTask, schedule: (int ms, void Function() tick) {
      ticks.add(tick);
      return ticks.length;
    }, cancel: (Object h) => cancelled.add(h));
    await host.start();
    expect(ticks, hasLength(1));
    ticks.first();
    ticks.first();
    await host.stop();
    expect(cancelled, equals(<Object>[1]));
  });

  test('un paquet inconnu ou une cible invalide sont refusés', () {
    expect(() => BerkiosAppHost(<String, dynamic>{'format': 'autre'}), throwsArgumentError);
    expect(() => BerkiosAppHost(<String, dynamic>{'format': 'berkios-app-bundle/1'}, target: 'mobile'), throwsArgumentError);
  });
}
