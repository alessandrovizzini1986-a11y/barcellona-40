// Cassetto del tastierino (contratto §3.11, §5.3; bp-3 §7; INV-079, 086, 087, 089, 239; C-03, E-PQ-06 in piccolo):
// aprire non scrive; ogni scrittura passa da esegui('cassetto.valore' | 'cassetto.conferma'); MAX senza reps; assistiti;
// tastiera fisica; mai in vista trainer né in sola lettura. Servizi finti, nessun IDB.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BersaglioCassetto } from '../../src/types.ts';
import { ErroreOccupato } from '../../src/persistenza/archivio.ts';
import { EVENTO_CASSETTO } from '../../src/ui/strumenti/focus-bar.ts';
import { creaCassetto, testoTarget } from '../../src/ui/strumenti/tastierino.ts';
import { cella, es, senzaErrori, serviziFinti, type Finti } from './aiuti.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';

const HACK = es('hack-squat', 6), DIP = es('dip-assistiti', 6), PLANK = es('plank', 6), CHIN = es('chin-up', 6);
const RT = es('push-up-ginocchia', 6), MAN = es('distensioni-manubri', 6);
const TUTTI = [HACK, DIP, PLANK, CHIN, RT, MAN];

let host: HTMLElement;
let f: Finti;
let cassetto: ReturnType<typeof creaCassetto>;

function monta(o: Parameters<typeof serviziFinti>[0] = {}): void {
  f = serviziFinti({ esercizi: TUTTI, ...o });
  cassetto = creaCassetto(host, () => f.s);
}
const b = (exId: string, i: number, campo: 'kg' | 'reps' = 'kg'): BersaglioCassetto => ({ exId, i, campo });
const premi = (...t: string[]): void => {
  for (const x of t) {
    const el = host.querySelector<HTMLElement>(x.startsWith('[') ? x : '[data-tasto="' + x + '"]');
    if (!el) throw new Error('manca il tasto ' + x);
    el.click();
  }
};
const display = (campo: 'kg' | 'reps'): HTMLElement => host.querySelector<HTMLElement>('[data-testid="cassetto-display-' + campo + '"]')!;
const tastiera = (key: string, el: EventTarget = document): void => {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
};

beforeEach(() => {
  document.body.className = '';
  document.body.innerHTML =
    '<article class="ex" data-ex="hack-squat"><div class="serie" data-i="0"><button class="val" data-a="num" data-f="kg">10</button>' +
    '<button class="val" data-a="num" data-f="reps">6</button><button class="ck" data-a="ck">✓</button></div>' +
    '<div class="serie" data-i="1"><button class="val" data-a="num" data-f="kg">10</button><button class="ck" data-a="ck">✓</button></div></article>' +
    '<textarea id="noteSeduta"></textarea><div id="cassetto"></div><div id="sheetHost"></div><div id="annunci" aria-live="polite"></div>';
  host = document.getElementById('cassetto')!;
});
afterEach(async () => {
  vi.useRealTimers();
  cassetto.distruggi();
  document.body.innerHTML = '';
  await senzaErrori(f);
});

describe('apertura (bp-3 §7.1–§7.2)', () => {
  it('aprire non scrive; cassetto non modale con titolo, target, display del proposto', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    expect(f.eseguiti).toEqual([]);
    expect(f.imposte).toEqual([]);
    expect(f.modifiche).toEqual([]);
    expect(host.classList.contains('aperto')).toBe(true);
    expect(host.hidden).toBe(false);
    expect(host.getAttribute('role')).toBe('dialog');
    expect(host.getAttribute('aria-modal')).toBe('false');
    expect(host.getAttribute('aria-labelledby')).toBe('cassetto-titolo');
    expect(document.getElementById('cassetto-titolo')?.textContent).toBe('Hack squat · serie 1/4');
    expect(host.querySelector('.cs-target')?.textContent).toBe('target 10+10 × 6');
    expect(display('kg').textContent).toBe('10');
    expect(display('reps').textContent).toBe('6');
    expect(display('kg').getAttribute('role')).toBe('spinbutton');
    expect(display('kg').getAttribute('aria-valuetext')).toBe('10 chili per lato');
    expect(host.querySelector('[data-a="conferma"]')?.textContent).toBe('✓ Conferma & Recupera · 2\'–3\'');
    expect(document.body.classList.contains('cassetto-aperto')).toBe(true);
    expect(f.s.ui.cassetto).toEqual(b('hack-squat', 0));
    expect(cassetto.aperto()).toEqual(b('hack-squat', 0));
    expect(document.querySelector('input[type=number]')).toBeNull();
    expect(document.querySelector('.serie[data-i="0"]')?.classList.contains('in-modifica')).toBe(true);
    expect(document.activeElement).toBe(display('kg'));
    expect(document.getElementById('annunci')?.textContent).toBe('Carico serie 1, 10 chili per lato');
  });

  it('tutti i tasti di §5.3: cifre, virgola, cancella, azzera, ripristina, avanti, dischi, passi, conferma, chiudi', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    for (const t of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'virgola', 'cancella', 'azzera', 'ripristina', 'avanti', 'dischi']) {
      expect(host.querySelector('[data-tasto="' + t + '"]'), t).not.toBeNull();
    }
    expect([...host.querySelectorAll<HTMLElement>('[data-tasto="passo"]')].map((x) => x.dataset['d'])).toEqual(['-2.5', '1.25', '2.5']);
    expect([...host.querySelectorAll('[data-tasto="passo"]')].map((x) => x.textContent)).toEqual(['−2,5', '+1,25', '+2,5']);
    expect(host.querySelector('[data-a="conferma"]')).not.toBeNull();
    expect(host.querySelector('[data-a="chiudi-cassetto"]')).not.toBeNull();
  });

  it('mai in vista trainer, in sola lettura o su una cella che le azioni non danno (seduta chiusa)', () => {
    monta({ modo: 'trainer' });
    cassetto.apri(b('hack-squat', 0));
    expect(cassetto.aperto()).toBeNull();
    expect(host.innerHTML).toBe('');
    cassetto.distruggi();
    monta({ modalita: 'sola-lettura' });
    cassetto.apri(b('hack-squat', 0));
    expect(cassetto.aperto()).toBeNull();
    cassetto.distruggi();
    monta({ celle: () => null });
    cassetto.apri(b('hack-squat', 0));
    expect(cassetto.aperto()).toBeNull();
    expect(document.body.classList.contains('cassetto-aperto')).toBe(false);
  });

  it('binding tardivo (D-04): crearlo non chiama i Servizi', () => {
    const c = creaCassetto(document.createElement('div'), () => { throw new Error('Servizi non ancora pronti'); });
    expect(c.aperto()).toBeNull();
    c.distruggi();
    monta();
  });

  it('annuncia apertura e chiusura alla Focus Bar con l\'evento sul documento', () => {
    monta();
    let n = 0;
    const conta = (): void => { n++; };
    document.addEventListener(EVENTO_CASSETTO, conta);
    cassetto.apri(b('hack-squat', 0));
    cassetto.apri(b('hack-squat', 1));            // spostare il bersaglio non riapre
    cassetto.chiudi();
    document.removeEventListener(EVENTO_CASSETTO, conta);
    expect(n).toBe(2);
  });
});

