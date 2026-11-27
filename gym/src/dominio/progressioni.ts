/* Progressioni automatiche indicizzate (contratto §3.5, bp-4 §5, INV-033…039, r.1503–1545, r.1563–1570).
   Una passata sulle sedute costruisce l'indice; ogni esercizio ha una «linea del tempo» pigra di stati settimanali.
   Risultati IDENTICI alla 1.0 (test di proprietà su 2.000 semi contro la 1.0 portata alla lettera). */
import type {
  CatalogoMinimo, Contesto, Dominio, EsConProg, EsRT, InfoProg, Sessione, StatoProg, VoceStoria,
} from '../types.ts';
import { schedaDiSessione, settDi } from '../catalogo/calendario.ts';
import { haProg, kgCorto } from './target.ts';

interface StatoSett { readonly kg: number; readonly rip: number }

/** Un passo della regola del trainer: stato all'inizio della settimana k + seduta di riferimento → stato dopo + voce
 *  di storia (kg/rip DOPO la sostituzione col carico usato e PRIMA dell'aumento, INV-036). */
export function passoProg(e: EsConProg, k: number, st: { kg: number; rip: number }, s: Sessione | null):
  { st: { kg: number; rip: number }; voce: VoceStoria } {
  if (!s) return { st, voce: { w: k, nulla: true, kg: st.kg, rip: st.rip } };
  const p = e.prog;
  const arr = s.esercizi[e.id] ?? [], mx = arr[p.serie], normali = arr.slice(0, p.serie);
  const maxRip = mx && mx.fatta ? mx.reps || 0 : 0;
  let kg = st.kg, rip = st.rip;
  // in sala comanda il trainer: si riparte dal carico usato davvero nella serie a max (r.1523–1525)
  if (mx && mx.fatta && mx.kg != null) kg = mx.kg;
  const prima = { w: k, kg, rip, max: maxRip };
  let su: string | null = null;
  if (p.tipo === 'kgMax') {
    if (maxRip >= p.soglia) {
      kg = +(kg + p.passo).toFixed(2);
      su = '+' + String(p.passo) + (e.doppio ? '+' + String(p.passo) : '') + ' kg';
    }
  } else {
    const chiuse = normali.length >= p.serie && normali.every((x) => x.fatta && (x.reps || 0) >= p.ripScala);
    if (k === p.settScala && chiuse) {
      kg = kg + p.passoKg;
      rip = p.rip;
      su = 'assistenza ' + String(kg) + ' kg, si riparte da ' + String(p.serie) + '×' + String(p.rip);
    } else if (maxRip >= rip + 2) {
      rip++;
      su = '+1 rip a serie';
    }
  }
  return { st: { kg, rip }, voce: su === null ? prima : { ...prima, su } };
}

export interface IndiceSedute { readonly ultima: ReadonlyMap<string, Sessione>; readonly primaRT: ReadonlyMap<string, Sessione> }

const chiave = (scheda: number | undefined, w: number, exId: string): string => String(scheda) + '|' + String(w) + '|' + exId;

/** Una passata: `scheda|settimana|exId` → ULTIMA seduta chiusa con una serie fatta (ordine dell'array, r.1503–1510)
 *  e PRIMA seduta chiusa con rt[exId].sec vero (r.1566). */
export function costruisciIndice(sessioni: readonly Sessione[], cat: CatalogoMinimo): IndiceSedute {
  const ultima = new Map<string, Sessione>(), primaRT = new Map<string, Sessione>();
  for (const s of sessioni) {
    if (!s.chiusa) continue;
    const sc = schedaDiSessione(s, cat), w = settDi(s, cat);
    for (const [id, arr] of Object.entries(s.esercizi)) if (arr.some((x) => x.fatta)) ultima.set(chiave(sc, w, id), s);
    for (const [id, d] of Object.entries(s.rt ?? {})) {
      const c = chiave(sc, w, id);
      if (d?.sec && !primaRT.has(c)) primaRT.set(c, s);
    }
  }
  return { ultima, primaRT };
}

export interface Progressioni {
  statoProg(e: EsConProg, w: number): StatoProg;
  targetRT(w: number, e: EsRT): number;
}

/** Linee del tempo pigre ed estensibili (bp-4 §5.2): stati[k−1] = stato all'inizio della settimana k. */
export function creaProgressioni(indice: IndiceSedute, cat: CatalogoMinimo): Progressioni {
  const linee = new Map<string, { stati: StatoSett[]; storia: VoceStoria[] }>();
  const lineeRT = new Map<string, number[]>();
  const linea = (e: EsConProg, fino: number): { stati: StatoSett[]; storia: VoceStoria[] } => {
    let l = linee.get(e.id);
    if (!l) {
      l = { stati: [{ kg: e.prog.base, rip: e.prog.rip }], storia: [] };
      linee.set(e.id, l);
    }
    const sc = cat.schedaDiEsercizio(e.id)?.id;
    for (let k = l.stati.length, st = l.stati[k - 1]; st && k < fino; k++) {
      const r = passoProg(e, k, st, indice.ultima.get(chiave(sc, k, e.id)) ?? null);
      st = r.st;
      l.stati.push(st);
      l.storia.push(Object.freeze(r.voce));
    }
    return l;
  };
  return {
    statoProg(e, w) {
      const fino = Math.max(1, w);
      const l = linea(e, fino);
      const st = l.stati[fino - 1] ?? { kg: e.prog.base, rip: e.prog.rip };
      return { kg: st.kg, rip: st.rip, storia: l.storia.slice(0, Math.max(0, w - 1)) };
    },
    targetRT(w, e) {
      let l = lineeRT.get(e.id);
      if (!l) {
        l = [e.rtBase];
        lineeRT.set(e.id, l);
      }
      const sc = cat.schedaDiEsercizio(e.id)?.id;
      for (let k = l.length, t = l[k - 1]; t !== undefined && k < w; k++) {
        const d = indice.primaRT.get(chiave(sc, k, e.id))?.rt?.[e.id];
        if (d?.sec && d.sec < e.rtLimite && (d.reps || 0) >= t) t += e.rtStep;
        l.push(t);
      }
      return l[Math.max(1, w) - 1] ?? e.rtBase;
    },
  };
}

/** C-17: i dati di statoProgTxt (r.1539–1545) senza HTML; null dove la 1.0 restituiva '' (niente prog, o esercizio
 *  non della scheda del contesto). L'HTML identico alla 1.0 è testoProgHtml (P07, ui/formato.ts). */
export function infoProg(d: Dominio, ctx: Contesto, exId: string): InfoProg | null {
  const e = d.cat.defById(exId);
  if (!e || !haProg(e) || d.cat.schedaDiEsercizio(exId)?.id !== ctx.scheda.id) return null;
  let ult: Extract<VoceStoria, { max: number }> | null = null;
  for (const v of d.statoProg(e, ctx.settimana).storia) if (!('nulla' in v)) ult = v;
  if (!ult) return { tipo: 'base', settimana: ctx.settimana };
  return { tipo: 'ultima', w: ult.w, max: ult.max, kgTxt: kgCorto(ult.kg, { doppio: e.doppio ?? '' }), su: ult.su ?? null };
}
