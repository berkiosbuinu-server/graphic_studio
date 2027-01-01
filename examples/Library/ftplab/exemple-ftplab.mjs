import { FtpLab, VERSION, COMMAND_IDS } from '../../../libraries-repo/ftplab/src/index.mjs';

console.log('ftpLab', VERSION, '—', COMMAND_IDS.length, 'commandes disponibles :');
console.log(COMMAND_IDS.join(', '));
console.log('Moteur :', typeof FtpLab, '(une connexion demande un serveur FTP/FTPS).');
