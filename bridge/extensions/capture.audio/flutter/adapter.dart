// Enregistreur audio / notes vocales BERKIOS. Les notes sont rattachées à la ligne sélectionnée du tableau
// lié au modèle (captureModelId) et stockées dans le dossier de l’application :
//   berkios_voice_notes/<modèle>/<ligne>/note-<horodatage>-<durée ms>.m4a
class BerkiosVoiceNote {
  final String path; final int at; final int durationMs;
  const BerkiosVoiceNote(this.path, this.at, this.durationMs);
}

class BerkiosAudioRecorder extends StatefulWidget {
  final Map<String, dynamic> config;
  final BerkiosHost host;
  const BerkiosAudioRecorder({super.key, required this.config, required this.host});
  @override State<BerkiosAudioRecorder> createState() => _BerkiosAudioRecorderState();
}

class _BerkiosAudioRecorderState extends State<BerkiosAudioRecorder> {
  final AudioRecorder _recorder = AudioRecorder();
  final AudioPlayer _player = AudioPlayer();
  List<BerkiosVoiceNote> _notes = [];
  bool _recording = false;
  DateTime _startedAt = DateTime.now();
  Timer? _tick;
  Duration _elapsed = Duration.zero;
  String? _playing;
  String? _error;

  String get _modelId => widget.config['captureModelId']?.toString() ?? '';
  bool get _needsRow => _modelId.isNotEmpty;
  bool get _hasRow => !_needsRow || widget.host.selectedRecordId.isNotEmpty;
  String _safe(String value) => value.replaceAll(RegExp(r'[^A-Za-z0-9_.-]'), '_');

  Future<Directory> _dir() async {
    final docs = await getApplicationDocumentsDirectory();
    final dir = Directory(p.join(docs.path, 'berkios_voice_notes', _needsRow ? _safe(_modelId) : 'libres', _needsRow ? _safe(widget.host.selectedRecordId) : 'notes'));
    await dir.create(recursive: true);
    return dir;
  }

  @override void initState() {
    super.initState();
    _player.onPlayerComplete.listen((_) { if (mounted) setState(() => _playing = null); });
    _load();
  }

