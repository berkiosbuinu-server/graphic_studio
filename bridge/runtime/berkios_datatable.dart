// BERKIOS GRAPHIC — moteur du composant « Tableau de données » (DataTable) pour l'application Flutter.
// Port en Dart de studio/src/model/datatable.ts : mêmes colonnes typées, mêmes opérations (commandes dt-*), mêmes messages.
// Aucune dépendance Flutter : ce fichier ne contient que la logique (testable en Dart pur). L'affichage est dans lib/main.dart.
import 'dart:convert';
import 'dart:math' as math;

class DataTableError implements Exception {
  DataTableError(this.message);
  final String message;
  @override
  String toString() => message;
}

Never _fail(String message) => throw DataTableError(message);

const int dtMaxRows = 100000;
const int dtMaxColumns = 100;
const List<int> dtPageSizes = <int>[5, 10, 25, 50, 100];

const Map<String, String> _typeWords = <String, String>{
  'texte': 'text', 'text': 'text', 'string': 'text',
  'nombre': 'number', 'number': 'number', 'entier': 'number', 'decimal': 'number', 'int': 'number', 'float': 'number',
  'monnaie': 'currency', 'devise': 'currency', 'currency': 'currency', 'montant': 'currency', 'prix': 'currency',
  'pourcentage': 'percent', 'pourcent': 'percent', 'percent': 'percent', '%': 'percent',
  'date': 'date', 'jour': 'date',
  'booleen': 'boolean', 'boolean': 'boolean', 'bool': 'boolean', 'vrai-faux': 'boolean', 'case': 'boolean',
  'badge': 'badge', 'etiquette': 'badge', 'statut': 'badge', 'status': 'badge',
  'progression': 'progress', 'progress': 'progress', 'barre': 'progress',
};
const Map<String, String> _colorWords = <String, String>{
  'vert': 'green', 'green': 'green', 'orange': 'amber', 'ambre': 'amber', 'amber': 'amber', 'jaune': 'amber', 'yellow': 'amber',
  'rouge': 'red', 'red': 'red', 'bleu': 'blue', 'blue': 'blue', 'violet': 'violet', 'purple': 'violet', 'gris': 'gray', 'gray': 'gray', 'grey': 'gray',
};
const Set<String> _trueWords = <String>{'true', 'vrai', 'oui', 'yes', '1', 'on', 'x', '✓', '✔'};
const Set<String> _falseWords = <String>{'false', 'faux', 'non', 'no', '0', 'off', ''};

const Map<String, String> _accentMap = <String, String>{
  'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e',
  'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
  'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y', 'œ': 'oe', 'æ': 'ae',
};

/// Minuscules sans accents (comparaison de mots, recherche, tri).
String dtNorm(Object? value) {
  final lower = (value == null ? '' : value.toString()).toLowerCase().trim();
  final buf = StringBuffer();
  for (final rune in lower.runes) {
    final ch = String.fromCharCode(rune);
    buf.write(_accentMap[ch] ?? ch);
  }
  return buf.toString();
}

/// Texte d'un nombre sans « .0 » inutile (12.0 → « 12 »), comme String(12) en JavaScript.
String dtNumText(num n) {
  if (n is int) return n.toString();
  if (n.isNaN || n.isInfinite) return n.toString();
  if (n == n.truncateToDouble() && n.abs() < 1e15) return n.toInt().toString();
  return n.toString();
}

/// Les nombres entiers restent des int (jsonEncode écrit 12 et non 12.0).
num _normNum(num n) => n is double && n == n.truncateToDouble() && n.abs() < 1e15 ? n.toInt() : n;

String dtParseType(String word) {
  final t = _typeWords[dtNorm(word)];
  if (t == null) _fail('Type de colonne inconnu : « ' + word.trim() + ' ». Types : texte, nombre, monnaie, pourcentage, date, booleen, badge, progression.');
  return t;
}

/// vrai / faux / null (valeur non reconnue).
bool? dtParseBoolean(Object? value) {
  if (value is bool) return value;
  if (value is num) return value != 0;
  final w = dtNorm(value);
  if (_trueWords.contains(w)) return true;
  if (_falseWords.contains(w)) return false;
  return null;
}

/// Nombre depuis « 1 234,5 », « 1234.5 » ou « 12 % » ; NaN si impossible.
double dtParseNumeric(Object? value) {
  if (value is num) return value.toDouble();
  if (value is bool) return value ? 1 : 0;
  final t = (value == null ? '' : value.toString()).replaceAll(RegExp('[\\s\u00a0\u202f]'), '').replaceAll(RegExp(r'%$'), '').replaceFirst(',', '.');
  if (t.isEmpty) return double.nan;
  return double.tryParse(t) ?? double.nan;
}

/// Date AAAA-MM-JJ[ HH:mm[:ss]] ou JJ/MM/AAAA → millisecondes ; null si impossible.
int? dtParseDate(Object? value) {
  final t = (value == null ? '' : value.toString()).trim();
  var m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?').firstMatch(t);
  if (m != null) {
    return DateTime(int.parse(m[1]!), int.parse(m[2]!), int.parse(m[3]!), int.parse(m[4] ?? '0'), int.parse(m[5] ?? '0'), int.parse(m[6] ?? '0')).millisecondsSinceEpoch;
  }
  m = RegExp(r'^(\d{1,2})/(\d{1,2})/(\d{4})$').firstMatch(t);
  if (m != null) return DateTime(int.parse(m[3]!), int.parse(m[2]!), int.parse(m[1]!)).millisecondsSinceEpoch;
  return null;
}

String _prettify(String key) {
  final t = key.replaceAll(RegExp(r'[_-]+'), ' ').replaceAllMapped(RegExp(r'([a-zà-ÿ])([A-Z])'), (m) => m[1]! + ' ' + m[2]!).trim();
  return t.isEmpty ? key : t[0].toUpperCase() + t.substring(1);
}

final RegExp _keyRe = RegExp(r'^[\p{L}_][\p{L}\p{N}_-]*$', unicode: true);
String _safeKey(String raw) {
  final k = raw.trim();
  if (k.isEmpty) _fail('Une colonne doit avoir un nom.');
  if (k == '__proto__' || k == 'constructor' || k == 'prototype') _fail('Nom de colonne interdit : « ' + k + ' ».');
  if (!_keyRe.hasMatch(k)) _fail('Nom de colonne invalide : « ' + k + ' » (lettres, chiffres, _ et - ; commence par une lettre).');
  return k;
}

