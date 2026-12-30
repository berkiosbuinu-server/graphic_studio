// Tests du recalcul : classeur + évaluateur (étape 2). Lancer depuis bridge/runtime/dart_tests : dart test
// NB : écrits sans SDK Dart disponible dans l'environnement de rédaction — à exécuter avant de s'y fier.
import 'dart:convert';

import 'package:test/test.dart';

import '../../berkios_formula_engine.dart';
import '../../berkios_workbook.dart';

Map<String, dynamic> formulaCell(Object? cached, String formula) => <String, dynamic>{
      'value': <String, dynamic>{'value': cached, 'formula': formula},
    };

BerkiosWorkbook build() {
  final wb = BerkiosWorkbook.fromJson(<String, dynamic>{
    'sheets': <dynamic>[
      <String, dynamic>{
        'name': 'Stock',
        'cells': <String, dynamic>{
          'A1': 7,
          'A2': 3,
          'A3': formulaCell(10, '=A1+A2'), // total
          'B1': formulaCell(20, '=A3*2'), // dépend de A3 : chaîne
          'B2': formulaCell(0, '=IF(A1>5,"grand","petit")'),
          'C1': formulaCell(null, '=C2'), // circulaire
          'C2': formulaCell(null, '=C1'),
          'D1': formulaCell(99, '=INDIRECT("A1")'), // fonction volontairement non exécutable : repli sur la valeur Excel
          'D2': formulaCell(0, '=D1+1'),
          'E1': formulaCell(1, '=1/0'),
          'E2': formulaCell(0, '=IFERROR(E1,-1)'),
          'F1': formulaCell(10, '=SUM(A1:A2)'),
        },
      },
      <String, dynamic>{
        'name': 'Autre',
        'cells': <String, dynamic>{
          'A1': formulaCell(0, '=Stock!A1*10'),
          'A2': formulaCell(0, '=SUMIF(Stock!A1:A2,">5")'),
          'A3': formulaCell(0, '=Taux*2'),
          'A4': formulaCell(0, '=SUBTOTAL(109,Stock!A1:A3)'),
        },
        'rows': <dynamic>[
          <String, dynamic>{'index': 2, 'hidden': true},
        ],
      },
      <String, dynamic>{
        'name': 'Taux',
        'cells': <String, dynamic>{'A1': 0.2},
      },
    ],
    'definedNames': <dynamic>[
      <String, dynamic>{'name': 'Taux', 'formula': 'Taux!\$A\$1'},
    ],
  });
  wb.recalculator = recalculateWorkbook;
  return wb;
}

