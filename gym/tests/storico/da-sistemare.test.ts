// «Da sistemare» (contratto §3.12, bp-1 §6.1–6.2): solo le aperte «bozza» e «dimenticata»; le in corso, le chiuse e i
// fantasmi no; «Chiudi ora» solo per le dimenticate, «Scarta» per tutte.
import { describe, expect, it } from 'vitest';
import { vociDaSistemare, daSistemareHtml } from '../../src/ui/storico/da-sistemare.ts';
import { S, seduta, stato } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, ms } from './aiuti.ts';

const ORA = '2026-11-20T18:00:00';
const aperta = (data: string, esercizi: Parameters<typeof seduta>[0]['esercizi'], extra: object = {}) =>
  ({ ...seduta({ data, settimana: 6, giorno: 'A', scheda: 2, chiusa: false, esercizi }), ...extra });

describe('vociDaSistemare', () => {
  const st = stato([
    aperta('2026-11-10', { 'hack-squat': [S(20, 6), S(20, 6, false)] }),                         // dimenticata
    aperta('2026-11-12', { 'hack-squat': [S(20, 6, false), S(null, 8, false)] }, { giorno: 'B' }),  // bozza: valori scritti
    aperta('2026-11-13', { 'hack-squat': [S(null, null, false)] }, { note: 'Solo un appunto' }),  // bozza: solo nota
    aperta('2026-11-14', { 'hack-squat': [S(null, null, false)] }),                               // fantasma
    aperta('2026-11-20', { 'hack-squat': [S(20, 6)] }),                                           // in corso (oggi)
    seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(22.5, 6)] } }),
  ]);
  const d = dominioSu(st.sessioni);
  const voci = vociDaSistemare(st, ms(ORA), contestoA(d, ORA));

  it('dimenticate e bozze, nell\'ordine dello stato; niente in corso, chiuse o fantasmi', () => {
    expect(voci.map((v) => [v.data, v.classe, v.serieFatte, v.valori, v.giornoTxt])).toEqual([
      ['2026-11-10', 'dimenticata', 1, 1, 'Giorno A'],
      ['2026-11-12', 'bozza', 0, 2, 'Giorno B'],
      ['2026-11-13', 'bozza', 0, 0, 'Giorno A'],
    ]);
  });

  it('la card: «Chiudi ora» solo per le dimenticate, «Scarta» per tutte, con data-id; vuota senza voci', () => {
    const h = daSistemareHtml(voci);
    expect(h.match(/data-a="chiudi-dimenticata"/g)).toHaveLength(1);
    expect(h.match(/data-a="scarta-bozza"/g)).toHaveLength(3);
    expect(h).toContain('data-a="chiudi-dimenticata" data-id="2026-11-10-A">Chiudi ora</button>');
    expect(h).toContain('<b>10/11/26 · Giorno A</b><span>1 serie spuntata, mai chiusa</span>');
    expect(h).toContain('<span>2 valori scritti, nessuna serie spuntata</span>');
    expect(h).toContain('<span>Solo appunti, nessuna serie spuntata</span>');
    expect(h).toContain('class="card dasistemare noshare"');
    expect(daSistemareHtml([])).toBe('');
  });
});
