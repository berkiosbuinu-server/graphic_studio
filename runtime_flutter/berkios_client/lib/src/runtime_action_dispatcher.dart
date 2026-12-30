/// Relie les runtimeAction des widgets Flutter au moteur Rust partagé.
import 'runapp_native_session.dart';
import 'runtime_api_io.dart';

class RunAppActionDispatcher {
  Map<String, dynamic> _flattenControls(Map<String, dynamic> controls) {
    final out = <String, dynamic>{};
    for (final entry in controls.entries) {
      if (entry.value is Map) {
        for (final property in (entry.value as Map).entries) {
          out['${entry.key}.${property.key}'] = property.value;
        }
      } else {
        out[entry.key] = entry.value;
      }
    }
    return out;
  }

  RunAppActionDispatcher({this.cloudSession, this.nativeSession});

  final RunAppApiClient? cloudSession;
  final RunAppNativeSession? nativeSession;

  Future<Map<String, dynamic>> dispatchFormEvent(String form, String proc, {
    Map<String, dynamic> controls = const {}, Map<String, dynamic> edits = const {},
    List<String> inputs = const [], String? activeSheet, List<String> shownForms = const [],
  }) async {
    if (nativeSession != null) return nativeSession!.formEvent(form, proc, controls: controls, edits: edits,
      inputs: inputs, activeSheet: activeSheet, shownForms: shownForms);
    if (cloudSession != null) return cloudSession!.formEvent(form, proc, controls: controls, edits: edits,
      inputs: inputs, activeSheet: activeSheet, shownForms: shownForms);
    throw StateError('Aucun runtime RunApp connecté.');
  }

  Future<Map<String, dynamic>> dispatch(
    Map<String, dynamic> action, {
    Map<String, dynamic> edits = const {},
    Map<String, dynamic> controls = const {},
    List<String> inputs = const [],
    String? activeSheet,
    List<String> shownForms = const [],
  }) async {
    if (action['engine'] != 'berkios-excel-runtime' || action['type'] != 'macro') {
      throw StateError('Action RunApp non reconnue.');
    }
    final entry = action['entry'];
    if (entry is! String || entry.isEmpty) throw StateError('Point d’entrée VBA manquant.');
    if (nativeSession != null) {
      return nativeSession!.executeMacro(entry, edits: edits, inputs: inputs, controls: _flattenControls(controls),
        activeSheet: activeSheet, shownForms: shownForms);
    }
    if (cloudSession != null) {
      return cloudSession!.executeMacro(entry, edits: edits, inputs: inputs, controls: _flattenControls(controls),
        activeSheet: activeSheet, shownForms: shownForms);
    }
    throw StateError('Aucun runtime RunApp connecté.');
  }
}
