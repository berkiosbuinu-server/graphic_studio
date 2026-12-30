// Tests du magasin de cellules (étape 1). Lancer depuis ce dossier : dart pub get && dart test
// NB : écrits sans SDK Dart disponible dans l'environnement de rédaction — à exécuter avant de s'y fier.
import 'dart:convert';
import 'package:test/test.dart';
import '../../berkios_workbook.dart';

Map<String, dynamic> sample() => <String, dynamic>{
      'sheets': <dynamic>[
        <String, dynamic>{
          'name': 'Stock',
          'cells': <String, dynamic>{
            'A1': 7,
            'A2': 'Stylo',
            'A3': 1.5,
            'B1': <String, dynamic>{'value': <String, dynamic>{'value': 14, 'formula': '=A1*2'}},
            'B2': <String, dynamic>{'value': <String, dynamic>{'value': 1, 'formula': '=A1', 'calculatedValue': 7}},
          },
        },
        <String, dynamic>{'name': 'Autre', 'cells': <String, dynamic>{'A1': 'x'}},
      ],
    };

void main() {
  group('CellRef.parseStoreKey (même règle que parseCellStoreKey côté JS)', () {
    test('clé valide', () {
      final r = CellRef.parseStoreKey('excel:Stock!A1');
      expect(r, isNotNull);
      expect(r!.sheet, 'Stock');
      expect(r.address, 'A1');
      expect(r.storeKey, 'excel:Stock!A1');
    });
    test('feuille avec espaces', () => expect(CellRef.parseStoreKey('excel:Mon Classeur!B12')!.sheet, 'Mon Classeur'));
    test('refus : minuscules, ligne 0, plage, préfixe absent', () {
      for (final k in ['excel:Stock!a1', 'excel:Stock!A0', 'excel:Stock!A1:B2', 'Stock!A1', 'excel:!A1', 'excel:Stock!A01']) {
        expect(CellRef.parseStoreKey(k), isNull, reason: k);
      }
    });
  });

  group('chargement', () {
    test('valeurs initiales du classeur importé', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      expect(wb.sheetOrder, ['Stock', 'Autre']);
      expect(wb.read('Stock', 'A1'), 7);
      expect(wb.read('Stock', 'A2'), 'Stylo');
      expect(wb.read('Stock', 'A3'), 1.5);
      expect(wb.read('Stock', 'Z9'), isNull);
      expect(wb.read('Inconnue', 'A1'), isNull);
    });
    test('formule : dernière valeur conservée, calculatedValue prioritaire', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      expect(wb.cell('Stock', 'B1')!.formula, '=A1*2');
      expect(wb.read('Stock', 'B1'), 14);
      expect(wb.read('Stock', 'B2'), 7);
      expect(wb.cell('Stock', 'B1')!.stale, isFalse);
    });
    test('JSON absent ou invalide -> classeur vide, sans exception', () {
      for (final j in [null, 'x', 3, <String, dynamic>{}, <String, dynamic>{'sheets': 'x'}]) {
        expect(BerkiosWorkbook.fromJson(j).isEmpty, isTrue);
      }
    });
    test('adresse en minuscules dans le JSON normalisée', () {
      final wb = BerkiosWorkbook.fromJson(<String, dynamic>{'sheets': [<String, dynamic>{'name': 'S', 'cells': <String, dynamic>{'a1': 5}}]});
      expect(wb.read('S', 'A1'), 5);
    });
  });

  group('écriture', () {
    test('write modifie la cellule et notifie', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      final seen = <CellChange>[];
      wb.addListener(seen.add);
      expect(wb.write('Stock', 'A1', 10), isTrue);
      expect(wb.read('Stock', 'A1'), 10);
      expect(seen.length, 1);
      expect(seen.single.ref.overlayKey, 'Stock!A1');
      expect(seen.single.oldValue, 7);
      expect(seen.single.newValue, 10);
    });
    test('feuille inconnue : refus, rien n\'est créé', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      expect(wb.write('Nouvelle', 'A1', 1), isFalse);
      expect(wb.hasSheet('Nouvelle'), isFalse);
      expect(wb.hasUserEdits, isFalse);
    });
    test('une chaîne reste une chaîne (parité avec le Studio)', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      wb.write('Stock', 'A1', '10');
      expect(wb.read('Stock', 'A1'), '10');
    });
    test('écrire dans une cellule à formule remplace la formule', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      wb.write('Stock', 'B1', 99);
      expect(wb.cell('Stock', 'B1')!.isFormula, isFalse);
      expect(wb.read('Stock', 'B1'), 99);
    });
    test('« =… » enregistre une formule non recalculée (stale), valeur précédente conservée', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      wb.write('Stock', 'A3', '=A1+1');
      expect(wb.cell('Stock', 'A3')!.formula, '=A1+1');
      expect(wb.cell('Stock', 'A3')!.stale, isTrue);
      expect(wb.read('Stock', 'A3'), 1.5);
    });
    test('toute écriture marque les formules stale (pas de moteur à l\'étape 1)', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      wb.write('Stock', 'A1', 10);
      expect(wb.staleFormulaCells().map((r) => r.overlayKey).toSet(), {'Stock!B1', 'Stock!B2'});
      expect(wb.read('Stock', 'B1'), 14, reason: 'ancienne valeur : non recalculée');
    });
  });

  group('persistance (overlay)', () {
    test('aller-retour des modifications sur un classeur neuf', () {
      final a = BerkiosWorkbook.fromJson(sample());
      a.write('Stock', 'A1', 10);
      a.write('Autre', 'A1', 'y');
      a.write('Stock', 'A3', '=A1+1');
      final b = BerkiosWorkbook.fromJson(sample());
      expect(b.applyOverlayJson(a.overlayToJson()), isEmpty);
      expect(b.read('Stock', 'A1'), 10);
      expect(b.read('Autre', 'A1'), 'y');
      expect(b.cell('Stock', 'A3')!.formula, '=A1+1');
      expect(b.hasUserEdits, isTrue);
    });
    test('seules les modifications sont enregistrées', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      expect(wb.hasUserEdits, isFalse);
      wb.write('Stock', 'A1', 8);
      final cells = (jsonDecode(wb.overlayToJson()) as Map)['cells'] as Map;
      expect(cells.keys, ['Stock!A1']);
    });
    test('feuille disparue : ignorée et signalée, rien de recréé', () {
      final json = jsonEncode({'version': 1, 'cells': {'Fantome!A1': {'v': 1}, 'Stock!A1': {'v': 3}}});
      final wb = BerkiosWorkbook.fromJson(sample());
      expect(wb.applyOverlayJson(json), ['Fantome!A1']);
      expect(wb.hasSheet('Fantome'), isFalse);
      expect(wb.read('Stock', 'A1'), 3);
    });
    test('fichier corrompu ou de version inconnue : classeur inchangé', () {
      final wb = BerkiosWorkbook.fromJson(sample());
      expect(wb.applyOverlayJson('pas du json'), isNotEmpty);
      expect(wb.applyOverlayJson(jsonEncode({'version': 2, 'cells': {}})), isNotEmpty);
      expect(wb.read('Stock', 'A1'), 7);
    });
    test('rechargement sans notification', () {
      final a = BerkiosWorkbook.fromJson(sample())..write('Stock', 'A1', 10);
      final b = BerkiosWorkbook.fromJson(sample());
      var calls = 0;
      b.addListener((_) => calls++);
      b.applyOverlayJson(a.overlayToJson());
      expect(calls, 0);
    });
    test('keepExisting : une écriture déjà faite en mémoire l\'emporte sur le fichier', () {
      final saved = BerkiosWorkbook.fromJson(sample())..write('Stock', 'A1', 10);
      final wb = BerkiosWorkbook.fromJson(sample())..write('Stock', 'A1', 20);
      wb.applyOverlayJson(saved.overlayToJson(), keepExisting: true);
      expect(wb.read('Stock', 'A1'), 20);
    });
  });

  group('displayValue (rendu de « lire »)', () {
    test('entiers sans « .0 », décimaux et textes inchangés', () {
      expect(BerkiosWorkbook.displayValue(7), '7');
      expect(BerkiosWorkbook.displayValue(10.0), '10');
      expect(BerkiosWorkbook.displayValue(1.5), '1.5');
      expect(BerkiosWorkbook.displayValue('Stylo'), 'Stylo');
      expect(BerkiosWorkbook.displayValue(true), 'true');
      expect(BerkiosWorkbook.displayValue(null), '');
    });
  });
}
