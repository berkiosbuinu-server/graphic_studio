import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'passo_local_runtime.dart';

/// Runtime commun des commandes de données BERKIOS pour Flutter.
/// Les lignes sont des Map<String, dynamic> et les tableaux des List<Map>.
/// SQL et médias sont injectés par l'hôte : aucune permission n'est contournée ici.
class BerkiosDataCommandRuntime {
  BerkiosDataCommandRuntime({required this.storageFile, this.sql, this.media, this.passo});

  final File storageFile;
  final BerkiosSqlAdapter? sql;
  final BerkiosMediaAdapter? media;
  /// Comptes locaux Passo (hachage PBKDF2, sessions, verrouillage) : Android, iOS, Windows.
  final PassoLocalRuntime? passo;
  Future<void> _writeQueue = Future<void>.value();

  Future<Map<String, dynamic>> _readStorage() async {
    if (!await storageFile.exists()) return <String, dynamic>{};
    final decoded = jsonDecode(await storageFile.readAsString());
    if (decoded is! Map) throw const FormatException('Le fichier de stockage BERKIOS doit contenir un objet JSON.');
    return decoded.cast<String, dynamic>();
  }

  Future<void> _writeStorage(Map<String, dynamic> values) async {
    await storageFile.parent.create(recursive: true);
    final temp = File('${storageFile.path}.tmp');
    await temp.writeAsString(jsonEncode(values), flush: true);
    if (await storageFile.exists()) await storageFile.delete();
    await temp.rename(storageFile.path);
  }

  /// Exécute une commande par son nom du registre. Les paramètres sont positionnels.
  Future<dynamic> execute(String command, [List<dynamic> args = const []]) async {
    switch (command) {
      case 'tableau-creer':
        final rows = args.isEmpty ? const [] : args[0];
        return _rows(rows);
      case 'tableau-ligne':
        final rows = _rows(args[0]);
        rows.add(_row(args[1]));
        return rows;
      case 'tableau-colonne':
        final rows = _rows(args[0]);
        final name = args[1].toString();
        if (name.trim().isEmpty) throw ArgumentError('Nom de colonne requis.');
        final values = args.length > 2 && args[2] != null ? args[2] as List : null;
        if (values != null && values.length != rows.length) throw ArgumentError('La liste des valeurs doit correspondre au nombre de lignes.');
        for (var i = 0; i < rows.length; i++) { rows[i][name] = values == null ? null : values[i]; }
        return rows;
      case 'tableau-trier-par-colonne':
        final rows = _rows(args[0]); final col = args[1].toString();
        final desc = args.length > 2 && args[2].toString().toLowerCase() == 'desc';
        rows.sort((a, b) => _compare(a[col], b[col]) * (desc ? -1 : 1));
        return rows;
      case 'tableau-filtrer':
        final rows = _rows(args[0]); final col = args[1].toString(); final op = args[2].toString(); final expected = args[3];
        return rows.where((r) => _matches(r[col], op, expected)).toList();
      case 'tableau-agreger':
        return _aggregate(_rows(args[0]), args[1].toString(), (args.length > 2 ? args[2] : const {}) as Map);
      case 'tableau-pivoter':
        return _pivot(_rows(args[0]), (args[1] as Map).cast<String, dynamic>());
      case 'stocker':
      case 'charger':
      case 'oublier':
        if (args.isEmpty || args[0].toString().trim().isEmpty) throw ArgumentError('La clé de stockage est obligatoire.');
        final key = args[0].toString();
        if (command == 'charger') return {'key': key, 'value': (await _readStorage())[key]};
        // Sérialise les écritures pour éviter que deux opérations concurrentes se perdent.
        final done = Completer<void>();
        final previous = _writeQueue;
        _writeQueue = done.future;
        await previous;
        try {
          final values = await _readStorage();
          if (command == 'stocker') { if (args.length < 2) throw ArgumentError('Valeur à stocker manquante.'); values[key] = args[1]; }
          final existed = values.containsKey(key);
          if (command == 'oublier') values.remove(key);
          await _writeStorage(values);
          return command == 'stocker' ? {'stored': true, 'key': key} : {'deleted': true, 'existed': existed, 'key': key};
        } finally { done.complete(); }
      case 'sql-executer': case 'sql-lire': case 'sql-inserer': case 'sql-mettre-a-jour':
      case 'sql-supprimer': case 'sql-transaction': case 'sql-requete-parametree':
        if (sql == null) throw UnsupportedError('Aucun adaptateur SQL natif n’est configuré pour cette plateforme.');
        return sql!.execute(command, args);
      case 'image-charger': case 'image-redimensionner': case 'image-compresser':
      case 'photo-prendre': case 'fichier-choisir': case 'audio-jouer': case 'audio-enregistrer':
        if (media == null) throw UnsupportedError('Aucun adaptateur média n’est configuré pour cette plateforme.');
        return media!.execute(command, args);
      case 'passo-algorithmes': case 'passo-version': case 'passo-utilisateur-enregistrer': case 'passo-authentifier':
      case 'passo-session-verifier': case 'passo-session-revoquer': case 'passo-mot-de-passe-changer': case 'passo-sessions-purger':
      case 'session-id': case 'session-creer': case 'session-detruire': case 'session-verifier': case 'limiter-tentatives':
        if (passo == null) throw UnsupportedError('Les comptes locaux ne sont pas configurés pour cette plateforme.');
        return passo!.execute(command, args);
      default:
        throw UnsupportedError('Commande BERKIOS inconnue dans le runtime Flutter : $command');
    }
  }