describe('scrittura continua da esegui (INV-086, C-03)', () => {
  it('8 , 7 5 → la seduta riceve 8, 8 (niente: «8,» vale 8), 8,7 e 8,75, sempre dentro esegui("cassetto.valore")', () => {
    monta();
    cassetto.apri(b('distensioni-manubri', 0));
    premi('8', 'virgola', '7', '5');
    expect(display('kg').textContent).toBe('8,75');
    expect(f.imposte.map((x) => x.v)).toEqual([8, 8.7, 8.75]);
    expect(f.imposte.every((x) => x.dentro === 'cassetto.valore' && x.b.campo === 'kg' && x.b.exId === 'distensioni-manubri')).toBe(true);
    expect(f.eseguiti).toEqual(['cassetto.valore', 'cassetto.valore', 'cassetto.valore']);
  });

  it('stesso valore già salvato → nessuna scrittura; tasto rifiutato → vibrazione «annulla» e niente scrittura', () => {
    monta({ celle: (_b, base) => base && { ...cella(HACK, 0, { campo: 'reps', scritto: { kg: 10, reps: 6 }, ultimaReps: 6 }), campo: _b.campo } });
    cassetto.apri(b('hack-squat', 0, 'reps'));
    premi('[data-tasto="ultima"]');                 // «Ultima: 6» = il valore già scritto
    expect(f.imposte).toEqual([]);
    expect(host.querySelector<HTMLButtonElement>('[data-tasto="virgola"]')?.disabled).toBe(true);
    tastiera(',');                                  // reps senza virgola: da tastiera il tasto è rifiutato
    expect(f.imposte).toEqual([]);
    expect(f.vibra).toHaveBeenLastCalledWith('annulla', 'tocco');
    premi('1', '2', '3', '4');                      // al più 3 cifre: il quarto tasto è rifiutato
    expect(f.imposte.map((x) => x.v)).toEqual([1, 12, 123]);
    expect(f.vibra).toHaveBeenLastCalledWith('annulla', 'tocco');
  });

  it('tasti rapidi sul valore mostrato al quarto di kg (INV-087) e vibrazione «step» (r.1063)', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    premi('[data-tasto="passo"][data-d="1.25"]', '[data-tasto="passo"][data-d="2.5"]', '[data-tasto="passo"][data-d="-2.5"]');
    expect(f.imposte.map((x) => x.v)).toEqual([11.25, 13.75, 11.25]);
    expect(f.vibra).toHaveBeenCalledWith('step', 'tocco');
    expect(display('kg').textContent).toBe('11,25');
    expect(display('kg').classList.contains('fresco')).toBe(true);
  });

  it('↺ ripristina scrive null e torna a mostrare il proposto (target)', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    premi('2', '2');
    expect(display('kg').textContent).toBe('22');
    premi('ripristina');
    expect(f.imposte.map((x) => x.v)).toEqual([2, 22, null]);
    expect(display('kg').textContent).toBe('10');
    premi('ripristina');                            // già null: nessuna nuova scrittura
    expect(f.imposte).toHaveLength(3);
  });

  it('Avanti → Rip passa al campo reps (fresco), toccare un display cambia campo; nessuna scrittura', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    premi('avanti');
    expect(f.s.ui.cassetto).toEqual(b('hack-squat', 0, 'reps'));
    expect(display('reps').classList.contains('attivo')).toBe(true);
    premi('8');
    expect(f.imposte.at(-1)).toMatchObject({ b: b('hack-squat', 0, 'reps'), v: 8 });
    display('kg').click();
    expect(cassetto.aperto()?.campo).toBe('kg');
    expect(host.querySelector('[data-tasto="avanti"]')?.textContent).toBe('Avanti → Rip');
    expect(f.imposte).toHaveLength(1);
  });

  it('toccare un altro bottone-valore a cassetto aperto sposta il bersaglio (apri di nuovo)', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    cassetto.apri(b('hack-squat', 1));
    expect(document.querySelector('.serie[data-i="0"]')?.classList.contains('in-modifica')).toBe(false);
    expect(document.querySelector('.serie[data-i="1"]')?.classList.contains('in-modifica')).toBe(true);
    tastiera('9');                                   // un solo ascoltatore: una sola scrittura
    expect(f.imposte).toEqual([{ b: b('hack-squat', 1), v: 9, dentro: 'cassetto.valore' }]);
  });
});

