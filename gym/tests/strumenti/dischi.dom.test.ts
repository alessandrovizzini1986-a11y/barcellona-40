// Foglio dei dischi e disegno (bp-3 §10.4–§10.5, C-38): Calcola e Componi, «Usa …» che passa il valore al
// tastierino senza scrivere la serie, inventario e attrezzo salvati con esegui → archivio.modifica('pref').
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EsercizioPiatto } from '../../src/types.ts';
import { apriFoglioDischi, corpoDischi, disegnoBilanciere, prefDischi } from '../../src/ui/strumenti/dischi.ts';
import { INVENTARIO_INIZIALE } from '../../src/ui/strumenti/dischi-logica.ts';
import { stato } from '../fabbrica/sintetico.ts';
import { es, senzaErrori, serviziFinti, type Finti } from './aiuti.ts';

const HACK = es('hack-squat', 6), CURL = es('curl-ez', 6);
const BILANCIERE: EsercizioPiatto = { ...es('leg-press', 6), id: 'squat-prova', nome: 'Squat di prova', attrezzo: 'Bilanciere olimpico' };

let f: Finti;
let usa: ReturnType<typeof vi.fn<(v: number) => void>>;
const foglio = (): HTMLElement | null => document.querySelector<HTMLElement>('#sheetHost .sheet');
const clic = (sel: string): void => {
  const el = foglio()?.querySelector<HTMLElement>(sel);
  if (!el) throw new Error('manca ' + sel);
  el.click();
};
const testoDischi = (): string | null | undefined => foglio()?.querySelector('[data-testid="dischi-testo"]')?.textContent;

function apri(ex: EsercizioPiatto, valore: number | null): void {
  apriFoglioDischi(f.s, ex, valore, usa);
}

beforeEach(() => {
  document.body.innerHTML = '<div id="sheetHost"></div>';
  f = serviziFinti({ stato: stato([]) });
  usa = vi.fn<(v: number) => void>();
});
afterEach(async () => {
  document.body.innerHTML = '';
  await senzaErrori(f);
});

