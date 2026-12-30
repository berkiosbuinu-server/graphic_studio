// Tests de l'hôte « Classeur Excel » Dart (v0.7.262). Lancer depuis dart_tests/ : dart pub get && dart test
// NB : écrits sans SDK Dart disponible dans l'environnement de rédaction — à exécuter avant de s'y fier.
// v0.7.263 : impression / PDF, persistance, synthèse vocale, écriture de cellule liée.
import 'dart:convert';

import 'package:test/test.dart';
import '../../berkios_excel_host.dart';

Map<String, dynamic> factureProject() => <String, dynamic>{
      'excelWorkbook': <String, dynamic>{
        'sheets': <dynamic>[
          <String, dynamic>{'name': 'ACCUEIL', 'cells': <String, dynamic>{}},
          <String, dynamic>{
            'name': 'PARAMETRE',
            'cells': <String, dynamic>{'B2': 'NOM', 'C2': 'MOT DE PASSE', 'B3': 'admin', 'C3': '1234', 'B4': 'caisse', 'C4': 'abc'},
          },
          <String, dynamic>{
            'name': 'VENTE',
            'cells': <String, dynamic>{'B9': 'NUMERO', 'C9': 'TELEPHONE', 'B10': 1, 'C10': 977084826, 'B11': 2, 'C11': 600000000, 'G6': '977084826'},
          },
        ],
      },
      'excelTables': <dynamic>[
        <String, dynamic>{'name': 'UTILISATEUR', 'sheet': 'PARAMETRE', 'ref': 'B2:C4'},
        <String, dynamic>{'name': 'VENTE', 'sheet': 'VENTE', 'ref': 'B9:C11'},
      ],
      'excelSheetStates': <String, dynamic>{'VENTE': 'veryHidden'},
    };

