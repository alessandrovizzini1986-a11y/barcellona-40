// «Settimana per esercizio» (vista trainer, settimana.ts): modello della settimana e HTML. Dati solo sintetici,
// sulla Scheda 2 (inizio lunedì 12/10/2026, giorni A e B).
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { modelloSettimana, settimanaHtml, settimaneConSedute } from '../../src/ui/storico/settimana.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu } from './aiuti.ts';

const ORA = '2026-10-23T10:00';

const a1 = (): Sessione => seduta({
  data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2,
  esercizi: { 'leg-curl-mono': [S(15, 12), S(17.5, 10), S(20, 8)], 'curl-ez': [S(7.5, 10), S(7.5, 9), S(7.5, 8)] },
});
const b1 = (): Sessione => seduta({
  data: '2026-10-15', settimana: 1, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 8), S(-35, 8), S(-35, 8)] },
});
const a2 = (): Sessione => {
  const s = seduta({
    data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, rir: { 'leg-curl-mono': 1 },
    esercizi: { 'leg-curl-mono': [S(17.5, 12), S(20, 10), S(22.5, 8)], 'curl-ez': [S(7.5, 10, false)] },
  });
  s.note = 'Ginocchio <ok>, leg curl pesante';
  return s;
};
const a2bis = (): Sessione => seduta({
  data: '2026-10-22', settimana: 2, giorno: 'A', scheda: 2, seme: 'bis', esercizi: { 'leg-curl-mono': [S(17.5, 10)] },
});

describe('settimane con sedute', () => {
  it('dalla più vecchia alla più recente, una volta sola per (scheda, settimana)', () => {
    const d = dominioSu([a1(), b1(), a2()]);
    expect(settimaneConSedute(d)).toEqual([{ scheda: 2, settimana: 1 }, { scheda: 2, settimana: 2 }]);
  });
  it('senza sedute: modello null e card col testo «nessuna seduta»', () => {
    const d = dominioSu([]);
    expect(modelloSettimana(d, contestoA(d, ORA), null)).toBeNull();
    expect(settimanaHtml(null)).toContain('Ancora nessuna seduta pubblicata.');
  });
});

