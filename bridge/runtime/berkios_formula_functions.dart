// BERKIOS — moteur de formules Dart, étape 2 : registre de fonctions.
// Port de excel_engine/src/function-registry.mjs, par paliers.
//
//   Palier 1 : mathématiques, agrégats conditionnels (SUMIF…, SUBTOTAL), logique.
//   Palier 2 : recherche (MATCH, INDEX, VLOOKUP, HLOOKUP, XLOOKUP, ROWS, COLUMNS).
//   Palier 3 (à venir) : texte.   Palier 4 (à venir) : dates et heures (système 1900).
//
// Une fonction non encore portée est signalée « non prise en charge » (jamais devinée) ; le test de conformité
// Dart ignore les cas golden qui en utilisent une, et les compte comme « en attente ».

import 'dart:math' as math;

import 'berkios_formula_values.dart';

const int kMaxArgs = 1 << 30;

class EvalContext {
  final DateTime Function() now;
  const EvalContext(this.now);
}

typedef EagerImpl = Object? Function(List<Object?> args, EvalContext ctx);
typedef LazyImpl = Object? Function(List<Object? Function()> thunks, EvalContext ctx);

class FunctionSpec {
  final String excel;
  final String fr;
  final String category;
  final int min;
  final int max;
  final bool lazy;
  final bool allRanges; // ranges: '*' côté JS : tous les arguments sont reçus bruts (plages incluses)
  final bool rawErrors; // la fonction reçoit les erreurs au lieu de les propager
  final Set<int> rangeArgs; // arguments reçus bruts
  final EagerImpl? impl;
  final LazyImpl? lazyImpl;
  const FunctionSpec(this.excel, this.fr, this.category,
      {required this.min,
      required this.max,
      this.lazy = false,
      this.allRanges = false,
      this.rawErrors = false,
      this.rangeArgs = const <int>{},
      this.impl,
      this.lazyImpl});

  bool isRaw(int i) => allRanges || rangeArgs.contains(i);
}

final Map<String, FunctionSpec> _functions = <String, FunctionSpec>{};
bool _registered = false;

void _ensureRegistered() {
  if (_registered) return;
  _registered = true;
  _registerMath();
  _registerConditional();
  _registerLogic();
  _registerLookup();
}

FunctionSpec? getFunction(String name) {
  _ensureRegistered();
  return _functions[name.toUpperCase()];
}

/// Noms Excel des fonctions exécutables, triés.
List<String> executableFunctionNames() {
  _ensureRegistered();
  final names = _functions.keys.toList();
  names.sort();
  return names;
}

/// Fonctions Excel connues mais volontairement non exécutables : toujours signalées, jamais devinées.
const Map<String, String> knownUnsupported = <String, String>{
  'FILTER': 'tableaux dynamiques (déversement)',
  'SORT': 'tableaux dynamiques (déversement)',
  'SORTBY': 'tableaux dynamiques (déversement)',
  'UNIQUE': 'tableaux dynamiques (déversement)',
  'SEQUENCE': 'tableaux dynamiques (déversement)',
  'TEXTSPLIT': 'tableaux dynamiques (déversement)',
  'LET': 'noms locaux de formule',
  'LAMBDA': 'fonctions anonymes',
  'MAP': 'fonctions anonymes',
  'REDUCE': 'fonctions anonymes',
  'INDIRECT': 'référence construite dynamiquement (dépendances non analysables)',
  'OFFSET': 'référence construite dynamiquement (dépendances non analysables)',
  'RAND': 'résultat non déterministe',
  'RANDBETWEEN': 'résultat non déterministe',
  'XMATCH': 'non encore implémentée',
  'ROW': 'dépend de la position de la cellule',
  'COLUMN': 'dépend de la position de la cellule',
  'CELL': 'dépend du contexte Excel',
  'HYPERLINK': 'effet de bord',
  'WEBSERVICE': 'accès réseau',
  'DATEDIF': 'non encore implémentée',
  'LOOKUP': 'non encore implémentée',
};

void _def(String excel, String fr, String category, EagerImpl impl,
    {int min = 0, int max = kMaxArgs, bool allRanges = false, Set<int> ranges = const <int>{}, bool rawErrors = false}) {
  _functions[excel] = FunctionSpec(excel, fr, category,
      min: min, max: max, allRanges: allRanges, rangeArgs: ranges, rawErrors: rawErrors, impl: impl);
}

void _defLazy(String excel, String fr, String category, LazyImpl impl, {int min = 0, int max = kMaxArgs}) {
  _functions[excel] = FunctionSpec(excel, fr, category, min: min, max: max, lazy: true, lazyImpl: impl);
}

