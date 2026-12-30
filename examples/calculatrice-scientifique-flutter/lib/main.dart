import 'dart:math' as math;
import 'package:flutter/material.dart';

void main() => runApp(const CalculatorApp());

class CalculatorApp extends StatelessWidget {
  const CalculatorApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Calculatrice scientifique',
    theme: ThemeData(useMaterial3: true, colorSchemeSeed: const Color(0xFF4F46E5), brightness: Brightness.light),
    darkTheme: ThemeData(useMaterial3: true, colorSchemeSeed: const Color(0xFF818CF8), brightness: Brightness.dark),
    home: const CalculatorPage(),
  );
}

class CalculatorPage extends StatefulWidget {
  const CalculatorPage({super.key});
  @override
  State<CalculatorPage> createState() => _CalculatorPageState();
}

class _CalculatorPageState extends State<CalculatorPage> {
  String expression = '';
  String result = '0';
  String? error;
  bool degrees = true;
  final controller = TextEditingController();

  void press(String key) {
    setState(() {
      error = null;
      if (key == 'AC') { expression = ''; result = '0'; }
      else if (key == '⌫') { if (expression.isNotEmpty) expression = expression.substring(0, expression.length - 1); _preview(); }
      else if (key == '=') { _calculate(); }
      else {
        expression += key;
        _preview();
      }
      controller.value = TextEditingValue(text: expression, selection: TextSelection.collapsed(offset: expression.length));
    });
  }

  void _preview() {
    if (expression.trim().isEmpty) { result = '0'; return; }
    try { result = _format(ExpressionParser(expression, degrees: degrees).parse(allowIncomplete: true)); }
    catch (_) { /* Keep last valid result while the user types an incomplete expression. */ }
  }
  void _calculate() {
    try { result = _format(ExpressionParser(expression, degrees: degrees).parse()); expression = result; }
    catch (e) { error = e.toString().replaceFirst('FormatException: ', ''); }
  }
  String _format(double n) {
    if (!n.isFinite) throw const FormatException('Résultat non défini');
    if (n.abs() < 1e-12) n = 0;
    if (n == n.roundToDouble() && n.abs() < 1e15) return n.toInt().toString();
    return n.toStringAsPrecision(12).replaceAll(RegExp(r'0+$'), '').replaceAll(RegExp(r'\.$'), '');
  }

  static const keys = <List<String>>[
    ['AC', '⌫', '(', ')', '%', '÷'],
    ['sin(', 'cos(', 'tan(', '√(', 'xʸ', '×'],
    ['7', '8', '9', 'log(', 'ln(', '−'],
    ['4', '5', '6', 'π', 'e', '+'],
    ['1', '2', '3', '00', '.', '−'],
    ['0', 'EXP', 'mod', 'ANS', '=', '+'],
  ];
  String token(String key) => switch (key) {
    '÷' => '/', '×' => '*', '−' => '-', 'xʸ' => '^', '√(' => 'sqrt(', 'π' => 'pi', 'EXP' => 'e', 'mod' => '%', 'ANS' => result,
    _ => key,
  };
  @override
  void dispose() { controller.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Calculatrice scientifique'), actions: [
        Row(children: [const Text('RAD'), Switch(value: degrees, onChanged: (v) { setState(() { degrees = v; _preview(); }); }), const Text('DEG  ')]),
      ]),
      body: Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 650), child: Padding(
        padding: const EdgeInsets.all(16), child: Column(children: [
          Card(color: cs.surfaceContainerHighest, child: Padding(padding: const EdgeInsets.all(18), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            TextField(controller: controller, onChanged: (v) { setState(() { expression = v; error = null; _preview(); }); }, maxLines: 2, decoration: const InputDecoration(labelText: 'Expression', border: InputBorder.none, hintText: 'Saisissez une expression…'), style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 10),
            Text(error ?? result, textAlign: TextAlign.end, style: Theme.of(context).textTheme.headlineMedium?.copyWith(color: error == null ? cs.primary : cs.error, fontWeight: FontWeight.bold), maxLines: 2, overflow: TextOverflow.ellipsis),
          ]))),
          const SizedBox(height: 12),
          Expanded(child: LayoutBuilder(builder: (context, constraints) => GridView.count(
            crossAxisCount: 6, mainAxisSpacing: 8, crossAxisSpacing: 8, childAspectRatio: constraints.maxWidth / 6 / 58,
            children: [for (final row in keys) for (final key in row) _keyButton(key, cs)],
          ))),
          const SizedBox(height: 8),
          Text('Priorité opératoire • parenthèses • calcul sans eval()', style: Theme.of(context).textTheme.bodySmall),
        ]),
      ))),
    );
  }
  Widget _keyButton(String key, ColorScheme cs) {
    final special = ['AC', '⌫', '=', '+', '−', '×', '÷', 'xʸ'].contains(key);
    return FilledButton.tonal(
      style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 2), backgroundColor: key == '=' ? cs.primary : null, foregroundColor: key == '=' ? cs.onPrimary : null),
      onPressed: () {
        if (key == 'EXP') { press('e'); return; }
        if (key == 'mod') { press('%'); return; }
        if (key == 'ANS') { press(result); return; }
        if (key == 'xʸ') { press('^'); return; }
        press(token(key));
      }, child: FittedBox(child: Text(key, style: TextStyle(fontSize: special ? 18 : 16, fontWeight: special ? FontWeight.w700 : FontWeight.w500))),
    );
  }
}

