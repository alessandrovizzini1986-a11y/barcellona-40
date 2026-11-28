// Redesign Forge degli strumenti (SPEC Forge §4.6–§4.7, §9): CTA del cassetto in alto, barra di avanzamento della Focus
// Bar (decorativa, aria-hidden, valore al prossimo tick del motore e durata fino al tick), bottoni invariati.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { creaControlloSchermo } from '../../src/schermo/wakelock.ts';
import type { BersaglioCassetto, StatoSchermo } from '../../src/types.ts';
import { renderFocusBar, partiFocusBar, scalaBarra, type StatoFocusBar } from '../../src/ui/strumenti/focus-bar-stato.ts';
import { creaFocusBar } from '../../src/ui/strumenti/focus-bar.ts';
import { creaCassetto } from '../../src/ui/strumenti/tastierino.ts';
import { stato } from '../fabbrica/sintetico.ts';
import { es, infoTimer, senzaErrori, serviziFinti, type Finti } from './aiuti.ts';

const dom = (html: string): HTMLElement => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};
const recupero = (o: Parameters<typeof infoTimer>[0] = {}): Extract<StatoFocusBar, { tipo: 'recupero' }> =>
  ({ tipo: 'recupero', info: infoTimer(o), prossima: 'Hack squat · S2/4 · 10+10 × 6' });

describe('barra della Focus Bar (SPEC §4.7)', () => {
  it('in coda a .fb, aria-hidden, non è un bottone: i bottoni restano fb-vai, −15, +15, ✕', () => {
    const el = dom(renderFocusBar(recupero(), 'libero'));
    const barra = el.querySelector('.fb > .fb-barra');
    expect(barra).not.toBeNull();
    expect(el.querySelector('.fb')?.lastElementChild).toBe(barra);
    expect(barra?.getAttribute('aria-hidden')).toBe('true');
    expect(barra?.closest('button')).toBeNull();
    expect([...el.querySelectorAll('button')].map((b) => b.dataset['a'])).toEqual(['fb-vai', 'fb-meno15', 'fb-piu15', 'fb-stop']);
    expect(el.querySelector('.fb')?.textContent).not.toContain('scaleX');
  });

  it('recupero: valore al prossimo tick (ai secondi interi del conto) e ms che mancano', () => {
    // 72 s su 150: il prossimo tick è fra 1000 ms, a 71 s
    expect(partiFocusBar(recupero(), 'libero')).toMatchObject({ barra: 71_000 / 150_000, barraMs: 1000 });
    // a metà secondo (dopo ±15 o un rientro): 400 ms al tick, a 71 s
    expect(partiFocusBar(recupero({ restanteMs: 71_400 }), 'libero')).toMatchObject({ barra: 71_000 / 150_000, barraMs: 400 });
    // ultimo secondo: va a 0 in 1000 ms; totale nullo: 0
    expect(partiFocusBar(recupero({ restanteMs: 1000 }), 'libero')).toMatchObject({ barra: 0, barraMs: 1000 });
    expect(partiFocusBar(recupero({ totMs: 0 }), 'libero')).toMatchObject({ barra: 0 });
    const el = dom(renderFocusBar(recupero(), 'libero'));
    expect(el.querySelector<HTMLElement>('.fb-barra i')?.getAttribute('style')).toBe('transform:' + scalaBarra(71_000 / 150_000));
  });

  it('plank come il recupero; seduta = serie fatte / serie del giorno senza transizione; scaduto e RT a 0', () => {
    expect(partiFocusBar({ tipo: 'plank', info: infoTimer({ tipo: 'plank', restanteMs: 35_000, totMs: 60_000 }) }, 'libero'))
      .toMatchObject({ barra: 34_000 / 60_000, barraMs: 1000 });
    expect(partiFocusBar({ tipo: 'seduta', minuti: 23, fatte: 8, tot: 24, prossima: null }, 'libero')).toMatchObject({ barra: 8 / 24, barraMs: 0 });
    expect(partiFocusBar({ tipo: 'seduta', minuti: 0, fatte: 0, tot: 0, prossima: null }, 'libero')).toMatchObject({ barra: 0, barraMs: 0 });
    expect(partiFocusBar({ tipo: 'scaduto', info: infoTimer({ restanteMs: 0, frazione: 0, scaduto: true }), prossima: null }, 'libero'))
      .toMatchObject({ barra: 0, barraMs: 0 });
    expect(partiFocusBar({ tipo: 'rt', secondi: 30, label: 'Push up' }, 'libero')).toMatchObject({ barra: 0, barraMs: 0 });
    expect(scalaBarra(1)).toBe('scaleX(1.0000)');
  });
});

