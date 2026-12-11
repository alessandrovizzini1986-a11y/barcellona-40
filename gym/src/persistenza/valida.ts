/* Validazione runtime senza librerie (bp-1 §4, contratto §3.4). Mai eccezioni, input mai mutato, idempotente.
   Le sedute e i luoghi rotti non bloccano nulla: finiscono in quarantena. I campi noti con il tipo sbagliato non si
   perdono: vanno in `scartati` della seduta o in `legacy` della radice. Ogni campo sconosciuto resta dov'è (INV-001). */
import type { Luogo, Serie, Sessione, Stato, VoceQuarantena } from '../types.ts';
import {
  chiave, eBooleano, eDataISO, eEpochMs, eIntero, eNumeroFinito, eRecord, eTestoNonVuoto, etichettaSeduta, figlio, indice,
} from './guardie.ts';

export interface Problema { percorso: string; messaggio: string }
export interface EsitoValidazione<T> { valore: T | null; errori: Problema[]; avvisi: Problema[] }
export interface EsitoStato { stato: Stato | null; fatali: Problema[]; avvisi: Problema[]; quarantenate: number }

/** Valore citato in un messaggio: testi tra virgolette, il resto com'è. */
export function descrivi(v: unknown): string {
  if (v === undefined) return 'niente';
  if (typeof v === 'string') return JSON.stringify(v.length > 40 ? v.slice(0, 39) + '…' : v);
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return String(v);
  return Array.isArray(v) ? 'un elenco' : 'un oggetto';
}

/** Mette `v` in `out.scartati[campo]` senza sovrascrivere uno scartato precedente (campo~2, campo~3…). */
export function aggiungiScartato(out: Record<string, unknown>, campo: string, v: unknown): void {
  const sc: Record<string, unknown> = eRecord(out.scartati) ? { ...out.scartati } : {};
  let k = campo;
  for (let n = 2; Object.hasOwn(sc, k); n++) k = campo + '~' + String(n);
  sc[k] = v;
  out.scartati = sc;
}

const NUMERO_TESTO = /^\s*-?\d+(?:[.,]\d+)?\s*$/;

export function validaSerie(x: unknown, p: string): EsitoValidazione<Serie> {
  const errori: Problema[] = [], avvisi: Problema[] = [];
  if (!eRecord(x)) return { valore: null, errori: [{ percorso: p, messaggio: 'non è un oggetto.' }], avvisi };
  const out: Record<string, unknown> = { ...x };
  const limiti: [string, number, number][] = [['kg', -500, 2000], ['reps', 0, 100000]];
  for (const [campo, min, max] of limiti) {
    const v = x[campo];
    if (v === null) continue;
    let n: number | null = eNumeroFinito(v) ? v : null;
    if (n === null && typeof v === 'string' && NUMERO_TESTO.test(v)) {
      n = Number(v.trim().replace(',', '.'));
      if (n >= min && n <= max) {
        out[campo] = n;
        avvisi.push({ percorso: figlio(p, campo), messaggio: `numero scritto come testo, valore originale ${descrivi(v)}.` });
        continue;
      }
    }
    if (n === null) errori.push({ percorso: figlio(p, campo), messaggio: `deve essere un numero o vuoto, trovato ${descrivi(v)}.` });
    else if (n < min || n > max) errori.push({ percorso: figlio(p, campo), messaggio: `${descrivi(v)} fuori intervallo (${String(min)}–${String(max)}).` });
  }
  if (!eBooleano(x.fatta)) errori.push({ percorso: figlio(p, 'fatta'), messaggio: `deve essere vero/falso, trovato ${descrivi(x.fatta)}.` });
  return { valore: errori.length ? null : (out as unknown as Serie), errori, avvisi };
}

const nullOFinitoPositivo = (v: unknown): boolean => v === null || (eNumeroFinito(v) && v >= 0);
const tutti = (o: unknown, g: (v: unknown) => boolean): boolean => eRecord(o) && Object.values(o).every(g);
const eDatoRT = (v: unknown): boolean => eRecord(v) && nullOFinitoPositivo(v.reps) && nullOFinitoPositivo(v.sec)
  && (v.start === null || eEpochMs(v.start));
const ePassoRampa = (v: unknown): boolean => eRecord(v) && eNumeroFinito(v.kg) && eIntero(v.rip) && v.rip >= 0 && eBooleano(v.fatta);

