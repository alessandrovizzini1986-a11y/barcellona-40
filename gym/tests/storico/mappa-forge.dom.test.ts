// Mappa «Forge» nel DOM (P14, SPEC §4.9, decisione 3 del coordinatore): ordine dei livelli per figura, parti neutre e
// solchi aria-hidden e senza data-m, aloni come filtri SVG senza colori nel markup, contorno corallo solo sui muscoli
// della riga RP «oltre il massimo indicativo» (stesse funzioni dei landmark), fuori dai polygon.m, con la sua voce di
// legenda; mai in vista trainer (D-24). Dati sintetici.
import { describe, expect, it } from 'vitest';
import type { IdMuscolo, RisultatoMappa } from '../../src/types.ts';
import { MUSCOLI_RP, testoZona } from '../../src/dominio/landmark.ts';
import { MAPPA_VERIFICATA, serieSettimanali } from '../../src/dominio/muscoli.ts';
import { righeLandmark } from '../../src/ui/storico/landmark.ts';
import { NEUTRE, REGIONI, SOLCHI, poligono, specchia } from '../../src/ui/storico/mappa-geometria.ts';
import { SCHELETRO_MAPPA, mappaSVG, partiMappa, type ModelloMappa } from '../../src/ui/storico/mappa-muscoli.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { SCHEDE_V1, dominioSu } from './aiuti.ts';

const x = (n: number, kg: number, reps: number) => Array.from({ length: n }, () => S(kg, reps));
const RIF = '2026-11-20';
const LEGENDA = 'bordo corallo: oltre il massimo indicativo RP';

/** Femorali 15 serie dirette (MRV 8–14: oltre), dorso 10 (adattiva), bicipiti 6 (sotto il minimo), quadricipiti 3. */
const conFemorali = [
  seduta({ data: '2026-11-16', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'chin-up': x(4, 0, 6), 'hack-squat': x(3, 20, 6) } }),
  seduta({ data: '2026-11-18', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'lat-monobraccio': x(6, 30, 10), 'leg-curl': x(15, 20, 10) } }),
];
/** Dorso 27 serie dirette dai chin up (MRV 20–26: oltre): la riga RP «dorso» vale per dorsali e dorso alto. */
const conDorso = [seduta({ data: '2026-11-18', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'chin-up': x(27, 0, 6) } })];
/** Le stesse sedute di mappa.dom.test.ts: nessuna riga RP oltre il massimo. */
const senzaOltre = [
  seduta({ data: '2026-11-16', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'chin-up': x(4, 0, 6), 'hack-squat': x(3, 20, 6) } }),
  seduta({ data: '2026-11-18', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'lat-monobraccio': x(3, 30, 10) } }),
];

const risultato = (sedute: Parameters<typeof dominioSu>[0]): RisultatoMappa => serieSettimanali(dominioSu(sedute), RIF, '7g', null);
const modello = (ris: RisultatoMappa, o: Partial<ModelloMappa> = {}): ModelloMappa =>
  ({ ris, selezionato: null, verificata: MAPPA_VERIFICATA, modo: 'proprietario', ...o });
const dom = (h: string): HTMLElement => { const el = document.createElement('div'); el.innerHTML = h; return el; };
function card(m: ModelloMappa): HTMLElement {
  const el = dom(SCHELETRO_MAPPA), p = partiMappa(m);
  el.querySelector('.mtop')!.innerHTML = p.sopra;
  el.querySelector('.mdett')!.innerHTML = p.dettaglio;
  el.querySelector('.mbase')!.innerHTML = p.sotto;
  return el;
}
/** I points delle due metà delle regioni di questi muscoli, ordinati. */
const puntiDi = (ids: readonly IdMuscolo[]): string[] =>
  REGIONI.filter((r) => ids.includes(r.m)).flatMap((r) => [poligono(r.punti), poligono(specchia(r.punti))]).sort();
const puntiContorno = (el: Element): string[] =>
  Array.from(el.querySelectorAll('polygon.mcont')).map((p) => p.getAttribute('points') ?? '').sort();

