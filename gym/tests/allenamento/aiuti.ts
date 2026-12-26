// Banco di prova della vista Allenamento (P08): Servizi finti attorno a un Dominio VERO (catalogo della 1.0, S1 e S2)
// e a un archivio finto che applica fn in modo sincrono come quello vero (§3.4) e registra tutto, in ordine.
// Dati solo sintetici (tests/fabbrica/sintetico.ts).
import type {
  Catalogo, Dominio, EpochMs, FirmaAptica, LivelloVoce, ModalitaSchermo, MotivoModifica, OpzioniAvvioTimer, SchedaDef,
  Servizi, Sessione, Stato, StatoTimer, StileToast,
} from '../../src/types.ts';
import { FIG, GUIDA, catalogo, creaCatalogo } from '../../src/catalogo/catalogo.ts';
import { calcolaContesto } from '../../src/dominio/contesto.ts';
import { creaDominio } from '../../src/dominio/dominio.ts';
import { POLITICA } from '../../src/persistenza/archivio.ts';
import { ordinaSessioni, sessioneInCorso } from '../../src/persistenza/bonifica.ts';
import { creaStatoUi } from '../../src/ui/stato-ui.ts';
import { creaAzioniSerie } from '../../src/ui/allenamento/azioni.ts';
import { creaAllenamentoPerTimer } from '../../src/ui/allenamento/per-timer.ts';
import { S, seduta, stato as statoV4 } from '../fabbrica/sintetico.ts';

export { S, seduta };

/** L'universo della 1.0 (S1, S2): i casi restano veri quando arriva una Scheda 3 (C-12). */
export const catalogoV1: Catalogo = creaCatalogo([1, 2].map((id) => {
  const sc = catalogo.schedaPerId(id);
  if (!sc) throw new Error('manca la scheda ' + String(id));
  return sc;
}), FIG, GUIDA);

/** Lunedì della settimana 6 della Scheda 2 (giorno A: hack squat, recupero 150 s). */
export const ORA_S2 = '2026-11-16T18:00:00';
/** Lunedì della settimana 2 della Scheda 1 (giorno A con il plank; giorno B con i push up a tempo). */
export const ORA_S1 = '2026-09-07T18:00:00';
export const ms = (ora: string): EpochMs => new Date(ora).getTime();

export interface Banco {
  s: Servizi;
  stato: Stato;
  dominio: Dominio;
  /** Ogni chiamata ai servizi, in ordine: 'modifica:serie-fatta', 'toast:…', 'vibra:serie', 'motore.avvia', … */
  registro: string[];
  modifiche: MotivoModifica[];
  promesse: Promise<void>[];
  toast: { testo: string; stile: StileToast | undefined }[];
  vibra: FirmaAptica[];
  avvii: OpzioniAvvioTimer[];
  parlato: { testo: string; livello: LivelloVoce | undefined }[];
  feste: { icona: string; testo: string; firma: FirmaAptica | null; n: number }[];
  errori: unknown[];
  ora: { adesso: EpochMs };
  timer: { t: StatoTimer | null };
}

