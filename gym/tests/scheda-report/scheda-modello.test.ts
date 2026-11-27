// Modello della tab «Scheda» (contratto §3.13, C-12, C-17; INV-146…149, 151): testata prima/durante/dopo, giorni con
// superset, riga della progressione solo per la scheda del Contesto, tabella delle settimane, archivio pigro con
// qualsiasi numero di schede, resoconto. Dati solo sintetici.
import { describe, expect, it } from 'vitest';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { infoProg } from '../../src/dominio/progressioni.ts';
import { testoProgHtml } from '../../src/ui/formato.ts';
import {
  corpoArchivio, giorniScheda, listaScheda, schedeArchiviate, tendinaArchivio, testataScheda, testoResocontoInfo,
} from '../../src/ui/scheda/modello.ts';
import { resocontoDi } from '../../src/ui/scheda/vista.ts';
import { S, scenarioA, seduta, stato } from '../fabbrica/sintetico.ts';
import { catalogoConS3, contestoA, dominioSu, ms } from './aiuti.ts';

const tacche = (html: string): string[] => [...html.matchAll(/<div class="(done|now|)"><\/div>/g)].map((m) => m[1] ?? '');

describe('testataScheda (INV-146)', () => {
  const d = dominioSu([]);

  it('prima dell\'inizio: Scheda 1, settimana 1, «La scheda parte il …»', () => {
    const h = testataScheda(contestoA(d, '2026-08-20T18:00:00'));
    expect(h).toContain('<div class="eyebrow">Scheda 1 · 2 sedute a settimana</div>');
    expect(h).toContain('Dal 31/08/26 al 11/10/26 · 6 settimane');
    expect(h).toContain('La scheda parte il 31/08/26: per ora vedi la settimana 1.');
    expect(tacche(h)).toEqual(['now', '', '', '', '', '']);
    expect(h).not.toContain('Consigli del trainer');                 // la Scheda 1 non ha consigli
  });

  it('durante: «Settimana N di 6» in evidenza, tacche fatte prima e «now» sulla corrente, consigli', () => {
    const h = testataScheda(contestoA(d, '2026-11-03T18:00:00'));
    expect(h).toContain('<b style="color:var(--acc)">Settimana 4 di 6</b> — i target qui sotto sono già precompilati nell\'allenamento.');
    expect(tacche(h)).toEqual(['done', 'done', 'done', 'now', '', '']);
    expect(h).toContain('<div class="card consigli"><div class="eyebrow">🧑‍🏫 Consigli del trainer</div><ul><li>');
  });

  it('dopo la fine: «Periodo concluso…», tutte fatte tranne l\'ultima', () => {
    const h = testataScheda(contestoA(d, '2026-11-27T18:00:00'));
    expect(h).toContain('Periodo concluso: resta visibile la settimana 6. Consegna il report al trainer.');
    expect(tacche(h)).toEqual(['done', 'done', 'done', 'done', 'done', 'now']);
  });

  it('C-05: con una seduta in corso la seduta vince sul periodo (niente «Periodo concluso»)', () => {
    const inCorso = seduta({ data: '2026-11-22', settimana: 6, giorno: 'A', scheda: 2, chiusa: false, esercizi: { 'hack-squat': [S(10, 6)] } });
    const h = testataScheda(calcolaContesto(d, ms('2026-11-23T00:10:00'), inCorso));
    expect(h).toContain('Settimana 6 di 6</b>');
    expect(h).not.toContain('Periodo concluso');
  });

  it('esc su nome e obiettivo (INV-225)', () => {
    const d3 = dominioSu([], catalogoConS3());
    const h = testataScheda(contestoA(d3, '2026-11-27T18:00:00'));
    expect(h).toContain('Obiettivo &lt;di&gt; prova &amp; &quot;test&quot;');
  });
});

