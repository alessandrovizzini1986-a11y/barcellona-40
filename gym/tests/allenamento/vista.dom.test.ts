// Vista Allenamento nel DOM (P08; contratto §3.10, §4.3, §5.3–5.4; C-05, C-28, C-30; INV-015, INV-066, INV-074,
// INV-107, INV-141…145). happy-dom; servizi finti attorno al dominio vero (aiuti.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creaVistaAllenamento } from '../../src/ui/allenamento/vista.ts';
import { azioni } from '../../src/ui/allenamento/azioni.ts';
import { assicuraSessione } from '../../src/persistenza/bonifica.ts';
import type * as Bonifica from '../../src/persistenza/bonifica.ts';
import { ORA_S1, S, aperta, banco, ms } from './aiuti.ts';

vi.mock('../../src/persistenza/bonifica.ts', async (originale) => {
  const vero = await originale<typeof Bonifica>();
  return { ...vero, assicuraSessione: vi.fn(vero.assicuraSessione) };
});

const OGGI = '2026-11-16';
let host: HTMLElement;

beforeEach(() => {
  document.body.className = '';
  document.body.innerHTML = '<main class="view on" id="view-workout"></main><div id="focusHost"></div><div id="sheetHost"></div>';
  host = document.getElementById('view-workout') as HTMLElement;
  localStorage.clear();
  vi.mocked(assicuraSessione).mockClear();
});
afterEach(() => { document.body.innerHTML = ''; });

/** I due tick del riscaldamento (INV-105), in modo sincrono come due tocchi. */
function azioniWarm(b: ReturnType<typeof banco>): void {
  void azioni.warm(b.s, 0);
  void azioni.warm(b.s, 1);
}

const clic = (sel: string, root: ParentNode = document): void => {
  const el = root.querySelector<HTMLElement>(sel);
  if (!el) throw new Error('manca ' + sel);
  el.click();
};

describe('il disegno è in sola lettura (C-30, INV-015)', () => {
  it('disegna() non chiama modifica, assicuraSessione, motore.avvia, voce.impostaLivello, né scrive localStorage', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    v.disegna();
    b.s.ui.giorno = 'B';
    v.disegna();
    expect(b.modifiche).toEqual([]);
    expect(assicuraSessione).not.toHaveBeenCalled();
    expect(b.avvii).toEqual([]);
    expect(b.registro.filter((x) => x.startsWith('voce.livello'))).toEqual([]);
    expect(b.stato.sessioni).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it('anche con la modalità trainer aperta e una seduta in corso', () => {
    const b = banco({ sessioni: [aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, inizio: ms('2026-11-16T17:30:00'),
      esercizi: { 'hack-squat': [S(10, 6)] } })] });
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    clic('.ex[data-ex="hack-squat"] [data-a="focus"]', host);
    v.disegna();
    expect(b.modifiche).toEqual([]);
    expect(assicuraSessione).not.toHaveBeenCalled();
  });
});

describe('markup e ID stabili (§5.3–5.4)', () => {
  it('host, card, righe e bottoni; nessun input numerico', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    for (const id of ['prossimo', 'hero', 'warmup', 'dayChips', 'workoutList', 'stretch', 'noteSeduta', 'btnCloseSession', 'btnCancelSession']) {
      expect(document.getElementById(id), id).not.toBeNull();
    }
    expect(host.querySelectorAll('input[type=number]')).toHaveLength(0);
    expect(host.querySelectorAll('article.ex[data-ex]')).toHaveLength(8);
    expect(host.querySelectorAll('article.ex.active[data-ex="hack-squat"] .serie[data-i]')).toHaveLength(4);
    expect(host.querySelector('.serie[data-i="0"] button.val[data-a="num"][data-f="kg"].proposto')).not.toBeNull();
    expect(host.querySelector('.serie[data-i="0"] button.ck[data-a="ck"]')).not.toBeNull();
    expect(host.querySelector('.ssgroup[data-ss="A5"] article.ex[data-ex="australian-pull-up"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="prossimo-meta"]')?.textContent).toBe('8 esercizi · 27 serie · ~60 min' + 'ultima volta: mai fatto prima');
    expect(host.querySelector('[data-testid="hero-pct"]')?.textContent).toBe('0%');
    expect(host.querySelector('[data-testid="rampa-hack-squat"]')).not.toBeNull();
    expect(document.getElementById('btnCloseSession')?.dataset['a']).toBe('chiudi-seduta');
    expect(document.getElementById('btnCancelSession')?.dataset['a']).toBe('annulla-seduta');
  });

  it('testata «seduta in corso» solo quando il Contesto è tenuto dalla seduta (C-05)', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const t = host.querySelector<HTMLElement>('.testata-seduta');
    expect(t?.hidden).toBe(true);
    b.stato.sessioni.push(aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, esercizi: { 'hack-squat': [S(10, 6)] } }));
    v.disegna();
    expect(t?.hidden).toBe(false);
    expect(t?.textContent).toBe('Scheda 2 · settimana 6 · seduta in corso');
  });

  it('pannello «☀ Schermo» con le tre modalità e sempre la riga schermo.limite (C-28); senza voce restano i livelli dei suoni (Forge, decisione 7)', () => {
    const b = banco({ voceDisponibile: false });
    creaVistaAllenamento(b.s, host).disegna();
    const hero = document.getElementById('hero');
    expect([...(hero?.querySelectorAll<HTMLElement>('[data-a="schermo"]') ?? [])].map((x) => x.dataset['v'])).toEqual(['seduta', 'timer', 'mai']);
    expect(hero?.querySelector('[data-a="schermo"].on')?.textContent).toBe('Seduta');
    expect(hero?.querySelector('.schermo .limite')?.textContent)
      .toBe('Se blocchi il telefono, a fine recupero non ti avviso: te lo dico quando torni.');
    expect(hero?.querySelectorAll('[data-a="voce"]')).toHaveLength(3);
    expect(hero?.querySelector('[data-a="voceprova"]')).toBeNull();
    const conVoce = banco();
    document.body.innerHTML = '<main id="view-workout"></main><div id="focusHost"></div>';
    host = document.getElementById('view-workout') as HTMLElement;
    creaVistaAllenamento(conVoce.s, host).disegna();
    expect(host.querySelectorAll('[data-a="voce"]')).toHaveLength(3);
    expect(host.querySelector('[data-a="voce"].on')?.textContent).toBe('Bassa');
  });
});

