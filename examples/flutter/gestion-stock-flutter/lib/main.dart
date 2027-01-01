import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/cupertino.dart';
import 'package:sqflite/sqflite.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:path/path.dart' as p;

const String _berkiosProjectJson = "{\"name\":\"Gestion de stock\",\"mainInterfaceId\":\"main\",\"icon\":null,\"dataModels\":[{\"id\":\"produit\",\"name\":\"Produit\",\"persistence\":\"sqlite\",\"fields\":[{\"name\":\"sku\",\"type\":\"string\",\"required\":true},{\"name\":\"nom\",\"type\":\"string\",\"required\":true},{\"name\":\"categorie\",\"type\":\"string\"},{\"name\":\"quantite\",\"type\":\"number\",\"required\":true,\"defaultValue\":0},{\"name\":\"seuil\",\"type\":\"number\",\"defaultValue\":5},{\"name\":\"prixUnitaire\",\"type\":\"number\"}],\"seed\":[{\"sku\":\"SKU-1001\",\"nom\":\"Clavier sans fil\",\"categorie\":\"Informatique\",\"quantite\":24,\"seuil\":8,\"prixUnitaire\":29.99},{\"sku\":\"SKU-1002\",\"nom\":\"Souris optique\",\"categorie\":\"Informatique\",\"quantite\":6,\"seuil\":10,\"prixUnitaire\":14.5},{\"sku\":\"SKU-1003\",\"nom\":\"Écran 24 pouces\",\"categorie\":\"Écrans\",\"quantite\":12,\"seuil\":5,\"prixUnitaire\":149},{\"sku\":\"SKU-1004\",\"nom\":\"Hub USB-C\",\"categorie\":\"Accessoires\",\"quantite\":3,\"seuil\":6,\"prixUnitaire\":34.9},{\"sku\":\"SKU-1005\",\"nom\":\"Clé USB 64 Go\",\"categorie\":\"Stockage\",\"quantite\":42,\"seuil\":12,\"prixUnitaire\":9.9},{\"sku\":\"SKU-1006\",\"nom\":\"Webcam HD\",\"categorie\":\"Informatique\",\"quantite\":9,\"seuil\":5,\"prixUnitaire\":39}]}],\"layout\":{\"mode\":\"absolute\"},\"interfaces\":[{\"id\":\"main\",\"name\":\"Stock\",\"kind\":\"page\",\"canvas\":{\"width\":1280,\"height\":800,\"background\":\"#f8fafc\"},\"layout\":{\"mode\":\"absolute\"},\"widgets\":[{\"id\":\"title\",\"name\":\"titre\",\"type\":\"label\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Gestion du stock\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":28,\"y\":24,\"width\":500,\"height\":46,\"visible\":true,\"icon\":\"\",\"style\":{\"fontSize\":28,\"fontWeight\":\"bold\"},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"kpi-refs\",\"name\":\"kpi_references\",\"type\":\"kpi\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Références\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":28,\"y\":88,\"width\":260,\"height\":96,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"réf.\",\"kpiDataModelId\":\"produit\",\"kpiField\":\"\",\"kpiAggregation\":\"count\"},{\"id\":\"kpi-units\",\"name\":\"kpi_unites\",\"type\":\"kpi\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Unités en stock\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":308,\"y\":88,\"width\":260,\"height\":96,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"u.\",\"kpiDataModelId\":\"produit\",\"kpiField\":\"quantite\",\"kpiAggregation\":\"sum\"},{\"id\":\"kpi-price\",\"name\":\"kpi_prix_moyen\",\"type\":\"kpi\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Prix unitaire moyen\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":588,\"y\":88,\"width\":260,\"height\":96,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"USD\",\"kpiDataModelId\":\"produit\",\"kpiField\":\"prixUnitaire\",\"kpiAggregation\":\"avg\"},{\"id\":\"table\",\"name\":\"catalogue\",\"type\":\"table\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Catalogue des produits\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":28,\"y\":204,\"width\":820,\"height\":420,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{\"modelId\":\"produit\",\"field\":\"nom\",\"direction\":\"read\"},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"form-title\",\"name\":\"titre_ajout\",\"type\":\"label\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Ajouter un produit\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":204,\"width\":300,\"height\":34,\"visible\":true,\"icon\":\"\",\"style\":{\"fontSize\":20,\"fontWeight\":\"bold\"},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"sku\",\"name\":\"nouveau_sku\",\"type\":\"input\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"SKU\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":252,\"width\":300,\"height\":40,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{\"required\":true,\"minLength\":3,\"message\":\"Saisissez un SKU.\"},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"product\",\"name\":\"nouveau_produit\",\"type\":\"input\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Nom du produit\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":302,\"width\":300,\"height\":40,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{\"required\":true},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"category\",\"name\":\"nouvelle_categorie\",\"type\":\"input\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Catégorie\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":352,\"width\":300,\"height\":40,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"quantity\",\"name\":\"nouvelle_quantite\",\"type\":\"input\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Quantité\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":402,\"width\":300,\"height\":40,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{\"required\":true,\"min\":0},\"inputKind\":\"number\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"threshold\",\"name\":\"seuil_alerte\",\"type\":\"input\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Seuil d’alerte\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":452,\"width\":300,\"height\":40,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{\"required\":true,\"min\":0},\"inputKind\":\"number\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"price\",\"name\":\"nouveau_prix\",\"type\":\"input\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Prix unitaire\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":502,\"width\":300,\"height\":40,\"visible\":true,\"icon\":\"\",\"style\":{},\"validation\":{\"min\":0},\"inputKind\":\"number\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"add\",\"name\":\"ajouter_produit\",\"type\":\"button\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Ajouter au stock\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":560,\"width\":300,\"height\":44,\"visible\":true,\"icon\":\"\",\"style\":{\"background\":\"#1570ef\",\"color\":\"#ffffff\",\"radius\":8,\"fontWeight\":\"bold\",\"align\":\"center\"},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[{\"event\":\"click\",\"actions\":[{\"type\":\"data-create\",\"modelId\":\"produit\",\"values\":{\"sku\":\"{{nouveau_sku}}\",\"nom\":\"{{nouveau_produit}}\",\"categorie\":\"{{nouvelle_categorie}}\",\"quantite\":\"{{nouvelle_quantite}}\",\"seuil\":\"{{seuil_alerte}}\",\"prixUnitaire\":\"{{nouveau_prix}}\"}}]}],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"},{\"id\":\"note\",\"name\":\"note\",\"type\":\"label\",\"componentId\":\"\",\"catalogType\":\"\",\"script\":null,\"text\":\"Les produits sont enregistrés dans une base SQLite locale à l’appareil.\",\"options\":[],\"min\":0,\"max\":100,\"step\":1,\"x\":890,\"y\":616,\"width\":300,\"height\":60,\"visible\":true,\"icon\":\"\",\"style\":{\"fontSize\":12,\"color\":\"#667085\"},\"validation\":{},\"inputKind\":\"text\",\"buttonAction\":{\"type\":\"none\"},\"layout\":{},\"events\":[],\"binding\":{},\"chartLabels\":[],\"chartValues\":[],\"chartKind\":\"bar\",\"chartDataModelId\":\"\",\"chartLabelField\":\"\",\"chartValueField\":\"\",\"kpiUnit\":\"FC\",\"kpiDataModelId\":\"\",\"kpiField\":\"\",\"kpiAggregation\":\"sum\"}]}]}";
Future<void> main() async { WidgetsFlutterBinding.ensureInitialized(); if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) { sqfliteFfiInit(); databaseFactory = databaseFactoryFfi; } runApp(const BerkiosRuntimeApp()); }

class BerkiosRuntimeApp extends StatelessWidget {
  const BerkiosRuntimeApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: (jsonDecode(_berkiosProjectJson) as Map<String, dynamic>)['name']?.toString() ?? 'Application BERKIOS',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(useMaterial3: true, colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF2563EB))),
    home: const BerkiosRuntimeHome(),
  );
}

