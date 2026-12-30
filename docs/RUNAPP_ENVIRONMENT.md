# Environnement d'exécution RunApp (import Excel)

**Principe : le code d'un classeur importé n'est jamais traduit en BERKIOS.** Le VBA, les macros et les formules
sont conservés tels quels dans un paquet `app.runapp` et exécutés par le runtime `excelpro-runner`
(Rust, `berkios-excel-runtime`), y compris dans l'application compilée.

## Rôle de chacun
| Élément | Rôle |
|---|---|
| Studio | Retouche des composants (interfaces, widgets, liaisons `runtimeAction` / `runtimeEvents`). Ne touche jamais au VBA. |
| `app.runapp` | zip : `manifest.json`, classeur d'origine (`book.xlsx/.xlsm`), `vba/*.bas|.cls|.frm` (sources d'origine). |
| `excelpro-runner --serve` | Hôte local 127.0.0.1, jeton `x-runner-token`, CORS limité à `--allow-origin`, état persistant `--state`. |
| `window.__BERKIOS_RUNAPP__ = {url, token}` | Injecté dans l'application construite ; le Studio/lecteur appelle `/api/macro`, `/api/form-event`… |

## Cibles
- **Windows natif** : `app/app.runapp` + `app/runtime/excelpro-runner.exe` à côté de l'EXE. `host/berkios-host/src/runapp.rs`
  lance le runtime, injecte l'adresse, l'arrête à la fermeture. Génération refusée si le runtime Windows est absent
  (`BERKIOS_RUNAPP_RUNNER_WIN32` ou `bridge/runtime/runapp/win32/`).
- **Aperçu Studio** : routes Bridge `POST /api/runapp/start` / `stop` (binaire : `BERKIOS_RUNAPP_RUNNER` ou `bridge/runtime/runapp/`).
- **Web / site** : service cloud ExcelPro (`RunAppRuntimeClient` mode cloud) ; Flutter : `RunAppApiClient` (non vérifié ici).

## Limites (à connaître)
- Le runtime exécute un **sous-ensemble de VBA**. Toute instruction non prise en charge est **signalée** (`ignored`, `parse_errors`,
  avertissement dans le Studio) ; elle n'est jamais traduite ni masquée.
- Les binaires `excelpro-runner` sont à fournir par plateforme (construits depuis `runner_engine`).
- Les formules des cellules gardent leur texte Excel d'origine ; la valeur affichée vient du runtime.

## Vérifié / non vérifié
Vérifié : tests Rust du runner, e2e réel (macro → cellules → redémarrage), paquet zip, tests Node (hôte, moteur natif, Studio),
`runapp.rs` en test autonome avec le vrai binaire. **Non compilé ici** : `host/berkios-host` complet (wry/tao), Flutter/Dart,
conversion d'un vrai fichier avec `xlsx` (dépendances absentes).

## Rapport de compatibilité VBA (à l'import, avant le build)

Dès qu'un classeur est importé, le Studio demande au runtime (`excelpro-runner --compat`, route Bridge `POST /api/runapp/compat`) une analyse statique : procédures VBA non prises en charge ou partielles, fonctions de formule inconnues, objets COM/E-S fichier interdits par le bac à sable. Rien n'est exécuté ni traduit. Le résultat s'affiche en notification (✗ non prise en charge, △ partielle, ƒ fonction de formule) et le build demande une confirmation si le rapport n'est pas « prêt ». Même rapport côté cloud : `POST /api/v1/runtime/compat`.

Codes : SANDBOX_FORBIDDEN, IDENT_UNKNOWN, WSF_UNSUPPORTED, FORMULA_FUNCTION_UNSUPPORTED, MEMBER_UNKNOWN, COSMETIC_IGNORED, NEW_OBJECT_UNSUPPORTED, SYNTAX_UNSUPPORTED, PROPERTY_UNSUPPORTED, TYPE_UNSUPPORTED, DECLARE_UNSUPPORTED, CLASS_FEATURE_UNSUPPORTED, GOSUB_UNSUPPORTED, FILE_IO_FORBIDDEN, MID_STATEMENT, CALLS_INCOMPATIBLE.

## Builds « site » et Flutter : service cloud ExcelPro

Les deux builds exécutent le VBA sur `https://excelpro-api.berkios.online/api/v1/runtime` :

1. au build, le Bridge publie le paquet `.runapp` (`POST /api/v1/runtime/apps`, jeton de l'atelier ExcelPro, jamais écrit dans le build) et reçoit un `app_id` ;
2. site : `runtime.js` + `runtime-config.json` ; les boutons liés à une macro portent `data-runtime-action` et appellent `sessions/{id}/macros/execute` ; les cellules modifiées mettent à jour les éléments `data-cell`, l'événement `berkios:runtime-changes` est émis ;
3. Flutter : `lib/berkios_runapp.dart` (paquet `http`), `assets/runapp_config.json` ; `_runEvents` délègue au runtime, les cellules modifiées sont écrites dans le classeur embarqué ;
4. sans jeton ni `appId`, le build est généré avec un avertissement « non publié ».

Côté serveur (`routers/runtime_apps.py`, au-dessus des sessions existantes) : `POST /api/v1/runtime/apps` publie un `.runapp` (compte requis) ; `POST /apps/{id}/sessions` ouvre une session publique (jeton aléatoire, hash seul conservé), plafond `RUNAPP_PUBLIC_MAX_SESSIONS`, limitation de débit par IP (`RUNAPP_RATE_PER_MINUTE`), expiration par `PREVIEW_TTL_MINUTES`, CORS pour `*.sites.timlab.site` (`RUNAPP_ORIGIN_REGEX`). Le VBA s'exécute via `berkios-runtime run-macro` (bac à sable), sans processus persistant.

## Couverture étendue

~150 fonctions de formule ajoutées (math, texte, recherche, matrices dynamiques, ingénierie, complexes, CONVERT…) et de nombreuses fonctions/constantes VBA (StrConv, DateAdd/DateDiff, Format*, Filter, Switch, littéraux `#date#`, Enum, SpecialCells…). Non pris en charge (signalés par le rapport) : BESSEL*, FORECAST.ETS, LAMBDA/MAP/REDUCE/SCAN/BYROW/BYCOL/MAKEARRAY, WEBSERVICE, INFO ; en VBA : classes/Property, Type, Declare, E/S fichier, objets COM.
