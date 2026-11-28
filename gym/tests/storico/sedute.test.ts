// Riepilogo, elenco sedute, gruppi e grafico (contratto §3.12, §4.6; INV-163, INV-165, INV-166, INV-168, INV-171…173,
// INV-190): casi limite con i numeri. La parità completa con la 1.0 è in oro.dom.test.ts.
import { describe, expect, it } from 'vitest';
import type { Sessione } from '../../src/types.ts';
import { tuttiEs } from '../../src/dominio/esercizi.ts';
import { volumeGruppiHtml } from '../../src/ui/storico/gruppi.ts';
import { sommariStorico } from '../../src/ui/storico/modello.ts';
import { puntiProgressione, sceltaGrafico, suggerimentoGrafico } from '../../src/ui/storico/progressione.ts';
import { VUOTO_SEDUTE, corpoSeduta, listaSedute, riepilogoTop, sommarioHtml } from '../../src/ui/storico/sedute.ts';
import { S, seduta } from '../fabbrica/sintetico.ts';
import { contestoA, dominioSu, ms } from './aiuti.ts';

const ORA = '2026-11-20T18:00:00';
const una = (data: string, kg: number, reps = 10, o: Partial<Parameters<typeof seduta>[0]> = {}): Sessione =>
  seduta({ data, settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(kg, reps)] }, ...o });

describe('#histTop (INV-163, INV-165)', () => {
  it('questa settimana = chiuse negli ultimi 7 giorni (a mezzogiorno), volume 7gg in t con un decimale, totali', () => {
    const d = dominioSu([una('2026-11-13', 100), una('2026-11-14', 100), una('2026-11-19', 125, 10), una('2026-11-20', 10, 5, { chiusa: false })]);
    const h = riepilogoTop(d, ms(ORA));
    expect(h).toContain('<div class="tile"><b class="tnum">2</b><span>questa settimana</span></div>');   // 14/11 e 19/11
    expect(h).toContain('<b class="tnum">2.3t</b><span>volume 7gg</span>');                              // 1000 + 1250 kg
    expect(h).toContain('<b class="tnum">3</b><span>totali</span>');
  });

  it('volume per sessione: le ultime 8 in ordine di data, altezza 18 + 62·norm, tutte 80 se uguali; solo con 2 o più', () => {
    const date = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'].map((g) => '2026-11-' + g);
    const d = dominioSu(date.map((x, i) => una(x, 10 + i)));
    const h = riepilogoTop(d, ms(ORA));
    const barre = [...h.matchAll(/<div class="b" title="([^"]+)"><i style="height:(\d+)px"><\/i><span>([^<]+)<\/span><\/div>/g)];
    expect(barre.map((m) => m[3])).toEqual(['03/11', '04/11', '05/11', '06/11', '07/11', '08/11', '09/11', '10/11']);
    expect(barre.map((m) => Number(m[2]))).toEqual([18, 27, 36, 45, 53, 62, 71, 80]);
    expect(barre[0]?.[1]).toBe('120 kg');
    const uguali = riepilogoTop(dominioSu([una('2026-11-01', 10), una('2026-11-02', 10)]), ms(ORA));
    expect([...uguali.matchAll(/height:(\d+)px/g)].map((m) => m[1])).toEqual(['80', '80']);
    expect(riepilogoTop(dominioSu([una('2026-11-01', 10)]), ms(ORA))).not.toContain('Volume per sessione');
    expect(riepilogoTop(dominioSu([]), ms(ORA))).toContain('<b class="tnum">0t</b>');
  });
});

describe('#sessList (INV-166, INV-168, INV-190, §4.6)', () => {
  const d = dominioSu([una('2026-11-17', 20), { ...una('2026-11-19', 22.5), id: 'id "strano" <x>', luogoNome: 'Palestra & co' }]);
  const ctx = contestoA(d, ORA);
  const sommari = sommariStorico({ dominio: d, contesto: () => ctx });

  it('proprietario: tendine chiuse col solo <summary>; le espanse aperte col corpo; id con escape', () => {
    const h = listaSedute(sommari, { trainer: false, espanse: new Set(['2026-11-17-A']), corpo: (id) => '<div class="corpo">' + id + '</div>' });
    expect(h.match(/<details /g)).toHaveLength(2);
    expect(h).toContain('<details class="card sess" data-a="seduta" data-id="id &quot;strano&quot; &lt;x&gt;"><summary>');
    expect(h).toContain('<details class="card sess" data-a="seduta" data-id="2026-11-17-A" open data-disegnata="1"><summary>');
    expect(h).toContain('<div class="corpo">2026-11-17-A</div></details>');
    expect(h.indexOf('19/11/26')).toBeLessThan(h.indexOf('17/11/26'));            // dalla più recente
  });

  it('vista trainer: tutte aperte e in attesa del corpo (INV-190), anche le «espanse»', () => {
    const h = listaSedute(sommari, { trainer: true, espanse: new Set(['2026-11-17-A']), corpo: () => 'NO' });
    expect(h.match(/ open data-attesa="1"/g)).toHaveLength(2);
    expect(h).not.toContain('NO');
  });

  it('sommario: data, pillola del giorno, PT, aderenza colorata, meta con luogo', () => {
    const m = sommari[0]!;
    expect(sommarioHtml({ ...m, pt: true, aderenzaPct: 80 })).toContain('<span class="ptbadge">🧑‍🏫 PT</span><span class="adpill mid">🎯 80%</span>');
    expect(sommarioHtml({ ...m, aderenzaPct: 50 })).toContain('<span class="adpill low">');
    expect(sommarioHtml({ ...m, aderenzaPct: 95 })).toContain('<span class="adpill">');
    expect(sommarioHtml({ ...m, aderenzaPct: null })).not.toContain('adpill');
    expect(sommarioHtml(m)).toContain('Scheda 2 · sett. 6 · 1 serie · 225 kg · 18:00 · 60 min · 📍 Palestra &amp; co</span>');
  });

  it('corpo: «Elimina sessione» solo per il proprietario (INV-167, INV-168); elenco vuoto (r.3123)', () => {
    expect(corpoSeduta('<i></i>', 'a"b', false)).toContain('data-a="elimina-seduta" data-id="a&quot;b">Elimina sessione</button>');
    expect(corpoSeduta('<i></i>', 'x', true)).toBe('<i></i>');
    expect(listaSedute([], { trainer: false, espanse: new Set(), corpo: () => '' })).toBe(VUOTO_SEDUTE);
    expect(VUOTO_SEDUTE).toContain('Ancora nessuna sessione chiusa.<br>La prima è la più dura 💪');
  });
});

