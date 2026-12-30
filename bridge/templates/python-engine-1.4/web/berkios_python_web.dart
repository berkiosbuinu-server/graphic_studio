// Dart Web adapter. Import this file only through a conditional import on web builds.
import 'dart:convert';
import 'dart:js_interop';

@JS('berkiosPythonRuntime.run')
external JSPromise<JSString> _runPython(JSString code);

Future<Map<String, dynamic>> runBerkiosPythonWeb(String code) async {
  try {
    final raw = await _runPython(code.toJS).toDart;
    final decoded = jsonDecode(raw.toDart);
    if (decoded is Map<String, dynamic>) return decoded;
    throw StateError('Réponse Pyodide invalide.');
  } catch (error) {
    return <String, dynamic>{
      'ok': false, 'stdout': '', 'stderr': '',
      'error': error.toString(),
    };
  }
}
