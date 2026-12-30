import 'dart:convert';
import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

/// Commande « pdf » de BERKIOS CODE pour Flutter : mêmes verbes que pdfLab (studio), construits avec package:pdf.
/// Sorties (impression, partage, enregistrement) fournies par l’hôte : l’application générée les branche sur package:printing.
typedef BerkiosPdfSink = Future<void> Function(Uint8List bytes, String fileName);

class BerkiosPdfError implements Exception {
  BerkiosPdfError(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Montant à la française : « 1 250 » ou « 1 250,50 » (décimales seulement si nécessaires). Même règle que pdfLab.
String berkiosFormatAmount(num value) {
  final v = (value * 100).round() / 100;
  final neg = v < 0;
  final abs = v.abs();
  final whole = abs.floor();
  final cents = ((abs - whole) * 100).round();
  final digits = whole.toString();
  final out = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) out.write(' ');
    out.write(digits[i]);
  }
  return (neg ? '-' : '') + out.toString() + (cents > 0 ? ',' + cents.toString().padLeft(2, '0') : '');
}

double? _number(dynamic v) {
  if (v is num) return v.toDouble();
  final cleaned = v.toString().replaceAll(RegExp(r'\s'), '').replaceAll(',', '.').replaceAll(RegExp(r'[^0-9.\-]'), '');
  return double.tryParse(cleaned);
}

/// « Clé;Valeur|… » (ou JSON, ou lignes) → lignes de cellules.
List<List<String>> berkiosParseTableText(String text) {
  final s = text.trim();
  if (s.isEmpty) return <List<String>>[];
  if (s.startsWith('[')) {
    try {
      final v = jsonDecode(s);
      if (v is List) {
        return v.map<List<String>>((r) => (r is List ? r : (r is Map ? r.values.toList() : [r])).map((c) => c == null ? '' : c.toString()).toList()).toList();
      }
    } catch (_) {/* texte simple */}
  }
  final lines = s.split(RegExp(r'\r?\n|\|')).map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
  final sep = lines.any((l) => l.contains(';')) ? ';' : (lines.any((l) => l.contains('\t')) ? '\t' : ',');
  return lines.map((l) => l.split(sep).map((c) => c.trim()).toList()).toList();
}

class BerkiosReceiptLine {
  BerkiosReceiptLine(this.label, this.qty, this.unit) : total = ((qty * unit) * 100).round() / 100;
  final String label;
  final double qty;
  final double unit;
  final double total;
}

/// « Désignation;Qté;Prix|… » (Qté facultative = 1) → lignes et total.
({List<BerkiosReceiptLine> items, double total}) berkiosParseReceiptLines(String text) {
  final rows = berkiosParseTableText(text).where((r) => r.isNotEmpty && r[0].trim().isNotEmpty).toList();
  final items = <BerkiosReceiptLine>[];
  for (final r in rows) {
    final label = r[0].trim();
    final hasQty = r.length >= 3;
    final qty = hasQty ? _number(r[1]) : 1.0;
    final unit = _number(hasQty ? r[2] : (r.length > 1 ? r[1] : ''));
    if (qty == null || unit == null) throw BerkiosPdfError('Reçu : quantité ou prix invalide sur la ligne « ' + label + ' ».');
    items.add(BerkiosReceiptLine(label, qty, unit));
  }
  final sum = items.fold<double>(0, (a, i) => a + i.total);
  return (items: items, total: (sum * 100).round() / 100);
}

const List<String> _frMonths = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

class BerkiosPdfSession {
  BerkiosPdfSession({this.onPrint, this.onShare, this.onSave, DateTime Function()? clock}) : _clock = clock ?? DateTime.now {
    reset();
  }

  final BerkiosPdfSink? onPrint;
  final BerkiosPdfSink? onShare;
  final BerkiosPdfSink? onSave;
  final DateTime Function() _clock;

