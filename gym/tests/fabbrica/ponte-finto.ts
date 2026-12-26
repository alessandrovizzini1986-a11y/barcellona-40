/* Doppio finto di window.IronHorseNativo, il lato Android del ponte (contratto del ponte, versione 1): due metodi,
   stringa JSON in e stringa JSON fuori, con il registro dei messaggi ricevuti. Senza import e senza riferimenti a ciò
   che gli sta intorno: gli E2E passano installaPonteFinto così com'è a page.addInitScript, e lì si ritrova da sola
   nella pagina. I test Vitest la chiamano con una finestra finta. */

export interface OpzioniPonteFinto {
  /** Predefinite: tutte e otto. */
  capacita?: string[];
  /** Risposte al posto di quelle del contratto, per tipo di messaggio: {'file-condividi': {ok: false, errore: 'x'}}. */
  risposte?: Record<string, Record<string, unknown>>;
  /** 'lancia': info() e invia() lanciano; 'testo': rispondono con qualcosa che non è JSON. */
  rotto?: 'lancia' | 'testo';
}

export interface PonteFinto {
  /** I messaggi arrivati a invia(), in ordine, già letti dal JSON. */
  readonly messaggi: Record<string, unknown>[];
  /** Si può cambiare a test avviato: vale dalla chiamata dopo. */
  readonly risposte: Record<string, Record<string, unknown>>;
  info(): string;
  invia(json: string): string;
}

export function installaPonteFinto(o: OpzioniPonteFinto = {}, win: object = globalThis): PonteFinto {
  const messaggi: Record<string, unknown>[] = [];
  const risposte: Record<string, Record<string, unknown>> = {
    'voce-stato': { ok: true, pronta: true, italiano: true },
    'timer-esito': { ok: true, avvisato: false, alle: 0 },
    'file-salva': { ok: true, dove: 'Download' },
    permessi: { ok: true, notifiche: true, svegliaEsatta: true },
    ...o.risposte,
  };
  const TIPI = ['pronto', 'schermo', 'voce', 'voce-zitta', 'voce-stato', 'vibra', 'timer', 'timer-ferma', 'timer-esito',
    'file-salva', 'file-condividi', 'stampa', 'widget', 'apri', 'permessi', 'chiedi-notifiche'];
  const guasto = (): string | null => {
    if (o.rotto === 'lancia') throw new Error('ponte rotto (test)');
    return o.rotto === 'testo' ? 'non sono JSON' : null;
  };
  const finto: PonteFinto = {
    messaggi,
    risposte,
    info: () => guasto() ?? JSON.stringify({
      v: 1, app: { codice: 1, nome: '1.0-finto' }, android: 34, webview: '126.0.0.0',
      capacita: o.capacita ?? ['voce', 'schermo', 'timer', 'aptica', 'file', 'stampa', 'widget', 'notifiche'],
    }),
    invia(json) {
      const rotto = guasto();
      if (rotto !== null) return rotto;
      let m: unknown;
      try {
        m = JSON.parse(json);
      } catch {
        return '{"ok":false,"errore":"json"}';
      }
      if (typeof m !== 'object' || m === null) return '{"ok":false,"errore":"json"}';
      const tipo = (m as { tipo?: unknown }).tipo;
      if (typeof tipo !== 'string' || !TIPI.includes(tipo)) return '{"ok":false,"errore":"tipo-sconosciuto"}';
      messaggi.push(m as Record<string, unknown>);
      return JSON.stringify(risposte[tipo] ?? { ok: true });
    },
  };
  (win as { IronHorseNativo?: PonteFinto }).IronHorseNativo = finto;
  return finto;
}
