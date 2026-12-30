// Caméra / prise de photo BERKIOS : justificatif ou produit. Android/iOS : caméra native ;
// ordinateur : sélection d’un fichier image. La photo est copiée dans le dossier de l’application
// (berkios_photos) et son chemin est transmis au champ cible.
class BerkiosCameraCapture extends StatefulWidget {
  final Map<String, dynamic> config;
  final BerkiosHost host;
  const BerkiosCameraCapture({super.key, required this.config, required this.host});
  @override State<BerkiosCameraCapture> createState() => _BerkiosCameraCaptureState();
}

class _BerkiosCameraCaptureState extends State<BerkiosCameraCapture> {
  String? _path;
  String? _error;
  bool _busy = false;

  bool get _cameraSupported => !kIsWeb && (Platform.isAndroid || Platform.isIOS);

  String _fileName() {
    final d = DateTime.now();
    String p(int n) => n.toString().padLeft(2, '0');
    return 'photo-${d.year}${p(d.month)}${p(d.day)}-${p(d.hour)}${p(d.minute)}${p(d.second)}.jpg';
  }

  Future<void> _save(String sourcePath) async {
    final docs = await getApplicationDocumentsDirectory();
    final dir = Directory(p.join(docs.path, 'berkios_photos'));
    await dir.create(recursive: true);
    final target = p.join(dir.path, _fileName());
    await File(sourcePath).copy(target);
    if (!mounted) return;
    setState(() { _path = target; _error = null; });
    widget.host.emit(target, 'Photo enregistrée : ${p.basename(target)}');
  }

  Future<void> _shoot() async {
    if (_busy) return;
    setState(() { _busy = true; _error = null; });
    try {
      if (_cameraSupported) {
        final picked = await ImagePicker().pickImage(source: ImageSource.camera, preferredCameraDevice: widget.config['captureFacing'] == 'front' ? CameraDevice.front : CameraDevice.rear, imageQuality: 85);
        if (picked != null) await _save(picked.path);
      } else {
        await _chooseFile();
      }
    } catch (e) { if (mounted) setState(() => _error = 'Caméra indisponible ou accès refusé : $e'); }
    finally { if (mounted) setState(() => _busy = false); }
  }

  Future<void> _chooseFile() async {
    try {
      final picked = await FilePicker.platform.pickFiles(type: FileType.image, allowMultiple: false);
      final path = picked?.files.single.path;
      if (path != null) await _save(path);
    } catch (e) { if (mounted) setState(() => _error = 'Fichier illisible : $e'); }
  }

  @override Widget build(BuildContext context) {
    final title = widget.config['text']?.toString() ?? 'Prendre une photo';
    return Padding(padding: const EdgeInsets.all(8), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
      const SizedBox(height: 6),
      Expanded(child: Container(decoration: BoxDecoration(color: Colors.black12, borderRadius: BorderRadius.circular(8)), clipBehavior: Clip.antiAlias, alignment: Alignment.center,
        child: _path == null ? const Icon(Icons.photo_camera_outlined, size: 48, color: Colors.grey) : Image.file(File(_path!), fit: BoxFit.contain, errorBuilder: (context, error, stack) => const Text('Aperçu indisponible')))),
      const SizedBox(height: 6),
      Wrap(spacing: 8, runSpacing: 4, children: [
        FilledButton.icon(onPressed: _busy ? null : _shoot, icon: const Icon(Icons.photo_camera), label: Text(_path == null ? (_cameraSupported ? 'Prendre une photo' : 'Choisir une image') : 'Reprendre')),
        if (_cameraSupported) OutlinedButton.icon(onPressed: _busy ? null : _chooseFile, icon: const Icon(Icons.folder_open), label: const Text('Choisir un fichier')),
      ]),
      if (_path != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(p.basename(_path!), style: const TextStyle(fontSize: 12, color: Colors.grey), overflow: TextOverflow.ellipsis)),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_error!, style: const TextStyle(color: Colors.red, fontSize: 12))),
    ]));
  }
}