  late Map<String, dynamic> spec;
  late List<Map<String, dynamic>> blocks;
  String fileName = 'document.pdf';
  Uint8List? _bytes;
  int _pages = 0;

  static const Map<String, String> _aliases = {
    'nouveau': 'new', 'new': 'new', 'reset': 'new',
    'titre': 'title', 'title': 'title',
    'sous-titre': 'subtitle', 'soustitre': 'subtitle', 'subtitle': 'subtitle',
    'section': 'h1', 'titre1': 'h1', 'heading': 'h1', 'h1': 'h1',
    'sous-section': 'h2', 'titre2': 'h2', 'h2': 'h2',
    'titre3': 'h3', 'h3': 'h3',
    'texte': 'text', 'text': 'text', 'paragraphe': 'text', 'paragraph': 'text',
    'note': 'note', 'citation': 'quote', 'quote': 'quote',
    'puces': 'bullets', 'bullets': 'bullets', 'liste': 'bullets',
    'numerotee': 'numbered', 'numbered': 'numbered',
    'tableau': 'table', 'table': 'table', 'total': 'totals', 'totals': 'totals',
    'fiche': 'keyvalue', 'keyvalue': 'keyvalue',
    'image': 'image', 'qr': 'qr', 'qrcode': 'qr', 'code-barres': 'barcode', 'barcode': 'barcode',
    'code': 'code', 'pre': 'code',
    'espace': 'space', 'space': 'space', 'ligne': 'hr', 'hr': 'hr', 'separateur': 'hr',
    'saut-page': 'pagebreak', 'saut': 'pagebreak', 'pagebreak': 'pagebreak',
    'format': 'format', 'pagesize': 'format', 'orientation': 'orientation',
    'marges': 'margins', 'margins': 'margins',
    'auteur': 'author', 'author': 'author', 'sujet': 'subject', 'subject': 'subject',
    'couleur': 'color', 'accent': 'color', 'color': 'color',
    'police': 'font', 'font': 'font', 'taille-texte': 'fontsize', 'fontsize': 'fontsize',
    'entete': 'header', 'header': 'header', 'pied': 'footer', 'footer': 'footer',
    'numerotation': 'pagenumbers', 'pagenumbers': 'pagenumbers',
    'filigrane': 'watermark', 'watermark': 'watermark',
    'nom': 'filename', 'filename': 'filename', 'fichier': 'filename',
    'generer': 'build', 'build': 'build', 'generate': 'build', 'pages': 'pages', 'pagecount': 'pages',
    'apercu': 'preview', 'preview': 'preview', 'imprimer': 'print', 'print': 'print',
    'partager': 'share', 'share': 'share',
    'telecharger': 'save', 'download': 'save', 'enregistrer': 'save', 'save': 'save',
    'recu': 'receipt', 'receipt': 'receipt', 'ticket': 'ticket',
  };
  // Verbes de pdfLab (studio) pas encore portés dans Flutter : erreur claire plutôt qu’un PDF incomplet.
  static const Set<String> _unsupported = {
    'graphique', 'chart', 'champ', 'field', 'case-a-cocher', 'checkbox', 'liste-deroulante', 'select', 'proteger', 'protect', 'encrypt', 'sommaire', 'toc', 'ouvrir', 'open',
  };

  void reset([String title = '']) {
    spec = {
      'title': title, 'pageSize': 'A4', 'orientation': 'portrait', 'margins': <double>[20, 20, 20, 20], 'accent': '#2563eb', 'font': 'helvetica',
      'fontSize': 10.5, 'pageNumbers': true,
    };
    blocks = <Map<String, dynamic>>[];
    _bytes = null;
    _pages = 0;
  }

  String _need(List<String> a, int n, String usage) {
    if (a.length < n) throw BerkiosPdfError('Arguments manquants - usage : pdf ' + usage);
    return '';
  }

  String _frDate() {
    final d = _clock();
    return d.day.toString().padLeft(2, '0') + ' ' + _frMonths[d.month - 1] + ' ' + d.year.toString();
  }

