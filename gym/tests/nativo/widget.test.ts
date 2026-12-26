// I dati del widget della Home (app Android, capacità «widget»): le tre righe di oggi e quelle che il widget mostrerà da
// domani, ricavate dallo stesso modello di «Oggi» (ui/allenamento/oggi.ts); la stella finché dura la sfida delle feste;
// mai due volte lo stesso messaggio. Scheda 3 e Scheda 2 del catalogo, sedute sintetiche.
import { describe, expect, it } from 'vitest';
import { creaWidgetNativo, datiWidget, oggiIl, rigaOggi, rigaPoi } from '../../src/app/widget-nativo.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { creaPonte } from '../../src/nativo/ponte.ts';
import type { Sessione } from '../../src/types.ts';
import type { ModelloOggi } from '../../src/ui/allenamento/oggi.ts';
import { S, aperta, banco, ms, seduta, type Banco } from '../allenamento/aiuti.ts';
import { installaPonteFinto } from '../fabbrica/ponte-finto.ts';

const chiusa = (data: string, giorno: string, settimana: number): Sessione =>
  seduta({ id: data, data, giorno, settimana, scheda: 3, esercizi: { 'vertical-leg-press': [S(140, 8)] } });
/** Sei sedute di dicembre: il 28 tocca al giorno A della settimana 5 (23 serie), e la sfida delle feste è a 6 su 8. */
const storia = [chiusa('2026-12-01', 'A', 2), chiusa('2026-12-04', 'B', 2), chiusa('2026-12-07', 'A', 3), chiusa('2026-12-11', 'B', 3),
  chiusa('2026-12-21', 'A', 4), chiusa('2026-12-22', 'B', 4)];
const LUNEDI = '2026-12-28T18:00:00';

function conPonte(b: Banco, capacita?: string[]) {
  const win = {};
  const finto = installaPonteFinto(capacita ? { capacita } : {}, win);
  return { finto, widget: creaWidgetNativo(creaPonte(win), b.s) };
}
const modello = (o: Partial<ModelloOggi>): ModelloOggi =>
  ({ stato: 'da-fare', giorno: 'A', consigliato: true, prossimo: 'A', settimana: 5, settimane: 6, serie: 23, fatte: 0, arrivo: null, dataTxt: '', capito: [], ...o });

describe('le tre righe (pure)', () => {
  it('oggi: da fare, scelto a mano, in corso, fatto', () => {
    expect(rigaOggi(modello({}))).toEqual({ sopra: 'Oggi tocca a', titolo: 'Giorno A', riga: 'Settimana 5 di 6 · 23 serie' });
    expect(rigaOggi(modello({ consigliato: false, giorno: 'B', serie: 21 }))).toEqual({ sopra: 'Oggi fai', titolo: 'Giorno B', riga: 'Settimana 5 di 6 · 21 serie' });
    expect(rigaOggi(modello({ stato: 'in-corso', fatte: 12 }))).toEqual({ sopra: 'In corso', titolo: 'Giorno A', riga: 'Settimana 5 di 6 · 23 serie' });
    expect(rigaOggi(modello({ stato: 'fatto', giorno: 'B' }))).toEqual({ sopra: 'Oggi', titolo: 'Per oggi hai finito', riga: 'La prossima volta: giorno B' });
  });
  it('poi: il giorno che tocca; una seduta ancora aperta il giorno dopo è da chiudere', () => {
    expect(rigaPoi(modello({ giorno: 'B', serie: 21 }))).toEqual({ sopra: 'Tocca a', titolo: 'Giorno B', riga: 'Settimana 5 di 6 · 21 serie' });
    expect(rigaPoi(modello({ stato: 'in-corso' }))).toEqual({ sopra: 'Da chiudere', titolo: 'Giorno A', riga: 'La seduta è rimasta aperta' });
  });
  it('senza un «Oggi» (fuori dal periodo della scheda): un titolo c\'è sempre, il guscio lo pretende', () => {
    for (const r of [rigaOggi(null), rigaPoi(null)]) expect(r).toEqual({ sopra: 'IronHorse', titolo: 'Nessuna seduta in programma', riga: '' });
  });
  it('stella: «fatte/obiettivo» finché la sfida è attiva, mai oltre l\'obiettivo; fuori dalle feste il campo non c\'è', () => {
    const sfida = (fatte: number) => ({ fatte, obiettivo: 8, ultimoGiorno: false });
    expect(datiWidget('2026-12-28', modello({}), modello({}), sfida(6))).toEqual({
      tipo: 'widget', data: '2026-12-28', stella: '6/8',
      oggi: { sopra: 'Oggi tocca a', titolo: 'Giorno A', riga: 'Settimana 5 di 6 · 23 serie' },
      poi: { sopra: 'Tocca a', titolo: 'Giorno A', riga: 'Settimana 5 di 6 · 23 serie' },
    });
    expect(datiWidget('2026-12-28', null, null, sfida(0)).stella).toBe('0/8');
    expect(datiWidget('2027-01-05', null, null, sfida(9)).stella).toBe('8/8');
    expect('stella' in datiWidget('2026-11-16', null, null, null)).toBe(false);
  });
});

