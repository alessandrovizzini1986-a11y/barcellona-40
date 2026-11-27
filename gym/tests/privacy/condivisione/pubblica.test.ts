// «Pubblica per Stefano» (bp-5 §6.1, §9.7; INV-198, INV-199, D-49): la busta decifra in un ArchivioV4 con le sole chiuse
// con serie, luoghi senza coordinate, niente pref/quarantena/bozze/resoconti; stato vuoto → { vuoto: true }.
import { describe, expect, it } from 'vitest';
import { decifra } from '../../../src/crypto/busta.ts';
import { preparaPubblicazione } from '../../../src/condivisione/pubblica.ts';
import { stato } from '../../fabbrica/sintetico.ts';
import { ADESSO } from '../../persistenza/fabbrica.ts';
import { CHIAVE, IT, statoMisto } from './aiuti.ts';

describe('preparaPubblicazione', () => {
  it('busta «archivio» che si apre con la chiave del trainer: solo chiuse con serie, niente coordinate né dati privati', async () => {
    const p = await preparaPubblicazione(statoMisto(), CHIAVE, ADESSO, { iterazioni: IT });
    if ('vuoto' in p) throw new Error('vuoto inatteso');
    expect(p.busta.contenuto).toBe('archivio');
    expect(p.busta.kdf.iterazioni).toBe(IT);
    const testo = await decifra(p.busta, CHIAVE);
    const a = JSON.parse(testo) as Record<string, unknown>;
    expect(a).toMatchObject({ formato: 'ironhorse-archivio', v: 4, aggiornato: new Date(ADESSO).toISOString() });
    expect(Object.keys(a).sort()).toEqual(['aggiornato', 'formato', 'luoghi', 'sessioni', 'v']);
    expect((a.sessioni as { id: string }[]).map((s) => s.id)).toEqual(['2026-11-03-p1', '2026-11-05-p2', '2026-11-10-p3']);
    expect(a.luoghi).toEqual([{ id: 'l1', nome: 'Palestra Prova 1' }, { id: 'l2', nome: 'Palestra Prova 2' }]);
    for (const vietato of ['"lat"', '"lng"', '"pref"', '"quarantena"', 'resoconto di prova', '2026-11-20-aperta', '2026-11-12-vuota']) {
      expect(testo).not.toContain(vietato);
    }
    expect(testo).toContain('nota di prova');                     // le note scritte per il trainer restano (INV-199: ora cifrate)
    expect(p.riepilogo).toEqual({ sedute: 3, dal: '2026-11-03', al: '2026-11-10', palestre: 2, byte: new TextEncoder().encode(JSON.stringify(p.busta)).length });
    expect(p.blob.type).toBe('application/json');
    expect(JSON.parse(await p.blob.text())).toEqual(p.busta);
  });

  it('il file pubblicato non contiene nulla in chiaro (INV-199)', async () => {
    const p = await preparaPubblicazione(statoMisto(), CHIAVE, ADESSO, { iterazioni: IT });
    if ('vuoto' in p) throw new Error('vuoto inatteso');
    const file = await p.blob.text();
    for (const x of ['hack-squat', 'Palestra Prova', 'nota di prova', 'sessioni', '2026-11-03']) expect(file).not.toContain(x);
  });

  it('nessuna seduta chiusa con serie → { vuoto: true } (r.1799), senza cifrare', async () => {
    expect(await preparaPubblicazione(stato([]), CHIAVE, ADESSO)).toEqual({ vuoto: true });
    const s = statoMisto();
    s.sessioni = s.sessioni.filter((x) => !x.chiusa || x.id === '2026-11-12-vuota');
    expect(await preparaPubblicazione(s, CHIAVE, ADESSO)).toEqual({ vuoto: true });
  });

  it('predefinito 600.000 iterazioni', async () => {
    const p = await preparaPubblicazione(statoMisto(), CHIAVE, ADESSO);
    if ('vuoto' in p) throw new Error('vuoto inatteso');
    expect(p.busta.kdf.iterazioni).toBe(600_000);
  });
});
