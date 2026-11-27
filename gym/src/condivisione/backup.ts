/* Backup personali (bp-5 §7.1–§7.2): export cifrato (consigliato) o in chiaro, anello passphrase dell'import. Il file
   nasce da costruisciBackup (persistenza/esporta.ts): mai i segreti, che non stanno nello Stato. La consegna (share o
   download) è di Servizi.salvaFile; l'export cifrato passa dalla consegna in due tempi (C-45, ui/dati). */
import type { EpochMs, EsitoPrepara, DepositoSegreti, Stato } from '../types.ts';
import { cifraVerificata, decifra, ErroreCifratura, leggiBusta } from '../crypto/busta.ts';
import { messaggioCifratura } from '../crypto/messaggi.ts';
import { costruisciBackup, nomeFileBackup } from '../persistenza/esporta.ts';

export type ModoBackup = 'cifrato' | 'chiaro';

interface DatiBackup { app: string; adesso: EpochMs; schedaAttivaId: number }

/** In chiaro, SINCRONO: l'export in chiaro e il backup prima di un azzeramento chiamano salvaFile subito, nel tocco.
 *  JSON indentato di 1 spazio come la 1.0 (r.1790). */
export function backupInChiaro(stato: Readonly<Stato>, d: DatiBackup): { nome: string; blob: Blob } {
  const testo = JSON.stringify(costruisciBackup(stato, d.app, d.adesso, d.schedaAttivaId), null, 1);
  return { nome: nomeFileBackup(d.adesso, false), blob: new Blob([testo], { type: 'application/json' }) };
}

/** «Il file non è protetto: …» con le coordinate solo se qualche palestra le ha (bp-5 §7.1). */
export function testoAvvisoChiaro(stato: Readonly<Stato>): string {
  const n = stato.luoghi.filter((l) => typeof l.lat === 'number' && typeof l.lng === 'number').length;
  const coordinate = n === 0 ? '' : n === 1 ? ' e le coordinate GPS di 1 palestra' : ' e le coordinate GPS di ' + String(n) + ' palestre';
  return 'Il file non è protetto: chi lo apre legge sedute, note e nomi delle palestre' + coordinate
    + '. Tienilo per te, non mandarlo in chat.';
}

export async function preparaBackup(stato: Readonly<Stato>, modo: ModoBackup, d: DatiBackup & {
  passphrase?: string; iterazioni?: number;
}): Promise<{ nome: string; blob: Blob; avvisoChiaro: string | null }> {
  if (modo === 'chiaro') return { ...backupInChiaro(stato, d), avvisoChiaro: testoAvvisoChiaro(stato) };
  const pass = d.passphrase ?? '';
  if (pass === '') throw new ErroreCifratura('passphrase-vuota', messaggioCifratura('passphrase-vuota', 'app-backup'));
  const testo = JSON.stringify(costruisciBackup(stato, d.app, d.adesso, d.schedaAttivaId));
  const busta = await cifraVerificata(testo, pass, 'backup', d.iterazioni === undefined ? {} : { iterazioni: d.iterazioni });
  return { nome: nomeFileBackup(d.adesso, true), blob: new Blob([JSON.stringify(busta)], { type: 'application/json' }), avvisoChiaro: null };
}

/** Il `decifra` da passare a preparaImport (DipImport): leggiBusta + decifra; gli errori hanno la proprietà `codice`. */
export async function decifraPerImport(busta: unknown, passphrase: string): Promise<string> {
  const l = leggiBusta(busta);
  if (!l.ok) throw l.errore;
  return decifra(l.busta, passphrase);
}

type ServePassphrase = Extract<EsitoPrepara, { esito: 'serve-passphrase' }>;

/** bp-5 §7.2: prima al massimo due tentativi automatici con i segreti già noti (ognuno costa un PBKDF2: per un backup
 *  passBackup poi chiaveTrainer, per un archivio l'inverso), poi `chiedi` finché l'utente non annulla (null). */
export async function risolviPassphrase(e: ServePassphrase, d: {
  segreti: DepositoSegreti; chiedi: (tentativo: number, errata: boolean) => Promise<string | null>;
}): Promise<EsitoPrepara | { esito: 'annullato' }> {
  let corrente: ServePassphrase = e;
  const s = await d.segreti.leggi();
  const ordine = e.busta.contenuto === 'backup' ? [s.passBackup, s.chiaveTrainer] : [s.chiaveTrainer, s.passBackup];
  const candidati = [...new Set(ordine.filter((x): x is string => x !== null && x !== ''))].slice(0, 2);
  for (const c of candidati) {
    const r = await corrente.ritenta(c);
    if (r.esito !== 'serve-passphrase') return r;
    corrente = r;
  }
  let errata = false;
  for (let tentativo = 1; ; tentativo++) {
    const p = await d.chiedi(tentativo, errata);
    if (p === null) return { esito: 'annullato' };
    const r = await corrente.ritenta(p);
    if (r.esito !== 'serve-passphrase') return r;
    corrente = r;
    errata = r.errata;
  }
}
