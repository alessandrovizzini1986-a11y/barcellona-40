// Aiuti dei test di Scheda e Report (P11): oro, universo della 1.0 (S1, S2), Dominio e Contesto su sedute date, Servizi
// finti per le viste, normalizzazione dell'HTML (§7.3: spazi compressi, attributi ordinati). Dati solo sintetici.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { vi } from 'vitest';
import type {
  Archivio, Catalogo, Contesto, Dominio, MotivoModifica, SchedaDef, Servizi, Sessione, Stato,
} from '../../src/types.ts';
import { FIG, GUIDA, catalogo, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { creaStatoUi } from '../../src/ui/stato-ui.ts';
import { ordina, stato as statoV4 } from '../fabbrica/sintetico.ts';

export const ms = (ora: string): number => new Date(ora).getTime();

/** S1 e S2 come le conosce la 1.0: gli oro restano veri anche quando arriva una Scheda 3 (C-12). */
export const SCHEDE_V1: SchedaDef[] = [1, 2].map((id) => {
  const sc = catalogo.schedaPerId(id);
  if (!sc) throw new Error('manca la scheda ' + String(id));
  return sc;
});
export const catalogoV1: Catalogo = creaCatalogo(SCHEDE_V1, FIG, GUIDA);

export function dominioSu(sessioni: readonly Sessione[], cat: Catalogo = catalogoV1): Dominio {
  const ordinate = ordina(sessioni);
  return creaDominio(cat, () => ordinate);
}

/** Contesto del calendario (nessuna seduta in corso), come SCHEDA e SETT calcolati al boot dalla 1.0. */
export const contestoA = (d: Dominio, ora: string): Contesto => calcolaContesto(d, ms(ora), null);

export interface CasoOro {
  nome: string; ora: string; sessioni: Sessione[]; resoconti: Record<string, string>;
  selettore: { etichetta: string; voci: { valore: string; testo: string }[] }[];
  predefinito: string;
  periodi: { periodo: string; printScheda: string; printPeriod: string; corpo: string; grafici: Record<string, string> }[];
  giornate: { data: string; printPeriod: string; corpo: string }[];
  scheda: { scheda: number; settimana: number; testata: string; lista: string; info: string; resoconto: string };
}
export interface Oro { commit: string; ora: string; casi: CasoOro[] }

export function leggiOro(): Oro {
  // import.meta.dirname: in happy-dom import.meta.url non è un URL file:
  return JSON.parse(readFileSync(join(import.meta.dirname, 'oro', 'report.json'), 'utf8')) as Oro;
}

/** HTML confrontabile (solo nei *.dom.test.ts): letto dal parser del DOM e riscritto con gli attributi in ordine
 *  alfabetico, gli spazi compressi, senza <tbody> e senza gli attributi in `togli`. Così `35"` e `35&quot;`, `<polygon/>` e
 *  `<polygon></polygon>` coincidono. */
export function normalizza(html: string, togli: readonly string[] = []): string {
  const t = document.createElement('template');
  t.innerHTML = html;
  const giro = (n: Node): string => {
    if (n.nodeType === 3) return (n.textContent ?? '').replace(/\s+/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (n.nodeType !== 1) return '';
    const el = n as Element;
    const attr = Array.from(el.attributes).filter((a) => !togli.includes(a.name))
      .map((a) => a.name + '="' + a.value.replace(/\s+/g, ' ').trim().replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"').sort();
    const figli = el instanceof HTMLTemplateElement ? el.content.childNodes : el.childNodes;
    return '<' + el.tagName.toLowerCase() + (attr.length ? ' ' + attr.join(' ') : '') + '>' +
      Array.from(figli).map(giro).join('') + '</' + el.tagName.toLowerCase() + '>';
  };
  // <tbody> implicito: il parser lo aggiunge o no a seconda di dove arriva l'HTML (template o elemento)
  return Array.from(t.content.childNodes).map(giro).join('').replace(/<\/?tbody>/g, '');
}

export interface Finti {
  s: Servizi;
  stato: Stato;
  modifiche: MotivoModifica[];
  errori: unknown[];
  vibra: ReturnType<typeof vi.fn>;
  assicura: ReturnType<typeof vi.fn>;
}

/** Servizi con le sole parti che usano Scheda e Report: l'archivio registra le chiamate a modifica. */
export function serviziFinti(o: { sessioni?: Sessione[]; resoconti?: Record<string, string>; ora?: string; cat?: Catalogo } = {}): Finti {
  const cat = o.cat ?? catalogoV1;
  const st = statoV4(o.sessioni ?? [], { resoconti: o.resoconti ?? {} });
  const modifiche: MotivoModifica[] = [];
  const errori: unknown[] = [];
  const dominio = creaDominio(cat, () => st.sessioni);
  const adesso = ms(o.ora ?? '2026-11-20T18:00:00');
  const vibra = vi.fn(() => true);
  const assicura = vi.fn();
  const archivio = {
    get stato() { return st; },
    modifica(motivo: MotivoModifica, fn: (s: Stato) => void): Promise<void> {
      modifiche.push(motivo);
      fn(st);
      return Promise.resolve();
    },
  } as unknown as Archivio;
  const s = {
    modo: 'proprietario',
    cat,
    archivio,
    dominio,
    contesto: () => calcolaContesto(dominio, adesso, null),
    ui: creaStatoUi('proprietario', 'scheda'),
    router: { assicuraDisegnata: assicura },
    aptica: { tipo: 'vibrate', vibra },
    adesso: () => adesso,
    esegui: (_nome: string, fn: () => void | Promise<void>) => {
      try {
        const r = fn();
        if (r) r.catch((e: unknown) => { errori.push(e); });
      } catch (e) {
        errori.push(e);
      }
    },
  } as unknown as Servizi;
  return { s, stato: st, modifiche, errori, vibra, assicura };
}

/** Una Scheda 3 SINTETICA (C-12: nessun codice assume due schede): un giorno, un esercizio con progressione e uno con
 *  caratteri da escape nel nome e nell'obiettivo. Id mai usati dalle schede vere. */
export function schedaProva3(): SchedaDef {
  return {
    id: 3, nome: 'Scheda 3 di prova', obiettivo: 'Obiettivo <di> prova & "test"', sedute: 2,
    inizio: '2026-11-23', fine: '2027-01-03', settimane: 6,
    riscaldamento: [], stretching: { min: 5, d: 'Stretching di prova.' },
    giorni: [{
      id: 'A', nome: 'Spinta di prova',
      esercizi: [
        { id: 'prova-panca', n: 'Panca <img src=x onerror=alert(1)>', gruppo: 'petto', rec: 90, recTxt: '1\'30"', tipo: 'carico',
          prog: { tipo: 'kgMax', base: 30, passo: 2.5, soglia: 8, serie: 3, rip: 6 }, regola: 'Regola di prova.' },
        { id: 'prova-curl', n: 'Curl di prova', gruppo: 'braccia', rec: 60, recTxt: '1\'', tipo: 'carico', nota: 'Nota di prova.',
          w: [[[8, 10], [8, 10]]] },
      ],
    }],
  };
}
export const catalogoConS3 = (): Catalogo => creaCatalogo([...SCHEDE_V1, schedaProva3()], FIG, GUIDA);
