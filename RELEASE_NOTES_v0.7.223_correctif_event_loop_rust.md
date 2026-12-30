# BERKIOS GRAPHIC v0.7.223 — Correctif de compilation du host Rust

## Correctifs
- Remplacement de l'appel `EventLoop::with_user_event()` par `EventLoopBuilder::<HostCommand>::with_user_event().build()`, compatible avec l'API Tao 0.32.8.
- Ajout du retour `Ok(())` à la fonction `run`, qui retourne `Result<(), String>`.
- Conservation de la gestion des commandes natives (création, fermeture, déplacement et redimensionnement des fenêtres).

## Lancement sous Windows
Depuis la racine `BERKIOS_GRAPHIC` :

```powershell
.\build-host.bat
cd compiler
node bin/berkios.mjs run --target desktop examples/fenetres-natives.fr.bk
```

Les options `--target desktop` doivent précéder le chemin du fichier.
