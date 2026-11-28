// Spotlight Tour, il motore (D-T1, D-T2, D-T8, D-T9, D-T10; SPEC-TOUR §2, §5; CRITICA G2, M1, M4, M6): servizi veri su un
// archivio finto, guscio vero di gym/index.html in happy-dom, orologio e frame finti. In happy-dom ogni rettangolo è
// 0×0: ogni passo finisce «al centro, senza buco» dopo ATTESA_BERSAGLIO_FRAME frame; per il buco si finge il rettangolo
// dei bersagli. Il tour non scrive mai dati: solo le chiavi del percorso, alla chiusura. Dati sintetici.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BersaglioCassetto, IdVista } from '../../src/types.ts';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { creaTour, type Tour } from '../../src/app/tour/motore.ts';
import { PERCORSO_ATLETA, type Percorso } from '../../src/app/tour/percorsi.ts';
import { creaServizi, perId, type ServiziApp } from '../../src/app/servizi.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { archivioFinto, montaGuscio, toastMostrati, type ArchivioFinto } from '../integrazione/aiuti.ts';

const ORA = new Date('2026-11-16T18:00:00+01:00');
const SEDUTE = [
  seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 9)] } }),
  seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
];
/** Un percorso come quello del trainer (solo dati): testo «senza dati», niente vista di fine né toast. */
const PROVA_TRAINER: Percorso = {
  id: 'trainer', ultimo: 'Chiudi Tour', chiaviFine: ['tour_trainer_v2_done'], vistaFine: null, toastFine: false,
  passi: [
    { v: 'storico', icona: '🧑‍🏫', titolo: 'Uno', bersagli: [{ sel: '#tbanner' }], testo: 'Con i dati.', testoSenzaDati: 'Senza dati.' },
    { v: 'report', icona: '🖨️', titolo: 'Due', bersagli: [{ sel: '#btnPrint' }], testo: 'Il report.' },
  ],
};

let a: ArchivioFinto;
let s: ServiziApp;
let tour: Tour | undefined;
let scritte: [string, string][];
const storage = { setItem: (k: string, v: string): void => { scritte.push([k, v]); } };

function crea(o: { modo?: 'proprietario' | 'trainer'; vista?: IdVista; sedute?: typeof SEDUTE; storage?: Pick<Storage, 'setItem'> | null } = {}): void {
  tour?.chiudi('salta');
  montaGuscio();
  a = archivioFinto({ stato: stato(o.sedute ?? SEDUTE), solaLettura: o.modo === 'trainer' });
  s = creaServizi({ modo: o.modo ?? 'proprietario', archivio: a, rapporto: null, doc: document, win: window });
  s.intestazione.disegna();
  s.router.avvia(s.viste, o.vista ?? 'allenamento');
  tour = creaTour(s, perId(document, 'tutHost'), { storage: o.storage === undefined ? storage : o.storage });
}

const q = <T extends Element = HTMLElement>(sel: string): T | null => document.querySelector<T>(sel);
const testoDi = (sel: string): string => q(sel)?.textContent ?? '';
const tocca = (a: 'tut-avanti' | 'tut-indietro' | 'tut-salta'): void => { q(`#tutHost [data-a="${a}"]`)?.click(); };
const tasto = (key: string, shiftKey = false): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(e);
  return e;
};
/** Fino alla card pronta del passo n (uscita 160 ms + 2 frame + l'attesa del bersaglio a frame contati). */
async function pronto(n: number, tot = 8): Promise<void> {
  await vi.advanceTimersByTimeAsync(1000);
  expect(q('#tutHost .tut.pronto'), 'passo ' + String(n)).not.toBeNull();
  expect(testoDi('.tut-n')).toBe(String(n) + ' / ' + String(tot));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.setSystemTime(ORA);
  azzeraDiagnostica();
  localStorage.clear();
  montaGuscio();
  scritte = [];
});
afterEach(() => {
  tour?.chiudi('salta');                                    // nessun ascoltatore di un tour aperto passa al test dopo
  tour = undefined;
  vi.useRealTimers();
});