class DtColumn {
  DtColumn(this.key, this.label, this.type);
  String key;
  String label;
  /// text | number | currency | percent | date | boolean | badge | progress
  String type;
  String? align; // left | center | right
  int? width;
  bool sortable = true;
  int? decimals;
  String? currency;
  Map<String, String>? badges;
  bool hidden = false;
  bool readonly = false;
  bool get isNumeric => type == 'number' || type == 'currency' || type == 'percent' || type == 'progress';
}

class DtRecord {
  DtRecord(this.id, this.values);
  final String id;
  final Map<String, dynamic> values;
}

class DtOptions {
  bool striped = true;
  bool hoverable = true;
  String density = 'normal'; // compact | normal | comfortable
  String selection = 'none'; // none | single | multiple
  bool searchable = true;
  int pageSize = 10;
  bool stickyHeader = true;
  String emptyText = 'Aucune donnée à afficher.';
  String locale = 'fr-FR';
  bool rowNumbers = false;
  bool editable = false;
  bool resizable = true;
}

class DtView {
  DtView(this.rows, this.total, this.filtered, this.page, this.pageCount, this.from, this.to);
  final List<DtRecord> rows;
  final int total, filtered, page, pageCount, from, to;
}

class DtLastEdit {
  DtLastEdit(this.id, this.column, this.value, this.previous);
  final String id, column;
  final dynamic value, previous;
}

/// Colonnes depuis « cle:Libellé:type:option, … » (une par virgule ou par ligne) ou un tableau JSON.
List<DtColumn> dtParseColumns(Object? input) {
  List<dynamic> raw;
  if (input is List) {
    raw = input;
  } else {
    final text = (input == null ? '' : input.toString()).trim();
    if (text.isEmpty) return <DtColumn>[];
    if (text.startsWith('[')) {
      try {
        final decoded = jsonDecode(text);
        if (decoded is! List) _fail('Colonnes : un tableau JSON est attendu.');
        raw = decoded;
      } on FormatException {
        _fail('Colonnes : JSON invalide.');
      }
    } else {
      raw = text.split(RegExp(r'[\n,]')).map((s) => s.trim()).where((s) => s.isNotEmpty).toList();
    }
  }
  if (raw.length > dtMaxColumns) _fail('Trop de colonnes (' + dtMaxColumns.toString() + ' au plus).');
  final seen = <String>{};
  final out = <DtColumn>[];
  for (final entry in raw) {
    DtColumn col;
    if (entry is String) {
      final parts = entry.split(':').map((s) => s.trim()).toList();
      String part(int i) => i < parts.length ? parts[i] : '';
      final key = _safeKey(part(0));
      var label = part(1).isEmpty ? _prettify(key) : part(1);
      String? align;
      if (RegExp(r'^[<>=]').hasMatch(label)) {
        align = label[0] == '>' ? 'right' : label[0] == '<' ? 'left' : 'center';
        label = label.substring(1).trim();
        if (label.isEmpty) label = _prettify(key);
      }
      col = DtColumn(key, label, part(2).isEmpty ? 'text' : dtParseType(part(2)));
      col.align = align;
      final o1 = part(3), o2 = part(4);
      if (col.type == 'currency') {
        if (RegExp(r'^[A-Za-z]{3}$').hasMatch(o1)) {
          col.currency = o1.toUpperCase();
        } else if (RegExp(r'^\d+$').hasMatch(o1)) {
          col.decimals = int.parse(o1);
        }
        if (RegExp(r'^\d+$').hasMatch(o2)) col.decimals = int.parse(o2);
      } else if ((col.type == 'number' || col.type == 'percent') && RegExp(r'^\d+$').hasMatch(o1)) {
        col.decimals = int.parse(o1);
      }
    } else if (entry is Map) {
      dynamic pick(List<String> names) {
        for (final n in names) {
          if (entry.containsKey(n)) return entry[n];
        }
        return null;
      }
      final key = _safeKey((pick(<String>['key', 'cle', 'name', 'nom']) ?? '').toString());
      final label = pick(<String>['label', 'libelle', 'libellé']);
      final type = pick(<String>['type']);
      col = DtColumn(key, label == null ? _prettify(key) : label.toString(), type == null ? 'text' : dtParseType(type.toString()));
      final align = dtNorm(pick(<String>['align', 'alignement']));
      if (align == 'left' || align == 'gauche') {
        col.align = 'left';
      } else if (align == 'right' || align == 'droite') {
        col.align = 'right';
      } else if (align == 'center' || align == 'centre') {
        col.align = 'center';
      }
      final width = dtParseNumeric(pick(<String>['width', 'largeur']));
      if (width.isFinite && width >= 40 && width <= 1200) col.width = width.round();
      if (pick(<String>['sortable', 'triable']) == false) col.sortable = false;
      final decRaw = pick(<String>['decimals', 'decimales', 'décimales']);
      if (decRaw != null) {
        final dec = dtParseNumeric(decRaw);
        if (dec.isFinite && dec == dec.roundToDouble() && dec >= 0 && dec <= 10) col.decimals = dec.toInt();
      }
      final cur = (pick(<String>['currency', 'devise']) ?? '').toString();
      if (RegExp(r'^[A-Za-z]{3}$').hasMatch(cur)) col.currency = cur.toUpperCase();
      if (pick(<String>['readonly', 'lectureSeule', 'lecture-seule']) == true) col.readonly = true;
      if (pick(<String>['hidden', 'masquee', 'masquée']) == true) col.hidden = true;
      final badges = pick(<String>['badges', 'couleurs']);
      if (badges is Map) {
        col.badges = <String, String>{};
        badges.forEach((value, color) {
          final c = _colorWords[dtNorm(color)];
          if (c != null) col.badges![value.toString()] = c;
        });
      }
    } else {
      _fail('Colonne invalide : un texte « cle:Libellé:type » ou un objet est attendu.');
    }
    if (col.label.length > 80) col.label = col.label.substring(0, 80);
    if (!seen.add(col.key)) _fail('Colonne en double : « ' + col.key + ' ».');
    out.add(col);
  }
  return out;
}

