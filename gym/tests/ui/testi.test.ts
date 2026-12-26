// Catalogo dei testi (contratto §3.9, §5.5; INV-249): chiavi nuove verbatim, bp-3 §15, niente messaggi di cifratura.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOME_TRAINER, TESTI, testo } from '../../src/ui/testi.ts';

describe('testi.ts', () => {
  it('chiavi nuove della revisione 2, testo verbatim (§5.5)', () => {
    expect(TESTI['contesto.daSeduta']).toBe('{scheda} · settimana {n} · seduta in corso');
    expect(TESTI['schermo.limite']).toBe('Se blocchi il telefono, a fine recupero non ti avviso: te lo dico quando torni.');
    expect(TESTI['azione.occupato']).toBe('Un attimo: sto finendo di salvare.');
    expect(TESTI['salva.fallito']).toBe('Non sono riuscito a salvare: nulla è cambiato. Riprova o esporta un backup.');
    expect(TESTI['condividi.android']).toBe('Su Android il file finisce in Download: allegalo a mano su WhatsApp.');
    expect(TESTI['azzera.copia']).toBe('Prima scarico un backup; una copia resta comunque in Copie di sicurezza.');
    expect(TESTI['browser.vecchio']).toBe('Questo browser è troppo vecchio per IronHorse 2: serve iOS 16.4 o Chrome 111.');
  });

  it('testi di bp-3 §15', () => {
    expect(TESTI['cassetto.conferma']).toBe('✓ Conferma & Recupera · {recTxt}');
    expect(TESTI['cassetto.confermaSuperset']).toBe('✓ Conferma · poi {partner}');
    expect(TESTI['fb.seduta']).toBe('In corso · {min}′ · {fatte}/{tot} serie');
    expect(TESTI['mappa.esclusi']).toBe('Non conteggiati: {nomi} (serie libere)');
    expect(TESTI['dischi.impossibile']).toBe('Con i tuoi dischi {kg} non si fa.');
    expect(TESTI['badge.daVerificare']).toBe('da verificare');
  });

  it('testi della 1.0 (inventario §24, INV-249) e nome del trainer in una sola costante', () => {
    expect(NOME_TRAINER).toBe('Stefano');
    expect(TESTI['luogo.trovato']).toBe('Sei da {nome} ({d} m) 📍');
    expect(TESTI['azzera.confermaStorico']).toBe('Cancello {n} sessioni salvate e riparto da zero?\n\nLa scheda resta com\'è. Scarico prima un backup.');
    expect(TESTI['avvio.ripresa']).toBe('Riprendo l\'allenamento: {n} serie già salvate ✔');
    expect(TESTI['sezione.gruppi']).toBe('Gruppi muscolari');
    expect(TESTI['sezione.progressione']).toBe('Progressione');
    expect(TESTI['sezione.sessioni']).toBe('Sessioni');
    expect(TESTI['sezione.dati']).toBe('Dati');
    expect(TESTI['sezione.resoconto']).toBe('Resoconto scheda');
    expect(TESTI['card.dati']).toBe('I dati stanno solo su questo telefono. Esporta ogni tanto: se il browser pulisce i dati del sito, il backup ti salva. «Ripristina dal sito» riprende le sessioni pubblicate (quelle che vede il trainer).');
    expect(TESTI['card.condividiTitolo']).toBe('Condividi col trainer');
    expect(TESTI['card.ripartiTitolo']).toBe('Riparti da zero');
    expect(TESTI['card.azzera']).toBe('«Azzera lo storico» cancella le sessioni e tiene la scheda. «Azzera tutto» riporta anche la scheda a quella di partenza e dimentica le palestre salvate.');
  });

  it('testi cambiati da bp-5 §6.1–§6.4 al posto di quelli della 1.0 (r.968, r.974, r.1816; C-29)', () => {
    expect(TESTI['card.condividi']).toBe('Finito l\'allenamento, premi «Pubblica per Stefano» e mandami il file in chat: è cifrato, sul sito finisce solo così. Stefano lo apre col suo link, in sola lettura. Il file non contiene le coordinate GPS: solo i nomi delle palestre.');
    expect(TESTI['link.copiato']).toBe('Link copiato: mandalo a Stefano');
    expect(TESTI['card.telefonoNuovo']).toBe('Telefono nuovo? Ripristina dal sito con il link di Stefano');
  });

  it('ogni testo ereditato è nella 1.0 verbatim, a meno dei segnaposto (INV-249); le eccezioni sono solo i testi nuovi dichiarati', () => {
    const v1 = readFileSync(new URL('../oracolo-v1/index.html', import.meta.url), 'utf8');
    const NUOVI = new Set([
      'plank.oraLato',                            // side plank a lati alternati (richiesta del 04/12)
      // contratto §5.5
      'contesto.daSeduta', 'schermo.limite', 'azione.occupato', 'salva.fallito', 'condividi.android', 'azzera.copia', 'browser.vecchio',
      // bp-3 §15
      'cassetto.conferma', 'cassetto.confermaSuperset', 'cassetto.confermaSemplice', 'cassetto.confermaFine', 'cassetto.salva',
      'cassetto.salvaRT', 'cassetto.assistito', 'cassetto.zavorra', 'fb.seduta', 'fb.prossima', 'fb.recupero', 'fb.annuncioAvvio',
      'fb.annuncioFine', 'mappa.titolo', 'mappa.finestra28', 'mappa.nota', 'mappa.esclusi', 'mappa.vuota', 'dischi.titolo',
      'dischi.perLato', 'dischi.totale', 'dischi.impossibile', 'dischi.usa', 'dischi.inventarioNota', 'dischi.bilancierePesante',
      'badge.daVerificare',
      // bp-5 §6.1, §6.2, §6.4 (C-29): pubblicazione cifrata, link e ripristino col nome del trainer
      'card.condividi', 'card.telefonoNuovo', 'pubblica.bottone', 'link.bottone', 'pubblica.cifro', 'pubblica.riepilogo',
      'pubblica.condividi', 'pubblica.pronto', 'chiave.crea', 'chiave.incolla', 'chiave.incollaRipristino', 'link.copiato', 'link.avviso',
      'comune.copia',
      // bp-5 §6.3: vista trainer con la busta cifrata
      'trainer.mancaChiaveTitolo', 'trainer.mancaChiave', 'trainer.offline', 'trainer.http', 'trainer.contenutoSbagliato',
      // bp-5 §7: backup cifrati
      'backup.cifrato', 'backup.chiaro', 'backup.usaMia', 'backup.salvata', 'backup.avvisoChiaro', 'backup.avvisoCoordinate',
      'backup.tienilo', 'backup.mostra', 'backup.ricorda',
      // bp-5 §8.2–§8.5: errori, diagnostica, sentinella
      'errore.globale', 'errore.azione', 'errore.vistaTitolo', 'errore.vista', 'errore.riprova', 'errore.dettagli', 'errore.ricaricaApp',
      'errore.avvioTitolo', 'errore.datiGrezzi', 'errore.copiaDettagli', 'diagnostica.offlineOff', 'sentinella.titolo',
      'sentinella.ricarica', 'sentinella.scarica',
      // D-T5b: «Tour guidato», il nome del «?» che apre lo Spotlight Tour
      'intestazione.aiuto',
      // app Android: dopo la consegna di un file (Download e poi condivisione, o solo condivisione)
      'file.salvato', 'file.scegli',
    ]);
    // I pezzi tra i segnaposto, nell'ordine e vicini; nella 1.0 possono stare in stringhe JS (\' e \n scritti così).
    // Agli estremi il testo deve toccare un apice o un tag (uno spazio iniziale è tollerato): un testo accorciato,
    // come «Gruppi» al posto di «Gruppi muscolari», non si trova.
    const re = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const forme = (p: string) => '(?:' + re(p) + '|' + re(p.replace(/'/g, '\\\'').replace(/\n/g, '\\n')) + ')';
    const nellaV1 = (t: string) => {
      const pezzi = t.split(/\{\w+\}/);
      const corpo = pezzi.map((p) => (p ? forme(p) : '')).join('[\\s\\S]{1,120}?');
      return new RegExp((pezzi[0] ? '[\'"`>] ?' : '') + corpo + (pezzi.at(-1) ? '[\'"`<]' : '')).test(v1);
    };
    for (const k of NUOVI) expect(TESTI[k], k).toBeDefined();
    for (const [k, t] of Object.entries(TESTI)) if (!NUOVI.has(k)) expect(nellaV1(t), k).toBe(true);
  });

  it('etichette dei flussi di P06 (bp-5 §6.1, §6.2, §7.1, §8.5)', () => {
    expect(TESTI['pubblica.bottone']).toBe('📤 Pubblica per Stefano');
    expect(TESTI['link.bottone']).toBe('🔗 Link per Stefano');
    expect(TESTI['anteprima.bottone']).toBe('👁 Anteprima');
    expect(TESTI['comune.copia']).toBe('Copia');
    expect(TESTI['diagnostica.offlineOff']).toBe('Offline non attivo');
  });

  it('markup solo nelle chiavi «…Html»: «Riparti da zero» col grassetto della 1.0, verbatim (INV-249, r.978)', () => {
    const v1 = readFileSync(new URL('../oracolo-v1/index.html', import.meta.url), 'utf8');
    const conMarkup = Object.keys(TESTI).filter((k) => /[<>]/.test(TESTI[k]!));
    expect(conMarkup).toEqual(Object.keys(TESTI).filter((k) => k.endsWith('Html')));
    expect(TESTI['card.ripartiHtml']).toContain('<b>Prima di cancellare scarico sempre un backup</b>');
    expect(v1).toContain('<p class="muted" style="margin:8px 0 12px">' + TESTI['card.ripartiHtml'] + '</p>');
  });

  it('C-39: nessun messaggio di cifratura di bp-5 §4.5 (stanno in crypto/messaggi.ts)', () => {
    const CIFRATURA = ['Questo browser non può decifrare', 'Il file cifrato è danneggiato', 'versione più nuova di IronHorse',
      'parametri anomali', 'Scrivi la passphrase', 'Passphrase sbagliata', 'Questa chiave non apre lo storico',
      'Il link non apre lo storico', 'Lo storico pubblicato è danneggiato', 'Lo storico usa una versione più nuova'];
    for (const t of Object.values(TESTI)) for (const c of CIFRATURA) expect(t).not.toContain(c);
  });

  it('testo() sostituisce i segnaposto e lascia quelli senza valore', () => {
    expect(testo('luogo.trovato', { nome: 'Palestra Uno', d: 42 })).toBe('Sei da Palestra Uno (42 m) 📍');
    expect(testo('contesto.daSeduta', { scheda: 'Scheda 2' })).toBe('Scheda 2 · settimana {n} · seduta in corso');
    expect(testo('azione.occupato')).toBe('Un attimo: sto finendo di salvare.');
  });

  it('chiave sconosciuta: la chiave stessa, senza lanciare', () => {
    expect(testo('non.esiste')).toBe('non.esiste');
  });

  it('nessun testo vuoto', () => {
    for (const [k, t] of Object.entries(TESTI)) expect(t.length, k).toBeGreaterThan(0);
  });
});
