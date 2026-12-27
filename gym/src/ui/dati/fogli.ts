/* Fogli della sezione Dati (contratto §3.8, bp-5 §5–§7): chiave del trainer (crea/incolla link), passphrase (crea e
   chiedi), conferma del piano d'import, consegna in due tempi (C-45), link selezionabile, copie di sicurezza,
   quarantena, diagnostica, avvisi. Tutti su apriFoglio (P07) con testo passato da esc()/html. Firme interne a P06.
   Le domande restituiscono una promessa che si risolve al tocco o alla chiusura del foglio (null / 'annulla'). */
import type { DescrizionePiano, EsitoFile as Esito, InfoSlot, MotivoSnapshot, VoceQuarantena } from '../../types.ts';
import { RE_CHIAVE, estraiChiave, valutaPassphrase } from '../../crypto/chiave.ts';
import { messaggioCifratura } from '../../crypto/messaggi.ts';
import { annota } from '../../errori/diagnostica.ts';
import { apriFoglio } from '../componenti/foglio.ts';
import { $, delega, html, type Grezzo } from '../dom.ts';
import { fmtData, fmtOra } from '../formato.ts';
import { NOME_TRAINER, testo } from '../testi.ts';

/** Testi nuovi di P06 che non stanno nel catalogo di ui/testi.ts (P07): rapporto P06. */
export const T = {
  chiaveTitolo: 'Chiave del link per Stefano',
  chiaveSpiega: 'Lo storico si cifra con una chiave che sta solo sui telefoni: nel link che mandi a Stefano, dopo #k=.',
  chiaveCampo: 'Link o chiave',
  chiaveUsa: 'Usa questo link',
  chiaveVuota: 'Incolla il link che hai mandato a Stefano, o solo la chiave dopo #k=.',
  chiaveNonValida: 'Non trovo la chiave: incolla il link completo che finisce con #k=…, o solo i 22 caratteri dopo #k=.',
  annulla: 'Annulla',
  conferma: 'Conferma',
  chiudi: 'Chiudi',
  continua: 'Continua',
  apri: 'Apri',
  nascondi: 'Nascondi',
  passNuovaTitolo: '🔒 Passphrase del backup',
  passNuovaSpiega: 'Senza questa passphrase il backup cifrato non si apre. Salvala nel gestore password del telefono.',
  passMia: 'La tua passphrase',
  passMiaDiNuovo: 'Ripetila',
  passDiverse: 'Le due passphrase non coincidono.',
  passChiediTitolo: 'File cifrato',
  passChiedi: 'Scrivi la passphrase del backup (o incolla il link di Stefano, se è l\'archivio del sito).',
  copiato: 'Copiato ✔',
  copiaNo: 'Non riesco a copiare: tieni premuto sul testo e copialo a mano.',
  consegnaFatto: '✔ Fatto',
  copieTitolo: '🗂 Copie di sicurezza',
  copieSpiega: 'L\'app tiene da sola le ultime 5 copie dei dati (dopo ogni chiusura, prima di import e azzeramenti).',
  copieVuote: 'Nessuna copia ancora: la prima arriva alla prossima seduta chiusa.',
  copieSenzaIdb: 'Le copie di sicurezza stanno in IndexedDB, che ora non è raggiungibile.',
  copiaRipristina: 'Ripristina',
  copiaOra: '📸 Fai una copia adesso',
  copiaSedute: '{n} sedute chiuse',
  quarantenaTitolo: 'Dati messi da parte',
  quarantenaSpiega: 'Queste voci non erano leggibili: non le uso, ma restano nei backup.',
  diagnosticaTitolo: '🩺 Diagnostica',
  diagnosticaSpiega: 'Resta sul telefono. Copiala solo se vuoi mandarla a chi ti aiuta: chiavi e passphrase sono oscurate.',
  primoTitolo: 'Porta qui il tuo storico',
  primoSpiega: 'Le sedute che hai già fatto arrivano in un attimo. Da dove le prendo?',
  primoLink: 'Incolla il link del trainer',
  primoLinkSotto: 'Quello che hai mandato a ' + NOME_TRAINER + ': arrivano solo le sedute chiuse.',
  primoFile: 'Scegli il file di backup',
  primoFileSotto: 'Fallo adesso nella IronHorse di prima: Storico → Dati e backup → Esporta backup → In chiaro. Porta tutto.',
  primoZero: 'Comincio da zero',
} as const;