/// Lit un texte CSV (guillemets, séparateur « ; » « , » tabulation ou « | » détecté).
List<List<String>> dtParseCsv(String text) {
  final src = text.startsWith('\ufeff') ? text.substring(1) : text;
  if (src.trim().isEmpty) return <List<String>>[];
  final firstLine = src.split(RegExp(r'\r?\n')).first;
  var delim = ',';
  var best = 0;
  for (final d in <String>[';', '\t', '|', ',']) {
    final n = d.allMatches(firstLine).length;
    if (n > best) { best = n; delim = d; }
  }
  final rows = <List<String>>[];
  var row = <String>[];
  final cell = StringBuffer();
  var quoted = false;
  for (var i = 0; i < src.length; i++) {
    final ch = src[i];
    if (quoted) {
      if (ch == '"') {
        if (i + 1 < src.length && src[i + 1] == '"') { cell.write('"'); i++; } else { quoted = false; }
      } else {
        cell.write(ch);
      }
    } else if (ch == '"' && cell.isEmpty) {
      quoted = true;
    } else if (ch == delim) {
      row.add(cell.toString()); cell.clear();
    } else if (ch == '\n' || ch == '\r') {
      if (ch == '\r' && i + 1 < src.length && src[i + 1] == '\n') i++;
      row.add(cell.toString()); cell.clear();
      if (row.length > 1 || row[0] != '') rows.add(row);
      row = <String>[];
    } else {
      cell.write(ch);
    }
  }
  if (quoted) _fail('CSV : guillemet non fermé.');
  row.add(cell.toString());
  if (row.length > 1 || row[0] != '') rows.add(row);
  if (rows.length > dtMaxRows + 1) _fail('Trop de lignes (' + dtMaxRows.toString() + ' au plus).');
  return rows;
}

String _csvCell(String value, String delim) => RegExp('["\r\n]').hasMatch(value) || value.contains(delim) ? '"' + value.replaceAll('"', '""') + '"' : value;

String _groupFormat(double v, int minFrac, int maxFrac, String locale) {
  final fr = locale.toLowerCase().startsWith('fr');
  final sepGroup = fr ? '\u202f' : ',';
  final sepDec = fr ? ',' : '.';
  final s = v.abs().toStringAsFixed(maxFrac);
  var intPart = s;
  var frac = '';
  final dot = s.indexOf('.');
  if (dot >= 0) { intPart = s.substring(0, dot); frac = s.substring(dot + 1); }
  while (frac.length > minFrac && frac.endsWith('0')) { frac = frac.substring(0, frac.length - 1); }
  final buf = StringBuffer();
  for (var i = 0; i < intPart.length; i++) {
    if (i > 0 && (intPart.length - i) % 3 == 0) buf.write(sepGroup);
    buf.write(intPart[i]);
  }
  final negative = v < 0 && double.parse(s) != 0;
  return (negative ? '-' : '') + buf.toString() + (frac.isEmpty ? '' : sepDec + frac);
}

int _naturalCompare(String a, String b) {
  final chunk = RegExp(r'\d+|\D+');
  final pa = chunk.allMatches(a).map((m) => m[0]!).toList();
  final pb = chunk.allMatches(b).map((m) => m[0]!).toList();
  for (var i = 0; i < math.min(pa.length, pb.length); i++) {
    final x = pa[i], y = pb[i];
    final xn = int.tryParse(x), yn = int.tryParse(y);
    final c = xn != null && yn != null ? xn.compareTo(yn) : x.compareTo(y);
    if (c != 0) return c;
  }
  return pa.length.compareTo(pb.length);
}

/// Couleur d'un badge : table de la colonne, sinon choisie d'après le texte (même mot = même couleur).
String dtBadgeColor(DtColumn col, String value) {
  final mapped = col.badges?[value];
  if (mapped != null) return mapped;
  final w = dtNorm(value);
  if (col.badges != null) {
    for (final e in col.badges!.entries) {
      if (dtNorm(e.key) == w) return e.value;
    }
  }
  if (RegExp(r'^(paye|payee|actif|active|termine|terminee|valide|validee|ok|disponible|en stock|livre|livree|accepte|done|paid|success)').hasMatch(w)) return 'green';
  if (RegExp(r'^(en attente|attente|en cours|pending|brouillon|partiel|a payer|a valider)|\b(faible|bas|low)\b').hasMatch(w)) return 'amber';
  if (RegExp(r'^(annule|annulee|refuse|refusee|rejete|erreur|echec|impaye|en retard|retard|rupture|bloque|inactif|cancel|failed|overdue)').hasMatch(w)) return 'red';
  const palette = <String>['blue', 'violet', 'gray', 'green', 'amber', 'red'];
  var hash = 0;
  for (final r in w.runes) { hash = (hash * 31 + r) & 0xffffffff; }
  return palette[hash % 3];
}

class BerkiosDataTable {
  BerkiosDataTable();

  List<DtColumn> columns = <DtColumn>[];
  final DtOptions options = DtOptions();
  List<DtRecord> rows = <DtRecord>[];
  String query = '';
  /// null ou (clé, croissant)
  String? sortKey;
  bool sortAsc = true;
  Map<String, String> filters = <String, String>{};
  int page = 0;
  final Set<String> selected = <String>{};
  bool loading = false;
  Map<String, String> footer = <String, String>{};
  String lastId = '';
  String? editingId;
  String? editingKey;
  DtLastEdit? lastEdit;
  String notice = '';
  int _counter = 0;
  int revision = 0;

  void touch() { revision++; }

  // ── colonnes ──
  void setColumns(Object? input) {
    columns = dtParseColumns(input);
    sortKey = null; filters = <String, String>{}; footer = <String, String>{}; page = 0;
    rows = <DtRecord>[for (final r in rows) DtRecord(r.id, _coerceRecord(r.values))];
    touch();
  }

  DtColumn? _columnOrNull(String key) {
    for (final c in columns) { if (c.key == key) return c; }
    return null;
  }

  DtColumn column(String key) {
    final k = dtNorm(key);
    for (final c in columns) { if (dtNorm(c.key) == k) return c; }
    for (final c in columns) { if (dtNorm(c.label) == k) return c; }
    if (RegExp(r'^\d+$').hasMatch(key.trim())) {
      final i = int.parse(key.trim()) - 1;
      if (i >= 0 && i < columns.length) return columns[i];
    }
    _fail('Colonne introuvable : « ' + key.trim() + ' ». Colonnes : ' + (columns.isEmpty ? '(aucune — utilisez dt-colonnes)' : columns.map((c) => c.key).join(', ')) + '.');
  }