/** Campi facoltativi di una seduta: se il tipo è sbagliato il valore va in `scartati[campo]` (avviso, niente si perde). */
const RIPARABILI: readonly [campo: string, valido: (v: unknown) => boolean, atteso: string][] = [
  ['rt', (v) => tutti(v, eDatoRT), 'atteso un oggetto di {reps, sec, start}'],
  ['warm', (v) => tutti(v, eBooleano), 'atteso un oggetto di vero/falso'],
  ['warmOpen', eBooleano, 'atteso vero/falso'],
  ['pt', eBooleano, 'atteso vero/falso'],
  ['ricostruita', eBooleano, 'atteso vero/falso'],
  ['ptEx', (v) => tutti(v, eBooleano), 'atteso un oggetto di vero/falso'],
  ['saltati', (v) => tutti(v, eBooleano), 'atteso un oggetto di vero/falso'],
  ['rir', (v) => tutti(v, (r) => r === 0 || r === 1 || r === 2 || r === 3), 'atteso un oggetto di valori 0–3'],
  ['note', (v) => typeof v === 'string', 'atteso testo'],
  ['luogoId', (v) => typeof v === 'string', 'atteso testo'],
  ['luogoNome', (v) => typeof v === 'string', 'atteso testo'],
  ['ancora', eEpochMs, 'atteso un orario'],
  ['chiusaIl', eEpochMs, 'atteso un orario'],
  ['rampa', (v) => tutti(v, (a) => Array.isArray(a) && a.every(ePassoRampa)), 'atteso un oggetto di passi {kg, rip, fatta}'],
];

export function validaSessione(x: unknown, p: string): EsitoValidazione<Sessione> {
  const errori: Problema[] = [], avvisi: Problema[] = [];
  if (!eRecord(x)) return { valore: null, errori: [{ percorso: p, messaggio: 'non è un oggetto.' }], avvisi };
  const err = (campo: string, messaggio: string): void => { errori.push({ percorso: figlio(p, campo), messaggio }); };
  const out: Record<string, unknown> = { ...x };

  if (!eTestoNonVuoto(x.id)) err('id', 'manca o è vuoto.');
  else if (x.id.length > 64) err('id', 'più lungo di 64 caratteri.');
  if (!eDataISO(x.data)) err('data', `${descrivi(x.data)} non è una data AAAA-MM-GG.`);
  if (!eTestoNonVuoto(x.giorno)) err('giorno', 'manca.');
  else if (x.giorno.length > 20) err('giorno', 'più lungo di 20 caratteri.');
  if (!eIntero(x.scheda) || x.scheda < 1) err('scheda', `deve essere un numero intero, trovato ${descrivi(x.scheda)}.`);
  if (!eIntero(x.settimana)) err('settimana', `deve essere un numero intero, trovato ${descrivi(x.settimana)}.`);
  else if (x.settimana < 1 || x.settimana > 52) err('settimana', `${String(x.settimana)} fuori intervallo (1–52).`);
  if (!eBooleano(x.chiusa)) err('chiusa', 'deve essere vero/falso.');
  for (const campo of ['inizio', 'fine']) if (!(x[campo] === null || eEpochMs(x[campo]))) err(campo, 'orario non valido.');

  if (!eRecord(x.esercizi)) err('esercizi', 'deve essere un oggetto con le serie di ogni esercizio.');
  else {
    const esercizi: Record<string, Serie[]> = {};
    for (const [id, serie] of Object.entries(x.esercizi)) {
      const pe = chiave(figlio(p, 'esercizi'), id);
      if (!Array.isArray(serie)) { errori.push({ percorso: pe, messaggio: 'deve essere un elenco di serie.' }); continue; }
      esercizi[id] = serie.map((s: unknown, i) => {
        const r = validaSerie(s, indice(pe, i));
        errori.push(...r.errori);
        avvisi.push(...r.avvisi);
        return r.valore ?? (s as Serie);
      });
    }
    out.esercizi = esercizi;
  }

  // Prima lo scartati non oggetto, poi i riparabili: aggiungiScartato aggiunge le sue chiavi accanto, niente si perde.
  if (x.scartati !== undefined && !eRecord(x.scartati)) {
    out.scartati = { scartati: x.scartati };
    avvisi.push({ percorso: figlio(p, 'scartati'), messaggio: `atteso un oggetto, trovato ${descrivi(x.scartati)} (conservato dentro "scartati").` });
  }
  for (const [campo, valido, atteso] of RIPARABILI) {
    const v = x[campo];
    if (v === undefined || valido(v)) continue;
    delete out[campo];
    aggiungiScartato(out, campo, v);
    avvisi.push({ percorso: figlio(p, campo), messaggio: `${atteso}, trovato ${descrivi(v)} (spostato in "scartati").` });
  }
  return { valore: errori.length ? null : (out as unknown as Sessione), errori, avvisi };
}

