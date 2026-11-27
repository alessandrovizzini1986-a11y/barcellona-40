// Avviso «recupero perso» (bp-2 §8.6, T-TM-16, N-02): testi puri e comportamento nel DOM.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHIUSURA_AVVISO_MS, creaAvvisoPerso, testoAvvisoPerso } from '../../src/timer/avviso-perso.ts';
import type { DatiAvvisoPerso } from '../../src/timer/avviso-perso.ts';

const FINE = new Date('2026-11-20T18:42:10').getTime();
const PROSSIMA = 'Hack squat · S3/4 · 22,5 × 6';
const rec: DatiAvvisoPerso = { tipo: 'recupero', fineAlle: FINE, label: 'Hack squat', prossima: PROSSIMA };

describe('T-TM-16 testoAvvisoPerso', () => {
  it('«poco fa» sotto il minuto, «4 min fa», niente «fa» oltre 60 minuti', () => {
    expect(testoAvvisoPerso(rec, FINE + 59_000)).toEqual({
      titolo: '⏱ Recupero finito alle 18:42', dettaglio: 'poco fa · Prossima: ' + PROSSIMA,
    });
    expect(testoAvvisoPerso(rec, FINE + 4 * 60_000 + 30_000).dettaglio).toBe('4 min fa · Prossima: ' + PROSSIMA);
    expect(testoAvvisoPerso(rec, FINE + 60 * 60_000).dettaglio).toBe('60 min fa · Prossima: ' + PROSSIMA);
    expect(testoAvvisoPerso(rec, FINE + 61 * 60_000).dettaglio).toBe('Prossima: ' + PROSSIMA);
    expect(testoAvvisoPerso({ ...rec, prossima: null }, FINE + 61 * 60_000).dettaglio).toBe('');
  });
  it('plank con serie segnata e recupero finito; plank senza serie (C-13)', () => {
    const p: DatiAvvisoPerso = { tipo: 'plank', fineAlle: FINE, label: 'Plank', plankSerie: 2, fineRecuperoAlle: FINE + 60_000, prossima: null };
    expect(testoAvvisoPerso(p, FINE + 3 * 60_000)).toEqual({
      titolo: '⏱ Plank finito alle 18:42 · serie 2 segnata · recupero finito alle 18:43', dettaglio: '2 min fa',
    });
    expect(testoAvvisoPerso({ tipo: 'plank', fineAlle: FINE, label: 'Plank', prossima: null }, FINE).titolo).toBe('⏱ Plank finito alle 18:42');
  });
  it('riscaldamento, stretching e rampa: «Timer {label} finito alle hh:mm»', () => {
    expect(testoAvvisoPerso({ ...rec, tipo: 'riscaldamento', label: 'Cyclette' }, FINE).titolo).toBe('⏱ Timer Cyclette finito alle 18:42');
    expect(testoAvvisoPerso({ ...rec, tipo: 'stretching', label: 'Stretching' }, FINE).titolo).toBe('⏱ Timer Stretching finito alle 18:42');
    expect(testoAvvisoPerso({ ...rec, tipo: 'rampa', label: 'Rampa · Hack squat' }, FINE).titolo).toBe('⏱ Timer Rampa · Hack squat finito alle 18:42');
  });
});

describe('creaAvvisoPerso', () => {
  let host: HTMLElement;
  let ora = FINE;
  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement('div');
    host.id = 'avviso-perso';
    document.body.appendChild(host);
    ora = FINE;
  });
  afterEach(() => {
    vi.useRealTimers();
    host.remove();
  });

  it('nascosto all\'inizio; mostra titolo, dettaglio e OK con role=status, testi come testo (niente HTML)', () => {
    const a = creaAvvisoPerso(host, { vaiAllaSerie: () => undefined, ora: () => ora });
    expect(host.hidden).toBe(true);
    expect(host.getAttribute('role')).toBe('status');
    a.mostra({ ...rec, label: '<b>x</b>', tipo: 'stretching' }, FINE + 4 * 60_000);
    expect(host.hidden).toBe(false);
    expect(a.aperto()).toBe(true);
    expect(host.querySelector('[data-testid="avviso-perso-titolo"]')?.textContent).toBe('⏱ Timer <b>x</b> finito alle 18:42');
    expect(host.querySelector('b')).toBeNull();
    expect(host.querySelector('[data-a="avviso-ok"]')?.textContent).toBe('OK');
  });
  it('OK chiude; un tocco sul corpo porta alla serie', () => {
    const vai = vi.fn();
    const a = creaAvvisoPerso(host, { vaiAllaSerie: vai, ora: () => ora });
    a.mostra(rec, FINE);
    host.querySelector<HTMLElement>('.ap-titolo')?.click();
    expect(vai).toHaveBeenCalledTimes(1);
    expect(a.aperto()).toBe(true);
    host.querySelector<HTMLElement>('[data-a="avviso-ok"]')?.click();
    expect(a.aperto()).toBe(false);
    expect(host.hidden).toBe(true);
    expect(vai).toHaveBeenCalledTimes(1);
  });
  it('il dettaglio segue l\'orologio finché l\'avviso è aperto: dopo 25 minuti non dice più «poco fa»', () => {
    vi.setSystemTime(FINE);
    const a = creaAvvisoPerso(host, { vaiAllaSerie: () => undefined, ora: () => Date.now() });
    a.mostra(rec, FINE + 20_000);
    const dettaglio = (): string | null | undefined => host.querySelector('.ap-dettaglio')?.textContent;
    expect(dettaglio()).toBe('poco fa · Prossima: ' + PROSSIMA);
    vi.advanceTimersByTime(59_999);
    expect(dettaglio()).toBe('poco fa · Prossima: ' + PROSSIMA);
    vi.advanceTimersByTime(1);
    expect(dettaglio()).toBe('1 min fa · Prossima: ' + PROSSIMA);
    vi.advanceTimersByTime(24 * 60_000);
    expect(dettaglio()).toBe('25 min fa · Prossima: ' + PROSSIMA);
    const ok = host.querySelector('[data-a="avviso-ok"]');
    vi.advanceTimersByTime(60_000);
    expect(host.querySelector('[data-a="avviso-ok"]')).toBe(ok);            // si aggiorna il testo, non tutto il banner
    vi.advanceTimersByTime(5 * 60_000);
    expect(a.aperto()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('oltre 60 minuti senza prossima il dettaglio sparisce', () => {
    vi.setSystemTime(FINE + 59 * 60_000 + 30_000);
    const a = creaAvvisoPerso(host, { vaiAllaSerie: () => undefined, ora: () => Date.now() });
    a.mostra({ ...rec, prossima: null }, Date.now());
    const p = host.querySelector<HTMLElement>('.ap-dettaglio');
    expect(p?.textContent).toBe('59 min fa');
    vi.advanceTimersByTime(2 * 60_000);
    expect(p?.hidden).toBe(true);
    expect(a.aperto()).toBe(true);
  });
  it('si chiude da solo dopo 30 minuti (anche se il timeout non scatta da nascosta)', () => {
    const a = creaAvvisoPerso(host, { vaiAllaSerie: () => undefined, ora: () => ora });
    a.mostra(rec, FINE);
    vi.advanceTimersByTime(CHIUSURA_AVVISO_MS);
    expect(a.aperto()).toBe(false);
    a.mostra(rec, FINE);
    vi.clearAllTimers();
    ora = FINE + CHIUSURA_AVVISO_MS;
    expect(a.aperto()).toBe(false);
    expect(host.hidden).toBe(true);
  });
});
