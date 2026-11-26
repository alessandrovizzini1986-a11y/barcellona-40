// IronHorse: gli script .ts della palestra richiedono Node 22.18 (type stripping). JS classico, senza sintassi
// recente: deve arrivare a dare il messaggio anche su Node vecchi, che non leggono nemmeno un file .ts (C-41).
var versione = process.versions.node;
var parti = versione.split('.');
var maggiore = Number(parti[0]);
var minore = Number(parti[1]);
if (maggiore < 22 || (maggiore === 22 && minore < 18)) {
  process.stderr.write('IronHorse: serve Node 22.18 o più recente (hai v' + versione + '). Il sito da solo si costruisce con «npm run build:sito».\n');
  process.exit(1);
}
