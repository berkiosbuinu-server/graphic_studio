// BERKIOS — moteur de formules Dart, étape 2 : modèle de valeurs.
// Port de excel_engine/src/formula-values.mjs (même structure, mêmes règles). Dart pur, sans Flutter.
//
// Valeurs d'une cellule : null (vide), double, String, bool, FormulaError, RangeValue.
// Les nombres sont toujours des double (comme en JavaScript) : un int venu du JSON est converti à l'entrée.
// Non porté à ce palier : dates (système 1900), classeurs liés.

import 'dart:math' as math;

/// Valeur d'erreur Excel (#DIV/0!, #N/A…). C'est une valeur, pas une exception.
class FormulaError {
  final String code;
  const FormulaError._(this.code);
  @override
  String toString() => code;
}

class Err {
  static const FormulaError nullErr = FormulaError._('#NULL!');
  static const FormulaError div0 = FormulaError._('#DIV/0!');
  static const FormulaError value = FormulaError._('#VALUE!');
  static const FormulaError ref = FormulaError._('#REF!');
  static const FormulaError name = FormulaError._('#NAME?');
  static const FormulaError number = FormulaError._('#NUM!');
  static const FormulaError na = FormulaError._('#N/A');
  static const List<FormulaError> all = <FormulaError>[nullErr, div0, value, ref, name, number, na];
}

FormulaError? errorFromCode(String code) {
  final upper = code.toUpperCase();
  for (final e in Err.all) {
    if (e.code == upper) return e;
  }
  return null;
}

bool isError(Object? v) => v is FormulaError;

/// Erreur d'évaluation qui n'est PAS une valeur Excel : la formule est « à revoir ».
/// `code` : FORMULA_RUNTIME_UNSUPPORTED, _SYNTAX, _ARGUMENTS, _DEPENDENCY, FORMULA_CIRCULAR_REFERENCE, _INTERNAL.
class FormulaException implements Exception {
  final String code;
  final String message;
  final String? reason;
  final String? function;
  const FormulaException(this.code, this.message, {this.reason, this.function});
  @override
  String toString() => '$code: $message';
}

FormulaException formulaUnsupported(String message, {String? reason, String? function}) =>
    FormulaException('FORMULA_RUNTIME_UNSUPPORTED', message, reason: reason, function: function);
FormulaException formulaSyntax(String message) => FormulaException('FORMULA_RUNTIME_SYNTAX', message);
FormulaException formulaArguments(String message) => FormulaException('FORMULA_RUNTIME_ARGUMENTS', message);
FormulaException formulaCircular(String message) => FormulaException('FORMULA_CIRCULAR_REFERENCE', message);
FormulaException formulaDependency(String message) => FormulaException('FORMULA_RUNTIME_DEPENDENCY', message);

/// Informations annexes d'une plage (lignes masquées/filtrées, cellules SUBTOTAL) pour SUBTOTAL.
class RangeMeta {
  final List<List<bool>>? nested;
  final List<bool>? rowHidden;
  final List<bool>? rowFiltered;
  const RangeMeta({this.nested, this.rowHidden, this.rowFiltered});

  bool hidden(int r) => rowHidden != null && r < rowHidden!.length && rowHidden![r];
  bool filtered(int r) => rowFiltered != null && r < rowFiltered!.length && rowFiltered![r];
  bool isNested(int r, int c) => nested != null && r < nested!.length && c < nested![r].length && nested![r][c];
}

/// Plage rectangulaire de valeurs. Sert aussi de tableau matriciel.
class RangeValue {
  final List<List<Object?>> rows;
  final int rowCount;
  final int colCount;
  final RangeMeta meta;
  RangeValue(List<List<Object?>> rows, {RangeMeta? meta})
      : rows = rows,
        rowCount = rows.length,
        colCount = rows.isEmpty ? 0 : rows[0].length,
        meta = meta ?? const RangeMeta();

  int get size => rowCount * colCount;
  Object? get(int r, int c) => (r < 0 || r >= rowCount || c < 0 || c >= colCount) ? null : rows[r][c];
  List<Object?> flat() => <Object?>[for (final row in rows) ...row];
}

bool isRange(Object? v) => v is RangeValue;

RangeValue asRange(Object? v) => v is RangeValue ? v : RangeValue(<List<Object?>>[<Object?>[v]]);

/// Contexte scalaire : une plage d'une seule cellule se réduit à sa valeur.
Object? scalar(Object? v) {
  if (v is! RangeValue) return v;
  if (v.size == 1) return v.rows[0][0];
  throw formulaUnsupported('Résultat matriciel (déversement ou intersection implicite) non pris en charge.', reason: 'array-result');
}

