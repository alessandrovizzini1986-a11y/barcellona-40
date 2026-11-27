/* Cifra l'archivio per il trainer e scrive gym/public/storico.enc.json (bp-5 §6.5). Gira con Node ≥ 22.18 (type
   stripping). Uso d'emergenza: il flusso normale è «Pubblica per Stefano» nell'app.
     read -rs IRONHORSE_CHIAVE && export IRONHORSE_CHIAVE      # mai come argomento: finirebbe in cronologia e in `ps`
     node gym/scripts/pubblica.ts <backup.json> [--out file] [--prova] [--link] [--nuova-chiave]
   C-37: «cosa si pubblica» ha una sola definizione, la lista bianca di persistenza/proiezione.ts (pubblicabile,
   proiettaGrezza, proiettaLuoghi): niente scartati, ancora, chiusaIl, rampa, campi sconosciuti, coordinate (C-26).
   Non legge né scrive altro; non fa commit né push. Scrittura atomica: <out>.tmp + rename. */
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import type { BustaCifrataV1 } from '../src/types.ts';
import { cifraVerificata, ErroreCifratura } from '../src/crypto/busta.ts';
import { generaChiave, linkTrainer, RE_CHIAVE } from '../src/crypto/chiave.ts';
import { messaggioCifratura } from '../src/crypto/messaggi.ts';
import { proiettaGrezza, proiettaLuoghi, pubblicabile } from '../src/persistenza/proiezione.ts';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const OUT_PREDEFINITO = path.resolve(QUI, '../public/storico.enc.json');
const BASE_PUBBLICA = 'https://alessandrovizzini1986-a11y.github.io/barcellona-40/gym/';
const USO = 'Uso: node gym/scripts/pubblica.ts <file.json> [--out file] [--prova] [--link] [--nuova-chiave]';

/** codice = exit: 1 uso o input, 2 chiave, 3 verifica fallita. */
export class ErroreUso extends Error {
  readonly codice: number;
  constructor(messaggio: string, codice = 1) {
    super(messaggio);
    this.name = 'ErroreUso';
    this.codice = codice;
  }
}

type Grezzo = Record<string, unknown>;
export interface ArchivioMinimo {
  formato?: 'ironhorse-archivio'; v: 2 | 4; aggiornato: string;
  sessioni: Grezzo[]; luoghi: { id: string; nome: string }[];
}

const eOggetto = (x: unknown): x is Grezzo => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Input: archivio v2/v4, stato o backup v1/v3/v4. Output v2 per gli input senza v4 (la forma di storico.json della
 *  1.0, che la pipeline d'import migra), ArchivioV4 per gli input v4. `aggiornato` dal file se è già un archivio. */
export function archivioDa(x: unknown, adesso: Date = new Date()): ArchivioMinimo {
  if (!eOggetto(x)) throw new ErroreUso('Il file non contiene un oggetto JSON.');
  if (x.formato === 'ironhorse-cifrato') throw new ErroreUso('Il file è già cifrato: niente da fare.');
  if (typeof x.v === 'number' && x.v > 4) throw new ErroreUso('Versione più nuova di questo script (v=' + String(x.v) + ').');
  if (!Array.isArray(x.sessioni)) throw new ErroreUso('Non sembra un backup di IronHorse (manca "sessioni").');
  const sessioni = (x.sessioni as unknown[]).filter(eOggetto).filter(pubblicabile).map(proiettaGrezza);
  if (!sessioni.length) throw new ErroreUso('Nessuna seduta chiusa da pubblicare.');
  const luoghi = proiettaLuoghi(Array.isArray(x.luoghi) ? (x.luoghi as unknown[]).filter(eOggetto) as { id: unknown; nome: unknown }[] : []);
  const giaArchivio = x.formato === 'ironhorse-archivio' || (x.v === 2 && x.aggiornato !== undefined);
  const aggiornato = giaArchivio && typeof x.aggiornato === 'string' ? x.aggiornato : adesso.toISOString();
  return x.v === 4
    ? { formato: 'ironhorse-archivio', v: 4, aggiornato, sessioni, luoghi }
    : { v: 2, aggiornato, sessioni, luoghi };
}

export async function esegui(argv: string[], env: NodeJS.ProcessEnv, log: (m: string) => void = (m) => { console.error(m); }): Promise<BustaCifrataV1> {
  let opz: ReturnType<typeof leggiArgomenti>;
  try {
    opz = leggiArgomenti(argv);
  } catch (e) {
    throw new ErroreUso((e instanceof Error ? e.message : String(e)) + '\n' + USO);
  }
  const { values, positionals } = opz;
  let chiave = env.IRONHORSE_CHIAVE?.trim() ?? '';
  if (values['nuova-chiave']) {
    chiave = generaChiave();
    log('Chiave nuova (mostrata solo ora): ' + chiave);
  }
  if (!chiave) throw new ErroreUso(messaggioCifratura('passphrase-vuota', 'script'), 2);
  if (!RE_CHIAVE.test(chiave)) log('Attenzione: la chiave non ha la forma generata dall\'app (22 lettere e cifre).');
  const [file] = positionals;
  if (positionals.length !== 1 || !file) throw new ErroreUso(USO);
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(await readFile(path.resolve(file), 'utf8'));
  } catch (e) {
    throw new ErroreUso('Non riesco a leggere ' + file + ': ' + (e instanceof Error ? e.message : String(e)));
  }
  const archivio = archivioDa(grezzo);
  let busta: BustaCifrataV1;
  try {
    busta = await cifraVerificata(JSON.stringify(archivio), chiave, 'archivio');
  } catch (e) {
    const testo = e instanceof ErroreCifratura ? messaggioCifratura(e.codice, 'script') + ': ' + e.message : String(e);
    throw new ErroreUso('Verifica fallita, non scrivo nulla. ' + testo, 3);
  }
  const json = JSON.stringify(busta) + '\n';
  log('Archivio: ' + String(archivio.sessioni.length) + ' sedute, ' + String(archivio.luoghi.length) + ' palestre, '
    + String(Math.round(Buffer.byteLength(json) / 1024)) + ' KB cifrati.');
  if (values.link) log('Link per il trainer: ' + linkTrainer(BASE_PUBBLICA, chiave));
  if (values.prova) return busta;
  const out = path.resolve(values.out ?? OUT_PREDEFINITO);
  try {
    await writeFile(out + '.tmp', json);
    await rename(out + '.tmp', out);
  } catch (e) {
    await rm(out + '.tmp', { force: true });
    throw new ErroreUso('Scrittura di ' + out + ' non riuscita: ' + (e instanceof Error ? e.message : String(e)));
  }
  log('Scritto ' + out + '.');
  return busta;
}

function leggiArgomenti(argv: string[]) {
  return parseArgs({
    args: argv, allowPositionals: true,
    options: { out: { type: 'string' }, prova: { type: 'boolean' }, link: { type: 'boolean' }, 'nuova-chiave': { type: 'boolean' } },
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  esegui(process.argv.slice(2), process.env).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = e instanceof ErroreUso ? e.codice : 1;
  });
}