describe('apertura e passi (atleta)', () => {
  it('apri(auto): radice subito, poi card pronta al passo 1 con testi, fuoco, annuncio; al centro senza buco', async () => {
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    expect(q('#tutHost .tut')).not.toBeNull();
    expect(q('#tutHost .tut.pronto')).toBeNull();
    expect(tour!.aperto()).toBe(true);
    await pronto(1);
    const p = PERCORSO_ATLETA.passi[0]!;
    expect(testoDi('.tut-titolo')).toBe(p.titolo);
    expect(testoDi('.tut-testo')).toBe(p.testo);
    expect(testoDi('.tut-icona')).toBe(p.icona);
    expect(q<HTMLButtonElement>('[data-a="tut-indietro"]')?.disabled).toBe(true);
    expect(testoDi('[data-a="tut-avanti"]')).toBe('Avanti');
    expect(document.activeElement).toBe(q('.tut-card'));
    expect(testoDi('.tut-card .tut-annuncio')).toBe('Passo 1 di 8: Benvenuto in IronHorse 2.0');
    expect(q('.tut-card .tut-annuncio')?.getAttribute('aria-live')).toBe('polite');
    const card = q('.tut-card')!;
    expect(card.getAttribute('role')).toBe('dialog');
    expect(card.getAttribute('aria-modal')).toBe('true');
    expect(q(`#${card.getAttribute('aria-labelledby') ?? ''}`)?.textContent).toBe(p.titolo);
    expect(q(`#${card.getAttribute('aria-describedby') ?? ''}`)?.textContent).toBe(p.testo);
    const r = q('#tutHost .tut')!;
    expect(r.dataset).toMatchObject({ percorso: 'atleta', passo: '1', lato: 'centro' });
    expect([r.getAttribute('data-bersaglio'), r.getAttribute('data-unione')]).toEqual(['', '']);
    expect(q('.tut-velo')?.style.getPropertyValue('clip-path')).toBe('');
    expect(q('.tut-anello')?.hidden).toBe(true);
    expect(q('#tutHost .noshare')).toBeNull();               // in vista trainer sparirebbe
    expect(tour!.passo()).toBe(0);
  });

  it('Avanti fino all\'8: tab giusta a ogni passo; «Inizia a spingere» chiude con chiavi, toast e Allenamento in cima', async () => {
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    for (const [i, p] of PERCORSO_ATLETA.passi.entries()) {
      await pronto(i + 1);
      expect(s.router.visibile(), p.titolo).toBe(p.v);
      expect(testoDi('.tut-titolo')).toBe(p.titolo);
      expect(testoDi('[data-a="tut-avanti"]')).toBe(i === 7 ? 'Inizia a spingere' : 'Avanti');
      tocca('tut-avanti');
    }
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(tour!.aperto()).toBe(false);
    expect(tour!.passo()).toBe(-1);
    expect(scritte).toEqual([['tour_athlete_v2_done', '1'], ['gym_tut_v1', '1']]);
    expect(toastMostrati()).toEqual(['Pronto: buon allenamento 💪']);
    expect(s.router.visibile()).toBe('allenamento');
  });

  it('Salta al passo 3, partito dallo Storico: chiavi scritte, niente toast, si torna allo Storico', async () => {
    crea();
    s.router.mostra('storico');
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    await pronto(1);
    expect(s.router.visibile()).toBe('allenamento');
    tocca('tut-avanti');
    await pronto(2);
    tocca('tut-avanti');
    await pronto(3);
    tocca('tut-salta');
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(scritte).toEqual([['tour_athlete_v2_done', '1'], ['gym_tut_v1', '1']]);
    expect(toastMostrati()).toEqual([]);
    expect(s.router.visibile()).toBe('storico');
  });

  it('Indietro torna al passo prima ed è spento al primo; tour.avanti/indietro come i bottoni', async () => {
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await pronto(1);
    tour!.indietro();
    await vi.advanceTimersByTimeAsync(1000);
    expect(testoDi('.tut-n')).toBe('1 / 8');
    tour!.avanti();
    await pronto(2);
    expect(q<HTMLButtonElement>('[data-a="tut-indietro"]')?.disabled).toBe(false);
    tocca('tut-indietro');
    await pronto(1);
  });
});