describe('barra nella Focus Bar montata (VistaTimer)', () => {
  let host: HTMLElement;
  let f: Finti;
  let fb: ReturnType<typeof creaFocusBar>;
  beforeEach(() => {
    document.body.innerHTML = '<aside id="focus-bar"></aside><div id="annunci" aria-live="polite"></div>';
    host = document.getElementById('focus-bar')!;
    f = serviziFinti({ stato: stato([]) });
    fb = creaFocusBar(host, () => f.s);
  });
  afterEach(async () => {
    fb.distruggi();
    document.body.innerHTML = '';
    await senzaErrori(f);
  });

  it('a ogni tick: prima la durata fino al tick, poi il valore; lo stesso nodo (nessun ridisegno)', () => {
    fb.timer(infoTimer());
    const i = host.querySelector<HTMLElement>('.fb-barra i')!;
    fb.timer(infoTimer({ restanteMs: 71_000, frazione: 71 / 150 }));
    expect(host.querySelector('.fb-barra i')).toBe(i);
    expect(i.style.transitionDuration).toBe('1000ms');
    expect(i.style.transform).toBe(scalaBarra(70_000 / 150_000));
    // +15 a metà secondo: transizione breve fino al tick, sul totale nuovo
    fb.timer(infoTimer({ restanteMs: 85_600, totMs: 165_000, frazione: 85.6 / 165 }));
    expect(i.style.transitionDuration).toBe('600ms');
    expect(i.style.transform).toBe(scalaBarra(85_000 / 165_000));
    // scaduto: nodi nuovi, barra a 0 senza transizione
    fb.timer(infoTimer({ restanteMs: 0, frazione: 0, scaduto: true }));
    expect(host.querySelector<HTMLElement>('.fb-barra i')?.getAttribute('style')).toBe('transform:scaleX(0.0000)');
  });
});

describe('cassetto: CTA in alto (SPEC §4.6)', () => {
  let host: HTMLElement;
  let f: Finti;
  let cassetto: ReturnType<typeof creaCassetto>;
  beforeEach(() => {
    document.body.innerHTML = '<div id="cassetto"></div><div id="sheetHost"></div><div id="annunci" aria-live="polite"></div>';
    host = document.getElementById('cassetto')!;
    f = serviziFinti({ esercizi: [es('hack-squat', 6)] });
    cassetto = creaCassetto(host, () => f.s);
  });
  afterEach(async () => {
    cassetto.distruggi();
    document.body.innerHTML = '';
    await senzaErrori(f);
  });

  it('«✓ Conferma & Recupera» subito dopo il messaggio e prima dei campi, testo invariato', () => {
    const b: BersaglioCassetto = { exId: 'hack-squat', i: 0, campo: 'kg' };
    cassetto.apri(b);
    const figli = [...host.children].map((el) => el.className.split(' ')[0]);
    expect(figli).toEqual(['cs-maniglia', 'cs-testa', 'cs-msg', 'cs-conferma', 'cs-campi', 'cs-rapidi', 'cs-tasti']);
    expect(host.querySelector('.cs-conferma')?.getAttribute('data-a')).toBe('conferma');
    expect(host.querySelector('.cs-conferma')?.textContent).toMatch(/^✓ Conferma & Recupera · /);
  });
});

describe('«Tocca lo schermo per tenerlo acceso» visibile nei timer (bp-2 §7.4; cancello finale P14, giro 1)', () => {
  it('serve-tocco: .fb--tocca su recupero, scaduto e plank (il CSS mostra il sotto-titolo in riga 2); altrimenti nulla', () => {
    const plank: StatoFocusBar = { tipo: 'plank', info: infoTimer({ tipo: 'plank' }) };
    const scaduto: StatoFocusBar = { tipo: 'scaduto', info: infoTimer({ restanteMs: 0 }), prossima: null };
    for (const st of [recupero(), plank, scaduto]) {
      const el = dom(renderFocusBar(st, 'serve-tocco'));
      expect(el.querySelector('.fb')?.classList.contains('fb--tocca')).toBe(true);
      expect(el.querySelector('.fb-sotto')?.textContent).toBe('Tocca lo schermo per tenerlo acceso');
      for (const s of ['libero', 'attivo', 'non-supportato'] as const) {
        expect(dom(renderFocusBar(st, s)).querySelector('.fb')?.classList.contains('fb--tocca')).toBe(false);
      }
    }
    expect(partiFocusBar({ tipo: 'seduta', minuti: 3, fatte: 1, tot: 4, prossima: null }, 'serve-tocco').classe).toBe('fb fb--seduta');
    expect(partiFocusBar({ tipo: 'rt', label: 'Push up', secondi: 5 }, 'serve-tocco').classe).toBe('fb fb--rt');
  });
});

