// Client générique BERKIOS : affiche l'état envoyé par Python et lui renvoie les événements.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'berkios_adaptator.dart';

void main() => runApp(const MaterialApp(debugShowCheckedModeBanner: false, home: Client()));

class Client extends StatefulWidget {
  const Client({super.key});
  @override
  State<Client> createState() => _ClientState();
}

class _ClientState extends State<Client> {
  // Connexion locale : jamais à travers un proxy système.
  final http = HttpClient()..findProxy = (_) => 'DIRECT';
  final log = File(Directory.systemTemp.path + '/berkios_backend.log');
  final values = <String, String>{};
  final inputs = <String, TextEditingController>{};
  Map<String, dynamic>? ui;
  Process? backend;
  int port = 0;
  String token = '';
  String failure = '';
  Future<void> queue = Future.value();
  Timer? timer;
  int tick = 0;
  List<Offset> stroke = [];

  @override
  void initState() {
    super.initState();
    start();
  }

  @override
  void dispose() {
    timer?.cancel();
    backend?.kill();
    super.dispose();
  }

  Future<void> start() async {
    try {
      final folder = File(Platform.resolvedExecutable).parent.path;
      final name = Platform.isWindows ? 'berkios_backend.exe' : 'berkios_backend';
      backend = await Process.start(folder + '/backend/' + name, const []);
      final sink = log.openWrite();
      backend!.stderr.listen(sink.add, onDone: sink.close);
      final ready = Completer<String>();
      backend!.stdout.transform(utf8.decoder).transform(const LineSplitter()).listen((line) {
        if (!ready.isCompleted && line.startsWith('BERKIOS_READY ')) ready.complete(line);
      }, onDone: () {
        if (!ready.isCompleted) ready.completeError('Le moteur Python s’est arrêté.');
      });
      final parts = (await ready.future).split(' ');
      port = int.parse(parts[1]);
      token = parts[2];
      send(null);
    } catch (error) {
      setState(() => failure = error.toString());
    }
  }

  void send(Map<String, dynamic>? event) {
    queue = queue.then((_) async {
      try {
        final uri = Uri.parse('http://127.0.0.1:' + port.toString() + '/');
        final request = event == null ? await http.getUrl(uri) : await http.postUrl(uri);
        request.headers.set('X-Berkios-Token', token);
        if (event != null) {
          final body = utf8.encode(jsonEncode(event));
          request.headers.contentType = ContentType.json;
          request.contentLength = body.length;
          request.add(body);
        }
        final response = await request.close();
        final state = jsonDecode(await utf8.decodeStream(response)) as Map<String, dynamic>;
        if (state.containsKey('fatal')) {
          if (mounted) setState(() => failure = state['fatal'].toString());
          return;
        }
        values.clear();
        for (final w in state['widgets'] as List) {
          final id = w['id'] as String;
          const valued = ['gamecanvas', 'qrscanner', 'audiorecorder', 'pdfreader', 'drawing', 'checkbox', 'switch', 'radio', 'slider', 'dropdown', 'select', 'datepicker'];
          values[id] = ((valued.contains(w['type']) ? w['value'] : w['text']) ?? '').toString();
          final input = inputs[id];
          if (input != null && input.text != values[id]) input.text = values[id]!;
        }
        final next = (state['tick'] ?? 0) as int;
        if (next != tick && mounted) {
          tick = next;
          timer?.cancel();
          timer = next == 0 ? null : Timer.periodic(Duration(milliseconds: next), (_) {
            for (final w in (ui?['widgets'] as List? ?? const [])) {
              if (w['type'] == 'gamecanvas') emit(w['id'] as String, 'tick');
            }
          });
        }
        if (mounted) setState(() { ui = state; failure = (state['error'] ?? '').toString(); });
      } catch (error) {
        if (mounted) setState(() => failure = 'Le moteur Python ne répond pas. Détails : ' + log.path + '\n' + error.toString());
      }
    });
  }