// ── utilitaires ──────────────────────────────────────────────────────────────

double _d(Object n) => n as double;

double _sum(List<double> xs) => norm(xs.fold<double>(0.0, (a, b) => a + b));

/// Rassemble les nombres des arguments (plages : nombres seuls ; scalaires : coercition stricte).
/// Retourne une List<double> ou une FormulaError.
Object collectNumbers(List<Object?> args, {bool ignoreNested = false, bool ignoreHidden = false, bool filteredOut = false}) {
  final out = <double>[];
  for (final a in args) {
    if (a is RangeValue) {
      for (var r = 0; r < a.rowCount; r++) {
        if ((ignoreHidden && a.meta.hidden(r)) || (filteredOut && a.meta.filtered(r))) continue;
        for (var c = 0; c < a.colCount; c++) {
          if (ignoreNested && a.meta.isNested(r, c)) continue;
          final v = a.rows[r][c];
          if (v is FormulaError) return v;
          if (v is num) out.add(v.toDouble());
        }
      }
    } else {
      if (a is FormulaError) return a;
      if (a == null) {
        out.add(0.0);
        continue;
      }
      final n = toNumber(a);
      if (n is FormulaError) return n;
      out.add(_d(n));
    }
  }
  return out;
}

/// Variance d'un échantillon (sample) ou d'une population : double ou FormulaError.
Object _variance(List<double> xs, bool sample) {
  final n = xs.length;
  if (n < (sample ? 2 : 1)) return Err.div0;
  final mean = xs.fold<double>(0.0, (a, b) => a + b) / n;
  final total = xs.fold<double>(0.0, (a, b) => a + math.pow(b - mean, 2).toDouble());
  return norm(total / (sample ? n - 1 : n));
}

// ── mathématiques ────────────────────────────────────────────────────────────