describe('giorniScheda (INV-147, INV-148)', () => {
  const d = dominioSu([]);
  const ctx = contestoA(d, '2026-11-03T18:00:00');
  const s2 = ctx.scheda;
  const h = giorniScheda(d, ctx, s2, ctx.settimana);

  it('una card per giorno con pillola, nome e numero di esercizi', () => {
    expect(h.match(/<span class="pill acc">Giorno [AB]<\/span>/g)).toHaveLength(2);
    expect(h).toContain('<span class="muted" style="margin-left:auto;font-size:12px">8 esercizi</span>');
  });

  it('esercizi numerati, la coppia di superset in un riquadro con «5a», «5b»', () => {
    const numeri = [...h.matchAll(/<b><i>([^<]+)<\/i>/g)].map((m) => m[1]);
    expect(numeri.slice(0, 8)).toEqual(['1', '2', '3', '4', '5a', '5b', '6a', '6b']);
    expect(h).toContain('<div class="ssgrp"><div class="sshead">⇄ Superset · 3 giri <span>nessuna pausa tra i due · rec ');
    expect(h).toContain('<span>→ subito il push up</span>');           // posizione 1: «→ recTxt»
    expect(h).toContain('<span>rec 2&#39;–3&#39;</span>');                 // esc anche sull'apice (INV-225)
  });

  it('attrezzo, kg per lato, pittogramma col data-a="come" (§5.4), riga «SETTIMANA N»', () => {
    expect(h).toContain('<div class="att">🏋️ Hack squat · dischi · kg per lato</div>');
    expect(h).toContain('<button class="figbtn" data-a="come" data-ex="hack-squat" aria-label="Come si fa"><svg class="fig "');
    expect(h).toContain('<span>tocca per vedere come si fa</span>');
    expect(h).toContain('<div class="pnow"><span>Settimana 4</span>');
    expect(h).not.toContain('data-fig');
  });

  it('tabella di tutte le settimane: corrente evidenziata, progressioni future «dipende dal max…»', () => {
    const hack = h.slice(h.indexOf('data-ex="hack-squat"'), h.indexOf('data-ex="chin-up"'));
    expect(hack).toContain('<tr class="now"><th>S4</th>');
    expect(hack).toContain('<tr class=""><th>S5</th><td>dipende dal max della settimana prima</td></tr>');
    expect(hack).toContain('<tr class=""><th>S3</th><td>3× 10+10 kg×6 · 10+10 kg×max</td></tr>');
  });

  it('RT della Scheda 1: «N rip totali»', () => {
    const d1 = dominioSu([]);
    const c1 = contestoA(d1, '2026-09-15T18:00:00');
    const h1 = giorniScheda(d1, c1, c1.scheda, c1.settimana);
    expect(h1).toContain('<div class="pnow"><span>Settimana 3</span>30 rip totali</div>');
    expect(h1).toContain('<p class="muted pnota">Ripetizioni totali nel minor tempo possibile');   // nota senza regola
  });
});

describe('riga della progressione: testoProgHtml(infoProg(…)) solo per la scheda del Contesto (r.1975, C-17)', () => {
  it('scenario A, settimana 5: la stessa riga che dà infoProg, nella card dell\'hack squat', () => {
    const A = scenarioA();
    const d = dominioSu(A.sessioni);
    const ctx = contestoA(d, A.ora);
    const riga = testoProgHtml(infoProg(d, ctx, 'hack-squat'));
    expect(riga).toMatch(/^<br>Settimana 4: max 9 rip a 17\.5\+17\.5 kg → <b>\+2\.5\+2\.5 kg<\/b>\.$/);
    expect(giorniScheda(d, ctx, ctx.scheda, ctx.settimana)).toContain('· Se nella serie a max fai almeno 8 ripetizioni, la settimana dopo aumenta di 5 kg in totale (+2,5 per lato).' + riga + '</div>');
  });

  it('con una Scheda 3 corrente la Scheda 2 è in archivio e lì la riga non c\'è', () => {
    const d = dominioSu([], catalogoConS3());
    const ctx = contestoA(d, '2026-11-27T18:00:00');
    expect(ctx.scheda.id).toBe(3);
    const corrente = giorniScheda(d, ctx, ctx.scheda, ctx.settimana);
    expect(corrente).toContain('Regola di prova.<br>Settimana 1: si parte dal carico base.</div>');
    const s2 = d.cat.schedaPerId(2);
    if (!s2) throw new Error('manca S2');
    const archivio = corpoArchivio(d, ctx, s2);
    expect(archivio).toContain('(+2,5 per lato).</div>');
    expect(archivio).not.toContain('<br>Settimana');
    expect(archivio).toContain('<div class="pnow"><span>Settimana 6</span>');   // alla settimana finale
  });

  it('esc del nome dell\'esercizio (INV-225)', () => {
    const d = dominioSu([], catalogoConS3());
    const ctx = contestoA(d, '2026-11-27T18:00:00');
    const h = giorniScheda(d, ctx, ctx.scheda, ctx.settimana);
    expect(h).toContain('Panca &lt;img src=x onerror=alert(1)&gt;');
    expect(h).not.toContain('<img');
  });
});

