# Rendu Material dans Berkios Graphic Studio

Le rendu Material provient exclusivement de `berkios_icons`.

- Police : `MaterialSymbolsOutlined.ttf`.
- Mapping : `MaterialSymbolsOutlined.codepoints`.
- Famille CSS : `BerkiosMaterialSymbols`.
- Le catalogue central fournit le nom du glyphe et son codepoint vérifié.
- Le Studio ne convertit aucun identifiant externe en caractère Unicode.
- Une icône absente du mapping n'est pas proposée dans le sélecteur.

La synchronisation s'effectue avec `npm run icons:sync-central`.