void _registerMath() {
  _def('SUM', 'somme', 'math', (args, ctx) {
    final xs = collectNumbers(args);
    return xs is FormulaError ? xs : _sum(xs as List<double>);
  }, min: 1, allRanges: true, rawErrors: true);

  _def('AVERAGE', 'moyenne', 'math', (args, ctx) {
    final xs = collectNumbers(args);
    if (xs is FormulaError) return xs;
    final list = xs as List<double>;
    return list.isNotEmpty ? norm(list.fold<double>(0.0, (a, b) => a + b) / list.length) : Err.div0;
  }, min: 1, allRanges: true, rawErrors: true);

  _def('MIN', 'minimum', 'math', (args, ctx) {
    final xs = collectNumbers(args);
    if (xs is FormulaError) return xs;
    final list = xs as List<double>;
    return list.isNotEmpty ? list.reduce(math.min) : 0.0;
  }, min: 1, allRanges: true, rawErrors: true);

  _def('MAX', 'maximum', 'math', (args, ctx) {
    final xs = collectNumbers(args);
    if (xs is FormulaError) return xs;
    final list = xs as List<double>;
    return list.isNotEmpty ? list.reduce(math.max) : 0.0;
  }, min: 1, allRanges: true, rawErrors: true);

  _def('COUNT', 'compter', 'math', (args, ctx) {
    var n = 0;
    for (final a in args) {
      if (a is RangeValue) {
        n += a.flat().where((v) => v is num).length;
      } else if (a is num || a is bool || (a is String && toNumber(a) is! FormulaError)) {
        n++;
      }
    }
    return n.toDouble();
  }, min: 1, allRanges: true, rawErrors: true);

  _def('COUNTA', 'compter_non_vides', 'math', (args, ctx) {
    var n = 0;
    for (final a in args) {
      n += a is RangeValue ? a.flat().where((v) => v != null).length : 1;
    }
    return n.toDouble();
  }, min: 1, allRanges: true, rawErrors: true);

  _def('COUNTBLANK', 'compter_vide', 'math', (args, ctx) {
    return asRange(args[0]).flat().where((v) => v == null || v == '').length.toDouble();
  }, min: 1, max: 1, allRanges: true, rawErrors: true);

  _def('ABS', 'absolu', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    return n is FormulaError ? n : _d(n).abs();
  }, min: 1, max: 1);

  _def('SQRT', 'racine', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    if (n is FormulaError) return n;
    return _d(n) < 0 ? Err.number : norm(math.sqrt(_d(n)));
  }, min: 1, max: 1);

  _def('POWER', 'puissance', 'math', (args, ctx) {
    final x = toNumber(args[0]);
    final y = toNumber(args[1]);
    final e = firstError(<Object?>[x, y]);
    if (e != null) return e;
    final a = _d(x), b = _d(y);
    if (a == 0 && b == 0) return Err.number;
    if (a == 0 && b < 0) return Err.div0;
    final r = math.pow(a, b).toDouble();
    return r.isFinite ? norm(r) : Err.number;
  }, min: 2, max: 2);

  _def('MOD', 'reste', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    final d = toNumber(args[1]);
    final e = firstError(<Object?>[n, d]);
    if (e != null) return e;
    if (_d(d) == 0) return Err.div0;
    return norm(_d(n) - _d(d) * (_d(n) / _d(d)).floorToDouble());
  }, min: 2, max: 2);

  _def('INT', 'partie_entiere', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    return n is FormulaError ? n : norm(_d(n)).floorToDouble();
  }, min: 1, max: 1);

  _def('TRUNC', 'tronquer', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    final Object digits = args.length > 1 ? toNumber(args[1]) : 0.0;
    final e = firstError(<Object?>[n, digits]);
    if (e != null) return e;
    return roundTo(_d(n), _d(digits).truncateToDouble(), 'down');
  }, min: 1, max: 2);

  void rounding(String excel, String fr, String mode) {
    _def(excel, fr, 'math', (args, ctx) {
      final n = toNumber(args[0]);
      final digits = toNumber(args[1]);
      final e = firstError(<Object?>[n, digits]);
      if (e != null) return e;
      return roundTo(_d(n), _d(digits).truncateToDouble(), mode);
    }, min: 2, max: 2);
  }

  rounding('ROUND', 'arrondir', 'half');
  rounding('ROUNDUP', 'arrondir_sup', 'up');
  rounding('ROUNDDOWN', 'arrondir_inf', 'down');

  _def('CEILING', 'plafond', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    final s = toNumber(args[1]);
    final e = firstError(<Object?>[n, s]);
    if (e != null) return e;
    final x = _d(n), sig = _d(s);
    if (sig == 0) return 0.0;
    if (x > 0 && sig < 0) return Err.number;
    return norm(norm(x / sig).ceilToDouble() * sig);
  }, min: 2, max: 2);

  _def('FLOOR', 'plancher', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    final s = toNumber(args[1]);
    final e = firstError(<Object?>[n, s]);
    if (e != null) return e;
    final x = _d(n), sig = _d(s);
    if (sig == 0) return Err.div0;
    if (x > 0 && sig < 0) return Err.number;
    return norm(norm(x / sig).floorToDouble() * sig);
  }, min: 2, max: 2);

  _def('SIGN', 'signe', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    return n is FormulaError ? n : _d(n).sign;
  }, min: 1, max: 1);

  _def('PRODUCT', 'produit', 'math', (args, ctx) {
    final xs = collectNumbers(args);
    if (xs is FormulaError) return xs;
    final list = xs as List<double>;
    return list.isNotEmpty ? norm(list.fold<double>(1.0, (a, b) => a * b)) : 0.0;
  }, min: 1, allRanges: true, rawErrors: true);

  _def('SUMPRODUCT', 'somme_produit', 'math', (args, ctx) {
    final arrays = args.map(asRange).toList();
    final rowCount = arrays[0].rowCount;
    final colCount = arrays[0].colCount;
    if (arrays.any((a) => a.rowCount != rowCount || a.colCount != colCount)) return Err.value;
    var total = 0.0;
    for (var r = 0; r < rowCount; r++) {
      for (var c = 0; c < colCount; c++) {
        var p = 1.0;
        for (final a in arrays) {
          final v = a.rows[r][c];
          if (v is FormulaError) return v;
          p *= v is num ? v.toDouble() : 0.0;
        }
        total += p;
      }
    }
    return norm(total);
  }, min: 1, allRanges: true, rawErrors: true);

  _def('MEDIAN', 'mediane', 'math', (args, ctx) {
    final xs = collectNumbers(args);
    if (xs is FormulaError) return xs;
    final list = xs as List<double>;
    if (list.isEmpty) return Err.number;
    list.sort((a, b) => a.compareTo(b));
    final m = list.length >> 1;
    return list.length % 2 == 1 ? list[m] : norm((list[m - 1] + list[m]) / 2);
  }, min: 1, allRanges: true, rawErrors: true);

  void nth(String excel, String fr, bool largest) {
    _def(excel, fr, 'math', (args, ctx) {
      final xs = collectNumbers(<Object?>[args[0]]);
      final kk = toNumber(scalar(args[1]));
      if (xs is FormulaError) return xs;
      if (kk is FormulaError) return kk;
      final list = xs as List<double>;
      final i = _d(kk).ceilToDouble();
      if (i < 1 || i > list.length) return Err.number;
      list.sort((p, q) => p.compareTo(q));
      final idx = i.toInt();
      return largest ? list[list.length - idx] : list[idx - 1];
    }, min: 2, max: 2, ranges: const <int>{0}, rawErrors: true);
  }

  nth('LARGE', 'grande_valeur', true);
  nth('SMALL', 'petite_valeur', false);

  _def('LN', 'ln', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    if (n is FormulaError) return n;
    return _d(n) <= 0 ? Err.number : norm(math.log(_d(n)));
  }, min: 1, max: 1);

  _def('LOG10', 'log10', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    if (n is FormulaError) return n;
    return _d(n) <= 0 ? Err.number : norm(math.log(_d(n)) / math.ln10);
  }, min: 1, max: 1);

  _def('LOG', 'log', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    final Object base = args.length > 1 ? toNumber(args[1]) : 10.0;
    final e = firstError(<Object?>[n, base]);
    if (e != null) return e;
    final x = _d(n), b = _d(base);
    if (x <= 0 || b <= 0) return Err.number;
    if (b == 1) return Err.div0;
    return norm(math.log(x) / math.log(b));
  }, min: 1, max: 2);

  _def('EXP', 'exp', 'math', (args, ctx) {
    final n = toNumber(args[0]);
    if (n is FormulaError) return n;
    final r = math.exp(_d(n));
    return r.isFinite ? norm(r) : Err.number;
  }, min: 1, max: 1);

  _def('PI', 'pi', 'math', (args, ctx) => math.pi, min: 0, max: 0);
}

