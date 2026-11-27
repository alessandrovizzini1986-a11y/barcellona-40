// Oro dell'E2E E-PQ-04 (bp-5 §9.8: «valore atteso dal dominio»; INV-204, INV-206). Gli E2E non possono eseguire il
// dominio (il catalogo passa da import.meta.glob di Vite): i valori attesi stanno in tests/privacy/oro/ripristino-e2e.json
// e questo test li ricalcola con il dominio vero sulla stessa fixture. Dati solo sintetici.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogo } from '../../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../../src/dominio/contesto.ts';
import { creaDominio } from '../../../src/dominio/dominio.ts';
import { giornoAlBoot, giornoSuggerito } from '../../../src/dominio/giorno.ts';
import { valoreMostrato } from '../../../src/dominio/prossima.ts';
import type { Contesto, Dominio, Sessione } from '../../../src/types.ts';
import { S, seduta } from '../../fabbrica/sintetico.ts';

interface Oro {
  ora: string; scheda: number; giorno: string; esercizio: string;
  sedute: { id: string; data: string; settimana: number; serie: [number, number][] }[];
  atteso: { kgPrima: number; kgDopo: number; giornoDopo: string; primoDelGiornoDopo: string };
}

const oro = JSON.parse(readFileSync(new URL('../oro/ripristino-e2e.json', import.meta.url), 'utf8')) as Oro;

/** La stessa costruzione di archivio() in e2e/privacy/ripristino.spec.ts. */
const sedute = (): Sessione[] => oro.sedute.map((x) => seduta({ id: x.id, data: x.data, settimana: x.settimana, giorno: oro.giorno,
  scheda: oro.scheda, esercizi: { [oro.esercizio]: x.serie.map(([kg, reps]) => S(kg, reps)) } }));

/** Il kg sul bottone della prima serie senza una seduta di oggi: valoreMostrato con il target del giorno (INV-078). */
function kgMostrato(d: Dominio, ctx: Contesto): number | null {
  const ex = ctx.schedaSettimana.giorni.find((g) => g.id === oro.giorno)?.esercizi.find((e) => e.id === oro.esercizio);
  const v = valoreMostrato(undefined, ex?.target[0], null, 'kg');
  expect(v.origine).toBe('target');
  return v.valore;
}

describe('oro di E-PQ-04', () => {
  const adesso = new Date(oro.ora).getTime();

  it('prima del ripristino (telefono vuoto): giorno di partenza e carico di partenza', () => {
    const d = creaDominio(catalogo, () => []);
    const ctx = calcolaContesto(d, adesso, null);
    expect(ctx.scheda.id).toBe(oro.scheda);
    expect(giornoAlBoot(d, ctx)).toBe(oro.giorno);
    expect(kgMostrato(d, ctx)).toBe(oro.atteso.kgPrima);
  });

  it('dopo il ripristino: carico ricalcolato sulle sedute (INV-206) e giorno consigliato (INV-204)', () => {
    const tutte = sedute();
    const d = creaDominio(catalogo, () => tutte);
    const ctx = calcolaContesto(d, adesso, null);
    expect(kgMostrato(d, ctx)).toBe(oro.atteso.kgDopo);
    expect(oro.atteso.kgDopo).not.toBe(oro.atteso.kgPrima);
    const dopo = giornoSuggerito(d, ctx);
    expect(dopo).toBe(oro.atteso.giornoDopo);
    expect(ctx.schedaSettimana.giorni.find((g) => g.id === dopo)?.esercizi[0]?.id).toBe(oro.atteso.primoDelGiornoDopo);
    // il primo esercizio del giorno consigliato non è nel giorno della fixture: l'E2E vede davvero il cambio di giorno
    expect(ctx.schedaSettimana.giorni.find((g) => g.id === oro.giorno)?.esercizi.some((e) => e.id === oro.atteso.primoDelGiornoDopo)).toBe(false);
  });
});