const MOTIVI: Readonly<Record<MotivoSnapshot, string>> = {
  chiusura: 'dopo una chiusura', manuale: 'fatta a mano', 'pre-import': 'prima di un import', 'post-import': 'dopo un import',
  'pre-ripristino': 'prima di un ripristino', 'post-ripristino': 'dopo un ripristino', 'pre-azzeramento': 'prima di un azzeramento',
  'post-azzeramento': 'dopo un azzeramento', 'pre-annulla': 'prima di annullare una seduta', 'pre-scarta-bozza': 'prima di scartare una bozza',
  'pre-elimina': 'prima di eliminare una seduta', 'pre-adozione-mirror': 'prima di adottare la copia locale',
  'pre-riconciliazione': 'prima di una riconciliazione',
};

type Esegui = (nome: string, fn: () => void | Promise<void>) => void;

/** Foglio con una domanda: `su` riceve le azioni [data-a] (click); `fine` chiude e risolve una volta sola. */
function domanda<R>(host: HTMLElement, o: { titolo: string; corpo: Grezzo; classe?: string; annulla: R },
  su: (azione: string, el: HTMLElement, fine: (r: R) => void, foglio: HTMLElement) => void): Promise<R> {
  return new Promise<R>((risolvi) => {
    let fatto = false;
    const fine = (r: R): void => {
      if (fatto) return;
      fatto = true;
      risolvi(r);
      f.chiudi();
    };
    const f = apriFoglio(host, {
      titolo: o.titolo, corpo: o.corpo, classe: 'dati-foglio' + (o.classe ? ' ' + o.classe : ''),
      onChiudi: () => { if (!fatto) { fatto = true; risolvi(o.annulla); } },
    });
    delega(f.el, 'click', (azione, el) => { su(azione, el, fine, f.el); });
    f.el.addEventListener('submit', (e) => { e.preventDefault(); });   // CSP form-action 'none': nessun invio vero
  });
}

const campo = (f: HTMLElement, nome: string): HTMLInputElement | null => $<HTMLInputElement>('[data-campo="' + nome + '"]', f);
const errore = (f: HTMLElement, t: string): void => {
  const e = $('.dati-errore', f);
  if (e) { e.textContent = t; e.hidden = t === ''; }
};

/** Copia negli appunti con un toast; se non si può, seleziona il campo così si copia a mano. */
export function copia(testoDaCopiare: string, toast: (t: string, s?: 'good' | 'warn') => void, seleziona?: HTMLInputElement | null): void {
  const c = globalThis.navigator.clipboard as Clipboard | undefined;
  const ko = (e: unknown): void => {
    annota('info', 'appunti', e);
    seleziona?.select();
    toast(T.copiaNo, 'warn');
  };
  if (!c) { ko(new Error('appunti assenti')); return; }
  c.writeText(testoDaCopiare).then(() => { toast(T.copiato, 'good'); }, ko);
}

/** Il selettore di file non copre subito la pagina: un secondo tocco sul bottone prima che arrivi mette in coda un'altra
 *  richiesta per lo stesso <input type="file">, e dopo la prima scelta il selettore ricompare da solo. */
const DOPPIO_TOCCO_MS = 700;

/** Per il bottone che apre un selettore di file: false se il click arriva entro DOPPIO_TOCCO_MS dall'ultimo che l'ha
 *  aperto (sul timeStamp degli eventi). Nessun flag «selettore aperto»: dove l'input non dà l'evento cancel resterebbe
 *  acceso e il bottone morto. Passato quel tempo il bottone risponde sempre, anche dopo un selettore annullato. */