  // ── valeurs ──
  dynamic coerce(DtColumn col, dynamic value) {
    if (value == null) return null;
    switch (col.type) {
      case 'number':
      case 'currency':
      case 'percent':
      case 'progress': {
        if (value is String && value.trim().isEmpty) return null;
        final n = dtParseNumeric(value);
        if (!n.isFinite) _fail('« ' + value.toString() + " » n'est pas un nombre (colonne " + col.key + ').');
        return _normNum(n);
      }
      case 'boolean': {
        final b = dtParseBoolean(value);
        if (b == null) _fail('« ' + value.toString() + " » n'est pas un booléen (colonne " + col.key + ') : vrai/faux, oui/non.');
        return b;
      }
      case 'date': {
        if (value is String && value.trim().isEmpty) return null;
        final ms = dtParseDate(value);
        if (ms == null) _fail('« ' + value.toString() + " » n'est pas une date (colonne " + col.key + ') : AAAA-MM-JJ ou JJ/MM/AAAA.');
        final d = DateTime.fromMillisecondsSinceEpoch(ms);
        return d.year.toString().padLeft(4, '0') + '-' + d.month.toString().padLeft(2, '0') + '-' + d.day.toString().padLeft(2, '0');
      }
      default:
        if (value is Map || value is List) return jsonEncode(value);
        return value is num ? dtNumText(value) : value.toString();
    }
  }

  Map<String, dynamic> _coerceRecord(Map<String, dynamic> values) {
    final out = <String, dynamic>{};
    for (final col in columns) { out[col.key] = coerce(col, values[col.key]); }
    return out;
  }

  String _newId(Object? wanted) {
    if (wanted != null && wanted.toString().trim().isNotEmpty) {
      final id = wanted.toString().trim();
      if (rows.any((r) => r.id == id)) _fail('Identifiant déjà utilisé : « ' + id + ' ».');
      return id;
    }
    String id;
    do { id = 'r' + (++_counter).toString(); } while (rows.any((r) => r.id == id));
    return id;
  }

  /// Colonnes déduites des clés (et des types des valeurs) d'un échantillon de lignes.
  List<DtColumn> _inferFrom(List<Map<String, dynamic>> sample) {
    final keys = <String>[];
    for (final r in sample.take(50)) {
      for (final k in r.keys) { if (k != 'id' && k != '__id' && !keys.contains(k)) keys.add(k); }
    }
    return <DtColumn>[for (final k in keys.take(dtMaxColumns)) _inferColumn(k, sample)];
  }

  DtColumn _inferColumn(String k, List<Map<String, dynamic>> sample) {
    final vals = sample.map((r) => r[k]).where((v) => v != null && v != '').toList();
    var type = 'text';
    if (vals.isNotEmpty && vals.every((v) => v is num || (v is String && dtParseNumeric(v).isFinite && RegExp(r'^[-+]?[\d\s.,]+$').hasMatch(v)))) {
      type = 'number';
    } else if (vals.isNotEmpty && vals.every((v) => v is bool)) {
      type = 'boolean';
    } else if (vals.isNotEmpty && vals.every((v) => v is String && dtParseDate(v) != null)) {
      type = 'date';
    }
    return DtColumn(_safeKey(_cleanKey(k)), _prettify(k), type);
  }

  static String _cleanKey(String k) {
    final clean = k.replaceAll(RegExp(r'[^\p{L}\p{N}_-]+', unicode: true), '_').replaceFirst(RegExp(r'^[^\p{L}_]+', unicode: true), '');
    return clean.isEmpty ? 'col' : clean;
  }

  // ── remplissage ──
  /// Remplace les données : JSON (liste d'objets ou de listes) ou liste Dart équivalente. Retourne le nombre de lignes.
  int setRows(Object? input) {
    dynamic data;
    if (input is String) {
      final t = input.trim();
      if (t.isEmpty) {
        data = <dynamic>[];
      } else {
        try {
          data = jsonDecode(t);
        } on FormatException {
          _fail('Données : JSON invalide (attendu : [ {"colonne": valeur}, … ] ou [ [valeur, …], … ]).');
        }
      }
    } else {
      data = input;
    }
    if (data is! List) _fail('Données : un tableau JSON est attendu.');
    final list = data as List;
    if (list.length > dtMaxRows) _fail('Trop de lignes (' + dtMaxRows.toString() + ' au plus).');
    final objects = <Map<String, dynamic>>[];
    for (var i = 0; i < list.length; i++) {
      final r = list[i];
      if (r is List) {
        if (columns.isEmpty) _fail('Ligne ' + (i + 1).toString() + " : définissez d'abord les colonnes (dt-colonnes) pour remplir avec des listes.");
        objects.add(<String, dynamic>{for (var j = 0; j < columns.length; j++) columns[j].key: j < r.length ? r[j] : null});
      } else if (r is Map) {
        objects.add(<String, dynamic>{for (final e in r.entries) e.key.toString(): e.value});
      } else {
        _fail('Ligne ' + (i + 1).toString() + ' : un objet ou une liste est attendu.');
      }
    }
    if (columns.isEmpty && objects.isNotEmpty) columns = _inferFrom(objects);
    return _replaceRows(objects);
  }

  /// Remplace les données depuis un texte CSV ; sans colonnes définies, la première ligne les nomme.
  int setCsv(String text, [bool header = true]) {
    final table = dtParseCsv(text);
    if (table.isEmpty) return _replaceRows(<Map<String, dynamic>>[]);
    var body = table;
    if (columns.isEmpty) {
      if (!header) _fail("CSV : définissez les colonnes (dt-colonnes) ou fournissez une ligne d'entête.");
      columns = dtParseColumns(<String>[for (final h in table.first) _safeKey(_cleanKey(h)) + ':' + h.trim().replaceAll(RegExp('[:,]'), ' ')]);
      body = table.sublist(1);
      // Types déduits des valeurs de chaque colonne.
      final sample = <Map<String, dynamic>>[for (final r in body) <String, dynamic>{for (var j = 0; j < columns.length; j++) columns[j].key: j < r.length ? r[j] : ''}];
      final inferred = _inferFrom(sample);
      for (var i = 0; i < columns.length && i < inferred.length; i++) { columns[i].type = inferred[i].type; }
    } else if (header) {
      body = table.sublist(1);
    }
    return _replaceRows(<Map<String, dynamic>>[for (final r in body) <String, dynamic>{for (var j = 0; j < columns.length; j++) columns[j].key: j < r.length ? r[j] : ''}]);
  }

