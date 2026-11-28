// Presentazione «Tactical Dark Forge» della vista Allenamento (P14, sotto-pacchetto F2; SPEC §4.1, §4.4, §7 e decisione 2
// del coordinatore): interruttori del personal trainer come <input type="checkbox" switch> ascoltati su `change` (un tocco
// = una sola azione), arco e percentuale dell'hero animati senza toccare il testo letto dai test, medaglia NEW PR che non
// rientra a ogni cifra. happy-dom; servizi finti attorno al dominio vero (aiuti.ts); dati solo sintetici.
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { ambienteDi } from '../../src/ui/allenamento/card.ts';
import { focusHtml, modelloFocus } from '../../src/ui/allenamento/focus.ts';
import { creaVistaAllenamento } from '../../src/ui/allenamento/vista.ts';
import { S, aperta, banco, ms, seduta } from './aiuti.ts';

const OGGI = '2026-11-16';
let host: HTMLElement;

beforeEach(() => {
  document.body.className = '';
  document.body.innerHTML = '<main class="view on" id="view-workout"></main><div id="focusHost"></div><div id="sheetHost"></div>';
  host = document.getElementById('view-workout') as HTMLElement;
  localStorage.clear();
});
afterEach(() => { document.body.innerHTML = ''; });

const el = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const x = root.querySelector<T>(sel);
  if (!x) throw new Error('manca ' + sel);
  return x;
};

