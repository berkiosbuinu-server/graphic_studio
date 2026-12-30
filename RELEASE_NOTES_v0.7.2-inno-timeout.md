# Correctif installateur Inno Setup — 19 octobre 2026

- Corrige « Délai dépassé pendant la création de l’installateur » : le délai ISCC passe de 2 min à 20 min.
- Délai ajustable via la variable d'environnement `BERKIOS_INNO_TIMEOUT_MS` (en millisecondes).
- Compression `lzma2/fast` + `LZMANumBlockThreads=4` pour accélérer la compression de la distribution Electron.
