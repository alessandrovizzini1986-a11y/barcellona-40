// Muscoli, contributi e serie settimanali (bp-3 §9.1–9.3, C-12).
import { describe, expect, it } from 'vitest';
import type { IdMuscolo, SchedaDef, Sessione } from '../../src/types.ts';
import { FIG, GUIDA, catalogo, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import contributiJson from '../../src/data/contributi.json';
import { CONTRIBUTI, MAPPA_VERIFICATA, MUSCOLI, fasciaDi, primario, serieSettimanali } from '../../src/dominio/muscoli.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { dominioSu, scheda } from './aiuti.ts';

const IDS = new Set<string>(MUSCOLI.map((m) => m.id));
const gruppoDi = (m: IdMuscolo): string | undefined => MUSCOLI.find((x) => x.id === m)?.gruppo;

describe('MUSCOLI (bp-3 §9.1)', () => {
  it('18 muscoli con id, nome, gruppo e viste della tabella', () => {
    expect(MUSCOLI.map((m) => [m.id, m.nome, m.gruppo, m.viste.join('+')])).toEqual([
      ['quadricipiti', 'Quadricipiti', 'gambe', 'davanti'], ['adduttori', 'Adduttori', 'gambe', 'davanti'],
      ['glutei', 'Glutei', 'gambe', 'dietro'], ['femorali', 'Femorali', 'gambe', 'dietro'], ['polpacci', 'Polpacci', 'gambe', 'dietro'],
      ['trapezio', 'Trapezio', 'dorso', 'davanti+dietro'], ['dorso-alto', 'Dorso alto (romboidi)', 'dorso', 'dietro'],
      ['dorsali', 'Dorsali', 'dorso', 'dietro'], ['lombari', 'Lombari', 'dorso', 'dietro'], ['pettorali', 'Pettorali', 'petto', 'davanti'],
      ['deltoidi-ant', 'Deltoidi anteriori', 'spalle', 'davanti'], ['deltoidi-lat', 'Deltoidi laterali', 'spalle', 'davanti+dietro'],
      ['deltoidi-post', 'Deltoidi posteriori', 'spalle', 'dietro'], ['bicipiti', 'Bicipiti', 'braccia', 'davanti'],
      ['tricipiti', 'Tricipiti', 'braccia', 'dietro'], ['avambracci', 'Avambracci', 'braccia', 'davanti+dietro'],
      ['addominali', 'Addominali', 'core', 'davanti'], ['obliqui', 'Obliqui', 'core', 'davanti'],
    ]);
    expect(IDS.size).toBe(18);
    expect(Object.isFrozen(MUSCOLI)).toBe(true);
  });
});

describe('data/contributi.json (C-12, bp-3 §9.2)', () => {
  const grezzo = contributiJson as Record<string, Record<string, unknown>>;
  it('ogni chiave è un muscolo noto e ogni peso è 1 o 0,5', () => {
    for (const [id, c] of Object.entries(grezzo)) {
      expect(Object.keys(c).length, id).toBeGreaterThan(0);
      for (const [m, p] of Object.entries(c)) {
        expect(IDS.has(m), id + ' › ' + m).toBe(true);
        expect([1, 0.5], id + ' › ' + m).toContain(p);
      }
    }
  });
  it('i 30 id di S1 e S2 hanno tutti i contributi', () => {
    const ids = [scheda(1), scheda(2)].flatMap((sc) => sc.giorni.flatMap((g) => g.esercizi.map((e) => e.id)));
    expect(ids).toHaveLength(30);
    for (const id of ids) expect(Object.hasOwn(CONTRIBUTI, id), id).toBe(true);
  });
  it('nessuna chiave orfana: ogni chiave è un esercizio di una scheda del catalogo completo (§7.6 passo 3)', () => {
    const tutti = new Set(catalogo.schede.flatMap((sc) => sc.giorni.flatMap((g) => g.esercizi.map((e) => e.id))));
    for (const id of Object.keys(CONTRIBUTI)) expect(tutti.has(id), id).toBe(true);
  });
  it('ogni esercizio di S1 e S2 ha un solo primario e sta nel gruppo dell\'esercizio', () => {
    for (const sc of [scheda(1), scheda(2)]) {
      for (const e of sc.giorni.flatMap((g) => g.esercizi)) {
        const c = CONTRIBUTI[e.id] ?? {};
        const primari = (Object.keys(c) as IdMuscolo[]).filter((m) => c[m] === 1);
        expect(primari, e.id).toHaveLength(1);
        expect(gruppoDi(primari[0] ?? 'glutei'), e.id).toBe(e.gruppo);
        expect(primario(e.id)).toBe(primari[0]);
      }
    }
  });
  it('alcune righe della tabella', () => {
    expect(CONTRIBUTI['rematore-inclinata']).toEqual({ 'dorso-alto': 1, dorsali: 0.5, 'deltoidi-post': 0.5, bicipiti: 0.5 });
    expect(CONTRIBUTI['stacchi-rumeni']).toEqual({ femorali: 1, glutei: 0.5, lombari: 0.5 });
    expect(CONTRIBUTI['shoulder-press']).toEqual({ 'deltoidi-ant': 1, 'deltoidi-lat': 0.5, tricipiti: 0.5 });
    expect(CONTRIBUTI['push-up-ginocchia']).toEqual({ pettorali: 1, tricipiti: 0.5, 'deltoidi-ant': 0.5 });
  });
  it('congelati, mappa da verificare, primario null per un id sconosciuto', () => {
    expect(Object.isFrozen(CONTRIBUTI)).toBe(true);
    expect(Object.isFrozen(CONTRIBUTI['hack-squat'])).toBe(true);
    expect(MAPPA_VERIFICATA).toBe(false);
    expect(primario('non-esiste')).toBeNull();
    expect(primario('constructor')).toBeNull();
  });
});

describe('fasciaDi (bp-3 §9.3)', () => {
  it('0 · meno di 5 · da 5 a meno di 10 · 10 e oltre, sul valore esatto', () => {
    expect([-1, 0, 0.5, 4.5, 4.99, 5, 9.5, 9.99, 10, 30].map(fasciaDi)).toEqual([0, 0, 1, 1, 1, 2, 2, 2, 3, 3]);
  });
});

const sed = (id: string, data: string, esercizi: Sessione['esercizi'], extra: Partial<Sessione> = {}): Sessione =>
  ({ ...seduta({ id, data, settimana: 6, giorno: 'A', scheda: 2, esercizi }), ...extra });

describe('serieSettimanali (bp-3 §9.3)', () => {
  const quattro = [S(20, 6), S(20, 6), S(20, 6), S(20, 9)];
  it('finestra 7 giorni: [rif − 6, rif], serie × peso, nomi dal catalogo', () => {
    const d = dominioSu([
      sed('fuori-prima', '2026-11-13', { 'hack-squat': quattro }),
      sed('primo', '2026-11-14', { 'hack-squat': [...quattro, S(20, 6, false)] }),
      sed('ultimo', '2026-11-20', { 'distensioni-manubri': [S(14, 6), S(14, 6)] }),
      sed('fuori-dopo', '2026-11-21', { 'hack-squat': quattro }),
    ]);
    const m = serieSettimanali(d, '2026-11-20', '7g', null);
    expect(m).toMatchObject({ dal: '2026-11-14', al: '2026-11-20', finestra: '7g', sedute: 2, esclusi: [] });
    expect(m.voci.quadricipiti).toEqual({ id: 'quadricipiti', serie: 4, fascia: 1, da: [{ exId: 'hack-squat', nome: 'Hack squat', serie: 4, peso: 1 }] });
    expect(m.voci.glutei.serie).toBe(2);
    expect(m.voci.pettorali.serie).toBe(2);
    expect(m.voci.tricipiti).toMatchObject({ serie: 1, fascia: 1 });
    expect(m.voci.polpacci).toEqual({ id: 'polpacci', serie: 0, fascia: 0, da: [] });
    expect(Object.keys(m.voci)).toEqual(MUSCOLI.map((x) => x.id));
  });
  it('media 4 settimane: [rif − 27, rif], poi diviso 4 (anche i contributi mostrati)', () => {
    const d = dominioSu([
      sed('a', '2026-10-23', { 'leg-ext-mono': [S(20, 10), S(20, 10), S(20, 10)] }),
      sed('b', '2026-10-24', { 'leg-ext-mono': [S(20, 10), S(20, 10), S(20, 10)] }),
      sed('c', '2026-11-20', { 'hack-squat': quattro }),
    ]);
    const m = serieSettimanali(d, '2026-11-20', 'media4', null);
    expect(m).toMatchObject({ dal: '2026-10-24', al: '2026-11-20', sedute: 2, finestra: 'media4' });
    expect(m.voci.quadricipiti.serie).toBe((3 + 4) / 4);
    expect(m.voci.quadricipiti.da).toEqual([
      { exId: 'hack-squat', nome: 'Hack squat', serie: 1, peso: 1 },
      { exId: 'leg-ext-mono', nome: 'Leg extension monogamba', serie: 0.75, peso: 1 },
    ]);
    expect(m.voci.glutei.serie).toBe(0.5);
  });
  it('chiuse senza serie e aperte fuori: escluse; la seduta in corso sì (la mappa si accende in sala)', () => {
    const inCorso = sed('oggi', '2026-11-20', { 'hack-squat': [S(20, 6), S(20, 6)] }, { chiusa: false });
    const vecchiaAperta = sed('aperta', '2026-11-18', { 'hack-squat': quattro }, { chiusa: false });
    const vuota = sed('vuota', '2026-11-19', { 'hack-squat': [S(20, 6, false)] });
    const d = dominioSu([inCorso, vecchiaAperta, vuota]);
    expect(serieSettimanali(d, '2026-11-20', '7g', null)).toMatchObject({ sedute: 0, voci: { quadricipiti: { serie: 0 } } });
    const m = serieSettimanali(d, '2026-11-20', '7g', inCorso);
    expect(m.sedute).toBe(1);
    expect(m.voci.quadricipiti.serie).toBe(2);
    const senzaSerie = sed('nuova', '2026-11-20', { 'hack-squat': [S(20, 6, false)] }, { chiusa: false });
    expect(serieSettimanali(dominioSu([senzaSerie]), '2026-11-20', '7g', senzaSerie).sedute).toBe(0);
  });
  it('RT esclusi e riportati (serie libere, nessuna stima); esercizi a tempo contano le serie', () => {
    const s1 = seduta({ id: 'b', data: '2026-10-07', settimana: 6, giorno: 'B', scheda: 1,
      esercizi: { 'curl-manubri': [S(8, 10), S(6, 12)] }, rt: { 'push-up-ginocchia': { reps: 40, sec: 420, start: null } } });
    const s2 = seduta({ id: 'a', data: '2026-10-05', settimana: 6, giorno: 'A', scheda: 1, esercizi: { plank: [S(0, 30), S(0, 30), S(0, 30)] } });
    const m = serieSettimanali(dominioSu([s1, s2]), '2026-10-07', '7g', null);
    expect(m.esclusi).toEqual([{ exId: 'push-up-ginocchia', nome: 'Push up con ginocchia a terra', motivo: 'rt' }]);
    expect(m.voci.pettorali.serie).toBe(0);
    expect(m.voci.addominali.serie).toBe(3);
    expect(m.voci.obliqui.serie).toBe(1.5);
    expect(m.voci.bicipiti.serie).toBe(2);
  });
  it('un esercizio senza contributi (scheda nuova) non è un errore: esclusi con motivo senza-mappa', () => {
    const s3: SchedaDef = {
      id: 3, nome: 'Scheda 3', obiettivo: 'Prova', sedute: 2, inizio: '2026-11-23', fine: '2027-01-03', settimane: 6,
      riscaldamento: [], stretching: { min: 5, d: 'Allungamento' },
      giorni: [{ id: 'A', nome: 'Giorno A', esercizi: [
        { id: 'esercizio-nuovo', n: 'Esercizio nuovo', gruppo: 'gambe', rec: 90, recTxt: '1:30', tipo: 'carico', w: [[[20, 8], [20, 8]]] },
        { id: 'leg-press-3', n: 'Leg press nuova', gruppo: 'gambe', rec: 90, recTxt: '1:30', tipo: 'carico', w: [[[60, 10]]] },
      ] }],
    };
    const cat = creaCatalogo([scheda(1), scheda(2), s3], FIG, GUIDA);
    const s = seduta({ id: 'x', data: '2026-11-24', settimana: 1, giorno: 'A', scheda: 3,
      esercizi: { 'esercizio-nuovo': [S(20, 8), S(20, 8)], 'hack-squat': [S(10, 6)], 'id-sconosciuto': [S(5, 5)] } });
    const m = serieSettimanali(dominioSu([s], cat), '2026-11-24', '7g', null);
    expect(m.esclusi).toEqual([
      { exId: 'esercizio-nuovo', nome: 'Esercizio nuovo', motivo: 'senza-mappa' },
      { exId: 'id-sconosciuto', nome: 'id-sconosciuto', motivo: 'senza-mappa' },
    ]);
    expect(m.voci.quadricipiti.serie).toBe(1);
    expect(m.sedute).toBe(1);
  });
  it('fascia sul valore esatto (8,5 → 5–9,5), contributi dal più grande', () => {
    const d = dominioSu([sed('a', '2026-11-20', {
      'shoulder-press': [S(12, 6), S(12, 6), S(12, 6)], 'distensioni-manubri': [S(14, 6), S(14, 6), S(14, 6), S(14, 6)],
      'dip-assistiti': [S(-35, 6), S(-35, 6), S(-35, 6), S(-35, 6)], 'push-up-sbarra': [S(null, 6), S(null, 6), S(null, 6)],
    })]);
    const m = serieSettimanali(d, '2026-11-20', '7g', null);
    expect(m.voci['deltoidi-ant'].serie).toBe(3 + 5.5);        // shoulder press 3 × 1 + 11 serie di petto × ½
    expect(m.voci.tricipiti.serie).toBe(7);
    expect(m.voci['deltoidi-ant'].fascia).toBe(2);
    expect(m.voci['deltoidi-ant'].da.map((x) => x.exId)).toEqual(['shoulder-press', 'distensioni-manubri', 'dip-assistiti', 'push-up-sbarra']);
  });
});