describe('interruttori del personal trainer (decisione 2: label + input switch, delega su change)', () => {
  it('hero: markup dell\'interruttore, stessi data-a e testo; nessun aria-pressed su un checkbox', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    const label = el('#hero label.fx-pt');
    const input = el<HTMLInputElement>('input[type="checkbox"][data-a="pt"]', label);
    expect(input.hasAttribute('switch')).toBe(true);
    expect(input.checked).toBe(false);
    expect(input.hasAttribute('aria-pressed')).toBe(false);
    expect(el('.sw', label).getAttribute('aria-hidden')).toBe('true');
    expect(label.textContent).toBe('🧑‍🏫 Oggi seguito dal personal trainer');
    expect(label.classList.contains('on')).toBe(false);
  });

  it('hero: il tocco sulla label conta UNA volta (click della label + click sintetico sull\'input → un solo change)', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    b.registro.length = 0;
    el('#hero label.fx-pt span').click();
    expect(b.registro.filter((x) => x.startsWith('esegui:'))).toEqual(['esegui:pt']);
    expect(b.modifiche.filter((x) => x === 'pt')).toHaveLength(1);
    expect(b.stato.sessioni[0]?.pt).toBe(true);
    expect(v.aggiorna?.('pt')).toBe(true);
    expect(el('#hero .fx-pt').classList.contains('on')).toBe(true);
    expect(el<HTMLInputElement>('#hero [data-a="pt"]').checked).toBe(true);
  });

  it('hero: il tocco sull\'input (quello degli E2E) conta una volta; il secondo tocco toglie', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    el('#hero [data-a="pt"]').click();
    v.disegna();
    el('#hero [data-a="pt"]').click();
    expect(b.registro.filter((x) => x.startsWith('esegui:'))).toEqual(['esegui:pt', 'esegui:pt']);
    expect(b.stato.sessioni[0]?.pt).toBeFalsy();
    v.disegna();
    expect(el('#hero .fx-pt').classList.contains('on')).toBe(false);
  });

  it('modalità trainer: «Eseguito col personal trainer» conta una volta, sull\'esercizio mostrato (INV-109)', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    el('.ex[data-ex="hack-squat"] [data-a="focus"]', host).click();
    const fh = el('#focusHost');
    const label = el('[data-z="ptex"] label.fx-pt', fh);
    expect(el<HTMLInputElement>('input[type="checkbox"][switch][data-a="ptex"]', label).checked).toBe(false);
    b.registro.length = 0;
    el('span', label).click();
    expect(b.registro.filter((x) => x.startsWith('esegui:'))).toEqual(['esegui:ptex']);
    expect(b.stato.sessioni[0]?.ptEx).toEqual({ 'hack-squat': true });
    el('[data-a="ptex"]', fh).click();
    expect(b.registro.filter((x) => x.startsWith('esegui:'))).toEqual(['esegui:ptex', 'esegui:ptex']);
  });

  it('hero: dopo il cambio l\'interruttore è lo stesso nodo (il pallino può scorrere) e il fuoco resta sull\'input', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const ordine = (): string[] => [...el('#hero').children].map((c) => c.tagName + '.' + c.classList.item(0));
    const prima = ordine();
    const input = el<HTMLInputElement>('#hero [data-a="pt"]'), sw = el('#hero .sw'), ring = el('#hero .ring');
    input.focus();
    input.click();
    expect(v.aggiorna?.('pt')).toBe(true);
    expect(el('#hero [data-a="pt"]')).toBe(input);
    expect(el('#hero .sw')).toBe(sw);
    expect(document.activeElement).toBe(input);
    expect(input.checked).toBe(true);
    expect(input.hasAttribute('checked')).toBe(true);
    expect(el('#hero .fx-pt').classList.contains('on')).toBe(true);
    expect(el('#hero .ring')).not.toBe(ring);   // il resto dell'hero si riscrive come prima
    expect(ordine()).toEqual(prima);
    expect(document.querySelectorAll('#hero label.fx-pt')).toHaveLength(1);
    v.disegna();   // anche il ridisegno completo lo tiene
    expect(el('#hero .sw')).toBe(sw);
    expect(document.activeElement).toBe(input);
  });

  it('modalità trainer: «Eseguito col personal trainer» resta lo stesso nodo dopo il cambio, col fuoco', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    el('.ex[data-ex="hack-squat"] [data-a="focus"]', host).click();
    const fh = el('#focusHost');
    const input = el<HTMLInputElement>('[data-a="ptex"]', fh), sw = el('[data-z="ptex"] .sw', fh);
    input.focus();
    input.click();
    expect(v.aggiorna?.('pt')).toBe(true);
    expect(el('[data-a="ptex"]', fh)).toBe(input);
    expect(el('[data-z="ptex"] .sw', fh)).toBe(sw);
    expect(document.activeElement).toBe(input);
    expect(input.checked).toBe(true);
    expect(el('[data-z="ptex"] .fx-pt', fh).classList.contains('on')).toBe(true);
  });

  it('modalità trainer, seduta aperta: anche il ridisegno completo tiene interruttore e fuoco, con lo stesso markup', () => {
    const b = banco({ sessioni: [aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, inizio: ms('2026-11-16T17:30:00'),
      esercizi: { 'hack-squat': [S(10, 6)] } })] });
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    el('.ex[data-ex="hack-squat"] [data-a="focus"]', host).click();
    const fh = el('#focusHost');
    const input = el<HTMLInputElement>('[data-a="ptex"]', fh), sw = el('[data-z="ptex"] .sw', fh), x = el('.fx-x', fh);
    input.focus();
    input.click();
    v.disegna();
    expect(el('[data-a="ptex"]', fh)).toBe(input);
    expect(el('[data-z="ptex"] .sw', fh)).toBe(sw);
    expect(document.activeElement).toBe(input);
    expect(input.checked).toBe(true);
    expect(el('[data-z="ptex"] .fx-pt', fh).classList.contains('on')).toBe(true);
    expect(el('.fx-x', fh)).not.toBe(x);   // il resto si riscrive come prima
    // stesso markup di un innerHTML semplice (disegnaFocus)
    const m = modelloFocus(b.s), t = document.createElement('template');
    t.innerHTML = m ? focusHtml(m, ambienteDi(b.s)) : '';
    expect(fh.innerHTML).toBe(t.innerHTML);
  });

  it('modalità trainer senza seduta: il cambio che crea e poi svuota la seduta, con ridisegno completo, tiene interruttore e fuoco', () => {
    const b = banco();
    expect(b.stato.sessioni).toHaveLength(0);
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    el('.ex[data-ex="hack-squat"] [data-a="focus"]', host).click();
    const fh = el('#focusHost');
    const input = el<HTMLInputElement>('[data-a="ptex"]', fh), sw = el('[data-z="ptex"] .sw', fh);
    // nell'app vera la seduta che nasce e si svuota cambia la struttura: il router fa disegna(), non aggiorna()
    for (const atteso of [true, false]) {
      input.focus();
      input.click();
      v.disegna();
      expect(b.stato.sessioni[0]?.ptEx?.['hack-squat'] === true).toBe(atteso);
      expect(el('[data-a="ptex"]', fh)).toBe(input);
      expect(el('[data-z="ptex"] .sw', fh)).toBe(sw);
      expect(document.activeElement).toBe(input);
      expect(input.checked).toBe(atteso);
      expect(el('[data-z="ptex"] .fx-pt', fh).classList.contains('on')).toBe(atteso);
      expect(fh.querySelectorAll('label.fx-pt')).toHaveLength(1);
    }
  });

  it('l\'azione sta sul change, non sul click: un click annullato (l\'interruttore non cambia) non scrive nulla', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    b.registro.length = 0;
    const input = el<HTMLInputElement>('#hero [data-a="pt"]');
    input.addEventListener('click', (e) => { e.preventDefault(); });
    input.click();
    expect(input.checked).toBe(false);
    expect(b.registro.filter((x) => x.startsWith('esegui:'))).toEqual([]);
  });
});

