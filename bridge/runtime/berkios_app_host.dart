// Hôte d'application BERKIOS pour Dart / Flutter : modules de code (cycle de vie) + CetteApplication.
//
// Port de compiler/src/app-modules.mjs. Dart pur (aucune dépendance Flutter) : testable avec `dart test`.
//
// Le compilateur JS analyse et vérifie le code Core ; il livre un « paquet » JSON (compiler/src/app-bundle.mjs) que
// ce fichier exécute. Aucun analyseur n'est embarqué : le Dart ne voit que des arbres déjà validés.
//
// Asynchronisme : le Core est synchrone. Une commande de plateforme qui renvoie un Future interrompt la fonction,
// le Future est attendu, puis la fonction est REJOUÉE depuis le début en resservant les résultats déjà obtenus
// (journal de session, dans l'ordre des commandes). Les effets (état, événements, plateforme) ne s'exécutent donc
// qu'une fois. Hors commandes, une fonction doit être déterministe. L'émission d'événement est elle-même une
// commande : les gestionnaires s'exécutent (et sont attendus) à l'endroit de l'émission, comme dans l'hôte JS.
import 'dart:async';
import 'dart:convert';

/// Exécute une commande système BERKIOS. Peut être synchrone ou asynchrone.
typedef BerkiosAppCommands = FutureOr<dynamic> Function(String command, List<dynamic> args);

/// Erreur du code Core (levée par `lever`, par l'interpréteur ou par une commande).
class BerkiosCoreError implements Exception {
  final String message;
  BerkiosCoreError(this.message);
  @override
  String toString() => message;
}

class _Return {
  final dynamic value;
  _Return(this.value);
}

class _Suspend {
  final Future<dynamic> future;
  _Suspend(this.future);
}

class _Entry {
  final dynamic value;
  final Object? error;
  final bool failed;
  _Entry.ok(this.value)
      : error = null,
        failed = false;
  _Entry.fail(Object this.error)
      : value = null,
        failed = true;
}

class _Session {
  final List<_Entry> entries = <_Entry>[];
  int cursor = 0;
}

const Map<String, List<String>> _lifecycleAliases = <String, List<String>>{
  'initialiser': <String>['initialiser', 'initialize'],
  'demarrer': <String>['demarrer', 'démarrer', 'start'],
  'arreter': <String>['arreter', 'arrêter', 'stop'],
};

/// Événement système qui déclenche chaque procédure automatique de CetteApplication.
const Map<String, String> _applicationHookEvents = <String, String>{
  'surChangementReseau': 'reseau:change',
  'apresConnexion': 'session:connexion',
};

const Map<String, List<String>> _builtins = <String, List<String>>{
  'len': <String>['len', 'longueur', 'longitud', 'urefu'],
  'abs': <String>['abs'],
  'sum': <String>['sum', 'somme', 'suma', 'jumlisha'],
  'add': <String>['additionner', 'addition', 'ajouter', 'addieren', 'sumar', 'ongeza'],
  'sub': <String>['soustraire', 'restar', 'toa'],
  'mul': <String>['multiplier', 'multiplicar', 'kuzidisha', 'multiply'],
  'div': <String>['diviser', 'dividir', 'gawanya', 'divide'],
  'mod': <String>['modulo', 'reste', 'resta'],
  'min': <String>['min'],
  'max': <String>['max'],
};

const int _maxEventDepth = 16;
const int _maxCallDepth = 256;
const int _maxSuspensions = 1000;
const Set<String> _targets = <String>{'client', 'serveur', 'les-deux'};

/* ───── Valeurs : mêmes règles que l'interpréteur JS (un seul type nombre, texte, listes, dictionnaires) ───── */

/// Un nombre entier reste entier (6 / 3 vaut 2, pas 2.0), comme en JavaScript.
dynamic _n(num x) {
  if (x is double && x.isFinite && x == x.truncateToDouble() && x.abs() < 9007199254740992) return x.toInt();
  return x;
}