  List<Map<String, dynamic>> _rows(dynamic value) {
    if (value is! List) throw ArgumentError('Le tableau doit être une liste.');
    return value.map(_row).toList();
  }
  Map<String, dynamic> _row(dynamic value) {
    if (value is! Map) throw ArgumentError('Chaque ligne doit être un objet.');
    return value.map((k, v) => MapEntry(k.toString(), v));
  }
  int _compare(dynamic a, dynamic b) {
    if (a == null) return b == null ? 0 : 1;
    if (b == null) return -1;
    if (a is num && b is num) return a.compareTo(b);
    return a.toString().toLowerCase().compareTo(b.toString().toLowerCase());
  }
  bool _matches(dynamic a, String op, dynamic b) {
    switch (op) {
      case 'egal': return a == b;
      case 'different': return a != b;
      case 'contient': return (a ?? '').toString().toLowerCase().contains((b ?? '').toString().toLowerCase());
      case 'superieur': return a is Comparable && b is Comparable && a.compareTo(b) > 0;
      case 'inferieur': return a is Comparable && b is Comparable && a.compareTo(b) < 0;
      case 'superieur_ou_egal': return a is Comparable && b is Comparable && a.compareTo(b) >= 0;
      case 'inferieur_ou_egal': return a is Comparable && b is Comparable && a.compareTo(b) <= 0;
      default: throw ArgumentError('Opérateur de filtre inconnu : $op');
    }
  }
  List<Map<String, dynamic>> _aggregate(List<Map<String, dynamic>> rows, String groupBy, Map specs) {
    final groups = <String, List<Map<String, dynamic>>>{};
    final keys = <String, dynamic>{};
    for (final row in rows) { final key = jsonEncode(row[groupBy]); groups.putIfAbsent(key, () => []).add(row); keys[key] = row[groupBy]; }
    return groups.entries.map((entry) {
      final result = <String, dynamic>{groupBy: keys[entry.key]};
      for (final raw in specs.entries) {
        final name = raw.key.toString(); final spec = (raw.value as Map).cast<String, dynamic>();
        final col = spec['column']?.toString(); final op = (spec['operation'] ?? 'count').toString();
        final vals = entry.value.map((r) => col == null ? null : r[col]).where((v) => v != null).toList();
        if (op == 'count') { result[name] = col == null ? entry.value.length : vals.length; continue; }
        if (!['sum', 'avg', 'min', 'max'].contains(op) || vals.any((v) => v is! num)) throw ArgumentError('Agrégation numérique invalide : $op');
        final nums = vals.cast<num>();
        if (nums.isEmpty) { result[name] = null; } else if (op == 'sum') { result[name] = nums.fold<num>(0, (a, b) => a + b); } else if (op == 'avg') { result[name] = nums.fold<num>(0, (a, b) => a + b) / nums.length; } else if (op == 'min') { result[name] = nums.reduce((a, b) => a < b ? a : b); } else { result[name] = nums.reduce((a, b) => a > b ? a : b); }
      }
      return result;
    }).toList();
  }
  List<Map<String, dynamic>> _pivot(List<Map<String, dynamic>> rows, Map<String, dynamic> spec) {
    final index = spec['index']?.toString() ?? ''; final column = spec['column']?.toString() ?? ''; final value = spec['value']?.toString() ?? ''; final op = (spec['operation'] ?? 'sum').toString();
    if ([index, column, value].any((s) => s.isEmpty)) throw ArgumentError('Le pivot exige index, column et value.');
    final grouped = <String, Map<String, dynamic>>{}; final values = <String, Map<String, List<dynamic>>>{};
    for (final row in rows) { final id = jsonEncode(row[index]); final col = (row[column] ?? '').toString(); grouped.putIfAbsent(id, () => {index: row[index]}); values.putIfAbsent(id, () => {}); values[id]!.putIfAbsent(col, () => []).add(row[value]); }
    return grouped.entries.map((e) { final out = e.value; for (final cell in values[e.key]!.entries) { final vs = cell.value; if (op == 'count') out[cell.key] = vs.length; else { if (vs.any((v) => v is! num)) throw ArgumentError('Le pivot numérique exige des nombres.'); final ns = vs.cast<num>(); if (op == 'sum') out[cell.key] = ns.fold<num>(0, (a, b) => a + b); else if (op == 'avg') out[cell.key] = ns.fold<num>(0, (a, b) => a + b) / ns.length; else throw ArgumentError('Agrégation de pivot inconnue : $op'); } } return out; }).toList();
  }
}

/// Contrat d’adaptateur : le pilote SQLite doit être fourni par la cible Flutter.
/// L’implémentation doit paramétrer les valeurs et appliquer les permissions BERKIOS.
abstract interface class BerkiosSqlAdapter { Future<dynamic> execute(String command, List<dynamic> args); }
/// Contrat d’adaptateur appareil pour caméra, fichiers et audio.
abstract interface class BerkiosMediaAdapter { Future<dynamic> execute(String command, List<dynamic> args); }
