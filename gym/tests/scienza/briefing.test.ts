// Briefing anonimo per un coach AI (bp-4 §10, C-17): canarini, lista bianca, determinismo, regole testuali.
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { InfoProg, SchedaDef, Sessione } from '../../src/types.ts';
import { FIG, GUIDA, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import { aggiungiGiorni } from '../../src/catalogo/calendario.ts';
import type {
  AndamentoAnonimo, EsercizioAnonimo, ProiezioneAnonima, RegolaAnonima, RtAnonimo, SedutaAnonima, VolumeAnonimo,
} from '../../src/dominio/briefing.ts';
import { creaBriefing, nomeFileBriefing, proietta } from '../../src/dominio/briefing.ts';
import { infoProg } from '../../src/dominio/progressioni.ts';
import { S, istante, scenarioA, seduta, stato } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, scheda, sedutaCompleta } from './aiuti.ts';

const AMBITI = ['scheda-corrente', 'ultime-8-settimane', 'tutto'] as const;

/** Sedute complete di S1 e S2, alternate, n in tutto (date dentro le rispettive settimane). */
function storiaCompleta(n: number): Sessione[] {
  const d0 = dominioSu([]);
  const out: Sessione[] = [];
  for (let k = 0; out.length < n; k++) {
    for (const id of [1, 2]) {
      const w = (k % 6) + 1, inizio = scheda(id).inizio;
      out.push(sedutaCompleta(d0, id, 'A', w, aggiungiGiorni(inizio, (w - 1) * 7 + (k % 3)), { id: 's' + String(out.length) }));
      out.push(sedutaCompleta(d0, id, 'B', w, aggiungiGiorni(inizio, (w - 1) * 7 + 3 + (k % 3)), { id: 's' + String(out.length) }));
    }
  }
  return out.slice(0, n);
}

describe('canarini (bp-4 §10.5): nulla di personale esce, in nessun ambito', () => {
  const base = scenarioA().sessioni;
  const prima = base[0];
  if (!prima) throw new Error('scenario A vuoto');
  const spia: Sessione = {
    ...prima, id: '2026-10-13-abcdefg', inizio: istante('2026-10-13', '18:07'), fine: istante('2026-10-13', '19:11'),
    note: 'CANARINO_NOTA', luogoId: 'l1', luogoNome: 'CANARINO_PALESTRA', pt: true, ptEx: { 'hack-squat': true },
    rir: { 'hack-squat': 1 }, ricostruita: true, scartati: { nota: 'CANARINO_SCARTATI' },
    rampa: { 'hack-squat': [{ kg: 999, rip: 5, fatta: true }] }, ancora: istante('2026-10-13', '18:07'),
  };
  const strana = { ...seduta({ id: '2026-10-14-CANARINO_ID', data: '2026-10-14', settimana: 1, giorno: 'CANARINO_GIORNO', scheda: 2,
    esercizi: { 'hack-squat': [S(10, 6)] } }), campoNuovo: 'CANARINO_CAMPO', rir: { 'hack-squat': 'CANARINO_RIR' } } as unknown as Sessione;
  const st = stato([spia, strana, ...base.slice(1)], {
    resoconti: { 2: 'CANARINO_RESOCONTO' }, note: { libero: 'CANARINO_NOTA_STATO' },
    luoghi: [{ id: 'l1', nome: 'CANARINO_PALESTRA', lat: 44.123456, lng: 11.654321 }],
    legacy: { gym_v1_bak: 'CANARINO_LEGACY' },
  });
  const d = dominioSu(st.sessioni);
  const ctx = contestoA(d, scenarioA().ora);
  it.each(AMBITI)('%s', (ambito) => {
    const p = proietta(d, ctx, ambito);
    const md = creaBriefing(p);
    for (const testo of [md, JSON.stringify(p)]) {
      for (const vietato of ['CANARINO', '44.12', '11.65', '44,12', '11,65', 'abcdefg', '2026-', '18:07', 'Ale', 'Alessandro', '999']) {
        expect(testo, vietato).not.toContain(vietato);
      }
      expect(testo).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(testo).not.toMatch(/\b\d{1,2}:\d{2}\b/);
    }
    expect(p.sedute.length).toBeGreaterThan(0);
  });
  it('la seduta spia c\'è, ma solo con i campi ammessi (durata, PT, RIR, giorno della scheda)', () => {
    const p = proietta(d, ctx, 'tutto');
    expect(p.sedute[0]).toMatchObject({ n: 1, scheda: 2, settimana: 1, giorno: 'A', giornoDellaScheda: 2, durataMin: 64, pt: true });
    expect(p.sedute[0]?.esercizi[0]).toMatchObject({ id: 'hack-squat', rir: 1, ptEx: true });
    expect(p.sedute[1]).toMatchObject({ giorno: '?' });
    expect(p.sedute[1]?.esercizi.every((e) => e.rir === null)).toBe(true);
  });
});

