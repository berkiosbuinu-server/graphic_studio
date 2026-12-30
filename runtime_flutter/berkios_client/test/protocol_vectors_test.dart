// Conformité JS/Dart : mêmes vecteurs que protocol/tests/protocol.test.mjs.
// Lancer depuis ce dossier : flutter test
import 'dart:convert';
import 'dart:io';

import 'package:berkios_client/berkios_client.dart';
import 'package:flutter_test/flutter_test.dart';

Object? _read(Object? obj, String path) {
  var cur = obj;
  for (final k in path.split('.')) {
    if (cur is Map) {
      cur = cur[k];
    } else {
      return null;
    }
  }
  return cur;
}

void main() {
  final dir = Directory('../../protocol/vectors');

  for (final f in dir.listSync().whereType<File>().where((f) => f.path.endsWith('.json'))) {
    final vec = jsonDecode(f.readAsStringSync()) as Map<String, dynamic>;
    test('vecteur de conformité : ${vec['name']}', () {
      final tree = BrpTree();
      tree.load(decodeBrp(jsonEncode(vec['init'])) as BrpInit);
      for (final s in vec['steps'] as List) {
        final step = s as Map<String, dynamic>;
        final patch = decodeBrp(jsonEncode(step['patch'])) as BrpPatch;
        expect(tree.apply(patch), step['applied']);
      }
      for (final e in vec['expect'] as List) {
        final exp = e as Map<String, dynamic>;
        final w = tree.get(exp['iface'] as String, exp['id'] as String);
        if (exp['absent'] == true) {
          expect(w, isNull);
        } else {
          expect(_read(w, exp['path'] as String), exp['equals']);
        }
      }
      final order = (vec['order'] as List?)?.cast<String>();
      if (order != null) {
        final ids = tree.widgets('main')!.take(order.length).map((w) => 'main:${w['id']}').toList();
        expect(ids, order);
      }
      for (final r in (vec['rejects'] as List? ?? const [])) {
        final patch = decodeBrp(jsonEncode((r as Map)['patch'])) as BrpPatch;
        expect(() => tree.apply(patch), throwsA(isA<BrpException>()), reason: r['name'] as String);
      }
    });
  }

  test('décodage : messages invalides rejetés', () {
    expect(() => decodeBrp('pas du json'), throwsA(isA<BrpException>()));
    expect(() => decodeBrp('{"t":"inconnu"}'), throwsA(isA<BrpException>()));
    expect(() => decodeBrp('{"t":"patch","seq":1,"ops":[{"op":"set","iface":"m"}]}'), throwsA(isA<BrpException>()));
  });

  test('arbre : setLocal modifie sans numéro de séquence', () {
    final tree = BrpTree();
    tree.load(decodeBrp('{"t":"init","v":1,"app":{"name":"T"},"interfaces":[{"id":"m","kind":"page","widgets":[{"id":"c","type":"input"}]}]}') as BrpInit);
    tree.setLocal('m', 'c', 'value', 'abc');
    expect(tree.get('m', 'c')!['value'], 'abc');
    expect(tree.lastSeq, 0);
  });

  test('session : hello envoyé, init chargé, goto modal empile, service absent → unsupported', () async {
    final t = LoopbackTransport();
    final s = BrpSession(t, platform: 'test');
    await s.start();
    expect(t.sent.first, contains('"t":"hello"'));
    t.push('{"t":"init","v":1,"app":{"name":"T","mainInterfaceId":"m"},"interfaces":['
        '{"id":"m","kind":"page","widgets":[]},{"id":"p","kind":"modal","widgets":[]}]}');
    await Future<void>.delayed(Duration.zero);
    expect(s.stack, ['m']);
    t.push('{"t":"cmd","seq":1,"name":"goto","args":{"interface":"p"}}');
    await Future<void>.delayed(Duration.zero);
    expect(s.stack, ['m', 'p']);
    t.push('{"t":"service","id":"s1","name":"fichier.choisir"}');
    await Future<void>.delayed(Duration.zero);
    expect(t.sent.last, contains('"unsupported"'));
    s.sendEvent('m', 'b', 'click');
    expect(t.sent.last, contains('"ackSeq":1'));
  });
}