describe('anello dell\'hero: arco WAAPI e percentuale che conta (SPEC §4.1, §5)', () => {
  const FINE = 'cubic-bezier(.33,1,.68,1)';
  const cubica = (t: number): number => 1 - (1 - t) ** 3;
  let coda: Map<number, FrameRequestCallback>;
  let ora: number;
  let prossimo: number;

  /** Fotogrammi a mano: requestAnimationFrame in coda, cancelAnimationFrame che la svuota, performance.now comandato. */
  function orologio(): void {
    coda = new Map();
    ora = 1000;
    prossimo = 1;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { coda.set(prossimo, cb); return prossimo++; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => { coda.delete(id); });
    vi.spyOn(window.performance, 'now').mockImplementation(() => ora);
  }
  function avanza(dt: number): void {
    ora += dt;
    const c = [...coda.values()];
    coda.clear();
    for (const f of c) f(ora);
  }
  const anima = (): MockInstance<Element['animate']> =>
    vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({}) as Animation);

  /** Seduta di oggi con le prime n serie dell'hack squat fatte. */
  const conFatte = (n: number): ReturnType<typeof banco> => banco({ sessioni: [aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6,
    inizio: ms('2026-11-16T17:30:00'), esercizi: { 'hack-squat': Array.from({ length: n }, () => S(10, 6)) } })] });

  it('primo disegno: arco da 0 al valore e conteggio in uno span aria-hidden; il <b> ha subito il testo finale', () => {
    orologio();
    const animate = anima();
    const b = conFatte(3);
    creaVistaAllenamento(b.s, host).disegna();
    const fg = el<SVGCircleElement>('#hero .ring .fg');
    const pct = el('#hero [data-testid="hero-pct"]');
    const finale = parseInt(pct.textContent ?? '', 10);
    expect(finale).toBeGreaterThan(0);
    expect(pct.textContent).toBe(String(finale) + '%');
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(fg);
    expect(animate.mock.calls[0]).toEqual([
      [{ strokeDashoffset: String(Number(fg.getAttribute('stroke-dasharray'))) },
        { strokeDashoffset: String(Number(fg.getAttribute('stroke-dashoffset'))) }],
      { duration: 900, easing: FINE },
    ]);
    const conta = el('#hero .ring .mid .conta');
    expect(conta.getAttribute('aria-hidden')).toBe('true');
    expect(pct.nextElementSibling).toBe(conta);
    expect(conta.textContent).toBe('0%');
    expect(pct.style.opacity).toBe('0');
    avanza(450);
    expect(conta.textContent).toBe(String(Math.round(finale * cubica(0.5))) + '%');
    expect(pct.textContent).toBe(String(finale) + '%');
    avanza(450);
    expect(host.querySelector('#hero .conta')).toBeNull();
    expect(pct.style.opacity).toBe('');
    expect(coda.size).toBe(0);
  });

  it('stesso valore al ridisegno: niente animazione; valore cambiato: si anima dal valore di prima', () => {
    orologio();
    const animate = anima();
    const b = conFatte(3);
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    avanza(900);
    const prima = el('#hero [data-testid="hero-pct"]').textContent;
    const offPrima = el('#hero .ring .fg').getAttribute('stroke-dashoffset');
    v.disegna();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(host.querySelector('#hero .conta')).toBeNull();
    b.stato.sessioni[0]!.esercizi['hack-squat']!.push(S(10, 6));
    v.disegna();
    expect(animate).toHaveBeenCalledTimes(2);
    expect(animate.mock.calls[1]?.[0]).toEqual([{ strokeDashoffset: String(Number(offPrima)) },
      { strokeDashoffset: String(Number(el('#hero .ring .fg').getAttribute('stroke-dashoffset'))) }]);
    expect(el('#hero .conta').textContent).toBe(prima);
  });

  it('un nuovo disegno durante il conteggio lo annulla (un solo span) e riparte dal punto raggiunto', () => {
    orologio();
    const animate = anima();
    const b = conFatte(3);
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    avanza(450);
    const aMeta = el('#hero .conta').textContent;
    b.stato.sessioni[0]!.esercizi['hack-squat']!.push(S(10, 6));
    v.disegna();
    expect(host.querySelectorAll('#hero .conta')).toHaveLength(1);
    expect(el('#hero .conta').textContent).toBe(aMeta);
    expect(coda.size).toBe(1);
    const da = Number((animate.mock.calls[1]?.[0] as { strokeDashoffset: string }[])[0]?.strokeDashoffset);
    const giro = Number(el('#hero .ring .fg').getAttribute('stroke-dasharray'));
    const fine = Number(el('#hero .ring .fg').getAttribute('stroke-dashoffset'));
    expect(da).toBeLessThan(giro);
    expect(da).toBeGreaterThan(fine);
    avanza(900);
    expect(host.querySelector('#hero .conta')).toBeNull();
    expect(el('#hero [data-testid="hero-pct"]').style.opacity).toBe('');
  });

  it('riduci movimento: niente arco animato né conteggio, il numero è subito quello finale', () => {
    orologio();
    const animate = anima();
    vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q } as MediaQueryList));
    creaVistaAllenamento(conFatte(3).s, host).disegna();
    expect(animate).not.toHaveBeenCalled();
    expect(host.querySelector('#hero .conta')).toBeNull();
    expect(el('#hero [data-testid="hero-pct"]').style.opacity).toBe('');
    expect(coda.size).toBe(0);
  });

  it('senza Element.animate (browser vecchi): nessun conteggio', () => {
    orologio();
    const d = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
    Object.defineProperty(Element.prototype, 'animate', { value: undefined, configurable: true, writable: true });
    try {
      creaVistaAllenamento(conFatte(3).s, host).disegna();
      expect(host.querySelector('#hero .conta')).toBeNull();
      expect(coda.size).toBe(0);
    } finally {
      if (d) Object.defineProperty(Element.prototype, 'animate', d);
    }
  });
});

