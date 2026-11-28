// Focus Bar, stato e markup puri (bp-3 §8.2, §8.4, §14.1; bp-2 §9; INV-121, INV-123, INV-124 → D-10, C-16, C-18):
// le 8 precedenze di statoFocusBar, un timer 'rampa' con annuncio, il markup dei cinque stati.
import { describe, expect, it } from 'vitest';
import type { GiornoPiatto } from '../../src/types.ts';
import {
  formaFocusBar, renderFocusBar, statoFocusBar, testoDurata, testoMss, type StatoFocusBar,
} from '../../src/ui/strumenti/focus-bar-stato.ts';
import { S } from '../fabbrica/sintetico.ts';
import { giorno, infoTimer, sedutaAperta } from './aiuti.ts';

const ADESSO = new Date('2026-11-16T18:00:00').getTime();
const G: GiornoPiatto = giorno(2, 'A', 6);
const SEDUTA = sedutaAperta({ esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(null, null, false), S(null, null, false)], 'chin-up': [S(null, 5)] } });
const BASE = {
  modo: 'proprietario' as const, sessione: null, giorno: null, timer: null, rt: null, adesso: ADESSO,
  prossima: 'Hack squat · S3/4 · 10+10 × 6', cassettoAperto: false,
};
const ingresso = (o: Partial<Parameters<typeof statoFocusBar>[0]>): Parameters<typeof statoFocusBar>[0] => ({ ...BASE, ...o });

describe('statoFocusBar: le 8 precedenze (bp-3 §8.2)', () => {
  it('1. vista trainer → nascosta, anche con un timer e una seduta', () => {
    expect(statoFocusBar(ingresso({ modo: 'trainer', timer: infoTimer(), sessione: SEDUTA, giorno: G }))).toEqual({ tipo: 'nascosta' });
  });
  it('2. cassetto aperto → nascosta (il conto va nella testata del cassetto)', () => {
    expect(statoFocusBar(ingresso({ cassettoAperto: true, timer: infoTimer(), sessione: SEDUTA, giorno: G }))).toEqual({ tipo: 'nascosta' });
  });
  it('3. timer plank → plank, prima di tutto il resto', () => {
    const info = infoTimer({ tipo: 'plank', label: 'Plank' });
    expect(statoFocusBar(ingresso({ timer: info, rt: { label: 'RT', secondi: 3 }, sessione: SEDUTA, giorno: G }))).toEqual({ tipo: 'plank', info });
  });
  it('4. timer in corso → recupero, con la prossima serie', () => {
    const info = infoTimer();
    expect(statoFocusBar(ingresso({ timer: info, sessione: SEDUTA, giorno: G }))).toEqual({ tipo: 'recupero', info, prossima: BASE.prossima });
  });
  it('5. timer scaduto (barra ancora su per 10 s, la tiene il motore) → scaduto', () => {
    const info = infoTimer({ restanteMs: 0, frazione: 0, scaduto: true, cavallo: true });
    expect(statoFocusBar(ingresso({ timer: info }))).toEqual({ tipo: 'scaduto', info, prossima: BASE.prossima });
  });
  it('6. cronometro RT in corsa → rt', () => {
    expect(statoFocusBar(ingresso({ rt: { label: 'Push up sulle ginocchia', secondi: 75 }, sessione: SEDUTA, giorno: G })))
      .toEqual({ tipo: 'rt', secondi: 75, label: 'Push up sulle ginocchia' });
  });
  it('7. seduta in corso senza timer → seduta (minuti, serie fatte / serie del giorno, prossima)', () => {
    const tot = G.esercizi.reduce((n, e) => n + e.serie, 0);
    expect(statoFocusBar(ingresso({ sessione: SEDUTA, giorno: G }))).toEqual({ tipo: 'seduta', minuti: 23, fatte: 3, tot, prossima: BASE.prossima });
  });
  it('8. niente: nessuna seduta in corso (C-16), nessun timer, nessun RT → nascosta', () => {
    expect(statoFocusBar(ingresso({}))).toEqual({ tipo: 'nascosta' });
    expect(statoFocusBar(ingresso({ sessione: { ...SEDUTA, chiusa: true }, giorno: G }))).toEqual({ tipo: 'nascosta' });
    expect(statoFocusBar(ingresso({ sessione: SEDUTA, giorno: null }))).toEqual({ tipo: 'nascosta' });
  });
  it('dopo lo scaduto si torna a «seduta», non a «nascosta» (timer null dal motore)', () => {
    expect(statoFocusBar(ingresso({ timer: null, sessione: SEDUTA, giorno: G })).tipo).toBe('seduta');
  });
  it('timer «rampa» (C-18): stato recupero, la prossima è il testo dell\'annuncio passato dalla barra', () => {
    const info = infoTimer({ tipo: 'rampa', label: 'Rampa · Hack squat', restanteMs: 40_000, totMs: 60_000, frazione: 0.66 });
    const st = statoFocusBar(ingresso({ timer: info, prossima: 'Rampa · passo 2/3 · 40 kg × 5', sessione: SEDUTA, giorno: G }));
    expect(st).toEqual({ tipo: 'recupero', info, prossima: 'Rampa · passo 2/3 · 40 kg × 5' });
    const html = renderFocusBar(st, 'libero');
    expect(html).toContain('Prossima: Rampa · passo 2/3 · 40 kg × 5');
    expect(html).toContain('>Rampa · Hack squat<');               // la sua etichetta, non «Recupero · …»
    expect(html).not.toContain('CAVALLO');
  });
  it('minuti mai negativi; senza inizio si usa l\'ancora', () => {
    const futura = sedutaAperta({ inizio: ADESSO + 120_000 });
    expect(statoFocusBar(ingresso({ sessione: futura, giorno: G }))).toMatchObject({ tipo: 'seduta', minuti: 0 });
    const conAncora = { ...sedutaAperta(), inizio: null, ancora: ADESSO - 10 * 60_000 };
    expect(statoFocusBar(ingresso({ sessione: conAncora, giorno: G }))).toMatchObject({ minuti: 10 });
  });
});

