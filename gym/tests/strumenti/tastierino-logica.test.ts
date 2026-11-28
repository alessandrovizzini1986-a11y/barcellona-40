// Tastierino, logica pura (contratto §3.11, bp-3 §7.4, §7.8, §14.1; INV-086, INV-087): i 14 casi del prototipo
// proto/tastierino.mjs, poi tastiera fisica (Tab, Home/End, ↑/↓), cifra oltre il massimo, reps senza virgola, testoAria.
import { describe, expect, it } from 'vitest';
import type { EsercizioPiatto } from '../../src/types.ts';
import {
  daNumero, premi, regolaCampo, tastoDaTastiera, testoAria, valore, type StatoDisplay, type Tasto,
} from '../../src/ui/strumenti/tastierino-logica.ts';
import { es } from './aiuti.ts';

const BASE = { assist: false, tipo: 'carico' } as const;
const kg = regolaCampo('kg', BASE), rip = regolaCampo('reps', BASE), ass = regolaCampo('kg', { assist: true, tipo: 'carico' });

/** '0'…'9', ',' (virgola), '⌫' (cancella) o un Tasto. */
function seq(st: StatoDisplay, r: ReturnType<typeof regolaCampo>, tasti: readonly (string | Tasto)[]): StatoDisplay {
  return tasti.reduce<StatoDisplay>((s, t) => premi(s, typeof t !== 'string' ? t
    : t === ',' ? { tipo: 'decimale' } : t === '⌫' ? { tipo: 'cancella' } : { tipo: 'cifra', c: t as '0' }, r), st);
}

describe('i 14 casi del prototipo (bp-3 §7.4)', () => {
  it('il primo tasto sostituisce il precompilato', () => { expect(valore(seq(daNumero(22.5), kg, ['2', '5']))).toBe(25); });
  it('virgola italiana: 8,75', () => { expect(valore(seq(daNumero(null), kg, ['8', ',', '7', '5']))).toBe(8.75); });
  it('terzo decimale ignorato', () => { expect(seq(daNumero(null), kg, ['8', ',', '7', '5', '1']).testo).toBe('8,75'); });
  it('virgola iniziale → 0,', () => { expect(seq(daNumero(null), kg, [',', '5']).testo).toBe('0,5'); });
  it('"22," vale 22', () => { expect(valore(seq(daNumero(null), kg, ['2', '2', ',']))).toBe(22); });
  it('ripetizioni: niente decimali', () => { expect(seq(daNumero(6), rip, ['1', ',', '2']).testo).toBe('12'); });
  it('ripetizioni: max 3 cifre', () => { expect(seq(daNumero(null), rip, ['1', '2', '3', '4']).testo).toBe('123'); });
  it('zeri iniziali', () => { expect(seq(daNumero(null), rip, ['0', '0', '7']).testo).toBe('7'); });
  it('backspace su fresco svuota', () => { expect(valore(seq(daNumero(40), kg, ['⌫']))).toBeNull(); });
  it('assistito: -35 si mostra 35 e resta negativo', () => {
    const s = daNumero(-35);
    expect(s.testo).toBe('35');
    expect(valore(seq(s, ass, ['3', '0']))).toBe(-30);
  });
  it('assistito: passo +2,5 aggiunge assistenza', () => { expect(valore(premi(daNumero(-35), { tipo: 'passo', d: 2.5 }, ass))).toBe(-37.5); });
  it('toggle segno solo per assistiti', () => {
    expect(valore(premi(daNumero(35), { tipo: 'segno' }, kg))).toBe(35);
    expect(valore(premi(daNumero(-35), { tipo: 'segno' }, ass))).toBe(35);
  });
  it('passo arrotonda al quarto e non scende sotto 0', () => {
    expect(valore(premi(daNumero(1.1), { tipo: 'passo', d: 1.25 }, kg))).toBe(2.25);
    expect(valore(premi(daNumero(1), { tipo: 'passo', d: -2.5 }, kg))).toBe(0);
  });
  it('tetto massimo 500 kg', () => { expect(seq(daNumero(null), kg, ['6', '0', '0']).testo).toBe('60'); });
});

