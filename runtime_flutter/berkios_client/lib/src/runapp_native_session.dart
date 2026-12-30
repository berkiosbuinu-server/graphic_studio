/// Session RunApp hors connexion : extrait le package et appelle le moteur Rust embarqué.
import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

import 'runapp_archive.dart';
import 'runtime_ffi.dart';

class RunAppNativeSession {
  RunAppNativeSession._(this.runtime, this.packageRoot, this.manifest, this._sourceWorkbookPath, this.modules);

  final BerkiosNativeRuntime runtime;
  final String packageRoot;
  final Map<String, dynamic> manifest;
  final String _sourceWorkbookPath;
  String? _stateWorkbookPath;
  String get workbookPath => _stateWorkbookPath ?? _sourceWorkbookPath;
  final List<Map<String, dynamic>> modules;

  static Future<RunAppNativeSession> open({
    required File runappFile,
    required Directory applicationSupportDirectory,
    BerkiosNativeRuntime? runtime,
  }) async {
    final root = Directory(p.join(applicationSupportDirectory.path, 'runapp_${DateTime.now().microsecondsSinceEpoch}'));
    final extracted = await RunAppArchive.extract(runappFile, root);
    final moduleList = <Map<String, dynamic>>[];
    final vbaDir = Directory(p.join(root.path, 'vba'));
    if (await vbaDir.exists()) {
      await for (final entity in vbaDir.list(followLinks: false)) {
        if (entity is! File) continue;
        final ext = p.extension(entity.path).toLowerCase();
        if (!const {'.bas', '.cls', '.frm', '.txt', '.vba'}.contains(ext)) continue;
        moduleList.add({
          'name': p.basenameWithoutExtension(entity.path),
          'kind': ext == '.frm' ? 'form' : 'module',
          'code': await entity.readAsString(encoding: utf8),
        });
      }
    }
    return RunAppNativeSession._(
      runtime ?? BerkiosNativeRuntime.open(),
      extracted['root'] as String,
      Map<String, dynamic>.from(extracted['manifest'] as Map),
      extracted['workbook_path'] as String,
      moduleList,
    );
  }

  Map<String, dynamic> state() => recalculate();

  Map<String, dynamic> recalculate({Map<String, dynamic> edits = const {}}) {
    final result = runtime.execute({
      'command': 'recalculate',
      'workbook': workbookPath,
      'edits': edits,
    });
    _persistResult(result);
    return result;
  }

  Map<String, dynamic> executeMacro(String macro, {
    Map<String, dynamic> edits = const {},
    List<String> inputs = const [],
    Map<String, dynamic> controls = const {},
    String? activeSheet,
    List<String> shownForms = const [],
  }) {
    final result = runtime.execute({
      'command': 'execute_macro',
      'workbook': workbookPath,
      'modules': modules,
      'macro': macro,
      'edits': edits,
      'inputs': inputs,
      'controls': controls,
      'active_sheet': activeSheet,
      'shown_forms': shownForms,
      'max_steps': 2000000,
    });
    _persistResult(result);
    return result;
  }

  void _persistResult(Map<String, dynamic> result) {
    final workbook = result['workbook'];
    if (workbook is! Map<String, dynamic>) return;
    final stateFile = File(p.join(packageRoot, 'state.json'));
    stateFile.writeAsStringSync(jsonEncode(workbook), flush: true);
    _stateWorkbookPath = stateFile.path;
  }

  Map<String, dynamic> formEvent(String form, String proc, {
    Map<String, dynamic> controls = const {},
    Map<String, dynamic> edits = const {},
    List<String> inputs = const [],
    String? activeSheet,
    List<String> shownForms = const [],
  }) {
    final flattened = <String, dynamic>{};
    for (final entry in controls.entries) {
      if (entry.value is Map) {
        for (final property in (entry.value as Map).entries) {
          flattened['$form.${entry.key}.${property.key.toString().toLowerCase()}'] = property.value;
        }
      }
    }
    return executeMacro('$form.$proc', edits: edits, inputs: inputs, controls: flattened,
      activeSheet: activeSheet, shownForms: shownForms);
  }

  Map<String, dynamic> listMacros() => runtime.execute({
    'command': 'list_macros',
    'workbook': workbookPath,
    'modules': modules,
  });

  Future<void> dispose({bool deletePackage = false}) async {
    if (deletePackage) {
      final dir = Directory(packageRoot);
      if (await dir.exists()) await dir.delete(recursive: true);
    }
  }
}
