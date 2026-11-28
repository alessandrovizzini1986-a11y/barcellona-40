// Oracolo della tab «Storico» (contratto §7.3, pacchetto P10): carica la 1.0 congelata con dati SINTETICI e scrive
//   tests/storico/oro/scheda-compilata.json   per ogni caso, schedaCompilata(s) di ogni seduta chiusa (INV-169/170)
//   tests/storico/oro/colpo-occhio.json       per ogni caso, le stringhe che renderHistory assegna a #glance
//                                             (INV-152…162), #histTop (INV-163/165), #gruppiBox (INV-171/172) e
//                                             #sessList in `lista` (INV-166; i corpi sono la scheda compilata, già
//                                             nell'altro oro),
//                                             le voci di #chartEx con la scelta iniziale e, per ogni esercizio, il
//                                             riquadro del grafico e #chartHint (INV-173)
// Le stringhe sono quelle passate a innerHTML (prima che il DOM le riscriva): i test le confrontano normalizzate.
// Uso: node gym/scripts/oracolo/oro-storico.mjs (o npm run gym:oro).
/* global dati, document, Element, schedaCompilata, renderHistory, disegnaGrafico */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GYM, apriOracolo, scriviOro } from './harness.mjs';
import { S, istante, scenarioA, scenarioB, scenarioC, seduta, storiaCasuale } from '../../tests/fabbrica/sintetico.ts';

const COMMIT = '8bb76de';
const ORA = '2026-11-20T18:00:00';
// la 1.0 conosce solo S1 e S2 (niente import di JSON negli script, §3.0)
const schedeV1 = [1, 2].map((id) => JSON.parse(readFileSync(join(GYM, 'src', 'data', 'scheda-' + id + '.json'), 'utf8')));
const soloS1 = schedeV1.filter((s) => s.id === 1);

/** Note (anche con caratteri da escape), palestre, personal trainer, RIR, PT per esercizio e riscaldamento su alcune
 *  sedute: dati inventati. */
function arricchisci(sessioni) {
  sessioni.forEach((s, i) => {
    if (i % 4 === 1) s.note = i % 8 === 1 ? 'Nota di prova ' + String(i) : 'Spalla <b>"tesa"</b> & gomito \'ok\' n.' + String(i);
    if (i % 5 === 2) { s.luogoId = 'l' + String(1 + (i % 2)); s.luogoNome = 'Palestra Prova ' + String(1 + (i % 2)); }
    if (i % 6 === 3) s.pt = true;
    const ids = Object.keys(s.esercizi);
    if (i % 3 === 0 && ids[0]) s.rir = { [ids[0]]: i % 4 };
    if (i % 7 === 4 && ids[1]) s.ptEx = { [ids[1]]: true };
    if (i % 3 === 1) s.warm = i % 2 ? { w0: true, w1: true, stretch: true } : { w1: true };
  });
  return sessioni;
}

/** Casi limite fatti a mano su S1 e S2: tempo, RT veloce/lento/non fatto, MAX senza reps o senza kg, assistiti con meno
 *  assistenza, serie oltre il target, esercizio sconosciuto, esercizio di un'altra scheda, stesso giorno con inizio
 *  diverso (INV-170), seduta senza inizio, senza fine, chiusa senza serie fatte, aperta del passato. */
