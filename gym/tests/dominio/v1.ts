// La 1.0 portata ALLA LETTERA (r.1483–1570), con le sedute e le schede iniettate: è il riferimento del test di
// proprietà delle progressioni indicizzate (bp-4 §5.6). Non ottimizzare e non «migliorare»: deve restare la 1.0.
import type { EsercizioDef, SchedaDef, Sessione, StatoProg, TargetSerie, VoceStoria } from '../../src/types.ts';

export interface V1 {
  statoProg(e: EsercizioDef, w: number): StatoProg;
  targetRT(w: number, e: EsercizioDef): number;
  targetSerie(e: EsercizioDef, w: number): TargetSerie[];
}

export function v1(sessioni: readonly Sessione[], SCHEDE: readonly SchedaDef[]): V1 {
  const DEF: Record<string, { e: EsercizioDef; sc: SchedaDef }> = {};
  for (const sc of SCHEDE) for (const g of sc.giorni) for (const e of g.esercizi) DEF[e.id] = { e, sc };
  const schedaDiEs = (id: string): SchedaDef | null => DEF[id]?.sc ?? null;
  function schedaDi(s: Sessione): SchedaDef {
    if (s.scheda) { const x = SCHEDE.find((k) => k.id === s.scheda); if (x) return x; }
    for (const id of Object.keys(s.esercizi)) if (DEF[id] && (s.esercizi[id] ?? []).some((x) => x.fatta)) return DEF[id].sc;
    for (const id of Object.keys(s.rt ?? {})) if (DEF[id]) return DEF[id].sc;
    for (const id of Object.keys(s.esercizi)) if (DEF[id]) return DEF[id].sc;
    let a = SCHEDE[0] as SchedaDef; for (const k of SCHEDE) if (s.data >= k.inizio) a = k;
    return a;
  }
  function settimanaDi(iso: string, sc: SchedaDef): number {
    const g0 = new Date(sc.inizio + 'T00:00').getTime(), d = new Date(iso + 'T12:00').getTime();
    const w = Math.floor((d - g0) / (7 * 864e5)) + 1;
    return Math.max(1, Math.min(sc.settimane, w));
  }
  const settDi = (s: Sessione): number => s.settimana || settimanaDi(s.data, schedaDi(s));
  function sedutaSett(sc: SchedaDef | null, w: number, exId: string): Sessione | null {
    let out: Sessione | null = null;
    for (const s of sessioni) {
      if (!s.chiusa || schedaDi(s) !== sc || settDi(s) !== w) continue;
      if ((s.esercizi[exId] ?? []).some((x) => x.fatta)) out = s;
    }
    return out;
  }
  function statoProg(e: EsercizioDef, w: number): StatoProg {
    if (e.tipo !== 'carico' || !e.prog) throw new Error('senza prog');
    const p = e.prog, sc = schedaDiEs(e.id);
    const st: { kg: number; rip: number; storia: VoceStoria[] } = { kg: p.base, rip: p.rip, storia: [] };
    for (let k = 1; k < w; k++) {
      const s = sedutaSett(sc, k, e.id); if (!s) { st.storia.push({ w: k, nulla: true, kg: st.kg, rip: st.rip }); continue; }
      const arr = s.esercizi[e.id] ?? [], mx = arr[p.serie], normali = arr.slice(0, p.serie);
      const maxRip = mx && mx.fatta ? (mx.reps || 0) : 0;
      if (mx && mx.fatta && mx.kg != null) st.kg = mx.kg;
      const prima: { w: number; kg: number; rip: number; max: number; su?: string } = { w: k, kg: st.kg, rip: st.rip, max: maxRip };
      if (p.tipo === 'kgMax') {
        if (maxRip >= p.soglia) { st.kg = +(st.kg + p.passo).toFixed(2); prima.su = '+' + String(p.passo) + (e.doppio ? '+' + String(p.passo) : '') + ' kg'; }
      } else {
        const chiuse = normali.length >= p.serie && normali.every((x) => x.fatta && (x.reps || 0) >= p.ripScala);
        if (k === p.settScala && chiuse) { st.kg = st.kg + p.passoKg; st.rip = p.rip; prima.su = 'assistenza ' + String(st.kg) + ' kg, si riparte da ' + String(p.serie) + '×' + String(p.rip); }
        else if (maxRip >= st.rip + 2) { st.rip++; prima.su = '+1 rip a serie'; }
      }
      st.storia.push(prima);
    }
    return st;
  }
  function targetRT(w: number, e: EsercizioDef): number {
    if (e.tipo !== 'rt') throw new Error('non RT');
    let t = e.rtBase;
    for (let k = 1; k < w; k++) {
      const s = sessioni.find((x) => x.chiusa && settDi(x) === k && schedaDi(x) === schedaDiEs(e.id) && x.rt && x.rt[e.id] && x.rt[e.id]?.sec);
      const d = s?.rt?.[e.id];
      if (d && (d.sec ?? 0) < e.rtLimite && (d.reps || 0) >= t) t += e.rtStep;
    }
    return t;
  }
  function targetSerie(e: EsercizioDef, w: number): TargetSerie[] {
    if (e.tipo === 'rt') return [{ rt: targetRT(w, e) }];
    if (e.tipo === 'carico' && e.prog) {
      const st = statoProg(e, w), out: TargetSerie[] = [];
      for (let i = 0; i < e.prog.serie; i++) out.push({ kg: st.kg, rip: st.rip, ripMax: null, max: false });
      out.push({ kg: st.kg, rip: null, ripMax: null, max: true });
      return out;
    }
    const arr = (e.w && e.w[Math.min(w, e.w.length) - 1]) || [];
    return arr.map((s) => ({ kg: s[0], rip: s[1] === 'max' ? null : s[1], ripMax: s.length === 3 ? s[2] : null, max: s[1] === 'max' }));
  }
  return { statoProg, targetRT, targetSerie };
}
