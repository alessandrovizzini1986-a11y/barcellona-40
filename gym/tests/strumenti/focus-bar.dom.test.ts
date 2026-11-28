// Focus Bar come componente (contratto §3.11, §5.3; bp-3 §8.4–§8.5; bp-2 §9; C-14, C-16, C-18, D-10): VistaTimer,
// disegno incrementale, −15/+15/✕ da esegui con lo schermo nel gesto, corpo → vaiAllaSerie, seduta solo se in corso,
// nascosta col cassetto aperto, annunci all'avvio e alla fine del recupero.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BersaglioCassetto, Sessione, StatoTimer } from '../../src/types.ts';
import { EVENTO_CASSETTO, creaFocusBar } from '../../src/ui/strumenti/focus-bar.ts';
import { S, stato } from '../fabbrica/sintetico.ts';
import { giorno, infoTimer, sedutaAperta, senzaErrori, serviziFinti, type Finti } from './aiuti.ts';

let host: HTMLElement;
let f: Finti;
let fb: ReturnType<typeof creaFocusBar>;
const SEDUTA: Sessione = sedutaAperta({ esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(null, null, false), S(null, null, false)], 'chin-up': [S(null, 5)] } });
const q = (sel: string): HTMLElement | null => host.querySelector<HTMLElement>(sel);

function monta(o: { sessioni?: Sessione[]; modo?: 'proprietario' | 'trainer'; adesso?: number } = {}): void {
  f = serviziFinti({ stato: stato(o.sessioni ?? [SEDUTA]), ...(o.modo ? { modo: o.modo } : {}), ...(o.adesso ? { adesso: o.adesso } : {}) });
  f.imposta.prossima = 'Hack squat · S3/4 · 10+10 × 6';
  fb = creaFocusBar(host, () => f.s);
}

beforeEach(() => {
  document.body.innerHTML = '<aside id="focus-bar"></aside><div id="annunci" aria-live="polite"></div>';
  host = document.getElementById('focus-bar')!;
});
afterEach(async () => {
  fb.distruggi();
  document.body.innerHTML = '';
  await senzaErrori(f);
});

/** Lo stato del motore (P05) per un recupero da 150 s partito a `inizio`; `dieci` come lo mette il motore a 10 s. */
const recupero = (o: { id?: string; inizio: number; tot?: number; dieci?: boolean }): StatoTimer => {
  const tot = o.tot ?? 150;
  return { fine: o.inizio + tot * 1000, tot, label: 'Hack squat', v: 2, id: o.id ?? 't1', tipo: 'recupero', inizio: o.inizio,
    ...(o.dieci ? { dieci: 1 as const } : {}) };
};
/** L'info che l'esecutore degli effetti passa alla barra per quello stato, `restanteMs` prima della fine. */
const infoDa = (t: StatoTimer, restanteMs: number) =>
  infoTimer({ restanteMs, totMs: t.tot * 1000, frazione: restanteMs / (t.tot * 1000), scaduto: restanteMs <= 0 });

