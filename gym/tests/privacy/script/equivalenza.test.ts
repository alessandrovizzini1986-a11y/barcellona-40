// C-37, N-14: «cosa si pubblica» ha una sola definizione. Su 200 stati sintetici l'archivio dello script (dal backup)
// e quello dell'app coincidono: archivioDa(costruisciBackup(stato)).sessioni = costruisciArchivioPubblico(stato).sessioni.
import { describe, expect, it } from 'vitest';
import { archivioDa } from '../../../scripts/pubblica.ts';
import { SCHEDE } from '../../../src/catalogo/catalogo.ts';
import { costruisciArchivioPubblico, costruisciBackup } from '../../../src/persistenza/esporta.ts';
import type { Sessione } from '../../../src/types.ts';
import { mulberry32, stato, storiaCasuale } from '../../fabbrica/sintetico.ts';
import { ADESSO } from '../../persistenza/fabbrica.ts';

/** Campi fuori dalla lista bianca su qualche seduta, perché l'uguaglianza non sia banale. */
function sporca(s: Sessione, r: () => number): Sessione {
  const x = { ...s } as Sessione & Record<string, unknown>;
  if (r() < 0.3) x.scartati = { kg: 'non numerico' };
  if (r() < 0.3) x.ancora = (s.inizio ?? ADESSO) + 1;
  if (r() < 0.2) x.rampa = { 'hack-squat': [{ kg: 10, rip: 5, fatta: true }] };
  if (r() < 0.2) x.warmOpen = true;
  if (r() < 0.2) x.campoIgnoto = { annidato: true };
  if (r() < 0.3) { x.luogoId = 'l1'; x.luogoNome = 'Palestra Prova 1'; }
  return x;
}

describe('equivalenza script ↔ app su 200 stati sintetici', () => {
  it('stesse sedute, nello stesso ordine, con gli stessi campi', () => {
    let confrontati = 0, vuoti = 0;
    for (let seme = 1; seme <= 200; seme++) {
      const r = mulberry32(seme * 7919);
      const st = stato(storiaCasuale(seme, 1 + Math.floor(r() * 30), SCHEDE).map((s) => sporca(s, r)), {
        luoghi: [{ id: 'l1', nome: 'Palestra Prova 1', lat: 45.1, lng: 9.2 }, { id: 'l2', nome: 'Palestra Prova 2' }],
      });
      const app = costruisciArchivioPubblico(st, ADESSO);
      const backup = costruisciBackup(st, 'prova', ADESSO, 2);
      if ('vuoto' in app) {
        vuoti++;
        expect(() => archivioDa(backup)).toThrow('Nessuna seduta chiusa');
        continue;
      }
      const script = archivioDa(JSON.parse(JSON.stringify(backup)) as unknown, new Date(ADESSO));
      expect(script.sessioni, 'seme ' + String(seme)).toEqual(JSON.parse(JSON.stringify(app.sessioni)));
      expect(script.luoghi).toEqual(app.luoghi);
      confrontati++;
    }
    expect(confrontati).toBeGreaterThan(150);
    expect(confrontati + vuoti).toBe(200);
  });
});
