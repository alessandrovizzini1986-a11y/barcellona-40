// validaCatalogo (bp-4 §3.4): il catalogo vero è pulito; ogni regola ha almeno un caso negativo su copie mutate.
import { describe, expect, it } from 'vitest';
import { aggiungiGiorni } from '../../src/catalogo/calendario.ts';
import { FIG, GUIDA, SCHEDE } from '../../src/catalogo/catalogo.ts';
import { validaCatalogo, type ProblemaCatalogo } from '../../src/catalogo/valida.ts';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call */
type Mutabile = any;
const schede = (): Mutabile => structuredClone(SCHEDE) as Mutabile;
const fig = (): Mutabile => structuredClone(FIG) as Mutabile;
const guida = (): Mutabile => structuredClone(GUIDA) as Mutabile;
/** Esercizio per id dentro una copia. */
const es = (sc: Mutabile, id: string): Mutabile => {
  for (const s of sc) for (const g of s.giorni) for (const e of g.esercizi) if (e.id === id) return e;
  throw new Error('manca ' + id);
};

const errori = (p: ProblemaCatalogo[]): ProblemaCatalogo[] => p.filter((x) => x.gravita === 'errore');
const avvisi = (p: ProblemaCatalogo[]): ProblemaCatalogo[] => p.filter((x) => x.gravita === 'avviso');
/** Esattamente i problemi attesi: gravità, percorso (contiene) e messaggio (regex). */
function trova(p: ProblemaCatalogo[], gravita: 'errore' | 'avviso', percorso: string, messaggio: RegExp): void {
  expect(p.some((x) => x.gravita === gravita && x.percorso.includes(percorso) && messaggio.test(x.messaggio)),
    JSON.stringify(p, null, 1)).toBe(true);
}
function valida(sc: Mutabile = schede(), f: Mutabile = fig(), g: Mutabile = guida()): ProblemaCatalogo[] {
  return validaCatalogo(sc, f, g);
}

describe('catalogo vero', () => {
  it('nessun problema, né errori né avvisi', () => {
    expect(validaCatalogo(SCHEDE, FIG, GUIDA)).toEqual([]);
  });
  it('percorsi in italiano: scheda-2 › giorni[B] › esercizi[dip-assistiti] › prog.settScala', () => {
    const sc = schede();
    es(sc, 'dip-assistiti').prog.settScala = 9;
    expect(errori(valida(sc))).toEqual([
      { percorso: 'scheda-2 › giorni[B] › esercizi[dip-assistiti] › prog.settScala', messaggio: 'deve stare fra 1 e settimane', gravita: 'errore' },
    ]);
  });
});

describe('regola 1: schede', () => {
  it('elenco vuoto o non elenco', () => {
    trova(validaCatalogo([], FIG, GUIDA), 'errore', 'schede', /non vuoto/);
    trova(validaCatalogo({}, FIG, GUIDA), 'errore', 'schede', /non vuoto/);
  });
  it('id ripetuti o non crescenti', () => {
    const sc = schede();
    sc[1].id = 1;
    trova(valida(sc), 'errore', 'scheda-1 › id', /unici e crescenti/);
  });
  it('inizio dopo fine', () => {
    const sc = schede();
    sc[0].fine = '2026-08-01';
    trova(valida(sc), 'errore', 'scheda-1', /inizio deve precedere fine/);
  });
  it('fine ≠ inizio + 7·settimane − 1', () => {
    const sc = schede();
    sc[1].fine = '2026-11-23';
    trova(valida(sc), 'errore', 'scheda-2 › fine', /7·settimane/);
  });
  it('sovrapposte o fuori ordine', () => {
    const sc = schede();
    sc[1].inizio = '2026-10-05';
    sc[1].fine = '2026-11-15';
    trova(valida(sc), 'errore', 'scheda-2 › inizio', /non sovrapporsi/);
  });
  it('sedute ≠ numero di giorni: avviso', () => {
    const sc = schede();
    sc[0].sedute = 3;
    const p = valida(sc);
    expect(errori(p)).toEqual([]);
    trova(p, 'avviso', 'scheda-1 › sedute', /numero di giorni/);
  });
  it('campi mancanti della scheda', () => {
    const sc = schede();
    delete sc[0].stretching;
    sc[0].riscaldamento = [{ n: 'X' }];
    trova(valida(sc), 'errore', 'scheda-1 › stretching', /min, d/);
    trova(valida(sc), 'errore', 'scheda-1 › riscaldamento', /n, min, d/);
  });
});

