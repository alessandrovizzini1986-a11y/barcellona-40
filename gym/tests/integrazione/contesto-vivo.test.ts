// Contesto vivo (contratto §3.14, §4.4; INV-028, N-08, N-12, C-04, C-05): mezzanotte con e senza seduta in corso,
// cambio di scheda, tick di 30 s, sospensione, rientro da visibilità e da `focus` senza cambio di visibilità (col vero
// pwa/ciclo-vita.ts e il suo antirimbalzo). Dominio vero sul catalogo dell'app, dati sintetici, orologio finto.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { targetTxt } from '../../src/dominio/target.ts';
import { sessioneInCorso } from '../../src/persistenza/bonifica.ts';
import { registraCicloVita } from '../../src/pwa/ciclo-vita.ts';
import { creaContestoVivo } from '../../src/app/contesto-vivo.ts';
import { creaOrologioFinto, type OrologioFinto } from '../fabbrica/orologio-finto.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';

/** Domenica della settimana 5 della Scheda 2 (inizio 12/10/2026): alle 23:50, dieci minuti alla settimana 6. */
const DOMENICA_S2 = '2026-11-15T23:50:00+01:00';
/** Ultimo giorno della Scheda 1 (31/08 → 11/10/2026, settimana 6): dopo mezzanotte il calendario dice Scheda 2. */
const FINE_S1 = '2026-10-11T23:50:00+02:00';

function prova(ora: string, sessioni: Sessione[] = []) {
  const o: OrologioFinto = creaOrologioFinto(ora);
  const stato = { sessioni };
  const dominio = creaDominio(catalogo, () => stato.sessioni);
  const conti = { cambi: 0, tick: 0 };
  const cv = creaContestoVivo({
    dominio, adesso: o.ora, inCorso: () => sessioneInCorso({ sessioni: stato.sessioni, luoghi: [], pref: { geo: null }, note: {},
      resoconti: {}, quarantena: [], v: 4 }, o.ora()),
    pianifica: o.pianifica, annulla: o.annulla,
    suCambio: () => { conti.cambi++; }, suTick: () => { conti.tick++; },
  });
  return { o, stato, dominio, cv, conti };
}

/** Seduta aperta iniziata alle 23:40 del giorno, con una serie fatta. */
const inCorso = (data: string, scheda: number, settimana: number, inizio: string, ex: string): Sessione =>
  seduta({ id: data + '-in-corso', data, scheda, settimana, giorno: 'A', chiusa: false, inizio: new Date(inizio).getTime(),
    esercizi: { [ex]: [S(10, 6), S(null, null, false)] } });