// ── conditions et agrégats conditionnels ─────────────────────────────────────

class _Pair {
  final RangeValue range;
  final bool Function(Object?) test;
  _Pair(this.range, this.test);
}

/// Retourne une List<_Pair> ou une FormulaError.
Object _criteriaPairs(List<Object?> args, int startIndex) {
  final pairs = <_Pair>[];
  for (var i = startIndex; i < args.length; i += 2) {
    final range = args[i];
    if (range is! RangeValue) return Err.value;
    final criterion = i + 1 < args.length ? scalar(args[i + 1]) : null;
    pairs.add(_Pair(range, makeCriteria(criterion)));
  }
  if (pairs.isEmpty) return Err.value;
  final first = pairs[0].range;
  if (pairs.any((p) => p.range.rowCount != first.rowCount || p.range.colCount != first.colCount)) return Err.value;
  return pairs;
}

/// Positions [r, c] qui satisfont tous les critères.
List<List<int>> _matchingCells(List<_Pair> pairs) {
  final rowCount = pairs[0].range.rowCount;
  final colCount = pairs[0].range.colCount;
  final hits = <List<int>>[];
  for (var r = 0; r < rowCount; r++) {
    for (var c = 0; c < colCount; c++) {
      if (pairs.every((p) => p.test(p.range.rows[r][c]))) hits.add(<int>[r, c]);
    }
  }
  return hits;
}

/// Nombres des cellules retenues : List<double> ou FormulaError.
Object _valuesAt(RangeValue valueRange, List<List<int>> hits) {
  final out = <double>[];
  for (final h in hits) {
    final v = valueRange.get(h[0], h[1]);
    if (v is FormulaError) return v;
    if (v is num) out.add(v.toDouble());
  }
  return out;
}

/// Vrai selon la règle JavaScript des valeurs « truthy » (pour l'argument optionnel de SUMIF).
bool _truthy(Object? v) => v != null && v != false && v != '' && !(v is num && v == 0);

