/* Testi dei codici d'errore di cifratura (bp-5 §4.5). C-39: UNICA fonte di questi testi; ui/testi.ts non li ripete e il
   test INV-250 (P12) li cerca qui. Gira anche in Node (script): nessun import di valori. Il nome del trainer è scritto
   per esteso perché crypto/ non importa ui/ (NOME_TRAINER di ui/testi.ts vale 'Stefano'). */
import type { CodiceErroreCifratura } from '../types.ts';

export type ContestoMessaggio = 'app-backup' | 'app-sito' | 'trainer' | 'script';

const CRYPTO_ASSENTE = 'Questo browser non può decifrare: apri IronHorse da https:// (non da un indirizzo locale) o aggiorna il browser.';
const PARAMETRI = 'File cifrato con parametri anomali: non lo apro.';
const DANNEGGIATO_APP = 'Il file cifrato è danneggiato o non è di IronHorse.';
const FUTURA_APP = 'Questo file arriva da una versione più nuova di IronHorse: aggiorna l\'app (chiudila e riaprila) e riprova.';
const VUOTA_APP = 'Scrivi la passphrase.';

/** Tabella di bp-5 §4.5. Le caselle «n/d» (combinazione che non può capitare) danno il testo dell'app. */
const TABELLA: Readonly<Record<CodiceErroreCifratura, Readonly<Record<ContestoMessaggio, string>>>> = {
  'crypto-assente': { 'app-backup': CRYPTO_ASSENTE, 'app-sito': CRYPTO_ASSENTE, trainer: CRYPTO_ASSENTE, script: CRYPTO_ASSENTE },
  'busta-non-valida': {
    'app-backup': DANNEGGIATO_APP, 'app-sito': DANNEGGIATO_APP,
    trainer: 'Lo storico pubblicato è danneggiato: avvisa Alessandro.',
    script: 'File cifrato non valido',
  },
  'versione-futura': {
    'app-backup': FUTURA_APP, 'app-sito': FUTURA_APP,
    trainer: 'Lo storico usa una versione più nuova dell\'app: ricarica la pagina.',
    script: 'Versione più nuova di questo script',
  },
  'parametri-fuori-limite': { 'app-backup': PARAMETRI, 'app-sito': PARAMETRI, trainer: PARAMETRI, script: PARAMETRI },
  'passphrase-vuota': {
    'app-backup': VUOTA_APP, 'app-sito': VUOTA_APP, trainer: VUOTA_APP,
    script: 'Manca la chiave: read -rs IRONHORSE_CHIAVE && export IRONHORSE_CHIAVE',
  },
  'passphrase-errata': {
    'app-backup': 'Passphrase sbagliata o file danneggiato.',
    'app-sito': 'Questa chiave non apre lo storico pubblicato. Usa il link più recente che hai mandato a Stefano.',
    trainer: 'Il link non apre lo storico: probabilmente Alessandro ha cambiato chiave. Chiedigli il link nuovo.',
    script: 'Chiave sbagliata o file danneggiato',
  },
  // decifrato ma non UTF-8: in pratica un file alterato con la chiave giusta, stesso testo del file danneggiato
  'testo-non-utf8': {
    'app-backup': DANNEGGIATO_APP, 'app-sito': DANNEGGIATO_APP,
    trainer: 'Lo storico pubblicato è danneggiato: avvisa Alessandro.',
    script: 'File cifrato non valido',
  },
};

export function messaggioCifratura(codice: CodiceErroreCifratura, contesto: ContestoMessaggio): string {
  return TABELLA[codice][contesto];
}