describe('gestori delegati (C-03: ogni scrittura passa da s.esegui)', () => {
  it('✓ della riga → esegui(spunta) → la seduta nasce; al ridisegno la riga è fatta; ri-tocco → togli', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    b.registro.length = 0;
    clic('.ex[data-ex="hack-squat"] .serie[data-i="0"] [data-a="ck"]', host);
    expect(b.registro.filter((x) => x !== 'contesto')[0]).toBe('esegui:spunta');
    expect(b.modifiche).toEqual(['serie-fatta']);
    v.disegna();
    expect(host.querySelector('.ex[data-ex="hack-squat"] .serie[data-i="0"]')?.classList.contains('fatta')).toBe(true);
    expect(host.querySelector('.ex[data-ex="hack-squat"] .serie[data-i="1"]')?.classList.contains('next')).toBe(true);
    clic('.ex[data-ex="hack-squat"] .serie[data-i="0"] [data-a="ck"]', host);
    expect(b.modifiche).toEqual(['serie-fatta', 'serie-tolta']);
  });

  it('bottone-valore → cassetto sul bersaglio, senza scrivere', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    b.registro.length = 0;
    clic('.ex[data-ex="hack-squat"] .serie[data-i="2"] [data-f="reps"]', host);
    expect(b.registro).toEqual(['cassetto.apri:hack-squat:2:reps']);
  });

  it('chip del giorno: nessuna scrittura, ridisegno (INV-066)', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    clic('#dayChips [data-g="B"]', host);
    expect(b.s.ui.giorno).toBe('B');
    expect(b.modifiche).toEqual([]);
    expect(b.registro).toContain('invalida:ui');
  });

  it('intestazione della card: apre o chiude senza scrivere (INV-074)', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    clic('.ex[data-ex="chin-up"] .head .grow', host);
    expect(b.s.ui.aperti.has('chin-up')).toBe(true);
    clic('.ex[data-ex="hack-squat"] .head .grow', host);
    expect(b.s.ui.chiusi.has('hack-squat')).toBe(true);
    expect(b.modifiche).toEqual([]);
  });

  it('rampa chiusa a mano: resta chiusa a attivo invariato, dopo un cambio di giorno torna a rampaConsigliata (INV-066, INV-074)', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const sel = '[data-testid="rampa-hack-squat"] [data-a="rampa-apri"]';
    const espansa = (): string | null | undefined => host.querySelector(sel)?.getAttribute('aria-expanded');
    expect(espansa()).toBe('true');
    clic(sel, host);
    v.disegna();
    expect(espansa()).toBe('false');
    v.disegna();
    expect(espansa()).toBe('false');
    clic('#dayChips [data-g="B"]', host);
    v.disegna();
    clic('#dayChips [data-g="A"]', host);
    v.disegna();
    expect(espansa()).toBe('true');
    expect(b.modifiche).toEqual([]);
  });

  it('rampa chiusa a mano: dopo un cambio dell\'esercizio attivo torna a rampaConsigliata, già nel primo disegno (INV-074)', () => {
    const fatte = (n: number): ReturnType<typeof S>[] => Array.from({ length: n }, () => S(20, 8));
    const b = banco({ sessioni: [aperta({ data: OGGI, giorno: 'A', scheda: 2, settimana: 6, inizio: ms('2026-11-16T17:30:00'),
      esercizi: { 'hack-squat': [...fatte(3), S(20, 8, false)], 'chin-up': fatte(4), 'leg-curl-mono': fatte(3) } })] });
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const sel = '[data-testid="rampa-distensioni-manubri"] [data-a="rampa-apri"]';
    const espansa = (): string | null | undefined => host.querySelector(sel)?.getAttribute('aria-expanded');
    // card aperta a mano mentre l'attivo è l'hack squat: la rampa si vede, consigliata aperta; poi chiusa a mano
    clic('.ex[data-ex="distensioni-manubri"] .head .grow', host);
    v.disegna();
    expect(espansa()).toBe('true');
    clic(sel, host);
    v.disegna();
    expect(espansa()).toBe('false');
    // l'ultima serie dell'hack squat (MAX, reps già scritte) sposta l'attivo sulle distensioni
    clic('.ex[data-ex="hack-squat"] .serie[data-i="3"] [data-a="ck"]', host);
    v.disegna();
    expect(host.querySelector('article.ex.active')?.getAttribute('data-ex')).toBe('distensioni-manubri');
    expect(espansa()).toBe('true');
    v.disegna();
    expect(espansa()).toBe('true');
  });

  it('note: digitazione → esegui(nota) → modifica(nota-seduta); il testo non si sovrascrive mentre ha il fuoco (INV-107)', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const ta = document.getElementById('noteSeduta') as HTMLTextAreaElement;
    ta.focus();
    ta.value = 'Panca occupata';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    expect(b.modifiche).toEqual(['nota-seduta']);
    b.stato.sessioni[0]!.note = 'testo da un\'altra finestra';
    v.disegna();
    expect(ta.value).toBe('Panca occupata');
    ta.blur();
    v.disegna();
    expect(ta.value).toBe('testo da un\'altra finestra');
  });

  it('pannelli voce e schermo, chiudi e annulla seduta passano da esegui', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    clic('[data-a="voce"][data-v="media"]', host);
    clic('[data-a="schermo"][data-v="timer"]', host);
    clic('#btnCloseSession', host);
    clic('#btnCancelSession', host);
    expect(b.registro.filter((x) => x.startsWith('esegui:'))).toEqual(['esegui:voce', 'esegui:schermo', 'esegui:chiudi-seduta', 'esegui:annulla-seduta']);
    expect(b.toast.map((t) => t.testo)).toEqual(['Nessuna sessione aperta', 'Nessuna sessione da annullare']);
  });
});