describe('regola 2: id esercizio unici fra le schede', () => {
  it('lo stesso id in due schede', () => {
    const sc = schede();
    es(sc, 'chin-up').id = 'leg-press';
    trova(valida(sc), 'errore', 'esercizi[leg-press] › id', /già usato in scheda-1/);
  });
});

describe('regola 3: tipo, gruppo, rec, testi', () => {
  it('tipo e gruppo sconosciuti, rec negativo, nome vuoto', () => {
    const sc = schede();
    const e = es(sc, 'leg-press');
    e.tipo = 'peso';
    e.gruppo = 'collo';
    e.rec = -1;
    e.n = ' ';
    const p = valida(sc);
    trova(p, 'errore', 'esercizi[leg-press] › tipo', /carico, tempo o rt/);
    trova(p, 'errore', 'esercizi[leg-press] › gruppo', /gruppo sconosciuto/);
    trova(p, 'errore', 'esercizi[leg-press] › rec', /≥ 0/);
    trova(p, 'errore', 'esercizi[leg-press] › n', /testo mancante/);
  });
});

describe('regola 4: uno e uno solo fra w, prog, rt*', () => {
  it('rt con w', () => {
    const sc = schede();
    es(sc, 'push-up-ginocchia').w = [[[0, 10]]];
    trova(valida(sc), 'errore', 'esercizi[push-up-ginocchia]', /né w né prog/);
  });
  it('rt con rtLimite a zero', () => {
    const sc = schede();
    es(sc, 'push-up-ginocchia').rtLimite = 0;
    trova(valida(sc), 'errore', 'esercizi[push-up-ginocchia] › rtLimite', /> 0/);
  });
  it('prog insieme a w', () => {
    const sc = schede();
    es(sc, 'hack-squat').w = es(sc, 'chin-up').w;
    trova(valida(sc), 'errore', 'esercizi[hack-squat]', /prog e w si escludono/);
  });
  it('né w né prog', () => {
    const sc = schede();
    delete es(sc, 'leg-press').w;
    trova(valida(sc), 'errore', 'esercizi[leg-press] › w', /obbligatorio/);
  });
  it('campi rt su un esercizio a carico', () => {
    const sc = schede();
    es(sc, 'leg-press').rtBase = 30;
    trova(valida(sc), 'errore', 'esercizi[leg-press]', /solo per tipo rt/);
  });
});

describe('regola 5: settimane e righe', () => {
  it('meno settimane della scheda: avviso; di più: errore', () => {
    const sc = schede();
    es(sc, 'leg-press').w.pop();
    const p = valida(sc);
    expect(errori(p)).toEqual([]);
    trova(p, 'avviso', 'esercizi[leg-press] › w', /meno settimane/);
    const sc2 = schede();
    es(sc2, 'leg-press').w.push([[90, 10]]);
    trova(valida(sc2), 'errore', 'esercizi[leg-press] › w', /più settimane/);
  });
  it('settimana vuota', () => {
    const sc = schede();
    es(sc, 'leg-press').w[2] = [];
    trova(valida(sc), 'errore', 'esercizi[leg-press] › w[2]', /vuota/);
  });
  it("'max' fuori dalla seconda posizione, forme non ammesse", () => {
    const sc = schede();
    const w = es(sc, 'lat-prona').w;
    w[0][3] = [30, 'max', 12];
    w[0][2] = [40];
    w[1][0] = [null, 'max'];
    w[1][1] = ['30', 10];
    const p = valida(sc);
    trova(p, 'errore', 'esercizi[lat-prona] › w[0][3]', /'max' solo nella forma/);
    trova(p, 'errore', 'esercizi[lat-prona] › w[0][2]', /2 o 3 elementi/);
    trova(p, 'errore', 'esercizi[lat-prona] › w[1][0]', /non è una forma ammessa/);
    trova(p, 'errore', 'esercizi[lat-prona] › w[1][1]', /carico numero o null/);
  });
  it('ripMax ≤ rip', () => {
    const sc = schede();
    es(sc, 'push-down').w[0][0] = [12.5, 12, 10];
    trova(valida(sc), 'errore', 'esercizi[push-down] › w[0][0]', /ripMax/);
  });
  it('carico negativo senza assist, null senza corpo, tempo con carico ≠ 0', () => {
    const sc = schede();
    delete es(sc, 'pull-up-ass').assist;
    delete es(sc, 'chin-up').corpo;
    es(sc, 'plank').w[0][0] = [5, 30];
    const p = valida(sc);
    trova(p, 'errore', 'esercizi[pull-up-ass] › w[0][0]', /negativo solo con assist/);
    trova(p, 'errore', 'esercizi[chin-up] › w[0][0]', /null solo con corpo/);
    trova(p, 'errore', 'esercizi[plank] › w[0][0]', /carico 0/);
  });
});

