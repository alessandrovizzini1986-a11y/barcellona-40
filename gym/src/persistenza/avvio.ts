/* Primo avvio con IDB vuoto (bp-1 §11.2, INV-011): quale vecchia chiave localStorage diventa lo stato v4. Puro: la
   lettura delle chiavi e il commit stanno in archivio.ts. */
import type { CatalogoMinimo, Stato } from '../types.ts';
import { contaChiuse } from './anello.ts';
import { riconosciFormato } from './formati.ts';
import { migraAV4 } from './migrazioni.ts';
import { formattaProblemi, validaStato } from './valida.ts';

export interface Candidato { chiave: 'gym_v1' | 'gym_v1_bak' | 'palestra_dati_v1'; testo: string | null; stato: Stato | null; errore: string | null; chiuse: number }
export interface SceltaIniziale { primaria: Candidato | null; recuperabili: { sorgente: Candidato['chiave']; ids: string[] }[]; proponiSito: boolean; righe: string[] }

export function statoVuoto(): Stato {
  return { v: 4, sessioni: [], luoghi: [], pref: { geo: null }, note: {}, resoconti: {}, quarantena: [] };
}

/** Un candidato letto: parse sicuro → riconosciFormato → migraAV4 → validaStato (bp-1 §11.2 punto 1). Le righe di
 *  migrazione e gli avvisi di validazione servono al registro. */
export function valutaCandidato(chiave: Candidato['chiave'], testo: string | null, cat: CatalogoMinimo):
  { candidato: Candidato; daVersione: 1 | 2 | 3 | 4 | null; righe: string[] } {
  const no = (errore: string): { candidato: Candidato; daVersione: null; righe: string[] } =>
    ({ candidato: { chiave, testo, stato: null, errore, chiuse: 0 }, daVersione: null, righe: [] });
  if (testo === null) return no('non presente');
  let x: unknown;
  try {
    x = JSON.parse(testo) as unknown;
  } catch (e) {
    return no('JSON non valido: ' + (e instanceof Error ? e.message : String(e)));
  }
  const r = riconosciFormato(x);
  if (!r.ok) return no(r.messaggio);
  if (r.tipo === 'busta' || r.tipo === 'salvagente') return no('formato inatteso in ' + chiave + ': ' + r.tipo);
  const m = migraAV4(r.grezzo, r.tipo, cat);
  const v = validaStato(m.stato, chiave);
  if (!v.stato) return no(formattaProblemi(v.fatali));
  const righe = [...m.registro];
  if (v.quarantenate) righe.push(String(v.quarantenate) + ' voci non leggibili messe da parte (quarantena).');
  for (const a of v.avvisi.slice(0, 10)) righe.push(a.percorso ? a.percorso + ': ' + a.messaggio : a.messaggio);
  return { candidato: { chiave, testo, stato: v.stato, errore: null, chiuse: contaChiuse(v.stato).chiuse }, daVersione: m.daVersione, righe };
}

const chiuseConSerie = (s: Stato): string[] =>
  s.sessioni.filter((x) => x.chiusa && Object.values(x.esercizi).some((a) => a.some((y) => y.fatta))).map((x) => x.id);

/** Pura, a tabella: primo candidato valido nell'ordine dato (gym_v1, gym_v1_bak, palestra_dati_v1); se è vuoto senza un
 *  azzeramento voluto e uno dopo ha sedute chiuse, vince quello. Gli altri danno solo i «recuperabili». */
export function scegliSorgenteIniziale(c: readonly Candidato[], noAuto: boolean): SceltaIniziale {
  const righe: string[] = [];
  for (const x of c) if (!x.stato && x.errore !== 'non presente') righe.push(x.chiave + ' scartato: ' + (x.errore ?? 'illeggibile'));
  const validi = c.filter((x) => x.stato !== null);
  let primaria = validi[0] ?? null;
  if (primaria && primaria.chiuse === 0 && !noAuto) {
    const meglio = validi.slice(1).find((x) => x.chiuse > 0);
    if (meglio) {
      righe.push(primaria.chiave + ' vuoto senza azzeramento voluto: uso ' + meglio.chiave + '.');
      primaria = meglio;
    }
  }
  const recuperabili: SceltaIniziale['recuperabili'] = [];
  if (primaria?.stato) {
    const presenti = new Set(primaria.stato.sessioni.map((s) => s.id));
    for (const x of validi) {
      if (x === primaria || !x.stato) continue;
      const ids = chiuseConSerie(x.stato).filter((id) => !presenti.has(id));
      if (ids.length) {
        recuperabili.push({ sorgente: x.chiave, ids });
        righe.push(x.chiave + ': ' + String(ids.length) + ' sedute chiuse non presenti, da proporre.');
      }
    }
  }
  if (primaria) righe.push('Sorgente scelta: ' + primaria.chiave + '.');
  return { primaria, recuperabili, proponiSito: (!primaria || primaria.chiuse === 0) && !noAuto, righe };
}
