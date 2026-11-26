/* Orologio iniettabile finto (bp-2 §15.1): ora(), pianifica(), annulla() con una coda ordinata di timeout, avanza(ms).
   Le funzioni sono proprietà (non metodi): si possono passare staccate, come { ora, pianifica, annulla }. */
import type { EpochMs } from '../../src/types.ts';

export interface OrologioFinto {
  ora: () => EpochMs;
  /** Come setTimeout: restituisce un identificativo > 0. Un ritardo negativo vale 0. */
  pianifica: (f: () => void, ms: number) => number;
  annulla: (h: number) => void;
  /** Fa scorrere il tempo di ms: esegue in ordine (scadenza, poi inserimento) i timeout che cadono entro, compresi
   *  quelli pianificati durante l'avanzamento; ora() vale la scadenza di ciascuno mentre gira. */
  avanza: (ms: number) => void;
  /** Salta a un istante senza eseguire nulla (orologio di sistema cambiato). */
  imposta: (t: EpochMs) => void;
  /** Timeout in attesa. */
  pendenti: () => number;
}

export function creaOrologioFinto(inizio: EpochMs | string = '2026-11-20T18:00:00'): OrologioFinto {
  let adesso = typeof inizio === 'string' ? new Date(inizio).getTime() : inizio;
  let prossimoId = 1;
  const coda: { id: number; quando: EpochMs; f: () => void }[] = [];
  const prossimo = (limite: EpochMs): number => {
    let k = -1;
    coda.forEach((t, i) => {
      const migliore = coda[k];
      if (t.quando <= limite && (migliore === undefined || t.quando < migliore.quando)) k = i;
    });
    return k;
  };
  return {
    ora: () => adesso,
    pianifica: (f, ms) => {
      const id = prossimoId++;
      coda.push({ id, quando: adesso + Math.max(0, ms), f });
      return id;
    },
    annulla: (h) => {
      const i = coda.findIndex((t) => t.id === h);
      if (i >= 0) coda.splice(i, 1);
    },
    avanza: (ms) => {
      const fine = adesso + ms;
      for (let k = prossimo(fine); k >= 0; k = prossimo(fine)) {
        const [t] = coda.splice(k, 1);
        if (!t) break;
        adesso = Math.max(adesso, t.quando);
        t.f();
      }
      adesso = Math.max(adesso, fine);
    },
    imposta: (t) => { adesso = t; },
    pendenti: () => coda.length,
  };
}
