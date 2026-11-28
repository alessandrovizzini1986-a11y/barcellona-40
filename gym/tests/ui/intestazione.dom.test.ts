// Intestazione (INV-191, 193, 212, 217–219, 221): saluto, riga data, striscia, 📍, vista trainer, header compatto.
import { afterEach, describe, expect, it } from 'vitest';
import type { Dominio, Sessione } from '../../src/types.ts';
import { creaIntestazione, rigaQuando, saluto, striscia7 } from '../../src/ui/intestazione.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { serviziFinti } from './aiuti.ts';

const ms = (s: string): number => new Date(s).getTime();
const dominioDi = (sessioni: Sessione[]): Dominio => ({ sessioni: () => sessioni }) as unknown as Dominio;

afterEach(() => {
  document.body.innerHTML = '';
  document.body.className = '';
});

describe('saluto (INV-217)', () => {
  it('prima delle 6, delle 12, delle 18, poi sera', () => {
    const a = (h: string): string => saluto(new Date('2026-11-20T' + h + ':00'));
    expect(a('00:00')).toBe('Notturno 🌙');
    expect(a('05:59')).toBe('Notturno 🌙');
    expect(a('06:00')).toBe('Buongiorno ☀️');
    expect(a('11:59')).toBe('Buongiorno ☀️');
    expect(a('12:00')).toBe('Buon pomeriggio 💪');
    expect(a('17:59')).toBe('Buon pomeriggio 💪');
    expect(a('18:00')).toBe('Buonasera 🌆');
    expect(a('23:59')).toBe('Buonasera 🌆');
  });
});

describe('rigaQuando (INV-218)', () => {
  it('«Ven 20 nov · 18:00» con l\'iniziale maiuscola', () => {
    expect(rigaQuando(ms('2026-11-20T18:00:00'), null)).toEqual({ data: 'Ven 20 nov · 18:00', inCorsoMin: null });
    expect(rigaQuando(ms('2026-11-23T07:05:00'), null).data).toBe('Lun 23 nov · 07:05');
  });
  it('minuti in corso arrotondati, mai negativi', () => {
    const t = ms('2026-11-20T18:00:00');
    expect(rigaQuando(t, t - 47 * 60000).inCorsoMin).toBe(47);
    expect(rigaQuando(t, t - 90000).inCorsoMin).toBe(2);
    expect(rigaQuando(t, t + 60000).inCorsoMin).toBe(0);
    expect(rigaQuando(t, 0).inCorsoMin).toBeNull();
  });
});

describe('striscia7 (INV-219)', () => {
  it('da 6 giorni fa a oggi, accesi i giorni con una seduta chiusa con serie fatte', () => {
    const sessioni = [
      seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 8)] } }),
      seduta({ data: '2026-11-18', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6, false)] } }),
      seduta({ data: '2026-11-17', settimana: 6, giorno: 'B', scheda: 2, chiusa: false, esercizi: { 'dip-assistiti': [S(-35, 8)] } }),
      seduta({ data: '2026-11-13', settimana: 5, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 8)] } }),
    ];
    expect(striscia7(dominioDi(sessioni), '2026-11-20')).toEqual([
      { iniziale: 'S', data: '2026-11-14', acceso: false, oggi: false },
      { iniziale: 'D', data: '2026-11-15', acceso: false, oggi: false },
      { iniziale: 'L', data: '2026-11-16', acceso: false, oggi: false },
      { iniziale: 'M', data: '2026-11-17', acceso: false, oggi: false },
      { iniziale: 'M', data: '2026-11-18', acceso: false, oggi: false },
      { iniziale: 'G', data: '2026-11-19', acceso: true, oggi: false },
      { iniziale: 'V', data: '2026-11-20', acceso: false, oggi: true },
    ]);
  });
  it('attraversa il cambio dell\'ora senza saltare giorni', () => {
    expect(striscia7(dominioDi([]), '2026-10-28').map((g) => g.data))
      .toEqual(['2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27', '2026-10-28']);
  });
});

function montaTestata(): HTMLElement {
  const h = document.createElement('header');
  h.id = 'testata';
  h.className = 'top';
  document.body.appendChild(h);
  return h;
}

