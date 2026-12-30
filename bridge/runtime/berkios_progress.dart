// BERKIOS GRAPHIC — styles de la barre de progression pour l'application Flutter (v0.7.308).
// Port de studio/src/model/progress-styles.ts : mêmes identifiants de style, mêmes règles (segments allumés, étape courante,
// couleur de batterie…). Dessin par CustomPainter, sans dépendance externe.
import 'dart:math' as math;
import 'package:flutter/material.dart';

const List<String> berkiosProgressStyles = <String>[
  'linear', 'striped', 'playstore', 'segments', 'dots', 'steps', 'battery',
  'circular', 'snake', 'clock', 'gauge', 'wave',
];
const List<String> _roundStyles = <String>['circular', 'snake', 'clock', 'gauge', 'wave'];

bool berkiosProgressIsRound(String style) => _roundStyles.contains(style);

/// Style par défaut d'un composant du catalogue.
String berkiosProgressDefaultStyle(String componentId) =>
    componentId == 'layout.circularprogress' ? 'circular' : componentId == 'layout.gaugechart' ? 'gauge' : 'linear';

int berkiosProgressDefaultCount(String style) => style == 'dots' ? 5 : style == 'steps' ? 4 : 10;

Color berkiosBatteryColor(double pct) =>
    pct < 20 ? const Color(0xFFDC2626) : pct < 50 ? const Color(0xFFF59E0B) : const Color(0xFF16A34A);

String berkiosProgressLabel(double pct) => '${pct.toStringAsFixed(pct == pct.roundToDouble() ? 0 : 1)} %';

class BerkiosProgress extends StatefulWidget {
  const BerkiosProgress({
    super.key,
    required this.style,
    required this.percent,
    required this.indeterminate,
    required this.showLabel,
    required this.count,
    required this.color,
    required this.title,
    this.titleWidget,
    required this.fg,
    required this.fontSize,
  });

  final String style;
  final double percent;
  final bool indeterminate;
  final bool showLabel;
  final int count;
  final Color? color;
  final String title;
  final Widget? titleWidget;
  final Color fg;
  final double fontSize;

  @override
  State<BerkiosProgress> createState() => _BerkiosProgressState();
}

class _BerkiosProgressState extends State<BerkiosProgress> with SingleTickerProviderStateMixin {
  late final AnimationController _ticker = AnimationController(vsync: this, duration: const Duration(milliseconds: 2100));

  bool get _animated => widget.indeterminate || widget.style == 'striped' || widget.style == 'wave' || widget.style == 'playstore';

  @override
  void initState() {
    super.initState();
    _sync();
  }

  @override
  void didUpdateWidget(covariant BerkiosProgress oldWidget) {
    super.didUpdateWidget(oldWidget);
    _sync();
  }

  void _sync() {
    if (_animated) {
      if (!_ticker.isAnimating) _ticker.repeat();
    } else if (_ticker.isAnimating) {
      _ticker.stop();
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final pct = widget.percent.clamp(0.0, 100.0).toDouble();
    final round = berkiosProgressIsRound(widget.style);
    final showText = widget.showLabel && !widget.indeterminate;
    final label = berkiosProgressLabel(pct);
    final painterLabel = showText && (round || widget.style == 'battery') ? label : '';
    final visual = AnimatedBuilder(
      animation: _ticker,
      builder: (BuildContext context, Widget? child) => CustomPaint(
        painter: _ProgressPainter(
          style: widget.style,
          percent: pct,
          indeterminate: widget.indeterminate,
          count: widget.count < 2 ? berkiosProgressDefaultCount(widget.style) : widget.count.clamp(2, 50).toInt(),
          color: widget.color,
          t: _ticker.value,
          fg: widget.fg,
          label: painterLabel,
        ),
        child: const SizedBox.expand(),
      ),
    );
    final semanticsValue = widget.indeterminate ? null : '${pct.round()} %';
    final semanticsLabel = widget.title.isNotEmpty ? widget.title : 'Progression';
    if (round) {
      return Semantics(
        label: semanticsLabel,
        value: semanticsValue,
        child: Column(children: <Widget>[
          Expanded(child: Center(child: AspectRatio(aspectRatio: widget.style == 'gauge' ? 100 / 62 : 1, child: visual))),
          if (widget.title.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: widget.titleWidget ?? Text(widget.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: widget.fg, fontSize: widget.fontSize))),
        ]),
      );
    }
    final barHeight = widget.style == 'playstore' ? 10.0 : widget.style == 'steps' ? 36.0 : widget.style == 'battery' ? 40.0 : 20.0;
    return Semantics(
      label: semanticsLabel,
      value: semanticsValue,
      child: Row(children: <Widget>[
        if (widget.title.isNotEmpty) Padding(padding: const EdgeInsets.only(right: 10), child: widget.titleWidget ?? Text(widget.title, style: TextStyle(color: widget.fg, fontSize: widget.fontSize))),
        Expanded(child: SizedBox(height: barHeight, child: visual)),
        if (showText && widget.style != 'battery') Padding(padding: const EdgeInsets.only(left: 10), child: Text(label, style: TextStyle(color: widget.fg, fontSize: widget.fontSize))),
      ]),
    );
  }
}

