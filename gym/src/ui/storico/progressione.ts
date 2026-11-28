/* Grafico «Progressione» (contratto §3.12; INV-173; r.3125–3128, r.3179–3216): per seduta chiusa il miglior carico
   (o le migliori ripetizioni per gli esercizi a corpo libero, `corpo`); menu con tuttiEs() e scelta tenuta in
   StatoUi.graficoEx fra un disegno e l'altro. Puro: il disegno SVG è disegnaGrafico di P07. */
import type { DataISO, Dominio, EsercizioPiatto } from '../../types.ts';
import { esc } from '../dom.ts';
import { fmtData } from '../formato.ts';
import { testo } from '../testi.ts';

export interface PuntiProgressione { readonly punti: readonly { x: DataISO; y: number }[]; readonly corpo: boolean }

/** seriePerEsercizio(exId, 0) di r.3179–3189: le sedute chiuse con almeno una serie fatta con kg (o reps se `corpo`). */
export function puntiProgressione(d: Dominio, exId: string): PuntiProgressione {
  const corpo = !!d.cat.defById(exId)?.corpo;
  const punti: { x: DataISO; y: number }[] = [];
  for (const s of d.sessioni()) {
    if (!s.chiusa) continue;
    const arr = (s.esercizi[exId] ?? []).filter((x) => x.fatta && (corpo ? x.reps != null : x.kg != null));
    if (!arr.length) continue;
    punti.push({ x: s.data, y: Math.max(...arr.map((x) => (corpo ? x.reps || 0 : x.kg ?? 0))) });
  }
  return { punti, corpo };
}

/** #chartHint (r.3213–3215): «Carico migliore per sessione · +d kg da gg/mm/aa»; '' con meno di 2 punti. */
export function suggerimentoGrafico(p: PuntiProgressione): string {
  const primo = p.punti[0], ultimo = p.punti[p.punti.length - 1];
  if (p.punti.length < 2 || !primo || !ultimo) return '';
  const dd = +(ultimo.y - primo.y).toFixed(2);
  return testo(p.corpo ? 'grafico.suggerimentoRip' : 'grafico.suggerimentoCarico') + (dd > 0 ? '+' : '') + String(dd) +
    (p.corpo ? ' rip' : ' kg') + ' da ' + fmtData(primo.x);
}

/** L'esercizio da mostrare: quello scelto se c'è ancora nel menu, altrimenti il primo (come il <select> della 1.0). */
export function sceltaGrafico(es: readonly EsercizioPiatto[], scelto: string | null): string | null {
  return es.some((e) => e.id === scelto) ? scelto : es[0]?.id ?? null;
}

/** Le <option> di #chartEx (r.3126). */
export function opzioniGrafico(es: readonly EsercizioPiatto[]): string {
  return es.map((e) => '<option value="' + esc(e.id) + '">' + esc(e.nome) + '</option>').join('');
}