void main() {
  test('connexion : table-chercher puis cellule-decaler puis cellule-lire (UserForm1)', () {
    final host = createBerkiosExcelHost(factureProject())!;
    final found = host.execute('table.find', <String>['UTILISATEUR', 'NOM', 'admin']);
    expect(found, 'PARAMETRE!B3');
    final off = host.execute('cell.offset', <String>[found, '0', '1']);
    expect(off, 'PARAMETRE!C3');
    expect(host.execute('cell.read', <String>[off]), '1234');
    expect(host.execute('table.find', <String>['UTILISATEUR', 'NOM', 'inconnu']), '');
  });

  test('feuille active : cell.read sans feuille lit la feuille active', () {
    final host = createBerkiosExcelHost(factureProject())!;
    host.execute('sheet.activate', <String>['VENTE']);
    expect(host.execute('cell.read', <String>['G6']), '977084826');
    host.setActiveSheetIfExists('ACCUEIL');
    expect(host.execute('cell.read', <String>['G6']), '');
  });

  test('filtre : nombre contre texte, effacement', () {
    final host = createBerkiosExcelHost(factureProject())!;
    host.execute('table.filter', <String>['VENTE', 'TELEPHONE', '977084826']);
    expect(host.visibleRows('VENTE'), <int>[10]);
    final records = host.rangeRecords('VENTE', 'B9:C11');
    expect(records.length, 1);
    expect(records.first['NUMERO'], '1');
    host.execute('table.filter-clear', <String>['VENTE']);
    expect(host.visibleRows('VENTE'), <int>[10, 11]);
    expect(excelMatchesFilterValue('Abc', 'a*'), isTrue);
    expect(excelMatchesFilterValue('Abc', ''), isTrue);
  });

  test('table : somme, ajout de ligne, écriture, suppression de ligne', () {
    final host = createBerkiosExcelHost(factureProject())!;
    expect(host.execute('table.max', <String>['VENTE', 'NUMERO']), '2');
    final id = host.execute('table.row-add', <String>['VENTE']);
    expect(id, 'VENTE:12');
    host.execute('table.cell-write', <String>['VENTE', id, 'NUMERO', '3']);
    expect(host.execute('table.max', <String>['VENTE', 'NUMERO']), '3');
    host.execute('cell.select', <String>['VENTE!B10']);
    host.execute('row.delete', <String>['VENTE!B10']);
    expect(host.execute('table.count', <String>['VENTE', 'NUMERO']), '2');
  });

  test('tableau lié à une plage : nom du ListObject, ajout de ligne, saisie de cellule et lignes affichées (Tab ajoute une ligne)', () {
    final host = createBerkiosExcelHost(factureProject())!;
    expect(host.tableNameOfRange('VENTE', 'B9:C11'), 'VENTE');
    expect(host.tableNameOfRange('VENTE', 'B9'), 'VENTE');
    expect(host.tableNameOfRange('VENTE', 'D1:E5'), '');
    expect(host.tableNameOfRange('ACCUEIL', 'B9:C11'), '');
    final before = host.rangeRecords('VENTE', 'B9:C11').length;
    final id = host.execute('table.row-add', <String>['VENTE']);
    expect(id, 'VENTE:12');
    host.execute('table.cell-write', <String>['VENTE', id, 'NUMERO', '3']);
    host.execute('table.cell-write', <String>['VENTE', id, 'TELEPHONE', '811111111']);
    final after = host.rangeRecords('VENTE', 'B9:C11');
    expect(after.length, before + 1);
    expect(after.last['id'], 'VENTE:12');
    expect(after.last['NUMERO'], '3');
    expect(after.last['TELEPHONE'], '811111111');
  });

  test('actions inconnues et impression : erreur explicite', () {
    final host = createBerkiosExcelHost(factureProject())!;
    expect(() => host.execute('nope', <String>[]), throwsA(isA<ExcelHostError>()));
    expect(() => host.execute('sheet.print', <String>[]), throwsA(isA<ExcelHostError>()));
    expect(() => host.execute('sheet.activate', <String>['Absente']), throwsA(isA<ExcelHostError>()));
  });

  group('v0.7.263', () {
    Map<String, dynamic> facturePrintProject() => <String, dynamic>{
          'excelWorkbook': <String, dynamic>{
            'sheets': <dynamic>[
              <String, dynamic>{
                'name': 'FACTURE',
                'range': 'E2:G4',
                'cells': <String, dynamic>{
                  'E2': 'Facture',
                  'E3': 'Qté',
                  'G3': 5,
                  'G4': <String, dynamic>{
                    'value': <String, dynamic>{'formula': '=G3*2', 'calculatedValue': 10},
                  },
                },
                'merges': <dynamic>['E2:G2'],
                'columns': <dynamic>[
                  <String, dynamic>{'index': 5, 'width': 20},
                  <String, dynamic>{'index': 6, 'hidden': true},
                ],
                'rows': <dynamic>[
                  <String, dynamic>{'index': 2, 'height': 30},
                ],
                'print': <String, dynamic>{'areas': <dynamic>[r'$E$2:$G$4'], 'orientation': 'landscape', 'paperSize': 9},
                'styles': <String, dynamic>{
                  'E2': <String, dynamic>{'b': true, 'h': 'center', 'f': 'FFFF00', 'bd': true},
                },
              },
            ],
          },
        };

    test('impression : zone d\'impression, fusion, colonne masquée, styles et nom du PDF', () {
      final host = createBerkiosExcelHost(facturePrintProject(), activeSheet: 'FACTURE')!;
      final job = host.printJob(file: r'C:\Dossier\Facture N°5.pdf');
      expect(job.area, 'E2:G4');
      expect(job.orientation, 'landscape');
      expect(job.paperSize, 9);
      expect(job.fileName, 'Facture N°5.pdf');
      expect(job.colWidths.length, 3);
      expect(job.colWidths[0], closeTo(108.75, 0.01));
      expect(job.colWidths[1], 0);
      expect(job.rowHeights, <double>[30, 15, 15]);
      expect(job.cells.map((c) => c.text).toList(), <String>['Facture', 'Qté', '5', '10']);
      final title = job.cells.first;
      expect(title.colSpan, 3);
      expect(title.bold, isTrue);
      expect(title.align, 'center');
      expect(title.fill, 0xFFFF00);
      expect(title.border, isTrue);
      expect(job.cells[2].align, 'right');
      expect(host.printJob().fileName, 'FACTURE.pdf');
      expect(host.printJob(file: 'abc').fileName, 'abc.pdf');
    });

    test('impression : sheet.print et sheet.export-pdf transmettent le travail à l\'application', () {
      final host = createBerkiosExcelHost(facturePrintProject(), activeSheet: 'FACTURE')!;
      final printed = <SheetPrintJob>[];
      final exported = <SheetPrintJob>[];
      host.printSheet = printed.add;
      host.exportPdf = exported.add;
      host.execute('sheet.print', <String>[]);
      host.execute('sheet.export-pdf', <String>['Facture 5']);
      expect(printed.single.area, 'E2:G4');
      expect(exported.single.fileName, 'Facture 5.pdf');
    });

    test('impression : feuille vide -> erreur explicite', () {
      final host = createBerkiosExcelHost(factureProject())!;
      expect(() => host.printJob(), throwsA(isA<ExcelHostError>()));
    });

    test('writeCell : saisie liée écrite dans la cellule, formules recalculées, saisie vide = cellule vidée', () {
      final host = createBerkiosExcelHost(facturePrintProject(), activeSheet: 'FACTURE')!;
      var changes = 0;
      host.onChange = () => changes++;
      host.writeCell('FACTURE', 'G3', '7');
      expect(host.execute('cell.read', <String>['FACTURE!G4']), '14');
      expect(changes, 1);
      host.writeCell('', 'E3', 'Quantité');
      expect(host.cellText('FACTURE', 'E3'), 'Quantité');
      host.writeCell('FACTURE', 'E3', '');
      expect(host.cellText('FACTURE', 'E3'), '');
      expect(() => host.writeCell('Absente', 'A1', 'x'), throwsA(isA<ExcelHostError>()));
      expect(() => host.writeCell('FACTURE', 'pas une cellule', 'x'), throwsA(isA<ExcelHostError>()));
    });

    test('dire : le texte est transmis à la synthèse vocale', () {
      final host = createBerkiosExcelHost(facturePrintProject())!;
      final said = <String>[];
      host.speak = said.add;
      host.execute('app.speak', <String>['Bonjour']);
      host.execute('app.speak', <String>['']);
      expect(said, <String>['Bonjour']);
      expect(host.spoken, <String>['Bonjour', '']);
    });

    test('persistance : exportState / restoreState rejoue cellules, lignes de tableau et état des feuilles', () {
      final a = createBerkiosExcelHost(factureProject())!;
      a.execute('cell.write', <String>['VENTE!G6', '600']);
      final id = a.execute('table.row-add', <String>['VENTE']);
      a.execute('table.cell-write', <String>['VENTE', id, 'NUMERO', '3']);
      a.execute('sheet.visibility', <String>['VENTE', 'visible']);
      final json = a.exportState();

      final b = createBerkiosExcelHost(factureProject())!;
      expect(b.execute('table.count', <String>['VENTE', 'NUMERO']), '2');
      expect(b.restoreState(json), isTrue);
      expect(b.execute('cell.read', <String>['VENTE!G6']), '600');
      expect(b.execute('table.max', <String>['VENTE', 'NUMERO']), '3');
      expect(b.execute('table.count', <String>['VENTE', 'NUMERO']), '3');
      expect(b.sheetStates['VENTE'], 'visible');

      // Classeur différent (application régénérée) : l'ancien état est ignoré, rien ne change.
      final other = factureProject();
      ((((other['excelWorkbook'] as Map)['sheets'] as List)[1] as Map)['cells'] as Map)['B3'] = 'root';
      final c = createBerkiosExcelHost(other)!;
      expect(c.restoreState(json), isFalse);
      expect(c.execute('cell.read', <String>['PARAMETRE!B3']), 'root');
      expect(c.restoreState('pas du json'), isFalse);
    });

    test('persistance : formule restaurée puis recalculée', () {
      final a = createBerkiosExcelHost(facturePrintProject(), activeSheet: 'FACTURE')!;
      a.writeCell('FACTURE', 'G3', '8');
      final json = a.exportState();
      final b = createBerkiosExcelHost(facturePrintProject(), activeSheet: 'FACTURE')!;
      expect(b.restoreState(json), isTrue);
      expect(b.cellText('FACTURE', 'G3'), '8');
      expect(b.cellText('FACTURE', 'G4'), '16');
    });

    test('sauvegarde : écriture différée après modification, immédiate à classeur-enregistrer, erreur signalée', () async {
      final host = createBerkiosExcelHost(factureProject())!;
      final saved = <String>[];
      host.saveSink = (json) async {
        saved.add(json);
      };
      host.autosaveDelay = const Duration(milliseconds: 20);
      host.execute('cell.write', <String>['VENTE!G6', '1']);
      expect(saved, isEmpty);
      await Future<void>.delayed(const Duration(milliseconds: 120));
      expect(saved.length, 1);

      host.execute('cell.write', <String>['VENTE!G6', '2']);
      host.execute('workbook.save', <String>[]);
      await host.flushSave();
      expect(saved.length, 2);
      final state = jsonDecode(saved.last) as Map<String, dynamic>;
      expect(((state['sheets'] as Map)['VENTE'] as Map)['G6'], <String, dynamic>{'v': 2});

      await host.flushSave();
      expect(saved.length, 2, reason: 'rien à écrire : pas de sauvegarde inutile');

      Object? seen;
      host.saveSink = (json) async {
        throw StateError('disque plein');
      };
      host.saveError = (e) => seen = e;
      host.execute('workbook.save', <String>[]);
      await host.flushSave();
      expect(seen, isA<StateError>());
    });
  });

  // v0.7.286 : enregistrements d'une feuille (mêmes scénarios que excel_engine/tests/sheet-records-crud.test.mjs ; valeurs confrontées à l'hôte JS).
  test('enregistrements : chercher (doublon), prochaine ligne, ajouter, étendre le tableau', () {
    final host = createBerkiosExcelHost(factureProject())!;
    expect(host.execute('record.find', <String>['PARAMETRE', 'NOM', 'admin']), '3');
    expect(host.execute('record.find', <String>['PARAMETRE', 'nom', ' CAISSE ']), '4');
    expect(host.execute('record.find', <String>['PARAMETRE', 'NOM', 'inconnu']), '');
    expect(host.execute('record.next', <String>['PARAMETRE']), '5');
    expect(host.execute('record.count', <String>['PARAMETRE']), '2');
    expect(host.execute('record.add', <String>['PARAMETRE', 'NOM', 'paul', 'MOT DE PASSE', '9']), '5');
    expect(host.execute('cell.read', <String>['PARAMETRE!C5']), '9');
    expect(host.execute('record.next', <String>['PARAMETRE']), '6');
    expect(host.execute('table.count', <String>['UTILISATEUR', 'NOM']), '0'); // NOM est du texte ; le tableau couvre désormais B2:C5
    expect(host.execute('record.count', <String>['PARAMETRE']), '3');
  });

  test('enregistrements : ajouter-unique refuse un doublon, ligne vide et colonne inconnue refusées', () {
    final host = createBerkiosExcelHost(factureProject())!;
    expect(() => host.execute('record.add-unique', <String>['PARAMETRE', 'NOM', 'ADMIN', 'MOT DE PASSE', 'x']), throwsA(isA<ExcelHostError>()));
    expect(() => host.execute('record.add', <String>['PARAMETRE', 'NOM', '  ']), throwsA(isA<ExcelHostError>()));
    expect(() => host.execute('record.add', <String>['PARAMETRE', 'EMAIL', 'a@b.c']), throwsA(isA<ExcelHostError>()));
    expect(host.execute('record.count', <String>['PARAMETRE']), '2');
  });

  test('enregistrements : modifier puis supprimer (les lignes du dessous remontent)', () {
    final host = createBerkiosExcelHost(factureProject())!;
    host.execute('record.update', <String>['PARAMETRE', '4', 'MOT DE PASSE', 'nouveau']);
    expect(host.execute('cell.read', <String>['PARAMETRE!C4']), 'nouveau');
    host.execute('record.delete', <String>['PARAMETRE', '3']);
    expect(host.execute('cell.read', <String>['PARAMETRE!B3']), 'caisse');
    expect(host.execute('record.count', <String>['PARAMETRE']), '1');
  });
}
