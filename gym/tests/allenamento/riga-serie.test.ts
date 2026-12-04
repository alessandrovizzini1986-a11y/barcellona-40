// Riga della serie e card (P08; bp-3 §6, §14.1 «riga-serie.test.ts»; INV-076, 077, 080, 083, 225): niente <input>,
// aria-label completi, prefisso «A» per gli assistiti, niente colonna kg per il plank, esc() su tutto ciò che viene dai
// dati. Pure, in node.
import { describe, expect, it } from 'vitest';
import { FIG, catalogo } from '../../src/catalogo/catalogo.ts';
import type { EsercizioPiatto } from '../../src/types.ts';
import { cardEsercizio, listaHtml } from '../../src/ui/allenamento/card.ts';
import { costruisciModelloAllenamento, corrente, modelloCard, type ModelloCard } from '../../src/ui/allenamento/modello.ts';
import { badgeLive, etichettaKg, intestazioneColonne, rigaSerie, type ModelloRiga } from '../../src/ui/allenamento/riga-serie.ts';
import { ORA_S1, S, banco } from './aiuti.ts';

const b2 = banco(), bB = banco({ giorno: 'B' }), b1 = banco({ ora: ORA_S1 }), b1B = banco({ ora: ORA_S1, giorno: 'B' });
const ex = (b: ReturnType<typeof banco>, id: string): EsercizioPiatto => {
  const e = corrente(b.s).giorno?.esercizi.find((x) => x.id === id);
  if (!e) throw new Error('manca ' + id);
  return e;
};
const riga = (e: EsercizioPiatto, extra: Partial<ModelloRiga> = {}): ModelloRiga => ({
  ex: e, i: 1, kg: { valore: 22.5, origine: 'target' }, reps: { valore: 6, origine: 'target' }, fatta: false, pr: false,
  next: false, max: false, sola: false, ultimaReps: null, prec: null, live: null, ...extra,
});
const AMB = { plankInCorso: null, schermoSupportato: true, fig: FIG };

/** Token come li calcola axe-core 4.14.1 (label-content-name-mismatch, curateTokens): NFKD, via le parentesi, ogni
 *  carattere che non è lettera o cifra diventa spazio, parole di Intl.Segmenter. */
const tokenAxe = (s: string): string[] => {
  let t = s.normalize('NFKD').toLowerCase();
  for (let prima = ''; prima !== t;) { prima = t; t = t.replace(/\([^()]*\)/g, ''); }
  t = t.replace(/[^\p{L}\p{N}]/gu, ' ');
  return [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(t)].map((x) => x.segment.trim()).filter(Boolean);
};
/** isLabelContainedInName: i token del testo visibile stanno nel nome, contigui e nello stesso ordine. */
const contenutoNelNome = (nome: string, visibile: string): boolean => {
  const v = tokenAxe(visibile), n = tokenAxe(nome);
  return v.length === 0 || n.some((_, k) => v.every((w, j) => w === n[k + j]));
};
/** Ogni bottone-valore di un pezzo di HTML: [nome accessibile, testo visibile]. Il testo visibile unisce i nodi di testo
 *  senza spazi, come visibleVirtual di axe («<small>A</small>35» → «A35»). */
