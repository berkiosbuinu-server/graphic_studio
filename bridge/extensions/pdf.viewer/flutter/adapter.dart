// Adaptateur Flutter du composant Lecteur PDF BERKIOS.
class BerkiosPdfReader extends StatefulWidget {
  const BerkiosPdfReader({super.key});
  @override State<BerkiosPdfReader> createState() => _BerkiosPdfReaderState();
}
class _BerkiosPdfReaderState extends State<BerkiosPdfReader> {
  String? _path;
  Uint8List? _bytes;
  String? _name;
  String? _error;
  bool _picking = false;
  Future<void> _pickPdf() async {
    setState(() { _picking = true; _error = null; });
    try {
      final result = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: const ['pdf'], allowMultiple: false, withData: true);
      if (result == null || result.files.isEmpty) return;
      final file = result.files.single;
      final path = file.path;
      final bytes = file.bytes;
      if ((path == null || path.isEmpty) && bytes == null) {
        setState(() => _error = 'Impossible de lire le fichier sélectionné sur cet appareil.');
        return;
      }
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        setState(() => _error = 'Sélectionnez un fichier PDF.');
        return;
      }
      setState(() { _path = path; _bytes = bytes; _name = file.name; });
    } catch (e) {
      setState(() => _error = 'Ouverture impossible : $e');
    } finally {
      if (mounted) setState(() => _picking = false);
    }
  }
  @override Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Material(color: const Color(0xFFF1F5F9), child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        child: Row(children: [
          FilledButton.icon(onPressed: _picking ? null : _pickPdf, icon: const Icon(Icons.folder_open), label: Text(_picking ? 'Ouverture…' : 'Choisir un PDF')),
          const SizedBox(width: 10),
          Expanded(child: Text(_name ?? 'Aucun document sélectionné', overflow: TextOverflow.ellipsis)),
        ]),
      )),
      if (_error != null) Padding(padding: const EdgeInsets.all(8), child: Text(_error!, style: const TextStyle(color: Colors.red))),
      Expanded(child: _path == null
        ? const Center(child: Text('Choisissez un fichier PDF depuis votre appareil pour commencer la lecture.', textAlign: TextAlign.center))
        : _path != null
          ? PdfViewer.file(_path!, key: ValueKey(_path), params: const PdfViewerParams())
          : PdfViewer.data(_bytes!, sourceName: _name ?? 'document.pdf', key: ValueKey(_name), params: const PdfViewerParams())),
    ]);
  }
}