  List<String> _split(String text) => text.split(RegExp(r'[;\n]')).map((x) => x.trim()).where((x) => x.isNotEmpty).toList();

  /// Exécute un verbe ; retourne le résultat éventuel (nombre de pages…). Les noms existent en français et en anglais.
  Future<String?> exec(String action, List<String> args) async {
    final key = action.toLowerCase().replaceAll('_', '-');
    if (_unsupported.contains(key)) {
      throw BerkiosPdfError('pdf ' + key + ' : pas encore disponible dans les applications Flutter (verbes pris en charge : titre, texte, tableau, recu, ticket, qr, imprimer, partager…).');
    }
    final id = _aliases[key];
    if (id == null) throw BerkiosPdfError('Action pdf inconnue : « ' + action + ' ».');
    final a = args;
    final output = id == 'preview' || id == 'print' || id == 'share' || id == 'save' || id == 'pages' || id == 'build';
    if (!output) _bytes = null;
    switch (id) {
      case 'new':
        reset(a.isNotEmpty ? a[0] : '');
        return null;
      case 'title':
        _need(a, 1, 'titre "Texte"');
        if ((spec['title'] as String).isEmpty) spec['title'] = a[0];
        blocks.add({'type': 'title', 'text': a[0]});
        return null;
      case 'subtitle': _need(a, 1, 'sous-titre "Texte"'); blocks.add({'type': 'subtitle', 'text': a[0]}); return null;
      case 'h1': _need(a, 1, 'section "Texte"'); blocks.add({'type': 'heading', 'level': 1, 'text': a[0]}); return null;
      case 'h2': _need(a, 1, 'sous-section "Texte"'); blocks.add({'type': 'heading', 'level': 2, 'text': a[0]}); return null;
      case 'h3': _need(a, 1, 'titre3 "Texte"'); blocks.add({'type': 'heading', 'level': 3, 'text': a[0]}); return null;
      case 'text': _need(a, 1, 'texte "Texte" [alignement]'); blocks.add({'type': 'paragraph', 'text': a[0], 'align': a.length > 1 ? a[1] : ''}); return null;
      case 'note': _need(a, 1, 'note "Texte"'); blocks.add({'type': 'note', 'text': a[0]}); return null;
      case 'quote': _need(a, 1, 'citation "Texte"'); blocks.add({'type': 'quote', 'text': a[0]}); return null;
      case 'bullets': _need(a, 1, 'puces "un;deux;trois"'); blocks.add({'type': 'list', 'ordered': false, 'items': _split(a[0])}); return null;
      case 'numbered': _need(a, 1, 'numerotee "un;deux;trois"'); blocks.add({'type': 'list', 'ordered': true, 'items': _split(a[0])}); return null;
      case 'table': {
        _need(a, 1, 'tableau "En-tête1;En-tête2|a;b|c;d" [sans-en-tete]');
        final rows = berkiosParseTableText(a[0]);
        final noHead = a.length > 1 && RegExp(r'sans|no', caseSensitive: false).hasMatch(a[1]);
        blocks.add({'type': 'table', 'header': (!noHead && rows.isNotEmpty) ? rows.first : <String>[], 'rows': noHead || rows.isEmpty ? rows : rows.sublist(1)});
        return null;
      }
      case 'totals': {
        _need(a, 1, 'total "Total;;;123,00"');
        final t = blocks.lastWhere((b) => b['type'] == 'table', orElse: () => <String, dynamic>{});
        if (t.isEmpty) throw BerkiosPdfError('pdf total : aucun tableau avant.');
        t['totals'] = berkiosParseTableText(a[0]).first;
        return null;
      }
      case 'keyvalue': _need(a, 1, 'fiche "Clé;Valeur|Clé;Valeur"'); blocks.add({'type': 'keyvalue', 'rows': berkiosParseTableText(a[0])}); return null;
      case 'image': _need(a, 1, 'image "data:image/png;base64,…" [largeur_mm]'); blocks.add({'type': 'image', 'src': a[0], 'width': a.length > 1 ? _number(a[1]) : null}); return null;
      case 'qr': _need(a, 1, 'qr "https://exemple.org" [taille-mm]'); blocks.add({'type': 'qr', 'value': a[0], 'size': a.length > 1 ? _number(a[1]) : null}); return null;
      case 'barcode': _need(a, 1, 'code-barres "ABC-123"'); blocks.add({'type': 'barcode', 'value': a[0]}); return null;
      case 'code': _need(a, 1, 'code "texte"'); blocks.add({'type': 'code', 'text': a[0]}); return null;
      case 'space': blocks.add({'type': 'space', 'height': a.isNotEmpty ? (_number(a[0]) ?? 6) : 6}); return null;
      case 'hr': blocks.add({'type': 'hr'}); return null;
      case 'pagebreak': blocks.add({'type': 'pagebreak'}); return null;
      case 'format': _need(a, 1, 'format "A4|A5|Letter"'); spec['pageSize'] = a[0]; return null;
      case 'orientation': _need(a, 1, 'orientation "portrait|paysage"'); spec['orientation'] = a[0]; return null;
      case 'margins': {
        _need(a, 1, 'marges mm');
        final n = a.map((x) => _number(x) ?? 20).toList();
        spec['margins'] = n.length == 1 ? <double>[n[0], n[0], n[0], n[0]] : <double>[n[0], n.length > 1 ? n[1] : n[0], n.length > 2 ? n[2] : n[0], n.length > 3 ? n[3] : n[0]];
        return null;
      }
      case 'author': spec['author'] = a.isNotEmpty ? a[0] : ''; return null;
      case 'subject': spec['subject'] = a.isNotEmpty ? a[0] : ''; return null;
      case 'color': _need(a, 1, 'couleur "#2563eb"'); spec['accent'] = a[0]; return null;
      case 'font': _need(a, 1, 'police "helvetica|times|courier"'); spec['font'] = a[0]; return null;
      case 'fontsize': spec['fontSize'] = a.isNotEmpty ? (_number(a[0]) ?? 10.5) : 10.5; return null;
      case 'header': spec['header'] = a; return null;
      case 'footer': spec['footer'] = a; return null;
      case 'pagenumbers': spec['pageNumbers'] = a.isEmpty || a[0].isEmpty ? true : RegExp(r'^(oui|yes|true|1|on|vrai|si)$', caseSensitive: false).hasMatch(a[0].trim()); return null;
      case 'watermark': spec['watermark'] = a.isNotEmpty ? a[0] : ''; return null;
      case 'filename': fileName = _pdfName(a.isNotEmpty && a[0].isNotEmpty ? a[0] : 'document.pdf'); return null;
      case 'receipt': _receipt(a, false); return 'true';
      case 'ticket': _receipt(a, true); return 'true';
      case 'build': await build(); return _pages.toString();
      case 'pages': await _ensure(); return _pages.toString();
      case 'preview':
      case 'print': {
        final bytes = await _ensure();
        if (onPrint == null) throw BerkiosPdfError('Impression indisponible sur cette plateforme.');
        await onPrint!(bytes, fileName);
        return null;
      }
      case 'share': {
        if (a.isNotEmpty && a[0].isNotEmpty) fileName = _pdfName(a[0]);
        final bytes = await build();
        if (onShare == null) throw BerkiosPdfError('Partage indisponible sur cette plateforme.');
        await onShare!(bytes, fileName);
        return null;
      }
      case 'save': {
        if (a.isNotEmpty && a[0].isNotEmpty) fileName = _pdfName(a[0]);
        final bytes = await build();
        final sink = onSave ?? onShare;
        if (sink == null) throw BerkiosPdfError('Enregistrement indisponible sur cette plateforme.');
        await sink(bytes, fileName);
        return fileName;
      }
    }
    return null;
  }

