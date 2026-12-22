/* Spunta di una serie come lista di effetti (contratto §3.5, inventario §8.8, INV-089…098, r.2431–2502).
   Puro: la UI (P08, applicaEffetti) li applica in ordine. Testi verbatim dell'inventario §24, numeri col punto
   (INV-047). Una sola vibrazione per spunta, la più importante (INV-095, D-08). */
import type { Contesto, Dominio, EffettoSpunta, EpochMs, FirmaAptica, IngressoSpunta } from '../types.ts';
import { COSTANTI } from '../costanti.ts';
import { esercizioFinito, giornoCompleto, saltato } from './giorno.ts';
import { ultimaSerie } from './record.ts';

/** fmtOra della 1.0 (r.1059). */
const oraTxt = (ms: EpochMs): string => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

const PRIORITA: readonly FirmaAptica[] = ['sessione', 'pr', 'esercizio', 'serie'];

/** INV-095: si tiene la firma più importante; le altre vibrazioni spariscono e le altre feste restano senza firma. */
function unaVibrazione(effetti: readonly EffettoSpunta[]): EffettoSpunta[] {
  const firme = effetti.flatMap((e) => (e.tipo === 'vibra' ? [e.firma] : e.tipo === 'festa' && e.firma ? [e.firma] : []));
  const scelta = PRIORITA.find((f) => firme.includes(f)) ?? firme[0];
  let tenuta = false;
  return effetti.flatMap((e): EffettoSpunta[] => {
    if (e.tipo === 'vibra' || (e.tipo === 'festa' && e.firma)) {
      if (!tenuta && e.firma === scelta) {
        tenuta = true;
        return [e];
      }
      return e.tipo === 'vibra' ? [] : [{ ...e, firma: null }];
    }
    return [e];
  });
}

