// BERKIOS — rendu PDF d'une zone de feuille (v0.7.263) pour l'application Flutter exportée.
// Transforme un SheetPrintJob (voir berkios_excel_host.dart) en document PDF d'une page : la zone d'impression est mise
// à l'échelle pour tenir sur la page (jamais agrandie). Dépend uniquement de package:pdf (pas de Flutter).
//
// Limites : police Helvetica intégrée (caractères Latin-1), pas de format de nombre ni de date (valeurs affichées brutes),
// pas d'images ni de formes de la feuille.

import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import 'berkios_excel_host.dart';

PdfPageFormat _pageFormatOf(SheetPrintJob job) {
  final base = switch (job.paperSize) {
    1 => PdfPageFormat.letter,
    5 => PdfPageFormat.legal,
    8 => PdfPageFormat.a3,
    _ => PdfPageFormat.a4,
  };
  return job.orientation == 'landscape' ? base.landscape : base;
}

pw.Alignment _alignmentOf(String align) => align == 'center' ? pw.Alignment.center : (align == 'right' ? pw.Alignment.centerRight : pw.Alignment.centerLeft);

pw.TextAlign _textAlignOf(String align) => align == 'center' ? pw.TextAlign.center : (align == 'right' ? pw.TextAlign.right : pw.TextAlign.left);

/// Construit le PDF (une page) de la zone à imprimer.
Future<Uint8List> buildSheetPdf(SheetPrintJob job) async {
  final doc = pw.Document(title: job.fileName.replaceAll(RegExp(r'\.pdf$', caseSensitive: false), ''), creator: 'BERKIOS');
  // Positions cumulées des colonnes et des lignes.
  final xs = <double>[0];
  for (final w in job.colWidths) {
    xs.add(xs.last + w);
  }
  final ys = <double>[0];
  for (final h in job.rowHeights) {
    ys.add(ys.last + h);
  }
  final children = <pw.Widget>[];
  for (final cell in job.cells) {
    final c2 = (cell.col + cell.colSpan).clamp(0, job.colWidths.length).toInt();
    final r2 = (cell.row + cell.rowSpan).clamp(0, job.rowHeights.length).toInt();
    final width = xs[c2] - xs[cell.col];
    final height = ys[r2] - ys[cell.row];
    if (width <= 0 || height <= 0) continue;
    children.add(pw.Positioned(
      left: xs[cell.col],
      top: ys[cell.row],
      child: pw.Container(
        width: width,
        height: height,
        alignment: _alignmentOf(cell.align),
        padding: const pw.EdgeInsets.symmetric(horizontal: 2),
        decoration: pw.BoxDecoration(
          color: cell.fill == null ? null : PdfColor.fromInt(0xFF000000 | cell.fill!),
          border: cell.border ? pw.Border.all(width: 0.5, color: PdfColors.grey700) : null,
        ),
        child: pw.ClipRect(
          child: pw.Text(
            cell.text,
            maxLines: 1,
            softWrap: false,
            textAlign: _textAlignOf(cell.align),
            style: pw.TextStyle(fontSize: 10, fontWeight: cell.bold ? pw.FontWeight.bold : pw.FontWeight.normal),
          ),
        ),
      ),
    ));
  }
  final width = xs.last <= 0 ? 1.0 : xs.last;
  final height = ys.last <= 0 ? 1.0 : ys.last;
  doc.addPage(pw.Page(
    pageFormat: _pageFormatOf(job),
    margin: const pw.EdgeInsets.all(28),
    build: (pw.Context context) => pw.Align(
      alignment: pw.Alignment.topCenter,
      child: pw.FittedBox(
        fit: pw.BoxFit.scaleDown,
        child: pw.SizedBox(width: width, height: height, child: pw.Stack(children: children)),
      ),
    ),
  ));
  return doc.save();
}