describe('gruppi muscolari (INV-171, INV-172)', () => {
  it('barre dal volume più alto, «X kg · N serie · P%», larghezza max(3, v/max·100)%, colore del gruppo', () => {
    const d = dominioSu([seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: {
      'hack-squat': [S(20, 10), S(20, 10)], 'curl-ez': [S(10, 10)], 'chin-up': [S(1, 1)] } })]);
    const h = volumeGruppiHtml(d, contestoA(d, ORA), ms(ORA));
    const barre = [...h.matchAll(/<div class="gbar" style="--gc:var\((--c\d)\)"><div class="t"><b>(\w+)<\/b><span>([^<]+)<\/span><\/div><div class="track"><i style="width:(\d+)%"><\/i>/g)];
    expect(barre.map((m) => [m[2], m[3], m[4], m[1]])).toEqual([
      ['Gambe', '400 kg · 2 serie · 80%', '100', '--c1'], ['Braccia', '100 kg · 1 serie · 20%', '25', '--c5'], ['Dorso', '1 kg · 1 serie · 0%', '3', '--c2'],
    ]);
    expect(h).toContain('<div class="eyebrow">Equilibrio</div><div class="radarwrap"><svg class="radar"');
    expect(h).toContain('Il gruppo meno allenato è <b style="color:var(--c3)">Petto</b>');
  });

  it('niente volume nelle ultime 4 settimane: la card vuota', () => {
    const d = dominioSu([una('2026-10-01', 20)]);
    expect(volumeGruppiHtml(d, contestoA(d, ORA), ms(ORA))).toContain('🫀</span>Ancora nessun volume nelle ultime 4 settimane.');
  });
});

describe('grafico «Progressione» (INV-173)', () => {
  it('per seduta chiusa il carico migliore; per gli esercizi a corpo libero le ripetizioni migliori', () => {
    const d = dominioSu([
      seduta({ data: '2026-11-10', settimana: 5, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(20, 6), S(22.5, 4), S(null, 8)], 'chin-up': [S(null, 4), S(5, 6)] } }),
      seduta({ data: '2026-11-12', settimana: 5, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(30, 6)] } }),
      seduta({ data: '2026-11-17', settimana: 6, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(25, 6, false), S(21, 6)], 'chin-up': [S(null, 7)] } }),
    ]);
    const hack = puntiProgressione(d, 'hack-squat');
    expect(hack).toEqual({ punti: [{ x: '2026-11-10', y: 22.5 }, { x: '2026-11-17', y: 21 }], corpo: false });
    expect(suggerimentoGrafico(hack)).toBe('Carico migliore per sessione · -1.5 kg da 10/11/26');
    const chin = puntiProgressione(d, 'chin-up');
    expect(chin).toEqual({ punti: [{ x: '2026-11-10', y: 6 }, { x: '2026-11-17', y: 7 }], corpo: true });
    expect(suggerimentoGrafico(chin)).toBe('Ripetizioni migliori per sessione · +1 rip da 10/11/26');
    expect(suggerimentoGrafico(puntiProgressione(d, 'curl-ez'))).toBe('');
  });

  it('la scelta resta fra un disegno e l\'altro se l\'esercizio è ancora nel menu, altrimenti il primo', () => {
    const d = dominioSu([]);
    const es = tuttiEs(d, contestoA(d, ORA));
    expect(sceltaGrafico(es, 'curl-ez')).toBe('curl-ez');
    expect(sceltaGrafico(es, 'non-esiste')).toBe(es[0]?.id);
    expect(sceltaGrafico(es, null)).toBe('hack-squat');
    expect(sceltaGrafico([], 'curl-ez')).toBeNull();
  });
});
