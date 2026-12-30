// BERKIOS Runtime Protocol (BRP) v1 — messages et (dé)codage. Miroir de protocol/berkios-protocol.mjs.
import 'dart:convert';

const int brpVersion = 1;

class BrpException implements Exception {
  BrpException(this.code, this.message);
  final String code;
  final String message;
  @override
  String toString() => 'BrpException($code): $message';
}

sealed class BrpMessage {
  const BrpMessage();
}

class BrpInit extends BrpMessage {
  const BrpInit(this.app, this.interfaces);
  final Map<String, dynamic> app;
  final List<Map<String, dynamic>> interfaces;
}

class BrpOp {
  const BrpOp({required this.op, required this.iface, this.id, this.path, this.value, this.node, this.index});
  final String op; // set | add | remove
  final String iface;
  final String? id;
  final String? path;
  final Object? value;
  final Map<String, dynamic>? node;
  final int? index;
}

class BrpPatch extends BrpMessage {
  const BrpPatch(this.seq, this.ops);
  final int seq;
  final List<BrpOp> ops;
}

class BrpCmd extends BrpMessage {
  const BrpCmd(this.seq, this.name, this.args);
  final int seq;
  final String name;
  final Map<String, dynamic> args;
}

class BrpService extends BrpMessage {
  const BrpService(this.id, this.name, this.args);
  final String id;
  final String name;
  final Map<String, dynamic> args;
}

class BrpError extends BrpMessage {
  const BrpError(this.code, this.message, this.fatal);
  final String code;
  final String message;
  final bool fatal;
}

class BrpBye extends BrpMessage {
  const BrpBye();
}

String _str(Map<String, dynamic> m, String key, String ctx) {
  final v = m[key];
  if (v is String && v.isNotEmpty) return v;
  throw BrpException('bad_shape', 'message « $ctx » invalide : champ « $key »');
}

int _int(Map<String, dynamic> m, String key, String ctx) {
  final v = m[key];
  if (v is int) return v;
  throw BrpException('bad_shape', 'message « $ctx » invalide : champ « $key »');
}

Map<String, dynamic> _map(Object? v, String ctx, String key) {
  if (v is Map) return Map<String, dynamic>.from(v);
  throw BrpException('bad_shape', 'message « $ctx » invalide : champ « $key »');
}

BrpOp _op(Object? raw) {
  final m = _map(raw, 'patch', 'ops');
  final op = m['op'];
  final iface = _str(m, 'iface', 'patch');
  switch (op) {
    case 'set':
      if (!m.containsKey('value')) throw BrpException('bad_shape', 'message « patch » invalide : set sans value');
      return BrpOp(op: 'set', iface: iface, id: _str(m, 'id', 'patch'), path: _str(m, 'path', 'patch'), value: m['value']);
    case 'add':
      final node = _map(m['node'], 'patch', 'node');
      _str(node, 'id', 'patch');
      final index = m['index'];
      if (index != null && index is! int) throw BrpException('bad_shape', 'message « patch » invalide : index');
      return BrpOp(op: 'add', iface: iface, node: node, index: index as int?);
    case 'remove':
      return BrpOp(op: 'remove', iface: iface, id: _str(m, 'id', 'patch'));
  }
  throw BrpException('bad_shape', 'message « patch » invalide : opération inconnue');
}

/// Décode une ligne JSON reçue du moteur.
BrpMessage decodeBrp(String line) {
  final Object? raw;
  try {
    raw = jsonDecode(line);
  } on FormatException {
    throw BrpException('bad_json', 'ligne JSON invalide');
  }
  if (raw is! Map) throw BrpException('bad_message', 'message sans champ « t »');
  final m = Map<String, dynamic>.from(raw);
  final t = m['t'];
  switch (t) {
    case 'init':
      final app = _map(m['app'], 'init', 'app');
      final ifaces = m['interfaces'];
      if (ifaces is! List) throw BrpException('bad_shape', 'message « init » invalide : interfaces');
      final list = <Map<String, dynamic>>[];
      for (final e in ifaces) {
        final i = _map(e, 'init', 'interfaces');
        _str(i, 'id', 'init');
        final w = i['widgets'];
        if (w is! List) throw BrpException('bad_shape', 'message « init » invalide : widgets');
        i['widgets'] = <Map<String, dynamic>>[for (final x in w) _map(x, 'init', 'widgets')];
        list.add(i);
      }
      return BrpInit(app, list);
    case 'patch':
      final ops = m['ops'];
      if (ops is! List) throw BrpException('bad_shape', 'message « patch » invalide : ops');
      return BrpPatch(_int(m, 'seq', 'patch'), [for (final o in ops) _op(o)]);
    case 'cmd':
      return BrpCmd(_int(m, 'seq', 'cmd'), _str(m, 'name', 'cmd'), m['args'] is Map ? Map<String, dynamic>.from(m['args'] as Map) : <String, dynamic>{});
    case 'service':
      return BrpService(_str(m, 'id', 'service'), _str(m, 'name', 'service'), m['args'] is Map ? Map<String, dynamic>.from(m['args'] as Map) : <String, dynamic>{});
    case 'error':
      return BrpError(_str(m, 'code', 'error'), (m['message'] ?? '').toString(), m['fatal'] == true);
    case 'bye':
      return const BrpBye();
  }
  throw BrpException('unknown_type', 'type de message inconnu : $t');
}

String _line(Map<String, Object?> m) => '${jsonEncode(m)}\n';

String encodeHello({required String client, required String platform}) =>
    _line({'t': 'hello', 'v': brpVersion, 'client': client, 'platform': platform});

String encodeViewport(double w, double h) => _line({'t': 'viewport', 'w': w, 'h': h});

String encodeEvent(String iface, String id, String name, {Object? value, int ackSeq = 0}) =>
    _line({'t': 'event', 'iface': iface, 'id': id, 'name': name, if (value != null) 'value': value, 'ackSeq': ackSeq});

String encodeResult(String id, {required bool ok, Object? value, String? errorCode, String? errorMessage}) => _line({
      't': 'result',
      'id': id,
      'ok': ok,
      if (ok) 'value': value,
      if (!ok) 'error': {'code': errorCode ?? 'error', 'message': errorMessage ?? ''},
    });
