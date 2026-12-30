# BERKIOS GRAPHIC — feuille de route

## v0.5.53 — rendu natif des graphiques
- [x] Rendu personnalisé des graphiques en barres, courbes et secteurs dans le générateur Flutter.
- [x] Tests de contrat pour les trois types de graphiques.
- [ ] Valider `flutter analyze` et les builds Windows/Android sur une machine configurée.
- [ ] Relier les graphiques et KPI aux modèles métier, API et SQLite.
- [ ] Ajouter des tests visuels et des jeux de données plus larges.

# Feuille de route BERKIOS GRAPHIC

Les versions futures ci-dessous sont des objectifs de développement et ne sont pas considérées comme déjà implémentées. Le tableau ci-dessous est historique ; l’état à jour figure dans le tableau « Feuille de route » du `README.md` et dans le `CHANGELOG.md`.

| Version | Objectif |
|---|---|
| v0.2 | Éditeur interactif et paramètres du projet |
| v0.3 | Gestion des projets et modèles d’interfaces |
| v0.4 | Connexion aux classeurs Excel : lecture et écriture des cellules |
| v0.5 | Actions des boutons et événements |
| v0.6 | Éditions Free, Pro et Premium avec restrictions adaptées |
| Versions suivantes | Runtime Flutter et préparation des applications autonomes pour les plateformes ciblées |

## État de la bibliothèque (v0.5.1)

- 250 composants répertoriés à partir du PDF de référence, regroupés en 7 catégories avec recherche et filtre.
- DatePicker et TimePicker sont rendus avec des champs natifs en mode aperçu.
- Les autres entrées peuvent être ajoutées au canevas en tant que prototypes visuels. Leur comportement spécifique (graphiques, caméra, IA, paiements, bases de données, etc.) reste à développer par étapes.
- Cette bibliothèque ne signifie pas que l’intégralité des 250 composants dispose déjà d’une logique métier complète.


## v0.5.2 — Icônes de la bibliothèque
Terminé : icônes sémantiques pour les 250 entrées du catalogue, visibles dans la bibliothèque et le panneau de propriétés. Ces icônes sont décoratives/indicatives ; elles ne constituent pas une preuve que les fonctions métier associées sont achevées.


## v0.5.3 — État
- Icônes personnalisables et conservées à l’import/export : inclus.
- Styles généraux (texte, couleurs, tailles, bordures, alignement) : disponibles pour les six types de rendu de base.
- Comportements spécialisés des 250 entrées de bibliothèque : encore à implémenter progressivement.


## État v0.5.4 — Actions des boutons

Les boutons peuvent configurer et exécuter des messages, l'affichage/masquage d'un composant, et la lecture/écriture d'une cellule liée lorsqu'ils s'exécutent dans le complément Excel. Le runtime Flutter, les builds autonomes multiplateformes, et les comportements dédiés des autres composants restent des objectifs futurs.


## v0.5.5 — Liaisons de données
- Lecture d'une cellule liée pour Label, Champ de texte et Case à cocher en mode aperçu.
- Écriture d'une valeur modifiée depuis le champ ou la case vers la cellule associée.
- Dépendance Office.js clairement indiquée; pas de promesse de connexion Excel dans le mode autonome.


## v0.5.6 — État
- Validations configurables pour les champs de saisie : obligatoire, longueur minimale/maximale, limites numériques et expression régulière.
- Les données liées peuvent être actualisées manuellement en mode aperçu dans Excel.
- La synchronisation automatique continue, les validations spécialisées par type de composant et les comportements métier des 250 entrées restent des améliorations futures.


## v0.5.7 — Formulaires configurables
- Types natifs de champs : texte, e-mail, nombre, date, heure, téléphone et URL.
- Message d’erreur personnalisé pour les règles de validation.
- Les paramètres sont conservés dans le schéma de projet et lors de l’import/export.
- Limite : ces contrôles sont testables dans l’aperçu web ; les tests sur Excel réel restent nécessaires pour confirmer les interactions Office.js.


## v0.5.8 — Actions de formulaire
- Implémenté : validation avant soumission, focus sur le premier champ invalide, écriture des contrôles liés dans Excel et réinitialisation locale de l’aperçu.
- Limite : l’intégration Excel doit être testée dans un vrai classeur Office compatible ; les tests unitaires ne simulent pas le service Excel.