  int _replaceRows(List<Map<String, dynamic>> objects) {
    final built = <DtRecord>[];
    final ids = <String>{};
    var counter = 0;
    for (final o in objects) {
      dynamic id = o['id'] ?? o['__id'];
      if (id == null || id.toString().trim().isEmpty) {
        do { id = 'r' + (++counter).toString(); } while (ids.contains(id.toString()));
      }
      final sid = id.toString().trim();
      if (!ids.add(sid)) _fail('Identifiant en double : « ' + sid + ' ».');
      built.add(DtRecord(sid, _coerceRecord(o)));
    }
    rows = built; _counter = counter; selected.clear(); page = 0; lastId = built.isEmpty ? '' : built.last.id; loading = false;
    touch();
    return built.length;
  }

  /// Ajoute une ligne : valeurs dans l'ordre des colonnes (List) ou objet (Map). Retourne l'identifiant.
  String addRow(Object input) {
    if (columns.isEmpty) _fail("Définissez d'abord les colonnes (dt-colonnes).");
    if (rows.length >= dtMaxRows) _fail('Trop de lignes (' + dtMaxRows.toString() + ' au plus).');
    Map<String, dynamic> obj;
    if (input is List) {
      if (input.length > columns.length) _fail('Trop de valeurs : ' + input.length.toString() + ' pour ' + columns.length.toString() + ' colonnes.');
      obj = <String, dynamic>{for (var i = 0; i < columns.length; i++) columns[i].key: i < input.length ? input[i] : null};
    } else {
      obj = <String, dynamic>{for (final e in (input as Map).entries) e.key.toString(): e.value};
    }
    final id = _newId(obj['id']);
    rows.add(DtRecord(id, _coerceRecord(obj)));
    lastId = id; touch();
    return id;
  }

  DtRecord record(String id) {
    final key = id.trim();
    for (final r in rows) { if (r.id == key) return r; }
    if (RegExp(r'^#\d+$').hasMatch(key)) {
      final i = int.parse(key.substring(1)) - 1;
      if (i >= 0 && i < rows.length) return rows[i];
    }
    _fail('Ligne introuvable : « ' + key + ' ».');
  }

  void setValue(String id, String columnKey, Object? value) {
    final rec = record(id), col = column(columnKey);
    rec.values[col.key] = coerce(col, value);
    touch();
  }

  // ── édition à la souris / au toucher ──
  bool canEdit(DtColumn col) => options.editable && !col.readonly && !loading;
  List<DtColumn> editableColumns() => columns.where((c) => !c.hidden && canEdit(c)).toList();
  bool startEdit(String id, String columnKey) {
    final col = column(columnKey), rec = record(id);
    if (!canEdit(col) || col.type == 'boolean') return false;
    editingId = rec.id; editingKey = col.key; touch();
    return true;
  }
  void cancelEdit() {
    if (editingId != null) { editingId = null; editingKey = null; touch(); }
  }
  /// Valide la saisie ; une erreur de conversion laisse la cellule en édition. Retourne true si la valeur a changé.
  bool commitEdit(String raw) {
    final id = editingId, key = editingKey;
    if (id == null || key == null) return false;
    final rec = record(id), col = column(key);
    final next = coerce(col, raw.trim().isEmpty && col.type != 'text' && col.type != 'badge' ? null : raw);
    final previous = rec.values[col.key];
    editingId = null; editingKey = null;
    if (next == previous) { touch(); return false; }
    rec.values[col.key] = next;
    lastEdit = DtLastEdit(rec.id, col.key, next, previous);
    touch();
    return true;
  }
  bool toggleBoolean(String id, String columnKey) {
    final col = column(columnKey), rec = record(id);
    if (col.type != 'boolean' || !canEdit(col)) return false;
    final previous = rec.values[col.key] == true, next = !previous;
    rec.values[col.key] = next;
    lastEdit = DtLastEdit(rec.id, col.key, next, previous);
    touch();
    return true;
  }
  /// Cellule modifiable voisine (Tab / Maj+Tab) : [id, clé] ou null.
  List<String>? neighbourEditable(String id, String columnKey, int step) {
    final cols = editableColumns().where((c) => c.type != 'boolean').toList(), list = view().rows;
    var ci = cols.indexWhere((c) => c.key == columnKey), ri = list.indexWhere((r) => r.id == id);
    if (ci < 0 || ri < 0) return null;
    ci += step;
    if (ci >= cols.length) { ci = 0; ri++; } else if (ci < 0) { ci = cols.length - 1; ri--; }
    return ri >= 0 && ri < list.length ? <String>[list[ri].id, cols[ci].key] : null;
  }
  String editorValue(Object? value) => value == null ? '' : (value is num ? dtNumText(value) : value.toString());
  void setColumnWidth(String columnKey, double? px) {
    final col = column(columnKey);
    if (px == null || px == 0) {
      col.width = null;
    } else {
      if (!px.isFinite) _fail('Largeur : un nombre de pixels est attendu.');
      col.width = px.clamp(48, 1200).round();
    }
    touch();
  }

  void removeRow(String id) {
    final rec = record(id);
    if (editingId == rec.id) { editingId = null; editingKey = null; }
    rows = rows.where((r) => !identical(r, rec)).toList();
    selected.remove(rec.id); _clampPage(); touch();
  }
  int removeSelected() {
    final n = selected.length;
    rows = rows.where((r) => !selected.contains(r.id)).toList();
    selected.clear(); _clampPage(); touch();
    return n;
  }
  void clear() { rows = <DtRecord>[]; selected.clear(); page = 0; lastId = ''; loading = false; touch(); }

  // ── affichage, recherche, filtres, tri, pagination ──
  String display(DtColumn col, dynamic value) {
    if (value == null || value == '') return '';
    final loc = options.locale;
    final fr = loc.toLowerCase().startsWith('fr');
    switch (col.type) {
      case 'number':
        return _groupFormat((value as num).toDouble(), col.decimals ?? 0, col.decimals ?? 6, loc);
      case 'currency': {
        final cur = col.currency ?? 'EUR';
        final d = col.decimals ?? (const <String>['JPY', 'XOF', 'XAF', 'KRW'].contains(cur) ? 0 : 2);
        final n = _groupFormat((value as num).toDouble(), d, d, loc);
        const symbols = <String, String>{'EUR': '€', 'USD': '\$', 'GBP': '£', 'JPY': '¥'};
        final sym = symbols[cur];
        return fr ? n + '\u00a0' + (sym ?? cur) : (sym ?? (cur + '\u00a0')) + n;
      }
      case 'percent':
        return _groupFormat((value as num).toDouble(), col.decimals ?? 0, col.decimals ?? 2, loc) + '\u00a0%';
      case 'progress':
        return (value as num).toDouble().clamp(0, 100).round().toString() + '\u00a0%';
      case 'date': {
        final ms = dtParseDate(value);
        if (ms == null) return value.toString();
        final d = DateTime.fromMillisecondsSinceEpoch(ms);
        final dd = d.day.toString().padLeft(2, '0'), mm = d.month.toString().padLeft(2, '0'), yy = d.year.toString().padLeft(4, '0');
        return loc.toLowerCase().startsWith('en-us') ? mm + '/' + dd + '/' + yy : dd + '/' + mm + '/' + yy;
      }
      case 'boolean':
        return value == true ? 'Oui' : 'Non';
      default:
        return value.toString();
    }
  }

