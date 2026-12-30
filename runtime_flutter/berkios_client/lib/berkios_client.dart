/// Client Flutter générique de BERKIOS (protocole BRP v1). Sans dépendance à dart:io : utilisable sur toutes les cibles.
/// Le transport par processus (desktop) est dans `berkios_client_io.dart`.
library berkios_client;

export 'src/protocol.dart';
export 'src/renderer.dart';
export 'src/session.dart';
export 'src/transport.dart';
export 'src/tree.dart';
