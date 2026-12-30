// Exemple : flutter run -d windows --dart-define=BRP_ENGINE="node" --dart-define=BRP_ARGS="D:/berkios/protocol/static-backend.mjs;D:/berkios/examples/multi-interface.berkios.json"
// BRP_ARGS : arguments séparés par « ; ». Première utilisation : `flutter create . --platforms=windows` dans ce dossier.
import 'package:berkios_client/berkios_client.dart';
import 'package:berkios_client/berkios_client_io.dart';
import 'package:flutter/material.dart';

const _engine = String.fromEnvironment('BRP_ENGINE', defaultValue: 'node');
const _args = String.fromEnvironment('BRP_ARGS');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (_args.isEmpty) {
    runApp(const MaterialApp(home: Scaffold(body: Center(child: Text('Définissez BRP_ARGS (voir le commentaire de main.dart).')))));
    return;
  }
  final transport = await ProcessTransport.start(_engine, _args.split(';'));
  final session = BrpSession(transport, platform: 'desktop');
  await session.start();
  runApp(MaterialApp(debugShowCheckedModeBanner: false, home: Scaffold(body: BerkiosRuntimeView(session: session))));
}