  void emit(String id, String name) => send({'id': id, 'event': name, 'values': Map<String, String>.from(values)});

  double number(dynamic value, [double fallback = 0]) => value is num ? value.toDouble() : fallback;

  Color color(dynamic value, Color fallback) {
    final text = (value ?? '').toString().replaceFirst('#', '');
    final parsed = text.length == 6 ? int.tryParse(text, radix: 16) : null;
    return parsed == null ? fallback : Color(0xFF000000 | parsed);
  }

  Widget picture(dynamic source) {
    final uri = (source ?? '').toString();
    return uri.isEmpty ? const Center(child: Icon(Icons.image_outlined)) : Image.memory(base64Decode(uri.substring(uri.indexOf(',') + 1)), fit: BoxFit.contain, gaplessPlayback: true);
  }

  Widget button(String label, VoidCallback action) => TextButton(onPressed: action, child: Text(label));

  Widget component(Map<String, dynamic> w, List<dynamic> all) {
    final id = w['id'] as String;
    final style = (w['style'] as Map?) ?? const {};
    final text = values[id] ?? '';
    final textStyle = TextStyle(color: color(style['color'], Colors.black87), fontSize: number(style['fontSize'], 14));
    final decoration = BoxDecoration(color: color(style['background'], Colors.transparent), borderRadius: BorderRadius.circular(number(style['radius'])));
    switch (w['type']) {
      case 'button':
        return FilledButton(
          style: FilledButton.styleFrom(backgroundColor: color(style['background'], Colors.blue), foregroundColor: color(style['color'], Colors.white)),
          onPressed: () => emit(id, 'click'),
          child: Text(text, overflow: TextOverflow.ellipsis),
        );
      case 'input':
        final controller = inputs.putIfAbsent(id, () => TextEditingController(text: text));
        return TextField(controller: controller, style: textStyle, decoration: const InputDecoration(border: OutlineInputBorder(), isDense: true),
          onChanged: (v) => values[id] = v, onSubmitted: (_) => emit(id, 'change'));
      case 'checkbox':
      case 'switch':
        final on = values[id] == 'true';
        void change(bool? v) { setState(() => values[id] = (v ?? false).toString()); emit(id, 'change'); }
        return Row(children: [
          w['type'] == 'switch' ? Switch(value: on, onChanged: change) : Checkbox(value: on, onChanged: change),
          Expanded(child: Text((w['text'] ?? '').toString(), style: textStyle)),
        ]);
      case 'radio':
        return ListView(children: [
          Text((w['text'] ?? '').toString(), style: textStyle),
          for (final o in (w['options'] as List? ?? const []))
            ListTile(dense: true, title: Text(o.toString()),
              leading: Icon(text == o.toString() ? Icons.radio_button_checked : Icons.radio_button_off),
              onTap: () { setState(() => values[id] = o.toString()); emit(id, 'change'); }),
        ]);
      case 'datepicker':
        return OutlinedButton.icon(
          icon: const Icon(Icons.calendar_today),
          label: Text(text.isEmpty ? (w['text'] ?? 'Date').toString() : text),
          onPressed: () async {
            final picked = await showDatePicker(context: context, initialDate: DateTime.tryParse(text) ?? DateTime.now(), firstDate: DateTime(1900), lastDate: DateTime(2200));
            if (picked == null || !mounted) return;
            setState(() => values[id] = picked.toIso8601String().substring(0, 10));
            emit(id, 'change');
          });
      case 'kpi':
        return Container(decoration: decoration, padding: const EdgeInsets.all(10), child: FittedBox(alignment: Alignment.centerLeft, fit: BoxFit.scaleDown,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text((w['text'] ?? '').toString(), style: textStyle),
            Text((w['kpiValue'] ?? 0).toString() + ' ' + (w['kpiUnit'] ?? '').toString(), style: textStyle.copyWith(fontSize: 28, fontWeight: FontWeight.bold)),
          ])));
      case 'table':
      case 'datatable':
        final header = w['header'] as List? ?? const [];
        if (header.isEmpty) return Container(decoration: decoration, alignment: Alignment.center, child: Text(text, style: textStyle));
        return Container(decoration: decoration, child: SingleChildScrollView(child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: DataTable(
          columns: [for (final h in header) DataColumn(label: Text(h.toString()))],
          rows: [for (final r in (w['cells'] as List? ?? const [])) DataRow(cells: [for (final c in r as List) DataCell(Text(c.toString()))])]))));
      case 'chart':
        final data = [for (final v in (w['chartValues'] as List? ?? const [])) number(v)];
        final labels = [for (final l in (w['chartLabels'] as List? ?? const [])) l.toString()];
        return Container(decoration: decoration, padding: const EdgeInsets.all(10), child: Column(children: [
          Text((w['text'] ?? '').toString(), style: textStyle),
          Expanded(child: CustomPaint(size: Size.infinite, painter: ChartPainter((w['chartKind'] ?? 'bar').toString(), data))),
          Text(labels.join('  ·  '), maxLines: 1, overflow: TextOverflow.ellipsis),
        ]));
      case 'slider':
        final current = (double.tryParse(text) ?? 0).clamp(0, 100).toDouble();
        return Slider(value: current, max: 100, onChanged: (v) => setState(() => values[id] = v.round().toString()), onChangeEnd: (_) => emit(id, 'change'));
      case 'dropdown':
      case 'select':
        final options = <String>{for (final o in (w['options'] as List? ?? const [])) o.toString()}.toList();
        return DropdownButton<String>(isExpanded: true, value: options.contains(text) ? text : null,
          items: [for (final o in options) DropdownMenuItem(value: o, child: Text(o))],
          onChanged: (v) { setState(() => values[id] = v ?? ''); emit(id, 'change'); });
      case 'camera':
      case 'qrscanner':
        return Container(decoration: decoration, child: Column(children: [
          Expanded(child: picture(w['image'])),
          if (w['type'] == 'qrscanner') SelectableText(text),
          button(w['type'] == 'camera' ? 'Prendre une photo' : 'Lire un QR code', () => emit(id, 'capture')),
        ]));
      case 'audiorecorder':
        return Container(decoration: decoration, child: Wrap(alignment: WrapAlignment.center, children: [
          button(w['recording'] == true ? 'Arrêter' : 'Enregistrer', () => emit(id, 'record')),
          if (text.isNotEmpty) button('Écouter', () => emit(id, 'open')),
        ]));
      case 'video':
        return Container(decoration: decoration, child: Center(child: button('Lire la vidéo', () => emit(id, 'open'))));
      case 'pdfreader':
        final controller = inputs.putIfAbsent(id, () => TextEditingController(text: text));
        return Container(decoration: decoration, child: Column(children: [
          TextField(controller: controller, decoration: const InputDecoration(hintText: 'Chemin du fichier PDF', isDense: true),
            onChanged: (v) => values[id] = v, onSubmitted: (_) => emit(id, 'change')),
          Expanded(child: picture(w['image'])),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            button('Précédent', () => emit(id, 'previous')),
            Text(((w['page'] ?? 0) + 1).toString() + ' / ' + (w['pages'] ?? 0).toString()),
            button('Suivant', () => emit(id, 'next')),
          ]),
        ]));
      case 'drawing':
        final strokes = text.startsWith('[') ? jsonDecode(text) as List : <dynamic>[];
        return Container(decoration: BoxDecoration(color: Colors.white, border: Border.all(color: Colors.grey)), child: ClipRect(child: Stack(children: [
          Positioned.fill(child: GestureDetector(
            onPanStart: (d) => setState(() => stroke = [d.localPosition]),
            onPanUpdate: (d) => setState(() => stroke = [...stroke, d.localPosition]),
            onPanEnd: (_) {
              setState(() { values[id] = jsonEncode([...strokes, [for (final p in stroke) [p.dx.round(), p.dy.round()]]]); stroke = []; });
              emit(id, 'change');
            },
            child: CustomPaint(painter: StrokePainter(strokes, stroke)))),
          Positioned(right: 0, top: 0, child: button('Effacer', () { setState(() => values[id] = ''); emit(id, 'change'); })),
        ])));
      case 'gamecanvas':
        return Focus(autofocus: true, onKeyEvent: (node, event) {
          if (event is! KeyDownEvent) return KeyEventResult.ignored;
          values[id] = event.logicalKey.keyLabel;
          emit(id, 'key');
          return KeyEventResult.handled;
        }, child: Builder(builder: (context) => GestureDetector(
          onTapDown: (d) { Focus.of(context).requestFocus(); emit(id, 'click'); },
          child: Container(decoration: decoration, child: ClipRect(child: CustomPaint(size: Size.infinite, painter: ShapePainter(w['shapes'] as List? ?? const [])))))));
      case 'image':
        final source = (w['src'] ?? w['imageSource'] ?? text).toString();
        final comma = source.indexOf(',');
        return source.startsWith('data:image/') ? Image.memory(base64Decode(source.substring(comma + 1)), fit: BoxFit.contain) : const Icon(Icons.image);
      case 'panel':
        final direction = w['panelScroll'];
        if (direction == null) return DecoratedBox(decoration: decoration, child: Center(child: Text(text, style: textStyle)));
        final children = [for (final c in all) if (c['parent'] == id) c as Map<String, dynamic>];
        var width = number(w['width']);
        var height = number(w['height']);
        for (final c in children) {
          final right = number(c['x']) - number(w['x']) + number(c['width']);
          final bottom = number(c['y']) - number(w['y']) + number(c['height']);
          if (direction != 'vertical' && right > width) width = right;
          if (direction != 'horizontal' && bottom > height) height = bottom;
        }
        Widget content = SizedBox(width: width, height: height, child: Stack(children: [for (final c in children) place(c, all, number(w['x']), number(w['y']))]));
        if (direction != 'vertical') content = SingleChildScrollView(scrollDirection: Axis.horizontal, child: content);
        if (direction != 'horizontal') content = SingleChildScrollView(child: content);
        return DecoratedBox(decoration: decoration, child: content);
      default:
        return Container(decoration: decoration, alignment: Alignment.centerLeft, child: Text(text, style: textStyle));
    }
  }

  Widget place(Map<String, dynamic> w, List<dynamic> all, double left, double top) => Positioned(
    key: ValueKey(w['id']), left: number(w['x']) - left, top: number(w['y']) - top,
    width: number(w['width']), height: number(w['height']), child: component(w, all));

  @override
  Widget build(BuildContext context) {
    final state = ui;
    if (state == null) return Scaffold(body: Center(child: failure.isEmpty ? const CircularProgressIndicator() : Text(failure)));
    final canvas = state['canvas'] as Map;
    final all = state['widgets'] as List;
    return Scaffold(
      backgroundColor: color(canvas['background'], Colors.white),
      body: Column(children: [
        Expanded(child: LayoutBuilder(builder: (context, box) {
          final designWidth = number(canvas['width'], 800);
          if (!berkiosNeedsAdaptation(designWidth, box.maxWidth)) {
            return Center(child: FittedBox(fit: BoxFit.scaleDown, child: SizedBox(width: designWidth, height: number(canvas['height'], 600),
              child: Stack(children: [for (final w in all) if (w['parent'] == null) place(w as Map<String, dynamic>, all, 0, 0)]))));
          }
          // Mobile / tablette : les composants sont réorganisés et la page défile.
          final sideways = {for (final w in all) if (w['panelScroll'] == 'horizontal') w['id']};
          final flat = <Map<String, dynamic>>[
            for (final w in all)
              if (!sideways.contains(w['parent']))
                (w['panelScroll'] == 'horizontal' ? w as Map<String, dynamic> : (Map<String, dynamic>.from(w as Map)..remove('panelScroll'))),
          ];
          final plan = berkiosAdaptLayout(flat, designWidth, box.maxWidth, box.maxHeight);
          return SingleChildScrollView(child: SizedBox(width: box.maxWidth, height: plan.height, child: Stack(children: [
            for (final w in flat)
              Positioned.fromRect(key: ValueKey(w['id']), rect: plan.rects[w['id'].toString()]!, child: component(w, all)),
          ])));
        })),
        if (failure.isNotEmpty) Container(width: double.infinity, color: Colors.red.shade100, padding: const EdgeInsets.all(8), child: Text(failure)),
      ]),
    );
  }
}