describe('regole del display (bp-3 §7.4, §14.1)', () => {
  it('regolaCampo: reps intere fino a 999; kg 2 decimali fino a 500, assistiti 200 con segno', () => {
    expect(rip).toEqual({ decimali: 0, cifreIntere: 3, max: 999, segnoAmmesso: false });
    expect(kg).toEqual({ decimali: 2, cifreIntere: 3, max: 500, segnoAmmesso: false });
    expect(ass).toEqual({ decimali: 2, cifreIntere: 3, max: 200, segnoAmmesso: true });
    expect(regolaCampo('reps', { assist: true, tipo: 'tempo' }).decimali).toBe(0);
  });

  it('una cifra oltre il massimo è rifiutata: stesso oggetto (chi chiama vibra «annulla»)', () => {
    const s = seq(daNumero(null), kg, ['5', '0']);
    expect(premi(s, { tipo: 'cifra', c: '1' }, kg)).toBe(s);
    const a = seq(daNumero(-150), ass, ['2', '0']);
    expect(premi(a, { tipo: 'cifra', c: '1' }, ass)).toBe(a);           // 201 > 200
    expect(valore(premi(a, { tipo: 'cifra', c: '0' }, ass))).toBe(-200);
  });

  it('campo reps senza virgola: il tasto è rifiutato, il testo non cambia', () => {
    const s = daNumero(6);
    expect(premi(s, { tipo: 'decimale' }, rip)).toBe(s);
  });

  it('una sola virgola; dopo «22,» un\'altra virgola non cambia nulla', () => {
    const s = seq(daNumero(null), kg, ['2', '2', ',']);
    expect(premi(s, { tipo: 'decimale' }, kg)).toBe(s);
    expect(s.testo).toBe('22,');
  });

  it('azzera → vuoto (= null salvato: la riga torna a mostrare il proposto)', () => {
    const s = premi(daNumero(22.5), { tipo: 'azzera' }, kg);
    expect(s).toEqual({ testo: '', negativo: false, fresco: false });
    expect(valore(s)).toBeNull();
  });

  it('dopo un passo il display è di nuovo fresco: la cifra successiva sostituisce', () => {
    const s = premi(daNumero(20), { tipo: 'passo', d: 2.5 }, kg);
    expect(s).toEqual({ testo: '22,5', negativo: false, fresco: true });
    expect(valore(premi(s, { tipo: 'cifra', c: '9' }, kg))).toBe(9);
  });

  it('INV-087 arrotondamenti: 1,25 + 1,25 = 2,5; assistito −35 con −2,5 → −32,5; reps interi', () => {
    expect(valore(premi(daNumero(1.25), { tipo: 'passo', d: 1.25 }, kg))).toBe(2.5);
    expect(valore(premi(daNumero(-35), { tipo: 'passo', d: -2.5 }, ass))).toBe(-32.5);
    expect(valore(premi(daNumero(6), { tipo: 'passo', d: 2 }, rip))).toBe(8);
    expect(valore(premi(daNumero(null), { tipo: 'passo', d: -1 }, rip))).toBe(0);
  });

  it('la cifra dopo la virgola su un fresco sostituisce: «,» → «0,»', () => {
    expect(premi(daNumero(40), { tipo: 'decimale' }, kg).testo).toBe('0,');
  });

  it('valore: mai −0; «,» → null; il segno resta sul display vuoto', () => {
    expect(Object.is(valore({ testo: '0', negativo: true, fresco: false }), 0)).toBe(true);
    expect(valore({ testo: ',', negativo: false, fresco: false })).toBeNull();
    expect(premi({ testo: '', negativo: true, fresco: false }, { tipo: 'cifra', c: '5' }, ass)).toEqual({ testo: '5', negativo: true, fresco: false });
  });

  it('«Ultima: X» sostituisce il display (fresco), assistiti compresi', () => {
    expect(premi(daNumero(22.5), { tipo: 'ultima', v: 20 }, kg)).toEqual({ testo: '20', negativo: false, fresco: true });
    expect(valore(premi(daNumero(-35), { tipo: 'ultima', v: -37.5 }, ass))).toBe(-37.5);
  });

  it('i tasti che non toccano il display restituiscono lo stato com\'è', () => {
    const s = daNumero(22.5);
    for (const t of [{ tipo: 'avanti' }, { tipo: 'dischi' }, { tipo: 'conferma' }, { tipo: 'chiudi' }, { tipo: 'ripristina' }] as const) {
      expect(premi(s, t, kg)).toBe(s);
    }
  });

  it('premi non lancia mai: sequenze casuali di tasti su ogni regola', () => {
    const tasti: Tasto[] = [
      ...'0123456789'.split('').map((c) => ({ tipo: 'cifra', c }) as Tasto), { tipo: 'decimale' }, { tipo: 'cancella' }, { tipo: 'azzera' },
      { tipo: 'segno' }, { tipo: 'passo', d: 2.5 }, { tipo: 'passo', d: -2.5 }, { tipo: 'passo', d: 1.25 }, { tipo: 'passo', d: -500 },
      { tipo: 'passo', d: 500 },
    ];
    let seme = 7;
    const caso = (): number => { seme = (seme * 1103515245 + 12345) % 2147483648; return seme / 2147483648; };
    for (const r of [kg, rip, ass]) {
      let s = daNumero(null);
      for (let k = 0; k < 2000; k++) {
        s = premi(s, tasti[Math.floor(caso() * tasti.length)] ?? { tipo: 'azzera' }, r);
        const v = valore(s);
        expect(v === null || (Math.abs(v) <= r.max && Number.isFinite(v))).toBe(true);
        expect(s.testo.split(',').length).toBeLessThanOrEqual(2);
        if (r.decimali === 0) expect(s.testo.includes(',')).toBe(false);
      }
    }
  });
});