describe('VistaTimer (P05 → P09)', () => {
  it('nascosta senza timer né seduta; timer(info) → recupero con tempo, titolo, prossima da testoProssima (C-14)', () => {
    monta({ sessioni: [] });
    fb.aggiorna();
    expect(host.hidden).toBe(true);
    fb.timer(infoTimer());
    expect(host.hidden).toBe(false);
    expect(q('.fb')?.className).toBe('fb fb--recupero');
    expect(q('[data-testid="fb-tempo"]')?.textContent).toBe('1:12');
    expect(q('[data-testid="fb-titolo"]')?.textContent).toBe('Recupero · Hack squat');
    expect(q('[data-testid="fb-prossima"]')?.textContent).toBe('Prossima: Hack squat · S3/4 · 10+10 × 6');
    expect(host.getAttribute('aria-label')).toBe('Recupero e prossima serie');
  });

  it('disegno incrementale: a ogni secondo cambiano testo e anello, i bottoni restano gli stessi nodi', () => {
    monta({ sessioni: [] });
    fb.timer(infoTimer());
    const meno = q('[data-a="fb-meno15"]');
    fb.timer(infoTimer({ restanteMs: 71_000, frazione: 0.47 }));
    expect(q('[data-a="fb-meno15"]')).toBe(meno);
    expect(q('[data-testid="fb-tempo"]')?.textContent).toBe('1:11');
    expect(q('.fg')?.getAttribute('stroke-dashoffset')).toBe((2 * Math.PI * 24 * 0.53).toFixed(1));
    fb.timer(infoTimer({ restanteMs: 0, frazione: 0, scaduto: true, cavallo: true, lampo: true }));
    expect(q('.fb')?.className).toBe('fb fb--scaduto lampo');
    expect(q('[data-testid="fb-tempo"]')?.innerHTML).toBe('VAI<i>CAVALLO</i>');
    fb.timer(infoTimer({ restanteMs: 0, frazione: 0, scaduto: true, cavallo: true, lampo: false }));
    expect(q('.fb')?.className).toBe('fb fb--scaduto');
  });

  it('timer della rampa con annuncio (C-18): la prossima è il testo dell\'annuncio, non testoProssima', () => {
    monta({ sessioni: [] });
    f.imposta.timer = { fine: f.s.adesso() + 40_000, tot: 60, label: 'Rampa · Hack squat', tipo: 'rampa',
      annuncio: { testo: 'Rampa · passo 2/3 · 40 kg × 5', frase: 'Passo di rampa: 40 per 5' } };
    fb.timer(infoTimer({ tipo: 'rampa', label: 'Rampa · Hack squat', restanteMs: 40_000, totMs: 60_000, frazione: 0.66 }));
    expect(q('[data-testid="fb-prossima"]')?.textContent).toBe('Prossima: Rampa · passo 2/3 · 40 kg × 5');
    expect(q('[data-testid="fb-titolo"]')?.textContent).toBe('Rampa · Hack squat');
  });

  it('annunci in #annunci all\'avvio, a dieci e alla fine del recupero, una volta ciascuno, mai a ogni secondo', () => {
    monta({ sessioni: [] });
    const zona = document.getElementById('annunci')!;
    const t = recupero({ inizio: f.s.adesso() });
    f.imposta.timer = t;
    fb.timer(infoDa(t, 150_000));
    expect(zona.textContent).toBe('Recupero, 2 minuti e 30 secondi');
    zona.textContent = '';
    fb.timer(infoDa(t, 149_000));
    fb.timer(infoDa(t, 10_400));                    // il motore non ha ancora dato il segnale
    expect(zona.textContent).toBe('');
    f.imposta.timer = { ...t, dieci: 1 };
    fb.timer(infoDa(t, 10_000));
    expect(zona.textContent).toBe('Dieci secondi');
    zona.textContent = '';
    fb.timer(infoDa(t, 9_000));
    expect(zona.textContent).toBe('');
    fb.timer(infoDa(t, 0));
    expect(zona.textContent).toBe('Recupero finito. Prossima: Hack squat · S3/4 · 10+10 × 6');
    zona.textContent = '';
    fb.timer(infoTimer({ restanteMs: 0, frazione: 0, scaduto: true, lampo: false }));
    expect(zona.textContent).toBe('');
  });

  it('aprire e chiudere il cassetto a 9 s dalla fine non riannuncia l\'avvio; ±15 nemmeno, un timer nuovo sì', () => {
    monta({ sessioni: [] });
    const zona = document.getElementById('annunci')!;
    const t = recupero({ inizio: f.s.adesso() - 141_000, dieci: true });
    f.imposta.timer = t;
    fb.timer(infoDa(t, 9_000));                     // visto per la prima volta (ricarica): il tempo che resta, niente «dieci»
    expect(zona.textContent).toBe('Recupero, 9 secondi');
    zona.textContent = '';
    f.imposta.cassetto = { exId: 'hack-squat', i: 2, campo: 'kg' };
    document.dispatchEvent(new CustomEvent(EVENTO_CASSETTO));
    expect(host.hidden).toBe(true);
    f.imposta.cassetto = null;
    document.dispatchEvent(new CustomEvent(EVENTO_CASSETTO));
    expect(host.hidden).toBe(false);
    expect(zona.textContent).toBe('');
    const piu15 = { ...t, fine: t.fine + 15_000, tot: t.tot + 15 };
    f.imposta.timer = piu15;                        // +15: stesso id, stesso inizio
    fb.timer(infoDa(piu15, 24_000));
    expect(zona.textContent).toBe('');
    const nuovo = recupero({ id: 't2', inizio: f.s.adesso(), tot: 90 });
    f.imposta.timer = nuovo;
    fb.timer(infoDa(nuovo, 90_000));
    expect(zona.textContent).toBe('Recupero, 1 minuto e 30 secondi');
  });

  it('«Dieci secondi» arrivato col cassetto aperto: chiudendolo a 3 s dalla fine si tace', () => {
    monta({ sessioni: [] });
    const zona = document.getElementById('annunci')!;
    const t = recupero({ inizio: f.s.adesso() - 60_000 });
    f.imposta.timer = t;
    fb.timer(infoDa(t, 90_000));
    f.imposta.cassetto = { exId: 'hack-squat', i: 2, campo: 'kg' };
    f.imposta.timer = { ...t, dieci: 1 };
    fb.timer(infoDa(t, 10_000));                    // nascosta: niente annunci
    zona.textContent = '';
    f.imposta.cassetto = null;
    fb.timer(infoDa(t, 3_000));
    expect(host.hidden).toBe(false);
    expect(zona.textContent).toBe('');
  });

  it('+15 dopo il «dieci»: il nucleo toglie il segnale, il motore lo ridà a 10 s e l\'annuncio torna, come la voce', () => {
    monta({ sessioni: [] });
    const zona = document.getElementById('annunci')!;
    const t = recupero({ inizio: f.s.adesso() - 140_000 });
    f.imposta.timer = t;
    fb.timer(infoDa(t, 10_400));
    f.imposta.timer = { ...t, dieci: 1 };
    fb.timer(infoDa(t, 10_000));
    expect(zona.textContent).toBe('Dieci secondi');
    zona.textContent = '';
    const piu15 = { ...t, fine: t.fine + 15_000, tot: t.tot + 15 };   // senzaSegnali: niente `dieci`, stesso inizio
    f.imposta.timer = piu15;
    fb.timer(infoDa(piu15, 24_000));
    expect(zona.textContent).toBe('');
    f.imposta.timer = { ...piu15, dieci: 1 };
    fb.timer(infoDa(piu15, 10_000));
    expect(zona.textContent).toBe('Dieci secondi');
    zona.textContent = '';
    fb.timer(infoDa(piu15, 9_000));                 // una volta sola per segnale
    expect(zona.textContent).toBe('');
  });
});

