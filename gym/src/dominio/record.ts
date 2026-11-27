/* Record e seduta precedente (contratto §3.5, bp-4 §9.1–9.2, INV-067, INV-111…113, INV-154, INV-170).
   Una passata sulle sedute chiuse per revisione del dominio; il «secondo» rende l'esclusione di una seduta O(1).
   Stessi risultati delle funzioni della 1.0 (r.1698–1725, r.2195–2202, r.2917–2923, r.2957–2960). */
import type {
  ConfrontoPrec, DataISO, Dominio, EpochMs, EsercizioPiatto, IndiceRecord, RecordEs, RecordValore, Serie, Sessione,
} from '../types.ts';
import { settDi } from '../catalogo/calendario.ts';
import { e1rm, statSessione } from './metriche.ts';
import { soloCarico } from './target.ts';

interface ValoreSeduta { readonly id: string; readonly v: number }
interface CaricoSeduta { readonly id: string; readonly data: DataISO; readonly inizio: EpochMs | null; readonly v: number }

/** Massimo fra le sedute e massimo fra le sedute con id diverso da quella del massimo. */
function migliore(valori: readonly ValoreSeduta[]): RecordValore | null {
  let best: ValoreSeduta | null = null;
  for (const x of valori) if (!best || x.v > best.v) best = x;
  if (!best) return null;
  let secondo: number | null = null;
  for (const x of valori) if (x.id !== best.id) secondo = secondo === null ? x.v : Math.max(secondo, x.v);
  return { v: best.v, id: best.id, secondo };
}

const escluso = (r: RecordValore | null, escludiId: string | undefined): number | null =>
  r === null ? null : escludiId !== undefined && escludiId === r.id ? r.secondo : r.v;

/** Una serie fatta con kg o reps: la seduta conta come «ultima volta» (r.2199). */
const conValori = (arr: readonly Serie[] | undefined): boolean => !!arr && arr.some((x) => x.fatta && (x.kg != null || x.reps != null));

/** Indice dei record per la revisione corrente del dominio (usato da creaDominio). */
export function costruisciRecord(d: Dominio): IndiceRecord {
  const carichi = new Map<string, CaricoSeduta[]>();
  const rip = new Map<string, ValoreSeduta[]>();
  const stime = new Map<string, { v: number; id: string }>();
  const precedenti = new Map<string, Sessione>();
  const volumi: ValoreSeduta[] = [];
  const aggiungi = <T>(m: Map<string, T[]>, k: string, x: T): void => {
    const a = m.get(k);
    if (a) a.push(x);
    else m.set(k, [x]);
  };
  for (const s of d.sessioni()) {
    if (!s.chiusa) continue;
    volumi.push({ id: s.id, v: statSessione(s).vol });
    for (const [exId, arr] of Object.entries(s.esercizi)) {
      if (conValori(arr)) precedenti.set(exId, s);
      let kg: number | null = null;
      for (const x of arr) {
        if (!x.fatta) continue;
        if (x.kg != null) kg = Math.max(kg ?? -1e9, x.kg);                                       // r.1702
        const st = e1rm(x.kg, x.reps), prima = stime.get(exId);
        if (st !== null && (!prima || st > prima.v)) stime.set(exId, { v: st, id: s.id });
      }
      if (kg !== null) aggiungi(carichi, exId, { id: s.id, data: s.data, inizio: s.inizio, v: kg });
      const def = d.cat.defById(exId);
      if (!def || !arr.length) continue;
      const t = soloCarico(d.targetSerie(def, settDi(s, d.cat)));                                // r.1713: target della SUA settimana
      let r: number | null = null;
      for (const [i, x] of arr.entries()) if (t[i]?.max && x.fatta && x.reps !== null && x.reps > 0) r = Math.max(r ?? 0, x.reps);
      if (r !== null) aggiungi(rip, exId, { id: s.id, v: r });
    }
  }
  const memo = new Map<string, RecordEs>();
  const es = (exId: string): RecordEs => {
    let r = memo.get(exId);
    if (!r) {
      r = {
        kg: migliore(carichi.get(exId) ?? []), ripMax: migliore(rip.get(exId) ?? []),
        e1rm: stime.get(exId) ?? null, precedente: precedenti.get(exId) ?? null,
      };
      memo.set(exId, r);
    }
    return r;
  };
  const volume = migliore(volumi);
  const prima = (exId: string, salta: (p: CaricoSeduta) => boolean): number | null => {
    let out: number | null = null;
    for (const p of carichi.get(exId) ?? []) if (!salta(p)) out = Math.max(out ?? -1e9, p.v);
    return out;
  };
  return {
    es,
    recordCarico: (exId, escludiId) => escluso(es(exId).kg, escludiId),
    recordRip: (exId, escludiId) => (d.cat.defById(exId) ? escluso(es(exId).ripMax, escludiId) : null),
    recordVolume: (escludiId) => escluso(volume, escludiId) ?? 0,
    primaPerEsito: (exId, s) => prima(exId, (p) => p.id === s.id || p.data > s.data),
    primaPerCompilata: (exId, s) =>
      prima(exId, (p) => p.id === s.id || p.data > s.data || (p.data === s.data && (p.inizio || 0) > (s.inizio || 0))),
  };
}

