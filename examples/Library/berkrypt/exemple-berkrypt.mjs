import berkrypt from '../../../libraries-repo/berkrypt/src/index.mjs';

const empreinte = await berkrypt.hash('mot de passe', 10);
console.log('Vérification correcte :', await berkrypt.verify('mot de passe', empreinte));
console.log('Vérification fausse  :', await berkrypt.verify('autre', empreinte));