describe('mezzanotte (setTimeout a prossimaMezzanotte + 1 s, §4.4)', () => {
  it('senza seduta in corso: domenica 23:50 settimana 5 → lunedì settimana 6, un solo cambio', () => {
    const { o, dominio, cv, conti } = prova(DOMENICA_S2);
    cv.avvia();
    expect(cv.contesto()).toMatchObject({ oggi: '2026-11-15', settimana: 5, daSeduta: null });
    expect(cv.contesto().scheda.id).toBe(2);
    const sc = cv.contesto().scheda;
    expect(cv.contesto().schedaSettimana).toEqual(dominio.schedaSettimana(5, sc));
    o.avanza(9 * 60_000);                                    // 23:59: niente di nuovo
    expect(conti.cambi).toBe(0);
    o.avanza(61_000 + 1000);                                  // 00:00:02
    expect(cv.contesto()).toMatchObject({ oggi: '2026-11-16', settimana: 6, daSeduta: null });
    expect(conti.cambi).toBe(1);
    // la scheda piatta è quella della settimana 6, e non coincide con la 5 (i target della card cambiano davvero)
    expect(cv.contesto().schedaSettimana).toEqual(dominio.schedaSettimana(6, sc));
    expect(cv.contesto().schedaSettimana).not.toEqual(dominio.schedaSettimana(5, sc));
  });

  it('con seduta in corso (C-05): dopo mezzanotte cambia solo oggi; settimana e scheda restano quelle della seduta', () => {
    const ses = inCorso('2026-11-15', 2, 5, '2026-11-15T23:40:00+01:00', 'hack-squat');
    const { o, stato, cv, conti } = prova(DOMENICA_S2, [ses]);
    cv.avvia();
    expect(cv.contesto()).toMatchObject({ settimana: 5, daSeduta: ses.id, fuori: '' });
    o.avanza(11 * 60_000);
    expect(cv.contesto()).toMatchObject({ oggi: '2026-11-16', settimana: 5, daSeduta: ses.id });
    expect(cv.contesto().scheda.id).toBe(2);
    expect(conti.cambi).toBe(1);                              // oggi è cambiato: l'intestazione si aggiorna
    // chiusa la seduta il Contesto torna al calendario
    stato.sessioni = [{ ...ses, chiusa: true, fine: o.ora() }];
    expect(cv.ricalcola()).toBe(true);
    expect(cv.contesto()).toMatchObject({ settimana: 6, daSeduta: null });
    expect(cv.ricalcola()).toBe(false);                       // idempotente
  });

  it('cambio di scheda (E-PQ-03): senza seduta S1 → S2 settimana 1; con la seduta di S1 in corso resta S1', () => {
    const senza = prova(FINE_S1);
    senza.cv.avvia();
    expect(senza.cv.contesto().scheda.id).toBe(1);
    senza.o.avanza(11 * 60_000);
    expect(senza.cv.contesto().scheda.id).toBe(2);
    expect(senza.cv.contesto().settimana).toBe(1);

    const ses = inCorso('2026-10-11', 1, 6, '2026-10-11T23:40:00+02:00', 'leg-press');
    const con = prova(FINE_S1, [ses]);
    con.cv.avvia();
    con.o.avanza(11 * 60_000);
    expect(con.cv.contesto().oggi).toBe('2026-10-12');
    expect(con.cv.contesto().scheda.id).toBe(1);
    expect(con.cv.contesto()).toMatchObject({ settimana: 6, daSeduta: ses.id });
  });

  it('una seduta «dimenticata» di giorni fa non tiene il Contesto (C-16)', () => {
    const vecchia = inCorso('2026-11-10', 2, 5, '2026-11-10T18:00:00+01:00', 'hack-squat');
    const { cv } = prova(DOMENICA_S2, [vecchia]);
    expect(cv.contesto().daSeduta).toBeNull();
  });
});

describe('tick di 30 s, sospensione, avvio', () => {
  it('un tick ogni 30 s (intestazione e Focus Bar) senza cambi del Contesto; sospendi non lascia timeout', () => {
    const { o, cv, conti } = prova('2026-11-20T18:00:00+01:00');
    cv.avvia();
    expect(conti.tick).toBe(1);                               // avvia aggiorna subito
    o.avanza(90_000);
    expect(conti.tick).toBe(4);
    expect(conti.cambi).toBe(0);
    expect(o.pendenti()).toBe(2);                             // tick + mezzanotte
    cv.sospendi();
    expect(o.pendenti()).toBe(0);
    o.avanza(120_000);
    expect(conti.tick).toBe(4);
    cv.avvia();
    cv.avvia();                                               // idempotente: niente doppioni
    expect(o.pendenti()).toBe(2);
  });

  it('contesto() segue dominio.invalida(): scheda piatta riletta dalla cache nuova', () => {
    const { dominio, cv } = prova('2026-11-20T18:00:00+01:00');
    const prima = cv.contesto();
    dominio.invalida();
    expect(cv.contesto().rev).toBe(dominio.rev);
    expect(cv.contesto()).not.toBe(prima);
  });
});