describe('tastiera e fuoco (D-T9)', () => {
  it('→ e ← come Avanti e Indietro; Tab resta nella card; i tasti di scorrimento sono annullati; Esc = Salta', async () => {
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await pronto(1);
    expect(tasto('ArrowRight').defaultPrevented).toBe(true);
    await pronto(2);
    tasto('ArrowRight');
    await pronto(3);
    tasto('ArrowLeft');
    await pronto(2);
    // dalla card: Salta → Indietro → Avanti → Salta
    const visti: string[] = [];
    for (let k = 0; k < 4; k++) {
      expect(tasto('Tab').defaultPrevented).toBe(true);
      visti.push((document.activeElement as HTMLElement).dataset['a'] ?? '');
    }
    expect(visti).toEqual(['tut-salta', 'tut-indietro', 'tut-avanti', 'tut-salta']);
    tasto('Tab', true);
    expect((document.activeElement as HTMLElement).dataset['a']).toBe('tut-avanti');
    // il fuoco che esce dalla card torna alla card
    q('#btnHelp')?.focus();
    expect(document.activeElement?.closest('.tut-card')).not.toBeNull();
    for (const k of ['ArrowDown', 'ArrowUp', 'PageDown', 'End']) expect(tasto(k).defaultPrevented, k).toBe(true);
    expect(tasto('Escape').defaultPrevented).toBe(true);
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(scritte.map(([k]) => k)).toEqual(['tour_athlete_v2_done', 'gym_tut_v1']);
    // a tour chiuso la tastiera torna alla pagina
    expect(tasto('ArrowDown').defaultPrevented).toBe(false);
  });

  it('alla chiusura il fuoco torna al «?» se il tour è partito da lì, al body se è partito da solo', async () => {
    crea();
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    await pronto(1);
    tocca('tut-salta');
    expect(document.activeElement).toBe(q('#btnHelp'));
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await pronto(1);
    tasto('Escape');
    expect(document.activeElement).toBe(document.body);
  });
});

describe('annullamento e aperture', () => {
  it('due Avanti di fila avanzano di un passo solo; Avanti e subito chiudi: nessun disegno tardivo', async () => {
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await pronto(1);
    tocca('tut-avanti');
    tocca('tut-avanti');                                    // la card è in preparazione: ignorato
    await pronto(2);
    tocca('tut-avanti');
    tour!.chiudi('salta');
    await vi.advanceTimersByTimeAsync(2000);
    expect(q('#tutHost')?.childElementCount).toBe(0);
  });

  it('apri a tour aperto è ignorata; apri(auto) dopo una prima apertura nello stesso caricamento pure; «?» sempre', async () => {
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await pronto(1);
    tocca('tut-avanti');
    await pronto(2);
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    expect(testoDi('.tut-n')).toBe('2 / 8');
    tour!.chiudi('salta');
    tour!.chiudi('salta');                                   // idempotente
    expect(scritte).toHaveLength(2);
    tour!.apri(PERCORSO_ATLETA, 'auto');
    expect(q('#tutHost .tut')).toBeNull();
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    await pronto(1);
  });
});