describe('gesti (D-10, INV-125, bp-2 §7.3)', () => {
  it('−15 / +15 / ✕ passano da esegui, vibrano «tap» e aggiornano lo schermo nel gesto; il corpo va alla serie', () => {
    monta({ sessioni: [] });
    fb.timer(infoTimer());
    q('[data-a="fb-meno15"]')?.click();
    q('[data-a="fb-piu15"]')?.click();
    q('[data-a="fb-stop"]')?.click();
    expect(f.eseguiti).toEqual(['fb.meno15', 'fb.piu15', 'fb.stop']);
    expect(f.motore.aggiungi.mock.calls).toEqual([[-15], [15]]);
    expect(f.motore.ferma).toHaveBeenCalledTimes(1);
    expect(f.vibra.mock.calls).toEqual([['tap', 'tocco'], ['tap', 'tocco'], ['tap', 'tocco']]);
    expect(f.schermo.tocco).toHaveBeenCalledTimes(3);
    expect(f.schermo.aggiorna).toHaveBeenCalledTimes(3);
    q('[data-a="fb-vai"]')?.click();
    expect(f.vai).toHaveBeenCalledTimes(1);
    expect(f.modifiche).toEqual([]);
  });

  it('a timer scaduto «−15» è disattivato e non fa nulla', () => {
    monta({ sessioni: [] });
    fb.timer(infoTimer({ restanteMs: 0, frazione: 0, scaduto: true }));
    q('[data-a="fb-meno15"]')?.click();
    expect(f.motore.aggiungi).not.toHaveBeenCalled();
  });
});

