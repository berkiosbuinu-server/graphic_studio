// BERKIOS — moteur de formules Dart, étape 2 : évaluation et recalcul.
// Port de excel_engine/src/formula-runtime.mjs (même structure, mêmes diagnostics).
//
// - Aucun eval : analyse syntaxique (berkios_formula_parser) puis évaluation d'AST.
// - Ordre de calcul par graphe de dépendances (parcours itératif, sans récursion profonde),
//   détection des références circulaires, références inter-feuilles, plages A1:B2 / A:A / 1:1, noms définis.
// - Une formule qui ne peut pas être calculée n'est jamais devinée : elle est marquée `needsReview` avec un diagnostic.
//
// Limites de ce palier : classeurs liés non portés (signalés, repli sur la valeur calculée par Excel),
// pas de déversement matriciel, fonctions des paliers 2 à 4 (recherche, texte, dates) pas encore portées.

import 'dart:math' as math;

import 'berkios_formula_functions.dart';
import 'berkios_formula_parser.dart';
import 'berkios_formula_values.dart';
import 'berkios_workbook.dart';

const int _maxRangeCells = 2000000;

// ── opérateurs ───────────────────────────────────────────────────────────────

Object? _binaryOp(String op, Object? x, Object? y) {
  if (x is FormulaError) return x;
  if (y is FormulaError) return y;
  switch (op) {
    case '&':
      return textOf(x) + textOf(y);
    case '=':
      return compareValues(x, y) == 0;
    case '<>':
      return compareValues(x, y) != 0;
    case '<':
      return compareValues(x, y) < 0;
    case '>':
      return compareValues(x, y) > 0;
    case '<=':
      return compareValues(x, y) <= 0;
    case '>=':
      return compareValues(x, y) >= 0;
    default:
      break;
  }
  final a = toNumber(x);
  final b = toNumber(y);
  if (a is FormulaError) return a;
  if (b is FormulaError) return b;
  final p = a as double;
  final q = b as double;
  double r;
  switch (op) {
    case '+':
      r = p + q;
      break;
    case '-':
      r = p - q;
      break;
    case '*':
      r = p * q;
      break;
    case '/':
      if (q == 0) return Err.div0;
      r = p / q;
      break;
    case '^':
      if (p == 0 && q == 0) return Err.number;
      if (p == 0 && q < 0) return Err.div0;
      r = math.pow(p, q).toDouble();
      break;
    default:
      throw formulaSyntax('Opérateur non pris en charge : $op');
  }
  return r.isFinite ? norm(r) : Err.number;
}

/// Valeur d'une opérande pour la cellule (r, c), avec diffusion des vecteurs 1×N / N×1.
Object? _broadcastAt(Object? v, int r, int c) {
  if (v is! RangeValue) return v;
  final rr = v.rowCount == 1 ? 0 : r;
  final cc = v.colCount == 1 ? 0 : c;
  if (rr >= v.rowCount || cc >= v.colCount) return Err.na;
  return v.rows[rr][cc];
}

class _Dims {
  final int rows;
  final int cols;
  const _Dims(this.rows, this.cols);
}

_Dims _dimsOf(List<Object?> values) {
  var rows = 1;
  var cols = 1;
  for (final v in values) {
    if (v is RangeValue) {
      if (v.rowCount > rows) rows = v.rowCount;
      if (v.colCount > cols) cols = v.colCount;
    }
  }
  return _Dims(rows, cols);
}

RangeValue _elementwise(List<Object?> values, Object? Function(List<Object?>) fn) {
  final d = _dimsOf(values);
  final out = <List<Object?>>[];
  for (var r = 0; r < d.rows; r++) {
    final row = <Object?>[];
    for (var c = 0; c < d.cols; c++) {
      row.add(fn(<Object?>[for (final v in values) _broadcastAt(v, r, c)]));
    }
    out.add(row);
  }
  return RangeValue(out);
}

// ── classeur en cours de calcul ──────────────────────────────────────────────

class _FNode {
  final String key;
  final int si;
  final int col;
  final int row;
  final String address;
  final WorkbookCell cell;
  final String formula;
  Node? ast;
  List<_FNode>? deps;
  _FNode(this.key, this.si, this.col, this.row, this.address, this.cell, this.formula);
}

class _Used {
  final int rows;
  final int cols;
  const _Used(this.rows, this.cols);
}

class _ParseEntry {
  final Node? ast;
  final FormulaException? error;
  const _ParseEntry({this.ast, this.error});
}

