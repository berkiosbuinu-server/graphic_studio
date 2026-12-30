# BERKIOS GRAPHIC v0.7.108 — Vérification du registre et des extensions

- Le rendu PDF reste isolé dans l’adaptateur `pdf.viewer`; le générateur principal ne contient pas de classe PDF spécialisée.
- Chaque projet Flutter généré embarque les manifestes exacts des extensions utilisées et un vérificateur autonome `verify-berkios-lock.mjs`.
- Les scripts de compilation Windows, Android et shell vérifient `berkios.lock` avant de lancer Flutter ou de créer l’installateur.
- La vérification contrôle le format du lock, les identifiants et versions, les empreintes SHA-256 des manifestes, les dépendances déclarées et leur cohérence avec `pubspec.yaml`.
- Correction d’intégration : `file_picker` n’est déclaré qu’une seule fois dans `pubspec.yaml`; la contrainte de l’extension est prioritaire lorsqu’un lecteur PDF est utilisé.
- Bridge mis à niveau en `0.7.39`; compilateur embarqué conservé en `0.8.2`.
- Tests Bridge : 100 réussis, 0 échec.

## Limites connues

- Cette version ne déploie rien sur `dev.berkios.online`.
- La synchronisation du catalogue dans l’interface réelle du Studio reste une étape distincte; cette version renforce surtout la fiabilité des extensions déjà résolues par le Bridge.
