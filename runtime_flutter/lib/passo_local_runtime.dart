import 'dart:async';
import 'dart:convert';
import 'dart:isolate';
import 'dart:math';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';

import 'data_command_runtime.dart';

/// Réglages des comptes locaux (verrouillage, sessions, coût du hachage).
class PassoLocalConfig {
  const PassoLocalConfig({
    this.maxAttempts = 5,
    this.windowMs = 15 * 60 * 1000,
    this.lockMs = 15 * 60 * 1000,
    this.sessionTtlMs = 8 * 60 * 60 * 1000,
    this.iterations = 600000,
  });

  final int maxAttempts;
  final int windowMs;
  final int lockMs;
  final int sessionTtlMs;
  final int iterations;

  static int _clamp(dynamic v, int fallback, int min, int max) {
    final n = v is num ? v.toInt() : int.tryParse('${v ?? ''}');
    if (n == null) return fallback;
    return n < min ? min : (n > max ? max : n);
  }

  /// Lit un objet JSON de projet ; toute valeur absente ou hors limites revient à une valeur sûre.
  factory PassoLocalConfig.fromJson(dynamic json) {
    final m = json is Map ? json : const {};
    return PassoLocalConfig(
      maxAttempts: _clamp(m['maxAttempts'], 5, 1, 100),
      windowMs: _clamp(m['windowSeconds'], 900, 10, 86400) * 1000,
      lockMs: _clamp(m['lockSeconds'], 900, 5, 604800) * 1000,
      sessionTtlMs: _clamp(m['sessionSeconds'], 28800, 60, 2592000) * 1000,
      iterations: _clamp(m['iterations'], 600000, PassoHash.minIterations, PassoHash.maxIterations),
    );
  }
}

/// Hachage Passo/2 : PBKDF2-HMAC-SHA256 avec sel aléatoire. Format identique à celui du Bridge :
/// $passo$pbkdf2-sha256$<base64url JSON>$<sel>$<empreinte>, donc les empreintes sont interchangeables.
class PassoHash {
  static const String prefix = r'$passo$pbkdf2-sha256$';
  static const int minIterations = 100000;
  static const int maxIterations = 5000000;
  static const int keyLength = 32;
  static const int saltLength = 16;
  static const int defaultIterations = 600000;

  static String _b64(List<int> bytes) => base64Url.encode(bytes).replaceAll('=', '');
  static Uint8List _unb64(String text) => Uint8List.fromList(base64Url.decode(base64Url.normalize(text)));

  /// PBKDF2 pur Dart (HMAC-SHA256), un seul bloc si keyLength <= 32.
  static Uint8List pbkdf2(List<int> password, List<int> salt, int iterations, int length) {
    final mac = Hmac(sha256, password);
    final blocks = (length + 31) ~/ 32;
    final out = BytesBuilder();
    for (var i = 1; i <= blocks; i++) {
      final first = Uint8List.fromList([...salt, (i >> 24) & 255, (i >> 16) & 255, (i >> 8) & 255, i & 255]);
      var u = Uint8List.fromList(mac.convert(first).bytes);
      final t = Uint8List.fromList(u);
      for (var j = 1; j < iterations; j++) {
        u = Uint8List.fromList(mac.convert(u).bytes);
        for (var k = 0; k < t.length; k++) { t[k] ^= u[k]; }
      }
      out.add(t);
    }
    return Uint8List.fromList(out.toBytes().sublist(0, length));
  }

  // Exécuté dans un Isolate pour ne pas figer l’interface pendant ~1 s de calcul.
  static Uint8List _derive(List<dynamic> a) => pbkdf2(utf8.encode(a[0] as String), a[1] as List<int>, a[2] as int, a[3] as int);
  static Future<Uint8List> _deriveAsync(String password, List<int> salt, int iterations, int length) =>
      Isolate.run(() => _derive([password, salt, iterations, length]));

  static void _checkPassword(String password, {bool strict = true}) {
    if (utf8.encode(password).length > 1024) throw ArgumentError('Passo : maximum 1024 octets UTF-8.');
    if (strict && password.length < 12) throw ArgumentError('Le mot de passe doit contenir au moins 12 caractères et au plus 1024 octets UTF-8.');
  }

