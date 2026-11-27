// Oracolo del dominio (contratto §7.3, pacchetto P03): interroga le funzioni globali della 1.0 congelata con dati
// SINTETICI e scrive gli oro in tests/dominio/oro/. Uso: node gym/scripts/oracolo/oro-dominio.mjs (o npm run gym:oro).
//   tabella-dorata.json  30 esercizi × 6 settimane senza sedute: appiattisci, targetTxt, suggerimento (INV-041, INV-059)
//   progressioni.json    scenari A/B/C (bp-4 §12) e R (push up a tempo): statoProg, statoProgTxt, suggerimento, targetRT
//   analisi.json         200 storie casuali CON collisioni di data (C-31): aderenza, esitoEs, segnaliFatica, record…
//   frasi.json           fraseProssima letta dal DOM della card attiva (INV-138) e numVoce (INV-137)
// Con argomenti rigenera solo quelli: node gym/scripts/oracolo/oro-dominio.mjs analisi frasi
// Ogni oro contiene la fixture per intero (§7.3 punti 2 e 3): i test non rigenerano le storie con la fabbrica, così un
// ritocco di tests/fabbrica/sintetico.ts non cambia ciò che confrontano.
/* global SETT:writable, dayId:writable, SCHEDE, dati, appiattisci, defById, targetTxt, suggerimento, statoProg,
   statoProgTxt, targetRT, aderenza, esitoEs, segnaliFatica, schedaDi, statSessione, recordCarico, recordRip,
   recordVolume, ultimaSerie, valoreProg, punteggio, schedaCompilata, progressoScheda, giornoSuggerito, giornoAlBoot,
   tuttiEs, volumeGruppi, renderWorkout, fraseProssima, numVoce */
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GYM, apriOracolo, scriviOro } from './harness.mjs';
import { S, mulberry32, scenarioA, scenarioB, scenarioC, seduta, storiaCasuale } from '../../tests/fabbrica/sintetico.ts';

const COMMIT = '8bb76de';
// la 1.0 conosce solo S1 e S2: l'oracolo legge proprio quei due file (niente import di JSON negli script, §3.0)
const schedeV1 = [1, 2].map((id) => JSON.parse(readFileSync(join(GYM, 'src', 'data', 'scheda-' + id + '.json'), 'utf8')));

/** Scheda o settimana a 0 (si deducono come r.1483–1501) e RIR su due sedute su tre. */
function perturba(sessioni) {
  sessioni.forEach((s, i) => {
    if (i % 9 === 4) s.scheda = 0;
    if (i % 7 === 2) s.settimana = 0;
    if (i % 3 !== 1) {
      const rir = {};
      Object.keys(s.esercizi).forEach((id, k) => { rir[id] = (i + k) % 3 === 0 ? 0 : (i + 2 * k) % 4; });
      s.rir = rir;
    }
  });
  return sessioni;
}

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

/* ───────────── tabella dorata ───────────── */
async function tabellaDorata() {
  const ora = '2026-11-20T18:00:00';
  const casi = await conOracolo({ sessioni: [], ora }, () => {
    const out = [];
    const prima = SETT;
    for (const sc of SCHEDE) for (const g of sc.giorni) for (const e of g.esercizi) {
      for (let w = 1; w <= 6; w++) {
        const p = appiattisci(e, w);
        SETT = w;
        // come/occhio non dipendono dalla settimana: solo alla settimana 1 (file più piccolo)
        const piatto = w === 1 ? p : { ...p, come: undefined, occhio: undefined };
        out.push({ exId: e.id, w, piatto, targetTxt: targetTxt(p), suggerimento: suggerimento(p) });
      }
    }
    SETT = prima;
    return out;
  });
  return { commit: COMMIT, ora, fixture: { sessioni: [] }, casi };
}

