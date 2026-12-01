// Spotlight Tour, i percorsi come dati (D-T1, D-T2, D-T3, D-T6; SPEC-TOUR §3; CRITICA G4, M2): 8 passi atleta e 5
// trainer coi titoli della missione, ultimo bottone «Inizia a spingere» / «Chiudi Tour», chiavi di fine, selettori
// validi e, sull'app disegnata in happy-dom con sedute sintetiche (anche in vista trainer, con dati, vuota e in
// errore), presenti nel DOM; testi corti; nessun colore scritto a mano nel motore.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Stato } from '../../src/types.ts';
import { PERCORSO_ATLETA, PERCORSO_NOVITA_TRAINER, PERCORSO_TRAINER } from '../../src/app/tour/percorsi.ts';
import { disegnaBannerTrainer } from '../../src/app/trainer.ts';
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
    expect(p.passi[4]!.bersagli).toEqual([{ sel: '#focus-bar .fb', margineV: 3 }]);   // margineV: niente striscia di pagina sotto la barra
    expect(p.passi[0]!.bersagli[0]).toEqual({ sel: '#hero .top', unione: '#hero .sprog', cima: true });   // cima: la card copre il fondo, non l'anello (giro 2)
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

describe('PERCORSO_TRAINER', () => {
  const p = PERCORSO_TRAINER;
  it('6 passi coi titoli di D-T6 e la novità al 4°, ultimo bottone «Chiudi Tour», solo le due chiavi del trainer (D-T3), niente vista di fine', () => {
    expect(p.id).toBe('trainer');
    expect(p.passi.map((x) => x.titolo)).toEqual(['Vista trainer: sola lettura', 'La chiave è nel link',
      'Colpo d\'occhio e stalli', 'Novità, su tua richiesta', 'Muscoli e progressione', 'Report e PDF']);
    expect(p.ultimo).toBe('Chiudi Tour');
    expect(p.chiaviFine).toEqual(['tour_trainer_v2_done', 'tour_trainer_novita_hub_done']);
    expect(p.vistaFine).toBeNull();
    expect(p.toastFine).toBe(false);
  });

  it('solo Storico e Report (la Scheda non c\'è in vista trainer); «senza dati» in tutti i passi tranne il 2 (CRITICA M2d, D-T6)', () => {
    expect(p.passi.map((x) => x.v)).toEqual(['storico', 'storico', 'storico', 'storico', 'storico', 'report']);
    expect(p.passi.map((x) => x.testoSenzaDati !== undefined)).toEqual([true, false, true, true, true, true]);
    for (const x of p.passi) {
      expect(x.bersagli.length, x.titolo).toBeGreaterThan(0);
      expect(x.icona, x.titolo).not.toBe('');
      expect(x.testo.length, x.titolo).toBeLessThanOrEqual(135);
      expect((x.testoSenzaDati ?? '').length, x.titolo).toBeLessThanOrEqual(135);
    }
  });

  it('D-T6: i testi dicono la funzione vera (chiave nel link, niente MEV/MAV/MRV, «Salva PDF»); il «?» si nomina', () => {
    const tutti = p.passi.map((x) => x.testo + ' ' + (x.testoSenzaDati ?? '')).join(' ');
    expect(tutti).toContain('#k=');
    expect(tutti).toContain('«?»');
    expect(tutti).toContain('«Salva PDF»');
    expect(tutti).not.toMatch(/MEV|MAV|MRV|RIR medio/);                   // D-24: mai in vista trainer
  });
});

