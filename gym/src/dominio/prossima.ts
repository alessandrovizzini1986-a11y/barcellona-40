/* Valori mostrati e prossima serie dal modello, non dal DOM (contratto §3.5, D-09, INV-078, INV-137, INV-138,
   bp-3 §8.3). La voce (fraseProssima) e la Focus Bar (testoProssima) leggono la STESSA prossima serie. */
import type {
  Campo, Contesto, Dominio, GiornoPiatto, ProssimaSerie, Serie, Sessione, TargetSerie, ValoreCella,
} from '../types.ts';
import { esercizioAttivo } from './giorno.ts';
import { ultimaSerie } from './record.ts';

/** INV-078 (r.2306–2309): kg = scritto → target → ultima volta → vuoto; reps = scritto → (MAX: vuoto) → target →
 *  ultima volta → vuoto. */
export function valoreMostrato(serie: Serie | undefined, tg: TargetSerie | undefined, ultima: Serie | null, campo: Campo): ValoreCella {
  const t = tg && !('rt' in tg) ? tg : null;
  if (campo === 'kg') {
    if (serie && serie.kg != null) return { valore: serie.kg, origine: 'scritto' };
    if (t && t.kg != null) return { valore: t.kg, origine: 'target' };
    if (ultima && ultima.kg != null) return { valore: ultima.kg, origine: 'ultima' };
    return { valore: null, origine: 'vuoto' };
  }
  if (serie && serie.reps != null) return { valore: serie.reps, origine: 'scritto' };
  if (t && t.max) return { valore: null, origine: 'vuoto' };
  if (t && t.rip != null) return { valore: t.rip, origine: 'target' };
  if (ultima && ultima.reps != null) return { valore: ultima.reps, origine: 'ultima' };
  return { valore: null, origine: 'vuoto' };
}

/** L'esercizio attivo (alternanza del superset), la sua prima serie non fatta, i valori che la riga mostra.
 *  null se non c'è un esercizio attivo o se è un RT (nella 1.0 la card RT non è mai «.active»: frase vuota). */
export function prossimaSerie(d: Dominio, ctx: Contesto, g: GiornoPiatto, s: Sessione | null): ProssimaSerie | null {
  const id = esercizioAttivo(g, s);
  const ex = g.esercizi.find((e) => e.id === id);
  if (!ex || ex.tipo === 'rt') return null;
  const arr = s?.esercizi[ex.id] ?? [];
  let idx = 0;
  while (arr[idx]?.fatta) idx++;
  const tg = ex.target[idx];
  const ultima = ultimaSerie(d, ex.id, idx);
  const kg = valoreMostrato(arr[idx], tg, ultima, 'kg').valore;
  return {
    exId: ex.id, nome: ex.nome, idx, nSerie: ex.serie,
    superset: ex.ss ? { giro: idx + 1, giri: ex.giri } : null,
    // con `corpo` la riga non ha il campo kg (r.2313): niente carico
    kg: ex.corpo ? null : kg,
    reps: valoreMostrato(arr[idx], tg, ultima, 'reps').valore,
    max: !!tg && !('rt' in tg) && tg.max,
    tipo: ex.tipo, assist: ex.assist, doppio: ex.doppio, corpo: ex.corpo, corpoBreve: ex.corpoBreve, ...(d.cat.defById(ex.id)?.lati ? { lati: true as const } : {}),
  };
}

/** «sinistro 2» per la serie i di un esercizio a lati alternati (serie pari = sinistro). */
export function nomeLato(i: number): string {
  return (i % 2 === 0 ? 'sinistro ' : 'destro ') + String(Math.floor(i / 2) + 1);
}

/** Testo nuovo della 2.0: virgola decimale (§5.2). */
const virgola = (n: number): string => String(n).replace('.', ',');

/** bp-3 §8.3: «Hack squat · S2/4 · 22,5+22,5 × 6», «Dip assistiti · S1/4 · assist. 35 × 6», «Chin up · S3/4 ·
 *  elastico × 4», «Plank · S2/3 · 35"», «Lat machine presa prona · S4/4 · 30 × max». */
export function testoProssima(p: ProssimaSerie): string {
  const testa = p.nome + ' · ' + (p.lati ? nomeLato(p.idx) : 'S' + String(p.idx + 1) + '/' + String(p.nSerie));
  let corpo: string;
  if (p.tipo === 'tempo') corpo = p.reps === null ? '' : virgola(p.reps) + '"';
  else {
    const carico = p.corpo ? p.corpoBreve || p.corpo
      : p.kg === null || (p.kg === 0 && !p.assist) ? ''
        : p.assist ? 'assist. ' + virgola(Math.abs(p.kg))
          : p.doppio && p.kg > 0 ? virgola(p.kg) + '+' + virgola(p.kg) : virgola(p.kg);
    const rip = p.max ? 'max' : p.reps === null ? '' : virgola(p.reps);
    corpo = carico && rip ? carico + ' × ' + rip : carico || (rip && !p.max ? rip + ' rip' : rip);
  }
  return corpo ? testa + ' · ' + corpo : testa;
}

/** r.2772 (INV-137): valore assoluto; 22.5 → «22 e mezzo», 11.25 → «11 virgola 25». */
export function numVoce(n: number): string {
  const x = String(Math.abs(n));
  return x.endsWith('.5') ? x.slice(0, -2) + ' e mezzo' : x.replace('.', ' virgola ');
}

/** r.2774–2786 (INV-138) sul modello: «Hack squat, serie 2, 22 e mezzo per lato, 6 ripetizioni»; '' senza prossima. */
export function fraseProssima(p: ProssimaSerie | null): string {
  if (!p) return '';
  let carico = '';
  if (p.kg !== null) {
    const n = p.kg;
    carico = p.assist ? 'assistenza ' + numVoce(n) : n > 0 ? numVoce(n) + (p.doppio ? ' per ' + p.doppio : ' chili') : '';
  }
  const rip = p.max ? 'al massimo' : p.reps !== null ? String(p.reps) + (p.tipo === 'tempo' ? ' secondi' : ' ripetizioni') : '';
  return p.nome + ', ' + (p.lati ? 'lato ' + nomeLato(p.idx) : 'serie ' + String(p.idx + 1)) + (carico ? ', ' + carico : '') + (rip ? ', ' + rip : '');
}
