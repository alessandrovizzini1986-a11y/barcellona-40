// C-17 (contratto §3.5, §3.9, §9.3 P12): parità completa di testoProgHtml(infoProg(…)) — cioè la riga della
// progressione che mostra la Scheda (P11) — con statoProgTxt della 1.0 congelata, letto dall'oro di P03
// (tests/dominio/oro/progressioni.json, scenari A/B/C/R, w = 1…6). Il Contesto del giro «al boot» viene dal Contesto
// vivo di app/ con l'orologio dell'oro, come nell'app.
import { describe, expect, it } from 'vitest';
import type { Sessione, Suggerimento } from '../../src/types.ts';
import { infoProg } from '../../src/dominio/progressioni.ts';
import { testoProgHtml } from '../../src/ui/formato.ts';
import { creaContestoVivo } from '../../src/app/contesto-vivo.ts';
import { creaOrologioFinto } from '../fabbrica/orologio-finto.ts';
import { contestoA, dominioSu, leggiOro } from '../dominio/aiuti.ts';

interface OroProg {
  commit: string;
  fixture: Record<string, Sessione[]>;
  casi: {
    scenario: string; ora: string; settimanaBoot: number;
    testi: { exId: string; w: number; statoProgTxt: string; suggerimento: Suggerimento }[];
  }[];
}
const oro = leggiOro<OroProg>('progressioni');

describe('C-17: testoProgHtml(infoProg) = statoProgTxt della 1.0', () => {
  it('l\'oro è della 1.0 congelata e non è vuoto', () => {
    expect(oro.commit).toBe('8bb76de');
    expect(oro.casi.length).toBe(4);
    const conTesto = oro.casi.flatMap((c) => c.testi).filter((x) => x.statoProgTxt !== '');
    expect(conTesto.length).toBeGreaterThan(10);
    expect(conTesto.some((x) => x.statoProgTxt.includes('<b>'))).toBe(true);
    expect(conTesto.some((x) => x.statoProgTxt.includes('target invariato'))).toBe(true);
    expect(conTesto.some((x) => x.statoProgTxt.includes('si parte dal carico base'))).toBe(true);
  });

  describe.each(oro.casi)('scenario $scenario', (c) => {
    const d = dominioSu(oro.fixture[c.scenario] ?? []);
    it('ogni esercizio, ogni settimana', () => {
      for (const x of c.testi) {
        const ctx = contestoA(d, c.ora, x.w);
        expect(testoProgHtml(infoProg(d, ctx, x.exId)), c.scenario + ' ' + x.exId + ' w' + String(x.w)).toBe(x.statoProgTxt);
      }
    });
    it('col Contesto vivo all\'ora dell\'oro: settimana del boot della 1.0 e stesso testo', () => {
      const o = creaOrologioFinto(c.ora);
      const cv = creaContestoVivo({ dominio: d, adesso: o.ora, inCorso: () => null, pianifica: o.pianifica, annulla: o.annulla, suCambio: () => undefined });
      const ctx = cv.contesto();
      expect(ctx.settimana).toBe(c.settimanaBoot);
      for (const x of c.testi.filter((t) => t.w === ctx.settimana)) {
        expect(testoProgHtml(infoProg(d, ctx, x.exId)), x.exId).toBe(x.statoProgTxt);
      }
    });
  });
});
