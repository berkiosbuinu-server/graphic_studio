# BERKIOS Runtime Protocol (BRP) v1 — prototype

Statut : **étapes 1, 2 et 3** (protocole, BERKIOS CODE, classeur Excel). Implémentations : moteur `protocol/` (Node.js, **testé**, exécute BERKIOS CODE avec l'interpréteur du Studio) et client `runtime_flutter/berkios_client/` (Dart, **non compilé** dans l'environnement de préparation : pas de SDK Flutter).

## 1. Principe

Comme Flet, l'application est découpée en deux parties :

| Partie | Rôle | Où |
|---|---|---|
| **Moteur** (backend) | exécute la logique : BERKIOS CODE, commandes, formules, données ; détient l'état | un seul exemplaire, jamais réécrit en Dart |
| **Client** (frontend) | dessine, gère saisie/layout/animations, appelle les services de la plateforme | package Flutter `berkios_client`, précompilable |

Ils échangent des messages JSON. Le client ne contient **aucune sémantique BERKIOS CODE**.

## 2. Transport et cadrage

- **JSON Lines** : un objet JSON par ligne, UTF-8, terminé par `\n`. Pas de saut de ligne dans un message (JSON compact).
- Transports : stdin/stdout d'un processus enfant (desktop, **aucun port réseau**) ; canal en mémoire (tests) ; WebSocket en frames texte (web, plus tard). MessagePack est réservé à une version ultérieure.
- Un transport ne doit jamais interpréter les messages.

## 3. Enveloppe et version

Chaque message est un objet avec un champ `t` (type). Le client ouvre la session par `hello` ; le moteur refuse une version inconnue par `error` avec `fatal: true`.

## 4. Messages

### Client → moteur

| `t` | Champs | Rôle |
|---|---|---|
| `hello` | `v` (entier), `client`, `platform` | ouvre la session ; le moteur répond `init` |
| `event` | `iface`, `id`, `name`, `value?`, `ackSeq?` | interaction. `click`, `change` (`value` = texte saisi), `submit`, `focus`, `blur` : `id` = composant. `key` / `keyup` : `id` = `$iface`, `value` = `KeyboardEvent.key` (`" "`, `ArrowUp`, `a`…). `ackSeq` = dernier `seq` appliqué par le client |
| `result` | `id`, `ok`, `value?` ou `error:{code,message}` | réponse à un `service` |
| `viewport` | `w`, `h` | taille disponible (utile au moteur responsive, étape ultérieure) |
| `error` / `bye` | | fin ou erreur côté client |

### Moteur → client

| `t` | Champs | Rôle |
|---|---|---|
| `init` | `v`, `app:{name,mainInterfaceId}`, `interfaces:[{id,name,kind,canvas,layout,widgets[]}]` | arbre complet. Les `widgets` sont les objets du schéma projet 1.x, **sans leur propriété `script`** : le code BERKIOS reste dans le moteur et n'est jamais envoyé au client |
| `patch` | `seq`, `ops[]` | modifications de l'arbre (voir §5) |
| `cmd` | `seq`, `name`, `args` | effet impératif sur le client (voir §6) |
| `service` | `id`, `name`, `args` | demande d'un service plateforme ; le client répond par `result` |
| `error` | `code`, `message`, `fatal?` | erreur de protocole ou du moteur |
| `bye` | | fin de session |

`seq` est un entier strictement croissant, **partagé** par `patch` et `cmd`. Un `patch` dont le `seq` n'est pas supérieur au dernier `patch` appliqué est rejeté (`stale_seq`).

## 5. Opérations de `patch`