describe('conferma (bp-3 §7.7; INV-088, INV-089)', () => {
  it('serie non fatta: chiude PRIMA, poi esegui("cassetto.conferma") → serie.spunta; il fuoco va al ✓', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    let chiusoPrima = false;
    const spunta = f.s.serie.spunta.bind(f.s.serie);
    (f.s.serie as { spunta: typeof spunta }).spunta = (exId, i) => { chiusoPrima = cassetto.aperto() === null; return spunta(exId, i); };
    premi('[data-a="conferma"]');
    expect(chiusoPrima).toBe(true);
    expect(f.spunte).toEqual([{ exId: 'hack-squat', i: 0, dentro: 'cassetto.conferma' }]);
    expect(host.classList.contains('aperto')).toBe(false);
    expect(host.hidden).toBe(true);
    expect(document.body.classList.contains('cassetto-aperto')).toBe(false);
    expect(f.s.ui.cassetto).toBeNull();
    expect(document.querySelector('.in-modifica')).toBeNull();
    expect(document.activeElement?.className).toBe('ck');
  });

  it('serie MAX senza ripetizioni: niente spunta, vibrazione annulla, campo reps, toast warn verbatim, cassetto aperto', () => {
    monta();
    cassetto.apri(b('hack-squat', 3));
    expect(display('reps').textContent).toBe('max');
    premi('[data-a="conferma"]');
    expect(f.spunte).toEqual([]);
    expect(f.vibra).toHaveBeenCalledWith('annulla', 'tocco');
    expect(f.toast).toEqual([{ testo: 'Serie MAX: scrivi quante ripetizioni hai fatto', stile: 'warn' }]);
    expect(cassetto.aperto()).toEqual(b('hack-squat', 3, 'reps'));
    expect(host.querySelector('[data-testid="cassetto-messaggio"]')?.textContent).toBe('Serie MAX: scrivi quante ripetizioni hai fatto');
    premi('9', '[data-a="conferma"]');
    expect(f.spunte).toEqual([{ exId: 'hack-squat', i: 3, dentro: 'cassetto.conferma' }]);
  });

  it('serie già fatta: «✓ Salva modifiche», chiude senza spuntare di nuovo', () => {
    monta({ celle: (x, base) => base && { ...base, fatta: true } });
    cassetto.apri(b('hack-squat', 0));
    expect(host.querySelector('[data-a="conferma"]')?.textContent).toBe('✓ Salva modifiche');
    premi('[data-a="conferma"]');
    expect(f.spunte).toEqual([]);
    expect(cassetto.aperto()).toBeNull();
  });

  it('✕ chiude senza scrivere e il fuoco torna al bottone-valore di partenza', () => {
    monta();
    cassetto.apri(b('hack-squat', 0, 'reps'));
    premi('[data-a="chiudi-cassetto"]');
    expect(cassetto.aperto()).toBeNull();
    expect(f.eseguiti).toEqual([]);
    expect((document.activeElement as HTMLElement | null)?.dataset['f']).toBe('reps');
  });

  it('aperto sul kg, Avanti → Rip, poi ✕ o Esc: il fuoco torna al kg da cui si era aperto, non al campo attivo', () => {
    monta();
    cassetto.apri(b('hack-squat', 0, 'kg'));
    premi('avanti');
    premi('[data-a="chiudi-cassetto"]');
    expect((document.activeElement as HTMLElement | null)?.dataset['f']).toBe('kg');
    cassetto.apri(b('hack-squat', 0, 'reps'));
    display('kg').click();
    tastiera('Escape');
    expect((document.activeElement as HTMLElement | null)?.dataset['f']).toBe('reps');
  });

  it('serie diventata fatta col cassetto aperto (✓ della riga, plank segnato da solo): Conferma salva e chiude, niente spunta', () => {
    let fatta = false;
    monta({ celle: (_x, base) => base && { ...base, fatta } });
    cassetto.apri(b('hack-squat', 0));
    premi('2', '2');
    fatta = true;                                    // il ✓ della riga, sopra il cassetto non modale
    premi('[data-a="conferma"]');
    expect(f.spunte).toEqual([]);
    expect(f.eseguiti).toEqual(['cassetto.valore', 'cassetto.valore']);
    expect(cassetto.aperto()).toBeNull();
    expect(f.vibra).toHaveBeenLastCalledWith('tap', 'tocco');
    expect((document.activeElement as HTMLElement | null)?.dataset['f']).toBe('kg');
  });

  it('il tic rilegge la cella: l\'etichetta passa a «✓ Salva modifiche»; se la cella sparisce il cassetto si chiude', () => {
    vi.useFakeTimers();
    let fatta = false, sparita = false;
    monta({ celle: (_x, base) => (sparita ? null : base && { ...base, fatta }) });
    cassetto.apri(b('hack-squat', 0));
    const conferma = host.querySelector<HTMLElement>('[data-a="conferma"]');
    expect(conferma?.textContent).toBe('✓ Conferma & Recupera · 2\'–3\'');
    fatta = true;
    vi.advanceTimersByTime(500);
    expect(host.querySelector('[data-a="conferma"]')).toBe(conferma);   // solo il testo, il nodo resta
    expect(conferma?.textContent).toBe('✓ Salva modifiche');
    sparita = true;                                  // seduta chiusa altrove o cambio di giorno
    vi.advanceTimersByTime(500);
    expect(cassetto.aperto()).toBeNull();
    expect(f.eseguiti).toEqual([]);
  });

  it('una scrittura fallita dentro esegui (ErroreOccupato) non si perde: la conferma la ripete prima della spunta', () => {
    monta();
    const vera = f.s.serie.imposta.bind(f.s.serie);
    let occupato = true;
    (f.s.serie as { imposta: typeof vera }).imposta = (x, v) => {
      if (occupato) throw new ErroreOccupato();
      return vera(x, v);
    };
    cassetto.apri(b('hack-squat', 0));
    premi('2', '2');
    expect(f.imposte).toEqual([]);                   // la seduta è rimasta sul proposto
    expect(f.errori.map((e) => [e.nome, e.errore instanceof ErroreOccupato])).toEqual([['cassetto.valore', true], ['cassetto.valore', true]]);
    f.errori.length = 0;
    occupato = false;
    premi('[data-a="conferma"]');
    expect(f.imposte).toEqual([{ b: b('hack-squat', 0), v: 22, dentro: 'cassetto.valore' }]);
    expect(f.spunte).toEqual([{ exId: 'hack-squat', i: 0, dentro: 'cassetto.conferma' }]);
    expect(f.eseguiti.slice(-2)).toEqual(['cassetto.valore', 'cassetto.conferma']);
  });

  /** imposta (e, se chiesto, spunta) lanciano ErroreOccupato finché `occupato.si` (sostituisci in volo). */
  function occupa(conSpunta: boolean): { si: boolean } {
    const occupato = { si: true };
    const imposta = f.s.serie.imposta.bind(f.s.serie), spunta = f.s.serie.spunta.bind(f.s.serie);
    (f.s.serie as { imposta: typeof imposta }).imposta = (x, v) => {
      if (occupato.si) throw new ErroreOccupato();
      return imposta(x, v);
    };
    if (conSpunta) {
      (f.s.serie as { spunta: typeof spunta }).spunta = (exId, i) => {
        if (occupato.si) throw new ErroreOccupato();
        return spunta(exId, i);
      };
    }
    return occupato;
  }

  it('la seduta non prende il valore nemmeno alla conferma: il cassetto resta aperto col 22, niente spunta', () => {
    monta();
    const occupato = occupa(true);
    cassetto.apri(b('hack-squat', 0));
    premi('2', '2', '[data-a="conferma"]');
    expect(cassetto.aperto()).toEqual(b('hack-squat', 0));
    expect(display('kg').textContent).toBe('22');
    expect(f.scritti.size).toBe(0);
    expect(f.eseguiti).not.toContain('cassetto.conferma');
    expect(f.vibra).toHaveBeenLastCalledWith('annulla', 'tocco');
    occupato.si = false;
    f.errori.length = 0;
    premi('[data-a="conferma"]');
    expect(cassetto.aperto()).toBeNull();
    expect([...f.scritti]).toEqual([['hack-squat:0:kg', 22]]);
    expect(f.spunte).toEqual([{ exId: 'hack-squat', i: 0, dentro: 'cassetto.conferma' }]);
  });

  it('fallisce solo imposta: la serie non si segna fatta coi valori proposti', () => {
    monta();
    occupa(false);
    cassetto.apri(b('hack-squat', 0));
    premi('2', '2', '[data-a="conferma"]');
    expect(f.spunte).toEqual([]);
    expect(cassetto.aperto()).not.toBeNull();
    expect(display('kg').textContent).toBe('22');
    f.errori.length = 0;
  });

  it('toccare di nuovo lo stesso bottone-valore dopo una scrittura fallita non perde il valore digitato', () => {
    monta();
    const occupato = occupa(false);
    cassetto.apri(b('hack-squat', 0));
    premi('2', '2');
    cassetto.apri(b('hack-squat', 0));               // ancora occupato: il cassetto resta com'è, display compreso
    expect(display('kg').textContent).toBe('22');
    cassetto.apri(b('hack-squat', 1));               // nemmeno un'altra serie lo porta via
    expect(cassetto.aperto()).toEqual(b('hack-squat', 0));
    expect(display('kg').textContent).toBe('22');
    occupato.si = false;
    f.errori.length = 0;
    cassetto.apri(b('hack-squat', 0));               // libero: prima riscrive il 22, poi rilegge dal modello
    expect([...f.scritti]).toEqual([['hack-squat:0:kg', 22]]);
    expect(display('kg').textContent).toBe('22');
    premi('[data-a="conferma"]');
    expect(f.spunte).toEqual([{ exId: 'hack-squat', i: 0, dentro: 'cassetto.conferma' }]);
  });
});

