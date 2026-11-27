// Toast (INV-222): testo puro, stili, 2600 ms + 320 ms di uscita.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creaToast } from '../../src/ui/componenti/toast.ts';

let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  host.id = 'toasts';
  host.setAttribute('aria-live', 'polite');
  document.body.appendChild(host);
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('creaToast', () => {
  it('testo con textContent: un tag resta testo (INV-225)', () => {
    creaToast(host)('Sei da <img src=x onerror=alert(1)> 📍', 'good');
    const el = host.querySelector('.toast')!;
    expect(el.className).toBe('toast good');
    expect(el.textContent).toBe('Sei da <img src=x onerror=alert(1)> 📍');
    expect(host.querySelector('img')).toBeNull();
  });

  it('stili good/warn/pr/goal o nessuno; si impilano', () => {
    const t = creaToast(host, document);
    t('a');
    t('b', 'warn');
    t('c', 'pr');
    t('d', 'goal');
    expect([...host.querySelectorAll('.toast')].map((e) => e.className)).toEqual(['toast', 'toast warn', 'toast pr', 'toast goal']);
  });

  it('visibile 2600 ms, poi uscita di 320 ms e rimozione', () => {
    creaToast(host)('ciao');
    const el = host.querySelector('.toast')!;
    vi.advanceTimersByTime(2599);
    expect(el.classList.contains('out')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(el.classList.contains('out')).toBe(true);
    vi.advanceTimersByTime(319);
    expect(host.contains(el)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(host.contains(el)).toBe(false);
  });
});