describe('lista bianca (bp-4 §10.5)', () => {
  it('tipi: le chiavi ammesse e nessun\'altra', () => {
    expectTypeOf<keyof SedutaAnonima>().toEqualTypeOf<
      'n' | 'scheda' | 'settimana' | 'giorno' | 'giornoDellaScheda' | 'durataMin' | 'pt' | 'aderenzaPct' | 'esercizi' | 'rt'>();
    expectTypeOf<keyof EsercizioAnonimo>().toEqualTypeOf<
      'id' | 'nome' | 'target' | 'fatto' | 'esito' | 'rir' | 'ptEx' | 'maxRip' | 'e1rm'>();
    expectTypeOf<keyof RtAnonimo>().toEqualTypeOf<'nome' | 'target' | 'reps' | 'sec'>();
    expectTypeOf<keyof RegolaAnonima>().toEqualTypeOf<'nome' | 'regola' | 'stato' | 'target'>();
    expectTypeOf<keyof AndamentoAnonimo>().toEqualTypeOf<'nome' | 'unita' | 'doppio' | 'primo' | 'ultimo' | 'record'>();
    expectTypeOf<keyof VolumeAnonimo>().toEqualTypeOf<'muscolo' | 'dirette' | 'indirette' | 'zona' | 'lm' | 'verificato'>();
    expectTypeOf<keyof ProiezioneAnonima>().toEqualTypeOf<'ambito' | 'scheda' | 'regole' | 'sedute' | 'andamento' | 'segnali' | 'volume'>();
    expectTypeOf<keyof ProiezioneAnonima['scheda']>().toEqualTypeOf<
      'id' | 'nome' | 'obiettivo' | 'settimane' | 'sedute' | 'settimanaCorrente' | 'fuori'>();
  });
  it('a runtime ogni oggetto della proiezione ha solo chiavi ammesse', () => {
    const ss = storiaCompleta(24);
    const d = dominioSu(ss);
    const p = proietta(d, contestoA(d, '2026-11-20T18:00:00'), 'tutto');
    const solo = (o: object, ammesse: readonly string[]): void => {
      for (const k of Object.keys(o)) expect(ammesse, k).toContain(k);
    };
    solo(p, ['ambito', 'scheda', 'regole', 'sedute', 'andamento', 'segnali', 'volume']);
    solo(p.scheda, ['id', 'nome', 'obiettivo', 'settimane', 'sedute', 'settimanaCorrente', 'fuori']);
    for (const r of p.regole) solo(r, ['nome', 'regola', 'stato', 'target']);
    for (const s of p.sedute) {
      solo(s, ['n', 'scheda', 'settimana', 'giorno', 'giornoDellaScheda', 'durataMin', 'pt', 'aderenzaPct', 'esercizi', 'rt']);
      for (const e of s.esercizi) solo(e, ['id', 'nome', 'target', 'fatto', 'esito', 'rir', 'ptEx', 'maxRip', 'e1rm']);
      for (const r of s.rt) solo(r, ['nome', 'target', 'reps', 'sec']);
    }
    for (const a of p.andamento) solo(a, ['nome', 'unita', 'doppio', 'primo', 'ultimo', 'record']);
    for (const v of p.volume) solo(v, ['muscolo', 'dirette', 'indirette', 'zona', 'lm', 'verificato']);
    expect(p.segnali.every((x) => typeof x === 'string')).toBe(true);
    expect(p.sedute.some((s) => s.rt.length > 0)).toBe(true);
  });
});

