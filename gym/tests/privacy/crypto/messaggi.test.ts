// Messaggi di cifratura (bp-5 §4.5, C-39): tabella verbatim, unica fonte (ui/testi.ts non li ripete).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { messaggioCifratura } from '../../../src/crypto/messaggi.ts';
import type { CodiceErroreCifratura } from '../../../src/types.ts';

const CODICI: readonly CodiceErroreCifratura[] = ['crypto-assente', 'busta-non-valida', 'versione-futura', 'parametri-fuori-limite',
  'passphrase-vuota', 'passphrase-errata', 'testo-non-utf8'];

describe('messaggioCifratura', () => {
  it('le caselle di bp-5 §4.5, alla lettera', () => {
    expect(messaggioCifratura('crypto-assente', 'app-backup')).toBe('Questo browser non può decifrare: apri IronHorse da https:// (non da un indirizzo locale) o aggiorna il browser.');
    expect(messaggioCifratura('crypto-assente', 'trainer')).toBe(messaggioCifratura('crypto-assente', 'app-sito'));
    expect(messaggioCifratura('busta-non-valida', 'app-backup')).toBe('Il file cifrato è danneggiato o non è di IronHorse.');
    expect(messaggioCifratura('busta-non-valida', 'trainer')).toBe('Lo storico pubblicato è danneggiato: avvisa Alessandro.');
    expect(messaggioCifratura('busta-non-valida', 'script')).toMatch(/^File cifrato non valido/);
    expect(messaggioCifratura('versione-futura', 'app-sito')).toBe('Questo file arriva da una versione più nuova di IronHorse: aggiorna l\'app (chiudila e riaprila) e riprova.');
    expect(messaggioCifratura('versione-futura', 'trainer')).toBe('Lo storico usa una versione più nuova dell\'app: ricarica la pagina.');
    expect(messaggioCifratura('versione-futura', 'script')).toBe('Versione più nuova di questo script');
    for (const c of ['app-backup', 'app-sito', 'trainer', 'script'] as const) {
      expect(messaggioCifratura('parametri-fuori-limite', c)).toBe('File cifrato con parametri anomali: non lo apro.');
    }
    expect(messaggioCifratura('passphrase-vuota', 'app-backup')).toBe('Scrivi la passphrase.');
    expect(messaggioCifratura('passphrase-vuota', 'script')).toMatch(/^Manca la chiave/);
    expect(messaggioCifratura('passphrase-errata', 'app-backup')).toBe('Passphrase sbagliata o file danneggiato.');
    expect(messaggioCifratura('passphrase-errata', 'app-sito')).toBe('Questa chiave non apre lo storico pubblicato. Usa il link più recente che hai mandato a Stefano.');
    expect(messaggioCifratura('passphrase-errata', 'trainer')).toBe('Il link non apre lo storico: probabilmente Alessandro ha cambiato chiave. Chiedigli il link nuovo.');
    expect(messaggioCifratura('passphrase-errata', 'script')).toBe('Chiave sbagliata o file danneggiato');
  });

  it('ogni codice ha un testo per ogni contesto', () => {
    for (const c of CODICI) for (const x of ['app-backup', 'app-sito', 'trainer', 'script'] as const) expect(messaggioCifratura(c, x)).not.toBe('');
  });

  it('C-39: ui/testi.ts non ripete i messaggi di cifratura', () => {
    const testi = readFileSync(new URL('../../../src/ui/testi.ts', import.meta.url), 'utf8');
    for (const c of CODICI) for (const x of ['app-backup', 'app-sito', 'trainer'] as const) {
      expect(testi.includes(messaggioCifratura(c, x)), c + '/' + x).toBe(false);
    }
  });
});
