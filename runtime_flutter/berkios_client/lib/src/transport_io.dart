// Transport par processus enfant (stdin/stdout) : pas de port réseau ouvert. Desktop uniquement.
import 'dart:convert';
import 'dart:io';

import 'transport.dart';

class ProcessTransport implements BrpTransport {
  ProcessTransport._(this._process) {
    lines = _process.stdout.transform(utf8.decoder).transform(const LineSplitter());
  }

  final Process _process;

  @override
  late final Stream<String> lines;

  /// Lance le moteur, p. ex. `ProcessTransport.start('node', ['protocol/static-backend.mjs', 'projet.berkios.json'])`.
  static Future<ProcessTransport> start(String executable, List<String> args, {String? workingDirectory}) async {
    final p = await Process.start(executable, args, workingDirectory: workingDirectory);
    p.stderr.drain<void>(); // évite qu'un moteur bavard se bloque sur stderr
    return ProcessTransport._(p);
  }

  @override
  void send(String line) => _process.stdin.write(line.endsWith('\n') ? line : '$line\n');

  @override
  Future<void> close() async {
    try {
      await _process.stdin.close();
    } catch (_) {}
    _process.kill();
  }
}