describe('seduta, RT, cassetto (C-16, bp-3 §8.2)', () => {
  it('seduta in corso: «In corso · 23′ · 3/N serie», persistente; dopo il timer si torna a seduta', () => {
    monta();
    f.imposta.inCorso = { id: 's1', inizio: SEDUTA.inizio ?? 0 };
    fb.aggiorna();
    const tot = giorno(2, 'A', 6).esercizi.reduce((n, e) => n + e.serie, 0);
    expect(q('.fb')?.className).toBe('fb fb--seduta');
    expect(q('[data-testid="fb-titolo"]')?.textContent).toBe('In corso · 23′ · 3/' + String(tot) + ' serie');
    expect(host.querySelectorAll('.fb-btn')).toHaveLength(0);
    fb.timer(infoTimer());
    expect(q('.fb')?.className).toBe('fb fb--recupero');
    fb.timer(null);
    expect(q('.fb')?.className).toBe('fb fb--seduta');
  });

  it('una seduta aperta ma «dimenticata» (sedutaInCorso null) non accende la barra', () => {
    monta();
    f.imposta.inCorso = null;
    fb.aggiorna();
    expect(host.hidden).toBe(true);
    expect(host.innerHTML).toBe('');
  });

  it('cronometro RT in corsa nella seduta → stato rt col tempo accumulato più la corsa in atto (r.2608)', () => {
    const adesso = new Date('2026-09-07T18:00:00').getTime();
    const rt = sedutaAperta({ id: 's2', giorno: 'B', scheda: 1, inizio: adesso - 600_000,
      rt: { 'push-up-ginocchia': { reps: null, sec: 60, start: adesso - 65_000 } } });
    monta({ sessioni: [rt], adesso });
    f.imposta.inCorso = { id: 's2', inizio: rt.inizio ?? 0 };
    fb.aggiorna();
    expect(q('.fb')?.className).toBe('fb fb--rt');
    expect(q('[data-testid="fb-tempo"]')?.textContent).toBe('2:05');
    expect(q('[data-testid="fb-titolo"]')?.textContent).toBe('Push up con ginocchia a terra');
    expect(host.querySelectorAll('.fb-btn')).toHaveLength(0);
  });

  it('col cassetto aperto è nascosta; alla chiusura (evento sul documento) torna subito', () => {
    monta();
    f.imposta.inCorso = { id: 's1', inizio: SEDUTA.inizio ?? 0 };
    const b: BersaglioCassetto = { exId: 'hack-squat', i: 2, campo: 'kg' };
    f.imposta.cassetto = b;
    fb.timer(infoTimer());
    expect(host.hidden).toBe(true);
    f.imposta.cassetto = null;
    document.dispatchEvent(new CustomEvent(EVENTO_CASSETTO));
    expect(host.hidden).toBe(false);
    expect(q('.fb')?.className).toBe('fb fb--recupero');
  });

  it('☀ compare quando il lock diventa attivo (suCambio dello schermo)', () => {
    monta({ sessioni: [] });
    fb.timer(infoTimer());
    expect(q('.fb-sole')).toBeNull();
    f.schermo.cambia('attivo');
    expect(q('.fb-sole')).not.toBeNull();
  });

  it('in vista trainer resta nascosta e non interroga i servizi nulli', () => {
    monta({ modo: 'trainer' });
    f.s.allenamento.sedutaInCorso = () => { throw new Error('servizio nullo chiamato in vista trainer'); };
    fb.timer(infoTimer());
    fb.aggiorna();
    expect(host.hidden).toBe(true);
  });

  it('binding tardivo (D-04): crearla non chiama i Servizi, che P12 può non avere ancora finito di costruire', () => {
    const vuoto = creaFocusBar(document.createElement('div'), () => { throw new Error('Servizi non ancora pronti'); });
    vuoto.distruggi();
    monta({ sessioni: [] });
    expect(host.hidden).toBe(true);
  });

  it('distruggi toglie gli ascoltatori: i clic non arrivano più', () => {
    monta({ sessioni: [] });
    fb.timer(infoTimer());
    const stop = q('[data-a="fb-stop"]');
    fb.distruggi();
    stop?.click();
    expect(f.motore.ferma).not.toHaveBeenCalled();
    expect(host.hidden).toBe(true);
  });
});
