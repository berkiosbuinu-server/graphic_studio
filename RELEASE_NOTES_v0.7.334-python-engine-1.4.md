# BERKIOS Python Engine 1.4

- Runtime Python embarqué pour les applications Flutter Desktop (Windows, Linux et macOS), construit avec PyInstaller en mode dossier.
- Adaptateur Android basé sur Chaquopy et adaptateur Web basé sur Pyodide.
- Sorties `print()` redirigées vers la sortie BERKIOS ; `print(..., target="id")` et `berkios_set()` permettent de cibler un composant.
- Les bibliothèques Python sont résolues à partir des imports et intégrées au runtime Desktop lorsqu'elles sont disponibles dans le catalogue.

Cette note décrit le socle de l'Engine 1.4. Les sessions persistantes multi-blocs sont renforcées dans la version Studio 0.7.340.