describe('creaIntestazione', () => {
  it('proprietario: saluto, data con i minuti in corso, striscia, 📍 e «?» con gli id della 1.0', () => {
    const t = ms('2026-11-20T18:00:00');
    const sessioni = [seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { x: [S(10, 6)] } })];
    const f = serviziFinti({ stato: stato(sessioni), adesso: t, inCorso: { id: 'q', inizio: t - 47 * 60000 } });
    const host = montaTestata();
    creaIntestazione(host, f.s).disegna();
    expect(host.querySelector('#hiText')?.textContent).toBe('Buonasera 🌆');
    expect(host.querySelector('#whenText')?.innerHTML).toBe('Ven 20 nov · 18:00 · <b>47′ in corso</b>');
    expect(host.querySelectorAll('#week .d').length).toBe(7);
    expect(host.querySelectorAll('#week .d.did').length).toBe(1);
    expect(host.querySelector('#week .d:last-child')?.classList.contains('today')).toBe(true);
    expect(host.querySelector('#week')?.getAttribute('aria-label')).toBe('Ultimi 7 giorni');
    const posto = host.querySelector<HTMLElement>('#placeBtn')!;
    expect(posto.getAttribute('aria-label')).toBe('Rileva la palestra');
    expect(host.querySelector('#placeName')?.textContent).toBe('Rileva');
    const aiuto = host.querySelector<HTMLElement>('#btnHelp')!;
    expect(aiuto.classList.contains('noshare')).toBe(true);
    expect(aiuto.getAttribute('aria-label')).toBe('Tour guidato');              // D-T5b: il «?» apre lo Spotlight Tour
    expect(host.querySelector('img.avatar')?.getAttribute('src')).toBe('ale.jpg');
  });

  it('senza seduta in corso niente minuti; 📍 acceso col luogo riconosciuto (testo, non HTML) o «Posizione off»', () => {
    const f = serviziFinti();
    const host = montaTestata();
    const i = creaIntestazione(host, f.s);
    i.disegna();
    expect(host.querySelector('#whenText')?.innerHTML).toBe('Ven 20 nov · 18:00');
    f.s.ui.luogoAttuale = { id: 'l1', nome: '<b>Palestra</b>' };
    i.aggiorna();
    expect(host.querySelector('#placeBtn')?.classList.contains('on')).toBe(true);
    expect(host.querySelector('#placeName')?.textContent).toBe('<b>Palestra</b>');
    expect(host.querySelector('#placeName b')).toBeNull();
    f.s.ui.luogoAttuale = null;
    f.stato.pref.geo = false;
    i.aggiorna();
    expect(host.querySelector('#placeBtn')?.classList.contains('on')).toBe(false);
    expect(host.querySelector('#placeName')?.textContent).toBe('Posizione off');
  });

  it('tocco su 📍: vibrazione tap e rilevamento interattivo (INV-212); «?» non fa nulla qui (lo collega P12)', () => {
    const f = serviziFinti();
    const host = montaTestata();
    creaIntestazione(host, f.s).disegna();
    host.querySelector<HTMLElement>('#placeName')!.click();
    expect(f.vibra).toHaveBeenCalledWith('tap', 'tocco');
    expect(f.rileva).toHaveBeenCalledWith(true);
    host.querySelector<HTMLElement>('#btnHelp')!.click();
    expect(f.rileva).toHaveBeenCalledTimes(1);
    expect(f.vibra).toHaveBeenCalledTimes(1);
  });

  it('aggiorna() non sostituisce i bottoni (gli ascoltatori di P12 su #btnHelp restano)', () => {
    const f = serviziFinti();
    const host = montaTestata();
    const i = creaIntestazione(host, f.s);
    i.disegna();
    const aiuto = host.querySelector('#btnHelp');
    i.aggiorna();
    expect(host.querySelector('#btnHelp')).toBe(aiuto);
  });

  it('vista trainer: saluto fisso anche dopo i 30 s (INV-191), niente 📍 (INV-193), nessun servizio nullo chiamato', () => {
    let t = ms('2026-11-20T09:00:00');
    const f = serviziFinti({ modo: 'trainer' });
    f.s.adesso = () => t;
    const host = montaTestata();
    const i = creaIntestazione(host, f.s);
    i.disegna();
    expect(host.querySelector('#hiText')?.textContent).toBe('Allenamenti di Ale');
    t += 31000;
    i.aggiorna();
    expect(host.querySelector('#hiText')?.textContent).toBe('Allenamenti di Ale');
    expect(host.querySelector('#whenText')?.textContent).toBe('Ven 20 nov · 09:00');
    expect(host.querySelector('#placeBtn')).toBeNull();
    expect(host.querySelector('#btnHelp.noshare')).not.toBeNull();
  });

  it('header compatto oltre 60 px di scorrimento (INV-221)', () => {
    const f = serviziFinti();
    creaIntestazione(montaTestata(), f.s).disegna();
    const win = document.defaultView!;
    Object.defineProperty(win, 'scrollY', { value: 61, configurable: true });
    win.dispatchEvent(new Event('scroll'));
    expect(document.body.classList.contains('scrolled')).toBe(true);
    Object.defineProperty(win, 'scrollY', { value: 60, configurable: true });
    win.dispatchEvent(new Event('scroll'));
    expect(document.body.classList.contains('scrolled')).toBe(false);
  });
});