const dom = (html: string): HTMLElement => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};

describe('renderFocusBar (bp-3 §8.4, §5.3)', () => {
  const recupero: StatoFocusBar = { tipo: 'recupero', info: infoTimer(), prossima: 'Hack squat · S2/4 · 10+10 × 6' };

  it('recupero: classe, tempo m:ss, titolo, prossima, −15/+15/✕, corpo fb-vai', () => {
    const el = dom(renderFocusBar(recupero, 'libero'));
    expect(el.querySelector('.fb')?.className).toBe('fb fb--recupero');
    expect(el.querySelector('[data-testid="fb-tempo"]')?.textContent).toBe('1:12');
    expect(el.querySelector('[data-testid="fb-titolo"]')?.textContent).toBe('Recupero · Hack squat');
    expect(el.querySelector('[data-testid="fb-prossima"]')?.textContent).toBe('Prossima: Hack squat · S2/4 · 10+10 × 6');
    expect(el.querySelector('.fb-sotto')?.textContent).toBe('riposa, poi la prossima serie');
    expect([...el.querySelectorAll('button')].map((b) => b.dataset['a'])).toEqual(['fb-vai', 'fb-meno15', 'fb-piu15', 'fb-stop']);
    expect(el.querySelector('[data-a="fb-stop"]')?.getAttribute('aria-label')).toBe('Chiudi il recupero');
    expect(el.textContent).not.toContain('+30');
    // anello r 24 con stroke-dasharray 150,8 e offset = C·(1 − frazione) (INV-121)
    expect(el.querySelector('.fg')?.getAttribute('stroke-dasharray')).toBe('150.8');
    expect(el.querySelector('.fg')?.getAttribute('stroke-dashoffset')).toBe((2 * Math.PI * 24 * 0.52).toFixed(1));
  });

  it('etichette che dicono già «recupero» restano come sono (superset, INV-097)', () => {
    const st: StatoFocusBar = { tipo: 'recupero', info: infoTimer({ label: 'Giro 2 fatto · recupero' }), prossima: null };
    const el = dom(renderFocusBar(st, 'libero'));
    expect(el.querySelector('[data-testid="fb-titolo"]')?.textContent).toBe('Giro 2 fatto · recupero');
    expect(el.querySelector('[data-testid="fb-prossima"]')).toBeNull();
  });

  it('scaduto: «VAI!» o «VAI» + «CAVALLO» su due righe, «recupero finito», −15 disattivato, lampo', () => {
    const st: StatoFocusBar = { tipo: 'scaduto', info: infoTimer({ restanteMs: 0, frazione: 0, scaduto: true }), prossima: null };
    const el = dom(renderFocusBar(st, 'libero'));
    expect(el.querySelector('[data-testid="fb-tempo"]')?.textContent).toBe('VAI!');
    expect(el.querySelector('.fb-sotto')?.textContent).toBe('recupero finito');
    expect(el.querySelector<HTMLButtonElement>('[data-a="fb-meno15"]')?.disabled).toBe(true);
    expect(el.querySelector('.fg')?.getAttribute('stroke-dashoffset')).toBe('0');
    const cav = dom(renderFocusBar({ ...st, info: { ...st.info, cavallo: true, lampo: true } }, 'libero'));
    expect(cav.querySelector('[data-testid="fb-tempo"]')?.innerHTML).toBe('VAI<i>CAVALLO</i>');
    expect(cav.querySelector('.fb')?.className).toBe('fb fb--scaduto lampo');
  });

  it('plank: «⏱️ label», «tieni la posizione», niente prossima', () => {
    const el = dom(renderFocusBar({ tipo: 'plank', info: infoTimer({ tipo: 'plank', label: 'Plank', restanteMs: 35_000 }) }, 'libero'));
    expect(el.querySelector('.fb')?.className).toBe('fb fb--plank');
    expect(el.querySelector('[data-testid="fb-titolo"]')?.textContent).toBe('⏱️ Plank');
    expect(el.querySelector('.fb-sotto')?.textContent).toBe('tieni la posizione');
    expect(el.querySelector('[data-testid="fb-tempo"]')?.textContent).toBe('0:35');
  });

  it('rt: cronometro m:ss, nessun bottone del timer', () => {
    const el = dom(renderFocusBar({ tipo: 'rt', secondi: 125, label: 'Push up' }, 'attivo'));
    expect(el.querySelector('.fb')?.className).toBe('fb fb--rt');
    expect(el.querySelector('[data-testid="fb-tempo"]')?.textContent).toBe('2:05');
    expect(el.querySelectorAll('.fb-btn')).toHaveLength(0);
  });

  it('seduta: «In corso · 23′ · 8/24 serie», anello serie fatte/serie del giorno, niente −15/+15/✕', () => {
    const el = dom(renderFocusBar({ tipo: 'seduta', minuti: 23, fatte: 8, tot: 24, prossima: 'Chin up · S1/4 · elastico × 5' }, 'libero'));
    expect(el.querySelector('[data-testid="fb-titolo"]')?.textContent).toBe('In corso · 23′ · 8/24 serie');
    expect(el.querySelector('.fb-tempo')?.textContent).toBe('23′');
    expect(el.querySelector('[data-testid="fb-tempo"]')).toBeNull();     // non è un conto: dopo ✕ il tempo sparisce (INV-125)
    expect(el.querySelectorAll('.fb-btn')).toHaveLength(0);
    expect(el.querySelector('.fg')?.getAttribute('stroke-dashoffset')).toBe((2 * Math.PI * 24 * (1 - 8 / 24)).toFixed(1));
  });

  it('schermo: ☀ quando il lock è attivo; «Tocca lo schermo…» quando serve un tocco (bp-2 §7.4)', () => {
    expect(dom(renderFocusBar(recupero, 'attivo')).querySelector('.fb-sole')).not.toBeNull();
    expect(dom(renderFocusBar(recupero, 'libero')).querySelector('.fb-sole')).toBeNull();
    expect(dom(renderFocusBar(recupero, 'serve-tocco')).querySelector('.fb-sotto')?.textContent).toBe('Tocca lo schermo per tenerlo acceso');
  });

  it('i testi passano da esc (INV-225): un\'etichetta con markup resta testo', () => {
    const el = dom(renderFocusBar({ tipo: 'recupero', info: infoTimer({ label: '<img src=x onerror=alert(1)>' }), prossima: '<b>x</b>' }, 'libero'));
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('b.fb-titolo b')).toBeNull();
    expect(el.querySelector('[data-testid="fb-prossima"]')?.textContent).toBe('Prossima: <b>x</b>');
  });

  it('nascosta → stringa vuota; la forma cambia solo con la struttura, non coi secondi', () => {
    expect(renderFocusBar({ tipo: 'nascosta' }, 'libero')).toBe('');
    const a = formaFocusBar(recupero, 'libero');
    const p = 'Hack squat · S2/4 · 10+10 × 6';
    expect(formaFocusBar({ tipo: 'recupero', info: infoTimer({ restanteMs: 5000, frazione: 0.03 }), prossima: p }, 'libero')).toBe(a);
    expect(formaFocusBar(recupero, 'attivo')).not.toBe(a);
    expect(formaFocusBar({ tipo: 'scaduto', info: infoTimer({ scaduto: true }), prossima: p }, 'libero')).not.toBe(a);
  });
});

describe('testi del tempo', () => {
  it('testoMss arrotonda per eccesso (r.2843)', () => {
    expect(testoMss(150_000)).toBe('2:30');
    expect(testoMss(149_001)).toBe('2:30');
    expect(testoMss(0)).toBe('0:00');
    expect(testoMss(-500)).toBe('0:00');
  });
  it('testoDurata per l\'annuncio di avvio', () => {
    expect(testoDurata(150_000)).toBe('2 minuti e 30 secondi');
    expect(testoDurata(60_000)).toBe('1 minuto');
    expect(testoDurata(45_000)).toBe('45 secondi');
    expect(testoDurata(149_400)).toBe('2 minuti e 30 secondi');     // come il conto a schermo, 2:30
    expect([testoDurata(8_200), testoMss(8_200)]).toEqual(['9 secondi', '0:09']);
  });
});
