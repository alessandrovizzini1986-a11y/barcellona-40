// Sezione Dati (contratto §3.8, §5.3; C-03, C-07, C-29, C-30, C-34, C-43, C-44, C-45; bp-5 §5) con un archivio vero
// su fake-indexeddb e Servizi finti. Dati solo sintetici.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogo } from '../../../src/catalogo/catalogo.ts';
import { decifra } from '../../../src/crypto/busta.ts';
import { creaDepositoSegreti } from '../../../src/crypto/segreti.ts';
import { azioneProtetta, proteggiVista } from '../../../src/errori/confine.ts';
import { azzeraDiagnostica } from '../../../src/errori/diagnostica.ts';
import { creaStatoUi } from '../../../src/ui/stato-ui.ts';
import { foglioPrimoAvvio } from '../../../src/ui/dati/fogli.ts';
import { creaSezioneDati } from '../../../src/ui/dati/sezione.ts';
import type { Archivio, BustaCifrataV1, Contesto, DepositoSegreti, EsitoFile, Servizi, Stato } from '../../../src/types.ts';
import { stato } from '../../fabbrica/sintetico.ts';
import { ADESSO, ambiente, apri } from '../../persistenza/fabbrica.ts';
import { CHIAVE, archivioV4, busta, fetchFinto, json, statoMisto } from '../condivisione/aiuti.ts';

type Esito = EsitoFile;

interface Banco {
  s: Servizi; host: HTMLElement; archivio: Archivio; segreti: DepositoSegreti;
  salvaFile: ReturnType<typeof vi.fn<(n: string, b: Blob, t: string) => Promise<Esito>>>;
  toast: ReturnType<typeof vi.fn<(t: string, st?: string) => void>>;
  conferma: ReturnType<typeof vi.fn<(t: string) => boolean>>;
  vibra: ReturnType<typeof vi.fn>;
  /** router.invalida: i test che vogliono il ridisegno vero ci mettono b.disegna(). */
  invalida: ReturnType<typeof vi.fn<(m: string) => void>>;
  errori: unknown[];
  sezione: ReturnType<typeof creaSezioneDati>;
  disegna(): void;
}

async function banco(o: { stato?: Stato; chiave?: string; modo?: 'proprietario' | 'trainer'; esito?: Esito } = {}): Promise<Banco> {
  const { archivio } = await apri(ambiente());
  if (o.stato) await archivio.sostituisci(o.stato, 'import');
  const segreti = creaDepositoSegreti(archivio.kv);
  if (o.chiave) await segreti.scrivi({ chiaveTrainer: o.chiave, chiaveTrainerIl: 1 });
  const errori: unknown[] = [];
  const salvaFile = vi.fn<(n: string, b: Blob, t: string) => Promise<Esito>>(() => Promise.resolve(o.esito ?? 'scaricato'));
  const toast = vi.fn<(t: string, st?: string) => void>();
  const conferma = vi.fn<(t: string) => boolean>(() => true);
  const vibra = vi.fn(() => true);
  const invalida = vi.fn<(m: string) => void>();
  const s = {
    modo: o.modo ?? 'proprietario', cat: catalogo, archivio, segreti, ui: creaStatoUi(o.modo ?? 'proprietario', 'storico'),
    contesto: () => ({ scheda: { id: 2 } }) as unknown as Contesto,
    aptica: { tipo: 'nessuna', vibra }, motore: { ferma: vi.fn() }, router: { invalida },
    toast, conferma, salvaFile, adesso: () => ADESSO,
    esegui: (_n: string, fn: () => void | Promise<void>) => {
      try {
        const r = fn();
        if (r) r.catch((e: unknown) => { errori.push(e); });
      } catch (e) {
        errori.push(e);
      }
    },
  } as unknown as Servizi;
  document.body.innerHTML = '<div id="datiHost"></div><div id="sheetHost"></div>';
  const host = document.getElementById('datiHost') as HTMLElement;
  const sezione = creaSezioneDati(s, { versioneApp: () => Promise.resolve('ab12cd34ef56'), installazione: 'nessuno', rapporto: null, idb: null, storage: null });
  return { s, host, archivio, segreti, salvaFile, toast, conferma, vibra, invalida, errori, sezione, disegna: () => { sezione.disegna(host); } };
}

const tocca = (sel: string): void => {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el) throw new Error('manca ' + sel);
  el.click();
};
const foglio = (): HTMLElement | null => document.querySelector('#sheetHost .sheet');
const elemento = <T extends HTMLElement = HTMLElement>(sel: string): T => {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error('manca ' + sel);
  return el;
};
const PASS_BACKUP = 'PassphraseBackupProva1';
const NON_CHIAVE = 'Non trovo la chiave: incolla il link completo che finisce con #k=…, o solo i 22 caratteri dopo #k=.';