/* ───────────── progressioni ───────────── */
function scenarioR() {
  // bp-4 §12.4: 30 RT in 7′59″ → 35; 35 in 8′00″ → 35; 34 in 6′ → 35; nella settimana 4 conta la PRIMA seduta
  const rt = (reps, sec) => ({ 'push-up-ginocchia': { reps, sec, start: null } });
  const b = (data, settimana, r, seme) => seduta({ data, settimana, giorno: 'B', scheda: 1, esercizi: { 'lat-prona': [S(30, 10)] }, rt: r, seme });
  return {
    nome: 'R', ora: '2026-10-08T18:00:00',
    sessioni: [
      b('2026-09-03', 1, rt(30, 479)), b('2026-09-10', 2, rt(35, 480)), b('2026-09-17', 3, rt(34, 360)),
      b('2026-09-22', 4, rt(35, 300), 'x'), b('2026-09-24', 4, rt(20, 600), 'y'), b('2026-10-01', 5, rt(40, 0)),
    ],
  };
}

async function progressioni() {
  const scenari = [scenarioA(), scenarioB(), scenarioC(), scenarioR()];
  const casi = [];
  for (const sc of scenari) {
    const r = await conOracolo({ sessioni: sc.sessioni, ora: sc.ora }, () => {
      const prima = SETT;
      const out = { settimanaBoot: SETT, stati: [], testi: [], targetRT: [] };
      const tutti = SCHEDE.flatMap((s) => s.giorni.flatMap((g) => g.esercizi));
      for (const e of tutti) {
        for (let w = 1; w <= 7; w++) {
          if (e.prog) out.stati.push({ exId: e.id, w, statoProg: statoProg(e, w), targetTxt: targetTxt(appiattisci(e, w)) });
          if (e.tipo === 'rt') out.targetRT.push({ exId: e.id, w, valore: targetRT(w, e) });
        }
        // i testi degli esercizi senza prog né RT non dipendono dalle sedute (sono nella tabella dorata): due controlli
        if (!e.prog && e.tipo !== 'rt' && e.id !== 'leg-press' && e.id !== 'chin-up') continue;
        for (let w = 1; w <= 6; w++) {
          SETT = w;
          out.testi.push({ exId: e.id, w, statoProgTxt: statoProgTxt(e.id), suggerimento: suggerimento({ id: e.id }) });
        }
      }
      SETT = prima;
      return out;
    });
    casi.push({ scenario: sc.nome, ora: sc.ora, ...r });
  }
  return {
    commit: COMMIT, ora: Object.fromEntries(scenari.map((s) => [s.nome, s.ora])),
    fixture: Object.fromEntries(scenari.map((s) => [s.nome, s.sessioni])), casi,
  };
}

/* ───────────── analisi su 200 storie ───────────── */
const ORA_ANALISI = '2026-11-26T18:00:00';
const storia = (seme) => perturba(storiaCasuale(seme, 4 + (seme % 21), schedeV1));