export function validaLuogo(x: unknown, p: string): EsitoValidazione<Luogo> {
  const errori: Problema[] = [];
  if (!eRecord(x)) return { valore: null, errori: [{ percorso: p, messaggio: 'non è un oggetto.' }], avvisi: [] };
  if (!eTestoNonVuoto(x.id)) errori.push({ percorso: figlio(p, 'id'), messaggio: 'manca o è vuoto.' });
  if (!eTestoNonVuoto(x.nome)) errori.push({ percorso: figlio(p, 'nome'), messaggio: 'manca il nome.' });
  for (const [campo, lim] of [['lat', 90], ['lng', 180]] as const) {
    const v = x[campo];
    if (v !== undefined && !(eNumeroFinito(v) && Math.abs(v) <= lim)) {
      errori.push({ percorso: figlio(p, campo), messaggio: `coordinata non valida: ${descrivi(v)}.` });
    }
  }
  return { valore: errori.length ? null : ({ ...x } as unknown as Luogo), errori, avvisi: [] };
}

const ATTREZZI_DISCHI = ['bilanciere-20', 'bilanciere-15', 'asta-ez', 'macchina'];
/** PrefDischi (bp-3 §10.2): interi 0–40 per taglio, base 0–50. */
const eDischi = (v: unknown): boolean => eRecord(v)
  && tutti(v.inventario, (n) => eIntero(n) && n >= 0 && n <= 40)
  && eBooleano(v.verificato)
  && tutti(v.attrezzi, (a) => eRecord(a) && typeof a.tipo === 'string' && ATTREZZI_DISCHI.includes(a.tipo)
    && eNumeroFinito(a.base) && a.base >= 0 && a.base <= 50);

function riga(pb: Problema): string {
  return pb.percorso ? pb.percorso + ': ' + pb.messaggio : pb.messaggio;
}