void _registerConditional() {
  _def('SUMIF', 'somme_si', 'conditional', (args, ctx) {
    final pairs = _criteriaPairs(<Object?>[args[0], args[1]], 0);
    if (pairs is FormulaError) return pairs;
    final list = pairs as List<_Pair>;
    final valueRange = args.length > 2 && _truthy(args[2]) ? asRange(args[2]) : list[0].range;
    final xs = _valuesAt(valueRange, _matchingCells(list));
    return xs is FormulaError ? xs : _sum(xs as List<double>);
  }, min: 2, max: 3, ranges: const <int>{0, 2}, rawErrors: true);

  _def('SUMIFS', 'somme_si_ens', 'conditional', (args, ctx) {
    if (args.length % 2 == 0 || args[0] is! RangeValue) return Err.value;
    final pairs = _criteriaPairs(args, 1);
    if (pairs is FormulaError) return pairs;
    final list = pairs as List<_Pair>;
    final sumRange = args[0] as RangeValue;
    if (sumRange.rowCount != list[0].range.rowCount || sumRange.colCount != list[0].range.colCount) return Err.value;
    final xs = _valuesAt(sumRange, _matchingCells(list));
    return xs is FormulaError ? xs : _sum(xs as List<double>);
  }, min: 3, allRanges: true, rawErrors: true);

  _def('COUNTIF', 'compter_si', 'conditional', (args, ctx) {
    final pairs = _criteriaPairs(args, 0);
    return pairs is FormulaError ? pairs : _matchingCells(pairs as List<_Pair>).length.toDouble();
  }, min: 2, max: 2, ranges: const <int>{0}, rawErrors: true);

  _def('COUNTIFS', 'compter_si_ens', 'conditional', (args, ctx) {
    if (args.length % 2 == 1) return Err.value;
    final pairs = _criteriaPairs(args, 0);
    return pairs is FormulaError ? pairs : _matchingCells(pairs as List<_Pair>).length.toDouble();
  }, min: 2, allRanges: true, rawErrors: true);

  _def('AVERAGEIF', 'moyenne_si', 'conditional', (args, ctx) {
    final pairs = _criteriaPairs(<Object?>[args[0], args[1]], 0);
    if (pairs is FormulaError) return pairs;
    final list = pairs as List<_Pair>;
    final valueRange = args.length > 2 && _truthy(args[2]) ? asRange(args[2]) : list[0].range;
    final xs = _valuesAt(valueRange, _matchingCells(list));
    if (xs is FormulaError) return xs;
    final nums = xs as List<double>;
    return nums.isNotEmpty ? norm(nums.fold<double>(0.0, (a, b) => a + b) / nums.length) : Err.div0;
  }, min: 2, max: 3, ranges: const <int>{0, 2}, rawErrors: true);

  _def('AVERAGEIFS', 'moyenne_si_ens', 'conditional', (args, ctx) {
    if (args.length % 2 == 0 || args[0] is! RangeValue) return Err.value;
    final pairs = _criteriaPairs(args, 1);
    if (pairs is FormulaError) return pairs;
    final xs = _valuesAt(args[0] as RangeValue, _matchingCells(pairs as List<_Pair>));
    if (xs is FormulaError) return xs;
    final nums = xs as List<double>;
    return nums.isNotEmpty ? norm(nums.fold<double>(0.0, (a, b) => a + b) / nums.length) : Err.div0;
  }, min: 3, allRanges: true, rawErrors: true);

  void extremumIfs(String excel, String fr, bool max) {
    _def(excel, fr, 'conditional', (args, ctx) {
      if (args.length % 2 == 0 || args[0] is! RangeValue) return Err.value;
      final pairs = _criteriaPairs(args, 1);
      if (pairs is FormulaError) return pairs;
      final xs = _valuesAt(args[0] as RangeValue, _matchingCells(pairs as List<_Pair>));
      if (xs is FormulaError) return xs;
      final nums = xs as List<double>;
      if (nums.isEmpty) return 0.0;
      return max ? nums.reduce(math.max) : nums.reduce(math.min);
    }, min: 3, allRanges: true, rawErrors: true);
  }

  extremumIfs('MAXIFS', 'maximum_si_ens', true);
  extremumIfs('MINIFS', 'minimum_si_ens', false);

  Object subtotalKind(int base, List<double> xs) {
    switch (base) {
      case 1:
        return xs.isNotEmpty ? norm(xs.fold<double>(0.0, (a, b) => a + b) / xs.length) : Err.div0;
      case 2:
        return xs.length.toDouble();
      case 4:
        return xs.isNotEmpty ? xs.reduce(math.max) : 0.0;
      case 5:
        return xs.isNotEmpty ? xs.reduce(math.min) : 0.0;
      case 6:
        return xs.isNotEmpty ? norm(xs.fold<double>(1.0, (a, b) => a * b)) : 0.0;
      case 7:
        {
          if (xs.length < 2) return Err.div0;
          final v = _variance(xs, true);
          return v is FormulaError ? v : norm(math.sqrt(_d(v)));
        }
      case 8:
        {
          if (xs.isEmpty) return Err.div0;
          final v = _variance(xs, false);
          return v is FormulaError ? v : norm(math.sqrt(_d(v)));
        }
      case 9:
        return _sum(xs);
      case 10:
        return _variance(xs, true);
      default:
        return _variance(xs, false); // 11
    }
  }

  _def('SUBTOTAL', 'sous_total', 'conditional', (args, ctx) {
    final k = toNumber(scalar(args[0]));
    if (k is FormulaError) return k;
    final kind = _d(k).truncate();
    final base = kind > 100 ? kind - 100 : kind;
    if (!(base >= 1 && base <= 11) || (kind > 11 && kind < 101) || kind > 111) return Err.value;
    final ignoreHidden = kind > 100; // 101-111 excluent toute ligne masquée ; 1-11 seulement les lignes filtrées
    final refs = args.sublist(1);
    if (base == 3) {
      var n = 0;
      for (final a in refs) {
        if (a is! RangeValue) {
          n++;
          continue;
        }
        for (var r = 0; r < a.rowCount; r++) {
          if ((ignoreHidden && a.meta.hidden(r)) || a.meta.filtered(r)) continue;
          for (var c = 0; c < a.colCount; c++) {
            if (!a.meta.isNested(r, c) && a.rows[r][c] != null) n++;
          }
        }
      }
      return n.toDouble();
    }
    final xs = collectNumbers(refs, ignoreNested: true, ignoreHidden: ignoreHidden, filteredOut: true);
    return xs is FormulaError ? xs : subtotalKind(base, xs as List<double>);
  }, min: 2, allRanges: true, rawErrors: true);
}

