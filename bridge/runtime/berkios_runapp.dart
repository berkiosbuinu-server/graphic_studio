// BERKIOS RunApp (Flutter) : exécute le VBA/les macros du classeur d'origine sur le service cloud ExcelPro.
// Rien n'est traduit : l'application envoie l'événement du composant au runtime (API /api/v1/runtime) et applique le rapport.
// Configuration : assets/runapp_config.json { "cloudUrl": "...", "appId": "..." } (écrit par le Bridge au build).
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:http/http.dart' as http;

class BerkiosRunApp {
  BerkiosRunApp._();
  static final BerkiosRunApp instance = BerkiosRunApp._();

  /// Appelé avec chaque cellule modifiée par le VBA : {sheet, cell, after, formula}. Branché sur le classeur embarqué.
  void Function(List<Map<String, dynamic>> changes)? onChanges;

  String? _cloudUrl, _appId, _sessionId, _sessionToken;
  bool _configLoaded = false;
  Future<void>? _opening;

  Future<void> _loadConfig() async {
    if (_configLoaded) return;
    _configLoaded = true;
    try {
      final cfg = jsonDecode(await rootBundle.loadString('assets/runapp_config.json')) as Map;
      _cloudUrl = (cfg['cloudUrl'] as String?)?.replaceAll(RegExp(r'/+$'), '');
      _appId = cfg['appId'] as String?;
    } catch (_) {}
  }

  Future<String> _session() async {
    await _loadConfig();
    if (_cloudUrl == null || _appId == null || _appId!.isEmpty) {
      throw 'Application non publiée sur le service ExcelPro : le VBA ne peut pas être exécuté.';
    }
    if (_sessionId != null) return _sessionId!;
    _opening ??= () async {
      final r = await http.post(Uri.parse('$_cloudUrl/api/v1/runtime/apps/$_appId/sessions'));
      if (r.statusCode != 200 && r.statusCode != 201) throw _error(r);
      final j = jsonDecode(r.body) as Map;
      _sessionId = j['session_id'] as String;
      _sessionToken = j['session_token'] as String;
    }();
    try { await _opening; } finally { _opening = null; }
    return _sessionId!;
  }

  String _error(http.Response r) {
    try { final d = jsonDecode(utf8.decode(r.bodyBytes)); if (d is Map && d['detail'] != null) return d['detail'].toString(); } catch (_) {}
    return 'Service ExcelPro : erreur HTTP ${r.statusCode}';
  }

  Future<Map<String, dynamic>> _post(String path, Map<String, dynamic> body, {bool retry = true}) async {
    final id = await _session();
    final r = await http.post(Uri.parse('$_cloudUrl/api/v1/runtime/public/sessions/$id/$path'),
        headers: {'content-type': 'application/json', 'x-session-token': _sessionToken ?? ''}, body: jsonEncode(body));
    if (r.statusCode == 404 && retry) { _sessionId = null; return _post(path, body, retry: false); } // session expirée : on la rouvre
    if (r.statusCode != 200) throw _error(r);
    return Map<String, dynamic>.from(jsonDecode(utf8.decode(r.bodyBytes)) as Map);
  }

  Future<void> close() async {
    final id = _sessionId; _sessionId = null;
    if (id == null || _cloudUrl == null) return;
    try { await http.delete(Uri.parse('$_cloudUrl/api/v1/runtime/public/sessions/$id'), headers: {'x-session-token': _sessionToken ?? ''}); } catch (_) {}
  }

  /// Exécute la macro liée à l'événement du composant (clic ou changement). Renvoie true si le composant est lié au runtime.
  Future<bool> runWidget(BuildContext context, Map<String, dynamic> widget, String eventName) async {
    String? entry;
    final events = (widget['runtimeEvents'] as List? ?? const []).whereType<Map>();
    final trigger = eventName == 'click' ? 'ui.click' : eventName == 'change' ? 'ui.change' : '';
    for (final e in events) { if (e['trigger'] == trigger) entry = e['entry']?.toString(); }
    final action = widget['runtimeAction'];
    if (entry == null && eventName == 'click' && action is Map) entry = action['entry']?.toString();
    if (entry == null || entry.isEmpty) return false;
    final messenger = ScaffoldMessenger.maybeOf(context);
    void say(String m) => messenger?.showSnackBar(SnackBar(content: Text(m)));
    try {
      final report = await _post('macros/execute', {'macro': entry});
      for (final m in (report['messages'] as List? ?? const [])) { say(m.toString()); }
      final changes = [for (final c in (report['changes'] as List? ?? const [])) if (c is Map) Map<String, dynamic>.from(c)];
      if (changes.isNotEmpty) onChanges?.call(changes);
      final skipped = ((report['ignored'] as List?)?.length ?? 0) + ((report['parse_errors'] as List?)?.length ?? 0);
      if (skipped > 0) say('$skipped instruction(s) VBA non prises en charge (macro $entry).');
      if (report['status'] != 'ok') say('Macro $entry : ${report['error'] ?? report['status']}');
    } catch (e) {
      say('Macro $entry impossible : $e');
    }
    return true;
  }
}