describe('medaglia NEW PR: data-visto mentre resta uguale (SPEC §4.4)', () => {
  const prima = seduta({ data: '2026-11-09', giorno: 'A', scheda: 2, settimana: 5,
    esercizi: { 'leg-curl-mono': [S(15, 12), S(17.5, 10), S(20, 8)] } });

  it('stesso testo → data-visto (niente ingresso a ogni cifra); sparita e ricomparsa → ingresso di nuovo', () => {
    const b = banco({ sessioni: [prima] });
    b.s.ui.attivoPrima = 'hack-squat';
    b.s.ui.aperti.add('leg-curl-mono');
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6,
      esercizi: { 'leg-curl-mono': [S(22.5, null, false), S(null, null, false), S(null, null, false)] } }));
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const pr = (): HTMLElement | null => host.querySelector('.ex[data-ex="leg-curl-mono"] .serie[data-i="0"] [data-testid="live-pr"]');
    expect(pr()?.textContent).toBe('PR');
    expect(pr()?.hasAttribute('data-visto')).toBe(false);
    const imposta = (kg: number): void => {
      void b.s.serie.imposta({ exId: 'leg-curl-mono', i: 0, campo: 'kg' }, kg);
      expect(v.aggiorna?.('serie-valore')).toBe(true);
    };
    imposta(25);
    expect(pr()?.textContent).toBe('PR');
    expect(pr()?.hasAttribute('data-visto')).toBe(true);
    imposta(15);
    expect(pr()).toBeNull();
    imposta(22.5);
    expect(pr()?.textContent).toBe('PR');
    expect(pr()?.hasAttribute('data-visto')).toBe(false);
    // il testo dei test non cambia: la medaglia resta <span class="livepr" data-testid="live-pr">PR</span> più l'attributo
    imposta(27.5);
    expect(pr()?.outerHTML).toBe('<span class="livepr" data-testid="live-pr" data-visto="">PR</span>');
  });
});

