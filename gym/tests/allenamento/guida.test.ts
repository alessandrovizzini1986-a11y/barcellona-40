// «Una serie alla volta» (IronHorse 3): gli stati della guida, dal modello, compresi riscaldamento, avvicinamento,
// «Quante ne avevi ancora?», nota e stretching, sempre con il modello e le azioni dell'elenco. Scheda 3, giorno A,
// settimana 6 (vertical leg press 5 × 150 kg × 6, rampa consigliata 75 · 105 · 127,5); dati sintetici.
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { azioni, segnaDaBlocco, spuntaSerie } from '../../src/ui/allenamento/azioni.ts';
import { guidaHtml, modelloGuida, type ModelloGuida } from '../../src/ui/allenamento/guida.ts';
import { rampeManuali } from '../../src/ui/allenamento/modello.ts';
import { ORA_S2, S, aperta, banco, ms, scheda, tutteFatte, type Banco } from './aiuti.ts';

const ORA = '2026-12-28T18:00:00', LP = 'vertical-leg-press';
const lp = (n: number) => ({ [LP]: Array.from({ length: n }, () => S(150, 6)) });
/** La guida sulla seduta di oggi appena iniziata, con ciò che il caso aggiunge. */
const guida = (extra: Partial<Sessione> = {}): Banco => banco({
  cat: catalogo, ora: ORA, giorno: 'A',
  sessioni: [aperta({ data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 6, esercizi: {}, inizio: ms(ORA), id: 'oggi', ...extra })],
});
function modello(b: Banco, warmSaltato: string | null = null): ModelloGuida {
  const m = modelloGuida(b.s, warmSaltato);
  if (!m) throw new Error('nessuna guida');
  return m;
}
const html = (b: Banco, warmSaltato: string | null = null): string => guidaHtml(modello(b, warmSaltato), b.ora.adesso);
const passa = (b: Banco, sec: number): void => { b.ora.adesso += sec * 1000; };
const creaBancoA = (): Banco => banco({ cat: catalogo, ora: ORA, giorno: 'A' });