- `{"op":"set","iface","id","path","value"}` : écrit `value` à `path` (chemin pointé, p. ex. `text`, `style.color`) ; crée les objets intermédiaires manquants.
- `{"op":"add","iface","node","index?"}` : insère un composant (ignoré si l'`id` existe déjà ; `index` borné à la liste).
- `{"op":"remove","iface","id"}` : supprime un composant.

Règles :
1. **Atomicité des chemins** : tous les chemins d'un patch sont validés avant la première modification.
2. Les clés `__proto__`, `constructor`, `prototype` et les segments vides sont refusés (`bad_path`).
3. Une opération visant une interface ou un composant inconnu est **ignorée** (un événement peut croiser une suppression) ; elle ne compte pas dans le nombre d'opérations appliquées.

## 6. Commandes (`cmd`) et services

**Commandes** (effet impératif, sans réponse) :

| `name` | `args` | Effet côté client |
|---|---|---|
| `goto` | `interface` | page : remplace la pile ; `modal`/`drawer` : empile |
| `close` | `interface` | dépile |
| `toast` | `text`, `kind` (`info`/`error`) | notification |
| `focus` | `interface`, `id` | donne le focus (non rendu en v1 du client) |
| `animate` | `interface`, `id`, `kind` | animation (non rendue en v1 du client) |
| `beep`, `audio`, `print`, `toggle-sidebar`, `quit` | selon la commande | `beep` rendu ; les autres sont transmises à la vue |
| `video` | `action`, `value`, `interface?`, `id?` | commande du lecteur vidéo (voir §6 ter) |
| `canvas` | `interface`, `id`, `ops[]` | **une image** de dessin (le moteur accumule les opérations jusqu'à « present ») ; non rendu en v1 du client |
| `log` | | réservé |

Un client ignore une commande qu'il ne connaît pas.

**Services** (le moteur attend un `result`) :

| `name` | `args` | Résultat | Fourni par le client Dart |
|---|---|---|---|
| `presse-papiers.copier` | `text` | `true` | oui |
| `dialogue.confirmer` | `question` | booléen | oui |
| `dialogue.demander` | `question`, `defaultValue?` | texte ou `null` | oui |
| `dialogue.message` | `title?`, `message`… | `{action:"ok"}` | oui (simplifié) |
| `fichier.enregistrer` | `filename`, `content` | | non |
| `voix.lire` | `text` | | non |
| `feuille.imprimer` | `job:{sheetName,area,orientation,paperSize,fileName}` | | non (impression et export PDF d'une feuille) |

Un client sans le service répond `ok:false`, `error.code = "unsupported"` : le script reçoit alors une erreur claire (toast). Un service sans réponse expire après 120 s. Réservés, non implémentés : `fichier.choisir`, `photo.prendre`, `audio.enregistrer`, `pdf.imprimer`, `voix.lire`.

**Pris en charge par le moteur lui-même** (desktop) : variables, `stocker`/`lire`/`oublier` (fichier JSON optionnel `--store`), `requete`/`lire-url` (http(s) seulement, 10 s, 2 Mo), minuteries `toutes les N s`, touches `quand touche …`, scripts d'interface `quand chargement` / `quand fermeture`, déplacement/placement de composants.

## 6 ter. Lecteur vidéo (v0.7.290)

La commande BERKIOS CODE `video` (jouer, pause, basculer, arreter, volume, position, avancer, reculer, vitesse, muet, boucle, plein-ecran, source) est exécutée par le moteur. Aucun nouveau type de message : la version du protocole reste 1.

- **Moteur → client** : `cmd` de nom `video`, `args = { action, value, interface?, id? }`. `action` ∈ `play | pause | toggle | stop | volume | seek | forward | back | speed | mute | loop | fullscreen | source` ; `value` est le texte de l'argument tel que le script l'a écrit (`"40"`, `"+10"`, `"1:30"`, `"50%"`, `"oui"`, `""`), que le client interprète avec les mêmes règles que `studio/src/model/video.ts` (`parseVideoVolume`, `parseVideoPosition`, `parseVideoSpeed`, `parseVideoSkip`, `parseVideoFlag`). `interface`/`id` désignent le composant `video` piloté (absents : lecteur sans image).
- **`source`** : si le composant porte déjà sa vidéo (`videoSrc`), `value` est vide et le client lit la source dans son propre arbre ; sinon `value` est une adresse `http(s)`. Le moteur refuse `javascript:`, `file:`, les adresses avec identifiants, etc. (toast d'erreur, aucune `cmd` envoyée).
- **Client → moteur** : `event` de nom `media`, `{ t: "event", iface, id, name: "media", state: { time, duration, status, volume, speed, muted, loop, width, height, error } }`, envoyé à chaque changement notable et au plus quatre fois par seconde pendant la lecture. `status` ∈ `none | playing | paused | stopped | ended | error`. Le moteur borne chaque valeur, ignore l'événement d'un autre composant et celui reçu tant que le code n'a choisi aucune vidéo.
- **Variables** : `{video.temps}`, `{video.duree}`, `{video.progression}`, `{video.etat}`, `{video.volume}`, `{video.vitesse}`, `{video.titre}`, `{video.largeur}`, `{video.hauteur}`, `{video.muet}`, `{video.boucle}`, `{video.erreur}`, `{video.source}` sont lues dans l'état tenu par le moteur (mélange de ce que le code a demandé et de ce que le client a remonté).
- Un client qui ne sait pas jouer de vidéo ignore la `cmd` ; les variables restent alors à l'état demandé par le code.

## 6 bis. Classeur Excel (étape 3)

Pour un projet issu d'un import Excel (`project.excelWorkbook.sheets`), le moteur charge **`excel_engine`** à la demande : c'est la **source unique des formules** (le Studio utilise le même code). Le client n'embarque aucun moteur de formules.

- **Copie de travail** : le moteur modifie une copie du projet ; le fichier d'origine n'est jamais touché. `classeur-enregistrer` écrit la copie dans le fichier donné par `--workbook-out`, sinon un toast d'erreur explique l'option manquante.
- **Commandes** `cellule-ecrire`, `cellule-lire`, `cellule-vider`, `feuille-activer`, `table-cellule-ecrire`, filtres de tableau… : exécutées par `createWorkbookHost` d'`excel_engine`. Sans classeur, elles échouent avec un message clair.
- **Liaisons cellule ↔ composant** (`excelBinding`, formes `{sheet,cell,property,mode}` ou `{worksheet,address}`) pour les types `label` (→ `text`), `input` et `checkbox` (→ `value`) : au démarrage, puis après chaque écriture de cellule, le moteur relit les cellules liées et n'envoie un `patch` que pour les valeurs qui ont changé. Un champ lié en `two-way`/`write` écrit sa cellule à chaque événement `change` (formules recalculées), sans renvoyer de `patch` au champ saisi.
- **Saisie numérique** : si la cellule liée contient déjà un nombre et que la saisie en est un (virgule décimale acceptée), un **nombre** est écrit ; sinon la saisie reste du texte. Sans cette règle, `SUM` ignorerait la valeur saisie. Le Studio, d'après le code lu, écrit la chaîne telle quelle : à aligner.
- Les messages reçus pendant le chargement d'Excel sont mis en file et traités dans l'ordre.
- **Pas encore** : composants de tableau/grille Excel (il manque un modèle de vue : lignes visibles, filtres, pagination, formats), formats de nombre d'affichage, images Excel, `uiCommand`, SQL/données, fichiers de l'espace de travail.

## 7. Correspondance avec l'existant

L'interface Dart `BerkiosScriptHost` (bridge/runtime/berkios_script.dart) devient le protocole :

| Méthode actuelle | Message BRP |
|---|---|
| `setValue`, `setVisibility`, `setStyle`, `setEnabled`, `moveBy`, `placeAt` | `patch` `set` (`text` — ou `value` pour un champ de saisie —, `visible`, `style.*`, `enabled`, `x`/`y`) |
| `getValue` | l'état vit dans le moteur ; le client envoie `event change` |
| `gotoInterface`, `openTarget`, `toggleSidebar`, `notify`, `focusTarget`, `animateTarget` | `cmd` |
| `copyToClipboard`, `saveFile`, `audio`, `authorizeExternalFolder`… | `service` |
| `storeValue`, `recallValue`, `workspace*`, `httpGet` | moteur (desktop) ou `service` (mobile), selon la politique de permissions |

## 8. Sécurité

- Canal local sans port réseau (stdio) ; un transport réseau devra être authentifié et lié à `127.0.0.1`.
- Le client traite les messages du moteur comme non fiables : validation de forme, chemins filtrés, aucun `eval`.
- Les services sensibles restent soumis à la politique de permissions BERKIOS.

## 9. Conformité

`protocol/vectors/*.json` sont exécutés **par le moteur de référence (JS) et par le client (Dart)** : mêmes `init` + `patch`, mêmes assertions. Toute évolution du protocole commence par un vecteur.

## 10. Limites (étapes 1 et 2)

- **Rendu client** : `label`, `button`, `input`, `panel` seulement ; les autres types affichent un repère « non pris en charge ». Disposition absolue mise à l'échelle (le moteur responsive viendra ensuite). `focus`, `animate` et `canvas` sont transmis mais pas encore dessinés.
- **Moteur** : exécute BERKIOS CODE (événements, touches, minuteries, scripts d'interface, dialogues, réseau, stockage). **Pas encore** : commandes de données/SQL, fichiers (`workspace*`), commandes de projet/UI (`uiCommand`), grilles Excel (voir §6 bis), actions déclaratives autres que `open-interface`, `close-interface`, `message`, `show/hide/toggle-widget` (les autres affichent un toast d'erreur explicite, jamais un échec silencieux).
- **Dépendance** : le moteur importe directement `studio/src/model/component-script.ts` (Node.js ≥ 22.18, ou `--experimental-strip-types` sur 22.6–22.17). Un empaquetage en un seul fichier est à faire pour la diffusion.
- Les touches répétées (maintien) ne sont pas envoyées ; un événement `change` part à chaque frappe ; images, tableaux et jeux restent hors périmètre.
- La pile d'interfaces est maintenue des deux côtés avec la même règle ; à terme le moteur en sera la seule source.
- Latence : chaque interaction fait un aller-retour. Les boucles de jeu à 60 images/s ne sont pas validées.
