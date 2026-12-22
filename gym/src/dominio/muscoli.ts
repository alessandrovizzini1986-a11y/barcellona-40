/* Muscoli, contributi esercizio → muscoli e serie settimanali per la mappa (contratto §3.6, bp-3 §9.1–9.3, C-12).
   Puro. I contributi sono una convenzione dell'app da verificare col trainer (MAPPA_VERIFICATA = false):
   primario = 1, secondario = 0,5. Si contano solo s.esercizi: la rampa (s.rampa) resta fuori per costruzione. */
import type {
  ContributoMostrato, DataISO, Dominio, Fascia, FinestraMappa, IdMuscolo, Muscolo, RisultatoMappa, Sessione, VoceMuscolo,
} from '../types.ts';
import { aggiungiGiorni } from '../catalogo/calendario.ts';
import { congela } from '../catalogo/catalogo.ts';
import contributiJson from '../data/contributi.json';
import { chiuseConSerie, statSessione } from './metriche.ts';

/** bp-3 §9.1: 18 muscoli, nell'ordine della tabella. */
export const MUSCOLI: readonly Muscolo[] = congela([
  { id: 'quadricipiti', nome: 'Quadricipiti', gruppo: 'gambe', viste: ['davanti'] },
  { id: 'adduttori', nome: 'Adduttori', gruppo: 'gambe', viste: ['davanti'] },
  { id: 'glutei', nome: 'Glutei', gruppo: 'gambe', viste: ['dietro'] },
  { id: 'femorali', nome: 'Femorali', gruppo: 'gambe', viste: ['dietro'] },
  { id: 'polpacci', nome: 'Polpacci', gruppo: 'gambe', viste: ['dietro'] },
  { id: 'trapezio', nome: 'Trapezio', gruppo: 'dorso', viste: ['davanti', 'dietro'] },
  { id: 'dorso-alto', nome: 'Dorso alto (romboidi)', gruppo: 'dorso', viste: ['dietro'] },
  { id: 'dorsali', nome: 'Dorsali', gruppo: 'dorso', viste: ['dietro'] },
  { id: 'lombari', nome: 'Lombari', gruppo: 'dorso', viste: ['dietro'] },
  { id: 'pettorali', nome: 'Pettorali', gruppo: 'petto', viste: ['davanti'] },
  { id: 'deltoidi-ant', nome: 'Deltoidi anteriori', gruppo: 'spalle', viste: ['davanti'] },
  { id: 'deltoidi-lat', nome: 'Deltoidi laterali', gruppo: 'spalle', viste: ['davanti', 'dietro'] },
  { id: 'deltoidi-post', nome: 'Deltoidi posteriori', gruppo: 'spalle', viste: ['dietro'] },
  { id: 'bicipiti', nome: 'Bicipiti', gruppo: 'braccia', viste: ['davanti'] },
  { id: 'tricipiti', nome: 'Tricipiti', gruppo: 'braccia', viste: ['dietro'] },
  { id: 'avambracci', nome: 'Avambracci', gruppo: 'braccia', viste: ['davanti', 'dietro'] },
  { id: 'addominali', nome: 'Addominali', gruppo: 'core', viste: ['davanti'] },
  { id: 'obliqui', nome: 'Obliqui', gruppo: 'core', viste: ['davanti'] },
]);

type Contributi = Readonly<Record<string, Readonly<Partial<Record<IdMuscolo, 1 | 0.5>>>>>;

/** C-12: da data/contributi.json (i 30 id di S1 e S2, bp-3 §9.2). Il cast è lecito perché tests/scienza/muscoli.test.ts
 *  controlla ogni chiave e ogni peso del file. Una scheda nuova aggiunge qui i suoi esercizi (procedura §7.6). */
export const CONTRIBUTI: Contributi = congela(contributiJson as unknown as Contributi);

/** Finché il trainer non approva i contributi, la mappa porta il badge «da verificare». */
export const MAPPA_VERIFICATA = false;

/** bp-3 §9.3: 0 · meno di 5 · da 5 a meno di 10 · 10 e oltre (sul valore esatto: 9,5 → 2). */
export function fasciaDi(serie: number): Fascia {
  return serie <= 0 ? 0 : serie < 5 ? 1 : serie < 10 ? 2 : 3;
}

