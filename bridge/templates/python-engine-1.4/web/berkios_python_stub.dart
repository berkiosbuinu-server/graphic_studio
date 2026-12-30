// Non-Web implementation selected by Dart conditional import.
Future<Map<String, dynamic>> runBerkiosPythonWeb(String code) async => <String, dynamic>{
  'ok': false,
  'stdout': '',
  'stderr': '',
  'error': 'Le runtime Python Pyodide est disponible uniquement dans la version Web.',
};
