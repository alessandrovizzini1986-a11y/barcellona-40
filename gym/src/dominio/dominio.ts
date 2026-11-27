/* Facciata del dominio con le cache (contratto §3.5, bp-4 §5.4). Le sedute arrivano da `leggi` (lo stato vivo
   dell'Archivio): progressioni, record e memo leggono SOLO sedute chiuse, quindi si svuotano solo con invalida()
   (eventi `struttura` e `ricaricato`, §4.4). La ricostruzione è pigra, alla prima interrogazione successiva. */
import type { Catalogo, Dominio, EsercizioDef, EsercizioPiatto, IndiceRecord, SchedaPiatta, Sessione, TargetSerie } from '../types.ts';
import { costruisciIndice, creaProgressioni, type Progressioni } from './progressioni.ts';
import { costruisciRecord } from './record.ts';
import { calcolaPiatto, calcolaTargetSerie, haProg } from './target.ts';

function congelaGiorni(sc: SchedaPiatta): SchedaPiatta {
  for (const g of sc.giorni) {
    Object.freeze(g.esercizi);
    Object.freeze(g);
  }
  Object.freeze(sc.giorni);
  return Object.freeze(sc);
}

export function creaDominio(cat: Catalogo, leggi: () => readonly Sessione[]): Dominio {
  let rev = 0;
  let prog: Progressioni | null = null;
  let rec: IndiceRecord | null = null;
  /** Target che dipendono solo dal catalogo (né prog né RT): non si svuotano mai. */
  const statici = new Map<string, readonly TargetSerie[]>();
  const target = new Map<string, readonly TargetSerie[]>();
  const piatti = new Map<string, EsercizioPiatto>();
  const schede = new Map<string, SchedaPiatta>();
  const memo = new Map<string, unknown>();

  const progressioni = (): Progressioni => (prog ??= creaProgressioni(costruisciIndice(leggi(), cat), cat));

  const d: Dominio = {
    cat,
    get rev() { return rev; },
    sessioni: () => leggi(),
    invalida() {
      rev++;
      prog = null;
      rec = null;
      target.clear();
      piatti.clear();
      schede.clear();
      memo.clear();
    },
    targetSerie(e: EsercizioDef, w: number) {
      const k = e.id + '|' + String(w);
      const cache = e.tipo === 'rt' || haProg(e) ? target : statici;
      let t = cache.get(k);
      if (!t) {
        t = Object.freeze(calcolaTargetSerie(e, w, d).map((x) => Object.freeze(x)));
        cache.set(k, t);
      }
      return t;
    },
    appiattisci(e, w) {
      const k = e.id + '|' + String(w);
      let p = piatti.get(k);
      if (!p) {
        p = Object.freeze(calcolaPiatto(e, d.targetSerie(e, w), cat));
        piatti.set(k, p);
      }
      return p;
    },
    schedaSettimana(w, sc) {
      const k = String(sc.id) + '|' + String(w);
      let p = schede.get(k);
      if (!p) {
        // r.1585–1588
        p = congelaGiorni({ id: sc.id, giorni: sc.giorni.map((g) => ({ id: g.id, nome: g.nome, esercizi: g.esercizi.map((e) => d.appiattisci(e, w)) })) });
        schede.set(k, p);
      }
      return p;
    },
    statoProg: (e, w) => progressioni().statoProg(e, w),
    targetRT: (w, e) => progressioni().targetRT(w, e),
    record: () => (rec ??= costruisciRecord(d)),
    memoSeduta<T>(s: Sessione, chiave: string, calcola: () => T): T {
      if (!s.chiusa) return calcola();
      const k = s.id + '|' + chiave;
      if (memo.has(k)) return memo.get(k) as T;
      const v = calcola();
      memo.set(k, v);
      return v;
    },
  };
  return d;
}