describe('aggiornamento mirato (§4.3: le digitazioni non ridisegnano la lista)', () => {
  it('serie-valore: stesso bottone, testo nuovo, niente innerHTML della lista; KPI dell\'hero ricalcolati', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const lista = document.getElementById('workoutList');
    const card = lista?.querySelector('.ex[data-ex="hack-squat"]');
    const bottone = card?.querySelector<HTMLElement>('.serie[data-i="0"] [data-f="kg"]');
    void b.s.serie.imposta({ exId: 'hack-squat', i: 0, campo: 'kg' }, 12.5);
    expect(v.aggiorna?.('serie-valore')).toBe(true);
    expect(lista?.querySelector('.ex[data-ex="hack-squat"]')).toBe(card);
    const dopo = card?.querySelector<HTMLElement>('.serie[data-i="0"] [data-f="kg"]');
    expect(dopo).toBe(bottone);
    expect(dopo?.textContent).toBe('12,5');
    expect(dopo?.classList.contains('proposto')).toBe(false);
    expect(dopo?.getAttribute('aria-label')).toBe('Serie 1, carico: 12,5 chili per lato. Modifica');
    // la rampa si ricalcola dal carico scritto (bp-4 §7.5): 12,5+12,5 × 6 → 7,5×6 · 10×4
    expect(card?.querySelector('[data-testid="rampa-hack-squat"]')?.textContent).toContain('7,5 kg × 6');
  });

  it('i motivi strutturali e una struttura cambiata chiedono il ridisegno (false)', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    expect(v.aggiorna?.('serie-fatta')).toBe(false);
    expect(v.aggiorna?.('ui')).toBe(false);
    void b.s.serie.spunta('hack-squat', 0);
    expect(v.aggiorna?.('serie-valore')).toBe(false);
  });

  it('campo «RT fatte» dal cassetto: stesso bottone, valore nuovo (AzioniSerie.imposta: mai un ridisegno completo)', () => {
    const b = banco({ ora: ORA_S1, giorno: 'B' });
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const bottone = host.querySelector('[data-a="rtnum"]');
    void b.s.serie.imposta({ exId: 'push-up-ginocchia', i: -1, campo: 'reps' }, 35);
    expect(v.aggiorna?.('rt')).toBe(true);
    expect(host.querySelector('[data-a="rtnum"]')).toBe(bottone);
    expect(bottone?.textContent).toBe('35');
  });

  it('riscaldamento: la card si riduce senza ridisegnare la lista', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const lista = document.getElementById('workoutList')?.firstElementChild;
    azioniWarm(b);
    expect(v.aggiorna?.('warm')).toBe(true);
    expect(document.querySelector('#warmup .warm.done')?.textContent).toContain('✓ Riscaldamento fatto');
    expect(document.getElementById('workoutList')?.firstElementChild).toBe(lista);
  });

  it('nota-seduta: gestito senza toccare nulla', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    const prima = host.innerHTML;
    expect(v.aggiorna?.('nota-seduta')).toBe(true);
    expect(host.innerHTML).toBe(prima);
  });
});

