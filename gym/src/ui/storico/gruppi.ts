/* Gruppi muscolari · ultime 4 settimane (contratto §3.12; INV-171, INV-172; r.3138–3176): barre del volume per gruppo
   e radar «Equilibrio». Puro: stessa stringa della 1.0 (il radar è radarSVG di P07). Nella vista stanno sotto la mappa
   muscolare e i landmark (bp-3 §9.6: mappa → landmark → barre → radar). */
import type { Contesto, Dominio, EpochMs, IdGruppo } from '../../types.ts';
import { COSTANTI } from '../../costanti.ts';
import { tuttiEs } from '../../dominio/esercizi.ts';
import { GRUPPI, gruppoDi, volumeGruppi } from '../../dominio/metriche.ts';
import { radarSVG } from '../componenti/grafici.ts';

const CHIAVI = Object.keys(GRUPPI) as IdGruppo[];

/** Il contenuto di #gruppiBox della 1.0: barre ordinate dal volume più alto, poi il radar; oppure la card vuota. */
export function volumeGruppiHtml(d: Dominio, ctx: Contesto, adesso: EpochMs): string {
  const g28 = volumeGruppi(d, COSTANTI.volumeGruppiGiorni, adesso);
  const tot = CHIAVI.reduce((v, k) => v + g28[k].vol, 0);
  if (!tot) {
    return '<div class="card"><div class="empty" style="padding:26px"><span class="big">🫀</span>Ancora nessun volume nelle ultime 4 settimane.</div></div>';
  }
  const max = Math.max(...CHIAVI.map((k) => g28[k].vol));
  const barre = CHIAVI.filter((k) => g28[k].vol > 0).sort((a, b) => g28[b].vol - g28[a].vol).map((k) => {
    const v = g28[k].vol, pc = Math.round((v / tot) * 100);
    return '<div class="gbar" style="--gc:var(' + GRUPPI[k].colore + ')">' +
      '<div class="t"><b>' + GRUPPI[k].nome + '</b><span>' + Math.round(v).toLocaleString('it-IT') + ' kg · ' + String(g28[k].serie) +
      ' serie · ' + String(pc) + '%</span></div>' +
      '<div class="track"><i style="width:' + String(Math.max(3, Math.round((v / max) * 100))) + '%"></i></div></div>';
  }).join('');
  // gruppo più trascurato fra quelli che la scheda allena (r.3172)
  const es = tuttiEs(d, ctx);
  const attivi = CHIAVI.filter((k) => es.some((e) => gruppoDi(e) === k));
  const valori = Object.fromEntries(CHIAVI.map((k) => [k, g28[k].vol])) as Record<IdGruppo, number>;
  return '<div class="card"><div class="eyebrow">Volume · ultime 4 settimane</div><div class="gbars">' + barre + '</div></div>' +
    '<div class="card"><div class="eyebrow">Equilibrio</div>' + radarSVG(valori, attivi) + '</div>';
}