describe('modello della settimana', () => {
  it('parte dall\'ultima settimana; date nominali e posizione per le frecce', () => {
    const d = dominioSu([a1(), b1(), a2()]);
    const m = modelloSettimana(d, contestoA(d, ORA), null);
    expect(m?.chiave).toEqual({ scheda: 2, settimana: 2 });
    expect([m?.dal, m?.al, m?.sedute, m?.indice, m?.totale]).toEqual(['2026-10-19', '2026-10-25', 1, 1, 2]);
    // una chiave sparita torna all'ultima
    expect(modelloSettimana(d, contestoA(d, ORA), { scheda: 2, settimana: 9 })?.indice).toBe(1);
  });

  it('una riga per esercizio: serie, RIR, 1RM, record, confronto con la volta prima e volume', () => {
    const d = dominioSu([a1(), b1(), a2()]);
    const m = modelloSettimana(d, contestoA(d, ORA), null);
    const ga = m?.gruppi.find((g) => g.id === 'A');
    const r = ga?.righe.find((x) => x.id === 'leg-curl-mono');
    expect(r?.sedute).toHaveLength(1);
    expect(r?.sedute[0]?.fatto).toBe('17.5×12 · 20×10 · 22.5×8');
    expect(r?.sedute[0]?.rir).toBe(1);
    expect(r?.sedute[0]?.pr).toBe(true);                   // 22,5 kg oltre i 20 di prima
    expect(r?.e1rm).toBeCloseTo(28.5, 5);                  // 22,5 × (1 + 8/30) = 28,5
    expect(r?.recordE1rm).toBeCloseTo(28.5, 5);
    expect(r?.confronto).toEqual({ testo: '+3,2 kg 1RM', rif: '13/10', segno: 'su' });   // 28,5 − 25,33
    expect(r?.volume).toBe(17.5 * 12 + 20 * 10 + 22.5 * 8);
    expect(r?.target).not.toBe('');
  });

  it('esercizio della scheda non fatto nella seduta: riga «saltato», senza confronto né volume', () => {
    const d = dominioSu([a1(), b1(), a2()]);
    const r = modelloSettimana(d, contestoA(d, ORA), null)?.gruppi.find((g) => g.id === 'A')?.righe.find((x) => x.id === 'curl-ez');
    expect(r?.sedute[0]).toMatchObject({ fatto: '', cls: 'skip' });
    expect([r?.confronto, r?.volume, r?.e1rm]).toEqual([null, 0, null]);
  });

  it('giorno della scheda non fatto in settimana: gruppo senza sedute né righe', () => {
    const d = dominioSu([a1(), b1(), a2()]);
    const gb = modelloSettimana(d, contestoA(d, ORA), null)?.gruppi.find((g) => g.id === 'B');
    expect(gb?.sedute).toEqual([]);
    expect(gb?.righe).toEqual([]);
  });

  it('la nota di Ale sta con la sua seduta; due sedute dello stesso giorno nella stessa riga', () => {
    const d = dominioSu([a1(), b1(), a2(), a2bis()]);
    const ga = modelloSettimana(d, contestoA(d, ORA), null)?.gruppi.find((g) => g.id === 'A');
    expect(ga?.sedute.map((s) => [s.data, s.note])).toEqual([['2026-10-20', 'Ginocchio <ok>, leg curl pesante'], ['2026-10-22', '']]);
    expect(ga?.righe.find((x) => x.id === 'leg-curl-mono')?.sedute.map((v) => v.fatto)).toEqual(['17.5×12 · 20×10 · 22.5×8', '17.5×10']);
  });

  it('assistiti: con la stessa assistenza contano le ripetizioni (INV-161)', () => {
    const b2 = seduta({ data: '2026-10-22', settimana: 2, giorno: 'B', scheda: 2, esercizi: { 'dip-assistiti': [S(-35, 10), S(-35, 9), S(-35, 8)] } });
    const d = dominioSu([a1(), b1(), b2]);
    const r = modelloSettimana(d, contestoA(d, ORA), null)?.gruppi.find((g) => g.id === 'B')?.righe.find((x) => x.id === 'dip-assistiti');
    expect(r?.confronto).toEqual({ testo: '+2 rip a -35 kg', rif: '15/10', segno: 'su' });
    expect([r?.volume, r?.e1rm]).toEqual([0, null]);         // l'assistenza non fa volume né 1RM
  });

  it('guardando una settimana vecchia il record si ferma lì', () => {
    const d = dominioSu([a1(), b1(), a2()]);
    const r = modelloSettimana(d, contestoA(d, ORA), { scheda: 2, settimana: 1 })?.gruppi.find((g) => g.id === 'A')?.righe.find((x) => x.id === 'leg-curl-mono');
    expect(r?.recordE1rm).toBeCloseTo(20 * (1 + 8 / 30), 5);
    expect(r?.confronto).toBeNull();                       // niente prima della settimana 1
  });
});

describe('HTML', () => {
  it('tabella accessibile: caption, intestazioni con scope, frecce con aria-label; escape delle note', () => {
    const d = dominioSu([a1(), b1(), a2()]);
    const h = settimanaHtml(modelloSettimana(d, contestoA(d, ORA), null));
    expect(h).toContain('<caption class="swcap">');
    expect(h).toContain('scope="col"');
    expect(h).toContain('scope="row"');
    expect(h).toContain('aria-label="Settimana precedente"');
    expect(h).toMatch(/data-a="sett-succ" aria-label="Settimana successiva" disabled/);
    expect(h).toContain('Ginocchio &lt;ok&gt;, leg curl pesante');
    expect(h).not.toContain('<ok>');
    expect(h).toContain('non fatto questa settimana');
    expect(h).toContain('Scheda 2');
  });
});
