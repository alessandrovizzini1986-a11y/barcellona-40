/* Esito di un esercizio in una seduta e segnali di stallo e fatica (contratto §3.5, INV-154, INV-160, INV-161,
   r.2939–2999). Solo osservazioni per il trainer: nessuna modifica automatica alla scheda (r.2983). */
import type { ClasseEsito, Contesto, Dominio, EsercizioDef, EsitoEs, SchedaDef, SegnaleFatica, Sessione } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { settDi } from '../catalogo/calendario.ts';
import { exById } from './esercizi.ts';
import { aderenza, e1rm, oltreConMenoRip, statSessione } from './metriche.ts';
import { compatta, fattoBreve, soloCarico } from './target.ts';

/** r.2939–2968 senza i campi oggetto ex/def; null per RT ed esercizi sconosciuti. */
export function esitoEs(d: Dominio, ctx: Contesto, s: Sessione, id: string): EsitoEs | null {
  const def = d.cat.defById(id);
  if (!def || def.tipo === 'rt') return null;
  const ex = exById(d, ctx, id);
  const t = soloCarico(d.targetSerie(def, settDi(s, d.cat))), arr = s.esercizi[id] ?? [];
  const fatte = arr.filter((x) => x.fatta), tot = t.length || arr.length;
  let down = 0, up = 0, maxR: number | null = null;
  for (const [i, x] of arr.entries()) {
    if (!x.fatta) continue;
    const tg = t[i];
    const reps = x.reps || 0;
    // più serie a max (due AMRAP, Scheda 3): conta la migliore
    if (tg?.max) { maxR = Math.max(maxR ?? 0, reps); continue; }
    if (def.tipo === 'tempo') {
      const dd = reps - (tg?.rip || 0);
      if (dd < 0) down++;
      else if (dd > 0) up++;
      continue;
    }
    if (oltreConMenoRip(s, tg, x)) { up++; continue; }
    if (tg && tg.kg != null && x.kg != null) {
      if (x.kg < tg.kg) down++;
      else if (x.kg > tg.kg) up++;
    }
    if (tg && tg.rip != null) {
      if (reps < tg.rip) down++;
      else if (reps > (tg.ripMax || tg.rip)) up++;
    }
  }
  // la serie a max di oggi contro quella dell'ultima seduta chiusa con data precedente che ha l'esercizio
  let maxPrima: number | null = null;
  if (maxR !== null) {
    const prev = d.sessioni().filter((p) => p.chiusa && p.id !== s.id && p.data < s.data && p.esercizi[id]).pop();
    if (prev) {
      const tp = soloCarico(d.targetSerie(def, settDi(prev, d.cat)));
      for (const [i, x] of (prev.esercizi[id] ?? []).entries()) if (x.fatta && tp[i]?.max) maxPrima = Math.max(maxPrima ?? 0, x.reps || 0);
    }
  }
  const prima = d.record().primaPerEsito(id, s);
  const pr = prima !== null && !def.assist && fatte.some((x) => x.kg != null && x.kg > prima);
  let cls: ClasseEsito = 'ok';
  if (!fatte.length) cls = 'skip';
  else if (fatte.length < tot) cls = 'part';
  else if (down) cls = 'down';
  else if (up || (maxR !== null && maxPrima !== null && maxR > maxPrima)) cls = 'up';
  return {
    id, fatte: fatte.length, tot, cls, up, down, txt: compatta(fatte.map((x) => fattoBreve(x, ex ?? undefined))),
    maxR, maxPrima, pr, rir: s.rir?.[id] ?? null,
  };
}

/** r.2970–2976 (INV-161): assistiti max kg; altrimenti max 1RM stimato; altrimenti max reps. */
export function valoreProg(s: Sessione, def: EsercizioDef): number | null {
  const arr = (s.esercizi[def.id] ?? []).filter((x) => x.fatta);
  if (!arr.length) return null;
  if (def.assist) return Math.max(...arr.map((x) => x.kg ?? -1e9));                 // meno assistenza = meglio
  const e = arr.flatMap((x) => { const v = e1rm(x.kg, x.reps); return v === null ? [] : [v]; });
  if (e.length) return Math.max(...e);
  return Math.max(...arr.map((x) => x.reps || 0));                                   // corpo libero / elastico
}

/** r.2978–2982: per lo stallo conta anche il miglioramento a parità di assistenza (dip −35 da 8 a 10 rip). */
export function punteggio(s: Sessione, def: EsercizioDef): number | null {
  const arr = (s.esercizi[def.id] ?? []).filter((x) => x.fatta);
  if (!arr.length) return null;
  if (def.assist) {
    const k = Math.max(...arr.map((x) => x.kg ?? -1e9));
    return k * 100 + Math.max(...arr.filter((x) => x.kg === k).map((x) => x.reps || 0));
  }
  return valoreProg(s, def);
}

/** r.2984–2999 come dato (la 1.0 restituiva HTML con <b>nome</b>): la UI fa esc() e il grassetto. */
export function segnaliFatica(d: Dominio, ctx: Contesto, sc: SchedaDef, mie: readonly Sessione[]): SegnaleFatica[] {
  const out: SegnaleFatica[] = [];
  const { valori, ultimi } = COSTANTI.stallo;
  for (const def of sc.giorni.flatMap((g) => g.esercizi).filter((x) => x.tipo !== 'rt')) {
    const ps = mie.filter((p) => (p.esercizi[def.id] ?? []).some((x) => x.fatta));
    const v = ps.flatMap((p) => { const x = punteggio(p, def); return x !== null && isFinite(x) ? [x] : []; });
    const nome = exById(d, ctx, def.id)?.nome || def.n || def.id;
    const rif = v[v.length - valori];
    if (v.length >= valori && rif !== undefined && Math.max(...v.slice(-ultimi)) <= rif + 1e-9)
      out.push({ tipo: 'stallo', exId: def.id, nome, testo: ': fermo da 3 sedute → valuta scarico o variante' });
    const rr = ps.slice(-3).flatMap((p) => { const x = p.rir?.[def.id]; return x == null ? [] : [x]; });
    if (rr.filter((x) => x === 0).length >= 2)
      out.push({ tipo: 'cedimento', exId: def.id, nome, testo: ': a cedimento (RIR 0) in 2 delle ultime 3 sedute → fatica' });
  }
  // il segnale di fatica guarda le serie fatte: saltare un esercizio non è fatica
  const ad = mie.slice(-2).map((p) => { const a = aderenza(d, p), n = statSessione(p).serie; return (p.scheda ?? 0) >= 3 && n ? Math.round((a.ok / n) * 100) : a.pct; });
  if (ad.length === 2 && ad.every((x) => x !== null && x < COSTANTI.aderenza.scarico))
    out.push({ tipo: 'aderenza', exId: null, nome: null, testo: 'Ultime 2 sedute sotto l\'80% a target → valuta una settimana di scarico' });
  return out;
}