String _numStr(num x) {
  final m = _n(x);
  if (m is int) return m.toString();
  final d = m as double;
  if (d.isNaN) return 'NaN';
  if (d.isInfinite) return d > 0 ? 'Infinity' : '-Infinity';
  return d.toString();
}

String _str(dynamic v) {
  if (v == null) return 'null';
  if (v is bool) return v ? 'true' : 'false';
  if (v is num) return _numStr(v);
  if (v is String) return v;
  if (v is List) return v.map((x) => x == null ? '' : _str(x)).join(',');
  if (v is Map) return '[object Object]';
  return v.toString();
}

bool _truthy(dynamic v) {
  if (v == null) return false;
  if (v is bool) return v;
  if (v is num) return v != 0 && !v.isNaN;
  if (v is String) return v.isNotEmpty;
  return true;
}

bool _eq(dynamic a, dynamic b) {
  if (a is num && b is num) return a == b;
  if (a == null || b == null) return a == null && b == null;
  if (a is String || a is bool) return a == b;
  return identical(a, b);
}

num _num(dynamic v, String op) {
  if (v is num) return v;
  throw BerkiosCoreError("L'opérateur « $op » attend des nombres.");
}

dynamic _add(dynamic a, dynamic b) {
  if (a is num && b is num) return _n(a + b);
  return _str(a) + _str(b);
}

int _cmp(dynamic a, dynamic b, String op) {
  if (a is num && b is num) return a.compareTo(b);
  if (a is String && b is String) return a.compareTo(b);
  throw BerkiosCoreError("Comparaison impossible avec « $op ».");
}

String _messageOf(Object e) {
  if (e is BerkiosCoreError) return e.message;
  final text = e.toString();
  return text.startsWith('Exception: ') ? text.substring(11) : text;
}

/// Même normalisation que le JS avant d'appeler une commande : tout dictionnaire devient Map<String, dynamic>.
dynamic _normalizeArg(dynamic v) {
  if (v is Map) return <String, dynamic>{for (final e in v.entries) e.key.toString(): _normalizeArg(e.value)};
  if (v is List) return v.map(_normalizeArg).toList();
  return v;
}

/* ───── Environnement lexical ───── */

class _Env {
  final Map<String, dynamic> vars = <String, dynamic>{};
  final _Env? parent;
  _Env([this.parent]);

  bool has(String name) {
    for (_Env? e = this; e != null; e = e.parent) {
      if (e.vars.containsKey(name)) return true;
    }
    return false;
  }

  dynamic get(String name) {
    for (_Env? e = this; e != null; e = e.parent) {
      if (e.vars.containsKey(name)) return e.vars[name];
    }
    throw BerkiosCoreError("Unknown variable '$name'");
  }

  void declare(String name, dynamic value) => vars[name] = value;

  void assign(String name, dynamic value) {
    for (_Env? e = this; e != null; e = e.parent) {
      if (e.vars.containsKey(name)) {
        e.vars[name] = value;
        return;
      }
    }
    throw BerkiosCoreError("Unknown variable '$name'");
  }
}

/* ───── Interpréteur d'arbre : une instance par tentative d'exécution (rejeu compris) ───── */

class _Interp {
  final BerkiosAppHost host;
  final String owner;
  final Map<String, dynamic> program;
  final _Session session;
  final Map<String, Map<String, dynamic>> functions = <String, Map<String, dynamic>>{};
  int steps = 0;
  int depth = 0;

  _Interp(this.host, this.owner, this.program, this.session) {
    for (final f in (program['functions'] as List)) {
      final fn = f as Map<String, dynamic>;
      functions[fn['name'] as String] = fn;
    }
  }

  dynamic run(Map<String, dynamic> fn, List<dynamic> args) => _callFunction(fn, args);

  dynamic _callFunction(Map<String, dynamic> fn, List<dynamic> args) {
    if (depth >= _maxCallDepth) throw BerkiosCoreError('Maximum call depth exceeded ($_maxCallDepth)');
    final env = _Env();
    final params = fn['params'] as List;
    for (var i = 0; i < params.length; i++) {
      env.declare(params[i] as String, i < args.length ? args[i] : null);
    }
    depth++;
    try {
      _exec(fn['body'] as List, env);
      return null;
    } on _Return catch (r) {
      return r.value;
    } finally {
      depth--;
    }
  }

