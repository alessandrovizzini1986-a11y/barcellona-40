// Costanti (INV-251, contratto §3.1): fotografia completa dei valori e confronto con le righe della 1.0 congelata.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHIAVI_LS, COLORI_META, COSTANTI, HAP, IDB } from '../../src/costanti.ts';
import { trovaLetterale, valutaLetterale } from '../../scripts/estrai-dati-v1.ts';

const V1 = readFileSync(new URL('../oracolo-v1/index.html', import.meta.url), 'utf8');
const riga = (n: number): string => V1.split('\n')[n - 1] ?? '';

describe('valori della 1.0 (inventario §25), riga per riga', () => {
  const casi: [string, number, string][] = [
    ['raggioPalestraM', 1875, `const RAGGIO_M=${COSTANTI.raggioPalestraM};`],
    ['raggioTerraM', 1910, `const R=${COSTANTI.raggioTerraM},`],
    ['pesoMediaCoordinate', 1932, `vicino.lat=(vicino.lat*${COSTANTI.pesoMediaCoordinate}+p.lat)/${COSTANTI.pesoMediaCoordinate + 1}`],
    ['geolocalizzazione', 1949, `{enableHighAccuracy:${String(COSTANTI.geolocalizzazione.enableHighAccuracy)},timeout:${COSTANTI.geolocalizzazione.timeout},maximumAge:${COSTANTI.geolocalizzazione.maximumAge}}`],
    ['toastMs', 3437, `setTimeout(()=>el.remove(),${COSTANTI.toastUscitaMs});},${COSTANTI.toastMs});`],
    ['timer.chiusuraDopoMs', 2838, `if(ms<-${COSTANTI.timer.chiusuraDopoMs})stopTimer();`],
    ['timer.avvisoDieci', 2842, `if(ms<=${COSTANTI.timer.avvisoDieci.aMs}&&ms>${COSTANTI.timer.avvisoDieci.daMs}&&t.tot>=${COSTANTI.timer.avvisoDieci.totMinSec}&&`],
    ['rt.tickMs', 2350, `setInterval(tickRT,${COSTANTI.rt.tickMs})`],
    ['rt base/passo/limite', 1157, `rtBase:${COSTANTI.rt.base},rtStep:${COSTANTI.rt.passo},rtLimite:${COSTANTI.rt.limiteS},`],
    ['rt ±5', 2391, `(aRT==='rtplus'?${COSTANTI.rt.passo}:-${COSTANTI.rt.passo})`],
    ['contestoMs', 3545, `setInterval(aggiornaContesto,${COSTANTI.contestoMs});`],
    ['finestraRipresaMs', 2163, `Date.now()-s.inizio<${COSTANTI.finestraRipresaMs / 3600e3}*3600e3`],
    ['finestraRipresaMs (2)', 2177, `(Date.now()-x.inizio)<${COSTANTI.finestraRipresaMs / 3600e3}*3600e3`],
    ['stimaDurata', 2111, `e.serie*((e.rec||${COSTANTI.stimaDurata.recDefaultS})+${COSTANTI.stimaDurata.extraS})`],
    ['epleyMaxRip', 2938, `r<=${COSTANTI.epleyMaxRip})?kg*(1+r/30)`],
    ['traguardi', 2538, `[${COSTANTI.traguardi.join(',')}].includes(nSess)`],
    ['ritmoSettimana', 2541, `settimana>=${COSTANTI.ritmoSettimana}`],
    ['volumeGruppiGiorni', 3140, `volumeGruppi(${COSTANTI.volumeGruppiGiorni})`],
    ['sogliaGruppoDebole', 3174, `g28[debole].vol<max*${String(COSTANTI.sogliaGruppoDebole).replace(/^0/, '')}`],
    ['report.stampaDopoMs', 3358, `window.print(),${COSTANTI.report.stampaDopoMs})`],
    ['grafico', 3197, `const W=${COSTANTI.grafico.w},H=${COSTANTI.grafico.h},P=${COSTANTI.grafico.margine};`],
    ['spark', 3001, `const W=${COSTANTI.spark.w},H=${COSTANTI.spark.h},`],
    ['radar', 3152, `const R=${COSTANTI.radar.r},CX=${COSTANTI.radar.cx},CY=${COSTANTI.radar.cy},`],
    ['scrollSuccessivoMs', 2356, `block:'start'}),${COSTANTI.scrollSuccessivoMs});`],
    ['headerCompattoPx', 3473, `scrollY>${COSTANTI.headerCompattoPx}`],
    ['tutorial.avvioMs', 3569, `setTimeout(apriTutorial,${COSTANTI.tutorial.avvioMs});`],
    ['toastRipresaMs', 3519, `serie già salvate ✔','good'),${COSTANTI.toastRipresaMs});`],
    ['toastCopiaSicurezzaMs', 1595, `toast('Ripristinato dalla copia di sicurezza','warn'),${COSTANTI.toastCopiaSicurezzaMs});`],
    ['voce bassa/media', 2741, `const VOCE_VOL={bassa:${String(COSTANTI.voce.bassa).replace(/^0/, '')},media:${String(COSTANTI.voce.media).replace(/^0/, '')}};`],
    ['voce.rate', 2767, `u.rate=${COSTANTI.voce.rate};`],
  ];
  for (const [nome, n, testo] of casi) {
    it(`${nome} (r.${n})`, () => { expect(riga(n)).toContain(testo); });
  }

  it('HAP = HAP della 1.0 (r.1062–1071) + galoppo (r.1728), INV-114', () => {
    const v1 = valutaLetterale(trovaLetterale(V1, 'HAP').src) as Record<string, number[]>;
    const { galoppo, ...resto } = HAP;
    expect(JSON.stringify(resto)).toBe(JSON.stringify(v1));
    expect(riga(1728)).toBe(`const HAP_GALOPPO=[${galoppo.join(',')}];`);
  });

  it('festa, coriandoli e cavallo (r.1737–1769, r.304)', () => {
    const { festa: f, cavallo: c, coriandoli: k } = COSTANTI;
    expect(riga(1759)).toContain(`i<(n||${f.coriandoli})`);
    expect(riga(1761)).toContain(`(${f.cadutaMinS}+Math.random()*${(f.cadutaMaxS - f.cadutaMinS).toFixed(1)})`);
    expect(riga(1762)).toContain(`Math.random()*${String(f.ritardoMaxS).replace(/^0/, '')}`);
    expect(riga(1768)).toContain(`med.remove();},${f.rimozioneMs})`);
    expect(riga(1743)).toContain(`i<${c.schegge};`);
    expect(riga(1744)).toContain(`d=${c.distanzaMin}+Math.random()*${c.distanzaMax - c.distanzaMin}`);
    expect(riga(1750)).toContain(`el.remove(),${c.rimozioneMs})`);
    expect(riga(304)).toContain(`cvfade ${c.animazioneS}s`);
    expect(riga(2397)).toContain(`HAP.pr,${k.rtVeloce});`);
    expect(riga(2455)).toContain(`HAP.pr,${k.record});`);
    expect(riga(2472)).toContain(`HAP.pr,${k.record});`);
    expect(riga(2483)).toContain(`HAP.sessione,${k.completato});`);
    expect(riga(2530)).toContain(`HAP.obiettivo,${k.perfetta});`);
    expect(riga(2533)).toContain(`HAP.obiettivo,${k.settimana});`);
    expect(riga(2536)).toContain(`HAP.volume,${k.volume});`);
    expect(riga(2539)).toContain(`HAP.obiettivo,${k.traguardo});`);
    expect(riga(2542)).toContain(`HAP.obiettivo,${k.ritmo});`);
  });

  it('chiavi localStorage della 1.0 (INV-004)', () => {
    for (const k of [CHIAVI_LS.dati, CHIAVI_LS.bak, CHIAVI_LS.timer, CHIAVI_LS.noAuto, CHIAVI_LS.voce, CHIAVI_LS.tutorial, CHIAVI_LS.bozzaV1]) {
      expect(V1, k).toContain(`'${k}'`);
    }
  });
});

