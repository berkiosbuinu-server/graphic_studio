# KPartage 1.0.0 — moteur de partage natif (première des 5 livraisons)

Ajout de `libraries-repo/kpartage/` : bibliothèque native (comme Passo) qui fournit le moteur commun des applications de partage.

## Contenu
- Moteur : identité X25519 auto-certifiante, appairage par code à 6 chiffres (ECDH + HKDF), favoris, blocage, mode de réception (`inactif`/`favoris`/`tous`), offres sortantes et entrantes, historique, expiration, purge.
- Éléments : fichier, dossier, texte, presse-papiers, application (descripteurs nom/taille/SHA-256, sans chemin local).
- Protocole : enveloppes JSON signées HMAC-SHA256 pour les pairs vérifiés, anti-rejeu, validation stricte de tout message reçu.
- 36 commandes `partage-*` (permissions `share.read|send|receive|manage|simulate`), 4 langues, branchées dans le Bridge (`bridge/kpartage-commands.mjs`) et dans `compiler/src/system-command-registry.json` (238 → 273 commandes).
- Transport en mémoire et appareils simulés pour développer sans second appareil.
- État persistant hors du workspace (`BERKIOS_KPARTAGE_HOME`), fichier en 0600.

## Tests
`kpartage` : 28 tests (appairage, modes de réception, signatures, chemins hostiles, symlinks, empreintes, expiration, persistance, commandes). Bridge : `kpartage-commands.test.mjs`.

## Limites (à ne pas présenter comme livrées)
- Aucun transport réseau réel : Wi-Fi/hotspot/Bluetooth/découverte = KConnect ; transfert réseau de fichiers, reprise = KTransfer. Sans eux, les fichiers ne circulent qu'entre appareils simulés d'un même processus.
- Pas d'exécution dans l'application Flutter générée (commandes côté Bridge desktop/server uniquement, comme Passo).
- Syntaxe d'appel dans les scripts BERKIOS CODE : à fixer par l'intégration compilateur (étape 4).
- Le numéro de version global du projet n'a pas été modifié.