describe('il tour non scrive (D-T8)', () => {
  it('lungo tutto il percorso: niente esegui, timer, serie, cassetto; archivio intatto; chiavi solo alla fine', async () => {
    crea();
    const spie = [vi.spyOn(s, 'esegui'), vi.spyOn(s.motore, 'avvia'), vi.spyOn(s.serie, 'imposta'), vi.spyOn(s.serie, 'spunta'),
      vi.spyOn(s.cassetto, 'apri')];
    const ls = vi.spyOn(localStorage, 'setItem');
    tour!.apri(PERCORSO_ATLETA, 'auto');
    for (let i = 1; i <= 8; i++) {
      await pronto(i);
      if (i === 4) { tocca('tut-indietro'); await pronto(3); tocca('tut-avanti'); await pronto(4); }
      tocca('tut-avanti');
    }
    for (const x of spie) expect(x).not.toHaveBeenCalled();
    expect(ls).not.toHaveBeenCalled();
    expect(a.motivi).toEqual([]);
    expect(scritte).toEqual([['tour_athlete_v2_done', '1'], ['gym_tut_v1', '1']]);
  });

  it('col cassetto aperto prima dell\'apertura: lo chiude una volta e non lo riapre mai', async () => {
    crea();
    const aperto = vi.spyOn(s.cassetto, 'aperto').mockReturnValueOnce({ exId: 'hack-squat', i: 0, campo: 'kg' } as unknown as BersaglioCassetto);
    const chiudi = vi.spyOn(s.cassetto, 'chiudi'), apri = vi.spyOn(s.cassetto, 'apri');
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    expect(aperto).toHaveBeenCalled();
    expect(chiudi).toHaveBeenCalledTimes(1);
    await pronto(1);
    tour!.chiudi('salta');
    expect(apri).not.toHaveBeenCalled();
    expect(a.motivi).toEqual([]);
  });

  it('storage assente o che lancia: il tour funziona, non ricorda; nessuna eccezione, una voce in diagnostica', async () => {
    crea({ storage: null });
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    await pronto(1);
    tocca('tut-avanti');
    await pronto(2);
    expect(() => { tour!.chiudi('salta'); }).not.toThrow();
    crea({ storage: { setItem: () => { throw new Error('quota piena'); } } });
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    await pronto(1);
    expect(() => { tocca('tut-salta'); }).not.toThrow();
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(leggiDiagnostica().some((v) => v.dove === 'tour' && v.messaggio.includes('quota piena'))).toBe(true);
  });

  it('un errore in preparazione chiude subito, senza chiavi, con una voce «errore» in diagnostica', async () => {
    crea();
    vi.spyOn(s.router, 'visibile').mockReturnValue('storico');          // il passo 1 deve portare ad Allenamento
    vi.spyOn(s.router, 'mostra').mockImplementationOnce(() => { throw new Error('vista rotta'); });
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await vi.advanceTimersByTimeAsync(500);
    expect(q('#tutHost')?.childElementCount).toBe(0);
    expect(tour!.aperto()).toBe(false);
    expect(scritte).toEqual([]);
    expect(leggiDiagnostica().some((v) => v.dove === 'tour' && v.livello === 'errore' && v.messaggio.includes('vista rotta'))).toBe(true);
  });
});

describe('aptica (D-T10)', () => {
  it('«?», Avanti, Indietro e Salta vibrano «step»; l\'ultimo bottone «obiettivo»; l\'apertura automatica niente', async () => {
    crea();
    const vibra = vi.spyOn(s.aptica, 'vibra');
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await pronto(1);
    expect(vibra).not.toHaveBeenCalled();
    tocca('tut-avanti');
    await pronto(2);
    tocca('tut-indietro');
    await pronto(1);
    tocca('tut-salta');
    expect(vibra.mock.calls).toEqual([['step', 'tocco'], ['step', 'tocco'], ['step', 'tocco']]);
    vibra.mockClear();
    tour!.apri(PERCORSO_ATLETA, 'aiuto');
    for (let i = 1; i <= 8; i++) { await pronto(i); tocca('tut-avanti'); }
    expect(vibra.mock.calls.map(([f]) => f)).toEqual(['step', 'step', 'step', 'step', 'step', 'step', 'step', 'step', 'obiettivo']);
    expect(vibra.mock.calls.every(([, o]) => o === 'tocco')).toBe(true);
  });
});