export function validaStato(x: unknown, sorgente: string): EsitoStato {
  const fatali: Problema[] = [], avvisi: Problema[] = [];
  const esci = (): EsitoStato => ({ stato: null, fatali, avvisi, quarantenate: 0 });
  if (!eRecord(x)) {
    fatali.push({ percorso: '', messaggio: 'Il contenuto non è un oggetto JSON.' });
    return esci();
  }
  let g: Record<string, unknown>;
  try {
    g = structuredClone(x);
  } catch (e) {
    fatali.push({ percorso: '', messaggio: 'Il contenuto non si può leggere: ' + (e instanceof Error ? e.message : String(e)) + '.' });
    return esci();
  }
  if (g.v !== 4) fatali.push({ percorso: 'v', messaggio: `Versione dei dati non gestita: v=${descrivi(g.v)}.` });
  if (!Array.isArray(g.sessioni)) fatali.push({ percorso: 'sessioni', messaggio: 'Manca l\'elenco delle sedute ("sessioni").' });
  if (fatali.length) return esci();

  let legacy: Record<string, unknown> | undefined;
  if (g.legacy !== undefined) {
    if (eRecord(g.legacy)) legacy = g.legacy;
    else {
      legacy = { legacy: g.legacy };
      avvisi.push({ percorso: 'legacy', messaggio: 'non era un oggetto: conservato dentro "legacy".' });
    }
  }
  const aLegacy = (k: string, v: unknown): void => {
    if (v === undefined) return;
    const l = legacy ?? {};
    let kk = k;
    for (let n = 2; Object.hasOwn(l, kk); n++) kk = k + '~' + String(n);
    l[kk] = v;
    legacy = l;
  };
  const ripara = (percorso: string, v: unknown, k: string, cosa: string): void => {
    aLegacy(k, v);
    avvisi.push({ percorso, messaggio: (v === undefined ? 'mancava' : `non valido (${descrivi(v)}), spostato in "legacy"`) + ': ' + cosa + '.' });
  };

  let luoghiGrezzi: unknown[] = [];
  if (Array.isArray(g.luoghi)) luoghiGrezzi = g.luoghi;
  else ripara('luoghi', g.luoghi, 'luoghi', 'nessuna palestra');

  let pref: Record<string, unknown>;
  if (!eRecord(g.pref)) {
    ripara('pref', g.pref, 'pref', 'preferenze predefinite');
    pref = { geo: null };
  } else {
    pref = { ...g.pref };
    if (!(pref.geo === null || eBooleano(pref.geo))) {
      ripara('pref.geo', pref.geo, 'prefGeo', 'GPS da chiedere');
      pref.geo = null;
    }
    if (pref.dischi !== undefined && !eDischi(pref.dischi)) {
      ripara('pref.dischi', pref.dischi, 'prefDischi', 'dischi da configurare');
      delete pref.dischi;
    }
  }

  let note: Record<string, unknown> = {};
  if (eRecord(g.note)) note = g.note;
  else ripara('note', g.note, 'note', 'nessuna nota');

  const resoconti: Record<string, string> = {};
  if (eRecord(g.resoconti)) {
    const via: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(g.resoconti)) {
      if (typeof v === 'string') resoconti[k] = v;
      else via[k] = v;
    }
    if (Object.keys(via).length) {
      aLegacy('resocontiScartati', via);
      avvisi.push({ percorso: 'resoconti', messaggio: 'voci non testuali spostate in "legacy".' });
    }
  } else ripara('resoconti', g.resoconti, 'resoconti', 'nessun resoconto');

  let quarantena: VoceQuarantena[] = [];
  if (Array.isArray(g.quarantena)) quarantena = g.quarantena as VoceQuarantena[];
  else ripara('quarantena', g.quarantena, 'quarantena', 'nessun dato da parte');
  let quarantenate = 0;

  const sessioni: Sessione[] = [];
  const posizioni: number[] = [];                      // indice in g.sessioni di ogni seduta valida (etichette giuste)
  (g.sessioni as unknown[]).forEach((s, i) => {
    const r = validaSessione(s, etichettaSeduta(s, i));
    avvisi.push(...r.avvisi);
    if (r.valore) { sessioni.push(r.valore); posizioni.push(i); }
    else {
      quarantena.push({ tipo: 'sessione', motivi: r.errori.map(riga), grezzo: s, sorgente });
      quarantenate++;
    }
  });
  const luoghi: Luogo[] = [];
  luoghiGrezzi.forEach((l, i) => {
    const r = validaLuogo(l, indice('luoghi', i));
    if (r.valore) luoghi.push(r.valore);
    else {
      quarantena.push({ tipo: 'luogo', motivi: r.errori.map(riga), grezzo: l, sorgente });
      quarantenate++;
    }
  });

  // Coerenza: avvisi che non cambiano nulla (finiscono nel registro).
  const visti = new Set<string>(), aperte = new Set<string>();
  sessioni.forEach((s, i) => {
    const p = etichettaSeduta(s, posizioni[i] ?? i);
    if (s.chiusa && !Object.values(s.esercizi).some((a) => a.some((x) => x.fatta))) {
      avvisi.push({ percorso: p, messaggio: 'seduta chiusa senza serie fatte.' });
    }
    if (s.inizio !== null && s.fine !== null && s.fine < s.inizio) avvisi.push({ percorso: p, messaggio: 'la fine viene prima dell\'inizio.' });
    if (visti.has(s.id)) avvisi.push({ percorso: p, messaggio: `id ripetuto ${descrivi(s.id)}.` });
    visti.add(s.id);
    const k = s.data + '|' + s.giorno + '|' + String(s.scheda);
    if (!s.chiusa) {
      if (aperte.has(k)) avvisi.push({ percorso: p, messaggio: 'più sedute aperte per lo stesso giorno della scheda.' });
      aperte.add(k);
    }
  });

  const stato: Record<string, unknown> = { ...g, v: 4, sessioni, luoghi, pref, note, resoconti, quarantena };
  if (legacy !== undefined) stato.legacy = legacy;
  return { stato: stato as unknown as Stato, fatali, avvisi, quarantenate };
}

/** Le prime `max` righe, per toast e dialoghi: «• sessioni[3] (12/10/26, Giorno A) → …», poi «… e altri N». */
export function formattaProblemi(ps: readonly Problema[], max = 5): string {
  const righe = ps.slice(0, max).map((pb) => '• ' + riga(pb));
  if (ps.length > max) righe.push('… e altri ' + String(ps.length - max));
  return righe.join('\n');
}