class ExpressionParser {
  ExpressionParser(this.source, {required this.degrees});
  final String source;
  final bool degrees;
  late List<String> t;
  int i = 0;
  double parse({bool allowIncomplete = false}) {
    t = RegExp(r'(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z]+|[()+\-*/%^]').allMatches(source.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-')).map((m) => m.group(0)!).toList();
    final compact = source.replaceAll(RegExp(r'\s+'), '').replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-');
    if (t.join() != compact) throw const FormatException('Caractère non reconnu');
    if (t.isEmpty) return 0;
    final v = _add();
    if (i < t.length) throw FormatException('Élément inattendu : ${t[i]}');
    if (!allowIncomplete && source.trim().isNotEmpty && RegExp(r'[+\-*/%^.(]$').hasMatch(source.trim())) throw const FormatException('Expression incomplète');
    if (!v.isFinite) throw const FormatException('Résultat non défini');
    return v;
  }
  String peek() => i < t.length ? t[i] : '';
  String take() => i < t.length ? t[i++] : '';
  double _add() { var n = _mul(); while (peek() == '+' || peek() == '-') { final op = take(); final r = _mul(); n = op == '+' ? n + r : n - r; } return n; }
  double _mul() { var n = _power(); while (['*', '/', '%'].contains(peek())) { final op = take(); final r = _power(); if ((op == '/' || op == '%') && r == 0) throw const FormatException('Division par zéro'); n = op == '*' ? n * r : op == '/' ? n / r : n % r; } return n; }
  double _power() { var n = _unary(); if (peek() == '^') { take(); n = math.pow(n, _power()).toDouble(); } return n; }
  double _unary() { if (peek() == '+') { take(); return _unary(); } if (peek() == '-') { take(); return -_unary(); } return _primary(); }
  double _primary() {
    final x = take();
    if (x.isEmpty) throw const FormatException('Nombre attendu');
    if (x == '(') { final n = _add(); if (take() != ')') throw const FormatException('Parenthèse fermante manquante'); return n; }
    final n = double.tryParse(x); if (n != null) return n;
    if (x == 'pi') return math.pi; if (x == 'e') return math.e;
    if (['sin', 'cos', 'tan', 'sqrt', 'log', 'ln', 'abs'].contains(x)) {
      if (take() != '(') throw FormatException('Parenthèse attendue après $x');
      final a = _add(); if (take() != ')') throw const FormatException('Parenthèse fermante manquante');
      final angle = degrees ? a * math.pi / 180 : a;
      return switch (x) { 'sin' => math.sin(angle), 'cos' => math.cos(angle), 'tan' => math.tan(angle), 'sqrt' when a >= 0 => math.sqrt(a), 'log' when a > 0 => math.log(a) / math.ln10, 'ln' when a > 0 => math.log(a), 'abs' => a.abs(), _ => throw FormatException('Argument hors domaine pour $x') };
    }
    throw FormatException('Fonction ou valeur inconnue : $x');
  }
}