describe('assistiti (bp-3 §7.5, E-PQ-06)', () => {
  it('il display mostra il valore assoluto con «A», Assistito di default; 3 7 , 5 → −37,5; Zavorra → +37,5', () => {
    monta();
    cassetto.apri(b('dip-assistiti', 0));
    expect(display('kg').textContent).toBe('A 35');
    expect([...host.querySelectorAll('.cs-seg [role="radio"]')].map((x) => x.textContent)).toEqual(['Assistito', 'Zavorra']);
    expect(host.querySelector('[data-a="assistito"]')?.getAttribute('aria-checked')).toBe('true');
    expect(host.querySelector('.cs-seg')?.getAttribute('role')).toBe('radiogroup');
    premi('[data-a="assistito"]');                 // già assistito: niente
    expect(f.imposte).toEqual([]);
    premi('3', '7', 'virgola', '5');
    expect(display('kg').textContent).toBe('A 37,5');
    expect(f.imposte.at(-1)?.v).toBe(-37.5);
    premi('[data-a="zavorra"]');
    expect(f.imposte.at(-1)?.v).toBe(37.5);
    expect(display('kg').textContent).toBe('+ 37,5');
    expect(host.querySelector('[data-a="zavorra"]')?.getAttribute('aria-checked')).toBe('true');
    premi('segno');                                 // «± Assist.» torna ad assistito
    expect(f.imposte.at(-1)?.v).toBe(-37.5);
    expect(f.imposte.every((x) => x.dentro === 'cassetto.valore')).toBe(true);
  });

  it('+2,5 aumenta l\'assistenza (−35 → −37,5); col campo reps attivo il segmentato riporta sul carico', () => {
    monta();
    cassetto.apri(b('dip-assistiti', 0));
    premi('[data-tasto="passo"][data-d="2.5"]');
    expect(f.imposte.at(-1)?.v).toBe(-37.5);
    premi('avanti', '[data-a="zavorra"]');
    expect(cassetto.aperto()?.campo).toBe('kg');
    expect(f.imposte.at(-1)).toMatchObject({ b: b('dip-assistiti', 0), v: 37.5 });
  });
});

