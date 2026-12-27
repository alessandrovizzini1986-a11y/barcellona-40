/* Composizione dei servizi (contratto §2 Servizi, §3.14, §4.1–§4.5; D-04, C-03, C-05, C-14, C-15, C-32).
   Un solo oggetto Servizi, creato qui e passato in modo esplicito a viste, azioni e componenti. Il grafo è ciclico
   (motore ↔ effetti ↔ Focus Bar ↔ allenamento ↔ cassetto ↔ viste): si chiude con il binding tardivo, cioè getter e
   funzioni `() => s` letti solo quando servono, mai durante la costruzione.
   - esegui(nome, fn): azioneProtetta di P06 (C-03), chiamata subito, nel gesto.
   - gestoreEventi: le reazioni di §4.4 agli eventi dell'Archivio, nell'ordine scritto lì. Non chiama mai
     modifica()/sostituisci() (C-42).
   - cicloVita: l'ordine unico del rientro (§4.4, C-15), registrato da avvio.ts e trainer.ts con pwa/ciclo-vita.ts.
   - Vista trainer (C-32): motore, schermo, cassetto, serie, allenamento, luogo, avvisoPerso sono oggetti nulli che non
     scrivono nulla; segreti in memoria; niente Focus Bar, cassetto, avviso perso né sezione Dati.
   - App Android (nativo/ponte.ts): dove il guscio dichiara una capacità, qui si sceglie l'adattatore nativo di voce,
     schermo, aptica, file, stampa e timer; senza ponte ogni scelta ricade su quella del browser. Il resto dell'app
     Android (tasto Indietro, widget, primo avvio) lo collega avvio.ts con app/android.ts. */
import type {
  AllenamentoPerTimer, ApiCassetto, ApiLuogo, Archivio, AzioniSerie, Contesto, EventoArchivio, GestoreSchermo,
  IdVista, ModoApp, MotoreTimer, RapportoAvvio, Servizi, StatoTimer, Vista,
} from '../types.ts';
import { CHIAVI_LS } from '../costanti.ts';
import { dataLocale } from '../catalogo/calendario.ts';
import { catalogo } from '../catalogo/catalogo.ts';
import { creaDepositoSegreti } from '../crypto/segreti.ts';
import { creaDominio } from '../dominio/dominio.ts';
import { giornoAlBoot, giornoSuggerito } from '../dominio/giorno.ts';
import { azioneProtetta, proteggiVista } from '../errori/confine.ts';
import { annota, tenta, tentaAsync } from '../errori/diagnostica.ts';
import { creaAptica } from '../feedback/aptica.ts';
import { conSuono, creaMotoreSuono } from '../feedback/suono.ts';
import { creaVoce, creaVoceNativa } from '../feedback/voce.ts';
import { creaPonte } from '../nativo/ponte.ts';
import { sessioneInCorso } from '../persistenza/bonifica.ts';
import { creaGestoreAggiornamento, type GestoreAggiornamento } from '../pwa/aggiornamento.ts';
import { creaBannerAggiornamento } from '../pwa/banner-aggiornamento.ts';
import type { AscoltatoreCicloVita } from '../pwa/ciclo-vita.ts';
import { salvaFile } from '../pwa/file.ts';
import { eInstallata, suggerisciInstallazione } from '../pwa/installazione.ts';
import { firmaDocumento, versioneSW } from '../pwa/registra.ts';
import { creaControlloSchermoNativo } from '../schermo/controllo-nativo.ts';
import { creaGestoreSchermo } from '../schermo/gestore.ts';
import { creaControlloSchermo } from '../schermo/wakelock.ts';
import { creaAvvisoPerso } from '../timer/avviso-perso.ts';
import { creaEsecutoreEffetti } from '../timer/effetti.ts';
import { creaMotoreTimer } from '../timer/motore.ts';
import { tipoDi } from '../timer/nucleo.ts';
import { creaAzioniSerie } from '../ui/allenamento/azioni.ts';
import { creaAllenamentoPerTimer } from '../ui/allenamento/per-timer.ts';
import type { Guida } from '../ui/allenamento/guida.ts';
import { creaVistaAllenamento } from '../ui/allenamento/vista.ts';
import { creaCelebrazioni } from '../ui/componenti/festa.ts';
import { creaToast } from '../ui/componenti/toast.ts';
import { creaSezioneDati } from '../ui/dati/sezione.ts';
import { creaBottoneSu } from '../ui/scorri.ts';

