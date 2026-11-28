// Aiuti dei test dello Storico (P10): oro, universo della 1.0 (S1, S2), Dominio e Contesto su sedute date, Servizi
// finti per la vista, normalizzazione dell'HTML (§7.3: spazi compressi, attributi ordinati). Dati solo sintetici.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { vi } from 'vitest';
import type {
  Archivio, Catalogo, Contesto, Dominio, MotivoModifica, ModoApp, SchedaDef, Servizi, Sessione, Stato, StileToast,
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

export interface CasoCompilate { nome: string; ora: string; sessioni: Sessione[]; compilate: { id: string; html: string }[] }
interface Oro<C> { commit: string; ora: string; casi: C[] }

const leggi = <C>(nome: string): Oro<C> =>
  // import.meta.dirname: in happy-dom import.meta.url non è un URL file:
  JSON.parse(readFileSync(join(import.meta.dirname, 'oro', nome), 'utf8')) as Oro<C>;
export const leggiOroCompilate = (): Oro<CasoCompilate> => leggi<CasoCompilate>('scheda-compilata.json');
export interface CasoVistaOro {
  nome: string; ora: string; sessioni: Sessione[]; glance: string; histTop: string; gruppi: string; lista: string;
  opzioni: { valore: string; testo: string }[]; scelta: string; grafici: { id: string; box: string; hint: string }[];
}
export const leggiOroVista = (): Oro<CasoVistaOro> => leggi<CasoVistaOro>('colpo-occhio.json');

/** HTML confrontabile (solo nei *.dom.test.ts): letto dal parser del DOM e riscritto con gli attributi in ordine
 *  alfabetico, gli spazi compressi, senza <tbody> e senza gli attributi in `togli`. */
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
  return Array.from(t.content.childNodes).map(giro).join('').replace(/<\/?tbody>/g, '');
}

export interface Finti {
  s: Servizi;
  stato: Stato;
  modifiche: MotivoModifica[];
  errori: unknown[];
  toast: { testo: string; stile: StileToast | undefined }[];
  conferme: string[];
  salvati: { nome: string; tipo: string; testo: Promise<string> }[];
  /** Risposta di conferma() (predefinita true). */
  risposta: { valore: boolean };
}

/** Servizi con le parti che usa lo Storico: l'archivio registra le chiamate a modifica e applica fn allo stato. */
export function serviziFinti(o: { sessioni?: Sessione[]; ora?: string; cat?: Catalogo; modo?: ModoApp } = {}): Finti {
  const cat = o.cat ?? catalogoV1;
  const st = statoV4(o.sessioni ?? []);
  const modifiche: MotivoModifica[] = [];
  const errori: unknown[] = [];
  const toast: Finti['toast'] = [];
  const conferme: string[] = [];
  const salvati: Finti['salvati'] = [];
  const risposta = { valore: true };
  const dominio = creaDominio(cat, () => st.sessioni);
  const adesso = ms(o.ora ?? '2026-11-20T18:00:00');
  const modo = o.modo ?? 'proprietario';
  const archivio = {
    get stato() { return st; },
    modifica(motivo: MotivoModifica, fn: (s: Stato) => void): Promise<void> {
      modifiche.push(motivo);
      fn(st);
      dominio.invalida();
      return Promise.resolve();
    },
  } as unknown as Archivio;
  const s = {
    modo,
    cat,
    archivio,
    dominio,
    contesto: () => calcolaContesto(dominio, adesso, null),
    ui: creaStatoUi(modo, 'storico'),
    router: { assicuraDisegnata: vi.fn(), invalida: vi.fn() },
    aptica: { tipo: 'vibrate', vibra: vi.fn(() => true) },
    adesso: () => adesso,
    toast: (testo: string, stile?: StileToast) => { toast.push({ testo, stile }); },
    conferma: (testo: string) => { conferme.push(testo); return risposta.valore; },
    salvaFile: (nome: string, blob: Blob, tipo: string) => {
      salvati.push({ nome, tipo, testo: blob.text() });
      return Promise.resolve('scaricato' as const);
    },
    esegui: (_nome: string, fn: () => void | Promise<void>) => {
      try {
        const r = fn();
        if (r) r.catch((e: unknown) => { errori.push(e); });
      } catch (e) {
        errori.push(e);
      }
    },
  } as unknown as Servizi;
  return { s, stato: st, modifiche, errori, toast, conferme, salvati, risposta };
}