beforeEach(() => { azzeraDiagnostica(); });
afterEach(() => {
  vi.unstubAllGlobals();
  delete (navigator as unknown as Record<string, unknown>).userActivation;
});

describe('disegno (C-30, §5.3)', () => {
  it('tutti gli ID stabili; il disegno non scrive nulla (modifica, sostituisci, aggiornaMeta, segreti, snapshot)', async () => {
    const b = await banco({ stato: statoMisto(), chiave: CHIAVE });
    const spie = [vi.spyOn(b.archivio, 'modifica'), vi.spyOn(b.archivio, 'sostituisci'), vi.spyOn(b.archivio, 'aggiornaMeta'),
      vi.spyOn(b.archivio, 'creaSnapshot'), vi.spyOn(b.segreti, 'scrivi')];
    b.disegna();
    b.disegna();
    for (const id of ['btnExport', 'btnImport', 'fileImport', 'btnRestore', 'btnPubblica', 'btnLinkPT', 'btnAnteprima', 'btnWipeSess',
      'btnWipeAll', 'btnCopie', 'btnDiagnostica', 'versioneApp']) {
      expect(document.querySelectorAll('#' + id), id).toHaveLength(1);
    }
    expect(document.querySelector('#btnExportPT')).toBeNull();
    expect(document.querySelector('#fileImport')?.getAttribute('accept')).toBe('application/json,.json');
    await vi.waitFor(() => { expect(document.querySelector('#versioneApp')?.textContent).toBe('Versione app: ab12cd34ef56'); });
    await vi.waitFor(() => { expect(document.querySelector<HTMLAnchorElement>('#btnAnteprima')?.href).toContain('trainer.html#k=' + CHIAVE); });
    expect(document.querySelector<HTMLAnchorElement>('#btnAnteprima')?.rel).toBe('noopener noreferrer');
    expect(document.querySelector('[data-parte="chiave-testo"]')?.textContent).toBe('Prov…yzQ');
    for (const sp of spie) expect(sp).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="telefono-nuovo"]')).toBeNull();
    expect(b.host.textContent).toContain('Il file non contiene le coordinate GPS: solo i nomi delle palestre.');
    expect(b.host.querySelector('.danger-zone b')?.textContent).toBe('Prima di cancellare scarico sempre un backup');
  });

  it('C-29: con zero sedute chiuse la card «Telefono nuovo?» c\'è anche senza chiave salvata', async () => {
    const b = await banco();
    b.disegna();
    const card = document.querySelector('[data-testid="telefono-nuovo"]');
    expect(card?.textContent).toContain('Telefono nuovo? Ripristina dal sito con il link di Stefano');
    expect(card?.querySelector('[data-a="ripristina"]')).not.toBeNull();
  });

  it('vista trainer: la sezione non si monta', async () => {
    const b = await banco({ modo: 'trainer', stato: statoMisto() });
    b.host.innerHTML = '<p>vecchio</p>';
    b.disegna();
    expect(b.host.innerHTML).toBe('');
  });
});