  bool _matchesFilter(DtColumn col, dynamic value, String filter) {
    final f = filter.trim();
    if (f.isEmpty) return true;
    if (col.isNumeric) {
      final m = RegExp(r'^(>=|<=|!=|<>|>|<|=)\s*(.+)$').firstMatch(f);
      if (m != null) {
        final x = value is num ? value.toDouble() : double.nan, y = dtParseNumeric(m[2]);
        if (!x.isFinite || !y.isFinite) return false;
        switch (m[1]) {
          case '>': return x > y;
          case '<': return x < y;
          case '>=': return x >= y;
          case '<=': return x <= y;
          case '=': return x == y;
          default: return x != y;
        }
      }
    }
    if (col.type == 'boolean') {
      final b = dtParseBoolean(f);
      if (b != null) return value == b;
    }
    final hay = dtNorm(display(col, value) + ' ' + (value == null ? '' : value.toString()));
    return hay.contains(dtNorm(f));
  }

  /// Lignes après recherche et filtres, avant pagination, dans l'ordre de tri.
  List<DtRecord> filteredRows() {
    final terms = dtNorm(query).split(RegExp(r'\s+')).where((s) => s.isNotEmpty).toList();
    var list = rows.where((r) {
      for (final e in filters.entries) {
        final col = _columnOrNull(e.key);
        if (col != null && !_matchesFilter(col, r.values[e.key], e.value)) return false;
      }
      if (terms.isEmpty) return true;
      final hay = dtNorm(columns.where((c) => !c.hidden).map((c) => display(c, r.values[c.key]) + ' ' + (r.values[c.key] == null ? '' : r.values[c.key].toString())).join(' '));
      return terms.every((t) => hay.contains(t));
    }).toList();
    final sk = sortKey;
    if (sk != null) {
      final col = _columnOrNull(sk);
      if (col != null) {
        final dir = sortAsc ? 1 : -1;
        Object? keyOf(DtRecord r) {
          final v = r.values[col.key];
          if (v == null || v == '') return null;
          if (col.type == 'date') return dtParseDate(v);
          if (col.type == 'boolean') return v == true ? 1 : 0;
          if (col.type == 'text' || col.type == 'badge') return dtNorm(v.toString());
          return v is num ? v : null;
        }
        final decorated = <MapEntry<int, Object?>>[for (var i = 0; i < list.length; i++) MapEntry<int, Object?>(i, keyOf(list[i]))];
        decorated.sort((a, b) {
          final x = a.value, y = b.value;
          if (x == null && y == null) return a.key.compareTo(b.key);
          if (x == null) return 1; // les vides restent en bas quel que soit le sens
          if (y == null) return -1;
          final c = x is num && y is num ? x.compareTo(y) : _naturalCompare(x.toString(), y.toString());
          return c != 0 ? c * dir : a.key.compareTo(b.key);
        });
        list = <DtRecord>[for (final d in decorated) list[d.key]];
      }
    }
    return list;
  }

  int pageCount([int? filteredLength]) {
    final s = options.pageSize > 0 ? options.pageSize : 0;
    final n = filteredLength ?? filteredRows().length;
    return s > 0 ? math.max(1, (n / s).ceil()) : 1;
  }
  void _clampPage() { page = page.clamp(0, pageCount() - 1).toInt(); }

  DtView view() {
    final all = filteredRows();
    final s = options.pageSize > 0 ? options.pageSize : 0;
    final count = pageCount(all.length);
    final p = page.clamp(0, count - 1).toInt();
    final slice = s > 0 ? all.skip(p * s).take(s).toList() : all;
    final start = s > 0 ? p * s : 0;
    return DtView(slice, rows.length, all.length, p, count, slice.isEmpty ? 0 : start + 1, start + slice.length);
  }

  void setSort(String? key, [bool? ascending]) {
    if (key == null) {
      sortKey = null;
    } else {
      final col = column(key);
      if (!col.sortable) _fail('La colonne « ' + col.key + " » n'est pas triable.");
      sortAsc = ascending ?? (sortKey == col.key && sortAsc ? false : true);
      sortKey = col.key;
    }
    page = 0; touch();
  }
  void setQuery(String text) { query = text.length > 200 ? text.substring(0, 200) : text; page = 0; touch(); }
  void setFilter(String key, String value) {
    final col = column(key);
    if (value.trim().isEmpty) { filters.remove(col.key); } else { filters[col.key] = value.length > 200 ? value.substring(0, 200) : value; }
    page = 0; touch();
  }
  void clearFilters() { filters = <String, String>{}; query = ''; page = 0; touch(); }
  void goToPage(int n) { page = n.clamp(0, pageCount() - 1).toInt(); touch(); }
  void setPageSize(num n) {
    if (n != n.truncate() || n < 0 || n > 1000) _fail('Taille de page : un entier de 0 (tout afficher) à 1000.');
    options.pageSize = n.toInt(); page = 0; touch();
  }

  // ── sélection ──
  bool select(String id, [bool? on]) {
    if (options.selection == 'none') return false;
    final rec = record(id), was = selected.contains(rec.id), next = on ?? !was;
    if (next == was && (options.selection == 'multiple' || next)) return false;
    if (options.selection == 'single') selected.clear();
    if (next) { selected.add(rec.id); } else { selected.remove(rec.id); }
    touch();
    return true;
  }
  void selectAll(bool on) {
    if (options.selection != 'multiple' && on) _fail('Sélection multiple désactivée (dt-option "T" selection multiple).');
    if (on) { for (final r in filteredRows()) { selected.add(r.id); } } else { selected.clear(); }
    touch();
  }
  List<String> selectedIds() => rows.where((r) => selected.contains(r.id)).map((r) => r.id).toList();