describe('fotografia completa (INV-251): un valore cambiato deve essere una scelta', () => {
  it('CHIAVI_LS e IDB', () => {
    expect(CHIAVI_LS).toEqual({
      dati: 'gym_v1', bak: 'gym_v1_bak', timer: 'gym_timer_v1', noAuto: 'gym_noauto', voce: 'gym_voce',
      tutorial: 'gym_tut_v1', bozzaV1: 'palestra_dati_v1', schermo: 'gym_schermo_v1',
      tourAtleta: 'tour_athlete_v2_done', tourTrainer: 'tour_trainer_v2_done',   // D-T2: chiavi dello Spotlight Tour
      elenco: 'gym_elenco',                                                      // 3.0: «Inizia» apre l'elenco invece della guida
      blocco: 'gym_blocco_v1',                                                   // cronometro EMOM/AMRAP (Scheda 3)
      novitaTrainer: 'tour_trainer_novita_hub_done',                       // passo «Novità» del trainer (29/11)
      benvenutoApp: 'gym_app_benvenuto', notificheApp: 'gym_app_notifiche',      // app Android: primo avvio, permesso delle notifiche
    });
    expect(IDB).toEqual({
      nome: 'ironhorse_barcellona40', versione: 1, store: { kv: 'kv', snapshot: 'snapshot', legacy: 'legacy' },
      kv: { stato: 'stato', meta: 'meta', diagnostica: 'diagnostica', segreti: 'segreti' },
      slot: ['bak_0', 'bak_1', 'bak_2', 'bak_3', 'bak_4'], timeoutAperturaMs: 4000,
    });
  });
  it('HAP', () => {
    expect(HAP).toEqual({
      tap: [8], step: [6], serie: [22], esercizio: [26, 55, 26], pr: [35, 45, 35, 45, 150],
      volume: [20, 40, 20, 40, 20, 40, 140], obiettivo: [45, 70, 45, 70, 200],
      sessione: [60, 80, 40, 80, 40, 80, 240], recupero: [220, 110, 220], annulla: [10, 40, 10],
      galoppo: [70, 60, 40, 50, 180, 90, 230],
    });
  });
  it('COSTANTI', () => {
    expect(COSTANTI).toEqual({
      raggioPalestraM: 150, raggioTerraM: 6_371_000, pesoMediaCoordinate: 3,
      geolocalizzazione: { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },
      toastMs: 2600, toastUscitaMs: 320,
      festa: { coriandoli: 34, rimozioneMs: 2400, cadutaMinS: 1.4, cadutaMaxS: 2.7, ritardoMaxS: 0.45 },
      coriandoli: { record: 44, completato: 60, perfetta: 56, settimana: 50, volume: 50, traguardo: 52, ritmo: 46, rtVeloce: 40 },
      cavallo: { schegge: 14, distanzaMin: 140, distanzaMax: 260, rimozioneMs: 2000, animazioneS: 1.9 },
      timer: { chiusuraDopoMs: 10_000, avvisoDieci: { daMs: 8000, aMs: 10_500, totMinSec: 30 }, tolleranzaRitardoMs: 3000, passoFocusBarS: 15 },
      rt: { tickMs: 1000, limiteS: 480, base: 30, passo: 5 },
      contestoMs: 30_000, finestraRipresaMs: 43_200_000,
      stepper: { passoKg: 2.5, arrotondamento: 0.25, minKgAssistiti: -200, passoReps: 1, passoTempo: 5 },
      stimaDurata: { recDefaultS: 60, extraS: 40 },
      aderenza: { verde: 95, arancio: 75, scarico: 80 },
      stallo: { valori: 4, ultimi: 3 }, epleyMaxRip: 15,
      traguardi: [1, 5, 10, 25, 50, 100], ritmoSettimana: 3,
      volumeGruppiGiorni: 28, sogliaGruppoDebole: 0.5,
      report: { periodi: [28, 56, 84, 0], predefinito: 56, stampaDopoMs: 80 },
      grafico: { w: 560, h: 180, margine: 30 }, spark: { w: 96, h: 30 },
      radar: { r: 74, cx: 150, cy: 112, w: 300, h: 236 },
      scrollSuccessivoMs: 380, headerCompattoPx: 60,
      tutorial: { avvioMs: 900, scrollMs: 160, disegnoMs: 120, margine: 8, spazio: 240 },
      toastRipresaMs: 700, toastCopiaSicurezzaMs: 900, revocaUrlMs: 60_000,
      voce: { bassa: 0.35, media: 0.8, rate: 1.05 },
      inattivitaSchermoMs: 1_200_000, limiteFileByte: 10_485_760,
      online: { proprietario: 'alessandrovizzini1986-a11y', repo: 'ironhorse-dati', file: 'storico.enc.json', attesaLetturaMs: 4000 }, antirimbalzoCicloVitaMs: 250,
    });
  });
  it('COLORI_META (D-32, C-27)', () => {
    expect(COLORI_META).toEqual({ tema: '#0B0E13', limeIdentita: '#F59E0B', accento: '#F59E0B', testo: '#F1F5F9' });
    expect(V1).toContain('#D6FF3E');
    for (const c of Object.values(COLORI_META)) expect(c).toMatch(/^#[0-9A-F]{6}$/);
  });
});