describe('campi per tipo di esercizio (bp-3 §7.9, INV-077, INV-079, INV-083)', () => {
  it('a tempo (plank): solo «Secondi», niente virgola, passi −5 +5 +10, niente Avanti', () => {
    monta();
    cassetto.apri(b('plank', 0));
    expect(cassetto.aperto()?.campo).toBe('reps');
    expect(host.querySelector('[data-testid="cassetto-display-kg"]')).toBeNull();
    expect(host.querySelector('.cs-etichetta')?.textContent).toBe('Secondi');
    expect(host.querySelector<HTMLButtonElement>('[data-tasto="virgola"]')?.disabled).toBe(true);
    expect([...host.querySelectorAll<HTMLElement>('[data-tasto="passo"]')].map((x) => x.dataset['d'])).toEqual(['-5', '5', '10']);
    expect(host.querySelector('[data-tasto="avanti"]')).toBeNull();
    expect(host.querySelector('.cs-target')?.textContent).toBe('target 40"');
  });

  it('a corpo libero (chin up con elastico): solo le ripetizioni', () => {
    monta();
    cassetto.apri(b('chin-up', 0));
    expect(host.querySelectorAll('.cs-display')).toHaveLength(1);
    expect(host.querySelector('.cs-etichetta')?.textContent).toBe('Ripetizioni');
  });

  it('campo RT fatte (i = −1): «RT fatte», ±5/+10, «✓ Salva RT» chiude senza spuntare', () => {
    monta();
    cassetto.apri(b('push-up-ginocchia', -1, 'reps'));
    expect(host.querySelector('.cs-etichetta')?.textContent).toBe('RT fatte');
    expect(document.getElementById('cassetto-titolo')?.textContent).toBe('Push up con ginocchia a terra · RT');
    expect([...host.querySelectorAll<HTMLElement>('[data-tasto="passo"]')].map((x) => x.dataset['d'])).toEqual(['-5', '5', '10']);
    premi('[data-tasto="passo"][data-d="10"]');
    expect(f.imposte.at(-1)).toMatchObject({ b: { exId: 'push-up-ginocchia', i: -1, campo: 'reps' }, v: 10 });
    expect(host.querySelector('[data-a="conferma"]')?.textContent).toBe('✓ Salva RT');
    premi('[data-a="conferma"]');
    expect(f.spunte).toEqual([]);
    expect(cassetto.aperto()).toBeNull();
  });

  it('etichette dei campi come le colonne della 1.0 (r.2304)', () => {
    monta();
    cassetto.apri(b('distensioni-manubri', 0));
    expect([...host.querySelectorAll('.cs-etichetta')].map((x) => x.textContent)).toEqual(['Kg per mano', 'Ripetizioni']);
    cassetto.apri(b('dip-assistiti', 0));
    expect(host.querySelector('.cs-etichetta')?.textContent).toBe('Assist. kg');
  });
});