/// Première valeur d'erreur d'une liste, ou null.
FormulaError? firstError(Iterable<Object?> values) {
  for (final v in values) {
    if (v is FormulaError) return v;
  }
  return null;
}

// ── conversions ──────────────────────────────────────────────────────────────

final RegExp _numericString = RegExp(r'^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?\s*%?\s*$');

/// double.parse n'accepte pas « 5. » ni « 5.e3 » (JavaScript oui) : on complète la partie décimale.
double parseDouble(String text) {
  final t = text.trim().replaceAllMapped(RegExp(r'\.(?=[eE]|$)'), (m) => '.0');
  return double.parse(t);
}

/// Arrondit à 15 chiffres significatifs, comme l'affichage et les comparaisons d'Excel.
double norm(double n) => n.isFinite ? double.parse(n.toStringAsPrecision(15)) : n;

/// Convertit en nombre : retourne un double ou une FormulaError.
Object toNumber(Object? v) {
  if (v is FormulaError) return v;
  if (v is num) return v.toDouble();
  if (v == null) return 0.0;
  if (v is bool) return v ? 1.0 : 0.0;
  if (v is String) {
    if (v.isEmpty) return Err.value;
    if (!_numericString.hasMatch(v)) return Err.value;
    final t = v.trim();
    return t.endsWith('%') ? parseDouble(t.substring(0, t.length - 1)) / 100 : parseDouble(t);
  }
  return Err.value;
}

/// Convertit en texte (les erreurs doivent être traitées avant).
String textOf(Object? v) {
  if (v == null) return '';
  if (v is bool) return v ? 'TRUE' : 'FALSE';
  if (v is num) return numberToText(v.toDouble());
  return v.toString();
}

/// Équivalent de String(Number) de JavaScript pour un nombre déjà normalisé.
String numberToText(double n) {
  final x = norm(n);
  if (x == 0) return '0';
  if (!x.isFinite) return x.toString();
  final s = x.toString();
  // Entier sous 1e21 : Dart écrit « 123456789012346000000.0 » avec les mêmes chiffres que JavaScript (pas l'expansion exacte du double).
  if (x == x.truncateToDouble() && x.abs() < 1e21) return s.endsWith('.0') ? s.substring(0, s.length - 2) : s;
  if (x.abs() >= 1e-6 && s.contains('e-')) return _expandNegativeExponent(s);
  return s;
}

/// Dart écrit 1e-5 là où JavaScript écrit 0.00001 (JavaScript n'utilise l'exposant qu'en dessous de 1e-6).
String _expandNegativeExponent(String s) {
  final negative = s.startsWith('-');
  final body = negative ? s.substring(1) : s;
  final parts = body.split('e-');
  final exp = int.parse(parts[1]);
  final digits = parts[0].replaceFirst('.', '');
  final text = '0.${'0' * (exp - 1)}$digits';
  return negative ? '-$text' : text;
}

/// Convertit en booléen : retourne un bool ou une FormulaError.
Object toBool(Object? v) {
  if (v is FormulaError) return v;
  if (v is bool) return v;
  if (v is num) return v != 0;
  if (v == null) return false;
  if (v is String) {
    final l = v.toLowerCase();
    if (l == 'true') return true;
    if (l == 'false') return false;
  }
  return Err.value;
}

int _rank(Object? v) => v is num ? 0 : v is String ? 1 : v is bool ? 2 : -1;

/// Ordre de comparaison Excel : nombres < texte < booléens ; texte insensible à la casse.
int compareValues(Object? a, Object? b) {
  if (a == null) a = b is String ? '' : b is bool ? false : 0.0;
  if (b == null) b = a is String ? '' : a is bool ? false : 0.0;
  final ra = _rank(a);
  final rb = _rank(b);
  if (ra != rb) return ra < rb ? -1 : 1;
  if (ra == 1) {
    final x = (a as String).toLowerCase();
    final y = (b as String).toLowerCase();
    return x == y ? 0 : (x.compareTo(y) < 0 ? -1 : 1);
  }
  if (ra == 0) {
    final x = norm((a as num).toDouble());
    final y = norm((b as num).toDouble());
    return x < y ? -1 : (x > y ? 1 : 0);
  }
  return a == b ? 0 : (a == true ? 1 : -1);
}

// ── critères (SUMIF, COUNTIF…) ───────────────────────────────────────────────