  void _step() {
    if (++steps > host.maxSteps) throw BerkiosCoreError('Execution limit exceeded (${host.maxSteps})');
  }

  void _exec(List stmts, _Env env) {
    for (final raw in stmts) {
      final s = raw as Map<String, dynamic>;
      _step();
      switch (s['k']) {
        case 'let':
          env.declare(s['name'] as String, _eval(s['e'], env));
          break;
        case 'assign':
          if (!env.has(s['name'] as String)) throw BerkiosCoreError("Unknown variable '${s['name']}'");
          env.assign(s['name'] as String, _eval(s['e'], env));
          break;
        case 'memberAssign':
          final target = _eval(s['object'], env);
          final name = s['name'] as String;
          if (target is Map && target.containsKey(name)) {
            target[name] = _eval(s['e'], env);
          } else {
            throw BerkiosCoreError('Property not found: $name');
          }
          break;
        case 'expr':
          _eval(s['e'], env);
          break;
        case 'print':
          host.out(_str(_eval(s['e'], env)));
          break;
        case 'return':
          throw _Return(s['e'] == null ? null : _eval(s['e'], env));
        case 'if':
          final branch = _truthy(_eval(s['cond'], env)) ? s['then'] : s['else'];
          if (branch is List) _exec(branch, _Env(env));
          break;
        case 'while':
          while (_truthy(_eval(s['cond'], env))) {
            _step();
            _exec(s['body'] as List, env);
          }
          break;
        case 'for':
          final values = _eval(s['iter'], env);
          if (values is! List) throw BerkiosCoreError('for expects a List');
          for (final v in List<dynamic>.from(values)) {
            final child = _Env(env)..declare(s['name'] as String, v);
            _exec(s['body'] as List, child);
          }
          break;
        case 'try':
          try {
            _exec(s['body'] as List, _Env(env));
          } on _Return {
            rethrow;
          } on _Suspend {
            rethrow;
          } catch (e) {
            final child = _Env(env)..declare(s['errorName'] as String, _messageOf(e));
            _exec((s['catch'] ?? const []) as List, child);
          }
          break;
        case 'raise':
          throw BerkiosCoreError(_str(_eval(s['e'], env)));
        default:
          throw BerkiosCoreError('Instruction non prise en charge : ${s['k']}');
      }
    }
  }

  dynamic _eval(dynamic raw, _Env env) {
    final e = raw as Map<String, dynamic>;
    switch (e['k']) {
      case 'num':
      case 'str':
      case 'bool':
        return e['v'];
      case 'name':
        return env.get(e['n'] as String);
      case 'list':
        return (e['items'] as List).map((x) => _eval(x, env)).toList();
      case 'map':
        final out = <dynamic, dynamic>{};
        for (final entry in (e['entries'] as List)) {
          final m = entry as Map<String, dynamic>;
          out[_eval(m['key'], env)] = _eval(m['value'], env);
        }
        return out;
      case 'unary':
        final operand = _eval(e['e'], env);
        return e['op'] == '-' ? _n(-_num(operand, '-')) : !_truthy(operand);
      case 'binary':
        return _binary(e, env);
      case 'index':
        final container = _eval(e['object'], env);
        final key = _eval(e['index'], env);
        if (container is Map) {
          if (!container.containsKey(key)) throw BerkiosCoreError('Index/key not found: ${_str(key)}');
          return container[key];
        }
        if (container is List && key is num && key == key.truncate() && key >= 0 && key < container.length) return container[key.toInt()];
        throw BerkiosCoreError('Index/key not found: ${_str(key)}');
      case 'member':
        final holder = _eval(e['object'], env);
        final property = e['name'] as String;
        if (holder is Map && holder.containsKey(property)) return holder[property];
        if (property == 'length' && (holder is List || holder is String)) return holder is List ? holder.length : (holder as String).length;
        throw BerkiosCoreError('Property not found: $property');
      case 'call':
        return _call(e, env);
      default:
        throw BerkiosCoreError('Expression non prise en charge : ${e['k']}');
    }
  }