describe('tastiera fisica (bp-3 §7.8)', () => {
  it('cifre e punto come virgola dal documento; Esc chiude', () => {
    monta();
    cassetto.apri(b('distensioni-manubri', 0));
    for (const k of ['8', '.', '7', '5']) tastiera(k);
    expect(f.imposte.at(-1)?.v).toBe(8.75);
    tastiera('Escape');
    expect(cassetto.aperto()).toBeNull();
    tastiera('9');                                   // a cassetto chiuso non ascolta più
    expect(f.imposte).toHaveLength(3);
  });

  it('Tab dal display cambia campo; Invio conferma; ↑ è +passo; Home 0, End il massimo', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    tastiera('ArrowUp', display('kg'));
    expect(f.imposte.at(-1)?.v).toBe(12.5);
    tastiera('Home', display('kg'));
    expect(f.imposte.at(-1)?.v).toBe(0);
    tastiera('End', display('kg'));
    expect(f.imposte.at(-1)?.v).toBe(500);
    tastiera('Tab', display('kg'));
    expect(cassetto.aperto()?.campo).toBe('reps');
    tastiera('Enter', display('reps'));
    expect(f.spunte).toEqual([{ exId: 'hack-squat', i: 0, dentro: 'cassetto.conferma' }]);
  });

  it('mentre si scrive in un campo di testo della pagina il cassetto non intercetta i tasti', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    tastiera('5', document.getElementById('noteSeduta')!);
    tastiera('Escape', document.getElementById('noteSeduta')!);
    expect(f.imposte).toEqual([]);
    expect(cassetto.aperto()).not.toBeNull();
  });
});

