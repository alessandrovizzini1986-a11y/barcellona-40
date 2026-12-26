// Vista «Storico» nel DOM (contratto §3.12, §4.3, §4.5, §4.6, §5.3–5.4; C-03, C-30; INV-015, INV-166…168, INV-190;
// bp-1 §6.2, bp-3 §9.6, bp-4 §6.2, §8.5, §10.4; C-34, D-25): il disegno non scrive mai; il grafico nel frame dopo;
// sedute pigre; elimina, chiudi e scarta passano da esegui → modifica; mappa, landmark e grafico cambiano solo StatoUi;
// il dettaglio aria-live della mappa resta lo stesso nodo; vista trainer con le tendine aperte e i corpi a blocchi di
// 3; briefing con «Copia» (ripiego: testo selezionato), «Condividi» (AbortError ignorato), «Scarica .md» e la riga
// condividi.android solo dopo un download su Android.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EsitoFile, Sessione } from '../../src/types.ts';
import { creaVistaStorico } from '../../src/ui/storico/vista.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { ms, serviziFinti, type Finti } from './aiuti.ts';

const ORA = '2026-11-20T18:00:00';
const x = (n: number, kg: number, reps: number) => Array.from({ length: n }, () => S(kg, reps));
const sedute = (): Sessione[] => [
  seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': x(4, 20, 6), 'chin-up': x(4, 0, 6) } }),
  seduta({ data: '2026-11-12', settimana: 5, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': x(4, -30, 7), 'lat-monobraccio': x(3, 30, 10) } }),
  seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': x(4, 22.5, 6) } }),
  seduta({ data: '2026-11-19', settimana: 6, giorno: 'B', scheda: 2, esercizi: { 'stacchi-rumeni': x(4, 20, 6) } }),
  seduta({ data: '2026-11-13', settimana: 5, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(20, 6), S(20, 6, false)] } }),
  seduta({ data: '2026-11-14', settimana: 5, giorno: 'B', scheda: 2, chiusa: false, esercizi: { 'dip-assistiti': [S(-30, 6, false)] } }),
];

let host: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<main class="view" id="view-history"></main><div id="sheetHost"></div>';
  host = document.querySelector<HTMLElement>('#view-history')!;
});
afterEach(() => { vi.useRealTimers(); });

function crea(o: Parameters<typeof serviziFinti>[0] = {}): Finti & { est: { sezioneDati: ReturnType<typeof vi.fn>; bannerTrainer: ReturnType<typeof vi.fn> }; v: ReturnType<typeof creaVistaStorico> } {
  const f = serviziFinti({ sessioni: sedute(), ora: ORA, ...o });
  const est = { sezioneDati: vi.fn(), bannerTrainer: vi.fn() };
  const v = creaVistaStorico(f.s, host, est);
  return { ...f, est, v };
}
const clic = (sel: string): void => { host.querySelector<HTMLElement>(sel)!.click(); };
const apri = (el: HTMLDetailsElement, aperta = true): void => { el.open = aperta; el.dispatchEvent(new Event('toggle')); };
const dettagli = (): HTMLDetailsElement[] => Array.from(host.querySelectorAll<HTMLDetailsElement>('#sessList details.sess'));
/** Il frame dopo quello chiesto dalla vista (happy-dom li serve in ordine). */
const frame = (): Promise<void> => new Promise((r) => { window.requestAnimationFrame(() => { r(); }); });
/** Lascia finire promesse e gestori in coda (macrotask). */
const coda = (): Promise<void> => new Promise((r) => { setTimeout(r, 0); });

