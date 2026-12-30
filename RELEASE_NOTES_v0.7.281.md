# BERKIOS GRAPHIC v0.7.281 — Émulateur mobile LAN

## Objectif
Tester le projet BERKIOS dans le navigateur réel d’un téléphone Android ou d’un iPhone sans générer d’APK ou d’IPA.

## Ajouts
- Module `studio/emulateur/core/emulator-server.ts` : création de sessions à jeton aléatoire, endpoints locaux, expiration après 12 heures, stockage mémoire et inventaire des appareils.
- Module `studio/emulateur/ui/EmulatorPanel.ts` : panneau dédié avec démarrage de session, QR Code, lien copiable, état de synchronisation et liste des appareils.
- Module `studio/emulateur/mobile/mobile-runtime.ts` : enregistrement périodique de la présence de chaque appareil et détection des nouvelles versions.
- Vite écoute sur `0.0.0.0` pour permettre l’accès depuis le réseau local.
- Le projet est injecté dans le lecteur BERKIOS (`__BERKIOS_PLAYER__`) ; les sauvegardes du Studio mettent à jour la session, puis les appareils rechargent l’application.
- Documentation d’installation et de sécurité : `studio/EMULATEUR_MOBILE.md`.

## Vérifications et limites
- Les sessions restent dans la mémoire du processus Studio ; elles disparaissent au redémarrage et expirent après 12 heures.
- Le QR Code est dessiné localement par QRCode.js chargé depuis cdnjs ; le lien texte reste disponible en cas d’échec du CDN.
- Cette première étape utilise HTTP et interrogation périodique, pas encore WebSocket. La console d’erreurs distante et le transfert d’événements détaillés vers le Studio sont à réaliser dans une étape ultérieure.
- Pour les API mobiles qui exigent un contexte sécurisé, configurer un certificat HTTPS reconnu par le téléphone et valide pour l’adresse LAN.