/** Il foglio «Seduta salvata» dopo la festa della chiusura (cavallo e banner durano circa 2,5 s). */
const RITARDO_BACKUP_FINE_MS = 2600;
import { EVENTO_SEDUTA_CHIUSA } from '../ui/allenamento/azioni.ts';
import { creaIntestazione } from '../ui/intestazione.ts';
import { creaApiLuogo } from '../ui/luogo.ts';
import { creaVistaReport } from '../ui/report/vista.ts';
import { creaRouter } from '../ui/router.ts';
import { creaVistaScheda } from '../ui/scheda/vista.ts';
import { creaStatoUi } from '../ui/stato-ui.ts';
import { schedaCompilata } from '../ui/storico/scheda-compilata.ts';
import { creaVistaStorico } from '../ui/storico/vista.ts';
import { creaFocusBar } from '../ui/strumenti/focus-bar.ts';
import { creaCassetto } from '../ui/strumenti/tastierino.ts';
import { testo } from '../ui/testi.ts';
import { creaContestoVivo, type ContestoVivo } from './contesto-vivo.ts';
import { creaNotificheNative } from './notifiche-nativo.ts';
import { creaTimerNativo } from './timer-nativo.ts';

/** Numero di versione per la diagnostica (impostaVersione): testoDiagnostica scrive già «IronHorse » davanti. Quella
 *  del SW, quando c'è, si aggiunge dopo la registrazione (bp-2 §6.4). */
export const VERSIONE = '2.0';
/** Versione dichiarata dell'app (meta degli snapshot, backup). */
export const VERSIONE_APP = 'IronHorse ' + VERSIONE;

/** Testi di §4.4 e bp-1 §8.4 che il catalogo di ui/testi.ts non ha (rapporto P12). */
export const T = {
  conflitto: 'Dati aggiornati da un\'altra finestra: ripeti l\'ultima azione',
  degradato: 'Archivio del telefono non raggiungibile: i dati sono nella copia locale. Esporta un backup e riapri l\'app.',
} as const;

/** App Android: ogni quanto, e per quante volte, si richiede al guscio se il motore di sintesi è pronto. */
const ATTESA_VOCE_MS = 1000, TENTATIVI_VOCE = 30;
/** Un controllo d'aggiornamento del SW al rientro al massimo ogni ora (bp-2 §6.1 punto 5, INV-231). */
export const CONTROLLO_SW_MS = 3_600_000;
/** Lo stesso avviso arrivato due volte di fila (degradato + avviso, bp-1 §8.4) dà un toast solo. */
const DOPPIONE_MS = 1500;

/** Ciò che serve ad avvio.ts e trainer.ts oltre ai Servizi del contratto (estensione compatibile di §3.14). */
export interface ServiziApp extends Servizi {
  readonly contestoVivo: ContestoVivo;
  readonly intestazione: { disegna(): void; aggiorna(): void };
  /** Le viste già avvolte da proteggiVista, nell'ordine della tab bar. */
  readonly viste: readonly Vista[];
  readonly aggiornamento: GestoreAggiornamento;
  /** §4.4: nascosta, rientro (ordine unico, C-15), uscita. */
  readonly cicloVita: AscoltatoreCicloVita;
  /** Le reazioni di §4.4 agli eventi dell'Archivio (esportato per i test). */
  gestoreEventi(e: EventoArchivio): void;
  /** Focus Bar e banner d'aggiornamento dopo un cambio che non passa dall'Archivio (boot, rientro). */
  aggiornaBarre(): void;
  /** La registrazione del SW, per il controllo orario al rientro. */
  impostaRegistrazione(reg: ServiceWorkerRegistration | null): void;
  /** C-33, vista trainer: un Archivio nuovo dietro il getter, poi dominio, Contesto e viste ricalcolati. */
  sostituisciArchivio(a: Archivio): void;
  /** «Una serie alla volta», per chi la chiude da fuori (il tasto Indietro dell'app Android); null in vista trainer. */
  readonly guida: Guida | null;
  /** App Android appena installata: con lo storico vuoto, il foglio «Porta qui il tuo storico» della sezione Dati. */
  proponiPrimoAvvio(): void;
}

