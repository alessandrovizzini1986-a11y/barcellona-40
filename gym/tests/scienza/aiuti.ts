// Aiuti dei test di scienza (P04): universo della 1.0 (S1, S2), dominio su sedute date, Contesto, sedute complete.
// Solo dati SINTETICI (tests/fabbrica/sintetico.ts).
import type { Catalogo, Contesto, DatoRT, Dominio, EsercizioPiatto, SchedaDef, Serie, Sessione } from '../../src/types.ts';
import { FIG, GUIDA, catalogo, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { soloCarico } from '../../src/dominio/target.ts';
import { S, ordina, seduta } from '../fabbrica/sintetico.ts';

export function scheda(id: number, cat: Catalogo = catalogo): SchedaDef {
  const sc = cat.schedaPerId(id);
  if (!sc) throw new Error('manca la scheda ' + String(id));
  return sc;
}

/** Solo S1 e S2: i casi restano veri quando arriva una Scheda 3 (C-12). */
export const catalogoV1: Catalogo = creaCatalogo([scheda(1), scheda(2)], FIG, GUIDA);

export function dominioSu(sessioni: readonly Sessione[], cat: Catalogo = catalogoV1): Dominio {
  const ordinate = ordina(sessioni);
  return creaDominio(cat, () => ordinate);
}

export const ms = (ora: string): number => new Date(ora).getTime();

/** Contesto del calendario a quell'ora; con `w` la settimana è forzata. */
export function contestoA(d: Dominio, ora: string, w?: number): Contesto {
  const c = calcolaContesto(d, ms(ora), null);
  return w === undefined ? c : { ...c, settimana: w, schedaSettimana: d.schedaSettimana(w, c.scheda) };
}

export function piatto(d: Dominio, id: string, w = 1): EsercizioPiatto {
  const e = d.cat.defById(id);
  if (!e) throw new Error('manca l\'esercizio ' + id);
  return d.appiattisci(e, w);
}

/** Una seduta con TUTTE le serie del target della settimana fatte (MAX → 8 rip, fascia → minimo); RT: target in 400 s. */
export function sedutaCompleta(d: Dominio, idScheda: number, giorno: string, w: number, data: string,
  extra: Partial<Sessione> = {}): Sessione {
  const sc = scheda(idScheda, d.cat);
  const g = d.schedaSettimana(w, sc).giorni.find((x) => x.id === giorno);
  if (!g) throw new Error('manca il giorno ' + giorno);
  const esercizi: Record<string, Serie[]> = {};
  const rt: Record<string, DatoRT> = {};
  for (const e of g.esercizi) {
    const def = d.cat.defById(e.id);
    if (def?.tipo === 'rt') { rt[e.id] = { reps: d.targetRT(w, def), sec: 400, start: null }; continue; }
    esercizi[e.id] = soloCarico(e.target).map((t) => S(t.kg, t.max ? 8 : t.rip));
  }
  const s = seduta({ data, settimana: w, giorno, scheda: idScheda, esercizi, seme: data + giorno });
  if (Object.keys(rt).length) s.rt = rt;
  return { ...s, ...extra };
}