  dynamic _binary(Map<String, dynamic> e, _Env env) {
    final op = e['op'] as String;
    final a = _eval(e['left'], env);
    if (op == 'and' || op == '&&') return _truthy(a) ? _eval(e['right'], env) : a;
    if (op == 'or' || op == '||') return _truthy(a) ? a : _eval(e['right'], env);
    final b = _eval(e['right'], env);
    switch (op) {
      case '+':
        return _add(a, b);
      case '-':
        return _n(_num(a, op) - _num(b, op));
      case '*':
        return _n(_num(a, op) * _num(b, op));
      case '/':
        if (_num(b, op) == 0) throw BerkiosCoreError('Division by zero');
        return _n(_num(a, op) / b);
      case '%':
        if (_num(b, op) == 0) throw BerkiosCoreError('Modulo by zero');
        return _n(_num(a, op).remainder(b));
      case '==':
        return _eq(a, b);
      case '!=':
        return !_eq(a, b);
      case '<':
        return _cmp(a, b, op) < 0;
      case '<=':
        return _cmp(a, b, op) <= 0;
      case '>':
        return _cmp(a, b, op) > 0;
      default:
        return _cmp(a, b, op) >= 0;
    }
  }

  bool _is(String name, String key) => _builtins[key]!.contains(name);

  dynamic _call(Map<String, dynamic> e, _Env env) {
    final callee = e['callee'] as Map<String, dynamic>;
    final args = (e['args'] as List).map((x) => _eval(x, env)).toList();
    if (callee['k'] == 'member') {
      final object = callee['object'];
      final alias = object is Map && object['k'] == 'name' ? (object['n'] as String).toLowerCase() : '';
      final aliases = (program['aliases'] as Map<String, dynamic>?) ?? const <String, dynamic>{};
      final exported = aliases[alias];
      if (exported is List && exported.contains(callee['name'])) {
        final fn = functions[callee['name'] as String];
        if (fn != null) return _callFunction(fn, args);
      }
      throw BerkiosCoreError('Method not found: ${callee['name']}');
    }
    final name = callee['n'] as String;
    if (_is(name, 'len')) {
      final v = args.isEmpty ? null : args[0];
      return v is String ? v.length : v is List ? v.length : v is Map ? v.length : 0;
    }
    if (_is(name, 'abs')) return _n(_num(args[0], name).abs());
    if (_is(name, 'sum')) return (args.isEmpty || args[0] == null ? <dynamic>[] : args[0] as List).fold<dynamic>(0, _add);
    if (_is(name, 'add')) return args.fold<dynamic>(0, _add);
    if (_is(name, 'sub')) return _n(_num(args[0], name) - _num(args[1], name));
    if (_is(name, 'mul')) return args.fold<dynamic>(1, (a, b) => _n(_num(a, name) * _num(b, name)));
    if (_is(name, 'div')) {
      if (_num(args[1], name) == 0) throw BerkiosCoreError('Division by zero');
      return _n(_num(args[0], name) / args[1]);
    }
    if (_is(name, 'mod')) {
      if (_num(args[1], name) == 0) throw BerkiosCoreError('Modulo by zero');
      return _n(_num(args[0], name).remainder(args[1]));
    }
    if (_is(name, 'min') || _is(name, 'max')) {
      if (args.isEmpty) throw BerkiosCoreError("« $name » attend au moins un argument.");
      var best = _num(args[0], name);
      for (final a in args.skip(1)) {
        final x = _num(a, name);
        if (_is(name, 'min') ? x < best : x > best) best = x;
      }
      return _n(best);
    }
    final fn = functions[name];
    if (fn != null) return _callFunction(fn, args);
    String command;
    List<dynamic> commandArgs;
    if (name == 'commande' || name == 'commande_systeme' || name == 'system_command') {
      command = _str(args.isEmpty ? '' : args[0]);
      commandArgs = args.skip(1).toList();
    } else {
      command = name.replaceAll('_', '-');
      commandArgs = args;
    }
    if (!host.commandNames.contains(command)) throw BerkiosCoreError("Unknown system command '$command'");
    return host._dispatch(owner, command, commandArgs.map(_normalizeArg).toList(), session);
  }
}

