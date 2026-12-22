/* Target, scheda «piatta» e testi dei target (contratto §3.5, INV-040…051, r.1547–1588, r.1666–1691, r.2044–2068).
   Puro. I numeri nei testi restano in formato JS col punto (INV-047): sono testi ereditati dalla 1.0. */
import type {
  Catalogo, Contesto, Dominio, EsConProg, EsercizioDef, EsercizioPiatto, RigaSerie, Serie, Suggerimento, TargetCarico,
  TargetSerie,
} from '../types.ts';
import { COSTANTI } from '../costanti.ts';

/** true per gli esercizi con progressione automatica (r.1549: `if(e.prog)`). */
export function haProg(e: EsercizioDef): e is EsConProg {
  return e.tipo === 'carico' && e.prog !== undefined;
}

/** Solo le righe {kg, rip, ripMax, max}: per gli esercizi non RT sono tutte così. */
export function soloCarico(t: readonly TargetSerie[]): TargetCarico[] {
  return t.filter((x): x is TargetCarico => !('rt' in x));
}

const daRiga = (s: RigaSerie): TargetCarico => ({
  kg: s[0], rip: s[1] === 'max' ? null : s[1], ripMax: s.length === 3 ? s[2] : null, max: s[1] === 'max',
});

/** r.1547–1557. Le progressioni arrivano dal dominio (statoProg, targetRT): qui solo la forma. */
export function calcolaTargetSerie(e: EsercizioDef, w: number, d: Pick<Dominio, 'statoProg' | 'targetRT'>): TargetSerie[] {
  if (e.tipo === 'rt') return [{ rt: d.targetRT(w, e) }];
  if (haProg(e)) {
    const st = d.statoProg(e, w);
    const out: TargetSerie[] = [];
    for (let i = 0; i < e.prog.serie; i++) out.push({ kg: st.kg, rip: st.rip, ripMax: null, max: false });
    out.push({ kg: st.kg, rip: null, ripMax: null, max: true });
    return out;
  }
  const righe = (e.w && e.w[Math.min(w, e.w.length) - 1]) ?? [];
  return righe.map(daRiga);
}

/** r.1572–1584: stessi campi, stesso ordine, stessi default della 1.0 (INV-041). */
export function calcolaPiatto(e: EsercizioDef, t: readonly TargetSerie[], cat: Pick<Catalogo, 'fig' | 'guida'>): EsercizioPiatto {
  const tc = soloCarico(t);
  const rips = tc.flatMap((x) => (x.rip != null ? [x.rip] : []));
  const rt = e.tipo === 'rt' ? e.rtBase || 0 : 0;
  const guida = Object.hasOwn(cat.guida, e.id) ? cat.guida[e.id] : undefined;
  return {
    id: e.id, nome: e.n, gruppo: e.gruppo, rec: e.rec, recTxt: e.recTxt, note: e.nota || '', desc: e.nota || '',
    tipo: e.tipo, perMano: !!e.perMano, assist: !!e.assist,
    attrezzo: e.attrezzo || '', modo: e.modo || '', regola: e.regola || '', doppio: e.doppio || '', uni: e.uni || '',
    fig: Object.hasOwn(cat.fig, e.id), come: guida?.come || [], occhio: guida?.occhio || [],
    corpo: e.corpo || '', corpoBreve: e.corpoBreve || '', passo: e.passo || COSTANTI.stepper.passoKg,
    ss: e.ss || '', ssPos: e.ssPos || 0, giri: e.giri || 0, ssRec: e.ssRec || 0, ssRecTxt: e.ssRecTxt || '',
    serie: t.length, target: t,
    repMin: rips.length ? Math.min(...rips) : rt,
    repMax: tc.some((x) => x.ripMax) ? Math.max(...tc.map((x) => x.ripMax || x.rip || 0)) : rips.length ? Math.max(...rips) : rt,
  };
}

/** r.1675: «14+14» per manubri e dischi per lato, altrimenti il numero in formato JS. */
export function kgCorto(kg: number, e?: Pick<EsercizioPiatto, 'doppio'>): string {
  return e && e.doppio && kg > 0 ? String(kg) + '+' + String(kg) : String(kg);
}

/** r.1666–1673 (INV-045, INV-046: «×12» per il carico 0 non assistito, tenuto per parità). */
export function serieTxt(t: TargetSerie, e: EsercizioPiatto): string {
  if ('rt' in t) return String(t.rt) + ' rip totali';
  const r = t.max ? 'max' : t.ripMax ? String(t.rip) + '-' + String(t.ripMax) : String(t.rip);
  if (e.tipo === 'tempo') return r + '"';
  if (t.kg == null) return r + ' rip';
  const kg = t.kg === 0 ? 'corpo libero' : kgCorto(t.kg, e) + ' kg';
  return (t.kg === 0 && !e.assist ? '' : kg) + '×' + r;
}

