// Rendu minimal (étape 1) : label, button, input, panel en disposition absolue, mis à l'échelle pour tenir dans la zone.
// Les autres types affichent un repère explicite « non pris en charge » : jamais d'échec silencieux.
// Le moteur responsive et les ~200 composants viendront ensuite, à partir du _buildWidget du générateur.
import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:printing/printing.dart';

import 'protocol.dart';
import 'session.dart';
import 'berkios_adaptator.dart';

/// Callback hôte pour exécuter une action RunApp via Cloud ou FFI natif.
typedef RunAppActionHandler = Future<void> Function(
  Map<String, dynamic> action,
  Map<String, dynamic> context,
);

Color brpColor(Object? v, Color fallback) {
  if (v is! String) return fallback;
  final s = v.trim().toLowerCase();
  if (s == 'transparent') return Colors.transparent;
  final hex = s.startsWith('#') ? s.substring(1) : s;
  final n = int.tryParse(hex, radix: 16);
  if (n == null) return fallback;
  if (hex.length == 6) return Color(0xFF000000 | n);
  if (hex.length == 8) return Color(n);
  return fallback;
}

double _num(Object? v, double fallback) => v is num ? v.toDouble() : fallback;

/// Nom de touche au format de `KeyboardEvent.key` (celui que comprend « quand touche … » côté moteur), ou null.
String? brpKeyName(LogicalKeyboardKey k) {
  if (k == LogicalKeyboardKey.space) return ' ';
  if (k == LogicalKeyboardKey.arrowUp) return 'ArrowUp';
  if (k == LogicalKeyboardKey.arrowDown) return 'ArrowDown';
  if (k == LogicalKeyboardKey.arrowLeft) return 'ArrowLeft';
  if (k == LogicalKeyboardKey.arrowRight) return 'ArrowRight';
  if (k == LogicalKeyboardKey.enter) return 'Enter';
  if (k == LogicalKeyboardKey.escape) return 'Escape';
  if (k == LogicalKeyboardKey.tab) return 'Tab';
  if (k == LogicalKeyboardKey.delete) return 'Delete';
  if (k == LogicalKeyboardKey.backspace) return 'Backspace';
  final label = k.keyLabel;
  return label.length == 1 ? label.toLowerCase() : null;
}

/// Affiche la pile d'interfaces d'une session (page + modales) et exécute les commandes `toast`.
/// Doit être placé sous un Scaffold (pour les SnackBar).
class BerkiosRuntimeView extends StatefulWidget {
  const BerkiosRuntimeView({super.key, required this.session, this.onRunAppAction});
  final BrpSession session;
  final RunAppActionHandler? onRunAppAction;

  @override
  State<BerkiosRuntimeView> createState() => _BerkiosRuntimeViewState();
}

class _BerkiosRuntimeViewState extends State<BerkiosRuntimeView> {
  StreamSubscription<BrpCmd>? _sub;

