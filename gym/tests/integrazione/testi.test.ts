// INV-250 (contratto §5.5, §6; inventario §24, INV-227, INV-249): nessun testo del catalogo della 1.0 sparisce senza una
// decisione esplicita. Ogni testo del catalogo, normalizzato dei segnaposto, deve stare nei sorgenti della 2.0
// (letterali di stringa di gym/src, compreso crypto/messaggi.ts, più public/*.html e sentinella.js). I cambi voluti
// sono elencati qui sotto con il motivo e il testo che li sostituisce. In più (C-22): browser.vecchio di ui/testi.ts
// coincide con la copia in sentinella.js; e (C-39) i messaggi di cifratura stanno solo in crypto/messaggi.ts.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { TESTI } from '../../src/ui/testi.ts';
import { messaggioCifratura } from '../../src/crypto/messaggi.ts';
import { PASSI_TUTORIAL } from '../../src/app/tutorial.ts';

const GYM = fileURLToPath(new URL('../../', import.meta.url));

function elenca(dir: string, est: RegExp): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...elenca(p, est));
    else if (est.test(n)) out.push(p);
  }
  return out.sort();
}

/** I valori dei letterali di stringa (già senza escape) di un sorgente TS o JS. */
function letterali(file: string): string[] {
  const testo = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, testo, ts.ScriptTarget.Latest, true, file.endsWith('.js') ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const out: string[] = [];
  const visita = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n)
      || ts.isTemplateTail(n)) out.push(n.text);
    ts.forEachChild(n, visita);
  };
  visita(sf);
  return out;
}

const SORGENTI = elenca(join(GYM, 'src'), /\.ts$/).filter((f) => !f.endsWith(sep + 'types.ts'));
const PUBBLICI = elenca(join(GYM, 'public'), /\.(html|js)$/);
const CORPO: readonly string[] = [
  ...SORGENTI.flatMap(letterali),
  ...PUBBLICI.filter((f) => f.endsWith('.js')).flatMap(letterali),
  ...PUBBLICI.filter((f) => f.endsWith('.html')).map((f) => readFileSync(f, 'utf8')),
];

/** Frammenti fissi di un testo con segnaposto {…} (numeri, nomi, ore): ognuno deve stare in un letterale. */
const frammenti = (t: string): string[] => t.split(/\{[^}]*\}/).filter((x) => x.trim() !== '');
const presente = (t: string): boolean => frammenti(t).every((f) => CORPO.some((l) => l.includes(f)));

/** Inventario §24 (toast, conferme, prompt) con la riga della 1.0; feste, card fisse (INV-249), bottoni della card Dati
 *  (r.959–983, INV-196…209) e tutorial (INV-227). */
