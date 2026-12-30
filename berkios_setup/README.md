# BERKIOS SETUP — l'installateur de BERKIOS GRAPHIC

Remplace Inno Setup. Pour chaque application Windows générée par le Studio :

- `<Nom>_<version>.bksp` : paquet vérifié (SHA-256), à publier sur BERKIOS Store ;
- `<Nom>_Setup_<version>.exe` : assistant d'installation autonome, avec raccourcis et désinstalleur.

## Fonctionnement

`bksp-setup.exe` est un assistant précompilé. `bksp build-setup` y ajoute le paquet de l'application :
rien n'est recompilé à chaque installateur.

## Préparer le moteur (une fois)

Windows 10/11, Rust stable (MSVC) : lancer `build-engine.bat`. Sans cela, le Studio le compile à la
première génération. Les binaires placés dans `bin\` évitent d'avoir Rust sur les autres postes ;
la préparation de BERKIOS GRAPHIC Desktop les embarque.

Après une modification du moteur, relancer `build-engine.bat` : les binaires de `bin\` sont prioritaires.

## Variables

| Variable | Rôle |
|---|---|
| `BERKIOS_BKSP_PATH` | chemin de `bksp.exe` (avec `bksp-setup.exe` à côté) |
| `BERKIOS_SETUP_DIR` | dossier `berkios_setup` |
| `BERKIOS_SETUP_TARGET_DIR` | dossier de compilation Cargo |
| `BERKIOS_SETUP_SCOPE` | `user` (défaut, sans droits administrateur) ou `machine` |

## Désinstallation

Seuls les fichiers installés sont supprimés. Un dossier contenant d'autres fichiers est conservé.

## Signature

Signer les `Setup.exe` avec `tools\sign_setup.ps1` (certificat Authenticode) avant de les diffuser.
La signature s'ajoute après le paquet et reste compatible.

## Designer autonome

`designer\run_windows.bat` (Python 3.11+, PySide6). Le mode « dossier » n'a pas besoin du Studio.
