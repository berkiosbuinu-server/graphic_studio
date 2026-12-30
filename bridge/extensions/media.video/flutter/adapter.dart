// Adaptateur Flutter du composant « Lecteur vidéo » BERKIOS (media_kit : Windows, macOS, Linux, Android, iOS).
// Le composant se déclare auprès de BerkiosVideoHub (berkios_script.dart) : c'est lui qui joue le média quand le code
// écrit « video jouer », « video position 30 », « {video.temps} »… Les règles de valeurs sont celles du Studio.
class BerkiosVideoPlayer extends StatefulWidget {
  const BerkiosVideoPlayer({super.key, required this.config, required this.host});
  final Map<String, dynamic> config;
  final BerkiosHost host;
  @override State<BerkiosVideoPlayer> createState() => _BerkiosVideoPlayerState();
}

bool _berkiosMediaKitReady = false;

class _BerkiosVideoPlayerState extends State<BerkiosVideoPlayer> implements BerkiosVideoController {
  late final Player _player;
  late final VideoController _video;
  late final String _id;
  StreamSubscription<String>? _errorSub;
  final List<Directory> _temps = <Directory>[];
  String _source = '';
  String _title = '';
  String _error = '';
  double _volume = 80;
  bool _muted = false;
  bool _loop = false;

  @override void initState() {
    super.initState();
    if (!_berkiosMediaKitReady) {
      MediaKit.ensureInitialized();
      _berkiosMediaKitReady = true;
    }
    _id = (widget.config['id'] ?? '').toString();
    _player = Player();
    _video = VideoController(_player);
    _muted = widget.config['videoMuted'] == true || widget.config['videoAutoplay'] == true;
    _loop = widget.config['videoLoop'] == true;
    _applyVolume();
    if (_loop) _player.setPlaylistMode(PlaylistMode.single);
    _errorSub = _player.stream.error.listen((String e) { if (mounted) setState(() => _error = e); });
    BerkiosVideoHub.instance.register(_id, this);
    final src = (widget.config['videoSrc'] ?? '').toString();
    if (src.isNotEmpty && isPlayableVideoSource(src)) {
      open(src, (widget.config['name'] ?? '').toString(), autoplay: widget.config['videoAutoplay'] == true).catchError((Object e) {
        widget.host.notify('Lecture impossible : ' + e.toString(), error: true);
      });
    }
  }

  @override void dispose() {
    BerkiosVideoHub.instance.unregister(_id, this);
    _errorSub?.cancel();
    _player.dispose();
    for (final d in _temps) { try { d.deleteSync(recursive: true); } catch (_) {} }
    super.dispose();
  }

  Future<String> _writeEmbedded(String dataUri) async {
    final m = RegExp(r'^data:video/(mp4|webm|ogg|quicktime);base64,(.+)$', dotAll: true).firstMatch(dataUri);
    if (m == null) throw BerkiosHostError('Vidéo intégrée invalide.');
    const ext = <String, String>{'mp4': 'mp4', 'webm': 'webm', 'ogg': 'ogv', 'quicktime': 'mov'};
    final dir = await Directory.systemTemp.createTemp('berkios_video_');
    _temps.add(dir);
    final file = File(dir.path + Platform.pathSeparator + 'video.' + ext[m.group(1)!.toLowerCase()]!);
    await file.writeAsBytes(base64Decode(m.group(2)!), flush: true);
    return file.path;
  }

  static String _titleOf(String source) {
    if (source.startsWith('data:')) return '';
    final u = Uri.tryParse(source);
    final name = u != null && u.pathSegments.isNotEmpty ? Uri.decodeComponent(u.pathSegments.last) : source.split(RegExp(r'[\\/]')).last;
    return name.replaceFirst(RegExp(r'\.[A-Za-z0-9]{2,4}$'), '');
  }

