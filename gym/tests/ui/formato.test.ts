// Formati (INV-224, contratto §3.9, §5.2) e testoProgHtml (C-17, bp-4 §12.1). TZ=Europe/Rome dalla config.
import { describe, expect, it } from 'vitest';
import { fmtData, fmtDataLunga, fmtGiornoBreve, fmtNum, fmtOra, testoProgHtml } from '../../src/ui/formato.ts';

const ms = (s: string): number => new Date(s).getTime();

describe('date e ore (INV-224)', () => {
  it('fmtData: gg/mm/aa da una data ISO', () => {
    expect(fmtData('2026-11-20')).toBe('20/11/26');
    expect(fmtData('2026-01-05')).toBe('05/01/26');
  });
  it('fmtData da un istante usa la data LOCALE: le 23:30 del 31/12 restano il 31/12 (in UTC sarebbe ancora il 31, alle 00:30 del 1/1 il 31)', () => {
    expect(fmtData(ms('2026-12-31T23:30:00'))).toBe('31/12/26');
    expect(fmtData(ms('2027-01-01T00:30:00'))).toBe('01/01/27');
  });
  it('fmtOra: HH:MM it-IT, stringa vuota se manca (anche 0, come r.1059)', () => {
    expect(fmtOra(ms('2026-11-20T18:05:00'))).toBe('18:05');
    expect(fmtOra(ms('2026-11-20T07:00:00'))).toBe('07:00');
    expect(fmtOra(null)).toBe('');
    expect(fmtOra(0)).toBe('');
  });
  it('fmtDataLunga e fmtGiornoBreve (selettore del report)', () => {
    expect(fmtGiornoBreve('2026-11-20')).toBe('ven 20 nov');
    expect(fmtDataLunga('2026-11-20', { day: 'numeric', month: 'long', year: 'numeric' })).toBe('20 novembre 2026');
    // il giorno non scivola nei cambi d'ora (si formatta il mezzogiorno)
    expect(fmtGiornoBreve('2026-10-25')).toBe('dom 25 ott');
    expect(fmtGiornoBreve('2026-03-29')).toBe('dom 29 mar');
  });
});

describe('fmtNum: numeri nuovi con la virgola (bp-3 §3.5, D-26)', () => {
  it('virgola it-IT, al massimo 2 decimali, niente separatore delle migliaia', () => {
    expect(fmtNum(22.5)).toBe('22,5');
    expect(fmtNum(8.75)).toBe('8,75');
    expect(fmtNum(1.25)).toBe('1,25');
    expect(fmtNum(20)).toBe('20');
    expect(fmtNum(1250)).toBe('1250');
    expect(fmtNum(12345.678)).toBe('12345,68');
    expect(fmtNum(2.333, 1)).toBe('2,3');
    expect(fmtNum(-35)).toBe('-35');
  });
  it('mai «-0»: lo zero negativo e ciò che arrotonda a zero danno 0 (la 1.0 con String(-0) dà «0»)', () => {
    expect(fmtNum(-0)).toBe('0');
    expect(fmtNum(-0.001)).toBe('0');
    expect(fmtNum(Math.round(-0.4))).toBe('0');
    expect(fmtNum(-0.04, 1)).toBe('0');
    expect(fmtNum(-0.4, 0)).toBe('0');
    // sulla soglia l'arrotondamento resta quello di ICU (metà lontano da zero)
    expect(fmtNum(-0.005)).toBe('-0,01');
    expect(fmtNum(-0.05, 1)).toBe('-0,1');
    expect(fmtNum(-0.5, 0)).toBe('-1');
  });
});

describe('testoProgHtml (C-17): l\'HTML di statoProgTxt della 1.0', () => {
  it('stringhe verificate sulla 1.0 (bp-4 §12.1)', () => {
    expect(testoProgHtml({ tipo: 'ultima', w: 4, max: 9, kgTxt: '17.5+17.5', su: '+2.5+2.5 kg' }))
      .toBe('<br>Settimana 4: max 9 rip a 17.5+17.5 kg → <b>+2.5+2.5 kg</b>.');
    expect(testoProgHtml({ tipo: 'ultima', w: 4, max: 9, kgTxt: '-35', su: 'assistenza -30 kg, si riparte da 3×6' }))
      .toBe('<br>Settimana 4: max 9 rip a -35 kg → <b>assistenza -30 kg, si riparte da 3×6</b>.');
  });
  it('caso base, target invariato e null', () => {
    expect(testoProgHtml({ tipo: 'base', settimana: 5 })).toBe('<br>Settimana 5: si parte dal carico base.');
    expect(testoProgHtml({ tipo: 'ultima', w: 2, max: 7, kgTxt: '18+18', su: null }))
      .toBe('<br>Settimana 2: max 7 rip a 18+18 kg → target invariato.');
    expect(testoProgHtml({ tipo: 'ultima', w: 2, max: 7, kgTxt: '18+18', su: '' }))
      .toBe('<br>Settimana 2: max 7 rip a 18+18 kg → target invariato.');
    expect(testoProgHtml(null)).toBe('');
  });
  it('su passa da esc() (INV-225)', () => {
    expect(testoProgHtml({ tipo: 'ultima', w: 1, max: 8, kgTxt: '10', su: '<img src=x onerror=alert(1)>' }))
      .toBe('<br>Settimana 1: max 8 rip a 10 kg → <b>&lt;img src=x onerror=alert(1)&gt;</b>.');
  });
});
