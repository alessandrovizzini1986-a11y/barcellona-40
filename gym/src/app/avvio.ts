/* Avvio del proprietario (contratto §4.2, adatta INV-013; INV-014, INV-205, INV-215, INV-228, INV-242; C-29, C-35).
   L'ordine è quello di §4.2: archivio (migrazione, bonifica, mirror di bp-1 §11) → diagnostica e segreti → Servizi
   (dominio, Contesto vivo, viste) → ascolto degli eventi → intestazione e SOLO la vista Allenamento → toast d'avvio →
   ripristino automatico dal sito → contesto vivo, ciclo di vita, timer, GPS silenzioso, Spotlight Tour, service worker.
   L'avvio non scrive nulla oltre a ciò che fa apriArchivio: il GPS silenzioso non scrive (C-35), il disegno nemmeno
   (C-30). data-ih-avvio = 'ok' lo mette avviaProtetto (main.ts) quando questa promessa si risolve. */
import type { VoceDiagnostica } from '../types.ts';
import { CHIAVI_LS, COSTANTI } from '../costanti.ts';
import { catalogo } from '../catalogo/catalogo.ts';
import { dataLocale } from '../catalogo/calendario.ts';
import { ripristinaDalSito } from '../condivisione/ripristino.ts';
import { chiuseConSerie, statSessione } from '../dominio/metriche.ts';
import { annota, collegaDeposito, collegaSegreti, impostaVersione, tenta, tentaAsync } from '../errori/diagnostica.ts';
import { attendiInfo, creaPonte } from '../nativo/ponte.ts';
import { apriArchivio } from '../persistenza/archivio.ts';
import { sessioneInCorso } from '../persistenza/bonifica.ts';
import { registraCicloVita } from '../pwa/ciclo-vita.ts';
import { firmaDocumento, registraSW, versioneSW } from '../pwa/registra.ts';
import { delega } from '../ui/dom.ts';
import { confermaPiano } from '../ui/dati/fogli.ts';
import { testo } from '../ui/testi.ts';
import { collegaAndroid } from './android.ts';
import { VERSIONE, VERSIONE_APP, creaServizi, perId, type ServiziApp } from './servizi.ts';
import { creaTour } from './tour/motore.ts';
import { puoPartireAtleta, tourDaVedere } from './tour/partenza.ts';
import { PERCORSO_ATLETA } from './tour/percorsi.ts';

/** bp-1 §11.1: toast dopo una riconciliazione col mirror riscritto dalla 1.0 (il catalogo di ui/testi.ts non l'ha). */
export const TESTO_RICONCILIATE = 'Recuperate {n} sedute dalla versione precedente dell\'app';

/** §4.2 punto 9: copia di sicurezza (900 ms, INV-011), sedute riconciliate, ripresa (700 ms, INV-014). */
export function toastAvvio(s: ServiziApp, rapporto: { daCopiaDiSicurezza: boolean; riconciliate: number }, win: Window): void {
  if (rapporto.daCopiaDiSicurezza) win.setTimeout(() => { s.toast(testo('avvio.copiaSicurezza'), 'warn'); }, COSTANTI.toastCopiaSicurezzaMs);
  if (rapporto.riconciliate > 0) s.toast(TESTO_RICONCILIATE.replace('{n}', String(rapporto.riconciliate)), 'good');
  const ap = sessioneInCorso(s.archivio.stato, s.adesso());
  const n = ap ? statSessione(ap).serie : 0;
  if (n) win.setTimeout(() => { s.toast(testo('avvio.ripresa', { n }), 'good'); }, COSTANTI.toastRipresaMs);
}

/** §4.2 punto 10 (bp-5 §6.4 punto 6, INV-205): solo senza sedute chiuse con serie, senza «non ripristinare» (azzeramenti)
 *  e con la chiave salvata (lo controlla ripristinaDalSito, che senza chiave non va nemmeno in rete). Asincrono: non
 *  blocca l'avvio; parla solo se ha ripristinato qualcosa. Il giorno consigliato lo rimette il gestore degli eventi. */
export function ripristinoAutomatico(s: ServiziApp, win: Window): Promise<void> | null {
  if (s.modo !== 'proprietario' || s.archivio.meta.noAutoRipristino || chiuseConSerie(s.dominio).length > 0) return null;
  const host = win.document.getElementById('sheetHost') ?? win.document.body;
  return ripristinaDalSito('automatico', {
    fetch: (i, o) => win.fetch(i, o), base: new URL('.', win.location.href), segreti: s.segreti, archivio: s.archivio, cat: s.cat,
    conferma: async (descr) => (await confermaPiano(host, descr)) === 'conferma',
    chiediChiave: () => Promise.resolve(null),
    online: () => win.navigator.onLine !== false, adesso: () => s.adesso(), spazio: true,
  }).then((r) => {
    if (r.tipo !== 'fatto') return;
    s.aptica.vibra('obiettivo', 'sistema');
    s.toast(testo('ripristino.fatto', { n: r.aggiunte, sedute: testo(r.aggiunte === 1 ? 'ripristino.sessione' : 'ripristino.sessioni') }), 'good');
  });
}