export function filtroDoppioTocco(): (e: Event) => boolean {
  let ultimo = -Infinity;
  return (e) => {
    if (e.timeStamp - ultimo < DOPPIO_TOCCO_MS) return false;
    ultimo = e.timeStamp;
    return true;
  };
}

export type RispostaChiave = { nuova: true } | { chiave: string } | null;

/** bp-5 §6.1 punto 1 e §6.4 punto 2. 'pubblica'/'link'/'anteprima': «Crea una chiave nuova» o «Incolla il link che hai
 *  già mandato a Stefano»; 'mancante'/'errata' (ripristino): solo il campo, con il testo di chiave errata se serve.
 *  Una chiave incollata che cifrerà l'archivio pubblico deve rispettare RE_CHIAVE (131 bit, bp-5 §4.3): estraiChiave
 *  restituisce anche un testo qualunque come «chiave nuda». Nel ripristino basta che apra il file pubblicato. */
export function chiediChiave(host: HTMLElement, perche: 'pubblica' | 'link' | 'anteprima' | 'mancante' | 'errata'): Promise<RispostaChiave> {
  const ripristino = perche === 'mancante' || perche === 'errata';
  const corpo = html`<div class="body"><p>${ripristino ? testo('chiave.incollaRipristino') : T.chiaveSpiega}</p>
    ${perche === 'errata' ? html`<p class="dati-avviso" role="alert">${messaggioCifratura('passphrase-errata', 'app-sito')}</p>` : ''}
    ${ripristino ? '' : html`<button type="button" class="btn pri dati-largo" data-a="chiave-crea">${testo('chiave.crea')}</button>
      <p class="muted">${testo('chiave.incolla')}</p>`}
    <label class="dati-campo"><span>${T.chiaveCampo}</span><input type="text" data-campo="chiave" autocapitalize="off"
      autocorrect="off" spellcheck="false" autocomplete="off" inputmode="url"></label>
    <p class="dati-errore" role="alert" hidden></p>
    <p class="muted dati-nota">${testo('link.avviso')}</p></div>
    <div class="row dati-azioni"><button type="button" class="btn ghost grow" data-a="chiave-annulla">${T.annulla}</button>
    <button type="button" class="btn grow${ripristino ? ' pri' : ''}" data-a="chiave-usa">${T.chiaveUsa}</button></div>`;
  return domanda<RispostaChiave>(host, { titolo: T.chiaveTitolo, corpo, annulla: null }, (azione, _el, fine, f) => {
    if (azione === 'chiave-annulla') fine(null);
    else if (azione === 'chiave-crea') fine({ nuova: true });
    else if (azione === 'chiave-usa') {
      const k = estraiChiave(campo(f, 'chiave')?.value ?? '');
      if (k === null) errore(f, T.chiaveVuota);
      else if (!ripristino && !RE_CHIAVE.test(k)) errore(f, T.chiaveNonValida);
      else fine({ chiave: k });
    }
  });
}

/** bp-5 §7.1: passphrase GENERATA in un <form> che il gestore password riconosce (utente nascosto + new-password già
 *  compilato), «Copia», interruttore obbligatorio (<input switch>, SPEC Forge §7); in alternativa «Usa una mia passphrase»
 *  due volte con valutaPassphrase. */
