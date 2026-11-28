// Mappa muscolare nel DOM (contratto §3.12, bp-3 §9.4–9.6, C-12): fasce sulle regioni, selezione, elenco come percorso
// da tastiera (aria-pressed), dettaglio coi contributi, legenda, esclusi RT e «senza mappa», badge «da verificare»,
// figura vuota senza serie, testi della media di 4 settimane, numeri con la virgola.
import { describe, expect, it } from 'vitest';
import type { RisultatoMappa } from '../../src/types.ts';
import { MAPPA_VERIFICATA, serieSettimanali } from '../../src/dominio/muscoli.ts';
import { REGIONI } from '../../src/ui/storico/mappa-geometria.ts';
import {
  FASCE, SCHELETRO_MAPPA, dettaglioMuscolo, elencoMuscoli, mappaSVG, partiMappa, type ModelloMappa,
} from '../../src/ui/storico/mappa-muscoli.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu } from './aiuti.ts';

const x = (n: number, kg: number, reps: number) => Array.from({ length: n }, () => S(kg, reps));

/** Tre sedute nella settimana del 20/11: dorsali a 10 (fascia 3), bicipiti a 6 (fascia 2), quadricipiti 3 (1). */
function risultato(finestra: '7g' | 'media4' = '7g'): RisultatoMappa {
  const d = dominioSu([
    seduta({ data: '2026-11-16', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'chin-up': x(4, 0, 6), 'hack-squat': x(3, 20, 6) } }),
    seduta({ data: '2026-11-18', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'lat-monobraccio': x(3, 30, 10), 'esercizio-nuovo': x(2, 10, 10) } }),
    seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'lat-monobraccio': x(3, 30, 10), 'curl-cavo-basso': x(1, 10, 10) },
      rt: { 'push-up-ginocchia': { reps: 30, sec: 400, start: null } } }),
    seduta({ data: '2026-10-01', settimana: 5, giorno: 'B', scheda: 1, esercizi: { 'leg-curl': x(3, 20, 10) } }),
  ]);
  return serieSettimanali(d, '2026-11-20', finestra, null);
}
const modello = (o: Partial<ModelloMappa> = {}): ModelloMappa =>
  ({ ris: risultato(), selezionato: null, verificata: MAPPA_VERIFICATA, modo: 'proprietario', ...o });
const dom = (h: string): HTMLElement => { const el = document.createElement('div'); el.innerHTML = h; return el; };
/** La card come la riempie la vista: lo scheletro e le sue tre parti. */
function card(m: ModelloMappa): HTMLElement {
  const el = dom(SCHELETRO_MAPPA), p = partiMappa(m);
  el.querySelector('.mtop')!.innerHTML = p.sopra;
  el.querySelector('.mdett')!.innerHTML = p.dettaglio;
  el.querySelector('.mbase')!.innerHTML = p.sotto;
  return el;
}

describe('mappaSVG', () => {
  it('due figure, ogni regione due volte (metà e specchio) con la classe della sua fascia', () => {
    const m = modello();
    const el = dom(mappaSVG(m));
    const svg = el.querySelector('svg.mappa')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 430 460');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('data-a')).toBe('mappa-muscolo');
    expect(el.querySelectorAll('polygon.m')).toHaveLength(REGIONI.length * 2);
    expect(el.querySelectorAll('path.sagoma')).toHaveLength(2);
    expect(Array.from(el.querySelectorAll('text.mlbl')).map((t) => t.textContent)).toEqual(['Davanti', 'Dietro']);
    for (const p of Array.from(el.querySelectorAll('polygon.m'))) {
      const id = p.getAttribute('data-m') as keyof RisultatoMappa['voci'];
      expect(p.getAttribute('class'), id).toBe('m f' + String(m.ris.voci[id].fascia));
    }
    expect(m.ris.voci.dorsali.fascia).toBe(3);
    expect(m.ris.voci.bicipiti.fascia).toBe(2);
    expect(m.ris.voci.quadricipiti.fascia).toBe(1);
    expect(m.ris.voci.polpacci.fascia).toBe(0);
    expect(svg.getAttribute('aria-label')).toMatch(/^Mappa muscolare, ultimi 7 giorni: Dorsali 10 serie, Bicipiti 6 serie, Quadricipiti 3 serie, /);
  });

  it('il muscolo scelto ha la classe sel su entrambe le metà (e su entrambe le viste se c\'è)', () => {
    const el = dom(mappaSVG(modello({ selezionato: 'trapezio' })));
    expect(el.querySelectorAll('polygon.sel')).toHaveLength(4);
    expect(Array.from(el.querySelectorAll('polygon.sel')).every((p) => p.getAttribute('data-m') === 'trapezio')).toBe(true);
  });
});