describe('PERCORSO_NOVITA_TRAINER', () => {
  it('le due novità (riepilogo, scheda), ultimo bottone «Chiudi», scrive solo la sua chiave; la seconda è il passo 4 del tour', () => {
    const p = PERCORSO_NOVITA_TRAINER;
    expect(p.id).toBe('novita-trainer');
    expect(p.passi.map((x) => x.titolo)).toEqual(['Storico in riepilogo', 'Novità, su tua richiesta']);
    expect(p.passi[1]).toEqual(PERCORSO_TRAINER.passi[3]);
    expect([p.ultimo, p.vistaFine, p.toastFine]).toEqual(['Chiudi', null, false]);
    expect(p.chiaviFine).toEqual(['tour_trainer_novita_hub_done']);
    expect(p.passi[1]?.testo).toContain('Come hai chiesto');
  });
});

describe('i selettori del percorso del trainer sulla vista trainer disegnata (happy-dom, dati sintetici)', () => {
  const STATO = (): Stato => stato([
    seduta({ id: '2026-11-03-t1', data: '2026-11-03', scheda: 2, settimana: 4, giorno: 'A', esercizi: { 'hack-squat': [S(17.5, 6), S(17.5, 6)] } }),
    seduta({ id: '2026-11-05-t2', data: '2026-11-05', scheda: 2, settimana: 4, giorno: 'B', esercizi: { 'dip-assistiti': [S(-35, 6)] } }),
  ]);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'requestAnimationFrame'] });
    vi.setSystemTime(new Date('2026-11-20T18:00:00+01:00'));
    localStorage.clear();
    montaGuscio();
    document.body.classList.add('trainer');
  });
  afterEach(() => { vi.useRealTimers(); });

  /** Vista trainer partita dal Report (?trainer=report): il tour deve disegnare lo Storico da sé. */
  function trainer(st: Stato, esito: 'ok' | 'errore'): void {
    const a = archivioFinto({ stato: st, solaLettura: true });
    const s = creaServizi({ modo: 'trainer', archivio: a, rapporto: null, doc: document, win: window,
      bannerTrainer: (h) => {
        disegnaBannerTrainer(h, esito === 'ok'
          ? { tipo: 'ok', stato: st, aggiornato: '2026-11-20T19:00:00.000Z', daCache: false, msDecifra: 1 }
          : { tipo: 'errore', motivo: 'chiave-errata', titolo: 'Chiave non valida', testo: 'Il link non apre lo storico.' }, null);
      } });
    s.intestazione.disegna();
    s.router.avvia(s.viste, 'report');
    for (const x of PERCORSO_TRAINER.passi) {
      s.router.mostra(x.v);
      s.router.assicuraDisegnata(x.v);
      for (const b of x.bersagli) expect(() => document.querySelector(b.sel)).not.toThrow();
    }
    expect(a.motivi).toEqual([]);
  }
  const primo = (i: number): string | null => {
    const x = PERCORSO_TRAINER.passi[i]!;
    return x.bersagli.find((b) => document.querySelector(b.sel) !== null)?.sel ?? null;
  };

  it('con dati: il primo bersaglio di ogni passo c\'è (il passo 2 sulla riga «Storico di Alessandro»)', () => {
    trainer(STATO(), 'ok');
    expect([0, 1, 2, 3, 4, 5].map(primo)).toEqual(['[data-testid="banner-trainer"]', '[data-testid="banner-trainer"] > span',
      '#storicoHub [data-p="seduta"]', '#storicoHub [data-p="scheda"]', '#storicoHub [data-p="muscoli"]', '#view-report .noprint']);
    expect(document.querySelector('#btnHelp')?.classList.contains('noshare')).toBe(true);   // la classe resta (D-T5)
  });

  it('in errore (chiave errata, archivio vuoto): il passo 2 sul riquadro d\'errore, il 3 sulle tessere', () => {
    trainer(stato([]), 'errore');
    expect([0, 1, 2, 3, 4, 5].map(primo)).toEqual(['[data-testid="banner-trainer"]', '[data-testid="errore-trainer"]',
      '#storicoHub [data-p="seduta"]', '#storicoHub [data-p="scheda"]', '#storicoHub [data-p="muscoli"]', '#view-report .noprint']);
  });
});