export function nuovaPassphrase(host: HTMLElement, genera: () => string, toast: (t: string, s?: 'good' | 'warn') => void): Promise<string | null> {
  const generata = genera();
  const corpo = html`<form class="body dati-form" autocomplete="on">
    <p>${T.passNuovaSpiega}</p>
    <input type="text" name="username" autocomplete="username" value="IronHorse backup" hidden>
    <div data-parte="generata">
      <label class="dati-campo"><span>${T.passNuovaTitolo}</span><input type="password" name="password" data-campo="generata"
        autocomplete="new-password" value="${generata}" readonly></label>
      <div class="row dati-azioni"><button type="button" class="btn sm ghost" data-a="pass-mostra">${testo('backup.mostra')}</button>
      <button type="button" class="btn sm ghost" data-a="pass-copia">${testo('comune.copia')}</button></div>
      <label class="dati-spunta"><span>${testo('backup.salvata')}</span><input type="checkbox" switch data-campo="salvata"><span class="sw" aria-hidden="true"></span></label>
      <button type="button" class="btn ghost sm" data-a="pass-mia">${testo('backup.usaMia')}</button>
    </div>
    <div data-parte="mia" hidden>
      <label class="dati-campo"><span>${T.passMia}</span><input type="password" data-campo="mia1" autocomplete="new-password"></label>
      <label class="dati-campo"><span>${T.passMiaDiNuovo}</span><input type="password" data-campo="mia2" autocomplete="new-password"></label>
    </div>
    <p class="dati-errore" role="alert" hidden></p></form>
    <div class="row dati-azioni"><button type="button" class="btn ghost grow" data-a="pass-annulla">${T.annulla}</button>
    <button type="button" class="btn pri grow" data-a="pass-ok">${T.continua}</button></div>`;
  let mia = false;
  return domanda<string | null>(host, { titolo: T.passNuovaTitolo, corpo, annulla: null }, (azione, el, fine, f) => {
    if (azione === 'pass-annulla') fine(null);
    else if (azione === 'pass-mostra') {
      const c = campo(f, 'generata');
      if (c) { c.type = c.type === 'password' ? 'text' : 'password'; el.textContent = c.type === 'text' ? T.nascondi : testo('backup.mostra'); }
    } else if (azione === 'pass-copia') copia(generata, toast, campo(f, 'generata'));
    else if (azione === 'pass-mia') {
      mia = true;
      const g = $('[data-parte="generata"]', f), m = $('[data-parte="mia"]', f);
      if (g) g.hidden = true;
      if (m) m.hidden = false;
      campo(f, 'mia1')?.focus();
    } else if (azione === 'pass-ok') {
      if (!mia) {
        if (campo(f, 'salvata')?.checked !== true) { errore(f, testo('backup.salvata')); return; }
        fine(generata);
        return;
      }
      const a = campo(f, 'mia1')?.value ?? '', b = campo(f, 'mia2')?.value ?? '';
      const v = valutaPassphrase(a);
      if (!v.ok) errore(f, v.motivo);
      else if (a !== b) errore(f, T.passDiverse);
      else fine(a);
    }
  });
}

/** bp-5 §7.2 punto 2: campo password con «Mostra»; dopo un tentativo sbagliato il testo di passphrase errata. */
export function chiediPassphrase(host: HTMLElement, o: { tentativo: number; errata: boolean }): Promise<string | null> {
  const corpo = html`<form class="body dati-form"><p>${T.passChiedi}</p>
    ${o.errata ? html`<p class="dati-avviso" role="alert">${messaggioCifratura('passphrase-errata', 'app-backup')}</p>` : ''}
    <label class="dati-campo"><span>Passphrase</span><input type="password" data-campo="pass" autocomplete="current-password"
      autocapitalize="off" autocorrect="off" spellcheck="false"></label>
    <button type="button" class="btn sm ghost" data-a="pass-mostra">${testo('backup.mostra')}</button>
    <p class="dati-errore" role="alert" hidden></p></form>
    <div class="row dati-azioni"><button type="button" class="btn ghost grow" data-a="pass-annulla">${T.annulla}</button>
    <button type="button" class="btn pri grow" data-a="pass-ok">${T.apri}</button></div>`;
  return domanda<string | null>(host, { titolo: T.passChiediTitolo, corpo, classe: 'tentativo-' + String(o.tentativo), annulla: null },
    (azione, el, fine, f) => {
      if (azione === 'pass-annulla') fine(null);
      else if (azione === 'pass-mostra') {
        const c = campo(f, 'pass');
        if (c) { c.type = c.type === 'password' ? 'text' : 'password'; el.textContent = c.type === 'text' ? T.nascondi : testo('backup.mostra'); }
      } else if (azione === 'pass-ok') {
        const p = campo(f, 'pass')?.value ?? '';
        if (p === '') errore(f, messaggioCifratura('passphrase-vuota', 'app-backup'));
        else fine(p);
      }
    });
}

