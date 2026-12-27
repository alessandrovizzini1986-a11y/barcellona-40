/* Sezione «Dati e impostazioni» in fondo allo Storico, dentro #datiHost (contratto §3.8, §5.3; sostituisce r.956–985).
   Card «Telefono nuovo?» con zero sedute chiuse anche senza chiave (C-29, via vera di INV-205); backup cifrato o in
   chiaro (INV-196, bp-5 §7), import con piano e conferma (INV-202, INV-203), ripristino dal sito (INV-204), «Pubblica
   per Stefano» (INV-198, INV-199), link e anteprima con la chiave (INV-200, INV-201, INV-195), azzeramenti col backup
   prima (INV-207, INV-209, C-43), copie di sicurezza, quarantena, diagnostica, versione.
   Regole: disegna() SOLO legge (C-30: mai modifica/sostituisci/aggiornaMeta/segreti.scrivi); ogni gestore passa da
   s.esegui (C-03); import, ripristini e azzeramenti fanno il commit con archivio.sostituisci e, se rifiuta, mostrano
   salva.fallito (C-07); export cifrato e pubblicazione con la consegna in due tempi (C-45); l'export in chiaro chiama
   salvaFile subito nel tocco. In vista trainer la sezione non si monta (§4.5): disegna lascia l'host vuoto. */
import type { EsitoFile as Esito, RapportoAvvio, Servizi, Stato, StileToast } from '../../types.ts';
import { ErroreCifratura } from '../../crypto/busta.ts';
import { generaChiave, linkTrainer, mascheraChiave } from '../../crypto/chiave.ts';
import { messaggioCifratura } from '../../crypto/messaggi.ts';
import { backupInChiaro, decifraPerImport, preparaBackup, risolviPassphrase, testoAvvisoChiaro } from '../../condivisione/backup.ts';
import { condividiLink } from '../../condivisione/link.ts';
import { NOME_SPAZIO, URL_CREA_PERMESSO, URL_CREA_SPAZIO, creaSincronia, valutaPermesso, type EsitoSincronia, type Sincronia } from '../../condivisione/online.ts';
import { preparaPubblicazione } from '../../condivisione/pubblica.ts';
import { scaricaArchivio } from '../../condivisione/trainer.ts';
import { ripristinaDalSito } from '../../condivisione/ripristino.ts';
import { CHIAVI_LS } from '../../costanti.ts';
import { annota, tenta, testoDiagnostica, tentaAsync } from '../../errori/diagnostica.ts';
import { contaChiuse } from '../../persistenza/anello.ts';
import { azzera } from '../../persistenza/azzera.ts';
import { applicaPiano, descriviPiano, modoAmmesso, pianificaImport, preparaImport } from '../../persistenza/importa.ts';
import { pubblicabile } from '../../persistenza/proiezione.ts';
import { raccogliSalvagente, scaricaSalvagente } from '../../errori/salvagente.ts';
import { attivazioneValida } from '../../pwa/file.ts';
import { apriFoglio } from '../componenti/foglio.ts';
import { $, delega, grezzo, html } from '../dom.ts';
import { fmtData, fmtOra } from '../formato.ts';
import { NOME_TRAINER, testo } from '../testi.ts';
import {
  apriConsegna, chiediChiave, chiediPassphrase, confermaPiano, copia, filtroDoppioTocco, foglioCopie, foglioDiagnostica, foglioPrimoAvvio,
  foglioQuarantena, informa, mostraLink, nuovaPassphrase, T as TF,
} from './fogli.ts';

/** Testi nuovi di P06 che non stanno nel catalogo di ui/testi.ts (P07): rapporto P06. I bottoni della 1.0 (r.959–983)
 *  sono verbatim. */
