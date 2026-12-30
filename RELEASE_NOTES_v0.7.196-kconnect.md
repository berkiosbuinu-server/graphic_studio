# KConnect 1.0.0 — connexion et découverte (2ᵉ des 5 livraisons)

Ajout de `libraries-repo/kconnect/` : transport IP (TCP) et découverte (UDP) pour KPartage.

## Contenu
- 14 commandes `connect-*` (domaine `connexion`, 4 langues, permissions `connect.read|manage`) dans le Bridge et le registre du compilateur (274 → 288 commandes).
- Découverte par balises (invisible par défaut), recherche active, ajout manuel par IP:port, fenêtre d'appairage, échange de cartes, ping.
- Trames TCP chiffrées (AES-256-GCM) pour les appareils vérifiés ; réseau local uniquement ; limites de connexions et de débit.
- Classification estimée des liaisons (Wi-Fi, Ethernet, hotspot, Wi-Fi Direct, Bluetooth) et instructions par type.
- KPartage : ajout de `sceller`/`desceller` (trames), `appareil()` et de la commande `partage-appareil-lire` (36 commandes).

## Tests
`kconnect` : 11 tests sur de vrais sockets (boucle locale) ; Bridge : `kconnect-commands.test.mjs` (parcours découverte → appairage → partage par commandes).

## Limites (à ne pas présenter comme livrées)
- Pas de création de point d'accès, pas de pilotage Wi-Fi Direct ni Bluetooth (aucune commande système ; hôte natif requis). Seules les liaisons qui donnent une adresse IP locale fonctionnent.
- Échanges avec un appareil non vérifié : en clair.
- Non testé sur réseau réel, avec pare-feu, plusieurs interfaces ou IPv6 (tests sur la boucle locale uniquement).
- Aucun transfert de fichier réseau (KTransfer). Pas d'exécution dans l'application Flutter générée.
