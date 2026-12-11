// Esercizi saltati (richiesta dell'11/12): «oggi ho saltato degli esercizi e dopo il riposo la voce mi diceva
// l'esercizio precedente». Caso vero ricostruito con dati sintetici sulla Scheda 3, giorno B: stacchi fatti, dip e
// chin up al box saltati, distensioni in corso.
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { giornoCorrente } from '../../src/dominio/esercizi.ts';
import { esercizioAttivo, giornoCompleto } from '../../src/dominio/giorno.ts';
import { fraseProssima, prossimaSerie } from '../../src/dominio/prossima.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, ms } from './aiuti.ts';

const ORA = '2026-12-11T18:30:00';
const fatte = (n: number, kg: number | null, reps: number) => Array.from({ length: n }, () => S(kg, reps));
const vuote = (n: number) => Array.from({ length: n }, () => S(null, null, false));

function giornoB(esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}) {
  const aperta: Sessione = { ...seduta({ id: 'oggi', data: '2026-12-11', giorno: 'B', settimana: 3, scheda: 3, esercizi }), chiusa: false, ...extra };
  const d = dominioSu([aperta], catalogo);
  const ctx = calcolaContesto(d, ms(ORA), aperta);
  const g = giornoCorrente(ctx, 'B');
  if (!g) throw new Error('giorno B');
  return { d, ctx, g, aperta };
}

describe('esercizi superati: la voce segue l\'esercizio in corso', () => {
  it('dip e chin up mai iniziati, distensioni a 2 di 4: la prossima è la 3ª delle distensioni, non i dip', () => {
    const { d, ctx, g, aperta } = giornoB({
      'stacchi-rumeni-bilanciere': fatte(5, 50, 7), 'dip-elastico-amrap': vuote(1), 'chin-up-box': vuote(4),
      'distensioni-inclinata': [S(16, 7), S(16, 7), S(null, null, false), S(null, null, false)],
    });
    expect(esercizioAttivo(g, aperta)).toBe('distensioni-inclinata');
    const p = prossimaSerie(d, ctx, g, aperta);
    expect(p?.exId).toBe('distensioni-inclinata');
    expect(p?.idx).toBe(2);
    expect(fraseProssima(p)).toContain('serie 3');
  });

  it('finite le distensioni si va al superset alzate/curl, poi al side plank; in fondo si torna ai superati', () => {
    const base = {
      'stacchi-rumeni-bilanciere': fatte(5, 50, 7), 'dip-elastico-amrap': vuote(1), 'chin-up-box': vuote(4),
      'distensioni-inclinata': fatte(4, 16, 7),
    };
    expect(esercizioAttivo(giornoB(base).g, giornoB(base).aperta)).toBe('alzate-laterali-emom');
    const tutto = { ...base, 'alzate-laterali-emom': fatte(4, 6, 7), 'curl-hammer': fatte(4, 10, 7), 'side-plank': fatte(6, 0, 20) };
    const x = giornoB(tutto);
    // niente più dopo: si ripropone il primo superato, recuperabile in fondo
    expect(esercizioAttivo(x.g, x.aperta)).toBe('dip-elastico-amrap');
  });

  it('dichiarati saltati: non tornano mai, e il giorno risulta completo', () => {
    const tutto = {
      'stacchi-rumeni-bilanciere': fatte(5, 50, 7), 'distensioni-inclinata': fatte(4, 16, 7),
      'alzate-laterali-emom': fatte(4, 6, 7), 'curl-hammer': fatte(4, 10, 7),
    };
    const x = giornoB(tutto, { saltati: { 'dip-elastico-amrap': true, 'chin-up-box': true, 'side-plank': true } });
    expect(esercizioAttivo(x.g, x.aperta)).toBeNull();
    expect(giornoCompleto(x.g, x.aperta)).toBe(true);
    expect(prossimaSerie(x.d, x.ctx, x.g, x.aperta)).toBeNull();
  });

  it('saltato prima di cominciare: la voce parte dall\'esercizio dopo', () => {
    const x = giornoB({ 'stacchi-rumeni-bilanciere': fatte(5, 50, 7) }, { saltati: { 'dip-elastico-amrap': true } });
    expect(esercizioAttivo(x.g, x.aperta)).toBe('chin-up-box');
  });

  it('nessun salto: identico alla 1.0, in ordine (il primo non finito)', () => {
    const x = giornoB({ 'stacchi-rumeni-bilanciere': [S(50, 7), S(50, 7), S(null, null, false), S(null, null, false), S(null, null, false)] });
    expect(esercizioAttivo(x.g, x.aperta)).toBe('stacchi-rumeni-bilanciere');
    const y = giornoB({ 'stacchi-rumeni-bilanciere': fatte(5, 50, 7) });
    expect(esercizioAttivo(y.g, y.aperta)).toBe('dip-elastico-amrap');
  });
});