describe('«Tocca lo schermo…» solo finché un tocco può servire (cancello finale P14, giri 2 e 3)', () => {
  let host: HTMLElement;
  let f: Finti;
  let fb: ReturnType<typeof creaFocusBar>;
  beforeEach(() => {
    document.body.innerHTML = '<aside id="focus-bar"></aside><div id="annunci" aria-live="polite"></div>';
    host = document.getElementById('focus-bar')!;
    f = serviziFinti({ stato: stato([]) });
    fb = creaFocusBar(host, () => f.s);
  });
  afterEach(async () => {
    fb.distruggi();
    document.body.innerHTML = '';
    delete (navigator as { userActivation?: unknown }).userActivation;
    await senzaErrori(f);
  });
  const tocca = (): boolean => host.querySelector('.fb')?.classList.contains('fb--tocca') ?? false;
  const sotto = (): string | null | undefined => host.querySelector('.fb-sotto')?.textContent;
  /** navigator.userActivation (happy-dom non lo ha): dentro o fuori da un gesto dell'utente */
  const gesto = (attivo: boolean): void => {
    Object.defineProperty(navigator, 'userActivation', { value: { isActive: attivo, hasBeenActive: true }, configurable: true });
  };

  it('rifiuto anche dentro il gesto (risparmio energetico): via l\'invito, torna «Prossima»; un lock riuscito lo rimette', () => {
    fb.timer(infoTimer());
    gesto(false);
    f.schermo.cambia('richiesta');
    f.schermo.cambia('serve-tocco');                 // primo rifiuto (fuori da un gesto su iOS): l'invito si vede
    expect(tocca()).toBe(true);
    expect(sotto()).toBe('Tocca lo schermo per tenerlo acceso');
    gesto(true);
    f.schermo.cambia('richiesta');                   // il tocco: wakelock.ts riprova dentro il gesto…
    f.schermo.cambia('serve-tocco');                 // …e il sistema rifiuta ancora
    expect(tocca()).toBe(false);
    expect(sotto()).toBe('riposa, poi la prossima serie');
    gesto(false);
    f.schermo.cambia('richiesta');                   // un rientro senza gesto non dice niente di nuovo
    f.schermo.cambia('serve-tocco');
    expect(tocca()).toBe(false);
    gesto(true);
    f.schermo.cambia('richiesta');
    f.schermo.cambia('attivo');
    expect(host.querySelector('.fb-sole')).not.toBeNull();
    f.schermo.cambia('libero');                      // rilascio del sistema (pagina nascosta): al rientro si riprova
    gesto(false);
    f.schermo.cambia('richiesta');
    f.schermo.cambia('serve-tocco');
    expect(tocca()).toBe(true);
  });

  it('il tocco che basta (iOS, primo lock fuori dal gesto): l\'invito fino al lock, poi il ☀', () => {
    fb.timer(infoTimer());
    gesto(false);
    f.schermo.cambia('richiesta');
    f.schermo.cambia('serve-tocco');
    expect(tocca()).toBe(true);
    gesto(true);
    f.schermo.cambia('richiesta');
    f.schermo.cambia('attivo');
    expect(tocca()).toBe(false);
    expect(host.querySelector('.fb-sole')).not.toBeNull();
  });

  it('primo tentativo già nel tocco del ✓ e rifiutato: niente invito, «Prossima» dal primo recupero', () => {
    fb.timer(infoTimer());
    gesto(true);
    f.schermo.cambia('richiesta');
    f.schermo.cambia('serve-tocco');
    expect(tocca()).toBe(false);
    expect(sotto()).toBe('riposa, poi la prossima serie');
  });

  it('la richiesta nel gesto che apre la barra (iscrizione al primo disegno) conta anche lei', () => {
    fb.distruggi();
    f = serviziFinti({ stato: stato([]), schermo: 'richiesta' });
    fb = creaFocusBar(host, () => f.s);
    gesto(true);
    fb.timer(infoTimer());
    f.schermo.cambia('serve-tocco');
    expect(tocca()).toBe(false);
  });

  it('senza userActivation (prima di Safari 16.4) l\'invito resta, come prima del giro 2', () => {
    fb.timer(infoTimer());
    for (let i = 0; i < 3; i++) {
      f.schermo.cambia('richiesta');
      f.schermo.cambia('serve-tocco');
    }
    expect(tocca()).toBe(true);
  });

  it('wakelock.ts vero, modello WebKit: i rientri senza gesto lasciano l\'invito, il tocco prende il lock', async () => {
    const attendi = (): Promise<void> => new Promise((r) => { setTimeout(r, 0); });
    let nelGesto = false;
    const api = {
      request: (): Promise<EventTarget & { released: boolean; release(): Promise<void> }> => (nelGesto
        ? Promise.resolve(Object.assign(new EventTarget(), { released: false, release: () => Promise.resolve() }))
        : Promise.reject(new DOMException('serve un gesto', 'NotAllowedError'))),
    };
    const ctl = creaControlloSchermo({ api, doc: document });
    const storia: StatoSchermo[] = [];
    ctl.suCambio((x) => { storia.push(x); f.schermo.cambia(x); });
    fb.timer(infoTimer());
    gesto(false);
    for (let i = 0; i < 3; i++) {                    // gestore.aggiorna() al rientro, a fine recupero: fuori dal gesto
      ctl.imposta(true);
      await attendi();
      expect(tocca()).toBe(true);
    }
    gesto(true);
    nelGesto = true;
    document.body.click();                           // il tocco: wakelock.ts riprova nel click
    await attendi();
    expect(storia.at(-1)).toBe('attivo');
    expect(tocca()).toBe(false);
    ctl.distruggi();
  });
});
