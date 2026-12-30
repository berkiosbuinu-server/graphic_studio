import bcrypt from 'bcryptjs';

const MIN_COST = 4;
const MAX_COST = 15;
function password(value) {
  if (typeof value !== 'string' || value.length === 0) throw new TypeError('Berkrypt : mot de passe non vide requis.');
  if (Buffer.byteLength(value, 'utf8') > 72) throw new RangeError('Berkrypt : bcrypt limite les mots de passe à 72 octets UTF-8.');
  return value;
}
function costOf(value) {
  if (!Number.isInteger(value) || value < MIN_COST || value > MAX_COST) throw new RangeError(`Berkrypt : le coût doit être compris entre ${MIN_COST} et ${MAX_COST}.`);
  return value;
}
function valid(hash) {
  return typeof hash === 'string' && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash);
}
export const berkrypt = Object.freeze({
  version: '1.0.0',
  algorithme: 'bcrypt',
  async hashpw(passwordValue, salt) {
    const pass = password(passwordValue);
    if (typeof salt !== 'string' || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{22}$/.test(salt)) throw new TypeError('Berkrypt : sel bcrypt invalide.');
    return bcrypt.hash(pass, salt.replace(/^\$2y\$/, '$2b$'));
  },
  async checkpw(passwordValue, hashed) {
    const pass = password(passwordValue);
    if (!valid(hashed)) throw new TypeError('Berkrypt : empreinte bcrypt invalide.');
    return bcrypt.compare(pass, hashed.replace(/^\$2y\$/, '$2b$'));
  },
  gensalt(rounds = 12, prefix = '2b') {
    costOf(rounds);
    if (!['2a', '2b'].includes(prefix)) throw new TypeError('Berkrypt : préfixe accepté : 2a ou 2b.');
    // bcryptjs 3.x génère toujours « $2b$ » et ignore tout argument de préfixe : on l'impose ici.
    return bcrypt.genSaltSync(rounds).replace(/^\$2[aby]\$/, `$${prefix}$`);
  },
  async hash(passwordValue, rounds = 12) {
    return this.hashpw(passwordValue, this.gensalt(rounds));
  },
  async verify(passwordValue, hashed) {
    try { return await this.checkpw(passwordValue, hashed); } catch { return false; }
  },
  validateHash: valid,
  getRounds(hashed) {
    if (!valid(hashed)) throw new TypeError('Berkrypt : empreinte bcrypt invalide.');
    return Number(hashed.slice(4, 6));
  },
  needsRehash(hashed, targetCost = 12) {
    costOf(targetCost);
    return !valid(hashed) || this.getRounds(hashed) < targetCost;
  },
});
export default berkrypt;