describe('rientro col vero ciclo di vita (C-04, C-15, N-12)', () => {
  /** document e window finti: EventTarget di Node con visibilityState comandabile. */
  function pagina() {
    const vis: { visibilityState: 'visible' | 'hidden' } = { visibilityState: 'visible' };
    const doc = Object.assign(new EventTarget(), vis);
    const win = new EventTarget();
    return { doc, win };
  }

  it('focus senza cambio di visibilità ricalcola: orologio saltato oltre mezzanotte senza timer → settimana 6', () => {
    const { o, cv, conti } = prova(DOMENICA_S2);
    const { doc, win } = pagina();
    cv.avvia();
    registraCicloVita({ visibile: () => { cv.avvia(); }, nascosta: () => { cv.sospendi(); } },
      doc as unknown as Document, win as unknown as Window, o.ora);
    o.imposta(new Date('2026-11-16T00:10:00+01:00').getTime());   // il telefono ha dormito: nessun timeout è scattato
    expect(cv.contesto().settimana).toBe(5);
    win.dispatchEvent(new Event('focus'));
    expect(cv.contesto()).toMatchObject({ oggi: '2026-11-16', settimana: 6 });
    expect(conti.cambi).toBe(1);
  });

  it('nascosta → sospende; visibile → ricalcola; focus subito dopo è lo stesso rientro (antirimbalzo 250 ms)', () => {
    const { o, cv, conti } = prova(DOMENICA_S2);
    const { doc, win } = pagina();
    cv.avvia();
    registraCicloVita({ visibile: () => { cv.avvia(); }, nascosta: () => { cv.sospendi(); } },
      doc as unknown as Document, win as unknown as Window, o.ora);
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(o.pendenti()).toBe(0);
    o.imposta(new Date('2026-11-16T07:00:00+01:00').getTime());
    doc.visibilityState = 'visible';
    const tickPrima = conti.tick;
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('focus'));
    expect(conti.tick).toBe(tickPrima + 1);
    expect(cv.contesto()).toMatchObject({ oggi: '2026-11-16', settimana: 6 });
    expect(o.pendenti()).toBe(2);
  });
});

/* E-PQ-02 vuole il carico «calcolato con targetSerie del dominio sulla fixture, non scritto a mano», ma un E2E non può
   importare il dominio (import.meta.glob, tsconfig.node.json): come per l'oro del ripristino di P06, i valori stanno in
   oro/settimana-e2e.json, che settimana.spec.ts legge con node:fs, e qui si ricalcolano col dominio vero. */
describe('oro di settimana.spec.ts: target di hack-squat in settimana 1 e 2 sulla fixture', () => {
  interface Oro { esercizio: string; ora: { domenica: string; lunedi: string }; fixture: Sessione[];
    attesi: Record<string, { kg: number | null; targetTxt: string }> }
  const oro = JSON.parse(readFileSync(new URL('./oro/settimana-e2e.json', import.meta.url), 'utf8')) as Oro;

  it('i valori del file sono quelli del dominio, e cambiano fra le due settimane', () => {
    const d = creaDominio(catalogo, () => oro.fixture);
    const e = catalogo.defById(oro.esercizio);
    if (!e) throw new Error('esercizio sconosciuto');
    for (const w of [1, 2]) {
      const t = d.targetSerie(e, w)[0];
      expect({ kg: t && 'kg' in t ? t.kg : null, targetTxt: targetTxt(d.appiattisci(e, w)) }).toEqual(oro.attesi[String(w)]);
    }
    expect(oro.attesi['1']?.kg).not.toBe(oro.attesi['2']?.kg);
  });

  it('le due ore cadono a cavallo della mezzanotte fra la settimana 1 e la 2 della Scheda 2', () => {
    const o = creaOrologioFinto(oro.ora.domenica);
    const d = creaDominio(catalogo, () => oro.fixture);
    const cv = creaContestoVivo({ dominio: d, adesso: o.ora, inCorso: () => null, pianifica: o.pianifica, annulla: o.annulla, suCambio: () => undefined });
    expect([cv.contesto().scheda.id, cv.contesto().settimana]).toEqual([2, 1]);
    o.imposta(new Date(oro.ora.lunedi).getTime());
    cv.ricalcola();
    expect([cv.contesto().scheda.id, cv.contesto().settimana]).toEqual([2, 2]);
  });
});