/* ───────────────────────── oggetti nulli della vista trainer (C-32) ───────────────────────── */

const nonQui = (cosa: string): void => { annota('errore', 'trainer', cosa + ' in vista trainer'); };

const MOTORE_NULLO: MotoreTimer = {
  avvia() { nonQui('motore.avvia'); },
  ferma() { /* nessun timer in vista trainer */ },
  aggiungi() { /* idem */ },
  stato: () => null,
  attivo: () => false,
  riconcilia() { /* idem */ },
  sospendi() { /* idem */ },
};
const SCHERMO_NULLO: GestoreSchermo = {
  aggiorna() { /* il trainer non tiene acceso lo schermo */ },
  tocco() { /* idem */ },
  stato: () => 'non-supportato',
  modalita: () => 'mai',
  impostaModalita() { nonQui('schermo.impostaModalita'); },
  suCambio: () => () => undefined,
};
const CASSETTO_NULLO: ApiCassetto = {
  apri() { /* non montato (§4.5) */ },
  chiudi() { /* idem */ },
  aperto: () => null,
};
const SERIE_NULLE: AzioniSerie = {
  imposta() { nonQui('serie.imposta'); return Promise.resolve(); },
  spunta() { nonQui('serie.spunta'); return Promise.resolve(); },
  cella: () => null,
};
const ALLENAMENTO_NULLO: AllenamentoPerTimer = {
  sedutaInCorso: () => null,
  prossimaSerie: () => null,
  fraseProssima: () => '',
  testoProssima: () => null,
  segnaPlank(exId) {
    nonQui('allenamento.segnaPlank');
    return { segnata: false, restano: 0, recSec: 0, nome: catalogo.defById(exId)?.n ?? '', ultimo: false };
  },
  rtInCorsa: () => false,
  vaiAllaSerie() { /* niente tab Allenamento in vista trainer */ },
  focusAperto: () => false,
};
const LUOGO_NULLO: ApiLuogo = { rileva() { /* niente 📍 in vista trainer (INV-193) */ } };
const AVVISO_NULLO = { chiudi() { /* non montato */ } };

/* ───────────────────────── composizione ───────────────────────── */

/** Gli host di §5.3 stanno in index.html: se ne manca uno l'avvio si ferma (avviaProtetto mostra l'errore). */
const trova = (doc: Document, sel: string): HTMLElement => {
  const el = doc.querySelector<HTMLElement>(sel);
  if (!el) throw new Error('index.html senza ' + sel);
  return el;
};
export const perId = (doc: Document, id: string): HTMLElement => trova(doc, '#' + id);

/** `bannerTrainer` (facoltativo, in più rispetto alla firma di §3.14): riempie #tbanner dello Storico in vista trainer;
 *  lo passa app/trainer.ts, che tiene l'esito del caricamento (servizi.ts non importa trainer.ts: niente cicli). */
