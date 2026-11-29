// Viste «Scheda» e «Report» nel DOM (contratto §3.13, §4.3, §4.6, §5.3–5.4; C-03, C-12, C-30; INV-146…151, 174, 185):
// il disegno non scrive mai, il resoconto passa da esegui → modifica('resoconto') senza ridisegno né perdita del
// fuoco, archivio pigro, «Come si fa», selettore, grafici nel frame dopo, stampa dopo 80 ms, beforeprint.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { creaVistaReport } from '../../src/ui/report/vista.ts';
import { creaVistaScheda } from '../../src/ui/scheda/vista.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { catalogoConS3, ms, serviziFinti } from './aiuti.ts';

const sedute = (): Sessione[] => [
  seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } }),
  { ...seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6), S(20, 6), S(20, 6), S(20, 9)] } }), note: 'nota' },
  seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(22.5, 6)] } }),
];

let host: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<main class="view" id="view-plan"></main><main class="view" id="view-report"></main><div id="sheetHost"></div>';
});
afterEach(() => { vi.useRealTimers(); });

describe('vista Scheda', () => {
  beforeEach(() => { host = document.querySelector<HTMLElement>('#view-plan')!; });

  it('C-30: disegna() non chiama mai modifica, nemmeno ridisegnando; ID di §5.3', () => {
    const f = serviziFinti({ sessioni: sedute(), resoconti: { 2: 'già scritto' } });
    const v = creaVistaScheda(f.s, host);
    expect(v.id).toBe('scheda');
    expect(v.genDisegnata).toBe(-1);
    v.disegna();
    v.disegna();
    expect(f.modifiche).toEqual([]);
    for (const sel of ['#planHead .wkbar', '#planList', '#resocontoInfo', '#resoconto']) expect(host.querySelector(sel), sel).not.toBeNull();
    expect(host.querySelector('h2.sec')?.textContent).toBe('Resoconto scheda');
    expect(host.querySelector<HTMLTextAreaElement>('#resoconto')?.value).toBe('già scritto');
    expect(host.querySelector('#resocontoInfo')?.textContent).toContain('ti chiede per il 22/11/26');
  });

  it('INV-151, C-03: la digitazione passa da esegui → modifica(\'resoconto\') sulla scheda del Contesto, senza ridisegno', () => {
    const f = serviziFinti({ sessioni: sedute() });
    const v = creaVistaScheda(f.s, host);
    v.disegna();
    const area = host.querySelector<HTMLTextAreaElement>('#resoconto')!;
    area.value = 'Hack squat: 9 nel max';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    expect(f.modifiche).toEqual(['resoconto']);
    expect(f.stato.resoconti).toEqual({ 2: 'Hack squat: 9 nel max' });
    expect(v.aggiorna?.('resoconto')).toBe(true);
    expect(v.aggiorna?.('serie-fatta')).toBe(false);
  });

  it('INV-151: un ridisegno non sovrascrive il resoconto mentre ha il fuoco, e la textarea resta la stessa', () => {
    const f = serviziFinti({ resoconti: { 2: 'salvato' } });
    const v = creaVistaScheda(f.s, host);
    v.disegna();
    const area = host.querySelector<HTMLTextAreaElement>('#resoconto')!;
    area.focus();
    area.value = 'sto scrivendo';
    v.disegna();
    expect(host.querySelector('#resoconto')).toBe(area);
    expect(area.value).toBe('sto scrivendo');
    area.blur();
    v.disegna();
    expect(area.value).toBe('salvato');
  });

  it('§4.6: la scheda archiviata si disegna al primo toggle, una volta sola', () => {
    const f = serviziFinti({ sessioni: sedute() });
    const v = creaVistaScheda(f.s, host);
    v.disegna();
    const arch = host.querySelector<HTMLDetailsElement>('details.arch')!;
    expect(arch.querySelector('summary')?.textContent).toBe('📦 Archivio · Scheda 1 31/08/26–11/10/26 · 1 sedute');
    expect(arch.querySelector('.pex')).toBeNull();
    arch.open = true;
    arch.dispatchEvent(new Event('toggle'));
    arch.dispatchEvent(new Event('toggle'));
    expect(arch.textContent).toContain('Scheda conclusa.');
    expect(arch.querySelectorAll('.card').length).toBe(2);           // Giorno A e B della Scheda 1, non duplicati
    expect(arch.querySelector('.pnow span')?.textContent).toBe('Settimana 6');
    expect(f.modifiche).toEqual([]);
  });

  it('C-12: con tre schede due tendine, dalla più recente', () => {
    const f = serviziFinti({ cat: catalogoConS3(), ora: '2026-11-27T18:00:00' });
    const v = creaVistaScheda(f.s, host);
    v.disegna();
    expect(Array.from(host.querySelectorAll<HTMLElement>('details.arch')).map((x) => x.dataset['id'])).toEqual(['2', '1']);
    expect(host.querySelector('#planHead .eyebrow')?.textContent).toBe('Scheda 3 di prova · 2 sedute a settimana');
  });

  it('INV-150: tocco sul pittogramma → vibrazione tap e «Come si fa» con l\'esercizio', () => {
    const f = serviziFinti();
    const v = creaVistaScheda(f.s, host);
    v.disegna();
    host.querySelector<HTMLElement>('[data-a="come"][data-ex="hack-squat"] svg')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(f.vibra).toHaveBeenCalledWith('tap', 'tocco');
    expect(document.querySelector('#sheetHost .sheet h3')?.textContent).toBe('Hack squat');
    expect(f.modifiche).toEqual([]);
  });
});

