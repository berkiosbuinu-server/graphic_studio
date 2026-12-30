# Validation des extensions natives — BERKIOS GRAPHIC v0.7.81

## État de la vérification dans l'environnement de préparation

- Tests ciblés des extensions/PDF : 11/11 réussis.
- Suite complète du Bridge : 96/96 réussis avec `NODE_OPTIONS=--experimental-strip-types` sous Node.js 22.16.0. L'environnement du projet demande Node.js 22.18 ou supérieur ; la version exigée reste recommandée pour la validation officielle.
- Tests du Studio : 480/480 réussis.
- `npm run typecheck` et `npm run build` : non validés, car `npm ci` a dépassé le délai d'exécution dans l'environnement de préparation et l'installation locale des types `estree` est incomplète.
- Compilation Flutter réelle : non exécutée, Flutter n'est pas disponible dans l'environnement de préparation.

## Validation sur Windows

Depuis PowerShell, à la racine du dossier BERKIOS GRAPHIC :

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\validate-native-extensions.ps1
```

Pour vérifier un projet Flutter généré :

```powershell
.\scripts\validate-native-extensions.ps1 -FlutterProjectPath "C:\chemin\vers\projet_genere"
```

Pour vérifier aussi sa compilation Windows Release :

```powershell
.\scripts\validate-native-extensions.ps1 -FlutterProjectPath "C:\chemin\vers\projet_genere" -BuildWindows
```

Le script exige Node.js 22.18 ou supérieur, réinstalle les dépendances du Studio de façon reproductible, puis lance les contrôles TypeScript, Vite et les tests du Studio et du Bridge. Les vérifications Flutter ne sont exécutées que si un chemin de projet est fourni.