  @override Future<void> open(String source, String title, {bool autoplay = false}) async {
    try {
      final target = source.startsWith('data:') ? await _writeEmbedded(source) : source;
      if (mounted) setState(() { _error = ''; _source = source; _title = title.isNotEmpty ? title : _titleOf(source); });
      await _player.open(Media(target), play: autoplay);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
      rethrow;
    }
  }

  @override BerkiosVideoSnapshot get snapshot {
    final st = _player.state;
    final t = st.position.inMilliseconds / 1000.0;
    final d = st.duration.inMilliseconds / 1000.0;
    String status;
    if (_source.isEmpty) { status = 'none'; }
    else if (_error.isNotEmpty) { status = 'error'; }
    else if (st.completed) { status = 'ended'; }
    else if (st.playing) { status = 'playing'; }
    else if (t > 0.05) { status = 'paused'; }
    else { status = 'stopped'; }
    return BerkiosVideoSnapshot(
      source: _source, title: _title, status: status, time: t, duration: d, volume: _volume, speed: st.rate,
      muted: _muted, loop: _loop, width: st.width ?? 0, height: st.height ?? 0, error: _error,
    );
  }

  void _applyVolume() { _player.setVolume(_muted ? 0.0 : _volume); }

  @override void play() {
    if (_player.state.completed) _player.seek(Duration.zero);
    _player.play();
  }
  @override void pause() { _player.pause(); }
  @override void stop() { _player.pause(); _player.seek(Duration.zero); }
  @override void seek(double seconds) { _player.seek(Duration(milliseconds: (seconds * 1000).round())); }
  @override void setVolume(double percent) { _volume = percent; _applyVolume(); }
  @override void setMuted(bool muted) { _muted = muted; _applyVolume(); }
  @override void setSpeed(double speed) { _player.setRate(speed); }
  @override void setLoop(bool loop) {
    _loop = loop;
    _player.setPlaylistMode(loop ? PlaylistMode.single : PlaylistMode.none);
  }
  @override void setFullscreen(bool? enable) {
    final on = isFullscreen(context);
    final want = enable ?? !on;
    if (want == on) return;
    (want ? enterFullscreen(context) : exitFullscreen(context)).catchError((Object e) {
      widget.host.notify('Plein écran impossible : ' + e.toString(), error: true);
    });
  }

  @override Widget build(BuildContext context) {
    final fitName = (widget.config['videoFit'] ?? 'contain').toString();
    final fit = fitName == 'cover' ? BoxFit.cover : (fitName == 'fill' ? BoxFit.fill : BoxFit.contain);
    final controls = widget.config['videoControls'] != false;
    final radius = ((widget.config['style'] is Map ? (widget.config['style'] as Map)['radius'] : null) as num?)?.toDouble() ?? 0.0;
    Widget idle = Container(
      color: Colors.black,
      alignment: Alignment.center,
      child: Column(mainAxisSize: MainAxisSize.min, children: const [
        Text('🎬', style: TextStyle(fontSize: 36)),
        SizedBox(height: 6),
        Text('Aucune vidéo', style: TextStyle(color: Color(0xFFE2E8F0), fontSize: 12)),
      ]),
    );
    final poster = (widget.config['videoPoster'] ?? '').toString();
    final comma = poster.indexOf(',');
    if (poster.startsWith('data:image/') && comma > 0) {
      try {
        idle = Image.memory(base64Decode(poster.substring(comma + 1)), fit: fit, width: double.infinity, height: double.infinity);
      } catch (_) {}
    }
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: Stack(fit: StackFit.expand, children: [
        Video(controller: _video, fit: fit, fill: Colors.black, controls: controls ? AdaptiveVideoControls : NoVideoControls),
        if (_source.isEmpty) Positioned.fill(child: idle),
        if (_error.isNotEmpty) Positioned(left: 8, right: 8, bottom: 8, child: Text(_error, style: const TextStyle(color: Colors.redAccent, fontSize: 12))),
      ]),
    );
  }
}