export function creaServizi(d: {
  modo: ModoApp; archivio: Archivio; rapporto: RapportoAvvio | null; doc: Document; win: Window;
  bannerTrainer?: (host: HTMLElement) => void;
}): ServiziApp {
  const { modo, doc, win } = d;
  const trainer = modo === 'trainer';
  const adesso = (): number => Date.now();
  const pianifica = (f: () => void, ms: number): number => win.setTimeout(f, ms);
  const annulla = (h: number): void => { win.clearTimeout(h); };
  /** In vista trainer nessuna lettura o scrittura di localStorage (INV-008, INV-192). */
  const storage: Storage | null = trainer ? null : tenta('servizi', () => win.localStorage) ?? null;

  let archivio = d.archivio;
  const dominio = creaDominio(catalogo, () => archivio.stato.sessioni);
  const ui = creaStatoUi(modo, 'allenamento');
  const toast = creaToast(perId(doc, 'toasts'), doc);
  const ponte = creaPonte(win);
  const scelta = { doc, storage, sessioneCorrente: () => (trainer ? null : sessioneInCorso(archivio.stato, adesso())?.id ?? null) };
  // la WebView non ha la sintesi vocale: con la capacità «voce» parla il telefono, pronto o no (lo dice disponibile())
  const voce = ponte.ha('voce') ? creaVoceNativa({ ponte, ...scelta }) : creaVoce({ win, ...scelta });
  // SPEC Forge §6.4: l'aptica che suona (volume dal livello della voce); in vista trainer niente suoni (§4.15)
  const aptica = trainer ? creaAptica({ nav: win.navigator, doc, ponte })
    : conSuono(creaAptica({ nav: win.navigator, doc, ponte }), creaMotoreSuono({ win, doc, livello: () => voce.livello() }));
  const celebra = creaCelebrazioni({ doc, win, aptica, trainer });
  const segreti = creaDepositoSegreti(trainer ? null : archivio.kv);

  // binding tardivo (D-04): servizi assegnati più sotto, letti solo dopo la costruzione
  let motore: MotoreTimer = MOTORE_NULLO;
  let schermo: GestoreSchermo = SCHERMO_NULLO;
  let cassetto: ApiCassetto = CASSETTO_NULLO;
  let serie: AzioniSerie = SERIE_NULLE;
  let allenamento: AllenamentoPerTimer = ALLENAMENTO_NULLO;
  let luogo: ApiLuogo = LUOGO_NULLO;
  let avvisoPerso: { chiudi(): void } = AVVISO_NULLO;
  let focusBar: { aggiorna(): void } | null = null;
  let registrazione: ServiceWorkerRegistration | null = null;
  let ultimoControlloSw = adesso();
  let ultimoAvviso: { testo: string; il: number } | null = null;
  let viste: Vista[] = [];
  let guida: Guida | null = null;
  let notifiche: ReturnType<typeof creaNotificheNative> | undefined;
  /** Da quando la pagina è visibile senza interruzioni; null se è nascosta. Lo leggono solo gli effetti del timer
   *  nell'app Android («davanti»): se viene da prima della scadenza, a quell'ora l'app era in primo piano. */
  let visibileDal: number | null = doc.visibilityState !== 'hidden' ? adesso() : null;
  /** Recupero, plank, RT o modalità trainer: niente banner d'aggiornamento né ricarica a metà serie (bp-2 §6.3). */
  const occupato = (): boolean => motore.attivo() || allenamento.rtInCorsa() || ui.focus.aperto;

  const aggiornaBarre = (): void => {
    const fb = focusBar;
    if (fb) tenta('servizi.focusBar', () => { fb.aggiorna(); }, 'errore');
    tenta('servizi.banner', () => { banner.aggiorna(); }, 'errore');
  };

  const contestoVivo = creaContestoVivo({
    dominio, adesso, pianifica, annulla,
    // C-05: la stessa seduta in corso di timer, schermo, voce e Focus Bar
    inCorso: () => sessioneInCorso(archivio.stato, adesso()),
    suCambio: () => {
      router.invalida('contesto');
      intestazione.aggiorna();
      aggiornaBarre();
    },
    suTick: () => {
      intestazione.aggiorna();
      aggiornaBarre();
    },
  });

  const avvisa = (t: string): void => {
    const ora = adesso();
    if (ultimoAvviso && ultimoAvviso.testo === t && ora - ultimoAvviso.il < DOPPIONE_MS) return;
    ultimoAvviso = { testo: t, il: ora };
    toast(t, 'warn');
  };

  const s: ServiziApp = {
    modo,
    cat: catalogo,
    get archivio() { return archivio; },
    dominio,
    contesto: (): Contesto => contestoVivo.contesto(),
    ui,
    get router() { return router; },
    get motore() { return motore; },
    get schermo() { return schermo; },
    aptica,
    voce,
    celebra,
    get cassetto() { return cassetto; },
    get serie() { return serie; },
    get allenamento() { return allenamento; },
    get luogo() { return luogo; },
    segreti,
    get avvisoPerso() { return avvisoPerso; },
    timerNativo: !trainer && ponte.ha('timer'),
    get notifiche() { return notifiche; },
    fileNativo: ponte.ha('file'),
    esegui(nome, fn) {
      azioneProtetta(nome, fn, { toast, dopo: () => { router.invalida('ui'); } })();
    },
    toast,
    conferma: (t) => win.confirm(t),
    chiedi: (t, predefinito) => win.prompt(t, predefinito),
    salvaFile: (nome, blob, tipo) => salvaFile(nome, blob, tipo, { nav: win.navigator, doc, ponte }),
    adesso,

    contestoVivo,
    get intestazione() { return intestazione; },
    get viste() { return viste; },
    get aggiornamento() { return aggiornamento; },
    cicloVita: {
      nascosta() {
        visibileDal = null;
        doc.body.classList.add('pausa');
        motore.sospendi();
        contestoVivo.sospendi();
        void tentaAsync('servizi.flush', archivio.flush(), 'avviso');
      },
      /** §4.4, l'unico ordine del rientro (visibilità, pageshow, focus, resume: una notifica, C-04, C-15). */
      visibile() {
        contestoVivo.avvia();                                                         // 1 (A2, INV-028)
        void tentaAsync('servizi.ricarica', archivio.ricaricaSeCambiato(), 'avviso');  // 2
        // prima del timer; a pagina già visibile (focus, pageshow) resta com'è, e un pageshow a pagina ancora nascosta non conta
        if (doc.visibilityState !== 'hidden') visibileDal ??= adesso();
        motore.riconcilia();                                                          // 3
        if (allenamento.rtInCorsa()) router.invalida('ui');                          // 4
        schermo.aggiorna();                                                           // 5
        notifiche?.rileggi();                          // app Android: il permesso può essere cambiato nelle impostazioni
        const ora = adesso();                                                         // 6 (INV-231)
        if (registrazione && ora - ultimoControlloSw >= CONTROLLO_SW_MS) {
          ultimoControlloSw = ora;
          void tentaAsync('servizi.sw', registrazione.update(), 'avviso');
        }
        doc.body.classList.remove('pausa');                                          // 7 (INV-230)
        aggiornaBarre();
        // app Android: il guscio può aver perso il «pronto» dell'avvio (un onPageStarted arrivato dopo lo cancella) e
        // credere la pagina non viva per tutta la seduta, con due avvisi a ogni fine recupero. Ridetto a ogni rientro,
        // lo stato si ripara; per il guscio un «pronto» ripetuto non cambia nulla (MainActivity.webPronta).
        if (ponte.presente) ponte.invia({ tipo: 'pronto' });
      },
      uscita() {
        void tentaAsync('servizi.flush', archivio.flush(), 'avviso');
      },
    },
    gestoreEventi(e) {
      switch (e.tipo) {
        case 'cambiato':
          if (e.struttura) dominio.invalida();                // INV-206, INV-208: target dalla cache svuotata
          contestoVivo.ricalcola();                           // C-05: anche su struttura:false; prima di invalida(motivo)
          // INV-204 (r.3537): dopo import e ripristini dal sito il giorno torna quello consigliato
          if (e.motivo === 'import') ui.giorno = giornoSuggerito(dominio, contestoVivo.contesto());
          router.invalida(e.motivo);
          aggiornaBarre();
          intestazione.aggiorna();
          if (e.struttura) schermo.aggiorna();
          break;
        case 'ricaricato':
          dominio.invalida();
          contestoVivo.ricalcola();
          cassetto.chiudi();
          router.invalida('ricaricato');
          if (e.perche === 'conflitto') toast(T.conflitto, 'warn');
          intestazione.aggiorna();
          aggiornaBarre();
          break;
        case 'degradato':
          avvisa(e.causa === 'quota' ? testo('salva.quota') : T.degradato);
          router.invalida('ui');                              // la riga nella sezione Dati
          break;
        case 'avviso':
          avvisa(e.testo);
          break;
        case 'salvato':
          break;
      }
    },
    aggiornaBarre,
    impostaRegistrazione(reg) { registrazione = reg; },
    sostituisciArchivio(a) {
      togliAscolto();
      archivio = a;
      togliAscolto = archivio.ascolta((e) => { s.gestoreEventi(e); });
      dominio.invalida();
      contestoVivo.ricalcola();
      router.invalida('ricaricato');
      intestazione.aggiorna();
    },
    get guida() { return guida; },
    proponiPrimoAvvio() { sezione?.proponiPrimoAvvio(); },
  };

  const aggiornamento = creaGestoreAggiornamento({
    firmaPagina: firmaDocumento(doc, import.meta.env.BASE_URL),
    flush: () => archivio.flush(),
    occupato,
    ricarica: () => { win.location.reload(); },
    memoriaSessione: tenta('servizi', () => win.sessionStorage) ?? { getItem: () => null, setItem: () => undefined },
    ora: adesso,
  });
  const banner = creaBannerAggiornamento(perId(doc, 'banner-aggiornamento'), aggiornamento, occupato);
  aggiornamento.suCambio(() => { banner.aggiorna(); });

  if (!trainer) {
    allenamento = creaAllenamentoPerTimer(() => s, doc);
    serie = creaAzioniSerie(() => s);
    const ap = creaAvvisoPerso(perId(doc, 'avviso-perso'), { vaiAllaSerie: () => { allenamento.vaiAllaSerie(); }, ora: adesso });
    avvisoPerso = ap;
    const fb = creaFocusBar(perId(doc, 'focus-bar'), () => s);
    focusBar = fb;
    const timerNativo = s.timerNativo ? creaTimerNativo({ ponte, allenamento: () => allenamento, voce, ora: adesso }) : null;
    // la notifica di fine recupero ha bisogno del permesso: lo si propone a recupero avviato, mai sopra un'altra cosa aperta
    if (timerNativo && ponte.ha('notifiche')) notifiche = creaNotificheNative({
      ponte, host: perId(doc, 'sheetHost'), storage, ora: adesso, pianifica, toast, suCambio: () => { router.invalida('ui'); },
      libero: () => {
        const t = motore.stato();
        return t !== null && tipoDi(t) === 'recupero' && t.fine > adesso() && doc.visibilityState !== 'hidden'
          && cassetto.aperto() === null && doc.querySelector('#sheetHost .sheet, #tutHost .tut') === null;
      },
    });
    const esegui = creaEsecutoreEffetti({
      vista: () => fb, allenamento: () => allenamento, celebra: () => celebra, voce, aptica, avvisoPerso: ap,
      motore: () => motore, ora: adesso, dopoChiusura: () => { banner.aggiorna(); },
      // app rimasta davanti fino alla scadenza: il guscio ha taciuto, e se la pagina arriva tardi i segnali li dà lei
      ...(timerNativo ? { giaAvvisato: timerNativo.avvisato, davanti: (t: StatoTimer) => visibileDal !== null && visibileDal <= t.fine } : {}),
    });
    motore = creaMotoreTimer({
      ora: adesso, pianifica, annulla, storage, visibile: () => doc.visibilityState !== 'hidden',
      esegui,
      dopoCambio: () => {
        schermo.aggiorna();
        aggiornaBarre();
      },
      // C-14, INV-119 (r.2798): il cavallo si precarica per ogni timer che non è un plank; l'avviso perso si chiude
      dopoAvvio: (t) => {
        if (tipoDi(t) !== 'plank') celebra.precaricaCavallo();
        ap.chiudi();
        if (tipoDi(t) === 'recupero') notifiche?.suRecupero();
      },
      ...(timerNativo ? { dopoStato: timerNativo.osserva } : {}),
      uid: () => Math.random().toString(36).slice(2, 10),
      ascoltaStorage: (cb) => {
        const f = (e: StorageEvent): void => { if (e.key === null || e.key === CHIAVI_LS.timer) cb(); };
        win.addEventListener('storage', f);
        return () => { win.removeEventListener('storage', f); };
      },
    });
    const api = 'wakeLock' in win.navigator ? win.navigator.wakeLock : null;
    schermo = creaGestoreSchermo({
      controllo: ponte.ha('schermo') ? creaControlloSchermoNativo(ponte) : creaControlloSchermo({ api, doc }), storage, trainer: false,
      motore: () => motore, allenamento: () => allenamento, ora: adesso, pianifica, annulla,
    });
    cassetto = creaCassetto(perId(doc, 'cassetto'), () => s);
    luogo = creaApiLuogo({
      servizi: () => s, geo: 'geolocation' in win.navigator ? win.navigator.geolocation : null,
      dopo: () => { intestazione.aggiorna(); },
    });
  }

  let vistaReport: Vista | null = null;
  const router = creaRouter({
    nav: trova(doc, 'nav.tabs'), doc, win, aptica,
    primaDiMostrare: (_da: IdVista, a: IdVista) => {
      ui.tab = a;
      cassetto.chiudi();
      // parità con r.3465: il Report si rifà a ogni ritorno sulla tab (data «generato il», finestra del periodo)
      if (a === 'report' && vistaReport) vistaReport.genDisegnata = -1;
    },
  });
  const intestazione = creaIntestazione(perId(doc, 'testata'), s);

  const sezione = trainer ? null : creaSezioneDati(s, {
    versioneApp: versioneSW, installazione: suggerisciInstallazione(win), installata: eInstallata(win), rapporto: d.rapporto,
    idb: tenta('servizi', () => win.indexedDB) ?? null, storage, appAndroid: ponte.info()?.app.nome ?? '',
  });
  // bottone «↑» per tornare in cima, in ogni vista (anche trainer)
  tenta('servizi.su', () => { creaBottoneSu(doc, win); }, 'errore');
  // a seduta chiusa il foglio «Seduta salvata» col backup da caricare nella chat (EVENTO_SEDUTA_CHIUSA, azioni.ts)
  // il foglio arriva a festa finita (cavallo, coriandoli e toast lo coprivano) e con la pagina riportata in cima
  if (sezione) {
    // 22/12: lo storico di Stefano si riallinea da solo all'avvio, al rientro, al ritorno della rete e dopo ogni
    // cambio di struttura (seduta eliminata, import); a seduta chiusa ci pensa proponiBackupFine
    const allinea = (): void => { sezione.sincronia.pianifica(); };
    allinea();
    win.addEventListener('online', allinea);
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') allinea(); });
    archivio.ascolta((e) => { if (e.tipo === 'cambiato' && e.struttura && e.motivo !== 'chiusura') allinea(); });
    doc.addEventListener(EVENTO_SEDUTA_CHIUSA, () => {
      win.setTimeout(() => {
        tenta('servizi.backupFine', () => { win.scrollTo({ top: 0, behavior: 'instant' }); sezione.proponiBackupFine(); }, 'errore');
      }, RITARDO_BACKUP_FINE_MS);
    });
  }
  const proteggi = (v: Vista): Vista => proteggiVista(v, {
    apriExport: () => {
      if (sezione) sezione.apriExport();
      else annota('info', 'trainer', 'export dal riquadro in vista trainer: niente da esportare');
    },
  });
  const storico = proteggi(creaVistaStorico(s, perId(doc, 'view-history'), {
    sezioneDati: (h) => { if (sezione) sezione.disegna(h); else h.innerHTML = ''; },
    bannerTrainer: (h) => { if (d.bannerTrainer) d.bannerTrainer(h); else h.innerHTML = ''; },
  }));
  vistaReport = proteggi(creaVistaReport(s, perId(doc, 'view-report'), {
    schedaCompilata: (x) => schedaCompilata(s, x),
    // app Android: window.print() nella WebView non fa nulla, stampa (e salva il PDF) il guscio
    stampa: () => ponte.ha('stampa') && ponte.invia({ tipo: 'stampa', nome: 'ironhorse-report-' + dataLocale(adesso()) }) !== null,
  }));
  const vistaAllenamento = trainer ? null : creaVistaAllenamento(s, perId(doc, 'view-workout'));   // #focusHost esiste già (index.html)
  guida = vistaAllenamento?.guida ?? null;
  viste = vistaAllenamento ? [proteggi(vistaAllenamento), proteggi(creaVistaScheda(s, perId(doc, 'view-plan'))), storico, vistaReport]
    : [storico, vistaReport];

  // §4.2 punto 4 (INV-062): il giorno del boot
  if (!trainer) ui.giorno = giornoAlBoot(dominio, contestoVivo.contesto());

  // app Android: il motore di sintesi del telefono può arrivare dopo la pagina. Lo si richiede ogni secondo, e quando è
  // pronto il pannello passa da «Suoni» a «Voce» da solo, senza aspettare un tocco
  if (ponte.ha('voce') && !voce.disponibile()) {
    const riprova = (restano: number): void => {
      pianifica(() => { if (voce.disponibile()) router.invalida('ui'); else if (restano > 1) riprova(restano - 1); }, ATTESA_VOCE_MS);
    };
    riprova(TENTATIVI_VOCE);
  }

  // §4.2 punto 6
  let togliAscolto = archivio.ascolta((e) => { s.gestoreEventi(e); });
  return s;
}