describe('tastiera fisica (bp-3 §7.8)', () => {
  it('cifre, virgola e punto (lo stesso separatore), Backspace, Delete', () => {
    expect(tastoDaTastiera('7', 2.5, 500)).toEqual({ tipo: 'cifra', c: '7' });
    expect(tastoDaTastiera(',', 2.5, 500)).toEqual({ tipo: 'decimale' });
    expect(tastoDaTastiera('.', 2.5, 500)).toEqual({ tipo: 'decimale' });
    expect(tastoDaTastiera('Backspace', 2.5, 500)).toEqual({ tipo: 'cancella' });
    expect(tastoDaTastiera('Delete', 2.5, 500)).toEqual({ tipo: 'azzera' });
  });

  it('Tab cambia campo, Invio conferma, Esc chiude; i tasti sconosciuti non sono gestiti', () => {
    expect(tastoDaTastiera('Tab', 2.5, 500)).toEqual({ tipo: 'avanti' });
    expect(tastoDaTastiera('Enter', 2.5, 500)).toEqual({ tipo: 'conferma' });
    expect(tastoDaTastiera('Escape', 2.5, 500)).toEqual({ tipo: 'chiudi' });
    expect(tastoDaTastiera('a', 2.5, 500)).toBeNull();
    expect(tastoDaTastiera('F5', 2.5, 500)).toBeNull();
  });

  it('↑/↓ = ±passo; Home = 0, End = massimo (come APG per lo spinbutton)', () => {
    const su = tastoDaTastiera('ArrowUp', 2.5, 500), giu = tastoDaTastiera('ArrowDown', 2.5, 500);
    const home = tastoDaTastiera('Home', 2.5, 500), end = tastoDaTastiera('End', 2.5, 500);
    expect(valore(premi(daNumero(20), su!, kg))).toBe(22.5);
    expect(valore(premi(daNumero(20), giu!, kg))).toBe(17.5);
    expect(valore(premi(daNumero(80), home!, kg))).toBe(0);
    expect(valore(premi(daNumero(80), end!, kg))).toBe(500);
    expect(valore(premi(daNumero(-35), tastoDaTastiera('End', 2.5, 200)!, ass))).toBe(-200);
    expect(valore(premi(daNumero(6), tastoDaTastiera('ArrowUp', 1, 999)!, rip))).toBe(7);
  });
});

describe('testoAria (bp-3 §7.8, §12.9)', () => {
  const st = (n: number | null): StatoDisplay => daNumero(n);
  it('carico per lato, a mano, assistenza e zavorra', () => {
    expect(testoAria(st(22.5), es('hack-squat'), 'kg')).toBe('22,5 chili per lato');
    expect(testoAria(st(14), es('distensioni-manubri'), 'kg')).toBe('14 chili per mano');
    expect(testoAria(st(-35), es('dip-assistiti'), 'kg')).toBe('35 chili di assistenza');
    expect(testoAria({ ...st(35), negativo: false }, es('dip-assistiti'), 'kg')).toBe('35 chili di zavorra');
    expect(testoAria(st(8), es('curl-manubri'), 'kg')).toBe('8 chili a mano');
    expect(testoAria(st(60), es('leg-press'), 'kg')).toBe('60 chili');
    expect(testoAria(st(20), es('leg-curl-mono'), 'kg')).toBe('20 chili per gamba');
  });
  it('ripetizioni, secondi, RT; singolare e vuoto', () => {
    expect(testoAria(st(6), es('hack-squat'), 'reps')).toBe('6 ripetizioni');
    expect(testoAria(st(1), es('hack-squat'), 'reps')).toBe('1 ripetizione');
    expect(testoAria(st(40), es('plank'), 'reps')).toBe('40 secondi');
    expect(testoAria(st(30), es('push-up-ginocchia'), 'reps')).toBe('30 RT');
    expect(testoAria(st(null), es('hack-squat'), 'kg')).toBe('vuoto');
  });
  it('il testo è letto col valore, non col display parziale («22,» → 22)', () => {
    const ex: EsercizioPiatto = es('hack-squat');
    expect(testoAria({ testo: '22,', negativo: false, fresco: false }, ex, 'kg')).toBe('22 chili per lato');
  });
});