/** r.1677–1681 (INV-048): «14+14×6», «8 rip», «35"». */
export function fattoBreve(x: Serie, e?: EsercizioPiatto): string {
  const reps = x.reps ?? '—';
  if (e && e.tipo === 'tempo') return String(reps) + '"';
  if (x.kg == null) return String(reps) + ' rip';
  return kgCorto(x.kg, e) + '×' + String(reps);
}

/** r.1683–1686 (INV-049): raggruppa solo i consecutivi uguali, «4× 60×9 · 30×max». */
export function compatta(items: readonly string[]): string {
  const out: { v: string; n: number }[] = [];
  for (const v of items) {
    const l = out[out.length - 1];
    if (l && l.v === v) l.n++;
    else out.push({ v, n: 1 });
  }
  return out.map((x) => (x.n > 1 ? String(x.n) + '× ' + x.v : x.v)).join(' · ');
}

/** r.1687–1691 (INV-050): «3 × 25 kg×8» se tutte uguali (confronto JSON), altrimenti compatta. */
export function targetTxt(e: EsercizioPiatto): string {
  const t = e.target;
  const primo = t[0];
  const uguali = t.length > 1 && primo !== undefined && t.every((x) => JSON.stringify(x) === JSON.stringify(primo));
  return uguali ? String(t.length) + ' × ' + serieTxt(primo, e) : compatta(t.map((x) => serieTxt(x, e)));
}

const NIENTE: Suggerimento = { txt: '—', serieTxt: '', su: false, delta: '' };

/** r.2044–2068 (INV-051): il target della settimana del Contesto contro quello della settimana prima. */
export function suggerimento(d: Dominio, ctx: Contesto, ex: EsercizioPiatto): Suggerimento {
  const def = d.cat.defById(ex.id);
  if (!def) return NIENTE;
  const w = ctx.settimana;
  if (def.tipo === 'rt') {
    const t = d.targetRT(w, def), dd = w > 1 ? t - d.targetRT(w - 1, def) : 0;
    return { txt: String(t) + ' RT', serieTxt: 'a tempo', su: dd > 0, delta: '+' + String(dd) };
  }
  const t = soloCarico(d.targetSerie(def, w)), prev = w > 1 ? soloCarico(d.targetSerie(def, w - 1)) : null;
  const t0 = t[0];
  if (!t0) return NIENTE;
  if (def.tipo === 'tempo') {
    const mx = Math.max(...t.map((x) => x.rip ?? 0)), pm = prev ? Math.max(...prev.map((x) => x.rip ?? 0)) : mx;
    return { txt: String(t.length) + '×' + String(mx) + '"', serieTxt: 'tenuta', su: mx > pm, delta: '+' + String(mx - pm) + '"' };
  }
  if (t.every((x) => x.kg == null)) {                 // elastico o corpo libero: conta il volume di ripetizioni
    const somma = (a: readonly TargetCarico[]): number => a.reduce((n, x) => n + (x.ripMax || x.rip || 0), 0);
    const dd = prev ? somma(t) - somma(prev) : 0;
    const ug = t.every((x) => x.rip === t0.rip && x.ripMax === t0.ripMax);
    const txt = ug
      ? String(t.length) + '×' + (t0.ripMax ? String(t0.rip) + '-' + String(t0.ripMax) : String(t0.rip))
      : compatta(t.map((x) => String(x.rip))).replace(/ · /g, ' + ');
    return { txt, serieTxt: def.corpoBreve || 'rip', su: dd > 0, delta: '+' + String(dd) + ' rip' };
  }
  // Math.max della 1.0 converte null in 0: `?? 0` dà lo stesso risultato
  const kgs = t.map((x) => x.kg ?? 0), mx = Math.max(...kgs), pm = prev ? Math.max(...prev.map((x) => x.kg ?? 0)) : mx;
  const lo = Math.min(...kgs), k = (v: number): string => kgCorto(v, { doppio: def.doppio ?? '' });
  const txt = def.assist
    ? 'assist. ' + String(Math.abs(mx)) + (lo !== mx ? '–' + String(Math.abs(lo)) : '') + ' kg'
    : lo === mx ? k(mx) + ' kg' : k(lo) + '→' + k(mx) + ' kg';
  // solo serie a max senza carico (AMRAP con l'elastico): «0 kg» non dice niente
  if (!def.assist && kgs.every((x) => x === 0) && t.every((x) => x.max)) return { txt: 'max', serieTxt: String(t.length) + ' serie', su: false, delta: '' };
  const dd = +(mx - pm).toFixed(2);
  const delta = def.assist ? '−' + String(dd) + ' assist.' : '+' + (def.doppio ? String(dd) + '+' + String(dd) : String(dd));
  return { txt, serieTxt: String(t.length) + ' serie', su: mx > pm, delta };
}