describe('disegnoBilanciere (bp-3 §10.4)', () => {
  it('un lato, dischi dal più pesante, colori solo da classi, etichetta solo nei dischi grandi, aria-label', () => {
    const el = document.createElement('div');
    el.innerHTML = disegnoBilanciere([20, 2.5, 1.25]);
    const svg = el.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 320 150');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Per lato: 20 più 2,5 più 1,25 chili');
    expect([...el.querySelectorAll('rect.disco')].map((r) => r.getAttribute('class'))).toEqual(['disco d20', 'disco d2-5', 'disco dcromo']);
    expect([...el.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['20']);
    expect(el.innerHTML).not.toMatch(/fill="#|#[0-9a-f]{6}/i);
    const xs = [...el.querySelectorAll('rect.disco')].map((r) => Number(r.getAttribute('x')));
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });
  it('nessun disco; tanti dischi scalati dentro il manicotto; larghezza facoltativa', () => {
    expect(disegnoBilanciere([])).toContain('aria-label="Per lato: nessun disco"');
    const el = document.createElement('div');
    el.innerHTML = disegnoBilanciere(new Array<number>(14).fill(25));
    const ultimo = [...el.querySelectorAll('rect.disco')].at(-1)!;
    expect(Number(ultimo.getAttribute('x')) + Number(ultimo.getAttribute('width'))).toBeLessThanOrEqual(320 - 14 + 0.5);
    expect(disegnoBilanciere([5], { larghezza: 120 })).toContain('width="120"');
  });
});

describe('foglio «Dischi»: Calcola', () => {
  it('aprirlo non scrive; titolo, notazione per lato, macchina per l\'hack squat, soluzione esatta', () => {
    apri(HACK, 22.5);
    expect(f.eseguiti).toEqual([]);
    expect(f.modifiche).toEqual([]);
    expect(foglio()?.className).toBe('sheet alto');
    expect(foglio()?.querySelector('h3')?.textContent).toBe('Dischi · Hack squat');
    expect(foglio()?.querySelector('.dischi-nota')?.textContent).toBe('Il trainer scrive i kg per lato: contano solo i dischi. La slitta non si conta.');
    expect(foglio()?.querySelector('[data-a="dischi-attrezzo"][aria-checked="true"]')?.textContent).toBe('Macchina');
    expect(testoDischi()).toBe('20 + 2,5 = 22,5 kg per lato');
    expect(foglio()?.querySelector('.dischi-piccolo')?.textContent).toBe('Totale sollevato: 45 kg + slitta');
    expect(foglio()?.querySelector('.dischi-chip')?.textContent).toBe('202,5');
    expect(foglio()?.querySelector('.adpill')?.textContent).toBe('da verificare');   // inventario iniziale: un'ipotesi
  });

  it('non esatto: «Con i tuoi dischi 22,75 non si fa.», «Usa 22,5» / «Usa 23,75»; «Usa» passa il valore e chiude', () => {
    apri(HACK, 22.75);
    expect(foglio()?.querySelector('.dischi-avviso p')?.textContent).toBe('Con i tuoi dischi 22,75 non si fa.');
    const usi = [...foglio()!.querySelectorAll<HTMLElement>('[data-a="dischi-usa"]')];
    expect(usi.map((b) => b.textContent)).toEqual(['Usa 22,5', 'Usa 23,75']);
    usi[1]!.click();
    expect(usa).toHaveBeenCalledWith(23.75);
    expect(foglio()).toBeNull();
    expect(f.modifiche).toEqual([]);
  });

  it('asta EZ (curl): base 10 modificabile di mezzo chilo, totale sollevato informativo', () => {
    apri(CURL, 8.75);
    expect(testoDischi()).toBe('5 + 2,5 + 1,25 = 8,75 kg per lato');
    expect(foglio()?.querySelector('.dischi-piccolo')?.textContent).toBe('Totale sollevato: 17,5 kg + asta da 10 kg = 27,5 kg');
    clic('[data-a="dischi-base"][data-d="0.5"]');
    expect(foglio()?.querySelector('.dischi-base b')?.textContent).toBe('10,5 kg');
    expect(f.eseguiti).toEqual(['dischi.attrezzo']);
    expect(f.modifiche).toEqual([{ motivo: 'pref', dentro: 'dischi.attrezzo' }]);
    expect(f.stato.pref.dischi?.attrezzi['curl-ez']).toEqual({ tipo: 'asta-ez', base: 10.5 });
  });

  it('il totale sollevato nomina la base col nome comune: «+ bilanciere da 15 kg», non «bilanciere 15 kg da 15 kg»', () => {
    apri(HACK, 22.5);
    clic('[data-a="dischi-attrezzo"][data-v="bilanciere-15"]');
    expect(foglio()?.querySelector('.dischi-piccolo')?.textContent).toBe('Totale sollevato: 45 kg + bilanciere da 15 kg = 60 kg');
  });

  it('notazione totale col bilanciere: «20 + 2 × (20 + 2,5) = 65 kg»; sotto la base «Il bilanciere da solo pesa già 20 kg»', () => {
    apri(BILANCIERE, 65);
    expect(foglio()?.querySelector('.dischi-nota')?.textContent).toBe('Il peso comprende il bilanciere da 20 kg.');
    expect(testoDischi()).toBe('20 + 2 × (20 + 2,5) = 65 kg');
    clic('[data-a="dischi-usa"]');
    expect(usa).toHaveBeenCalledWith(65);
    apri(BILANCIERE, 15);
    expect(foglio()?.querySelector('.dischi-avviso')?.textContent).toBe('Il bilanciere da solo pesa già 20 kg');
    clic('[data-a="dischi-attrezzo"][data-v="bilanciere-15"]');
    expect(foglio()?.querySelector('.dischi-nota')?.textContent).toBe('Il peso comprende il bilanciere da 15 kg.');
    expect(testoDischi()).toBe('15 + 2 × (0) = 15 kg');
    expect(f.stato.pref.dischi?.attrezzi['squat-prova']).toEqual({ tipo: 'bilanciere-15', base: 15 });
  });
});

describe('foglio «Dischi»: Componi (C-38)', () => {
  it('parte dalla soluzione di Calcola; due coppie da 20 e una da 1,25 → «= 41,25 kg per lato»; «Usa questo peso»', () => {
    apri(HACK, 23.75);
    clic('[data-a="dischi-modo"][data-v="componi"]');
    expect(testoDischi()).toBe('= 23,75 kg per lato · 47,5 kg totali');
    clic('[data-a="dischi-coppia"][data-kg="20"][data-d="1"]');
    clic('[data-a="dischi-coppia"][data-kg="2.5"][data-d="-1"]');
    expect(testoDischi()).toBe('= 41,25 kg per lato · 82,5 kg totali');
    expect(foglio()?.querySelector('svg.bilanciere')?.getAttribute('aria-label')).toBe('Per lato: 20 più 20 più 1,25 chili');
    // non più coppie di quelle possedute (inventario iniziale: 4 pezzi da 20 = 2 coppie)
    expect(foglio()?.querySelector<HTMLButtonElement>('[data-a="dischi-coppia"][data-kg="20"][data-d="1"]')?.disabled).toBe(true);
    clic('[data-a="dischi-usa"]');
    expect(usa).toHaveBeenCalledWith(41.25);
    expect(f.modifiche).toEqual([]);
  });

  it('in notazione totale il valore comprende la base', () => {
    apri(BILANCIERE, 20);
    clic('[data-a="dischi-modo"][data-v="componi"]');
    clic('[data-a="dischi-coppia"][data-kg="20"][data-d="1"]');
    expect(testoDischi()).toBe('= 60 kg · 20 kg per lato');
    clic('[data-a="dischi-usa"]');
    expect(usa).toHaveBeenCalledWith(60);
  });
});

describe('inventario (bp-3 §10.2, §10.5)', () => {
  it('ogni cambio passa da esegui("dischi.inventario") → modifica("pref"); «Inventario corretto» toglie il badge', () => {
    apri(HACK, 22.75);
    clic('[data-a="dischi-inventario"]');
    expect(foglio()?.querySelector('.dischi-nota')?.textContent).toBe('Conta i dischi singoli: 4 = 2 per lato.');
    clic('[data-a="dischi-pezzi"][data-kg="0.25"][data-d="1"]');
    clic('[data-a="dischi-pezzi"][data-kg="0.25"][data-d="1"]');
    expect(f.eseguiti).toEqual(['dischi.inventario', 'dischi.inventario']);
    expect(f.modifiche).toEqual([{ motivo: 'pref', dentro: 'dischi.inventario' }, { motivo: 'pref', dentro: 'dischi.inventario' }]);
    expect(f.stato.pref.dischi).toEqual({ inventario: { ...INVENTARIO_INIZIALE, '0.25': 2 }, verificato: false, attrezzi: {} });
    expect(foglio()?.querySelector('.adpill')?.textContent).toBe('da verificare');
    clic('[data-a="dischi-verificato"]');
    expect(f.stato.pref.dischi?.verificato).toBe(true);
    expect(foglio()?.querySelector('.adpill')).toBeNull();
    clic('[data-a="dischi-indietro"]');
    expect(testoDischi()).toBe('20 + 2,5 + 0,25 = 22,75 kg per lato');   // con la coppia da 0,25 ora si fa
  });

  it('pezzi fra 0 e 40; un taglio sconosciuto non scrive', () => {
    f.stato.pref.dischi = { inventario: { ...INVENTARIO_INIZIALE, '25': 40 }, verificato: true, attrezzi: {} };
    apri(HACK, 10);
    clic('[data-a="dischi-inventario"]');
    expect(foglio()?.querySelector<HTMLButtonElement>('[data-a="dischi-pezzi"][data-kg="25"][data-d="1"]')?.disabled).toBe(true);
    expect(foglio()?.querySelector<HTMLButtonElement>('[data-a="dischi-pezzi"][data-kg="0.5"][data-d="-1"]')?.disabled).toBe(true);
    expect(f.modifiche).toEqual([]);
  });

  it('prefDischi completa l\'inventario salvato coi tagli mancanti e rispetta la base solo dove è modificabile', () => {
    const p = prefDischi({ dischi: { inventario: { '20': 2 }, verificato: true, attrezzi: { 'hack-squat': { tipo: 'bilanciere-20', base: 33 } } } }, HACK);
    expect(p.inventario).toEqual({ ...INVENTARIO_INIZIALE, '20': 2 });
    expect(p).toMatchObject({ verificato: true, attrezzo: 'bilanciere-20', base: 20 });
    expect(prefDischi({}, HACK)).toMatchObject({ attrezzo: 'macchina', base: 0, verificato: false });
  });

  it('corpoDischi è puro e non scrive colori nel markup', () => {
    const html = corpoDischi({ ex: HACK, notazione: 'per-lato', attrezzo: 'macchina', base: 0, modo: 'calcola', valore: 22.5,
      inventario: INVENTARIO_INIZIALE, verificato: false, composti: {} });
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(html).toContain('data-testid="dischi-testo"');
  });
});