class _Frame {
  final _FNode node;
  final List<_FNode> deps;
  int i = 0;
  _Frame(this.node, this.deps);
}

final RegExp _addressRe = RegExp(r'^\$?([A-Za-z]{1,3})\$?(\d+)$');
final RegExp _subtotalRe = RegExp(r'SUBTOTAL\s*\(', caseSensitive: false);
final RegExp _autoFilterRe = RegExp(r'\$?[A-Za-z]{1,3}\$?(\d+)(?::\$?[A-Za-z]{1,3}\$?(\d+))?');
final RegExp _leadingEquals = RegExp(r'^=');

class _Calculation {
  final List<WorkbookSheet> sheets;
  final bool store;
  final DateTime Function() now;
  final Map<String, int> byName = <String, int>{};
  final Map<String, String> names = <String, String>{};
  final Map<String, Node> nameAst = <String, Node>{};
  final Map<String, Object?> values = <String, Object?>{};
  final Map<String, FormulaException> failures = <String, FormulaException>{};
  final Map<String, _FNode> nodes = <String, _FNode>{};
  final List<List<_FNode>> nodesBySheet = <List<_FNode>>[];
  final Map<int, _Used> usedRange = <int, _Used>{};
  final Map<int, Set<int>> filtered = <int, Set<int>>{};
  final List<FormulaDiagnostic> diagnostics = <FormulaDiagnostic>[];
  final Set<String> visiting = <String>{};
  final Map<String, _ParseEntry> parseCache = <String, _ParseEntry>{};

  _Calculation(BerkiosWorkbook workbook, {required this.store, required this.now}) : sheets = workbook.sheets {
    for (var i = 0; i < sheets.length; i++) {
      byName[sheets[i].name.toLowerCase()] = i;
      nodesBySheet.add(<_FNode>[]);
    }
    workbook.definedNames.forEach((name, formula) {
      if (name.isNotEmpty && formula.isNotEmpty) names[name.toLowerCase()] = formula;
    });
    _indexFormulas();
  }

  String key(int si, int col, int row) => '$si:$col:$row';
  String addressOf(int col, int row) => '${colLetters(col)}$row';

  void _indexFormulas() {
    for (var si = 0; si < sheets.length; si++) {
      for (final entry in sheets[si].cells.entries) {
        final cell = entry.value;
        final formula = cell.formula;
        if (formula == null || !formula.trim().startsWith('=')) continue;
        final m = _addressRe.firstMatch(entry.key);
        if (m == null) continue;
        final col = colNumber(m.group(1)!);
        final row = int.parse(m.group(2)!);
        final node = _FNode(key(si, col, row), si, col, row, entry.key.toUpperCase(), cell, formula);
        nodes[node.key] = node;
        nodesBySheet[si].add(node);
      }
    }
  }

  Node parse(String formula) {
    var entry = parseCache[formula];
    if (entry == null) {
      try {
        entry = _ParseEntry(ast: parseFormula(formula));
      } on FormulaException catch (e) {
        entry = _ParseEntry(error: e);
      }
      parseCache[formula] = entry;
    }
    if (entry.error != null) throw entry.error!;
    return entry.ast!;
  }

  int? sheetIndex(String? name, int current) => name == null ? current : byName[name.toLowerCase()];

  _Used used(int si) {
    var cached = usedRange[si];
    if (cached == null) {
      var rows = 1;
      var cols = 1;
      for (final address in sheets[si].cells.keys) {
        final m = _addressRe.firstMatch(address);
        if (m == null) continue;
        final col = colNumber(m.group(1)!);
        final row = int.parse(m.group(2)!);
        if (col > cols) cols = col;
        if (row > rows) rows = row;
      }
      cached = _Used(rows, cols);
      usedRange[si] = cached;
    }
    return cached;
  }

  /// Lignes masquées par un filtre automatique (masquées ET comprises dans la plage du filtre).
  Set<int> filteredRows(int si) {
    var cached = filtered[si];
    if (cached == null) {
      final set = <int>{};
      final ref = sheets[si].autoFilter;
      final m = ref == null ? null : _autoFilterRe.firstMatch(ref);
      if (m != null) {
        final r1 = int.parse(m.group(1)!);
        final r2 = int.parse(m.group(2) ?? m.group(1)!);
        for (final r in sheets[si].hiddenRows) {
          if (r >= r1 && r <= r2) set.add(r);
        }
      }
      cached = set;
      filtered[si] = cached;
    }
    return cached;
  }