  static Future<String> hash(String password, {int iterations = defaultIterations, Random? random}) async {
    _checkPassword(password, strict: false);
    if (password.isEmpty) throw ArgumentError('Passo : le mot de passe doit être une chaîne non vide.');
    if (iterations < minIterations || iterations > maxIterations) throw RangeError('Passo : paramètres PBKDF2 hors limites.');
    final rnd = random ?? Random.secure();
    final salt = Uint8List.fromList(List<int>.generate(saltLength, (_) => rnd.nextInt(256)));
    final derived = await _deriveAsync(password, salt, iterations, keyLength);
    final params = jsonEncode({'iterations': iterations, 'digest': 'sha256', 'keyLength': keyLength});
    return prefix + _b64(utf8.encode(params)) + r'$' + _b64(salt) + r'$' + _b64(derived);
  }

  /// null si l’empreinte est invalide ; sinon ses paramètres.
  static Map<String, dynamic>? parse(String encoded) {
    try {
      if (encoded.length > 2048 || !encoded.startsWith(prefix)) return null;
      final parts = encoded.split(r'$');
      if (parts.length != 6 || parts[1] != 'passo' || parts[2] != 'pbkdf2-sha256') return null;
      final params = jsonDecode(utf8.decode(_unb64(parts[3])));
      final salt = _unb64(parts[4]);
      final digest = _unb64(parts[5]);
      if (params is! Map) return null;
      final it = params['iterations'], kl = params['keyLength'];
      if (it is! int || it < minIterations || it > maxIterations || params['digest'] != 'sha256' || kl is! int || kl < 16 || kl > 64) return null;
      if (salt.length < 16 || salt.length > 64 || digest.length != kl) return null;
      return {'iterations': it, 'keyLength': kl, 'salt': salt, 'hash': digest};
    } catch (_) {
      return null;
    }
  }

  static bool _constantTimeEquals(List<int> a, List<int> b) {
    if (a.length != b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) { diff |= a[i] ^ b[i]; }
    return diff == 0;
  }

  /// Ne lève jamais d’exception : une empreinte ou un mot de passe invalide donne false.
  static Future<bool> verify(String password, String encoded) async {
    try {
      final p = parse(encoded);
      if (p == null || password.isEmpty || utf8.encode(password).length > 1024) return false;
      final derived = await _deriveAsync(password, p['salt'] as Uint8List, p['iterations'] as int, p['keyLength'] as int);
      return _constantTimeEquals(derived, p['hash'] as Uint8List);
    } catch (_) {
      return false;
    }
  }

  static bool needsUpgrade(String encoded, int iterations) {
    final p = parse(encoded);
    return p == null || (p['iterations'] as int) < iterations;
  }
}

/// Comptes, sessions et limiteur de tentatives locaux (Android, iOS, Windows…), stockés dans SQLite.
/// Les tables sont identiques à celles du Bridge (users, sessions, auth_attempts).
class PassoLocalRuntime {
  PassoLocalRuntime({required this.sql, this.config = const PassoLocalConfig(), DateTime Function()? clock, Random? random})
      : _clock = clock ?? DateTime.now,
        _random = random ?? Random.secure();

  static const String failMessage = 'Identifiants incorrects ou accès temporairement limité.';
  static const Set<String> commands = {
    'passo-algorithmes', 'passo-version', 'passo-utilisateur-enregistrer', 'passo-authentifier',
    'passo-session-verifier', 'passo-session-revoquer', 'passo-mot-de-passe-changer', 'passo-sessions-purger',
    'session-id', 'session-creer', 'session-detruire', 'session-verifier', 'limiter-tentatives',
  };
  // Un jeton factice garde le même temps de calcul quand l’utilisateur n’existe pas.
  static const String _dummyHash = r'$passo$pbkdf2-sha256$eyJpdGVyYXRpb25zIjo2MDAwMDAsImRpZ2VzdCI6InNoYTI1NiIsImtleUxlbmd0aCI6MzJ9$MDEyMzQ1Njc4OWFiY2RlZg$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

  final BerkiosSqlAdapter sql;
  final PassoLocalConfig config;
  final DateTime Function() _clock;
  final Random _random;
  final String _sessionId = DateTime.now().microsecondsSinceEpoch.toRadixString(36);
  final Map<String, Map<String, dynamic>> _appSessions = {};
  final Map<String, List<int>> _limits = {};
  Future<void>? _ready;
  Future<void> _queue = Future<void>.value();