export type SceltaPiano = 'conferma' | 'alternativa' | 'annulla';

/** bp-1 §13.2 punto 10: titolo e righe di descriviPiano (più gli avvisi dell'import); pericoloso → bottone rosso. */
export function confermaPiano(host: HTMLElement, d: DescrizionePiano, o: { avvisi?: readonly string[]; alternativa?: string } = {}): Promise<SceltaPiano> {
  const righe = [...d.righe, ...(o.avvisi ?? [])];
  const corpo = html`<div class="body"><ul class="dati-righe">${righe.map((r) => html`<li>${r}</li>`)}</ul></div>
    <div class="row dati-azioni"><button type="button" class="btn ghost grow" data-a="piano-annulla">${T.annulla}</button>
    ${o.alternativa ? html`<button type="button" class="btn grow" data-a="piano-alternativa">${o.alternativa}</button>` : ''}
    <button type="button" class="btn grow ${d.pericoloso ? 'danger' : 'pri'}" data-a="piano-conferma">${T.conferma}</button></div>`;
  return domanda<SceltaPiano>(host, { titolo: d.titolo, corpo, annulla: 'annulla' }, (azione, _el, fine) => {
    if (azione === 'piano-annulla') fine('annulla');
    else if (azione === 'piano-alternativa') fine('alternativa');
    else if (azione === 'piano-conferma') fine('conferma');
  });
}

/** Foglio informativo (rifiuto di un import, errori): solo «Chiudi». */
export function informa(host: HTMLElement, titolo: string, righe: readonly string[]): void {
  void domanda<null>(host, {
    titolo, annulla: null,
    corpo: html`<div class="body"><ul class="dati-righe">${righe.map((r) => html`<li>${r}</li>`)}</ul></div>
      <button type="button" class="btn grow dati-largo" data-a="info-chiudi">${T.chiudi}</button>`,
  }, (azione, _el, fine) => { if (azione === 'info-chiudi') fine(null); });
}

/** Link selezionabile con «Copia» (bp-5 §6.2: appunti negati → niente prompt()). */
export function mostraLink(host: HTMLElement, url: string, toast: (t: string, s?: 'good' | 'warn') => void): void {
  void domanda<null>(host, {
    titolo: testo('link.bottone'), annulla: null,
    corpo: html`<div class="body"><p>${testo('link.avviso')}</p>
      <input type="text" class="dati-link" data-campo="link" value="${url}" readonly></div>
      <div class="row dati-azioni"><button type="button" class="btn ghost grow" data-a="info-chiudi">${T.chiudi}</button>
      <button type="button" class="btn pri grow" data-a="link-copia">${testo('comune.copia')}</button></div>`,
  }, (azione, _el, fine, f) => {
    if (azione === 'info-chiudi') fine(null);
    else if (azione === 'link-copia') copia(url, toast, campo(f, 'link'));
  });
}

/** Primo avvio dell'app Android con lo storico vuoto (IronHorse 3, stile in app-android.css): le due strade della
 *  sezione Dati, una cosa alla volta. Prima il file di backup, che porta tutto (e il testo dice come farselo adesso, in
 *  chiaro: quello cifrato chiederebbe una passphrase che sta solo nell'altra copia); poi il link del trainer, che porta
 *  solo le sedute chiuse. Il foglio si chiude e lascia il posto al flusso scelto, che è quello di sempre: `ripristina`
 *  chiede il link, `importa` riceve il file. `daZero` solo con «Comincio da zero». */