/* ───── Hôte ───── */

class _Module {
  final String id;
  final String target;
  final List<String> dependencies;
  final Map<String, String> events;
  final List<Map<String, dynamic>> tasks;
  final Set<String> exports;
  final Map<String, dynamic> program;
  String status = 'registered';
  _Module(Map<String, dynamic> json)
      : id = json['id'] as String,
        target = (json['target'] as String?) ?? 'les-deux',
        dependencies = List<String>.from((json['dependencies'] as List?) ?? const []),
        events = Map<String, String>.from((json['events'] as Map?) ?? const {}),
        tasks = List<Map<String, dynamic>>.from(((json['tasks'] as List?) ?? const []).map((t) => Map<String, dynamic>.from(t as Map))),
        exports = Set<String>.from((json['exports'] as List?) ?? const []),
        program = Map<String, dynamic>.from(json['program'] as Map);
}

typedef _Handler = Future<void> Function(dynamic payload);

class BerkiosAppHost {
  final Map<String, dynamic> bundle;
  final String target;
  final BerkiosAppCommands? commands;
  final void Function(Map<String, dynamic> entry)? log;
  final void Function(String text) out;
  final int maxSteps;
  final Object Function(int everyMs, void Function() tick) _schedule;
  final void Function(Object handle) _cancel;

  final Set<String> commandNames = <String>{};
  final List<_Module> _active = <_Module>[];
  final Map<String, _Module> _byId = <String, _Module>{};
  final List<String> order = <String>[];
  final List<String> skipped = <String>[];
  final List<Map<String, dynamic>> journal = <Map<String, dynamic>>[];
  final Map<String, dynamic> _state = <String, dynamic>{};
  final Map<String, List<_Handler>> _listeners = <String, List<_Handler>>{};
  final List<Object> _intervals = <Object>[];
  final Set<String> _running = <String>{};
  Map<String, dynamic>? _application;
  Map<String, List<String>> _hookNames = <String, List<String>>{};
  String _status = 'created';
  int _eventDepth = 0;
  bool _reporting = false;

  BerkiosAppHost(
    this.bundle, {
    this.target = 'client',
    this.commands,
    this.log,
    void Function(String text)? out,
    this.maxSteps = 1000000,
    Object Function(int everyMs, void Function() tick)? schedule,
    void Function(Object handle)? cancel,
  })  : out = out ?? ((String _) {}),
        _schedule = schedule ?? ((int ms, void Function() tick) => Timer.periodic(Duration(milliseconds: ms), (_) => tick())),
        _cancel = cancel ?? ((Object h) => (h as Timer).cancel()) {
    if (target != 'client' && target != 'serveur') throw ArgumentError("Cible d'hôte invalide : $target");
    if (bundle['format'] != 'berkios-app-bundle/1') throw ArgumentError("Paquet d'application inconnu : ${bundle['format']}");
    commandNames.addAll(List<String>.from((bundle['commands'] as List?) ?? const []));
    final hooks = (bundle['hookNames'] as Map?) ?? const {};
    _hookNames = <String, List<String>>{for (final e in hooks.entries) e.key as String: List<String>.from(e.value as List)};
    final all = ((bundle['modules'] as List?) ?? const []).map((m) => _Module(Map<String, dynamic>.from(m as Map))).toList();
    for (final m in all) {
      if (!_targets.contains(m.target)) throw ArgumentError('Cible inconnue pour le module ${m.id} : ${m.target}');
    }
    for (final m in all) {
      if (m.target == 'les-deux' || m.target == target) {
        _active.add(m);
        _byId[m.id] = m;
      } else {
        skipped.add(m.id);
      }
    }
    for (final m in _active) {
      for (final dep in m.dependencies) {
        if (skipped.contains(dep)) throw StateError("Le module ${m.id} dépend de $dep, qui n'est pas disponible pour la cible « $target ».");
      }
    }
    order.addAll(_resolveStartOrder(_active));
    final app = bundle['application'];
    if (app is Map) _application = Map<String, dynamic>.from(app['program'] as Map);
  }

