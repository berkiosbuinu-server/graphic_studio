/** Exemple pédagogique : inscription + connexion avec Passo.
 * Pour la production, remplacez la Map par une base de données et ajoutez limitation
 * des tentatives, validation des entrées et gestion de session côté serveur.
 */
import passo from './src/index.mjs';

const utilisateurs = new Map(); // Démo seulement : données perdues à l'arrêt.

export async function inscrire(email, motDePasse) {
  const cle = String(email).trim().toLowerCase();
  if (!cle || utilisateurs.has(cle)) throw new Error('Compte invalide ou déjà existant.');
  if (typeof motDePasse !== 'string' || motDePasse.length < 12) {
    throw new Error('Utilisez un mot de passe d’au moins 12 caractères.');
  }
  const empreinte = await passo.hacher(motDePasse);
  utilisateurs.set(cle, { empreinte }); // Jamais le mot de passe en clair.
  return { cree: true };
}

export async function connecter(email, motDePasse) {
  const cle = String(email).trim().toLowerCase();
  const utilisateur = utilisateurs.get(cle);
  // Même réponse publique pour un compte inconnu ou un mauvais mot de passe.
  if (!utilisateur || !(await passo.verifierSansErreur(motDePasse, utilisateur.empreinte))) {
    return { ok: false, message: 'Identifiants incorrects.' };
  }
  // Une application réelle doit créer ici une session sûre, avec expiration et rotation.
  return { ok: true, utilisateur: cle };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const email = 'demo@berkios.local';
  await inscrire(email, 'UnePhraseSecreteTresLongue!2026');
  console.log(await connecter(email, 'UnePhraseSecreteTresLongue!2026'));
  console.log(await connecter(email, 'mauvais-mot-de-passe'));
}
