# v0.7.308 — Hébergement de sites web depuis le Studio

- Hébergement → onglet **Site web** (et bouton « Site web » du ruban) : publie le site du projet à `https://<nom>.sites.berkios.online`.
- Choix d'un site existant ou création d'un nouveau (adresse validée comme sur le serveur), note de version facultative.
- Après « Générer » avec le moteur *Site web (HTML)* : bouton **Publier en ligne**.
- Bridge : nouvelle route `POST /api/site/archive` (génère le site en archive ZIP en mémoire, rien n'est écrit sur le disque).
- Offres, variables d'environnement, domaines personnalisés et versions : gérés sur ExcelPro (page « Mes sites »).
- Tests : `studio/tests/sites-hosting.test.ts`, `bridge/tests/site-archive.test.mjs`.