  Object? rawCellValue(WorkbookCell? cell) {
    final v = cell?.value;
    return v is num ? v.toDouble() : v;
  }

  /// Valeur d'une cellule ; calcule la formule à la demande si l'ordre statique l'a manquée.
  Object? cellValue(int si, int col, int row) {
    final k = key(si, col, row);
    if (values.containsKey(k)) return values[k];
    final node = nodes[k];
    if (node != null) {
      if (!failures.containsKey(k)) evaluateNode(node);
      if (failures.containsKey(k)) return fallbackValue(node);
      return values[k];
    }
    return rawCellValue(sheets[si].cells[addressOf(col, row)]);
  }

  /// Cellule non calculable : si la cause est une fonction non exécutable et que le classeur importé porte la
  /// valeur calculée par Excel, les dépendants l'utilisent (la cellule elle-même reste à revoir).
  /// Dans tous les autres cas (circularité, syntaxe, arguments), les dépendants échouent à leur tour.
  Object? fallbackValue(_FNode node) {
    final error = failures[node.key];
    final cached = node.cell.excelValue;
    if (error != null && error.code == 'FORMULA_RUNTIME_UNSUPPORTED' && cached != null) {
      if (cached is String && cached.startsWith('#')) return errorFromCode(cached) ?? cached;
      return cached is num ? cached.toDouble() : cached;
    }
    throw formulaDependency('Dépend de ${sheets[node.si].name}!${node.address}, qui n’a pas pu être calculée.');
  }

  Object? rangeOf(Node node, int si) {
    if (node.book != null) {
      throw formulaUnsupported('Classeur lié [${node.book}] : références externes non portées dans le runtime Dart.',
          reason: 'external-workbook-missing');
    }
    final target = sheetIndex(node.sheet, si);
    if (target == null) return Err.ref;
    final u = used(target);
    final c1 = node.kind == 'row' ? 1 : node.c1;
    final c2 = node.kind == 'row' ? u.cols : node.c2;
    final r1 = node.kind == 'col' ? 1 : node.r1;
    final r2 = node.kind == 'col' ? u.rows : node.r2;
    if (c2 > maxCol || r2 > maxRow) return Err.ref;
    if ((c2 - c1 + 1) * (r2 - r1 + 1) > _maxRangeCells) {
      throw formulaUnsupported('Plage trop grande pour le recalcul local.', reason: 'range-too-large');
    }
    final hidden = sheets[target].hiddenRows;
    final filteredSet = filteredRows(target);
    final cells = sheets[target].cells;
    final rows = <List<Object?>>[];
    final nested = <List<bool>>[];
    final rowHidden = <bool>[];
    final rowFiltered = <bool>[];
    for (var r = r1; r <= r2; r++) {
      final row = <Object?>[];
      final nestedRow = <bool>[];
      for (var c = c1; c <= c2; c++) {
        row.add(cellValue(target, c, r));
        final raw = cells[addressOf(c, r)];
        final f = raw?.formula;
        nestedRow.add(f != null && _subtotalRe.hasMatch(f));
      }
      rows.add(row);
      nested.add(nestedRow);
      rowHidden.add(hidden.contains(r));
      rowFiltered.add(filteredSet.contains(r));
    }
    return RangeValue(rows, meta: RangeMeta(nested: nested, rowHidden: rowHidden, rowFiltered: rowFiltered));
  }

  Object? resolveName(String name, int si) {
    final lower = name.toLowerCase();
    final formula = names[lower];
    if (formula == null) return Err.name;
    var ast = nameAst[lower];
    if (ast == null) {
      ast = parse(formula.replaceFirst(_leadingEquals, ''));
      nameAst[lower] = ast;
    }
    return evaluate(ast, si);
  }

  // ── évaluation de l'AST ────────────────────────────────────────────────────

