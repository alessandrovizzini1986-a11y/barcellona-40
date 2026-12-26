/* Vista trainer (contratto §3.14, §4.5; INV-187…192, C-23, C-32, C-33): `?trainer`, `?trainer=report`,
   `trainer.html#k=…`. L'archivio pubblicato si scarica e si decifra (P06, nessun IndexedDB, nessun localStorage) e si
   apre un Archivio in sola lettura: mai dati locali, nemmeno in errore (INV-192). L'unica eccezione è il flag
   d'interfaccia tour_trainer_v2_done, scritto a '1' solo alla chiusura dello Spotlight Tour del trainer (D-T3), con
   tour_trainer_novita_hub_done (passo «Novità» visto, stesso tipo di flag).
   Viste Storico e Report sole; banner in #tbanner (INV-189) o l'errore con «Riprova»; banner d'aggiornamento montato
   anche qui (C-23); hashchange ricarica i dati sul posto, senza location.reload() (C-33, D-53). Diagnostica solo in
   memoria. */
import type { Archivio } from '../types.ts';
import { CHIAVI_LS, COSTANTI } from '../costanti.ts';
import { catalogo } from '../catalogo/catalogo.ts';
import { dataLocale } from '../catalogo/calendario.ts';
import { caricaVistaTrainer, type EsitoTrainer } from '../condivisione/trainer.ts';
import { annota, collegaDeposito, tenta, tentaAsync } from '../errori/diagnostica.ts';
import { attendiInfo, creaPonte } from '../nativo/ponte.ts';
import { apriArchivio } from '../persistenza/archivio.ts';
import { statoVuoto } from '../persistenza/avvio.ts';
import { registraCicloVita } from '../pwa/ciclo-vita.ts';
import { firmaDocumento, registraSW } from '../pwa/registra.ts';
import { delega, esc } from '../ui/dom.ts';
import { testo } from '../ui/testi.ts';
import { VERSIONE_APP, creaServizi, perId } from './servizi.ts';
import { creaTour } from './tour/motore.ts';
import { tourDaVedere } from './tour/partenza.ts';
import { PERCORSO_NOVITA_TRAINER, PERCORSO_TRAINER } from './tour/percorsi.ts';

/** INV-189: «… aggiornato al 20 novembre 2026 alle 20:00» (r.3481–3482). */
function quando(aggiornato: string): string {
  const d = new Date(aggiornato);
  if (Number.isNaN(d.getTime())) return '';
  return testo('trainer.aggiornato', {
    data: d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }),
    ora: d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
  });
}

/** INV-189 (r.3477–3483): sola lettura + «Storico di Alessandro · aggiornato al …», «Nessuno storico pubblicato per
 *  ora.» senza sedute; in errore il titolo e il testo del motivo (bp-5 §6.3) con «Riprova». e null = non ancora caricato. */
export function disegnaBannerTrainer(host: HTMLElement, e: EsitoTrainer | null, aggiornato: string | null): void {
  if (!e) { host.innerHTML = ''; return; }
  const testa = '<b>' + esc(testo('trainer.banner')) + '</b>';
  if (e.tipo === 'errore') {
    host.innerHTML = '<div class="tbanner errore" data-testid="banner-trainer">' + testa +
      '<div role="alert" data-testid="errore-trainer"><strong>' + esc(e.titolo) + '</strong><span>' + esc(e.testo) + '</span></div>' +
      '<button type="button" class="btn sm" data-a="trainer-riprova">' + esc(testo('errore.riprova')) + '</button></div>';
    return;
  }
  const riga = e.stato.sessioni.length
    ? testo('trainer.storico') + (aggiornato ? quando(aggiornato) : '')
    : testo('trainer.nonPubblicato');
  host.innerHTML = '<div class="tbanner" data-testid="banner-trainer">' + testa + '<span>' + esc(riga) + '</span></div>';
}

/** Archivio in sola lettura sullo stato pubblicato, o vuoto (mai i dati del telefono, INV-192). */
async function archivioDi(e: EsitoTrainer): Promise<Archivio> {
  const { archivio } = await apriArchivio({
    idb: null, storage: null, catalogo, adesso: Date.now, versioneApp: VERSIONE_APP,
    schedaAttivaId: () => catalogo.schedaPerData(dataLocale(Date.now())).id,
    persistenzaStorage: null, installata: false,
  }, { solaLettura: e.tipo === 'ok' ? e.stato : statoVuoto() });
  return archivio;
}