describe('riscaldamento: prima della prima serie, un passo alla volta, mai obbligatorio', () => {
  it('la guida comincia dal primo passo da fare; l\'arrivo conta i minuti che restano', () => {
    const b = guida(), m = modello(b);
    expect(m).toMatchObject({ stato: 'riscaldamento', timer: null, warm: { i: 0, n: 2, nome: 'Aerobico', min: 8 } });
    // 8′ + 7′ di riscaldamento, più l'avvicinamento che viene subito dopo: 3 passi da 60″ e i 120″ di recupero della leg press
    expect((m.arrivo ?? 0) - (m.percorso?.arrivo ?? 0)).toBe((15 + 5) * 60_000);
    const h = html(b);
    expect(h).toContain('<p class="gd-eyebrow">Riscaldamento · 1 di 2</p><p class="gd-nome">Aerobico</p>');
    expect(h).toContain('data-a="gd-warm-via">Avvia 8′</button>');
    expect(h).toContain('data-a="gd-warm">Già fatto</button>');
    expect(h).toContain('data-a="gd-warm-salta">Salta il riscaldamento</button>');
    expect(h).toContain('data-a="gd-nota">Nota</button><button type="button" data-a="gd-elenco">Elenco</button>');
  });
  it('col suo timer: anello ambra col nome del passo e «Fatto»; a tempo scaduto tocca al passo dopo', async () => {
    const b = guida();
    await azioni.warm(b.s, 0);
    await azioni.warmGo(b.s, 0);
    const m = modello(b);
    expect(m).toMatchObject({ stato: 'riscaldamento', timer: { tot: 480 }, warm: { i: 0, nome: 'Aerobico' } });
    expect((m.arrivo ?? 0) - (m.percorso?.arrivo ?? 0)).toBe((8 + 7 + 5) * 60_000);
    const h = html(b);
    expect(h).toContain('<p class="gd-eyebrow">Riscaldamento · 1 di 2</p><p class="gd-grande gd-conto tnum" data-z="gd-conto">8:00</p><p class="gd-poi">Aerobico</p>');
    expect(h).toContain('class="gd-via gd-quieta" data-a="gd-pronto">Fatto</button>');
    expect(h).not.toContain('gd-meno');
    passa(b, 480);
    expect(modello(b)).toMatchObject({ stato: 'riscaldamento', timer: null, warm: { i: 1, nome: 'Mobilità', min: 7 } });
  });
  it('tutti i passi fatti, o «Salta il riscaldamento» per questa seduta: si passa oltre', async () => {
    const b = guida();
    expect(modello(b, 'oggi').stato).toBe('rampa');
    expect(modello(b, 'un\'altra seduta').stato).toBe('riscaldamento');
    await azioni.warm(b.s, 0);
    await azioni.warm(b.s, 1);
    expect(modello(b)).toMatchObject({ stato: 'rampa', warm: null });
    expect((modello(b).arrivo ?? 0) - (modello(b).percorso?.arrivo ?? 0)).toBe(5 * 60_000);   // resta l'avvicinamento
  });
  it('l\'arrivo conta l\'avvicinamento che la guida propone prima della prima serie, e solo quello', async () => {
    const b = guida(), oltre = (): number => (modello(b, 'oggi').arrivo ?? 0) - (modello(b, 'oggi').percorso?.arrivo ?? 0);
    expect(oltre()).toBe((3 * 60 + 120) * 1000);
    await azioni.rampaSpunta(b.s, LP, 0);                           // un passo fatto: ne restano due
    passa(b, 60);
    expect(oltre()).toBe((2 * 60 + 120) * 1000);
    rampeManuali(b.s.ui).set(LP, false);                            // «Salta l'avvicinamento»: l'arrivo si accorcia
    expect(oltre()).toBe(0);
    // a seduta cominciata l'avvicinamento degli esercizi dopo è già nel ritmo delle sedute passate: non si aggiunge
    const tutti = tutteFatte(creaBancoA().dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const m = modello(guida({ esercizi: { ...tutti, 'push-down-mono': [] } }));
    expect(m).toMatchObject({ stato: 'rampa', p: { exId: 'push-down-mono', idx: 0 }, rampa: { k: 0, n: 2 } });
    expect(m.arrivo).toBe(m.percorso?.arrivo);
  });
  it('a seduta cominciata (una serie, o un passo di avvicinamento) non si propone più', () => {
    expect(modello(guida({ esercizi: lp(1) }))).toMatchObject({ stato: 'serie', warm: null, p: { exId: LP, idx: 1 } });
    expect(modello(guida({ rampa: { [LP]: [{ kg: 75, rip: 6, fatta: true }] } }))).toMatchObject({ stato: 'rampa', warm: null, rampa: { k: 1 } });
  });
});

describe('avvicinamento: la rampa dell\'elenco, un passo alla volta', () => {
  it('dove è consigliata e non fatta: il passo col suo carico, dichiarato, «Fatta» e «Salta l\'avvicinamento»', () => {
    const b = guida();
    expect(modello(b, 'oggi')).toMatchObject({ stato: 'rampa', rampa: { k: 0, n: 3, kg: 75, rip: 6 }, p: { exId: LP, idx: 0 } });
    const h = html(b, 'oggi');
    expect(h).toContain('<p class="gd-eyebrow">Avvicinamento · 1 di 3</p><p class="gd-nome">Vertical leg press</p><p class="gd-quale">prima di 150 kg × 6</p>');
    expect(h).toContain('<p class="gd-grande tnum">75<small>kg</small></p><p class="gd-per tnum">× 6 <span>ripetizioni</span></p>');
    expect(h).toContain('non conta nel volume né nei record');
    expect(h).toContain('data-a="gd-rampa">Fatta</button>');
    expect(h).toContain('data-a="gd-rampa-salta">Salta l\'avvicinamento</button><button type="button" class="gd-lieve" data-a="gd-salta">Salta questo esercizio</button>');
    expect(h).not.toContain('data-a="gd-kg"');
  });
  it('«Fatta» è rampaSpunta: un minuto di recupero che annuncia il passo dopo; dopo l\'ultimo, la serie vera', async () => {
    const b = guida();
    await azioni.rampaSpunta(b.s, LP, 0);
    expect(modello(b, 'oggi')).toMatchObject({ stato: 'recupero', timer: { tot: 60 }, poi: '105 kg × 4, avvicinamento 2 di 3', rir: [] });
    passa(b, 60);
    expect(modello(b, 'oggi')).toMatchObject({ stato: 'rampa', rampa: { k: 1, kg: 105, rip: 4 } });
    await azioni.rampaSpunta(b.s, LP, 1);
    await azioni.rampaSpunta(b.s, LP, 2);
    expect(modello(b, 'oggi')).toMatchObject({ stato: 'recupero', timer: { tot: 120 }, poi: '150 kg × 6', rampa: null });
    passa(b, 120);
    expect(modello(b, 'oggi')).toMatchObject({ stato: 'serie', p: { exId: LP, idx: 0, kg: 150 } });
    expect(b.stato.sessioni[0]?.esercizi[LP]?.some((x) => x.fatta) ?? false).toBe(false);          // la rampa non è una serie
  });
  it('saltarla è chiuderla come nell\'elenco (la stessa scelta); dopo la prima serie non c\'è più', () => {
    const b = guida();
    rampeManuali(b.s.ui).set(LP, false);
    expect(modello(b, 'oggi')).toMatchObject({ stato: 'serie', rampa: null });
    expect(modello(guida({ esercizi: lp(1) })).rampa).toBeNull();
  });
});

describe('«Quante ne avevi ancora?» dopo l\'ultima serie di ogni esercizio per cui la chiede l\'elenco', () => {
  it('l\'ultima serie di un esercizio a carico: la domanda sotto l\'anello, con la risposta data', async () => {
    const b = guida({ esercizi: { [LP]: [...(lp(4)[LP] ?? []), S(null, null, false)] } });
    await spuntaSerie(b.s, LP, 4);
    expect(modello(b)).toMatchObject({ stato: 'recupero', timer: { tot: 120 }, rir: [{ exId: LP, nome: 'Vertical leg press', v: null }] });
    expect(html(b)).toContain('<p>Quante ne avevi ancora?<span>nell\'ultima serie · 0 = cedimento</span></p>');
    expect(modello(b).poi).toMatch(/^si cambia: Chin up/);
    expect(html(b)).toContain('role="group" aria-label="Quante ne avevi ancora?"');
    expect(html(b).match(/data-a="gd-rir" data-v="\d" aria-pressed="false"/g)).toHaveLength(4);
    await azioni.rir(b.s, LP, 2);
    expect(modello(b).rir).toEqual([{ exId: LP, nome: 'Vertical leg press', v: 2 }]);
    expect(html(b)).toContain('data-ex="' + LP + '" data-a="gd-rir" data-v="2" aria-pressed="true">2</button>');
    expect(html(b)).toContain('data-a="gd-pronto">Sono pronto</button>');
    passa(b, 120);
    expect(modello(b)).toMatchObject({ stato: 'serie', rir: [] });                                    // non blocca: si va avanti
  });
  it('fra una serie e l\'altra dello stesso esercizio non si chiede', async () => {
    const b = guida({ esercizi: lp(1) });
    await spuntaSerie(b.s, LP, 1);
    expect(modello(b)).toMatchObject({ stato: 'recupero', rir: [], poi: '170 kg × 6' });         // la terza serie sale
    expect(html(b)).not.toContain('gd-rir');
  });
  it('dopo il cronometro (AMRAP, EMOM) non c\'è recupero: la domanda sta sotto l\'esercizio dopo, col nome, finché non lo si comincia', async () => {
    const AMRAP = 'chin-up-fronte-amrap', b = guida({ esercizi: lp(5) });
    await segnaDaBlocco(b.s, 'A', AMRAP, 0, 14);                     // come il cronometro a tempo scaduto: nessun timer
    expect(modello(b)).toMatchObject({ p: { exId: AMRAP, idx: 1 }, rir: [] });                            // in settimana 6 gli AMRAP sono due
    await segnaDaBlocco(b.s, 'A', AMRAP, 1, 12);
    const m = modello(b);
    expect(m).toMatchObject({ timer: null, p: { exId: 'hyperextension', idx: 0 }, rir: [{ exId: AMRAP, v: null }] });
    expect(html(b)).toContain('<p>Quante ne avevi ancora?<span>Chin up alla fronte (AMRAP) · 0 = cedimento</span></p>');
    expect(html(b)).toContain('data-a="' + (m.stato === 'rampa' ? 'gd-rampa' : 'gd-fatta') + '"');           // sulla schermata di lavoro, che resta com\'è
    await azioni.rir(b.s, AMRAP, 1);
    expect(modello(b).rir).toEqual([{ exId: AMRAP, nome: 'Chin up alla fronte (AMRAP)', v: 1 }]);
    await spuntaSerie(b.s, 'hyperextension', 0);
    expect(modello(b)).toMatchObject({ stato: 'recupero', rir: [] });
    passa(b, 600);
    expect(modello(b)).toMatchObject({ stato: 'serie', p: { idx: 1 }, rir: [] });
  });
  it('l\'ultimo esercizio del giorno: nessun recupero, la domanda è nella fine, prima dello stretching', async () => {
    const ULTIMO = 'push-down-mono', tutti = tutteFatte(creaBancoA().dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const b = guida({ esercizi: { ...tutti, [ULTIMO]: [...(tutti[ULTIMO] ?? []).slice(0, -1), S(10, 12, false)] } });
    expect(modello(b)).toMatchObject({ stato: 'serie', p: { exId: ULTIMO }, rir: [] });
    await spuntaSerie(b.s, ULTIMO, (tutti[ULTIMO]?.length ?? 1) - 1);
    expect(modello(b)).toMatchObject({ stato: 'fine', timer: null, rir: [{ exId: ULTIMO, v: null }] });
    const h = html(b);
    // nella fine non c'è più il nome dell'esercizio sullo schermo: la domanda dice sempre di chi parla
    expect(h).toContain('<p>Quante ne avevi ancora?<span>Push down monobraccio al cavo · 0 = cedimento</span></p>');
    expect(h.indexOf('gd-rir')).toBeGreaterThan(h.indexOf('gd-piede'));
    expect(h.indexOf('gd-rir')).toBeLessThan(h.indexOf('gd-stretch-via'));
    await azioni.rir(b.s, ULTIMO, 0);
    expect(html(b)).toContain('data-ex="' + ULTIMO + '" data-a="gd-rir" data-v="0" aria-pressed="true">0</button>');
  });
  it('un esercizio saltato, ripreso e finito per ultimo: nella fine la domanda è la sua (l\'ultimo finito nel tempo), non dell\'ultimo in elenco', async () => {
    const ULTIMO = 'push-down-mono', tutti = tutteFatte(creaBancoA().dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const b = guida({ esercizi: { ...tutti, [LP]: [...(lp(4)[LP] ?? []), S(150, 6, false)] }, rir: { [ULTIMO]: 2 } });
    await spuntaSerie(b.s, LP, 4);                                   // la leg press, ripresa in fondo: la sua ultima serie chiude il giorno
    expect(b.timer.t).toBeNull();
    // chi non sa quale sia finito per ultimo (guida appena aperta) va per posizione, come prima
    expect(modello(b)).toMatchObject({ stato: 'fine', rir: [{ exId: ULTIMO, v: 2 }] });
    const m = modelloGuida(b.s, null, LP);
    expect(m).toMatchObject({ stato: 'fine', rir: [{ exId: LP, nome: 'Vertical leg press', v: null }] });
    expect(m && guidaHtml(m, b.ora.adesso)).toContain('<p>Quante ne avevi ancora?<span>Vertical leg press · 0 = cedimento</span></p>');
  });
  it('superset: nel recupero dopo l\'ultimo giro una domanda per esercizio, ognuna col suo nome; prima no, e dopo il recupero nemmeno', async () => {
    const A = 'australian-pull-up', B = 'push-up-sbarra';
    const b = banco({ ora: ORA_S2, giorno: 'A' });
    b.stato.sessioni.push(aperta({ data: '2026-11-16', giorno: 'A', scheda: 2, settimana: 6, inizio: ms(ORA_S2), id: 'oggi',
      esercizi: { ...tutteFatte(b.dominio, scheda(2), 6, 'A', 4), [A]: [S(null, 8), S(null, 8)], [B]: [S(null, 10), S(null, 10)] } }));
    await spuntaSerie(b.s, A, 2);
    expect(modello(b)).toMatchObject({ stato: 'serie', p: { exId: B, idx: 2 }, rir: [] });                // «subito» il compagno: A è finito, la domanda aspetta
    await spuntaSerie(b.s, B, 2);
    expect(modello(b)).toMatchObject({ stato: 'recupero', timer: { tot: 90 }, rir: [{ exId: A, v: null }, { exId: B, v: null }] });
    const h = html(b);
    expect(h).toContain('<div class="gd-centro gd-stretto">');
    expect(h).toContain('class="gd-rir gd-piu"');
    expect(h).toContain('<div role="group" aria-label="Australian pull up"><b>Australian pull up</b>');
    expect(h).toContain('<div role="group" aria-label="Push up alla sbarra"><b>Push up alla sbarra</b>');
    expect(h.match(/data-a="gd-rir"/g)).toHaveLength(8);
    await azioni.rir(b.s, B, 3);
    expect(modello(b).rir.map((x) => x.v)).toEqual([null, 3]);
    passa(b, 90);
    expect(modello(b)).toMatchObject({ stato: 'serie', p: { exId: 'curl-ez', idx: 0 }, rir: [] });
  });
  it('dove l\'elenco non la chiede (esercizio a tempo) non la chiede nemmeno la guida', () => {
    const tutti = tutteFatte(creaBancoA().dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'B');
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'B',
      sessioni: [aperta({ data: '2026-12-28', giorno: 'B', scheda: 3, settimana: 6, esercizi: tutti, inizio: ms(ORA), id: 'oggi' })] });
    expect(modello(b)).toMatchObject({ stato: 'fine', rir: [] });                                         // l\'ultimo è il side plank
    expect(html(b)).not.toContain('gd-rir');
  });
});

describe('alla fine: stretching facoltativo e nota della seduta', () => {
  const saltati = Object.fromEntries((catalogo.schedaPerId(3)?.giorni[0]?.esercizi ?? []).map((e) => [e.id, true]));
  it('la proposta di stretching e la nota, prima di «Chiudi e salva»', () => {
    const b = guida({ saltati, note: 'ginocchio a posto' });
    expect(modello(b)).toMatchObject({ stato: 'fine', stretch: { min: 10, ok: false }, nota: 'ginocchio a posto', warm: null, rampa: null });
    const h = html(b);
    expect(h).toContain('<b>Stretching</b> · 10′');
    expect(h).toContain('data-a="gd-stretch-via">Avvia 10′</button><button type="button" data-a="gd-stretch">Fatto</button>');
    expect(h).toContain('data-a="gd-nota"><small>Nota</small><span>ginocchio a posto</span></button>');
    expect(h.indexOf('gd-stretch-via')).toBeLessThan(h.indexOf('data-a="gd-chiudi">Chiudi e salva'));
    expect(html(guida({ saltati }))).toContain('data-a="gd-nota">Aggiungi una nota</button>');
  });
  it('col suo timer: anello dello stretching e «Fatto»; poi la fine lo mostra fatto', async () => {
    const b = guida({ saltati });
    await azioni.stretch(b.s);
    await azioni.stretchGo(b.s);
    expect(modello(b)).toMatchObject({ stato: 'stretching', timer: { tot: 600 }, stretch: { ok: true } });
    const h = html(b);
    expect(h).toContain('data-stato="stretching"');
    expect(h).toContain('<p class="gd-eyebrow">Stretching</p>');
    expect(h).toContain('Poi hai <b>finito</b>');
    expect(h).toContain('data-a="gd-pronto">Fatto</button>');
    expect(h).not.toContain('arrivo previsto');
    passa(b, 600);
    expect(modello(b).stato).toBe('fine');
    expect(html(b)).toContain('data-a="gd-stretch" aria-pressed="true">✓ Stretching fatto</button>');
    expect(html(b)).not.toContain('gd-stretch-via');
  });
});