describe('disegno (C-30, §5.3)', () => {
  it('disegna() non chiama mai modifica, nemmeno ridisegnando; ci sono gli ID di §5.3', async () => {
    const f = crea();
    expect(f.v.id).toBe('storico');
    expect(f.v.genDisegnata).toBe(-1);
    f.v.disegna();
    f.v.disegna();
    await frame();
    expect(f.modifiche).toEqual([]);
    for (const sel of ['#tbanner', '#glance .glance', '#histTop .tiles', '#gruppiBox #mappaMuscoli svg.mappa', '#gruppiBox #landmarkBox details.landmark',
      '#gruppiBox #volumeBox .gbars', '#chartEx', '#chartBox svg.chart', '#chartHint', '#sessList details.sess[data-id]', '#daSistemare .dasistemare', '#datiHost',
      '[data-testid="glance-pct"]', '[data-a="briefing"]']) {
      expect(host.querySelector(sel), sel).not.toBeNull();
    }
    expect(Array.from(host.querySelectorAll('h2.sec')).map((h) => h.textContent)).toEqual(['Gruppi muscolari', 'Progressione', 'Sessioni']);
    expect(host.querySelector('#tbanner')?.innerHTML).toBe('');
    expect(host.querySelector('#datiHost')?.innerHTML).toBe('');
  });

  it('bp-4 §6.2 regola 5: il grafico arriva nel frame dopo il disegno; più disegni di fila ne chiedono uno solo', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const f = crea();
    f.v.disegna();
    f.v.disegna();
    expect(raf).toHaveBeenCalledTimes(1);
    expect(host.querySelector('#glance .glance')).not.toBeNull();
    expect(host.querySelector('#chartEx')?.querySelectorAll('option').length).toBeGreaterThan(0);
    expect(host.querySelector('#chartBox')?.innerHTML).toBe('');
    await frame();
    expect(host.querySelector('#chartBox svg.chart')).not.toBeNull();
    expect(host.querySelector('#chartHint')?.textContent).toBe('Carico migliore per sessione · +2.5 kg da 10/11/26');
    f.v.disegna();
    expect(raf).toHaveBeenCalledTimes(3);                  // il nuovo disegno della vista e il frame() del test
    expect(f.modifiche).toEqual([]);
  });

  it('#tbanner e #datiHost restano gli stessi nodi e vanno a est a ogni disegno', () => {
    const f = crea();
    f.v.disegna();
    const banner = host.querySelector('#tbanner'), dati = host.querySelector('#datiHost');
    f.v.disegna();
    expect(host.querySelector('#tbanner')).toBe(banner);
    expect(host.querySelector('#datiHost')).toBe(dati);
    expect(f.est.bannerTrainer.mock.calls).toEqual([[banner], [banner]]);
    expect(f.est.sezioneDati.mock.calls).toEqual([[dati], [dati]]);
  });

  it('INV-166: sedute dalla più recente col solo <summary>; il corpo al primo toggle aperto, una volta sola (§4.6)', () => {
    const f = crea();
    f.v.disegna();
    const d = dettagli();
    expect(d.map((x) => x.dataset['id'])).toEqual(['2026-11-19-B', '2026-11-17-A', '2026-11-12-B', '2026-11-10-A']);
    expect(d.every((x) => !x.open && x.querySelector('.scmeta') === null)).toBe(true);
    apri(d[1]!);
    expect(d[1]!.querySelectorAll('.scmeta')).toHaveLength(1);
    expect(d[1]!.querySelector('[data-a="elimina-seduta"]')?.textContent).toBe('Elimina sessione');
    expect(f.s.ui.sedutaEspansa.has('2026-11-17-A')).toBe(true);
    apri(d[1]!, false);
    apri(d[1]!);
    expect(d[1]!.querySelectorAll('.scmeta')).toHaveLength(1);
    // un ridisegno tiene aperta (col corpo) la seduta espansa; chiusa, esce dall'insieme
    f.v.disegna();
    const dopo = dettagli()[1]!;
    expect(dopo.open).toBe(true);
    expect(dopo.querySelectorAll('.scmeta')).toHaveLength(1);
    apri(dopo, false);
    expect(f.s.ui.sedutaEspansa.has('2026-11-17-A')).toBe(false);
    expect(f.modifiche).toEqual([]);
  });

  it('nessuna seduta chiusa: il testo vuoto della 1.0 e niente colpo d\'occhio', () => {
    const f = crea({ sessioni: [] });
    f.v.disegna();
    expect(host.querySelector('#sessList')?.textContent).toBe('📈Ancora nessuna sessione chiusa.La prima è la più dura 💪');
    expect(host.querySelector('#glance')?.innerHTML).toBe('');
    expect(host.querySelector('#daSistemare')?.innerHTML).toBe('');
  });
});