  factory BerkiosAppHost.fromJson(String json, {String target = 'client', BerkiosAppCommands? commands, void Function(Map<String, dynamic>)? log, void Function(String)? out}) =>
      BerkiosAppHost(Map<String, dynamic>.from(jsonDecode(json) as Map), target: target, commands: commands, log: log, out: out);

  String get status => _status;

  List<String> exportsOf(String moduleId) => List<String>.from(_byId[moduleId]?.exports ?? const <String>{});

  dynamic getState(String key, [dynamic fallback]) => _state.containsKey(key) ? _state[key] : fallback;

  /// Dépendances d'abord ; dépendance inconnue ou cycle → erreur claire.
  static List<String> _resolveStartOrder(List<_Module> modules) {
    final byId = <String, _Module>{for (final m in modules) m.id: m};
    final result = <String>[];
    final state = <String, String>{};
    void visit(String id, List<String> chain) {
      if (state[id] == 'done') return;
      if (state[id] == 'visiting') throw StateError('Dépendance circulaire entre modules : ${[...chain, id].join(' → ')}');
      final module = byId[id]!;
      state[id] = 'visiting';
      for (final dep in module.dependencies) {
        if (!byId.containsKey(dep)) throw StateError("Le module $id dépend du module inconnu « $dep ».");
        visit(dep, [...chain, id]);
      }
      state[id] = 'done';
      result.add(id);
    }

    for (final m in modules) {
      visit(m.id, <String>[]);
    }
    return result;
  }

  void _record(Map<String, dynamic> entry) {
    journal.add(<String, dynamic>{'at': DateTime.now().millisecondsSinceEpoch, ...entry});
    if (journal.length > 500) journal.removeAt(0);
    log?.call(entry);
  }

  Map<String, dynamic>? _findFunction(Map<String, dynamic> program, List<String> names) {
    for (final f in (program['functions'] as List)) {
      final fn = f as Map<String, dynamic>;
      if (names.contains(fn['name'])) return fn;
    }
    return null;
  }

  Map<String, dynamic>? _appHook(String name) {
    final app = _application;
    if (app == null) return null;
    return _findFunction(app, _hookNames[name] ?? <String>[name]);
  }

  /* ───── Commandes d'hôte et journal de rejeu ───── */

  dynamic _dispatch(String owner, String command, List<dynamic> args, _Session session) {
    if (session.cursor < session.entries.length) {
      final entry = session.entries[session.cursor++];
      if (entry.failed) throw entry.error!;
      return entry.value;
    }
    dynamic value;
    try {
      value = _dispatchNow(owner, command, args);
    } catch (e) {
      session.entries.add(_Entry.fail(e));
      session.cursor++;
      rethrow;
    }
    if (value is Future) throw _Suspend(value);
    session.entries.add(_Entry.ok(value));
    session.cursor++;
    return value;
  }

  dynamic _dispatchNow(String owner, String command, List<dynamic> args) {
    switch (command) {
      case 'evenement-emettre':
        final eventName = _str(args.isEmpty || args[0] == null ? '' : args[0]);
        if (eventName.isEmpty) throw BerkiosCoreError("Le nom de l'événement est obligatoire.");
        return emitEvent(eventName, args.length > 1 ? args[1] : null).then((_) => <String, dynamic>{'emitted': true, 'event': eventName});
      case 'etat-notifier':
        final stateKey = _str(args.isEmpty || args[0] == null ? '' : args[0]);
        if (stateKey.isEmpty) throw BerkiosCoreError("La clé d'état est obligatoire.");
        final value = args.length > 1 ? args[1] : null;
        final previous = _state[stateKey];
        _state[stateKey] = value;
        final result = <String, dynamic>{'key': stateKey, 'value': value};
        if (_listeners['state:changed']?.isNotEmpty ?? false) {
          return _emit('state:changed', <String, dynamic>{'key': stateKey, 'value': value, 'previous': previous}).then((_) => result);
        }
        return result;
      case 'etat-observer':
        final observedKey = _str(args.isEmpty || args[0] == null ? '' : args[0]);
        final exists = _state.containsKey(observedKey);
        return <String, dynamic>{'key': observedKey, 'exists': exists, 'value': exists ? _state[observedKey] : ''};
      default:
        final run = commands;
        if (run == null) throw BerkiosCoreError("Commande indisponible dans cet hôte : $command");
        return run(command, args);
    }
  }