const T = {
  fineTitolo: 'Seduta salvata ✅',
  autoTitolo: 'Aggiornamento automatico',
  autoSpento: 'A fine seduta lo storico di ' + NOME_TRAINER + ' si aggiorna da solo, cifrato come sempre: niente più file da mandare.',
  autoAttiva: '⚡ Attiva',
  autoAcceso: '⚡ Attivo',
  autoMai: 'in attesa della prima seduta da inviare',
  autoUltimo: 'ultimo invio {quando}',
  autoOra: 'Aggiorna ora',
  autoSpegni: 'Disattiva',
  autoSpegniConferma: 'Disattivo l\'aggiornamento automatico e cancello il permesso da questo telefono?',
  autoPasso1: '1 · Crea lo spazio «' + NOME_SPAZIO + '» su GitHub (pubblico: contiene solo il file cifrato). Si apre già compilato: premi «Create repository».',
  autoPasso1Btn: 'Apri GitHub: crea lo spazio',
  autoPasso2: '2 · Crea il permesso. In «Repository access» scegli «Only select repositories» e poi «' + NOME_SPAZIO + '»: così può scrivere solo lì. Premi «Generate token» e copia il codice che compare.',
  autoPasso2Btn: 'Apri GitHub: crea il permesso',
  autoPasso3: '3 · Incolla qui il codice (comincia con github_pat_). Resta solo su questo telefono.',
  autoCampo: 'Codice del permesso',
  autoProva: 'Attiva e prova',
  autoProvo: 'Provo a scrivere…',
  autoAmpio: 'Questo è un permesso «classic», che apre tutto il tuo account: non lo uso. Creane uno «fine-grained» col bottone del passo 2.',
  autoNonValido: 'Non sembra un codice di GitHub: comincia con github_pat_.',
  autoChiaveNo: 'Questa chiave non apre lo storico che vede ' + NOME_TRAINER + ': il suo link smetterebbe di funzionare. Incolla il link che gli hai mandato.',
  autoFatto: '☁️ Storico di ' + NOME_TRAINER + ' aggiornato da solo',
  autoAttivato: '⚡ Attivo: ' + NOME_TRAINER + ' vede già {n} sedute, col link di sempre',
  autoUguale: 'Lo storico di ' + NOME_TRAINER + ' è già aggiornato',
  autoOffline: 'Senza rete: lo storico di ' + NOME_TRAINER + ' si aggiorna da solo appena torna',
  autoPermesso: 'Il permesso di GitHub è scaduto o è stato tolto: creane uno nuovo (Storico → Dati e backup).',
  autoSpazio: 'Non riesco a scrivere in «' + NOME_SPAZIO + '»: controlla che lo spazio esista e che il permesso sia per quello spazio, con «Contents» in scrittura.',
  autoHttp: 'GitHub non ha accettato l\'aggiornamento: riprovo da solo più tardi.',
  autoCalo: 'Sul telefono ci sono {ora} sedute, ' + NOME_TRAINER + ' ne vede {prima}: non sovrascrivo da solo. Se è giusto così, premi «Aggiorna ora».',
  autoFineKo: 'Non sono riuscito ad aggiornare lo storico di ' + NOME_TRAINER + '. Intanto puoi scaricare il backup.',
  fineSpiega: 'Scarica il backup di oggi e caricalo nella chat con Claude: così aggiorna lo storico che vede Stefano.',
  fineBottone: '⬇ Scarica il backup',
  fineDopo: 'Più tardi',
  importa: '⬆️ Importa backup',
  ripristina: '☁️ Ripristina dal sito',
  azzeraStorico: '🧹 Azzera lo storico',
  azzeraTutto: '💣 Azzera tutto',
  copie: '🗂 Copie di sicurezza',
  diagnostica: '🩺 Diagnostica',
  quarantena: '🧩 Dati messi da parte ({n})',
  versione: 'Versione app: {v}',
  versioneAndroid: 'App Android: {v}',
  versioneNessuna: '— · ',
  installa: 'Aggiungi IronHorse alla schermata Home: in Safari i dati spariscono dopo 7 giorni senza aprire l\'app.',
  degradato: 'Archivio del telefono non raggiungibile: i dati sono nella copia locale. Esporta un backup e riapri l\'app.',
  chiave: 'Chiave del link: ',
  copiaLink: 'Copia link',
  cambiaChiave: 'Cambia chiave',
  cambiaConferma: 'Il link che ha Stefano smetterà di funzionare dalla prossima pubblicazione. Dovrai mandargli quello nuovo.',
  chiaveNuova: 'Chiave nuova pronta: pubblica e manda il link nuovo a Stefano',
  sceltaCifrato: 'Il file si apre solo con la tua passphrase: puoi tenerlo anche in cloud o in chat.',
  cifroBackup: 'Cifro il backup…',
  salvaBackup: '💾 Salva {nome}',
  backupFallito: 'Backup non riuscito: non ho cancellato nulla.',
  copiaFatta: 'Copia di sicurezza fatta ✔',
  copiaUguale: 'Niente da copiare: l\'ultima copia è già uguale ai dati.',
  copiaRipristinata: 'Copia di sicurezza ripristinata ✔',
  copiaIllegibile: 'Questa copia di sicurezza non si legge più.',
  copiaUgualeDati: 'I dati del telefono sono già uguali a questa copia.',
  sostituisci: 'Sostituisci invece di unire',
  recuperaTesto: 'Ho trovato {n} sedute chiuse in una copia vecchia: recuperarle?',
  recupera: 'Recupera',
  recuperaNo: 'No, grazie',
  recuperate: 'Recuperate {n} sedute dalla versione precedente dell\'app',
  exportGrezzo: 'Backup non riuscito: scarico i dati grezzi.',
} as const;

const DIDASCALIA_PRIMA_DEL_RESET = 'ironhorse-backup-prima-del-reset-';

