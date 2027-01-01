// Adaptateur de cibles BERKIOS (équivalent de studio/src/adaptator/index.ts).
// Réorganise une interface « absolue » pour un écran plus étroit que sa taille de conception.
import 'dart:math' as math;
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

const double _margin = 12, _gap = 10;
final RegExp _touchTypes = RegExp('button|input|select|textfield|date|search|password|switch|checkbox|radio', caseSensitive: false);
final RegExp _mediaTypes = RegExp('image|avatar|qr|video', caseSensitive: false);

/// Cible tactile minimale : 48 sur Android, 44 ailleurs (iOS, navigateur mobile).
double berkiosTouchSize() => !kIsWeb && defaultTargetPlatform == TargetPlatform.android ? 48 : 44;

/// Android, iOS et Web réorganisent ; un bureau garde la mise à l'échelle habituelle.
bool berkiosNeedsAdaptation(double designWidth, double viewWidth) {
  final handheld = defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS;
  return (kIsWeb || handheld) && viewWidth < designWidth - 1;
}

class _Node {
  _Node(Map<String, dynamic> w)
      : id = w['id'].toString(), type = (w['type'] ?? '').toString(), hostId = (w['hostId'] ?? '').toString(),
        x = (w['x'] as num?)?.toDouble() ?? 0, y = (w['y'] as num?)?.toDouble() ?? 0,
        w = (w['width'] as num?)?.toDouble() ?? 120, h = (w['height'] as num?)?.toDouble() ?? 40;
  final String id, type, hostId;
  final double x, y, w, h;
  final List<_Node> children = [];
}

class BerkiosAdapted {
  BerkiosAdapted(this.rects, this.height);
  final Map<String, Rect> rects;
  final double height;
}

BerkiosAdapted berkiosAdaptLayout(List<Map<String, dynamic>> widgets, double designWidth, double viewWidth, double viewHeight) {
  final nodes = [for (final w in widgets) _Node(w)];
  final roots = <_Node>[];
  for (var i = 0; i < nodes.length; i++) {
    final n = nodes[i];
    _Node? parent;
    for (final p in nodes) { if (p != n && p.id == n.hostId) { parent = p; break; } }
    for (var j = i - 1; parent == null && j >= 0; j--) {
      final p = nodes[j];
      if (n.x >= p.x && n.x < p.x + p.w && n.y >= p.y && n.y < p.y + p.h && p.w * p.h > n.w * n.h) parent = p;
    }
    (parent?.children ?? roots).add(n);
  }
  final rects = <String, Rect>{};
  final bottom = _flow(roots, _margin, _margin, viewWidth - _margin * 2, designWidth, rects) + _margin;
  return BerkiosAdapted(rects, math.max(viewHeight, bottom));
}

double _flow(List<_Node> nodes, double left, double top, double avail, double designWidth, Map<String, Rect> rects) {
  final sorted = [...nodes]..sort((a, b) => a.y != b.y ? a.y.compareTo(b.y) : a.x.compareTo(b.x));
  final rows = <List<_Node>>[];
  var rowBottom = 0.0;
  for (final n in sorted) {
    if (rows.isNotEmpty && n.y < rowBottom - math.min(n.h, 44.0) / 2) {
      rows.last.add(n);
      rowBottom = math.max(rowBottom, n.y + n.h);
    } else {
      rows.add([n]);
      rowBottom = n.y + n.h;
    }
  }
  var y = top;
  for (final row in rows) {
    row.sort((a, b) => a.x.compareTo(b.x));
    final lines = <List<_Node>>[[]];
    var used = 0.0;
    for (final n in row) {
      final w = math.min(n.w, avail);
      if (lines.last.isNotEmpty && used + _gap + w > avail) {
        lines.add([n]);
        used = w;
      } else {
        used += (lines.last.isEmpty ? 0 : _gap) + w;
        lines.last.add(n);
      }
    }
    for (final line in lines) {
      var x = left, lineHeight = 0.0;
      for (final n in line) {
        var width = math.min(n.w, avail);
        if (line.length == 1 && (width > avail * 0.5 || n.w > designWidth * 0.5) && !RegExp('image|icon|avatar|qr', caseSensitive: false).hasMatch(n.type)) width = avail;
        var height = n.h;
        if (_mediaTypes.hasMatch(n.type) && width < n.w) height = n.h * width / n.w;
        if (_touchTypes.hasMatch(n.type)) height = math.max(height, berkiosTouchSize());
        if (n.children.isNotEmpty) {
          final inner = math.min(_margin, width / 10);
          final head = math.max(inner, math.min(56.0, n.children.map((c) => c.y).reduce(math.min) - n.y));
          height = _flow(n.children, x + inner, y + head, width - inner * 2, n.w, rects) + inner - y;
        }
        rects[n.id] = Rect.fromLTWH(x, y, width, height);
        x += width + _gap;
        lineHeight = math.max(lineHeight, height);
      }
      y += lineHeight + _gap;
    }
  }
  return nodes.isEmpty ? y : y - _gap;
}