function speciale() {
  const x = (n, kg, reps, fatta = true) => Array.from({ length: n }, () => S(kg, reps, fatta));
  const sedute = [
    { ...seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: {
      'leg-press': [S(60, 12), S(70, 10), S(70, 8)], 'pull-up-ass': [S(-40, 6), S(-35, 6), S(-35, 5), S(-30, 4)],
      plank: [S(0, 30), S(0, 25), S(0, 40)], 'chest-press': [S(20, 10), S(20, 10), S(null, null, false), S(25, 8)],
      'push-down': x(5, 15, 12),
    } }), warm: { w0: true, w1: true, stretch: true }, luogoId: 'l1', luogoNome: 'Palestra <Prova> & "Co"', pt: true,
    ptEx: { 'leg-press': true }, rir: { 'leg-press': 0, 'chest-press': 3 }, note: 'Spalla <b>tesa</b> & \'ok\'' },
    { ...seduta({ data: '2026-09-03', settimana: 1, giorno: 'B', scheda: 1, esercizi: {
      'affondi-indietro': x(4, 10, 10), 'curl-manubri': [S(8, 12), S(8, 10), S(10, 8)], 'esercizio-sconosciuto': [S(10, 10), S(null, 8)],
      'alzate-laterali': [S(4, 15), S(4, 12)],
    }, rt: { 'push-up-ginocchia': { reps: 40, sec: 420, start: null } } }), warm: { w0: true }, fine: null },
    seduta({ data: '2026-09-08', settimana: 2, giorno: 'B', scheda: 1, esercizi: { 'leg-curl': x(3, 25, 12) },
      rt: { 'push-up-ginocchia': { reps: 30, sec: 500, start: null } }, rir: { 'leg-curl': 1 } }),
    seduta({ id: '2026-09-10-sera', data: '2026-09-10', settimana: 2, giorno: 'A', scheda: 1, inizio: istante('2026-09-10', '19:00'),
      esercizi: { 'leg-press': [S(80, 10), S(80, 10), S(80, 9)] } }),
    seduta({ id: '2026-09-10-mattina', data: '2026-09-10', settimana: 2, giorno: 'A', scheda: 1, inizio: istante('2026-09-10', '10:00'),
      esercizi: { 'leg-press': [S(75, 10), S(75, 10), S(75, 10)], plank: [S(0, 20), S(0, 50)] } }),
    seduta({ data: '2026-09-15', settimana: 3, giorno: 'B', scheda: 1, inizio: null, esercizi: { 'lat-prona': x(4, 30, 10) },
      rt: { 'push-up-ginocchia': { reps: null, sec: 0, start: null } } }),
    seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: {
      'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, null)], 'chin-up': [S(null, 5), S(null, 4), S(null, 4), S(null, 3)],
      'distensioni-manubri': x(4, 14, 8), 'curl-ez': [S(10, 10), S(10, 12), S(7.5, 12)], 'leg-press': [S(80, 10)],
    } }),
    { ...seduta({ data: '2026-10-15', settimana: 1, giorno: 'B', scheda: 2, esercizi: {
      'dip-assistiti': [S(-35, 6), S(-35, 6), S(-35, 6), S(-35, 8)], 'stacchi-rumeni': [S(16, 6), S(16, 6), S(16, 6), S(null, 9)],
      'shoulder-press': [S(8, 10), S(8, 10), S(8, 9)], 'rematore-inclinata': [S(10, 12), S(12, 12), S(12, 10)],
    } }), rir: { 'dip-assistiti': 0 } },
    seduta({ data: '2026-10-20', settimana: 2, giorno: 'A', scheda: 2, esercizi: {
      'hack-squat': [S(12.5, 6), S(12.5, 6), S(12.5, 6), S(12.5, 10)], 'distensioni-manubri': [S(16, 8), S(14, 9), S(14, 7), S(16, 6)],
      'leg-curl-mono': [S(15, 12), S(15, 12), S(15, 12)],
    } }),
    { ...seduta({ data: '2026-10-22', settimana: 2, giorno: 'B', scheda: 2, esercizi: {
      'dip-assistiti': [S(-30, 7), S(-30, 7), S(-30, 6), S(-30, 9)], 'stacchi-rumeni': [S(18, 6), S(18, 6), S(18, 6), S(18, 8)],
    } }), rir: { 'dip-assistiti': 0, 'stacchi-rumeni': 0 }, note: 'Fatica & "dolori"' },
    seduta({ data: '2026-10-27', settimana: 3, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': x(2, 15, 6) } }),
    { ...seduta({ data: '2026-10-29', settimana: 3, giorno: 'B', scheda: 2, esercizi: {
      'dip-assistiti': [S(-30, 8), S(-30, 8), S(-30, 7), S(-30, 9)], 'stacchi-rumeni': [S(18, 6), S(18, 6), S(18, 6), S(18, 9)],
      'push-down-corda': [S(20, 15), S(20, 12), S(20, 10)],
    } }), ptEx: { 'stacchi-rumeni': true }, pt: true },
    seduta({ data: '2026-11-03', settimana: 4, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': x(4, 15, 6, false) } }),
  ];
  return sedute;
}

/** Giorno A della Scheda 2 alla settimana 1 fatto tutto a target, con l'hack squat sopra e oltre il carico della seduta
 *  prima (INV-158 «pronto a salire», «nuovo record di carico»). */
function sopraTarget() {
  const giorno = schedeV1.find((s) => s.id === 2).giorni.find((g) => g.id === 'A');
  const esercizi = {};
  for (const e of giorno.esercizi) {
    if (e.id === 'hack-squat') esercizi[e.id] = [S(12.5, 7), S(12.5, 7), S(12.5, 7), S(12.5, 9)];
    else if (e.w) esercizi[e.id] = e.w[0].map(([kg, rip]) => S(kg, rip === 'max' ? 8 : rip));
  }
  return seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi });
}