describe('regola 6: progressioni', () => {
  it('kgMax: base, passo, soglia ≤ rip, serie', () => {
    const sc = schede();
    Object.assign(es(sc, 'hack-squat').prog, { base: 0, passo: -1, soglia: 6, serie: 0 });
    const p = valida(sc);
    for (const c of ['base', 'passo', 'soglia', 'serie']) trova(p, 'errore', 'esercizi[hack-squat] › prog.' + c, /deve/);
  });
  it('dip: base ≥ 0, senza assist, ripScala ≤ rip, passoKg', () => {
    const sc = schede();
    const e = es(sc, 'dip-assistiti');
    Object.assign(e.prog, { base: 5, ripScala: 6, passoKg: 0 });
    delete e.assist;
    const p = valida(sc);
    trova(p, 'errore', 'prog.base', /< 0/);
    trova(p, 'errore', 'esercizi[dip-assistiti] › assist', /richiede assist/);
    trova(p, 'errore', 'prog.ripScala', /> rip/);
    trova(p, 'errore', 'prog.passoKg', /> 0/);
  });
  it('tipo di progressione sconosciuto; regola mancante: avviso', () => {
    const sc = schede();
    es(sc, 'stacchi-rumeni').prog.tipo = 'lineare';
    delete es(sc, 'hack-squat').regola;
    const p = valida(sc);
    trova(p, 'errore', 'esercizi[stacchi-rumeni] › prog.tipo', /kgMax o dip/);
    trova(p, 'avviso', 'esercizi[hack-squat] › regola', /senza regola/);
  });
});

describe('regola 7: superset', () => {
  it('non consecutivi', () => {
    const sc = schede();
    const giorno = sc[1].giorni[0];
    const i = giorno.esercizi.findIndex((e: Mutabile) => e.id === 'push-up-sbarra');
    const [x] = giorno.esercizi.splice(i, 1);
    giorno.esercizi.push(x);
    trova(valida(sc), 'errore', 'ss A5', /consecutivi/);
  });
  it('un solo esercizio nel superset', () => {
    const sc = schede();
    es(sc, 'push-up-sbarra').ss = 'Z9';
    const p = valida(sc);
    trova(p, 'errore', 'ss A5', /esattamente due/);
    trova(p, 'errore', 'ss Z9', /esattamente due/);
  });
  it('ssPos scambiati, giri diversi, settimane con un numero di righe ≠ giri', () => {
    const sc = schede();
    es(sc, 'curl-ez').ssPos = 2;
    es(sc, 'french-press-ez').giri = 4;
    es(sc, 'shoulder-press').w[0].push([12, 6, 8]);
    const p = valida(sc);
    trova(p, 'errore', 'ss A6', /ssPos 1 e 2/);
    trova(p, 'errore', 'ss A6', /stesso giri/);
    trova(p, 'errore', 'ss B5', /giri righe/);
  });
  it('ssRec mancante sul primo: avviso; ssPos senza ss: errore', () => {
    const sc = schede();
    delete es(sc, 'push-down-corda').ssRec;
    es(sc, 'leg-press').giri = 3;
    const p = valida(sc);
    trova(p, 'avviso', 'ss B6', /ssRec/);
    trova(p, 'errore', 'esercizi[leg-press]', /solo con ss/);
  });
});

describe('regola 8: passo, doppio, uni, perMano', () => {
  it('passo non positivo, doppio con perMano, valori sconosciuti', () => {
    const sc = schede();
    es(sc, 'curl-ez').passo = 0;
    es(sc, 'curl-manubri').doppio = 'mano';
    es(sc, 'leg-curl-mono').uni = 'piede';
    es(sc, 'shoulder-press').doppio = 'tre';
    const p = valida(sc);
    trova(p, 'errore', 'esercizi[curl-ez] › passo', /> 0/);
    trova(p, 'errore', 'esercizi[curl-manubri]', /si escludono/);
    trova(p, 'errore', 'esercizi[leg-curl-mono] › uni', /gamba o braccio/);
    trova(p, 'errore', 'esercizi[shoulder-press] › doppio', /lato o mano/);
  });
});

