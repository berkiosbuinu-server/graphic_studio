# BERKIOS GRAPHIC v0.7.284 — Excel Cloud : hachage des champs sensibles

## Ce qui change
Jusqu'ici, toute valeur d'un champ sensible (mot de passe, jeton, secret…) était **rejetée** à l'importation. Chaque champ sensible peut maintenant recevoir l'un de trois traitements, choisi dans le Studio (étape « Plan ») ou dans le mapping (`sensitiveMode`) :

| Traitement | Effet |
|---|---|
| `reject` (défaut) | comportement inchangé : la ligne est rejetée (`SENSITIVE_FIELD_REQUIRES_TRANSFORM`) |
| `hash` | la valeur est hachée avec **scrypt** avant l'écriture ; seule l'empreinte est stockée (colonne `TEXT`) |
| `discard` | la valeur n'est pas importée ; la colonne existe et reste `NULL` |

## Hachage
- Algorithme : scrypt (`node:crypto`, aucune dépendance), N = 2^15, r = 8, p = 3 (recommandation OWASP), sel aléatoire de 16 octets **par valeur**.
- Format : `$scrypt$ln=15,r=8,p=3$<sel>$<empreinte>` (inspiré de PHC). Les paramètres sont stockés avec l'empreinte : on pourra les durcir plus tard sans casser les anciennes valeurs.
- `verifySecret(clair, empreinte)` (dans `excel_engine/src/cloud/secrets.mjs`) compare en temps constant ; les paramètres lus dans l'empreinte sont bornés (une empreinte falsifiée ne peut pas épuiser la mémoire du serveur). Valeurs normalisées NFKC ; 1 024 caractères maximum.
- Le hachage a lieu **par lot, juste avant l'écriture** : la simulation ne calcule rien de coûteux, et le clair n'existe qu'en mémoire.

## Aucune fuite du clair
- Rapports, journal des problèmes (`_berkios_import_issues`), tableau `_berkios_row_map` : les valeurs protégées y sont masquées. L'empreinte de ligne (`row_hash`) n'utilise plus le clair : un HMAC à clé éphémère le remplace pour les champs hachés.
- Deux chemins de fuite existants (lignes orphelines, conflit de clé en base) masquent désormais aussi les champs protégés.
- Un champ haché ou ignoré ne peut être ni clé primaire ni porter une relation ; une colonne hachée est toujours `TEXT`, une colonne ignorée accepte `NULL`.
- Le résumé `protectedFields` du rapport indique, par champ, le traitement et le nombre de valeurs protégées (jamais les valeurs).

## Serveur
- Après une importation **terminée** qui hache ou ignore au moins un champ, le classeur en clair est **supprimé du serveur** (sauf si une autre importation non terminée en dépend). Supprimer le suivi d'une telle importation le supprime aussi.
- Une importation interrompue ou en échec garde le classeur (nécessaire à la reprise) : supprimez le suivi si vous abandonnez.
- Lecture : `workbookPurged`, `sensitiveMode` par champ du plan, `protectedFields` dans les rapports. Une simulation ou un démarrage sur un classeur supprimé répond 409 `WORKBOOK_DELETED`.

## Route de vérification
`POST /admin/v1/excel-cloud/imports/:id/verify-secret` — corps `{ "table": "utilisateurs", "field": "mot_de_passe", "key": "U001", "secret": "…" }` → `{ "data": { "valid": true|false } }`.
- Jeton administrateur requis ; importation terminée ; champ obligatoirement haché.
- Recherche de l'enregistrement : par la clé primaire issue d'Excel par défaut ; sinon `by` = n'importe quelle colonne **non protégée** de la table (ex. `"by": "email"`). **Obligatoire** pour une table à clé générée. Si plusieurs enregistrements portent la même valeur : 409 `AMBIGUOUS_KEY` (choisissez une colonne unique) ; une colonne protégée ou inconnue : 422.
- Jamais l'empreinte dans la réponse ; enregistrement inconnu, sans mot de passe ou mot de passe faux : **même réponse** et même durée (empreinte factice calculée).
- Verrou : 5 échecs par enregistrement sur 15 minutes et 60 essais par minute et par importation → 429 `RATE_LIMITED` avec `retryAfter` (secondes). Compteurs **persistants** (SQLite, table `verify_log`) : le verrou survit à un redémarrage ou à un déploiement. Chaque essai est compté avant la vérification (des essais simultanés ne dépassent pas la limite) ; un succès efface les échecs ; une panne PostgreSQL n'est jamais comptée comme un échec.
- Le serveur lit l'empreinte dans PostgreSQL (le Studio ne s'y connecte toujours jamais). Une application finale appellera `verifySecret` depuis son propre backend ; cette route sert aux tests et à l'administration.

## Studio
Un sélecteur « Rejeter la ligne / Hacher (scrypt) / Ne pas importer la valeur » apparaît sous chaque champ sensible. Le changement passe par « Appliquer et recalculer le plan » et invalide la simulation. Les rapports indiquent les champs protégés ; l'écran de fin signale la suppression du classeur et propose un formulaire « Tester un mot de passe » (avec choix de la colonne de recherche) (le mot de passe saisi n'est jamais conservé dans la page).

## Tests
- Moteur : 11 nouveaux tests (scrypt, plan, simulation, valeur trop longue, plan falsifié, import réel PostgreSQL avec reprise et recherche du clair dans toutes les tables) ; suite Excel Cloud : 42/42.
- Serveur : 5 nouveaux tests (import réel haché, suppression du classeur, vérification et verrou, refus, verrou après redémarrage, panne PostgreSQL, table à clé générée) ; 23/23.
- Studio : 3 nouveaux tests ; `hosting.test.ts` 21/21 ; `tsc` : seules les erreurs CSS/Vite attendues.
- Chromium : parcours complet (défaut → choix « Hacher » → simulation → import réel) ; empreintes relues en base et vérifiées avec `verifySecret`.

## Limites
- Le verrou est par enregistrement et par importation (SQLite du serveur) ; il ne limite pas par adresse IP et ne protège pas plusieurs serveurs partageant des données différentes.
- Coût : ~100 ms par valeur (parallélisé sur le pool de threads de Node) ; 10 000 mots de passe ≈ quelques minutes. Réglable via `secretHash` ({ ln, r, p }).
- Le hachage ne protège pas contre un mot de passe faible : c'est un stockage, pas une politique de mots de passe.
- Les classeurs `.xlsx` réels (SheetJS) et le paquet `pg` n'ont pas été exécutés ici (lecteur et pool simulés comme pour la v0.7.279).
- Détection des champs sensibles : par nom d'en-tête (mot de passe, password, pass, secret, token). Une colonne nommée autrement (code PIN…) n'est pas proposée ; le mapping accepte néanmoins `sensitiveMode` sur n'importe quelle colonne.