describe('percorso del trainer come dati (preparato per il tour del trainer)', () => {
  it('testo «senza dati» senza sedute; «Chiudi Tour» scrive solo la sua chiave, niente toast, torna alla vista di partenza', async () => {
    crea({ modo: 'trainer', vista: 'report', sedute: [] });
    tour!.apri(PROVA_TRAINER, 'auto');
    await pronto(1, 2);
    expect(s.router.visibile()).toBe('storico');
    expect(testoDi('.tut-testo')).toBe('Senza dati.');
    tocca('tut-avanti');
    await pronto(2, 2);
    expect(s.router.visibile()).toBe('report');
    expect(testoDi('[data-a="tut-avanti"]')).toBe('Chiudi Tour');
    s.router.mostra('storico');
    tour!.chiudi('fine');
    expect(scritte).toEqual([['tour_trainer_v2_done', '1']]);
    expect(toastMostrati()).toEqual([]);
    expect(s.router.visibile()).toBe('report');
  });

  it('con le sedute il testo vero; rinfresca() rifà il passo dopo che i dati sono cambiati (CRITICA M6)', async () => {
    crea({ modo: 'trainer', vista: 'storico', sedute: [] });
    tour!.apri(PROVA_TRAINER, 'aiuto');
    await pronto(1, 2);
    expect(testoDi('.tut-testo')).toBe('Senza dati.');
    s.sostituisciArchivio(archivioFinto({ stato: stato(SEDUTE), solaLettura: true }));
    tour!.rinfresca();
    await pronto(1, 2);
    expect(testoDi('.tut-testo')).toBe('Con i dati.');
    tour!.chiudi('salta');
    tour!.rinfresca();                                       // a tour chiuso non fa nulla
    await vi.advanceTimersByTimeAsync(1000);
    expect(q('#tutHost')?.childElementCount).toBe(0);
  });
});

describe('buco, anello e card col rettangolo del bersaglio (rettangoli finti)', () => {
  /** Rettangoli finti per i selettori dati (tutto il resto 0×0 come in happy-dom) e la card alta 196 px. */
  function finti(rett: Record<string, { x: number; y: number; w: number; h: number }>): void {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      for (const [sel, r] of Object.entries(rett)) if (this.matches(sel)) return new DOMRect(r.x, r.y, r.w, r.h);
      return new DOMRect(0, 0, 0, 0);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.matches('.tut-card') ? 196 : 0;
    });
  }

  it('passo 1: unione di .top e .sprog (CRITICA G2), velo bucato, anello sul buco, card sotto', async () => {
    finti({ '#hero .top': { x: 20, y: 100, w: 350, h: 104 }, '#hero .sprog': { x: 20, y: 270, w: 350, h: 40 } });
    crea();
    tour!.apri(PERCORSO_ATLETA, 'auto');
    await pronto(1);
    const r = q('#tutHost .tut')!;
    expect(r.dataset).toMatchObject({ bersaglio: '#hero .top', unione: '#hero .sprog', lato: 'sotto' });
    const an = q('.tut-anello')!;
    expect(an.hidden).toBe(false);
    expect(an.style.getPropertyValue('width')).toBe('366px');
    expect(an.style.getPropertyValue('height')).toBe('226px');
    expect(an.style.getPropertyValue('transform')).toBe('translate3d(12px,92px,0)');
    expect(q('.tut-velo')?.style.getPropertyValue('clip-path')).toMatch(/^path\(evenodd, "M0 0H\d+V\d+H0ZM26 92H/);
    expect(q('.tut-posto')?.style.getPropertyValue('transform')).toBe('translate3d(0,330px,0)');
  });

  it('passo 5 con la Focus Bar visibile: anello sulla Focus Bar; senza, al centro e senza buco (D-T8)', async () => {
    finti({ '#focus-bar .fb': { x: 6, y: 600, w: 348, h: 92 } });
    crea();
    document.getElementById('focus-bar')!.innerHTML = '<div class="fb"></div>';
    tour!.apri(PERCORSO_ATLETA, 'auto');
    for (let i = 1; i <= 4; i++) { await pronto(i); tocca('tut-avanti'); }
    await pronto(5);
    expect(q('#tutHost .tut')?.dataset['lato']).toBe('centro');      // #focus-bar è [hidden]
    expect(q('.tut-anello')?.hidden).toBe(true);
    document.getElementById('focus-bar')!.hidden = false;
    tour!.ridisegna();
    await vi.advanceTimersByTimeAsync(50);
    expect(q('#tutHost .tut')?.dataset).toMatchObject({ bersaglio: '#focus-bar .fb', lato: 'sopra' });
    expect(q('.tut-anello')?.hidden).toBe(false);
  });
});
