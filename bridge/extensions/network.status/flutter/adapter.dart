// Composant natif BERKIOS : observe le type de connexion fourni par la plateforme.
class BerkiosNetworkStatus extends StatefulWidget {
  const BerkiosNetworkStatus({super.key});
  @override State<BerkiosNetworkStatus> createState() => _BerkiosNetworkStatusState();
}

class _BerkiosNetworkStatusState extends State<BerkiosNetworkStatus> {
  final Connectivity _connectivity = Connectivity();
  List<ConnectivityResult> _results = const [ConnectivityResult.none];
  StreamSubscription<List<ConnectivityResult>>? _subscription;
  String? _error;

  @override void initState() {
    super.initState();
    _refresh();
    _subscription = _connectivity.onConnectivityChanged.listen(
      (results) { if (mounted) setState(() { _results = results; _error = null; }); },
      onError: (Object error) { if (mounted) setState(() => _error = 'État réseau indisponible'); },
    );
  }

  Future<void> _refresh() async {
    try {
      final results = await _connectivity.checkConnectivity();
      if (mounted) setState(() { _results = results; _error = null; });
    } catch (_) {
      if (mounted) setState(() => _error = 'État réseau indisponible');
    }
  }

  String get _label {
    if (_error != null) return _error!;
    if (_results.isEmpty || _results.contains(ConnectivityResult.none)) return 'Aucune connexion réseau';
    final labels = <String>[];
    if (_results.contains(ConnectivityResult.wifi)) labels.add('Wi-Fi');
    if (_results.contains(ConnectivityResult.mobile)) labels.add('Réseau mobile');
    if (_results.contains(ConnectivityResult.ethernet)) labels.add('Ethernet');
    if (_results.contains(ConnectivityResult.vpn)) labels.add('VPN');
    if (_results.contains(ConnectivityResult.bluetooth)) labels.add('Bluetooth');
    if (_results.contains(ConnectivityResult.other)) labels.add('Autre réseau');
    return labels.isEmpty ? 'Réseau détecté' : labels.join(' · ');
  }

  bool get _connected => _results.isNotEmpty && !_results.contains(ConnectivityResult.none);

  @override Widget build(BuildContext context) {
    final color = _error != null ? Colors.orange : (_connected ? Colors.green : Colors.red);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(children: [
          Icon(_connected ? Icons.wifi : Icons.wifi_off, color: color, size: 28),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            const Text('Connexion réseau', style: TextStyle(fontWeight: FontWeight.w600)),
            const SizedBox(height: 4),
            Text(_label),
            const SizedBox(height: 3),
            const Text('Le réseau détecté ne garantit pas l’accès à Internet.', style: TextStyle(fontSize: 11, color: Colors.grey)),
          ])),
          IconButton(tooltip: 'Actualiser', onPressed: _refresh, icon: const Icon(Icons.refresh)),
        ]),
      ),
    );
  }

  @override void dispose() { _subscription?.cancel(); super.dispose(); }
}
