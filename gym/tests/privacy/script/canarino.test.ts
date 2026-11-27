// Canarino (C-26, N-14): una seduta con scartati {x:'CANARINO'}, rampa, ancora, chiusaIl, warmOpen e un campo
// sconosciuto non lascia traccia di nessuno di questi nella busta decifrata, né da preparaPubblicazione né dallo script.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { esegui } from '../../../scripts/pubblica.ts';
import { preparaPubblicazione } from '../../../src/condivisione/pubblica.ts';
import { decifra } from '../../../src/crypto/busta.ts';
import { costruisciBackup } from '../../../src/persistenza/esporta.ts';
import type { BustaCifrataV1, Sessione, Stato } from '../../../src/types.ts';
import { S, istante, seduta, stato } from '../../fabbrica/sintetico.ts';
import { ADESSO } from '../../persistenza/fabbrica.ts';
import { CHIAVE, IT } from '../condivisione/aiuti.ts';

function conCanarino(): Stato {
  const s = seduta({ id: '2026-11-03-canarino', data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(17.5, 6)] } });
  const x = s as Sessione & Record<string, unknown>;
  x.scartati = { x: 'CANARINO' };
  x.rampa = { 'hack-squat': [{ kg: 10, rip: 5, fatta: true }] };
  x.ancora = istante('2026-11-03', '18:05');
  x.chiusaIl = istante('2026-11-04', '09:00');
  x.warmOpen = true;
  x.campoSconosciuto = 'CANARINO-2';
  return stato([s]);
}

const VIETATI = ['CANARINO', '"scartati"', '"rampa"', '"ancora"', '"chiusaIl"', '"warmOpen"', 'campoSconosciuto'];

function nessunaTraccia(testo: string): void {
  for (const v of VIETATI) expect(testo, v).not.toContain(v);
  expect(testo).toContain('2026-11-03-canarino');                  // la seduta c'è, solo i campi della lista bianca
}

describe('canarino (C-26)', () => {
  it('preparaPubblicazione', async () => {
    const p = await preparaPubblicazione(conCanarino(), CHIAVE, ADESSO, { iterazioni: IT });
    if ('vuoto' in p) throw new Error('vuoto inatteso');
    nessunaTraccia(await decifra(p.busta, CHIAVE));
  });

  it('scripts/pubblica.ts da un backup v4 che contiene il canarino', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ih-canarino-'));
    try {
      const f = join(dir, 'backup.json');
      const backup = JSON.stringify(costruisciBackup(conCanarino(), 'prova', ADESSO, 2));
      expect(backup).toContain('CANARINO');                          // il backup personale lo conserva (INV-001)
      writeFileSync(f, backup);
      const out = join(dir, 'storico.enc.json');
      await esegui([f, '--out', out], { IRONHORSE_CHIAVE: CHIAVE }, () => undefined);
      nessunaTraccia(await decifra(JSON.parse(readFileSync(out, 'utf8')) as BustaCifrataV1, CHIAVE));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