## v0.5.12 — Étape livrée dans ce prototype
- Accueil de démarrage et choix du mode Excel / autonome.
- Configuration locale des sources REST, SQLite, SQL, PostgreSQL et NoSQL.
- Backend local de démonstration pour compte utilisateur et plans.
- À venir : connecteurs réellement exécutables, stockage serveur des projets, e-mail de vérification/réinitialisation, permissions Free/Pro/Premium côté serveur et intégration de paiement.


## v0.5.14 — État
- Appels REST HTTP(S) exécutables depuis le gestionnaire de sources, avec authentification saisie à la demande et affichage des réponses : inclus.
- Compte : reprise de session et déconnexion : inclus.
- Sélection Free/Pro/Premium et capacités indicatives renvoyées par le backend : démonstration uniquement.
- Prochaine étape : lier les sources aux actions/composants, puis implémenter un service sécurisé pour les bases de données ; appliquer réellement les limites de plan côté serveur.


## v0.5.14 — Exemples applicatifs et actions API REST

- Cinq exemples importables ajoutés : dashboard commercial, gestion de stock, gestion des clients, ventes Excel et test API REST.
- `examples/INDEX.md` recense les scénarios et leurs limites.
- Les boutons peuvent appeler une API REST via GET/POST/PUT/PATCH/DELETE, avec corps JSON facultatif et affichage de la réponse dans un label/tableau.
- Les appels depuis le navigateur restent soumis à CORS et à la disponibilité du service ; les secrets doivent rester côté serveur.


## v0.5.17 — Accueil, catalogue Flet et format .berkios
- Accueil accessible à tout moment et choix du mode pour chaque nouveau projet, sans conversion destructive du projet précédent.
- Index d'icônes Material/Cupertino et recherche par nom/codepoint ; intégration des polices à réaliser côté runtime.
- Cibles : Excel, Windows, macOS, Linux, Android et iOS ; Excel reste compatible avec les actions API REST.
- Paquet JSON `.berkios` vérifié par SHA-256 et prototype Berkios Bridge local.
- Génération Flutter réelle, signature et installation Bridge : prochaines étapes, pas encore implémentées.

## v0.5.18 — BERKIOS BRIDGE et première génération Flutter

- Analyse `.berkios` avec contrôle du schéma, des cibles et des composants.
- Génération d'un projet Flutter source à partir d'un paquet vérifié ; rendu générique des composants de base.
- Modèle d'exemple stock spécialisé : recherche, filtre de seuil, indicateurs, ajout et ajustement des quantités.
- Compilation Windows optionnelle, explicite et désactivée par défaut.
- Non livré : installation automatique de Flutter, exécutable Windows validé, installateur signé, persistance SQLite, génération macOS/Linux et traduction complète des événements Studio. Android APK/AAB est désormais pris en charge depuis v0.5.29.

## BERKIOS CODE (langage `.bk`)

- **v0.1 (livré en v0.5.30)** : interfaces, modèles de données, composants, actions de bouton, Excel par cellules liées ; français et anglais ; `berkios --lg`, `nouveau`, `valider`, `compiler`, `traduire`.
- **v0.1.1 (livré en v0.5.31)** : applications en ligne de commande (`commande`), `lancer`, `exporter` (script Node.js).
- **Prochains jalons proposés** (objectifs, non implémentés) : `règle` (règles métier), exécutable natif et lecture/écriture de fichiers pour les applications en ligne de commande, plusieurs événements et actions par composant, Excel « mode pilote » avec macros VBA et import d’un `.xlsm`, extension VS Code, langues supplémentaires.


## Suivi v0.5.38

- [x] Runtime Flutter : dispositions absolue/flex/grille et espacement.
- [x] Événements click/change/submit/load et actions de base.
- [x] CRUD SQLite générique dans le runtime Flutter.
- [x] Liaisons de champs input/checkbox avec les modèles de données (lecture, écriture ou bidirectionnel).
- [x] Persistance SQLite des produits et ajustements dans le module spécialisé de stock.
- [x] Tableaux dynamiques : affichage des enregistrements, modification et suppression par ligne avec rafraîchissement CRUD.
- [ ] Compilation Flutter native et tests d’exécution sur les toolchains cibles.


## Suivi v0.5.39

- [x] Validation des formulaires avant soumission (required, longueurs, e-mail, numérique, min/max, pattern).
- [x] Messages d’erreur personnalisés et blocage de soumission si les champs sont invalides.
- [x] Tests Bridge de génération pour les règles de validation.
- [ ] Compilation Flutter native et tests d’exécution sur Windows et Android.
- [ ] Contrôle de types de champs et validateurs spécifiques aux modèles de données.
