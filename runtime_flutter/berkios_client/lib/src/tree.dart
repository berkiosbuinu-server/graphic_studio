// Arbre de composants tenu à jour par les `patch` du moteur. Même sémantique que TreeStore (protocol/berkios-protocol.mjs).
import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'protocol.dart';

const _forbiddenKeys = {'__proto__', 'constructor', 'prototype'};

Object? _clone(Object? v) => v == null ? null : jsonDecode(jsonEncode(v));

List<String> parseBrpPath(String path) {
  final parts = path.split('.');
  if (parts.isEmpty || parts.any((p) => p.isEmpty || _forbiddenKeys.contains(p))) {
    throw BrpException('bad_path', 'chemin invalide : $path');
  }
  return parts;
}

class BrpTree extends ChangeNotifier {
  Map<String, dynamic> app = <String, dynamic>{};
  final Map<String, Map<String, dynamic>> _interfaces = <String, Map<String, dynamic>>{};
  int lastSeq = 0;

  Iterable<String> get interfaceIds => _interfaces.keys;

  Map<String, dynamic>? interfaceOf(String id) => _interfaces[id];

  List<Map<String, dynamic>>? widgets(String iface) => _interfaces[iface]?['widgets'] as List<Map<String, dynamic>>?;

  Map<String, dynamic>? get(String iface, String id) {
    final list = widgets(iface);
    if (list == null) return null;
    for (final w in list) {
      if (w['id'] == id) return w;
    }
    return null;
  }

  void load(BrpInit init) {
    app = Map<String, dynamic>.from(_clone(init.app)! as Map);
    _interfaces.clear();
    for (final i in init.interfaces) {
      final copy = Map<String, dynamic>.from(_clone(i)! as Map);
      copy['widgets'] = <Map<String, dynamic>>[
        for (final w in (copy['widgets'] as List)) Map<String, dynamic>.from(w as Map),
      ];
      _interfaces[copy['id'] as String] = copy;
    }
    lastSeq = 0;
    notifyListeners();
  }

  /// Modification locale (saisie de l'utilisateur) : met à jour l'arbre sans numéro de séquence ni message au moteur.
  /// Garde l'arbre cohérent avec ce qui est affiché, pour qu'un `patch` du moteur qui remet la même valeur reste correct.
  void setLocal(String iface, String id, String path, Object? value) {
    final w = get(iface, id);
    if (w == null) return;
    final parts = parseBrpPath(path);
    var cur = w;
    for (final p in parts.sublist(0, parts.length - 1)) {
      final next = cur[p];
      if (next is Map<String, dynamic>) {
        cur = next;
      } else {
        final created = <String, dynamic>{};
        cur[p] = created;
        cur = created;
      }
    }
    cur[parts.last] = _clone(value);
    notifyListeners();
  }

  /// Applique un patch (atomique vis-à-vis des chemins invalides) ; renvoie le nombre d'opérations appliquées.
  /// Les opérations visant une cible inconnue sont ignorées : un événement peut croiser une suppression.
  int apply(BrpPatch patch) {
    if (patch.seq <= lastSeq) throw BrpException('stale_seq', 'seq ${patch.seq} <= dernier $lastSeq');
    for (final op in patch.ops) {
      if (op.op == 'set') parseBrpPath(op.path!);
    }
    var applied = 0;
    for (final op in patch.ops) {
      final list = widgets(op.iface);
      if (list == null) continue;
      switch (op.op) {
        case 'set':
          final w = get(op.iface, op.id!);
          if (w == null) continue;
          final parts = parseBrpPath(op.path!);
          var cur = w;
          for (final p in parts.sublist(0, parts.length - 1)) {
            final next = cur[p];
            if (next is Map<String, dynamic>) {
              cur = next;
            } else {
              final created = <String, dynamic>{};
              cur[p] = created;
              cur = created;
            }
          }
          cur[parts.last] = _clone(op.value);
          applied++;
        case 'add':
          final node = op.node!;
          if (list.any((x) => x['id'] == node['id'])) continue;
          final idx = (op.index ?? list.length).clamp(0, list.length).toInt();
          list.insert(idx, Map<String, dynamic>.from(_clone(node)! as Map));
          applied++;
        case 'remove':
          final i = list.indexWhere((x) => x['id'] == op.id);
          if (i >= 0) {
            list.removeAt(i);
            applied++;
          }
      }
    }
    lastSeq = patch.seq;
    if (applied > 0) notifyListeners();
    return applied;
  }
}
