// Oracolo della UI di base (contratto §7.3, pacchetto P07): interroga la 1.0 congelata con dati SINTETICI e scrive
//   tests/ui/oro/colori.json      colorEx per i 30 esercizi delle schede 1.0 più id sintetici (INV-085)
//   tests/ui/oro/componenti.json  ringSVG (INV-069), posaSVG e figuraSVG (INV-025), sparkSVG, disegnaGrafico e radar
//                                 dei gruppi (INV-162, 172, 173) sulle stesse fixture della fabbrica
// Uso: node gym/scripts/oracolo/oro-colori.mjs (o npm run gym:oro).
/* global SCHEDE, FIG, colorEx, ringSVG, posaSVG, figuraSVG, sparkSVG, tuttiEs, seriePerEsercizio, disegnaGrafico,
   volumeGruppi, GRUPPI, gruppoDi, renderGruppi, document */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GYM, apriOracolo, scriviOro } from './harness.mjs';
import { scenarioA, scenarioB, storiaCasuale } from '../../tests/fabbrica/sintetico.ts';

const COMMIT = '8bb76de';
const ORA = '2026-11-20T18:00:00';
// la 1.0 conosce solo S1 e S2 (niente import di JSON negli script, §3.0)
const schedeV1 = [1, 2].map((id) => JSON.parse(readFileSync(join(GYM, 'src', 'data', 'scheda-' + id + '.json'), 'utf8')));

/** Id sintetici oltre a quelli delle schede: vuoto, un carattere, accenti, lunghi, maiuscole. */
const ID_SINTETICI = ['', 'a', 'z', 'esercizio-nuovo', 'Hack-Squat', 'perché', 'x'.repeat(40), 'scheda-3-panca', '日本'];

export const ANELLI = [
  ...[104, 92, 61, 60, 56, 38].flatMap((size) => [0, 0.25, 1 / 3, 0.5, 0.875, 1, 1.2].map((pct) => ({ pct, size }))),
];
export const SPARK = [[1, 2, 3], [5, 5, 5], [10, 12.5, 11, 15], [3], [-35, -30, -30, -25], [0, 100], [17.5, 20, 22.5, 20, 25, 27.5]];

async function conOracolo(opz, fn, arg) {
  const o = await apriOracolo(opz);
  try {
    const r = await o.valuta(fn, arg);
    if (o.errori.length) throw new Error('errori nella 1.0: ' + o.errori.join(' | '));
    return r;
  } finally {
    await o.chiudi();
  }
}

async function colori() {
  const casi = await conOracolo({ sessioni: [], ora: ORA }, (sintetici) => {
    const ids = [];
    for (const sc of SCHEDE) for (const g of sc.giorni) for (const e of g.esercizi) ids.push(e.id);
    return [...ids, ...sintetici].map((id) => ({ id, colore: colorEx(id) }));
  }, ID_SINTETICI);
  return scriviOro('tests/ui/oro/colori.json', { commit: COMMIT, ora: ORA, fixture: { sintetici: ID_SINTETICI }, casi });
}

/** Grafici e radar su una fixture: per ogni esercizio i punti (data, migliore) e l'HTML che la 1.0 mette nel box. */
function graficiERadar() {
  const grafici = tuttiEs().map((e) => {
    const box = { innerHTML: '' };
    disegnaGrafico(e.id, box, 0, null);
    return { exId: e.id, punti: seriePerEsercizio(e.id, 0).map((p) => ({ x: p.data, y: p.best })), html: box.innerHTML };
  });
  const g28 = volumeGruppi(28);
  const chiavi = Object.keys(GRUPPI);
  const valori = Object.fromEntries(chiavi.map((k) => [k, g28[k].vol]));
  const attivi = chiavi.filter((k) => tuttiEs().some((e) => gruppoDi(e) === k));
  // la stringa che la 1.0 assegna, prima che il DOM la riscriva (<polygon/> → <polygon></polygon>)
  const box = document.querySelector('#gruppiBox');
  let html = '';
  Object.defineProperty(box, 'innerHTML', { configurable: true, set: (v) => { html = v; }, get: () => html });
  renderGruppi();
  const apri = '<div class="card"><div class="eyebrow">Equilibrio</div>';
  const i = html.indexOf(apri);
  const radar = i < 0 ? null : { valori, attivi, html: html.slice(i + apri.length, -'</div>'.length) };
  return { grafici, radar };
}

async function componenti() {
  const statico = await conOracolo({ sessioni: [], ora: ORA }, ({ anelli, spark }) => ({
    anelli: anelli.map((a) => ({ ...a, svg: ringSVG(a.pct, a.size) })),
    figure: [...Object.keys(FIG), 'leg-press', 'non-esiste'].map((id) => ({ id, svg: figuraSVG(id) })),
    pose: Object.keys(FIG).flatMap((id) => [0, 1].map((k) => ({ id, k, svg: posaSVG(FIG[id][k]) }))),
    spark: spark.map((valori) => ({ valori, svg: sparkSVG(valori) })),
  }), { anelli: ANELLI, spark: SPARK });

  const A = scenarioA(), B = scenarioB();
  const scenari = [
    { nome: 'A', ora: A.ora, sessioni: A.sessioni },
    { nome: 'B', ora: B.ora, sessioni: B.sessioni },
    { nome: 'casuale-7', ora: ORA, sessioni: storiaCasuale(7, 40, schedeV1) },
    { nome: 'casuale-21', ora: ORA, sessioni: storiaCasuale(21, 25, schedeV1) },
  ];
  const dati = [];
  for (const sc of scenari) {
    const r = await conOracolo({ sessioni: sc.sessioni, ora: sc.ora }, graficiERadar);
    dati.push({ scenario: sc.nome, ora: sc.ora, ...r });
  }
  return scriviOro('tests/ui/oro/componenti.json', {
    commit: COMMIT, ora: ORA,
    fixture: { anelli: ANELLI, spark: SPARK, scenari: scenari.map((s) => ({ nome: s.nome, ora: s.ora, sedute: s.sessioni.length })) },
    ...statico, dati,
  });
}

process.stdout.write('  ' + (await colori()) + '\n');
process.stdout.write('  ' + (await componenti()) + '\n');