  int _now() => _clock().millisecondsSinceEpoch;
  String _sha(String v) => sha256.convert(utf8.encode(v)).toString();
  String _token() => _b64(List<int>.generate(32, (_) => _random.nextInt(256)));
  String _b64(List<int> bytes) => base64Url.encode(bytes).replaceAll('=', '');
  static final RegExp _nameRe = RegExp(r'^[\p{L}\p{N}_.@-]{3,80}$', unicode: true);
  static final RegExp _sessionNameRe = RegExp(r'^[\p{L}\p{N}_.:@-]{1,80}$', unicode: true);

  Future<List<Map<String, Object?>>> _rows(String query, [List<Object?> params = const []]) async {
    final r = await sql.execute('sql-requete-parametree', [query, params]);
    return List<Map<String, Object?>>.from((r as Map)['rows'] as List);
  }

  Future<void> _run(String query, [List<Object?> params = const []]) async {
    await sql.execute('sql-executer', [query, params]);
  }

  Future<void> _ensure() => _ready ??= () async {
        await _run('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE, email TEXT UNIQUE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL)');
        await _run('CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)');
        await _run('CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id)');
        await _run('CREATE TABLE IF NOT EXISTS auth_attempts (identity_key TEXT PRIMARY KEY, window_started_at INTEGER NOT NULL, attempts INTEGER NOT NULL, locked_until INTEGER NOT NULL DEFAULT 0)');
      }();

  /// Sérialise les opérations de comptes : deux connexions simultanées ne perdent aucun compteur.
  Future<T> _serial<T>(Future<T> Function() task) {
    final done = Completer<T>();
    final previous = _queue;
    _queue = done.future.then((_) {}, onError: (_) {});
    previous.then((_) async {
      try { done.complete(await task()); } catch (e, s) { done.completeError(e, s); }
    });
    return done.future;
  }

  String _name(dynamic value) {
    if (value is! String) throw ArgumentError('Identifiant invalide.');
    final name = value.trim();
    if (!_nameRe.hasMatch(name)) throw ArgumentError('Identifiant : 3 à 80 caractères (lettres, chiffres, . _ @ -).');
    return name;
  }

  String _arg(List<dynamic> args, int i, String label) {
    if (args.length <= i || args[i] is! String || (args[i] as String).isEmpty) throw ArgumentError('Paramètre manquant : $label.');
    return args[i] as String;
  }

  int _intArg(dynamic v, String label, int min, int max) {
    final n = v is num ? v.toInt() : int.tryParse('${v ?? ''}');
    if (n == null || n < min || n > max) throw ArgumentError('$label : entier entre $min et $max attendu.');
    return n;
  }

  String _key(String name) => _sha(name.trim().toLowerCase() + '\u0000local');

  Future<bool> _isLocked(String key) async {
    final rows = await _rows('SELECT window_started_at, locked_until FROM auth_attempts WHERE identity_key = ?', [key]);
    if (rows.isEmpty) return false;
    final now = _now();
    if ((rows.first['locked_until'] as int) > now) return true;
    if (now - (rows.first['window_started_at'] as int) > config.windowMs) await _run('DELETE FROM auth_attempts WHERE identity_key = ?', [key]);
    return false;
  }

  Future<void> _failed(String key) async {
    final now = _now();
    final rows = await _rows('SELECT window_started_at, attempts, locked_until FROM auth_attempts WHERE identity_key = ?', [key]);
    if (rows.isEmpty || now - (rows.first['window_started_at'] as int) > config.windowMs) {
      await _run('INSERT OR REPLACE INTO auth_attempts(identity_key, window_started_at, attempts, locked_until) VALUES(?, ?, 1, ?)',
          [key, now, config.maxAttempts <= 1 ? now + config.lockMs : 0]);
      return;
    }
    final attempts = (rows.first['attempts'] as int) + 1;
    await _run('UPDATE auth_attempts SET attempts = ?, locked_until = ? WHERE identity_key = ?',
        [attempts, attempts >= config.maxAttempts ? now + config.lockMs : rows.first['locked_until'], key]);
  }

