/* Metriche (contratto §3.5, r.1635–1663, r.2072–2096, r.2205–2210, r.2938, r.2525): gruppi, volume, aderenza,
   progresso della scheda, 1RM stimato. Puro: l'ora arriva come argomento. */
import type {
  Aderenza, Contesto, Dominio, EpochMs, IdGruppo, ProgressoScheda, SchedaDef, Serie, Sessione, StatSessione,
} from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { mezzogiornoDi, schedaDiSessione, settDi } from '../catalogo/calendario.ts';
import { soloCarico } from './target.ts';

/** r.1635–1642 (INV-054): le regex restano codice. */
export const GRUPPI: Readonly<Record<IdGruppo, { nome: string; colore: `--c${1 | 2 | 3 | 4 | 5 | 6}`; re: RegExp }>> = {
  gambe: { nome: 'Gambe', colore: '--c1', re: /leg|squat|affond|press.*gamb|quadric|femoral|glute|polpacc|calf|stacco|hip/i },
  dorso: { nome: 'Dorso', colore: '--c2', re: /lat |lat$|latissimus|row|rematore|pulley|dorsal|trazion|pull.?up|pull.?down|romboid/i },
  petto: { nome: 'Petto', colore: '--c3', re: /chest|panca|pettoral|croci|fly|pect|dip/i },
  spalle: { nome: 'Spalle', colore: '--c4', re: /shoulder|spall|deltoid|alzate|lento|military|tirate/i },
  braccia: { nome: 'Braccia', colore: '--c5', re: /curl|bicip|tricip|french|push.?down|estension|braccia/i },
  core: { nome: 'Core', colore: '--c6', re: /crunch|addom|plank|core|obliqu|abs/i },
};
const ORDINE_REGEX: readonly IdGruppo[] = ['core', 'gambe', 'dorso', 'petto', 'spalle', 'braccia'];

const eGruppo = (g: string): g is IdGruppo => Object.hasOwn(GRUPPI, g);

/** r.1643–1649: il campo `gruppo` se valido, altrimenti la regex su nome + note, altrimenti 'core'. */
export function gruppoDi(ex: { gruppo?: string; nome?: string; note?: string } | null): IdGruppo {
  if (!ex) return 'core';
  if (ex.gruppo && eGruppo(ex.gruppo)) return ex.gruppo;
  const t = (ex.nome || '') + ' ' + (ex.note || '');
  return ORDINE_REGEX.find((k) => GRUPPI[k].re.test(t)) ?? 'core';
}

/** r.2205 (INV-055): kg davvero sollevati; l'assistenza (kg negativi) e il corpo libero non fanno volume. */
export function volSerie(x: Serie): number {
  return x.kg !== null && x.reps !== null && x.kg > 0 && x.reps > 0 ? x.kg * x.reps : 0;
}

/** r.2206–2210 (INV-057). */
export function statSessione(s: Sessione): StatSessione {
  let serie = 0, vol = 0;
  for (const arr of Object.values(s.esercizi)) for (const x of arr) if (x.fatta) { serie++; vol += volSerie(x); }
  return { serie, vol };
}

/** r.2072–2086 (INV-052), con i target della settimana DELLA seduta; memo per le sedute chiuse. */
/** 22/12: più carico del target con meno ripetizioni vale quanto o più del target se il massimale stimato non è sotto
 *  (190×6 contro 180×7). Dalla Scheda 3: le schede chiuse restano come le ha viste Stefano. */
export function oltreConMenoRip(s: Pick<Sessione, 'scheda'>, tg: { readonly kg: number | null; readonly rip: number | null } | undefined, x: Serie): boolean {
  if ((s.scheda ?? 0) < 3 || !tg?.kg || tg.kg <= 0 || !tg.rip || x.kg === null || x.kg <= tg.kg) return false;
  const fatto = e1rm(x.kg, x.reps), atteso = e1rm(tg.kg, tg.rip);
  return fatto !== null && atteso !== null && fatto >= atteso;
}

