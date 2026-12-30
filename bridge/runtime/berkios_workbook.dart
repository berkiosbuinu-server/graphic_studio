// BERKIOS — magasin de cellules du classeur embarqué (v0.7.174, étape 1).
// Dart pur (dart:convert uniquement) : testable sans Flutter.
//
// Rôle : les cellules « excel:Feuille!A1 » de l'application exportée sont de vraies cellules du classeur
// importé (valeurs initiales comprises), et non plus des valeurs mémorisées à part.
//
// Étape 1 — ce que fait ce fichier :
//   * charge `excelWorkbook` (même JSON que le Studio / excel_engine) ;
//   * lit et écrit des cellules, avec notifications de changement ;
//   * conserve les formules importées et leur dernière valeur calculée par Excel/BERKIOS ;
//   * persiste uniquement les modifications de l'utilisateur (« overlay »), jamais le classeur d'origine.
// Étape 2 : un évaluateur de formules (berkios_formula_engine.dart) peut être branché via `recalculator`.
// Sans évaluateur, une formule n'est PAS recalculée : elle garde sa dernière valeur connue, marquée `stale`.
// Avec évaluateur, chaque écriture recalcule le classeur et notifie aussi les cellules dérivées modifiées.

import 'dart:convert';

/// Clé de cellule dans le script : « excel:Feuille!A1 ». Même règle que `parseCellStoreKey`
/// (excel_engine/src/events-to-berkios-code.mjs) : adresse en majuscules, pas de « ! » dans le nom de feuille.
final RegExp _cellStoreKey = RegExp(r'^excel:([^!]+)!([A-Z]{1,3}[1-9]\d{0,6})$');

class CellRef {
  final String sheet;
  final String address;
  const CellRef(this.sheet, this.address);

  /// `excel:Feuille!A1` -> CellRef, ou null si la clé n'est pas une cellule.
  static CellRef? parseStoreKey(String key) {
    final m = _cellStoreKey.firstMatch(key);
    return m == null ? null : CellRef(m.group(1)!, m.group(2)!);
  }

  String get storeKey => 'excel:$sheet!$address';
  String get overlayKey => '$sheet!$address';

  @override
  bool operator ==(Object other) => other is CellRef && other.sheet == sheet && other.address == address;
  @override
  int get hashCode => Object.hash(sheet, address);
  @override
  String toString() => overlayKey;
}

class CellChange {
  final CellRef ref;
  final Object? oldValue;
  final Object? newValue;

  /// Vrai si la cellule n'a pas été écrite directement : sa formule a été recalculée suite à une autre écriture.
  final bool derived;
  const CellChange(this.ref, this.oldValue, this.newValue, {this.derived = false});
}

/// Formule qui n'a pas pu être calculée (jamais devinée) : à revoir.
class FormulaDiagnostic {
  final String code;
  final String sheet;
  final String cell;
  final String message;
  const FormulaDiagnostic(this.code, this.sheet, this.cell, this.message);
}

/// Évaluateur branché sur le classeur : recalcule toutes les formules et écrit les résultats dans les cellules.
typedef WorkbookRecalculator = List<FormulaDiagnostic> Function(BerkiosWorkbook workbook);

typedef CellChangeListener = void Function(CellChange change);

class WorkbookCell {
  /// Dernière valeur connue : nombre, texte, booléen ou null (cellule vide).
  Object? value;

  /// Formule importée ou saisie (« =SUM(A1:A3) »), ou null pour une constante.
  String? formula;

  /// Vrai si la formule n'a pas pu être recalculée depuis la dernière modification d'une cellule.
  /// Toujours le cas après une écriture tant qu'aucun évaluateur n'est branché.
  bool stale;

  /// Valeur calculée par Excel à l'import (null pour une formule saisie dans l'application). Sert de repli
  /// aux dépendants d'une formule non exécutable : jamais modifiée par le recalcul.
  Object? excelValue;

  /// Code d'erreur Excel (« #DIV/0! »…) si le dernier calcul a produit une erreur ; `value` en porte alors le texte.
  String? error;

  /// Vrai si la formule n'a pas pu être calculée (fonction non prise en charge, référence circulaire…).
  bool needsReview = false;
  String? diagnostic;

  WorkbookCell({this.value, this.formula, this.stale = false, this.excelValue});

  bool get isFormula => formula != null;
}

class WorkbookSheet {
  final String name;
  final Map<String, WorkbookCell> cells = <String, WorkbookCell>{};

  /// Lignes masquées (SUBTOTAL 101-111) ; avec `autoFilter` (« A1:D20 »), celles de la plage sont « filtrées ».
  final Set<int> hiddenRows = <int>{};
  String? autoFilter;
  WorkbookSheet(this.name);
}

class BerkiosWorkbook {
  final Map<String, WorkbookSheet> _sheets = <String, WorkbookSheet>{};
  final List<String> sheetOrder = <String>[];
  final List<CellChangeListener> _listeners = <CellChangeListener>[];

  /// Noms définis du classeur (nom -> formule, ex. « Stock!$A$1 »).
  final Map<String, String> definedNames = <String, String>{};