  @override void didUpdateWidget(covariant BerkiosAudioRecorder oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.host.selectedRecordId != widget.host.selectedRecordId) { _player.stop(); _playing = null; _load(); }
  }

  @override void dispose() { _tick?.cancel(); _recorder.dispose(); _player.dispose(); super.dispose(); }

  Future<void> _load() async {
    if (!_hasRow) { if (mounted) setState(() => _notes = []); return; }
    try {
      final dir = await _dir();
      final notes = <BerkiosVoiceNote>[];
      await for (final entity in dir.list()) {
        if (entity is! File) continue;
        final m = RegExp(r'^note-(\d+)-(\d+)\.m4a$').firstMatch(p.basename(entity.path));
        if (m != null) notes.add(BerkiosVoiceNote(entity.path, int.parse(m.group(1)!), int.parse(m.group(2)!)));
      }
      notes.sort((a, b) => b.at.compareTo(a.at));
      if (mounted) setState(() => _notes = notes);
    } catch (e) { if (mounted) setState(() => _error = 'Lecture des notes impossible : $e'); }
  }

  Future<void> _start() async {
    if (!_hasRow) { setState(() => _error = 'Sélectionnez d’abord une ligne du tableau.'); return; }
    try {
      if (!await _recorder.hasPermission()) { setState(() => _error = 'Accès au micro refusé : autorisez-le dans les réglages.'); return; }
      await _player.stop();
      final dir = await _dir();
      final temp = p.join(dir.path, 'en-cours.m4a');
      await _recorder.start(const RecordConfig(encoder: AudioEncoder.aacLc), path: temp);
      _startedAt = DateTime.now();
      _tick?.cancel();
      _tick = Timer.periodic(const Duration(milliseconds: 250), (_) { if (mounted) setState(() => _elapsed = DateTime.now().difference(_startedAt)); });
      setState(() { _recording = true; _error = null; _elapsed = Duration.zero; _playing = null; });
    } catch (e) { setState(() => _error = 'Micro indisponible : $e'); }
  }

  Future<void> _stop() async {
    _tick?.cancel();
    try {
      final temp = await _recorder.stop();
      final duration = DateTime.now().difference(_startedAt).inMilliseconds;
      setState(() => _recording = false);
      if (temp == null) return;
      final dir = await _dir();
      final stamp = DateTime.now().millisecondsSinceEpoch;
      final target = p.join(dir.path, 'note-$stamp-$duration.m4a');
      await File(temp).rename(target);
      await _load();
      widget.host.emit(target, 'Note vocale enregistrée (${_format(duration)})');
    } catch (e) { setState(() { _recording = false; _error = 'Enregistrement impossible : $e'; }); }
  }

  Future<void> _toggle(BerkiosVoiceNote note) async {
    try {
      if (_playing == note.path) { await _player.stop(); setState(() => _playing = null); return; }
      await _player.stop();
      await _player.play(DeviceFileSource(note.path));
      setState(() => _playing = note.path);
    } catch (e) { setState(() => _error = 'Lecture impossible : $e'); }
  }

  Future<void> _delete(BerkiosVoiceNote note) async {
    try { if (_playing == note.path) await _player.stop(); await File(note.path).delete(); await _load(); }
    catch (e) { setState(() => _error = 'Suppression impossible : $e'); }
  }

  String _format(int ms) { final total = (ms / 1000).round(); return '${(total ~/ 60).toString().padLeft(2, '0')}:${(total % 60).toString().padLeft(2, '0')}'; }
  String _when(int at) { final d = DateTime.fromMillisecondsSinceEpoch(at); String q(int n) => n.toString().padLeft(2, '0'); return '${q(d.day)}/${q(d.month)} ${q(d.hour)}:${q(d.minute)}'; }

  @override Widget build(BuildContext context) {
    final title = widget.config['text']?.toString() ?? 'Notes vocales';
    final rowLabel = !_needsRow ? 'Notes libres' : (_hasRow ? 'Ligne : ${widget.host.selectedRecordLabel.isNotEmpty ? widget.host.selectedRecordLabel : widget.host.selectedRecordId}' : 'Sélectionnez une ligne du tableau');
    return Padding(padding: const EdgeInsets.all(8), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
      Text(rowLabel, style: TextStyle(fontSize: 12, color: _hasRow ? Colors.grey : Colors.deepOrange)),
      const SizedBox(height: 6),
      Row(children: [
        FilledButton.icon(onPressed: _recording ? _stop : (_hasRow ? _start : null), style: _recording ? FilledButton.styleFrom(backgroundColor: Colors.red) : null, icon: Icon(_recording ? Icons.stop : Icons.mic), label: Text(_recording ? 'Arrêter' : 'Enregistrer')),
        const SizedBox(width: 10),
        if (_recording) Text(_format(_elapsed.inMilliseconds), style: const TextStyle(fontFeatures: [FontFeature.tabularFigures()], color: Colors.red)),
      ]),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_error!, style: const TextStyle(color: Colors.red, fontSize: 12))),
      const SizedBox(height: 6),
      Expanded(child: _notes.isEmpty
        ? Center(child: Text(_hasRow ? 'Aucune note vocale pour cette ligne.' : '', style: const TextStyle(color: Colors.grey)))
        : ListView(children: [for (final note in _notes) ListTile(dense: true, contentPadding: EdgeInsets.zero,
            leading: IconButton(tooltip: _playing == note.path ? 'Arrêter' : 'Écouter', icon: Icon(_playing == note.path ? Icons.stop_circle_outlined : Icons.play_circle_outline), onPressed: () => _toggle(note)),
            title: Text('Note du ${_when(note.at)}'), subtitle: Text(_format(note.durationMs)),
            trailing: IconButton(tooltip: 'Supprimer', icon: const Icon(Icons.delete_outline), onPressed: () => _delete(note)))])),
    ]));
  }
}
