/// Client Flutter du runtime RunApp partagé (Cloud ExcelPro ou runner local).
/// Disponible sur Android, Windows, macOS et Linux ; ne dépend pas du moteur de rendu BRP.
import 'dart:convert';
import 'dart:io';
import 'dart:math';

class RunAppApiException implements Exception {
  RunAppApiException(this.message, {this.statusCode, this.payload});
  final String message;
  final int? statusCode;
  final Object? payload;
  @override
  String toString() => 'RunAppApiException($statusCode): $message';
}

class RunAppApiClient {
  RunAppApiClient.cloud({
    this.baseUrl = 'https://excelpro-api.berkios.online',
    required this.accessToken,
    HttpClient? httpClient,
  })  : mode = RunAppMode.cloud,
        runnerToken = null,
        _http = httpClient ?? HttpClient();

  RunAppApiClient.local({
    required this.baseUrl,
    required this.runnerToken,
    HttpClient? httpClient,
  })  : mode = RunAppMode.local,
        accessToken = null,
        _http = httpClient ?? HttpClient();

  final RunAppMode mode;
  final String baseUrl;
  final String? accessToken;
  final String? runnerToken;
  final HttpClient _http;
  String? sessionId;

  Future<Map<String, dynamic>> createSession(File runapp) async {
    if (mode != RunAppMode.cloud) {
      throw StateError('Le runner local charge un package .runapp décompressé au démarrage.');
    }
    final bytes = await runapp.readAsBytes();
    final boundary = 'berkios-${Random.secure().nextInt(1 << 32)}';
    final filename = runapp.uri.pathSegments.isEmpty ? 'application.runapp' : runapp.uri.pathSegments.last;
    final head = '--$boundary\r\nContent-Disposition: form-data; name="file"; filename="$filename"\r\n'
        'Content-Type: application/vnd.berkios.runapp+zip\r\n\r\n';
    final tail = '\r\n--$boundary--\r\n';
    final request = await _http.postUrl(Uri.parse('$baseUrl/api/v1/runtime/sessions'));
    _headers(request);
    request.headers.set(HttpHeaders.contentTypeHeader, 'multipart/form-data; boundary=$boundary');
    request.add(utf8.encode(head));
    request.add(bytes);
    request.add(utf8.encode(tail));
    final result = await _decode(await request.close());
    sessionId = result['session_id'] as String?;
    return result;
  }

  Future<Map<String, dynamic>> state() => mode == RunAppMode.local
      ? _json('GET', '/api/preview')
      : _session('GET', '/state');

  Future<Map<String, dynamic>> recalculate({Map<String, dynamic> edits = const {}}) =>
      mode == RunAppMode.local
          ? _json('POST', '/api/recalc', {'edits': edits})
          : _session('POST', '/recalculate', {'edits': edits});

  Future<Map<String, dynamic>> executeMacro(String macro, {
    Map<String, dynamic> edits = const {},
    List<String> inputs = const [],
    Map<String, dynamic> controls = const {},
    String? activeSheet,
    List<String> shownForms = const [],
  }) {
    final body = {'macro': macro, 'edits': edits, 'inputs': inputs, 'controls': controls,
      'active_sheet': activeSheet, 'shown_forms': shownForms};
    return mode == RunAppMode.local
        ? _json('POST', '/api/macro', body)
        : _session('POST', '/macros/execute', body);
  }

  Future<Map<String, dynamic>> formEvent(String form, String proc, {
    Map<String, dynamic> controls = const {},
    Map<String, dynamic> edits = const {},
    List<String> inputs = const [],
    String? activeSheet,
    List<String> shownForms = const [],
  }) {
    final body = {'form': form, 'proc': proc, 'controls': controls, 'edits': edits,
      'inputs': inputs, 'active_sheet': activeSheet, 'shown_forms': shownForms};
    return mode == RunAppMode.local
        ? _json('POST', '/api/form-event', body)
        : _session('POST', '/forms/events', body);
  }

  Future<void> close() async {
    if (mode == RunAppMode.cloud && sessionId != null) {
      await _session('DELETE', '');
    } else if (mode == RunAppMode.local) {
      await _json('POST', '/api/quit', {});
    }
    sessionId = null;
  }

  Future<Map<String, dynamic>> _session(String method, String suffix, [Object? body]) {
    if (sessionId == null) throw StateError('Aucune session RunApp active.');
    return _json(method, '/api/v1/runtime/sessions/$sessionId$suffix', body);
  }

  Future<Map<String, dynamic>> _json(String method, String path, [Object? body]) async {
    final uri = Uri.parse('$baseUrl$path');
    final request = await _http.openUrl(method, uri);
    _headers(request);
    if (body != null) {
      request.headers.contentType = ContentType.json;
      request.write(jsonEncode(body));
    }
    return _decode(await request.close());
  }

  void _headers(HttpClientRequest request) {
    if (mode == RunAppMode.cloud && accessToken != null) {
      request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $accessToken');
    }
    if (mode == RunAppMode.local && runnerToken != null) {
      request.headers.set('x-runner-token', runnerToken);
    }
  }

  Future<Map<String, dynamic>> _decode(HttpClientResponse response) async {
    final text = await utf8.decoder.bind(response).join();
    Object? decoded;
    try { decoded = text.isEmpty ? <String, dynamic>{} : jsonDecode(text); }
    catch (_) { decoded = text; }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded is Map ? (decoded['detail'] ?? decoded['error'] ?? decoded['message']) : decoded;
      throw RunAppApiException('$message', statusCode: response.statusCode, payload: decoded);
    }
    if (decoded is Map<String, dynamic>) return decoded;
    throw RunAppApiException('Réponse JSON inattendue', statusCode: response.statusCode, payload: decoded);
  }

  void dispose() => _http.close(force: true);
}

enum RunAppMode { cloud, local }