class _BerkiosChartPainter extends CustomPainter {
  const _BerkiosChartPainter({required this.kind, required this.values, required this.color});
  final String kind;
  final List<double> values;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    if (values.isEmpty || size.width <= 0 || size.height <= 0) return;
    final safe = values.map((v) => v.isFinite ? v : 0.0).toList();
    final minValue = safe.reduce((a, b) => a < b ? a : b);
    final maxRawValue = safe.reduce((a, b) => a > b ? a : b);
    final range = (maxRawValue - minValue).abs();
    if (kind == 'pie') {
      final positive = safe.map((v) => v < 0 ? 0.0 : v).toList();
      final total = positive.fold<double>(0.0, (a, b) => a + b);
      if (total <= 0) { canvas.drawCircle(Offset(size.width / 2, size.height / 2), size.shortestSide * .35, Paint()..color = color.withValues(alpha: .18)); return; }
      final rect = Rect.fromCenter(center: Offset(size.width / 2, size.height / 2), width: size.shortestSide * .78, height: size.shortestSide * .78);
      var start = -1.57079632679;
      const palette = [Color(0xFF2563EB), Color(0xFF0D9488), Color(0xFFF59E0B), Color(0xFF7C3AED), Color(0xFFDB2777), Color(0xFF0891B2)];
      for (var i = 0; i < positive.length; i++) { final sweep = positive[i] / total * 6.28318530718; if (sweep > 0) canvas.drawArc(rect, start, sweep, true, Paint()..color = palette[i % palette.length]); start += sweep; }
      return;
    }
    final left = 8.0, right = size.width - 8.0, top = 8.0, bottom = size.height - 8.0;
    final plotH = bottom - top;
    if (plotH <= 0 || right <= left) return;
    final zeroY = minValue < 0 && maxRawValue > 0
        ? top + (maxRawValue / (maxRawValue - minValue)) * plotH
        : (minValue >= 0 ? bottom : top);
    final axisPaint = Paint()..color = color.withValues(alpha: .25)..strokeWidth = 1;
    canvas.drawLine(Offset(left, zeroY), Offset(right, zeroY), axisPaint);
    if (kind == 'line') {
      final path = Path();
      for (var i = 0; i < safe.length; i++) { final x = safe.length == 1 ? (left + right) / 2 : left + (right - left) * i / (safe.length - 1); final y = range == 0 ? top + plotH / 2 : bottom - ((safe[i] - minValue) / range) * plotH; if (i == 0) { path.moveTo(x, y); } else { path.lineTo(x, y); } }
      canvas.drawPath(path, Paint()..color = color..strokeWidth = 2.5..style = PaintingStyle.stroke..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round);
      for (var i = 0; i < safe.length; i++) { final x = safe.length == 1 ? (left + right) / 2 : left + (right - left) * i / (safe.length - 1); final y = range == 0 ? top + plotH / 2 : bottom - ((safe[i] - minValue) / range) * plotH; canvas.drawCircle(Offset(x, y), 3.5, Paint()..color = color); }
    } else {
      final slot = (right - left) / safe.length; final barW = (slot * .68).clamp(2.0, 40.0);
      for (var i = 0; i < safe.length; i++) { final valueY = range == 0 ? top + plotH / 2 : bottom - ((safe[i] - minValue) / range) * plotH; final y = safe[i] >= 0 ? valueY : zeroY; final h = (valueY - zeroY).abs().clamp(1.0, plotH); final x = left + slot * i + (slot - barW) / 2; canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, barW, h), const Radius.circular(3)), Paint()..color = color); }
    }
  }
  @override bool shouldRepaint(covariant _BerkiosChartPainter old) => old.kind != kind || old.color != color || old.values != values;
}

class BerkiosRuntimeHome extends StatefulWidget {
  const BerkiosRuntimeHome({super.key});
  @override State<BerkiosRuntimeHome> createState() => _BerkiosRuntimeHomeState();
}