describe('livelli della figura (SPEC §4.9)', () => {
  it('sagoma → neutre → contorno → regioni → solchi → etichetta, per entrambe le figure', () => {
    const el = dom(mappaSVG(modello(risultato(conFemorali))));
    const figure = Array.from(el.querySelectorAll('svg.mappa > g'));
    expect(figure).toHaveLength(2);
    const sigla = (n: Element): string => n.tagName.toLowerCase() + (n.getAttribute('class') ? '.' + (n.getAttribute('class') ?? '').split(' ')[0]! : '') +
      (n.tagName.toLowerCase() === 'g' ? '(' + (n.firstElementChild?.getAttribute('class') ?? '') + ')' : '');
    const compatta = (xs: string[]): string[] => xs.filter((s, i) => s !== xs[i - 1]);
    // davanti: nessun muscolo oltre il massimo, niente gruppo del contorno; dietro: i femorali
    expect(compatta(Array.from(figure[0]!.children).map(sigla)))
      .toEqual(['path.sagoma', 'g(neutro)', 'polygon.m', 'g(solco)', 'text.mlbl']);
    expect(compatta(Array.from(figure[1]!.children).map(sigla)))
      .toEqual(['path.sagoma', 'g(neutro)', 'g.m-allerta(mcont)', 'polygon.m', 'g(solco)', 'text.mlbl']);
  });

  it('neutre e solchi: tutti disegnati, in gruppi aria-hidden, senza data-m; data-m solo sui polygon.m', () => {
    const el = dom(mappaSVG(modello(risultato(senzaOltre))));
    const neutre = Array.from(el.querySelectorAll('path.neutro')), solchi = Array.from(el.querySelectorAll('path.solco'));
    expect(neutre.map((p) => p.getAttribute('d'))).toEqual([...NEUTRE.davanti, ...NEUTRE.dietro]);
    expect(solchi.map((p) => p.getAttribute('d'))).toEqual([...SOLCHI.davanti, ...SOLCHI.dietro]);
    for (const p of [...neutre, ...solchi]) {
      expect(p.hasAttribute('data-m')).toBe(false);
      expect(p.parentElement?.tagName.toLowerCase()).toBe('g');
      expect(p.parentElement?.getAttribute('aria-hidden')).toBe('true');
    }
    expect(Array.from(el.querySelectorAll('[data-m]')).every((n) => n.matches('polygon.m'))).toBe(true);
    expect(el.querySelectorAll('polygon.m')).toHaveLength(REGIONI.length * 2);
  });

  it('aloni: due filtri SVG in testa all\'svg, il feFlood senza attributi (il colore viene dal CSS)', () => {
    const el = dom(mappaSVG(modello(risultato(senzaOltre))));
    const svg = el.querySelector('svg.mappa')!;
    expect(svg.firstElementChild?.tagName.toLowerCase()).toBe('defs');
    expect(Array.from(svg.querySelectorAll('defs > filter')).map((f) => f.id)).toEqual(['m-alone-3', 'm-alone-rp']);
    expect(['m-alone-3', 'm-alone-rp'].map((id) => svg.querySelector('#' + id)?.firstElementChild?.getAttribute('stdDeviation'))).toEqual(['3', '2.4']);
    const flood = Array.from(svg.querySelectorAll('filter > *')).filter((n) => n.tagName.toLowerCase() === 'feflood');
    expect(flood).toHaveLength(2);
    expect(flood.every((f) => f.attributes.length === 0)).toBe(true);
  });

  it('regione dei filtri: il riquadro 200×440 della figura con margine per metà del tratto più largo (5) e 3σ', () => {
    const el = dom(mappaSVG(modello(risultato(senzaOltre))));
    for (const f of Array.from(el.querySelectorAll('svg.mappa defs > filter'))) {
      // in percentuale del riquadro di ogni poligono l'alone delle regioni strette si tagliava (revisione F4)
      expect(f.getAttribute('filterUnits'), f.id).toBe('userSpaceOnUse');
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => Number(f.getAttribute(a)));
      const margine = 5 / 2 + 3 * Number(f.firstElementChild?.getAttribute('stdDeviation'));
      expect(-x!, f.id).toBeGreaterThanOrEqual(margine);
      expect(-y!, f.id).toBeGreaterThanOrEqual(margine);
      expect(x! + w!, f.id).toBeGreaterThanOrEqual(200 + margine);
      expect(y! + h!, f.id).toBeGreaterThanOrEqual(440 + margine);
    }
  });
});

