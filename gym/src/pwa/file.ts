/* Consegna dei file (contratto §3.7, bp-2 §13.3, INV-197): condivisione se il sistema accetta il file, altrimenti
   <a download> con l'URL revocato dopo COSTANTI.revocaUrlMs (60 s) o all'uscita dalla pagina, mai subito. Da chiamare
   nel tocco, prima di ogni await lento (C-45: chi ha un await crittografico prima passa dal bottone di consegna).
   C-34: su Android .json e .md finiscono quasi sempre nel download; il tipo MIME non si cambia per aggirarlo.
   Nell'app Android (ponte presente) la WebView non ha né share né <a download>: il file va al guscio, che
   lo salva nei Download e poi apre il foglio di condivisione ('salvato'); se non riesce a salvarlo resta il foglio
   ('proposto': nessuno può dire dove sia finito il file). Se il guscio non riesce né l'una né l'altra cosa, se non
   dichiara la capacità «file» (o info() non si legge), o se il file non si legge, la promessa RIFIUTA: mai il ripiego
   sul browser, che lì non farebbe nulla e direbbe «scaricato» (chi chiama mostra l'errore, e un azzeramento si
   ferma). Si decide sulla presenza del ponte, non sulla capacità. Vedi consegnaFile in nativo/ponte.ts. */
import { COSTANTI } from '../costanti.ts';
import { annota } from '../errori/diagnostica.ts';
import { consegnaFile, creaPonte, type Ponte } from '../nativo/ponte.ts';
import type { EsitoFile as Esito } from '../types.ts';
import { registraCicloVita } from './ciclo-vita.ts';

function scarica(file: File, doc: Document): Esito {
  const url = URL.createObjectURL(file);
  const a = doc.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  a.hidden = true;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  let fatto = false;
  let togli: (() => void) | null = null;
  const revoca = (): void => {
    if (fatto) return;
    fatto = true;
    clearTimeout(h);
    togli?.();
    URL.revokeObjectURL(url);
  };
  const h = setTimeout(revoca, COSTANTI.revocaUrlMs);
  // pagehide lo ascolta solo ciclo-vita.ts (C-15)
  togli = registraCicloVita({ uscita: revoca }, doc, doc.defaultView ?? window);
  return 'scaricato';
}

export function salvaFile(nome: string, blob: Blob, tipo: string, d: { nav?: Navigator; doc?: Document; ponte?: Ponte } = {}): Promise<Esito> {
  const nav = d.nav ?? navigator;
  const doc = d.doc ?? document;
  const file = new File([blob], nome, { type: tipo });
  const ponte = d.ponte ?? creaPonte();
  if (!ponte.presente) return conBrowser(file, nav, doc);
  return file.arrayBuffer().then((b) => consegnaFile(ponte, nome, tipo, new Uint8Array(b))).then((e) => {
    if (e === null) throw new Error('file: consegna nativa non riuscita');
    return e;
  });
}

function conBrowser(file: File, nav: Navigator, doc: Document): Promise<Esito> {
  let condivisibile = false;
  try {
    condivisibile = typeof nav.canShare === 'function' && typeof nav.share === 'function' && nav.canShare({ files: [file] });
  } catch (e) {
    annota('debug', 'file', e);
  }
  if (!condivisibile) return Promise.resolve(scarica(file, doc));
  // share() parte subito, dentro il gesto: nessun await prima
  return nav.share({ files: [file], title: file.name }).then(
    (): Esito => 'condiviso',
    (e: unknown): Esito => {
      // INV-201 [Q]: chiudere il foglio di condivisione non è un errore
      if (typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError') return 'annullato';
      annota('avviso', 'file', e);
      return scarica(file, doc);
    },
  );
}

/** C-45: true se il gesto in corso consente ancora share/download. Senza navigator.userActivation (prima di Safari
 *  16.4 e Firefox 120) false: il flusso mostra sempre il bottone di consegna. */
export function attivazioneValida(nav: Navigator = navigator): boolean {
  const ua = (nav as Navigator & { userActivation?: UserActivation }).userActivation;
  return ua?.isActive === true;
}