describe('elenco, dettaglio, card', () => {
  it('elenco per gruppo: un bottone aria-pressed per muscolo, con serie e fascia nel nome accessibile', () => {
    const el = dom(elencoMuscoli(modello({ selezionato: 'dorsali' })));
    const righe = Array.from(el.querySelectorAll<HTMLButtonElement>('button.mriga'));
    expect(righe).toHaveLength(18);
    expect(Array.from(el.querySelectorAll('.mgr .eyebrow')).map((e) => e.textContent)).toEqual(['Gambe', 'Dorso', 'Petto', 'Spalle', 'Braccia', 'Core']);
    const dors = righe.find((b) => b.dataset['m'] === 'dorsali')!;
    expect(dors.getAttribute('aria-pressed')).toBe('true');
    // nome dal contenuto (WCAG 2.5.3): niente aria-label, le parole non visibili stanno negli span .parlato
    expect(dors.hasAttribute('aria-label')).toBe(false);
    expect(dors.textContent).toBe('Dorsali: 10 serie, fascia 10 e oltre');
    expect(Array.from(dors.querySelectorAll('.mn, .ms, .mf')).map((x) => x.textContent)).toEqual(['Dorsali', '10', '10 e oltre']);
    expect(Array.from(dors.querySelectorAll('.parlato')).map((x) => x.textContent)).toEqual([': ', ' serie, fascia ']);
    expect(dors.getAttribute('data-a')).toBe('mappa-muscolo');
    expect(righe.filter((b) => b.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
  });

  it('dettaglio: muscolo, serie, finestra, fascia e contributi (× 1 / × ½)', () => {
    const r = risultato();
    expect(dom(dettaglioMuscolo(r.voci.dorsali)).textContent)
      .toBe('Dorsali · 10 serie (ultimi 7 giorni) · fascia 10 e oltreLat machine monobraccio in ginocchio · 6 serie × 1Chin up · 4 serie × 1');
    expect(dom(dettaglioMuscolo(r.voci.bicipiti)).textContent).toContain('Lat machine monobraccio in ginocchio · 6 serie × ½');
    expect(dom(dettaglioMuscolo(r.voci.polpacci)).textContent).toContain('Nessun esercizio fatto');
    expect(dom(dettaglioMuscolo(risultato('media4').voci.dorsali, 'media4')).textContent).toMatch(/^Dorsali · 2,5 serie \(media 4 settimane\) · fascia 1–4,5/);
  });

  it('card: titolo, periodo «al 20/11», scelta della finestra, legenda, esclusi RT e «senza mappa» (C-12), badge, nota', () => {
    const el = card(modello());
    expect(el.querySelector('.mtesta .eyebrow')?.textContent).toBe('Muscoli allenati');
    expect(el.querySelector('.badge-verifica')?.textContent).toBe('da verificare');
    expect(el.querySelector('.mper')?.textContent).toBe('Ultimi 7 giorni · al 20/11');
    const radio = Array.from(el.querySelectorAll('[role="radio"]'));
    expect(radio.map((b) => [b.textContent, b.getAttribute('aria-checked'), b.getAttribute('data-v')]))
      .toEqual([['Ultimi 7 giorni', 'true', '7g'], ['Media 4 settimane', 'false', 'media4']]);
    expect(Array.from(el.querySelectorAll('.mleg span')).map((s) => s.textContent)).toEqual(Object.values(FASCE));
    expect(Object.values(FASCE)).toEqual(['0', '1–4,5', '5–9,5', '10 e oltre']);
    const escl = Array.from(el.querySelectorAll('.mescl')).map((p) => p.textContent);
    expect(escl).toEqual([
      'Non conteggiati: Push up con ginocchia a terra (serie libere)',
      'Senza mappa: esercizio-nuovo (contributi muscolari ancora da aggiungere)',
    ]);
    expect(el.querySelector('[data-testid="mappa-dettaglio"]')?.getAttribute('aria-live')).toBe('polite');
    expect(el.querySelector('[data-testid="mappa-dettaglio"]')?.textContent).toBe('Tocca un muscolo per vedere da quali esercizi arrivano le serie.');
    expect(el.querySelector('.mnota')?.textContent).toMatch(/^Serie fatte negli ultimi 7 giorni\. /);
    expect(card(modello({ verificata: true })).querySelector('.badge-verifica')).toBeNull();
    // l'ordine di bp-3 §9.6: figura e legenda, poi il dettaglio, poi l'elenco
    expect(Array.from(el.querySelectorAll('.mleg, .mdett, .melenco')).map((x) => x.className)).toEqual(['mleg', 'mdett', 'melenco']);
  });

  it('senza serie nella finestra: tutta fascia 0, «Nessuna serie…», niente elenco; media 4 settimane coi suoi testi', () => {
    const d = dominioSu([]);
    const vuota = card(modello({ ris: serieSettimanali(d, '2026-11-20', '7g', null) }));
    expect(vuota.querySelector('.mvuota')?.textContent).toBe('Nessuna serie negli ultimi 7 giorni.');
    expect(vuota.querySelector('.melenco')).toBeNull();
    expect(vuota.querySelector('[data-testid="mappa-dettaglio"]')?.innerHTML).toBe('');      // vuoto: lo nasconde .mdett:empty
    expect(Array.from(vuota.querySelectorAll('polygon.m')).every((p) => p.getAttribute('class') === 'm f0')).toBe(true);
    const v28 = card(modello({ ris: serieSettimanali(d, '2026-11-20', 'media4', null) }));
    expect(v28.querySelector('.mvuota')?.textContent).toBe('Nessuna serie nelle ultime 4 settimane.');
    expect(v28.querySelector('.mnota')?.textContent).toMatch(/^Media settimanale delle serie fatte nelle ultime 4 settimane\./);
    expect(v28.querySelector('.mper')?.textContent).toBe('Media 4 settimane · al 20/11');
  });

  it('i nomi passano da esc()', () => {
    const r = risultato();
    const conNome: RisultatoMappa = { ...r, esclusi: [{ exId: 'x', nome: '<img src=x onerror=alert(1)>', motivo: 'senza-mappa' }] };
    const el = card(modello({ ris: conNome }));
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.mescl')?.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
