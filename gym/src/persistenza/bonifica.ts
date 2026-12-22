/* Bonifica delle sedute fantasma e seduta in corso (bp-1 §6, contratto §3.4, C-05, C-06, C-16, C-35). Tutte pure,
   tranne uidSeduta (Math.random, l'unico punto non puro, isolato) e le due funzioni che lavorano DENTRO
   archivio.modifica() (assicuraSessione, chiudiDimenticata), che mutano lo stato vivo che ricevono. */
import type { Contesto, DataISO, EpochMs, GiornoPiatto, Luogo, Sessione, Stato } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { dataLocale } from '../catalogo/calendario.ts';
import { completaAncora } from './ancora.ts';

/** Per le viste, che non importano il catalogo. */
export { ricalcolaSettimane } from '../catalogo/calendario.ts';

export interface Segnali { fatte: number; scritte: number; rt: boolean; note: boolean; warm: boolean; pt: boolean; rir: boolean; rampa: boolean }
export type Classe = 'chiusa' | 'in-corso' | 'dimenticata' | 'bozza' | 'fantasma';
export interface RiepilogoSeduta { id: string; data: DataISO; giorno: string; serieFatte: number; valori: number }
export interface EsitoBonifica { stato: Stato; rimosse: RiepilogoSeduta[]; bozze: RiepilogoSeduta[]; dimenticate: RiepilogoSeduta[] }

/** Contenuto vero di una seduta. NON sono segnali: inizio da solo, luogo, warmOpen, warm:{}, ptEx:{}, serie vuote. */
export function segnali(s: Readonly<Sessione>): Segnali {
  let fatte = 0, scritte = 0;
  for (const serie of Object.values(s.esercizi)) {
    for (const x of serie) {
      if (x.fatta) fatte++;
      else if (x.kg != null || x.reps != null) scritte++;
    }
  }
  return {
    fatte, scritte,
    rt: Object.values(s.rt ?? {}).some((r) => r.reps != null || (r.sec ?? 0) > 0 || r.start != null),
    note: (s.note ?? '').trim() !== '',
    warm: Object.values(s.warm ?? {}).some((v) => v === true),
    pt: s.pt === true || Object.values(s.ptEx ?? {}).some((v) => v === true),
    rir: Object.keys(s.rir ?? {}).length > 0,
    rampa: Object.values(s.rampa ?? {}).some((passi) => passi.some((p) => p.fatta)),
  };
}

export const conSegnali = (g: Segnali): boolean => g.fatte > 0 || g.scritte > 0 || g.rt || g.note || g.warm || g.pt || g.rir || g.rampa;

/** Recente = di oggi, o con (ancora ?? inizio) da meno di 12 ore. */
function recente(s: Readonly<Sessione>, adesso: EpochMs): boolean {
  if (s.data === dataLocale(adesso)) return true;
  const rif = s.ancora ?? s.inizio;
  return rif != null && adesso - rif < COSTANTI.finestraRipresaMs;
}

/** bp-1 §6.1, in ordine: chiusa → recente (in-corso, mai toccata) → serie fatte (dimenticata) → altro contenuto
 *  (bozza) → fantasma. */
export function classifica(s: Readonly<Sessione>, adesso: EpochMs): Classe {
  if (s.chiusa) return 'chiusa';
  if (recente(s, adesso)) return 'in-corso';
  const g = segnali(s);
  if (g.fatte > 0) return 'dimenticata';
  return conSegnali(g) ? 'bozza' : 'fantasma';
}

function riepilogo(s: Readonly<Sessione>): RiepilogoSeduta {
  const g = segnali(s);
  return { id: s.id, data: s.data, giorno: s.giorno, serieFatte: g.fatte, valori: g.scritte };
}

/** bp-1 §6.2 + C-06: toglie i fantasmi, elenca bozze e dimenticate (restano), completa l'ancora di ogni seduta aperta.
 *  Nuovo oggetto: l'input non si tocca. Idempotente. */
export function bonifica(stato: Stato, adesso: EpochMs): EsitoBonifica {
  const rimosse: RiepilogoSeduta[] = [], bozze: RiepilogoSeduta[] = [], dimenticate: RiepilogoSeduta[] = [];
  const sessioni: Sessione[] = [];
  for (const s of stato.sessioni) {
    const c = classifica(s, adesso);
    if (c === 'fantasma') { rimosse.push(riepilogo(s)); continue; }
    if (c === 'bozza') bozze.push(riepilogo(s));
    if (c === 'dimenticata') dimenticate.push(riepilogo(s));
    if (s.chiusa) { sessioni.push(s); continue; }
    const copia: Sessione = { ...s };
    sessioni.push(completaAncora(copia) ? copia : s);
  }
  return { stato: { ...stato, sessioni }, rimosse, bozze, dimenticate };
}

