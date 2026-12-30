// BERKIOS CODE — moteur d'API REST (« EasyAPI ») des applications Flutter générées.
// Port Dart de studio/src/model/rest-api-engine.ts : mêmes règles de définition, de validation, de routage, de clés, de CORS,
// de limite de débit et de pagination que l'aperçu du Studio et que le serveur Node exporté.
// Module pur Dart (dart:convert, dart:math) : aucune dépendance Flutter.
//
// Différences assumées avec le moteur TypeScript :
//  - simulateur local : les données restent en mémoire, sans journal ni instantané, et les filtres d'égalité parcourent la ressource
//    (pas d'index d'égalité) ; l'unicité, la recherche par id et la pagination par curseur sont indexées comme dans le Studio.
//    Les gros volumes se traitent sur le serveur exporté (api-exporter-serveur) ou en désignant un serveur distant (api-serveur).
//  - exportServer() assemble le serveur Node.js à partir du gabarit généré (berkios_rest_server.dart).
import 'dart:convert';
import 'dart:math' as math;
import 'berkios_rest_server.dart';

const String apiSpecFormat = 'berkios-rest-api/1';
const int _maxResources = 50, _maxFields = 40, _maxRoutes = 200, _maxKeys = 20, _maxSeed = 100000, _maxBulk = 1000, _maxPage = 1000, _maxRecords = 1000000, _maxBody = 5000000;
const List<String> apiFieldTypes = <String>['text', 'number', 'integer', 'boolean', 'date', 'email'];

/// Erreur de définition (message en français, affiché tel quel dans le script).
class ApiDomainError implements Exception {
  ApiDomainError(this.message);
  final String message;
  @override
  String toString() => message;
}

Never _fail(String message) => throw ApiDomainError(message);

// ───────────────────────────── Spécification ─────────────────────────────
class ApiField {
  ApiField(this.name, this.type, this.required, this.unique);
  final String name;
  final String type;
  final bool required;
  final bool unique;
  Map<String, dynamic> toJson() => <String, dynamic>{'name': name, 'type': type, 'required': required, 'unique': unique};
}

class ApiResourceSpec {
  ApiResourceSpec(this.name, this.fields);
  final String name;
  final List<ApiField> fields;
  Map<String, dynamic> toJson() => <String, dynamic>{'name': name, 'fields': <dynamic>[for (final f in fields) f.toJson()]};
}

class ApiRouteSpec {
  ApiRouteSpec(this.method, this.path, this.status, this.kind, this.body, this.isPublic);
  final String method;
  final String path;
  final int status;
  final String kind; // text | json
  final String body;
  final bool isPublic;
  Map<String, dynamic> toJson() => <String, dynamic>{'method': method, 'path': path, 'status': status, 'kind': kind, 'body': body, 'public': isPublic};
}

class ApiKeySpec {
  ApiKeySpec(this.name, this.role);
  final String name;
  final String role; // read | write | admin
  Map<String, dynamic> toJson() => <String, dynamic>{'name': name, 'role': role};
}

class ApiSpec {
  ApiSpec(this.name, this.basePath, this.version);
  String name;
  String version;
  String basePath;
  final List<ApiResourceSpec> resources = <ApiResourceSpec>[];
  final List<ApiRouteSpec> routes = <ApiRouteSpec>[];
  bool requireKey = false;
  final List<ApiKeySpec> keys = <ApiKeySpec>[];
  List<String> cors = <String>[];
  int rateLimit = 0;
  Map<String, dynamic> toJson() => <String, dynamic>{
        'format': apiSpecFormat,
        'name': name,
        'version': version,
        'basePath': basePath,
        'resources': <dynamic>[for (final r in resources) r.toJson()],
        'routes': <dynamic>[for (final r in routes) r.toJson()],
        'requireKey': requireKey,
        'keys': <dynamic>[for (final k in keys) k.toJson()],
        'cors': cors,
        'rateLimit': rateLimit,
      };
}

class ApiResponse {
  ApiResponse(this.status, this.headers, this.body);
  final int status;
  final Map<String, String> headers;
  final String body;
}

class ApiRequest {
  ApiRequest(this.method, this.url, {Map<String, String>? headers, this.body = '', this.ip = 'local'}) : headers = headers ?? <String, String>{};
  final String method;
  final String url;
  final Map<String, String> headers;
  final String body;
  final String ip;
}

class ApiKeyEntry {
  ApiKeyEntry(this.name, this.role, this.secret);
  final String name;
  final String role;
  final String secret;
}

class _Bucket {
  _Bucket(this.bucket) : count = 0;
  int bucket;
  int count;
}

// ───────────────────────────── Définition ─────────────────────────────
const Map<String, String> _fieldTypeAliases = <String, String>{
  'texte': 'text', 'text': 'text', 'string': 'text', 'chaine': 'text', 'chaîne': 'text', 'txt': 'text',
  'nombre': 'number', 'number': 'number', 'decimal': 'number', 'décimal': 'number', 'reel': 'number', 'réel': 'number', 'float': 'number',
  'entier': 'integer', 'integer': 'integer', 'int': 'integer',
  'booleen': 'boolean', 'booléen': 'boolean', 'boolean': 'boolean', 'bool': 'boolean',
  'date': 'date', 'email': 'email', 'courriel': 'email', 'mail': 'email',
};
const Set<String> _reservedNames = <String>{'__proto__', 'constructor', 'prototype', 'id'};
final RegExp _fieldNameRe = RegExp(r'^[A-Za-z][A-Za-z0-9_]{0,39}$');
final RegExp _resourceNameRe = RegExp(r'^[a-z][a-z0-9-]{0,39}$');
const List<String> _routeMethods = <String>['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const Map<String, String> _accentMap = <String, String>{
  'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e',
  'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
  'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y',
  'À': 'A', 'Á': 'A', 'Â': 'A', 'Ã': 'A', 'Ä': 'A', 'Å': 'A', 'Ç': 'C', 'È': 'E', 'É': 'E', 'Ê': 'E', 'Ë': 'E',
  'Ì': 'I', 'Í': 'I', 'Î': 'I', 'Ï': 'I', 'Ñ': 'N', 'Ò': 'O', 'Ó': 'O', 'Ô': 'O', 'Õ': 'O', 'Ö': 'O',
  'Ù': 'U', 'Ú': 'U', 'Û': 'U', 'Ü': 'U', 'Ý': 'Y',
};

String _stripAccents(String s) {
  final out = StringBuffer();
  for (final rune in s.runes) {
    final ch = String.fromCharCode(rune);
    out.write(_accentMap[ch] ?? ch);
  }
  return out.toString();
}

/// « titre:texte*, prix:nombre, sku:texte*! » → champs (`*` obligatoire, `!` unique).
List<ApiField> parseFieldsSpec(String text) {
  final fields = <ApiField>[];
  final parts = text.split(',').map((p) => p.trim()).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) _fail('Aucun champ : écrivez par exemple « titre:texte*, prix:nombre ».');
  final shape = RegExp(r'^([^:*!\s]+)(?::\s*([^*!\s]+))?\s*([*!]*)$');
  for (final part in parts) {
    final m = shape.firstMatch(part);
    if (m == null) _fail('Champ invalide : « ' + part + ' ». Format : nom:type avec * (obligatoire) et ! (unique).');
    final name = m.group(1)!;
    if (!_fieldNameRe.hasMatch(name)) _fail('Nom de champ invalide : « ' + name + ' » (lettres sans accent, chiffres et _ ; 40 caractères au plus).');
    if (_reservedNames.contains(name)) _fail('Nom de champ réservé : « ' + name + ' ».');
    if (fields.any((f) => f.name == name)) _fail('Champ en double : « ' + name + ' ».');
    final typeText = m.group(2) ?? 'texte';
    final type = _fieldTypeAliases[typeText.toLowerCase()];
    if (type == null) _fail('Type inconnu : « ' + typeText + ' ». Types : texte, nombre, entier, booleen, date, email.');
    final flags = m.group(3) ?? '';
    fields.add(ApiField(name, type, flags.contains('*'), flags.contains('!')));
  }
  if (fields.length > _maxFields) _fail('Trop de champs (' + _maxFields.toString() + ' au plus).');
  return fields;
}

