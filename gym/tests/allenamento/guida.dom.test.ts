// «Una serie alla volta» nel DOM: ciò che la guida tiene per sé fra un disegno e l'altro. L'esercizio dell'ultima serie
// fatta nel tempo (per «Quante ne avevi ancora?» quando si riprende in fondo un esercizio saltato) e «Chiudi e salva»
// che chiude la guida anche se un'altra seduta risulta in corso. happy-dom; servizi finti attorno al dominio vero.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { creaGuida, type Guida } from '../../src/ui/allenamento/guida.ts';
import { S, aperta, banco, ms, scheda, tutteFatte, type Banco } from './aiuti.ts';

const ORA = '2026-12-28T18:00:00', LP = 'vertical-leg-press', PD = 'push-down-mono';
const lp = (n: number) => Array.from({ length: n }, () => S(150, 6));

beforeEach(() => { document.body.innerHTML = '<div id="sheetHost"></div>'; localStorage.clear(); });
afterEach(() => { document.body.innerHTML = ''; });

function apri(b: Banco): Guida {
  const g = creaGuida(b.s, { doc: document, win: window, blocco: () => undefined });
  g.apri();
  return g;
}
const stato = (): string | undefined => document.querySelector<HTMLElement>('#guidaHost .guida')?.dataset['stato'];
const tocca = (azione: string, extra = ''): void => {
  const el = document.querySelector<HTMLElement>('#guidaHost [data-a="' + azione + '"]' + extra);
  if (!el) throw new Error('manca ' + azione);
  el.click();
};
const domanda = (): string => document.querySelector('#guidaHost .gd-rir p')?.textContent ?? '';

describe('«Quante ne avevi ancora?» alla fine: l\'esercizio finito per ultimo nel tempo', () => {
  it('leg press saltata, ripresa in fondo e finita nella guida: la domanda è la sua, col nome, e la risposta va a lei', async () => {
    const tutti = tutteFatte(banco({ cat: catalogo, ora: ORA, giorno: 'A' }).dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'A', sessioni: [aperta({
      data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 6, inizio: ms(ORA), id: 'oggi', rir: { [PD]: 2 },
      esercizi: { ...tutti, [LP]: [...lp(4), S(150, 6, false)] },
    })] });
    const g = apri(b);
    expect(stato()).toBe('serie');
    tocca('gd-fatta');                                               // l'ultima serie della leg press: giorno completo
    await Promise.all(b.promesse);
    expect(stato()).toBe('fine');
    expect(domanda()).toBe('Quante ne avevi ancora?Vertical leg press · 0 = cedimento');
    expect(document.querySelectorAll('#guidaHost .gd-rir [aria-pressed="true"]')).toHaveLength(0);   // non il 2 del push-down
    tocca('gd-rir', '[data-v="1"]');
    expect(b.stato.sessioni[0]?.rir).toEqual({ [PD]: 2, [LP]: 1 });
    g.chiudi();
  });

  it('un esercizio finito, quello dopo lasciato a metà e saltato: alla fine non si richiede di quello finito prima', async () => {
    const HYPER = 'hyperextension', REM = 'rematore-bilanciere';
    const tutti = tutteFatte(banco({ cat: catalogo, ora: ORA, giorno: 'A' }).dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'A', sessioni: [aperta({
      data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 6, inizio: ms(ORA), id: 'oggi', saltati: { [PD]: true },
      esercizi: { ...tutti, [HYPER]: [...(tutti[HYPER] ?? []).slice(0, -1), S(20, 12, false)], [REM]: [S(50, 8, false)], [PD]: [] },
    })] });
    const g = apri(b);
    tocca('gd-fatta');                                               // l'ultima serie dell'hyperextension: finito, parte il recupero
    await Promise.all(b.promesse);
    expect(domanda()).toContain('Quante ne avevi ancora?');
    b.timer.t = null;                                                // recupero passato
    g.aggiorna();
    tocca('gd-fatta');                                               // una serie del rematore, poi lo si salta
    await Promise.all(b.promesse);
    b.timer.t = null;
    g.aggiorna();
    tocca('gd-salta');
    await Promise.all(b.promesse);
    expect(stato()).toBe('fine');
    expect(domanda()).toBe('');                                      // l'ultima serie fatta era del rematore, che non è finito
    g.chiudi();
  });

  it('riaperta più tardi, la guida non sa più chi è finito per ultimo: vale la posizione, e il nome lo dice', () => {
    const tutti = tutteFatte(banco({ cat: catalogo, ora: ORA, giorno: 'A' }).dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'A', sessioni: [aperta({
      data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 6, inizio: ms(ORA), id: 'oggi', esercizi: tutti,
    })] });
    const g = apri(b);
    expect(stato()).toBe('fine');
    expect(domanda()).toBe('Quante ne avevi ancora?Push down monobraccio al cavo · 0 = cedimento');
    g.chiudi();
  });
});

describe('«Chiudi e salva»', () => {
  it('chiude la guida anche se un\'altra seduta di oggi risulta in corso (un «Inizia» dato per sbaglio a un altro giorno)', async () => {
    const tutti = tutteFatte(banco({ cat: catalogo, ora: ORA, giorno: 'A' }).dominio, catalogo.schedaPerId(3) ?? scheda(2), 6, 'A');
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'A', sessioni: [
      aperta({ data: '2026-12-28', giorno: 'B', scheda: 3, settimana: 6, inizio: ms(ORA) - 60_000, id: 'per-sbaglio', esercizi: {} }),
      aperta({ data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 6, inizio: ms(ORA), id: 'oggi', esercizi: tutti }),
    ] });
    const g = apri(b);
    expect(stato()).toBe('fine');
    tocca('gd-chiudi');
    await Promise.all(b.promesse);
    await Promise.resolve();
    expect(b.stato.sessioni.find((x) => x.id === 'oggi')?.chiusa).toBe(true);
    expect(b.s.allenamento.sedutaInCorso()?.id).toBe('per-sbaglio');   // l'altra c'è ancora
    expect(g.aperta()).toBe(false);
    expect(document.getElementById('guidaHost')).toBeNull();
  });

  it('resta aperta se la seduta non si è chiusa (nessuna serie fatta)', async () => {
    const saltati = Object.fromEntries((catalogo.schedaPerId(3)?.giorni[0]?.esercizi ?? []).map((e) => [e.id, true]));
    const b = banco({ cat: catalogo, ora: ORA, giorno: 'A', sessioni: [
      aperta({ data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 6, inizio: ms(ORA), id: 'oggi', esercizi: {}, saltati }),
    ] });
    const g = apri(b);
    expect(stato()).toBe('fine');
    tocca('gd-chiudi');
    await Promise.all(b.promesse);
    await Promise.resolve();
    expect(b.stato.sessioni[0]?.chiusa).toBe(false);
    expect(g.aperta()).toBe(true);
    g.chiudi();
  });
});
