# BERKIOS GRAPHIC v0.7.255 — Actions de tableau configurables

## Modifier / Supprimer

Les boutons **Modifier** et **Supprimer** sont maintenant masqués par défaut dans les tableaux liés à un modèle de données.

Dans les propriétés du tableau, section **Actions sur les enregistrements** :
- **Afficher le bouton Modifier** : affiche uniquement Modifier.
- **Afficher le bouton Supprimer** : affiche uniquement Supprimer.
- Les deux options peuvent être activées ensemble ou séparément.
- Si les deux options sont désactivées, la colonne « Actions » est entièrement masquée.

Les mêmes réglages sont appliqués à l'aperçu Studio et au code Flutter généré. Les actions nécessitent un tableau lié à un modèle de données ; elles ne sont pas proposées pour un tableau statique sans source de données.

Les options sont désactivées par défaut, y compris pour les anciens projets qui ne possèdent pas ces propriétés.