class ChartPainter extends CustomPainter {
  ChartPainter(this.kind, this.data);
  final String kind;
  final List<double> data;

  @override
  void paint(Canvas canvas, Size size) {
    if (data.isEmpty) return;
    var top = 0.0;
    var total = 0.0;
    for (final v in data) {
      if (v > top) top = v;
      if (v > 0) total += v;
    }
    if (top <= 0) return;
    final paint = Paint()..color = Colors.blue..strokeWidth = 3;
    final step = size.width / data.length;
    double y(int i) => size.height * (1 - (data[i] < 0 ? 0 : data[i]) / top);
    var start = -1.5708;
    for (var i = 0; i < data.length; i++) {
      if (kind == 'pie') {
        final sweep = (data[i] < 0 ? 0 : data[i]) / total * 6.28319;
        final side = size.shortestSide;
        paint.color = Colors.primaries[i % Colors.primaries.length];
        canvas.drawArc(Rect.fromCenter(center: size.center(Offset.zero), width: side, height: side), start, sweep, true, paint);
        start += sweep;
      } else if (kind == 'line') {
        final point = Offset(step * (i + 0.5), y(i));
        canvas.drawCircle(point, 4, paint);
        if (i > 0) canvas.drawLine(Offset(step * (i - 0.5), y(i - 1)), point, paint);
      } else {
        canvas.drawRect(Rect.fromLTRB(step * i + 4, y(i), step * (i + 1) - 4, size.height), paint);
      }
    }
  }