describe('contorno corallo «oltre il massimo indicativo» (SPEC §4.9, decisione 3)', () => {
  it('femorali oltre MRV: un polygon.mcont per metà, con i points della regione, in g.m-allerta aria-hidden', () => {
    const el = card(modello(risultato(conFemorali)));
    const cont = Array.from(el.querySelectorAll('polygon.mcont'));
    expect(cont).toHaveLength(2);
    for (const p of cont) {
      expect(p.getAttribute('class')).toBe('mcont');
      expect(p.hasAttribute('data-m')).toBe(false);
      expect(p.closest('g.m-allerta')?.getAttribute('aria-hidden')).toBe('true');
    }
    expect(puntiContorno(el)).toEqual(puntiDi(['femorali']));
    // i poligoni delle regioni restano «m fN», quanti erano
    expect(el.querySelectorAll('polygon.m')).toHaveLength(REGIONI.length * 2);
    expect(Array.from(el.querySelectorAll('polygon.m')).every((p) => /^m f[0-3]$/.test(p.getAttribute('class') ?? ''))).toBe(true);
    // voce di legenda dopo .mleg, fuori da .mleg (i test della legenda non cambiano)
    expect(el.querySelector('.mleg + .mleg-rp')?.textContent).toBe(LEGENDA);
    expect(el.querySelector('.mleg-rp i')?.getAttribute('aria-hidden')).toBe('true');
    expect(Array.from(el.querySelectorAll('.mleg span')).map((s) => s.textContent)).toEqual(['0', '1–4,5', '5–9,5', '10 e oltre']);
  });

  it('stessi muscoli delle righe dei landmark «oltre il massimo indicativo» (riga dorso = dorsali + dorso alto)', () => {
    const ris = risultato(conDorso);
    const oltre = righeLandmark(ris, serieSettimanali(dominioSu(conDorso), RIF, 'media4', null), SCHEDE_V1[1]!)
      .filter((r) => r.zona === testoZona('oltre-mrv')).map((r) => r.id);
    expect(oltre).toEqual(['dorso']);
    const el = dom(mappaSVG(modello(ris)));
    expect(puntiContorno(el)).toEqual(puntiDi(MUSCOLI_RP.dorso));
    expect(el.querySelectorAll('polygon.mcont')).toHaveLength(4);
  });

  it('il contorno resta sotto la selezione: il muscolo scelto ha sel, il contorno no', () => {
    const el = dom(mappaSVG(modello(risultato(conFemorali), { selezionato: 'femorali' })));
    expect(el.querySelectorAll('polygon.sel')).toHaveLength(2);
    expect(el.querySelectorAll('polygon.mcont.sel')).toHaveLength(0);
    const g = el.querySelector('g.m-allerta')!, primo = el.querySelectorAll('svg.mappa > g')[1]!.querySelector('polygon.m')!;
    expect(g.compareDocumentPosition(primo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('nessun muscolo oltre il massimo: niente contorno né voce di legenda', () => {
    const el = card(modello(risultato(senzaOltre)));
    expect(el.querySelector('g.m-allerta')).toBeNull();
    expect(el.querySelector('polygon.mcont')).toBeNull();
    expect(el.querySelector('.mleg-rp')).toBeNull();
  });

  it('vista trainer: niente contorno né legenda RP (i landmark non ci sono, D-24)', () => {
    const el = card(modello(risultato(conFemorali), { modo: 'trainer' }));
    expect(el.querySelector('polygon.mcont')).toBeNull();
    expect(el.querySelector('.mleg-rp')).toBeNull();
    expect(el.querySelectorAll('polygon.m')).toHaveLength(REGIONI.length * 2);
  });
});