const eAndroid = (): boolean => /Android/i.test(globalThis.navigator.userAgent);
const installata = (): boolean => {
  const nav = globalThis.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || (typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(display-mode: standalone)').matches);
};
const testoErrore = (e: unknown): string => (e instanceof ErroreCifratura ? messaggioCifratura(e.codice, 'app-backup') : testo('errore.azione'));

export function creaSezioneDati(s: Servizi, d: { versioneApp: () => Promise<string | null>; installazione: 'ios' | 'nessuno';
  rapporto: RapportoAvvio | null; idb: IDBFactory | null; storage: Storage | null;
  /** Ciò che P12 sa già (pwa/installazione.ts, che conosce anche l'app Android); senza, lo si guarda qui. */
  installata?: boolean;
  /** Nell'app Android il nome della sua versione (dal ponte), per la riga accanto a «Versione app»; '' nel browser. */
  appAndroid?: string }): { disegna(host: HTMLElement): void; apriExport(): void; proponiBackupFine(): void; proponiPrimoAvvio(): void;
    sincronia: Sincronia } {
  const collegati = new WeakSet<HTMLElement>();
  let host: HTMLElement | null = null;
  /** Letti in modo asincrono a ogni disegno (solo lettura): undefined = non ancora letti. */
  let chiaveNota: string | null | undefined;
  let versioneNota: string | null | undefined;
  /** «Mostra» di Impostazioni → Trainer (bp-5 §5): la chiave in chiaro invece di mascheraChiave. */
  let chiaveInChiaro = false;
  const inCorso = new Set<string>();

  const toast = (t: string, st?: StileToast): void => { s.toast(t, st); };
  const esegui = (nome: string, fn: () => void | Promise<void>): void => { s.esegui(nome, fn); };
  const doc = (): Document => host?.ownerDocument ?? document;
  const hostFogli = (): HTMLElement => doc().getElementById('sheetHost') ?? doc().body;
  const baseApp = (): URL => new URL('.', doc().location?.href ?? globalThis.location.href);
  const stato = (): Readonly<Stato> => s.archivio.stato;
  const dati = (): { app: string; adesso: number; schedaAttivaId: number } =>
    ({ app: versioneNota ?? 'IronHorse 2', adesso: s.adesso(), schedaAttivaId: s.contesto().scheda.id });
  const segnaExport = (): void => { void tentaAsync('dati.export', s.archivio.aggiornaMeta({ ultimoExportIl: s.adesso() }), 'avviso'); };
  /** App Android, dopo la consegna di un file: nei Download (e il foglio di condivisione si apre da solo), oppure solo
   *  il foglio, e allora il messaggio non promette nulla. */
  const diciFile = (e: 'salvato' | 'proposto'): void => {
    if (e === 'salvato') s.toast(testo('file.salvato'), 'good');
    else s.toast(testo('file.scegli'));
  };
  /** Dopo la consegna di un backup: il messaggio dice il vero, e la data dell'ultimo export si segna solo se il file
   *  c'è davvero. */
  const dopoBackup = (e: Esito): void => {
    if (e === 'annullato') return;
    if (e === 'proposto') { diciFile(e); return; }
    segnaExport();
    if (e === 'salvato') diciFile(e);
    else s.toast(testo('backup.scaricato'), 'good');
  };
  const scaricaGrezzi = (x: Parameters<typeof scaricaSalvagente>[0]): void => {
    const e = scaricaSalvagente(x, doc());
    if (e) diciFile(e);
  };

  /** Un flusso lungo alla volta per azione (doppio tocco, bp-5 §4.6). */
  const unaVolta = (nome: string, f: () => Promise<void>): Promise<void> | undefined => {
    if (inCorso.has(nome)) return undefined;
    inCorso.add(nome);
    return f().finally(() => { inCorso.delete(nome); });
  };

  /* ───────── aggiornamento automatico (22/12, condivisione/online.ts) ───────── */

  const rete = (i: RequestInfo | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(i, init);
  const testoEsito = (e: EsitoSincronia): string | null => {
    switch (e.tipo) {
      case 'inviato': return T.autoFatto;
      case 'uguale': return T.autoUguale;
      case 'calo': return T.autoCalo.replace('{ora}', String(e.ora)).replace('{prima}', String(e.prima));
      case 'errore': return e.motivo === 'offline' ? T.autoOffline : e.motivo === 'permesso' ? T.autoPermesso : e.motivo === 'spazio' ? T.autoSpazio : T.autoHttp;
      default: return null;
    }
  };
  let onlineNoto: { attivo: boolean; inviatoIl: number | null } | undefined;
  const aggiornaOnlineUi = (): void => {
    const box = host ? $('[data-parte="online"]', host) : null;
    if (!box || onlineNoto === undefined) return;
    const u = sincronia.ultimo(), problema = u && (u.tipo === 'errore' || u.tipo === 'calo') ? testoEsito(u) : null;
    const quando = onlineNoto.inviatoIl ? T.autoUltimo.replace('{quando}', fmtData(onlineNoto.inviatoIl) + ' alle ' + fmtOra(onlineNoto.inviatoIl)) : T.autoMai;
    box.innerHTML = (onlineNoto.attivo
      ? html`<p class="dati-online-stato"><b>${T.autoAcceso}</b> · ${quando}</p>
          ${problema ? html`<p class="dati-avviso" role="status">${problema}</p>` : ''}
          <div class="row dati-bottoni"><button type="button" class="btn sm grow" data-a="online-ora">${T.autoOra}</button>
          <button type="button" class="btn sm ghost grow" data-a="online-spegni">${T.autoSpegni}</button></div>`
      : html`<p class="muted dati-testo">${T.autoSpento}</p>
          <button type="button" class="btn pri dati-largo" data-a="online-attiva">${T.autoAttiva}</button>`).grezzo;
  };
  const leggiOnline = (): Promise<void> => s.segreti.leggi().then((x) => {
    onlineNoto = { attivo: !!x.permessoOnline, inviatoIl: x.inviatoIl };
    aggiornaOnlineUi();
  });
  const sincronia = creaSincronia({
    fetch: rete, segreti: s.segreti, stato, adesso: () => s.adesso(), flush: () => s.archivio.flush(),
    online: () => globalThis.navigator.onLine !== false,
    // in automatico si dice solo ciò che serve sapere: fatto, o un problema che non si risolve da solo
    dopo: (e) => {
      void tentaAsync('dati.online', leggiOnline(), 'avviso');
      if (e.tipo === 'inviato') s.toast(T.autoFatto, 'good');
      else if (e.tipo === 'calo' || (e.tipo === 'errore' && (e.motivo === 'permesso' || e.motivo === 'spazio'))) s.toast(testoEsito(e) ?? '', 'warn');
    },
  });

  /** La chiave deve aprire ciò che Stefano vede adesso, altrimenti il suo link si romperebbe al primo invio. */
  const chiaveBuona = async (chiave: string): Promise<boolean> => {
    const a = await scaricaArchivio(rete, baseApp(), s.adesso());
    if (!a.ok) return a.motivo === 'non-pubblicato';
    try { await decifraPerImport(JSON.parse(a.testo), chiave); return true; } catch { return false; }
  };

  const attivaOnline = (): void => {
    const f = apriFoglio(hostFogli(), {
      titolo: T.autoTitolo, classe: 'dati-foglio',
      corpo: html`<div class="body dati-passi"><p>${T.autoPasso1}</p>
        <a class="btn dati-largo" href="${URL_CREA_SPAZIO}" target="_blank" rel="noopener noreferrer">${T.autoPasso1Btn}</a>
        <p>${T.autoPasso2}</p>
        <a class="btn dati-largo" href="${URL_CREA_PERMESSO}" target="_blank" rel="noopener noreferrer">${T.autoPasso2Btn}</a>
        <p>${T.autoPasso3}</p>
        <label class="dati-campo"><span>${T.autoCampo}</span><input type="password" data-campo="permesso" autocapitalize="off"
          autocorrect="off" spellcheck="false" autocomplete="off"></label>
        <p class="dati-errore" role="alert" hidden></p></div>
        <div class="row dati-azioni"><button type="button" class="btn ghost grow" data-close>${TF.annulla}</button>
        <button type="button" class="btn pri grow" data-a="online-prova">${T.autoProva}</button></div>`,
    });
    const errore = (t: string): void => { const e = $('.dati-errore', f.el); if (e) { e.textContent = t; e.hidden = t === ''; } };
    delega(f.el, 'click', (azione, el) => {
      if (azione !== 'online-prova') return;
      esegui('online-attiva', () => unaVolta('online-attiva', async () => {
        const codice = ($<HTMLInputElement>('[data-campo="permesso"]', f.el)?.value ?? '').trim();
        const v = valutaPermesso(codice);
        if (v !== 'ok') { errore(v === 'troppo-ampio' ? T.autoAmpio : T.autoNonValido); return; }
        const b = el as HTMLButtonElement;
        b.disabled = true;
        b.textContent = T.autoProvo;
        const ripristina = (t: string): void => { errore(t); b.disabled = false; b.textContent = T.autoProva; };
        const prima = await s.segreti.leggi();
        let chiave = prima.chiaveTrainer;
        if (chiave === null || !(await chiaveBuona(chiave))) {
          f.chiudi();
          const k = await chiediChiave(hostFogli(), chiave === null ? 'mancante' : 'errata');
          chiave = k !== null && 'chiave' in k ? k.chiave : null;
          if (chiave === null) return;
          if (!(await chiaveBuona(chiave))) { s.toast(T.autoChiaveNo, 'warn'); return; }
          await salvaChiave(chiave);
        }
        // si prova subito a scrivere: se non va, il permesso non resta salvato
        await s.segreti.scrivi({ permessoOnline: codice, improntaOnline: null });
        const e = await sincronia.ora(true);
        if (e.tipo === 'errore') {
          await s.segreti.scrivi({ permessoOnline: prima.permessoOnline, improntaOnline: prima.improntaOnline });
          ripristina(testoEsito(e) ?? T.autoHttp);
          if (!f.el.isConnected) s.toast(testoEsito(e) ?? T.autoHttp, 'warn');
          return;
        }
        f.chiudi();
        await leggiOnline();
        s.aptica.vibra('obiettivo', 'tocco');
        s.toast(e.tipo === 'inviato' ? T.autoAttivato.replace('{n}', String(e.sedute)) : T.autoAcceso, 'good');
      }));
    });
  };

  const aggiornaOra = (): Promise<void> | undefined => unaVolta('online-ora', async () => {
    const e = await sincronia.ora(true);
    await leggiOnline();
    const t = testoEsito(e);
    if (t) s.toast(t, e.tipo === 'inviato' || e.tipo === 'uguale' ? 'good' : 'warn');
  });

  const spegniOnline = async (): Promise<void> => {
    if (!s.conferma(T.autoSpegniConferma)) return;
    await s.segreti.scrivi({ permessoOnline: null, improntaOnline: null });
    await leggiOnline();
  };

  /* ───────── chiave del trainer ───────── */

  const aggiornaChiaveUi = (): void => {
    if (!host) return;
    const a = $<HTMLAnchorElement>('#btnAnteprima', host);
    if (a) a.href = chiaveNota ? linkTrainer(baseApp(), chiaveNota) : 'trainer.html';
    const riga = $('[data-parte="chiave"]', host), testoChiave = $('[data-parte="chiave-testo"]', host);
    if (riga) riga.hidden = !chiaveNota;
    if (testoChiave) testoChiave.textContent = chiaveNota ? (chiaveInChiaro ? chiaveNota : mascheraChiave(chiaveNota)) : '';
    const mostra = $('[data-a="chiave-mostra"]', host);
    if (mostra) mostra.textContent = chiaveInChiaro ? TF.nascondi : testo('backup.mostra');
  };

  const salvaChiave = async (chiave: string): Promise<void> => {
    chiaveNota = chiave;
    aggiornaChiaveUi();
    await tentaAsync('dati.segreti', s.segreti.scrivi({ chiaveTrainer: chiave, chiaveTrainerIl: s.adesso() }), 'avviso');
  };

  const assicuraChiave = async (perche: 'pubblica' | 'link' | 'anteprima'): Promise<string | null> => {
    const salvata = (await s.segreti.leggi()).chiaveTrainer;
    if (salvata) { chiaveNota = salvata; return salvata; }
    const r = await chiediChiave(hostFogli(), perche);
    if (r === null) return null;
    const chiave = 'nuova' in r ? generaChiave() : r.chiave;
    await salvaChiave(chiave);
    return chiave;
  };

  /* ───────── backup ───────── */

  const esportaChiaro = (): Promise<void> | undefined => {
    if (!s.conferma(testoAvvisoChiaro(stato()))) return undefined;
    const { nome, blob } = backupInChiaro(stato(), dati());
    return s.salvaFile(nome, blob, 'application/json').then(dopoBackup);
  };

  /** riquadro: aperto dal riquadro d'errore (apriExport), dove un guasto che non è di cifratura va al salvagente. */
  const esportaCifrato = (riquadro = false): Promise<void> | undefined => unaVolta('esporta', async () => {
    let pass = (await s.segreti.leggi()).passBackup;
    if (!pass) {
      pass = await nuovaPassphrase(hostFogli(), generaChiave, toast);
      if (pass === null) return;
      await tentaAsync('dati.segreti', s.segreti.scrivi({ passBackup: pass, passBackupIl: s.adesso(), passBackupSalvata: true }), 'avviso');
    }
    const c = apriConsegna(hostFogli(), { titolo: testo('backup.cifrato'), attesa: T.cifroBackup, esegui, android: eAndroid() });
    let prep: Awaited<ReturnType<typeof preparaBackup>>;
    try {
      prep = await preparaBackup(stato(), 'cifrato', { ...dati(), passphrase: pass });
    } catch (e) {
      if (riquadro && !(e instanceof ErroreCifratura)) { c.chiudi(); throw e; }       // → conSalvagente
      annota('errore', 'dati.backup', e);
      c.errore(testoErrore(e));
      return;
    }
    c.pronto({
      riepilogo: prep.nome, etichetta: T.salvaBackup.replace('{nome}', prep.nome), subito: attivazioneValida(),
      consegna: () => s.salvaFile(prep.nome, prep.blob, 'application/json'), dopo: dopoBackup,
    });
  });

  /** bp-5 §8.3 punto 4: dal riquadro d'errore, se anche l'export lancia, scarica il salvagente (le sole chiavi gym_* e
   *  IndexedDB in sola lettura). Il ripiego sta qui, dentro il flusso: s.esegui non lancia mai (C-03) e l'errore vero
   *  arriva dopo la scelta nel foglio. f si chiama subito, nel tocco (salvaFile dell'export in chiaro resta nel gesto). */
  const conSalvagente = (f: () => void | Promise<void>) => async (): Promise<void> => {
    try {
      await f();
    } catch (e) {
      annota('errore', 'dati.export', e);
      s.toast(T.exportGrezzo, 'warn');
      scaricaGrezzi(await raccogliSalvagente('export dal riquadro', d.idb, d.storage));
    }
  };

  /** I due bottoni chiamano il flusso subito, nel tocco: l'export in chiaro scarica senza await prima. */
  const sceltaBackup = (riquadro = false): void => {
    const via = (flusso: () => void | Promise<void>): (() => void | Promise<void>) => (riquadro ? conSalvagente(flusso) : flusso);
    const f = apriFoglio(hostFogli(), {
      titolo: testo('backup.esporta'), classe: 'dati-foglio',
      corpo: html`<div class="body"><p>${T.sceltaCifrato}</p></div>
        <button type="button" class="btn pri dati-largo" data-a="backup-cifrato">${testo('backup.cifrato')}</button>
        <button type="button" class="btn dati-largo" data-a="backup-chiaro">${testo('backup.chiaro')}</button>
        <button type="button" class="btn ghost dati-largo" data-close>${TF.annulla}</button>`,
    });
    delega(f.el, 'click', (azione) => {
      if (azione === 'backup-chiaro') { f.chiudi(); s.esegui('esporta-chiaro', via(esportaChiaro)); }
      else if (azione === 'backup-cifrato') { f.chiudi(); s.esegui('esporta-cifrato', via(() => esportaCifrato(riquadro))); }
    });
  };

  /** Fine seduta (richiesta del 01/12): foglio con «⬇ Scarica il backup», il file da caricare nella chat di Claude per
   *  aggiornare lo storico di Stefano. Il salvataggio parte dal tocco sul bottone (iOS vuole un gesto fresco), senza
   *  la conferma dell'export in chiaro: il foglio dice già a cosa serve il file. */
  const proponiBackupFine = (): void => {
    void tentaAsync('dati.fine', s.segreti.leggi().then(async (x) => {
      if (!x.permessoOnline) { foglioBackupFine(T.fineSpiega); return; }
      // 22/12: con l'aggiornamento automatico niente file da mandare; il foglio resta solo se l'invio non riesce
      const e = await sincronia.ora();
      await leggiOnline();
      if (e.tipo === 'inviato' || e.tipo === 'uguale') s.toast(T.autoFatto, 'good');
      else if (e.tipo === 'errore' && e.motivo === 'offline') s.toast(T.autoOffline, 'warn');
      else foglioBackupFine((testoEsito(e) ?? '') + ' ' + T.autoFineKo);
    }), 'errore');
  };
  const foglioBackupFine = (spiega: string): void => {
    const f = apriFoglio(hostFogli(), {
      titolo: T.fineTitolo, classe: 'dati-foglio',
      corpo: html`<div class="body"><p>${spiega}</p></div>
        <button type="button" class="btn pri dati-largo" data-a="backup-fine">${T.fineBottone}</button>
        <button type="button" class="btn ghost dati-largo" data-close>${T.fineDopo}</button>`,
    });
    delega(f.el, 'click', (azione) => {
      if (azione !== 'backup-fine') return;
      f.chiudi();
      s.esegui('backup-fine', () => {
        const { nome, blob } = backupInChiaro(stato(), dati());
        return s.salvaFile(nome, blob, 'application/json').then(dopoBackup);
      });
    });
  };

  /** App Android appena installata (lo chiede app/android.ts ad avvio finito): con lo storico vuoto, le due strade che
   *  esistono già qui, il ripristino dal sito col link del trainer e l'import di un backup. «Comincio da zero» resta
   *  scritto sul telefono; chiuso in un altro modo, il foglio torna al prossimo avvio finché lo storico è vuoto.
   *  Dopo un azzeramento no: come il ripristino automatico, non ripropone ciò che si è appena cancellato. */
  const proponiPrimoAvvio = (): void => {
    if (stato().sessioni.length > 0 || s.archivio.meta.noAutoRipristino) return;
    if (tenta('dati.benvenuto', () => d.storage?.getItem(CHIAVI_LS.benvenutoApp)) === '1') return;
    foglioPrimoAvvio(hostFogli(), {
      ripristina: () => { s.esegui('ripristina', ripristina); },
      importa: (f) => { s.esegui('importa', () => importaFile(f)); },
      daZero: () => { tenta('dati.benvenuto', () => { d.storage?.setItem(CHIAVI_LS.benvenutoApp, '1'); }, 'avviso'); },
    });
  };

  /* ───────── import ───────── */

  const importaFile = (f: File): Promise<void> | undefined => unaVolta('importa', async () => {
    const testoFile = await f.text();
    let esito = await preparaImport({ tipo: 'file', nome: f.name, testo: testoFile }, { cat: s.cat, adesso: s.adesso(), decifra: decifraPerImport });
    if (esito.esito === 'serve-passphrase') {
      const contenuto = esito.busta.contenuto;
      let scritta: string | null = null;
      const r = await risolviPassphrase(esito, { segreti: s.segreti, chiedi: async (tentativo, errata) => {
        scritta = await chiediPassphrase(hostFogli(), { tentativo, errata });
        return scritta;
      } });
      if (r.esito === 'annullato') return;
      esito = r;
      // bp-5 §7.2 punto 3: una passphrase di backup scritta a mano, che ha funzionato, si può ricordare
      if (r.esito === 'pronto' && scritta !== null && contenuto === 'backup' && !(await s.segreti.leggi()).passBackup
        && s.conferma(testo('backup.ricorda'))) {
        await tentaAsync('dati.segreti', s.segreti.scrivi({ passBackup: scritta, passBackupIl: s.adesso(), passBackupSalvata: true }), 'avviso');
      }
    }
    if (esito.esito === 'rifiutato') { informa(hostFogli(), esito.titolo, [testo('import.nonValido'), ...esito.righe]); return; }
    if (esito.esito !== 'pronto') return;
    const prep = esito.preparato;
    await s.archivio.flush();
    let modo = modoAmmesso(prep.tipo, 'file', 'unisci');
    for (;;) {
      const piano = pianificaImport(stato(), prep.stato, modo, s.adesso());
      const descr = descriviPiano(piano);
      if (!piano.haModifiche) { s.toast(descr.righe[0] ?? testo('ripristino.niente'), 'warn'); return; }
      const alt = modo === 'unisci' && modoAmmesso(prep.tipo, 'file', 'sostituisci') === 'sostituisci' ? T.sostituisci : undefined;
      // conferma sempre per un file scelto dall'utente (bp-1 §13.2 punto 10)
      const scelta = await confermaPiano(hostFogli(), descr, alt ? { avvisi: prep.avvisi, alternativa: alt } : { avvisi: prep.avvisi });
      if (scelta === 'annulla') return;
      if (scelta === 'alternativa') { modo = 'sostituisci'; continue; }
      try {
        await s.archivio.sostituisci(applicaPiano(stato(), prep.stato, piano), 'import', { consentiCalo: piano.calo });
      } catch (e) {
        annota('errore', 'dati.import', e);
        s.toast(testo('salva.fallito'), 'warn');
        return;
      }
      s.toast(testo('import.fatto'), 'good');
      return;
    }
  });

  /* ───────── ripristino dal sito ───────── */

  const ripristina = (): Promise<void> | undefined => unaVolta('ripristina', async () => {
    const r = await ripristinaDalSito('manuale', {
      fetch: (i, init) => globalThis.fetch(i, init), base: baseApp(), segreti: s.segreti, archivio: s.archivio, cat: s.cat,
      conferma: async (descr) => (await confermaPiano(hostFogli(), descr)) === 'conferma',
      chiediChiave: async (perche) => {
        const k = await chiediChiave(hostFogli(), perche);
        return k !== null && 'chiave' in k ? k.chiave : null;
      },
      online: () => globalThis.navigator.onLine !== false, adesso: () => s.adesso(), spazio: true,
    });
    if (r.tipo === 'fatto') {
      // INV-204 «giorno = consigliato» (r.3537): giornoSuggerito è in dominio/, che ui/dati non importa (§3.0); lo
      // imposta P12 sull'evento 'cambiato' del commit (buco dichiarato nel rapporto P06)
      chiaveNota = (await s.segreti.leggi()).chiaveTrainer;
      aggiornaChiaveUi();
      s.aptica.vibra('obiettivo', 'tocco');
      s.toast(testo('ripristino.fatto', { n: r.aggiunte, sedute: testo(r.aggiunte === 1 ? 'ripristino.sessione' : 'ripristino.sessioni') }), 'good');
    } else if (r.tipo === 'niente-di-nuovo') s.toast(testo('ripristino.niente'), 'warn');
    else if (r.tipo === 'errore') s.toast(r.testo, 'warn');
  });

  /* ───────── trainer: pubblica, link, anteprima, chiave ───────── */

  const pubblica = (): Promise<void> | undefined => unaVolta('pubblica', async () => {
    if (!stato().sessioni.some(pubblicabile)) { s.toast(testo('pubblica.nessunaSeduta'), 'warn'); return; }   // r.1799
    const chiave = await assicuraChiave('pubblica');
    if (chiave === null) return;
    const c = apriConsegna(hostFogli(), { titolo: testo('pubblica.bottone'), attesa: testo('pubblica.cifro'), esegui, android: eAndroid() });
    let prep: Awaited<ReturnType<typeof preparaPubblicazione>>;
    try {
      prep = await preparaPubblicazione(stato(), chiave, s.adesso());
    } catch (e) {
      annota('errore', 'pubblica', e);
      c.errore(testoErrore(e));
      return;
    }
    if ('vuoto' in prep) { c.chiudi(); s.toast(testo('pubblica.nessunaSeduta'), 'warn'); return; }
    const { blob, riepilogo: r } = prep;
    c.pronto({
      riepilogo: testo('pubblica.riepilogo', { sedute: r.sedute, dal: fmtData(r.dal), al: fmtData(r.al), palestre: r.palestre }),
      etichetta: testo('pubblica.condividi'), subito: attivazioneValida(),
      consegna: () => s.salvaFile('storico.enc.json', blob, 'application/json'),
      dopo: (e: Esito) => {
        if (e === 'annullato') return;
        if (e === 'proposto') { diciFile(e); return; }
        s.aptica.vibra('serie', 'tocco');                                  // r.1806
        s.toast(testo('pubblica.pronto'), 'good');
      },
    });
  });

  const condividi = (chiave: string): Promise<void> => {
    const nav = globalThis.navigator;
    const appunti = nav.clipboard as Clipboard | undefined;
    return condividiLink({
      base: baseApp(), chiave,
      ...(typeof nav.share === 'function' ? { share: nav.share.bind(nav) } : {}),
      ...(appunti ? { clipboard: appunti } : {}),
      mostraLink: (url) => { mostraLink(hostFogli(), url, toast); },
      toast,
    });
  };

  const link = (): Promise<void> | undefined => {
    s.aptica.vibra('tap', 'tocco');                                        // r.1812
    // con la chiave già in memoria lo share parte nel tocco, prima di ogni await
    if (chiaveNota) return condividi(chiaveNota);
    return unaVolta('link', async () => {
      const chiave = await assicuraChiave('link');
      if (chiave !== null) await condividi(chiave);
    });
  };

  const anteprima = (): Promise<void> | undefined => unaVolta('anteprima', async () => {
    const chiave = await assicuraChiave('anteprima');
    if (chiave === null) return;
    globalThis.open(linkTrainer(baseApp(), chiave), '_blank', 'noopener,noreferrer');
  });

  const cambiaChiave = (): Promise<void> | undefined => {
    if (!s.conferma(T.cambiaConferma)) return undefined;
    return salvaChiave(generaChiave()).then(() => { s.toast(T.chiaveNuova, 'good'); });
  };

  /* ───────── azzeramenti (INV-207, INV-209, N-05, C-43) ───────── */

  const azzeramento = (tipo: 'storico' | 'tutto'): Promise<void> | undefined => {
    const copia = testo('azzera.copia');
    if (tipo === 'storico') {
      const n = stato().sessioni.filter((x) => x.chiusa).length;      // r.1854
      if (!s.conferma(testo('azzera.confermaStorico', { n }).replace('Scarico prima un backup.', copia))) return undefined;
    } else {
      if (!s.conferma(testo('azzera.confermaTutto').replace('Scarico prima un backup.', copia))) return undefined;
      if (!s.conferma(testo('azzera.ultimaConferma'))) return undefined;
    }
    // azzera() chiama scaricaBackup subito: salvaFile resta nel tocco (nessun await prima)
    return azzera(s.archivio, tipo, {
      scaricaBackup: () => {
        const { nome, blob } = backupInChiaro(stato(), dati());
        // nell'app Android il solo foglio di condivisione aperto non è un backup fatto: niente azzeramento
        return s.salvaFile(nome.replace('ironhorse-backup-', DIDASCALIA_PRIMA_DEL_RESET), blob, 'application/json')
          .then((e) => e !== 'annullato' && e !== 'proposto');
      },
      storage: d.storage,
    }).then((esito) => {
      if (esito === 'backup-fallito') { s.toast(T.backupFallito, 'warn'); return; }
      segnaExport();
      s.motore.ferma();                                                    // r.1857, r.1864
      if (tipo === 'tutto') { s.ui.luogoAttuale = null; s.ui.giorno = null; }   // r.1865: giornoCorrente torna al primo
      s.aptica.vibra('annulla', 'tocco');
      s.toast(testo(tipo === 'storico' ? 'azzera.storicoFatto' : 'azzera.tuttoFatto'), 'good');
    }, (e: unknown) => {
      annota('errore', 'dati.azzera', e);
      s.toast(testo('salva.fallito'), 'warn');
    });
  };

  /* ───────── copie di sicurezza, recupero, quarantena, diagnostica ───────── */

  const ripristinaCopia = (slot: number): Promise<void> | undefined => unaVolta('copia', async () => {
    const snap = await s.archivio.leggiSnapshot(slot);
    if (!snap) { s.toast(T.copiaIllegibile, 'warn'); return; }
    const esito = await preparaImport({ tipo: 'snapshot', slot, stato: snap.stato }, { cat: s.cat, adesso: s.adesso(), decifra: decifraPerImport });
    if (esito.esito === 'rifiutato') { informa(hostFogli(), esito.titolo, esito.righe); return; }
    if (esito.esito !== 'pronto') return;
    await s.archivio.flush();
    const piano = pianificaImport(stato(), esito.preparato.stato, 'sostituisci', s.adesso());
    if (!piano.haModifiche) { s.toast(T.copiaUgualeDati, 'warn'); return; }
    if ((await confermaPiano(hostFogli(), descriviPiano(piano))) !== 'conferma') return;
    try {
      await s.archivio.sostituisci(applicaPiano(stato(), esito.preparato.stato, piano), 'ripristino-snapshot', { consentiCalo: piano.calo });
    } catch (e) {
      annota('errore', 'dati.copia', e);
      s.toast(testo('salva.fallito'), 'warn');
      return;
    }
    s.toast(T.copiaRipristinata, 'good');
  });

  const copiaOra = (): Promise<void> => s.archivio.creaSnapshot({ consentiCalo: true }).then((r) => {
    s.toast('slot' in r ? T.copiaFatta : T.copiaUguale, 'slot' in r ? 'good' : 'warn');
  });

  /** aggiornaMeta non emette 'cambiato' (§4.4): senza questo ridisegno la card del recupero resterebbe a schermo. */
  const chiudiRecupero = (): Promise<void> => {
    const p = s.archivio.aggiornaMeta({ recuperabili: [] });
    s.router.invalida('ui');
    return p;
  };

  /** bp-1 §11.2 punto 3: sedute chiuse trovate in una copia vecchia (meta.recuperabili), unite solo con il sì. */
  const recupera = (): Promise<void> | undefined => unaVolta('recupera', async () => {
    let n = 0;
    for (const r of s.archivio.meta.recuperabili) {
      const v = await s.archivio.leggiLegacy(r.sorgente);
      if (!v || v.testo === null) continue;
      const esito = await preparaImport({ tipo: 'legacy', chiave: r.sorgente, testo: v.testo }, { cat: s.cat, adesso: s.adesso(), decifra: decifraPerImport });
      if (esito.esito !== 'pronto') continue;
      const ids = new Set(r.ids);
      const entrante = { ...esito.preparato.stato, sessioni: esito.preparato.stato.sessioni.filter((x) => ids.has(x.id)) };
      await s.archivio.flush();
      const piano = pianificaImport(stato(), entrante, 'unisci', s.adesso());
      if (!piano.haModifiche) continue;
      try {
        await s.archivio.sostituisci(applicaPiano(stato(), entrante, piano), 'recupero-legacy', { consentiCalo: piano.calo });
      } catch (e) {
        annota('errore', 'dati.recupero', e);
        s.toast(testo('salva.fallito'), 'warn');
        return;
      }
      n += piano.aggiunte.length;
    }
    await chiudiRecupero();
    if (n) s.toast(T.recuperate.replace('{n}', String(n)), 'good');
  });

  /** Con le righe dell'avvio (RapportoAvvio.avvisi) e il salvagente: le sole chiavi gym_* e IndexedDB in lettura. */
  const diagnostica = (): Promise<void> => tentaAsync('dati.versione', d.versioneApp()).then((v) => {
    const avvio = d.rapporto?.avvisi ?? [];
    foglioDiagnostica(hostFogli(), {
      testo: (avvio.length ? 'Avvio: ' + avvio.join(' · ') + '\n\n' : '')
        + testoDiagnostica({ ua: globalThis.navigator.userAgent, standalone: d.installata ?? installata(), modalita: s.archivio.modalita }),
      offline: (v ?? null) === null, toast,
      salvagente: () => { s.esegui('salvagente', () => raccogliSalvagente('manuale', d.idb, d.storage).then(scaricaGrezzi)); },
    });
  });

  /* ───────── disegno (solo lettura) ───────── */

  const modello = (): string => {
    const st = stato();
    const chiuse = contaChiuse(st).chiuse;
    const recuperabili = s.archivio.meta.recuperabili.reduce((n, r) => n + r.ids.length, 0);
    return html`${chiuse === 0 ? html`<div class="card dati-telefono-nuovo noshare" data-testid="telefono-nuovo">
        <p>${testo('card.telefonoNuovo')}</p>
        <button type="button" class="btn pri dati-largo" data-a="ripristina">${T.ripristina}</button></div>` : ''}
      ${recuperabili > 0 ? html`<div class="card dati-recupero noshare"><p>${T.recuperaTesto.replace('{n}', String(recuperabili))}</p>
        <div class="row dati-bottoni"><button type="button" class="btn grow" data-a="recupera-no">${T.recuperaNo}</button>
        <button type="button" class="btn pri grow" data-a="recupera">${T.recupera}</button></div></div>` : ''}
      <h2 class="sec">${testo('sezione.dati')}</h2>
      <div class="card dati-card">
        <div class="row dati-bottoni">
          <button type="button" class="btn grow" id="btnExport" data-a="esporta">${testo('backup.esporta')}</button>
          <button type="button" class="btn grow" id="btnImport" data-a="importa">${T.importa}</button>
          <button type="button" class="btn grow" id="btnRestore" data-a="ripristina">${T.ripristina}</button>
          <input type="file" id="fileImport" data-a="file-import" accept="application/json,.json" hidden>
        </div>
        <p class="muted dati-nota">${testo('card.dati')}</p>
        ${d.installazione === 'ios' ? html`<p class="dati-avviso">${T.installa}</p>` : ''}
        ${s.archivio.modalita === 'solo-mirror' ? html`<p class="dati-avviso" role="status">${T.degradato}</p>` : ''}
      </div>
      <div class="card sharecard noshare">
        <div class="eyebrow">${testo('card.condividiTitolo')}</div>
        <p class="muted dati-testo">${testo('card.condividi')}</p>
        <div class="row dati-bottoni">
          <button type="button" class="btn grow" id="btnPubblica" data-a="pubblica">${testo('pubblica.bottone')}</button>
          <button type="button" class="btn grow" id="btnLinkPT" data-a="link">${testo('link.bottone')}</button>
          <a class="btn grow" id="btnAnteprima" data-a="anteprima" href="trainer.html" target="_blank" rel="noopener noreferrer">${testo('anteprima.bottone')}</a>
        </div>
        <div class="dati-online" data-parte="online" data-testid="online"></div>
        <p class="muted dati-nota" data-parte="chiave" hidden>${T.chiave}<span data-parte="chiave-testo"></span>
          <button type="button" class="btn sm ghost" data-a="chiave-mostra">${testo('backup.mostra')}</button>
          <button type="button" class="btn sm ghost" data-a="chiave-copia">${T.copiaLink}</button>
          <button type="button" class="btn sm ghost" data-a="cambia-chiave">${T.cambiaChiave}</button></p>
      </div>
      <div class="card danger-zone noshare">
        <div class="eyebrow">${testo('card.ripartiTitolo')}</div>
        <p class="muted dati-testo">${grezzo(testo('card.ripartiHtml'))}</p>
        <div class="row dati-bottoni">
          <button type="button" class="btn grow danger" id="btnWipeSess" data-a="azzera-storico">${T.azzeraStorico}</button>
          <button type="button" class="btn grow danger" id="btnWipeAll" data-a="azzera-tutto">${T.azzeraTutto}</button>
        </div>
        <p class="muted dati-nota">${testo('card.azzera')}</p>
      </div>
      <div class="card dati-sicurezza noshare">
        <div class="row dati-bottoni">
          <button type="button" class="btn grow" id="btnCopie" data-a="copie">${T.copie}</button>
          <button type="button" class="btn grow" id="btnDiagnostica" data-a="diagnostica">${T.diagnostica}</button>
          ${st.quarantena.length ? html`<button type="button" class="btn grow" data-a="quarantena">${T.quarantena.replace('{n}', String(st.quarantena.length))}</button>` : ''}
        </div>
        <p class="muted dati-nota" id="versioneApp" data-testid="versione-app">${T.versione.replace('{v}', versioneNota === undefined ? '…' : versioneNota ?? '— · ' + testo('diagnostica.offlineOff'))}</p>
        ${d.appAndroid ? html`<p class="muted dati-nota" data-testid="versione-android">${T.versioneAndroid.replace('{v}', d.appAndroid)}</p>` : ''}
      </div>`.grezzo;
  };

  const versioneUi = (): void => {
    const el = host ? $('#versioneApp', host) : null;
    if (el) el.textContent = T.versione.replace('{v}', versioneNota ?? T.versioneNessuna + testo('diagnostica.offlineOff'));
  };

  const collega = (h: HTMLElement): void => {
    if (collegati.has(h)) return;
    collegati.add(h);
    const nonDoppio = filtroDoppioTocco();
    delega(h, 'click', (azione, _el, e) => {
      switch (azione) {
        case 'esporta': s.esegui('esporta', sceltaBackup); break;
        case 'importa': if (nonDoppio(e)) s.esegui('importa', () => {
          const input = $<HTMLInputElement>('#fileImport', h);
          if (input) { input.value = ''; input.click(); }
        }); break;
        case 'ripristina': s.esegui('ripristina', ripristina); break;
        case 'pubblica': s.esegui('pubblica', pubblica); break;
        case 'online-attiva': s.esegui('online-attiva', attivaOnline); break;
        case 'online-ora': s.esegui('online-ora', aggiornaOra); break;
        case 'online-spegni': s.esegui('online-spegni', spegniOnline); break;
        case 'link': s.esegui('link', link); break;
        case 'anteprima':
          // con la chiave l'href è già il link giusto (si apre da solo); senza, prima la chiave
          if (!chiaveNota) { e.preventDefault(); s.esegui('anteprima', anteprima); }
          break;
        case 'chiave-mostra': s.esegui('chiave-mostra', () => { chiaveInChiaro = !chiaveInChiaro; aggiornaChiaveUi(); }); break;
        case 'chiave-copia': s.esegui('chiave-copia', () => { if (chiaveNota) copia(linkTrainer(baseApp(), chiaveNota), toast); }); break;
        case 'cambia-chiave': s.esegui('cambia-chiave', cambiaChiave); break;
        case 'azzera-storico': s.esegui('azzera-storico', () => azzeramento('storico')); break;
        case 'azzera-tutto': s.esegui('azzera-tutto', () => azzeramento('tutto')); break;
        case 'copie': s.esegui('copie', () => {
          foglioCopie(hostFogli(), {
            anelli: s.archivio.meta.anelli, disponibili: s.archivio.modalita === 'idb',
            ripristina: (slot) => { s.esegui('ripristina-copia', () => ripristinaCopia(slot)); },
            copiaOra: () => { s.esegui('copia-ora', copiaOra); },
          });
        }); break;
        case 'quarantena': s.esegui('quarantena', () => { foglioQuarantena(hostFogli(), stato().quarantena); }); break;
        case 'diagnostica': s.esegui('diagnostica', diagnostica); break;
        case 'recupera': s.esegui('recupera', recupera); break;
        case 'recupera-no': s.esegui('recupera-no', chiudiRecupero); break;
      }
    });
    delega(h, 'change', (azione, el) => {
      if (azione !== 'file-import') return;
      const input = el as HTMLInputElement;
      const f = input.files?.[0];
      input.value = '';                     // r.1830: il campo si azzera subito, lo stesso file si può reimportare
      if (f) s.esegui('importa', () => importaFile(f));
    });
  };

  return {
    /** In più rispetto alla firma di §3.8 (compatibile): il foglio «Esporta backup» per l'apriExport di proteggiVista
     *  (P12), che serve proprio quando lo Storico, e con lui #datiHost, non si disegna. Se anche l'export lancia (foglio
     *  o flusso dopo la scelta) scarica il salvagente: il catch di proteggiVista non lo vedrebbe mai (C-03). */
    apriExport() { esegui('esporta', conSalvagente(() => { sceltaBackup(true); })); },
    proponiBackupFine,
    proponiPrimoAvvio,
    sincronia,
    disegna(h) {
      host = h;
      if (s.modo === 'trainer') { h.innerHTML = ''; return; }
      h.innerHTML = modello();
      collega(h);
      aggiornaChiaveUi();
      // letture asincrone, mai scritture (C-30)
      aggiornaOnlineUi();
      void tentaAsync('dati.online', leggiOnline(), 'avviso');
      void tentaAsync('dati.segreti', s.segreti.leggi().then((x) => { chiaveNota = x.chiaveTrainer; aggiornaChiaveUi(); }), 'avviso');
      void tentaAsync('dati.versione', d.versioneApp().then((v) => { versioneNota = v; versioneUi(); }));
    },
  };
}