  /// Évaluateur de formules (étape 2). Null : les formules gardent leur dernière valeur et sont marquées `stale`.
  WorkbookRecalculator? recalculator;

  /// Formules non calculables lors du dernier recalcul.
  List<FormulaDiagnostic> lastDiagnostics = const <FormulaDiagnostic>[];

  /// Modifications de l'utilisateur, par « Feuille!A1 » : {'v': valeur} ou {'f': '=formule'}.
  final Map<String, Map<String, Object?>> _overlay = <String, Map<String, Object?>>{};

  BerkiosWorkbook();

  /// Construit le classeur depuis `project['excelWorkbook']`. JSON invalide ou absent -> classeur vide.
  factory BerkiosWorkbook.fromJson(Object? json) {
    final wb = BerkiosWorkbook();
    if (json is! Map) return wb;
    final sheets = json['sheets'];
    if (sheets is! List) return wb;
    for (final s in sheets) {
      if (s is! Map) continue;
      final name = s['name']?.toString();
      if (name == null || name.isEmpty || wb._sheets.containsKey(name)) continue;
      final sheet = WorkbookSheet(name);
      final rowsJson = s['rows'];
      if (rowsJson is List) {
        for (final row in rowsJson) {
          if (row is Map && row['hidden'] == true && row['index'] is num) sheet.hiddenRows.add((row['index'] as num).toInt());
        }
      }
      if (s['autoFilter'] is String) sheet.autoFilter = s['autoFilter'] as String;
      final cells = s['cells'];
      if (cells is Map) {
        cells.forEach((address, raw) {
          final addr = address.toString().toUpperCase();
          final cell = _cellFromJson(raw);
          if (cell != null) sheet.cells[addr] = cell;
        });
      }
      wb._sheets[name] = sheet;
      wb.sheetOrder.add(name);
    }
    final names = json['definedNames'];
    if (names is List) {
      for (final n in names) {
        if (n is Map && n['name'] is String && n['formula'] is String && (n['name'] as String).isNotEmpty) {
          wb.definedNames[n['name'] as String] = n['formula'] as String;
        }
      }
    }
    return wb;
  }

  /// Une cellule exportée par excel_engine : soit un scalaire, soit l'enveloppe `{value, type, ...}`
  /// dont `value` peut lui-même être un scalaire ou `{value, formula, calculatedValue, ...}`.
  static WorkbookCell? _cellFromJson(Object? raw) {
    Object? inner = raw;
    if (raw is Map && raw.containsKey('value')) inner = raw['value'];
    if (inner is Map) {
      final formula = inner['formula']?.toString();
      final hasCalc = inner.containsKey('calculatedValue');
      final value = _scalar(hasCalc ? inner['calculatedValue'] : inner['value']);
      if (formula != null && formula.startsWith('=')) return WorkbookCell(value: value, formula: formula, excelValue: value);
      return value == null ? null : WorkbookCell(value: value);
    }
    final value = _scalar(inner);
    return value == null ? null : WorkbookCell(value: value);
  }

  static Object? _scalar(Object? v) {
    if (v == null || v is num || v is bool || v is String) return v;
    return v.toString(); // dates, objets inattendus : texte plutôt que perte silencieuse
  }

  bool get isEmpty => _sheets.isEmpty;

  /// Feuilles dans l'ordre du classeur (utilisé par l'évaluateur de formules).
  List<WorkbookSheet> get sheets => <WorkbookSheet>[for (final n in sheetOrder) _sheets[n]!];
  bool hasSheet(String name) => _sheets.containsKey(name);

  WorkbookCell? cell(String sheet, String address) => _sheets[sheet]?.cells[address.toUpperCase()];

  /// Valeur d'une cellule (null si vide ou feuille inconnue).
  Object? read(String sheet, String address) => cell(sheet, address)?.value;

  /// Écrit une constante. Retourne false si la feuille n'existe pas (rien n'est créé en silence).
  /// Écrire dans une cellule à formule remplace la formule, comme dans Excel.
  /// Une chaîne commençant par « = » est enregistrée comme formule (non recalculée à l'étape 1).
  bool write(String sheet, String address, Object? value) {
    final target = _sheets[sheet];
    if (target == null) return false;
    final addr = address.toUpperCase();
    final ref = CellRef(sheet, addr);
    final old = target.cells[addr]?.value;
    final String? formulaText = (value is String && value.startsWith('=') && value.length > 1) ? value : null;
    if (formulaText != null) {
      target.cells[addr] = WorkbookCell(value: old, formula: formulaText, stale: true);
      _overlay[ref.overlayKey] = <String, Object?>{'f': formulaText};
    } else {
      final v = _scalar(value);
      target.cells[addr] = WorkbookCell(value: v);
      _overlay[ref.overlayKey] = <String, Object?>{'v': v};
    }
    final derived = <CellChange>[];
    if (recalculator != null) {
      final before = _formulaValues();
      recalculate();
      derived.addAll(_derivedChanges(before, ref));
    } else {
      _markDependentsStale(sheet, addr);
    }
    final now = target.cells[addr]?.value;
    final listeners = List<CellChangeListener>.of(_listeners);
    for (final l in listeners) {
      l(CellChange(ref, old, now));
    }
    for (final change in derived) {
      for (final l in listeners) {
        l(change);
      }
    }
    return true;
  }

