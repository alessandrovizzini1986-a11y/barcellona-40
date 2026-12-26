/* Catalogo verbatim dei testi d'interfaccia (contratto §3.9, §5.5; inventario §24 e INV-249, bp-3 §15, bp-5 §6–§8).
   I testi prodotti dal dominio (toast della spunta e della chiusura, feste, testoProg, suggerimento) stanno nel dominio
   (D-07); i messaggi di cifratura di bp-5 §4.5 stanno SOLO in crypto/messaggi.ts (C-39).
   Segnaposto: {nome}. testo() li sostituisce; i testi della 1.0 con i numeri tengono il formato JS col punto (INV-047).
   Markup: SOLO le chiavi che finiscono in «Html» contengono tag (statici, verbatim dalla 1.0) e si inseriscono con
   grezzo(); tutte le altre sono testo semplice, da passare per esc() o textContent (test). */
import { annota } from '../errori/diagnostica.ts';

export const NOME_TRAINER = 'Stefano';

export const TESTI: Readonly<Record<string, string>> = {
  /* ── intestazione, saluto, luogo (INV-191, 212, 213, 217–219) ── */
  'intestazione.ciao': 'Ciao',
  'intestazione.trainer': 'Allenamenti di Ale',
  'intestazione.inCorso': '{min}′ in corso',
  'intestazione.settimana': 'Ultimi 7 giorni',
  'intestazione.aiuto': 'Tour guidato',                          // D-T5b: il «?» apre lo Spotlight Tour
  'saluto.notte': 'Notturno 🌙',
  'saluto.mattina': 'Buongiorno ☀️',
  'saluto.pomeriggio': 'Buon pomeriggio 💪',
  'saluto.sera': 'Buonasera 🌆',
  'luogo.etichetta': 'Rileva la palestra',
  'luogo.rileva': 'Rileva',
  'luogo.off': 'Posizione off',
  'luogo.senzaGps': 'Questo telefono non espone il GPS',
  'luogo.cerco': 'Cerco la posizione…',
  'luogo.trovato': 'Sei da {nome} ({d} m) 📍',
  'luogo.chiediNome': 'Nuovo posto: come si chiama questa palestra?',
  'luogo.nomePredefinito': 'Palestra',
  'luogo.salvato': '{nome} salvata: la riconosco da sola 📍',
  'luogo.senzaNome': 'Posizione presa, nessun nome salvato',
  'luogo.negato': 'Permesso posizione negato',
  'luogo.nonDisponibile': 'Posizione non disponibile',

  /* ── componenti (INV-223); «Come si fa» e «tocca per vedere…» sono per i bottoni-figura di P08/P09 (r.1972, r.2289) ── */
  'foglio.comeSiFa': 'Come si fa',
  'foglio.tocca': 'tocca per vedere come si fa',
  'foglio.partenza': 'Partenza',
  'foglio.arrivo': 'Arrivo',
  'foglio.occhio': 'Occhio a',
  'foglio.regola': '📈 Regola del trainer',
  'foglio.capito': 'Ho capito',
  'cavallo.grido': 'Vai cavallo!',
  'grafico.unaSessione': 'Una sola sessione: al prossimo allenamento parte la curva 📈',
  'grafico.vuoto': 'Nessun dato ancora per questo esercizio.',
  'grafico.etichetta': 'Progressione del carico',
  'grafico.suggerimentoCarico': 'Carico migliore per sessione · ',
  'grafico.suggerimentoRip': 'Ripetizioni migliori per sessione · ',
  'radar.etichetta': 'Equilibrio tra gruppi muscolari',
  'radar.debole': 'Il gruppo meno allenato è {nome}: se la scheda lo prevede, dagli una serie in più.',  // {nome}: <b> colorato, da grafici.ts
  'badge.daVerificare': 'da verificare',

  /* ── titoli di sezione e card fisse (INV-249) ── */
  'sezione.gruppi': 'Gruppi muscolari',
  'sezione.progressione': 'Progressione',
  'sezione.sessioni': 'Sessioni',
  'sezione.dati': 'Dati',
  'sezione.resoconto': 'Resoconto scheda',
  'card.dati': 'I dati stanno solo su questo telefono. Esporta ogni tanto: se il browser pulisce i dati del sito, il backup ti salva. «Ripristina dal sito» riprende le sessioni pubblicate (quelle che vede il trainer).',
  'card.condividiTitolo': 'Condividi col trainer',
  'card.condividi': 'Finito l\'allenamento, premi «Pubblica per ' + NOME_TRAINER + '» e mandami il file in chat: è cifrato, sul sito finisce solo così. ' + NOME_TRAINER + ' lo apre col suo link, in sola lettura. Il file non contiene le coordinate GPS: solo i nomi delle palestre.',
  'card.ripartiTitolo': 'Riparti da zero',
  'card.ripartiHtml': 'Hai fatto sessioni di prova? Puoi ripulire. <b>Prima di cancellare scarico sempre un backup</b>, così puoi tornare indietro reimportandolo.',  // r.978
  'card.azzera': '«Azzera lo storico» cancella le sessioni e tiene la scheda. «Azzera tutto» riporta anche la scheda a quella di partenza e dimentica le palestre salvate.',
  'card.telefonoNuovo': 'Telefono nuovo? Ripristina dal sito con il link di ' + NOME_TRAINER,

  /* ── avvio e salvataggio (inventario §24) ── */
  'avvio.copiaSicurezza': 'Ripristinato dalla copia di sicurezza',
  'avvio.ripresa': 'Riprendo l\'allenamento: {n} serie già salvate ✔',
  'salva.quota': 'Spazio esaurito: esporta un backup',
  'tutorial.fine': 'Pronto: buon allenamento 💪',

  /* ── allenamento (inventario §24, testi della UI) ── */
  'seduta.nessunaDaAnnullare': 'Nessuna sessione da annullare',
  'seduta.confermaAnnulla': 'Butto via la sessione in corso ({n} serie segnate)? Non finisce nello storico.',
  'seduta.annullata': 'Sessione annullata: niente è stato salvato',
  'seduta.nessunaAperta': 'Nessuna sessione aperta',
  'seduta.nessunaSerie': 'Nessuna serie spuntata: niente da salvare',
  'seduta.siParte': 'Si parte · {ora} ⏱️',
  'pt.si': '🧑‍🏫 Sessione segnata: seguito dal trainer',
  'pt.no': 'Sessione senza trainer',
  'rt.fatto': '{reps} RT in {m}\' {s}"',
  'plank.annullato': 'Plank annullato',
  'plank.via': 'Vai! {sec}" di tenuta',
  'plank.completato': 'Plank {sec}" completato',
  'plank.restano': ' · ne restano {n}',
  'plank.finito': ' · esercizio finito',
  'plank.oraLato': ' · ora {lato}',
  'timer.riscaldamento': 'Timer riscaldamento avviato',
  'timer.stretching': 'Timer stretching avviato',

  /* ── storico (inventario §24) ── */
  'storico.confermaElimina': 'Elimino questa sessione dallo storico?',
  'storico.eliminata': 'Sessione eliminata',

  /* ── dati: backup, import, azzeramenti (inventario §24, bp-5 §7) ── */
  'backup.esporta': '⬇️ Esporta backup',
  'backup.scaricato': 'Backup scaricato ✔',
  'backup.cifrato': '🔒 Cifrato (consigliato)',
  'backup.chiaro': '📄 In chiaro',
  'backup.usaMia': 'Usa una mia passphrase',
  'backup.salvata': 'L\'ho salvata: senza, il backup cifrato non si apre',
  'backup.avvisoChiaro': 'Il file non è protetto: chi lo apre legge sedute, note e nomi delle palestre',
  'backup.avvisoCoordinate': ' e le coordinate GPS di {n} palestre',
  'backup.tienilo': 'Tienilo per te, non mandarlo in chat.',
  'backup.mostra': 'Mostra',
  'backup.ricorda': 'Ricordarla su questo telefono?',
  'import.conferma': 'Sostituisco i dati attuali con il backup ({n} sessioni)?',
  'import.fatto': 'Backup importato ✔',
  'import.nonValido': 'File non valido: serve un backup di questa app',
  'azzera.confermaStorico': 'Cancello {n} sessioni salvate e riparto da zero?\n\nLa scheda resta com\'è. Scarico prima un backup.',
  'azzera.storicoFatto': 'Storico azzerato · backup scaricato',
  'azzera.confermaTutto': 'AZZERO TUTTO: sessioni, scheda e palestre salvate.\n\nScarico prima un backup. Procedo?',
  'azzera.ultimaConferma': 'Sicuro? Questa è l\'ultima conferma.',
  'azzera.tuttoFatto': 'Tutto azzerato · backup scaricato',

  /* ── condivisione col trainer (inventario §24, bp-5 §6) ── */
  'pubblica.bottone': '📤 Pubblica per ' + NOME_TRAINER,
  'link.bottone': '🔗 Link per ' + NOME_TRAINER,
  'anteprima.bottone': '👁 Anteprima',
  'comune.copia': 'Copia',   // foglio col link selezionabile (bp-5 §6.2) e passphrase generata (§7.1)
  'pubblica.nessunaSeduta': 'Nessuna sessione chiusa da condividere',
  'pubblica.cifro': 'Cifro lo storico…',
  'pubblica.riepilogo': '{sedute} sedute dal {dal} al {al} · {palestre} palestre, senza coordinate · cifrato per il link di ' + NOME_TRAINER,
  'pubblica.condividi': '📤 Condividi storico.enc.json',
  'pubblica.pronto': 'storico.enc.json pronto · mandalo in chat per pubblicarlo',
  'chiave.crea': 'Crea una chiave nuova',
  'chiave.incolla': 'Incolla il link che hai già mandato a ' + NOME_TRAINER,
  'chiave.incollaRipristino': 'Incolla il link che hai mandato a ' + NOME_TRAINER + ', o solo la chiave dopo #k=',
  'link.titolo': 'Alessandro Vizzini · report allenamenti',
  'link.testo': 'Ciao! Qui trovi i miei allenamenti sempre aggiornati: storico, target vs eseguito e report da salvare in PDF.',
  'link.copiato': 'Link copiato: mandalo a ' + NOME_TRAINER,
  'link.avviso': 'Chi ha questo link legge il tuo storico. Mandalo solo a ' + NOME_TRAINER + ', su WhatsApp o iMessage.',
  'ripristino.niente': 'Sul sito non c\'è niente in più di quello che hai già',
  'ripristino.fatto': 'Storico ripristinato dal sito: {n} {sedute} ✔',
  'ripristino.sessione': 'sessione',
  'ripristino.sessioni': 'sessioni',
  'ripristino.offline': 'Non riesco a leggere lo storico dal sito: sei online?',

  /* ── vista trainer (INV-189, bp-5 §6.3) ── */
  'trainer.banner': '🧑‍🏫 Vista trainer · sola lettura',
  'trainer.storico': 'Storico di Alessandro',
  'trainer.aggiornato': ' · aggiornato al {data} alle {ora}',
  'trainer.titolo': 'IronHorse · vista trainer',
  'trainer.mancaChiaveTitolo': 'Manca la chiave',
  'trainer.mancaChiave': 'Apri il link completo che ti ha mandato Alessandro (quello che finisce con #k=…).',
  'trainer.offline': 'Sei offline e non ho una copia dello storico: riprova con la rete.',
  'trainer.nonPubblicato': 'Nessuno storico pubblicato per ora.',
  'trainer.http': 'Il sito ha risposto {status}: riprova tra poco.',
  'trainer.contenutoSbagliato': 'Sul sito c\'è un file che non è per il trainer: avvisa Alessandro.',

  /* ── errori (bp-5 §8.2–§8.4) ── */
  'errore.globale': 'Qualcosa non ha funzionato. I dati salvati sono al sicuro. (Dettagli: Impostazioni → Diagnostica)',
  'errore.azione': 'Azione non riuscita: riprova.',
  'errore.vistaTitolo': 'Questa schermata non si è caricata',
  'errore.vista': 'I tuoi dati sono salvati. Puoi riprovare o scaricare un backup.',
  'errore.riprova': 'Riprova',
  'errore.dettagli': 'Dettagli tecnici',
  'errore.ricaricaApp': 'Ricarica l\'app',
  'errore.avvioTitolo': 'IronHorse non è partito',
  'errore.datiGrezzi': 'Scarica i dati grezzi',
  'errore.copiaDettagli': 'Copia dettagli',
  'diagnostica.offlineOff': 'Offline non attivo',   // Impostazioni → Diagnostica, se la registrazione del SW fallisce (bp-5 §8.5)
  'sentinella.titolo': 'IronHorse non riesce a partire',
  'sentinella.ricarica': 'Ricarica',
  'sentinella.scarica': 'Scarica i dati',

  /* ── cassetto, Focus Bar, mappa, dischi (bp-3 §15, §9.4, §10.5) ── */
  'cassetto.conferma': '✓ Conferma & Recupera · {recTxt}',
  'cassetto.confermaSuperset': '✓ Conferma · poi {partner}',
  'cassetto.confermaSemplice': '✓ Conferma',
  'cassetto.confermaFine': '✓ Conferma · fine allenamento',
  'cassetto.salva': '✓ Salva modifiche',
  'cassetto.salvaRT': '✓ Salva RT',
  'cassetto.assistito': 'Assistito',
  'cassetto.zavorra': 'Zavorra',
  'cassetto.maxAvviso': 'Serie MAX: scrivi quante ripetizioni hai fatto',
  'cassetto.maxUltima': ' (ultima volta {n})',
  'fb.seduta': 'In corso · {min}′ · {fatte}/{tot} serie',
  'fb.prossima': 'Prossima: {testoProssima}',
  'fb.recupero': 'Recupero · {label}',
  'fb.annuncioAvvio': 'Recupero, {durata}',
  'fb.annuncioFine': 'Recupero finito. Prossima: {testoProssima}',
  'mappa.titolo': 'Muscoli allenati',
  'mappa.finestra7': 'Ultimi 7 giorni',
  'mappa.finestra28': 'Media 4 settimane',
  'mappa.nota': 'Serie fatte negli ultimi 7 giorni. Muscolo principale = 1 serie, di supporto = ½. Fasce dagli studi sul volume settimanale (meno di 5, 5–9, 10 e oltre). Mappa indicativa: da verificare col trainer.',
  'mappa.esclusi': 'Non conteggiati: {nomi} (serie libere)',
  'mappa.vuota': 'Nessuna serie negli ultimi 7 giorni.',
  'dischi.titolo': 'Dischi · {esercizio}',
  'dischi.perLato': 'Il trainer scrive i kg per lato: contano solo i dischi. La slitta non si conta.',
  'dischi.totale': 'Il peso comprende il bilanciere da 20 kg.',
  'dischi.impossibile': 'Con i tuoi dischi {kg} non si fa.',
  'dischi.usa': 'Usa questo peso',
  'dischi.inventarioNota': 'Conta i dischi singoli: 4 = 2 per lato.',
  'dischi.bilancierePesante': 'Il bilanciere da solo pesa già {base} kg',

  /* ── chiavi nuove della revisione 2 (contratto §5.5) ── */
  'contesto.daSeduta': '{scheda} · settimana {n} · seduta in corso',
  'schermo.limite': 'Se blocchi il telefono, a fine recupero non ti avviso: te lo dico quando torni.',
  'azione.occupato': 'Un attimo: sto finendo di salvare.',
  'salva.fallito': 'Non sono riuscito a salvare: nulla è cambiato. Riprova o esporta un backup.',
  'condividi.android': 'Su Android il file finisce in Download: allegalo a mano su WhatsApp.',
  // app Android: il file è nei Download e si apre il foglio di condivisione; oppure solo il foglio, e allora non si promette nulla
  'file.salvato': 'Salvato in Download ✔',
  'file.scegli': 'Scegli dove mandarlo',
  'azzera.copia': 'Prima scarico un backup; una copia resta comunque in Copie di sicurezza.',
  'browser.vecchio': 'Questo browser è troppo vecchio per IronHorse 2: serve iOS 16.4 o Chrome 111.',
};

/** Il testo della chiave con i segnaposto {nome} sostituiti; i segnaposto senza valore restano com'erano.
 *  Chiave sconosciuta: un errore di programmazione, annotato; si mostra la chiave invece di rompere la vista. */
export function testo(chiave: string, param?: Readonly<Record<string, string | number>>): string {
  const t = TESTI[chiave];
  if (t === undefined) {
    annota('avviso', 'testi', 'chiave sconosciuta: ' + chiave);
    return chiave;
  }
  if (!param) return t;
  return t.replace(/\{(\w+)\}/g, (tutto, nome: string) => {
    const v = param[nome];
    return v === undefined ? tutto : String(v);
  });
}