export function banco(o: {
  sessioni?: Sessione[]; ora?: string; giorno?: string | null; cat?: Catalogo; conferma?: boolean;
  pref?: Stato['pref']; schermo?: 'attivo' | 'non-supportato'; voceDisponibile?: boolean;
} = {}): Banco {
  const stato = statoV4(ordinaSessioni(o.sessioni ?? []));
  if (o.pref) stato.pref = o.pref;
  const cat = o.cat ?? catalogoV1;
  const dominio = creaDominio(cat, () => stato.sessioni);
  const ora = { adesso: ms(o.ora ?? ORA_S2) };
  const registro: string[] = [];
  const b: Omit<Banco, 's'> = {
    stato, dominio, registro, modifiche: [], promesse: [], toast: [], vibra: [], avvii: [], parlato: [], feste: [], errori: [], ora,
    timer: { t: null },
  };
  const log = (x: string): void => { registro.push(x); };
  const ui = creaStatoUi('proprietario', 'allenamento');
  ui.giorno = o.giorno ?? null;
  let modalita: ModalitaSchermo = 'seduta';
  const s = {
    modo: 'proprietario',
    cat,
    dominio,
    ui,
    archivio: {
      get stato() { return stato; },
      modifica(motivo: MotivoModifica, fn: (st: Stato) => void): Promise<void> {
        log('modifica:' + motivo);
        b.modifiche.push(motivo);
        fn(stato);
        stato.sessioni = ordinaSessioni(stato.sessioni);
        if (POLITICA[motivo].struttura) dominio.invalida();
        const p = Promise.resolve();
        b.promesse.push(p);
        return p;
      },
    },
    contesto() {
      log('contesto');
      return calcolaContesto(dominio, ora.adesso, sessioneInCorso(stato, ora.adesso));
    },
    adesso: () => ora.adesso,
    router: {
      invalida: (m: string) => { log('invalida:' + m); },
      mostra: (id: string) => { log('mostra:' + id); },
      visibile: () => 'allenamento',
      assicuraDisegnata: () => undefined,
      avvia: () => undefined,
      gen: 0,
    },
    motore: {
      avvia(x: OpzioniAvvioTimer) {
        log('motore.avvia');
        b.avvii.push(x);
        b.timer.t = {
          fine: ora.adesso + x.sec * 1000, tot: x.sec, label: x.label, tipo: x.tipo,
          ...(x.plank ? { modo: 'plank' as const, exId: x.plank.exId, idx: x.plank.idx } : {}),
          ...(x.sessId !== undefined ? { sessId: x.sessId } : {}),
          ...(x.cavallo !== undefined ? { cavallo: x.cavallo } : {}),
          ...(x.annuncio ? { annuncio: x.annuncio } : {}),
        };
      },
      ferma() { log('motore.ferma'); b.timer.t = null; },
      aggiungi: () => undefined,
      stato: () => b.timer.t,
      attivo: () => b.timer.t !== null,
      riconcilia: () => undefined,
      sospendi: () => undefined,
    },
    schermo: {
      aggiorna: () => { log('schermo.aggiorna'); },
      tocco: () => { log('schermo.tocco'); },
      stato: () => o.schermo ?? 'attivo',
      modalita: () => modalita,
      impostaModalita: (m: ModalitaSchermo) => { log('schermo.modalita:' + m); modalita = m; },
      suCambio: () => () => undefined,
    },
    aptica: { tipo: 'vibrate', vibra: (f: FirmaAptica) => { log('vibra:' + f); b.vibra.push(f); return true; } },
    voce: {
      disponibile: () => o.voceDisponibile ?? true,
      sblocca: () => { log('voce.sblocca'); },
      parla: (testo: string, livello?: LivelloVoce) => { log('voce.parla'); b.parlato.push({ testo, livello }); },
      zitta: () => undefined,
      livello: (): LivelloVoce => 'bassa',
      impostaLivello: (l: LivelloVoce, id: string | null) => { log('voce.livello:' + l + ':' + String(id)); },
    },
    celebra: {
      festa: (icona: string, testo: string, firma: FirmaAptica | null, n: number) => { log('festa'); b.feste.push({ icona, testo, firma, n }); },
      cavallata: () => { log('cavallata'); },
      precaricaCavallo: () => undefined,
    },
    cassetto: {
      apri: (x: { exId: string; i: number; campo: string }) => { log('cassetto.apri:' + x.exId + ':' + String(x.i) + ':' + x.campo); },
      chiudi: () => { log('cassetto.chiudi'); },
      aperto: () => null,
    },
    luogo: { rileva: (i: boolean) => { log('luogo.rileva:' + String(i)); } },
    avvisoPerso: { chiudi: () => { log('avvisoPerso.chiudi'); } },
    segreti: { persistente: false, leggi: () => Promise.reject(new Error('non serve')), scrivi: () => Promise.resolve(), noti: () => [] },
    esegui(nome: string, fn: () => void | Promise<void>) {
      log('esegui:' + nome);
      try {
        const r = fn();
        if (r) r.catch((e: unknown) => { b.errori.push(e); });
      } catch (e) {
        b.errori.push(e);
      }
    },
    toast(testo: string, stile?: StileToast) { log('toast:' + testo); b.toast.push({ testo, stile }); },
    conferma: (t: string) => { log('conferma:' + t); return o.conferma ?? true; },
    chiedi: () => null,
    salvaFile: () => Promise.resolve('annullato' as const),
  } as unknown as Servizi;
  const servizi = s as { -readonly [K in keyof Servizi]: Servizi[K] };
  servizi.serie = creaAzioniSerie(() => s);
  servizi.allenamento = creaAllenamentoPerTimer(() => s, null);
  return { ...b, s };
}

/** Una seduta APERTA di oggi (o di un altro giorno) con serie per esercizio: id fisso, inizio come chiesto. */
export function aperta(o: { data: string; giorno: string; scheda: number; settimana: number; esercizi: Sessione['esercizi'];
  inizio?: EpochMs | null; id?: string } & Partial<Sessione>): Sessione {
  const { data, giorno, scheda, settimana, esercizi, inizio = null, id = data + '-aperta', ...resto } = o;
  return { ...seduta({ data, giorno, scheda, settimana, esercizi, chiusa: false, inizio, id }), fine: null, ...resto };
}

/** Le serie del giorno di una scheda tutte fatte (o le prime n esercizi). */
export function tutteFatte(d: Dominio, sc: SchedaDef, w: number, giorno: string, quanti = Infinity): Sessione['esercizi'] {
  const g = d.schedaSettimana(w, sc).giorni.find((x) => x.id === giorno);
  const out: Sessione['esercizi'] = {};
  g?.esercizi.slice(0, quanti).forEach((e) => { out[e.id] = Array.from({ length: e.serie }, () => S(10, 8)); });
  return out;
}

export function scheda(id: number): SchedaDef {
  const sc = catalogoV1.schedaPerId(id);
  if (!sc) throw new Error('manca la scheda ' + String(id));
  return sc;
}

/** Il primo punto del registro con quel prefisso (−1 se assente). */
export const pos = (r: readonly string[], prefisso: string): number => r.findIndex((x) => x.startsWith(prefisso));