  String _pdfName(String name) {
    final n = name.replaceAll(RegExp(r'[\\/:*?"<>|\x00-\x1f]+'), '_').trim();
    final base = n.isEmpty ? 'document.pdf' : n;
    return base.toLowerCase().endsWith('.pdf') ? base : base + '.pdf';
  }

  /// Reçu (A5) ou ticket de caisse étroit (80 mm) : mêmes blocs et mêmes calculs que pdfLab.
  void _receipt(List<String> a, bool narrow) {
    _need(a, 3, (narrow ? 'ticket' : 'recu') + ' "Commerce" "N° ou référence" "Désignation;Qté;Prix|…" ["Devise"] ["Paiement"] ["Message"]');
    final parsed = berkiosParseReceiptLines(a[2]);
    if (parsed.items.isEmpty) throw BerkiosPdfError('Reçu : aucune ligne d’article.');
    final cur = a.length > 3 ? a[3].trim() : '';
    String money(num n) => berkiosFormatAmount(n) + (cur.isEmpty ? '' : ' ' + cur);
    spec['title'] = a[0];
    spec['pageNumbers'] = false;
    if (narrow) {
      spec['pageSize'] = '80x200';
      spec['margins'] = <double>[4, 4, 4, 4];
      spec['fontSize'] = 8.5;
    } else {
      spec['pageSize'] = 'A5';
      spec['margins'] = <double>[14, 14, 14, 14];
    }
    final ref = RegExp(r'^\d').hasMatch(a[1]) ? 'Reçu n° ' + a[1] : a[1];
    blocks = [
      {'type': 'title', 'text': a[0], 'align': 'center'},
      {'type': 'note', 'text': ref + ' - ' + _frDate(), 'align': 'center'},
      {'type': 'hr'},
      {
        'type': 'table',
        'header': ['Désignation', 'Qté', 'P.U.', 'Montant'],
        'rows': parsed.items.map((i) => [i.label, berkiosFormatAmount(i.qty), berkiosFormatAmount(i.unit), berkiosFormatAmount(i.total)]).toList(),
        'totals': ['TOTAL', '', '', money(parsed.total)],
        'align': ['left', 'right', 'right', 'right'],
        'widths': narrow ? [5.0, 1.4, 2.0, 2.4] : [6.0, 1.4, 2.0, 2.6],
        'zebra': false,
      },
      if (a.length > 4 && a[4].isNotEmpty) {'type': 'paragraph', 'text': 'Paiement : ' + a[4]},
      {'type': 'hr'},
      {'type': 'note', 'text': a.length > 5 && a[5].isNotEmpty ? a[5] : 'Merci de votre confiance.', 'align': 'center'},
    ];
    _bytes = null;
  }