export async function avviaTrainer(vista: 'storico' | 'report'): Promise<void> {
  const doc = document, win = window;
  collegaDeposito(null);                                   // diagnostica solo in memoria (§4.5)
  doc.body.classList.add('trainer');                      // INV-187
  doc.title = testo('trainer.titolo');
  const base = new URL('.', win.location.href);
  const carica = (): Promise<EsitoTrainer> =>
    caricaVistaTrainer({ fetch: (i, o) => win.fetch(i, o), hash: win.location.hash, base, cat: catalogo, adesso: Date.now(), online: true });

  let esito = await carica();
  await attendiInfo(creaPonte(win));                     // app Android: come in avvio.ts, prima di creaServizi
  const s = creaServizi({
    modo: 'trainer', archivio: await archivioDi(esito), rapporto: null, doc, win,
    bannerTrainer: (h) => { disegnaBannerTrainer(h, esito, esito.tipo === 'ok' ? esito.aggiornato : null); },
  });
  // Spotlight Tour del trainer (D-T3, D-T4, D-T5): l'unica scrittura locale della vista trainer è tour_trainer_v2_done,
  // alla chiusura. localStorage si legge qui, fuori da creaServizi (servizi-trainer.dom.test.ts spia creaServizi).
  const storage = tenta('trainer', () => win.localStorage) ?? null;
  const tour = creaTour(s, perId(doc, 'tutHost'), { storage });

  /** C-33: caricamento nuovo sul posto; vince l'ultimo frammento (un hashchange durante un altro caricamento). */
  let giro = 0;
  const ricarica = async (): Promise<void> => {
    const mio = ++giro;
    const nuovo = await carica();
    const a = await archivioDi(nuovo);
    if (mio !== giro) return;
    esito = nuovo;
    s.sostituisciArchivio(a);                              // dominio, Contesto, router.invalida('ricaricato')
    const t = doc.getElementById('tbanner');
    if (t) disegnaBannerTrainer(t, esito, esito.tipo === 'ok' ? esito.aggiornato : null);
    tour.rinfresca();                                      // CRITICA M6: testo e bersaglio del passo coi dati nuovi
  };
  win.addEventListener('hashchange', () => { void tentaAsync('trainer.hashchange', ricarica(), 'errore'); });
  doc.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('[data-a="trainer-riprova"]') : null;
    if (el) void tentaAsync('trainer.riprova', ricarica(), 'errore');
  });

  s.intestazione.disegna();                                // saluto fisso «Allenamenti di Ale» (INV-191)
  s.ui.tab = vista;                                        // router.avvia non passa da primaDiMostrare (§4.1)
  s.router.avvia(s.viste, vista);
  const testata = doc.getElementById('testata');
  if (testata) delega(testata, 'click', (a) => { if (a === 'aiuto') tour.apri(PERCORSO_TRAINER, 'aiuto'); });
  // D-T4: una volta, dopo il primo caricamento (anche in errore: il passo 2 spiega l'errore); mai su hashchange o Riprova.
  // Chi il tour l'aveva già visto riceve una volta sola il passo della novità «Settimana per esercizio».
  const daAprire = (): typeof PERCORSO_TRAINER | null => tourDaVedere(storage, CHIAVI_LS.tourTrainer) ? PERCORSO_TRAINER
    : tourDaVedere(storage, CHIAVI_LS.novitaTrainer) ? PERCORSO_NOVITA_TRAINER : null;
  if (daAprire()) {
    win.setTimeout(() => {
      const p = daAprire();
      if (p && doc.visibilityState === 'visible') tour.apri(p, 'auto');
    }, COSTANTI.tutorial.avvioMs);
  }
  s.contestoVivo.avvia();
  registraCicloVita(s.cicloVita, doc, win, Date.now);
  const b = import.meta.env.BASE_URL;
  const reg = registraSW({ base: b, firmaPagina: firmaDocumento(doc, b), aggiornamento: s.aggiornamento });
  void tentaAsync('trainer.sw', reg.then((r) => { s.impostaRegistrazione(r); }), 'avviso');
  if (esito.tipo === 'errore') annota('info', 'trainer', 'vista trainer senza dati: ' + esito.motivo);
}