describe('«Pubblica per Stefano» (C-45, C-34)', () => {
  const datiSheet = (): string => foglio()?.textContent ?? '';

  it('senza userActivation mostra SEMPRE il bottone di consegna; il tocco consegna storico.enc.json', async () => {
    const b = await banco({ stato: statoMisto(), chiave: CHIAVE });
    b.disegna();
    tocca('#btnPubblica');
    await vi.waitFor(() => { expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(false); }, { timeout: 5000 });
    expect(document.querySelector('#sheetHost [data-a="consegna"]')?.textContent).toBe('📤 Condividi storico.enc.json');
    expect(datiSheet()).toContain('3 sedute dal 03/11/26 al 10/11/26 · 2 palestre, senza coordinate · cifrato per il link di Stefano');
    expect(b.salvaFile).not.toHaveBeenCalled();
    tocca('#sheetHost [data-a="consegna"]');
    await vi.waitFor(() => { expect(b.salvaFile).toHaveBeenCalledTimes(1); });
    const [nome, blob, tipo] = b.salvaFile.mock.calls[0] ?? [];
    expect([nome, tipo]).toEqual(['storico.enc.json', 'application/json']);
    const testo = await decifra(JSON.parse(await (blob as Blob).text()) as BustaCifrataV1, CHIAVE);
    expect((JSON.parse(testo) as { sessioni: unknown[] }).sessioni).toHaveLength(3);
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('storico.enc.json pronto · mandalo in chat per pubblicarlo', 'good'); });
    expect(b.vibra).toHaveBeenCalledWith('serie', 'tocco');
    // non Android: niente riga del Download
    expect(document.querySelector<HTMLElement>('#sheetHost [data-parte="android"]')?.hidden).toBe(true);
  }, 20_000);

  it('con l\'attivazione ancora valida consegna subito; su Android «scaricato» mostra la riga condividi.android', async () => {
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: true } });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/131');
    const b = await banco({ stato: statoMisto(), chiave: CHIAVE });
    b.disegna();
    tocca('#btnPubblica');
    await vi.waitFor(() => { expect(b.salvaFile).toHaveBeenCalledTimes(1); }, { timeout: 5000 });
    await vi.waitFor(() => { expect(document.querySelector<HTMLElement>('#sheetHost [data-parte="android"]')?.hidden).toBe(false); });
    // consegnato subito: il riepilogo non è passato invisibile, resta accanto a «✔ Fatto» (bp-5 §6.1 punto 3)
    expect(document.querySelector('#sheetHost [data-parte="stato"]')?.textContent)
      .toBe('✔ Fatto · 3 sedute dal 03/11/26 al 10/11/26 · 2 palestre, senza coordinate · cifrato per il link di Stefano');
    expect(document.querySelector('#sheetHost [data-parte="android"]')?.textContent).toBe('Su Android il file finisce in Download: allegalo a mano su WhatsApp.');
  }, 20_000);

  it('«annullato» → nessun toast, il bottone resta', async () => {
    const b = await banco({ stato: statoMisto(), chiave: CHIAVE, esito: 'annullato' });
    b.disegna();
    tocca('#btnPubblica');
    await vi.waitFor(() => { expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(false); }, { timeout: 5000 });
    tocca('#sheetHost [data-a="consegna"]');
    await vi.waitFor(() => { expect(b.salvaFile).toHaveBeenCalledTimes(1); });
    await new Promise((r) => setTimeout(r, 0));
    expect(b.toast).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(false);
  }, 20_000);

  it('doppio tocco → una sola cifratura', async () => {
    const b = await banco({ stato: statoMisto(), chiave: CHIAVE });
    const deriva = vi.spyOn(globalThis.crypto.subtle, 'deriveKey');
    b.disegna();
    tocca('#btnPubblica');
    tocca('#btnPubblica');
    await vi.waitFor(() => { expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(false); }, { timeout: 5000 });
    expect(deriva).toHaveBeenCalledTimes(2);                     // cifra + verifica di ritorno, una volta sola
  }, 20_000);

  it('senza chiave: foglio «Crea una chiave nuova / Incolla il link»; crea → chiave salvata nei segreti', async () => {
    const b = await banco({ stato: statoMisto() });
    b.disegna();
    tocca('#btnPubblica');
    await vi.waitFor(() => { expect(document.querySelector('#sheetHost [data-a="chiave-crea"]')).not.toBeNull(); });
    expect(datiSheet()).toContain('Incolla il link che hai già mandato a Stefano');
    tocca('#sheetHost [data-a="chiave-crea"]');
    await vi.waitFor(async () => { expect((await b.segreti.leggi()).chiaveTrainer).toMatch(/^[A-Za-z0-9]{22}$/); });
    await vi.waitFor(() => { expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(false); }, { timeout: 5000 });
  }, 20_000);

  it('incolla: un testo che non rispetta RE_CHIAVE non diventa la chiave che cifra l\'archivio pubblico', async () => {
    const b = await banco({ stato: statoMisto() });
    b.disegna();
    tocca('#btnPubblica');
    await vi.waitFor(() => { expect(document.querySelector('#sheetHost [data-campo="chiave"]')).not.toBeNull(); });
    const campo = elemento<HTMLInputElement>('#sheetHost [data-campo="chiave"]');
    for (const t of ['ciao', 'Ciao! Qui trovi i miei allenamenti sempre aggiornati', 'https://esempio.test/gym/trainer.html#k=Ab3dEf']) {
      campo.value = t;
      tocca('#sheetHost [data-a="chiave-usa"]');
      expect(elemento('#sheetHost .dati-errore').hidden, t).toBe(false);
      expect(elemento('#sheetHost .dati-errore').textContent).toBe(NON_CHIAVE);
    }
    await new Promise((r) => setTimeout(r, 0));
    expect((await b.segreti.leggi()).chiaveTrainer).toBeNull();
    expect(document.querySelector('#sheetHost [data-a="consegna"]')).toBeNull();
    // il link completo (anche con spazi intorno) passa
    campo.value = '  https://esempio.test/gym/trainer.html#k=' + CHIAVE + '\n';
    tocca('#sheetHost [data-a="chiave-usa"]');
    await vi.waitFor(async () => { expect((await b.segreti.leggi()).chiaveTrainer).toBe(CHIAVE); });
    await vi.waitFor(() => { expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(false); }, { timeout: 5000 });
  }, 20_000);

  it.each(['#btnLinkPT', '#btnAnteprima'])('incolla da %s: «ciao» → errore nel foglio, nessuna chiave salvata', async (sel) => {
    const b = await banco({ stato: statoMisto() });
    const scrivi = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    b.disegna();
    tocca(sel);
    await vi.waitFor(() => { expect(document.querySelector('#sheetHost [data-campo="chiave"]')).not.toBeNull(); });
    elemento<HTMLInputElement>('#sheetHost [data-campo="chiave"]').value = 'ciao';
    tocca('#sheetHost [data-a="chiave-usa"]');
    expect(elemento('#sheetHost .dati-errore').textContent).toBe(NON_CHIAVE);
    await new Promise((r) => setTimeout(r, 0));
    expect((await b.segreti.leggi()).chiaveTrainer).toBeNull();
    expect(scrivi).not.toHaveBeenCalled();
  });

  it('nessuna seduta chiusa: toast warn verbatim r.1799, nessun foglio né chiave chiesta', async () => {
    const b = await banco({ stato: stato([]) });
    b.disegna();
    tocca('#btnPubblica');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Nessuna sessione chiusa da condividere', 'warn'); });
    expect(foglio()).toBeNull();
  });
});