  @override
  bool shouldRepaint(ChartPainter old) => true;
}

class StrokePainter extends CustomPainter {
  StrokePainter(this.strokes, this.current);
  final List<dynamic> strokes;
  final List<Offset> current;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = Colors.black..strokeWidth = 3..strokeCap = StrokeCap.round;
    final all = [for (final s in strokes) [for (final p in s as List) Offset((p[0] as num).toDouble(), (p[1] as num).toDouble())], current];
    for (final line in all) {
      for (var i = 1; i < line.length; i++) {
        canvas.drawLine(line[i - 1], line[i], paint);
      }
    }
  }

  @override
  bool shouldRepaint(StrokePainter old) => true;
}

class ShapePainter extends CustomPainter {
  ShapePainter(this.shapes);
  final List<dynamic> shapes;

  @override
  void paint(Canvas canvas, Size size) {
    double n(dynamic v) => v is num ? v.toDouble() : 0;
    for (final s in shapes) {
      final hex = int.tryParse((s['color'] ?? '').toString().replaceFirst('#', ''), radix: 16);
      final paint = Paint()..color = Color(0xFF000000 | (hex ?? 0));
      if (s['type'] == 'circle') {
        canvas.drawCircle(Offset(n(s['x']), n(s['y'])), n(s['r']), paint);
      } else if (s['type'] == 'text') {
        final painter = TextPainter(textDirection: TextDirection.ltr, text: TextSpan(text: (s['text'] ?? '').toString(), style: TextStyle(color: paint.color, fontSize: 16)))..layout();
        painter.paint(canvas, Offset(n(s['x']), n(s['y'])));
      } else {
        canvas.drawRect(Rect.fromLTWH(n(s['x']), n(s['y']), n(s['w']), n(s['h'])), paint);
      }
    }
  }

  @override
  bool shouldRepaint(ShapePainter old) => true;
}
