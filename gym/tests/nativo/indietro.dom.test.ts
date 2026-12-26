// Il tasto Indietro dell'app Android (window.__ihIndietro): a ogni pressione si chiude la cosa più in alto e si risponde
// true; con tutto chiuso si risponde false e il guscio manda l'app in secondo piano. L'ordine è quello del contratto:
// tour, foglio, cassetto, cronometro EMOM/AMRAP, guida, modalità trainer, sottopagina dello Storico, scheda.
// Fogli veri (ui/componenti/foglio.ts) in happy-dom; tour, guida, cassetto e router sono doppi che ricordano lo stato.
import { beforeEach, describe, expect, it } from 'vitest';
import { indietro, livelliIndietro, type Livello } from '../../src/app/indietro.ts';
import type { IdVista, Servizi } from '../../src/types.ts';
import { apriFoglio } from '../../src/ui/componenti/foglio.ts';
import { EVENTO_RIEPILOGO } from '../../src/ui/storico/riepilogo.ts';

const ORDINE = ['tour', 'foglio', 'cassetto', 'cronometro', 'guida', 'focus', 'storico', 'scheda'];

describe('indietro (pura)', () => {
  const livello = (nome: string, aperto: boolean, chiusi: string[]): Livello =>
    ({ nome, aperto: () => aperto && !chiusi.includes(nome), chiudi: () => { chiusi.push(nome); } });

  it('chiude solo il primo livello aperto e risponde true', () => {
    const chiusi: string[] = [];
    const livelli = [livello('a', false, chiusi), livello('b', true, chiusi), livello('c', true, chiusi)];
    expect(indietro(livelli)).toBe(true);
    expect(chiusi).toEqual(['b']);
    expect(indietro(livelli)).toBe(true);
    expect(chiusi).toEqual(['b', 'c']);
  });
  it('niente di aperto: false, e non chiude nulla', () => {
    const chiusi: string[] = [];
    expect(indietro([livello('a', false, chiusi), livello('b', false, chiusi)])).toBe(false);
    expect(indietro([])).toBe(false);
    expect(chiusi).toEqual([]);
  });
});

describe('livelliIndietro', () => {
  let stato: { tour: boolean; cassetto: boolean; guida: boolean; focus: boolean; vista: IdVista };
  let livelli: Livello[];
  let host: HTMLElement;
  const premi = (): string | false => {
    const l = livelli.find((x) => x.aperto())?.nome ?? false;
    expect(indietro(livelli)).toBe(l !== false);
    return l;
  };

  beforeEach(() => {
    document.body.innerHTML = '<div id="sheetHost"></div><div id="focusHost"></div><div id="storicoPag" hidden></div>';
    host = document.getElementById('sheetHost') as HTMLElement;
    stato = { tour: false, cassetto: false, guida: false, focus: false, vista: 'allenamento' };
    const ui = { focus: { get aperto() { return stato.focus; }, set aperto(v: boolean) { stato.focus = v; } } };
    const s = {
      ui,
      cassetto: { aperto: () => (stato.cassetto ? {} : null), chiudi: () => { stato.cassetto = false; } },
      router: { visibile: () => stato.vista, mostra: (id: IdVista) => { stato.vista = id; }, invalida: () => undefined },
    } as unknown as Servizi;
    livelli = livelliIndietro(s, {
      doc: document,
      tour: { aperto: () => stato.tour, chiudi: () => { stato.tour = false; } },
      guida: { aperta: () => stato.guida, chiudi: () => { stato.guida = false; } },
    });
    // la vista Storico torna all'hub quando sente l'evento (ui/storico/vista.ts)
    document.addEventListener(EVENTO_RIEPILOGO, () => { document.getElementById('storicoPag')?.setAttribute('hidden', ''); });
  });

  it('l\'ordine dei livelli è quello del contratto', () => {
    expect(livelli.map((l) => l.nome)).toEqual(ORDINE);
  });

  it('tutto aperto insieme: una pressione, una cosa chiusa, dall\'alto in basso; poi false', () => {
    stato = { tour: true, cassetto: true, guida: true, focus: true, vista: 'storico' };
    document.getElementById('storicoPag')?.removeAttribute('hidden');
    apriFoglio(host, { titolo: 'Nota', corpo: 'testo' });
    expect(premi()).toBe('tour');
    expect(premi()).toBe('foglio');
    expect(host.querySelector('.sheet')).toBeNull();
    expect(premi()).toBe('cassetto');
    apriFoglio(host, { titolo: 'EMOM', corpo: 'cronometro', classe: 'blocco', chiudiSfondo: false });
    expect(premi()).toBe('cronometro');
    expect(host.querySelector('.sheet')).toBeNull();
    expect(premi()).toBe('guida');
    expect(premi()).toBe('focus');
    expect(premi()).toBe('storico');
    expect(document.getElementById('storicoPag')?.hidden).toBe(true);
    expect(stato.vista).toBe('storico');
    expect(premi()).toBe('scheda');
    expect(stato.vista).toBe('allenamento');
    expect(premi()).toBe(false);
    expect(stato).toEqual({ tour: false, cassetto: false, guida: false, focus: false, vista: 'allenamento' });
  });

  it('il cronometro EMOM/AMRAP si riduce dopo il cassetto, un foglio qualsiasi prima', () => {
    stato.cassetto = true;
    apriFoglio(host, { titolo: 'EMOM', corpo: 'cronometro', classe: 'blocco', chiudiSfondo: false });
    expect(premi()).toBe('cassetto');
    expect(premi()).toBe('cronometro');
    stato.cassetto = true;
    apriFoglio(host, { titolo: 'Nota', corpo: 'testo' });
    expect(premi()).toBe('foglio');
    expect(premi()).toBe('cassetto');
    expect(premi()).toBe(false);
  });

  it('la sottopagina dello Storico conta solo dallo Storico; da un\'altra scheda si torna all\'Allenamento', () => {
    document.getElementById('storicoPag')?.removeAttribute('hidden');   // rimasta aperta sotto, con un'altra scheda davanti
    stato.vista = 'report';
    expect(premi()).toBe('scheda');
    expect(stato.vista).toBe('allenamento');
    expect(premi()).toBe(false);
  });

  it('senza guida (vista trainer) il livello c\'è ma non è mai aperto', () => {
    const s = { ui: { focus: { aperto: false } }, cassetto: { aperto: () => null }, router: { visibile: () => 'allenamento' } } as unknown as Servizi;
    const senza = livelliIndietro(s, { doc: document, tour: { aperto: () => false, chiudi: () => undefined }, guida: null });
    expect(senza.map((l) => l.nome)).toEqual(ORDINE);
    expect(indietro(senza)).toBe(false);
  });
});
