// Riferimenti di volume RP nello Storico (contratto §3.12, bp-4 §8.3–8.5): righe dei muscoli con serie dirette nelle
// ultime 4 settimane o allenati direttamente dalla scheda, numeri nella stessa finestra della mappa, zona in testo
// neutro, indirette a parte, badge «da verificare» su glutei e deltoidi laterali, <details> chiuso salvo richiesta.
import { describe, expect, it } from 'vitest';
import type { Dominio, FinestraMappa, SchedaDef, Serie, Sessione } from '../../src/types.ts';
import { serieSettimanali } from '../../src/dominio/muscoli.ts';
import { landmarkHtml, righeLandmark } from '../../src/ui/storico/landmark.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { SCHEDE_V1, dominioSu } from './aiuti.ts';

const S1 = SCHEDE_V1[0]!, S2 = SCHEDE_V1[1]!;

/** Come la vista: numeri dalla finestra della mappa, presenza delle righe dalle ultime 4 settimane. */
const righe = (d: Dominio, rif: string, sc: SchedaDef, f: FinestraMappa = '7g') =>
  righeLandmark(serieSettimanali(d, rif, f, null), serieSettimanali(d, rif, 'media4', null), sc);
const html = (d: Dominio, rif: string, sc: SchedaDef, f: FinestraMappa, aperto: boolean): string =>
  landmarkHtml(serieSettimanali(d, rif, f, null), serieSettimanali(d, rif, 'media4', null), sc, aperto);

/** Un giorno della scheda fatto per intero alla settimana 1: tante serie quante ne prescrive il target. */
function giornoIntero(data: string, scheda: 1 | 2, giorno: string): Sessione {
  const d = dominioSu([]);
  const sc = scheda === 1 ? S1 : S2;
  const esercizi: Record<string, Serie[]> = {};
  for (const e of sc.giorni.find((g) => g.id === giorno)!.esercizi) {
    if (e.tipo === 'rt') continue;
    esercizi[e.id] = d.targetSerie(e, 1).map(() => S(10, 8));
  }
  return seduta({ data, settimana: 1, giorno, scheda, esercizi });
}

describe('righeLandmark (bp-4 §8.3, §8.4)', () => {
  it('Scheda 2 eseguita per intero in 7 giorni: le righe e le serie dirette di bp-4 §8.4', () => {
    const d = dominioSu([giornoIntero('2026-10-13', 2, 'A'), giornoIntero('2026-10-15', 2, 'B')]);
    const rr = righe(d, '2026-10-18', S2);
    expect(rr.map((r) => [r.nome, r.serie])).toEqual([
      ['Quadricipiti', 7], ['Femorali', 7], ['Dorso', 13], ['Pettorali', 11], ['Deltoidi anteriori', 3], ['Bicipiti', 6], ['Tricipiti', 6],
    ]);
    const bic = rr.find((r) => r.id === 'bicipiti')!;
    expect(bic.zona).toBe('sotto il minimo indicativo');
    expect(bic.indirette).toBeGreaterThan(0);                  // il dorso li allena: si mostrano a parte
    expect(rr.find((r) => r.id === 'dorso')!.zona).toBe('nella fascia adattiva');
    expect(rr.every((r) => r.verificato)).toBe(true);
    for (const r of rr) {
      const [a, b, c, e] = r.fasce;
      expect(a <= b && b <= c && c <= e && e <= 100, r.id).toBe(true);
      expect(r.indicatore).toBeGreaterThanOrEqual(0);
      expect(r.indicatore).toBeLessThanOrEqual(100);
    }
  });

  it('una riga senza serie dirette resta se la scheda allena direttamente quel muscolo; le altre no', () => {
    const d = dominioSu([]);
    expect(righe(d, '2026-10-18', S2).map((r) => r.id)).toEqual(['quadricipiti', 'femorali', 'dorso', 'pettorali', 'deltoidi-ant', 'bicipiti', 'tricipiti']);
    expect(righe(d, '2026-10-18', S1).map((r) => r.id)).toContain('deltoidi-lat');
    expect(righe(d, '2026-10-18', S1).map((r) => r.id)).toContain('addominali');
    expect(righe(d, '2026-10-18', S2).every((r) => r.serie === 0)).toBe(true);
  });

  it('bp-4 §8.3: la riga c\'è con serie dirette nelle ultime 4 settimane anche se la finestra è di 7 giorni; il numero è della finestra', () => {
    // il 18/10, Scheda 2 attiva, finestra 7g: le alzate laterali della Scheda 1 fatte l'08/10 tengono la riga dei deltoidi laterali
    const alzate = (data: string) => seduta({ data, settimana: 6, giorno: 'B', scheda: 1, esercizi: { 'alzate-laterali': [S(4, 12), S(4, 12), S(4, 12)] } });
    const d = dominioSu([alzate('2026-10-08')]);
    const lat = righe(d, '2026-10-18', S2).find((r) => r.id === 'deltoidi-lat');
    expect(lat?.serie).toBe(0);
    expect(lat?.zona).toBe('sotto il minimo indicativo');
    expect(righe(d, '2026-10-18', S2, 'media4').find((r) => r.id === 'deltoidi-lat')?.serie).toBe(0.75);
    // oltre le 4 settimane (e fuori dalla scheda) la riga sparisce
    const vecchio = dominioSu([alzate('2026-09-20')]);
    expect(righe(vecchio, '2026-10-18', S2).map((r) => r.id)).not.toContain('deltoidi-lat');
  });

  it('badge «da verificare» sui landmark con verificato:false (deltoidi laterali)', () => {
    const d = dominioSu([giornoIntero('2026-09-03', 1, 'B')]);
    const h = html(d, '2026-09-05', S1, '7g', false);
    const riga = h.split('<div class="lmriga">').find((x) => x.includes('Deltoidi laterali'))!;
    expect(riga).toContain('<span class="badge-verifica">da verificare</span>');
    expect(h.split('<div class="lmriga">').find((x) => x.includes('<b>Femorali</b>'))).not.toContain('badge-verifica');
  });
});

describe('landmarkHtml (bp-4 §8.5)', () => {
  const d = dominioSu([giornoIntero('2026-10-13', 2, 'A'), giornoIntero('2026-10-15', 2, 'B')]);
  it('<details data-a="landmark"> chiuso salvo richiesta, titolo, nota fissa, testi neutri, indirette a parte', () => {
    const h = html(d, '2026-10-18', S2, '7g', false);
    expect(h).toMatch(/^<details class="card landmark" data-a="landmark"><summary>Riferimenti di volume \(RP\) · indicativi<\/summary>/);
    expect(h).toContain('Serie dirette negli ultimi 7 giorni.');
    expect(h).toContain('6 serie dirette · sotto il minimo indicativo');
    expect(h).toMatch(/\+ \d+(,\d)? indirette, non contate da RP/);
    expect(h).toContain('MEV 8–10 · MAV 14–20 · MRV 20–26');
    expect(h).toContain('La scheda la decide il trainer.');
    expect(h).not.toMatch(/rosso|verde|err|warn/);
    expect(html(d, '2026-10-18', S2, 'media4', true))
      .toMatch(/^<details class="card landmark" data-a="landmark" open>.*Serie dirette a settimana, media delle ultime 4 settimane\./);
  });
});