/** r.2444–2498. `x.sessione` è la seduta DOPO la mutazione (serie i fatta). */
export function esitoSpunta(d: Dominio, ctx: Contesto, x: IngressoSpunta): EffettoSpunta[] {
  const { ex, i, sessione: s } = x;
  const nome = ex.nome;
  const out: EffettoSpunta[] = [];
  if (x.inizioEraVuoto) {                                         // ORA DI INIZIO automatica (INV-090)
    out.push({ tipo: 'toast', testo: 'Sessione iniziata alle ' + oraTxt(s.inizio ?? x.adesso) + ' ⏱️', stile: 'good' });
    if (x.geoConsenso && !x.luogoNoto) out.push({ tipo: 'gps' });
  }
  const tg = ex.target[i];
  const tgMax = !!tg && !('rt' in tg) && tg.max;
  const prPrima = d.record().recordCarico(ex.id, s.id);
  let celebrato = false;
  // 1. RECORD DI CARICO (INV-091)
  if (prPrima !== null && x.kg !== null && x.kg > prPrima) {
    out.push({ tipo: 'festa', icona: '🏆', testo: 'RECORD · ' + nome + ' ' + String(x.kg) + ' kg', firma: 'pr', n: COSTANTI.coriandoli.record });
    out.push({ tipo: 'toast', testo: '🏆 Nuovo record: ' + String(x.kg) + ' kg (+' + String(+(x.kg - prPrima).toFixed(1)) + ') su ' + nome, stile: 'pr' });
    celebrato = true;
  } else {
    // 2. progresso sulla stessa serie rispetto alla volta prima (INV-092)
    const u = ultimaSerie(d, ex.id, i);
    if (u && u.kg !== null && x.kg !== null && x.kg > u.kg) {
      out.push({ tipo: 'vibra', firma: 'pr' });
      out.push({ tipo: 'toast', testo: '💥 +' + String(+(x.kg - u.kg).toFixed(1)) + ' kg su ' + nome + ' rispetto all\'ultima volta', stile: 'pr' });
      celebrato = true;
    }
  }
  // 2b. RECORD DI RIPETIZIONI su una serie a MAX (INV-093)
  if (!celebrato && tgMax && x.reps !== null && x.reps > 0) {
    const rr = d.record().recordRip(ex.id, s.id);
    if (rr !== null && x.reps > rr) {
      out.push({ tipo: 'festa', icona: '🏆', testo: 'RECORD · ' + nome + ' ' + String(x.reps) + ' RIP', firma: 'pr', n: COSTANTI.coriandoli.record });
      out.push({ tipo: 'toast', testo: '🏆 Nuovo massimale: ' + String(x.reps) + ' rip (+' + String(x.reps - rr) + ') su ' + nome, stile: 'pr' });
      celebrato = true;
    }
  }
  // 3. ESERCIZIO COMPLETATO / 4. ALLENAMENTO COMPLETO (INV-094; RT completo con sec > 0, INV-132)
  const exFinito = esercizioFinito(ex, s);
  const tuttoFatto = giornoCompleto(x.giorno, s);
  if (tuttoFatto) {
    out.push({ tipo: 'festa', icona: '🎉', testo: 'ALLENAMENTO COMPLETATO', firma: 'sessione', n: COSTANTI.coriandoli.completato });
    out.push({ tipo: 'toast', testo: '🎉 Tutte le serie fatte: chiudi la sessione e sei a posto', stile: 'goal' });
  } else if (exFinito) {
    out.push({ tipo: 'vibra', firma: 'esercizio' });
    if (!celebrato) out.push({ tipo: 'toast', testo: '✔ ' + nome + ' completato', stile: 'good' });
  } else if (!celebrato) out.push({ tipo: 'vibra', firma: 'serie' });
  // il cavallo arriva solo a fine esercizio; mai timer a giorno completo; il plank ha il suo recupero (INV-129)
  const partner = ex.ss ? x.giorno.esercizi.find((e) => e.ss === ex.ss && e.id !== ex.id && !saltato(s, e.id)) ?? null : null;
  const idxPartner = partner ? x.giorno.esercizi.findIndex((e) => e.id === partner.id) : -1;
  const timer = x.origine !== 'plank';
  if (ex.ssPos === 1 && partner && !tuttoFatto) {                 // INV-096
    out.push({ tipo: 'toast', testo: '⇄ Subito ' + partner.nome + ' · giro ' + String(i + 1) + ' di ' + String(ex.giri), stile: 'good' });
    if (x.focusAperto && idxPartner >= 0) out.push({ tipo: 'focusIdx', idx: idxPartner });
  } else if (ex.ssPos === 2 && ex.rec > 0 && !tuttoFatto) {        // INV-097
    if (timer) out.push({ tipo: 'timer', sec: ex.rec, label: 'Giro ' + String(i + 1) + ' fatto · recupero', cavallo: exFinito, timer: 'recupero' });
    if (x.focusAperto && partner && i + 1 < ex.giri && idxPartner >= 0) out.push({ tipo: 'focusIdx', idx: idxPartner });
  } else if ((ex.rec || ex.ssRec) > 0 && !tuttoFatto && timer) {    // INV-098; ssRec: il secondo del superset è saltato
    out.push({ tipo: 'timer', sec: ex.rec || ex.ssRec, label: nome, cavallo: exFinito, timer: 'recupero' });
  }
  return unaVibrazione(out);
}

/** MAX senza ripetizioni (INV-089, r.2436–2442): niente salvataggio, cassetto sul campo reps. */
export function esitoMaxSenzaReps(d: Dominio, exId: string, i: number): EffettoSpunta[] {
  const u = ultimaSerie(d, exId, i);
  return [
    { tipo: 'vibra', firma: 'annulla' },
    { tipo: 'chiediReps', exId, i },
    { tipo: 'toast', testo: 'Serie MAX: scrivi quante ripetizioni hai fatto' + (u && u.reps !== null ? ' (ultima volta ' + String(u.reps) + ')' : ''), stile: 'warn' },
  ];
}