class _BerkiosRuntimeHomeState extends State<BerkiosRuntimeHome> {
  late final Map<String, dynamic> project = jsonDecode(_berkiosProjectJson) as Map<String, dynamic>;
  late final List<Map<String, dynamic>> interfaces = (project['interfaces'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
  late String mainInterfaceId = interfaces.any((e) => e['id'] == project['mainInterfaceId']) ? project['mainInterfaceId'].toString() : interfaces.first['id'].toString();
  late String currentInterfaceId = mainInterfaceId;
  final Map<String, bool> visibility = {};
  final Map<String, TextEditingController> controllers = {};
  final Map<String, bool> checkboxValues = {};
  final Map<String, bool> switchValues = {};
  final Map<String, String> dropdownValues = {};
  final Map<String, String> radioValues = {};
  final Map<String, double> sliderValues = {};
  final Map<String, String> textOverrides = {};
  final Map<String, String> tableSearchTerms = {};
  final Map<String, String> tableSortFields = {};
  final Map<String, bool> tableSortAscending = {};
  final Map<String, String> bindingRecordIds = {};
  final Map<String, dynamic> boundValues = {};
  Database? _database;
  Future<Database> get _db async {
    if (_database != null) return _database!;
    final base = await getDatabasesPath();
    _database = await openDatabase(p.join(base, 'berkios_gestion_de_stock.db'), version: 1, onCreate: (db, version) async {
      await db.execute('CREATE TABLE berkios_records (model_id TEXT NOT NULL, record_id TEXT NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(model_id, record_id))');
      await _seedModels(db);
    });
    return _database!;
  }
  // Données initiales (dataModels[].seed) : insérées une seule fois, à la création de la base, pour les modèles « sqlite ».
  Future<void> _seedModels(Database db) async {
    for (final raw in (project['dataModels'] as List? ?? const [])) {
      if (raw is! Map || raw['persistence']?.toString() != 'sqlite') continue;
      final modelId = raw['id']?.toString() ?? '';
      final seed = raw['seed'];
      if (modelId.isEmpty || seed is! List) continue;
      var index = 0;
      for (final item in seed) {
        if (item is! Map) continue;
        index++;
        try {
          final values = _validateModelValues(modelId, Map<String, dynamic>.from(item));
          final stamp = DateTime.now().subtract(Duration(microseconds: index)).toIso8601String();
          await db.insert('berkios_records', {'model_id': modelId, 'record_id': 'seed_' + modelId + '_' + index.toString(), 'payload': jsonEncode(values), 'updated_at': stamp});
        } catch (_) { continue; }
      }
    }
  }
  Map<String, dynamic> _validateModelValues(String modelId, Map<String, dynamic> input) {
    final values = Map<String, dynamic>.from(input);
    for (final raw in (project['dataModels'] as List? ?? const [])) {
      if (raw is! Map || raw['id']?.toString() != modelId) continue;
      for (final fieldRaw in (raw['fields'] as List? ?? const [])) {
        if (fieldRaw is! Map) continue;
        final field = Map<String, dynamic>.from(fieldRaw);
        final name = field['name']?.toString() ?? '';
        if (name.isEmpty) continue;
        final value = values[name];
        if (field['required'] == true && (value == null || value.toString().trim().isEmpty)) throw FormatException('Le champ « $name » est obligatoire.');
        if (value != null) values[name] = _coerceBoundValue(modelId, name, value);
        else if (field.containsKey('defaultValue') && !values.containsKey(name)) values[name] = field['defaultValue'];
      }
    }
    return values;
  }
  Future<String> _createRecord(String modelId, Map<String, dynamic> values) async { final db = await _db; final checked = _validateModelValues(modelId, values); final id = DateTime.now().microsecondsSinceEpoch.toString(); await db.insert('berkios_records', {'model_id': modelId, 'record_id': id, 'payload': jsonEncode(checked), 'updated_at': DateTime.now().toIso8601String()}); return id; }
  Future<List<Map<String, dynamic>>> _readRecords(String modelId) async { final rows = await (await _db).query('berkios_records', where: 'model_id = ?', whereArgs: [modelId], orderBy: 'updated_at DESC'); return rows.map((r) => <String, dynamic>{'id': r['record_id'], ...Map<String, dynamic>.from(jsonDecode(r['payload'] as String) as Map)}).toList(); }
  Future<void> _updateRecord(String modelId, String recordId, Map<String, dynamic> values) async { final db = await _db; final rows = await db.query('berkios_records', columns: ['payload'], where: 'model_id = ? AND record_id = ?', whereArgs: [modelId, recordId], limit: 1); if (rows.isEmpty) throw StateError('Enregistrement introuvable : $recordId'); final merged = Map<String, dynamic>.from(jsonDecode(rows.first['payload'] as String) as Map)..addAll(values); final checked = _validateModelValues(modelId, merged); await db.update('berkios_records', {'payload': jsonEncode(checked), 'updated_at': DateTime.now().toIso8601String()}, where: 'model_id = ? AND record_id = ?', whereArgs: [modelId, recordId]); }
  Future<void> _deleteRecord(String modelId, String recordId) async { final count = await (await _db).delete('berkios_records', where: 'model_id = ? AND record_id = ?', whereArgs: [modelId, recordId]); if (count == 0) throw StateError('Enregistrement introuvable : $recordId'); }
  Map<String, dynamic> _actionValues(dynamic raw, Map<String, dynamic> iface) { final values = <String, dynamic>{}; if (raw is Map) { for (final entry in raw.entries) { final value = entry.value; if (value is String && value.contains('{{')) { values[entry.key.toString()] = _resolveTemplate(value, iface); } else { values[entry.key.toString()] = value; } } } return values; }

  String _key(String interfaceId, String widgetId) => '$interfaceId::$widgetId';
  String _bindingKey(String modelId, String field) => '$modelId::$field';
  bool _usesSqlite(String modelId) { final models = (project['dataModels'] as List? ?? const []); for (final raw in models) { if (raw is Map && raw['id']?.toString() == modelId) return raw['persistence']?.toString() == 'sqlite'; } return true; }
  dynamic _defaultForField(String modelId, String fieldName) { for (final raw in (project['dataModels'] as List? ?? const [])) { if (raw is! Map || raw['id']?.toString() != modelId) continue; for (final f in (raw['fields'] as List? ?? const [])) { if (f is Map && f['name']?.toString() == fieldName) return f['defaultValue']; } } return null; }
  String _fieldType(String modelId, String fieldName) { for (final raw in (project['dataModels'] as List? ?? const [])) { if (raw is! Map || raw['id']?.toString() != modelId) continue; for (final f in (raw['fields'] as List? ?? const [])) { if (f is Map && f['name']?.toString() == fieldName) return f['type']?.toString() ?? 'string'; } } return 'string'; }
  dynamic _coerceBoundValue(String modelId, String field, dynamic value) {
    switch (_fieldType(modelId, field)) {
      case 'number':
        if (value is num) return value;
        final parsed = num.tryParse(value?.toString() ?? '');
        if (parsed == null && value != null && value.toString().isNotEmpty) throw FormatException('« $field » doit être numérique.');
        return parsed;
      case 'boolean':
        if (value is bool) return value;
        if (value == 'true' || value == '1' || value == 1) return true;
        if (value == 'false' || value == '0' || value == 0 || value == null || value == '') return false;
        throw FormatException('« $field » doit être vrai ou faux.');
      case 'date':
        if (value == null || value.toString().isEmpty) return value;
        final parsed = DateTime.tryParse(value.toString());
        if (parsed == null) throw FormatException('« $field » doit être une date valide (AAAA-MM-JJ).');
        return value.toString().substring(0, 10);
      default: return value?.toString() ?? '';
    }
  }
  void _applyBoundValue(String modelId, String field, dynamic value, {String? sourceKey}) {
    final bk = _bindingKey(modelId, field);
    boundValues[bk] = value;
    for (final iface in interfaces) {
      for (final raw in (iface['widgets'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final w = Map<String, dynamic>.from(raw);
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {});
        if (binding['modelId']?.toString() != modelId || binding['field']?.toString() != field || binding['direction'] == 'write') continue;
        final wk = _key(iface['id'].toString(), w['id'].toString());
        if (w['type'] == 'input' && wk != sourceKey) { final controller = _controller(wk); final next = value?.toString() ?? ''; if (controller.text != next) controller.value = TextEditingValue(text: next, selection: TextSelection.collapsed(offset: next.length)); }
        else if (w['type'] == 'checkbox') checkboxValues[wk] = value == true || value?.toString() == 'true';
        else if (w['type'] == 'switch') switchValues[wk] = value == true || value?.toString() == 'true';
        else if (w['type'] == 'dropdown' || w['type'] == 'select') dropdownValues[wk] = value?.toString() ?? '';
        else if (w['type'] == 'slider') sliderValues[wk] = double.tryParse(value?.toString() ?? '') ?? 0;
        else if (w['type'] == 'label' || w['type'] == 'panel') textOverrides[wk] = value?.toString() ?? '';
      }
    }
  }
  @override void initState() { super.initState(); WidgetsBinding.instance.addPostFrameCallback((_) async { await _hydrateBindings(); await _refreshAllTables(); }); }
  Future<void> _hydrateBindings() async {
    final hydrated = <String>{};
    for (final iface in interfaces) { for (final raw in (iface['widgets'] as List? ?? const [])) { if (raw is! Map) continue; final w = Map<String, dynamic>.from(raw); final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; if (modelId.isEmpty || field.isEmpty || binding['direction'] == 'write') continue; final bk = _bindingKey(modelId, field); if (!hydrated.contains(bk)) { try { final records = _usesSqlite(modelId) ? await _readRecords(modelId) : <Map<String, dynamic>>[]; final record = records.isNotEmpty ? records.first : <String, dynamic>{field: _defaultForField(modelId, field)}; if (records.isNotEmpty) bindingRecordIds[modelId] = record['id'].toString(); if (record[field] != null) _applyBoundValue(modelId, field, _coerceBoundValue(modelId, field, record[field])); else if (_defaultForField(modelId, field) != null) _applyBoundValue(modelId, field, _coerceBoundValue(modelId, field, _defaultForField(modelId, field))); hydrated.add(bk); } catch (_) {} } final value = boundValues[bk]; if (value != null) { final wk = _key(iface['id'].toString(), w['id'].toString()); if (w['type'] == 'input') _controller(wk).text = value.toString(); if (w['type'] == 'checkbox') checkboxValues[wk] = value == true || value.toString() == 'true'; if (w['type'] == 'switch') switchValues[wk] = value == true || value.toString() == 'true'; if (w['type'] == 'dropdown' || w['type'] == 'select') dropdownValues[wk] = value.toString(); if (w['type'] == 'radio') radioValues[wk] = value.toString(); if (w['type'] == 'slider') sliderValues[wk] = double.tryParse(value.toString()) ?? 0; if (w['type'] == 'label' || w['type'] == 'panel') textOverrides[wk] = value.toString(); } } } if (mounted) { setState(() {}); for (final iface in interfaces) { for (final raw in (iface['widgets'] as List? ?? const [])) { if (raw is Map) await _runEvents(context, iface, Map<String, dynamic>.from(raw), 'load'); } } }
  }
  Future<void> _writeBoundValue(Map<String, dynamic> iface, Map<String, dynamic> widget, dynamic value) async {
    final binding = Map<String, dynamic>.from((widget['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; if (modelId.isEmpty || field.isEmpty || binding['direction'] == 'read') return;
    final typedValue = _coerceBoundValue(modelId, field, value);
    _applyBoundValue(modelId, field, typedValue, sourceKey: _key(iface['id'].toString(), widget['id'].toString()));
    if (mounted) setState(() {});
    if (!_usesSqlite(modelId)) return;
    final recordId = bindingRecordIds[modelId];
    if (recordId == null) { bindingRecordIds[modelId] = await _createRecord(modelId, {field: typedValue}); }
    else { await _updateRecord(modelId, recordId, {field: typedValue}); }
  }
  Map<String, dynamic> _interface(String id) => interfaces.firstWhere((e) => e['id'].toString() == id, orElse: () => interfaces.first);
  Color _color(dynamic value, {Color fallback = Colors.transparent}) {
    if (value == null || value.toString().isEmpty || value.toString() == 'transparent') return fallback;
    var s = value.toString().replaceAll('#', '').trim();
    if (s.length == 6) s = 'FF$s';
    if (s.length != 8) return fallback;
    final n = int.tryParse(s, radix: 16);
    return n == null ? fallback : Color(n);
  }
  IconData? _iconData(String raw) {
    switch (raw) {

      default: return null;
    }
  }
  Widget _icon(String raw, Color color) {
    final data = _iconData(raw);
    if (data != null) return Icon(data, size: 18, color: color);
    if (raw.startsWith('emoji:')) return Text(raw.substring(6), style: const TextStyle(fontSize: 18));
    return const SizedBox.shrink();
  }
  TextEditingController _controller(String key) => controllers.putIfAbsent(key, () => TextEditingController());

  @override void dispose() { for (final c in controllers.values) { c.dispose(); } _database?.close(); super.dispose(); }

  @override Widget build(BuildContext context) {
    final current = _interface(currentInterfaceId);
    return Scaffold(
      appBar: AppBar(title: Text(current['name']?.toString() ?? project['name'].toString()), leading: currentInterfaceId != mainInterfaceId ? IconButton(icon: const Icon(Icons.arrow_back), onPressed: () => setState(() => currentInterfaceId = mainInterfaceId)) : null),
      body: SafeArea(child: _canvas(context, current)),
    );
  }

  Widget _canvas(BuildContext context, Map<String, dynamic> iface) {
    final canvas = Map<String, dynamic>.from((iface['canvas'] as Map?) ?? const {});
    final width = (canvas['width'] as num?)?.toDouble() ?? 1280.0;
    final height = (canvas['height'] as num?)?.toDouble() ?? 800.0;
    final widgets = (iface['widgets'] as List? ?? const []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    final layout = Map<String, dynamic>.from((iface['layout'] as Map?) ?? (project['layout'] as Map?) ?? const {'mode': 'absolute'});
    final mode = layout['mode']?.toString() ?? 'absolute';
    final visibleWidgets = widgets.where((w) => w['visible'] != false && visibility[_key(iface['id'].toString(), w['id'].toString())] != false).toList();
    final gap = (layout['gap'] as num?)?.toDouble() ?? 12.0;
    Widget content;
    if (mode == 'flex') {
      final row = layout['direction']?.toString() == 'row';
      final children = visibleWidgets.map((w) {
        final wl = Map<String, dynamic>.from((w['layout'] as Map?) ?? const {});
        final grow = (wl['grow'] as num?)?.toInt() ?? 0;
        final child = SizedBox(width: (w['width'] as num?)?.toDouble() ?? 120, height: (w['height'] as num?)?.toDouble() ?? 40, child: _buildWidget(context, iface, w));
        return child;
      }).toList();
      content = SingleChildScrollView(scrollDirection: row ? Axis.horizontal : Axis.vertical, child: row
        ? Row(crossAxisAlignment: CrossAxisAlignment.start, children: _withGaps(children, gap, true))
        : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: _withGaps(children, gap, false)));
    } else if (mode == 'grid') {
      final columns = ((layout['columns'] as num?)?.toInt() ?? 2).clamp(1, 24);
      content = GridView.count(crossAxisCount: columns, crossAxisSpacing: gap, mainAxisSpacing: gap, padding: EdgeInsets.all(gap), childAspectRatio: 2.5, children: visibleWidgets.map((w) => _buildWidget(context, iface, w)).toList());
    } else {
      content = SizedBox(width: width, height: height, child: Stack(clipBehavior: Clip.none, children: [
        for (final w in visibleWidgets)
          Positioned(left: (w['x'] as num?)?.toDouble() ?? 0, top: (w['y'] as num?)?.toDouble() ?? 0,
            width: (w['width'] as num?)?.toDouble() ?? 120, height: (w['height'] as num?)?.toDouble() ?? 40,
            child: _buildWidget(context, iface, w)),
      ]));
    }
    return DecoratedBox(decoration: BoxDecoration(color: _color(canvas['background'], fallback: Colors.white)), child: Padding(padding: mode == 'absolute' ? EdgeInsets.zero : EdgeInsets.all(gap), child: content));
  }

  List<Widget> _withGaps(List<Widget> children, double gap, bool horizontal) {
    final result = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (i > 0) result.add(horizontal ? SizedBox(width: gap) : SizedBox(height: gap));
      result.add(children[i]);
    }
    return result;
  }

  Future<void> _refreshTable(Map<String, dynamic> iface, Map<String, dynamic> table, String modelId) async {
    final rows = await _readRecords(modelId);
    if (!mounted) return;
    setState(() => textOverrides[_key(iface['id'].toString(), table['id'].toString())] = jsonEncode(rows));
  }
  Future<void> _refreshModelTables(String modelId) async {
    for (final iface in interfaces) {
      for (final raw in (iface['widgets'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final table = Map<String, dynamic>.from(raw);
        if (table['type'] != 'table') continue;
        final binding = Map<String, dynamic>.from((table['binding'] as Map?) ?? const {});
        if (binding['modelId']?.toString() == modelId) await _refreshTable(iface, table, modelId);
      }
    }
  }
  Future<void> _refreshAllTables() async {
    final modelIds = <String>{};
    for (final iface in interfaces) {
      for (final raw in (iface['widgets'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final table = Map<String, dynamic>.from(raw);
        if (table['type'] != 'table') continue;
        final modelId = ((table['binding'] as Map?)?['modelId'])?.toString() ?? '';
        if (modelId.isNotEmpty && _usesSqlite(modelId)) modelIds.add(modelId);
      }
    }
    for (final modelId in modelIds) await _refreshModelTables(modelId);
  }
  Future<void> _editTableRecord(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String modelId, Map<String, dynamic> record) async {
    final recordId = record['id']?.toString() ?? '';
    if (recordId.isEmpty) return;
    final fields = record.keys.where((field) => field != 'id').toList();
    final editors = <String, TextEditingController>{for (final field in fields) field: TextEditingController(text: record[field]?.toString() ?? '')};
    final save = await showDialog<bool>(context: context, builder: (dialogContext) => AlertDialog(
      title: const Text('Modifier l’enregistrement'),
      content: SizedBox(width: 440, child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [for (final field in fields) Padding(padding: const EdgeInsets.only(bottom: 10), child: TextField(controller: editors[field], decoration: InputDecoration(labelText: field, border: const OutlineInputBorder())))]))),
      actions: [TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')), FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Enregistrer'))],
    ));
    if (save == true) {
      final values = <String, dynamic>{};
      for (final field in fields) { final original = record[field]; final value = editors[field]!.text; values[field] = original is num ? num.tryParse(value) ?? original : original is bool ? value.toLowerCase() == 'true' : value; }
      try { await _updateRecord(modelId, recordId, values); await _refreshModelTables(modelId); }
      catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Modification impossible : $e'))); }
    }
    for (final editor in editors.values) { editor.dispose(); }
  }
  Future<void> _deleteTableRecord(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String modelId, Map<String, dynamic> record) async {
    final recordId = record['id']?.toString() ?? '';
    if (recordId.isEmpty) return;
    final confirm = await showDialog<bool>(context: context, builder: (dialogContext) => AlertDialog(
      title: const Text('Supprimer cet enregistrement ?'),
      content: const Text('Cette action est définitive.'),
      actions: [TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Annuler')), FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Supprimer'))],
    ));
    if (confirm == true) { try { await _deleteRecord(modelId, recordId); await _refreshModelTables(modelId); } catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Suppression impossible : $e'))); } }
  }
  Widget _buildDataTable(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> table, String fallbackText, TextStyle textStyle) {
    final key = _key(iface['id'].toString(), table['id'].toString());
    final binding = Map<String, dynamic>.from((table['binding'] as Map?) ?? const {});
    final modelId = binding['modelId']?.toString() ?? '';
    final raw = textOverrides[key] ?? '';
    List<Map<String, dynamic>> records = [];
    try { final decoded = jsonDecode(raw); if (decoded is List) records = decoded.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList(); } catch (_) {}
    if (records.isEmpty) return Align(alignment: Alignment.topLeft, child: SingleChildScrollView(child: Text(raw.isNotEmpty ? raw : fallbackText, style: textStyle)));
    final configuredColumns = (table['tableColumns'] as List? ?? const []).map((e) => e.toString()).where((field) => records.first.containsKey(field) && field != 'id').toList();
    final columns = configuredColumns.isNotEmpty ? configuredColumns : records.first.keys.where((field) => field != 'id').toList();
    if (columns.isEmpty) return const Text('Aucune colonne à afficher.');
    final searchable = table['tableSearchable'] == true;
    final term = (tableSearchTerms[key] ?? '').toLowerCase().trim();
    final visibleRecords = (term.isEmpty ? records : records.where((record) => columns.any((field) => (record[field]?.toString() ?? '').toLowerCase().contains(term))).toList());
    final sortField = tableSortFields[key];
    if (table['tableSortable'] != false && sortField != null) { final ascending = tableSortAscending[key] ?? true; visibleRecords.sort((a, b) { final comparison = (a[sortField]?.toString() ?? '').toLowerCase().compareTo((b[sortField]?.toString() ?? '').toLowerCase()); return ascending ? comparison : -comparison; }); }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (searchable) Padding(padding: const EdgeInsets.only(bottom: 8), child: TextField(decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Rechercher dans le tableau', isDense: true, border: OutlineInputBorder()), onChanged: (value) => setState(() => tableSearchTerms[key] = value))),
      Expanded(child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: SingleChildScrollView(child: DataTable(
      columns: [for (final field in columns) DataColumn(label: Text(field, style: const TextStyle(fontWeight: FontWeight.bold)), onSort: table['tableSortable'] == false ? null : (_, ascending) => setState(() { final wasSame = tableSortFields[key] == field; tableSortFields[key] = field; tableSortAscending[key] = wasSame ? !((tableSortAscending[key]) ?? true) : true; })), if (modelId.isNotEmpty) const DataColumn(label: Text('Actions'))],
      rows: [for (final record in visibleRecords) DataRow(cells: [for (final field in columns) DataCell(ConstrainedBox(constraints: const BoxConstraints(maxWidth: 220), child: Text(record[field]?.toString() ?? ''))), if (modelId.isNotEmpty) DataCell(Row(mainAxisSize: MainAxisSize.min, children: [IconButton(tooltip: 'Modifier', icon: const Icon(Icons.edit_outlined), onPressed: () => _editTableRecord(context, iface, table, modelId, record)), IconButton(tooltip: 'Supprimer', icon: const Icon(Icons.delete_outline), onPressed: () => _deleteTableRecord(context, iface, table, modelId, record))]))])],
    )))),
    ]);
  }

  Widget _buildWidget(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> w) {
    final id = w['id'].toString();
    final key = _key(iface['id'].toString(), id);
    final style = Map<String, dynamic>.from((w['style'] as Map?) ?? const {});
    final fg = _color(style['color'], fallback: const Color(0xFF111827));
    final bg = _color(style['background']);
    final fontSize = (style['fontSize'] as num?)?.toDouble() ?? 14.0;
    final radius = (style['radius'] as num?)?.toDouble() ?? 0.0;
    final borderColor = _color(style['borderColor']);
    final borderWidth = (style['borderWidth'] as num?)?.toDouble() ?? 0.0;
    final align = switch (style['align']?.toString()) { 'center' => TextAlign.center, 'right' => TextAlign.right, _ => TextAlign.left };
    final weight = style['fontWeight'] == 'bold' ? FontWeight.bold : FontWeight.normal;
    final text = textOverrides[key] ?? w['text']?.toString() ?? '';
    final rawIcon = w['icon']?.toString() ?? '';
    final textWidget = Text(text, textAlign: align, overflow: TextOverflow.ellipsis, style: TextStyle(color: fg, fontSize: fontSize, fontWeight: weight));
    Widget content;
    switch (w['type']?.toString()) {
      case 'button':
        content = SizedBox.expand(child: FilledButton(
          style: FilledButton.styleFrom(backgroundColor: bg == Colors.transparent ? null : bg, foregroundColor: fg, padding: EdgeInsets.zero, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius))),
          onPressed: () async { await _runAction(context, iface, w); await _runEvents(context, iface, w, 'click'); },
          child: Row(mainAxisAlignment: MainAxisAlignment.center, mainAxisSize: MainAxisSize.min, children: [if (_iconData(rawIcon) != null) _icon(rawIcon, fg), if (_iconData(rawIcon) != null) const SizedBox(width: 6), Flexible(child: Text(text, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: fontSize, fontWeight: weight))) ]),
        ));
        break;
      case 'input':
        final validation = Map<String, dynamic>.from((w['validation'] as Map?) ?? const {});
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {});
        final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? '';
        final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)] : null;
        if (boundInitial != null && _controller(key).text.isEmpty) _controller(key).text = boundInitial.toString();
        content = TextField(controller: _controller(key), keyboardType: w['inputKind'] == 'number' ? TextInputType.number : w['inputKind'] == 'email' ? TextInputType.emailAddress : TextInputType.text,
          onChanged: (value) { if (modelId.isNotEmpty && field.isNotEmpty) { boundValues[_bindingKey(modelId, field)] = value; _writeBoundValue(iface, w, value); } _runEvents(context, iface, w, 'change'); },
          onSubmitted: (_) => _runEvents(context, iface, w, 'submit'),
          style: TextStyle(color: fg, fontSize: fontSize), decoration: InputDecoration(hintText: text, isDense: true, filled: bg != Colors.transparent, fillColor: bg == Colors.transparent ? null : bg, border: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: BorderSide(color: borderColor, width: borderWidth)), contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8)),
          maxLength: validation['maxLength'] is num ? (validation['maxLength'] as num).toInt() : null);
        break;
      case 'checkbox':
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)] : null;
        if (boundInitial != null && !checkboxValues.containsKey(key)) checkboxValues[key] = boundInitial == true || boundInitial.toString() == 'true';
        content = CheckboxListTile(value: checkboxValues[key] ?? false, onChanged: (v) { final next = v ?? false; setState(() => checkboxValues[key] = next); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, next); _runEvents(context, iface, w, 'change'); }, title: textWidget, contentPadding: EdgeInsets.zero, controlAffinity: ListTileControlAffinity.leading, dense: true);
        break;
      case 'switch':
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)] : null;
        if (boundInitial != null && !switchValues.containsKey(key)) switchValues[key] = boundInitial == true || boundInitial.toString() == 'true';
        content = SwitchListTile(value: switchValues[key] ?? false, onChanged: (next) { setState(() => switchValues[key] = next); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, next); _runEvents(context, iface, w, 'change'); }, title: textWidget, contentPadding: const EdgeInsets.symmetric(horizontal: 4), dense: true);
        break;
      case 'radio':
        final radioOptions = (w['options'] as List? ?? const []).map((item) => item.toString()).where((item) => item.isNotEmpty).toList();
        final radioBinding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final radioModel = radioBinding['modelId']?.toString() ?? ''; final radioField = radioBinding['field']?.toString() ?? '';
        final radioSelected = radioValues[key] ?? (radioModel.isNotEmpty && radioField.isNotEmpty ? boundValues[_bindingKey(radioModel, radioField)]?.toString() : null) ?? (radioOptions.isNotEmpty ? radioOptions.first : '');
        content = Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [if (text.isNotEmpty) Text(text, style: TextStyle(color: fg, fontSize: fontSize)), for (final option in radioOptions) RadioListTile<String>(value: option, groupValue: radioSelected, dense: true, contentPadding: EdgeInsets.zero, title: Text(option, style: TextStyle(color: fg, fontSize: fontSize)), onChanged: (value) { if (value == null) return; setState(() => radioValues[key] = value); if (radioModel.isNotEmpty && radioField.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); })]);
        break;
      case 'dropdown':
      case 'select':
        final options = (w['options'] as List? ?? const []).map((item) => item.toString()).where((item) => item.isNotEmpty).toSet().toList();
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? boundValues[_bindingKey(modelId, field)]?.toString() : null;
        final desired = dropdownValues[key] ?? boundInitial;
        final selected = desired != null && options.contains(desired) ? desired : (options.isNotEmpty ? options.first : null);
        content = options.isEmpty ? TextField(controller: _controller(key), decoration: InputDecoration(hintText: text, isDense: true, border: const OutlineInputBorder()), onChanged: (value) { if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); }) : DropdownButtonFormField<String>(value: selected, isExpanded: true, decoration: InputDecoration(labelText: text.isNotEmpty ? text : null, isDense: true, border: const OutlineInputBorder()), items: [for (final option in options) DropdownMenuItem<String>(value: option, child: Text(option, overflow: TextOverflow.ellipsis))], onChanged: (value) { if (value == null) return; setState(() => dropdownValues[key] = value); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); });
        break;
      case 'slider':
        final minValue = (w['min'] as num? ?? 0).toDouble(); final maxValue = (w['max'] as num? ?? 100).toDouble(); final safeMax = maxValue > minValue ? maxValue : minValue + 1;
        final binding = Map<String, dynamic>.from((w['binding'] as Map?) ?? const {}); final modelId = binding['modelId']?.toString() ?? ''; final field = binding['field']?.toString() ?? ''; final boundInitial = modelId.isNotEmpty && field.isNotEmpty ? double.tryParse(boundValues[_bindingKey(modelId, field)]?.toString() ?? '') : null;
        final current = (sliderValues[key] ?? boundInitial ?? minValue).clamp(minValue, safeMax).toDouble();
        content = Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text('$text: ${current.toStringAsFixed(1)}', style: TextStyle(color: fg, fontSize: fontSize)), Slider(value: current, min: minValue, max: safeMax, divisions: ((safeMax - minValue) / ((w['step'] as num? ?? 1).toDouble())).round().clamp(1, 1000).toInt(), onChanged: (value) { setState(() => sliderValues[key] = value); if (modelId.isNotEmpty && field.isNotEmpty) _writeBoundValue(iface, w, value); _runEvents(context, iface, w, 'change'); })]);
        break;
      case 'kpi':
        final fallbackValue = (w['kpiValue'] as num?)?.toDouble() ?? 12480.0;
        final trend = (w['kpiTrend'] as num?)?.toDouble() ?? 0.0;
        final unit = w['kpiUnit']?.toString() ?? 'FC';
        final modelId = w['kpiDataModelId']?.toString() ?? '';
        final field = w['kpiField']?.toString() ?? '';
        final aggregation = w['kpiAggregation']?.toString() ?? 'sum';
        content = modelId.isEmpty ? _kpiCard(text, fallbackValue, trend, unit, fg) : FutureBuilder<List<Map<String, dynamic>>>(future: _readRecords(modelId), builder: (context, snapshot) { if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator()); if (snapshot.hasError) return _dataErrorCard(text, snapshot.error, fg, () { if (mounted) setState(() {}); }); final rows = snapshot.data ?? const <Map<String, dynamic>>[]; final numbers = rows.map((r) => r[field]).whereType<num>().map((n) => n.toDouble()).where((n) => n.isFinite).toList(); double value = fallbackValue; if (aggregation == 'count') { value = rows.length.toDouble(); } else if (numbers.isNotEmpty) { value = switch (aggregation) { 'avg' => numbers.reduce((a,b) => a+b) / numbers.length, 'min' => numbers.reduce((a,b) => a < b ? a : b), 'max' => numbers.reduce((a,b) => a > b ? a : b), _ => numbers.fold<double>(0, (a,b) => a+b) }; } else { value = 0; } return _kpiCard(text, value, trend, unit, fg, onRefresh: () { if (mounted) setState(() {}); }); });
        break;
      case 'chart':
        final chartKind = ['bar', 'line', 'pie'].contains(w['chartKind']) ? w['chartKind'].toString() : 'bar';
        final modelId = w['chartDataModelId']?.toString() ?? '';
        final labelField = w['chartLabelField']?.toString() ?? '';
        final valueField = w['chartValueField']?.toString() ?? '';
        final chartColor = const Color(0xFF2563EB);
        content = modelId.isEmpty ? _chartCard(text, (w['chartLabels'] as List? ?? const ['Jan', 'Fév', 'Mar', 'Avr', 'Mai']).map((e) => e.toString()).toList(), (w['chartValues'] as List? ?? const [12, 19, 14, 27, 22]).whereType<num>().map((e) => e.toDouble()).take(20).toList(), chartKind, chartColor, fg, fontSize) : FutureBuilder<List<Map<String, dynamic>>>(future: _readRecords(modelId), builder: (context, snapshot) { if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator()); if (snapshot.hasError) return _dataErrorCard(text, snapshot.error, fg, () { if (mounted) setState(() {}); }); final rows = (snapshot.data ?? const <Map<String, dynamic>>[]).toList().reversed.toList(); final pairs = rows.map((r) => (label: (r[labelField] ?? '').toString(), value: r[valueField])).where((pair) => pair.value is num && (pair.value as num).toDouble().isFinite).take(20).toList(); final labels = pairs.map((pair) => pair.label).toList(); final values = pairs.map((pair) => (pair.value as num).toDouble()).toList(); return _chartCard(text, labels, values, chartKind, chartColor, fg, fontSize, onRefresh: () { if (mounted) setState(() {}); }); });
        break;
      case 'table':
        content = _buildDataTable(context, iface, w, text, TextStyle(color: fg, fontSize: fontSize, fontWeight: weight));
        break;
      case 'panel':
        content = Align(alignment: Alignment.topLeft, child: SingleChildScrollView(child: textWidget));
        break;
      default:
        content = Align(alignment: switch (style['align']?.toString()) { 'center' => Alignment.center, 'right' => Alignment.centerRight, _ => Alignment.centerLeft }, child: rawIcon.isNotEmpty ? Row(mainAxisSize: MainAxisSize.min, children: [_icon(rawIcon, fg), const SizedBox(width: 6), Flexible(child: textWidget)]) : textWidget);
    }
    return Container(decoration: BoxDecoration(color: bg == Colors.transparent ? null : bg, borderRadius: BorderRadius.circular(radius), border: borderWidth > 0 ? Border.all(color: borderColor, width: borderWidth) : null), child: content);
  }

  Widget _dataErrorCard(String text, Object? error, Color fg, VoidCallback onRetry) => Padding(padding: const EdgeInsets.all(10), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.w600)), const SizedBox(height: 6), Text('Impossible de lire les données.', style: TextStyle(color: fg.withValues(alpha: .7), fontSize: 11)), IconButton(tooltip: 'Réessayer', onPressed: onRetry, icon: const Icon(Icons.refresh))]));

  Widget _kpiCard(String text, double value, double trend, String unit, Color fg, {VoidCallback? onRefresh}) => Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [Row(children: [Expanded(child: Text(text, style: TextStyle(color: fg.withValues(alpha: .72), fontSize: 12))), if (onRefresh != null) IconButton(tooltip: 'Actualiser les données', visualDensity: VisualDensity.compact, onPressed: onRefresh, icon: const Icon(Icons.refresh, size: 18))]), const SizedBox(height: 8), FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text('${value.toStringAsFixed(value == value.roundToDouble() ? 0 : 2)} $unit', style: TextStyle(color: fg, fontSize: 28, fontWeight: FontWeight.bold))), const SizedBox(height: 6), Text('${trend >= 0 ? '▲' : '▼'} ${trend.abs().toStringAsFixed(1)}% vs période précédente', style: TextStyle(color: trend >= 0 ? const Color(0xFF15803D) : const Color(0xFFB91C1C), fontSize: 11, fontWeight: FontWeight.w600))]));

  Widget _chartCard(String text, List<String> labels, List<double> values, String chartKind, Color chartColor, Color fg, double fontSize, {VoidCallback? onRefresh}) => Padding(padding: const EdgeInsets.all(10), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Row(children: [Expanded(child: Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.w600, fontSize: fontSize))), if (onRefresh != null) IconButton(tooltip: 'Actualiser les données', visualDensity: VisualDensity.compact, onPressed: onRefresh, icon: const Icon(Icons.refresh, size: 18))]), const SizedBox(height: 8), Expanded(child: values.isEmpty ? Center(child: Text('Aucune donnée', style: TextStyle(color: fg.withValues(alpha: .7)))) : CustomPaint(painter: _BerkiosChartPainter(kind: chartKind, values: values, color: chartColor), child: const SizedBox.expand())), if (chartKind != 'pie' && labels.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [for (var i = 0; i < values.length; i++) Expanded(child: Text(i < labels.length ? labels[i] : 'S${i + 1}', textAlign: TextAlign.center, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 9, color: fg)))]))]));

  String _resolveTemplate(String source, Map<String, dynamic> iface, {bool urlValues = false}) {
    final widgets = (iface['widgets'] as List? ?? const []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    return source.replaceAllMapped(RegExp(r'\{\{([a-zA-Z0-9_-]+)\}\}'), (match) {
      final name = match.group(1) ?? '';
      Map<String, dynamic>? widget;
      for (final candidate in widgets) { if (candidate['name']?.toString() == name) { widget = candidate; break; } }
      if (widget == null) return match.group(0) ?? '';
      final key = _key(iface['id'].toString(), widget['id'].toString());
      final value = widget['type'] == 'input' ? _controller(key).text : widget['type'] == 'checkbox' ? (checkboxValues[key] ?? false).toString() : widget['type'] == 'switch' ? (switchValues[key] ?? false).toString() : (widget['type'] == 'dropdown' || widget['type'] == 'select') ? (dropdownValues[key] ?? '') : widget['type'] == 'radio' ? (radioValues[key] ?? '') : widget['type'] == 'slider' ? (sliderValues[key] ?? 0).toString() : (widget['text']?.toString() ?? '');
      final encoded = jsonEncode(value);
      return urlValues ? Uri.encodeComponent(value) : encoded.substring(1, encoded.length - 1);
    });
  }

  Future<void> _runEvents(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> widget, String eventName) async {
    final events = (widget['events'] as List? ?? const []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).where((e) => e['event']?.toString() == eventName).toList();
    for (final event in events) {
      for (final raw in (event['actions'] as List? ?? const [])) {
        if (raw is! Map) continue;
        final action = Map<String, dynamic>.from(raw);
        final type = action['type']?.toString() ?? 'none';
        if (type == 'data-create' || type == 'data-read' || type == 'data-update' || type == 'data-delete') {
          try {
            final modelId = action['modelId']?.toString() ?? '';
            if (modelId.isEmpty) throw StateError('modelId est obligatoire pour une action de données.');
            final recordId = action['recordId']?.toString() ?? '';
            if (type == 'data-create') { await _createRecord(modelId, _actionValues(action['values'], iface)); }
            else if (type == 'data-read') { final records = await _readRecords(modelId); final target = action['targetWidgetId']?.toString(); if (target != null && target.isNotEmpty) setState(() => textOverrides[_key(iface['id'].toString(), target)] = jsonEncode(records)); }
            else if (type == 'data-update') { if (recordId.isEmpty) throw StateError('recordId est obligatoire pour data-update.'); await _updateRecord(modelId, recordId, _actionValues(action['values'], iface)); }
            else { if (recordId.isEmpty) throw StateError('recordId est obligatoire pour data-delete.'); await _deleteRecord(modelId, recordId); }
            if (type == 'data-read') {
              final refreshTarget = action['targetWidgetId']?.toString();
              if (refreshTarget != null && refreshTarget.isNotEmpty) {
                Map<String, dynamic>? targetWidget;
                for (final item in (iface['widgets'] as List? ?? const [])) { if (item is Map && item['id']?.toString() == refreshTarget) { targetWidget = Map<String, dynamic>.from(item); break; } }
                if (targetWidget != null && targetWidget['type'] == 'table') await _refreshTable(iface, targetWidget, modelId);
              }
            } else {
              await _refreshModelTables(modelId);
            }
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(type == 'data-create' ? 'Données enregistrées dans SQLite.' : type == 'data-read' ? 'Lecture SQLite terminée.' : type == 'data-update' ? 'Enregistrement mis à jour.' : 'Enregistrement supprimé.')));
          } catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur de données : $e'))); }
        } else if (type == 'message') {
          final localizedMessages = action['messages'] as Map?;
          final language = (project['primaryLanguage']?.toString() ?? 'fr').toLowerCase().split(RegExp('[-_]')).first;
          final localizedMessage = localizedMessages?[language]?.toString() ?? localizedMessages?['fr']?.toString() ?? localizedMessages?['en']?.toString() ?? action['message']?.toString() ?? '';
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(localizedMessage)));
        } else if (type == 'show-widget' || type == 'hide-widget' || type == 'toggle-widget') {
          final target = action['targetWidgetId']?.toString();
          if (target != null) setState(() => visibility[_key(iface['id'].toString(), target)] = type == 'show-widget' ? true : type == 'hide-widget' ? false : !(visibility[_key(iface['id'].toString(), target)] ?? true));
        } else if (type == 'open-interface') {
          final target = action['targetInterfaceId']?.toString();
          if (target != null && interfaces.any((e) => e['id'].toString() == target)) setState(() => currentInterfaceId = target);
        } else if (type == 'reset-form') {
          for (final item in (iface['widgets'] as List? ?? const [])) { if (item is Map && item['type'] == 'input') _controller(_key(iface['id'].toString(), item['id'].toString())).clear(); }
          setState(() {});
        }
      }
    }
  }

  List<String> _validateInterface(Map<String, dynamic> iface) {
    final errors = <String>[];
    for (final raw in (iface['widgets'] as List? ?? const [])) {
      if (raw is! Map) continue;
      final widget = Map<String, dynamic>.from(raw);
      if (widget['type'] != 'input') continue;
      final validation = Map<String, dynamic>.from((widget['validation'] as Map?) ?? const {});
      final value = _controller(_key(iface['id'].toString(), widget['id'].toString())).text;
      final label = widget['text']?.toString().trim().isNotEmpty == true ? widget['text'].toString() : 'Champ';
      final customMessage = validation['message']?.toString();
      if (validation['required'] == true && value.trim().isEmpty) {
        errors.add(customMessage?.isNotEmpty == true ? customMessage! : '$label : ce champ est obligatoire.');
        continue;
      }
      if (value.isEmpty) continue;
      final minLength = validation['minLength'];
      final maxLength = validation['maxLength'];
      if (minLength is num && value.length < minLength.toInt()) errors.add('$label : minimum ${minLength.toInt()} caractères.');
      if (maxLength is num && value.length > maxLength.toInt()) errors.add('$label : maximum ${maxLength.toInt()} caractères.');
      final inputKind = widget['inputKind']?.toString() ?? 'text';
      if (inputKind == 'email' && !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value)) errors.add('$label : adresse e-mail invalide.');
      if (inputKind == 'number') {
        final number = num.tryParse(value);
        if (number == null) {
          errors.add('$label : valeur numérique invalide.');
        } else {
          final min = validation['min']; final max = validation['max'];
          if (min is num && number < min) errors.add('$label : la valeur doit être supérieure ou égale à $min.');
          if (max is num && number > max) errors.add('$label : la valeur doit être inférieure ou égale à $max.');
        }
      }
      final pattern = validation['pattern']?.toString() ?? '';
      if (pattern.isNotEmpty) {
        try { if (!RegExp(pattern).hasMatch(value)) errors.add(customMessage?.isNotEmpty == true ? customMessage! : '$label : format invalide.'); }
        catch (_) { errors.add('$label : règle de validation invalide dans le projet.'); }
      }
    }
    return errors;
  }

  Future<void> _runAction(BuildContext context, Map<String, dynamic> iface, Map<String, dynamic> widget) async {
    final action = Map<String, dynamic>.from((widget['buttonAction'] as Map?) ?? const {'type': 'none'});
    final type = action['type']?.toString() ?? 'none';
    final targetWidget = action['targetWidgetId']?.toString();
    final targetInterface = action['targetInterfaceId']?.toString();
    switch (type) {
      case 'data-create':
      case 'data-read':
      case 'data-update':
      case 'data-delete':
        try {
          final modelId = action['modelId']?.toString() ?? '';
          if (modelId.isEmpty) throw StateError('modelId est obligatoire.');
          final recordId = action['recordId']?.toString() ?? '';
          if (type == 'data-create') { await _createRecord(modelId, _actionValues(action['values'], iface)); }
          else if (type == 'data-read') { final records = await _readRecords(modelId); final target = action['targetWidgetId']?.toString(); if (target != null && target.isNotEmpty) setState(() => textOverrides[_key(iface['id'].toString(), target)] = jsonEncode(records)); }
          else if (type == 'data-update') { if (recordId.isEmpty) throw StateError('recordId est obligatoire.'); await _updateRecord(modelId, recordId, _actionValues(action['values'], iface)); }
          else { if (recordId.isEmpty) throw StateError('recordId est obligatoire.'); await _deleteRecord(modelId, recordId); }
          if (type == 'data-read') {
            if (targetWidget != null && targetWidget.isNotEmpty) {
              Map<String, dynamic>? table;
              for (final raw in (iface['widgets'] as List? ?? const [])) { if (raw is Map && raw['id']?.toString() == targetWidget) { table = Map<String, dynamic>.from(raw); break; } }
              if (table != null && table['type'] == 'table') await _refreshTable(iface, table, modelId);
            }
          } else {
            await _refreshModelTables(modelId);
          }
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(type == 'data-create' ? 'Données enregistrées dans SQLite.' : type == 'data-read' ? 'Lecture SQLite terminée.' : type == 'data-update' ? 'Enregistrement mis à jour.' : 'Enregistrement supprimé.')));
        } catch (e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur SQLite : $e'))); }
        break;
      case 'message':
        final message = action['message']?.toString() ?? widget['text']?.toString() ?? '';
        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
        break;
      case 'show-widget':
      case 'hide-widget':
      case 'toggle-widget':
        if (targetWidget == null) break;
        final key = _key(iface['id'].toString(), targetWidget);
        setState(() => visibility[key] = type == 'show-widget' ? true : type == 'hide-widget' ? false : !(visibility[key] ?? true));
        break;
      case 'open-interface':
        if (targetInterface == null || !interfaces.any((e) => e['id'].toString() == targetInterface)) break;
        final target = _interface(targetInterface);
        if (target['kind'] == 'modal') {
          await showDialog<void>(context: context, builder: (dialogContext) => Dialog(child: SizedBox(width: ((target['canvas'] as Map?)?['width'] as num?)?.toDouble() ?? 520, height: ((target['canvas'] as Map?)?['height'] as num?)?.toDouble() ?? 380, child: _canvas(dialogContext, target))));
        } else if (target['kind'] == 'drawer') {
          await showGeneralDialog<void>(context: context, barrierDismissible: true, barrierLabel: 'Fermer le panneau', pageBuilder: (dialogContext, a, b) => Align(alignment: Alignment.centerRight, child: Material(elevation: 12, child: SizedBox(width: ((target['canvas'] as Map?)?['width'] as num?)?.toDouble() ?? 380, height: double.infinity, child: _canvas(dialogContext, target)))));
        } else {
          setState(() => currentInterfaceId = targetInterface);
        }
        break;
      case 'close-interface':
        if (Navigator.of(context).canPop()) { Navigator.of(context).pop(); } else { setState(() => currentInterfaceId = mainInterfaceId); }
        break;
      case 'reset-form':
        for (final w in (iface['widgets'] as List? ?? const [])) {
          final map = Map<String, dynamic>.from(w as Map);
          if (map['type'] == 'input') _controller(_key(iface['id'].toString(), map['id'].toString())).clear();
          if (map['type'] == 'checkbox') checkboxValues[_key(iface['id'].toString(), map['id'].toString())] = false;
              if (map['type'] == 'switch') switchValues[_key(iface['id'].toString(), map['id'].toString())] = false;
              if (map['type'] == 'dropdown' || map['type'] == 'select') dropdownValues.remove(_key(iface['id'].toString(), map['id'].toString()));
              if (map['type'] == 'slider') sliderValues.remove(_key(iface['id'].toString(), map['id'].toString()));
        }
        setState(() {});
        break;
      case 'submit-form':
        final errors = _validateInterface(iface);
        if (errors.isNotEmpty) {
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errors.take(4).join('\n'))));
          break;
        }
        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Formulaire valide et soumis.')));
        await _runEvents(context, iface, widget, 'submit');
        break;
      case 'api-request':
        try {
          final url = Uri.parse(_resolveTemplate(action['apiUrl']?.toString() ?? '', iface, urlValues: true));
          final client = HttpClient();
          final request = await client.openUrl(action['apiMethod']?.toString() ?? 'GET', url);
          request.headers.set(HttpHeaders.acceptHeader, 'application/json');
          final rawBody = action['apiBody']?.toString();
          final body = rawBody == null ? null : _resolveTemplate(rawBody, iface);
          if (body != null && body.isNotEmpty) { request.headers.contentType = ContentType.json; request.write(body); }
          final response = await request.close();
          final responseText = await response.transform(utf8.decoder).join();
          client.close();
          final responseTarget = action['responseTargetWidgetId']?.toString();
          if (responseTarget != null && responseTarget.isNotEmpty) {
            setState(() => textOverrides[_key(iface['id'].toString(), responseTarget)] = responseText);
          }
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('API ${response.statusCode}: ${responseText.isEmpty ? 'requête terminée' : responseText.substring(0, responseText.length > 180 ? 180 : responseText.length)}')));
        } catch (e) {
          if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Erreur API : $e')));
        }
        break;
      case 'excel-read':
      case 'excel-write':
        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Les actions Excel nécessitent une intégration spécifique à la plateforme et ne sont pas disponibles dans cette application Flutter autonome.')));
        break;
      case 'none':
      default:
        break;
    }
  }
}