// ── recherche et référence ───────────────────────────────────────────────────

/// Vecteur d'une plage 1×N ou N×1 ; null si c'est une vraie matrice.
List<Object?>? _vectorOf(RangeValue r) {
  if (r.rowCount == 1) return r.rows[0];
  if (r.colCount == 1) return <Object?>[for (final row in r.rows) row[0]];
  return null;
}

int _kindOf(Object? v) => v is num ? 0 : v is String ? 1 : v is bool ? 2 : v == null ? 3 : 4;

final RegExp _wildcardChars = RegExp(r'[*?~]');

/// Position (0-based) d'une valeur dans un vecteur, ou -1.
/// mode 0 : exact ; 1 : plus grande valeur <= clé ; -1 : plus petite valeur >= clé ;
/// jokers pour les textes en mode exact ; `last` : cherche depuis la fin.
int _locate(List<Object?> vec, Object? key, int mode, {bool wildcards = true, bool last = false}) {
  final keyKind = _kindOf(key);
  bool sameKind(Object? v) => _kindOf(v) == keyKind && v is! FormulaError;
  if (mode == 0) {
    bool Function(Object?) test;
    if (wildcards && key is String && _wildcardChars.hasMatch(key)) {
      final re = wildcardRegExp(key);
      test = (v) => v is String && re.hasMatch(v);
    } else {
      test = (v) => sameKind(v) && compareValues(v, key) == 0;
    }
    final order = <int>[for (var i = 0; i < vec.length; i++) i];
    if (last) order.sort((a, b) => b.compareTo(a));
    for (final i in order) {
      if (vec[i] != null && test(vec[i])) return i;
    }
    return -1;
  }
  var best = -1;
  for (var i = 0; i < vec.length; i++) {
    final v = vec[i];
    if (v == null || !sameKind(v)) continue;
    final c = compareValues(v, key);
    if (mode == 1) {
      if (c <= 0) {
        if (best < 0 || compareValues(v, vec[best]) >= 0) best = i;
      }
    } else if (c >= 0) {
      if (best < 0 || compareValues(v, vec[best]) <= 0) best = i;
    }
  }
  return best;
}

/// Entier (tronqué) d'un argument : double ou FormulaError.
Object _intArg(Object? v) {
  final n = toNumber(scalar(v));
  return n is FormulaError ? n : _d(n).truncateToDouble();
}

Object? _tableLookup(Object? key, Object? table, Object? index, Object? approximate, bool hasApproximate, bool byRow) {
  final k = scalar(key);
  if (k is FormulaError) return k;
  final t = asRange(table);
  final n = _intArg(index);
  if (n is FormulaError) return n;
  final Object approx = hasApproximate ? toBool(scalar(approximate)) : true;
  if (approx is FormulaError) return approx;
  final limit = byRow ? t.rowCount : t.colCount;
  final idx = _d(n);
  if (idx < 1) return Err.value;
  if (idx > limit) return Err.ref;
  final vec = byRow ? t.rows[0] : <Object?>[for (final row in t.rows) row[0]];
  final i = _locate(vec, k, (approx as bool) ? 1 : 0);
  if (i < 0) return Err.na;
  final n0 = idx.toInt() - 1;
  return byRow ? t.rows[n0][i] : t.rows[i][n0];
}

