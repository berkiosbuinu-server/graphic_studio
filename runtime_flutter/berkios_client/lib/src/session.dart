// Session BRP : relie un transport, l'arbre de composants et les services de la plateforme.
import 'dart:async';

import 'package:flutter/foundation.dart';

import 'protocol.dart';
import 'transport.dart';
import 'tree.dart';

/// Service plateforme appelé par le moteur (fichier.choisir, audio.jouer…). Renvoie une valeur JSON.
typedef BrpServiceHandler = Future<Object?> Function(Map<String, dynamic> args);

class BrpSession extends ChangeNotifier {
  BrpSession(this.transport, {this.clientName = 'berkios_client/0.1', this.platform = 'unknown', Map<String, BrpServiceHandler>? services})
      : services = services ?? <String, BrpServiceHandler>{};

  final BrpTransport transport;
  final String clientName;
  final String platform;
  final Map<String, BrpServiceHandler> services;
  final BrpTree tree = BrpTree();

  /// Pile d'interfaces ouvertes : la première est la page, les suivantes sont des modales/tiroirs.
  final List<String> stack = <String>[];
  String? lastError;
  bool closed = false;

  final StreamController<BrpCmd> _commands = StreamController<BrpCmd>.broadcast();

  /// Commandes non structurelles (toast, focus…) à exécuter par la vue.
  Stream<BrpCmd> get commands => _commands.stream;

  StreamSubscription<String>? _sub;
  int _ackSeq = 0;

  Future<void> start() async {
    _sub = transport.lines.listen(_onLine, onDone: () {
      closed = true;
      notifyListeners();
    });
    transport.send(encodeHello(client: clientName, platform: platform));
  }

  void sendViewport(double w, double h) => transport.send(encodeViewport(w, h));

  void sendEvent(String iface, String id, String name, {Object? value}) =>
      transport.send(encodeEvent(iface, id, name, value: value, ackSeq: _ackSeq));

  void _onLine(String line) {
    if (line.trim().isEmpty) return;
    try {
      _handle(decodeBrp(line));
    } on BrpException catch (e) {
      lastError = '${e.code}: ${e.message}';
      notifyListeners();
    }
  }

  void _handle(BrpMessage msg) {
    switch (msg) {
      case BrpInit init:
        tree.load(init);
        stack
          ..clear()
          ..add((tree.app['mainInterfaceId'] as String?) ?? init.interfaces.first['id'] as String);
        _ackSeq = 0;
        notifyListeners();
      case BrpPatch patch:
        tree.apply(patch);
        _ackSeq = patch.seq;
      case BrpCmd cmd:
        _ackSeq = cmd.seq;
        _command(cmd);
      case BrpService service:
        unawaited(_service(service));
      case BrpError err:
        lastError = '${err.code}: ${err.message}';
        notifyListeners();
      case BrpBye():
        closed = true;
        notifyListeners();
    }
  }

  void _command(BrpCmd cmd) {
    switch (cmd.name) {
      case 'goto':
        final target = cmd.args['interface'] as String?;
        final iface = target == null ? null : tree.interfaceOf(target);
        if (iface == null) return;
        if (iface['kind'] == 'modal' || iface['kind'] == 'drawer') {
          if (!stack.contains(target)) stack.add(target!);
        } else {
          stack
            ..clear()
            ..add(target!);
        }
        notifyListeners();
      case 'close':
        final target = cmd.args['interface'] as String?;
        if (stack.length > 1 && target != null) {
          stack.remove(target);
          notifyListeners();
        }
      default:
        _commands.add(cmd);
    }
  }

  Future<void> _service(BrpService s) async {
    final handler = services[s.name];
    if (handler == null) {
      transport.send(encodeResult(s.id, ok: false, errorCode: 'unsupported', errorMessage: 'service « ${s.name} » non disponible sur ${platform}'));
      return;
    }
    try {
      transport.send(encodeResult(s.id, ok: true, value: await handler(s.args)));
    } catch (e) {
      transport.send(encodeResult(s.id, ok: false, errorCode: 'failed', errorMessage: e.toString()));
    }
  }

  @override
  void dispose() {
    unawaited(_sub?.cancel());
    unawaited(transport.close());
    unawaited(_commands.close());
    tree.dispose();
    super.dispose();
  }
}
