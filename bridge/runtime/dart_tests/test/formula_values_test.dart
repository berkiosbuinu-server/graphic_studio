// Tests unitaires du modèle de valeurs et du parseur. Les valeurs attendues viennent du moteur JS de référence
// (excel_engine/src/formula-values.mjs et formula-parser.mjs).
// NB : écrits sans SDK Dart disponible dans l'environnement de rédaction — à exécuter avant de s'y fier.
import 'package:test/test.dart';

import '../../berkios_formula_parser.dart';
import '../../berkios_formula_values.dart';

void main() {
  group('numberToText (équivalent de String(Number) de JavaScript)', () {
    final expected = <double, String>{
      5: '5',
      0.8: '0.8',
      1e21: '1e+21',
      1e-7: '1e-7',
      0.00001: '0.00001',
      0.000015: '0.000015',
      123456789012: '123456789012',
      1e15: '1000000000000000',
      123456789012345680000: '123456789012346000000',
      -0.5: '-0.5',
      0.1 + 0.2: '0.3',
      100: '100',
      0: '0',
    };
    expected.forEach((n, text) {
      test('$n -> $text', () => expect(numberToText(n), text));
    });
  });

  group('toNumber', () {
    test('textes numériques', () {
      expect(toNumber('5'), 5);
      expect(toNumber(' 5 '), 5);
      expect(toNumber('5.'), 5);
      expect(toNumber('.5'), 0.5);
      expect(toNumber('1e3'), 1000);
      expect(toNumber('50%'), 0.5);
      expect(toNumber('5 %'), 0.05);
    });
    test('refus : vide, texte, virgule décimale', () {
      expect(toNumber(''), same(Err.value));
      expect(toNumber('abc'), same(Err.value));
      expect(toNumber('1,5'), same(Err.value));
    });
    test('booléens, vide, entiers venus du JSON', () {
      expect(toNumber(true), 1);
      expect(toNumber(null), 0);
      expect(toNumber(7), 7.0);
      expect(toNumber(7), isA<double>());
    });
  });

  test('toBool', () {
    expect(toBool('true'), true);
    expect(toBool('FALSE'), false);
    expect(toBool('x'), same(Err.value));
    expect(toBool(0), false);
    expect(toBool(2), true);
    expect(toBool(null), false);
  });

  group('compareValues (nombres < texte < booléens, texte sans casse)', () {
    test('ordre entre types', () {
      expect(compareValues(1.0, 'a'), -1);
      expect(compareValues(true, 5.0), 1);
    });
    test('texte sans casse, accents distincts', () {
      expect(compareValues('a', 'B'), -1);
      expect(compareValues('é', 'e'), 1);
    });
    test('vide se comporte comme la valeur voisine', () {
      expect(compareValues(null, 0.0), 0);
      expect(compareValues(null, ''), 0);
      expect(compareValues(null, false), 0);
    });
    test('égalité à 15 chiffres significatifs', () => expect(compareValues(0.1 + 0.2, 0.3), 0));
  });

  group('makeCriteria', () {
    List<bool> run(Object? criterion, List<Object?> values) {
      final test = makeCriteria(criterion);
      return values.map(test).toList();
    }

    test('comparaisons numériques', () {
      expect(run('>5', <Object?>[3.0, 7.0, '7', 'a', true, null]), [false, true, false, false, false, false]);
      expect(run('=5', <Object?>[5.0, '5', 'a', true, null]), [true, true, false, false, false]);
      expect(run('<>5', <Object?>[5.0, '5', 'a', null]), [false, false, true, true]);
      expect(run('>50%', <Object?>[0.6, 0.4]), [true, false]);
    });
    test('jokers et échappement', () {
      expect(run('a*', <Object?>['abc', 'Abc', 'bac', 5.0]), [true, true, false, false]);
      expect(run('~*x', <Object?>['*x', 'ax']), [true, false]);
    });
    test('vide, booléen, texte comparé', () {
      expect(run('', <Object?>[null, '', 0.0, 'x']), [true, true, false, false]);
      expect(run('<>', <Object?>[null, '', 0.0, 'x']), [false, false, true, true]);
      expect(run('TRUE', <Object?>[true, false, 'TRUE']), [true, false, false]);
      expect(run('>=b', <Object?>['a', 'b', 'c', 5.0]), [false, true, true, false]);
    });
    test('critère nombre ou null', () {
      expect(run(5.0, <Object?>[5.0, '5', 'a']), [true, true, false]);
      expect(run(null, <Object?>[0.0, null, '']), [true, false, false]);
    });
  });

  group('adresses', () {
    test('colLetters / colNumber', () {
      expect([1, 26, 27, 702, 16384].map(colLetters).toList(), ['A', 'Z', 'AA', 'ZZ', 'XFD']);
      expect(['A', 'Z', 'AA', 'XFD'].map(colNumber).toList(), [1, 26, 27, 16384]);
    });
    test('parseCellAddress', () {
      expect(parseCellAddress('A1'), [1, 1]);
      expect(parseCellAddress(r'$B$12'), [2, 12]);
      expect(parseCellAddress('XFD1048576'), [16384, 1048576]);
      for (final bad in ['XFE1', 'A0', 'AAAA1']) {
        expect(parseCellAddress(bad), isNull, reason: bad);
      }
    });
  });

  group('parseFormula', () {
    test('-2^2 : le moins unaire est plus fort que ^ (comme Excel)', () {
      final n = parseFormula('=-2^2');
      expect(n.t, 'bin');
      expect(n.op, '^');
      expect(n.l!.t, 'un');
    });
    test('priorités : 1+2*3', () {
      final n = parseFormula('=1+2*3');
      expect(n.op, '+');
      expect(n.r!.op, '*');
    });
    test('références', () {
      final quoted = parseFormula("='Mon Classeur'!A1");
      expect([quoted.t, quoted.sheet, quoted.kind, quoted.c1, quoted.r1], ['ref', 'Mon Classeur', 'cell', 1, 1]);
      final range = parseFormula(r'=Feuil1!$A$1:B2');
      expect([range.sheet, range.kind, range.c1, range.c2, range.r1, range.r2], ['Feuil1', 'range', 1, 2, 1, 2]);
      final col = parseFormula('=A:A');
      expect([col.kind, col.c1, col.c2], ['col', 1, 1]);
      final row = parseFormula('=1:3');
      expect([row.kind, row.r1, row.r2], ['row', 1, 3]);
      final external = parseFormula('=[1]Feuil1!A1');
      expect([external.sheet, external.book], ['Feuil1', '1']);
    });
    test('constantes : matrice, erreur, texte avec guillemets doublés, arguments vides', () {
      final array = parseFormula('={1,2;3,4}');
      expect(array.t, 'array');
      expect(array.rows.length, 2);
      expect(array.rows[0].length, 2);
      expect(parseFormula('=#N/A').v, same(Err.na));
      expect(parseFormula('="a""b"').v, 'a"b');
      final sum = parseFormula('=SUM(,)');
      expect(sum.args.map((a) => a.t).toList(), ['empty', 'empty']);
    });
    test('syntaxe invalide', () {
      for (final bad in ['=1+', '=SUM(', '=A1:', '="x', '=']) {
        expect(() => parseFormula(bad), throwsA(isA<FormulaException>().having((e) => e.code, 'code', 'FORMULA_RUNTIME_SYNTAX')), reason: bad);
      }
    });
  });
}
