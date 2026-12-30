# BERKIOS GRAPHIC v0.7.101 — Accès contrôlé aux fichiers externes

## Ajouts
- `autoriser-dossier-externe "$chemin"` ouvre un sélecteur de dossier natif. Le chemin sélectionné est enregistré dans `$chemin`; les droits sont temporaires et disparaissent à la fermeture du Studio.
- Les commandes disque existantes acceptent maintenant des chemins absolus situés dans un dossier autorisé, ainsi que leurs chemins relatifs historiques dans le workspace.
- `fichier-lire-lien "https://..." "$contenu"` lit un document texte public HTTP/HTTPS, jusqu'à 10 Mio et 15 secondes, sans transmettre de cookies/identifiants. Le serveur distant doit autoriser la requête CORS depuis les clients Web.
- Le dossier autorisé peut être révoqué depuis l'API native `revoke_external_folders`.

## Sécurité
- Aucun accès absolu n'est accordé avant une sélection explicite de dossier.
- Les chemins sont canonisés et vérifiés contre les racines autorisées; les liens symboliques sortants sont refusés.
- Le répertoire racine autorisé ne peut pas être supprimé par `dossier-supprimer-disque`.
- Sur le Web, le navigateur ne donne pas accès aux chemins arbitraires. Utiliser un sélecteur de fichier/dossier ou un lien HTTP/HTTPS compatible CORS.

## Limites vérifiées
- Autorisation par sélecteur et accès aux chemins absolus : application desktop Tauri.
- La lecture d'URL dans le Studio Web dépend de CORS et ne permet pas de contourner l'authentification d'un site.
- Compilation native Rust/Tauri non effectuée dans cet environnement.