describe('azioni che scrivono (C-03)', () => {
  it('INV-167: «Elimina sessione» chiede conferma, poi esegui → modifica(\'elimina-seduta\'), toast senza stile', () => {
    const f = crea();
    f.v.disegna();
    apri(dettagli()[0]!);
    f.risposta.valore = false;
    clic('[data-a="elimina-seduta"]');
    expect(f.conferme).toEqual(['Elimino questa sessione dallo storico?']);
    expect(f.modifiche).toEqual([]);
    f.risposta.valore = true;
    clic('[data-a="elimina-seduta"]');
    expect(f.modifiche).toEqual(['elimina-seduta']);
    expect(f.stato.sessioni.some((s) => s.id === '2026-11-19-B')).toBe(false);
    expect(f.toast).toEqual([{ testo: 'Sessione eliminata', stile: undefined }]);
    expect(f.s.ui.sedutaEspansa.has('2026-11-19-B')).toBe(false);
    expect(f.errori).toEqual([]);
  });

  it('bp-1 §6.2: «Chiudi ora» → modifica(\'chiudi-dimenticata\'): chiusa, fine resta null, chiusaIl = adesso', () => {
    const f = crea();
    f.v.disegna();
    expect(host.querySelectorAll('#daSistemare li')).toHaveLength(2);
    clic('[data-a="chiudi-dimenticata"]');
    expect(f.modifiche).toEqual(['chiudi-dimenticata']);
    const s = f.stato.sessioni.find((x) => x.id === '2026-11-13-A')!;
    expect([s.chiusa, s.fine, s.chiusaIl]).toEqual([true, 3600e3 + ms('2026-11-13T18:00:00'), ms(ORA)]);
    expect(f.toast).toEqual([{ testo: 'Seduta chiusa: ora è nello storico ✔', stile: 'good' }]);
  });

  it('«Scarta»: conferma; dimenticata → modifica(\'annulla-seduta\'), bozza → modifica(\'scarta-bozza\')', () => {
    const f = crea();
    f.v.disegna();
    f.risposta.valore = false;
    clic('[data-a="scarta-bozza"][data-id="2026-11-14-B"]');
    expect(f.conferme).toEqual(['Scarto la seduta del 14/11/26? Non finisce nello storico.']);
    expect(f.modifiche).toEqual([]);
    f.risposta.valore = true;
    clic('[data-a="scarta-bozza"][data-id="2026-11-14-B"]');
    clic('[data-a="scarta-bozza"][data-id="2026-11-13-A"]');
    expect(f.modifiche).toEqual(['scarta-bozza', 'annulla-seduta']);
    expect(f.stato.sessioni.filter((s) => !s.chiusa)).toEqual([]);
    expect(f.toast.map((t) => t.testo)).toEqual(['Seduta scartata', 'Seduta scartata']);
  });

  it('un errore sincrono di modifica arriva a esegui, non al gestore', () => {
    const f = crea();
    f.s.archivio.modifica = () => { throw new Error('occupato'); };
    f.v.disegna();
    clic('[data-a="chiudi-dimenticata"]');
    expect(f.errori).toHaveLength(1);
    expect(f.toast).toEqual([]);
  });
});