  Object? evaluate(Node node, int si) {
    switch (node.t) {
      case 'num':
      case 'str':
      case 'bool':
      case 'err':
        return node.v;
      case 'empty':
        return null;
      case 'paren':
        return evaluate(node.x!, si);
      case 'array':
        return RangeValue(<List<Object?>>[
          for (final row in node.rows) <Object?>[for (final cell in row) scalar(evaluate(cell, si))]
        ]);
      case 'ref':
        return rangeOf(node, si);
      case 'name':
        if (node.book != null) {
          throw formulaUnsupported('Nom défini « ${node.name} » d’un classeur lié : non pris en charge.', reason: 'external-name');
        }
        return resolveName(node.name!, si);
      case 'un':
        {
          final v = evaluate(node.x!, si);
          Object? apply(Object? x) {
            if (node.op == '+') return x;
            final n = toNumber(x);
            return n is FormulaError ? n : -(n as double);
          }

          return v is RangeValue && v.size != 1 ? _elementwise(<Object?>[v], (a) => apply(a[0])) : apply(scalar(v));
        }
      case 'pct':
        {
          final v = evaluate(node.x!, si);
          Object? apply(Object? x) {
            final n = toNumber(x);
            return n is FormulaError ? n : norm((n as double) / 100);
          }

          return v is RangeValue && v.size != 1 ? _elementwise(<Object?>[v], (a) => apply(a[0])) : apply(scalar(v));
        }
      case 'bin':
        {
          final a = evaluate(node.l!, si);
          final b = evaluate(node.r!, si);
          final op = node.op!;
          if ((a is RangeValue && a.size != 1) || (b is RangeValue && b.size != 1)) {
            return _elementwise(<Object?>[a, b], (xs) => _binaryOp(op, xs[0], xs[1]));
          }
          return _binaryOp(op, scalar(a), scalar(b));
        }
      case 'call':
        return call(node, si);
      default:
        throw formulaSyntax('Nœud de formule inconnu.');
    }
  }

  Object? call(Node node, int si) {
    final name = node.name!;
    final spec = getFunction(name);
    if (spec == null) {
      final why = knownUnsupported[name];
      throw formulaUnsupported(
          why != null
              ? 'Fonction $name reconnue mais non exécutable par le runtime BERKIOS : $why.'
              : 'Fonction $name non prise en charge par le recalcul local',
          function: name,
          reason: why != null ? 'known-not-executable' : 'unknown-function');
    }
    if (node.args.length < spec.min || node.args.length > spec.max) {
      final range = spec.max == spec.min ? '' : '–${spec.max >= kMaxArgs ? 'n' : spec.max}';
      throw formulaArguments('$name : nombre d’arguments invalide (${node.args.length}, attendu ${spec.min}$range).');
    }
    // SUMIF / AVERAGEIF : la plage de somme est redimensionnée depuis sa première cellule, comme dans Excel.
    if ((name == 'SUMIF' || name == 'AVERAGEIF') && node.args.length == 3) {
      final crit = node.args[0];
      final sumArg = node.args[2];
      if (crit.t == 'ref' && crit.kind != 'col' && crit.kind != 'row' && sumArg.t == 'ref' && (sumArg.kind == 'cell' || sumArg.kind == 'range')) {
        node = node.copyWithArgs(<Node>[
          crit,
          node.args[1],
          sumArg.copyAsRange(newC2: sumArg.c1 + (crit.c2 - crit.c1), newR2: sumArg.r1 + (crit.r2 - crit.r1)),
        ]);
      }
    }
    final ctx = EvalContext(now);
    final callArgs = node.args;
    if (spec.lazy) {
      return spec.lazyImpl!(<Object? Function()>[for (final arg in callArgs) () => evaluate(arg, si)], ctx);
    }
    final evaluated = <Object?>[for (final arg in callArgs) evaluate(arg, si)];
    final plain = <int>[for (var i = 0; i < evaluated.length; i++) if (!spec.isRaw(i)) i];
    final multi = plain.any((i) {
      final v = evaluated[i];
      return v is RangeValue && v.size != 1;
    });
    if (!multi) {
      final args = <Object?>[for (var i = 0; i < evaluated.length; i++) spec.isRaw(i) ? evaluated[i] : scalar(evaluated[i])];
      if (!spec.rawErrors) {
        for (final i in plain) {
          if (args[i] is FormulaError) return args[i];
        }
      }
      return spec.impl!(args, ctx);
    }
    // Fonction scalaire appliquée à une plage : évaluation cellule par cellule (diffusion).
    final d = _dimsOf(<Object?>[for (final i in plain) evaluated[i]]);
    final out = <List<Object?>>[];
    for (var r = 0; r < d.rows; r++) {
      final row = <Object?>[];
      for (var c = 0; c < d.cols; c++) {
        final args = <Object?>[for (var i = 0; i < evaluated.length; i++) spec.isRaw(i) ? evaluated[i] : _broadcastAt(evaluated[i], r, c)];
        final e = spec.rawErrors ? null : firstError(<Object?>[for (final i in plain) args[i]]);
        final Object? result = e ?? spec.impl!(args, ctx);
        row.add(result is RangeValue ? scalar(result) : result);
      }
      out.add(row);
    }
    return RangeValue(out);
  }