  @override
  void initState() {
    super.initState();
    final services = widget.session.services;
    services.putIfAbsent('presse-papiers.copier', () => (args) async {
          await Clipboard.setData(ClipboardData(text: '${args['text'] ?? ''}'));
          return true;
        });
    // PDF (commande « pdf » de la bibliothèque pdfLab) : le moteur envoie le document en base64 ; le paquet `printing`
    // fournit l'aperçu avec impression / enregistrement / partage sur toutes les plateformes.
    Future<dynamic> pdfOut(Map<String, dynamic> args, Future<void> Function(Uint8List bytes, String name) action) async {
      final bytes = base64Decode('${args['base64'] ?? ''}');
      await action(bytes, '${args['filename'] ?? 'document.pdf'}');
      return true;
    }
    services.putIfAbsent('pdf.apercu', () => (args) => pdfOut(args, (b, n) => Printing.layoutPdf(onLayout: (_) async => b, name: n)));
    services.putIfAbsent('pdf.imprimer', () => (args) => pdfOut(args, (b, n) => Printing.layoutPdf(onLayout: (_) async => b, name: n)));
    services.putIfAbsent('pdf.telecharger', () => (args) => pdfOut(args, (b, n) => Printing.sharePdf(bytes: b, filename: n)));
    services.putIfAbsent('dialogue.confirmer', () => (args) => _confirm('${args['question'] ?? ''}'));
    services.putIfAbsent('dialogue.demander', () => (args) => _ask('${args['question'] ?? ''}', args['defaultValue']?.toString()));
    services.putIfAbsent('dialogue.message', () => (args) async {
          await _confirm('${args['message'] ?? args['text'] ?? ''}', title: args['title']?.toString(), cancelable: false);
          return {'action': 'ok'};
        });
    _sub = widget.session.commands.listen((cmd) {
      if (!mounted) return;
      if (cmd.name == 'toast') {
        final isError = cmd.args['kind'] == 'error';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text('${cmd.args['text'] ?? ''}'),
          backgroundColor: isError ? const Color(0xFFB91C1C) : null,
        ));
      } else if (cmd.name == 'beep') {
        SystemSound.play(SystemSoundType.alert);
      }
    });
  }

  Future<bool> _confirm(String question, {String? title, bool cancelable = true}) async {
    final r = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: title == null ? null : Text(title),
        content: Text(question),
        actions: [
          if (cancelable) TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Non')),
          TextButton(onPressed: () => Navigator.of(ctx).pop(true), child: Text(cancelable ? 'Oui' : 'OK')),
        ],
      ),
    );
    return r ?? false;
  }

  Future<String?> _ask(String question, String? initial) async {
    final controller = TextEditingController(text: initial ?? '');
    final r = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        content: Column(mainAxisSize: MainAxisSize.min, children: [Text(question), TextField(controller: controller, autofocus: true)]),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('Annuler')),
          TextButton(onPressed: () => Navigator.of(ctx).pop(controller.text), child: const Text('OK')),
        ],
      ),
    );
    controller.dispose();
    return r;
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.session,
      builder: (context, _) {
        final s = widget.session;
        if (s.stack.isEmpty) {
          return Center(child: Text(s.lastError ?? (s.closed ? 'Moteur arrêté.' : 'Connexion au moteur…')));
        }
        return Focus(
          autofocus: true,
          onKeyEvent: (node, event) {
            // Les frappes dans un champ de saisie ne sont pas des touches de jeu/commande.
            if (FocusManager.instance.primaryFocus?.context?.widget is EditableText) return KeyEventResult.ignored;
            final name = brpKeyName(event.logicalKey);
            if (name != null && s.stack.isNotEmpty) {
              final iface = s.stack.last;
              if (event is KeyDownEvent) s.sendEvent(iface, r'$iface', 'key', value: name);
              if (event is KeyUpEvent) s.sendEvent(iface, r'$iface', 'keyup', value: name);
            }
            return KeyEventResult.ignored;
          },
          child: Stack(children: [
          BerkiosInterfaceView(session: s, interfaceId: s.stack.first, onRunAppAction: widget.onRunAppAction),
          for (final id in s.stack.skip(1)) ...[
            const ModalBarrier(color: Color(0x66000000), dismissible: false),
            Center(child: Material(elevation: 8, child: BerkiosInterfaceView(session: s, interfaceId: id, scaleToFit: false, onRunAppAction: widget.onRunAppAction))),
          ],
        ]));
      },
    );
  }
}