  Future<Uint8List> _ensure() async => _bytes ?? await build();

  PdfPageFormat _format() {
    final size = (spec['pageSize'] as String).trim().toLowerCase();
    final m = (spec['margins'] as List).map((e) => (e as num).toDouble() * PdfPageFormat.mm).toList();
    var base = PdfPageFormat.a4;
    final custom = RegExp(r'^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$').firstMatch(size);
    if (custom != null) {
      base = PdfPageFormat(double.parse(custom.group(1)!) * PdfPageFormat.mm, double.parse(custom.group(2)!) * PdfPageFormat.mm);
    } else if (size.startsWith('a5')) {
      base = PdfPageFormat.a5;
    } else if (size.startsWith('a3')) {
      base = PdfPageFormat.a3;
    } else if (size.startsWith('letter')) {
      base = PdfPageFormat.letter;
    }
    final o = (spec['orientation'] as String).toLowerCase();
    if (o == 'landscape' || o == 'paysage') base = base.landscape;
    return base.copyWith(marginLeft: m[0], marginRight: m[1], marginTop: m[2], marginBottom: m[3]);
  }

  pw.Font _font(bool bold) {
    switch ((spec['font'] as String).toLowerCase()) {
      case 'times':
      case 'serif':
        return bold ? pw.Font.timesBold() : pw.Font.times();
      case 'courier':
      case 'mono':
        return bold ? pw.Font.courierBold() : pw.Font.courier();
      default:
        return bold ? pw.Font.helveticaBold() : pw.Font.helvetica();
    }
  }