// Contenuto ridotto per tenere il file piccolo: esiti e valori sulle ultime 2 sedute, record sugli esercizi presenti
// (escludendo anche chi detiene il record, per provare il «secondo»); ultimaSerie, tuttiEs e gruppi sulle prime 50.
function analizzaNellaPagina({ ids, completo }) {
  const fin = (v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v);
  const unici = (a) => [...new Set(a)];
  const tieni = new Set(ids);
  const sess = dati.sessioni.filter((s) => tieni.has(s.id));
  const chiuse = sess.filter((s) => s.chiusa);
  const idsEs = unici(sess.flatMap((s) => Object.keys(s.esercizi)));
  const out = { ordine: sess.map((s) => s.id), aderenza: {}, esiti: [], valori: [], segnali: {}, record: {}, compilata: {} };
  for (const s of sess) { const a = aderenza(s); out.aderenza[s.id] = [a.ok, a.tot, a.pct]; }
  for (const s of sess.slice(-2)) {
    for (const id of unici([...Object.keys(s.esercizi), 'hack-squat'])) {
      const e = esitoEs(s, id);
      if (e) {
        const resto = { sessId: s.id, ...e, rir: e.rir ?? null };
        delete resto.ex;
        delete resto.def;
        out.esiti.push(resto);
      }
      const def = defById(id);
      if (def) out.valori.push([s.id, id, fin(valoreProg(s, def)), fin(punteggio(s, def))]);
    }
  }
  for (const sc of SCHEDE) {
    const mie = dati.sessioni.filter((p) => p.chiusa && statSessione(p).serie && schedaDi(p) === sc);
    out.segnali[sc.id] = segnaliFatica(sc, mie);
  }
  const ultima = chiuse.length ? chiuse[chiuse.length - 1].id : null;
  for (const id of idsEs) {
    let maxKg = null, chiKg = null, maxRip = null, chiRip = null;
    for (const s of chiuse) for (const x of s.esercizi[id] || []) {
      if (x.fatta && x.kg != null && (maxKg === null || x.kg > maxKg)) { maxKg = x.kg; chiKg = s.id; }
      if (x.fatta && x.reps > 0 && (maxRip === null || x.reps > maxRip)) { maxRip = x.reps; chiRip = s.id; }
    }
    out.record[id] = unici([null, chiKg, chiRip]).map((x) => [x, recordCarico(id, x ?? undefined), recordRip(id, x ?? undefined)]);
  }
  let maxVol = -1, chiVol = null;
  for (const s of chiuse) { const v = statSessione(s).vol; if (v > maxVol) { maxVol = v; chiVol = s.id; } }
  out.volume = unici([null, ultima, chiVol]).map((x) => [x, recordVolume(x ?? undefined)]);
  const re = /<div class="sc" style="--exc:[^"]*"><div class="sch"><i class="dot"><\/i><div class="grow"><b>([^<]*)<\/b>(<span class="prbadge">RECORD<\/span>)?/g;
  for (const s of chiuse) out.compilata[s.id] = [...schedaCompilata(s).matchAll(re)].filter((m) => m[2]).map((m) => m[1]);
  out.progresso = progressoScheda();
  out.suggerito = giornoSuggerito();
  out.alBoot = giornoAlBoot();
  if (completo) {
    out.ultima = {};
    for (const id of idsEs) out.ultima[id] = [0, 1, 2, 3, 4].map((i) => { const u = ultimaSerie(id, i); return u ? [u.kg, u.reps, u.fatta] : null; });
    out.tutti = tuttiEs().map((e) => e.id);
    out.gruppi28 = volumeGruppi(28);
    out.gruppiTutto = volumeGruppi(0);
  }
  return out;
}

async function analisi() {
  const storie = [], fixture = {};
  for (let seme = 1; seme <= 200; seme++) {
    const sessioni = storia(seme);
    fixture[seme] = sessioni;                                  // perturba(storiaCasuale(seme, 4 + seme % 21, [S1, S2]))
    const r = await conOracolo({ sessioni, ora: ORA_ANALISI }, analizzaNellaPagina, { ids: sessioni.map((s) => s.id), completo: seme <= 50 });
    storie.push({ seme, ...r });
  }
  return { commit: COMMIT, ora: ORA_ANALISI, fixture, casi: storie };
}

/** Come scriviOro (indentato di 2, deterministico) ma con una riga per caso e per voce della fixture: indentati di 2,
 *  analisi e frasi peserebbero megabyte in più. */
async function scriviUnaRigaPerCaso(rel, oro) {
  const parti = Object.entries(oro).map(([k, v]) => {
    const testa = '  ' + JSON.stringify(k) + ': ';
    if (k === 'casi') return testa + '[\n' + v.map((c) => '    ' + JSON.stringify(c)).join(',\n') + '\n  ]';
    if (k === 'fixture') return testa + '{\n' + Object.entries(v).map(([a, b]) => '    ' + JSON.stringify(a) + ': ' + JSON.stringify(b)).join(',\n') + '\n  }';
    return testa + JSON.stringify(v, null, 2).replace(/\n/g, '\n  ');
  });
  const t = '{\n' + parti.join(',\n') + '\n}\n';
  JSON.parse(t);
  await writeFile(join(GYM, rel), t);
  return join(GYM, rel);
}