  // ── calcul d'une cellule ───────────────────────────────────────────────────

  void evaluateNode(_FNode node) {
    if (values.containsKey(node.key) || failures.containsKey(node.key)) return;
    if (visiting.contains(node.key)) throw formulaCircular('Référence circulaire.');
    visiting.add(node.key);
    try {
      node.ast ??= parse(node.formula);
      Object? v = scalar(evaluate(node.ast!, node.si));
      if (v == null) v = 0.0;
      if (v is num && !v.toDouble().isFinite) v = Err.number;
      if (v is num) v = v.toDouble();
      values[node.key] = v;
      record(node, v);
    } on FormulaException catch (e) {
      fail(node, e);
    } catch (e) {
      // Une erreur inattendue (ex. pile saturée) ne doit jamais interrompre l'application hôte ni produire une valeur fausse.
      fail(node, FormulaException('FORMULA_RUNTIME_INTERNAL', 'Erreur interne du recalcul : $e'));
    } finally {
      visiting.remove(node.key);
    }
  }

  void record(_FNode node, Object? v) {
    if (!store) return;
    final cell = node.cell;
    if (v is FormulaError) {
      cell.value = v.code;
      cell.error = v.code;
    } else {
      cell.value = v;
      cell.error = null;
    }
    cell.stale = false;
    cell.needsReview = false;
    cell.diagnostic = null;
  }

  void fail(_FNode node, FormulaException error) {
    failures[node.key] = error;
    final message = error.reason == 'array-result' ? 'Résultat matriciel (déversement) non pris en charge par le recalcul local.' : error.message;
    diagnostics.add(FormulaDiagnostic(error.code, sheets[node.si].name, node.address, message));
    if (store) {
      node.cell.needsReview = true;
      node.cell.stale = false;
      node.cell.diagnostic = message;
    }
  }

  /// Cellules de formule dont dépend statiquement ce nœud.
  List<_FNode> dependencies(_FNode node) {
    final cached = node.deps;
    if (cached != null) return cached;
    final deps = <String, _FNode>{};
    void addRef(Node ref, int si) {
      if (ref.book != null) return; // valeurs d'un classeur lié : aucune dépendance de formule locale
      final target = sheetIndex(ref.sheet, si);
      if (target == null) return;
      final u = used(target);
      final c1 = ref.kind == 'row' ? 1 : ref.c1;
      final c2 = ref.kind == 'row' ? u.cols : ref.c2;
      final r1 = ref.kind == 'col' ? 1 : ref.r1;
      final r2 = ref.kind == 'col' ? u.rows : ref.r2;
      if (ref.kind == 'cell') {
        final n = nodes[key(target, c1, r1)];
        if (n != null) deps[n.key] = n;
        return;
      }
      for (final n in nodesBySheet[target]) {
        if (n.col >= c1 && n.col <= c2 && n.row >= r1 && n.row <= r2) deps[n.key] = n;
      }
    }

    void visitAst(Node ast, int si, Set<String> seenNames) {
      walk(ast, (n) {
        if (n.t == 'ref') {
          addRef(n, si);
        } else if (n.t == 'name' && n.book == null && !seenNames.contains(n.name!.toLowerCase())) {
          final lower = n.name!.toLowerCase();
          final formula = names[lower];
          if (formula == null) return;
          seenNames.add(lower);
          try {
            visitAst(parse(formula.replaceFirst(_leadingEquals, '')), si, seenNames);
          } catch (_) {
            // signalé à l'évaluation
          }
        }
      });
    }

    try {
      node.ast ??= parse(node.formula);
      visitAst(node.ast!, node.si, <String>{});
    } catch (_) {
      // erreur de syntaxe : signalée à l'évaluation
    }
    final list = deps.values.toList();
    node.deps = list;
    return list;
  }