/** La seduta precedente = l'ultima chiusa (ordine dell'array) con una serie fatta con kg o reps (r.2196–2199). */
export function sedutaPrecedente(d: Dominio, exId: string, escludiId?: string): Sessione | null {
  if (escludiId === undefined) return d.record().es(exId).precedente;
  const ss = d.sessioni();
  for (let i = ss.length - 1; i >= 0; i--) {
    const s = ss[i];
    if (s && s.chiusa && s.id !== escludiId && conValori(s.esercizi[exId])) return s;
  }
  return null;
}

/** r.2195–2202 CON il clamp min(idx, len−1): solo precompilazione e messaggio MAX (parità, INV-067). */
export function ultimaSerie(d: Dominio, exId: string, idx: number): Serie | null {
  const arr = sedutaPrecedente(d, exId)?.esercizi[exId];
  return arr ? arr[Math.min(idx, arr.length - 1)] ?? null : null;
}

/** Indice ESATTO (D-1 di bp-4): null se quella serie allora non c'era o non era fatta. */
export function precedenteSerie(d: Dominio, exId: string, i: number): Serie | null {
  const x = sedutaPrecedente(d, exId)?.esercizi[exId]?.[i];
  return x && x.fatta ? x : null;
}

/** Testo nuovo della 2.0: virgola decimale e meno tipografico (§5.2). */
const num = (n: number): string => String(n).replace('.', ',').replace('-', '−');

function testoPrec(ex: EsercizioPiatto, x: Serie): string {
  const reps = x.reps === null ? '—' : num(x.reps);
  if (ex.tipo === 'tempo') return reps + '″';
  if (ex.corpo || x.kg === null || (x.kg === 0 && !ex.assist)) return reps + ' rip';
  const kg = ex.assist ? 'assist. ' + num(Math.abs(x.kg)) : ex.doppio && x.kg > 0 ? num(x.kg) + '+' + num(x.kg) : num(x.kg);
  return kg + ' × ' + reps;
}

/** Confronto col valore MOSTRATO della riga (bp-4 §9.1): «prima 17,5+17,5 × 10»; sulla serie MAX (`max`, facoltativo
 *  perché la firma di §3.5 non dice quale riga sia) «prima max 10». Prima il carico, poi le ripetizioni (secondi per
 *  gli esercizi a tempo). Assistiti: −30 contro −35 è meno assistenza, quindi 'su'. */
export function confrontaPrec(ex: EsercizioPiatto, prec: Serie | null, kg: number | null, reps: number | null, max = false): ConfrontoPrec {
  if (!prec) return { testo: '', dKg: null, dRip: null, segno: null };
  const dKg = ex.tipo !== 'tempo' && kg !== null && prec.kg !== null ? +(kg - prec.kg).toFixed(2) : null;
  const dRip = reps !== null && prec.reps !== null ? reps - prec.reps : null;
  const d = dKg || dRip;
  const segno = dKg === null && dRip === null ? null : d ? (d > 0 ? 'su' : 'giu') : 'uguale';
  const testo = max ? 'max ' + (prec.reps === null ? '—' : num(prec.reps)) : testoPrec(ex, prec);
  return { testo: 'prima ' + testo, dKg, dRip, segno };
}