describe('testata e dischi', () => {
  it('col recupero in corso la testata mostra il conto (la Focus Bar è nascosta), poi «VAI!»', () => {
    monta();
    f.imposta.timer = { fine: f.s.adesso() + 72_000, tot: 150, label: 'Hack squat' };
    cassetto.apri(b('hack-squat', 0));
    expect(host.querySelector('[data-testid="cassetto-timer"]')?.textContent).toBe('⏱ 1:12');
    f.imposta.timer = { fine: f.s.adesso() - 1000, tot: 150, label: 'Hack squat' };
    premi('7');
    expect(host.querySelector('[data-testid="cassetto-timer"]')?.textContent).toBe('VAI!');
  });

  it('🧮 apre il foglio dei dischi sopra il cassetto; «Usa questo peso» passa il valore al tastierino, che lo salva', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    premi('2', '2', 'virgola', '5', 'dischi');
    const foglio = document.querySelector<HTMLElement>('#sheetHost .sheet.alto');
    expect(foglio).not.toBeNull();
    expect(foglio?.querySelector('[data-testid="dischi-testo"]')?.textContent).toBe('20 + 2,5 = 22,5 kg per lato');
    const prima = f.imposte.length;
    foglio?.querySelector<HTMLElement>('[data-a="dischi-usa"]')?.click();
    expect(document.querySelector('#sheetHost .sheet')).toBeNull();
    expect(f.imposte.length).toBe(prima);           // stesso valore: niente da scrivere
    premi('dischi');
    document.querySelector<HTMLElement>('#sheetHost [data-a="dischi-modo"][data-v="componi"]')?.click();
    document.querySelector<HTMLElement>('#sheetHost [data-a="dischi-coppia"][data-kg="20"][data-d="1"]')?.click();
    document.querySelector<HTMLElement>('#sheetHost [data-a="dischi-usa"]')?.click();
    expect(f.imposte.at(-1)).toMatchObject({ b: b('hack-squat', 0), v: 42.5, dentro: 'cassetto.valore' });
    expect(display('kg').textContent).toBe('42,5');
    expect(f.modifiche).toEqual([]);                  // il foglio non ha scritto la serie, né le preferenze
  });

  it('chiudendo il foglio dei dischi il fuoco resta nel cassetto, mai su <body> (bp-3 §7.8)', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    host.querySelector<HTMLElement>('[data-tasto="dischi"]')?.focus();
    premi('dischi');
    const pan = document.querySelector<HTMLElement>('#sheetHost .pan');
    expect(document.activeElement).toBe(pan);
    tastiera('Escape', pan!);
    expect(document.querySelector('#sheetHost .sheet')).toBeNull();
    expect(cassetto.aperto()).not.toBeNull();         // Esc nel foglio chiude solo il foglio
    expect(document.activeElement).toBe(host.querySelector('[data-tasto="dischi"]'));
    premi('dischi');
    document.querySelector<HTMLElement>('#sheetHost')?.querySelector<HTMLElement>('.sheet')?.click();   // sfondo
    expect(document.activeElement).toBe(host.querySelector('[data-tasto="dischi"]'));
    premi('dischi');
    document.querySelector<HTMLElement>('#sheetHost [data-a="dischi-usa"]')?.click();
    expect(document.activeElement).toBe(display('kg'));
  });

  it('a foglio aperto il fuoco resta nel foglio a ogni ridisegno e nessun tasto scrive la seduta sotto (bp-3 §7.8)', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    premi('dischi');
    const sheet = document.querySelector<HTMLElement>('#sheetHost .sheet')!;
    const pan = sheet.querySelector<HTMLElement>('.pan')!;
    // Tab+Invio (o Chrome Android): il bottone toccato ha il fuoco e il ridisegno lo rimpiazza con uno uguale
    const tocca = (sel: string): void => {
      const el = sheet.querySelector<HTMLElement>(sel);
      if (!el) throw new Error('manca ' + sel);
      el.focus();
      el.click();
    };
    tocca('[data-a="dischi-modo"][data-v="componi"]');
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect((document.activeElement as HTMLElement).dataset['v']).toBe('componi');
    tocca('[data-a="dischi-coppia"][data-kg="20"][data-d="1"]');
    expect(document.activeElement).toBe(sheet.querySelector('[data-a="dischi-coppia"][data-kg="20"][data-d="1"]'));
    tocca('[data-a="dischi-attrezzo"][data-v="bilanciere-20"]');
    expect(document.activeElement).toBe(sheet.querySelector('[data-a="dischi-attrezzo"][data-v="bilanciere-20"]'));
    // il bottone equivalente non c'è più (Inventario, Indietro) o è disattivato (− a zero coppie): fuoco sulla .pan
    tocca('[data-a="dischi-coppia"][data-kg="20"][data-d="-1"]');
    expect(sheet.querySelector<HTMLButtonElement>('[data-a="dischi-coppia"][data-kg="20"][data-d="-1"]')?.disabled).toBe(true);
    expect(document.activeElement).toBe(pan);
    tocca('[data-a="dischi-inventario"]');
    expect(document.activeElement).toBe(pan);
    tocca('[data-a="dischi-indietro"]');
    expect(document.activeElement).toBe(pan);
    // anche se il fuoco cade su <body>, cifre, Invio, Esc e frecce non arrivano al cassetto sotto il foglio modale
    const imposte = f.imposte.length, eseguiti = f.eseguiti.length;
    (document.activeElement as HTMLElement).blur();
    expect(document.activeElement).toBe(document.body);
    for (const k of ['3', '0', 'Enter', 'ArrowUp', 'Escape']) tastiera(k, document.body);
    expect(f.imposte.length).toBe(imposte);
    expect(f.spunte).toEqual([]);
    expect(f.eseguiti.length).toBe(eseguiti);
    expect(cassetto.aperto()).toEqual(b('hack-squat', 0));
    expect(display('kg').textContent).toBe('10');
    expect(document.querySelector('#sheetHost .sheet')).toBe(sheet);
    // chiuso il foglio, la tastiera torna al cassetto
    sheet.querySelector<HTMLElement>('[data-a="dischi-usa"]')?.click();
    expect(document.querySelector('#sheetHost .sheet')).toBeNull();
    tastiera('3', document.body);
    expect(f.imposte.at(-1)).toMatchObject({ b: b('hack-squat', 0), v: 3, dentro: 'cassetto.valore' });
  });

  it('a foglio aperto Tab e Shift+Tab girano dentro il foglio e un clic da tastiera sul cassetto coperto non scrive (bp-3 §7.8)', () => {
    monta();
    cassetto.apri(b('hack-squat', 0));
    premi('dischi');
    const sheet = document.querySelector<HTMLElement>('#sheetHost .sheet')!;
    const pan = sheet.querySelector<HTMLElement>('.pan')!;
    const bottoni = [...sheet.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const primo = bottoni[0]!, ultimo = bottoni.at(-1)!;
    expect(primo.dataset['a']).toBe('dischi-attrezzo');
    expect(ultimo.dataset['a']).toBe('dischi-inventario');
    // happy-dom non sposta il fuoco col Tab: il gestore lo sposta da sé ai bordi, nel mezzo lascia fare al browser
    const tab = (el: HTMLElement, shiftKey: boolean): boolean => {
      const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(document.activeElement).toBe(pan);
    expect(tab(pan, true)).toBe(true);                // Shift+Tab dalla .pan: all'ultimo, non al «✓ Conferma» del cassetto
    expect(document.activeElement).toBe(ultimo);
    expect(tab(ultimo, false)).toBe(true);            // Tab dall'ultimo: al primo
    expect(document.activeElement).toBe(primo);
    expect(tab(primo, true)).toBe(true);              // Shift+Tab dal primo: all'ultimo
    expect(document.activeElement).toBe(ultimo);
    bottoni[1]!.focus();
    expect(tab(bottoni[1]!, false)).toBe(false);
    expect(tab(bottoni[1]!, true)).toBe(false);
    expect(document.activeElement).toBe(bottoni[1]);
    // se un fuoco esce lo stesso (lettore di schermo), Invio o Spazio su un tasto coperto non scrive né spunta
    const imposte = f.imposte.length, eseguiti = f.eseguiti.length;
    premi('2', '[data-a="conferma"]', '[data-a="chiudi-cassetto"]', '[data-tasto="passo"]', '[data-a="campo"][data-campo="reps"]');
    expect(f.imposte.length).toBe(imposte);
    expect(f.spunte).toEqual([]);
    expect(f.eseguiti.length).toBe(eseguiti);
    expect(cassetto.aperto()).toEqual(b('hack-squat', 0));
    expect(display('kg').textContent).toBe('10');
    expect(document.querySelector('#sheetHost .sheet')).toBe(sheet);
    // «Usa» scrive ancora nel cassetto rimasto aperto; chiuso il foglio, il clic torna a scrivere
    sheet.querySelector<HTMLElement>('[data-a="dischi-modo"][data-v="componi"]')?.click();
    sheet.querySelector<HTMLElement>('[data-a="dischi-coppia"][data-kg="20"][data-d="1"]')?.click();
    sheet.querySelector<HTMLElement>('[data-a="dischi-usa"]')?.click();
    expect(document.querySelector('#sheetHost .sheet')).toBeNull();
    expect(f.imposte.at(-1)).toMatchObject({ b: b('hack-squat', 0), v: 30, dentro: 'cassetto.valore' });
    premi('azzera', '2');
    expect(f.imposte.at(-1)).toMatchObject({ b: b('hack-squat', 0), v: 2, dentro: 'cassetto.valore' });
  });

  it('🧮 solo per gli esercizi a dischi: per i manubri il quarto tasto è «Ultima» o niente', () => {
    monta();
    cassetto.apri(b('distensioni-manubri', 0));
    expect(host.querySelector('[data-tasto="dischi"]')).toBeNull();
  });

  it('testoTarget: per lato, assistiti, a tempo, a corpo libero', () => {
    expect(testoTarget(HACK, 3)).toBe('target 10+10 × max');
    expect(testoTarget(DIP, 0)).toBe('target A 35 × 6');
    expect(testoTarget(PLANK, 0)).toBe('target 40"');
    expect(testoTarget(CHIN, 0)).toBe('target 5 rip');
    expect(testoTarget(MAN, 0)).toBe('target 18+18 × 4–6');
  });
});