describe('ridisegno completo: ciò che c\'era già non rifà l\'ingresso (SPEC §4.4, §5; cancello finale P14, giro 1)', () => {
  const prima = seduta({ data: '2026-11-09', giorno: 'A', scheda: 2, settimana: 5,
    esercizi: { 'leg-curl-mono': [S(15, 12), S(17.5, 10), S(20, 8)] } });

  it('medaglia con lo stesso testo e card già aperta → data-visto; card aperta adesso → niente data-visto', () => {
    const b = banco({ sessioni: [prima] });
    b.s.ui.attivoPrima = 'hack-squat';
    b.s.ui.aperti.add('leg-curl-mono');
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6,
      esercizi: { 'leg-curl-mono': [S(22.5, null, false), S(null, null, false), S(null, null, false)] } }));
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const card = (id: string): HTMLElement | null => host.querySelector('#workoutList article.ex[data-ex="' + id + '"]');
    const pr = (): HTMLElement | null => host.querySelector('.ex[data-ex="leg-curl-mono"] .serie[data-i="0"] [data-testid="live-pr"]');
    expect(pr()?.hasAttribute('data-visto')).toBe(false);
    expect(card('leg-curl-mono')?.hasAttribute('data-visto')).toBe(false);
    const chiusa = [...host.querySelectorAll<HTMLElement>('#workoutList article.ex.chiuso')].find((a) => a.dataset['ex'] !== 'leg-curl-mono');
    expect(chiusa).toBeDefined();
    const altra = chiusa?.dataset['ex'] ?? '';
    b.s.ui.aperti.add(altra);
    v.disegna();
    expect(pr()?.textContent).toBe('PR');
    expect(pr()?.hasAttribute('data-visto')).toBe(true);
    expect(card('leg-curl-mono')?.hasAttribute('data-visto')).toBe(true);
    expect(card(altra)?.classList.contains('chiuso')).toBe(false);
    expect(card(altra)?.hasAttribute('data-visto')).toBe(false);
    // il markup letto dai test resta quello di riga-serie più l'attributo visivo
    expect(pr()?.outerHTML).toBe('<span class="livepr" data-testid="live-pr" data-visto="">PR</span>');
  });
});
