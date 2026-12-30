# Hôte natif BERKIOS (Rust) — moteur « native »

Objectif : produire une application Windows **en un seul `.exe` de quelques Mo**, sans Electron (≈150 Mo), sans Flutter, sans compilation au moment de la génération.

```
studio/dist (lecteur) ─┐
projet .berkios        ├─►  paquet BKSP  ──►  berkios-host.exe  +  paquet   =   <Nom>.exe
app.json (titre, taille)┘                      (Rust, précompilé)   (ajouté à la fin)
```

Au démarrage, `<Nom>.exe` lit le paquet attaché à **son propre fichier**, ouvre une fenêtre avec la WebView du système (Microsoft Edge WebView2 sous Windows 10/11) et sert le lecteur depuis la mémoire par un protocole privé. Aucun serveur réseau, aucun fichier extrait.

## Contenu du dépôt
| Chemin | Rôle | Dépendances |
|---|---|---|
| `host/berkios-pack` | Format BKSP v1 : lecture, validation, CRC-32, chemins sûrs, types MIME | aucune (std) |
| `host/berkios-host` | Fenêtre `tao` + WebView `wry`, protocole `berkios`, navigation verrouillée | wry, tao, http |
| `bridge/engines/native/pack.mjs` | Empaqueteur Node du même format | aucune |
| `bridge/engines/native/index.mjs` | Moteur `native` du Bridge (`engine: "native"`) | — |

## Format BKSP v1
```
[ exécutable ][ payload ][ pied : 24 octets ]
payload : "BKSP" | version u8=1 | n u32 | n × ( longueur chemin u16 | chemin UTF-8 | longueur données u64 | données )   (little-endian)
pied    : longueur payload u64 | CRC-32(payload) u32 | réservé u32=0 | "BKSPEND1"
```
Chemins relatifs en `/`, sans `..`, `\`, nul ni doublon (refusés à l'écriture **et** à la lecture ; `%2e%2e` est décodé avant contrôle). Paquet limité à 1 Gio. Le test Rust `compatible_avec_l_empaqueteur_node` lit un fichier produit par `pack.mjs` : les deux implémentations doivent rester alignées.

## Compiler l'hôte (une fois)
Prérequis Windows : Rust (rustup, cible `x86_64-pc-windows-msvc`) + Visual Studio Build Tools (C++).
```
build-host.bat        # cargo test -p berkios-pack, puis cargo build --release -p berkios-host
```
Le Bridge cherche `berkios-host.exe` dans : `BERKIOS_NATIVE_HOST` → `bridge/engines/native/bin/` → `host/target/release/`.
Puis, dans le Studio : *Windows · EXE* → moteur **Hôte natif (Rust)**.

## État de vérification — à lire
- **Vérifié ici (Linux, hors ligne)** : `berkios-pack` (7 tests, dont compatibilité Node), module `config` de l'hôte (3 tests), empaqueteur et moteur Node (6 tests), Bridge complet (59 tests), Studio (typecheck + 106 tests).
- **NON compilé, NON exécuté ici** : `berkios-host/src/main.rs` et le rendu réel sous WebView2 (Cargo n'est pas installé dans cet environnement). Les versions de `wry`/`tao` sont épinglées (`=`) car leur API change d'une version mineure à l'autre ; vérifier `build-host.bat` sur Windows après une modification du host et corriger les éventuelles signatures d'API signalées par Rust.

## Limites connues
- **WebView2 requis** (présent par défaut sur Windows 11 et Windows 10 à jour ; sinon l'hôte affiche un message d'erreur).
- **Signature de code** : ajouter un paquet à la fin d'un `.exe` invalide une signature Authenticode déjà posée. Signez le `.exe` **final** (après génération), ou signez chaque application générée.
- `rcedit` (icône, version) réécrit le PE et peut supprimer le paquet : le moteur le vérifie et ré-appose le paquet si besoin (`ensurePackSurvives`).
- Les appels REST du projet restent soumis aux règles CORS de la WebView. Le host expose maintenant un pont `window.ipc` à liste blanche pour créer, fermer, déplacer et redimensionner les fenêtres natives. L'accès natif aux fichiers, SQLite et à l'impression reste hors de ce pont.
- Windows uniquement. Android : toujours via Flutter.
- Les modifications Studio/Bridge ci-dessus ne changent rien au comportement des moteurs Electron et Flutter.