/// Nom de ressource → identifiant d'URL (minuscules, sans accent, tirets).
String resourceSlug(String name) {
  final slug = _stripAccents(name.trim().toLowerCase()).replaceAll(RegExp(r'[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '');
  if (!_resourceNameRe.hasMatch(slug)) _fail('Nom de ressource invalide : « ' + name + ' » (lettres, chiffres et tirets ; 40 caractères au plus).');
  return slug;
}

String normalizeBasePath(String raw) {
  var p = ('/' + raw.trim()).replaceAll(RegExp(r'/+'), '/');
  if (p.endsWith('/')) p = p.substring(0, p.length - 1);
  if (p == '') return '';
  if (p.length > 60 || !RegExp(r'^(/[a-z0-9][a-z0-9._~-]*)+$', caseSensitive: false).hasMatch(p)) _fail('Préfixe invalide : « ' + raw + ' » (ex. /api ou /api/v1).');
  return p;
}

/// Chemin de route : `/a/:param/b`, segments `[A-Za-z0-9._~-]`, paramètres `:nom`.
String normalizeRoutePath(String raw) {
  final p = raw.trim();
  if (!p.startsWith('/')) _fail('Le chemin doit commencer par « / » : « ' + raw + ' ».');
  if (p.contains('//')) _fail('Segment vide dans le chemin : « ' + raw + ' ».');
  final segs = p.split('/').where((s) => s.isNotEmpty).toList();
  if (segs.isEmpty) _fail('Le chemin « / » seul n\'est pas disponible : choisissez par exemple /bonjour.');
  if (segs.length > 8 || p.length > 120) _fail('Chemin trop long (8 segments, 120 caractères).');
  final seen = <String>{};
  for (final s in segs) {
    if (s.startsWith(':')) {
      if (!RegExp(r'^:[A-Za-z_][A-Za-z0-9_]{0,29}$').hasMatch(s)) _fail('Paramètre invalide : « ' + s + ' ».');
      if (!seen.add(s)) _fail('Paramètre en double : « ' + s + ' ».');
    } else if (!RegExp(r'^[A-Za-z0-9._~-]+$').hasMatch(s) || s == '.' || s == '..') {
      _fail('Segment de chemin invalide : « ' + s + ' ».');
    }
  }
  return '/' + segs.join('/');
}

String _shapeOf(String path) => path.split('/').map((s) => s.startsWith(':') ? ':' : s).join('/');

void _assertNoConflict(ApiSpec spec, String method, String path) {
  final shape = _shapeOf(path);
  if (spec.routes.any((r) => r.method == method && _shapeOf(r.path) == shape)) _fail('La route ' + method + ' ' + path + ' existe déjà.');
  for (final r in spec.resources) {
    final clash = ((method == 'GET' || method == 'POST') && shape == '/' + r.name) ||
        (<String>['GET', 'PUT', 'PATCH', 'DELETE'].contains(method) && shape == '/' + r.name + '/:') ||
        (method == 'POST' && shape == '/' + r.name + '/bulk');
    if (clash) _fail(method + ' ' + path + ' est déjà fourni par la ressource « ' + r.name + ' ».');
  }
  if (method == 'GET' && (shape == '/health' || shape == '/openapi.json')) _fail(path + ' est réservé par le moteur.');
}

ApiSpec emptyApiSpec([String name = 'Mon API', String basePath = '/api', String version = '1.0.0']) => ApiSpec(name, basePath, version);

final RegExp _versionRe = RegExp(r'^\d{1,4}\.\d{1,4}\.\d{1,4}$');
String _cleanLine(String s) => s.replaceAll(RegExp(r'[\u0000-\u001f\u007f]'), ' ').trim();

/// Valide un contenu inconnu (import) et retourne une spécification normalisée. Lève ApiDomainError.
ApiSpec validateApiSpec(dynamic raw) {
  if (raw is! Map) _fail('La spécification doit être un objet JSON.');
  final o = Map<String, dynamic>.from(raw);
  if (o['format'] != apiSpecFormat) _fail('Format attendu : « ' + apiSpecFormat + ' ».');
  var name = o['name'] is String ? _cleanLine(o['name'] as String) : '';
  if (name.length > 80) name = name.substring(0, 80).trim();
  if (name.isEmpty) _fail('Nom d\'API manquant.');
  final version = o['version'] is String && _versionRe.hasMatch(o['version'] as String) ? o['version'] as String : _fail('Version invalide (forme 1.2.3).');
  final spec = ApiSpec(name, normalizeBasePath(o['basePath'] is String ? o['basePath'] as String : ''), version);
  List<dynamic> list(dynamic v, int max, String what) {
    if (v == null) return <dynamic>[];
    if (v is! List) _fail('« ' + what + ' » doit être une liste.');
    if (v.length > max) _fail('Trop d\'éléments dans « ' + what + ' » (' + max.toString() + ' au plus).');
    return v;
  }

  for (final item in list(o['resources'], _maxResources, 'resources')) {
    if (item is! Map || item['name'] is! String || item['fields'] is! List) _fail('Ressource invalide.');
    final rname = resourceSlug(item['name'] as String);
    if (spec.resources.any((x) => x.name == rname)) _fail('Ressource en double : « ' + rname + ' ».');
    if (rname == 'health') _fail('« health » est réservé par le moteur.');
    final texts = <String>[];
    for (final f in item['fields'] as List) {
      if (f is! Map || f['name'] is! String || f['type'] is! String || !apiFieldTypes.contains(f['type'])) _fail('Champ invalide dans « ' + rname + ' ».');
      texts.add((f['name'] as String) + ':' + (f['type'] as String) + (f['required'] == true ? '*' : '') + (f['unique'] == true ? '!' : ''));
    }
    spec.resources.add(ApiResourceSpec(rname, parseFieldsSpec(texts.join(','))));
  }
  for (final item in list(o['routes'], _maxRoutes, 'routes')) {
    if (item is! Map || item['method'] is! String || item['path'] is! String || item['body'] is! String) _fail('Route invalide.');
    final status = item['status'] is num ? (item['status'] as num).toInt() : 200;
    spec.routes.add(_makeRoute(spec, item['method'] as String, item['path'] as String, item['body'] as String, status, item['public'] == true,
        item['kind'] == 'json' ? 'json' : (item['kind'] == 'text' ? 'text' : null)));
  }
  spec.requireKey = o['requireKey'] == true;
  for (final item in list(o['keys'], _maxKeys, 'keys')) {
    if (item is! Map || item['name'] is! String || !<String>['read', 'write', 'admin'].contains(item['role'])) _fail('Clé invalide.');
    spec.keys.add(_makeKey(spec, item['name'] as String, item['role'] as String));
  }
  spec.cors = normalizeCors(o['cors'] is List ? (o['cors'] as List).join(',') : '');
  spec.rateLimit = normalizeRateLimit(o['rateLimit'] is num ? (o['rateLimit'] as num).toInt() : 0);
  return spec;
}

List<String> normalizeCors(String text) {
  final out = <String>[];
  for (final part in text.split(',').map((p) => p.trim()).where((p) => p.isNotEmpty)) {
    if (part == '*') {
      out.add('*');
      continue;
    }
    final origin = _originOf(part);
    if (origin == null) _fail('Origine invalide : « ' + part + ' » (ex. https://monsite.com).');
    final trimmed = part.endsWith('/') ? part.substring(0, part.length - 1) : part;
    if (origin != trimmed) _fail('Origine invalide : « ' + part + ' » (schéma, hôte et port seulement).');
    out.add(origin);
  }
  if (out.length > 20) _fail('Trop d\'origines (20 au plus).');
  final seen = <String>{};
  return <String>[for (final o in out) if (seen.add(o)) o];
}

/// Origine d'une adresse http(s) (`https://hote[:port]`, port par défaut omis) ; null si l'adresse n'est pas absolue.
String? _originOf(String text) {
  final u = Uri.tryParse(text);
  if (u == null || !(u.scheme == 'http' || u.scheme == 'https') || u.host.isEmpty) return null;
  final defaultPort = u.scheme == 'https' ? 443 : 80;
  return u.scheme + '://' + u.host + (u.hasPort && u.port != defaultPort ? ':' + u.port.toString() : '');
}

int normalizeRateLimit(int n) {
  if (n < 0 || n > 100000) _fail('La limite doit être un entier de 0 (aucune) à 100 000 requêtes par minute.');
  return n;
}

ApiKeySpec _makeKey(ApiSpec spec, String name, String role) {
  var n = _stripAccents(name.trim()).replaceAll(RegExp(r'[^A-Za-z0-9_-]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '');
  if (n.length > 30) n = n.substring(0, 30);
  if (n.isEmpty) _fail('Nom de clé invalide (lettres, chiffres, - et _).');
  if (spec.keys.any((k) => k.name == n)) _fail('La clé « ' + n + ' » existe déjà.');
  if (spec.keys.length >= _maxKeys) _fail('Trop de clés (' + _maxKeys.toString() + ' au plus).');
  return ApiKeySpec(n, role);
}

ApiRouteSpec _makeRoute(ApiSpec spec, String methodRaw, String pathRaw, String bodyRaw, int status, bool isPublic, String? forced) {
  final method = methodRaw.trim().toUpperCase();
  if (!_routeMethods.contains(method)) _fail('Méthode inconnue : « ' + methodRaw + ' » (' + _routeMethods.join(', ') + ').');
  final path = normalizeRoutePath(pathRaw);
  if (status < 200 || status > 599) _fail('Le statut HTTP doit être compris entre 200 et 599.');
  if (spec.routes.length >= _maxRoutes) _fail('Trop de routes (' + _maxRoutes.toString() + ' au plus).');
  if (bodyRaw.length > 20000) _fail('Réponse trop longue (20 000 caractères au plus).');
  _assertNoConflict(spec, method, path);
  final trimmed = bodyRaw.trim();
  var kind = forced ?? (RegExp(r'^[{[]').hasMatch(trimmed) ? 'json' : 'text');
  var body = bodyRaw;
  if (kind == 'json') {
    try {
      body = jsonEncode(jsonDecode(trimmed));
    } catch (_) {
      _fail('La réponse JSON est invalide : vérifiez les guillemets et les virgules.');
    }
  } else {
    kind = 'text';
  }
  if (status == 204) body = '';
  return ApiRouteSpec(method, path, status, kind, body, isPublic);
}

// ───────────────────────────── Le routeur ─────────────────────────────
class _Store {
  final List<int> ids = <int>[];
  final List<Map<String, dynamic>?> rows = <Map<String, dynamic>?>[];
  int live = 0;
  int nextId = 1;
  final Map<String, Map<dynamic, int>> uniq = <String, Map<dynamic, int>>{};
}

class _Validation {
  _Validation(this.errors, this.conflicts, this.record);
  final List<Map<String, String>> errors;
  final List<Map<String, String>> conflicts;
  final Map<String, dynamic> record;
}

class ApiInsertResult {
  ApiInsertResult.ok(this.count, this.firstId, this.lastId)
      : ok = true,
        status = 201,
        index = -1,
        message = '',
        details = const <Map<String, String>>[];
  ApiInsertResult.failure(this.status, this.index, this.message, this.details)
      : ok = false,
        count = 0,
        firstId = 0,
        lastId = 0;
  final bool ok;
  final int count, firstId, lastId, status, index;
  final String message;
  final List<Map<String, String>> details;
}

class _Compiled {
  _Compiled(this.method, this.segs, this.op, {this.route, this.resource});
  final String method;
  final List<String> segs;
  final String op;
  final ApiRouteSpec? route;
  final ApiResourceSpec? resource;
}

dynamic _normalizeNumber(dynamic v) {
  if (v is double && v.isFinite && v == v.truncateToDouble() && v.abs() < 1e15) return v.toInt();
  return v;
}

String _str(dynamic v) {
  if (v == null) return 'null';
  return _normalizeNumber(v).toString();
}

int _lowerBound(List<int> arr, int value) {
  var lo = 0, hi = arr.length;
  while (lo < hi) {
    final mid = (lo + hi) >> 1;
    if (arr[mid] < value) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

class ApiRuntime {
  ApiRuntime(this.spec, {Map<String, dynamic>? data, List<ApiKeyEntry>? keys, int Function()? now, Map<String, _Bucket>? limits, dynamic openapi, int? maxRecords})
      : _keys = keys ?? <ApiKeyEntry>[],
        _now = now ?? (() => DateTime.now().millisecondsSinceEpoch),
        _limits = limits ?? <String, _Bucket>{},
        _openapi = openapi,
        _maxRecordsAllowed = maxRecords != null && maxRecords > 0 ? maxRecords : _maxRecords {
    _baseSegs = spec.basePath.split('/').where((s) => s.isNotEmpty).toList();
    for (final r in spec.resources) {
      _resourceOf[r.name] = r;
      final s = _fresh(r);
      _stores[r.name] = s;
      final items = data == null ? null : data['items'];
      final given = items is Map && items[r.name] is List ? List<dynamic>.from(items[r.name] as List) : <dynamic>[];
      final valid = <Map<String, dynamic>>[
        for (final x in given)
          if (x is Map && x['id'] is int && (x['id'] as int) > 0) Map<String, dynamic>.from(x),
      ]..sort((a, b) => (a['id'] as int).compareTo(b['id'] as int));
      for (final rec in valid) {
        _insertRow(r, s, rec);
      }
      final nextIds = data == null ? null : data['nextId'];
      final wanted = nextIds is Map && nextIds[r.name] is int ? nextIds[r.name] as int : 0;
      if (wanted > s.nextId) s.nextId = wanted;
    }
    // Les routes personnalisées passent avant celles des ressources.
    for (final route in spec.routes) {
      _table.add(_Compiled(route.method, route.path.split('/').where((s) => s.isNotEmpty).toList(), 'route', route: route));
    }
    for (final resource in spec.resources) {
      _table.add(_Compiled('GET', <String>[resource.name], 'list', resource: resource));
      _table.add(_Compiled('POST', <String>[resource.name], 'create', resource: resource));
      _table.add(_Compiled('POST', <String>[resource.name, 'bulk'], 'bulk', resource: resource));
      _table.add(_Compiled('GET', <String>[resource.name, ':id'], 'get', resource: resource));
      _table.add(_Compiled('PUT', <String>[resource.name, ':id'], 'put', resource: resource));
      _table.add(_Compiled('PATCH', <String>[resource.name, ':id'], 'patch', resource: resource));
      _table.add(_Compiled('DELETE', <String>[resource.name, ':id'], 'delete', resource: resource));
    }
  }

  final ApiSpec spec;
  final List<ApiKeyEntry> _keys;
  final int Function() _now;
  final Map<String, _Bucket> _limits;
  final dynamic _openapi;
  final int _maxRecordsAllowed;
  late final List<String> _baseSegs;
  final Map<String, _Store> _stores = <String, _Store>{};
  final Map<String, ApiResourceSpec> _resourceOf = <String, ApiResourceSpec>{};
  final List<_Compiled> _table = <_Compiled>[];
  static const Map<String, int> _rank = <String, int>{'read': 1, 'write': 2, 'admin': 3};

  _Store _fresh(ApiResourceSpec r) {
    final s = _Store();
    for (final f in r.fields) {
      if (f.unique) s.uniq[f.name] = <dynamic, int>{};
    }
    return s;
  }

  int _indexOfId(_Store s, int id) {
    final i = _lowerBound(s.ids, id);
    return i < s.ids.length && s.ids[i] == id && s.rows[i] != null ? i : -1;
  }

  void _indexAdd(ApiResourceSpec r, _Store s, Map<String, dynamic> rec) {
    for (final f in r.fields) {
      if (f.unique && rec[f.name] != null) s.uniq[f.name]![rec[f.name]] = rec['id'] as int;
    }
  }

  void _indexRemove(ApiResourceSpec r, _Store s, Map<String, dynamic> rec) {
    for (final f in r.fields) {
      if (f.unique && rec[f.name] != null) s.uniq[f.name]!.remove(rec[f.name]);
    }
  }

  void _insertRow(ApiResourceSpec r, _Store s, Map<String, dynamic> rec) {
    final id = rec['id'] as int;
    if (s.ids.isEmpty || id > s.ids.last) {
      s.ids.add(id);
      s.rows.add(rec);
    } else {
      final i = _lowerBound(s.ids, id);
      if (s.ids[i] == id) {
        final old = s.rows[i];
        if (old != null) {
          _indexRemove(r, s, old);
        } else {
          s.live--;
        }
        s.rows[i] = rec;
      } else {
        s.ids.insert(i, id);
        s.rows.insert(i, rec);
      }
    }
    s.live++;
    _indexAdd(r, s, rec);
    if (id >= s.nextId) s.nextId = id + 1;
  }

  void _replaceRow(ApiResourceSpec r, _Store s, int index, Map<String, dynamic> rec) {
    _indexRemove(r, s, s.rows[index]!);
    s.rows[index] = rec;
    _indexAdd(r, s, rec);
  }

  void _removeRow(ApiResourceSpec r, _Store s, int index) {
    _indexRemove(r, s, s.rows[index]!);
    s.rows[index] = null;
    s.live--;
    if (s.ids.length > 1024 && s.live * 2 < s.ids.length) {
      final ids = <int>[];
      final rows = <Map<String, dynamic>?>[];
      for (var i = 0; i < s.ids.length; i++) {
        if (s.rows[i] != null) {
          ids.add(s.ids[i]);
          rows.add(s.rows[i]);
        }
      }
      s.ids
        ..clear()
        ..addAll(ids);
      s.rows
        ..clear()
        ..addAll(rows);
    }
  }

  bool _safeEqual(String a, String b) {
    var diff = a.length ^ b.length;
    final n = math.max(a.length, b.length);
    for (var i = 0; i < n; i++) {
      final x = i < a.length ? a.codeUnitAt(i) : 0;
      final y = i < b.length ? b.codeUnitAt(i) : 0;
      diff |= x ^ y;
    }
    return diff == 0;
  }

  ApiResponse _json(int status, dynamic payload, [Map<String, String>? extra]) =>
      ApiResponse(status, <String, String>{'content-type': 'application/json; charset=utf-8', ...?extra}, status == 204 ? '' : jsonEncode(payload));

  ApiResponse _problem(int status, String error, String message, {Map<String, String>? extra, List<dynamic>? details}) =>
      _json(status, details == null ? <String, dynamic>{'error': error, 'message': message} : <String, dynamic>{'error': error, 'message': message, 'details': details}, extra);

  String? _checkType(ApiField field, dynamic value) {
    switch (field.type) {
      case 'text':
        if (value is! String) return 'Un texte est attendu.';
        return value.length > 10000 ? 'Texte trop long (10 000 caractères au plus).' : null;
      case 'number':
        return value is num && value.isFinite ? null : 'Un nombre est attendu.';
      case 'integer':
        return value is num && value.isFinite && value == value.truncateToDouble() && value.abs() <= 9007199254740991 ? null : 'Un nombre entier est attendu.';
      case 'boolean':
        return value is bool ? null : 'Un booléen (true ou false) est attendu.';
      case 'date':
        if (value is! String || !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) return 'Une date AAAA-MM-JJ est attendue.';
        final y = int.parse(value.substring(0, 4)), m = int.parse(value.substring(5, 7)), d = int.parse(value.substring(8, 10));
        final date = DateTime.utc(y, m, d);
        return date.year == y && date.month == m && date.day == d ? null : 'Date inexistante.';
      default:
        return value is String && value.length <= 254 && RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value) ? null : 'Une adresse e-mail valide est attendue.';
    }
  }

  /// Valide `input`. mode : create | put | patch. `base` = enregistrement existant (PATCH). `batch` = valeurs uniques déjà prises dans le lot.
  _Validation _validate(ApiResourceSpec resource, Map<String, dynamic> input, String mode, Map<String, dynamic>? base, int? selfId, [Map<String, Set<dynamic>>? batch]) {
    final s = _stores[resource.name]!;
    final errors = <Map<String, String>>[];
    final known = <String, ApiField>{for (final f in resource.fields) f.name: f};
    for (final key in input.keys) {
      if (key == 'id') {
        if (mode == 'create') {
          errors.add(<String, String>{'field': 'id', 'message': 'L\'identifiant est attribué par le serveur.'});
        } else if (_normalizeNumber(input['id']) != selfId) {
          errors.add(<String, String>{'field': 'id', 'message': 'L\'identifiant n\'est pas modifiable.'});
        }
      } else if (!known.containsKey(key)) {
        errors.add(<String, String>{'field': key, 'message': 'Champ inconnu.'});
      }
    }
    final record = <String, dynamic>{};
    if (selfId != null) record['id'] = selfId;
    for (final f in resource.fields) {
      final supplied = input.containsKey(f.name);
      final dynamic value = supplied ? input[f.name] : (mode == 'patch' && base != null ? base[f.name] : null);
      if (value == null || value == '') {
        if (f.required) {
          errors.add(<String, String>{'field': f.name, 'message': 'Champ obligatoire.'});
          continue;
        }
        record[f.name] = null;
        continue;
      }
      final problemText = _checkType(f, value);
      if (problemText != null) {
        errors.add(<String, String>{'field': f.name, 'message': problemText});
        continue;
      }
      record[f.name] = _normalizeNumber(value);
    }
    final conflicts = <Map<String, String>>[];
    if (errors.isEmpty) {
      for (final f in resource.fields) {
        if (!f.unique || record[f.name] == null) continue;
        final holder = s.uniq[f.name]![record[f.name]];
        if ((holder != null && holder != selfId) || (batch != null && batch[f.name]!.contains(record[f.name]))) {
          conflicts.add(<String, String>{'field': f.name, 'message': 'Cette valeur existe déjà.'});
        }
      }
    }
    return _Validation(errors, conflicts, record);
  }

  String _interpolate(String text, Map<String, String> params, Map<String, String> query, dynamic body, String method, String path) {
    return text.replaceAllMapped(RegExp(r'\{([A-Za-z_][A-Za-z0-9_.]*)\}'), (m) {
      final parts = m.group(1)!.split('.');
      dynamic node;
      if (parts[0] == 'query') {
        node = query;
      } else if (parts[0] == 'body') {
        node = body;
      } else if (parts[0] == 'method') {
        return method;
      } else if (parts[0] == 'path') {
        return path;
      } else if (parts[0] == 'date') {
        return DateTime.fromMillisecondsSinceEpoch(_now(), isUtc: true).toIso8601String();
      } else {
        node = params;
        parts.insert(0, 'params');
      }
      for (var i = 1; i < parts.length; i++) {
        final index = int.tryParse(parts[i]);
        if (node is Map && node.containsKey(parts[i])) {
          node = node[parts[i]];
        } else if (node is List && index != null && index >= 0 && index < node.length) {
          node = node[index];
        } else {
          return '';
        }
      }
      if (node == null) return '';
      if (node is Map || node is List) return jsonEncode(node);
      return _normalizeNumber(node).toString();
    });
  }

  dynamic _interpolateJson(dynamic node, Map<String, String> params, Map<String, String> query, dynamic body, String method, String path) {
    if (node is String) return _interpolate(node, params, query, body, method, path);
    if (node is List) return <dynamic>[for (final x in node) _interpolateJson(x, params, query, body, method, path)];
    if (node is Map) return <String, dynamic>{for (final k in node.keys) k.toString(): _interpolateJson(node[k], params, query, body, method, path)};
    return node;
  }

  /// Insère un lot de façon atomique (tout ou rien).
  ApiInsertResult insertMany(String resourceName, List<dynamic> rows) {
    final resource = _resourceOf[resourceName]!, s = _stores[resourceName]!;
    if (s.live + rows.length > _maxRecordsAllowed) return ApiInsertResult.failure(507, -1, 'Nombre maximal d\'enregistrements atteint.', const <Map<String, String>>[]);
    final batch = <String, Set<dynamic>>{
      for (final f in resource.fields)
        if (f.unique) f.name: <dynamic>{},
    };
    final prepared = <Map<String, dynamic>>[];
    for (var i = 0; i < rows.length; i++) {
      final row = rows[i];
      if (row is! Map) return ApiInsertResult.failure(422, i, 'Chaque élément doit être un objet JSON.', const <Map<String, String>>[]);
      final v = _validate(resource, Map<String, dynamic>.from(row), 'create', null, null, batch);
      if (v.errors.isNotEmpty) return ApiInsertResult.failure(422, i, 'Données invalides.', v.errors);
      if (v.conflicts.isNotEmpty) return ApiInsertResult.failure(409, i, 'Une valeur unique existe déjà.', v.conflicts);
      for (final f in resource.fields) {
        if (f.unique && v.record[f.name] != null) batch[f.name]!.add(v.record[f.name]);
      }
      prepared.add(v.record);
    }
    final firstId = s.nextId;
    for (final record in prepared) {
      final rec = <String, dynamic>{'id': s.nextId++, ...record};
      _insertRow(resource, s, rec);
    }
    return ApiInsertResult.ok(prepared.length, firstId, s.nextId - 1);
  }

  String _decodeQuery(String s) {
    try {
      return Uri.decodeQueryComponent(s);
    } catch (_) {
      return s;
    }
  }

  Map<String, String> _parseQuery(String text) {
    final out = <String, String>{};
    if (text.isEmpty) return out;
    for (final pair in text.split('&')) {
      if (pair.isEmpty) continue;
      final eq = pair.indexOf('=');
      final rawKey = eq < 0 ? pair : pair.substring(0, eq);
      final rawValue = eq < 0 ? '' : pair.substring(eq + 1);
      out.putIfAbsent(_decodeQuery(rawKey), () => _decodeQuery(rawValue));
    }
    return out;
  }

  ApiResponse handle(ApiRequest req) {
    final method = req.method.toUpperCase();
    final hin = <String, String>{for (final e in req.headers.entries) e.key.toLowerCase(): e.value};
    final base = <String, String>{'cache-control': 'no-store', 'x-content-type-options': 'nosniff'};
    final origin = hin['origin'];
    final wildcard = spec.cors.contains('*');
    if (origin != null && origin.isNotEmpty && (wildcard || spec.cors.contains(origin))) {
      base['access-control-allow-origin'] = wildcard ? '*' : origin;
      if (!wildcard) base['vary'] = 'Origin';
      base['access-control-expose-headers'] = 'Location, Retry-After';
    }
    ApiResponse done(ApiResponse r) => ApiResponse(r.status, <String, String>{...base, ...r.headers}, method == 'HEAD' ? '' : r.body);

    if (spec.rateLimit > 0) {
      final now = _now();
      final bucket = now ~/ 60000;
      final id = req.ip.isEmpty ? 'local' : req.ip;
      var entry = _limits[id];
      if (entry == null || entry.bucket != bucket) {
        entry = _Bucket(bucket);
        _limits[id] = entry;
        if (_limits.length > 10000) _limits.removeWhere((k, v) => v.bucket != bucket);
      }
      entry.count++;
      if (entry.count > spec.rateLimit) {
        return done(_problem(429, 'rate_limited', 'Trop de requêtes : réessayez dans un instant.', extra: <String, String>{'retry-after': (60 - ((now % 60000) ~/ 1000)).toString()}));
      }
    }
    if (method == 'OPTIONS') {
      final preflight = <String, String>{};
      if (base.containsKey('access-control-allow-origin')) {
        preflight['access-control-allow-methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
        preflight['access-control-allow-headers'] = 'Content-Type, Authorization, X-API-Key';
        preflight['access-control-max-age'] = '600';
      }
      return done(ApiResponse(204, preflight, ''));
    }

    final url = req.url.isEmpty ? '/' : req.url;
    final qi = url.indexOf('?');
    final rawPath = qi >= 0 ? url.substring(0, qi) : url;
    if (!rawPath.startsWith('/')) return done(_problem(400, 'bad_request', 'Chemin invalide.'));
    final rawSegs = rawPath.split('/').sublist(1);
    if (rawSegs.length > 1 && rawSegs.last == '') rawSegs.removeLast();
    final segs = <String>[];
    try {
      for (final s in rawSegs) {
        segs.add(Uri.decodeComponent(s));
      }
    } catch (_) {
      return done(_problem(400, 'bad_request', 'Chemin mal encodé.'));
    }
    final query = _parseQuery(qi >= 0 ? url.substring(qi + 1) : '');
    final path = '/' + segs.join('/');

    for (var i = 0; i < _baseSegs.length; i++) {
      if (i >= segs.length || segs[i] != _baseSegs[i]) return done(_problem(404, 'not_found', 'Ressource introuvable.'));
    }
    final rest = segs.sublist(_baseSegs.length);
    final isGet = method == 'GET' || method == 'HEAD';
    final effective = method == 'HEAD' ? 'GET' : method;

    if (isGet && rest.length == 1 && rest[0] == 'health') return done(_json(200, <String, dynamic>{'status': 'ok', 'name': spec.name, 'version': spec.version}));
    if (isGet && rest.length == 1 && rest[0] == 'openapi.json' && _openapi != null) return done(_json(200, _openapi));

    _Compiled? matched;
    var params = <String, String>{};
    final allowed = <String>[];
    for (final c in _table) {
      if (c.segs.length != rest.length) continue;
      final p = <String, String>{};
      var ok = true;
      for (var i = 0; i < c.segs.length; i++) {
        if (c.segs[i].startsWith(':')) {
          p[c.segs[i].substring(1)] = rest[i];
        } else if (c.segs[i] != rest[i]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      if (!allowed.contains(c.method)) allowed.add(c.method);
      if (matched == null && c.method == effective) {
        matched = c;
        params = p;
      }
    }

    final matchedRoute = matched?.route;
    if (spec.requireKey && !(matchedRoute != null && matchedRoute.isPublic)) {
      var presented = hin['x-api-key'] ?? '';
      final auth = hin['authorization'] ?? '';
      final bearer = RegExp(r'^Bearer\s+', caseSensitive: false);
      if (presented.isEmpty && bearer.hasMatch(auth)) presented = auth.replaceFirst(bearer, '').trim();
      ApiKeyEntry? found;
      if (presented.isNotEmpty) {
        for (final k in _keys) {
          if (_safeEqual(presented, k.secret) && found == null) found = k;
        }
      }
      if (found == null) return done(_problem(401, 'unauthorized', 'Clé d\'API manquante ou invalide.', extra: <String, String>{'www-authenticate': 'ApiKey realm="api"'}));
      if ((_rank[found.role] ?? 0) < (isGet ? 1 : 2)) return done(_problem(403, 'forbidden', 'Cette clé n\'a pas le droit d\'effectuer cette opération.'));
    }
    final route = matched;
    if (route == null) {
      if (allowed.isNotEmpty) return done(_problem(405, 'method_not_allowed', 'Méthode non autorisée pour ce chemin.', extra: <String, String>{'allow': allowed.join(', ')}));
      return done(_problem(404, 'not_found', 'Ressource introuvable.'));
    }

    dynamic body;
    if (effective == 'POST' || effective == 'PUT' || effective == 'PATCH') {
      final raw = req.body;
      if (raw.length > _maxBody) return done(_problem(413, 'payload_too_large', 'Corps de requête trop volumineux (5 Mo au plus).'));
      if (raw.trim().isNotEmpty) {
        try {
          body = jsonDecode(raw);
        } catch (_) {
          if (route.op != 'route') return done(_problem(400, 'invalid_json', 'Le corps n\'est pas un JSON valide.'));
        }
      }
      final listBody = route.op == 'bulk' && body is List;
      if (route.op != 'route' && !listBody && body is! Map) return done(_problem(400, 'invalid_body', 'Le corps doit être un objet JSON.'));
    }

    final customRoute = route.route;
    if (route.op == 'route' && customRoute != null) {
      if (customRoute.kind == 'json') return done(_json(customRoute.status, _interpolateJson(jsonDecode(customRoute.body), params, query, body, effective, path)));
      return done(ApiResponse(customRoute.status, <String, String>{'content-type': 'text/plain; charset=utf-8'}, customRoute.status == 204 ? '' : _interpolate(customRoute.body, params, query, body, effective, path)));
    }

    final resource = route.resource!;
    final store = _stores[resource.name]!;
    if (route.op == 'list') return done(_list(resource, store, query));
    if (route.op == 'create') {
      final r = insertMany(resource.name, <dynamic>[body]);
      if (!r.ok) return done(_problem(r.status, r.status == 422 ? 'validation_failed' : (r.status == 409 ? 'conflict' : 'storage_full'), r.message, details: r.status == 507 ? null : r.details));
      return done(_json(201, store.rows[_indexOfId(store, r.firstId)], <String, String>{'location': '/' + <String>[..._baseSegs, resource.name, r.firstId.toString()].join('/')}));
    }
    if (route.op == 'bulk') {
      final dynamic rows = body is List ? body : (body as Map)['data'];
      if (rows is! List) return done(_problem(400, 'invalid_body', 'Attendu : un tableau JSON ou { "data": [...] }.'));
      if (rows.isEmpty || rows.length > _maxBulk) return done(_problem(400, 'bad_request', 'Un lot contient de 1 à ' + _maxBulk.toString() + ' enregistrements.'));
      final r = insertMany(resource.name, rows);
      if (!r.ok) {
        return done(_problem(r.status, r.status == 422 ? 'validation_failed' : (r.status == 409 ? 'conflict' : 'storage_full'),
            (r.index >= 0 ? 'Enregistrement ' + (r.index + 1).toString() + ' refusé : ' : '') + r.message,
            details: r.status == 507 ? null : <dynamic>[for (final d in r.details) <String, dynamic>{'index': r.index, 'field': d['field'], 'message': d['message']}]));
      }
      return done(_json(201, <String, dynamic>{'created': r.count, 'firstId': r.firstId, 'lastId': r.lastId}));
    }
    final rawId = params['id'] ?? '';
    final index = RegExp(r'^[1-9][0-9]{0,14}$').hasMatch(rawId) ? _indexOfId(store, int.parse(rawId)) : -1;
    if (index < 0) return done(_problem(404, 'not_found', 'Enregistrement introuvable.'));
    if (route.op == 'get') return done(_json(200, store.rows[index]));
    final id = int.parse(rawId);
    if (route.op == 'delete') {
      _removeRow(resource, store, index);
      return done(_json(204, null));
    }
    final v = _validate(resource, Map<String, dynamic>.from(body as Map), route.op == 'put' ? 'put' : 'patch', store.rows[index], id);
    if (v.errors.isNotEmpty) return done(_problem(422, 'validation_failed', 'Données invalides.', details: v.errors));
    if (v.conflicts.isNotEmpty) return done(_problem(409, 'conflict', 'Une valeur unique existe déjà.', details: v.conflicts));
    final updated = Map<String, dynamic>.from(v.record);
    _replaceRow(resource, store, index, updated);
    return done(_json(200, updated));
  }

  int _compareValues(dynamic a, dynamic b) {
    if (a is String && b is String) return a.compareTo(b);
    if (a is bool && b is bool) return (a ? 1 : 0) - (b ? 1 : 0);
    return (a as num).compareTo(b as num);
  }

  ApiResponse _list(ApiResourceSpec resource, _Store store, Map<String, String> query) {
    const reserved = <String>['limit', 'offset', 'sort', 'q', 'after'];
    final fieldOf = <String, ApiField>{for (final f in resource.fields) f.name: f};
    final filters = <List<String>>[];
    for (final k in query.keys) {
      if (reserved.contains(k)) continue;
      if (!fieldOf.containsKey(k) && k != 'id') return _problem(400, 'unknown_filter', 'Filtre inconnu : « ' + k + ' ».');
      filters.add(<String>[k, query[k]!]);
    }
    final limit = query.containsKey('limit') ? int.tryParse(query['limit']!) : 50;
    final offset = query.containsKey('offset') ? int.tryParse(query['offset']!) : 0;
    if (limit == null || limit < 1 || limit > _maxPage) return _problem(400, 'bad_request', 'limit doit être un entier de 1 à ' + _maxPage.toString() + '.');
    if (offset == null || offset < 0) return _problem(400, 'bad_request', 'offset doit être un entier positif ou nul.');
    var sortField = 'id', dir = 1;
    final sortText = query['sort'];
    if (sortText != null && sortText.isNotEmpty) {
      dir = sortText.startsWith('-') ? -1 : 1;
      sortField = sortText.replaceFirst(RegExp(r'^[-+]'), '');
      if (!fieldOf.containsKey(sortField) && sortField != 'id') return _problem(400, 'bad_request', 'Tri impossible : champ « ' + sortField + ' » inconnu.');
    }
    var after = 0;
    if (query.containsKey('after')) {
      final parsed = int.tryParse(query['after']!);
      if (parsed == null || parsed < 0) return _problem(400, 'bad_request', 'after doit être un entier positif ou nul (dernier id déjà reçu).');
      after = parsed;
      if (sortField != 'id' || dir != 1 || offset != 0) return _problem(400, 'bad_request', 'after se combine seulement avec le tri par id croissant et sans offset.');
    }
    final needle = (query['q'] ?? '').toLowerCase();
    bool matches(Map<String, dynamic> row) {
      for (final f in filters) {
        if (_str(row[f[0]]) != f[1]) return false;
      }
      if (needle.isNotEmpty && !resource.fields.any((f) => (f.type == 'text' || f.type == 'email') && row[f.name] is String && (row[f.name] as String).toLowerCase().contains(needle))) return false;
      return true;
    }

    // Ordre de parcours : tri sur un champ (valeurs nulles en fin de liste dans les deux sens) ou ordre de stockage par id.
    List<int>? seq;
    if (sortField != 'id') {
      final live = <List<dynamic>>[];
      for (var i = 0; i < store.ids.length; i++) {
        final row = store.rows[i];
        if (row != null) live.add(<dynamic>[store.ids[i], row[sortField]]);
      }
      live.sort((a, b) {
        if (a[1] == b[1]) return (a[0] as int).compareTo(b[0] as int);
        if (a[1] == null) return 1;
        if (b[1] == null) return -1;
        return _compareValues(a[1], b[1]);
      });
      var order = <int>[for (final x in live) x[0] as int];
      if (dir < 0) {
        final nulls = <int>[], values = <int>[];
        for (final id in order) {
          final row = store.rows[_indexOfId(store, id)]!;
          if (row[sortField] == null) {
            nulls.add(id);
          } else {
            values.add(id);
          }
        }
        order = <int>[...values.reversed, ...nulls];
      }
      seq = order;
    }
    final order = seq;
    final n = order != null ? order.length : store.ids.length;
    final plain = filters.isEmpty && needle.isEmpty;
    final start = after > 0 ? _lowerBound(store.ids, after + 1) : 0;
    final page = <Map<String, dynamic>>[];
    var seen = 0, total = plain ? store.live : 0;
    final forward = sortField != 'id' || dir > 0;
    for (var k = 0; k < n - start; k++) {
      final pos = forward ? start + k : n - 1 - k;
      Map<String, dynamic>? row;
      if (order != null) {
        final i = _indexOfId(store, order[pos]);
        row = i < 0 ? null : store.rows[i];
      } else {
        row = store.rows[pos];
      }
      if (row == null || !matches(row)) continue;
      if (!plain) total++;
      if (seen >= offset && page.length < limit) page.add(row);
      seen++;
      if (plain && page.length >= limit) break;
    }
    final payload = <String, dynamic>{'data': page, 'total': total, 'limit': limit, 'offset': offset};
    if (page.length == limit && page.isNotEmpty) payload['next_after'] = page.last['id'];
    return _json(200, payload);
  }

  /// Copie des données (enregistrements triés par id) et des compteurs d'identifiants.
  Map<String, dynamic> snapshot() {
    final nextId = <String, dynamic>{}, items = <String, dynamic>{};
    for (final r in spec.resources) {
      final s = _stores[r.name]!;
      nextId[r.name] = s.nextId;
      items[r.name] = <dynamic>[for (final row in s.rows) if (row != null) Map<String, dynamic>.from(row)];
    }
    return <String, dynamic>{'nextId': nextId, 'items': items};
  }

  int count(String name) => _stores[name]?.live ?? 0;

  /// Vide une ressource (ou toutes) et repart de l'id 1.
  void clear([String? name]) {
    for (final r in spec.resources) {
      if (name == null || r.name == name) _stores[r.name] = _fresh(r);
    }
  }
}

// ───────────────────────────── OpenAPI 3.1 ─────────────────────────────
List<String> describeRoutes(ApiSpec spec) {
  final out = <String>['GET ' + spec.basePath + '/health', 'GET ' + spec.basePath + '/openapi.json'];
  for (final r in spec.routes) {
    out.add(r.method + ' ' + spec.basePath + r.path);
  }
  for (final r in spec.resources) {
    final p = spec.basePath + '/' + r.name;
    out.addAll(<String>['GET ' + p, 'POST ' + p, 'POST ' + p + '/bulk', 'GET ' + p + '/:id', 'PUT ' + p + '/:id', 'PATCH ' + p + '/:id', 'DELETE ' + p + '/:id']);
  }
  return out;
}

Map<String, dynamic> _openApiType(String type) {
  switch (type) {
    case 'text':
      return <String, dynamic>{'type': 'string', 'maxLength': 10000};
    case 'number':
      return <String, dynamic>{'type': 'number'};
    case 'integer':
      return <String, dynamic>{'type': 'integer'};
    case 'boolean':
      return <String, dynamic>{'type': 'boolean'};
    case 'date':
      return <String, dynamic>{'type': 'string', 'format': 'date'};
    default:
      return <String, dynamic>{'type': 'string', 'format': 'email', 'maxLength': 254};
  }
}

String _schemaName(String name) => name.split('-').map((p) => p.isEmpty ? p : p[0].toUpperCase() + p.substring(1)).join('');

Map<String, dynamic> buildOpenApi(ApiSpec spec) {
  final paths = <String, dynamic>{};
  final errorRef = <String, dynamic>{
    'content': <String, dynamic>{'application/json': <String, dynamic>{'schema': <String, dynamic>{r'$ref': '#/components/schemas/Error'}}},
  };
  Map<String, dynamic> withError(String description) => <String, dynamic>{'description': description, ...errorRef};
  final schemas = <String, dynamic>{
    'Error': <String, dynamic>{
      'type': 'object',
      'required': <String>['error', 'message'],
      'properties': <String, dynamic>{
        'error': <String, dynamic>{'type': 'string'},
        'message': <String, dynamic>{'type': 'string'},
        'details': <String, dynamic>{
          'type': 'array',
          'items': <String, dynamic>{'type': 'object', 'properties': <String, dynamic>{'field': <String, dynamic>{'type': 'string'}, 'message': <String, dynamic>{'type': 'string'}}},
        },
      },
    },
  };
  final secured = spec.requireKey;
  final security = secured ? <dynamic>[<String, dynamic>{'ApiKeyAuth': <dynamic>[]}, <String, dynamic>{'BearerAuth': <dynamic>[]}] : null;
  Map<String, dynamic> secureOp(Map<String, dynamic> op, [bool isPublic = false]) {
    if (!secured) return op;
    final responses = <String, dynamic>{...(op['responses'] as Map<String, dynamic>)};
    if (!isPublic) {
      responses['401'] = withError('Clé d\'API manquante ou invalide.');
      responses['403'] = withError('Droits insuffisants.');
    }
    return <String, dynamic>{...op, 'security': isPublic ? <dynamic>[] : security, 'responses': responses};
  }

  paths['/health'] = <String, dynamic>{
    'get': <String, dynamic>{'summary': 'État du service', 'responses': <String, dynamic>{'200': <String, dynamic>{'description': 'Service disponible.'}}, 'security': <dynamic>[]},
  };
  paths['/openapi.json'] = <String, dynamic>{
    'get': <String, dynamic>{'summary': 'Description OpenAPI de l\'API', 'responses': <String, dynamic>{'200': <String, dynamic>{'description': 'Document OpenAPI 3.1.'}}, 'security': <dynamic>[]},
  };
  for (final r in spec.resources) {
    final sn = _schemaName(r.name);
    final props = <String, dynamic>{};
    for (final f in r.fields) {
      final t = _openApiType(f.type);
      props[f.name] = f.required ? t : <String, dynamic>{...t, 'type': <dynamic>[t['type'], 'null']};
    }
    final required = <String>[for (final f in r.fields) if (f.required) f.name];
    schemas[sn + 'Input'] = <String, dynamic>{'type': 'object', 'additionalProperties': false, 'properties': props, if (required.isNotEmpty) 'required': required};
    schemas[sn] = <String, dynamic>{'type': 'object', 'required': <String>['id'], 'properties': <String, dynamic>{'id': <String, dynamic>{'type': 'integer'}, ...props}};
    final idParam = <dynamic>[<String, dynamic>{'name': 'id', 'in': 'path', 'required': true, 'schema': <String, dynamic>{'type': 'integer', 'minimum': 1}}];
    final body = <String, dynamic>{'required': true, 'content': <String, dynamic>{'application/json': <String, dynamic>{'schema': <String, dynamic>{r'$ref': '#/components/schemas/' + sn + 'Input'}}}};
    final one = <String, dynamic>{'description': 'L\'enregistrement.', 'content': <String, dynamic>{'application/json': <String, dynamic>{'schema': <String, dynamic>{r'$ref': '#/components/schemas/' + sn}}}};
    final invalid = withError('Données invalides.');
    paths['/' + r.name] = <String, dynamic>{
      'get': secureOp(<String, dynamic>{
        'summary': 'Liste des ' + r.name,
        'tags': <String>[r.name],
        'parameters': <dynamic>[
          <String, dynamic>{'name': 'limit', 'in': 'query', 'schema': <String, dynamic>{'type': 'integer', 'minimum': 1, 'maximum': 1000, 'default': 50}},
          <String, dynamic>{
            'name': 'after',
            'in': 'query',
            'description': 'Pagination par curseur : renvoie les enregistrements d\'id supérieur (valeur next_after de la page précédente). Incompatible avec offset et sort.',
            'schema': <String, dynamic>{'type': 'integer', 'minimum': 0},
          },
          <String, dynamic>{'name': 'offset', 'in': 'query', 'schema': <String, dynamic>{'type': 'integer', 'minimum': 0, 'default': 0}},
          <String, dynamic>{'name': 'sort', 'in': 'query', 'description': 'Champ de tri ; préfixe - pour décroissant.', 'schema': <String, dynamic>{'type': 'string'}},
          <String, dynamic>{'name': 'q', 'in': 'query', 'description': 'Recherche dans les champs texte et e-mail.', 'schema': <String, dynamic>{'type': 'string'}},
          for (final f in r.fields) <String, dynamic>{'name': f.name, 'in': 'query', 'description': 'Filtre d\'égalité.', 'schema': _openApiType(f.type)},
        ],
        'responses': <String, dynamic>{
          '200': <String, dynamic>{
            'description': 'Page de résultats.',
            'content': <String, dynamic>{
              'application/json': <String, dynamic>{
                'schema': <String, dynamic>{
                  'type': 'object',
                  'properties': <String, dynamic>{
                    'data': <String, dynamic>{'type': 'array', 'items': <String, dynamic>{r'$ref': '#/components/schemas/' + sn}},
                    'total': <String, dynamic>{'type': 'integer'},
                    'limit': <String, dynamic>{'type': 'integer'},
                    'offset': <String, dynamic>{'type': 'integer'},
                    'next_after': <String, dynamic>{'type': 'integer', 'description': 'Curseur de la page suivante (absent à la dernière page).'},
                  },
                },
              },
            },
          },
        },
      }),
      'post': secureOp(<String, dynamic>{
        'summary': 'Crée un enregistrement',
        'tags': <String>[r.name],
        'requestBody': body,
        'responses': <String, dynamic>{'201': <String, dynamic>{...one, 'description': 'Créé.'}, '409': withError('Valeur unique déjà utilisée.'), '422': invalid},
      }),
    };
    paths['/' + r.name + '/bulk'] = <String, dynamic>{
      'post': secureOp(<String, dynamic>{
        'summary': 'Import en masse (atomique, 1 000 enregistrements au plus)',
        'tags': <String>[r.name],
        'requestBody': <String, dynamic>{
          'required': true,
          'content': <String, dynamic>{
            'application/json': <String, dynamic>{
              'schema': <String, dynamic>{'type': 'array', 'minItems': 1, 'maxItems': 1000, 'items': <String, dynamic>{r'$ref': '#/components/schemas/' + sn + 'Input'}},
            },
          },
        },
        'responses': <String, dynamic>{
          '201': <String, dynamic>{
            'description': 'Tous les enregistrements sont créés.',
            'content': <String, dynamic>{
              'application/json': <String, dynamic>{
                'schema': <String, dynamic>{
                  'type': 'object',
                  'properties': <String, dynamic>{'created': <String, dynamic>{'type': 'integer'}, 'firstId': <String, dynamic>{'type': 'integer'}, 'lastId': <String, dynamic>{'type': 'integer'}},
                },
              },
            },
          },
          '409': withError('Valeur unique déjà utilisée (aucun enregistrement créé).'),
          '422': invalid,
          '507': withError('Limite d\'enregistrements atteinte.'),
        },
      }),
    };
    paths['/' + r.name + '/{id}'] = <String, dynamic>{
      'get': secureOp(<String, dynamic>{'summary': 'Lit un enregistrement', 'tags': <String>[r.name], 'parameters': idParam, 'responses': <String, dynamic>{'200': one, '404': withError('Introuvable.')}}),
      'put': secureOp(<String, dynamic>{
        'summary': 'Remplace un enregistrement',
        'tags': <String>[r.name],
        'parameters': idParam,
        'requestBody': body,
        'responses': <String, dynamic>{'200': one, '404': withError('Introuvable.'), '409': withError('Valeur unique déjà utilisée.'), '422': invalid},
      }),
      'patch': secureOp(<String, dynamic>{
        'summary': 'Modifie des champs',
        'tags': <String>[r.name],
        'parameters': idParam,
        'requestBody': <String, dynamic>{...body, 'required': true},
        'responses': <String, dynamic>{'200': one, '404': withError('Introuvable.'), '409': withError('Valeur unique déjà utilisée.'), '422': invalid},
      }),
      'delete': secureOp(<String, dynamic>{
        'summary': 'Supprime un enregistrement',
        'tags': <String>[r.name],
        'parameters': idParam,
        'responses': <String, dynamic>{'204': <String, dynamic>{'description': 'Supprimé.'}, '404': withError('Introuvable.')},
      }),
    };
  }
  for (final route in spec.routes) {
    final p = route.path.replaceAllMapped(RegExp(r':([A-Za-z_][A-Za-z0-9_]*)'), (m) => '{' + m.group(1)! + '}');
    final parameters = <dynamic>[
      for (final m in RegExp(r':([A-Za-z_][A-Za-z0-9_]*)').allMatches(route.path)) <String, dynamic>{'name': m.group(1), 'in': 'path', 'required': true, 'schema': <String, dynamic>{'type': 'string'}},
    ];
    Map<String, dynamic>? content;
    if (route.status != 204) {
      content = route.kind == 'json'
          ? <String, dynamic>{'application/json': <String, dynamic>{'example': jsonDecode(route.body)}}
          : <String, dynamic>{'text/plain': <String, dynamic>{'schema': <String, dynamic>{'type': 'string'}, 'example': route.body}};
    }
    final existing = paths[p] is Map ? Map<String, dynamic>.from(paths[p] as Map) : <String, dynamic>{};
    existing[route.method.toLowerCase()] = secureOp(<String, dynamic>{
      'summary': 'Route personnalisée ' + route.method + ' ' + route.path,
      'tags': <String>['personnalisées'],
      if (parameters.isNotEmpty) 'parameters': parameters,
      'responses': <String, dynamic>{route.status.toString(): <String, dynamic>{'description': 'Réponse définie dans le script.', if (content != null) 'content': content}},
    }, route.isPublic);
    paths[p] = existing;
  }
  return <String, dynamic>{
    'openapi': '3.1.0',
    'info': <String, dynamic>{'title': spec.name, 'version': spec.version},
    'servers': <dynamic>[<String, dynamic>{'url': spec.basePath.isEmpty ? '/' : spec.basePath}],
    'paths': paths,
    'components': <String, dynamic>{
      'schemas': schemas,
      if (secured) 'securitySchemes': <String, dynamic>{'ApiKeyAuth': <String, dynamic>{'type': 'apiKey', 'in': 'header', 'name': 'X-API-Key'}, 'BearerAuth': <String, dynamic>{'type': 'http', 'scheme': 'bearer'}},
    },
    if (secured) 'security': security,
  };
}

/// Serveur Node.js autonome (un fichier, aucune dépendance) : gabarit généré par scripts/generate-dart-rest-server.mjs.
String buildStandaloneServer(ApiSpec spec) {
  final normalized = validateApiSpec(jsonDecode(jsonEncode(spec.toJson())));
  final comment = (normalized.name + ' v' + normalized.version).replaceAll(RegExp(r"[^\p{L}\p{N} ._()'+-]", unicode: true), ' ');
  return berkiosRestServerHead.replaceFirst(berkiosRestServerNameMarker, comment) +
      'const SPEC = ' + jsonEncode(normalized.toJson()) + ';\n' +
      'const OPENAPI = ' + jsonEncode(buildOpenApi(normalized)) + ';\n' +
      berkiosRestServerTail;
}

// ───────────────────────────── État de l'API en cours de définition ─────────────────────────────
class ApiBuilder {
  ApiSpec spec = emptyApiSpec();
  Map<String, dynamic> _store = <String, dynamic>{'nextId': <String, dynamic>{}, 'items': <String, dynamic>{}};
  ApiRuntime? _live;
  final Map<String, String> _secrets = <String, String>{};
  final Map<String, _Bucket> _limits = <String, _Bucket>{};
  int lastStatus = 0;
  Map<String, String> lastHeaders = <String, String>{};

  /// Serveur distant : si défini, `api-appeler` envoie la requête à ce serveur au lieu d'appeler le routeur local.
  String baseUrl = '';

  String _randomSecret() {
    final random = math.Random.secure();
    return <String>[for (var i = 0; i < 24; i++) random.nextInt(256).toRadixString(16).padLeft(2, '0')].join();
  }

  ApiRuntime _rt() {
    return _live ??= ApiRuntime(
      spec,
      data: _store,
      limits: _limits,
      openapi: buildOpenApi(spec),
      keys: <ApiKeyEntry>[
        for (final k in spec.keys)
          if ((_secrets[k.name] ?? '').isNotEmpty) ApiKeyEntry(k.name, k.role, _secrets[k.name]!),
      ],
    );
  }

  void _changed() {
    final live = _live;
    if (live != null) {
      _store = live.snapshot();
      _live = null;
    }
  }

  void create(String name, [String basePath = '/api', String version = '1.0.0']) {
    var clean = _cleanLine(name);
    if (clean.length > 80) clean = clean.substring(0, 80).trim();
    if (clean.isEmpty) _fail('Donnez un nom à l\'API.');
    if (!_versionRe.hasMatch(version)) _fail('Version invalide (forme 1.2.3).');
    spec = emptyApiSpec(clean, normalizeBasePath(basePath), version);
    _store = <String, dynamic>{'nextId': <String, dynamic>{}, 'items': <String, dynamic>{}};
    _live = null;
    _secrets.clear();
    _limits.clear();
    lastStatus = 0;
    lastHeaders = <String, String>{};
  }

  void addResource(String name, String fieldsText) {
    final rname = resourceSlug(name);
    if (spec.resources.any((r) => r.name == rname)) _fail('La ressource « ' + rname + ' » existe déjà.');
    if (spec.resources.length >= _maxResources) _fail('Trop de ressources (' + _maxResources.toString() + ' au plus).');
    for (final r in spec.routes) {
      final s = _shapeOf(r.path);
      if (s == '/' + rname || s == '/' + rname + '/:' || s == '/' + rname + '/bulk') _fail('La route personnalisée ' + r.method + ' ' + r.path + ' occupe déjà ce chemin.');
    }
    if (rname == 'health') _fail('« health » est réservé par le moteur (point de contrôle GET /health).');
    final resource = ApiResourceSpec(rname, parseFieldsSpec(fieldsText));
    _changed();
    spec.resources.add(resource);
  }

  void addRoute(String method, String path, String body, [int status = 200, bool isPublic = false]) {
    final route = _makeRoute(spec, method, path, body, status, isPublic, null);
    _changed();
    spec.routes.add(route);
  }

  void setSecure(bool on) {
    _changed();
    spec.requireKey = on;
  }

  void setCors(String text) {
    final cors = normalizeCors(text);
    _changed();
    spec.cors = cors;
  }

  void setRateLimit(int n) {
    final v = normalizeRateLimit(n);
    _changed();
    spec.rateLimit = v;
    _limits.clear();
  }

  /// Adresse d'un serveur distant (http ou https) ; texte vide = retour à l'API locale d'essai.
  void setBase(String url) {
    final t = url.trim();
    if (t.isEmpty) {
      baseUrl = '';
      return;
    }
    final u = Uri.tryParse(t);
    final origin = u == null ? null : _originOf(t);
    if (u == null || origin == null) _fail('Adresse invalide : « ' + url + ' » (ex. https://api.monsite.com).');
    if (u.userInfo.isNotEmpty || u.hasQuery || u.hasFragment) _fail('Adresse http(s) attendue, sans identifiants, paramètres ni ancre.');
    baseUrl = origin + u.path.replaceAll(RegExp(r'/+$'), '');
  }

  /// Crée une clé et retourne son secret (à garder : il n'est ni exporté ni relisible).
  String newKey(String name, String role) {
    final key = _makeKey(spec, name, role);
    final secret = _randomSecret();
    _changed();
    spec.keys.add(key);
    _secrets[key.name] = secret;
    return secret;
  }

  /// Ajoute des enregistrements de démonstration (tableau JSON), validés comme par POST ; tout ou rien.
  int seed(String resourceName, String jsonText) {
    final rname = resourceSlug(resourceName);
    if (!spec.resources.any((r) => r.name == rname)) _fail('Ressource inconnue : « ' + rname + ' ». Déclarez-la d\'abord avec api-ressource.');
    dynamic rows;
    try {
      rows = jsonDecode(jsonText);
    } catch (_) {
      _fail('Les données doivent être un tableau JSON, par exemple [{"titre":"A"}].');
    }
    if (rows is! List) _fail('Les données doivent être un tableau JSON.');
    if (rows.length > _maxSeed) _fail('Trop d\'enregistrements d\'un coup (' + _maxSeed.toString() + ' au plus).');
    final r = _rt().insertMany(rname, rows);
    if (!r.ok) {
      final details = r.details.isEmpty ? '' : ' ' + r.details.map((d) => (d['field'] ?? '') + ' : ' + (d['message'] ?? '')).join(' ');
      _fail(((r.index >= 0 ? 'Enregistrement ' + (r.index + 1).toString() + ' refusé : ' : '') + r.message + details).trim());
    }
    return r.count;
  }

  void clearData([String? resourceName]) {
    final n = resourceName == null ? null : resourceSlug(resourceName);
    if (n != null && !spec.resources.any((r) => r.name == n)) _fail('Ressource inconnue : « ' + n + ' ».');
    _rt().clear(n);
  }

  int count(String resourceName) {
    final n = resourceSlug(resourceName);
    if (!spec.resources.any((r) => r.name == n)) _fail('Ressource inconnue : « ' + n + ' ».');
    return _rt().count(n);
  }

  String _prepare(String method, String url, String body) {
    final m = method.trim().toUpperCase();
    if (!<String>[..._routeMethods, 'HEAD', 'OPTIONS'].contains(m)) _fail('Méthode inconnue : « ' + method + ' ».');
    if (!url.startsWith('/')) _fail('Le chemin doit commencer par « / » et inclure le préfixe de l\'API (voir api-routes).');
    if (body.length > _maxBody) _fail('Corps trop volumineux (5 Mo au plus).');
    return m;
  }

  /// Appelle l'API locale sans réseau (même routeur que le serveur exporté).
  ApiResponse call(String method, String url, [String body = '', String apiKey = '']) {
    final m = _prepare(method, url, body);
    final headers = <String, String>{};
    if (apiKey.isNotEmpty) headers['x-api-key'] = apiKey;
    if (body.isNotEmpty) headers['content-type'] = 'application/json';
    final res = _rt().handle(ApiRequest(m, url, headers: headers, body: body, ip: 'apercu'));
    lastStatus = res.status;
    lastHeaders = res.headers;
    return res;
  }

  /// Description de la requête à envoyer au serveur distant (null si l'API locale est utilisée).
  Map<String, dynamic>? remoteRequest(String method, String url, [String body = '', String apiKey = '']) {
    if (baseUrl.isEmpty) return null;
    final m = _prepare(method, url, body);
    final headers = <String, String>{'accept': 'application/json'};
    if (apiKey.isNotEmpty) headers['x-api-key'] = apiKey;
    if (body.isNotEmpty) headers['content-type'] = 'application/json';
    return <String, dynamic>{'method': m, 'url': baseUrl + url, 'body': body, 'headers': headers};
  }

  /// Enregistre la réponse d'un serveur distant pour api-statut et api-entete.
  void recordRemote(int status, Map<String, String> headers) {
    lastStatus = status;
    lastHeaders = headers;
  }

  List<String> routes() => describeRoutes(spec);
  String openapi() => const JsonEncoder.withIndent('  ').convert(buildOpenApi(spec));
  String exportSpec() => const JsonEncoder.withIndent('  ').convert(spec.toJson());

  void importSpec(String text) {
    dynamic parsed;
    try {
      parsed = jsonDecode(text);
    } catch (_) {
      _fail('La spécification n\'est pas un JSON valide.');
    }
    spec = validateApiSpec(parsed);
    _store = <String, dynamic>{'nextId': <String, dynamic>{}, 'items': <String, dynamic>{}};
    _live = null;
    _secrets.clear();
    _limits.clear();
  }

  String exportServer() => buildStandaloneServer(spec);
}