const Color _track = Color(0x4064748B);

class _ProgressPainter extends CustomPainter {
  _ProgressPainter({
    required this.style,
    required this.percent,
    required this.indeterminate,
    required this.count,
    required this.color,
    required this.t,
    required this.fg,
    required this.label,
  });

  final String style;
  final double percent;
  final bool indeterminate;
  final int count;
  final Color? color;
  final double t;
  final Color fg;
  final String label;

  Color get _c1 => color ?? (style == 'battery' ? berkiosBatteryColor(percent) : const Color(0xFF2563EB));
  Color get _c2 => color ?? (style == 'battery' ? berkiosBatteryColor(percent) : const Color(0xFF22C55E));
  double get _frac => percent / 100.0;

  @override
  void paint(Canvas canvas, Size size) {
    switch (style) {
      case 'striped': _striped(canvas, size); break;
      case 'playstore': _playstore(canvas, size); break;
      case 'segments': _cells(canvas, size, dots: false); break;
      case 'dots': _cells(canvas, size, dots: true); break;
      case 'steps': _steps(canvas, size); break;
      case 'battery': _battery(canvas, size); break;
      case 'circular': _ring(canvas, size); break;
      case 'snake': _snake(canvas, size); break;
      case 'clock': _clock(canvas, size); break;
      case 'gauge': _gauge(canvas, size); break;
      case 'wave': _wave(canvas, size); break;
      default: _striped(canvas, size, plain: true); break;
    }
  }

  void _text(Canvas canvas, String text, Offset center, double fontSize, Color c, {FontWeight weight = FontWeight.w700}) {
    if (text.isEmpty) return;
    final tp = TextPainter(
      text: TextSpan(text: text, style: TextStyle(color: c, fontSize: fontSize, fontWeight: weight)),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, center - Offset(tp.width / 2, tp.height / 2));
  }

  Paint _fill(Color c) => Paint()..color = c..style = PaintingStyle.fill;
  Paint _stroke(Color c, double w, {StrokeCap cap = StrokeCap.round}) => Paint()..color = c..style = PaintingStyle.stroke..strokeWidth = w..strokeCap = cap;

  // ── Barre rayée animée (et barre classique de repli) ──
  void _striped(Canvas canvas, Size size, {bool plain = false}) {
    final r = Radius.circular(size.height / 2);
    final track = RRect.fromRectAndRadius(Offset.zero & size, r);
    canvas.drawRRect(track, _fill(_track));
    final double w = indeterminate ? size.width * 0.4 : size.width * _frac;
    if (w <= 0) return;
    final double x = indeterminate ? (size.width * 1.4) * t - size.width * 0.4 : 0;
    canvas.save();
    canvas.clipRRect(track);
    final fill = Rect.fromLTWH(x, 0, w, size.height);
    canvas.drawRRect(RRect.fromRectAndRadius(fill, r), Paint()..shader = LinearGradient(colors: <Color>[_c1, _c2]).createShader(fill));
    if (!plain) {
      canvas.save();
      canvas.clipRect(fill);
      final stripe = _stroke(const Color(0x4DFFFFFF), 7, cap: StrokeCap.butt);
      final double shift = (t * 28) % 28;
      for (double sx = x - size.height - 28 + shift; sx < x + w + size.height; sx += 28) {
        canvas.drawLine(Offset(sx, size.height), Offset(sx + size.height, 0), stripe);
      }
      canvas.restore();
    }
    canvas.restore();
  }

