# Icônes locales — BERKIOS GRAPHIC v0.7.173

## Installation des polices (Windows / PowerShell)

Depuis le dossier `studio` :

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\download-icon-fonts.ps1
npm run dev
```

Le script télécharge Material Symbols Outlined depuis le dépôt officiel Google et CupertinoIcons depuis le dépôt Flutter. Les polices sont placées dans `studio/public/assets/icon-fonts/`, servies localement par Vite, et le Studio n'a plus besoin de charger Material Symbols depuis Google Fonts.

## Important

- Material Symbols utilise des ligatures de noms, par exemple `home` ou `settings`.
- Le catalogue Flet contient des codes internes pour certaines familles ; ils ne doivent pas être interprétés directement comme des codepoints Unicode.
- La police Cupertino est téléchargée, mais son rendu n'est pas activé automatiquement à partir des codes internes du catalogue. Il faut construire/valider une table nom → codepoint issue de la même version du paquet Cupertino avant de l'activer.
- Le script inclut les références de licence ; conserver les fichiers de licence upstream pour toute redistribution.
