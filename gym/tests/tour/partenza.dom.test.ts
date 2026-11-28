// Spotlight Tour, partenza automatica (D-T2, D-T4): le condizioni lette in sola lettura sui servizi veri con un archivio
// finto (guscio vero di gym/index.html in happy-dom, dati sintetici). Nessuna chiamata modifica l'archivio.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BersaglioCassetto } from '../../src/types.ts';
import { azzeraDiagnostica, leggiDiagnostica } from '../../src/errori/diagnostica.ts';
import { puoPartireAtleta, tourDaVedere } from '../../src/app/tour/partenza.ts';
import { creaServizi, type ServiziApp } from '../../src/app/servizi.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { archivioFinto, montaGuscio, type ArchivioFinto } from '../integrazione/aiuti.ts';

const ORA = new Date('2026-11-16T18:00:00+01:00');
const CHIUSA = seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } });
/** La seduta di oggi, aperta da 15′, con le serie date (come fantasmi.spec.ts). */
const aperta = (serie: ReturnType<typeof S>[]) => seduta({ id: '2026-11-16-a', data: '2026-11-16', scheda: 2, settimana: 6, giorno: 'A',
  chiusa: false, inizio: ORA.getTime() - 15 * 60_000, esercizi: { 'hack-squat': serie } });

let a: ArchivioFinto;
let s: ServiziApp;
const crea = (sessioni = [CHIUSA]): void => {
  a = archivioFinto({ stato: stato(sessioni) });
  s = creaServizi({ modo: 'proprietario', archivio: a, rapporto: null, doc: document, win: window });
  s.intestazione.disegna();
  s.router.avvia(s.viste, 'allenamento');
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame'] });
  vi.setSystemTime(ORA);
  azzeraDiagnostica();
  localStorage.clear();
  montaGuscio();
});
afterEach(() => {
  expect(a.motivi).toEqual([]);                            // la partenza non scrive mai
  Reflect.deleteProperty(document, 'visibilityState');
  vi.useRealTimers();
});

describe('puoPartireAtleta (D-T4)', () => {
  it('vero sul caso pulito', () => {
    crea();
    expect(puoPartireAtleta(s, document)).toBe(true);
  });

  it('falso con una seduta aperta con una serie spuntata; vero con una seduta avviata senza spunte', () => {
    crea([CHIUSA, aperta([S(20, 6), S(null, null, false)])]);
    expect(puoPartireAtleta(s, document)).toBe(false);
    crea([CHIUSA, aperta([S(null, null, false), S(null, null, false)])]);
    expect(puoPartireAtleta(s, document)).toBe(true);
  });

  it('falso con un recupero o un RT in corsa', () => {
    crea();
    vi.spyOn(s.motore, 'attivo').mockReturnValueOnce(true);
    expect(puoPartireAtleta(s, document)).toBe(false);
    vi.spyOn(s.allenamento, 'rtInCorsa').mockReturnValueOnce(true);
    expect(puoPartireAtleta(s, document)).toBe(false);
    expect(puoPartireAtleta(s, document)).toBe(true);
  });

  it('falso col cassetto, la modalità trainer 🔍 o un foglio aperti', () => {
    crea();
    vi.spyOn(s.cassetto, 'aperto').mockReturnValueOnce({ exId: 'hack-squat', i: 0, campo: 'kg' } as unknown as BersaglioCassetto);
    expect(puoPartireAtleta(s, document)).toBe(false);
    s.ui.focus.aperto = true;
    expect(puoPartireAtleta(s, document)).toBe(false);
    s.ui.focus.aperto = false;
    const f = document.createElement('div');
    f.className = 'sheet';
    document.getElementById('sheetHost')?.append(f);
    expect(puoPartireAtleta(s, document)).toBe(false);
    f.remove();
    expect(puoPartireAtleta(s, document)).toBe(true);
  });

  it('falso a pagina nascosta e in vista trainer', () => {
    crea();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    expect(puoPartireAtleta(s, document)).toBe(false);
    Reflect.deleteProperty(document, 'visibilityState');
    const t = creaServizi({ modo: 'trainer', archivio: archivioFinto({ solaLettura: true }), rapporto: null, doc: document, win: window });
    expect(puoPartireAtleta(t, document)).toBe(false);
  });
});

describe('tourDaVedere (D-T2)', () => {
  it('da vedere senza storage, con un getItem che lancia (e una voce in diagnostica), con una chiave diversa da «1»', () => {
    crea();
    expect(tourDaVedere(null, 'tour_athlete_v2_done')).toBe(true);
    expect(tourDaVedere({ getItem: () => { throw new Error('storage negato'); } }, 'tour_athlete_v2_done')).toBe(true);
    expect(leggiDiagnostica().some((v) => v.dove === 'tour' && v.messaggio.includes('storage negato'))).toBe(true);
    expect(tourDaVedere({ getItem: () => '0' }, 'tour_athlete_v2_done')).toBe(true);
    expect(tourDaVedere({ getItem: () => null }, 'tour_athlete_v2_done')).toBe(true);
    expect(tourDaVedere({ getItem: (k) => (k === 'tour_athlete_v2_done' ? '1' : null) }, 'tour_athlete_v2_done')).toBe(false);
  });
});