describe('export cifrato: consegna in due tempi (C-45)', () => {
  const avvia = async (b: Banco): Promise<void> => {
    await b.segreti.scrivi({ passBackup: PASS_BACKUP, passBackupIl: 1, passBackupSalvata: true });
    b.disegna();
    tocca('#btnExport');
    tocca('#sheetHost [data-a="backup-cifrato"]');
  };

  it('senza userActivation, dopo PBKDF2 compare «💾 Salva …» e salvaFile parte solo al tocco', async () => {
    const b = await banco({ stato: statoMisto() });
    await avvia(b);
    await vi.waitFor(() => { expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(false); }, { timeout: 10_000 });
    expect(elemento('#sheetHost [data-a="consegna"]').textContent).toBe('💾 Salva ironhorse-backup-2026-11-25.cifrato.json');
    expect(b.salvaFile).not.toHaveBeenCalled();
    tocca('#sheetHost [data-a="consegna"]');
    await vi.waitFor(() => { expect(b.salvaFile).toHaveBeenCalledTimes(1); });
    const [nome, blob, tipo] = b.salvaFile.mock.calls[0] ?? [];
    expect([nome, tipo]).toEqual(['ironhorse-backup-2026-11-25.cifrato.json', 'application/json']);
    const testo = await decifra(JSON.parse(await (blob as Blob).text()) as BustaCifrataV1, PASS_BACKUP);
    expect((JSON.parse(testo) as { formato: string; sessioni: unknown[] })).toMatchObject({ formato: 'ironhorse-backup' });
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Backup scaricato ✔', 'good'); });
    await vi.waitFor(() => { expect(b.archivio.meta.ultimoExportIl).toBe(ADESSO); });
  }, 30_000);

  it('con l\'attivazione ancora valida dopo PBKDF2 salvaFile parte subito, senza bottone', async () => {
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: true } });
    const b = await banco({ stato: statoMisto() });
    await avvia(b);
    await vi.waitFor(() => { expect(b.salvaFile).toHaveBeenCalledTimes(1); }, { timeout: 10_000 });
    expect(b.salvaFile.mock.calls[0]?.[0]).toBe('ironhorse-backup-2026-11-25.cifrato.json');
    expect(document.querySelector<HTMLElement>('#sheetHost [data-a="consegna"]')?.hidden).toBe(true);
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Backup scaricato ✔', 'good'); });
  }, 30_000);
});