  // ── Serpent Play Store (barre) : la tête s'étire, la queue rattrape ──
  void _playstore(Canvas canvas, Size size) {
    final double h = math.min(size.height, 6.0);
    final top = (size.height - h) / 2;
    final trackRect = RRect.fromRectAndRadius(Rect.fromLTWH(0, top, size.width, h), Radius.circular(h / 2));
    canvas.drawRRect(trackRect, _fill(_track));
    canvas.save();
    canvas.clipRRect(trackRect);
    if (indeterminate) {
      void bar(double phase, Color c, double l0, double l1, double r0, double r1) {
        final double p = (phase / 0.6).clamp(0.0, 1.0).toDouble();
        final double left = l0 + (l1 - l0) * p, right = r0 + (r1 - r0) * p;
        final rect = Rect.fromLTRB(left * size.width, top, (1 - right) * size.width, top + h);
        if (rect.width > 0) canvas.drawRRect(RRect.fromRectAndRadius(rect, Radius.circular(h / 2)), _fill(c));
      }
      bar(t, _c1, -0.35, 1.0, 1.0, -0.9);
      bar(((t * 2.1 - 1.15) / 2.1) % 1.0, _c2, -2.0, 1.07, 1.0, -0.08);
    } else {
      final double w = size.width * _frac;
      final body = Rect.fromLTWH(0, top, w, h);
      if (w > 0) {
        canvas.drawRect(body, Paint()..shader = LinearGradient(colors: <Color>[_c1.withValues(alpha: 0), _c1, _c2]).createShader(body));
        final double headW = 14 * (1 + 0.8 * math.sin(t * math.pi));
        canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(math.max(0, w - headW), top, math.min(w, headW), h), Radius.circular(h / 2)), _fill(_c2));
      }
    }
    canvas.restore();
  }

  // ── Segments (blocs) et points ──
  void _cells(Canvas canvas, Size size, {required bool dots}) {
    final double gap = dots ? 8 : 4;
    final double lit = _frac * count;
    final double cell = dots ? math.min(14.0, size.height) : (size.width - gap * (count - 1)) / count;
    final double total = dots ? cell * count + gap * (count - 1) : size.width;
    final double startX = dots ? (size.width - total) / 2 : 0;
    for (var i = 0; i < count; i++) {
      final double part = indeterminate ? 0.0 : (lit - i).clamp(0.0, 1.0).toDouble();
      final double x = startX + i * (cell + gap);
      double bounce = 0;
      bool on = part >= 1;
      if (indeterminate) {
        final double ph = ((t * 2.1 / (dots ? 0.9 : 1.2)) - i * (dots ? 0.15 : 1.2 / count) / (dots ? 0.9 : 1.2)) % 1.0;
        on = ph < 0.25;
        if (dots) bounce = -7 * math.sin(math.min(ph / 0.5, 1.0) * math.pi);
      }
      if (dots) {
        final c = Offset(x + cell / 2, size.height / 2 + bounce);
        canvas.drawCircle(c, cell / 2, _fill(_track));
        if (on) canvas.drawCircle(c, cell / 2, _fill(_c1));
        else if (part > 0) canvas.drawCircle(c, cell / 2 * part, _fill(_c1));
      } else {
        final double bh = math.min(size.height * 0.7, 26.0);
        final rect = Rect.fromLTWH(x, (size.height - bh) / 2, cell, bh);
        final rr = RRect.fromRectAndRadius(rect, const Radius.circular(4));
        canvas.drawRRect(rr, _fill(_track));
        if (on) {
          canvas.drawRRect(rr, _fill(_c1));
        } else if (part > 0) {
          canvas.save();
          canvas.clipRRect(rr);
          canvas.drawRect(Rect.fromLTWH(rect.left, rect.top, rect.width * part, rect.height), _fill(_c1));
          canvas.restore();
        }
      }
    }
  }

  // ── Étapes numérotées ──
  void _steps(Canvas canvas, Size size) {
    final double d = math.min(28.0, size.height);
    final double span = count > 1 ? (size.width - d) / (count - 1) : 0;
    final int done = indeterminate ? 0 : (_frac * count + 1e-9).floor();
    final double cy = size.height / 2;
    for (var i = 0; i < count - 1; i++) {
      final a = Offset(d / 2 + i * span + d / 2, cy), b = Offset(d / 2 + (i + 1) * span - d / 2, cy);
      canvas.drawLine(a, b, _stroke(i < done ? _c1 : _track, 3, cap: StrokeCap.butt));
    }
    for (var i = 0; i < count; i++) {
      final c = Offset(d / 2 + i * span, cy);
      final bool isDone = i < done, isCurrent = i == done;
      if (isDone) {
        canvas.drawCircle(c, d / 2, _fill(_c1));
      } else {
        canvas.drawCircle(c, d / 2 - 1, _fill(Colors.transparent));
        canvas.drawCircle(c, d / 2 - 1, _stroke(isCurrent ? _c1 : _track, 2));
        if (isCurrent) canvas.drawCircle(c, d / 2 + 5 * (0.5 + 0.5 * math.sin(t * 2 * math.pi)), _stroke(_c1.withValues(alpha: 0.25), 2));
      }
      _text(canvas, isDone ? '✓' : '${i + 1}', c, d * 0.46, isDone ? Colors.white : fg);
    }
  }

  // ── Batterie ──
  void _battery(Canvas canvas, Size size) {
    final double bodyW = size.width - math.min(size.width * 0.08, 10);
    final body = RRect.fromRectAndRadius(Rect.fromLTWH(1.5, 1.5, bodyW - 3, size.height - 3), Radius.circular(size.height * 0.18));
    canvas.drawRRect(body, _stroke(fg.withValues(alpha: 0.8), 3, cap: StrokeCap.butt));
    final tip = RRect.fromRectAndRadius(Rect.fromLTWH(bodyW + 1, size.height * 0.33, size.width - bodyW - 1, size.height * 0.34), const Radius.circular(3));
    canvas.drawRRect(tip, _fill(fg.withValues(alpha: 0.8)));
    final double inner = bodyW - 3 - 8;
    final double f = indeterminate ? t : _frac;
    final fill = Rect.fromLTWH(5.5, 5.5, math.max(0.0, inner * f), size.height - 11);
    if (fill.width > 0) canvas.drawRRect(RRect.fromRectAndRadius(fill, Radius.circular(size.height * 0.1)), _fill(_c1));
    _text(canvas, indeterminate ? '⚡' : label, Offset(bodyW / 2, size.height / 2), size.height * 0.42, Colors.white);
  }

  // ── Anneau ──
  void _ring(Canvas canvas, Size size) {
    final double sw = size.shortestSide * 0.09;
    final c = size.center(Offset.zero);
    final rect = Rect.fromCircle(center: c, radius: size.shortestSide / 2 - sw);
    canvas.drawCircle(c, rect.width / 2, _stroke(_track, sw));
    final double start = -math.pi / 2 + (indeterminate ? t * 2 * math.pi : 0);
    final double sweep = indeterminate ? 0.28 * 2 * math.pi : _frac * 2 * math.pi;
    if (sweep > 0) canvas.drawArc(rect, start, sweep, false, _stroke(_c1, sw));
    _text(canvas, label, c, size.shortestSide * 0.22, fg);
  }

  // ── Serpent (anneau Play Store) : l'arc grandit et rétrécit en tournant ──
  void _snake(Canvas canvas, Size size) {
    final double sw = size.shortestSide * 0.09;
    final c = size.center(Offset.zero);
    final rect = Rect.fromCircle(center: c, radius: size.shortestSide / 2 - sw);
    canvas.drawCircle(c, rect.width / 2, _stroke(_track, sw));
    if (indeterminate) {
      final double u = t;
      final double sweep = (0.03 + 0.59 * math.sin(math.pi * u)) * 2 * math.pi;
      final double start = -math.pi / 2 + u * 2 * math.pi * 1.6 + (u < 0.5 ? 0 : (u - 0.5) * 0.8 * math.pi);
      canvas.drawArc(rect, start, sweep, false, _stroke(_c1, sw));
    } else {
      final double sweep = _frac * 2 * math.pi;
      if (sweep > 0) canvas.drawArc(rect, -math.pi / 2, sweep, false, _stroke(_c1, sw));
      if (sweep > 0.05) {
        final double a = -math.pi / 2 + sweep;
        canvas.drawCircle(Offset(c.dx + rect.width / 2 * math.cos(a), c.dy + rect.width / 2 * math.sin(a)), sw * 0.62, _fill(_c2));
      }
    }
    _text(canvas, label, c, size.shortestSide * 0.22, fg);
  }

  // ── Horloge ──
  void _clock(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final double r = size.shortestSide / 2 - 2;
    canvas.drawCircle(c, r, _fill(_track.withValues(alpha: 0.12)));
    canvas.drawCircle(c, r, _stroke(fg.withValues(alpha: 0.9), 2.5));
    final double angle = indeterminate ? t * 2 * math.pi : _frac * 2 * math.pi;
    if (!indeterminate && angle > 0) {
      final rect = Rect.fromCircle(center: c, radius: r * 0.7);
      canvas.drawArc(rect, -math.pi / 2, math.min(angle, 2 * math.pi - 0.0001), true, _fill(_c1.withValues(alpha: 0.35)));
    }
    for (var i = 0; i < 12; i++) {
      final double a = i * math.pi / 6 - math.pi / 2;
      final bool major = i % 3 == 0;
      final p1 = c + Offset(math.cos(a), math.sin(a)) * (r * 0.9);
      final p2 = c + Offset(math.cos(a), math.sin(a)) * (r * (major ? 0.76 : 0.83));
      canvas.drawLine(p1, p2, _stroke(fg.withValues(alpha: major ? 0.9 : 0.55), major ? 2.4 : 1.4, cap: StrokeCap.butt));
    }
    final double ha = angle - math.pi / 2;
    canvas.drawLine(c, c + Offset(math.cos(ha), math.sin(ha)) * (r * 0.72), _stroke(_c1, 3));
    canvas.drawCircle(c, 3.5, _fill(_c1));
    if (label.isNotEmpty) _text(canvas, label, c + Offset(0, r * 0.45), r * 0.23, fg);
  }

  // ── Jauge (compteur) ──
  void _gauge(Canvas canvas, Size size) {
    final double sw = size.width * 0.09;
    final c = Offset(size.width / 2, size.height * 52 / 62);
    final double r = size.width * 0.42;
    final rect = Rect.fromCircle(center: c, radius: r);
    canvas.drawArc(rect, math.pi, math.pi, false, _stroke(_track, sw));
    final double f = indeterminate ? 0.0 : _frac;
    if (f > 0) canvas.drawArc(rect, math.pi, math.pi * f, false, _stroke(_c1, sw));
    final double na = indeterminate ? math.pi + math.pi * (0.5 + 0.45 * math.sin(t * 2 * math.pi)) : math.pi + math.pi * f;
    canvas.drawLine(c, c + Offset(math.cos(na), math.sin(na)) * (r * 0.82), _stroke(_c1, 3));
    canvas.drawCircle(c, 4, _fill(_c1));
    if (label.isNotEmpty) _text(canvas, label, Offset(c.dx, size.height - size.height * 0.06), size.height * 0.16, fg);
  }

  // ── Vague (liquide) ──
  void _wave(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final double r = size.shortestSide / 2 - 2;
    canvas.drawCircle(c, r, _fill(_track.withValues(alpha: 0.12)));
    final circle = Path()..addOval(Rect.fromCircle(center: c, radius: r - 2));
    canvas.save();
    canvas.clipPath(circle);
    final double level = indeterminate ? 0.5 : _frac;
    final double top = c.dy + r - 2 * r * (0.03 + 0.94 * level);
    void layer(double phase, double amp, double alpha) {
      final path = Path()..moveTo(c.dx - r, c.dy + r);
      for (double x = 0; x <= 2 * r; x += 2) {
        path.lineTo(c.dx - r + x, top + amp * math.sin((x / (2 * r)) * 2 * math.pi * 1.5 + phase));
      }
      path..lineTo(c.dx + r, c.dy + r)..close();
      canvas.drawPath(path, _fill(_c1.withValues(alpha: alpha)));
    }
    layer(-t * 2 * math.pi * 1.5, r * 0.06, 0.35);
    layer(t * 2 * math.pi * 2.0, r * 0.05, 0.85);
    canvas.restore();
    canvas.drawCircle(c, r, _stroke(_c1, 3));
    _text(canvas, label, c, r * 0.5, fg);
  }

  @override
  bool shouldRepaint(covariant _ProgressPainter old) =>
      old.style != style || old.percent != percent || old.indeterminate != indeterminate || old.count != count || old.color != color || old.t != t || old.fg != fg || old.label != label;
}