/* ───────────── frasi della prossima serie ───────────── */
function apertaCasuale(seme, sc, w, oggi) {
  const r = mulberry32(seme * 7919);
  const g = sc.giorni[seme % sc.giorni.length];
  const es = g.esercizi;
  const punto = Math.floor(r() * (es.length + 1));        // esercizi prima di `punto` finiti, poi uno a metà
  const esercizi = {};
  es.forEach((e, k) => {
    if (e.tipo === 'rt') return;
    const n = (e.prog ? e.prog.serie + 1 : (e.w[Math.min(w, e.w.length) - 1] || []).length) || 3;
    const fatte = k < punto ? n : k === punto ? Math.floor(r() * n) : 0;
    if (k > punto && r() < 0.6) return;
    esercizi[e.id] = Array.from({ length: n }, (_, i) => {
      const scritto = r() < 0.3;
      const kg = scritto ? (r() < 0.2 ? null : [10, 12.5, 14, 22.5, -30, 0, 8.75][Math.floor(r() * 7)]) : null;
      const reps = scritto || i < fatte ? (r() < 0.15 ? null : 4 + Math.floor(r() * 9)) : null;
      return S(kg, reps, i < fatte);
    });
  });
  return seduta({ data: oggi, settimana: w, giorno: g.id, scheda: sc.id, esercizi, chiusa: false, seme: 'oggi', inizio: null });
}

async function frasi() {
  const periodi = [
    { sc: schedeV1[1], ora: '2026-11-03T18:30:00', oggi: '2026-11-03', ieri: '2026-11-02', w: 4, casi: 80 },
    { sc: schedeV1[0], ora: '2026-09-22T18:30:00', oggi: '2026-09-22', ieri: '2026-09-21', w: 4, casi: 40 },
  ];
  const casi = [];
  let seme = 0;
  for (const p of periodi) {
    for (let k = 0; k < p.casi; k++) {
      seme++;
      const storico = storiaCasuale(seme, 14, [p.sc]).filter((s) => s.chiusa && s.data < p.ieri);
      const aperta = seme % 10 === 0 ? null : apertaCasuale(seme, p.sc, p.w, p.oggi);
      const giorno = aperta ? aperta.giorno : p.sc.giorni[seme % 2].id;
      const sessioni = aperta ? [...storico, aperta] : storico;
      const frase = await conOracolo({ sessioni, ora: p.ora }, (g) => { dayId = g; renderWorkout(); return dayId === g ? fraseProssima() : '?giorno ' + dayId; }, giorno);
      casi.push({ seme, scheda: p.sc.id, ora: p.ora, giorno, storico, aperta, frase });
    }
  }
  const numeri = [22.5, 11.25, 10, -35, 0, 0.5, 7.5, 8.75, 12.25, 100, -30, 2.5, 1.25, 17.5];
  const voce = await conOracolo({ sessioni: [], ora: '2026-11-20T18:00:00' }, (ns) => ns.map((n) => ({ n, testo: numVoce(n) })), numeri);
  return {
    commit: COMMIT, ora: periodi.map((p) => p.ora),
    fixture: { storico: 'nel caso: storiaCasuale(seme, 14, [scheda]) chiuse con data < ieri', aperta: 'nel caso' },
    casi, numVoce: voce,
  };
}

const t0 = Date.now();
const scelti = process.argv.slice(2);                         // facoltativo: solo alcuni oro («analisi frasi»)
for (const [nome, fn] of [['tabella-dorata', tabellaDorata], ['progressioni', progressioni], ['analisi', analisi], ['frasi', frasi]]) {
  if (scelti.length && !scelti.includes(nome)) continue;
  const rel = 'tests/dominio/oro/' + nome + '.json';
  const p = nome === 'analisi' || nome === 'frasi' ? await scriviUnaRigaPerCaso(rel, await fn()) : await scriviOro(rel, await fn());
  process.stdout.write('  ✓ ' + p + '\n');
}
process.stdout.write('  oro del dominio in ' + Math.round((Date.now() - t0) / 1000) + ' s\n');