  pw.TextAlign _align(dynamic v) {
    switch ('${v ?? ''}'.toLowerCase()) {
      case 'center': case 'centre': return pw.TextAlign.center;
      case 'right': case 'droite': return pw.TextAlign.right;
      case 'justify': case 'justifie': return pw.TextAlign.justify;
      default: return pw.TextAlign.left;
    }
  }

  List<pw.Widget> _widgets() {
    final size = (spec['fontSize'] as num).toDouble();
    final accent = PdfColor.fromHex((spec['accent'] as String).startsWith('#') ? spec['accent'] as String : '#2563eb');
    const ink = PdfColor.fromInt(0xff1f2937);
    const grey = PdfColor.fromInt(0xff6b7280);
    pw.TextStyle style(double factor, {bool bold = false, PdfColor color = ink}) => pw.TextStyle(font: _font(bold), fontSize: size * factor, color: color, lineSpacing: size * factor * 0.3);
    final out = <pw.Widget>[];
    for (final b in blocks) {
      switch (b['type']) {
        case 'title': out.add(pw.Padding(padding: const pw.EdgeInsets.only(bottom: 4), child: pw.Text(b['text'].toString(), textAlign: _align(b['align']), style: style(2.4, bold: true, color: accent)))); break;
        case 'subtitle': out.add(pw.Padding(padding: const pw.EdgeInsets.only(bottom: 14), child: pw.Text(b['text'].toString(), style: style(1.25, color: grey)))); break;
        case 'heading': {
          final lvl = (b['level'] as int);
          out.add(pw.Padding(padding: pw.EdgeInsets.only(top: 12, bottom: 4), child: pw.Text(b['text'].toString(), style: style(lvl == 1 ? 1.7 : (lvl == 2 ? 1.3 : 1.1), bold: true, color: lvl == 1 ? accent : ink))));
          break;
        }
        case 'paragraph': out.add(pw.Padding(padding: const pw.EdgeInsets.only(bottom: 6), child: pw.Text(b['text'].toString(), textAlign: _align(b['align']), style: style(1)))); break;
        case 'note': out.add(pw.Padding(padding: const pw.EdgeInsets.only(bottom: 4), child: pw.Text(b['text'].toString(), textAlign: _align(b['align']), style: style(0.85, color: grey)))); break;
        case 'quote': out.add(pw.Container(margin: const pw.EdgeInsets.only(left: 14, bottom: 8), padding: const pw.EdgeInsets.all(6), color: const PdfColor.fromInt(0xfff1f5f9), child: pw.Text(b['text'].toString(), style: style(1)))); break;
        case 'list': {
          final items = (b['items'] as List).map((e) => e.toString()).toList();
          final ordered = b['ordered'] == true;
          out.add(pw.Padding(padding: const pw.EdgeInsets.only(left: 12, bottom: 6), child: pw.Column(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
            for (var i = 0; i < items.length; i++)
              pw.Row(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
                pw.SizedBox(width: 16, child: pw.Text(ordered ? (i + 1).toString() + '.' : '-', style: style(1))),
                pw.Expanded(child: pw.Text(items[i], style: style(1))),
              ]),
          ])));
          break;
        }
        case 'table': out.add(_table(b, style, accent)); out.add(pw.SizedBox(height: 8)); break;
        case 'keyvalue':
          out.add(_table({'rows': (b['rows'] as List).map((r) => (r as List).map((c) => c.toString()).toList()).toList(), 'widths': [1.0, 2.0], 'zebra': true}, style, accent));
          out.add(pw.SizedBox(height: 8));
          break;
        case 'image': {
          final src = b['src'].toString();
          final comma = src.indexOf(',');
          final bytes = base64Decode(src.startsWith('data:') && comma >= 0 ? src.substring(comma + 1) : src);
          final w = b['width'] as double?;
          out.add(pw.Center(child: pw.Padding(padding: const pw.EdgeInsets.symmetric(vertical: 4), child: pw.Image(pw.MemoryImage(bytes), width: w == null ? null : w * PdfPageFormat.mm))));
          break;
        }
        case 'qr': {
          final s = ((b['size'] as double?) ?? 30) * PdfPageFormat.mm;
          out.add(pw.Padding(padding: const pw.EdgeInsets.only(bottom: 8), child: pw.BarcodeWidget(barcode: pw.Barcode.qrCode(), data: b['value'].toString(), width: s, height: s, drawText: false)));
          break;
        }
        case 'barcode': out.add(pw.Padding(padding: const pw.EdgeInsets.only(bottom: 8), child: pw.BarcodeWidget(barcode: pw.Barcode.code128(), data: b['value'].toString(), width: 180, height: 40))); break;
        case 'code': out.add(pw.Container(width: double.infinity, margin: const pw.EdgeInsets.only(top: 4, bottom: 10), padding: const pw.EdgeInsets.all(6), color: const PdfColor.fromInt(0xfff3f4f6), child: pw.Text(b['text'].toString(), style: pw.TextStyle(font: pw.Font.courier(), fontSize: size * 0.85)))); break;
        case 'space': out.add(pw.SizedBox(height: (b['height'] as num).toDouble() * PdfPageFormat.mm)); break;
        case 'hr': out.add(pw.Padding(padding: const pw.EdgeInsets.symmetric(vertical: 6), child: pw.Divider(thickness: 0.8, color: const PdfColor.fromInt(0xffd1d5db), height: 1))); break;
        case 'pagebreak': out.add(pw.NewPage()); break;
      }
    }
    return out;
  }

  pw.Widget _table(Map<String, dynamic> b, pw.TextStyle Function(double, {bool bold, PdfColor color}) style, PdfColor accent) {
    final rows = (b['rows'] as List).map((r) => (r as List).map((c) => c == null ? '' : c.toString()).toList()).toList();
    final header = ((b['header'] as List?) ?? const []).map((c) => c.toString()).toList();
    final totals = ((b['totals'] as List?) ?? const []).map((c) => c.toString()).toList();
    var ncols = header.length;
    for (final r in rows) { if (r.length > ncols) ncols = r.length; }
    if (ncols < 1) ncols = 1;
    final given = (b['align'] as List?)?.map((e) => e.toString()).toList();
    final numeric = RegExp(r'^[\s\d.,\-+€$%]+$');
    final aligns = List<pw.TextAlign>.generate(ncols, (i) {
      if (given != null && i < given.length) return _align(given[i]);
      final allNum = rows.isNotEmpty && rows.every((r) => i >= r.length || r[i].isEmpty || numeric.hasMatch(r[i]));
      return allNum ? pw.TextAlign.right : pw.TextAlign.left;
    });
    final widths = b['widths'] as List?;
    pw.Widget cell(String v, int i, pw.TextStyle st) => pw.Padding(padding: const pw.EdgeInsets.symmetric(horizontal: 4, vertical: 4), child: pw.Text(v, textAlign: aligns[i], style: st));
    pw.TableRow row(List<String> cells, pw.TextStyle st, {PdfColor? fill, pw.Border? border}) =>
        pw.TableRow(decoration: pw.BoxDecoration(color: fill, border: border), children: [for (var i = 0; i < ncols; i++) cell(i < cells.length ? cells[i] : '', i, st)]);
    final line = pw.Border(bottom: pw.BorderSide(color: const PdfColor.fromInt(0xffe5e7eb), width: 0.4));
    final zebra = b['zebra'] != false;
    final children = <pw.TableRow>[];
    if (header.isNotEmpty) children.add(row(header, style(0.95, bold: true, color: PdfColors.white), fill: accent));
    for (var k = 0; k < rows.length; k++) {
      children.add(row(rows[k], style(0.95), fill: zebra && k.isOdd ? const PdfColor.fromInt(0xfff8fafc) : null, border: line));
    }
    if (totals.isNotEmpty) children.add(row(totals, style(0.95, bold: true), fill: const PdfColor.fromInt(0xffeef2ff), border: pw.Border(top: pw.BorderSide(color: accent, width: 1))));
    return pw.Table(
      columnWidths: {for (var i = 0; i < ncols; i++) i: pw.FlexColumnWidth(widths != null && i < widths.length ? (widths[i] as num).toDouble() : 1.0)},
      children: children,
    );
  }

  /// Produit les octets du PDF (A4 par défaut) et retient le nombre de pages.
  Future<Uint8List> build() async {
    final doc = pw.Document(title: spec['title'] as String?, author: spec['author'] as String?, subject: spec['subject'] as String?, creator: 'BERKIOS');
    final format = _format();
    final size = (spec['fontSize'] as num).toDouble();
    final header = (spec['header'] as List?)?.map((e) => e.toString()).toList();
    final footer = (spec['footer'] as List?)?.map((e) => e.toString()).toList();
    final numbers = spec['pageNumbers'] == true;
    final watermark = (spec['watermark'] as String?) ?? '';
    var pages = 0;
    String subst(String s, pw.Context c) => s
        .replaceAll('{page}', c.pageNumber.toString())
        .replaceAll('{pages}', c.pagesCount.toString())
        .replaceAll('{titre}', spec['title'].toString())
        .replaceAll('{title}', spec['title'].toString())
        .replaceAll('{date}', _frDate());
    pw.Widget band(List<String> parts, pw.Context c) {
      final txt = pw.TextStyle(font: pw.Font.helvetica(), fontSize: 8, color: const PdfColor.fromInt(0xff6b7280));
      if (parts.length == 1) return pw.Center(child: pw.Text(subst(parts[0], c), style: txt));
      return pw.Row(mainAxisAlignment: pw.MainAxisAlignment.spaceBetween, children: [
        pw.Text(subst(parts.isNotEmpty ? parts[0] : '', c), style: txt),
        pw.Text(subst(parts.length > 1 ? parts[1] : '', c), style: txt),
        pw.Text(subst(parts.length > 2 ? parts[2] : '', c), style: txt),
      ]);
    }
    doc.addPage(pw.MultiPage(
      pageTheme: pw.PageTheme(
        pageFormat: format,
        margin: pw.EdgeInsets.fromLTRB(format.marginLeft, format.marginTop, format.marginRight, format.marginBottom),
        buildBackground: watermark.isEmpty
            ? null
            : (c) => pw.FullPage(ignoreMargins: true, child: pw.Center(child: pw.Transform.rotate(angle: 0.785, child: pw.Opacity(opacity: 0.07, child: pw.Text(watermark, style: pw.TextStyle(font: pw.Font.helveticaBold(), fontSize: size * 9)))))),
      ),
      header: header == null || header.isEmpty ? null : (c) => pw.Padding(padding: const pw.EdgeInsets.only(bottom: 6), child: band(header, c)),
      footer: (c) {
        pages = c.pagesCount;
        if (footer != null && footer.isNotEmpty) return band(footer, c);
        if (!numbers) return pw.SizedBox();
        return pw.Align(alignment: pw.Alignment.centerRight, child: pw.Text('Page ' + c.pageNumber.toString() + ' / ' + c.pagesCount.toString(), style: pw.TextStyle(font: pw.Font.helvetica(), fontSize: 8, color: const PdfColor.fromInt(0xff6b7280))));
      },
      build: (c) => _widgets(),
    ));
    final bytes = Uint8List.fromList(await doc.save());
    _pages = pages == 0 ? 1 : pages;
    _bytes = bytes;
    return bytes;
  }
}