describe('regole del trainer (bp-4 §10.2, C-17)', () => {
  const sc = scenarioA();
  const d = dominioSu(sc.sessioni);
  const ctx = contestoA(d, sc.ora);
  const p = proietta(d, ctx, 'scheda-corrente');
  const md = creaBriefing(p);
  const testo = (i: InfoProg | null): string => {
    if (!i) return '';
    return i.tipo === 'base' ? `Settimana ${i.settimana}: si parte dal carico base.`
      : `Settimana ${i.w}: max ${i.max} rip a ${i.kgTxt} kg → ${i.su ?? 'target invariato'}.`;
  };
  it('compaiono testuali, nell\'ordine della scheda', () => {
    expect(p.regole.map((r) => r.nome)).toEqual(['Hack squat', 'Stacchi rumeni con manubri', 'Dip assistiti']);
    for (const id of ['hack-squat', 'stacchi-rumeni', 'dip-assistiti']) {
      const def = d.cat.defById(id);
      expect(def?.regola).toBeTruthy();
      expect(md).toContain(def?.regola ?? '∅');
    }
  });
  it('stato = testo semplice da infoProg, senza HTML (scenario A, settimana 5)', () => {
    expect(ctx.settimana).toBe(5);
    // le stesse parole di statoProgTxt verificate sulla 1.0 (bp-4 §12.1), senza <br> e <b>
    expect(p.regole[0]?.stato).toBe('Settimana 4: max 9 rip a 17.5+17.5 kg → +2.5+2.5 kg.');
    expect(p.regole[2]?.stato).toBe('Settimana 4: max 9 rip a -35 kg → assistenza -30 kg, si riparte da 3×6.');
    for (const [i, id] of ['hack-squat', 'stacchi-rumeni', 'dip-assistiti'].entries()) expect(p.regole[i]?.stato).toBe(testo(infoProg(d, ctx, id)));
    expect(md).not.toMatch(/<\/?[a-z]+>/);
    expect(p.regole[0]?.target).toBe('3× 20+20 kg×6 · 20+20 kg×max');
    expect(md).toContain('· Target settimana 5: 3× 20+20 kg×6 · 20+20 kg×max');
  });
  it('senza sedute: si parte dal carico base', () => {
    const d0 = dominioSu([]);
    const c0 = contestoA(d0, '2026-10-13T18:00:00');
    expect(proietta(d0, c0, 'tutto').regole[0]?.stato).toBe('Settimana 1: si parte dal carico base.');
  });
  it('una scheda senza regole lo dice', () => {
    const d1 = dominioSu([]);
    const c1 = contestoA(d1, '2026-09-10T18:00:00');
    expect(c1.scheda.id).toBe(1);
    expect(creaBriefing(proietta(d1, c1, 'tutto'))).toContain('- Nessuna regola di progressione in questa scheda.');
  });
});

