/* «☁️ Ripristina dal sito» (bp-5 §6.4, INV-204, INV-205, INV-206): stesso storico.enc.json?t= della vista trainer
   (C-44), chiave dai segreti o chiesta all'utente (il link mandato a Stefano incollato), pipeline unica di import in
   modo 'unisci' (bp-1 §13), commit con archivio.sostituisci: prima IDB, poi memoria (C-07). Se il commit rifiuta,
   esito 'errore' con il testo salva.fallito e nulla è cambiato. Il ricalcolo di dominio e Contesto lo fa l'evento
   'cambiato'{struttura} (P12, §4.4): corregge l'audit 3. In automatico (al boot) niente si mostra: solo 'fatto' merita
   un toast, gli altri esiti sono già annotati (come r.3530 e r.3540, che tacevano senza il tocco dell'utente). */
import type { Archivio, CatalogoMinimo, DepositoSegreti, DescrizionePiano, EpochMs, EsitoPrepara } from '../types.ts';
import { messaggioCifratura } from '../crypto/messaggi.ts';
import { annota, tentaAsync } from '../errori/diagnostica.ts';
import { applicaPiano, descriviPiano, pianificaImport, preparaImport } from '../persistenza/importa.ts';
import { decifraPerImport } from './backup.ts';
import { scaricaArchivio, scaricaOnline, TESTI_RETE, type MotivoTrainer } from './trainer.ts';

export type EsitoRipristino = { tipo: 'fatto'; aggiunte: number } | { tipo: 'niente-di-nuovo' } | { tipo: 'annullato' }
  | { tipo: 'errore'; motivo: MotivoTrainer; testo: string };

/** = salva.fallito di ui/testi.ts (C-07), ripetuto alla lettera: condivisione/ non importa ui/ (§3.0). */
export const TESTO_SALVA_FALLITO = 'Non sono riuscito a salvare: nulla è cambiato. Riprova o esporta un backup.';

function testoApp(motivo: MotivoTrainer, status: number): string {
  switch (motivo) {
    case 'chiave-mancante':
    case 'chiave-errata': return messaggioCifratura('passphrase-errata', 'app-sito');
    case 'non-pubblicato': return TESTI_RETE.nonPubblicato;
    case 'offline': return TESTI_RETE.offlineApp;
    case 'http': return TESTI_RETE.http(status);
    case 'danneggiato': return messaggioCifratura('busta-non-valida', 'app-sito');
    case 'versione-futura': return messaggioCifratura('versione-futura', 'app-sito');
    case 'crypto-assente': return messaggioCifratura('crypto-assente', 'app-sito');
    case 'contenuto-sbagliato': return TESTI_RETE.contenutoSbagliato;
  }
}

export async function ripristinaDalSito(modo: 'manuale' | 'automatico', d: {
  fetch: typeof fetch; base: URL; segreti: DepositoSegreti; archivio: Archivio; cat: CatalogoMinimo;
  conferma: (descr: DescrizionePiano) => Promise<boolean>; chiediChiave: (perche: 'mancante' | 'errata') => Promise<string | null>;
  /** 22/12: prima il repository dei dati, poi il sito. */ spazio?: boolean;
  online: () => boolean; adesso: () => EpochMs }): Promise<EsitoRipristino> {
  const auto = modo === 'automatico';
  const errore = (motivo: MotivoTrainer, status = 0, testo = testoApp(motivo, status)): EsitoRipristino => {
    annota('info', 'ripristino', 'ripristino dal sito non riuscito: ' + motivo, { modo, status });
    return { tipo: 'errore', motivo, testo };
  };
  if (!d.online()) return auto ? { tipo: 'annullato' } : errore('offline');
  const salvata = (await d.segreti.leggi()).chiaveTrainer;
  if (auto && salvata === null) return { tipo: 'annullato' };          // senza chiave nessuna richiesta di rete
  const nuovo = d.spazio ? await scaricaOnline(d.fetch) : null;
  const s = nuovo?.ok ? nuovo : await scaricaArchivio(d.fetch, d.base, d.adesso());
  if (!s.ok) return errore(s.motivo, s.status);
  let chiave = salvata ?? await d.chiediChiave('mancante');
  if (chiave === null) return { tipo: 'annullato' };
  let esito: EsitoPrepara = await preparaImport({ tipo: 'sito', url: s.url, testo: s.testo },
    { cat: d.cat, adesso: d.adesso(), passphrase: chiave, decifra: decifraPerImport });
  while (esito.esito === 'serve-passphrase') {
    if (auto) return errore('chiave-errata');                         // in silenzio: annotato e basta
    const nuova = await d.chiediChiave('errata');                     // nessun limite: la chiave è da 131 bit
    if (nuova === null) return { tipo: 'annullato' };
    chiave = nuova;
    esito = await esito.ritenta(chiave);
  }
  if (esito.esito === 'rifiutato') {
    annota('avviso', 'ripristino', esito.titolo + ': ' + esito.righe.join(' '));
    // come in vista trainer: motivo 'danneggiato', testo dei parametri anomali (bp-5 §4.5)
    if (esito.codice === 'parametri') return errore('danneggiato', 0, messaggioCifratura('parametri-fuori-limite', 'app-sito'));
    return errore(esito.codice === 'futuro' ? 'versione-futura' : esito.codice === 'crypto-assente' ? 'crypto-assente' : 'danneggiato');
  }
  const p = esito.preparato;
  if (p.contenuto !== 'archivio') return errore('contenuto-sbagliato');
  // la chiave giusta è quella che apre il file pubblicato: così le pubblicazioni dopo tengono valido il link di Stefano
  if (chiave !== salvata) await tentaAsync('ripristino.segreti', d.segreti.scrivi({ chiaveTrainer: chiave, chiaveTrainerIl: d.adesso() }), 'avviso');
  await d.archivio.flush();
  const adesso = d.adesso();
  const piano = pianificaImport(d.archivio.stato, p.stato, 'unisci', adesso);
  const arrivate = piano.aggiunte.length + piano.sostituite.length;
  if (!piano.haModifiche || arrivate === 0) return { tipo: 'niente-di-nuovo' };
  const descr = descriviPiano(piano);
  if (descr.serveConferma && !(await d.conferma(descr))) return { tipo: 'annullato' };
  try {
    await d.archivio.sostituisci(applicaPiano(d.archivio.stato, p.stato, piano), 'import', { consentiCalo: piano.calo });
  } catch (e) {
    annota('errore', 'ripristino', e);
    // MotivoTrainer non ha un valore per «salvataggio non riuscito»: 'http' è il più vicino (rapporto P06)
    return { tipo: 'errore', motivo: 'http', testo: TESTO_SALVA_FALLITO };
  }
  // bp-1 §13.2 punto 11 (r.3537): dopo un ripristino dal sito l'automatico torna possibile
  if (d.archivio.meta.noAutoRipristino) await tentaAsync('ripristino.meta', d.archivio.aggiornaMeta({ noAutoRipristino: false }), 'avviso');
  return { tipo: 'fatto', aggiunte: arrivate };
}