  // ── agrégats ──
  double aggregate(String columnKey, String fn, [bool all = false]) {
    final col = column(columnKey);
    final list = all ? rows : filteredRows();
    if (fn == 'count') return list.where((r) => r.values[col.key] != null && r.values[col.key] != '').length.toDouble();
    if (!col.isNumeric) _fail('« ' + fn + ' » demande une colonne numérique (la colonne « ' + col.key + ' » est de type ' + col.type + ').');
    final nums = <double>[for (final r in list) if (r.values[col.key] is num && (r.values[col.key] as num).isFinite) (r.values[col.key] as num).toDouble()];
    if (nums.isEmpty) return 0;
    switch (fn) {
      case 'sum': return nums.fold<double>(0, (a, b) => a + b);
      case 'avg': return nums.fold<double>(0, (a, b) => a + b) / nums.length;
      case 'min': return nums.reduce(math.min);
      default: return nums.reduce(math.max);
    }
  }

  // ── export ──
  List<Map<String, dynamic>> toRecords([bool all = false]) => <Map<String, dynamic>>[for (final r in (all ? rows : filteredRows())) <String, dynamic>{'id': r.id, ...r.values}];
  String toJson([bool all = false]) => jsonEncode(toRecords(all));
  String toCsv([bool all = false, String delimiter = ';']) {
    final cols = columns.where((c) => !c.hidden).toList();
    final lines = <String>[cols.map((c) => _csvCell(c.label, delimiter)).join(delimiter)];
    for (final r in (all ? rows : filteredRows())) {
      lines.add(cols.map((c) {
        final v = r.values[c.key];
        return _csvCell(v == null ? '' : v is bool ? (v ? 'oui' : 'non') : (v is num ? dtNumText(v) : v.toString()), delimiter);
      }).join(delimiter));
    }
    return lines.join('\r\n');
  }
}

// ───────────────────────────── opérations (commandes « dt-* ») ─────────────────────────────
const Map<String, bool> _orderWords = <String, bool>{'croissant': true, 'asc': true, 'ascending': true, 'decroissant': false, 'desc': false, 'descending': false};
const Map<String, String> _aggWords = <String, String>{
  'somme': 'sum', 'sum': 'sum', 'total': 'sum', 'moyenne': 'avg', 'avg': 'avg', 'average': 'avg', 'moy': 'avg',
  'minimum': 'min', 'min': 'min', 'maximum': 'max', 'max': 'max', 'compter': 'count', 'count': 'count', 'nombre': 'count',
};
const Map<String, String> _densityWords = <String, String>{'compacte': 'compact', 'compact': 'compact', 'normale': 'normal', 'normal': 'normal', 'confortable': 'comfortable', 'aeree': 'comfortable'};
const Map<String, String> _selectionWords = <String, String>{'aucune': 'none', 'none': 'none', 'non': 'none', 'simple': 'single', 'single': 'single', 'une': 'single', 'multiple': 'multiple', 'plusieurs': 'multiple'};

bool _flag(String value, String label) {
  final b = dtParseBoolean(value);
  if (b == null || value.trim().isEmpty) _fail(label + ' : valeur vrai/faux attendue (reçu « ' + value + ' »).');
  return b;
}