class BerkiosInterfaceView extends StatelessWidget {
  const BerkiosInterfaceView({super.key, required this.session, required this.interfaceId, this.scaleToFit = true, this.onRunAppAction});
  final BrpSession session;
  final String interfaceId;
  final bool scaleToFit;
  final RunAppActionHandler? onRunAppAction;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: session.tree,
      builder: (context, _) {
        final iface = session.tree.interfaceOf(interfaceId);
        if (iface == null) return Center(child: Text('Interface introuvable : $interfaceId'));
        final canvas = (iface['canvas'] as Map?) ?? const {};
        final cw = _num(canvas['width'], 800);
        final ch = _num(canvas['height'], 600);
        final stack = SizedBox(
          width: cw,
          height: ch,
          child: ColoredBox(
            color: brpColor(canvas['background'], Colors.white),
            child: Stack(children: [
              for (final w in session.tree.widgets(interfaceId) ?? const <Map<String, dynamic>>[])
                if (w['visible'] != false)
                  Positioned(
                    key: ValueKey('$interfaceId/${w['id']}'),
                    left: _num(w['x'], 0),
                    top: _num(w['y'], 0),
                    width: _num(w['width'], 120),
                    height: _num(w['height'], 40),
                    child: _buildNode(interfaceId, w),
                  ),
            ]),
          ),
        );
        if (!scaleToFit) return stack;
        return LayoutBuilder(builder: (context, box) {
          if (!berkiosNeedsAdaptation(cw, box.maxWidth)) return FittedBox(fit: BoxFit.contain, alignment: Alignment.topLeft, child: stack);
          // Mobile / tablette : les composants sont réorganisés et la page défile.
          final shown = <Map<String, dynamic>>[
            for (final w in session.tree.widgets(interfaceId) ?? const <Map<String, dynamic>>[])
              if (w['visible'] != false) w,
          ];
          final plan = berkiosAdaptLayout(shown, cw, box.maxWidth, box.maxHeight);
          return ColoredBox(
            color: brpColor(canvas['background'], Colors.white),
            child: SingleChildScrollView(child: SizedBox(width: box.maxWidth, height: plan.height, child: Stack(children: [
              for (final w in shown)
                Positioned.fromRect(key: ValueKey('$interfaceId/${w['id']}'), rect: plan.rects[w['id'].toString()]!, child: _buildNode(interfaceId, w)),
            ]))),
          );
        });
      },
    );
  }

  Widget _buildNode(String iface, Map<String, dynamic> w) {
    final style = (w['style'] as Map?) ?? const {};
    final fg = brpColor(style['color'], const Color(0xFF111827));
    final bg = brpColor(style['background'], Colors.transparent);
    final radius = _num(style['radius'], 0);
    final borderW = _num(style['borderWidth'], 0);
    final border = borderW > 0 ? Border.all(color: brpColor(style['borderColor'], const Color(0xFFCBD5E1)), width: borderW) : null;
    final deco = BoxDecoration(color: bg, borderRadius: BorderRadius.circular(radius), border: border);
    final textStyle = TextStyle(color: fg, fontSize: _num(style['fontSize'], 14), fontWeight: style['fontWeight'] == 'bold' ? FontWeight.bold : FontWeight.normal);
    final align = switch (style['align']) { 'center' => TextAlign.center, 'right' => TextAlign.right, _ => TextAlign.left };
    final text = (w['text'] ?? '').toString();
    final id = w['id'].toString();

    switch (w['type']) {
      case 'label':
        return DecoratedBox(decoration: deco, child: Align(alignment: Alignment.centerLeft, child: Text(text, textAlign: align, style: textStyle)));
      case 'button':
        return DecoratedBox(
          decoration: deco,
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              borderRadius: BorderRadius.circular(radius),
              onTap: w['enabled'] == false ? null : () {
                final action = w['runtimeAction'];
                if (action is Map && onRunAppAction != null) {
                  unawaited(onRunAppAction!(Map<String, dynamic>.from(action), {
                    'interface': iface, 'widget': id, 'trigger': 'click',
                    'controls': {id: {'value': w['value']}},
                  }));
                } else {
                  session.sendEvent(iface, id, 'click');
                }
              },
              child: Center(child: Text(text, textAlign: TextAlign.center, style: textStyle)),
            ),
          ),
        );
      case 'input':
        // Dans les projets existants, `text` d'un champ sert d'invite (« Identifiant ») : affiché comme indication.
        return _BrpInput(
          deco: deco,
          hint: text,
          value: w['value']?.toString(),
          enabled: w['enabled'] != false,
          style: textStyle,
          onChanged: (v) {
            session.tree.setLocal(iface, id, 'value', v);
            final runtimeEvents = (w['runtimeEvents'] as List?) ?? const [];
            Map? runtimeEvent;
            for (final candidate in runtimeEvents) {
              if (candidate is! Map) continue;
              final trigger = '${candidate['trigger'] ?? ''}'.toLowerCase();
              if (trigger == 'change' || trigger == 'ui.change' || trigger.endsWith('.change')) {
                runtimeEvent = candidate;
                break;
              }
            }
            if (runtimeEvent != null && onRunAppAction != null) {
              unawaited(onRunAppAction!({
                'engine': 'berkios-excel-runtime',
                'type': 'macro',
                'entry': runtimeEvent['entry'],
              }, {
                'interface': iface, 'widget': id, 'trigger': 'change',
                'controls': {id: {'value': v}},
              }));
            } else {
              session.sendEvent(iface, id, 'change', value: v);
            }
          },
        );
      case 'panel':
        return DecoratedBox(decoration: deco);
      default:
        return DecoratedBox(
          decoration: BoxDecoration(border: Border.all(color: const Color(0xFFF59E0B)), color: const Color(0x14F59E0B)),
          child: Center(child: Text('« ${w['type']} » non pris en charge (berkios_client 0.1)', textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, color: Color(0xFF92400E)))),
        );
    }
  }
}

class _BrpInput extends StatefulWidget {
  const _BrpInput({required this.deco, required this.hint, required this.value, required this.enabled, required this.style, required this.onChanged});
  final BoxDecoration deco;
  final String hint;
  final String? value;
  final bool enabled;
  final TextStyle style;
  final ValueChanged<String> onChanged;

  @override
  State<_BrpInput> createState() => _BrpInputState();
}

class _BrpInputState extends State<_BrpInput> {
  late final TextEditingController _controller = TextEditingController(text: widget.value ?? '');

  @override
  void didUpdateWidget(_BrpInput old) {
    super.didUpdateWidget(old);
    // Le moteur a écrit une nouvelle valeur (« valeur "champ" "…" ») : on l'affiche si elle diffère de la saisie.
    final v = widget.value;
    if (v != null && v != old.value && v != _controller.text) _controller.text = v;
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: widget.deco,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10),
        child: TextField(
          controller: _controller,
          enabled: widget.enabled,
          style: widget.style,
          onChanged: widget.onChanged,
          decoration: InputDecoration(border: InputBorder.none, hintText: widget.hint, hintStyle: widget.style.copyWith(color: widget.style.color?.withOpacity(0.6))),
        ),
      ),
    );
  }
}