const bottoniValore = (h: string): [string, string][] =>
  [...h.matchAll(/<button class="val[^"]*"[^>]*aria-label="([^"]*)">(.*?)<\/button>/g)]
    .map((r): [string, string] => [r[1] ?? '', (r[2] ?? '').replace(/<[^>]*>/g, '')]);

describe('rigaSerie (bp-3 §6.1)', () => {
  it('bottoni-valore e ✓, mai un <input>; aria-label completi; valore proposto marcato', () => {
    const h = rigaSerie(riga(ex(b2, 'hack-squat'), { next: true }));
    expect(h).not.toMatch(/<input/i);
    expect(h).toContain('<div class="serie next" data-i="1" role="group" aria-labelledby="sr-hack-squat-1">');
    expect(h).toContain('<span class="n tnum" id="sr-hack-squat-1">2</span>');
    expect(h).toContain('<button class="val proposto" data-a="num" data-f="kg" aria-haspopup="dialog" aria-label="Serie 2, carico: 22,5 chili per lato, proposto. Modifica"><b class="tnum">22,5</b></button>');
    expect(h).toContain('<button class="val proposto" data-a="num" data-f="reps" aria-haspopup="dialog" aria-label="Serie 2, ripetizioni: 6, proposto. Modifica"><b class="tnum">6</b></button>');
    expect(h).toContain('<button class="ck" data-a="ck" aria-pressed="false" aria-label="Serie 2 fatta">✓</button>');
  });

  it('prefisso dell\'id per la modalità trainer: niente id doppi con la lista dietro', () => {
    const h = rigaSerie({ ...riga(ex(b2, 'hack-squat')), prefissoId: 'fx-' });
    expect(h).toContain('role="group" aria-labelledby="fx-sr-hack-squat-1">');
    expect(h).toContain('<span class="n tnum" id="fx-sr-hack-squat-1">2</span>');
  });

  it('valore scritto senza «proposto»; classi fatta, pr, in-modifica', () => {
    const h = rigaSerie(riga(ex(b2, 'leg-curl-mono'), { kg: { valore: 25, origine: 'scritto' }, reps: { valore: 8, origine: 'scritto' },
      fatta: true, pr: true, inModifica: true }));
    expect(h).toContain('class="serie fatta pr in-modifica"');
    expect(h).toContain('<button class="val" data-a="num" data-f="kg" aria-haspopup="dialog" aria-label="Serie 2, carico: 25 chili per gamba. Modifica">');
    expect(h).toContain('aria-pressed="true"');
  });

  it('assistiti: valore assoluto col prefisso «A 35», «A 35 chili di assistenza»; zavorra col «+» (bp-3 §6.1)', () => {
    const e = ex(bB, 'dip-assistiti');
    const h = rigaSerie(riga(e, { kg: { valore: -35, origine: 'scritto' } }));
    expect(h).toContain('aria-label="Serie 2, carico: A 35 chili di assistenza. Modifica"><b class="tnum"><small class="pre">A </small>35</b>');
    expect(rigaSerie(riga(e, { kg: { valore: -32.5, origine: 'target' } })))
      .toContain('aria-label="Serie 2, carico: A 32,5 chili di assistenza, proposto. Modifica"><b class="tnum"><small class="pre">A </small>32,5</b>');
    expect(rigaSerie(riga(e, { kg: { valore: 10, origine: 'scritto' } })))
      .toContain('aria-label="Serie 2, carico: 10 chili di zavorra. Modifica"><b class="tnum"><small class="pre">+ </small>10</b>');
  });

  it('plank (tempo): niente colonna kg, «Secondi», «sec» se vuoto (INV-083)', () => {
    const e = ex(b1, 'plank');
    const h = rigaSerie(riga(e, { kg: { valore: 0, origine: 'target' }, reps: { valore: null, origine: 'vuoto' } }));
    expect(h).not.toContain('data-f="kg"');
    expect(h).toContain('class="serie tempo"');
    expect(h).toContain('aria-label="Serie 2, sec: vuoto. Modifica"><b class="tnum">sec</b>');
    expect(intestazioneColonne(e)).toBe('<div class="sethead tempo"><span>#</span><span>Secondi</span><span>Fatta</span></div>');
  });

  it('serie MAX: etichetta MAX, «max (9)» con l\'ultima volta, «max» senza (r.2316)', () => {
    const e = ex(b2, 'hack-squat');
    const vuoto = { valore: null, origine: 'vuoto' } as const;
    const h = rigaSerie(riga(e, { i: 3, max: true, reps: vuoto, ultimaReps: 9 }));
    expect(h).toContain('class="serie maxset"');
    expect(h).toContain('4<i class="mx">MAX</i>');
    expect(h).toContain('aria-label="Serie 4, ripetizioni: max, la volta scorsa 9. Modifica"><b class="tnum">max (9)</b>');
    expect(rigaSerie(riga(e, { i: 3, max: true, reps: vuoto }))).toContain('aria-label="Serie 4, ripetizioni: max. Modifica"><b class="tnum">max</b>');
  });

  it('WCAG 2.5.3: col valore vuoto il nome accessibile contiene la parola visibile (kg, rip, sec, max)', () => {
    const e = ex(b2, 'hack-squat');
    const vuoto = { valore: null, origine: 'vuoto' } as const;
    const h = rigaSerie(riga(e, { kg: vuoto, reps: vuoto }));
    expect(h).toContain('aria-label="Serie 2, carico in kg: vuoto. Modifica"><b class="tnum">kg</b>');
    expect(h).toContain('aria-label="Serie 2, rip: vuoto. Modifica"><b class="tnum">rip</b>');
    // ogni bottone-valore vuoto: le parole visibili (senza la parte fra parentesi) stanno nel nome, come le cerca axe
    const casi = [h, rigaSerie(riga(ex(b1, 'plank'), { reps: vuoto })), rigaSerie(riga(e, { i: 3, max: true, reps: vuoto, ultimaReps: 9 }))];
    const coppie = casi.flatMap((x) => [...x.matchAll(/aria-label="([^"]*)"><b class="tnum">([^<]*)<\/b>/g)].map((r): [string, string] => [r[1] ?? '', r[2] ?? '']));
    expect(coppie.map(([, testo]) => testo)).toEqual(['kg', 'rip', 'sec', '22,5', 'max (9)']);
    for (const [nome, testo] of coppie) expect(nome.toLowerCase()).toContain(testo.replace(/\s*\([^)]*\)/, '').toLowerCase());
  });

  it('WCAG 2.5.3 coi token di axe: ogni bottone-valore, anche con il prefisso «A»/«+», a tempo, MAX e vuoto', () => {
    const hs = ex(b2, 'hack-squat'), dip = ex(bB, 'dip-assistiti'), plank = ex(b1, 'plank');
    const vuoto = { valore: null, origine: 'vuoto' } as const;
    const casi = [
      rigaSerie(riga(dip, { kg: { valore: -35, origine: 'scritto' } })),
      rigaSerie(riga(dip, { kg: { valore: -32.5, origine: 'target' } })),
      rigaSerie(riga(dip, { kg: { valore: 0, origine: 'ultima' } })),
      rigaSerie(riga(dip, { kg: { valore: 10, origine: 'scritto' } })),
      rigaSerie(riga(dip, { kg: vuoto, reps: vuoto })),
      rigaSerie(riga(dip, { i: 2, max: true, kg: { valore: -35, origine: 'target' }, reps: vuoto, ultimaReps: 7 })),
      rigaSerie(riga(hs)),
      rigaSerie(riga(hs, { kg: vuoto, reps: vuoto })),
      rigaSerie(riga(hs, { i: 3, max: true, reps: vuoto, ultimaReps: 9 })),
      rigaSerie(riga(hs, { i: 3, max: true, reps: vuoto })),
      rigaSerie(riga(plank, { reps: { valore: 35, origine: 'target' } })),
      rigaSerie(riga(plank, { reps: vuoto })),
      rigaSerie({ ...riga(dip, { kg: { valore: -35, origine: 'scritto' } }), prefissoId: 'fx-' }),
    ];
    const coppie = casi.flatMap(bottoniValore);
    expect(coppie).toHaveLength(24);
    expect(coppie.filter(([nome, testo]) => !contenutoNelNome(nome, testo))).toEqual([]);
  });

  it('corpo libero / elastico: cella di sola lettura col testo del corpo, escapato', () => {
    const e = ex(b2, 'chin-up');
    expect(rigaSerie(riga(e))).toContain('<div class="fld ro"><span>Elastico arancione + giallo</span></div>');
    const cattivo = { ...e, id: 'x"y', corpo: '<img src=x onerror=alert(1)>' };
    const h = rigaSerie(riga(cattivo));
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(h).not.toContain('<img');
    expect(h).toContain('id="sr-x&quot;y-1"');
  });

  it('la volta scorsa con la freccia e il Live PR sulla seconda linea (bp-4 §9.1, §9.3)', () => {
    const e = ex(b2, 'leg-curl-mono');
    const h = rigaSerie(riga(e, {
      i: 0, kg: { valore: 22.5, origine: 'scritto' },
      prec: { testo: 'prima 15 × 12', dKg: 7.5, dRip: -6, segno: 'su' },
      live: { carico: true, e1rm: false, rip: false, e1rmNuovo: null, e1rmRecord: null, deltaKg: 2.5 },
    }));
    // il testo visibile è aria-hidden, la forma parlata (senza serie: il testo con le parole intere) è nascosta alla vista
    expect(h).toContain('<div class="sotto"><span class="prec su"><span data-testid="prec-leg-curl-mono-0" aria-hidden="true">prima 15 × 12 <i>▲</i></span>' +
      '<span class="parlato">la volta scorsa 15 × 12</span></span><span class="livepr" data-testid="live-pr">PR</span></div>');
    // a serie fatta il Live PR non serve più (c'è la classe pr)
    expect(rigaSerie(riga(e, { fatta: true, live: { carico: true, e1rm: false, rip: false, e1rmNuovo: null, e1rmRecord: null, deltaKg: 1 } })))
      .not.toContain('live-pr');
  });

  it('forma parlata della volta scorsa (bp-4 §9.1): chili per lato, assistenza, corpo libero, tempo, MAX', () => {
    const parlato = (e: EsercizioPiatto, precSerie: ReturnType<typeof S>, extra: Partial<ModelloRiga> = {}): string | undefined =>
      /<span class="parlato">([^<]*)<\/span>/.exec(rigaSerie(riga(e, {
        prec: { testo: 'prima x', dKg: null, dRip: null, segno: null }, precSerie, ...extra,
      })))?.[1];
    expect(parlato(ex(b2, 'hack-squat'), S(17.5, 10))).toBe('la volta scorsa 17,5 chili per lato per 10');
    expect(parlato(ex(b2, 'leg-curl-mono'), S(15, 12))).toBe('la volta scorsa 15 chili per gamba per 12');
    expect(parlato(ex(bB, 'dip-assistiti'), S(-35, 8))).toBe('la volta scorsa 35 chili di assistenza per 8');
    expect(parlato(ex(b2, 'chin-up'), S(null, 6))).toBe('la volta scorsa 6 ripetizioni');
    expect(parlato(ex(b1, 'plank'), S(0, 35))).toBe('la volta scorsa 35 secondi');
    expect(parlato(ex(b2, 'hack-squat'), S(20, 9), { max: true })).toBe('la volta scorsa al massimo 9');
  });

  it('badge unico: carico > rip > 1RM stimato (bp-4 §9.3)', () => {
    const l = { carico: false, e1rm: false, rip: false, e1rmNuovo: 24.2, e1rmRecord: 23, deltaKg: null };
    expect(badgeLive(null)).toBeNull();
    expect(badgeLive(l)).toBeNull();
    expect(badgeLive({ ...l, e1rm: true })).toBe('PR 1RM 24,2');
    expect(badgeLive({ ...l, e1rm: true, rip: true })).toBe('PR RIP');
    expect(badgeLive({ ...l, e1rm: true, rip: true, carico: true })).toBe('PR');
  });

  it('sola lettura: nessun bottone; il ✓ è un\'immagine col suo nome (un span generico non può averlo)', () => {
    const h = rigaSerie(riga(ex(b2, 'hack-squat'), { sola: true, fatta: true }));
    expect(h).not.toContain('<button');
    expect(h).not.toContain('data-a=');
    expect(h).toContain('<span class="ck" role="img" aria-label="Serie 2 fatta">✓</span>');
  });
});

describe('intestazione delle colonne (INV-077)', () => {
  it('Attrezzo, Assist. kg, Kg per lato|mano, Kg per gamba|braccio, Kg a mano, Carico kg', () => {
    expect(etichettaKg(ex(b2, 'chin-up'))).toBe('Attrezzo');
    expect(etichettaKg(ex(bB, 'dip-assistiti'))).toBe('Assist. kg');
    expect(etichettaKg(ex(b2, 'hack-squat'))).toBe('Kg per lato');
    expect(etichettaKg(ex(b2, 'distensioni-manubri'))).toBe('Kg per mano');
    expect(etichettaKg(ex(b2, 'leg-curl-mono'))).toBe('Kg per gamba');
    expect(etichettaKg(ex(bB, 'lat-monobraccio'))).toBe('Kg per braccio');
    expect(etichettaKg(ex(b1B, 'curl-manubri'))).toBe('Kg a mano');
    expect(etichettaKg(ex(b1, 'leg-press'))).toBe('Carico kg');
    expect(intestazioneColonne(ex(b2, 'hack-squat'))).toBe('<div class="sethead"><span>#</span><span>Kg per lato</span><span>Ripetizioni</span><span>Fatta</span></div>');
  });
});

describe('card (INV-076, INV-081, INV-126)', () => {
  const m = costruisciModelloAllenamento(b2.s);
  const hs = m.card[0] as ModelloCard;

  it('intestazione: mini-anello, titolo, riga target, attrezzo, modo, 🔍 e pittogramma', () => {
    const h = cardEsercizio(hs, AMB);
    expect(h).toMatch(/^<article class="card ex active" data-ex="hack-squat" style="--exc:var\(--c\d\)">/);
    expect(h).toContain('<div class="head" data-a="testa">');
    expect(h).toContain('<i>0/4</i>');
    expect(h).toContain('<div class="tgt tnum">4 serie · rec 2&#39;–3&#39; · Gambe</div>');
    expect(h).toContain('<button class="focusbtn" data-a="focus" data-ex="hack-squat" aria-label="Modalità trainer">🔍</button>');
    expect(h).toContain('<button class="figbtn" data-a="come" data-ex="hack-squat" aria-label="Come si fa"><svg class="fig "');
    expect(h).toContain('<div class="tgline">Target settimana 6 · 3× 10+10 kg×6 · 10+10 kg×max</div>');
    expect(h).toContain('<b>📈 Regola del trainer</b>');
    expect(h.match(/class="serie/g)).toHaveLength(4);
    expect(h).not.toMatch(/<input/i);
  });

  it('il nome passa da esc() (INV-225)', () => {
    const cattivo: ModelloCard = { ...hs, ex: { ...hs.ex, nome: '<img src=x onerror=alert(1)>' } };
    const h = cardEsercizio(cattivo, AMB);
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(h).not.toContain('<img src=x');
  });

  it('card chiusa: sommario, chevron, nessuna riga (§4.6)', () => {
    const h = cardEsercizio(m.card[1] as ModelloCard, AMB);
    expect(h).toContain('class="card ex chiuso"');
    expect(h).toContain('<span class="chev" aria-hidden="true"></span>');
    expect(h).not.toContain('class="serie');
  });

  it('plank: «▶ Avvia serie 1 · 35"» con la nota; «■ Ferma il plank» se è in corso; schermo acceso solo dove c\'è', () => {
    const mp = costruisciModelloAllenamento(b1.s);
    const p = mp.card.find((c) => c.ex.id === 'plank') as ModelloCard;
    const aperta = { ...p, aperto: true, righe: [] };
    expect(cardEsercizio(aperta, AMB)).toContain('<div class="plankrow"><button class="btn pri" data-a="plank">▶ Avvia serie 1 · 35"</button>' +
      '<span class="muted">Parte il countdown: a fine tempo vibra e segna la serie da sola. Lo schermo resta acceso.</span></div>');
    expect(cardEsercizio(aperta, { ...AMB, plankInCorso: 'plank', schermoSupportato: false })).toContain('>■ Ferma il plank</button>' +
      '<span class="muted">Parte il countdown: a fine tempo vibra e segna la serie da sola.</span>');
  });

  it('side plank a lati alternati: «1 SX», «1 DX», aria «Lato destro 1», bottone «▶ Avvia destro 1» (04/12)', () => {
    const mp = costruisciModelloAllenamento(b1.s);
    const p = mp.card.find((c) => c.ex.id === 'plank') as ModelloCard;
    const sx = rigaSerie(riga(p.ex, { i: 0, lato: 'sx', reps: { valore: 20, origine: 'target' } }));
    const dx = rigaSerie(riga(p.ex, { i: 1, lato: 'dx', reps: { valore: 20, origine: 'target' } }));
    expect(sx).toContain('>1<i class="mx lato">SX</i></span>');
    expect(dx).toContain('>1<i class="mx lato">DX</i></span>');
    expect(dx).toContain('aria-label="Lato destro 1, secondi: 20, proposto. Modifica"');
    expect(dx).toContain('aria-label="Lato destro 1 fatta"');
    const aperta = { ...p, aperto: true, righe: [], plank: { idx: 3, sec: 20 }, lati: true as const };
    expect(cardEsercizio(aperta, AMB)).toContain('data-a="plank">▶ Avvia destro 2 · 20"</button>');
    // senza lati resta tutto come prima
    expect(rigaSerie(riga(p.ex, { i: 1 }))).toContain('>2</span>');
  });

  it('Scheda 3 vera, giorno B: il side plank ha 6 righe SX/DX alternate e parte da «sinistro 1»', () => {
    const b3 = banco({ cat: catalogo, ora: '2026-12-04T18:00:00', giorno: 'B' });
    const m3 = costruisciModelloAllenamento(b3.s);
    const c = m3.card.find((x) => x.ex.id === 'side-plank') as ModelloCard;
    expect(c.ex.serie).toBe(6);
    expect(c.plank).toEqual({ idx: 0, sec: 20 });
    expect(c.target).toBe('3 × 20" per lato');
    const h = cardEsercizio({ ...c, aperto: true, righe: [] }, AMB);
    expect(h).toContain('▶ Avvia sinistro 1 · 20"');
    expect(h).toContain('3 serie per lato · rec 30&quot; fra un lato e l&#39;altro · Core');
    expect(c.sommario).toBe('3 × 20" per lato');
    const g = corrente(b3.s).giorno;
    const aperta = g ? modelloCard(b3.s, corrente(b3.s), g, c.ex, { attivo: null, aperto: true }) : null;
    expect(aperta?.righe.map((r) => r.lato)).toEqual(['sx', 'dx', 'sx', 'dx', 'sx', 'dx']);
  });

  it('RT: «30 ripetizioni totali», cronometro, «▶ Parti», campo «RT fatte», «■ Chiudi e salva» (INV-130)', () => {
    const mr = costruisciModelloAllenamento(b1B.s);
    const h = listaHtml(mr.card, AMB);
    expect(h).toContain('<article class="card ex rtbox" data-ex="push-up-ginocchia"');
    expect(h).toContain('<div class="big"><b class="tnum">30</b><span>ripetizioni totali</span></div>');
    expect(h).toContain('data-crono="push-up-ginocchia">0:00</div>');
    expect(h).toContain('<button class="btn pri grow" data-a="rtplay">▶ Parti</button>');
    expect(h).toContain('data-a="rtnum" data-f="reps" aria-haspopup="dialog" aria-label="RT fatte: vuoto. Modifica"><b class="tnum">RT fatte</b>');
    expect(h).toContain('<button class="btn grow" data-a="rtchiudi">■ Chiudi e salva</button>');
  });
});
