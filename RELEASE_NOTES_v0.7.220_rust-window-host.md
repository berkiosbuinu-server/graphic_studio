# BERKIOS GRAPHIC v0.7.220 — Hôte de fenêtres Rust uniquement

## Modifications

- Retrait du lanceur de bureau Electron et de ses fichiers.
- `berkios lancer` / `berkios run` utilisent `berkios-host`, le host natif Rust fondé sur `wry` et `tao`.
- `--target desktop` et `--target windows` demandent explicitement l'hôte natif Rust.
- En mode `auto`, l'hôte Rust est privilégié ; si le binaire n'est pas présent, BERKIOS conserve l'aperçu navigateur comme solution de repli.
- Recherche de l'hôte dans les chemins de sortie du workspace Cargo.
- Mise à jour des tests et de la documentation ; les dépendances Electron ne sont plus nécessaires.

## Compilation

- Windows : `build-host.bat`
- Linux/macOS : `cd host && cargo build --release -p berkios-host`

L'hôte utilise la WebView du système. Sous Windows, Microsoft Edge WebView2 doit être installé.
