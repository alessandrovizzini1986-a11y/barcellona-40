/* Segreti sul telefono (bp-5 §5): chiave del trainer e passphrase dei backup nel record kv:'segreti' di IndexedDB,
   MAI nello Stato, nel mirror gym_v1, negli snapshot o nei backup, mai in localStorage. Senza deposito (vista trainer,
   solo-mirror) restano in memoria per la sessione. Nessun import di valori: gira anche in Node. */
import type { DepositoKv, DepositoSegreti, Segreti } from '../types.ts';

const vuoti = (): Segreti => ({
  chiaveTrainer: null, chiaveTrainerIl: null, passBackup: null, passBackupIl: null, passBackupSalvata: false,
  permessoOnline: null, improntaOnline: null, inviatoIl: null,
});

const testo = (x: unknown): string | null => (typeof x === 'string' && x !== '' ? x : null);
const istante = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Dal record grezzo letto da IDB: i campi con il tipo sbagliato valgono «assente». */
function daGrezzo(x: unknown): Segreti {
  if (typeof x !== 'object' || x === null) return vuoti();
  const r = x as Record<string, unknown>;
  return {
    chiaveTrainer: testo(r.chiaveTrainer), chiaveTrainerIl: istante(r.chiaveTrainerIl),
    passBackup: testo(r.passBackup), passBackupIl: istante(r.passBackupIl),
    passBackupSalvata: r.passBackupSalvata === true,
    permessoOnline: testo(r.permessoOnline), improntaOnline: testo(r.improntaOnline), inviatoIl: istante(r.inviatoIl),
  };
}

/** kv null = solo memoria (persistente false). scrivi aggiorna SEMPRE la memoria; se il deposito rifiuta, la promessa
 *  rifiuta (il chiamante lo annota) ma il segreto resta usabile per la sessione. */
export function creaDepositoSegreti(kv: DepositoKv | null): DepositoSegreti {
  let memoria = vuoti();
  let caricamento: Promise<void> | null = null;
  // ciò che è stato scritto prima che finisse la prima lettura vince su ciò che c'era su disco
  let soloScritti: Partial<Segreti> = {};
  const carica = (): Promise<void> => {
    caricamento ??= kv
      ? kv.leggi('segreti').then((x) => { memoria = { ...daGrezzo(x), ...soloScritti }; })
      : Promise.resolve();
    return caricamento;
  };
  return {
    persistente: kv !== null,
    async leggi() {
      try {
        await carica();
      } catch (e) {
        caricamento = null;                         // si riprova alla prossima lettura
        throw e;
      }
      return { ...memoria };
    },
    async scrivi(patch) {
      soloScritti = { ...soloScritti, ...patch };
      memoria = { ...memoria, ...patch };
      if (!kv) return;
      try {
        await carica();
      } catch (e) {
        caricamento = null;
        throw e;
      }
      await kv.scrivi('segreti', { ...memoria });
    },
    noti() {
      return [memoria.chiaveTrainer, memoria.passBackup, memoria.permessoOnline].filter((x): x is string => x !== null);
    },
  };
}