describe('Impostazioni → Trainer (bp-5 §5)', () => {
  it('chiave mascherata, «Mostra» la alterna con quella in chiaro, «Copia link» copia il link per Stefano', async () => {
    const b = await banco({ chiave: CHIAVE });
    const scrivi = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    b.disegna();
    await vi.waitFor(() => { expect(elemento('[data-parte="chiave"]').hidden).toBe(false); });
    const testoChiave = (): string | null => elemento('[data-parte="chiave-testo"]').textContent;
    expect(testoChiave()).toBe('Prov…yzQ');
    expect(elemento('[data-a="chiave-mostra"]').textContent).toBe('Mostra');
    tocca('[data-a="chiave-mostra"]');
    expect(testoChiave()).toBe(CHIAVE);
    expect(elemento('[data-a="chiave-mostra"]').textContent).toBe('Nascondi');
    tocca('[data-a="chiave-mostra"]');
    expect(testoChiave()).toBe('Prov…yzQ');
    tocca('[data-a="chiave-copia"]');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Copiato ✔', 'good'); });
    expect(scrivi.mock.calls[0]?.[0]).toMatch(/\/trainer\.html#k=ProvaIronHorse2026xyzQ$/);
    expect(b.errori).toEqual([]);
  });
});

describe('recupero da una copia vecchia (bp-1 §11.2 punto 3)', () => {
  const conRecuperabili = async (): Promise<Banco> => {
    const b = await banco({ stato: statoMisto() });
    await b.archivio.aggiornaMeta({ recuperabili: [{ sorgente: 'gym_v1', ids: ['2025-01-01-x1', '2025-01-02-x2'] }] });
    b.invalida.mockImplementation(() => { b.disegna(); });       // il router vero ridisegna la vista visibile
    b.disegna();
    expect(document.querySelector('.dati-recupero')?.textContent).toContain('Ho trovato 2 sedute chiuse in una copia vecchia');
    return b;
  };

  it('«No, grazie» svuota meta.recuperabili e chiede il ridisegno: la card sparisce', async () => {
    const b = await conRecuperabili();
    tocca('[data-a="recupera-no"]');
    expect(b.invalida).toHaveBeenCalledWith('ui');
    expect(b.archivio.meta.recuperabili).toEqual([]);
    expect(document.querySelector('.dati-recupero')).toBeNull();
    expect(b.errori).toEqual([]);
  });

  it('«Recupera» senza nulla di recuperabile: la card sparisce comunque, nessun toast', async () => {
    const b = await conRecuperabili();
    tocca('[data-a="recupera"]');
    await vi.waitFor(() => { expect(b.invalida).toHaveBeenCalledWith('ui'); });
    expect(b.archivio.meta.recuperabili).toEqual([]);
    expect(document.querySelector('.dati-recupero')).toBeNull();
    expect(b.toast).not.toHaveBeenCalled();
    expect(b.errori).toEqual([]);
  });
});

describe('azzeramenti (INV-207, INV-209, C-43, C-07)', () => {
  it('conferma col testo azzera.copia; il backup parte nel tocco; poi sostituisci, toast e vibrazione', async () => {
    const b = await banco({ stato: statoMisto() });
    b.s.ui.giorno = 'B';
    b.disegna();
    tocca('#btnWipeSess');
    expect(b.conferma).toHaveBeenCalledTimes(1);
    expect(b.conferma.mock.calls[0]?.[0]).toBe('Cancello 4 sessioni salvate e riparto da zero?\n\nLa scheda resta com\'è. '
      + 'Prima scarico un backup; una copia resta comunque in Copie di sicurezza.');
    expect(b.salvaFile).toHaveBeenCalledTimes(1);                 // sincrono: nessun await prima del download
    expect(b.salvaFile.mock.calls[0]?.[0]).toBe('ironhorse-backup-prima-del-reset-2026-11-25.json');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Storico azzerato · backup scaricato', 'good'); });
    expect(b.archivio.stato.sessioni).toEqual([]);
    expect(b.vibra).toHaveBeenCalledWith('annulla', 'tocco');
    expect(b.s.ui.giorno).toBe('B');                               // r.1857: lo storico azzerato non tocca dayId
  });

  it('«Azzera tutto» riuscito: timer fermo, luogo e giorno scelto azzerati (r.1865, giornoCorrente torna al primo)', async () => {
    const b = await banco({ stato: statoMisto() });
    b.s.ui.giorno = 'B';
    b.s.ui.luogoAttuale = { id: 'l1', nome: 'Palestra Prova 1' };
    const ferma = vi.spyOn(b.s.motore, 'ferma');
    b.disegna();
    tocca('#btnWipeAll');
    expect(b.conferma).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Tutto azzerato · backup scaricato', 'good'); });
    expect(b.archivio.stato.sessioni).toEqual([]);
    expect(ferma).toHaveBeenCalled();
    expect(b.s.ui.luogoAttuale).toBeNull();
    expect(b.s.ui.giorno).toBeNull();
  });

  it('«Azzera tutto»: due conferme; se il commit rifiuta → salva.fallito e nulla cambia', async () => {
    const b = await banco({ stato: statoMisto() });
    vi.spyOn(b.archivio, 'sostituisci').mockRejectedValue(new Error('quota'));
    b.disegna();
    tocca('#btnWipeAll');
    expect(b.conferma).toHaveBeenCalledTimes(2);
    expect(b.conferma.mock.calls[0]?.[0]).toContain('Prima scarico un backup; una copia resta comunque in Copie di sicurezza. Procedo?');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Non sono riuscito a salvare: nulla è cambiato. Riprova o esporta un backup.', 'warn'); });
    expect(b.archivio.stato.sessioni).toHaveLength(5);
  });

  it('backup annullato → l\'azzeramento non avviene (N-05)', async () => {
    const b = await banco({ stato: statoMisto(), esito: 'annullato' });
    const sost = vi.spyOn(b.archivio, 'sostituisci');
    b.disegna();
    tocca('#btnWipeSess');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Backup non riuscito: non ho cancellato nulla.', 'warn'); });
    expect(sost).not.toHaveBeenCalled();
  });

  it('app Android: il solo foglio di condivisione aperto non è un backup fatto, l\'azzeramento non avviene; col file nei Download sì', async () => {
    const b = await banco({ stato: statoMisto(), esito: 'proposto' });
    const sost = vi.spyOn(b.archivio, 'sostituisci');
    b.disegna();
    tocca('#btnWipeSess');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Backup non riuscito: non ho cancellato nulla.', 'warn'); });
    expect(sost).not.toHaveBeenCalled();
    expect(b.archivio.meta.ultimoExportIl).toBeNull();
    b.salvaFile.mockResolvedValueOnce('salvato');
    tocca('#btnWipeSess');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Storico azzerato · backup scaricato', 'good'); });
    expect(sost).toHaveBeenCalledTimes(1);
  });

  it('app Android: il guscio non consegna il file (salvaFile rifiuta) → nessun azzeramento, nessun «ultimo backup»', async () => {
    const b = await banco({ stato: statoMisto() });
    const sost = vi.spyOn(b.archivio, 'sostituisci');
    b.salvaFile.mockRejectedValueOnce(new Error('file: consegna nativa non riuscita'));
    b.disegna();
    tocca('#btnWipeSess');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Backup non riuscito: non ho cancellato nulla.', 'warn'); });
    expect(sost).not.toHaveBeenCalled();
    expect(b.archivio.stato.sessioni).toHaveLength(5);
    expect(b.archivio.meta.ultimoExportIl).toBeNull();
  });
});

describe('backup, import, ripristino, link', () => {
  it('export in chiaro: avviso, poi salvaFile SUBITO nel tocco (nessun await prima)', async () => {
    const b = await banco({ stato: statoMisto() });
    b.disegna();
    tocca('#btnExport');
    tocca('#sheetHost [data-a="backup-chiaro"]');
    expect(b.conferma.mock.calls[0]?.[0]).toContain('e le coordinate GPS di 1 palestra');
    expect(b.salvaFile).toHaveBeenCalledTimes(1);
    expect(b.salvaFile.mock.calls[0]?.[0]).toBe('ironhorse-backup-2026-11-25.json');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Backup scaricato ✔', 'good'); });
    await vi.waitFor(() => { expect(b.archivio.meta.ultimoExportIl).toBe(ADESSO); });
  });

  it('app Android: «salvato» → «Salvato in Download ✔» e la data dell\'ultimo export; «proposto» → «Scegli dove mandarlo», senza data', async () => {
    const b = await banco({ stato: statoMisto(), esito: 'proposto' });
    b.disegna();
    tocca('#btnExport');
    tocca('#sheetHost [data-a="backup-chiaro"]');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Scegli dove mandarlo'); });
    expect(b.toast.mock.calls.flat().join(' ')).not.toContain('✔');
    expect(b.archivio.meta.ultimoExportIl).toBeNull();
    b.salvaFile.mockResolvedValueOnce('salvato');
    tocca('#btnExport');
    tocca('#sheetHost [data-a="backup-chiaro"]');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Salvato in Download ✔', 'good'); });
    await vi.waitFor(() => { expect(b.archivio.meta.ultimoExportIl).toBe(ADESSO); });
    expect(b.toast.mock.calls.flat()).not.toContain('Backup scaricato ✔');
  });

  it('import di un file: piano, conferma, sostituisci; il campo file si azzera; un commit rifiutato → salva.fallito', async () => {
    const b = await banco();
    b.disegna();
    const input = document.querySelector<HTMLInputElement>('#fileImport');
    if (!input) throw new Error('manca #fileImport');
    const clic = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    const valore = vi.spyOn(input, 'value', 'set');
    tocca('#btnImport');
    expect(clic).toHaveBeenCalledTimes(1);
    // INV-202 (r.1830): value = '' prima di aprire il selettore, così lo stesso file si può reimportare
    expect(valore).toHaveBeenCalledWith('');
    expect(valore.mock.invocationCallOrder[0]).toBeLessThan(clic.mock.invocationCallOrder[0] ?? 0);
    const file = new File([JSON.stringify(archivioV4())], 'storico.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => { expect(document.querySelector('#sheetHost [data-a="piano-conferma"]')).not.toBeNull(); });
    expect(foglio()?.textContent).toContain('Dal file: 3 sedute nuove');
    const sost = vi.spyOn(b.archivio, 'sostituisci').mockRejectedValueOnce(new Error('quota'));
    tocca('#sheetHost [data-a="piano-conferma"]');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Non sono riuscito a salvare: nulla è cambiato. Riprova o esporta un backup.', 'warn'); });
    expect(sost).toHaveBeenCalledWith(expect.anything(), 'import', { consentiCalo: false });
    expect(b.archivio.stato.sessioni).toEqual([]);
  });

  it('ripristino dal sito: URL con ?t=, toast verbatim con il numero di sedute, vibrazione obiettivo', async () => {
    const b = await banco({ chiave: CHIAVE });
    const f = fetchFinto(json(await busta(archivioV4())));
    vi.stubGlobal('fetch', f.f);
    b.disegna();
    tocca('#btnRestore');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Storico ripristinato dal sito: 3 sessioni ✔', 'good'); });
    // 22/12: prima il repository dei dati (qui risponde lui), il sito con ?t= solo se manca
    expect(f.richieste[0]?.url).toMatch(/^https:\/\/api\.github\.com\/repos\/.+\/storico\.enc\.json$/);
    expect(b.vibra).toHaveBeenCalledWith('obiettivo', 'tocco');
    expect(b.archivio.stato.sessioni).toHaveLength(3);
  });

  it('«Link per Stefano»: senza Web Share → appunti con #k= e toast', async () => {
    const b = await banco({ chiave: CHIAVE });
    const scrivi = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    b.disegna();
    await vi.waitFor(() => { expect(document.querySelector<HTMLAnchorElement>('#btnAnteprima')?.href).toContain('#k='); });
    tocca('#btnLinkPT');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Link copiato: mandalo a Stefano', 'good'); });
    expect(scrivi.mock.calls[0]?.[0]).toMatch(/\/trainer\.html#k=ProvaIronHorse2026xyzQ$/);
    expect(b.vibra).toHaveBeenCalledWith('tap', 'tocco');
  });

  it('import cifrato: passphrase chiesta, poi «Ricordarla su questo telefono?» la salva nei segreti', async () => {
    const b = await banco();
    b.disegna();
    const PASS = 'PassphraseBackupProva1';
    const file = new File([JSON.stringify(await busta({ formato: 'ironhorse-backup', v: 4, esportatoIl: 'x', app: 'x', sessioni: [], luoghi: [],
      pref: { geo: null }, note: {}, resoconti: {}, quarantena: [], resoconto: '', scheda: { id: 2, giorni: [] } }, PASS, 'backup'))], 'b.cifrato.json');
    const input = document.querySelector<HTMLInputElement>('#fileImport');
    if (!input) throw new Error('manca #fileImport');
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => { expect(document.querySelector('#sheetHost [data-campo="pass"]')).not.toBeNull(); });
    const campo = document.querySelector<HTMLInputElement>('#sheetHost [data-campo="pass"]');
    if (campo) campo.value = PASS;
    tocca('#sheetHost [data-a="pass-ok"]');
    await vi.waitFor(() => { expect(b.conferma).toHaveBeenCalledWith('Ricordarla su questo telefono?'); });
    await vi.waitFor(async () => { expect((await b.segreti.leggi()).passBackup).toBe(PASS); });
  });

  it('apriExport (per il riquadro d\'errore di P12) apre il foglio dell\'export anche senza disegno', async () => {
    const { archivio } = await apri(ambiente());
    document.body.innerHTML = '<div id="sheetHost"></div>';
    const s = { modo: 'proprietario', archivio, esegui: (_n: string, fn: () => void) => { fn(); } } as unknown as Servizi;
    creaSezioneDati(s, { versioneApp: () => Promise.resolve(null), installazione: 'nessuno', rapporto: null, idb: null, storage: null }).apriExport();
    expect(document.querySelector('#sheetHost [data-a="backup-cifrato"]')).not.toBeNull();
    expect(document.querySelector('#sheetHost [data-a="backup-chiaro"]')).not.toBeNull();
  });

  it('i gestori passano da s.esegui: un errore nel flusso non esce dal gestore', async () => {
    const b = await banco({ stato: statoMisto() });
    const esegui = vi.spyOn(b.s, 'esegui');
    b.disegna();
    tocca('#btnCopie');
    tocca('#btnDiagnostica');
    expect(esegui.mock.calls.map((c) => c[0])).toEqual(['copie', 'diagnostica']);
    expect(b.errori).toEqual([]);
  });
});

describe('riquadro d\'errore → «Esporta backup» con l\'esegui vero (bp-5 §8.3 punto 4, C-03)', () => {
  /** Servizi.esegui = azioneProtetta come in app/servizi.ts (P12), contesto che lancia come in una vista rotta. */
  type Crea = ReturnType<typeof vi.fn<(x: Blob | MediaSource) => string>>;
  const rotto = async (): Promise<{ b: Banco; crea: Crea }> => {
    const b = await banco({ stato: statoMisto() });
    b.s.esegui = (n, fn) => { azioneProtetta(n, fn, { toast: (t, st) => { b.toast(t, st); }, dopo: () => undefined })(); };
    b.s.contesto = () => { throw new Error('contesto rotto'); };
    const crea = vi.fn<(x: Blob | MediaSource) => string>(() => 'blob:prova');
    vi.spyOn(URL, 'createObjectURL').mockImplementation(crea);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    return { b, crea };
  };
  const dalRiquadro = (b: Banco): void => {
    const host = document.createElement('main');
    document.body.appendChild(host);
    const v = proteggiVista({ id: 'storico', host, genDisegnata: -1, disegna: () => { throw new Error('vista rotta'); } },
      { apriExport: () => { b.sezione.apriExport(); } });
    v.disegna();
    tocca('[data-a="errore-backup"]');
  };
  const salvagente = async (crea: Crea): Promise<unknown> => {
    await vi.waitFor(() => { expect(crea).toHaveBeenCalledTimes(1); });
    return JSON.parse(await (crea.mock.calls[0]?.[0] as Blob).text()) as unknown;
  };

  it('«In chiaro» che lancia dopo la scelta → toast e salvagente scaricato, non il toast generico', async () => {
    const { b, crea } = await rotto();
    dalRiquadro(b);
    tocca('#sheetHost [data-a="backup-chiaro"]');
    expect(await salvagente(crea)).toMatchObject({ formato: 'ironhorse-salvagente', motivo: 'export dal riquadro' });
    expect(b.toast).toHaveBeenCalledWith('Backup non riuscito: scarico i dati grezzi.', 'warn');
    expect(b.toast).not.toHaveBeenCalledWith('Azione non riuscita: riprova.', 'warn');
    expect(b.salvaFile).not.toHaveBeenCalled();
  });

  it('«Cifrato» che lancia prima della consegna → il foglio si chiude e parte il salvagente', async () => {
    const { b, crea } = await rotto();
    await b.segreti.scrivi({ passBackup: PASS_BACKUP, passBackupIl: 1, passBackupSalvata: true });
    dalRiquadro(b);
    tocca('#sheetHost [data-a="backup-cifrato"]');
    expect(await salvagente(crea)).toMatchObject({ formato: 'ironhorse-salvagente', motivo: 'export dal riquadro' });
    expect(document.querySelector('#sheetHost [data-a="consegna"]')).toBeNull();
    expect(b.toast).toHaveBeenCalledWith('Backup non riuscito: scarico i dati grezzi.', 'warn');
  });

  it('fuori dal riquadro lo stesso guasto dà solo il toast generico di esegui, senza salvagente', async () => {
    const { b, crea } = await rotto();
    b.disegna();
    tocca('#btnExport');
    tocca('#sheetHost [data-a="backup-chiaro"]');
    await vi.waitFor(() => { expect(b.toast).toHaveBeenCalledWith('Azione non riuscita: riprova.', 'warn'); });
    await new Promise((r) => setTimeout(r, 0));
    expect(crea).not.toHaveBeenCalled();
  });
});

describe('doppio tocco sul bottone che apre il selettore di file: una richiesta sola', () => {
  /** Un click col timeStamp scelto (ms): è su quello che si misura il doppio tocco. */
  const toccaAlle = (sel: string, ms: number): void => {
    const e = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(e, 'timeStamp', { value: ms });
    elemento(sel).dispatchEvent(e);
  };
  /** Tocchi ravvicinati, poi a 700 ms dall'apertura: il selettore non manda cancel né change, come quando lo si annulla. */
  const prova = (bottone: string, input: string): void => {
    const clic = vi.spyOn(elemento<HTMLInputElement>(input), 'click').mockImplementation(() => undefined);
    toccaAlle(bottone, 5000);
    toccaAlle(bottone, 5080);
    toccaAlle(bottone, 5699);
    expect(clic).toHaveBeenCalledTimes(1);
    toccaAlle(bottone, 5700);                     // 700 ms dall'apertura, 1 ms dal tocco scartato: il bottone non resta morto
    expect(clic).toHaveBeenCalledTimes(2);
    toccaAlle(bottone, 6399);
    expect(clic).toHaveBeenCalledTimes(2);
    toccaAlle(bottone, 60_000);
    expect(clic).toHaveBeenCalledTimes(3);
  };

  it('«⬆️ Importa backup»: il secondo tocco entro 700 ms non apre nulla (né azzera il campo); dopo, il bottone riapre', async () => {
    const b = await banco();
    b.disegna();
    const valore = vi.spyOn(elemento<HTMLInputElement>('#fileImport'), 'value', 'set');
    prova('#btnImport', '#fileImport');
    expect(valore).toHaveBeenCalledTimes(3);
    expect(b.errori).toEqual([]);
  });

  it('primo avvio, «Scegli il file di backup»: lo stesso; gli altri bottoni del foglio non ne risentono', () => {
    document.body.innerHTML = '<div id="sheetHost"></div>';
    const o = { ripristina: vi.fn(), importa: vi.fn(), daZero: vi.fn() };
    foglioPrimoAvvio(elemento('#sheetHost'), o);
    prova('#sheetHost [data-a="primo-file"] b', '#sheetHost input[type="file"]');   // sul testo del bottone, come un dito
    toccaAlle('#sheetHost [data-a="primo-link"] b', 60_010);     // 10 ms dopo l'ultima apertura
    expect(o.ripristina).toHaveBeenCalledTimes(1);
    expect(foglio()).toBeNull();
  });
});
