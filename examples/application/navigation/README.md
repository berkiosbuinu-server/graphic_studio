# Atelier de navigation — les 7 composants « Navigation & menus »

`atelier-navigation.berkios.json` : mini-boutique de 5 interfaces qui utilise tous les composants de la catégorie **Navigation & menus**.

| Interface | Composants de navigation mis en scène |
|---|---|
| **Accueil** | Onglets, fil d'Ariane, ◀ Précédent / Suivant ▶, **menu contextuel** (clic droit : ouvrir une interface, lien externe, masquer l'astuce). |
| **Catalogue** | **Barre latérale**, tableau de 30 produits paginé (8 par page) et **pagination** qui le pilote ; son script `quand changement` lit la page courante et met à jour « Page n sur 4 ». |
| **Produit** | Menu contextuel (ajouter au panier, comparer, partager, masquer la description), bouton ◀ Retour (historique). |
| **Panier** | Fil d'Ariane (Accueil › Catalogue › Produit › Panier si vous avez suivi le parcours), menu contextuel. |
| **Aide** | Barre latérale et tableau récapitulatif des 6 manières de naviguer. |

## Utilisation
**Fichier → Importer** dans le Studio, puis **Aperçu**. Essayez : flèches ← → dans les onglets, clic sur les numéros de page, clic droit sur les zones bleues, ◀ Précédent après plusieurs interfaces.

## Dans l'application exportée
- **Flutter** : onglets, barre latérale et fil d'Ariane sont rendus nativement (historique d'interfaces partagé avec ◀ / ▶) ; le menu contextuel s'ouvre au clic droit ou à l'appui long ; la pagination change la page du tableau lié. Les liens externes s'ouvrent sur ordinateur **et** sur mobile (paquet `url_launcher`, protocoles http, https, mailto, tel).
- **Site web** : onglets, barre latérale et fil d'Ariane deviennent des liens (`aria-current` sur la page courante). Le **fil d'Ariane suit les pages réellement visitées** (mémorisées dans le navigateur ; revenir sur une page déjà visitée tronque le chemin). Le menu contextuel devient un menu déroulant (ouvert aussi au clic droit) dont les options « masquer/afficher » fonctionnent. Les boutons à script comme « Valider la commande » sont exportés (`set`, `afficher`, `masquer`, `basculer`, `aller`). La pagination et ◀ / ▶ utilisent `nav.js` : sans JavaScript la page reste lisible (tout le tableau est affiché). L'export de cet exemple ne produit **aucun avertissement**.

## Limites (non masquées)
- Site web : seules les commandes `set`, `afficher`, `masquer`, `basculer`, `aller` avec des **valeurs littérales** sont exportées ; une ligne avec variable (`{$x}`) ou une autre commande est ignorée et signalée par un avertissement. Le chemin du fil d'Ariane est propre à l'onglet du navigateur (sessionStorage).
- Flutter : code ajouté sans SDK Dart ici (contrôle structurel uniquement) ; lancer `flutter pub get` puis `flutter analyze` (nouvelle dépendance `url_launcher`).
- Mobile : le menu contextuel s'ouvre par appui long.

Régénération : `node scripts/build-navigation-example.mjs`. Tests : `studio/tests/example-navigation.test.ts`, `bridge/tests/navigation-menus.test.mjs`.
