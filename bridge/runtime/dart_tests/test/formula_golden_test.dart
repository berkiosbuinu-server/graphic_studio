// Rejoue le jeu de vérité Excel (conformance/excel-formulas.golden.json, généré depuis le moteur JS) sur l'évaluateur Dart.
// Lancer depuis bridge/runtime/dart_tests : dart pub get && dart test test/formula_golden_test.dart
//
// Les cas qui utilisent une fonction pas encore portée (paliers 2 à 4) sont IGNORÉS (« skip »), jamais comptés réussis :
// le nombre de cas ignorés mesure ce qu'il reste à porter.
// NB : écrit sans SDK Dart disponible dans l'environnement de rédaction — à exécuter avant de s'y fier.
import 'dart:convert';
import 'dart:io';

import 'package:test/test.dart';

import '../../berkios_formula_engine.dart';
import '../../berkios_formula_functions.dart';
import '../../berkios_workbook.dart';

File _goldenFile() {
  final env = Platform.environment['BERKIOS_GOLDEN'];
  if (env != null && env.isNotEmpty) return File(env);
  return File('../../../conformance/excel-formulas.golden.json');
}

void main() {
  final golden = jsonDecode(_goldenFile().readAsStringSync()) as Map<String, dynamic>;
  final workbook = BerkiosWorkbook.fromJson(<String, dynamic>{'sheets': golden['sheets'], 'definedNames': golden['definedNames']});
  final n = golden['now'] as Map<String, dynamic>;
  final now = DateTime(n['year'] as int, n['month'] as int, n['day'] as int, n['hour'] as int, n['minute'] as int, n['second'] as int);
  final sheet = golden['evaluateOnSheet'] as String;
  final cases = (golden['cases'] as List<dynamic>).cast<Map<String, dynamic>>();

  var ready = 0;
  var pending = 0;
  for (final c in cases) {
    final formula = c['formula'] as String;
    final functions = (c['functions'] as List<dynamic>).cast<String>();
    final missing = functions.where((f) => getFunction(f) == null).toList();
    if (missing.isEmpty) {
      ready++;
    } else {
      pending++;
    }
    test(
      formula,
      () {
        final r = evaluateFormulaDetailed(formula, workbook, sheet: sheet, now: now);
        final want = c['expect'] as Map<String, dynamic>;
        if (want.containsKey('unsupported')) {
          expect(r.unsupportedCode, want['unsupported'], reason: 'formule inexécutable attendue');
        } else if (want.containsKey('error')) {
          expect(r.unsupportedCode, isNull, reason: r.unsupportedMessage);
          expect(r.error, want['error']);
        } else {
          expect(r.unsupportedCode, isNull, reason: r.unsupportedMessage);
          expect(r.error, isNull);
          expect(r.value, want['value']);
        }
      },
      skip: missing.isEmpty ? null : 'palier suivant : ${missing.join(', ')}',
    );
  }

  tearDownAll(() {
    // ignore: avoid_print
    print('Golden : $ready cas rejoués, $pending en attente d\'un palier suivant, sur ${cases.length}.');
  });
}