describe('mappa, landmark, grafico (solo StatoUi)', () => {
  it('finestra della mappa: ui.mappa.finestra, periodo e landmark con la stessa finestra; fuoco sul bottone', () => {
    const f = crea();
    f.v.disegna();
    clic('[data-a="mappa-finestra"][data-v="media4"]');
    expect(f.s.ui.mappa.finestra).toBe('media4');
    expect(host.querySelector('.mper')?.textContent).toBe('Media 4 settimane · al 20/11');
    expect(host.querySelector('[data-v="media4"]')?.getAttribute('aria-checked')).toBe('true');
    expect(host.querySelector('#landmarkBox')?.textContent).toContain('media delle ultime 4 settimane');
    expect(document.activeElement).toBe(host.querySelector('[data-a="mappa-finestra"][data-v="media4"]'));
    expect(f.modifiche).toEqual([]);
  });

  it('muscolo: dall\'elenco (con fuoco) o dalla figura; un secondo tocco lo deseleziona', () => {
    const f = crea();
    f.v.disegna();
    clic('#mappaMuscoli .mriga[data-m="quadricipiti"]');
    expect(f.s.ui.mappa.muscolo).toBe('quadricipiti');
    expect(host.querySelector('[data-testid="mappa-dettaglio"]')?.textContent)
      .toBe('Quadricipiti · 4 serie (ultimi 7 giorni) · fascia 1–4,5Hack squat · 4 serie × 1');
    expect(host.querySelectorAll('polygon.sel')).toHaveLength(2);
    expect(document.activeElement).toBe(host.querySelector('#mappaMuscoli .mriga[data-m="quadricipiti"]'));
    host.querySelector('polygon[data-m="quadricipiti"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(f.s.ui.mappa.muscolo).toBeNull();
    host.querySelector('polygon[data-m="dorsali"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(f.s.ui.mappa.muscolo).toBe('dorsali');
    expect(host.querySelector('[data-testid="mappa-dettaglio"]')?.textContent).toContain('Nessun esercizio fatto');
    // ridisegnando la scelta resta
    f.v.disegna();
    expect(host.querySelector('.mriga[data-m="dorsali"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(f.modifiche).toEqual([]);
  });

  it('bp-3 §9.6: il dettaglio aria-live resta lo stesso nodo; il contenuto cambia solo quando cambia la scelta', () => {
    const f = crea();
    f.v.disegna();
    const dett = host.querySelector('[data-testid="mappa-dettaglio"]')!;
    expect(dett.getAttribute('aria-live')).toBe('polite');
    expect(dett.textContent).toBe('Tocca un muscolo per vedere da quali esercizi arrivano le serie.');
    clic('#mappaMuscoli .mriga[data-m="quadricipiti"]');
    expect(host.querySelector('[data-testid="mappa-dettaglio"]')).toBe(dett);
    expect(dett.textContent).toMatch(/^Quadricipiti · 4 serie \(ultimi 7 giorni\)/);
    clic('[data-a="mappa-finestra"][data-v="media4"]');
    expect(host.querySelector('[data-testid="mappa-dettaglio"]')).toBe(dett);
    expect(dett.textContent).toMatch(/^Quadricipiti · 2 serie \(media 4 settimane\)/);
    // un ridisegno della vista con la stessa scelta non tocca il dettaglio: niente annunci ripetuti
    const primo = dett.firstChild;
    f.v.disegna();
    expect(host.querySelector('[data-testid="mappa-dettaglio"]')).toBe(dett);
    expect(dett.firstChild).toBe(primo);
    expect(f.modifiche).toEqual([]);
  });

  it('il <details> dei landmark resta aperto fra un disegno e l\'altro', () => {
    const f = crea();
    f.v.disegna();
    const lm = host.querySelector<HTMLDetailsElement>('details.landmark')!;
    expect(lm.open).toBe(false);
    apri(lm);
    f.v.disegna();
    expect(host.querySelector<HTMLDetailsElement>('details.landmark')?.open).toBe(true);
  });

  it('INV-173: cambio di esercizio nel menu → ui.graficoEx, grafico e didascalia; la scelta resta al ridisegno', async () => {
    const f = crea();
    f.v.disegna();
    await frame();
    const sel = host.querySelector<HTMLSelectElement>('#chartEx')!;
    expect(sel.value).toBe('hack-squat');
    expect(host.querySelector('#chartHint')?.textContent).toBe('Carico migliore per sessione · +2.5 kg da 10/11/26');
    sel.value = 'dip-assistiti';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(f.s.ui.graficoEx).toBe('dip-assistiti');
    expect(host.querySelector('#chartBox')?.textContent).toBe('Una sola sessione: al prossimo allenamento parte la curva 📈');
    expect(host.querySelector('#chartHint')?.textContent).toBe('');
    f.v.disegna();
    expect(host.querySelector<HTMLSelectElement>('#chartEx')?.value).toBe('dip-assistiti');
  });
});

describe('vista trainer (§4.5, §4.6, INV-168, INV-190)', () => {
  // dal 01/12 (riepilogo e pagine) le tendine partono chiuse anche qui: prima erano tutte aperte (INV-190)
  it('tendine chiuse, corpo al tocco; niente Elimina, briefing, landmark, Da sistemare né card dei dati; nessuna scrittura', () => {
    vi.useFakeTimers();
    const chiuse = Array.from({ length: 7 }, (_, i) => seduta({ data: '2026-11-0' + String(i + 1), settimana: 4, giorno: 'A', scheda: 2,
      esercizi: { 'hack-squat': x(4, 15 + i, 6) } }));
    const f = crea({ modo: 'trainer', sessioni: [...chiuse, ...sedute().slice(4)] });
    f.v.disegna();
    const d = dettagli();
    expect(d).toHaveLength(7);
    expect(d.some((x) => x.open)).toBe(false);
    expect(host.querySelectorAll('.scmeta')).toHaveLength(0);
    expect(d[0]?.dataset['id']).toBe('2026-11-07-A');
    apri(d[0]!);
    expect(d.map((x) => x.querySelectorAll('.scmeta').length)).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(host.querySelector('[data-a="elimina-seduta"]')).toBeNull();
    expect(host.querySelector('[data-a="briefing"]')).toBeNull();
    expect(host.querySelector('[data-a="pag"][data-p="dati"]')).toBeNull();
    expect(host.querySelector('#landmarkBox')?.innerHTML).toBe('');
    expect(host.querySelector('#daSistemare')?.innerHTML).toBe('');
    // bp-3 §9.3 regola 5: la mappa guarda i 7 giorni fino all'ultima seduta pubblicata, non a oggi
    expect(host.querySelector('.mper')?.textContent).toBe('Ultimi 7 giorni · al 07/11');
    // un ridisegno tiene aperta la seduta già aperta, col suo corpo una volta sola
    f.v.disegna();
    expect(dettagli()[0]!.open).toBe(true);
    expect(dettagli()[0]!.querySelectorAll('.scmeta')).toHaveLength(1);
    expect(f.modifiche).toEqual([]);
  });
});

describe('briefing per coach AI (bp-4 §10.4, C-34)', () => {
  it('foglio con anteprima e ambito; «📋 Copia» negli appunti; «Scarica .md» con salvaFile; nessuna scrittura', async () => {
    const scrivi = vi.fn((testo: string) => Promise.resolve(testo.length));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: scrivi } });
    const f = crea();
    f.v.disegna();
    clic('[data-a="briefing"]');
    const foglio = document.querySelector<HTMLElement>('#sheetHost .sheet')!;
    expect(foglio.querySelector('h3')?.textContent).toBe('Briefing per coach AI');
    const area = (): HTMLTextAreaElement => foglio.querySelector<HTMLTextAreaElement>('.briefing-testo')!;
    expect(area().value).toMatch(/^# Briefing allenamento · IronHorse/);
    expect(area().value).toContain('(ambito: scheda corrente)');
    expect(foglio.querySelector('[data-a="briefing-copia"]')?.textContent).toBe('📋 Copia');
    foglio.querySelector<HTMLElement>('[data-a="briefing-ambito"][data-v="tutto"]')!.click();
    expect(area().value).toContain('(ambito: tutto lo storico)');
    expect(foglio.querySelector('[data-v="tutto"]')?.getAttribute('aria-checked')).toBe('true');
    foglio.querySelector<HTMLElement>('[data-a="briefing-copia"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(scrivi).toHaveBeenCalledWith(area().value);
    expect(f.toast).toEqual([{ testo: 'Briefing copiato ✔', stile: 'good' }]);
    foglio.querySelector<HTMLElement>('[data-a="briefing-scarica"]')!.click();
    expect(f.salvati.map((x) => [x.nome, x.tipo])).toEqual([['briefing-ironhorse-scheda2-sett6.md', 'text/markdown']]);
    expect(await f.salvati[0]!.testo).toBe(area().value);
    expect(area().value).not.toMatch(/\d{4}-\d{2}-\d{2}/);         // anonimo: niente date di calendario
    expect(f.modifiche).toEqual([]);
    expect(f.errori).toEqual([]);
  });

  it.each([
    ['rifiutano', { writeText: () => Promise.reject(new Error('no')) }],
    ['mancano', undefined],
  ])('appunti che %s: tutto il testo selezionato e avviso, nessun errore', async (_caso, appunti) => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: appunti });
    const f = crea();
    f.v.disegna();
    clic('[data-a="briefing"]');
    const area = document.querySelector<HTMLTextAreaElement>('#sheetHost .briefing-testo')!;
    area.setSelectionRange(0, 0);
    document.querySelector<HTMLElement>('#sheetHost [data-a="briefing-copia"]')!.click();
    await coda();
    expect(area.value.length).toBeGreaterThan(100);
    expect([area.selectionStart, area.selectionEnd]).toEqual([0, area.value.length]);
    expect(f.toast).toEqual([{ testo: 'Non riesco a copiare: tieni premuto sul testo e copialo a mano.', stile: 'warn' }]);
    expect(f.errori).toEqual([]);
  });
});

