# v0.7.188 — Appareil & capteurs

- Ajout au registre de 21 commandes appareil/capteurs et intégration de `photo-prendre` déjà existante.
- Domaines couverts : GPS, caméra/vidéo, QR et codes-barres, NFC, Bluetooth, USB, imprimantes, balances, biométrie, vibration, luminosité, orientation, notifications locales et état du mode avion.
- Les commandes physiques délèguent à un `deviceAdapter` natif explicitement fourni par l'hôte. Sans adaptateur, elles renvoient une erreur `501` claire plutôt que de simuler un périphérique.
- Ajout d'exemples dans `examples/appareil-capteurs/`.
- Permissions déclarées par commande ; le registre ne donne aucune permission de lui-même.
- Synchronisation du catalogue du compilateur via `scripts/sync-system-command-registry.mjs`.