export function foglioPrimoAvvio(host: HTMLElement, o: { ripristina: () => void; importa: (f: File) => void; daZero: () => void }): void {
  const strada = (azione: string, titolo: string, sotto: string): Grezzo =>
    html`<button type="button" class="f3-strada" data-a="${azione}"><b>${titolo}</b><span>${sotto}</span></button>`;
  const f = apriFoglio(host, {
    titolo: T.primoTitolo, classe: 'f3',
    corpo: html`<p class="f3-testo">${T.primoSpiega}</p>
      ${strada('primo-file', T.primoFile, T.primoFileSotto)}${strada('primo-link', T.primoLink, T.primoLinkSotto)}
      <input type="file" data-a="primo-scelto" accept="application/json,.json" hidden>
      <button type="button" class="f3-lieve" data-a="primo-zero">${T.primoZero}</button>`,
  });
  const nonDoppio = filtroDoppioTocco();
  delega(f.el, 'click', (azione, _el, e) => {
    if (azione === 'primo-link') { f.chiudi(); o.ripristina(); }
    else if (azione === 'primo-file') { if (nonDoppio(e)) $<HTMLInputElement>('input[type="file"]', f.el)?.click(); }
    else if (azione === 'primo-zero') { o.daZero(); f.chiudi(); }
  });
  delega(f.el, 'change', (azione, el) => {
    const file = azione === 'primo-scelto' ? (el as HTMLInputElement).files?.[0] : undefined;
    if (!file) return;
    f.chiudi();
    o.importa(file);
  });
}

export interface Consegna {
  /** riepilogo pronto: se `subito` (attivazione ancora valida) consegna adesso, altrimenti mostra il bottone. */
  pronto(o: { riepilogo: string; etichetta: string; subito: boolean; consegna: () => Promise<Esito>; dopo: (e: Esito) => void }): void;
  errore(testo: string): void;
  chiudi(): void;
}

/** Consegna in due tempi (C-45, bp-5 §6.1 punto 3): prima «attesa» (la cifratura), poi il riepilogo e la consegna;
 *  il bottone di consegna è un tocco nuovo, quindi un'attivazione fresca per share/download (MDN Navigator.share(),
 *  WebKit 197779). Su Android, dopo un 'scaricato', la riga condividi.android (C-34). 'annullato' → resta sul bottone;
 *  anche 'proposto' (app Android: si è aperto solo il foglio di condivisione), ma lì `dopo` dà il suo messaggio. */
export function apriConsegna(host: HTMLElement, o: { titolo: string; attesa: string; esegui: Esegui; android: boolean }): Consegna {
  let consegna: (() => Promise<Esito>) | null = null;
  let dopo: (e: Esito) => void = () => undefined;
  let riepilogo = '';
  let inVolo = false;
  let chiuso = false;
  const f = apriFoglio(host, {
    titolo: o.titolo, classe: 'dati-foglio dati-consegna', onChiudi: () => { chiuso = true; },
    corpo: html`<div class="body"><p class="dati-stato" data-parte="stato" aria-live="polite">${o.attesa}</p>
      <button type="button" class="btn pri dati-largo" data-a="consegna" hidden></button>
      <p class="muted dati-android" data-parte="android" hidden>${testo('condividi.android')}</p></div>
      <button type="button" class="btn ghost dati-largo" data-close>${T.chiudi}</button>`,
  });
  const stato = $('[data-parte="stato"]', f.el), bottone = $('[data-a="consegna"]', f.el), android = $('[data-parte="android"]', f.el);
  const consegnaOra = (): Promise<void> | undefined => {
    if (!consegna || inVolo) return undefined;
    inVolo = true;
    return consegna().then((e) => {
      inVolo = false;
      if (e === 'annullato' || e === 'proposto') {
        if (bottone) bottone.hidden = false;
        if (e === 'proposto') dopo(e);
        return;
      }
      if (bottone) bottone.hidden = true;
      // il riepilogo resta (bp-5 §6.1 punto 3): con l'attivazione valida la consegna parte subito, altrimenti non si vedrebbe mai
      if (stato) stato.textContent = T.consegnaFatto + ' · ' + riepilogo;
      if (android) android.hidden = !(e === 'scaricato' && o.android);
      dopo(e);
    }, (e: unknown) => { inVolo = false; if (bottone) bottone.hidden = false; throw e; });
  };
  delega(f.el, 'click', (azione) => { if (azione === 'consegna') o.esegui('consegna', () => consegnaOra()); });
  return {
    pronto(p) {
      if (chiuso) return;                            // foglio chiuso durante la cifratura: niente consegna da sola
      consegna = p.consegna;
      dopo = p.dopo;
      riepilogo = p.riepilogo;
      if (stato) stato.textContent = p.riepilogo;
      if (bottone) { bottone.textContent = p.etichetta; bottone.hidden = p.subito; }
      if (p.subito) o.esegui('consegna', () => consegnaOra());
    },
    errore(t) {
      if (stato) { stato.textContent = t; stato.classList.add('dati-avviso'); }
      if (bottone) bottone.hidden = true;
    },
    chiudi() { f.chiudi(); },
  };
}