const CATALOGO: readonly (readonly [riga: string, testo: string])[] = [
  ['1595', 'Ripristinato dalla copia di sicurezza'],
  ['1629', 'Spazio esaurito: esporta un backup'],
  ['1793', 'Backup scaricato ✔'],
  ['1799', 'Nessuna sessione chiusa da condividere'],
  ['1807', 'storico.json scaricato · mandalo in chat per pubblicarlo'],
  ['1814', 'Alessandro Vizzini · report allenamenti'],
  ['1815', 'Ciao! Qui trovi i miei allenamenti sempre aggiornati: storico, target vs eseguito e report da salvare in PDF.'],
  ['1816', 'Link copiato: mandalo al trainer'],
  ['1817', 'Copia questo link e mandalo al trainer:'],
  ['1825', 'Sostituisco i dati attuali con il backup ({n} sessioni)?'],
  ['1828', 'Backup importato ✔'],
  ['1829', 'File non valido: serve un backup di questa app'],
  ['1836', 'Nessuna sessione da annullare'],
  ['1838', 'Butto via la sessione in corso ({n} serie segnate)? Non finisce nello storico.'],
  ['1841', 'Sessione annullata: niente è stato salvato'],
  ['1855', 'Cancello {n} sessioni salvate e riparto da zero?\n\nLa scheda resta com\'è. Scarico prima un backup.'],
  ['1858', 'Storico azzerato · backup scaricato'],
  ['1861', 'AZZERO TUTTO: sessioni, scheda e palestre salvate.\n\nScarico prima un backup. Procedo?'],
  ['1862', 'Sicuro? Questa è l\'ultima conferma.'],
  ['1867', 'Tutto azzerato · backup scaricato'],
  ['1921', 'Questo telefono non espone il GPS'],
  ['1923', 'Cerco la posizione…'],
  ['1933', 'Sei da {nome} ({d} m) 📍'],
  ['1935', 'Nuovo posto: come si chiama questa palestra?'],
  ['1935', 'Palestra'],
  ['1939', '{nome} salvata: la riconosco da sola 📍'],
  ['1940', 'Posizione presa, nessun nome salvato'],
  ['1946', 'Permesso posizione negato'],
  ['1947', 'Posizione non disponibile'],
  ['2032', '🧑‍🏫 Sessione segnata: seguito dal trainer'],
  ['2032', 'Sessione senza trainer'],
  ['2141', 'Si parte · {ora} ⏱️'],
  ['2398', '{reps} RT in {m}\' {s}"'],
  ['2404', 'Plank annullato'],
  ['2407', 'Vai! {sec}" di tenuta'],
  ['2440', 'Serie MAX: scrivi quante ripetizioni hai fatto'],
  ['2440', ' (ultima volta {n})'],
  ['2446', 'Sessione iniziata alle {ora} ⏱️'],
  ['2456', '🏆 Nuovo record: {kg} kg (+{d}) su {nome}'],
  ['2463', '💥 +{d} kg su {nome} rispetto all\'ultima volta'],
  ['2473', '🏆 Nuovo massimale: {reps} rip (+{d}) su {nome}'],
  ['2484', '🎉 Tutte le serie fatte: chiudi la sessione e sei a posto'],
  ['2487', '✔ {nome} completato'],
  ['2493', '⇄ Subito {partner} · giro {i} di {giri}'],
  ['2515', 'Nessuna sessione aperta'],
  ['2517', 'Nessuna serie spuntata: niente da salvare'],
  ['2531', '🎯 Tutte le serie a target: esattamente quello che c\'era scritto'],
  ['2534', '📅 Settimana {n} completa: tutti i giorni della scheda fatti'],
  ['2537', '💪 Sessione più pesante di sempre: {x} kg'],
  ['2540', '🥇 Traguardo: {n}ª sessione, si comincia!'],
  ['2543', '🔥 {n} allenamenti in 7 giorni: che ritmo'],
  ['2547', 'Sessione salvata · {n} serie · {m} min{ · 🎯 P%}'],
  ['2585', 'Timer riscaldamento avviato'],
  ['2591', 'Timer stretching avviato'],
  ['2829', 'Plank {sec}" completato'],
  ['2829', ' · ne restano {n}'],
  ['2829', ' · esercizio finito'],
  ['3132', 'Elimino questa sessione dallo storico?'],
  ['3133', 'Sessione eliminata'],
  ['3394', 'Pronto: buon allenamento 💪'],
  ['3519', 'Riprendo l\'allenamento: {n} serie già salvate ✔'],
  ['3531', 'Sul sito non c\'è niente in più di quello che hai già'],
  ['3539', 'Storico ripristinato dal sito: {n} {sedute} ✔'],
  ['3539', 'sessione'],
  ['3539', 'sessioni'],
  ['3540', 'Non riesco a leggere lo storico dal sito: sei online?'],
  // feste e cavallo (inventario §24, coda)
  ['festa', 'RECORD · {nome} {kg} kg'],
  ['festa', 'RECORD · {nome} {reps} RIP'],
  ['festa', 'ALLENAMENTO COMPLETATO'],
  ['festa', 'SEDUTA PERFETTA · 100% DEI TARGET'],
  ['festa', 'SETTIMANA COMPLETA{ · N} DI FILA'],
  ['festa', 'RECORD DI VOLUME · {x} kg'],
  ['festa', 'ALLENAMENTO N° {n}'],
  ['festa', '{n} ALLENAMENTI QUESTA SETTIMANA'],
  ['festa', 'SOTTO GLI 8 MINUTI'],
  ['festa', 'Vai cavallo!'],
  // INV-249: card fisse e titoli di sezione
  ['967', 'Condividi col trainer'],
  ['968', 'Finito l\'allenamento, scarica il file e mandamelo in chat: lo pubblico sul sito e il tuo trainer vede lo storico aggiornato dal suo telefono, in sola lettura.'],
  ['974', 'Il file non contiene le coordinate GPS: solo i nomi delle palestre.'],
  ['977', 'Riparti da zero'],
  ['978', 'Hai fatto sessioni di prova? Puoi ripulire. <b>Prima di cancellare scarico sempre un backup</b>, così puoi tornare indietro reimportandolo.'],
  ['983', '«Azzera lo storico» cancella le sessioni e tiene la scheda. «Azzera tutto» riporta anche la scheda a quella di partenza e dimentica le palestre salvate.'],
  ['964', 'I dati stanno solo su questo telefono. Esporta ogni tanto: se il browser pulisce i dati del sito, il backup ti salva. «Ripristina dal sito» riprende le sessioni pubblicate (quelle che vede il trainer).'],
  ['934', 'Gruppi muscolari'],
  ['936', 'Progressione'],
  ['942', 'Sessioni'],
  ['956', 'Dati'],
  ['927', 'Resoconto scheda'],
  // bottoni della card Dati e della condivisione (r.959–983)
  ['959', '⬇️ Esporta backup'],
  ['960', '⬆️ Importa backup'],
  ['961', '☁️ Ripristina dal sito'],
  ['970', '📤 Esporta per il trainer'],
  ['971', '🔗 Link per il trainer'],
  ['972', '👁 Anteprima'],
  ['981', '🧹 Azzera lo storico'],
  ['982', '💣 Azzera tutto'],
  // vista trainer (INV-189, INV-191)
  ['3479', '🧑‍🏫 Vista trainer · sola lettura'],
  ['3480', 'Nessuno storico pubblicato per ora.'],
  ['3481', 'Storico di Alessandro'],
  ['3490', 'IronHorse · vista trainer'],
  ['3497', 'Allenamenti di Ale'],
  // tutorial (INV-227): titoli e testi dei passi 1, 2, 5, 8 invariati
  ['3365', 'La tua scheda'],
  ['3366', 'Giorni A e B, sei settimane. La settimana in corso si calcola dalla data: la barra accesa è quella di oggi.'],
  ['3367', 'Si comincia'],
  ['3368', 'Scegli il giorno, poi spunta il riscaldamento: 8\' di aerobico e 7\' di mobilità, col timer già pronto.'],
  ['3369', 'Le serie'],
  ['3370', 'Carico e ripetizioni sono già compilati col target della settimana. Cambiali coi tasti + e −: si salva da solo.'],
  ['3371', 'Il recupero'],
  ['3372', 'Spunta la serie e il timer parte da solo. La ✕ sulla barra lo chiude se vuoi ripartire subito.'],
  ['3373', 'Esercizi speciali'],
  ['3374', 'Serie a MAX: scrivi le ripetizioni fatte, decidono i carichi della settimana dopo. Superset ⇄: i due esercizi di fila, il recupero parte dopo il secondo.'],
  ['3375', 'Storico e grafici'],
  ['3376', 'Volume, costanza, progressione per esercizio e radar dei gruppi muscolari. Tutto si aggiorna da solo.'],
  ['3377', 'Backup'],
  ['3378', 'Il browser può cancellare i dati del sito: esporta il JSON ogni tanto e li rimetti a posto con Importa.'],
  ['3379', 'Report per il trainer'],
  ['3380', 'Scegli il periodo o un singolo allenamento, poi Salva PDF e mandaglielo. Il resoconto lo scrivi nella tab Scheda.'],
  ['3418', 'Salta'], ['3419', 'Indietro'], ['3420', 'Avanti'], ['3420', 'Fine'],
];

