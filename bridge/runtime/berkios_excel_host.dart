// BERKIOS — hôte « Classeur Excel » de l'application Flutter exportée (v0.7.262).
// Port Dart de excel_engine/src/excel-script-host.mjs : mêmes actions, mêmes références (« G7 », « FACTURE!G7 », « G7:G10 »),
// mêmes identifiants de ligne de tableau (« NOMTABLE:n »). Aucun code VBA n'est exécuté : seules les cellules du classeur
// embarqué (BerkiosWorkbook) sont lues / écrites. Dart pur (aucune dépendance Flutter) : testable avec `dart test`.
//
// v0.7.263 : impression / export PDF d'une zone de feuille (travail d'impression `SheetPrintJob`, rendu par
// berkios_sheet_pdf.dart), persistance du classeur (exportState / restoreState / sauvegarde différée),
// synthèse vocale (rappel `speak`) et écriture d'une cellule depuis un champ de saisie (`writeCell`).

import 'dart:async';
import 'dart:convert';

import 'berkios_formula_engine.dart';
import 'berkios_workbook.dart';

class ExcelHostError implements Exception {
  ExcelHostError(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Tableau déclaré (ListObject) : nom, feuille et plage « B9:J13 » (en-tête comprise).
class ExcelTableDef {
  ExcelTableDef(this.name, this.sheet, this.ref);
  final String name;
  final String sheet;
  String ref;
}

class ExcelFilter {
  const ExcelFilter(this.table, this.column, this.value);
  final String table;
  final int column;
  final String value;
}

class _Pos {
  const _Pos(this.c, this.r);
  final int c;
  final int r;
}

class _Tbl {
  _Tbl(this.def, this.sheet, this.c1, this.header, this.c2, this.last);
  final ExcelTableDef def;
  final WorkbookSheet sheet;
  final int c1;
  final int header;
  final int c2;
  int last;
}

int _colIndex(String letters) {
  var n = 0;
  for (final unit in letters.toUpperCase().codeUnits) {
    n = n * 26 + unit - 64;
  }
  return n;
}

String _colName(int number) {
  var n = number;
  var s = '';
  while (n > 0) {
    final r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = (n - 1) ~/ 26;
  }
  return s;
}

final RegExp _cellPattern = RegExp(r'^\$?([A-Za-z]{1,3})\$?(\d+)$');
final RegExp _isoDate = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$');
final RegExp _isoDateTime = RegExp(r'^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$');

_Pos? _parseCell(String a) {
  final m = _cellPattern.firstMatch(a.trim());
  if (m == null) return null;
  return _Pos(_colIndex(m.group(1)!), int.parse(m.group(2)!));
}

String _addr(int c, int r) => '${_colName(c)}$r';

/// Texte d'une valeur de cellule (dates ISO : « AAAA-MM-JJ »).
String excelText(Object? v) {
  if (v == null) return '';
  if (v is String) return _isoDateTime.hasMatch(v) ? v.substring(0, 10) : v;
  return BerkiosWorkbook.displayValue(v);
}

double? _num(Object? v) {
  if (v is num) return v.isFinite ? v.toDouble() : null;
  final raw = (v ?? '').toString();
  if (raw.trim().isEmpty) return null;
  final n = double.tryParse(raw.replaceAll(RegExp(r'\s'), '').replaceAll(',', '.'));
  return (n != null && n.isFinite) ? n : null;
}

String _fmt(double n) {
  if (!n.isFinite) return '';
  // 12 chiffres significatifs, comme Number(n.toPrecision(12)) côté JavaScript.
  final rounded = double.parse(n.toStringAsPrecision(12));
  return BerkiosWorkbook.displayValue(rounded);
}

/// Critère d'un filtre automatique (VBA : AutoFilter champ, critère) : égalité sans casse ni espaces, nombre contre texte,
/// jokers « * » et « ? » ; un critère vide ne masque aucune ligne.
bool excelMatchesFilterValue(Object? cellValue, Object? criterion) {
  final want = (criterion ?? '').toString().trim();
  if (want.isEmpty) return true;
  final got = excelText(cellValue).trim();
  final a = _num(got);
  final b = _num(want);
  if (a != null && b != null) return a == b;
  if (want.contains('*') || want.contains('?')) {
    final source = RegExp.escape(want).replaceAll(r'\*', '.*').replaceAll(r'\?', '.');
    return RegExp('^' + source + r'$', caseSensitive: false).hasMatch(got);
  }
  return got.toLowerCase() == want.toLowerCase();
}


/// Cellule à imprimer (indices relatifs à la zone d'impression, base 0).
class SheetPrintCell {
  const SheetPrintCell(this.col, this.row, this.colSpan, this.rowSpan, this.text, {this.bold = false, this.align = 'left', this.fill, this.border = false});
  final int col;
  final int row;
  final int colSpan;
  final int rowSpan;
  final String text;
  final bool bold;

  /// 'left' | 'center' | 'right'.
  final String align;

  /// Couleur de fond RVB (0xRRGGBB) ou null.
  final int? fill;
  final bool border;
}

/// Travail d'impression d'une feuille : zone (« E2:G36 »), dimensions en points et cellules. Dart pur : le rendu PDF est ailleurs.
class SheetPrintJob {
  SheetPrintJob({
    required this.sheetName,
    required this.area,
    required this.orientation,
    required this.paperSize,
    required this.fileName,
    required this.colWidths,
    required this.rowHeights,
    required this.cells,
  });
  final String sheetName;
  final String area;

  /// 'portrait' | 'landscape'.
  final String orientation;

  /// Code papier Excel (9 = A4, 1 = Lettre, 5 = Légal, 8 = A3) ou null.
  final int? paperSize;
  final String fileName;

  /// Largeur de chaque colonne de la zone et hauteur de chaque ligne, en points (0 = masquée).
  final List<double> colWidths;
  final List<double> rowHeights;
  final List<SheetPrintCell> cells;

  double get width => colWidths.fold<double>(0, (a, b) => a + b);
  double get height => rowHeights.fold<double>(0, (a, b) => a + b);
}

/// Mise en page d'une feuille embarquée (zone d'impression, fusions, dimensions, styles de cellule).
class _SheetLayout {
  String? range;
  String? printArea;
  String orientation = 'portrait';
  int? paperSize;
  final List<String> merges = <String>[];
  final Map<int, double> colWidthChars = <int, double>{};
  final Set<int> hiddenCols = <int>{};
  final Map<int, double> rowHeightPts = <int, double>{};
  final Set<int> hiddenRows = <int>{};
  final Map<String, Map<String, dynamic>> styles = <String, Map<String, dynamic>>{};
}

class _Span {
  const _Span(this.c1, this.r1, this.c2, this.r2);
  final int c1;
  final int r1;
  final int c2;
  final int r2;
}

_Span? _parseRange(String raw) {
  var t = raw.trim().replaceAll(r'$', '');
  final bang = t.lastIndexOf('!');
  if (bang >= 0) t = t.substring(bang + 1);
  final parts = t.split(':');
  final p = _parseCell(parts[0]);
  final q = _parseCell(parts.length > 1 ? parts[1] : parts[0]);
  if (p == null || q == null) return null;
  return _Span(p.c < q.c ? p.c : q.c, p.r < q.r ? p.r : q.r, p.c > q.c ? p.c : q.c, p.r > q.r ? p.r : q.r);
}

/// Empreinte légère (FNV-1a 32 bits + nombre de cellules) du contenu d'un classeur : un état enregistré n'est rejoué que sur le même classeur.
String _fingerprint(BerkiosWorkbook wb) {
  var h = 0x811c9dc5;
  var count = 0;
  void mix(String text) {
    for (final unit in text.codeUnits) {
      h = ((h ^ unit) * 0x01000193) & 0xffffffff;
    }
  }

  for (final sheet in wb.sheets) {
    mix('[${sheet.name}]');
    final keys = sheet.cells.keys.toList()..sort();
    for (final k in keys) {
      final cell = sheet.cells[k]!;
      mix('$k=${cell.formula ?? ''}|${cell.excelValue ?? cell.value ?? ''};');
      count++;
    }
  }
  return '${h.toRadixString(16)}-$count';
}

Object? _jsonSafe(Object? v) {
  if (v is double && !v.isFinite) return null;
  if (v == null || v is num || v is bool || v is String) return v;
  return v.toString();
}

// ── Enregistrements d'une feuille (v0.7.286) : port de excel_engine/src/sheet-records.mjs (version sans réécriture des plages SOMME) ──
class _RecCol {
  const _RecCol(this.col, this.header);
  final int col;
  final String header;
}

class _RecLink {
  const _RecLink(this.sheet, this.headerRow, this.cols, this.from, this.to);
  final WorkbookSheet sheet;
  final int headerRow;
  final List<_RecCol> cols;
  final int from;
  final int to;
}

class _RecBlock {
  const _RecBlock(this.data, this.last, this.footer);
  final List<int> data;
  final int last;
  final int? footer;
}

const String _accentsFrom = 'àâäáãåçèéêëìíîïñòóôöõùúûüýÿ';
const String _accentsTo = 'aaaaaaceeeeiiiinooooouuuuyy';
final RegExp _recFooter = RegExp(r'^\s*(total|sous[- ]?total|somme|moyenne|sum|average)\b', caseSensitive: false);
final RegExp _recRef = RegExp(r"(?<![A-Za-z0-9_.!$'])(\$?[A-Z]{1,3})(\$?)(\d+)(?![\dA-Za-z_(!])");

/// Minuscules, sans accents, espaces réduits : comparaison des doublons et des titres de colonnes.
String _recFold(String s) {
  final b = StringBuffer();
  for (final rune in s.toLowerCase().runes) {
    final ch = String.fromCharCode(rune);
    final i = _accentsFrom.indexOf(ch);
    b.write(i >= 0 ? _accentsTo[i] : ch);
  }
  return b.toString().trim().replaceAll(RegExp(r'\s+'), ' ');
}

String _recId(String s) => _recFold(s).replaceAll(RegExp(r'[^a-z0-9]+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');

/// Formule recopiée vers le bas de `delta` lignes : les lignes relatives (sans $) suivent.
String _recFillDown(String formula, int delta) => formula.replaceAllMapped(_recRef, (Match m) {
      if (m.group(2) == r'$') return m.group(0)!;
      return '${m.group(1)}${m.group(2)}${int.parse(m.group(3)!) + delta}';
    });

class BerkiosExcelHost {
  BerkiosExcelHost(this.workbook, List<ExcelTableDef> tableDefs, Map<String, String> sheetStates, {String? activeSheet, this.onChange})
      : tables = tableDefs,
        sheetStates = Map<String, String>.of(sheetStates),
        activeSheet = activeSheet ?? '' {
    if (workbook.recalculator == null) workbook.recalculator = (BerkiosWorkbook w) => recalculateWorkbook(w);
    workbook.recalculate();
    if (this.activeSheet.isEmpty || !workbook.hasSheet(this.activeSheet)) {
      String? firstVisible;
      for (final name in workbook.sheetOrder) {
        if ((this.sheetStates[name] ?? 'visible') == 'visible') {
          firstVisible = name;
          break;
        }
      }
      this.activeSheet = firstVisible ?? (workbook.sheetOrder.isEmpty ? '' : workbook.sheetOrder.first);
    }
    _baseFingerprint = _fingerprint(workbook);
  }

  final BerkiosWorkbook workbook;
  final List<ExcelTableDef> tables;
  final Map<String, String> sheetStates;
  String activeSheet;
  String? selection;
  void Function()? onChange;

  /// Filtre actif par nom de tableau : l'affichage doit le respecter, les cellules ne sont pas modifiées.
  final Map<String, ExcelFilter> filters = <String, ExcelFilter>{};
  final List<String> spoken = <String>[];
  final Map<String, bool> appOptions = <String, bool>{};
  bool appVisible = true;
  bool quitRequested = false;
  int saved = 0;

  /// Rappels de l'application : fermeture de l'interface courante, fermeture de l'application.
  void Function()? closeInterface;
  void Function()? quitApp;

  /// Synthèse vocale (`dire`) : lit le texte à voix haute. Sans rappel, le texte est seulement mémorisé dans `spoken`.
  void Function(String text)? speak;

  /// Impression / export PDF d'une feuille (version synchrone, pour les hôtes sans interface). L'application Flutter appelle
  /// plutôt `printJob()` pour attendre le rendu : voir `workbookCommand`.
  void Function(SheetPrintJob job)? printSheet;
  void Function(SheetPrintJob job)? exportPdf;

  /// Persistance : reçoit l'état complet du classeur (JSON) après chaque modification (différé de `autosaveDelay`) et à
  /// l'enregistrement explicite (`classeur-enregistrer`). Sans destinataire, rien n'est écrit.
  Future<void> Function(String json)? saveSink;

  /// Erreur d'écriture de la sauvegarde (jamais avalée en silence : l'application l'affiche).
  void Function(Object error)? saveError;
  Duration autosaveDelay = const Duration(milliseconds: 250);

  late final String _baseFingerprint;
  final Map<String, _SheetLayout> _layouts = <String, _SheetLayout>{};
  Timer? _saveTimer;
  bool _dirty = false;
  Future<void> _saveChain = Future<void>.value();

  void _changed() {
    _dirty = true;
    _scheduleSave();
    final cb = onChange;
    if (cb != null) cb();
  }

  void _scheduleSave() {
    if (saveSink == null) return;
    _saveTimer?.cancel();
    _saveTimer = Timer(autosaveDelay, () {
      flushSave();
    });
  }

  /// Écrit tout de suite l'état du classeur s'il a changé depuis la dernière sauvegarde ; la Future se termine une fois l'écriture finie.
  Future<void> flushSave() {
    _saveTimer?.cancel();
    _saveTimer = null;
    final sink = saveSink;
    if (sink == null || !_dirty) return _saveChain;
    _dirty = false;
    final json = exportState();
    _saveChain = _saveChain.then((_) => sink(json)).catchError((Object e) {
      _dirty = true;
      final cb = saveError;
      if (cb != null) cb(e);
    });
    return _saveChain;
  }

  /// Libère le minuteur de sauvegarde (la dernière modification est écrite avant).
  Future<void> dispose() => flushSave();

  /// État complet du classeur à enregistrer : cellules (valeur et formule), plages des tableaux, état des feuilles.
  /// Les styles et la mise en page ne changent pas : ils restent ceux du classeur embarqué.
  String exportState() {
    final sheetsJson = <String, Object?>{};
    for (final sheet in workbook.sheets) {
      final cells = <String, Object?>{};
      sheet.cells.forEach((addr, cell) {
        final entry = <String, Object?>{'v': _jsonSafe(cell.value)};
        if (cell.formula != null) entry['f'] = cell.formula;
        cells[addr] = entry;
      });
      sheetsJson[sheet.name] = cells;
    }
    return jsonEncode(<String, Object?>{
      'format': 'berkios-workbook-state/1',
      'fingerprint': _baseFingerprint,
      'sheets': sheetsJson,
      'tables': <String, Object?>{for (final t in tables) t.name: t.ref},
      'sheetStates': sheetStates,
    });
  }

  /// Rejoue un état enregistré. Retourne false (et ne change rien) si le JSON est illisible ou s'il vient d'un autre classeur
  /// (application régénérée avec un classeur différent) : un ancien état ne doit jamais écraser un classeur modifié.
  bool restoreState(String json) {
    Object? decoded;
    try {
      decoded = jsonDecode(json);
    } catch (_) {
      return false;
    }
    if (decoded is! Map || decoded['format'] != 'berkios-workbook-state/1' || decoded['fingerprint'] != _baseFingerprint) return false;
    final sheets = decoded['sheets'];
    if (sheets is! Map) return false;
    sheets.forEach((name, rawCells) {
      final found = _findSheetName(name.toString());
      if (found == null || rawCells is! Map) return;
      final sheet = workbook.sheets.firstWhere((s) => s.name == found);
      final next = <String, WorkbookCell>{};
      rawCells.forEach((addr, entry) {
        if (entry is! Map) return;
        final value = entry['v'] is num || entry['v'] is bool || entry['v'] is String ? entry['v'] : null;
        final formula = entry['f'];
        if (formula is String && formula.startsWith('=')) {
          final before = sheet.cells[addr.toString()];
          next[addr.toString()] = WorkbookCell(value: value, formula: formula, excelValue: (before != null && before.formula == formula) ? before.excelValue : value);
        } else if (value != null) {
          next[addr.toString()] = WorkbookCell(value: value);
        }
      });
      sheet.cells
        ..clear()
        ..addAll(next);
    });
    final savedTables = decoded['tables'];
    if (savedTables is Map) {
      for (final d in tables) {
        final ref = savedTables[d.name];
        if (ref is String && _parseRange(ref) != null) d.ref = ref;
      }
    }
    final savedStates = decoded['sheetStates'];
    if (savedStates is Map) {
      savedStates.forEach((k, v) {
        if (_findSheetName(k.toString()) != null && (v == 'visible' || v == 'hidden' || v == 'veryHidden')) sheetStates[k.toString()] = v.toString();
      });
    }
    filters.clear();
    workbook.recalculate();
    _dirty = false;
    return true;
  }

  /// Écrit une cellule depuis un composant lié (champ de saisie avec `excelCell`) : même règle que `cell.write`, sans passer par
  /// une commande. `sheetName` vide = feuille active. Une saisie vide vide la cellule.
  void writeCell(String sheetName, String address, String text) {
    final sheet = sheetName.trim().isEmpty ? _sheetOf(activeSheet) : _sheetOf(sheetName);
    final p = _parseCell(address);
    if (p == null) throw ExcelHostError('Référence de cellule invalide : « $address ».');
    _set(sheet, p.c, p.r, text);
    _recalc();
    _changed();
  }

  /// La feuille active suit l'interface affichée (VBA : ActiveSheet) ; sans effet si le nom n'est pas une feuille.
  void setActiveSheetIfExists(String name) {
    final found = _findSheetName(name);
    if (found != null && found != activeSheet) {
      activeSheet = found;
      selection = null;
    }
  }

  String? _findSheetName(String name) {
    final want = name.trim().toLowerCase();
    for (final n in workbook.sheetOrder) {
      if (n.toLowerCase() == want) return n;
    }
    return null;
  }

  WorkbookSheet _sheetOf(String name) {
    final found = _findSheetName(name);
    if (found == null) throw ExcelHostError('Feuille introuvable : « $name ».');
    return workbook.sheets.firstWhere((s) => s.name == found);
  }

  _Tbl _tableOf(String name) {
    final want = name.trim().toLowerCase();
    ExcelTableDef? hit;
    for (final t in tables) {
      if (t.name.toLowerCase() == want) {
        hit = t;
        break;
      }
    }
    if (hit == null) throw ExcelHostError('Tableau introuvable : « $name ».');
    final parts = hit.ref.split(':');
    final p = _parseCell(parts[0]);
    final q = _parseCell(parts.length > 1 ? parts[1] : parts[0]);
    if (p == null || q == null) throw ExcelHostError('Plage du tableau « ${hit.name} » invalide : « ${hit.ref} ».');
    return _Tbl(hit, _sheetOf(hit.sheet), p.c, p.r, q.c, q.r);
  }

  void _saveRef(_Tbl t, int last) {
    t.def.ref = '${_addr(t.c1, t.header)}:${_addr(t.c2, last)}';
    t.last = last;
  }

  /// « G7 », « FACTURE!G7 » ou « 'Ma feuille'!G7 » : feuille (active par défaut) et adresse.
  MapEntry<WorkbookSheet, String> _ref(String raw) {
    final t = raw.trim();
    final bang = t.lastIndexOf('!');
    final sheet = bang >= 0 ? _sheetOf(t.substring(0, bang).replaceAll(RegExp(r"^'|'$"), '')) : _sheetOf(activeSheet);
    final cell = bang >= 0 ? t.substring(bang + 1) : t;
    return MapEntry<WorkbookSheet, String>(sheet, cell);
  }

  Object? _get(WorkbookSheet sheet, int c, int r) => sheet.cells[_addr(c, r)]?.value;

  void _set(WorkbookSheet sheet, int c, int r, String raw) {
    final key = _addr(c, r);
    if (raw.isEmpty) {
      sheet.cells.remove(key);
      return;
    }
    if (_isoDate.hasMatch(raw)) {
      sheet.cells[key] = WorkbookCell(value: raw + 'T00:00:00.000Z');
      return;
    }
    final n = _num(raw);
    sheet.cells[key] = WorkbookCell(value: n ?? raw);
  }

  int _columnOf(_Tbl t, String col) {
    final s = col.trim();
    if (RegExp(r'^\d+$').hasMatch(s)) {
      final i = int.parse(s);
      if (i < 1 || t.c1 + i - 1 > t.c2) throw ExcelHostError('Colonne $i hors du tableau « ${t.def.name} ».');
      return t.c1 + i - 1;
    }
    final cell = RegExp(r'^\$?[A-Za-z]{1,3}\$?\d+$').hasMatch(s) ? _parseCell(s) : null;
    if (cell != null && cell.c >= t.c1 && cell.c <= t.c2) return cell.c;
    for (var c = t.c1; c <= t.c2; c++) {
      if (excelText(_get(t.sheet, c, t.header)).trim().toLowerCase() == s.toLowerCase()) return c;
    }
    throw ExcelHostError('Colonne « $col » introuvable dans le tableau « ${t.def.name} ».');
  }

  List<double> _nums(_Tbl t, int c) {
    final out = <double>[];
    for (var r = t.header + 1; r <= t.last; r++) {
      final v = _get(t.sheet, c, r);
      if (v is num) out.add(v.toDouble());
    }
    return out;
  }

  String _rowId(_Tbl t, int r) => '${t.def.name}:$r';

  int _rowOfId(_Tbl t, String id) {
    final m = RegExp(r'^(.+):(\d+)$').firstMatch(id);
    if (m == null || m.group(1)!.toLowerCase() != t.def.name.toLowerCase()) throw ExcelHostError('Ligne « $id » inconnue pour le tableau « ${t.def.name} ».');
    return int.parse(m.group(2)!);
  }

  void _recalc() => workbook.recalculate();

  /// Remplace le contenu des cellules d'une feuille (lignes décalées) puis recalcule.
  void _replaceCells(WorkbookSheet sheet, Map<String, WorkbookCell> next) {
    sheet.cells
      ..clear()
      ..addAll(next);
  }

  // ── Enregistrements d'une feuille : la première ligne d'en-têtes (≥ 2 textes) donne les noms de colonnes ──
  _RecLink _recLink(String sheetName) {
    final sheet = _sheetOf(sheetName);
    final rows = <int, Map<int, WorkbookCell>>{};
    sheet.cells.forEach((String a, WorkbookCell cell) {
      final p = _parseCell(a);
      if (p == null) return;
      if ((cell.value == null || cell.value == '') && !cell.isFormula) return;
      rows.putIfAbsent(p.r, () => <int, WorkbookCell>{})[p.c] = cell;
    });
    final numbers = rows.keys.where((int n) => n <= 60).toList()..sort();
    for (final r in numbers) {
      final cells = rows[r]!;
      if (cells.length < 2) continue;
      final cols = cells.keys.toList()..sort();
      if (!cols.every((int c) => !cells[c]!.isFormula && cells[c]!.value is String)) continue;
      return _RecLink(sheet, r, <_RecCol>[for (final c in cols) _RecCol(c, cells[c]!.value as String)], cols.first, cols.last);
    }
    throw ExcelHostError('Aucune ligne d\'en-têtes (au moins deux titres de colonnes) dans la feuille « ${sheet.name} ».');
  }

  /// Lignes de données contiguës sous l'en-tête : s'arrête à la première ligne vide ou à une ligne « Total ».
  _RecBlock _recBlock(_RecLink l) {
    final data = <int>[];
    int? footer;
    for (var r = l.headerRow + 1; r <= l.headerRow + 10000; r++) {
      WorkbookCell? first;
      var anyFormula = false;
      for (var c = l.from; c <= l.to; c++) {
        final cell = l.sheet.cells[_addr(c, r)];
        if (cell == null) continue;
        if (cell.isFormula) {
          anyFormula = true;
          continue;
        }
        if (first == null && cell.value != null && cell.value != '') first = cell;
      }
      if (first == null) break;
      final v = first.value;
      if (v is String && _recFooter.hasMatch(v) && anyFormula) {
        footer = r;
        break;
      }
      data.add(r);
    }
    return _RecBlock(data, data.isEmpty ? l.headerRow : data.last, footer);
  }

  int _recCol(_RecLink l, String ref) {
    final s = ref.trim();
    final key = _recId(s);
    for (final c in l.cols) {
      if (_recId(c.header) == key) return c.col;
    }
    int? col;
    if (RegExp(r'^\d+$').hasMatch(s)) {
      col = l.from + int.parse(s) - 1;
    } else if (RegExp(r'^[A-Za-z]{1,3}$').hasMatch(s)) {
      col = _colIndex(s);
    }
    if (col != null) {
      for (final c in l.cols) {
        if (c.col == col) return c.col;
      }
    }
    throw ExcelHostError('Colonne « $ref » introuvable dans la feuille « ${l.sheet.name} » (colonnes : ${l.cols.map((_RecCol c) => c.header).join(', ')}).');
  }

  Map<int, String> _recPairs(_RecLink l, List<String> pairs) {
    if (pairs.length.isOdd) throw ExcelHostError('Les colonnes et leurs valeurs vont par paires : « Colonne » valeur.');
    final out = <int, String>{};
    for (var i = 0; i < pairs.length; i += 2) {
      out[_recCol(l, pairs[i])] = pairs[i + 1].trim();
    }
    return out;
  }

  int _recRowNumber(String v) {
    final n = int.tryParse(v.trim().replaceFirst(RegExp(r'^row:', caseSensitive: false), ''));
    if (n == null || n < 1) throw ExcelHostError('Numéro de ligne invalide : « $v ».');
    return n;
  }

  /// Écrit une valeur saisie : un texte numérique devient un nombre, sauf avec un zéro initial (« 0612… ») qui reste du texte.
  void _recSet(WorkbookSheet sheet, int c, int r, String raw) {
    if (raw.isNotEmpty && RegExp(r'^0\d').hasMatch(raw)) {
      sheet.cells[_addr(c, r)] = WorkbookCell(value: raw);
      return;
    }
    _set(sheet, c, r, raw);
  }

  int? _recFind(_RecLink l, Map<int, String> want) {
    for (final r in _recBlock(l).data) {
      var ok = true;
      for (final e in want.entries) {
        if (_recFold(excelText(_get(l.sheet, e.key, r))) != _recFold(e.value)) {
          ok = false;
          break;
        }
      }
      if (ok) return r;
    }
    return null;
  }

  void _recShift(WorkbookSheet sheet, int from, int delta) {
    final next = <String, WorkbookCell>{};
    sheet.cells.forEach((String a, WorkbookCell cell) {
      final p = _parseCell(a);
      if (p == null) {
        next[a] = cell;
      } else if (delta < 0 && p.r == from) {
        // ligne supprimée
      } else {
        next[_addr(p.c, p.r >= (delta < 0 ? from + 1 : from) ? p.r + delta : p.r)] = cell;
      }
    });
    _replaceCells(sheet, next);
  }

  String _recAdd(String sheetName, List<String> pairs, bool unique) {
    final l = _recLink(sheetName);
    final values = _recPairs(l, pairs);
    if (values.values.every((String v) => v.isEmpty)) throw ExcelHostError('Aucune valeur à enregistrer : renseignez au moins un champ.');
    if (unique && pairs.isNotEmpty) {
      final col = _recCol(l, pairs[0]);
      final v = values[col] ?? '';
      if (v.isNotEmpty) {
        final dup = _recFind(l, <int, String>{col: v});
        if (dup != null) throw ExcelHostError('Doublon : « ${pairs[0].trim()} » = « $v » existe déjà (ligne $dup).');
      }
    }
    final block = _recBlock(l);
    final last = block.last;
    final at = last + 1;
    if (block.footer != null) _recShift(l.sheet, block.footer!, 1); // la ligne de total descend d'un cran
    for (var c = l.from; c <= l.to; c++) {
      final given = values[c];
      if (given != null && given.isNotEmpty) {
        _recSet(l.sheet, c, at, given);
        continue;
      }
      final above = last > l.headerRow ? l.sheet.cells[_addr(c, last)] : null;
      if (above != null && above.isFormula) {
        l.sheet.cells[_addr(c, at)] = WorkbookCell(formula: _recFillDown(above.formula!, at - last));
      }
    }
    for (final d in tables) {
      final t = _tableOf(d.name);
      if (identical(t.sheet, l.sheet) && t.header == l.headerRow && t.last == at - 1) _saveRef(t, at);
    }
    _recalc();
    _changed();
    return '$at';
  }

  void _recDelete(String sheetName, String rowText) {
    final l = _recLink(sheetName);
    final row = _recRowNumber(rowText);
    final block = _recBlock(l);
    if (!block.data.contains(row)) throw ExcelHostError('L\'enregistrement n\'existe plus.');
    if (block.data.length == 1) {
      for (var c = l.from; c <= l.to; c++) {
        final cell = l.sheet.cells[_addr(c, row)];
        if (cell != null && !cell.isFormula) l.sheet.cells.remove(_addr(c, row));
      }
    } else {
      _recShift(l.sheet, row, -1);
      for (final d in tables) {
        final t = _tableOf(d.name);
        if (identical(t.sheet, l.sheet) && t.header == l.headerRow && t.last >= row && t.last > t.header) _saveRef(t, t.last - 1);
      }
    }
    _recalc();
    _changed();
  }

  /// Exécute une action « Classeur » (mêmes noms que le Studio : cell.write, table.find…). Retourne la valeur lue ou ''.
  String execute(String action, List<String> args) {
    String arg(int i) => i < args.length ? args[i] : '';
    switch (action) {
      case 'sheet.activate':
        activeSheet = _sheetOf(arg(0)).name;
        selection = null;
        return '';
      case 'sheet.visibility':
        {
          final s = _sheetOf(arg(0));
          final v = arg(1);
          sheetStates[s.name] = v == 'visible' ? 'visible' : (v == 'hidden' ? 'hidden' : 'veryHidden');
          _changed();
          return '';
        }
      case 'sheet.print':
        {
          final job = printJob();
          final doPrint = printSheet;
          if (doPrint == null) throw ExcelHostError('Impression non prise en charge ici.');
          doPrint(job);
          return '';
        }
      case 'sheet.export-pdf':
        {
          final job = printJob(file: arg(0));
          final doExport = exportPdf ?? printSheet;
          if (doExport == null) throw ExcelHostError('Export PDF non pris en charge ici.');
          doExport(job);
          return '';
        }
      case 'cell.write':
        {
          final r = _ref(arg(0));
          final p = _parseCell(r.value);
          if (p == null) throw ExcelHostError('Référence de cellule invalide : « ${arg(0)} ».');
          _set(r.key, p.c, p.r, arg(1));
          _recalc();
          _changed();
          return '';
        }
      case 'cell.read':
        {
          final r = _ref(arg(0));
          final p = _parseCell(r.value);
          if (p == null) throw ExcelHostError('Référence de cellule invalide : « ${arg(0)} ».');
          return excelText(_get(r.key, p.c, p.r));
        }
      case 'cell.clear':
        {
          final r = _ref(arg(0));
          final parts = r.value.split(':');
          final p = _parseCell(parts[0]);
          final q = _parseCell(parts.length > 1 ? parts[1] : parts[0]);
          if (p == null || q == null) throw ExcelHostError('Plage invalide : « ${arg(0)} ».');
          for (var rr = p.r < q.r ? p.r : q.r; rr <= (p.r > q.r ? p.r : q.r); rr++) {
            for (var cc = p.c < q.c ? p.c : q.c; cc <= (p.c > q.c ? p.c : q.c); cc++) {
              r.key.cells.remove(_addr(cc, rr));
            }
          }
          _recalc();
          _changed();
          return '';
        }
      case 'cell.select':
        {
          final r = _ref(arg(0));
          selection = '${r.key.name}!${r.value.toUpperCase()}';
          return '';
        }
      case 'cell.offset':
        {
          final r = _ref(arg(0));
          final p = _parseCell(r.value);
          if (p == null) throw ExcelHostError('Référence de cellule invalide : « ${arg(0)} ».');
          final dr = int.tryParse(arg(1).trim()) ?? 0;
          final dc = int.tryParse(arg(2).trim()) ?? 0;
          final c = p.c + dc;
          final rr = p.r + dr;
          if (c < 1 || rr < 1) throw ExcelHostError('Décalage hors de la feuille.');
          return '${r.key.name}!${_addr(c, rr)}';
        }
      case 'table.count':
        {
          final t = _tableOf(arg(0));
          return _nums(t, _columnOf(t, arg(1))).length.toString();
        }
      case 'table.max':
        {
          final t = _tableOf(arg(0));
          final v = _nums(t, _columnOf(t, arg(1)));
          return v.isEmpty ? '0' : _fmt(v.reduce((a, b) => a > b ? a : b));
        }
      case 'table.min':
        {
          final t = _tableOf(arg(0));
          final v = _nums(t, _columnOf(t, arg(1)));
          return v.isEmpty ? '0' : _fmt(v.reduce((a, b) => a < b ? a : b));
        }
      case 'table.sum':
        {
          final t = _tableOf(arg(0));
          return _fmt(_nums(t, _columnOf(t, arg(1))).fold<double>(0, (a, b) => a + b));
        }
      case 'table.average':
        {
          final t = _tableOf(arg(0));
          final v = _nums(t, _columnOf(t, arg(1)));
          if (v.isEmpty) throw ExcelHostError('Moyenne d\'une colonne sans nombre.');
          return _fmt(v.fold<double>(0, (a, b) => a + b) / v.length);
        }
      case 'table.row-add':
        {
          final t = _tableOf(arg(0));
          final r = t.last + 1;
          // Comme Excel, les cellules situées sous le tableau descendent d'une ligne.
          final next = <String, WorkbookCell>{};
          t.sheet.cells.forEach((a, cell) {
            final p = _parseCell(a);
            if (p == null) {
              next[a] = cell;
            } else {
              next[_addr(p.c, p.r >= r ? p.r + 1 : p.r)] = cell;
            }
          });
          _replaceCells(t.sheet, next);
          _saveRef(t, r);
          filters.remove(t.def.name);
          _recalc();
          _changed();
          return _rowId(t, r);
        }
      case 'table.cell-write':
        {
          final t = _tableOf(arg(0));
          final r = _rowOfId(t, arg(1));
          _set(t.sheet, _columnOf(t, arg(2)), r, arg(3));
          _recalc();
          _changed();
          return '';
        }
      case 'table.find':
        {
          final t = _tableOf(arg(0));
          final c = _columnOf(t, arg(1));
          final want = arg(2).trim().toLowerCase();
          for (var r = t.header + 1; r <= t.last; r++) {
            if (excelText(_get(t.sheet, c, r)).trim().toLowerCase() == want) return '${t.sheet.name}!${_addr(c, r)}';
          }
          return '';
        }
      case 'row.delete':
        {
          final r = _ref(arg(0));
          final p = _parseCell(r.value);
          if (p == null) throw ExcelHostError('Référence de cellule invalide : « ${arg(0)} ».');
          final sheet = r.key;
          _Tbl? hit;
          for (final d in tables) {
            final t = _tableOf(d.name);
            if (identical(t.sheet, sheet) && p.r > t.header && p.r <= t.last) {
              hit = t;
              break;
            }
          }
          final next = <String, WorkbookCell>{};
          sheet.cells.forEach((a, cell) {
            final q = _parseCell(a);
            if (q == null) {
              next[a] = cell;
            } else if (q.r != p.r) {
              next[_addr(q.c, q.r > p.r ? q.r - 1 : q.r)] = cell;
            }
          });
          _replaceCells(sheet, next);
          if (hit != null) _saveRef(hit, hit.last - 1);
          for (final d in tables) {
            final t = _tableOf(d.name);
            if (identical(t.sheet, sheet) && (hit == null || t.def != hit.def) && t.header > p.r) {
              d.ref = '${_addr(t.c1, t.header - 1)}:${_addr(t.c2, t.last - 1)}';
            }
          }
          _recalc();
          _changed();
          return '';
        }
      case 'record.next':
        return '${_recBlock(_recLink(arg(0))).last + 1}';
      case 'record.count':
        return '${_recBlock(_recLink(arg(0))).data.length}';
      case 'record.find':
        {
          final l = _recLink(arg(0));
          final hit = _recFind(l, _recPairs(l, args.sublist(1)));
          return hit == null ? '' : '$hit';
        }
      case 'record.add':
        return _recAdd(arg(0), args.sublist(1), false);
      case 'record.add-unique':
        return _recAdd(arg(0), args.sublist(1), true);
      case 'record.update':
        {
          final l = _recLink(arg(0));
          final row = _recRowNumber(arg(1));
          if (!_recBlock(l).data.contains(row)) throw ExcelHostError('L\'enregistrement n\'existe plus.');
          _recPairs(l, args.sublist(2)).forEach((int c, String v) => _recSet(l.sheet, c, row, v));
          _recalc();
          _changed();
          return '';
        }
      case 'record.delete':
        _recDelete(arg(0), arg(1));
        return '';
      case 'table.sort':
        {
          final t = _tableOf(arg(0));
          final key = _columnOf(t, arg(1));
          final dir = arg(2) == 'desc' ? -1 : 1;
          final rows = <List<WorkbookCell?>>[];
          for (var r = t.header + 1; r <= t.last; r++) {
            rows.add(<WorkbookCell?>[for (var c = t.c1; c <= t.c2; c++) t.sheet.cells[_addr(c, r)]]);
          }
          final k = key - t.c1;
          int cmp(List<WorkbookCell?> x, List<WorkbookCell?> y) {
            final a = x[k]?.value;
            final b = y[k]?.value;
            final ea = a == null || a == '';
            final eb = b == null || b == '';
            if (ea || eb) return ea == eb ? 0 : (ea ? 1 : -1); // vides en dernier
            final na = a is num;
            final nb = b is num;
            if (na && nb) return (a as num).compareTo(b as num) * dir;
            if (na != nb) return (na ? -1 : 1) * dir;
            return a.toString().toLowerCase().compareTo(b.toString().toLowerCase()) * dir;
          }

          final indexed = <MapEntry<int, List<WorkbookCell?>>>[for (var i = 0; i < rows.length; i++) MapEntry<int, List<WorkbookCell?>>(i, rows[i])];
          indexed.sort((x, y) {
            final c = cmp(x.value, y.value);
            return c != 0 ? c : x.key - y.key;
          });
          for (var i = 0; i < indexed.length; i++) {
            final cells = indexed[i].value;
            for (var j = 0; j < cells.length; j++) {
              final a = _addr(t.c1 + j, t.header + 1 + i);
              final cell = cells[j];
              if (cell != null) {
                t.sheet.cells[a] = cell;
              } else {
                t.sheet.cells.remove(a);
              }
            }
          }
          _recalc();
          _changed();
          return '';
        }
      case 'table.filter':
        {
          final t = _tableOf(arg(0));
          filters[t.def.name] = ExcelFilter(t.def.name, _columnOf(t, arg(1)), arg(2));
          _changed();
          return '';
        }
      case 'table.filter-clear':
        filters.remove(_tableOf(arg(0)).def.name);
        _changed();
        return '';
      case 'workbook.save':
        saved++;
        _dirty = true;
        flushSave();
        return '';
      case 'workbook.path':
        return '';
      case 'app.quit':
        quitRequested = true;
        flushSave();
        final quit = quitApp;
        if (quit != null) quit();
        return '';
      case 'app.visible':
        appVisible = arg(0) == 'true';
        return '';
      case 'app.option':
        appOptions[arg(0)] = arg(1) == 'true';
        return '';
      case 'app.speak':
        {
          spoken.add(arg(0));
          final say = speak;
          if (say != null && arg(0).trim().isNotEmpty) say(arg(0));
          return '';
        }
      case 'form.close':
        final close = closeInterface;
        if (close != null) close();
        return '';
      default:
        throw ExcelHostError('Action « Classeur » non prise en charge : « $action ».');
    }
  }


  /// Travail d'impression de la feuille active : zone d'impression importée (première zone) ou plage utilisée, orientation, papier,
  /// dimensions et cellules à imprimer. `file` : nom du PDF demandé (le chemin est ignoré, « .pdf » ajouté ; sinon « Feuille.pdf »).
  SheetPrintJob printJob({String? file}) {
    final sheet = _sheetOf(activeSheet);
    final layout = _layouts[sheet.name];
    _Span? span = layout?.printArea == null ? null : _parseRange(layout!.printArea!);
    span ??= layout?.range == null ? null : _parseRange(layout!.range!);
    if (span == null) {
      var c1 = 1 << 30, r1 = 1 << 30, c2 = 0, r2 = 0;
      for (final a in sheet.cells.keys) {
        final p = _parseCell(a);
        if (p == null) continue;
        if (p.c < c1) c1 = p.c;
        if (p.c > c2) c2 = p.c;
        if (p.r < r1) r1 = p.r;
        if (p.r > r2) r2 = p.r;
      }
      if (c2 == 0) throw ExcelHostError('La feuille « ${sheet.name} » est vide : rien à imprimer.');
      span = _Span(c1, r1, c2, r2);
    }
    final cols = span.c2 - span.c1 + 1;
    final rows = span.r2 - span.r1 + 1;
    if (cols > 200 || rows > 2000) throw ExcelHostError('Zone d\'impression trop grande (${_addr(span.c1, span.r1)}:${_addr(span.c2, span.r2)}).');
    // Largeurs : caractères Excel -> points (1 caractère ≈ 7 px + 5 px de marge, 1 px = 0,75 pt) ; défaut 8,43 caractères.
    final colWidths = <double>[
      for (var c = span.c1; c <= span.c2; c++) (layout?.hiddenCols.contains(c) ?? false) ? 0.0 : ((layout?.colWidthChars[c] ?? 8.43) * 7 + 5) * 0.75,
    ];
    final rowHeights = <double>[
      for (var r = span.r1; r <= span.r2; r++) (sheet.hiddenRows.contains(r) || (layout?.hiddenRows.contains(r) ?? false)) ? 0.0 : (layout?.rowHeightPts[r] ?? 15.0),
    ];
    // Fusions dont la cellule d'angle est dans la zone : la cellule d'angle s'étend, les autres sont masquées.
    final covered = <String>{};
    final spans = <String, _Span>{};
    for (final m in layout?.merges ?? const <String>[]) {
      final g = _parseRange(m);
      if (g == null || g.c1 < span.c1 || g.c1 > span.c2 || g.r1 < span.r1 || g.r1 > span.r2) continue;
      final clipped = _Span(g.c1, g.r1, g.c2 > span.c2 ? span.c2 : g.c2, g.r2 > span.r2 ? span.r2 : g.r2);
      spans[_addr(g.c1, g.r1)] = clipped;
      for (var r = clipped.r1; r <= clipped.r2; r++) {
        for (var c = clipped.c1; c <= clipped.c2; c++) {
          if (c != clipped.c1 || r != clipped.r1) covered.add(_addr(c, r));
        }
      }
    }
    final cells = <SheetPrintCell>[];
    for (var r = span.r1; r <= span.r2; r++) {
      for (var c = span.c1; c <= span.c2; c++) {
        final a = _addr(c, r);
        if (covered.contains(a)) continue;
        final cell = sheet.cells[a];
        final style = layout?.styles[a];
        final text = cell == null ? '' : excelText(cell.value);
        if (text.isEmpty && style == null) continue;
        final g = spans[a];
        final align = style?['h'] is String ? style!['h'] as String : (cell?.value is num ? 'right' : 'left');
        cells.add(SheetPrintCell(
          c - span.c1,
          r - span.r1,
          g == null ? 1 : g.c2 - g.c1 + 1,
          g == null ? 1 : g.r2 - g.r1 + 1,
          text,
          bold: style?['b'] == true,
          align: align == 'center' || align == 'right' ? align : 'left',
          fill: style?['f'] is int ? style!['f'] as int : null,
          border: style?['bd'] == true,
        ));
      }
    }
    final base = (file ?? '').replaceAll(RegExp(r'^.*[\\/]'), '').replaceAll(RegExp(r'[<>:"|?*]'), '_').trim();
    final fileName = base.isEmpty ? '${sheet.name}.pdf' : (RegExp(r'\.pdf$', caseSensitive: false).hasMatch(base) ? base : '$base.pdf');
    return SheetPrintJob(
      sheetName: sheet.name,
      area: '${_addr(span.c1, span.r1)}:${_addr(span.c2, span.r2)}',
      orientation: layout?.orientation == 'landscape' ? 'landscape' : 'portrait',
      paperSize: layout?.paperSize,
      fileName: fileName,
      colWidths: colWidths,
      rowHeights: rowHeights,
      cells: cells,
    );
  }

  /// Lignes (numéros de feuille) d'un tableau visibles compte tenu de son filtre.
  List<int> visibleRows(String tableName) {
    final t = _tableOf(tableName);
    final f = filters[t.def.name];
    final out = <int>[];
    for (var r = t.header + 1; r <= t.last; r++) {
      if (f == null || excelMatchesFilterValue(_get(t.sheet, f.column, r), f.value)) out.add(r);
    }
    return out;
  }

  /// Filtre actif du tableau dont la plage commence à `range` (« B9:J13 » ou « B9 ») sur la feuille, ou null.
  ExcelFilter? filterOfRange(String sheetName, String range) {
    final start = range.split(':')[0].replaceAll(r'$', '').toUpperCase();
    for (final d in tables) {
      final f = filters[d.name];
      if (f == null || d.sheet.toLowerCase() != sheetName.toLowerCase()) continue;
      if (d.ref.split(':')[0].replaceAll(r'$', '').toUpperCase() != start) continue;
      return f;
    }
    return null;
  }

  /// Nom du tableau déclaré (ListObject) dont la plage commence à `range` sur la feuille, ou '' si aucun (ajout / saisie de ligne).
  String tableNameOfRange(String sheetName, String range) {
    final start = range.split(':')[0].replaceAll(r'$', '').toUpperCase();
    for (final d in tables) {
      if (d.sheet.toLowerCase() == sheetName.toLowerCase() && d.ref.split(':')[0].replaceAll(r'$', '').toUpperCase() == start) return d.name;
    }
    return '';
  }

  /// Texte d'une cellule (« A1 » de la feuille donnée) pour l'affichage.
  String cellText(String sheetName, String address) {
    final name = _findSheetName(sheetName);
    if (name == null) return '';
    return excelText(workbook.read(name, address));
  }

  /// Enregistrements d'une plage (première ligne = en-têtes) pour un composant tableau, filtre du tableau appliqué.
  List<Map<String, dynamic>> rangeRecords(String sheetName, String range) {
    final name = _findSheetName(sheetName);
    if (name == null) return const <Map<String, dynamic>>[];
    final parts = range.split(':');
    final p = _parseCell(parts[0]);
    final q = _parseCell(parts.length > 1 ? parts[1] : parts[0]);
    if (p == null || q == null) return const <Map<String, dynamic>>[];
    final sheet = workbook.sheets.firstWhere((s) => s.name == name);
    // La plage suit le tableau déclaré s'il agrandit / réduit la zone (lignes ajoutées ou supprimées).
    var lastRow = q.r;
    ExcelTableDef? def;
    for (final d in tables) {
      if (d.sheet.toLowerCase() == name.toLowerCase() && d.ref.split(':')[0].replaceAll(r'$', '').toUpperCase() == _addr(p.c, p.r)) {
        def = d;
        break;
      }
    }
    if (def != null) {
      final pq = def.ref.split(':');
      final e = _parseCell(pq.length > 1 ? pq[1] : pq[0]);
      if (e != null) lastRow = e.r;
    }
    final headers = <int, String>{};
    for (var c = p.c; c <= q.c; c++) {
      final h = excelText(_get(sheet, c, p.r)).trim();
      if (h.isNotEmpty) headers[c] = h;
    }
    final filter = def == null ? null : filters[def.name];
    final out = <Map<String, dynamic>>[];
    for (var r = p.r + 1; r <= lastRow; r++) {
      if (filter != null && !excelMatchesFilterValue(_get(sheet, filter.column, r), filter.value)) continue;
      final record = <String, dynamic>{'id': '${def?.name ?? sheetName}:$r'};
      headers.forEach((c, h) => record[h] = excelText(_get(sheet, c, r)));
      out.add(record);
    }
    return out;
  }
}

/// Construit l'hôte depuis la configuration embarquée (`excelWorkbook`, `excelTables`, `excelSheetStates`) ; null si absente.
BerkiosExcelHost? createBerkiosExcelHost(Map<String, dynamic> project, {String? activeSheet, void Function()? onChange}) {
  final raw = project['excelWorkbook'];
  if (raw is! Map) return null;
  final workbook = BerkiosWorkbook.fromJson(raw);
  if (workbook.isEmpty) return null;
  final defs = <ExcelTableDef>[];
  final rawTables = project['excelTables'];
  if (rawTables is List) {
    for (final t in rawTables) {
      if (t is Map && t['name'] is String && t['sheet'] is String && t['ref'] is String) {
        defs.add(ExcelTableDef(t['name'] as String, t['sheet'] as String, t['ref'] as String));
      }
    }
  }
  final states = <String, String>{};
  final rawStates = project['excelSheetStates'];
  if (rawStates is Map) rawStates.forEach((k, v) => states[k.toString()] = v.toString());
  final host = BerkiosExcelHost(workbook, defs, states, activeSheet: activeSheet, onChange: onChange);
  final rawSheets = raw['sheets'];
  if (rawSheets is List) {
    for (final sh in rawSheets) {
      if (sh is Map && sh['name'] is String) host._layouts[sh['name'] as String] = _layoutOf(sh);
    }
  }
  return host;
}

/// Mise en page embarquée d'une feuille (`range`, `print`, `merges`, `columns`, `rows`, `styles` : voir excelEmbedConfig).
_SheetLayout _layoutOf(Map sh) {
  final layout = _SheetLayout();
  if (sh['range'] is String) layout.range = sh['range'] as String;
  final setup = sh['print'];
  if (setup is Map) {
    final areas = setup['areas'];
    if (areas is List && areas.isNotEmpty && areas.first is String) layout.printArea = areas.first as String;
    if (setup['orientation'] == 'landscape') layout.orientation = 'landscape';
    final paper = setup['paperSize'];
    layout.paperSize = paper is num ? paper.toInt() : int.tryParse(paper?.toString() ?? '');
  }
  final merges = sh['merges'];
  if (merges is List) {
    for (final m in merges) {
      if (m is String) layout.merges.add(m);
    }
  }
  final columns = sh['columns'];
  if (columns is List) {
    for (final c in columns) {
      if (c is! Map || c['index'] is! num) continue;
      final i = (c['index'] as num).toInt();
      if (c['hidden'] == true) layout.hiddenCols.add(i);
      if (c['width'] is num && (c['width'] as num) > 0) layout.colWidthChars[i] = (c['width'] as num).toDouble();
    }
  }
  final rows = sh['rows'];
  if (rows is List) {
    for (final r in rows) {
      if (r is! Map || r['index'] is! num) continue;
      final i = (r['index'] as num).toInt();
      if (r['hidden'] == true) layout.hiddenRows.add(i);
      if (r['height'] is num && (r['height'] as num) > 0) layout.rowHeightPts[i] = (r['height'] as num).toDouble();
    }
  }
  final styles = sh['styles'];
  if (styles is Map) {
    styles.forEach((addr, st) {
      if (st is! Map) return;
      final out = <String, dynamic>{};
      if (st['b'] == true) out['b'] = true;
      if (st['h'] is String) out['h'] = st['h'];
      if (st['bd'] == true) out['bd'] = true;
      final fill = st['f'] is String ? int.tryParse(st['f'] as String, radix: 16) : null;
      if (fill != null) out['f'] = fill & 0xFFFFFF;
      if (out.isNotEmpty) layout.styles[addr.toString().toUpperCase()] = out;
    });
  }
  return layout;
}
