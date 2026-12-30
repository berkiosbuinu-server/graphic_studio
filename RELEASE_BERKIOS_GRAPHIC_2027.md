# BERKIOS GRAPHIC STUDIO 2027 — Édition annuelle

- Produit livré : application Windows Desktop Tauri.
- Version technique : 0.7.310.
- Abonnements annuels : Free 0 $, Starter 25 $, Pro 48 $, Premium 89 $.
- Free : 50 composants, création d’applications autonomes et CLI ; pas de build mobile/Web.
- Starter : 150 composants, build mobile, création d’applications autonomes et CLI ; pas de build Web/Desktop, Excel ou sites Web.
- Pro : composants illimités, tous les builds, CLI, Mode Excel et création de sites Web.
- Premium : toutes les fonctionnalités Pro ; co-working annoncé mais non activé (à venir).

La livraison Desktop est assemblée par `desktop-tauri/scripts/prepare.mjs`, qui embarque le Studio, l’éditeur, le Bridge, le compilateur, les bibliothèques, les runtimes, le relais Excel, le lecteur, l’émulateur et Node.js. L’installateur Windows doit être compilé sur une machine Windows avec la chaîne Tauri/Rust installée.
