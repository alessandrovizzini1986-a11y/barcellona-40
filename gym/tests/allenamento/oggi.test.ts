// «Oggi» (IronHorse 3, 23/12): la frase, il bottone e le righe «capito da sola», ognuna un fatto dei dati.
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { catalogo } from '../../src/catalogo/catalogo.ts';
import { costruisciModelloAllenamento } from '../../src/ui/allenamento/modello.ts';
import { modelloOggi, oggiHtml } from '../../src/ui/allenamento/oggi.ts';
import { S, banco, ms, seduta } from './aiuti.ts';

const chiusa = (data: string, giorno: string, settimana: number): Sessione =>
  seduta({ id: data, data, giorno, settimana, scheda: 3, esercizi: { 'vertical-leg-press': [S(140, 8)] } });
const storia = [chiusa('2026-12-01', 'A', 2), chiusa('2026-12-04', 'B', 2), chiusa('2026-12-07', 'A', 3), chiusa('2026-12-11', 'B', 3),
  chiusa('2026-12-21', 'A', 4), chiusa('2026-12-22', 'B', 4)];
function oggi(ora: string, sessioni: Sessione[] = storia, giorno: string | null = null) {
  const b = banco({ cat: catalogo, ora, giorno, sessioni });
  return modelloOggi(b.dominio, b.s.contesto(), costruisciModelloAllenamento(b.s), ms(ora) + 70 * 60_000);
}
const forti = (o: ReturnType<typeof oggi>) => o?.capito.map((r) => r.forte);

describe('Oggi', () => {
  it('28/12: tocca al giorno A della settimana 5, con settimana saltata, carichi che salgono e stella', () => {
    const o = oggi('2026-12-28T18:00:00', storia, 'A');
    expect(o).toMatchObject({ stato: 'da-fare', giorno: 'A', consigliato: true, settimana: 5, settimane: 6, serie: 23 });
    expect(forti(o)).toEqual(['Resti sulla settimana 5.', 'Tocca al giorno A.', '3 esercizi salgono.', 'Mancano 2 sedute alla stella.']);
    expect(o?.capito[0]?.resto).toBe('Ne hai saltata una, quindi non salgo alla 6.');
    expect(o?.capito[1]?.resto).toBe('L\'ultima seduta è stata il giorno B, 6 giorni fa.');
    expect(o?.capito[2]?.resto).toContain('Vertical leg press +10 kg');
    const h = oggiHtml(o);
    expect(h).toContain('Oggi tocca al <b>giorno A</b>.');
    expect(h).toContain('data-a="inizia">Inizia</button>');
    expect(h).toContain('Settimana 5 di 6 · 23 serie · se parti ora finisci verso le <b class="tnum" data-z="oggi-ora">19:10</b>');
  });
  it('giorno scelto a mano: lo dice, e ricorda quale toccherebbe', () => {
    const o = oggi('2026-12-28T18:00:00', storia, 'B');
    expect(o?.consigliato).toBe(false);
    expect(forti(o)).toContain('Hai scelto il giorno B.');
    expect(oggiHtml(o)).toContain('Oggi fai il <b>giorno B</b>.');
  });
  it('senza settimane saltate e fuori dalle feste: niente righe inventate', () => {
    const o = oggi('2026-12-08T18:00:00', storia.slice(0, 3), 'B');
    expect(forti(o)).not.toContain('Resti sulla settimana 3.');
    expect(oggi('2026-11-24T18:00:00', [], 'A')?.capito).toEqual([]);
  });
  it('seduta in corso: «Continua»; già allenato oggi: «Per oggi hai finito»', () => {
    const aperta: Sessione = { ...chiusa('2026-12-28', 'A', 5), chiusa: false, fine: null, inizio: ms('2026-12-28T17:40:00') };
    const o = oggi('2026-12-28T18:00:00', [...storia, aperta], 'A');
    expect(o?.stato).toBe('in-corso');
    expect(oggiHtml(o)).toContain('data-a="guida">Continua</button>');
    const f = oggi('2026-12-22T23:00:00');
    expect(f?.stato).toBe('fatto');
    expect(oggiHtml(f)).toContain('Per oggi hai <b>finito</b>.');
    expect(forti(f)).not.toContain('Tocca al giorno A.');
  });
  it('a seduta appena chiusa resta mostrato il giorno fatto: «la prossima volta» nomina quello che tocca dopo, non lui', () => {
    const f = oggi('2026-12-22T23:00:00', storia, 'B');              // il 22/12 si è chiuso il giorno B, e lo schermo è ancora lì
    expect(f).toMatchObject({ stato: 'fatto', giorno: 'B', prossimo: 'A' });
    expect(oggiHtml(f)).toContain('Settimana 4 di 6 · la prossima volta: giorno A</p>');
  });
  it('l\'ultima seduta che manca: «Con questa accendi la stella»', () => {
    const o = oggi('2026-12-30T18:00:00', [...storia, chiusa('2026-12-28', 'A', 5)], 'B');
    expect(forti(o)).toContain('Con questa accendi la stella.');
  });
});