  Future<int> _purge() async {
    final now = _now();
    final before = await _rows('SELECT COUNT(*) AS n FROM sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL', [now]);
    await _run('DELETE FROM sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL', [now]);
    await _run('DELETE FROM auth_attempts WHERE locked_until <= ? AND window_started_at < ?', [now, now - config.windowMs]);
    return before.first['n'] as int;
  }

  Map<String, dynamic> get _fail => {'ok': false, 'message': failMessage};

  Future<Map<String, dynamic>> _login(String identity, String password) async {
    String name;
    try { name = _name(identity); } catch (_) { return _fail; }
    final key = _key(name);
    if (await _isLocked(key)) return _fail;
    final users = await _rows('SELECT id, password_hash, username FROM users WHERE username = ?', [name]);
    var valid = false;
    if (users.isNotEmpty && password.isNotEmpty) {
      valid = await PassoHash.verify(password, users.first['password_hash'] as String);
    } else if (password.isNotEmpty) {
      await PassoHash.verify(password, _dummyHash);
    }
    if (!valid) { await _failed(key); return _fail; }
    await _run('DELETE FROM auth_attempts WHERE identity_key = ?', [key]);
    final user = users.first;
    if (PassoHash.needsUpgrade(user['password_hash'] as String, config.iterations)) {
      await _run('UPDATE users SET password_hash = ? WHERE id = ?', [await PassoHash.hash(password, iterations: config.iterations), user['id']]);
    }
    await _purge();
    final token = _token();
    final now = _now();
    final expiresAt = now + config.sessionTtlMs;
    await _run('INSERT INTO sessions(token_hash, user_id, created_at, expires_at) VALUES(?, ?, ?, ?)', [_sha(token), user['id'], now, expiresAt]);
    return {'ok': true, 'token': token, 'expiresAt': expiresAt, 'utilisateur': user['username']};
  }

  Future<Map<String, dynamic>?> _checkSession(String token) async {
    if (token.length < 32 || token.length > 256) return null;
    final rows = await _rows(
        'SELECT u.id AS id, COALESCE(u.username, u.email) AS utilisateur, s.expires_at AS expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?',
        [_sha(token), _now()]);
    if (rows.isEmpty) return null;
    return {'id': rows.first['id'], 'utilisateur': rows.first['utilisateur'], 'expiresAt': rows.first['expires_at']};
  }