describe('archivio (INV-149, C-12, §4.6)', () => {
  const sedute = [
    seduta({ data: '2026-09-01', settimana: 1, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12)] } }),
    seduta({ data: '2026-09-03', settimana: 1, giorno: 'B', scheda: 1, esercizi: { 'leg-curl': [S(20, 10)] } }),
    seduta({ data: '2026-09-08', settimana: 2, giorno: 'A', scheda: 1, esercizi: { 'leg-press': [S(60, 12, false)] } }),   // senza serie
    seduta({ data: '2026-09-10', settimana: 2, giorno: 'B', scheda: 1, chiusa: false, esercizi: { 'leg-curl': [S(20, 10)] } }), // aperta
    seduta({ data: '2026-10-13', settimana: 1, giorno: 'A', scheda: 2, esercizi: { 'hack-squat': [S(10, 6)] } }),
  ];

  it('con due schede: la Scheda 1 dalla Scheda 2, con le sole sedute chiuse con serie', () => {
    const d = dominioSu(sedute);
    const a = schedeArchiviate(d, contestoA(d, '2026-11-03T18:00:00'));
    expect(a.map((x) => [x.sc.id, x.sedute])).toEqual([[1, 2]]);
  });

  it('con tre schede: dalla più recente (2, poi 1); nessun archivio per la prima', () => {
    const d = dominioSu(sedute, catalogoConS3());
    expect(schedeArchiviate(d, contestoA(d, '2026-11-27T18:00:00')).map((x) => [x.sc.id, x.sedute])).toEqual([[2, 1], [1, 2]]);
    expect(schedeArchiviate(d, contestoA(d, '2026-09-15T18:00:00'))).toEqual([]);
  });

  it('la tendina è chiusa e vuota: il corpo arriva al primo toggle', () => {
    const d = dominioSu(sedute);
    const ctx = contestoA(d, '2026-11-03T18:00:00');
    const s1 = d.cat.schedaPerId(1);
    if (!s1) throw new Error('manca S1');
    expect(tendinaArchivio(s1, 2)).toBe('<details class="card arch" data-a="archivio" data-id="1"><summary>📦 Archivio · Scheda 1 ' +
      '<span>31/08/26–11/10/26 · 2 sedute</span></summary></details>');
    const lista = listaScheda(d, ctx);
    expect(lista.endsWith(tendinaArchivio(s1, 2))).toBe(true);
    expect(lista).not.toContain('Scheda conclusa');
    expect(corpoArchivio(d, ctx, s1)).toMatch(/^<p class="muted" style="margin:10px 0 4px">Scheda conclusa\. Le sue sedute restano nello storico e nel report, con i target di allora\.<\/p><div class="card">/);
  });
});

describe('resoconto (INV-151)', () => {
  it('resocontoDi: resoconti[String(id)], altrimenti stringa vuota', () => {
    const st = stato([], { resoconti: { 1: 'uno', 2: 'due\nrighe' } });
    expect(resocontoDi(st, 1)).toBe('uno');
    expect(resocontoDi(st, 2)).toBe('due\nrighe');
    expect(resocontoDi(st, 3)).toBe('');
    expect(resocontoDi(stato([]), 1)).toBe('');
  });

  it('testo guida con la data di fine della scheda', () => {
    const d = dominioSu([]);
    expect(testoResocontoInfo(contestoA(d, '2026-11-03T18:00:00').scheda)).toBe('Criticità, punti di forza, i carichi usati ' +
      'quando non erano specificati e le ripetizioni fatte nelle serie a max: è quello che il trainer ti chiede per il ' +
      '22/11/26. Scrivilo qui man mano: finisce nel report.');
  });
});