describe('regola 9: FIG', () => {
  it('chiave senza esercizio, una posa sola', () => {
    const f = fig();
    f['fantasma'] = f['hack-squat'];
    f['chin-up'] = [f['chin-up'][0]];
    const p = valida(schede(), f);
    trova(p, 'errore', 'figure › fantasma', /non esiste/);
    trova(p, 'errore', 'figure › chin-up', /due pose/);
  });
  it('punti fuori da [0, 100], arm e leg con i punti sbagliati, parti e attrezzi non ammessi', () => {
    const f = fig();
    const [a, b] = f['hack-squat'];
    a.h = [120, 10];
    a.arm = [[1, 2]];
    b.leg = [[1, 2], [3, 4]];
    b.hi = ['testa'];
    b.eq = [['l', 1, 2, 3], ['z', 1, 2]];
    const p = valida(schede(), f);
    trova(p, 'errore', 'figure › hack-squat[0] › h', /\[0, 100\]/);
    trova(p, 'errore', 'figure › hack-squat[0] › arm', /due punti/);
    trova(p, 'errore', 'figure › hack-squat[1] › leg', /tre punti/);
    trova(p, 'errore', 'figure › hack-squat[1] › hi', /parti ammesse/);
    trova(p, 'errore', 'figure › hack-squat[1] › eq[0]', /arità/);
    trova(p, 'errore', 'figure › hack-squat[1] › eq[1]', /arità/);
  });
});

describe('regola 10: GUIDA', () => {
  it('chiave senza esercizio, come vuoto, occhio con frase vuota', () => {
    const g = guida();
    g['fantasma'] = g['hack-squat'];
    g['chin-up'].come = [];
    g['curl-ez'].occhio = ['ok', ''];
    const p = valida(schede(), fig(), g);
    trova(p, 'errore', 'guida › fantasma', /non esiste/);
    trova(p, 'errore', 'guida › chin-up › come', /frasi non vuote/);
    trova(p, 'errore', 'guida › curl-ez › occhio', /frasi non vuote/);
  });
});

describe('regola 11: figura e guida vanno in coppia', () => {
  it('figura senza guida e guida senza figura: avvisi', () => {
    const f = fig(), g = guida();
    delete g['hack-squat'];
    delete f['chin-up'];
    const p = valida(schede(), f, g);
    expect(errori(p)).toEqual([]);
    expect(avvisi(p)).toEqual([
      { percorso: 'figure › hack-squat', messaggio: 'figura senza guida', gravita: 'avviso' },
      { percorso: 'guida › chin-up', messaggio: 'guida senza figura', gravita: 'avviso' },
    ]);
  });
});

describe('scheda nuova di prova (procedura §7.6)', () => {
  it('una scheda dopo l\'ultima del repo, con id mai usati e chiavi nuove in FIG/GUIDA, non aggiunge problemi', () => {
    // Ricavata dall'ultima scheda del repo (non da «le schede sono due», C-12); il contenuto è una copia di S2.
    const ultima = SCHEDE[SCHEDE.length - 1]!;
    const id = ultima.id + 1;
    const suffisso = '-prova-' + String(id);
    const sc = schede();
    const nuova = structuredClone(sc[1]);
    const inizio = aggiungiGiorni(ultima.fine, 1);
    Object.assign(nuova, { id, nome: 'Scheda ' + String(id), inizio, fine: aggiungiGiorni(inizio, 7 * SCHEDE[1]!.settimane - 1) });
    for (const g of nuova.giorni) for (const e of g.esercizi) e.id = e.id + suffisso;
    sc.push(nuova);
    const f = fig(), g = guida();
    f['hack-squat' + suffisso] = f['hack-squat'];
    g['hack-squat' + suffisso] = g['hack-squat'];
    expect(valida(sc, f, g)).toEqual(validaCatalogo(SCHEDE, FIG, GUIDA));
  });
});

describe('Regola 13: lati alternati (side plank, richiesta del 04/12)', () => {
  it('il side plank vero ha lati e 6 serie ogni settimana', () => {
    const e = es(schede(), 'side-plank');
    expect(e.lati).toBe(true);
    for (const s of e.w) expect(s).toHaveLength(6);
  });
  it('solo su esercizi a tempo', () => {
    const sc = schede();
    es(sc, 'push-up-sbarra-emom').lati = true;
    trova(valida(sc), 'errore', 'lati', /solo true, su un esercizio a tempo/);
  });
  it('serie dispari: errore', () => {
    const sc = schede();
    es(sc, 'side-plank').w[0].pop();
    trova(valida(sc), 'errore', 'lati', /numero pari/);
  });
});