/** Cambi voluti (§5.5, D-23: nel riepilogo del PR), con il testo che prende il posto del vecchio ({trainer} =
 *  NOME_TRAINER, concatenato nei sorgenti). */
const ECCEZIONI: Readonly<Record<string, { motivo: string; ora: string }>> = {
  'storico.json scaricato · mandalo in chat per pubblicarlo': {
    motivo: 'archivio cifrato storico.enc.json (bp-5 §6.1, D-34)', ora: 'storico.enc.json pronto · mandalo in chat per pubblicarlo',
  },
  'Link copiato: mandalo al trainer': { motivo: 'nome del trainer (bp-5, NOME_TRAINER)', ora: 'Link copiato: mandalo a {trainer}' },
  'Copia questo link e mandalo al trainer:': {
    motivo: 'il prompt diventa il foglio col link selezionabile (bp-5 §6.2)',
    ora: 'Chi ha questo link legge il tuo storico. Mandalo solo a {trainer}, su WhatsApp o iMessage.',
  },
  'Finito l\'allenamento, scarica il file e mandamelo in chat: lo pubblico sul sito e il tuo trainer vede lo storico aggiornato dal suo telefono, in sola lettura.': {
    motivo: 'card «Condividi col trainer» con la cifratura (§5.5, bp-5 §6.1)',
    ora: 'Finito l\'allenamento, premi «Pubblica per {trainer}» e mandami il file in chat: è cifrato, sul sito finisce solo così. {trainer} lo apre col suo link, in sola lettura. Il file non contiene le coordinate GPS: solo i nomi delle palestre.',
  },
  '📤 Esporta per il trainer': { motivo: '«Pubblica per Stefano» sostituisce l\'export in chiaro (§5.3, bp-5 §6.1)', ora: '📤 Pubblica per {trainer}' },
  '🔗 Link per il trainer': { motivo: 'nome del trainer (bp-5 §6.2)', ora: '🔗 Link per {trainer}' },
  'Carico e ripetizioni sono già compilati col target della settimana. Cambiali coi tasti + e −: si salva da solo.': {
    motivo: 'passo 3 del tutorial: tastierino al posto degli stepper (bp-3 §13.3)',
    ora: 'Carico e ripetizioni sono già compilati col target della settimana. Toccali per cambiarli col tastierino: «Conferma & Recupera» salva, spunta la serie e fa partire il recupero.',
  },
  'Spunta la serie e il timer parte da solo. La ✕ sulla barra lo chiude se vuoi ripartire subito.': {
    motivo: 'passo 4 del tutorial: Focus Bar (bp-3 §13.3)',
    ora: 'Spunta la serie e il recupero parte da solo: lo vedi nella barra in basso, con la prossima serie. La ✕ lo chiude se vuoi ripartire subito.',
  },
  'Volume, costanza, progressione per esercizio e radar dei gruppi muscolari. Tutto si aggiorna da solo.': {
    motivo: 'passo 6 del tutorial: mappa dei muscoli (bp-3 §13.3)',
    ora: 'Volume, costanza, progressione per esercizio e mappa dei muscoli allenati. Tutto si aggiorna da solo.',
  },
  'Il browser può cancellare i dati del sito: esporta il JSON ogni tanto e li rimetti a posto con Importa.': {
    motivo: 'passo 7 del tutorial: backup cifrato (§5.5, bp-5 §7.1)',
    ora: 'Il browser può cancellare i dati del sito: esporta ogni tanto un backup, meglio cifrato con la tua passphrase, e lo rimetti a posto con Importa.',
  },
};