describe('briefing: riga condividi.android e «📤 Condividi» (C-34, D-25/INV-201)', () => {
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'userAgent');
    Reflect.deleteProperty(navigator, 'share');
  });
  const agente = (ua: string): void => { Object.defineProperty(navigator, 'userAgent', { configurable: true, value: ua }); };
  /** La vista col foglio del briefing aperto; salvaFile risponde con gli esiti dati, in ordine. */
  function foglio(...esiti: EsitoFile[]): Finti & { el: HTMLElement } {
    const f = crea();
    f.s.salvaFile = () => Promise.resolve(esiti.shift() ?? 'scaricato');
    f.v.disegna();
    clic('[data-a="briefing"]');
    return { ...f, el: document.querySelector<HTMLElement>('#sheetHost .sheet')! };
  }
  const scarica = async (el: HTMLElement): Promise<boolean> => {
    el.querySelector<HTMLElement>('[data-a="briefing-scarica"]')!.click();
    await coda();
    return el.querySelector<HTMLElement>('.briefing-android')!.hidden === true;
  };

  it('su Android la riga compare solo quando salvaFile ha scaricato; con «condiviso» o «annullato» resta nascosta', async () => {
    agente(ANDROID);
    const f = foglio('condiviso', 'scaricato', 'annullato');
    const riga = f.el.querySelector<HTMLElement>('.briefing-android')!;
    expect(riga.textContent).toBe('Su Android il file finisce in Download: allegalo a mano su WhatsApp.');
    expect(riga.hidden).toBe(true);
    expect(await scarica(f.el)).toBe(true);
    expect(await scarica(f.el)).toBe(false);
    expect(await scarica(f.el)).toBe(true);
    expect(f.errori).toEqual([]);
    expect(f.modifiche).toEqual([]);
  });

  it.each([['iPhone', IPHONE], ['happy-dom (desktop)', '']])('fuori da Android (%s) la riga resta nascosta anche dopo un download', async (_n, ua) => {
    if (ua) agente(ua);
    expect(/Android/i.test(navigator.userAgent)).toBe(false);
    const f = foglio('scaricato');
    expect(await scarica(f.el)).toBe(true);
    expect(f.errori).toEqual([]);
  });

  it('nell\'app Android il bottone è «Salva .md» e la riga dice dov\'è finito il file: nei Download, o solo proposto', async () => {
    const f = crea();
    (f.s as { fileNativo?: boolean }).fileNativo = true;
    const esiti: EsitoFile[] = ['salvato', 'proposto'];
    f.s.salvaFile = () => Promise.resolve(esiti.shift() ?? 'annullato');
    f.v.disegna();
    clic('[data-a="briefing"]');
    const el = document.querySelector<HTMLElement>('#sheetHost .sheet')!, riga = el.querySelector<HTMLElement>('.briefing-android')!;
    expect(el.querySelector('[data-a="briefing-scarica"]')?.textContent).toBe('💾 Salva .md');
    expect(await scarica(el)).toBe(false);
    expect(riga.textContent).toBe('Salvato in Download ✔');
    expect(await scarica(el)).toBe(false);
    expect(riga.textContent).toBe('Scegli dove mandarlo');
    expect(await scarica(el)).toBe(true);
    expect(f.errori).toEqual([]);
  });

  it('senza navigator.share niente «📤 Condividi»', () => {
    expect('share' in navigator).toBe(false);
    const f = foglio();
    expect(f.el.querySelector('[data-a="briefing-condividi"]')).toBeNull();
    expect(f.el.querySelector('[data-a="briefing-copia"]')?.className).toBe('btn pri');
  });

  it('«📤 Condividi»: chi chiude il foglio di condivisione (AbortError) non è un errore; gli altri errori vanno a esegui', async () => {
    const condividi = vi.fn<(d: ShareData) => Promise<void>>(() => Promise.resolve())
      .mockRejectedValueOnce(new DOMException('Share canceled', 'AbortError'))
      .mockRejectedValueOnce(new DOMException('Permesso negato', 'NotAllowedError'));
    Object.defineProperty(navigator, 'share', { configurable: true, value: condividi });
    const f = foglio();
    const bottone = f.el.querySelector<HTMLElement>('[data-a="briefing-condividi"]')!;
    expect(bottone.textContent).toBe('📤 Condividi');
    bottone.click();
    await coda();
    expect(condividi).toHaveBeenCalledWith({ title: 'Briefing per coach AI', text: f.el.querySelector<HTMLTextAreaElement>('.briefing-testo')!.value });
    expect(f.errori).toEqual([]);
    bottone.click();
    await coda();
    expect(f.errori).toHaveLength(1);
    expect((f.errori[0] as DOMException).name).toBe('NotAllowedError');
    bottone.click();
    await coda();
    expect(condividi).toHaveBeenCalledTimes(3);
    expect(f.errori).toHaveLength(1);
    expect(f.toast).toEqual([]);
    expect(f.modifiche).toEqual([]);
  });
});