/** I contributi di un esercizio, o null se non ne ha (esercizio di una scheda nuova). */
export function contributiDi(exId: string): Readonly<Partial<Record<IdMuscolo, 1 | 0.5>>> | null {
  return Object.hasOwn(CONTRIBUTI, exId) ? CONTRIBUTI[exId] ?? null : null;
}

/** Il primo muscolo con peso 1 (il primario), o null. */
export function primario(exId: string): IdMuscolo | null {
  const c = contributiDi(exId);
  if (!c) return null;
  return MUSCOLI.find((m) => c[m.id] === 1)?.id ?? null;
}

/** bp-3 §9.3 regole 1–4: sedute chiuse con serie più la seduta in corso, con data nella finestra; per esercizio
 *  n = serie fatte, ogni muscolo riceve n × peso ('media4': tutto diviso 4); RT e id senza contributi in `esclusi`. */
export function serieSettimanali(d: Dominio, rif: DataISO, finestra: FinestraMappa, inCorso: Sessione | null): RisultatoMappa {
  const dal = aggiungiGiorni(rif, finestra === '7g' ? -6 : -27), al = rif;
  const div = finestra === '7g' ? 1 : 4;
  const sedute = chiuseConSerie(d);
  if (inCorso && !inCorso.chiusa && statSessione(inCorso).serie > 0 && !sedute.some((s) => s.id === inCorso.id)) sedute.push(inCorso);
  const considerate = sedute.filter((s) => s.data >= dal && s.data <= al);

  const nomeDi = (exId: string): string => d.cat.defById(exId)?.n ?? exId;
  /** muscolo → exId → serie fatte (in ordine di prima apparizione). */
  const conti = new Map<IdMuscolo, Map<string, number>>();
  const esclusi = new Map<string, RisultatoMappa['esclusi'][number]>();
  const escludi = (exId: string, motivo: 'rt' | 'senza-mappa'): void => {
    if (!esclusi.has(exId)) esclusi.set(exId, { exId, nome: nomeDi(exId), motivo });
  };
  for (const s of considerate) {
    for (const [exId, arr] of Object.entries(s.esercizi)) {
      // side plank: 3 serie per lato sono 3 serie, non 6
      const n = arr.filter((x) => x.fatta).length * (d.cat.defById(exId)?.lati ? 0.5 : 1);
      if (!n) continue;
      if (d.cat.defById(exId)?.tipo === 'rt') { escludi(exId, 'rt'); continue; }
      const c = contributiDi(exId);
      if (!c) { escludi(exId, 'senza-mappa'); continue; }
      for (const m of MUSCOLI) {
        if (!c[m.id]) continue;
        let perEs = conti.get(m.id);
        if (!perEs) conti.set(m.id, (perEs = new Map<string, number>()));
        perEs.set(exId, (perEs.get(exId) ?? 0) + n);
      }
    }
    // regola 3: le serie libere degli RT non sono registrate, quindi non si stimano
    for (const [exId, dato] of Object.entries(s.rt ?? {})) {
      if ((dato?.sec || dato?.reps) && d.cat.defById(exId)?.tipo === 'rt') escludi(exId, 'rt');
    }
  }

  const voci = {} as Record<IdMuscolo, VoceMuscolo>;
  for (const m of MUSCOLI) {
    const da: ContributoMostrato[] = [];
    for (const [exId, n] of conti.get(m.id) ?? []) {
      const peso = contributiDi(exId)?.[m.id];
      if (peso) da.push({ exId, nome: nomeDi(exId), serie: n / div, peso });
    }
    // i contributi più grandi prima; a parità resta l'ordine di apparizione (sort stabile)
    da.sort((a, b) => b.serie * b.peso - a.serie * a.peso);
    const serie = da.reduce((t, x) => t + x.serie * x.peso, 0);
    voci[m.id] = { id: m.id, serie, fascia: fasciaDi(serie), da };
  }
  return { voci, esclusi: [...esclusi.values()], sedute: considerate.length, dal, al, finestra };
}