describe('WCAG 2.5.3 (bp-3 §12; axe label-content-name-mismatch, giro 1 D6)', () => {
  /** Parole come le conta axe: NFKD, via le parentesi, ogni carattere che non è lettera o cifra separa. */
  const parole = (t: string): string[] => t.normalize('NFKD').replace(/\([^()]*\)/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(Boolean);
  /** I bottoni con aria-label il cui nome non contiene, contigue e nell'ordine, le parole del testo visibile
   *  (esclusi come in axe i testi di un solo carattere non numerico: ✕, ⌫, C, ↺). */
  function discordanti(): string[] {
    return [...host.querySelectorAll<HTMLElement>('button[aria-label]')].filter((el) => {
      const vis = (el.textContent ?? '').trim();
      const pv = parole(vis), pn = parole(el.getAttribute('aria-label') ?? '');
      if (pv.length === 0 || (vis.length === 1 && /\D/.test(vis))) return false;
      return !pn.some((_, k) => pv.every((w, j) => pn[k + j] === w));
    }).map((el) => (el.textContent ?? '') + ' ⇒ ' + (el.getAttribute('aria-label') ?? ''));
  }
  const storia = stato([seduta({ data: '2026-11-12', scheda: 2, settimana: 5, giorno: 'B', esercizi: {
    'dip-assistiti': [S(-35, 6), S(-35, 6)], 'distensioni-manubri': [S(16, 8), S(16, 8)],
  } })]);

  it('kg e reps, dischi e manubri, assistiti (Assistito e Zavorra), a tempo, a corpo libero, RT: il nome contiene il testo visibile', () => {
    monta({ stato: storia, celle: (_b, base) => base && { ...base, ultimaReps: 6 } });
    const visti: string[] = [];
    for (const x of [b('hack-squat', 0), b('hack-squat', 0, 'reps'), b('distensioni-manubri', 0), b('distensioni-manubri', 0, 'reps'),
      b('dip-assistiti', 0), b('dip-assistiti', 0, 'reps'), b('plank', 0, 'reps'), b('chin-up', 0, 'reps'), b('push-up-ginocchia', -1, 'reps')]) {
      cassetto.apri(x);
      visti.push(...[...host.querySelectorAll('button[aria-label]')].map((el) => el.textContent ?? ''));
      expect(discordanti(), x.exId + ' ' + x.campo).toEqual([]);
      if (x.exId === 'dip-assistiti' && x.campo === 'kg') {
        premi('[data-a="zavorra"]');
        expect(discordanti(), 'dip-assistiti zavorra').toEqual([]);
      }
      cassetto.chiudi();
    }
    // i tasti che prima davano la violazione ci sono davvero
    for (const t of ['Avanti → Rip', 'Avanti → Kg', 'Ultima: 6', 'Ultima: 16', 'Ultima: A 35', '± Assist.', '+2,5 assist.']) expect(visti, t).toContain(t);
    cassetto.apri(b('hack-squat', 0));
    expect(host.querySelector('[data-tasto="avanti"]')?.getAttribute('aria-label')).toBe('Avanti Rip: passa alle ripetizioni');
  });
});
