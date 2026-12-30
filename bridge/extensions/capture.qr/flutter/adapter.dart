// Lecteur de code QR natif BERKIOS : décodage instantané (caméra, image, douchette USB ou saisie).
// Reconnaît liens, codes produits EAN-13/EAN-8/UPC-A (clé de contrôle GS1), tickets clé=valeur, JSON, e-mail, téléphone, Wi-Fi.

bool berkiosGs1Ok(String digits) {
  if (!RegExp(r'^(\d{8}|\d{12}|\d{13})$').hasMatch(digits)) return false;
  final body = digits.substring(0, digits.length - 1).split('').map(int.parse).toList().reversed.toList();
  var sum = 0;
  for (var i = 0; i < body.length; i++) { sum += body[i] * (i % 2 == 0 ? 3 : 1); }
  return (10 - (sum % 10)) % 10 == int.parse(digits[digits.length - 1]);
}

Map<String, String>? berkiosParseKeyValues(String text) {
  final pairs = text.split(RegExp(r'[;&\r\n]+')).map((p) => p.trim()).where((p) => p.isNotEmpty).toList();
  if (pairs.length < 2) return null;
  final out = <String, String>{};
  for (final pair in pairs) {
    final cut = pair.indexOf('=');
    if (cut <= 0) return null;
    final key = pair.substring(0, cut).trim();
    if (!RegExp(r'^[A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ0-9_.-]{0,40}$').hasMatch(key)) return null;
    final raw = pair.substring(cut + 1).trim();
    String value;
    try { value = Uri.decodeComponent(raw); } catch (_) { value = raw; }
    out[key] = value;
  }
  return out;
}

/// Retourne {kind, label, value, fields?, checksumOk?}.
Map<String, dynamic> berkiosDescribeScan(String raw) {
  final value = raw.trim();
  if (RegExp(r'^https?://\S+$', caseSensitive: false).hasMatch(value)) return {'kind': 'url', 'label': 'Lien web', 'value': value};
  if (RegExp(r'^\d{13}$').hasMatch(value)) return {'kind': 'ean13', 'label': 'Code produit EAN-13', 'value': value, 'checksumOk': berkiosGs1Ok(value)};
  if (RegExp(r'^\d{12}$').hasMatch(value)) return {'kind': 'upca', 'label': 'Code produit UPC-A', 'value': value, 'checksumOk': berkiosGs1Ok(value)};
  if (RegExp(r'^\d{8}$').hasMatch(value)) return {'kind': 'ean8', 'label': 'Code produit EAN-8', 'value': value, 'checksumOk': berkiosGs1Ok(value)};
  if (RegExp(r'^mailto:|^[^\s@]+@[^\s@]+\.[^\s@]+$', caseSensitive: false).hasMatch(value)) return {'kind': 'email', 'label': 'Adresse e-mail', 'value': value.replaceFirst(RegExp(r'^mailto:', caseSensitive: false), '')};
  if (RegExp(r'^tel:\+?[\d\s().-]{5,}$', caseSensitive: false).hasMatch(value)) return {'kind': 'phone', 'label': 'Numéro de téléphone', 'value': value.replaceFirst(RegExp(r'^tel:', caseSensitive: false), '')};
  if (RegExp(r'^WIFI:', caseSensitive: false).hasMatch(value)) {
    final fields = <String, String>{};
    for (final m in RegExp(r'([A-Z]):((?:\\.|[^;\\])*);').allMatches(value.substring(5))) { fields[m.group(1)!] = m.group(2)!.replaceAllMapped(RegExp(r'\\(.)'), (x) => x.group(1)!); }
    return {'kind': 'wifi', 'label': 'Réseau Wi-Fi', 'value': value, 'fields': fields};
  }
  if ((value.startsWith('{') && value.endsWith('}')) || (value.startsWith('[') && value.endsWith(']'))) {
    try { jsonDecode(value); return {'kind': 'json', 'label': 'Données JSON', 'value': value}; } catch (_) {}
  }
  final fields = berkiosParseKeyValues(value);
  if (fields != null) return {'kind': 'ticket', 'label': 'Ticket / reçu (clé=valeur)', 'value': value, 'fields': fields};
  return {'kind': 'text', 'label': 'Texte', 'value': value};
}

class BerkiosQrScanner extends StatefulWidget {
  final Map<String, dynamic> config;
  final BerkiosHost host;
  const BerkiosQrScanner({super.key, required this.config, required this.host});
  @override State<BerkiosQrScanner> createState() => _BerkiosQrScannerState();
}

class _BerkiosQrScannerState extends State<BerkiosQrScanner> {
  MobileScannerController? _controller;
  final TextEditingController _manual = TextEditingController();
  final List<String> _history = [];
  Map<String, dynamic>? _last;
  String _lastValue = '';
  DateTime _lastAt = DateTime.fromMillisecondsSinceEpoch(0);
  String? _error;
  bool _scanning = false;

  bool get _cameraSupported => !kIsWeb && (Platform.isAndroid || Platform.isIOS || Platform.isMacOS);
  bool get _continuous => widget.config['captureContinuous'] == true;

  @override void dispose() { _controller?.dispose(); _manual.dispose(); super.dispose(); }

