# BERKIOS GRAPHIC v0.7.22 — validation des applications générées

## Audit des 25 composants « Entrées & formulaires »

Le catalogue contient exactement 25 composants, avec identifiants uniques. Le statut est conservé comme indicateur de maturité, pas comme preuve à lui seul d'un test dans chaque cible générée.

- **16 `ready`** : TextField, TextArea, NumberInput, champ monétaire, pourcentage, téléphone, e-mail, mot de passe, recherche, Switch, Checkbox, RadioGroup, Dropdown, DatePicker, TimePicker et Slider.
- **9 `preview`** : code postal/ville, CheckboxGroup, Searchable Select, Tags/Chips, DateRangePicker, ColorPicker, RangeSlider, FilePicker et SignaturePad.

Les statuts `preview` ne doivent pas être présentés comme une prise en charge complète dans toutes les applications générées.

## Validation générée

- Les actions `data-create` et `data-update` valident maintenant le formulaire de l'interface avant toute écriture ; les erreurs bloquent l'action et sont présentées à l'utilisateur.
- Les règles existantes pour les champs obligatoires, longueurs, e-mail, bornes numériques et expressions régulières sont exercées par des tests sur le code Flutter généré.
- Tests de génération couvrant le cycle CRUD et la structure SQLite persistante : fichier de base stable par application, table `berkios_records`, clé composée, requêtes paramétrées et ordre de lecture.
- La validation du modèle conserve les contrôles de type, les champs obligatoires et les conversions number/boolean/date.

## Résultats

- `studio/npm test` v0.7.22 : 134 tests réussis, 0 échec.
- `bridge/npm test` v0.7.22 : 62 tests réussis, 0 échec (dont 2 tests de génération ajoutés).
- Les tests de génération inspectent le Dart produit ; ils ne remplacent pas une compilation Flutter ni un essai manuel sur Windows/Android.
- La conservation SQLite après redémarrage est vérifiée au niveau de la configuration et du code générés, mais un test d'exécution natif exige le SDK Flutter et les dépendances de plateforme.

## Limites connues

- La disponibilité réelle de chaque composant dépend encore du type de widget natif et de la cible générée ; le statut `ready` du catalogue n'est pas une certification universelle.
- Le CRUD visuel dépend des actions configurées dans le projet. Le générateur ne crée pas automatiquement une interface complète d'administration pour chaque modèle.