describe('dai dati veri: lo stesso modello di «Oggi», per oggi e per domani', () => {
  it('28/12, seduta da fare: oggi e poi dicono il giorno A; la stella è a 6/8', () => {
    const { finto, widget } = conPonte(banco({ cat: catalogo, ora: LUNEDI, sessioni: storia }));
    widget.aggiorna();
    expect(finto.messaggi).toEqual([{
      tipo: 'widget', data: '2026-12-28', stella: '6/8',
      oggi: { sopra: 'Oggi tocca a', titolo: 'Giorno A', riga: 'Settimana 5 di 6 · 23 serie' },
      poi: { sopra: 'Tocca a', titolo: 'Giorno A', riga: 'Settimana 5 di 6 · 23 serie' },
    }]);
  });
  it('il giorno scelto a mano coi chip non arriva sul widget: resta quello che l\'app mostrerebbe aprendola', () => {
    const b = banco({ cat: catalogo, ora: LUNEDI, sessioni: storia, giorno: 'B' });
    expect(oggiIl(b.s, b.ora.adesso)).toMatchObject({ giorno: 'A', consigliato: true });
    expect(b.s.ui.giorno).toBe('B');                                  // lo stato della UI non si tocca
  });
  it('seduta in corso: «In corso»', () => {
    const inCorso = aperta({ data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 5, esercizi: { 'vertical-leg-press': [S(150, 6)] }, inizio: ms('2026-12-28T17:40:00') });
    const { finto, widget } = conPonte(banco({ cat: catalogo, ora: LUNEDI, sessioni: [...storia, inCorso] }));
    widget.aggiorna();
    expect(finto.messaggi[0]).toMatchObject({ data: '2026-12-28', oggi: { sopra: 'In corso', titolo: 'Giorno A', riga: 'Settimana 5 di 6 · 23 serie' } });
  });
  it('dopo la seduta di oggi: «Per oggi hai finito», e da domani il giorno successivo', () => {
    const { finto, widget } = conPonte(banco({ cat: catalogo, ora: '2026-12-28T19:30:00', sessioni: [...storia, chiusa('2026-12-28', 'A', 5)] }));
    widget.aggiorna();
    expect(finto.messaggi).toEqual([{
      tipo: 'widget', data: '2026-12-28', stella: '7/8',
      oggi: { sopra: 'Oggi', titolo: 'Per oggi hai finito', riga: 'La prossima volta: giorno B' },
      poi: { sopra: 'Tocca a', titolo: 'Giorno B', riga: 'Settimana 5 di 6 · 28 serie' },
    }]);
  });
  it('fuori dalle feste (Scheda 2, novembre): nessuna stella', () => {
    const { finto, widget } = conPonte(banco({ cat: catalogo, ora: '2026-11-16T18:00:00' }));
    widget.aggiorna();
    expect(finto.messaggi).toHaveLength(1);
    expect(finto.messaggi[0]).toMatchObject({ data: '2026-11-16', oggi: { sopra: 'Oggi tocca a', titolo: 'Giorno A' }, poi: { sopra: 'Tocca a', titolo: 'Giorno A' } });
    expect('stella' in (finto.messaggi[0] ?? {})).toBe(false);
  });
});

describe('creaWidgetNativo: un messaggio solo quando cambia qualcosa', () => {
  it('lo stesso messaggio non parte due volte di fila; parte quando la seduta comincia, si chiude, o cambia il giorno', async () => {
    const b = banco({ cat: catalogo, ora: LUNEDI, sessioni: storia });
    const { finto, widget } = conPonte(b);
    widget.aggiorna();
    widget.aggiorna();
    b.ora.adesso += 60_000;                                           // un minuto dopo: stesso giorno, stessi dati
    widget.aggiorna();
    expect(finto.messaggi).toHaveLength(1);

    await b.s.archivio.modifica('inizio', (st) => {
      st.sessioni.push(aperta({ data: '2026-12-28', giorno: 'A', scheda: 3, settimana: 5, esercizi: {}, inizio: b.ora.adesso, id: 'oggi' }));
    });
    widget.aggiorna();
    expect(finto.messaggi.at(-1)).toMatchObject({ oggi: { sopra: 'In corso', titolo: 'Giorno A' } });

    await b.s.archivio.modifica('chiusura', (st) => {
      const x = st.sessioni.find((y) => y.id === 'oggi');
      if (x) { x.esercizi = { 'vertical-leg-press': [S(150, 6)] }; x.chiusa = true; x.fine = b.ora.adesso; }
    });
    widget.aggiorna();
    widget.aggiorna();
    expect(finto.messaggi).toHaveLength(3);
    expect(finto.messaggi.at(-1)).toMatchObject({ stella: '7/8', oggi: { titolo: 'Per oggi hai finito' }, poi: { sopra: 'Tocca a', titolo: 'Giorno B' } });

    b.ora.adesso = ms('2026-12-29T08:00:00');                         // il giorno dopo: la data è un'altra, tocca al B
    widget.aggiorna();
    expect(finto.messaggi).toHaveLength(4);
    expect(finto.messaggi.at(-1)).toMatchObject({ data: '2026-12-29', oggi: { sopra: 'Oggi tocca a', titolo: 'Giorno B', riga: 'Settimana 5 di 6 · 28 serie' } });
  });
  it('ogni messaggio passa la convalida del guscio: data AAAA-MM-GG, titoli mai vuoti, testi entro 80 caratteri', () => {
    const { finto, widget } = conPonte(banco({ cat: catalogo, ora: LUNEDI, sessioni: storia }));
    widget.aggiorna();
    const m = finto.messaggi[0] as { data: string; oggi: Record<string, string>; poi: Record<string, string>; stella: string };
    expect(m.data).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const r of [m.oggi, m.poi]) {
      expect(r['titolo']).not.toBe('');
      for (const t of Object.values(r)) expect(t.length).toBeLessThanOrEqual(80);
    }
    expect(m.stella.length).toBeLessThanOrEqual(8);
  });
});