void main() {
  test('recalcul complet : valeurs, chaînes, feuilles, noms définis', () {
    final wb = build();
    final diags = wb.recalculate();
    expect(wb.read('Stock', 'A3'), 10);
    expect(wb.read('Stock', 'B1'), 20);
    expect(wb.read('Stock', 'B2'), 'grand');
    expect(wb.read('Autre', 'A1'), 70);
    expect(wb.read('Autre', 'A2'), 7);
    expect(wb.read('Autre', 'A3'), closeTo(0.4, 1e-12));
    expect(wb.cell('Stock', 'A3')!.stale, isFalse);
    expect(diags.where((d) => d.cell == 'A3'), isEmpty);
  });

  test('une erreur Excel est une valeur : #DIV/0! mémorisée, IFERROR la rattrape', () {
    final wb = build()..recalculate();
    expect(wb.cell('Stock', 'E1')!.error, '#DIV/0!');
    expect(wb.read('Stock', 'E1'), '#DIV/0!');
    expect(wb.read('Stock', 'E2'), -1);
  });

  test('référence circulaire : diagnostic, cellule à revoir, jamais de valeur devinée', () {
    final wb = build();
    final diags = wb.recalculate();
    expect(diags.where((d) => d.code == 'FORMULA_CIRCULAR_REFERENCE').map((d) => d.cell).toSet(), {'C1', 'C2'});
    expect(wb.cell('Stock', 'C1')!.needsReview, isTrue);
  });

  test('fonction non exécutable : la cellule est à revoir, ses dépendants utilisent la valeur calculée par Excel', () {
    final wb = build();
    final diags = wb.recalculate();
    expect(diags.any((d) => d.cell == 'D1' && d.code == 'FORMULA_RUNTIME_UNSUPPORTED'), isTrue);
    expect(wb.cell('Stock', 'D1')!.needsReview, isTrue);
    expect(wb.read('Stock', 'D1'), 99, reason: 'valeur Excel conservée');
    expect(wb.read('Stock', 'D2'), 100);
  });

  test('SUBTOTAL 109 sur une autre feuille : les lignes masquées sont celles de la feuille visée (ici aucune)', () {
    final wb = build()..recalculate();
    expect(wb.read('Autre', 'A4'), 20); // Stock!A1:A3 = 7 + 3 + 10
  });

  group('écriture avec évaluateur branché', () {
    test('write recalcule les formules dépendantes et rien n\'est stale', () {
      final wb = build()..recalculate();
      wb.write('Stock', 'A1', 10.0);
      expect(wb.read('Stock', 'A3'), 13);
      expect(wb.read('Stock', 'B1'), 26);
      expect(wb.read('Autre', 'A1'), 100);
      expect(wb.staleFormulaCells(), isEmpty);
    });

    test('les cellules dérivées sont notifiées avec derived = true, après la cellule écrite', () {
      final wb = build()..recalculate();
      final seen = <CellChange>[];
      wb.addListener(seen.add);
      wb.write('Stock', 'A1', 10.0);
      expect(seen.first.ref.overlayKey, 'Stock!A1');
      expect(seen.first.derived, isFalse);
      final derived = seen.where((c) => c.derived).map((c) => c.ref.overlayKey).toSet();
      expect(derived, containsAll(<String>['Stock!A3', 'Stock!B1', 'Autre!A1']));
      expect(derived.contains('Stock!A1'), isFalse);
    });

    test('un texte numérique écrit par stocker reste du texte : « + » le convertit, SUM l\'ignore (comme Excel et le Studio)', () {
      final wb = build()..recalculate();
      wb.write('Stock', 'A1', '10');
      expect(wb.read('Stock', 'A3'), 13);
      expect(wb.read('Stock', 'F1'), 3);
    });

    test('écrire « =… » enregistre une vraie formule, calculée', () {
      final wb = build()..recalculate();
      wb.write('Stock', 'A2', '=A1*3');
      expect(wb.cell('Stock', 'A2')!.formula, '=A1*3');
      expect(wb.read('Stock', 'A2'), 21);
      expect(wb.read('Stock', 'A3'), 28);
    });

    test('une formule qui crée un cycle est signalée, ses dépendants échouent à leur tour', () {
      final wb = build()..recalculate();
      wb.write('Stock', 'A1', '=A3');
      expect(wb.cell('Stock', 'A1')!.needsReview, isTrue);
      expect(wb.cell('Stock', 'A3')!.needsReview, isTrue);
      final byCell = <String, String>{for (final d in wb.lastDiagnostics.where((d) => d.sheet == 'Stock')) d.cell: d.code};
      expect(byCell['A1'], 'FORMULA_CIRCULAR_REFERENCE');
      expect(byCell['A3'], 'FORMULA_CIRCULAR_REFERENCE');
      expect(byCell['B1'], 'FORMULA_RUNTIME_DEPENDENCY');
    });
  });

  group('persistance avec évaluateur', () {
    test('rechargement : les modifications sont rejouées puis recalculées, sans notification', () {
      final a = build()..recalculate();
      a.write('Stock', 'A1', 10.0);
      final b = build();
      var calls = 0;
      b.addListener((_) => calls++);
      expect(b.applyOverlayJson(a.overlayToJson()), isEmpty);
      expect(b.read('Stock', 'A3'), 13);
      expect(b.read('Autre', 'A1'), 100);
      expect(calls, 0);
    });
  });

  group('evaluateFormulaDetailed', () {
    final wb = build();
    test('valeur, erreur Excel et formule inexécutable', () {
      final ok = evaluateFormulaDetailed('=SUM(A1:A2)*2', wb, sheet: 'Stock');
      expect(ok.value, 20);
      expect(ok.error, isNull);
      final err = evaluateFormulaDetailed('=1/0', wb, sheet: 'Stock');
      expect(err.error, '#DIV/0!');
      final bad = evaluateFormulaDetailed('=INDIRECT("A1")', wb, sheet: 'Stock');
      expect(bad.unsupportedCode, 'FORMULA_RUNTIME_UNSUPPORTED');
      expect(bad.unsupportedReason, 'known-not-executable');
    });
    test('erreurs de syntaxe et d\'arguments', () {
      expect(evaluateFormulaDetailed('=SUM(', wb, sheet: 'Stock').unsupportedCode, 'FORMULA_RUNTIME_SYNTAX');
      expect(evaluateFormulaDetailed('=ABS()', wb, sheet: 'Stock').unsupportedCode, 'FORMULA_RUNTIME_ARGUMENTS');
    });
    test('-2^2 vaut 4 comme dans Excel ; texte et comparaisons', () {
      expect(evaluateFormulaDetailed('=-2^2', wb, sheet: 'Stock').value, 4);
      expect(evaluateFormulaDetailed('="a"&1', wb, sheet: 'Stock').value, 'a1');
      expect(evaluateFormulaDetailed('="a"="A"', wb, sheet: 'Stock').value, true);
      expect(evaluateFormulaDetailed('=0.1+0.2', wb, sheet: 'Stock').value, 0.3);
    });
    test('l\'évaluation d\'une formule isolée ne modifie pas le classeur', () {
      final before = jsonEncode(<String, Object?>{'a': wb.read('Stock', 'A1'), 'b': wb.read('Stock', 'A3')});
      evaluateFormulaDetailed('=A1+1', wb, sheet: 'Stock');
      expect(jsonEncode(<String, Object?>{'a': wb.read('Stock', 'A1'), 'b': wb.read('Stock', 'A3')}), before);
    });
  });
}