const CASI = [
  { nome: 'vuoto', ora: ORA, sessioni: [] },
  { nome: 'speciale', ora: '2026-11-05T18:00:00', sessioni: speciale() },
  { nome: 'speciale-dopo', ora: '2026-11-27T18:00:00', sessioni: speciale() },
  { nome: 'sopra-target', ora: '2026-10-14T18:00:00', sessioni: [
    seduta({ data: '2026-10-12', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6), S(10, 6), S(10, 6), S(10, 8)] } }),
    sopraTarget()] },
  { nome: 'solo-s1-durante-s2', ora: '2026-10-20T18:00:00', sessioni: speciale().slice(0, 6) },
  { nome: 'A', ora: scenarioA().ora, sessioni: arricchisci(scenarioA().sessioni) },
  { nome: 'B', ora: scenarioB().ora, sessioni: arricchisci(scenarioB().sessioni) },
  { nome: 'C', ora: scenarioC().ora, sessioni: arricchisci(scenarioC().sessioni) },
  { nome: 'casuale-3', ora: ORA, sessioni: arricchisci(storiaCasuale(3, 30, schedeV1)) },
  { nome: 'casuale-11-dopo', ora: '2026-11-27T18:00:00', sessioni: arricchisci(storiaCasuale(11, 24, schedeV1)) },
  { nome: 'casuale-5-s2', ora: '2026-10-20T18:00:00', sessioni: arricchisci(storiaCasuale(5, 20, schedeV1)) },
  { nome: 'casuale-8-s1', ora: '2026-09-15T18:00:00', sessioni: arricchisci(storiaCasuale(8, 16, soloS1)) },
  { nome: 'casuale-21', ora: '2026-11-10T18:00:00', sessioni: arricchisci(storiaCasuale(21, 40, schedeV1)) },
];

/** Gira nella pagina della 1.0: globalThis è la sua window, le funzioni e i `let` di primo livello sono visibili. */
function interroga() {
  const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  const cattura = (sel) => {
    const el = document.querySelector(sel);
    let v = '';
    Object.defineProperty(el, 'innerHTML', {
      configurable: true, get: () => desc.get.call(el), set: (x) => { v = x; desc.set.call(el, x); },
    });
    return () => v;
  };
  const glance = cattura('#glance'), top = cattura('#histTop'), gruppi = cattura('#gruppiBox'), lista = cattura('#sessList');
  const compilate = dati.sessioni.filter((s) => s.chiusa).map((s) => ({ id: s.id, html: schedaCompilata(s) }));
  renderHistory();
  const sel = document.querySelector('#chartEx');
  const opzioni = [...sel.querySelectorAll('option')].map((o) => ({ valore: o.value, testo: o.textContent }));
  const hint = document.querySelector('#chartHint');
  const grafici = opzioni.map((o) => {
    const box = { innerHTML: '' };
    disegnaGrafico(o.valore, box, 0, '#chartHint');
    return { id: o.valore, box: box.innerHTML, hint: hint.textContent };
  });
  return {
    compilate,
    vista: { glance: glance(), histTop: top(), gruppi: gruppi(), lista: lista(), opzioni, scelta: sel.value, grafici },
  };
}

async function main() {
  const compilate = [], viste = [];
  for (const c of CASI) {
    const o = await apriOracolo({ sessioni: c.sessioni, ora: c.ora });
    try {
      const r = await o.valuta(interroga);
      if (o.errori.length) throw new Error(c.nome + ': errori nella 1.0: ' + o.errori.join(' | '));
      compilate.push({ nome: c.nome, ora: c.ora, sessioni: c.sessioni, compilate: r.compilate });
      viste.push({ nome: c.nome, ora: c.ora, sessioni: c.sessioni, ...r.vista });
    } finally {
      await o.chiudi();
    }
  }
  const a = await scriviOro('tests/storico/oro/scheda-compilata.json', { commit: COMMIT, ora: ORA, fixture: 'per caso', casi: compilate });
  const b = await scriviOro('tests/storico/oro/colpo-occhio.json', { commit: COMMIT, ora: ORA, fixture: 'per caso', casi: viste });
  process.stdout.write('scritti ' + a + ' e ' + b + ' (' + String(CASI.length) + ' casi)\n');
}

await main();