const punteggio = (g: Segnali): number => g.fatte + g.scritte + [g.rt, g.note, g.warm, g.pt, g.rir, g.rampa].filter(Boolean).length;

/** Pura: la seduta aperta da riprendere per quel giorno della scheda, o null. NON crea nulla (INV-063 senza fantasmi,
 *  D-18: per quella di ieri basta la finestra di 12 ore). Più d'una: più segnali, poi (ancora ?? inizio) più recente. */
export function trovaSessioneAperta(stato: Readonly<Stato>, giorno: string, scheda: number, adesso: EpochMs): Sessione | null {
  let migliore: Sessione | null = null, pm = -1, rm = -Infinity;
  for (const s of stato.sessioni) {
    if (s.chiusa || s.giorno !== giorno || s.scheda !== scheda || !recente(s, adesso)) continue;
    const p = punteggio(segnali(s)), r = s.ancora ?? s.inizio ?? -Infinity;
    if (migliore === null || p > pm || (p === pm && r > rm)) { migliore = s; pm = p; rm = r; }
  }
  return migliore;
}

/** SOLO dentro archivio.modifica(): trova o crea (INV-064) con scheda e settimana del Contesto fresco; allinea le serie
 *  alla scheda senza mai troncare (INV-065). C-35: il luogo riconosciuto si scrive qui, anche sulla seduta trovata se
 *  non ne ha uno. */
export function assicuraSessione(stato: Stato, giorno: GiornoPiatto, ctx: Contesto, luogo: Luogo | null, uid: () => string): Sessione {
  let s = trovaSessioneAperta(stato, giorno.id, ctx.scheda.id, ctx.adesso);
  if (!s) {
    s = {
      id: ctx.oggi + '-' + uid(), data: ctx.oggi, scheda: ctx.scheda.id, giorno: giorno.id, settimana: ctx.settimana,
      chiusa: false, inizio: null, fine: null, esercizi: {},
    };
    stato.sessioni.push(s);
  }
  if (luogo && !s.luogoId) {
    s.luogoId = luogo.id;
    s.luogoNome = luogo.nome;
  }
  for (const e of giorno.esercizi) {
    const serie = s.esercizi[e.id] ?? (s.esercizi[e.id] = []);
    while (serie.length < e.serie) serie.push({ kg: null, reps: null, fatta: false });
  }
  return s;
}

/** LA seduta in corso, unica definizione per tutta l'app (C-05, C-16): aperta, 'in-corso', con almeno un segnale o con
 *  inizio. Più d'una: (ancora ?? inizio ?? 0) più recente, poi più serie fatte, poi la prima nell'ordine dello stato.
 *  Una «dimenticata» non è mai in corso. */
export function sessioneInCorso(stato: Readonly<Stato>, adesso: EpochMs): Sessione | null {
  let migliore: Sessione | null = null, rm = 0, fm = 0;
  for (const s of stato.sessioni) {
    if (s.chiusa || classifica(s, adesso) !== 'in-corso') continue;
    const g = segnali(s);
    if (!conSegnali(g) && s.inizio == null) continue;
    const r = s.ancora ?? s.inizio ?? 0;
    if (migliore === null || r > rm || (r === rm && g.fatte > fm)) { migliore = s; rm = r; fm = g.fatte; }
  }
  return migliore;
}

/** Ordinamento della 1.0 (r.1617, INV-012): (data, inizio ?? 0), STABILE, senza spareggio per id (C-31). Nuovo array. */
export function ordinaSessioni<T extends { readonly data: DataISO; readonly inizio: EpochMs | null }>(sessioni: readonly T[]): T[] {
  return [...sessioni].sort((a, b) => (a.data !== b.data ? (a.data < b.data ? -1 : 1) : (a.inizio ?? 0) - (b.inizio ?? 0)));
}

/** Dentro modifica('chiudi-dimenticata'): chiusa=true, fine resta null, chiusaIl=adesso. Le serie non si toccano. */
export function chiudiDimenticata(s: Sessione, adesso: EpochMs): void {
  s.chiusa = true;
  s.chiusaIl = adesso;
}

/** r.1056: 7 caratteri casuali in base 36. */
export function uidSeduta(): string {
  return Math.random().toString(36).slice(2, 9);
}
