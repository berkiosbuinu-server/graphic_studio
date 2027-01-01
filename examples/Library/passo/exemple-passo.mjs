import passo from '../../../libraries-repo/passo/src/index.mjs';

const empreinte = await passo.hacher('MonSecretFort2026!');
console.log('Mot de passe valide :', await passo.verifier('MonSecretFort2026!', empreinte));
