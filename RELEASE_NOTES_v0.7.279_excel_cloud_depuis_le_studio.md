# BERKIOS GRAPHIC v0.7.279 — Excel Cloud piloté depuis le Studio (serveur VPS)

Base : v0.7.278. Le backend étant sur un VPS, l'analyse, le plan et l'importation s'exécutent maintenant **sur le serveur** et se pilotent **depuis le Studio**. Le CLI (`npm run cloud:*`) reste disponible et inchangé.

## Serveur (`client-serveur/berkios-server`)
- `excel-cloud.mjs` : service qui réutilise tel quel le moteur `excel_engine/src/cloud` (une seule logique, la même que le CLI).
- Routes `/admin/v1/excel-cloud/*` (README) : téléversement binaire, création d'une importation (analyse + plan), modification du mapping/relations (recalcule le plan, **invalide la simulation**), simulation, démarrage, rapports JSON/Markdown, suppression du suivi (ne touche jamais aux données en base).
- **Garde-fous** : l'importation exige une simulation à jour, au moins une ligne valide, `confirm:true` et un PostgreSQL joignable ; un seul travail par importation ; verrou consultatif PostgreSQL du moteur contre les doubles imports ; au redémarrage du serveur, les importations « en cours » passent en « interrompues » et se reprennent après le dernier lot validé.
- **Secrets** : l'URL PostgreSQL n'est lue que côté serveur ; toute adresse/mot de passe présent dans une erreur est masqué avant d'être renvoyé (testé).
- Téléversement : extension **et** contenu vérifiés (signature ZIP/OLE), taille limitée (50 Mo par défaut), nom nettoyé, rangement sous l'empreinte SHA-256 (aucun chemin fourni par le client n'est utilisé).
- Variables : `BERKIOS_EXCELCLOUD_DATABASE_URL`, `BERKIOS_EXCELCLOUD_MAX_UPLOAD_MB`, `BERKIOS_EXCELCLOUD=off`. `pg` ajouté en `optionalDependencies`.

## Studio
- Onglet **Excel Cloud** refait (`excel-cloud-view.ts`) : **Classeur** (glisser-déposer, identifiant d'entreprise) → **Plan** (clé primaire et type de chaque colonne, relations entre feuilles, champs sensibles, avertissements d'analyse, macros/formules signalées) → **Simulation** (lignes lues/valides/rejetées, motifs en français, extraits des lignes rejetées, relations proposées, rapport .md) → **Importation** (confirmation explicite, barre de progression, reprise, contrôles de cohérence, clés étrangères, rapport .md).
- L'onglet affiche ce qui manque sur le serveur (lecture des classeurs absente, PostgreSQL non configuré ou injoignable) ; l'analyse et la simulation restent utilisables sans base.
- Tout texte venu du serveur est échappé (testé avec un nom de feuille `<img onerror>` dans un vrai navigateur : rien n'est exécuté).

## Vérifications
- `client-serveur` : 24/24 (8 nouveaux, dont une **importation réelle dans PostgreSQL 16** : provisionnement, lots, relations, contrôles).
- `excel_engine` cloud : 31/31 avec PostgreSQL 16 réel (aucun test ignoré).
- Studio : 988/1001 ; les 13 échecs sont **les mêmes qu'avant** (noms identiques) et sans rapport. 3 tests ajoutés. `tsc` sans erreur nouvelle.
- Bout en bout dans Chromium (page réelle, serveur HTTP réel, PostgreSQL 16 réel) : envoi → plan → changement de type → relation → simulation (21 lignes, 19 valides, 2 rejetées) → import de 19 lignes avec clé étrangère posée → rapport téléchargé → réouverture depuis la liste. Aucune erreur console ; pas de débordement à 390 px.

## Limites — à vérifier sur le VPS
1. **Lecture réelle des `.xlsx`** : le paquet `xlsx` n'était pas installable ici ; les tests utilisent le même lecteur simulé que ceux du moteur. Premier essai à faire avec `FACTURE.xlsm`.
2. **Paquet `pg` réel** non exécuté (client PostgreSQL de test minimal utilisé). `pgPoolFactory` est court mais non testé avec `pg`.
3. **SheetJS 0.18.5 (npm) a des failles connues** (pollution de prototype, ReDoS ; corrigées en 0.19.3+, distribuées hors npm). Les classeurs sont envoyés par un administrateur authentifié, ce qui limite le risque ; migrer le moteur vers une version corrigée avant d'ouvrir à des clients.
4. **L'analyse et la simulation tournent dans le processus du serveur** : un très gros classeur bloque brièvement l'API d'administration. Limite de 50 Mo ; un processus dédié serait l'étape suivante.
5. **Valeurs sensibles** (mots de passe…) : toujours rejetées par le moteur tant qu'aucun traitement cryptographique n'est configuré. Le Studio l'explique ; il n'existe pas encore de réglage pour les hacher.
6. Importation **initiale** seulement (pas de synchronisation d'un classeur modifié) ; pas de comptes ni de quotas par client (un seul jeton d'administration, inchangé).
7. Les numéros de version des `package.json` / `VERSION.txt` ne sont pas modifiés.
