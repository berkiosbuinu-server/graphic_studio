// Transport BRP : JSON Lines. Les implémentations ne doivent pas interpréter les messages.
import 'dart:async';

abstract class BrpTransport {
  /// Lignes reçues du moteur (sans le saut de ligne final). Flux à abonné unique.
  Stream<String> get lines;

  /// Envoie une ligne JSON (le saut de ligne final est inclus par l'appelant).
  void send(String line);

  Future<void> close();
}

/// Transport en mémoire pour les tests : `push` simule une ligne du moteur, `sent` recueille ce que le client envoie.
class LoopbackTransport implements BrpTransport {
  final StreamController<String> _in = StreamController<String>();
  final List<String> sent = <String>[];

  @override
  Stream<String> get lines => _in.stream;

  void push(String line) => _in.add(line);

  @override
  void send(String line) => sent.add(line);

  @override
  Future<void> close() => _in.close();
}
