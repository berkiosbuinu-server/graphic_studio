# Registre commun BERKIOS — contrat v1

## Objectif

BERKIOS GRAPHIC, BERKIOS CODE/Core et le Bridge doivent consommer un contrat de paquet commun. Une bibliothèque compatible est ajoutée par manifeste et adaptateur ciblé, sans modifier le cœur du compilateur ni l'ensemble du Studio.

## Manifeste `berkios-package.json`

Chaque paquet est installé dans un dossier dont le nom correspond à `id` :

```json
{
  "format": "berkios-package/1",
  "id": "ui.controls",
  "version": "1.0.0",
  "kind": "component",
  "title": "Contrôles d'interface",
  "targets": ["web", "desktop", "android"],
  "dependencies": {"core.ui": "^1.0.0"},
  "components": [
    {"id":"ui.button","title":"Bouton","properties":[{"name":"label","type":"string","required":true}],"events":["click"]}
  ]
}
```

- `format` fixe la version du contrat et permet des migrations explicites.
- `id` est stable et unique ; `version` suit `MAJOR.MINOR.PATCH`.
- `kind` vaut `library`, `component` ou `tooling`.
- `targets` déclare les cibles prises en charge.
- `dependencies` déclare les identifiants et contraintes de versions.
- `components` décrit les propriétés et événements sans exécuter de code.

## Résolution et sécurité

Le compilateur lit les manifestes locaux, valide les champs, résout les dépendances transitives, refuse les cycles, les paquets manquants et les cibles incompatibles. Le lock `berkios-lock/1` enregistre cible, identifiants, versions et empreintes SHA-256 des manifestes. Les manifestes sont des données : aucun script téléchargé n'est exécuté lors de la résolution.

## Intégration aux systèmes existants

Le registre d'extensions natives du Bridge (`berkios-extension/1`) conserve ses champs propres aux adaptateurs et aux dépendances natives. Il doit être relié à ce registre commun par un adaptateur de lecture/migration, pas remplacé brutalement : les projets existants et leurs `berkios.lock` doivent rester compatibles. Le catalogue visuel du Studio et le compilateur doivent utiliser les mêmes identifiants stables de composants.

## Étapes de migration

1. Déployer le lecteur/validateur du contrat et les tests.
2. Ajouter un adaptateur qui expose les extensions Bridge comme paquets du registre commun.
3. Faire produire par le Studio les identifiants de composants et les dépendances explicites du projet.
4. Faire consommer au compilateur le registre et générer `berkios.lock` reproductible.
5. Ajouter des catalogues distants signés et une mise à jour explicite, avec vérification des empreintes et des contraintes de compatibilité.
6. Tester une nouvelle bibliothèque ajoutée sans changement du compilateur, du Studio ou du Bridge core ; seuls le manifeste et l'adaptateur spécifique changent.

## Limites de cette livraison

Cette livraison ajoute un premier lecteur/validateur et résolveur local dans BERKIOS CODE. Le pont de compatibilité avec tous les manifestes natifs du Bridge, le catalogue distant signé, l'installation de paquets tiers et l'intégration automatique au générateur restent des étapes distinctes. Ne pas présenter ces étapes comme déjà déployées.