  Future<void> _start() async {
    if (!_cameraSupported) { setState(() => _error = 'La caméra n’est pas prise en charge sur cette plateforme : utilisez une douchette USB, la saisie ou « Lire une image ».'); return; }
    try {
      _controller?.dispose();
      _controller = MobileScannerController(
        facing: widget.config['captureFacing'] == 'front' ? CameraFacing.front : CameraFacing.back,
        detectionSpeed: DetectionSpeed.noDuplicates,
        formats: const [BarcodeFormat.qrCode, BarcodeFormat.ean13, BarcodeFormat.ean8, BarcodeFormat.upcA, BarcodeFormat.code128],
      );
      setState(() { _scanning = true; _error = null; });
    } catch (e) { setState(() { _scanning = false; _error = 'Caméra indisponible : $e'; }); }
  }

  void _stop() { _controller?.dispose(); _controller = null; if (mounted) setState(() => _scanning = false); }

  void _onDetect(BarcodeCapture capture) {
    for (final barcode in capture.barcodes) {
      final raw = barcode.rawValue;
      if (raw != null && raw.isNotEmpty) { _onScan(raw, fromCamera: true); break; }
    }
  }

  void _onScan(String raw, {bool fromCamera = false}) {
    final value = raw.trim();
    if (value.isEmpty) return;
    final now = DateTime.now();
    if (fromCamera && value == _lastValue && now.difference(_lastAt) < const Duration(milliseconds: 1500)) return;
    _lastValue = value; _lastAt = now;
    final info = berkiosDescribeScan(value);
    setState(() {
      _last = info; _error = null;
      if (_history.isEmpty || _history.first != value) { _history.insert(0, value); if (_history.length > 8) _history.removeLast(); }
    });
    HapticFeedback.mediumImpact();
    widget.host.emit(info['value'].toString(), 'Code lu : ${info['label']}');
    if (!_continuous && _scanning) _stop();
  }

  Future<void> _pickImage() async {
    try {
      final picked = await FilePicker.platform.pickFiles(type: FileType.image, allowMultiple: false);
      final path = picked?.files.single.path;
      if (path == null) return;
      if (!_cameraSupported) { setState(() => _error = 'Le décodage d’image n’est pas disponible sur cette plateforme : saisissez le code.'); return; }
      final scanner = _controller ?? MobileScannerController();
      final capture = await scanner.analyzeImage(path);
      final raw = capture?.barcodes.isNotEmpty == true ? capture!.barcodes.first.rawValue : null;
      if (_controller == null) scanner.dispose();
      if (raw == null) { setState(() => _error = 'Aucun code détecté dans cette image.'); return; }
      _lastValue = '';
      _onScan(raw);
    } catch (e) { setState(() => _error = 'Image illisible : $e'); }
  }

  Widget _result(BuildContext context) {
    final info = _last;
    if (info == null) return const Text('En attente d’un code…', style: TextStyle(color: Colors.grey));
    final fields = (info['fields'] as Map?)?.cast<String, String>();
    final checksum = info['checksumOk'];
    return Card(margin: EdgeInsets.zero, child: Padding(padding: const EdgeInsets.all(10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
      Text(info['label'].toString(), style: const TextStyle(fontWeight: FontWeight.w600)),
      SelectableText(info['value'].toString()),
      if (checksum == false) const Text('Clé de contrôle invalide : code probablement mal lu.', style: TextStyle(color: Colors.deepOrange, fontSize: 12)),
      if (checksum == true) const Text('Clé de contrôle valide.', style: TextStyle(color: Colors.green, fontSize: 12)),
      if (fields != null) for (final entry in fields.entries) Text('${entry.key} : ${entry.value}', style: const TextStyle(fontSize: 12)),
    ])));
  }

  @override Widget build(BuildContext context) {
    final title = widget.config['text']?.toString() ?? 'Scanner un code QR';
    return Padding(padding: const EdgeInsets.all(8), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
      const SizedBox(height: 6),
      Expanded(child: _scanning && _controller != null
        ? ClipRRect(borderRadius: BorderRadius.circular(8), child: MobileScanner(controller: _controller!, onDetect: _onDetect, errorBuilder: (context, error, child) => Center(child: Text('Caméra indisponible : ${error.errorCode.name}', textAlign: TextAlign.center))))
        : Container(decoration: BoxDecoration(color: Colors.black12, borderRadius: BorderRadius.circular(8)), alignment: Alignment.center, child: const Icon(Icons.qr_code_scanner, size: 48, color: Colors.grey))),
      const SizedBox(height: 6),
      Wrap(spacing: 8, runSpacing: 4, children: [
        FilledButton.icon(onPressed: _scanning ? _stop : _start, icon: Icon(_scanning ? Icons.stop : Icons.videocam), label: Text(_scanning ? 'Arrêter' : 'Scanner')),
        OutlinedButton.icon(onPressed: _pickImage, icon: const Icon(Icons.image_outlined), label: const Text('Lire une image')),
      ]),
      const SizedBox(height: 6),
      TextField(controller: _manual, decoration: const InputDecoration(isDense: true, border: OutlineInputBorder(), labelText: 'Douchette USB ou saisie du code', suffixIcon: Icon(Icons.keyboard_return)), textInputAction: TextInputAction.done, onSubmitted: (value) { _lastValue = ''; _onScan(value); _manual.clear(); }),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_error!, style: const TextStyle(color: Colors.red, fontSize: 12))),
      const SizedBox(height: 6),
      _result(context),
      if (_history.length > 1) Padding(padding: const EdgeInsets.only(top: 4), child: Wrap(spacing: 4, children: [for (final h in _history.skip(1).take(4)) ActionChip(label: Text(h.length > 18 ? '${h.substring(0, 18)}…' : h, style: const TextStyle(fontSize: 11)), onPressed: () { _lastValue = ''; _onScan(h); })])),
    ]));
  }
}