export function aderenza(d: Dominio, s: Sessione): Aderenza {
  return d.memoSeduta(s, 'aderenza', () => {
    // dalla Scheda 3 (22/12): 0 kg = senza carico, e una serie prevista ma non fatta pesa come nell'anello dell'ultima
    // seduta (prima la stessa seduta diceva 93% da una parte e 96% dall'altra). Le schede chiuse restano com'erano.
    const nuova = (s.scheda ?? 0) >= 3, w = settDi(s, d.cat);
    let ok = 0, tot = 0;
    for (const [id, arr] of Object.entries(s.esercizi)) {
      const def = d.cat.defById(id);
      if (!def || def.tipo === 'rt') continue;
      const t = soloCarico(d.targetSerie(def, w));
      if (nuova) tot += Math.max(0, t.length - arr.filter((x) => x.fatta).length);
      arr.forEach((x, i) => {
        if (!x.fatta) return;
        tot++;
        const tg = t[i] ?? t[t.length - 1];
        const reps = x.reps || 0;
        if (def.tipo === 'tempo') {
          if (reps >= (tg?.rip || 0)) ok++;
          return;
        }
        // AMRAP con l'elastico: target «0 kg» e serie senza carico (dip e chin up non risultavano mai a target)
        const kgOk = tg?.kg == null || (x.kg ?? (nuova && tg.kg === 0 ? 0 : -1e9)) >= tg.kg;
        const ripOk = tg?.max ? reps > 0 : reps >= (tg?.rip || 0) || oltreConMenoRip(s, tg, x);
        if (kgOk && ripOk) ok++;
      });
    }
    for (const [id, dato] of Object.entries(s.rt ?? {})) {
      const def = d.cat.defById(id);
      if (!def || !dato?.sec) continue;
      tot++;
      // la 1.0 confrontava anche con un targetRT indefinito (esercizio non RT): mai a target
      if (def.tipo === 'rt' && (dato.reps || 0) >= d.targetRT(w, def)) ok++;
    }
    return { ok, tot, pct: tot ? Math.round((ok / tot) * 100) : null };
  });
}

/** Sedute chiuse con almeno una serie fatta (filtro di r.1798 e r.3543). */
export function chiuseConSerie(d: Dominio): Sessione[] {
  return d.sessioni().filter((s) => s.chiusa && statSessione(s).serie > 0);
}

/** r.2088–2096 per una scheda e una settimana qualsiasi (la 1.0 usava SCHEDA e SETT globali). */
export function progressoDi(d: Dominio, sc: SchedaDef, sett: number): ProgressoScheda {
  const nGiorni = sc.giorni.length;
  const previste = sc.settimane * nGiorni;
  const mie = chiuseConSerie(d).filter((s) => schedaDiSessione(s, d.cat) === sc.id);
  const perSett = new Map<number, Set<string>>();
  for (const s of mie) {
    const w = settDi(s, d.cat);
    let g = perSett.get(w);
    if (!g) perSett.set(w, (g = new Set()));
    g.add(s.giorno);
  }
  const piene = new Set([...perSett].filter(([, g]) => g.size >= nGiorni).map(([w]) => w));
  let streak = 0;
  for (let w = sett - (piene.has(sett) ? 0 : 1); w >= 1; w--) {
    if (piene.has(w)) streak++;
    else break;
  }
  return { previste, fatte: mie.length, pct: Math.min(100, Math.round((mie.length / previste) * 100)), piene: piene.size, streak };
}

/** INV-053: progresso della scheda e della settimana del Contesto. */
export function progressoScheda(d: Dominio, ctx: Contesto): ProgressoScheda {
  return progressoDi(d, ctx.scheda, ctx.settimana);
}

/** r.1651–1663 (INV-058): sedute chiuse con data T12:00 >= adesso − giorni; 0 = tutto. */
export function volumeGruppi(d: Dominio, giorni: number, adesso: EpochMs): Record<IdGruppo, { vol: number; serie: number }> {
  const lim = giorni ? adesso - giorni * 864e5 : 0;
  const out: Record<IdGruppo, { vol: number; serie: number }> = {
    gambe: { vol: 0, serie: 0 }, dorso: { vol: 0, serie: 0 }, petto: { vol: 0, serie: 0 },
    spalle: { vol: 0, serie: 0 }, braccia: { vol: 0, serie: 0 }, core: { vol: 0, serie: 0 },
  };
  for (const s of d.sessioni()) {
    if (!s.chiusa) continue;
    if (lim && mezzogiornoDi(s.data) < lim) continue;
    for (const [id, arr] of Object.entries(s.esercizi)) {
      // r.1658 usava exById(id): per il gruppo contano solo gruppo, nome e nota, uguali in ogni settimana
      const def = d.cat.defById(id);
      const g = out[gruppoDi(def ? { gruppo: def.gruppo, nome: def.n, note: def.nota || '' } : { nome: id })];
      // un lato è mezza serie: 3 + 3 di side plank valgono 3, come gli altri esercizi a un braccio o una gamba
      for (const x of arr) if (x.fatta) { g.serie += def?.lati ? 0.5 : 1; g.vol += volSerie(x); }
    }
  }
  return out;
}

/** r.2938 (INV-153): Epley, solo con kg > 0 e 0 < r ≤ 15. */
export function e1rm(kg: number | null, r: number | null): number | null {
  return kg !== null && r !== null && kg > 0 && r > 0 && r <= COSTANTI.epleyMaxRip ? kg * (1 + r / 30) : null;
}

/** r.2525: tutti i giorni della scheda chiusi con serie in quella settimana. */
export function settimanaPiena(d: Dominio, sc: SchedaDef, w: number): boolean {
  const giorni = new Set(chiuseConSerie(d).filter((x) => schedaDiSessione(x, d.cat) === sc.id && settDi(x, d.cat) === w).map((x) => x.giorno));
  return giorni.size >= sc.giorni.length;
}
