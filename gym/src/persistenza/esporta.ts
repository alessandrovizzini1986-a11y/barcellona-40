/* Export (bp-1 §14.1–14.2). Il download è di pwa/file.ts tramite Servizi.salvaFile; la cifratura di condivisione/. */
import type { ArchivioV4, BackupV4, EpochMs, Stato } from '../types.ts';
import { dataLocale } from '../catalogo/calendario.ts';
import { proiettaLuoghi, proiettaSeduta, pubblicabile } from './proiezione.ts';

/** Backup personale v4: lo stato senza nulla di calcolato (campi sconosciuti compresi, INV-001) più la compatibilità con
 *  la 1.0, che importa solo file con `scheda` (r.1824) e legge `resoconto`. */
export function costruisciBackup(stato: Readonly<Stato>, app: string, adesso: EpochMs, schedaAttivaId: number): BackupV4 {
  const resto: Record<string, unknown> = { ...stato };
  delete resto.v;
  const out: Record<string, unknown> = {
    formato: 'ironhorse-backup', v: 4, esportatoIl: new Date(adesso).toISOString(), app,
    ...resto,
    resoconto: stato.resoconti['1'] ?? '',
    scheda: { id: schedaAttivaId, giorni: [] },
  };
  out.formato = 'ironhorse-backup';
  out.v = 4;
  return out as unknown as BackupV4;
}

/** 'ironhorse-backup-2026-11-25.json' · 'ironhorse-backup-2026-11-25.cifrato.json' (data locale). */
export function nomeFileBackup(adesso: EpochMs, cifrato: boolean): string {
  return 'ironhorse-backup-' + dataLocale(adesso) + (cifrato ? '.cifrato' : '') + '.json';
}

/** = sessioni.filter(pubblicabile).map(proiettaSeduta) + proiettaLuoghi: l'unica definizione di «cosa si pubblica». */
export function costruisciArchivioPubblico(stato: Readonly<Stato>, adesso: EpochMs): ArchivioV4 | { vuoto: true } {
  const sessioni = stato.sessioni.filter(pubblicabile).map(proiettaSeduta);
  if (!sessioni.length) return { vuoto: true };
  return { formato: 'ironhorse-archivio', v: 4, aggiornato: new Date(adesso).toISOString(), sessioni, luoghi: proiettaLuoghi(stato.luoghi) };
}