describe('INV-250: il catalogo dei testi della 1.0 è nei sorgenti della 2.0', () => {
  it('il corpo comprende i sorgenti, crypto/messaggi.ts e i file pubblici', () => {
    const rel = (f: string): string => relative(GYM, f).split(sep).join('/');
    expect(SORGENTI.map(rel)).toEqual(expect.arrayContaining(['src/crypto/messaggi.ts', 'src/ui/testi.ts', 'src/dominio/spunta.ts']));
    expect(PUBBLICI.map(rel)).toEqual(expect.arrayContaining(['public/sentinella.js', 'public/trainer.html']));
  });

  it.each(CATALOGO.filter(([, t]) => !(t in ECCEZIONI)))('r.%s «%s»', (_riga, t) => {
    expect(presente(t), t).toBe(true);
  });

  it.each(Object.entries(ECCEZIONI))('cambio voluto: «%s»', (vecchio, e) => {
    expect(CATALOGO.some(([, t]) => t === vecchio)).toBe(true);
    expect(e.motivo).not.toBe('');
    expect(presente(vecchio), 'il vecchio testo è ancora lì: togli l\'eccezione').toBe(false);
    expect(presente(e.ora), 'manca il testo che lo sostituisce').toBe(true);
  });

  it('i segnaposto si normalizzano: frammenti fissi, mai vuoti', () => {
    expect(frammenti('Sei da {nome} ({d} m) 📍')).toEqual(['Sei da ', ' (', ' m) 📍']);
    expect(frammenti('{reps} RT in {m}\' {s}"')).toEqual([' RT in ', '\' ', '"']);
  });

  it('il controllo trova davvero ciò che manca', () => {
    expect(presente('Questo testo non esiste da nessuna parte nella 2.0')).toBe(false);
    expect(presente('Sessione iniziata alle {ora} ⏱️')).toBe(true);
  });
});

describe('C-22, C-39: testi copiati e testi con una sola fonte', () => {
  it('browser.vecchio di ui/testi.ts coincide con la copia di sentinella.js', () => {
    const js = readFileSync(join(GYM, 'public', 'sentinella.js'), 'utf8');
    const copia = /var BROWSER_VECCHIO = '([^']*)'/.exec(js)?.[1];
    expect(copia).toBe(TESTI['browser.vecchio']);
  });

  it('i messaggi di cifratura stanno in crypto/messaggi.ts e non in ui/testi.ts', () => {
    const messaggi = letterali(join(GYM, 'src', 'crypto', 'messaggi.ts'));
    const tutti = [
      messaggioCifratura('crypto-assente', 'trainer'), messaggioCifratura('passphrase-errata', 'trainer'),
      messaggioCifratura('passphrase-errata', 'app-sito'), messaggioCifratura('busta-non-valida', 'app-backup'),
      messaggioCifratura('parametri-fuori-limite', 'app-backup'), messaggioCifratura('versione-futura', 'trainer'),
    ];
    for (const m of tutti) {
      expect(messaggi.some((l) => l === m), m).toBe(true);
      expect(Object.values(TESTI).some((t) => t.includes(m)), m).toBe(false);
    }
  });

  it('il tutorial ha 8 passi con i titoli della 1.0 (INV-227)', () => {
    expect(PASSI_TUTORIAL.map((p) => p.titolo)).toEqual(['La tua scheda', 'Si comincia', 'Le serie', 'Il recupero',
      'Esercizi speciali', 'Storico e grafici', 'Backup', 'Report per il trainer']);
  });
});