  /// Première fonction non exécutable d'une formule (prioritaire sur le diagnostic de référence circulaire).
  FormulaException? unexecutableFunction(_FNode node) {
    FormulaException? found;
    try {
      node.ast ??= parse(node.formula);
      walk(node.ast, (n) {
        if (found != null || n.t != 'call' || getFunction(n.name!) != null) return;
        final why = knownUnsupported[n.name!];
        found = formulaUnsupported(
            why != null
                ? 'Fonction ${n.name} reconnue mais non exécutable par le runtime BERKIOS : $why.'
                : 'Fonction ${n.name} non prise en charge par le recalcul local',
            function: n.name,
            reason: why != null ? 'known-not-executable' : 'unknown-function');
      });
    } catch (_) {
      // la syntaxe est signalée à l'évaluation
    }
    return found;
  }

  /// Calcule toutes les formules dans l'ordre des dépendances (parcours en profondeur itératif).
  List<FormulaDiagnostic> computeAll() {
    final state = <String, int>{};
    final order = <_FNode>[];
    final cyclic = <String>{};
    for (final start in nodes.values.toList()) {
      if ((state[start.key] ?? 0) != 0) continue;
      state[start.key] = 1;
      final stack = <_Frame>[_Frame(start, dependencies(start))];
      while (stack.isNotEmpty) {
        final frame = stack.last;
        if (frame.i < frame.deps.length) {
          final dep = frame.deps[frame.i++];
          final s = state[dep.key] ?? 0;
          if (s == 0) {
            state[dep.key] = 1;
            stack.add(_Frame(dep, dependencies(dep)));
          } else if (s == 1) {
            final at = stack.indexWhere((f) => identical(f.node, dep));
            if (at >= 0) {
              for (final f in stack.sublist(at)) {
                cyclic.add(f.node.key);
              }
            }
          }
        } else {
          state[frame.node.key] = 2;
          order.add(frame.node);
          stack.removeLast();
        }
      }
    }
    for (final node in order) {
      final blocker = cyclic.contains(node.key) ? unexecutableFunction(node) : null;
      if (blocker != null) {
        fail(node, blocker);
        continue;
      }
      if (cyclic.contains(node.key)) {
        fail(node, formulaCircular('Référence circulaire : cette formule dépend d’elle-même.'));
        continue;
      }
      evaluateNode(node);
    }
    return diagnostics;
  }
}

// ── API publique ─────────────────────────────────────────────────────────────

/// Recalcule toutes les formules du classeur et écrit les résultats dans les cellules.
/// Branchement : `workbook.recalculator = recalculateWorkbook;`. Retourne les formules à revoir.
List<FormulaDiagnostic> recalculateWorkbook(BerkiosWorkbook workbook, {DateTime Function()? now}) {
  return _Calculation(workbook, store: true, now: now ?? DateTime.now).computeAll();
}

/// Résultat de l'évaluation d'une formule isolée.
class FormulaEvaluation {
  /// Valeur Excel (double, texte, booléen) ; pour une erreur Excel, son code (« #N/A »). Null si inexécutable.
  final Object? value;

  /// « #N/A », « #DIV/0! »… si le résultat est une erreur Excel.
  final String? error;

  /// Renseignés si la formule est inexécutable (jamais devinée).
  final String? unsupportedCode;
  final String? unsupportedMessage;
  final String? unsupportedReason;
  final String? unsupportedFunction;
  final List<FormulaDiagnostic> diagnostics;
  const FormulaEvaluation({this.value, this.error, this.unsupportedCode, this.unsupportedMessage, this.unsupportedReason, this.unsupportedFunction, this.diagnostics = const <FormulaDiagnostic>[]});

  bool get isUnsupported => unsupportedCode != null;
}

/// Évalue une formule sans modifier le classeur, dans le contexte de la feuille `sheet`.
FormulaEvaluation evaluateFormulaDetailed(String formula, BerkiosWorkbook workbook, {required String sheet, DateTime? now}) {
  final calc = _Calculation(workbook, store: false, now: now != null ? (() => now!) : DateTime.now);
  calc.computeAll();
  var current = calc.sheets.indexWhere((s) => s.name == sheet);
  if (current < 0) current = 0;
  try {
    Object? v = scalar(calc.evaluate(parseFormula(formula), current));
    if (v == null) v = 0.0;
    if (v is num) v = v.toDouble();
    if (v is FormulaError) return FormulaEvaluation(value: v.code, error: v.code, diagnostics: calc.diagnostics);
    return FormulaEvaluation(value: v, diagnostics: calc.diagnostics);
  } on FormulaException catch (e) {
    return FormulaEvaluation(
        unsupportedCode: e.code,
        unsupportedMessage: e.message,
        unsupportedReason: e.reason,
        unsupportedFunction: e.function,
        diagnostics: calc.diagnostics);
  }
}