  /* ───── Événements ───── */

  void _on(String name, _Handler handler) => (_listeners[name] ??= <_Handler>[]).add(handler);

  Future<void> _emit(String name, dynamic payload) async {
    for (final handler in List<_Handler>.from(_listeners[name] ?? const <_Handler>[])) {
      try {
        await handler(payload);
      } catch (error) {
        await _reportError(null, name, error);
      }
    }
  }

  /// Émet un événement depuis le code hôte ou depuis un module (profondeur limitée).
  Future<void> emitEvent(String name, [dynamic payload]) async {
    if (_eventDepth >= _maxEventDepth) throw BerkiosCoreError("Boucle d'événements détectée (profondeur $_maxEventDepth) sur « $name ».");
    _eventDepth++;
    try {
      await _emit(name, payload);
    } finally {
      _eventDepth--;
    }
  }

  Future<void> _reportError(String? module, String? fnName, Object error) async {
    final message = _messageOf(error);
    _record(<String, dynamic>{'type': 'error', 'module': module, 'function': fnName, 'message': message});
    final hook = _appHook('surErreur');
    if (hook != null && !_reporting) {
      _reporting = true;
      try {
        await _invoke('CetteApplication', _application!, hook, <dynamic>[<String, dynamic>{'module': module, 'fonction': fnName, 'message': message}]);
      } catch (nested) {
        _record(<String, dynamic>{'type': 'error', 'module': 'CetteApplication', 'function': hook['name'], 'message': _messageOf(nested)});
      } finally {
        _reporting = false;
      }
    }
  }

  /* ───── Exécution ───── */

  Future<dynamic> _invoke(String owner, Map<String, dynamic> program, Map<String, dynamic> fn, List<dynamic> args) async {
    final session = _Session();
    for (var n = 0; n <= _maxSuspensions; n++) {
      session.cursor = 0;
      try {
        return _Interp(this, owner, program, session).run(fn, args);
      } on _Suspend catch (s) {
        try {
          session.entries.add(_Entry.ok(await s.future));
        } catch (failure) {
          session.entries.add(_Entry.fail(failure));
        }
      }
    }
    throw BerkiosCoreError("Trop d'attentes asynchrones dans ${fn['name']} (limite $_maxSuspensions).");
  }

  /// Appelle une fonction d'un module. `publicOnly` : seules les fonctions `publique` sont accessibles (appels d'interface).
  Future<dynamic> call(String moduleId, String functionName, [List<dynamic> args = const <dynamic>[], bool publicOnly = true]) async {
    final module = _byId[moduleId];
    if (module == null) throw BerkiosCoreError('Module inconnu ou inactif : $moduleId');
    if (_status != 'started' && _status != 'starting') throw BerkiosCoreError("L'application n'est pas démarrée.");
    final fn = _findFunction(module.program, <String>[functionName]);
    if (fn == null) throw BerkiosCoreError("Le module $moduleId n'a pas de fonction « $functionName ».");
    if (publicOnly && !module.exports.contains(functionName)) throw BerkiosCoreError("La fonction « $functionName » du module $moduleId n'est pas publique.");
    return _invoke(moduleId, module.program, fn, args);
  }

  Future<void> _lifecycle(_Module module, String kind) async {
    final fn = _findFunction(module.program, _lifecycleAliases[kind]!);
    if (fn != null) await _invoke(module.id, module.program, fn, <dynamic>[]);
  }