export async function avviaProprietario(): Promise<void> {
  const doc = document, win = window;
  const storage = tenta('avvio', () => win.localStorage) ?? null;
  let servizi: ServiziApp | null = null;

  // §4.2 punto 2: timeout 4 s, migrazione, bonifica, mirror, richiesta di persistenza (bp-1 §11.5)
  const { archivio, rapporto } = await apriArchivio({
    idb: tenta('avvio', () => win.indexedDB) ?? null,
    storage,
    catalogo,
    adesso: Date.now,
    versioneApp: VERSIONE_APP,
    // la scheda del Contesto vivo appena c'è (C-05: quella della seduta in corso), prima quella del calendario
    schedaAttivaId: () => servizi?.contesto().scheda.id ?? catalogo.schedaPerData(dataLocale(Date.now())).id,
    persistenzaStorage: 'storage' in win.navigator ? win.navigator.storage : null,
    installata: creaPonte(win).presente || (tenta('avvio', () => win.matchMedia('(display-mode: standalone)').matches) ?? false),
  });
  const kv = archivio.kv;
  collegaDeposito(kv ? {
    carica: async () => { const x = await kv.leggi('diagnostica'); return Array.isArray(x) ? (x as VoceDiagnostica[]) : []; },
    salva: (v) => kv.scrivi('diagnostica', v),
  } : null);

  // app Android: la prima info() può arrivare prima che il guscio abbia riconosciuto la pagina, e creaServizi sceglie
  // gli adattatori nativi una volta sola: qui si aspetta, al massimo 1 s. Nel browser non aspetta nulla.
  await attendiInfo(creaPonte(win));

  // §4.2 punti 3–6: dominio, contesto vivo (C-05), StatoUi col giorno del boot, Servizi, ascolto degli eventi
  const s = creaServizi({ modo: 'proprietario', archivio, rapporto, doc, win });
  servizi = s;
  collegaSegreti(() => s.segreti.noti());

  // punto 7: intestazione e solo la vista Allenamento
  s.intestazione.disegna();
  s.router.avvia(s.viste, 'allenamento');
  s.aggiornaBarre();

  // punti 9 e 10
  toastAvvio(s, rapporto, win);
  const auto = ripristinoAutomatico(s, win);
  if (auto) void tentaAsync('avvio.ripristino', auto, 'avviso');

  // punto 11
  s.contestoVivo.avvia();
  registraCicloVita(s.cicloVita, doc, win, Date.now);
  s.motore.riconcilia();                                           // INV-120; un timer di oltre 12 h si scarta (C-13)
  if (s.archivio.stato.pref.geo === true) s.luogo.rileva(false);   // INV-215, senza scritture (C-35)
  // Spotlight Tour (D-T1…D-T5): «?» lo apre sempre; da solo una volta, dopo 900 ms, solo se valgono le condizioni di D-T4
  // (rilette allo scadere, tutte in sola lettura) e se l'avvio non ha un toast d'avviso da far leggere (copia di
  // sicurezza, sedute riconciliate: il velo lo coprirebbe; CRITICA M3): ci riprova al prossimo avvio.
  // chiudi() svuota l'host: mai un ripiego su body, che cancellerebbe l'app (#tutHost è in index.html, §5.3)
  const tour = creaTour(s, perId(doc, 'tutHost'), { storage });
  const testata = doc.getElementById('testata');
  if (testata) delega(testata, 'click', (a) => { if (a === 'aiuto') tour.apri(PERCORSO_ATLETA, 'aiuto'); });
  if (tourDaVedere(storage, CHIAVI_LS.tourAtleta) && !rapporto.daCopiaDiSicurezza && rapporto.riconciliate === 0) {
    win.setTimeout(() => {
      if (tourDaVedere(storage, CHIAVI_LS.tourAtleta) && puoPartireAtleta(s, doc)) tour.apri(PERCORSO_ATLETA, 'auto');
    }, COSTANTI.tutorial.avvioMs);                                                       // D-T4 (era INV-228)
  }
  // app Android: tasto Indietro, scorciatoie e widget, primo avvio, versione nuova dell'app (prima che main.ts mandi «pronto»)
  const ponte = creaPonte(win);
  if (ponte.presente) tenta('avvio.android', () => { collegaAndroid(s, { ponte, doc, win, tour }); }, 'errore');
  const base = import.meta.env.BASE_URL;
  const reg = registraSW({ base, firmaPagina: firmaDocumento(doc, base), aggiornamento: s.aggiornamento });   // INV-242
  void tentaAsync('avvio.sw', reg.then(async (r) => {
    s.impostaRegistrazione(r);
    const v = await versioneSW();
    if (v) impostaVersione(VERSIONE + ' · ' + v);
  }), 'avviso');
  if (rapporto.avvisi.length) annota('info', 'avvio', rapporto.avvisi.join(' · '));
}