RegExp wildcardRegExp(String pattern) {
  final out = StringBuffer();
  for (var i = 0; i < pattern.length; i++) {
    final ch = pattern[i];
    if (ch == '~' && i + 1 < pattern.length) {
      i++;
      out.write(RegExp.escape(pattern[i]));
      continue;
    }
    if (ch == '*') {
      out.write(r'[\s\S]*');
    } else if (ch == '?') {
      out.write(r'[\s\S]');
    } else {
      out.write(RegExp.escape(ch));
    }
  }
  return RegExp('^${out.toString()}\$', caseSensitive: false);
}

bool _isBlank(Object? v) => v == null || v == '';

double? _numericOf(Object? v) {
  if (v is num) return v.toDouble();
  if (v is String && _numericString.hasMatch(v)) {
    final t = v.trim();
    return t.endsWith('%') ? parseDouble(t.substring(0, t.length - 1)) / 100 : parseDouble(t);
  }
  return null;
}

final RegExp _criteriaSplit = RegExp(r'^(>=|<=|<>|>|<|=)?([\s\S]*)$');
final RegExp _errorOperand = RegExp(r'^#(N/A|DIV/0!|VALUE!|REF!|NAME\?|NUM!|NULL!)$', caseSensitive: false);

/// Construit le prédicat d'un critère Excel : 5, ">=10", "<>fin", "a*", "" …
bool Function(Object?) makeCriteria(Object? criterion) {
  if (criterion is FormulaError) return (v) => v is FormulaError && v.code == criterion.code;
  if (criterion is bool) return (v) => v is bool && v == criterion;
  if (criterion is num) {
    final want = norm(criterion.toDouble());
    return (v) {
      final n = _numericOf(v);
      return n != null && v is! bool && norm(n) == want;
    };
  }
  if (criterion == null) return (v) => v is num && v == 0;
  final text = criterion.toString();
  final m = _criteriaSplit.firstMatch(text)!;
  final op = m.group(1) ?? '=';
  final operand = m.group(2) ?? '';
  if (operand.isEmpty) {
    if (op == '=') return (v) => _isBlank(v);
    if (op == '<>') return (v) => !_isBlank(v);
    return (v) => false;
  }
  final lowerOperand = operand.toLowerCase();
  if ((lowerOperand == 'true' || lowerOperand == 'false') && (op == '=' || op == '<>')) {
    final want = lowerOperand == 'true';
    return op == '=' ? (v) => v is bool && v == want : (v) => !(v is bool && v == want);
  }
  if (_errorOperand.hasMatch(operand)) {
    final code = operand.toUpperCase();
    return op == '<>' ? (v) => !(v is FormulaError && v.code == code) : (v) => v is FormulaError && v.code == code;
  }
  final target = _numericString.hasMatch(operand) ? _numericOf(operand) : null;
  if (target != null) {
    final wanted = norm(target);
    final textual = op == '=' || op == '<>'; // seule l'égalité rapproche un texte numérique ("5") d'un nombre
    return (v) {
      final double? n = v is bool ? null : (textual ? _numericOf(v) : (v is num ? v.toDouble() : null));
      if (n == null) return op == '<>'; // le texte non numérique est « différent » d'un nombre
      final a = norm(n);
      switch (op) {
        case '=':
          return a == wanted;
        case '<>':
          return a != wanted;
        case '>':
          return a > wanted;
        case '<':
          return a < wanted;
        case '>=':
          return a >= wanted;
        default:
          return a <= wanted;
      }
    };
  }
  if (op == '=' || op == '<>') {
    final re = wildcardRegExp(operand);
    return op == '=' ? (v) => v is String && re.hasMatch(v) : (v) => !(v is String && re.hasMatch(v));
  }
  final lowered = operand.toLowerCase();
  return (v) {
    if (v is! String) return false;
    final s = v.toLowerCase();
    final c = s == lowered ? 0 : (s.compareTo(lowered) < 0 ? -1 : 1);
    switch (op) {
      case '>':
        return c > 0;
      case '<':
        return c < 0;
      case '>=':
        return c >= 0;
      default:
        return c <= 0;
    }
  };
}

/// Utilitaire partagé : arrondi demi éloigné de zéro insensible aux erreurs binaires (1.005 -> 1.01).
double roundTo(double x, double digits, String mode) {
  final p = math.pow(10, digits).toDouble();
  final scaled = double.parse((x.abs() * p).toStringAsPrecision(15));
  final double r = mode == 'up' ? scaled.ceilToDouble() : mode == 'down' ? scaled.floorToDouble() : (scaled + 0.5).floorToDouble();
  return x.sign * norm(r / p);
}