void _registerLookup() {
  _def('MATCH', 'equivalent', 'lookup', (args, ctx) {
    final k = scalar(args[0]);
    if (k is FormulaError) return k;
    final Object t = args.length > 2 ? toNumber(scalar(args[2])) : 1.0;
    if (t is FormulaError) return t;
    final vec = _vectorOf(asRange(args[1]));
    if (vec == null) return Err.na;
    final td = _d(t);
    final i = _locate(vec, k, td.sign.toInt(), wildcards: td == 0);
    return i < 0 ? Err.na : (i + 1).toDouble();
  }, min: 2, max: 3, ranges: const <int>{1}, rawErrors: true);

  _def('INDEX', 'index', 'lookup', (args, ctx) {
    final a = asRange(args[0]);
    final rr = _intArg(args[1]);
    final Object? cc = args.length > 2 ? _intArg(args[2]) : null;
    final e = firstError(<Object?>[rr, cc]);
    if (e != null) return e;
    var r = _d(rr).toInt();
    int c;
    if (cc == null) {
      if (a.rowCount == 1) {
        c = r;
        r = 1;
      } else {
        c = a.colCount == 1 ? 1 : 0;
      }
    } else {
      c = _d(cc).toInt();
    }
    if (r < 0 || c < 0) return Err.value;
    if (r > a.rowCount || c > a.colCount) return Err.ref;
    if (r == 0 && c == 0) return a;
    if (r == 0) return RangeValue(<List<Object?>>[for (final row in a.rows) <Object?>[row[c - 1]]]);
    if (c == 0) return RangeValue(<List<Object?>>[a.rows[r - 1]]);
    return a.rows[r - 1][c - 1];
  }, min: 2, max: 3, ranges: const <int>{0}, rawErrors: true);

  _def('VLOOKUP', 'recherche_verticale', 'lookup', (args, ctx) {
    return _tableLookup(args[0], args[1], args[2], args.length > 3 ? args[3] : null, args.length > 3, false);
  }, min: 3, max: 4, ranges: const <int>{1}, rawErrors: true);

  _def('HLOOKUP', 'recherche_horizontale', 'lookup', (args, ctx) {
    return _tableLookup(args[0], args[1], args[2], args.length > 3 ? args[3] : null, args.length > 3, true);
  }, min: 3, max: 4, ranges: const <int>{1}, rawErrors: true);

  _def('XLOOKUP', 'recherche_x', 'lookup', (args, ctx) {
    final k = scalar(args[0]);
    if (k is FormulaError) return k;
    final look = asRange(args[1]);
    final ret = asRange(args[2]);
    final vec = _vectorOf(look);
    if (vec == null) return Err.value;
    final Object mm = args.length > 4 ? _intArg(args[4]) : 0.0;
    final Object sm = args.length > 5 ? _intArg(args[5]) : 1.0;
    final e = firstError(<Object?>[mm, sm]);
    if (e != null) return e;
    final matchMode = _d(mm).toInt();
    final searchMode = _d(sm).toInt();
    if (!const <int>[0, -1, 1, 2].contains(matchMode) || !const <int>[1, -1, 2, -2].contains(searchMode)) return Err.value;
    final vertical = look.colCount == 1;
    if ((vertical ? ret.rowCount : ret.colCount) != vec.length) return Err.value;
    final mode = matchMode == -1 ? 1 : matchMode == 1 ? -1 : 0; // XLOOKUP -1 = exact ou plus petit
    final i = _locate(vec, k, mode, wildcards: matchMode == 2, last: searchMode < 0);
    if (i < 0) return args.length > 3 ? scalar(args[3]) : Err.na;
    if (vertical) return ret.colCount == 1 ? ret.rows[i][0] : RangeValue(<List<Object?>>[ret.rows[i]]);
    return ret.rowCount == 1 ? ret.rows[0][i] : RangeValue(<List<Object?>>[for (final row in ret.rows) <Object?>[row[i]]]);
  }, min: 3, max: 6, ranges: const <int>{1, 2}, rawErrors: true);

  _def('ROWS', 'lignes', 'lookup', (args, ctx) => asRange(args[0]).rowCount.toDouble(), min: 1, max: 1, allRanges: true, rawErrors: true);
  _def('COLUMNS', 'colonnes', 'lookup', (args, ctx) => asRange(args[0]).colCount.toDouble(), min: 1, max: 1, allRanges: true, rawErrors: true);
}

// ── logique ──────────────────────────────────────────────────────────────────

Object? _thunkValue(Object? Function() t) => scalar(t());

/// Valeurs logiques des arguments : List<bool> ou FormulaError.
Object _logicalValues(List<Object?> args) {
  final out = <bool>[];
  for (final a in args) {
    if (a is RangeValue) {
      for (final v in a.flat()) {
        if (v is FormulaError) return v;
        if (v is bool) {
          out.add(v);
        } else if (v is num) {
          out.add(v != 0);
        }
      }
    } else {
      final b = toBool(a);
      if (b is FormulaError) return b;
      out.add(b as bool);
    }
  }
  return out.isNotEmpty ? out : Err.value;
}