/// Exécute une opération de commande (arguments déjà évalués) et retourne le texte résultat ('' si aucun). Toute erreur est une DataTableError.
String runDataTableOp(BerkiosDataTable t, String op, List<String> args) {
  void need(int n) { if (args.length < n) _fail('Arguments manquants pour cette commande.'); }
  String arg(int i) => i < args.length ? args[i] : '';
  switch (op) {
    case 'columns': need(1); t.setColumns(args[0]); return '';
    case 'fill': need(1); return t.setRows(args[0]).toString();
    case 'csv': need(1); return t.setCsv(args[0], args.length < 2 ? true : _flag(args[1], 'Entête')).toString();
    case 'add': need(1); return t.addRow(args);
    case 'add-object': {
      need(1);
      dynamic o;
      try {
        o = jsonDecode(args[0]);
      } on FormatException {
        _fail('Ligne : objet JSON invalide.');
      }
      if (o is! Map) _fail('Ligne : un objet JSON est attendu.');
      return t.addRow(o);
    }
    case 'set': need(3); t.setValue(args[0], args[1], args[2]); return '';
    case 'remove': need(1); t.removeRow(args[0]); return '';
    case 'remove-selected': return t.removeSelected().toString();
    case 'clear': t.clear(); return '';
    case 'sort': {
      need(1);
      bool asc = true;
      if (args.length > 1 && args[1].isNotEmpty) {
        final dir = _orderWords[dtNorm(args[1])];
        if (dir == null) _fail('Ordre attendu : croissant ou decroissant.');
        asc = dir;
      }
      t.setSort(args[0], asc);
      return '';
    }
    case 'sort-clear': t.setSort(null); return '';
    case 'search': t.setQuery(arg(0)); return '';
    case 'filter': need(2); t.setFilter(args[0], args[1]); return '';
    case 'filter-clear': t.clearFilters(); return '';
    case 'page': {
      need(1);
      final w = dtNorm(args[0]);
      if (const <String>['suivante', 'suivant', 'next'].contains(w)) {
        t.goToPage(t.page + 1);
      } else if (const <String>['precedente', 'precedent', 'previous', 'prev'].contains(w)) {
        t.goToPage(t.page - 1);
      } else if (const <String>['premiere', 'premier', 'first'].contains(w)) {
        t.goToPage(0);
      } else if (const <String>['derniere', 'dernier', 'last'].contains(w)) {
        t.goToPage(t.pageCount() - 1);
      } else {
        final n = int.tryParse(args[0].trim());
        if (n == null || n < 1) _fail('Page : un numéro à partir de 1, ou suivante, precedente, premiere, derniere.');
        t.goToPage(n - 1);
      }
      return '';
    }
    case 'page-info': {
      final v = t.view();
      return (v.page + 1).toString() + '/' + v.pageCount.toString();
    }
    case 'page-size': {
      need(1);
      final n = double.tryParse(args[0].trim());
      if (n == null) _fail('Taille de page : un entier de 0 (tout afficher) à 1000.');
      t.setPageSize(n);
      return '';
    }
    case 'select': {
      need(1);
      final w = dtNorm(args[0]);
      if (const <String>['tout', 'toutes', 'all'].contains(w)) {
        t.selectAll(true);
      } else if (const <String>['aucun', 'aucune', 'none', 'rien'].contains(w)) {
        t.selectAll(false);
      } else {
        if (t.options.selection == 'none') _fail('La sélection est désactivée (dt-option "T" selection simple|multiple).');
        t.select(args[0], args.length < 2 ? true : _flag(args[1], 'Sélection'));
      }
      return '';
    }
    case 'selection': return t.selectedIds().join(',');
    case 'selection-value': {
      need(1);
      final col = t.column(args[0]);
      final ids = t.selectedIds();
      if (ids.isEmpty) return '';
      final v = t.record(ids.first).values[col.key];
      return v == null ? '' : (v is num ? dtNumText(v) : v.toString());
    }
    case 'row': need(1); final r = t.record(args[0]); return jsonEncode(<String, dynamic>{'id': r.id, ...r.values});
    case 'value': {
      need(2);
      final v = t.record(args[0]).values[t.column(args[1]).key];
      return v == null ? '' : (v is num ? dtNumText(v) : v.toString());
    }
    case 'last-id': return t.lastId;
    case 'count': {
      final what = dtNorm(args.isEmpty ? 'filtre' : args[0]);
      if (const <String>['total', 'all', 'tout'].contains(what)) return t.rows.length.toString();
      if (const <String>['selection', 'selectionnes', 'selected'].contains(what)) return t.selected.length.toString();
      if (const <String>['filtre', 'filtrees', 'filtered', 'visible'].contains(what)) return t.filteredRows().length.toString();
      _fail('Compter : total, filtre ou selection.');
    }
    case 'calc': {
      need(2);
      final fn = _aggWords[dtNorm(args[1])];
      if (fn == null) _fail('Calcul attendu : somme, moyenne, min, max ou compter.');
      final v = t.aggregate(args[0], fn, args.length > 2 && const <String>['total', 'tout', 'all'].contains(dtNorm(args[2])));
      return v == v.truncateToDouble() ? v.toInt().toString() : double.parse(v.toStringAsPrecision(12)).toString();
    }
    case 'export': {
      final kind = dtNorm(args.isEmpty ? 'csv' : args[0]);
      final all = args.length > 1 && const <String>['total', 'tout', 'all'].contains(dtNorm(args[1]));
      if (kind == 'csv') return t.toCsv(all);
      if (kind == 'json') return t.toJson(all);
      _fail("Format d'export attendu : csv ou json.");
    }
    case 'option': {
      need(2);
      final name = dtNorm(args[0]);
      final v = args[1];
      switch (name) {
        case 'rayures': case 'striped': t.options.striped = _flag(v, 'Rayures'); break;
        case 'survol': case 'hover': t.options.hoverable = _flag(v, 'Survol'); break;
        case 'recherche': case 'search': t.options.searchable = _flag(v, 'Recherche'); break;
        case 'entete-fixe': case 'sticky': t.options.stickyHeader = _flag(v, 'Entête fixe'); break;
        case 'edition': case 'editable':
          t.options.editable = _flag(v, 'Édition');
          if (!t.options.editable) { t.editingId = null; t.editingKey = null; }
          break;
        case 'redimensionnement': case 'resizable': t.options.resizable = _flag(v, 'Redimensionnement'); break;
        case 'numeros': case 'numbers': t.options.rowNumbers = _flag(v, 'Numéros'); break;
        case 'densite': case 'density':
          final d = _densityWords[dtNorm(v)];
          if (d == null) _fail('Densité attendue : compacte, normale ou confortable.');
          t.options.density = d;
          break;
        case 'selection':
          final m = _selectionWords[dtNorm(v)];
          if (m == null) _fail('Sélection attendue : aucune, simple ou multiple.');
          t.options.selection = m;
          if (m == 'none') {
            t.selected.clear();
          } else if (m == 'single' && t.selected.length > 1) {
            final keep = t.selectedIds().first;
            t.selected.clear();
            t.selected.add(keep);
          }
          break;
        case 'message-vide': case 'empty': t.options.emptyText = v.length > 200 ? v.substring(0, 200) : v; break;
        case 'langue': case 'locale':
          if (!RegExp(r'^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$', caseSensitive: false).hasMatch(v)) _fail('Langue attendue au format fr, fr-FR ou en-US.');
          t.options.locale = v;
          break;
        default:
          _fail('Option inconnue : « ' + args[0] + ' ». Options : rayures, survol, recherche, entete-fixe, numeros, edition, redimensionnement, densite, selection, message-vide, langue.');
      }
      t.touch();
      return '';
    }
    case 'loading': t.loading = args.isEmpty ? true : _flag(args[0], 'Chargement'); t.touch(); return '';
    case 'footer': {
      need(2);
      final col = t.column(args[0]);
      final w = dtNorm(args[1]);
      if (const <String>['aucun', 'aucune', 'none', 'non'].contains(w)) {
        t.footer.remove(col.key);
      } else {
        final fn = _aggWords[w];
        if (fn == null) _fail('Pied attendu : somme, moyenne, min, max, compter ou aucun.');
        if (fn != 'count' && !col.isNumeric) _fail('« ' + w + ' » demande une colonne numérique.');
        t.footer[col.key] = fn;
      }
      t.touch();
      return '';
    }
    case 'has-column':
      need(1);
      try { t.column(args[0]); return '1'; } on DataTableError { return '0'; }
    case 'has-row':
      need(1);
      try { t.record(args[0]); return '1'; } on DataTableError { return '0'; }
    case 'column-width': {
      need(2);
      final w = dtNorm(args[1]);
      t.setColumnWidth(args[0], const <String>['auto', 'automatique', '0'].contains(w) ? null : dtParseNumeric(args[1]));
      return '';
    }
    case 'last-edit': {
      final e = t.lastEdit;
      return e == null ? '' : jsonEncode(<String, dynamic>{'id': e.id, 'column': e.column, 'value': e.value, 'previous': e.previous});
    }
    case 'last-edit-value': {
      final e = t.lastEdit;
      if (e == null) return '';
      final what = args.isEmpty ? 'valeur' : dtNorm(args[0]);
      if (what == 'json') return runDataTableOp(t, 'last-edit', <String>[]);
      dynamic out;
      if (what == 'valeur' || what == 'value') {
        out = e.value;
      } else if (what == 'avant' || what == 'previous') {
        out = e.previous;
      } else if (what == 'ligne' || what == 'row') {
        out = e.id;
      } else if (what == 'colonne' || what == 'column') {
        out = e.column;
      } else {
        _fail('Modification : valeur, avant, ligne ou colonne.');
      }
      return out == null ? '' : (out is num ? dtNumText(out) : out.toString());
    }
    case 'column-visible': need(2); t.column(args[0]).hidden = !_flag(args[1], 'Visible'); t.touch(); return '';
    default:
      _fail('Opération de tableau inconnue : ' + op + '.');
  }
}
