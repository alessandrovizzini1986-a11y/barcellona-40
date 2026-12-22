/* Giorno della scheda: suggerito, all'avvio, esercizio attivo, completamento (contratto §3.5, INV-061, INV-062,
   INV-070, INV-073, INV-132, r.2099–2166, r.2261–2274). Puro: «adesso» e «oggi» vengono dal Contesto. */
import type { Contesto, DataISO, Dominio, EsercizioPiatto, GiornoPiatto, Sessione } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { aggiungiGiorni, giorniTra, schedaDiSessione } from '../catalogo/calendario.ts';
import { statSessione } from './metriche.ts';

/** r.2151–2157 (INV-061): il giorno dopo quello dell'ultima seduta chiusa della scheda del Contesto. */
export function giornoSuggerito(d: Dominio, ctx: Contesto): string | null {
  const gs = ctx.schedaSettimana.giorni;
  const primo = gs[0];
  if (!primo) return null;
  const last = [...d.sessioni()].reverse().find((s) => s.chiusa && schedaDiSessione(s, d.cat) === ctx.scheda.id);
  if (!last) return primo.id;
  const i = gs.findIndex((g) => g.id === last.giorno);
  return gs[(i + 1) % gs.length]?.id ?? primo.id;
}

/** r.2160–2166 (INV-062): il giorno di una seduta aperta della scheda di oggi, o di ieri iniziata da meno di 12 h, con
 *  serie fatte (o almeno un tick di riscaldamento); altrimenti il suggerito. */
export function giornoAlBoot(d: Dominio, ctx: Contesto): string | null {
  const ieri = aggiungiGiorni(ctx.oggi, -1);
  const aperte = d.sessioni().filter((s) => !s.chiusa && schedaDiSessione(s, d.cat) === ctx.scheda.id
    && (s.data === ctx.oggi || (s.data === ieri && !!s.inizio && ctx.adesso - s.inizio < COSTANTI.finestraRipresaMs)));
  const attiva = aperte.find((s) => statSessione(s).serie > 0) ?? aperte.find((s) => !!s.warm && Object.values(s.warm).some(Boolean));
  return attiva && ctx.schedaSettimana.giorni.some((g) => g.id === attiva.giorno) ? attiva.giorno : giornoSuggerito(d, ctx);
}

export function serieFatte(s: Sessione | null, exId: string): number {
  return s ? (s.esercizi[exId] ?? []).filter((x) => x.fatta).length : 0;
}

/** RT: completo se rt[id].sec > 0 (INV-132, default 2.0) e il cronometro è fermo: dopo «Pausa» e «Riprendi» sec è già
 *  > 0 ma l'RT è in corso (r.2387; la 1.0 mostra il riepilogo solo con `dato.sec && !run`, r.2617); altrimenti
 *  fatte >= ex.serie. */
export function esercizioFinito(ex: EsercizioPiatto, s: Sessione | null): boolean {
  if (ex.tipo === 'rt') {
    const r = s?.rt?.[ex.id];
    return (r?.sec ?? 0) > 0 && !r?.start;
  }
  return serieFatte(s, ex.id) >= ex.serie;
}

/** Esercizi dichiarati saltati in questa seduta («⏭ Salto questo esercizio», richiesta dell'11/12). */
export function saltato(s: Sessione | null, exId: string): boolean {
  return s?.saltati?.[exId] === true;
}

export function giornoCompleto(g: GiornoPiatto, s: Sessione | null): boolean {
  return g.esercizi.every((e) => esercizioFinito(e, s) || saltato(s, e.id));
}

/** Fare una serie di un esercizio saltato lo rimette in lista (22/12: restava saltato e la voce lo ignorava). */
export function togliSalto(s: Sessione, exId: string): void {
  if (!s.saltati?.[exId]) return;
  delete s.saltati[exId];
  if (!Object.keys(s.saltati).length) delete s.saltati;
}

/** Almeno una serie fatta (o l'RT avviato). */
function iniziato(e: EsercizioPiatto, s: Sessione | null): boolean {
  if (e.tipo === 'rt') { const r = s?.rt?.[e.id]; return (r?.sec ?? 0) > 0 || !!r?.start; }
  return serieFatte(s, e.id) > 0;
}

/** r.2261–2272 (INV-073): il primo non completato; nella coppia del superset alterna A, B, A, B.
 *  In più (11/12, «la voce mi diceva l'esercizio precedente»): si passano gli esercizi dichiarati saltati e quelli mai
 *  iniziati che stanno PRIMA dell'ultimo esercizio con serie fatte (li si è superati). Se dopo non resta nulla, si torna
 *  ai superati (si possono recuperare in fondo); i saltati restano fuori. Senza salti è identico alla 1.0. */
export function esercizioAttivo(g: GiornoPiatto, s: Sessione | null): string | null {
  let ultimo = -1;
  g.esercizi.forEach((e, k) => { if (iniziato(e, s)) ultimo = k; });
  const superato = (e: EsercizioPiatto, k: number): boolean => k < ultimo && !iniziato(e, s);
  return primoDa(g, s, (e, k) => saltato(s, e.id) || superato(e, k)) ?? primoDa(g, s, (e) => saltato(s, e.id));
}

function primoDa(g: GiornoPiatto, s: Sessione | null, passa: (e: EsercizioPiatto, k: number) => boolean): string | null {
  const es = g.esercizi;
  const nF = (e: EsercizioPiatto): number => serieFatte(s, e.id);
  for (let k = 0; k < es.length; k++) {
    const e = es[k], b = es[k + 1];
    if (!e) break;
    if (e.ssPos === 1 && b && b.ss === e.ss) {
      const pa = passa(e, k), pb = passa(b, k + 1);
      if (!pa && !pb) {
        if (nF(e) > nF(b) && nF(b) < b.serie) return b.id;
        if (nF(e) < e.serie) return e.id;
        if (nF(b) < b.serie) return b.id;
      } else if (!pa && !esercizioFinito(e, s)) return e.id;
      else if (!pb && !esercizioFinito(b, s)) return b.id;
      k++;
      continue;
    }
    if (!passa(e, k) && !esercizioFinito(e, s)) return e.id;
  }
  return null;
}

/** r.2273–2274: l'esercizio accanto con lo stesso superset. */
export function partnerDi(g: GiornoPiatto, ex: EsercizioPiatto): EsercizioPiatto | null {
  if (!ex.ss) return null;
  const k = g.esercizi.findIndex((x) => x.id === ex.id);
  return g.esercizi.find((x, j) => x.ss === ex.ss && j !== k && Math.abs(j - k) === 1) ?? null;
}

/** r.2111 (INV-070): minuti stimati, con rec 0 che vale 60 s. */
export function stimaMinuti(g: GiornoPiatto): number {
  const { recDefaultS, extraS } = COSTANTI.stimaDurata;
  return Math.round(g.esercizi.reduce((m, e) => m + e.serie * ((e.rec || recDefaultS) + extraS), 0) / 60);
}

/** r.2103–2108: ultima seduta chiusa con lo stesso giorno, di qualunque scheda. */
export function ultimaVoltaGiorno(d: Dominio, giorno: string, oggi: DataISO): string {
  const u = [...d.sessioni()].reverse().find((x) => x.chiusa && x.giorno === giorno);
  if (!u) return 'mai fatto prima';
  const gg = giorniTra(u.data, oggi);
  return gg === 0 ? 'già fatto oggi' : gg === 1 ? 'ieri' : String(gg) + ' giorni fa';
}
