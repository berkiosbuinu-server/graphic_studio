# BERKIOS GRAPHIC v0.7.67 — Comptes, navigation et mémorisation dans BERKIOS CODE

## Nouvelles commandes / syntaxe (FR / EN)
- `aller` / `go "Interface"` : navigation directe sans historique (permet connexion ⇄ inscription ⇄ accueil ; `ouvrir` refuse de rouvrir une interface déjà dans la pile).
- `stocker` / `store "clé" "Cible"` et `lire` / `recall "clé" "Cible" ["défaut"]` : mémorisation (localStorage du navigateur, sinon mémoire).
- `quitter` / `return` : arrête le script en cours.
- Variables `$nom` ; insertion `{composant}` / `{$variable}` dans `message`, `set`, `ajouter` et les clés.
- `si "A" = $b` : opérande de droite sans guillemets = composant ou variable, comparé en texte (« 1234 » ≠ « 01234 »). Les guillemets à droite forcent aussi la comparaison en texte.
- Le composant catalogue « Champ de mot de passe » masque désormais la saisie en aperçu.

## Exemple : `examples/compte-connexion-accueil.berkios.json`
- **Inscription** : nom + mot de passe, champs obligatoires, refus d'un nom déjà pris, compte mémorisé sous `compte:{nom}`.
- **Connexion** : compte inconnu / mot de passe incorrect / succès → Accueil ; bouton « Créer un compte ».
- **Accueil** : barre latérale (3 menus : Tableau de bord, Profil, Paramètres) ; chaque menu affiche « Ce menu « … » fonctionne. » ; utilisateur affiché ; déconnexion.

## Tests
`component-script.test.ts` : 12 tests. Vérifié dans Chromium (création, doublon, mauvais mot de passe, connexion, menus, déconnexion).

## Limites
Démonstration : mots de passe stockés en clair dans le navigateur (pas une vraie authentification). Aperçu du Studio uniquement. Les 7 échecs préexistants (v0.7.65) sont inchangés.