  Future<void> _startModule(_Module module) async {
    if (module.status == 'started') return;
    module.status = 'starting';
    try {
      await _lifecycle(module, 'initialiser');
      for (final entry in module.events.entries) {
        final fn = _findFunction(module.program, <String>[entry.value]);
        if (fn == null) throw BerkiosCoreError("Le module ${module.id} écoute « ${entry.key} » mais n'a pas de fonction « ${entry.value} ».");
        _on(entry.key, (dynamic payload) async {
          try {
            await _invoke(module.id, module.program, fn, <dynamic>[payload]);
          } catch (error) {
            await _reportError(module.id, entry.value, error);
          }
        });
      }
      await _lifecycle(module, 'demarrer');
      _record(<String, dynamic>{'type': 'module-started', 'module': module.id});
      module.status = 'started';
      await _emit('module:started', <String, dynamic>{'moduleId': module.id});
    } catch (_) {
      module.status = 'failed';
      rethrow;
    }
  }

  Future<void> _stopModule(_Module module) async {
    if (module.status != 'started') return;
    await _lifecycle(module, 'arreter');
    _record(<String, dynamic>{'type': 'module-stopped', 'module': module.id});
    module.status = 'registered';
    await _emit('module:stopped', <String, dynamic>{'moduleId': module.id});
  }

  void _bindApplicationEvents() {
    for (final entry in _applicationHookEvents.entries) {
      final hook = _appHook(entry.key);
      if (hook == null) continue;
      _on(entry.value, (dynamic payload) async {
        try {
          await _invoke('CetteApplication', _application!, hook, <dynamic>[payload]);
        } catch (error) {
          await _reportError('CetteApplication', hook['name'] as String?, error);
        }
      });
    }
  }

  void _startTasks() {
    for (final module in _active) {
      for (final task in module.tasks) {
        final functionName = task['function'] as String;
        final fn = _findFunction(module.program, <String>[functionName]);
        if (fn == null) throw StateError("Tâche du module ${module.id} : fonction « $functionName » introuvable.");
        final everyMs = (task['everyMs'] as num).toInt();
        if (everyMs < 100) throw StateError("Tâche ${module.id}.$functionName : l'intervalle doit être d'au moins 100 ms.");
        final key = '${module.id}.$functionName';
        _intervals.add(_schedule(everyMs, () {
          if (_status != 'started' || _running.contains(key)) return; // jamais deux exécutions simultanées
          _running.add(key);
          _invoke(module.id, module.program, fn, <dynamic>[])
              .catchError((Object error) => _reportError(module.id, functionName, error))
              .whenComplete(() => _running.remove(key));
        }));
      }
    }
  }

  Future<void> _hook(String name) async {
    final hook = _appHook(name);
    if (hook != null) await _invoke('CetteApplication', _application!, hook, <dynamic>[]);
  }

  /// Démarre : configurerTheme → auDemarrage → modules (ordre des dépendances) → quandPret → tâches.
  Future<void> start() async {
    if (_status != 'created') throw StateError("Démarrage impossible depuis l'état « $_status ».");
    _status = 'starting';
    try {
      _bindApplicationEvents();
      await _hook('configurerTheme');
      await _hook('auDemarrage');
      for (final id in order) {
        await _startModule(_byId[id]!);
      }
      _status = 'started';
      await _hook('quandPret');
      _startTasks();
      await _emit('app:demarree', <String, dynamic>{'modules': List<String>.from(order)});
    } catch (error) {
      _status = 'failed';
      await _reportError(null, 'start', error);
      for (final id in order.reversed) {
        try {
          await _stopModule(_byId[id]!);
        } catch (_) {/* arrêt au mieux */}
      }
      rethrow;
    }
  }

  /// Arrête : tâches → avantFermeture → modules dans l'ordre inverse.
  Future<bool> stop() async {
    if (_status != 'started') return false;
    _status = 'stopping';
    for (final handle in List<Object>.from(_intervals)) {
      _cancel(handle);
    }
    _intervals.clear();
    try {
      await _hook('avantFermeture');
    } catch (error) {
      await _reportError('CetteApplication', 'avantFermeture', error);
    }
    for (final id in order.reversed) {
      try {
        await _stopModule(_byId[id]!);
      } catch (error) {
        await _reportError(id, 'arreter', error);
      }
    }
    _status = 'stopped';
    return true;
  }
}