/** bp-1 §9.3: le copie dell'anello (data, motivo, sedute chiuse) con «Ripristina»; «Fai una copia adesso» rifà lo
 *  snapshot anche con meno sedute (è il «Conferma» del testo di calo di bp-1 §9.2). */
export function foglioCopie(host: HTMLElement, o: { anelli: readonly (InfoSlot | null)[]; disponibili: boolean;
  ripristina: (slot: number) => void; copiaOra: () => void }): { chiudi(): void } {
  const voci = o.anelli.filter((x): x is InfoSlot => x !== null).sort((a, b) => b.il - a.il);
  const elenco = !o.disponibili ? html`<p class="dati-avviso">${T.copieSenzaIdb}</p>`
    : !voci.length ? html`<p class="muted">${T.copieVuote}</p>`
      : html`<ul class="dati-copie">${voci.map((v) => html`<li><div><b>${fmtData(v.il)} ${fmtOra(v.il)}</b>
          <span class="muted">${MOTIVI[v.motivo]} · ${T.copiaSedute.replace('{n}', String(v.chiuse))}</span></div>
          <button type="button" class="btn sm" data-a="copia-ripristina" data-slot="${v.slot}">${T.copiaRipristina}</button></li>`)}</ul>`;
  const f = apriFoglio(host, {
    titolo: T.copieTitolo, classe: 'dati-foglio',
    corpo: html`<div class="body"><p>${T.copieSpiega}</p>${elenco}</div>
      ${o.disponibili ? html`<button type="button" class="btn dati-largo" data-a="copia-ora">${T.copiaOra}</button>` : ''}
      <button type="button" class="btn ghost dati-largo" data-close>${T.chiudi}</button>`,
  });
  delega(f.el, 'click', (azione, el) => {
    if (azione === 'copia-ripristina') { f.chiudi(); o.ripristina(Number(el.dataset['slot'])); }
    else if (azione === 'copia-ora') { f.chiudi(); o.copiaOra(); }
  });
  return f;
}

export function foglioQuarantena(host: HTMLElement, voci: readonly VoceQuarantena[]): void {
  informa(host, T.quarantenaTitolo, [T.quarantenaSpiega,
    ...voci.map((v) => (v.tipo === 'sessione' ? 'Seduta' : 'Palestra') + ' da ' + v.sorgente + ': ' + v.motivi.slice(0, 3).join('; '))]);
}

export function foglioDiagnostica(host: HTMLElement, o: { testo: string; offline: boolean; toast: (t: string, s?: 'good' | 'warn') => void;
  salvagente: () => void }): void {
  void domanda<null>(host, {
    titolo: T.diagnosticaTitolo, annulla: null,
    corpo: html`<div class="body"><p>${T.diagnosticaSpiega}</p>
      ${o.offline ? html`<p class="dati-avviso">${testo('diagnostica.offlineOff')}</p>` : ''}
      <pre class="dati-diagnostica">${o.testo}</pre></div>
      <button type="button" class="btn dati-largo" data-a="diag-grezzi">${testo('errore.datiGrezzi')}</button>
      <div class="row dati-azioni"><button type="button" class="btn ghost grow" data-a="info-chiudi">${T.chiudi}</button>
      <button type="button" class="btn pri grow" data-a="diag-copia">${testo('errore.copiaDettagli')}</button></div>`,
  }, (azione, _el, fine) => {
    if (azione === 'info-chiudi') fine(null);
    else if (azione === 'diag-copia') copia(o.testo, o.toast);
    else if (azione === 'diag-grezzi') o.salvagente();
  });
}