describe('ambiti e sedute', () => {
  const ss = storiaCompleta(24);
  const aperta = seduta({ id: 'aperta', data: '2026-11-19', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)] }, chiusa: false });
  const vuota = seduta({ id: 'vuota', data: '2026-11-18', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'stacchi-rumeni': [S(16, 6, false)] } });
  const d = dominioSu([...ss, aperta, vuota]);
  const ctx = contestoA(d, '2026-11-20T18:00:00');
  it('solo sedute chiuse con serie; scheda corrente = S2; 8 settimane = da oggi − 55; tutto = S1 + S2', () => {
    const chiuse = ss.length;
    expect(proietta(d, ctx, 'tutto').sedute).toHaveLength(chiuse);
    expect(proietta(d, ctx, 'scheda-corrente').sedute.every((s) => s.scheda === 2)).toBe(true);
    expect(proietta(d, ctx, 'scheda-corrente').sedute).toHaveLength(ss.filter((s) => s.scheda === 2).length);
    const dal = aggiungiGiorni(ctx.oggi, -55);
    const otto = ss.filter((s) => s.data >= dal && s.data <= ctx.oggi);
    expect(otto.length).toBeLessThan(ss.filter((s) => s.data >= dal).length);       // una seduta datata dopo oggi resta fuori
    expect(proietta(d, ctx, 'ultime-8-settimane').sedute).toHaveLength(otto.length);
    expect(proietta(d, ctx, 'tutto').sedute.map((s) => s.n)).toEqual(ss.map((_s, i) => i + 1));
  });
  it('tabella riassuntiva, dettaglio con target e fatto, RT con la durata in minuti e secondi', () => {
    const md = creaBriefing(proietta(d, ctx, 'tutto'));
    expect(md).toContain('| # | Scheda | Sett. | Giorno | Giorno scheda | Durata | Aderenza | PT |');
    expect(md).toContain('| 1 | 1 | 1 | A | 1 | 60′ | 100 % | no |');
    expect(md).toContain('| # | Esercizio | Target | Fatto | Esito | RIR | Max | 1RM |');
    expect(md).toContain('| 1 | Leg Press | 60 kg×12 · 70 kg×10 · 80 kg×8 | 60×12 · 70×10 · 80×8 | ✓ |  |  | 101,3 |');
    expect(md).toContain('| 2 | Push up con ginocchia a terra | 30 rip totali a tempo | 30 rip in 6′40″ | ✓ |  |  |  |');
    expect(md).toContain('(ambito: tutto lo storico)');
  });
  it('volume dalle serie dirette con i landmark (tono neutro, glutei da verificare)', () => {
    const md = creaBriefing(proietta(d, ctx, 'scheda-corrente'));
    expect(md).toContain('| Pettorali | 11 | MEV 4–6 · MAV 6–16 · MRV 16–24 → nella fascia adattiva |');
    expect(md).toMatch(/\| Bicipiti \| 6 \(\+[\d,]+ indirette, non contate da RP\) \| MEV 8–10 · MAV 14–20 · MRV 20–26 → sotto il minimo indicativo \|/);
    expect(md).toContain('| Glutei | 0 (+4 indirette, non contate da RP) | MEV 6–8 · MAV 8–24 · MRV 24–30 (da verificare) |');
  });
  it('volume a cavallo di due schede: conta tutta la settimana e il titolo dice che non segue l\'ambito', () => {
    const d0 = dominioSu([]);
    const v1 = sedutaCompleta(d0, 1, 'A', 6, '2026-10-08', { id: 'v1' }), v2 = sedutaCompleta(d0, 2, 'A', 1, '2026-10-13', { id: 'v2' });
    const md = (ss: Sessione[]): string => {
      const dd = dominioSu(ss);
      return creaBriefing(proietta(dd, contestoA(dd, '2026-10-14T18:00:00'), 'scheda-corrente'));
    };
    const quad = (t: string): number => Number(/^\| Quadricipiti \| (\d+)/m.exec(t)?.[1]);
    const entrambe = md([v1, v2]), solo2 = md([v2]);
    expect(entrambe).toContain('Sedute considerate: 1 (ambito: scheda corrente)');
    expect(entrambe).toContain('## Volume settimanale per muscolo (serie dirette, 7 giorni fino all\'ultima seduta, anche fuori ambito)');
    expect(entrambe).toContain('Contano tutte le sedute di quei 7 giorni, di qualunque scheda: il volume della settimana non segue l\'ambito.');
    expect(quad(solo2)).toBeGreaterThan(0);
    expect(quad(entrambe)).toBeGreaterThan(quad(solo2));                     // la seduta di S1 dell'8/10 conta
  });
  it('andamento: 1RM per lato/mano, assistenza col meno tipografico, secondi per il plank', () => {
    const p = proietta(d, ctx, 'tutto');
    const md = creaBriefing(p);
    expect(p.andamento.find((a) => a.nome === 'Plank')).toMatchObject({ unita: 'sec', record: null });
    expect(md).toMatch(/\| Hack squat \| 1RM stimato per lato \| [\d,]+ \| [\d,]+ \| [\d,]+\+[\d,]+ \|/);
    expect(md).toMatch(/\| Pull up assistiti \| assistenza \(meno è meglio\) \| −\d+ \| −\d+ \| −\d+ \|/);
  });
  it('nessuna seduta: il briefing lo dice', () => {
    const d0 = dominioSu([]);
    const md = creaBriefing(proietta(d0, contestoA(d0, '2026-11-20T18:00:00'), 'scheda-corrente'));
    expect(md).toContain('Nessuna seduta chiusa nell\'ambito scelto.');
    expect(md).toContain('Servono almeno due sedute con lo stesso esercizio.');
    expect(md).toContain('- Nessun segnale.');
  });
});

