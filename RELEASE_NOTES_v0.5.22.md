# BERKIOS GRAPHIC v0.5.22 — Correctif de compilation Windows

## Correctif
Le message « Le build réel est désactivé par défaut » venait du fait que le Bridge était lancé sans `BERKIOS_ENABLE_FLUTTER_BUILD=1`. Désormais, la compilation Windows est activée par défaut dans `bridge/server.mjs` et ne peut être désactivée que si `BERKIOS_ENABLE_FLUTTER_BUILD=0` est défini explicitement. Le Studio ne lance le build que lorsqu’une demande de génération précise `buildTarget: "windows"`.

Le lanceur `start.bat` a également été simplifié pour transmettre le jeton de session et la configuration au processus Bridge.

## Prérequis
- Node.js 22.18 ou plus récent.
- Flutter accessible depuis le `PATH` (`flutter --version` doit fonctionner).
- Visual Studio avec la charge de travail **Développement Desktop en C++** et un Windows SDK installé.

## À noter
Les tests et contrôles de syntaxe peuvent valider le code, mais ne remplacent pas un build Flutter réel sur une machine Windows configurée. Si le build échoue après ce correctif, l’erreur devrait désormais provenir de Flutter ou des outils C++ et être visible dans le journal du Bridge.
