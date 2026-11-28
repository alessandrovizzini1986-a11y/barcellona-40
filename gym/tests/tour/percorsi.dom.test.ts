// Spotlight Tour, il percorso dell'atleta come dati (D-T1, D-T2, D-T6; SPEC-TOUR §3; CRITICA G4, M2): 8 passi coi
// titoli della missione, ultimo bottone «Inizia a spingere», chiavi di fine, selettori validi e, sull'app disegnata in
// happy-dom con due sedute sintetiche, presenti nel DOM; testi corti; nessun colore scritto a mano nel motore.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERCORSO_ATLETA } from '../../src/app/tour/percorsi.ts';
import { creaServizi } from '../../src/app/servizi.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { archivioFinto, montaGuscio } from '../integrazione/aiuti.ts';

const TOUR = join(import.meta.dirname, '../../src/app/tour');

describe('PERCORSO_ATLETA', () => {
  const p = PERCORSO_ATLETA;
  it('8 passi coi titoli di D-T6, ultimo bottone «Inizia a spingere», chiavi di D-T2', () => {
    expect(p.id).toBe('atleta');
    expect(p.passi.map((x) => x.titolo)).toEqual(['Benvenuto in IronHorse 2.0', 'Avvio seduta, zero fantasmi',
      'Il tastierino da sala', 'Rampa e dischi', 'Focus Bar e schermo acceso', 'Live PR e la volta scorsa',
      'Storico e mappa dei muscoli', 'Backup blindato e Briefing AI']);
    expect(p.ultimo).toBe('Inizia a spingere');
    expect(p.chiaviFine).toEqual(['tour_athlete_v2_done', 'gym_tut_v1']);
    expect(p.vistaFine).toBe('allenamento');
    expect(p.toastFine).toBe(true);
    expect(p.passi.map((x) => x.v)).toEqual(['allenamento', 'allenamento', 'allenamento', 'allenamento', 'allenamento',
      'allenamento', 'storico', 'storico']);
  });

  it('ogni passo ha almeno un bersaglio, un\'icona e un testo corto (≤ 135 caratteri); niente testi «senza dati»', () => {
    for (const x of p.passi) {
      expect(x.bersagli.length, x.titolo).toBeGreaterThan(0);
      expect(x.icona, x.titolo).not.toBe('');
      expect(x.testo.length, x.titolo).toBeLessThanOrEqual(135);
      expect(x.testoSenzaDati, x.titolo).toBeUndefined();
    }
  });

  it('CRITICA G4 / D-T8: il passo della Focus Bar non ha ripieghi (senza recupero la card va al centro)', () => {
    expect(p.passi[4]!.bersagli).toEqual([{ sel: '#focus-bar .fb' }]);
    expect(p.passi[0]!.bersagli[0]).toEqual({ sel: '#hero .top', unione: '#hero .sprog' });
  });

  it('nessun colore scritto a mano nei sorgenti del tour (i colori stanno solo in token.css)', () => {
    const HEX = /(?<![\w-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
    const RGBA = /\b(?:rgba?|hsla?)\(/g;
    for (const f of readdirSync(TOUR).filter((n) => n.endsWith('.ts'))) {
      const t = readFileSync(join(TOUR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(t.match(HEX), f).toBeNull();
      expect(t.match(RGBA), f).toBeNull();
    }
  });
});

describe('i selettori del percorso sull\'app disegnata (happy-dom, dati sintetici)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame'] });
    vi.setSystemTime(new Date('2026-11-16T18:00:00+01:00'));
    localStorage.clear();
    montaGuscio();
  });
  afterEach(() => { vi.useRealTimers(); });

  it('nessun selettore lancia; il primo bersaglio di ogni passo c\'è (tranne la Focus Bar senza seduta)', () => {
    const a = archivioFinto({ stato: stato([
      seduta({ id: '2026-11-10-a', data: '2026-11-10', scheda: 2, settimana: 5, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6), S(17.5, 6), S(17.5, 9)] } }),
      seduta({ id: '2026-11-12-b', data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6), S(-35, 6)] } }),
    ]) });
    const s = creaServizi({ modo: 'proprietario', archivio: a, rapporto: null, doc: document, win: window });
    s.intestazione.disegna();
    s.router.avvia(s.viste, 'allenamento');
    for (const [i, x] of PERCORSO_ATLETA.passi.entries()) {
      s.router.mostra(x.v);
      s.router.assicuraDisegnata(x.v);
      for (const b of x.bersagli) {
        expect(() => document.querySelector(b.sel)).not.toThrow();
        if (b.unione) expect(document.querySelector(b.unione), b.unione).not.toBeNull();
      }
      if (i !== 4) expect(document.querySelector(x.bersagli[0]!.sel), x.titolo).not.toBeNull();
    }
    expect(document.querySelector('#focus-bar')?.hasAttribute('hidden')).toBe(true);
    expect(a.motivi).toEqual([]);
  });
});