  Future<dynamic> execute(String command, [List<dynamic> args = const []]) {
    switch (command) {
      case 'passo-algorithmes': return Future.value({'value': ['pbkdf2-hmac-sha256']});
      case 'passo-version': return Future.value({'value': '2.0.1-native'});
      case 'session-id': return Future.value({'value': _sessionId});
      case 'limiter-tentatives': return Future.value(_limit(args));
      case 'session-creer': return Future.value(_createAppSession(args));
      case 'session-detruire': return Future.value({'value': args.isNotEmpty && args[0] is String && _appSessions.remove(_sha(args[0] as String)) != null});
      case 'session-verifier': return Future.value(_verifyAppSession(args));
      case 'passo-utilisateur-enregistrer':
        return _serial(() async {
          await _ensure();
          final name = _name(args.isNotEmpty ? args[0] : null);
          final password = _arg(args, 1, 'mot de passe');
          PassoHash._checkPassword(password);
          final exists = await _rows('SELECT id FROM users WHERE username = ?', [name]);
          if (exists.isNotEmpty) throw StateError('Utilisateur déjà existant.');
          await _run('INSERT INTO users(username, password_hash, created_at) VALUES(?, ?, ?)', [name, await PassoHash.hash(password, iterations: config.iterations), _now()]);
          return {'value': {'cree': true, 'utilisateur': name}};
        });
      case 'passo-authentifier':
        return _serial(() async {
          await _ensure();
          return {'value': await _login(_arg(args, 0, 'identifiant'), args.length > 1 && args[1] is String ? args[1] as String : '')};
        });
      case 'passo-session-verifier':
        return _serial(() async { await _ensure(); return {'value': await _checkSession(args.isNotEmpty && args[0] is String ? args[0] as String : '')}; });
      case 'passo-session-revoquer':
        return _serial(() async {
          await _ensure();
          final token = args.isNotEmpty && args[0] is String ? args[0] as String : '';
          if (token.length < 32 || token.length > 256) return {'value': false};
          final live = await _rows('SELECT 1 AS x FROM sessions WHERE token_hash = ? AND revoked_at IS NULL', [_sha(token)]);
          if (live.isEmpty) return {'value': false};
          await _run('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL', [_now(), _sha(token)]);
          return {'value': true};
        });
      case 'passo-sessions-purger':
        return _serial(() async { await _ensure(); return {'value': await _purge()}; });
      case 'passo-mot-de-passe-changer':
        return _serial(() async {
          await _ensure();
          String name;
          try { name = _name(args.isNotEmpty ? args[0] : null); } catch (_) { return {'value': _fail}; }
          final key = _key(name);
          if (await _isLocked(key)) return {'value': _fail};
          final users = await _rows('SELECT id, password_hash FROM users WHERE username = ?', [name]);
          final old = args.length > 1 && args[1] is String ? args[1] as String : '';
          final ok = users.isNotEmpty && old.isNotEmpty && await PassoHash.verify(old, users.first['password_hash'] as String);
          if (!ok) {
            if (users.isEmpty && old.isNotEmpty) await PassoHash.verify(old, _dummyHash);
            await _failed(key);
            return {'value': _fail};
          }
          final next = _arg(args, 2, 'nouveau mot de passe');
          PassoHash._checkPassword(next);
          await _run('UPDATE users SET password_hash = ? WHERE id = ?', [await PassoHash.hash(next, iterations: config.iterations), users.first['id']]);
          await _run('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [_now(), users.first['id']]);
          await _run('DELETE FROM auth_attempts WHERE identity_key = ?', [key]);
          return {'value': {'ok': true}};
        });
      default:
        throw UnsupportedError('Commande Passo inconnue : $command');
    }
  }

  Map<String, dynamic> _limit(List<dynamic> args) {
    final key = _arg(args, 0, 'clé');
    if (key.length > 200) throw ArgumentError('Clé trop longue (200 caractères).');
    final max = _intArg(args.length > 1 ? args[1] : null, 'maximum', 1, 100000);
    final windowMs = _intArg(args.length > 2 ? args[2] : null, 'fenêtre (secondes)', 1, 86400) * 1000;
    final now = _now();
    final hits = (_limits[key] ?? <int>[]).where((t) => now - t < windowMs).toList();
    final allowed = hits.length < max;
    if (allowed) hits.add(now);
    if (hits.isEmpty) { _limits.remove(key); } else { _limits[key] = hits; }
    return {
      'value': allowed,
      'restant': max - hits.length < 0 ? 0 : max - hits.length,
      'reinitialiseDansSecondes': hits.isEmpty ? 0 : ((hits.first + windowMs - now) / 1000).ceil(),
    };
  }

  Map<String, dynamic> _createAppSession(List<dynamic> args) {
    final user = _arg(args, 0, 'utilisateur');
    if (!_sessionNameRe.hasMatch(user)) throw ArgumentError('Identifiant : 1 à 80 caractères (lettres, chiffres, . _ : @ -).');
    final roles = <String>[];
    if (args.length > 1 && args[1] != null && args[1] != '') {
      final raw = args[1];
      final list = raw is List ? raw : raw.toString().split(',');
      for (final r in list) { final t = r.toString().trim(); if (t.isNotEmpty) roles.add(t); }
    }
    final ttl = args.length > 2 && args[2] != null && args[2] != '' ? _intArg(args[2], 'durée (secondes)', 1, 86400) : 3600;
    final now = _now();
    _appSessions.removeWhere((_, s) => (s['expiresAt'] as int) <= now);
    if (_appSessions.length >= 10000) throw StateError('Trop de sessions actives.');
    final token = _token();
    _appSessions[_sha(token)] = {'utilisateur': user, 'roles': roles, 'expiresAt': now + ttl * 1000};
    return {'value': token, 'utilisateur': user, 'roles': roles, 'expiresAt': now + ttl * 1000};
  }

  Map<String, dynamic> _verifyAppSession(List<dynamic> args) {
    final token = _arg(args, 0, 'session');
    final s = _appSessions[_sha(token)];
    if (s == null || (s['expiresAt'] as int) <= _now()) { _appSessions.remove(_sha(token)); return {'value': false, 'raison': 'inconnue_ou_expiree'}; }
    return {'value': true, 'utilisateur': s['utilisateur'], 'roles': s['roles'], 'expiresAt': s['expiresAt']};
  }
}
