// Oracolo della tab «Scheda» e del Report (contratto §7.3, pacchetto P11): carica la 1.0 congelata con dati SINTETICI
// e scrive tests/scheda-report/oro/report.json con, per ogni caso (sedute, resoconti, ora):
//   periodi    per 28, 56, 84 e 0 giorni: la stringa che renderReport assegna a #reportBody (prima che il DOM la
//              riscriva), le righe di #printScheda/#printPeriod e l'HTML di ogni grafico (disegnaGrafico avvolta)
//   giornate   per ogni giorno del selettore: #printPeriod e il corpo di renderReportGiorno, con schedaCompilata
//              sostituita da un segnaposto <i data-sc="ID"></i> (la scheda compilata è di P10, iniettata nella 2.0)
//   selettore  gruppi e voci di #repPeriod (INV-174)
//   scheda     #planHead e #planList di renderPlan (archivio compreso), #resocontoInfo, il valore di #resoconto
// Uso: node gym/scripts/oracolo/oro-report.mjs (o npm run gym:oro).
/* global SETT, SCHEDA, dati, document, Element, renderReport, renderPlan, popolaPeriodi, giorniAllenati, disegnaGrafico */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GYM, apriOracolo, scriviOro } from './harness.mjs';
import { scenarioA, scenarioB, scenarioC, storiaCasuale } from '../../tests/fabbrica/sintetico.ts';

const COMMIT = '8bb76de';
const ORA = '2026-11-20T18:00:00';
// la 1.0 conosce solo S1 e S2 (niente import di JSON negli script, §3.0)
const schedeV1 = [1, 2].map((id) => JSON.parse(readFileSync(join(GYM, 'src', 'data', 'scheda-' + id + '.json'), 'utf8')));
const soloS1 = schedeV1.filter((s) => s.id === 1);

/** Note (anche con caratteri da escape), palestra e personal trainer su alcune sedute: dati inventati. */
function arricchisci(sessioni) {
  sessioni.forEach((s, i) => {
    if (i % 4 === 1) s.note = i % 8 === 1 ? 'Nota di prova ' + String(i) : 'Spalla <b>"tesa"</b> & gomito \'ok\' n.' + String(i);
    if (i % 5 === 2) { s.luogoId = 'l' + String(1 + (i % 2)); s.luogoNome = 'Palestra Prova ' + String(1 + (i % 2)); }
    if (i % 6 === 3) s.pt = true;
  });
  return sessioni;
}

const RESOCONTI = { 1: 'Resoconto di prova della scheda 1.', 2: 'Prima riga del resoconto.\nSeconda riga: 12,5+12,5 <ok> & "virgolette".' };

const CASI = [
  { nome: 'vuoto', ora: ORA, sessioni: [], resoconti: {} },
  { nome: 'vuoto-prima', ora: '2026-08-20T18:00:00', sessioni: [], resoconti: {} },
  { nome: 'A', ora: scenarioA().ora, sessioni: arricchisci(scenarioA().sessioni), resoconti: { 2: RESOCONTI[2] } },
  { nome: 'B', ora: scenarioB().ora, sessioni: arricchisci(scenarioB().sessioni), resoconti: RESOCONTI },
  { nome: 'C', ora: scenarioC().ora, sessioni: arricchisci(scenarioC().sessioni), resoconti: {} },
  { nome: 'casuale-3', ora: ORA, sessioni: arricchisci(storiaCasuale(3, 30, schedeV1)), resoconti: RESOCONTI },
  { nome: 'casuale-11-dopo', ora: '2026-11-27T18:00:00', sessioni: arricchisci(storiaCasuale(11, 24, schedeV1)), resoconti: { 1: RESOCONTI[1] } },
  { nome: 'casuale-5-s2', ora: '2026-10-20T18:00:00', sessioni: arricchisci(storiaCasuale(5, 20, schedeV1)), resoconti: {} },
  { nome: 'casuale-8-s1', ora: '2026-09-15T18:00:00', sessioni: arricchisci(storiaCasuale(8, 16, soloS1)), resoconti: { 1: RESOCONTI[1] } },
];

/** Gira nella pagina della 1.0: globalThis è la sua window, le funzioni e i `let` di primo livello sono visibili. */
function interroga(resoconti) {
  dati.resoconti = resoconti;
  const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  const cattura = (sel) => {
    const el = document.querySelector(sel);
    let v = '';
    Object.defineProperty(el, 'innerHTML', {
      configurable: true, get: () => desc.get.call(el), set: (x) => { v = x; desc.set.call(el, x); },
    });
    return () => v;
  };
  const corpo = cattura('#reportBody'), testata = cattura('#planHead'), lista = cattura('#planList');
  const testo = (sel) => document.querySelector(sel).textContent;
  let grafici = {};
  const originale = disegnaGrafico;
  globalThis.disegnaGrafico = (exId, box, gi, hint) => {
    const finto = { innerHTML: '' };
    originale(exId, finto, gi, hint);
    grafici[exId] = finto.innerHTML;
    box.innerHTML = finto.innerHTML;
  };
  globalThis.schedaCompilata = (s) => '<i data-sc="' + s.id + '"></i>';
  const sel = document.querySelector('#repPeriod');

  popolaPeriodi();
  const selettore = [...sel.querySelectorAll('optgroup')].map((g) => ({
    etichetta: g.label, voci: [...g.querySelectorAll('option')].map((o) => ({ valore: o.value, testo: o.textContent })),
  }));
  const predefinito = sel.value;
  const periodi = ['28', '56', '84', '0'].map((p) => {
    sel.value = p;
    grafici = {};
    renderReport();
    return { periodo: p, printScheda: testo('#printScheda'), printPeriod: testo('#printPeriod'), corpo: corpo(), grafici };
  });
  const giornate = giorniAllenati().map((g) => {
    sel.value = 'd:' + g.data;
    renderReport();
    return { data: g.data, printPeriod: testo('#printPeriod'), corpo: corpo() };
  });
  renderPlan();
  const scheda = {
    scheda: SCHEDA.id, settimana: SETT, testata: testata(), lista: lista(),
    info: testo('#resocontoInfo'), resoconto: document.querySelector('#resoconto').value,
  };
  return { selettore, predefinito, periodi, giornate, scheda };
}

async function main() {
  const casi = [];
  for (const c of CASI) {
    const o = await apriOracolo({ sessioni: c.sessioni, ora: c.ora });
    try {
      const r = await o.valuta(interroga, c.resoconti);
      if (o.errori.length) throw new Error(c.nome + ': errori nella 1.0: ' + o.errori.join(' | '));
      casi.push({ nome: c.nome, ora: c.ora, sessioni: c.sessioni, resoconti: c.resoconti, ...r });
    } finally {
      await o.chiudi();
    }
  }
  const p = await scriviOro('tests/scheda-report/oro/report.json', { commit: COMMIT, ora: ORA, fixture: 'per caso', casi });
  process.stdout.write('scritto ' + p + ' (' + String(casi.length) + ' casi)\n');
}

await main();