describe('segnali e periodo con S1 e S2 nello stesso ambito', () => {
  const SCARICO = 'Ultime 2 sedute sotto l\'80% a target → valuta una settimana di scarico';
  const d0 = dominioSu([]);
  // ultime due sedute di S1 (settimana 6) con una serie sola: aderenza sotto l'80 %
  const s1Basse = [
    seduta({ id: 'a1', data: '2026-10-06', settimana: 6, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } }),
    seduta({ id: 'a2', data: '2026-10-08', settimana: 6, giorno: 'B', scheda: 1, esercizi: { 'leg-curl': [S(20, 12)] } }),
  ];
  const s2Complete = [sedutaCompleta(d0, 2, 'A', 6, '2026-11-17', { id: 'b1' }), sedutaCompleta(d0, 2, 'B', 6, '2026-11-19', { id: 'b2' })];
  const s2Basse = [
    seduta({ id: 'b1', data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 3)] } }),
    seduta({ id: 'b2', data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'stacchi-rumeni': [S(16, 3)] } }),
  ];
  const briefing = (ss: Sessione[], ora: string, ambito: (typeof AMBITI)[number]): { p: ProiezioneAnonima; md: string } => {
    const d = dominioSu(ss);
    const p = proietta(d, contestoA(d, ora), ambito);
    return { p, md: creaBriefing(p) };
  };
  it('controllo: le due sedute basse di S1 danno il segnale quando S1 è la scheda del Contesto', () => {
    expect(briefing(s1Basse, '2026-10-09T18:00:00', 'scheda-corrente').p.segnali).toEqual([SCARICO]);
  });
  it('S2 complete dopo S1 basse: nessun segnale di scarico, né in 8 settimane (dal 3/10) né in tutto', () => {
    for (const ambito of ['ultime-8-settimane', 'tutto'] as const) {
      const { p, md } = briefing([...s1Basse, ...s2Complete], '2026-11-27T18:00:00', ambito);
      expect(p.sedute.map((s) => s.scheda)).toEqual([1, 1, 2, 2]);
      expect(p.segnali).toEqual([]);
      expect(md).not.toContain('scarico');
      expect(md).toContain('## Segnali sulla Scheda 2 (solo osservazioni, nessuna modifica automatica)\n- Nessun segnale.');
    }
  });
  it('entrambe le coppie basse: il segnale compare una volta sola', () => {
    const { p, md } = briefing([...s1Basse, ...s2Basse], '2026-11-27T18:00:00', 'tutto');
    expect(p.segnali).toEqual([SCARICO]);
    expect(md.split(SCARICO)).toHaveLength(2);
  });
  it('periodo: concluso dal 23/11, non ancora iniziata prima del 31/8, altrimenti la settimana in corso', () => {
    const dopo = briefing(s2Complete, '2026-11-27T18:00:00', 'tutto');
    expect(dopo.p.scheda).toMatchObject({ id: 2, settimanaCorrente: 6, fuori: 'dopo' });
    expect(dopo.md).toContain('- Scheda 2 · obiettivo: Primo approccio pull up · periodo concluso (resta la settimana 6 di 6) · 2 sedute a settimana');
    const prima = briefing([], '2026-08-20T18:00:00', 'tutto');
    expect(prima.p.scheda).toMatchObject({ id: 1, settimanaCorrente: 1, fuori: 'prima' });
    expect(prima.md).toContain(' · non ancora iniziata (per ora la settimana 1 di 6) · ');
    const durante = briefing(s2Complete, '2026-11-20T18:00:00', 'tutto');
    expect(durante.p.scheda.fuori).toBe('');
    expect(durante.md).toContain(' · settimana 6 di 6 · 2 sedute a settimana');
  });
});

describe('max e 1RM stimato per esercizio (bp-4 §10.1, §10.2)', () => {
  const d = dominioSu(storiaCompleta(24));
  const p = proietta(d, contestoA(d, '2026-11-20T18:00:00'), 'tutto');
  const s = p.sedute.find((x) => x.scheda === 2 && x.settimana === 1 && x.giorno === 'A');
  const sB = p.sedute.find((x) => x.scheda === 2 && x.settimana === 1 && x.giorno === 'B');
  it('serie a max e Epley migliore a un decimale; null per assistiti e corpo libero', () => {
    // 10+10 × 6 → 12; 10+10 × 8 (max) → 12,67: per lato, come il carico
    expect(s?.esercizi.find((e) => e.id === 'hack-squat')).toMatchObject({ maxRip: 8, e1rm: 12.7 });
    expect(s?.esercizi.find((e) => e.id === 'chin-up')).toMatchObject({ maxRip: null, e1rm: null });
    expect(sB?.esercizi.find((e) => e.id === 'dip-assistiti')).toMatchObject({ maxRip: 8, e1rm: null });
  });
  it('nel dettaglio come due colonne, con la virgola', () => {
    const md = creaBriefing(p);
    expect(md).toContain(`| ${String(s?.n)} | Hack squat | 3× 10+10 kg×6 · 10+10 kg×max | 3× 10+10×6 · 10+10×8 | ✓ |  | 8 | 12,7 |`);
    expect(md).toContain(`| ${String(sB?.n)} | Dip assistiti | 3× -35 kg×6 · -35 kg×max | 3× -35×6 · -35×8 | ✓ |  | 8 |  |`);
  });
});

