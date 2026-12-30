# Installation de Passo Native sur Windows et Linux

Pré-requis : **Node.js 22 ou plus récent**. Aucun `npm install` n'est nécessaire : Passo n'a aucune dépendance (`node:crypto` et `node:sqlite` sont intégrés). Aucun outil de compilation C++ requis.

## Windows (PowerShell) / Linux

```bash
cd libraries-repo/passo
node --version        # v22 ou plus
npm test              # 14+ tests, aucun ignoré
node examples-auth-sqlite.mjs
```

`node:sqlite` peut afficher un avertissement « ExperimentalWarning » sur certaines versions de Node 22 ; il est sans conséquence. Sur Node < 22.5, `node:sqlite` est absent : mettez Node à jour.

## Tests de bout en bout avec le Bridge

```bash
cd bridge
npm test              # inclut tests/passo-commands.test.mjs
```

## Exemples

- `examples-inscription.mjs` : hachage seul (définir `PASSO_DEMO_PASSWORD`).
- `examples-auth-sqlite.mjs` : inscription, connexion, session, révocation.
- `examples-inscription-connexion.mjs` : version pédagogique en mémoire (jamais en production).

En production : HTTPS, limitation de débit HTTP en plus de celle de Passo, sauvegarde et permissions du fichier SQLite, journalisation sans secrets.
