// creaDominio: cache, invalidazione per revisione (bp-4 §5.4, §5.6), memo per seduta (bp-4 §6.4), regressione
// INV-206/A3 con un dominio finto: dopo un «import» i target si ricalcolano con invalida(), senza ricaricare.
import { describe, expect, it, vi } from 'vitest';
import type { EsConProg, EsercizioDef, Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { exById } from '../../src/dominio/esercizi.ts';
import { aderenza } from '../../src/dominio/metriche.ts';
import { haProg } from '../../src/dominio/target.ts';
import { S, ordina, scenarioB, seduta } from '../fabbrica/sintetico.ts';
import { ms } from './aiuti.ts';

const def = (id: string): EsercizioDef => {
  const e = catalogo.defById(id);
  if (!e) throw new Error(id);
  return e;
};
const prog = (id: string): EsConProg => {
  const e = def(id);
  if (!haProg(e)) throw new Error(id);
  return e;
};

describe('regressione INV-206 (A3): import → target ricalcolati senza ricaricare la pagina', () => {
  it('stato vuoto: hack sett. 6 = 10+10; «import» dello scenario B + invalida() → 22,5+22,5', () => {
    const stato: Sessione[] = [];
    const d = creaDominio(catalogo, () => stato);
    const ora = ms(scenarioB().ora);
    const target = (): unknown => exById(d, calcolaContesto(d, ora, null), 'hack-squat')?.target[0];
    expect(calcolaContesto(d, ora, null).settimana).toBe(6);
    expect(target()).toMatchObject({ kg: 10 });
    stato.push(...ordina(scenarioB().sessioni));          // l'archivio cambia sotto il dominio (evento struttura)
    expect(target()).toMatchObject({ kg: 10 });            // senza invalida la cache resta (per questo serve l'evento)
    d.invalida();
    expect(target()).toMatchObject({ kg: 22.5 });
    expect(calcolaContesto(d, ora, null).rev).toBe(1);
  });
  it('«elimina seduta» + invalida(): il target torna indietro', () => {
    const stato = ordina(scenarioB().sessioni);
    const d = creaDominio(catalogo, () => stato);
    expect(d.statoProg(prog('hack-squat'), 6).kg).toBe(22.5);
    stato.splice(stato.findIndex((s) => s.data === '2026-11-10'), 1);
    d.invalida();
    expect(d.targetSerie(def('hack-squat'), 6)[0]).toMatchObject({ kg: 20 });
  });
});

describe('cache e invalidazione', () => {
  it('rev parte da 0 e cresce a ogni invalida(); sessioni() è la vista sullo stato', () => {
    const stato = [seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: {} })];
    const d = creaDominio(catalogo, () => stato);
    expect(d.rev).toBe(0);
    d.invalida();
    d.invalida();
    expect(d.rev).toBe(2);
    expect(d.sessioni()).toBe(stato);
    expect(d.cat).toBe(catalogo);
  });
  it('100 interrogazioni (come 100 digitazioni serie-valore) non rileggono le sedute; invalida sì', () => {
    const stato = ordina(scenarioB().sessioni);
    const aperta = seduta({ data: '2026-11-20', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(null, null, false)] }, chiusa: false });
    stato.push(aperta);                                    // la seduta aperta sta nello stato che il dominio legge
    const leggi = vi.fn(() => stato);
    const d = creaDominio(catalogo, leggi);
    const hack = prog('hack-squat');
    d.targetSerie(hack, 6);
    const dopoLaPrima = leggi.mock.calls.length;
    expect(dopoLaPrima).toBe(1);
    for (let i = 0; i < 100; i++) {
      aperta.esercizi['hack-squat'] = [S(20 + i, 6, false)];
      d.targetSerie(hack, 6);
      d.appiattisci(hack, 5);
      d.statoProg(hack, 4);
    }
    expect(leggi.mock.calls.length).toBe(dopoLaPrima);
    d.invalida();
    d.targetSerie(hack, 6);
    expect(leggi.mock.calls.length).toBe(dopoLaPrima + 1);
  });
  it('targetSerie memoizzato e congelato; i target che dipendono solo dal catalogo sopravvivono a invalida()', () => {
    const d = creaDominio(catalogo, () => []);
    const lp = d.targetSerie(def('leg-press'), 3), hk = d.targetSerie(def('hack-squat'), 3);
    expect(d.targetSerie(def('leg-press'), 3)).toBe(lp);
    expect(Object.isFrozen(lp) && Object.isFrozen(lp[0])).toBe(true);
    d.invalida();
    expect(d.targetSerie(def('leg-press'), 3)).toBe(lp);
    expect(d.targetSerie(def('hack-squat'), 3)).not.toBe(hk);
    expect(d.targetSerie(def('hack-squat'), 3)).toEqual(hk);
  });
  it('appiattisci, schedaSettimana e record() memoizzati fino a invalida()', () => {
    const d = creaDominio(catalogo, () => []);
    const sc = catalogo.schedaPerId(2);
    if (!sc) throw new Error('S2');
    const p = d.appiattisci(def('chin-up'), 2), s = d.schedaSettimana(2, sc), r = d.record();
    expect([d.appiattisci(def('chin-up'), 2), d.schedaSettimana(2, sc), d.record()]).toEqual([p, s, r]);
    expect(d.record()).toBe(r);
    d.invalida();
    expect(d.record()).not.toBe(r);
    expect(d.schedaSettimana(2, sc)).not.toBe(s);
    expect(Object.isFrozen(s) && Object.isFrozen(s.giorni) && Object.isFrozen(s.giorni[0])).toBe(true);
  });
});

describe('memoSeduta (bp-4 §6.2)', () => {
  it('sedute chiuse: un calcolo per (id, chiave) fra due invalidazioni; aperte: sempre ricalcolate', () => {
    const chiusa = seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)] } });
    const aperta = { ...chiusa, id: 'aperta', chiusa: false };
    const d = creaDominio(catalogo, () => [chiusa, aperta]);
    const calcola = vi.fn(() => 42);
    expect(d.memoSeduta(chiusa, 'x', calcola)).toBe(42);
    expect(d.memoSeduta(chiusa, 'x', calcola)).toBe(42);
    expect(calcola).toHaveBeenCalledTimes(1);
    d.memoSeduta(chiusa, 'y', calcola);
    expect(calcola).toHaveBeenCalledTimes(2);
    d.memoSeduta(aperta, 'x', calcola);
    d.memoSeduta(aperta, 'x', calcola);
    expect(calcola).toHaveBeenCalledTimes(4);
    d.invalida();
    d.memoSeduta(chiusa, 'x', calcola);
    expect(calcola).toHaveBeenCalledTimes(5);
  });
  it('aderenza di una seduta chiusa si calcola una volta sola (spia su targetSerie)', () => {
    const chiusa = seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'leg-curl-mono': [S(15, 12)] } });
    const d = creaDominio(catalogo, () => [chiusa]);
    const spia = vi.spyOn(d, 'targetSerie');
    const a = aderenza(d, chiusa);
    expect(aderenza(d, chiusa)).toBe(a);
    expect(spia).toHaveBeenCalledTimes(1);
  });
});