describe('formato (bp-4 §10.3)', () => {
  it('determinismo: stessa proiezione, stessa stringa (snapshot)', () => {
    const sc = scenarioA();
    const d = dominioSu(sc.sessioni);
    const ctx = contestoA(d, sc.ora);
    const p = proietta(d, ctx, 'scheda-corrente');
    expect(proietta(d, ctx, 'scheda-corrente')).toEqual(p);
    expect(creaBriefing(p)).toBe(creaBriefing(p));
    expect(creaBriefing(p)).toMatchSnapshot();
  });
  it('`|` nelle celle diventa `\\|`, gli a capo spariscono', () => {
    const s3: SchedaDef = {
      id: 3, nome: 'Scheda 3', obiettivo: 'Prova', sedute: 2, inizio: '2026-11-23', fine: '2027-01-03', settimane: 6,
      riscaldamento: [], stretching: { min: 5, d: 'Allungamento' },
      giorni: [{ id: 'A', nome: 'Giorno A', esercizi: [
        { id: 'panca-x', n: 'Panca | inclinata', gruppo: 'petto', rec: 90, recTxt: '1:30', tipo: 'carico', w: [[[20, 8]]],
          regola: 'Prima riga\nseconda riga' },
      ] }],
    };
    const cat = creaCatalogo([scheda(1), scheda(2), s3], FIG, GUIDA);
    const s = seduta({ id: 'x', data: '2026-11-24', settimana: 1, giorno: 'A', scheda: 3, esercizi: { 'panca-x': [S(20, 8)] } });
    const d = dominioSu([s], cat);
    const md = creaBriefing(proietta(d, contestoA(d, '2026-11-24T18:00:00'), 'scheda-corrente'));
    expect(md).toContain('| 1 | Panca \\| inclinata | 20 kg×8 | 20×8 | ✓ |  |  | 25,3 |');
    expect(md).toContain('«Prima riga\nseconda riga»');                    // fuori dalle tabelle il testo resta com'è
  });
  // bp-4 §10.3 indica 20.000 caratteri con 40 sedute: con i campi di §10.1 (max e 1RM compresi) e 40 sedute in
  // dettaglio (300 righe) non ci si sta; misurati 21.291 (24) e 31.932 (40). Buco dichiarato al coordinatore.
  it('dimensione: 24 sedute complete sotto i 22.000 caratteri, 40 sotto i 33.000; al più 40 in dettaglio', () => {
    const conta = (n: number): string => {
      const d = dominioSu(storiaCompleta(n));
      return creaBriefing(proietta(d, contestoA(d, '2026-11-20T18:00:00'), 'tutto'));
    };
    expect(conta(24).length).toBeLessThan(22_000);
    expect(conta(40).length).toBeLessThan(33_000);
    const md = conta(44);
    expect(md).toContain('### Dettaglio delle sedute (le ultime 40)');
    expect(md).toContain('| 44 | 2 | ');
    expect(md).not.toMatch(/^\| 4 \| [A-Z]/m);                              // la seduta 4 resta solo nel riassunto
    expect(md).toMatch(/^\| 5 \| [A-Z]/m);
  });
  it('nome del file senza data', () => {
    const d = dominioSu([]);
    expect(nomeFileBriefing(contestoA(d, '2026-11-20T18:00:00'))).toBe('briefing-ironhorse-scheda2-sett6.md');
    expect(nomeFileBriefing(contestoA(d, '2026-09-01T18:00:00'))).toBe('briefing-ironhorse-scheda1-sett1.md');
  });
});