  /// Recalcule toutes les formules avec l'évaluateur branché (rien si aucun). Retourne les formules à revoir.
  List<FormulaDiagnostic> recalculate() {
    final fn = recalculator;
    if (fn == null) return const <FormulaDiagnostic>[];
    lastDiagnostics = fn(this);
    return lastDiagnostics;
  }

  Map<CellRef, Object?> _formulaValues() {
    final out = <CellRef, Object?>{};
    for (final s in _sheets.values) {
      for (final entry in s.cells.entries) {
        if (entry.value.isFormula) out[CellRef(s.name, entry.key)] = entry.value.value;
      }
    }
    return out;
  }

  /// Formules dont la valeur a changé suite au recalcul, hors la cellule écrite directement.
  List<CellChange> _derivedChanges(Map<CellRef, Object?> before, CellRef written) {
    final out = <CellChange>[];
    for (final s in _sheets.values) {
      for (final entry in s.cells.entries) {
        if (!entry.value.isFormula) continue;
        final ref = CellRef(s.name, entry.key);
        if (ref == written || !before.containsKey(ref)) continue;
        if (before[ref] != entry.value.value) out.add(CellChange(ref, before[ref], entry.value.value, derived: true));
      }
    }
    return out;
  }

  /// Étape 1 : sans moteur, toute formule peut dépendre de la cellule modifiée -> elles sont toutes marquées `stale`.
  /// L'étape 2 remplacera cela par le graphe de dépendances réel.
  void _markDependentsStale(String sheet, String address) {
    for (final s in _sheets.values) {
      for (final entry in s.cells.entries) {
        final c = entry.value;
        if (c.isFormula && !(s.name == sheet && entry.key == address)) c.stale = true;
      }
    }
  }

  Iterable<CellRef> staleFormulaCells() sync* {
    for (final s in _sheets.values) {
      for (final entry in s.cells.entries) {
        if (entry.value.isFormula && entry.value.stale) yield CellRef(s.name, entry.key);
      }
    }
  }

  void addListener(CellChangeListener l) => _listeners.add(l);
  void removeListener(CellChangeListener l) => _listeners.remove(l);

  // ── Persistance : seules les modifications de l'utilisateur sont enregistrées ──

  bool get hasUserEdits => _overlay.isNotEmpty;

  String overlayToJson() => jsonEncode(<String, Object?>{'version': 1, 'cells': _overlay});

  /// Rejoue des modifications enregistrées sur le classeur d'origine. Les cellules dont la feuille a disparu
  /// (classeur régénéré) sont ignorées et listées dans le retour, au lieu d'être recréées.
  /// Aucune notification n'est émise : c'est un rechargement, pas une modification.
  /// `keepExisting` : une modification déjà faite en mémoire (plus récente) n'est pas écrasée par le fichier.
  List<String> applyOverlayJson(String json, {bool keepExisting = false}) {
    final skipped = <String>[];
    Object? decoded;
    try {
      decoded = jsonDecode(json);
    } catch (_) {
      return <String>['overlay illisible'];
    }
    if (decoded is! Map || decoded['version'] != 1 || decoded['cells'] is! Map) return <String>['overlay inconnu'];
    (decoded['cells'] as Map).forEach((key, entry) {
      final sep = key.toString().lastIndexOf('!');
      if (sep <= 0 || entry is! Map) {
        skipped.add(key.toString());
        return;
      }
      if (keepExisting && _overlay.containsKey(key.toString())) return;
      final sheet = key.toString().substring(0, sep);
      final address = key.toString().substring(sep + 1);
      final target = _sheets[sheet];
      if (target == null) {
        skipped.add(key.toString());
        return;
      }
      final addr = address.toUpperCase();
      if (entry.containsKey('f') && entry['f'] is String) {
        target.cells[addr] = WorkbookCell(value: target.cells[addr]?.value, formula: entry['f'] as String, stale: true);
        _overlay[key.toString()] = <String, Object?>{'f': entry['f']};
      } else if (entry.containsKey('v')) {
        final v = _scalar(entry['v']);
        target.cells[addr] = WorkbookCell(value: v);
        _overlay[key.toString()] = <String, Object?>{'v': v};
      } else {
        skipped.add(key.toString());
      }
    });
    if (recalculator != null) {
      if (_overlay.isNotEmpty) recalculate();
    } else if (_overlay.isNotEmpty) {
      for (final s in _sheets.values) {
        for (final c in s.cells.values) {
          if (c.isFormula) c.stale = true;
        }
      }
    }
    return skipped;
  }

  /// Valeur sous forme de texte pour `lire "excel:…"` : même rendu que le Studio (`excelCellRaw` puis String()).
  /// Un nombre entier s'affiche sans « .0 ».
  static String displayValue(Object? v) {
    if (v == null) return '';
    if (v is double && v.isFinite && v == v.truncateToDouble() && v.abs() < 1e15) return v.toInt().toString();
    return v.toString();
  }
}
