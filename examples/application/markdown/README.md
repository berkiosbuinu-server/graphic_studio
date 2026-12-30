# Lecteur Markdown

Application autonome (ouvrir `index.html`, aucune connexion ni serveur) pour **lire des fichiers Markdown** : plan, recherche, thèmes, impression. Moteur : `mdlab.js` (copie de `mdlab/dist/mdlab.js`).

- **Ouvrir** : bouton *Ouvrir* (Ctrl+O), *Dossier*, glisser-déposer, ou coller du texte (Ctrl+V). Plusieurs fichiers à la fois : les liens relatifs entre eux (`autre.md#section`) fonctionnent, et les **images** déposées avec le fichier s'affichent. Encodages UTF-8, UTF-16 et windows-1252 reconnus.
- **Lecture** : plan cliquable avec section active, fiche du front matter (auteur, date, mots-clés), sommaire généré à l'emplacement `<!-- toc -->`, alertes, tableaux, notes de bas de page, code coloré avec bouton *Copier*, barre de progression, temps de lecture.
- **Recherche** (Ctrl+F) sans tenir compte des accents ni de la casse, Entrée / Maj+Entrée pour naviguer.
- **Cases à cocher** : cocher une tâche modifie le texte source.
- **Modes** : Lecture, Source (modifiable, rendu en direct), Double (défilement synchronisé).
- **Outils** : mettre en forme, insérer/mettre à jour le sommaire, contrôler la qualité (lint), enregistrer en `.md` (BOM et fins de ligne conservés), exporter en HTML autonome (images intégrées), imprimer / PDF.
- **Affichage** : thème auto/clair/sombre/sépia, police, largeur, taille. Réglages, derniers documents (≤ 300 Ko) et position de lecture mémorisés localement.
- HTML brut du document **assaini** (pas de script, ni `javascript:`).

Limites : testé dans Chromium ; « Enregistrer » télécharge un fichier (pas d'écriture en place) ; un document de plus de 20 Mo est refusé ; les images relatives ne s'affichent que si elles sont ouvertes avec le document.