describe('modalità trainer (INV-141…145)', () => {
  it('apertura dalla card: pagina bloccata, stessa riga della lista, frecce; chiusura', () => {
    const b = banco();
    const v = creaVistaAllenamento(b.s, host);
    v.disegna();
    clic('.ex[data-ex="hack-squat"] [data-a="focus"]', host);
    expect(document.body.classList.contains('locked')).toBe(true);
    expect(document.body.classList.contains('focus-aperto')).toBe(true);
    const fh = document.getElementById('focusHost') as HTMLElement;
    expect(fh.querySelector('.focus[data-ex="hack-squat"] .fx-name')?.textContent).toBe('Hack squat');
    expect(fh.querySelector('.cnt')?.textContent).toBe('1/8');
    expect(fh.querySelectorAll('.serie[data-i] button.val[data-a="num"]')).toHaveLength(8);
    expect(fh.querySelector('.serie[data-i="0"]')?.classList.contains('next')).toBe(true);
    expect(fh.querySelector<HTMLButtonElement>('[data-a="fx-prec"]')?.disabled).toBe(true);
    expect(b.vibra).toEqual(['tap']);
    clic('[data-a="fx-succ"]', fh);
    expect(b.s.ui.focus.idx).toBe(1);
    expect(fh.querySelector('.focus')?.getAttribute('data-ex')).toBe('chin-up');
    // spunta dalla modalità trainer: stessa azione della lista
    clic('.serie[data-i="0"] [data-a="ck"]', fh);
    expect(b.modifiche).toEqual(['serie-fatta']);
    clic('[data-a="fx-chiudi"]', fh);
    expect(fh.innerHTML).toBe('');
    expect(document.body.classList.contains('locked')).toBe(false);
    expect(b.s.ui.focus.aperto).toBe(false);
  });

  it('con la lista ancora nel DOM gli id restano unici e aria-labelledby punta alla riga del focus (bp-3 §14.2)', () => {
    const b = banco();
    creaVistaAllenamento(b.s, host).disegna();
    clic('.ex[data-ex="hack-squat"] [data-a="focus"]', host);
    const id = [...document.querySelectorAll('[id]')].map((el) => el.id);
    expect(id.filter((x, k) => id.indexOf(x) !== k)).toEqual([]);
    expect(host.querySelector('#sr-hack-squat-0')).not.toBeNull();
    const fh = document.getElementById('focusHost') as HTMLElement;
    const righe = [...fh.querySelectorAll('.serie[data-i]')];
    expect(righe).toHaveLength(4);
    for (const r of righe) {
      const rif = r.getAttribute('aria-labelledby') ?? '';
      expect(rif).toMatch(/^fx-sr-hack-squat-\d$/);
      expect(r.querySelector('#' + rif)?.textContent).toMatch(new RegExp('^' + String(Number(r.getAttribute('data-i')) + 1) + '(MAX)?$'));
    }
  });

  it('il plank ha il suo bottone anche qui (INV-144, default 2.0) e niente colonna kg', () => {
    const b = banco({ ora: ORA_S1 });
    creaVistaAllenamento(b.s, host).disegna();
    clic('.ex[data-ex="plank"] [data-a="focus"]', host);
    const fh = document.getElementById('focusHost') as HTMLElement;
    expect(fh.querySelector('[data-a="plank"]')?.textContent).toBe('▶ Avvia serie 1 · 35"');
    expect(fh.querySelectorAll('[data-f="kg"]')).toHaveLength(0);
    expect(fh.querySelector('.sethead')?.textContent).toBe('#SecondiFatta');
  });
});