describe('vista Report', () => {
  beforeEach(() => { host = document.querySelector<HTMLElement>('#view-report')!; });
  const compilata = (s: Sessione): string => '<div class="sc" data-prova="' + s.id + '"></div>';

  function conFrame(): FrameRequestCallback[] {
    const coda: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { coda.push(cb); return coda.length; });
    return coda;
  }

  it('C-30: disegna() non chiama modifica; ID di §5.3; periodo predefinito 56 (INV-174, INV-175)', () => {
    conFrame();
    const f = serviziFinti({ sessioni: sedute() });
    const v = creaVistaReport(f.s, host, { schedaCompilata: compilata });
    expect(v.id).toBe('report');
    v.disegna();
    v.disegna();
    expect(f.modifiche).toEqual([]);
    for (const sel of ['#printhead', '#printScheda', '#printPeriod', '#repPeriod', '#btnPrint', '#reportBody']) {
      expect(host.querySelector(sel), sel).not.toBeNull();
    }
    expect(host.querySelector('#printhead h1')?.textContent).toBe('Report allenamenti · Alessandro Vizzini');
    expect(host.querySelector<HTMLSelectElement>('#repPeriod')?.value).toBe('56');
    expect(host.querySelector('#printPeriod')?.textContent).toBe('Periodo: ultime 8 settimane · generato il 20/11/26 alle 18:00');
    expect(host.querySelector('#printScheda')?.textContent).toBe('Scheda 2 · Primo approccio pull up · 12/10/26–22/11/26 · settimana 6/6');
    expect(host.querySelectorAll('#repPeriod optgroup').length).toBe(2);
    expect(host.querySelector('#btnPrint')?.getAttribute('data-a')).toBe('stampa');
    expect(host.querySelector('.card.noprint')).not.toBeNull();
  });

  it('cambio di periodo e di giornata: scheda compilata iniettata; scelta sparita → 56', () => {
    conFrame();
    const f = serviziFinti({ sessioni: sedute() });
    const v = creaVistaReport(f.s, host, { schedaCompilata: compilata });
    v.disegna();
    const sel = host.querySelector<HTMLSelectElement>('#repPeriod')!;
    sel.value = 'd:2026-11-10';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(f.s.ui.periodoReport).toBe('d:2026-11-10');
    expect(host.querySelector('#printPeriod')?.textContent).toBe('Allenamento di martedì 10 novembre 2026 · generato il 20/11/26 alle 18:00');
    expect(host.querySelector('#reportBody [data-prova="2026-11-10-A"]')).not.toBeNull();
    sel.value = '0';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(host.querySelector('#reportBody')?.textContent).toContain('Note delle sedute');
    f.s.ui.periodoReport = 'd:1999-01-01';
    v.disegna();
    expect(sel.value).toBe('56');
    expect(f.s.ui.periodoReport).toBe('56');
    expect(f.modifiche).toEqual([]);
  });

  it('§4.6: i blocchi per esercizio e i loro grafici arrivano nel frame dopo il resto, nello stesso punto del corpo', () => {
    const coda = conFrame();
    const f = serviziFinti({ sessioni: sedute() });
    creaVistaReport(f.s, host, { schedaCompilata: compilata }).disegna();
    const corpo = host.querySelector('#reportBody')!;
    expect(corpo.querySelector('#rep-ch-hack-squat')).toBeNull();
    expect(corpo.querySelector('template#repEsercizi')).not.toBeNull();
    expect(corpo.textContent).toContain('Target vs eseguito');
    expect(coda).toHaveLength(1);
    for (const cb of coda.splice(0)) cb(0);
    expect(corpo.querySelector('template')).toBeNull();
    expect(corpo.querySelector('#rep-ch-hack-squat svg.chart')).not.toBeNull();
    // i blocchi stanno dove li metteva il corpo intero: dopo «Target vs eseguito», prima delle note
    const h = corpo.innerHTML;
    expect(h.indexOf('Target vs eseguito')).toBeLessThan(h.indexOf('rep-ch-hack-squat'));
    if (h.includes('Note delle sedute')) expect(h.indexOf('rep-ch-hack-squat')).toBeLessThan(h.indexOf('Note delle sedute'));
  });

  it('INV-185: «Salva PDF» ridisegna e stampa dopo 80 ms, coi grafici già dentro', () => {
    conFrame();
    vi.useFakeTimers();
    const stampa = vi.fn();
    Object.defineProperty(window, 'print', { configurable: true, writable: true, value: stampa });   // happy-dom non lo ha
    const f = serviziFinti({ sessioni: sedute() });
    creaVistaReport(f.s, host, { schedaCompilata: compilata }).disegna();
    host.querySelector<HTMLElement>('#btnPrint')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(host.querySelector('#rep-ch-hack-squat svg.chart')).not.toBeNull();
    vi.advanceTimersByTime(79);
    expect(stampa).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(stampa).toHaveBeenCalledTimes(1);
    expect(f.modifiche).toEqual([]);
  });

  it('beforeprint → router.assicuraDisegnata(\'report\') e grafici completati subito', () => {
    conFrame();
    const f = serviziFinti({ sessioni: sedute() });
    const v = creaVistaReport(f.s, host, { schedaCompilata: compilata });
    f.assicura.mockImplementation(() => { v.disegna(); });
    window.dispatchEvent(new Event('beforeprint'));
    expect(f.assicura).toHaveBeenCalledWith('report');
    expect(host.querySelector('#rep-ch-hack-squat svg.chart')).not.toBeNull();
    expect(f.modifiche).toEqual([]);
  });

  it('beforeprint su un report già disegnato lo rifà: «generato il …» è l\'ora della stampa (INV-185)', () => {
    conFrame();
    const f = serviziFinti({ sessioni: sedute() });
    creaVistaReport(f.s, host, { schedaCompilata: compilata }).disegna();   // il router non lo ridisegnerebbe: gen invariato
    expect(host.querySelector('#printPeriod')?.textContent).toBe('Periodo: ultime 8 settimane · generato il 20/11/26 alle 18:00');
    Object.assign(f.s, { adesso: () => ms('2026-11-20T20:30:00') });
    window.dispatchEvent(new Event('beforeprint'));
    expect(host.querySelector('#printPeriod')?.textContent).toBe('Periodo: ultime 8 settimane · generato il 20/11/26 alle 20:30');
    expect(host.querySelector('#rep-ch-hack-squat svg.chart')).not.toBeNull();
    expect(f.modifiche).toEqual([]);
  });
});