void _registerLogic() {
  _defLazy('IF', 'si', 'logic', (thunks, ctx) {
    final c = toBool(_thunkValue(thunks[0]));
    if (c is FormulaError) return c;
    if (c as bool) return thunks.length > 1 ? (_thunkValue(thunks[1]) ?? 0.0) : true;
    return thunks.length > 2 ? (_thunkValue(thunks[2]) ?? 0.0) : false;
  }, min: 2, max: 3);

  _defLazy('IFS', 'si_ens', 'logic', (thunks, ctx) {
    if (thunks.length % 2 == 1) return Err.na;
    for (var i = 0; i < thunks.length; i += 2) {
      final c = toBool(_thunkValue(thunks[i]));
      if (c is FormulaError) return c;
      if (c as bool) return _thunkValue(thunks[i + 1]) ?? 0.0;
    }
    return Err.na;
  }, min: 2);

  _defLazy('SWITCH', 'selon_valeur', 'logic', (thunks, ctx) {
    final key = _thunkValue(thunks[0]);
    if (key is FormulaError) return key;
    final pairs = (thunks.length - 1) ~/ 2;
    for (var i = 0; i < pairs; i++) {
      final candidate = _thunkValue(thunks[1 + 2 * i]);
      if (candidate is! FormulaError && compareValues(key, candidate) == 0) return _thunkValue(thunks[2 + 2 * i]) ?? 0.0;
    }
    return thunks.length % 2 == 0 ? (_thunkValue(thunks.last) ?? 0.0) : Err.na;
  }, min: 3);

  _defLazy('CHOOSE', 'choisir', 'logic', (thunks, ctx) {
    final i = toNumber(_thunkValue(thunks[0]));
    if (i is FormulaError) return i;
    final k = _d(i).truncate();
    if (k < 1 || k >= thunks.length) return Err.value;
    return thunks[k]();
  }, min: 2);

  _def('AND', 'et', 'logic', (args, ctx) {
    final v = _logicalValues(args);
    return v is FormulaError ? v : (v as List<bool>).every((b) => b);
  }, min: 1, allRanges: true, rawErrors: true);

  _def('OR', 'ou', 'logic', (args, ctx) {
    final v = _logicalValues(args);
    return v is FormulaError ? v : (v as List<bool>).any((b) => b);
  }, min: 1, allRanges: true, rawErrors: true);

  _def('XOR', 'ou_exclusif', 'logic', (args, ctx) {
    final v = _logicalValues(args);
    return v is FormulaError ? v : (v as List<bool>).where((b) => b).length % 2 == 1;
  }, min: 1, allRanges: true, rawErrors: true);

  _def('NOT', 'non', 'logic', (args, ctx) {
    final b = toBool(args[0]);
    return b is FormulaError ? b : !(b as bool);
  }, min: 1, max: 1);

  _defLazy('IFERROR', 'si_erreur', 'logic', (thunks, ctx) {
    final r = _thunkValue(thunks[0]);
    return r is FormulaError ? (_thunkValue(thunks[1]) ?? 0.0) : r;
  }, min: 2, max: 2);

  _defLazy('IFNA', 'si_nd', 'logic', (thunks, ctx) {
    final r = _thunkValue(thunks[0]);
    return r is FormulaError && r.code == '#N/A' ? (_thunkValue(thunks[1]) ?? 0.0) : r;
  }, min: 2, max: 2);

  _def('NA', 'nd', 'logic', (args, ctx) => Err.na, min: 0, max: 0);

  _def('ISBLANK', 'est_vide', 'logic', (args, ctx) => scalar(args[0]) == null, min: 1, max: 1, rawErrors: true);
  _def('ISNUMBER', 'est_nombre', 'logic', (args, ctx) => scalar(args[0]) is num, min: 1, max: 1, rawErrors: true);
  _def('ISTEXT', 'est_texte', 'logic', (args, ctx) => scalar(args[0]) is String, min: 1, max: 1, rawErrors: true);
  _def('ISLOGICAL', 'est_logique', 'logic', (args, ctx) => scalar(args[0]) is bool, min: 1, max: 1, rawErrors: true);
  _def('ISERROR', 'est_erreur', 'logic', (args, ctx) => scalar(args[0]) is FormulaError, min: 1, max: 1, rawErrors: true);
  _def('ISERR', 'est_err', 'logic', (args, ctx) {
    final x = scalar(args[0]);
    return x is FormulaError && x.code != '#N/A';
  }, min: 1, max: 1, rawErrors: true);
  _def('ISNA', 'est_nd', 'logic', (args, ctx) {
    final x = scalar(args[0]);
    return x is FormulaError && x.code == '#N/A';
  }, min: 1, max: 1, rawErrors: true);
}
